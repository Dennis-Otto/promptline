import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { AgentProcess } from "../src/main/agents/claude.ts";
import {
  askCodex,
  CODEX_RULES_BYTES,
  CODEX_RULES_FILE,
  CODEX_TOKEN_VARIABLE,
  catalogModels,
  codexChatArgs,
  codexModels,
  parseCodexLine,
  progressOf,
} from "../src/main/agents/codex-chat.ts";
import { Steering, steerPrompt } from "../src/main/agents/steer.ts";
import {
  chatEffortOptions,
  chatModelChanges,
  chatModelOptions,
  chatModelValue,
  pictureModelOptions,
  workingText,
} from "../src/renderer/chat-models.ts";
import {
  type ChatLog,
  chatLogFrom,
  EMPTY_CHAT,
  logged,
  MAX_HANDOFF,
  missedTurns,
  sessionOf,
  withSession,
} from "../src/shared/chat-log.ts";
import { textOf } from "../src/shared/i18n.ts";
import { checkSettings, DEFAULT_SETTINGS } from "../src/shared/settings.ts";

const recording = readFileSync("test/fixtures/codex-add-rect.jsonl", "utf8");

async function* chunks(text: string) {
  yield text;
}

/** A process of Codex that prints the output and ends with the code. */
function fakeProcess(output: string, code: number | null = 0, error = "") {
  const run = { prompt: "", killed: false };
  const child = {
    stdin: { end: (text: string) => (run.prompt = text) },
    stdout: chunks(output),
    stderr: chunks(error),
    on: (event: string, listener: (value: unknown) => void) => {
      if (event === "close") setImmediate(() => listener(code));
    },
    kill: () => (run.killed = true),
  } as unknown as AgentProcess;
  return { child, run };
}

/** A chat in which Claude answered, then Codex, then Claude again. */
function chat(): ChatLog {
  let log: ChatLog = EMPTY_CHAT;
  for (const entry of [
    { type: "user", prompt: "Draw a circle", chips: [] },
    { type: "text", text: "I'll draw it." },
    { type: "tool", id: "t1", name: "add_shape", input: {} },
    { type: "text", text: "A circle of 40 mm." },
    { type: "user", agent: "codex", prompt: "Make it red", chips: [] },
    { type: "text", text: "It is red now." },
  ]) {
    log = logged(log, entry);
  }
  return withSession(withSession(log, "claude", "c-1"), "codex", "x-1");
}

describe("the chat with two agents", () => {
  it("keeps a session for each agent, also in the file", () => {
    const log = chat();
    assert.equal(sessionOf(log, "claude"), "c-1");
    assert.equal(sessionOf(log, "codex"), "x-1");
    assert.equal(sessionOf(EMPTY_CHAT, "codex"), null);
    const again = chatLogFrom(JSON.parse(JSON.stringify(log)));
    assert.equal(again.codexSession, "x-1");
    assert.equal((again.entries[4] as { agent?: string }).agent, "codex");
    assert.equal(chatLogFrom({ entries: [] }).codexSession, undefined);
    // An agent that isn't known is left out, as one of before.
    const odd = chatLogFrom({
      entries: [{ type: "user", agent: "other", prompt: "Hi", chips: [] }],
    });
    assert.equal((odd.entries[0] as { agent?: string }).agent, undefined);
    // A new entry keeps both sessions.
    assert.equal(
      logged(log, { type: "text", text: "more" }).codexSession,
      "x-1",
    );
  });

  it("tells an agent what it missed while the other answered", () => {
    const log = chat();
    // Claude missed the turn of Codex: its message and its last reply.
    assert.equal(
      missedTurns(log, "claude"),
      "The chat so far, with another assistant of Promptline, for you to go on:\nUser: Make it red\nAssistant: It is red now.\n\nThe message now:\n",
    );
    // Codex answered last: it missed nothing.
    assert.equal(missedTurns(log, "codex"), "");
    // Without a session of its own, it hears all of the chat.
    assert.match(
      missedTurns(withSession(log, "codex", null), "codex"),
      /^The chat so far[\s\S]*User: Draw a circle\nAssistant: A circle of 40 mm\.\nUser: Make it red\nAssistant: It is red now\./,
    );
    // So it does where a project names what isn't one.
    assert.match(
      missedTurns(chatLogFrom({ ...log, session: "c 1" }), "claude"),
      /^The chat so far[\s\S]*User: Draw a circle\n[\s\S]*User: Make it red\n/,
    );
    // A session without a message of its own, as of a file of before: all of the chat.
    assert.match(
      missedTurns(withSession(log, "codex", "x-2"), "claude"),
      /User: Make it red/,
    );
    const claudeOnly = logged(withSession(EMPTY_CHAT, "codex", "x-3"), {
      type: "user",
      prompt: "Only Claude",
      chips: [],
    });
    assert.match(missedTurns(claudeOnly, "codex"), /User: Only Claude/);
    // What Promptline answered here, without an agent, each agent reads of later.
    const answeredHere = logged(
      logged(withSession(log, "codex", "x-1"), {
        type: "user",
        local: true,
        prompt: "Stell das frei",
        chips: [],
      }),
      {
        type: "text",
        text: "Background of Dog removed, here on the computer.",
      },
    );
    assert.match(
      missedTurns(answeredHere, "codex"),
      /User: Stell das frei\nAssistant: Background of Dog removed, here on the computer\./,
    );
    // But not of what only the window shows, such as the customers of the orders.
    const listed = logged(answeredHere, {
      type: "text",
      text: "**No. 1** Sign, Muster",
      kept: "1 open order.",
    });
    assert.match(missedTurns(listed, "codex"), /Assistant: 1 open order\./);
    assert.doesNotMatch(missedTurns(listed, "codex"), /Muster/);
    assert.equal(
      (
        chatLogFrom(JSON.parse(JSON.stringify(answeredHere))).entries.at(
          -2,
        ) as {
          local?: true;
        }
      ).local,
      true,
    );
    // An empty chat tells nothing, nor one whose message got no reply yet.
    assert.equal(missedTurns(EMPTY_CHAT, "claude"), "");
    assert.match(
      missedTurns(
        logged(EMPTY_CHAT, { type: "user", prompt: "Hi", chips: [] }),
        "codex",
      ),
      /User: Hi\n\nThe message now/,
    );
    // A long chat keeps its newest part.
    const long = logged(withSession(EMPTY_CHAT, "codex", null), {
      type: "user",
      prompt: "x".repeat(MAX_HANDOFF + 50),
      chips: [],
    });
    const told = missedTurns(long, "codex");
    assert.match(told, /…x+\n\nThe message now/);
    assert.ok(told.length < MAX_HANDOFF + 200);
  });
});

describe("Codex as the agent of the chat", () => {
  it("runs with only the tools of Promptline, its token in the environment", () => {
    const first = codexChatArgs({
      url: "http://127.0.0.1:47321/mcp",
      session: null,
      model: "gpt-6.2-sol",
      images: ["/agent/a.png"],
    });
    assert.deepEqual(first.slice(0, 4), [
      "exec",
      "--image",
      "/agent/a.png",
      "--json",
    ]);
    for (const feature of [
      "shell_tool",
      "image_generation",
      "apps",
      "plugins",
    ]) {
      assert.ok(first.join(" ").includes(`--disable ${feature}`));
    }
    assert.ok(
      first.includes("mcp_servers.promptline.url=http://127.0.0.1:47321/mcp"),
    );
    assert.ok(
      first.includes(
        `mcp_servers.promptline.bearer_token_env_var=${CODEX_TOKEN_VARIABLE}`,
      ),
    );
    assert.ok(
      first.includes(
        "mcp_servers.promptline.default_tools_approval_mode=approve",
      ),
    );
    assert.ok(first.includes("--ignore-user-config"));
    assert.deepEqual(first.slice(-5), [
      "--model",
      "gpt-6.2-sol",
      "--sandbox",
      "read-only",
      "-",
    ]);
    // The rules of Promptline come from a file of its folder.
    assert.ok(
      first.includes(`project_doc_fallback_filenames=['${CODEX_RULES_FILE}']`),
    );
    assert.ok(first.includes(`project_doc_max_bytes=${CODEX_RULES_BYTES}`));
    assert.ok(first.includes("model_auto_compact_token_limit=200000"));
    // No value is quoted, for the command line of Windows.
    assert.ok(first.every((arg) => !arg.includes('"')));
    const resumed = codexChatArgs({
      url: "http://127.0.0.1:1/mcp",
      session: "thread-1",
      model: "",
      images: [],
    });
    assert.deepEqual(resumed.slice(0, 3), ["exec", "resume", "--json"]);
    assert.deepEqual(resumed.slice(-2), ["thread-1", "-"]);
    assert.ok(!resumed.includes("--model"));
    // What isn't the id of a session begins one of its own.
    const other = { url: "http://127.0.0.1:1/mcp", model: "", images: [] };
    assert.deepEqual(
      codexChatArgs({ ...other, session: "thread 1" }),
      codexChatArgs({ ...other, session: null }),
    );
    assert.ok(!resumed.some((arg) => arg.startsWith("model_reasoning_effort")));
    // The pace of the chat sets how long Codex reasons.
    const quick = codexChatArgs({
      url: "http://127.0.0.1:1/mcp",
      session: null,
      model: "",
      effort: "low",
      images: [],
    });
    assert.equal(quick[quick.indexOf("model_reasoning_effort=low") - 1], "-c");
    // The web where the user lets the chat onto it: OpenAI's index of it.
    assert.ok(quick.includes("web_search=disabled"));
    const searching = codexChatArgs({
      url: "http://127.0.0.1:1/mcp",
      session: null,
      model: "",
      images: [],
      web: true,
    });
    assert.ok(searching.includes("web_search=cached"));
  });

  it("shows a search of the web by what it looked for, or by the page that it opened", () => {
    const line = (type: string, item: object) =>
      parseCodexLine(
        JSON.stringify({ type, item: { type: "web_search", ...item } }),
      );
    assert.deepEqual(
      line("item.started", { id: "w-1", query: "", action: { type: "other" } }),
      [{ type: "calling", id: "w-1", name: "web_search" }],
    );
    assert.deepEqual(
      line("item.completed", {
        id: "w-1",
        query: "nest box",
        action: { type: "search", query: "nest box" },
        results: [{ url: "https://a.test/" }, null, { url: "https://b.test/" }],
      }),
      [
        {
          type: "tool",
          id: "w-1",
          name: "web_search",
          input: { query: "nest box" },
        },
        {
          type: "tool-result",
          id: "w-1",
          ok: true,
          text: "https://a.test/\nhttps://b.test/",
        },
      ],
    );
    assert.deepEqual(
      line("item.completed", {
        id: "w-2",
        action: { type: "other" },
        results: [{ url: "https://a.test/" }],
      })[0],
      {
        type: "tool",
        id: "w-2",
        name: "web_search",
        input: { url: "https://a.test/" },
      },
    );
    for (const item of [
      { id: "w-3" },
      { id: "w-3", action: { type: "search" } },
    ]) {
      assert.deepEqual(line("item.completed", item), []);
    }
  });

  it("reads its stream as the events of the chat", () => {
    const events = recording.trim().split("\n").flatMap(parseCodexLine);
    assert.deepEqual(events, [
      { type: "session", id: "thread-1" },
      { type: "thinking", text: "Checking the artboard." },
      { type: "text", text: "I'll check the artboard first." },
      { type: "tool", id: "item_2", name: "get_document", input: {} },
      {
        type: "tool-result",
        id: "item_2",
        ok: true,
        text: '{"artboard":{"width":300,"height":200}}',
      },
      {
        type: "tool",
        id: "item_3",
        name: "add_shape",
        input: { kind: "rect", width: 40, height: 20, x: 130, y: 90 },
      },
      {
        type: "tool-result",
        id: "item_3",
        ok: true,
        text: '{"id":"rect-1","layer":"engrave"}',
      },
      { type: "text", text: "The 40 × 20 mm rectangle lies in the middle." },
      { type: "done", ok: true, text: "" },
    ]);
    const line = (event: object) => parseCodexLine(JSON.stringify(event));
    assert.deepEqual(parseCodexLine("no json"), []);
    assert.deepEqual(line({ type: "thread.started" }), []);
    assert.deepEqual(line({ type: "turn.started" }), []);
    assert.deepEqual(
      line({ type: "turn.failed", error: { message: "limit" } }),
      [{ type: "done", ok: false, text: "limit" }],
    );
    assert.deepEqual(line({ type: "turn.failed" }), [
      { type: "done", ok: false, text: "" },
    ]);
    assert.deepEqual(line({ type: "error", message: "gone" }), [
      { type: "error", message: "gone" },
    ]);
    assert.deepEqual(line({ type: "error" }), [{ type: "error", message: "" }]);
    // A limit of the plan that stopped it, with when it starts anew.
    const now = Date.UTC(2026, 11, 19, 12);
    assert.deepEqual(
      parseCodexLine(
        JSON.stringify({
          type: "error",
          message:
            "You've hit your usage limit. Upgrade to Plus to continue using Codex (https://chatgpt.com/explore/plus), or try again in 1 hour 30 minutes.",
        }),
        now,
      ).map((event) => event.type),
      ["limit-hit", "error"],
    );
    assert.deepEqual(
      parseCodexLine(
        JSON.stringify({
          type: "turn.failed",
          error: {
            message: "You've hit your usage limit. Try again in 45 minutes.",
          },
        }),
        now,
      ),
      [
        { type: "limit-hit", resets: now + 45 * 60_000 },
        {
          type: "done",
          ok: false,
          text: "You've hit your usage limit. Try again in 45 minutes.",
        },
      ],
    );
    assert.deepEqual(line({ type: "item.completed" }), []);
    assert.deepEqual(
      line({
        type: "item.started",
        item: { type: "agent_message", text: "x" },
      }),
      [],
    );
    assert.deepEqual(
      line({
        type: "item.completed",
        item: { type: "agent_message", text: "" },
      }),
      [],
    );
    assert.deepEqual(
      line({ type: "item.started", item: { type: "reasoning" } }),
      [],
    );
    // A thought without its words, which the chat then shows nowhere.
    assert.deepEqual(
      line({ type: "item.completed", item: { type: "reasoning" } }),
      [{ type: "thinking", text: "" }],
    );
    // Tools of another server, and a call that failed or said nothing.
    assert.deepEqual(
      line({
        type: "item.started",
        item: { id: "i", type: "mcp_tool_call", server: "other", tool: "x" },
      }),
      [],
    );
    assert.deepEqual(
      line({
        type: "item.started",
        item: {
          id: "i",
          type: "mcp_tool_call",
          server: "promptline",
          tool: "x",
        },
      }),
      [{ type: "tool", id: "i", name: "x", input: {} }],
    );
    const done = (item: object) =>
      line({
        type: "item.completed",
        item: {
          id: "i",
          type: "mcp_tool_call",
          server: "promptline",
          tool: "x",
          ...item,
        },
      });
    assert.deepEqual(
      done({ error: { message: "refused" }, status: "failed" }),
      [{ type: "tool-result", id: "i", ok: false, text: "refused" }],
    );
    assert.deepEqual(done({ error: {}, status: "failed" }), []);
    assert.deepEqual(
      done({ result: { content: "plain" }, status: "completed" }),
      [],
    );
    assert.deepEqual(
      done({
        result: { content: [{ type: "text", text: "a" }, { type: "image" }] },
        status: "failed",
      }),
      [{ type: "tool-result", id: "i", ok: false, text: "a" }],
    );
  });

  it("answers a message, and says why where it ends without a turn", async () => {
    const { child, run } = fakeProcess(recording);
    const turn = { url: "http://x/mcp", session: null, model: "", images: [] };
    const seen: string[][] = [];
    const events = [];
    for await (const event of askCodex(
      (args) => {
        seen.push([...args]);
        return child;
      },
      "Draw",
      turn,
      textOf("en"),
    )) {
      events.push(event);
    }
    assert.equal(run.prompt, "Draw");
    assert.equal(seen[0]?.[0], "exec");
    assert.deepEqual(events.at(-1), { type: "done", ok: true, text: "" });
    const failed = fakeProcess("", 1, "not signed in\n");
    const ended = [];
    for await (const event of askCodex(
      () => failed.child,
      "Draw",
      turn,
      textOf("en"),
    )) {
      ended.push(event);
    }
    assert.equal(ended.length, 1);
    assert.equal(
      (ended[0] as { message: string }).message,
      "Codex ended with 1: not signed in.",
    );
  });

  it("says once why it failed, and goes on over a network that breaks off", async () => {
    const line = (event: object) => `${JSON.stringify(event)}\n`;
    const turn = { url: "http://x/mcp", session: null, model: "", images: [] };
    const events = async (output: string, code: number) => {
      const all = [];
      for await (const event of askCodex(
        () => fakeProcess(output, code).child,
        "Draw",
        turn,
        textOf("en"),
      )) {
        all.push(event);
      }
      return all;
    };
    const why = "stream disconnected before completion";
    // As codex-cli 0.179.0 says it: each try, the error, and the end of the turn with it.
    assert.deepEqual(
      await events(
        line({ type: "error", message: `Reconnecting... 2/5 (${why})` }) +
          line({
            type: "error",
            message: "Reconnecting... waiting for network (Connection failed)",
          }) +
          line({ type: "error", message: why }) +
          line({ type: "turn.failed", error: { message: why } }),
        1,
      ),
      [
        { type: "status", status: "retry", attempt: 2, most: 5 },
        { type: "status", status: "retry" },
        { type: "done", ok: false, text: why },
      ],
    );
    // An end that doesn't say why has the words of the error.
    assert.deepEqual(
      await events(
        line({ type: "error", message: why }) + line({ type: "turn.failed" }),
        1,
      ),
      [{ type: "done", ok: false, text: why }],
    );
    // One without an end says the error, not the code of the process.
    assert.deepEqual(await events(line({ type: "error", message: why }), 1), [
      { type: "error", message: why },
    ]);
  });

  it("gives the calls of each run ids of their own, as Codex numbers each run from the start", async () => {
    const ids: string[] = [];
    for (let run = 0; run < 2; run += 1) {
      const { child } = fakeProcess(recording);
      for await (const event of askCodex(
        () => child,
        "Draw",
        { url: "http://x/mcp", session: null, model: "", images: [] },
        textOf("en"),
      )) {
        if (event.type === "tool") {
          ids.push(event.id);
        }
      }
    }
    assert.equal(ids.length, 4);
    assert.equal(new Set(ids).size, 4);
  });

  it("lists the models of its catalog that it shows the user", async () => {
    const catalog = {
      models: [
        {
          slug: "gpt-6.2-sol",
          display_name: "GPT-6.2-Sol",
          visibility: "list",
        },
        { slug: "gpt-6.2-astra", visibility: "list" },
        { slug: "gpt-reserve", display_name: "Hidden", visibility: "hide" },
        { slug: "Bad Slug", visibility: "list" },
        null,
      ],
    };
    const listed = [
      { slug: "gpt-6.2-sol", name: "GPT-6.2-Sol" },
      { slug: "gpt-6.2-astra", name: "gpt-6.2-astra" },
    ];
    assert.deepEqual(catalogModels(JSON.stringify(catalog)), listed);
    assert.deepEqual(catalogModels(JSON.stringify(catalog.models)), listed);
    assert.deepEqual(catalogModels("{}"), []);
    assert.deepEqual(catalogModels(JSON.stringify({ models: "none" })), []);
    assert.deepEqual(catalogModels("null"), []);
    assert.deepEqual(catalogModels("not json"), []);
    const { child } = fakeProcess(JSON.stringify(catalog), 0, "warning\n");
    assert.deepEqual(await codexModels(child), listed);
    // A program that doesn't start lists nothing.
    const broken = {
      stdin: { end: () => {} },
      stdout: chunks(""),
      stderr: chunks(""),
      on: (event: string, listener: (error: Error) => void) => {
        if (event === "error")
          setImmediate(() => listener(new Error("ENOENT")));
      },
      kill: () => {},
    } as unknown as AgentProcess;
    assert.deepEqual(await codexModels(broken), []);
  });
});

describe("the models under the chat", () => {
  const codex = [
    { slug: "gpt-6.2-sol", name: "GPT-6.2-Sol" },
    { slug: "gpt-6-luna", name: "GPT-6-Luna" },
  ];

  it("offer Claude's models and ChatGPT's, the one of the settings chosen", () => {
    assert.equal(chatModelValue(DEFAULT_SETTINGS), "claude:");
    const html = chatModelOptions(DEFAULT_SETTINGS, codex, "de");
    assert.match(
      html,
      /<optgroup label="Claude"><option value="claude:" selected>Claude · Standard<\/option>/,
    );
    assert.match(html, /<option value="claude:opus">Claude · Opus<\/option>/);
    assert.match(
      html,
      /<optgroup label="ChatGPT"><option value="codex:">ChatGPT · Standard<\/option><option value="codex:gpt-6.2-sol">ChatGPT · GPT-6.2-Sol<\/option>/,
    );
    const chosen = {
      ...DEFAULT_SETTINGS,
      chatAgent: "codex" as const,
      codexModel: "gpt-6-luna",
    };
    assert.equal(chatModelValue(chosen), "codex:gpt-6-luna");
    assert.match(
      chatModelOptions(chosen, codex),
      /value="codex:gpt-6-luna" selected/,
    );
    // One that the catalog no longer lists stays, under its slug.
    const gone = { ...chosen, codexModel: "gpt-5.6-sol" };
    assert.match(
      chatModelOptions(gone, codex),
      /value="codex:gpt-5.6-sol" selected>ChatGPT · gpt-5.6-sol</,
    );
    // Without Codex, ChatGPT can't be chosen.
    assert.match(
      chatModelOptions(DEFAULT_SETTINGS, null),
      /<option value="codex:" disabled>ChatGPT · needs the Codex app<\/option>/,
    );
  });

  it("change the settings, and say who works", () => {
    assert.deepEqual(chatModelChanges("claude:haiku"), {
      chatAgent: "claude",
      claudeModel: "haiku",
    });
    assert.deepEqual(chatModelChanges("codex:"), {
      chatAgent: "codex",
      codexModel: "",
    });
    assert.deepEqual(chatModelChanges("codex:gpt-6.2-sol"), {
      chatAgent: "codex",
      codexModel: "gpt-6.2-sol",
    });
    assert.equal(chatModelChanges("claude:gpt"), null);
    assert.equal(chatModelChanges("codex:Bad Slug"), null);
    assert.equal(chatModelChanges("other:x"), null);
    assert.equal(
      pictureModelOptions(DEFAULT_SETTINGS, "de"),
      '<option value="chatgpt" selected>ChatGPT · gpt-image-2</option><option value="openai">OpenAI-API · eigener Schlüssel</option>' +
        '<option value="nano-banana-3">Nano Banana 3 · eigener Schlüssel · ≈ 0,034 $ je Bild</option>' +
        '<option value="nano-banana-pro">Nano Banana Pro · eigener Schlüssel · ≈ 0,134 $ je Bild</option>' +
        '<option value="openrouter-nano-banana-3">Nano Banana 3 · OpenRouter · ≈ 0,034 $ je Bild</option>' +
        '<option value="openrouter-nano-banana-pro">Nano Banana Pro · OpenRouter · ≈ 0,134 $ je Bild</option>' +
        '<option value="openrouter-gpt-image">GPT Image 2.6 · OpenRouter</option>' +
        '<option value="off">Keine Bilder</option>',
    );
    assert.match(
      pictureModelOptions({
        ...DEFAULT_SETTINGS,
        pictureModel: "nano-banana-pro",
      }),
      /<option value="nano-banana-pro" selected>Nano Banana Pro · own key · ≈ \$0\.134 each<\/option>/,
    );
    assert.equal(
      chatEffortOptions(DEFAULT_SETTINGS, "de"),
      '<option value="low">Schnell</option><option value="medium" selected>Ausgewogen</option><option value="high">Gründlich</option>',
    );
    assert.match(
      chatEffortOptions({ ...DEFAULT_SETTINGS, chatEffort: "high" }),
      /<option value="high" selected>Thorough</,
    );
    assert.equal(workingText(DEFAULT_SETTINGS, "de"), "Claude Code arbeitet …");
    assert.equal(
      workingText({ ...DEFAULT_SETTINGS, chatAgent: "codex" }),
      "Codex is working…",
    );
  });

  it("are settings that the app checks", () => {
    const { settings, refused } = checkSettings(DEFAULT_SETTINGS, {
      chatAgent: "codex",
      codexModel: "gpt-6.2-sol",
      pictureModel: "off",
    });
    assert.deepEqual(refused, []);
    assert.equal(settings.chatAgent, "codex");
    assert.equal(settings.pictureModel, "off");
    assert.deepEqual(
      checkSettings(DEFAULT_SETTINGS, {
        chatAgent: "gemini",
        codexModel: "rm -rf",
        pictureModel: "dall-e",
      }).refused,
      ["chatAgent", "codexModel", "pictureModel"],
    );
    assert.equal(
      checkSettings(DEFAULT_SETTINGS, { codexModel: 3 }).refused[0],
      "codexModel",
    );
  });
});

/** A process of Codex that prints its lines one by one and stops where it is killed. */
function killableProcess(output: readonly object[]) {
  const run = { prompt: "", killed: false };
  let close: (code: number) => void = () => {};
  const child = {
    stdin: { end: (text: string) => (run.prompt = text) },
    stdout: (async function* () {
      for (const each of output) {
        if (run.killed) {
          break;
        }
        yield `${JSON.stringify(each)}\n`;
      }
      setImmediate(() => close(run.killed ? 1 : 0));
    })(),
    stderr: chunks(""),
    on: (event: string, listener: (code: number) => void) => {
      if (event === "close") {
        close = listener;
      }
    },
    kill: () => (run.killed = true),
  } as unknown as AgentProcess;
  return { child, run };
}

const THREAD = { type: "thread.started", thread_id: "thread-9" };
const BEGIN = { type: "turn.started" };
const CALL = {
  id: "c1",
  type: "mcp_tool_call",
  server: "promptline",
  tool: "get_document",
  arguments: {},
};
const CALLING = { type: "item.started", item: CALL };
const CALLED = {
  type: "item.completed",
  item: {
    ...CALL,
    status: "completed",
    result: { content: [{ type: "text", text: "{}" }] },
  },
};
const message = (text: string) => ({
  type: "item.completed",
  item: { type: "agent_message", text },
});
const END = { type: "turn.completed" };

describe("what the user writes while Codex works", () => {
  const turn = {
    url: "http://x/mcp",
    session: null,
    model: "",
    images: ["/a.png"],
  };

  it("knows where its turn starts and where a tool of Promptline runs", () => {
    const of = (event: object) => progressOf(JSON.stringify(event));
    assert.equal(progressOf("no json"), null);
    assert.equal(of(BEGIN), "turn");
    assert.deepEqual(of(CALLING), { id: "c1", started: true });
    assert.deepEqual(of(CALLED), { id: "c1", started: false });
    assert.equal(
      of({ type: "item.started", item: { ...CALL, server: "x" } }),
      null,
    );
    assert.equal(of({ type: "item.completed" }), null);
    assert.equal(of(END), null);
  });

  it("stops after the tool that runs and goes on in its session with what the user wrote", async () => {
    const steering = new Steering();
    const runs = [
      killableProcess([THREAD, BEGIN, CALLING, CALLED, message("Never"), END]),
      killableProcess([THREAD, BEGIN, message("Blue it is."), END]),
    ];
    const seen: string[][] = [];
    const events: unknown[] = [];
    for await (const event of askCodex(
      (args) => {
        seen.push([...args]);
        return (runs[seen.length - 1] as { child: AgentProcess }).child;
      },
      "Draw a box",
      turn,
      textOf("en"),
      undefined,
      steering,
    )) {
      events.push(event);
      // While the tool runs, it goes on.
      if ((event as { type: string }).type === "tool") {
        steering.add({
          id: "s1",
          prompt: "Make it blue",
          images: ["/agent/blue.png"],
        });
        steering.add({ id: "s2", prompt: "Thanks" });
        assert.equal(runs[0]?.run.killed, false);
      }
    }
    assert.equal(runs[0]?.run.killed, true);
    assert.deepEqual(
      events.map((event) => (event as { type: string }).type),
      [
        "session",
        "tool",
        "tool-result",
        "steered",
        "steered",
        "session",
        "text",
        "done",
      ],
    );
    assert.deepEqual(events[3], { type: "steered", id: "s1" });
    assert.deepEqual(events[4], { type: "steered", id: "s2" });
    assert.deepEqual(events.at(-1), { type: "done", ok: true, text: "" });
    // The call and its end keep one id, of this run.
    const [call, called] = events.slice(1, 3) as { id: string }[];
    assert.match(call?.id ?? "", /^[0-9a-f]{8}-c1$/);
    assert.equal(called?.id, call?.id);
    // The second run goes on in the session, without the pictures of the first, with
    // those of the messages written meanwhile.
    assert.deepEqual(seen[1]?.slice(0, 4), [
      "exec",
      "resume",
      "--image",
      "/agent/blue.png",
    ]);
    assert.ok(seen[1]?.includes("thread-9"));
    assert.ok(!seen[1]?.includes("/a.png"));
    assert.ok(seen[0]?.includes("/a.png"));
    assert.equal(
      runs[1]?.run.prompt,
      steerPrompt(["Make it blue", "Thanks"], true),
    );
  });

  it("waits for its turn to start before it stops it for a message", async () => {
    const steering = new Steering();
    steering.add({ id: "s1", prompt: "Smaller" });
    const runs = [
      killableProcess([THREAD, BEGIN, message("Never"), END]),
      killableProcess([THREAD, BEGIN, message("Smaller now."), END]),
    ];
    let at = 0;
    const events: unknown[] = [];
    for await (const event of askCodex(
      () => (runs[at++] as { child: AgentProcess }).child,
      "Draw",
      turn,
      textOf("en"),
      undefined,
      steering,
    )) {
      events.push(event);
    }
    assert.deepEqual(
      events.map((event) => (event as { type: string }).type),
      ["session", "steered", "session", "text", "done"],
    );
  });

  it("keeps what comes after its turn for a message of its own", async () => {
    const steering = new Steering();
    const { child } = killableProcess([THREAD, BEGIN, message("Done."), END]);
    const events: unknown[] = [];
    for await (const event of askCodex(
      () => child,
      "Draw",
      turn,
      textOf("en"),
      new AbortController().signal,
      steering,
    )) {
      events.push(event);
      if ((event as { type: string }).type === "done") {
        steering.add({ id: "s1", prompt: "Later" });
      }
    }
    assert.equal(events.length, 3);
    assert.equal(steering.waiting, 1);
  });

  it("runs nothing where the stop button comes before it, as while the links or the rollouts are read", async () => {
    for (const early of [true, false]) {
      const stopping = new AbortController();
      if (early) {
        stopping.abort();
      }
      let started = 0;
      const events: unknown[] = [];
      for await (const event of askCodex(
        () => {
          started += 1;
          return killableProcess([THREAD, BEGIN, message("Drawn."), END]).child;
        },
        "Draw",
        turn,
        textOf("en"),
        stopping.signal,
        undefined,
        {
          thread: async () => null,
          latest: async () => {
            stopping.abort();
            return null;
          },
        },
      )) {
        events.push(event);
      }
      assert.equal(started, 0);
      assert.deepEqual(events, [{ type: "done", ok: false, text: "" }]);
    }
  });

  it("goes on with nothing where the stop button ends it too", async () => {
    // Stopped while a tool runs: it ends there.
    for (const stopAt of ["tool", "tool-result"]) {
      const steering = new Steering();
      const stopping = new AbortController();
      const runs = [
        killableProcess([THREAD, BEGIN, CALLING, CALLED, message("x"), END]),
      ];
      let started = 0;
      const events: unknown[] = [];
      for await (const event of askCodex(
        () => {
          started += 1;
          return (runs[0] as { child: AgentProcess }).child;
        },
        "Draw",
        turn,
        textOf("en"),
        stopping.signal,
        steering,
      )) {
        events.push(event);
        const type = (event as { type: string }).type;
        if (type === "tool") {
          steering.add({ id: "s1", prompt: "Blue" });
        }
        if (type === stopAt) {
          stopping.abort();
        }
      }
      assert.equal(started, 1);
      assert.equal(steering.waiting, 1);
      assert.deepEqual(events.at(-1), { type: "done", ok: false, text: "" });
      assert.ok(
        !events.some((event) => (event as { type: string }).type === "steered"),
      );
    }
  });
});

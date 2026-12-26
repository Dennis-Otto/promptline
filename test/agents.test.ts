import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  type AgentProcess,
  agentTurn,
  type ChatEvent,
  CLAUDE_ENVIRONMENT,
  ClaudeChat,
  type ClaudeTurn,
  claudeArgs,
  claudeEnvironment,
  controlAnswer,
  lines,
  mcpConfig,
  parseClaudeLine,
  THOUGHTS,
  toolName,
  userLine,
  withTreeKill,
} from "../src/main/agents/claude.ts";
import {
  type MessageBlock,
  Steering,
  steerPrompt,
} from "../src/main/agents/steer.ts";

const recording = readFileSync(
  "test/fixtures/claude-add-ellipse.jsonl",
  "utf8",
);

async function* chunks(...parts: (string | Buffer)[]) {
  for (const part of parts) {
    yield part;
  }
}

/** A fake of a process of Claude Code that prints its output and ends with its code. */
function fakeProcess(
  stdout: string[],
  code: number | null | Error,
  stderr: string[] = [],
) {
  const prompts: string[] = [];
  const kills: number[] = [];
  const child: AgentProcess = {
    kill: () => {
      kills.push(1);
    },
    stdin: {
      write: () => true,
      end: (text?: string) => prompts.push(text as string),
    },
    stdout: chunks(...stdout),
    stderr: chunks(...stderr),
    on: ((event: string, listener: (value: never) => void) => {
      if (event === "close" && !(code instanceof Error)) {
        setImmediate(() => listener(code as never));
      }
      if (event === "error" && code instanceof Error) {
        setImmediate(() => listener(code as never));
      }
      return child;
    }) as AgentProcess["on"],
  };
  return { child, prompts, kills };
}

async function collect(events: AsyncIterable<ChatEvent>): Promise<ChatEvent[]> {
  const all: ChatEvent[] = [];
  for await (const event of events) {
    all.push(event);
  }
  return all;
}

describe("the stream of Claude Code", () => {
  it("becomes the session, the thinking, the calls of Promptline's tools, their results, the text and the end", () => {
    const events = recording.split("\n").flatMap(parseClaudeLine);
    assert.deepEqual(
      events.map((event) => event.type),
      [
        "session",
        "thinking",
        "thinking",
        "tool",
        "tool-result",
        "text",
        "done",
      ],
    );
    assert.deepEqual(events[0], { type: "session", id: "session-1" });
    const tool = events.find((event) => event.type === "tool");
    assert.deepEqual(tool && { name: tool.name, input: tool.input }, {
      name: "add_shape",
      input: {
        kind: "ellipse",
        x: 60,
        y: 60,
        radiusX: 20,
        radiusY: 20,
        fill: "#ff0000",
      },
    });
    assert.deepEqual(events.at(-1), { type: "done", ok: true, text: "done" });
  });

  it("streams the words of a thought and of the answer, and a call of a tool as it starts", () => {
    const stream = (event: unknown) =>
      parseClaudeLine(JSON.stringify({ type: "stream_event", event }));
    assert.deepEqual(
      stream({
        type: "content_block_delta",
        index: 0,
        delta: { type: "thinking_delta", thinking: "Checking the sizes" },
      }),
      [{ type: "delta", kind: "thinking", text: "Checking the sizes" }],
    );
    assert.deepEqual(
      stream({
        type: "content_block_delta",
        index: 1,
        delta: { type: "text_delta", text: "No, 391 is" },
      }),
      [{ type: "delta", kind: "text", text: "No, 391 is" }],
    );
    assert.deepEqual(
      stream({
        type: "content_block_start",
        index: 2,
        content_block: {
          type: "tool_use",
          id: "t-1",
          name: "mcp__promptline__nest_objects",
          input: {},
        },
      }),
      [{ type: "calling", id: "t-1", name: "nest_objects" }],
    );
    // Its search of the web, by the name that the chat has for it.
    assert.deepEqual(
      stream({
        type: "content_block_start",
        content_block: { type: "tool_use", id: "t-3", name: "WebSearch" },
      }),
      [{ type: "calling", id: "t-3", name: "web_search" }],
    );
    // Neither a tool of another server, nor the rest of the stream.
    assert.deepEqual(
      stream({
        type: "content_block_start",
        content_block: { type: "tool_use", id: "t-2", name: "ToolSearch" },
      }),
      [],
    );
    assert.deepEqual(
      stream({ type: "content_block_start", content_block: { type: "text" } }),
      [],
    );
    assert.deepEqual(
      stream({
        type: "content_block_delta",
        delta: { type: "signature_delta", signature: "" },
      }),
      [],
    );
    assert.deepEqual(
      stream({ type: "content_block_delta", delta: { type: "text_delta" } }),
      [],
    );
    assert.deepEqual(
      stream({
        type: "content_block_delta",
        delta: { type: "thinking_delta" },
      }),
      [],
    );
    assert.deepEqual(stream({ type: "message_stop" }), []);
    assert.deepEqual(parseClaudeLine('{"type":"stream_event"}'), []);
    // The whole thought follows with its words, or without where none are shown.
    assert.deepEqual(
      parseClaudeLine(
        JSON.stringify({
          type: "assistant",
          message: {
            content: [
              {
                type: "thinking",
                thinking: "Checking the sizes.",
                signature: "s",
              },
              { type: "thinking", thinking: 1 },
            ],
          },
        }),
      ),
      [
        { type: "thinking", text: "Checking the sizes." },
        { type: "thinking", text: "" },
      ],
    );
  });

  it("leaves out what the chat doesn't show, and reads errors and plain results", () => {
    assert.deepEqual(parseClaudeLine("not json"), []);
    assert.deepEqual(parseClaudeLine('{"type":"rate_limit_event"}'), []);
    assert.deepEqual(parseClaudeLine('{"type":"assistant"}'), []);
    assert.deepEqual(parseClaudeLine('{"type":"system","subtype":"init"}'), []);
    assert.deepEqual(
      parseClaudeLine(
        '{"type":"result","subtype":"error_max_turns","is_error":true}',
      ),
      [{ type: "done", ok: false, text: "" }],
    );
    assert.deepEqual(
      parseClaudeLine(
        JSON.stringify({
          type: "user",
          message: {
            content: [
              {
                type: "tool_result",
                tool_use_id: "a",
                content: "The document has no object x.",
                is_error: true,
              },
              {
                type: "tool_result",
                tool_use_id: "b",
                content: [{ type: "tool_reference" }],
              },
              { type: "tool_result", tool_use_id: "c", content: 42 },
              { type: "image" },
            ],
          },
        }),
      ),
      [
        {
          type: "tool-result",
          id: "a",
          ok: false,
          text: "The document has no object x.",
        },
      ],
    );
    assert.equal(toolName("mcp__promptline__undo"), "undo");
    assert.equal(toolName("Bash"), "Bash");
  });
});

describe("what Claude Code says of itself", () => {
  const line = (event: object) => parseClaudeLine(JSON.stringify(event));

  it("is that its service doesn't answer and that it sums up a long chat, while it works", () => {
    assert.deepEqual(
      line({
        type: "system",
        subtype: "api_retry",
        attempt: 2,
        max_retries: 10,
        retry_delay_ms: 1224,
        error_status: 529,
        error: "overloaded",
      }),
      [{ type: "status", status: "retry", attempt: 2, most: 10 }],
    );
    assert.deepEqual(line({ type: "system", subtype: "api_retry" }), [
      { type: "status", status: "retry" },
    ]);
    assert.deepEqual(
      line({ type: "system", subtype: "status", status: "compacting" }),
      [{ type: "status", status: "compacting" }],
    );
    for (const rest of [
      { subtype: "status", status: "requesting" },
      { subtype: "compact_boundary" },
      { subtype: "init" },
    ]) {
      assert.deepEqual(line({ type: "system", ...rest }), []);
    }
  });

  it("shows an error of a request once, as the end of the turn", () => {
    const said = "Credit balance is too low";
    assert.deepEqual(
      line({
        type: "assistant",
        error: "billing_error",
        message: { content: [{ type: "text", text: said }] },
      }),
      [],
    );
    assert.deepEqual(
      line({
        type: "result",
        subtype: "success",
        is_error: true,
        result: said,
      }),
      [{ type: "done", ok: false, text: said }],
    );
    // A turn that never began says why in a list.
    assert.deepEqual(
      line({
        type: "result",
        subtype: "error_during_execution",
        is_error: true,
        errors: ["No conversation found with session ID: s", "Again"],
      }),
      [
        {
          type: "done",
          ok: false,
          text: "No conversation found with session ID: s Again",
        },
      ],
    );
  });
});

describe("the end of the process of an agent", () => {
  /** A process that counts how often its own kill ran. */
  function fake(pid?: number) {
    const child = {
      pid,
      killed: 0,
      kill() {
        child.killed += 1;
        return true;
      },
    };
    return child;
  }

  it("ends the process itself outside Windows, once, without calling itself", () => {
    const killed: number[] = [];
    const child = withTreeKill(fake(41), "linux", (pid) => killed.push(pid));
    child.kill();
    assert.equal(child.killed, 1);
    assert.deepEqual(killed, []);
  });

  it("ends the tree that cmd.exe started on Windows, by its pid", () => {
    const killed: number[] = [];
    const child = withTreeKill(fake(42), "win32", (pid) => killed.push(pid));
    child.kill();
    assert.deepEqual(killed, [42]);
    assert.equal(child.killed, 0);
    // One that never started has no pid, and only its own kill.
    const unborn = withTreeKill(fake(), "win32", (pid) => killed.push(pid));
    unborn.kill();
    assert.equal(unborn.killed, 1);
  });
});

describe("the arguments of Claude Code", () => {
  it("give it only the tools of Promptline, and go on with a session", () => {
    const args = claudeArgs("config.json", null);
    assert.deepEqual(args.slice(0, 4), [
      "-p",
      "--output-format",
      "stream-json",
      "--verbose",
    ]);
    assert.ok(args.includes("--strict-mcp-config"));
    assert.equal(args[args.indexOf("--allowedTools") + 1], "mcp__promptline");
    assert.ok(!args.includes("--resume"));
    // None of its own tools and skills but its search for tools, without which it would
    // load every tool of Promptline at once.
    assert.equal(args[args.indexOf("--tools") + 1], "ToolSearch");
    assert.ok(args.includes("--disable-slash-commands"));
    assert.ok(!args.includes("--effort"));
    // Every message as it comes, and the thoughts as summaries, where it knows them.
    assert.ok(args.includes("--include-partial-messages"));
    assert.equal(args[args.indexOf(THOUGHTS) + 1], "summarized");
    assert.ok(
      !claudeArgs("c.json", null, false, "", "", true, false).includes(
        THOUGHTS,
      ),
    );
    // The files of the chat alone, by their folder: no tool is allowed everywhere.
    const reading = claudeArgs(
      "config.json",
      null,
      true,
      "sonnet",
      "low",
      true,
      true,
      false,
      "/data/chat-files",
    );
    assert.equal(reading[reading.indexOf("--add-dir") + 1], "/data/chat-files");
    assert.ok(!args.includes("--add-dir"));
    assert.equal(reading[reading.indexOf("--tools") + 1], "ToolSearch,Read");
    assert.equal(
      reading[reading.indexOf("--allowedTools") + 1],
      "mcp__promptline",
    );
    assert.equal(reading[reading.indexOf("--model") + 1], "sonnet");
    assert.equal(reading[reading.indexOf("--effort") + 1], "low");
    // Its search of the web where the user lets the chat onto it.
    const searching = claudeArgs(
      "c.json",
      null,
      true,
      "",
      "",
      true,
      true,
      true,
    );
    assert.equal(
      searching[searching.indexOf("--tools") + 1],
      "ToolSearch,WebSearch,Read",
    );
    assert.equal(
      searching[searching.indexOf("--allowedTools") + 1],
      "mcp__promptline,WebSearch",
    );
    // The rare tools of Promptline wait behind the search, and the descriptions and the
    // rules of the server come whole.
    assert.deepEqual(CLAUDE_ENVIRONMENT, {
      ENABLE_TOOL_SEARCH: "true",
      CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH: "32768",
      // A long chat is summed up before each step of it reads a million tokens.
      CLAUDE_CODE_AUTO_COMPACT_WINDOW: "200000",
    });
    assert.equal(claudeEnvironment({ PATH: "/bin" }), CLAUDE_ENVIRONMENT);
    // The user's own word on it stands.
    assert.deepEqual(
      claudeEnvironment({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: "500000" }),
      { ...CLAUDE_ENVIRONMENT, CLAUDE_CODE_AUTO_COMPACT_WINDOW: "500000" },
    );
    // What isn't the id of a session is none to go on with.
    assert.deepEqual(
      claudeArgs("config.json", "s 1"),
      claudeArgs("config.json", null),
    );
    assert.deepEqual(claudeArgs("config.json", "s-1").slice(-2), [
      "--resume",
      "s-1",
    ]);
    assert.deepEqual(JSON.parse(mcpConfig("http://127.0.0.1:1/mcp", "t")), {
      mcpServers: {
        promptline: {
          type: "http",
          url: "http://127.0.0.1:1/mcp",
          headers: { Authorization: "Bearer t" },
        },
      },
    });
  });
});

describe("a turn of an agent's process", () => {
  it("sends the prompt on stdin and yields the events, over chunks that split lines", async () => {
    const half = Math.floor(recording.length / 2);
    const { child, prompts } = fakeProcess(
      [recording.slice(0, half), recording.slice(half)],
      0,
    );
    const events = await collect(
      agentTurn(child, "Draw a red circle", parseClaudeLine),
    );
    assert.deepEqual(prompts, ["Draw a red circle"]);
    assert.equal(events.at(-1)?.type, "done");
  });

  it("says why when the process ends without a result, or doesn't start", async () => {
    const failed = fakeProcess(["{}\n"], 1, ["Error: not signed in\n"]);
    assert.deepEqual(
      await collect(agentTurn(failed.child, "x", parseClaudeLine)),
      [
        {
          type: "error",
          message: "Claude Code ended with 1: Error: not signed in.",
        },
      ],
    );
    const silent = fakeProcess([], null);
    assert.deepEqual(
      await collect(agentTurn(silent.child, "x", parseClaudeLine)),
      [{ type: "error", message: "Claude Code ended with -1." }],
    );
    const missing = fakeProcess([], new Error("spawn claude ENOENT"));
    const [event] = await collect(
      agentTurn(missing.child, "x", parseClaudeLine),
    );
    assert.match(
      (event as { message: string }).message,
      /^Claude Code didn't start: spawn claude ENOENT\.$/,
    );
  });

  it("ends the process when the stop button asks, as a turn that wasn't done", async () => {
    const stopped = fakeProcess(
      [
        '{"type":"assistant","message":{"content":[{"type":"text","text":"Half"}]}}\n',
      ],
      143,
    );
    const stop = new AbortController();
    const events: ChatEvent[] = [];
    for await (const event of agentTurn(
      stopped.child,
      "x",
      parseClaudeLine,
      undefined,
      stop.signal,
    )) {
      events.push(event);
      stop.abort();
    }
    assert.equal(stopped.kills.length, 1);
    assert.deepEqual(events, [
      { type: "text", text: "Half" },
      { type: "done", ok: false, text: "" },
    ]);
    // A turn that ends by itself leaves the signal alone.
    const ended = fakeProcess([`${recording}\n`], 0);
    const unused = new AbortController();
    await collect(
      agentTurn(ended.child, "x", parseClaudeLine, undefined, unused.signal),
    );
    unused.abort();
    assert.equal(ended.kills.length, 0);
  });

  it("splits lines, also the last one without its newline", async () => {
    const all: string[] = [];
    for await (const line of lines(chunks("a\nb", "c\n\n", Buffer.from("d")))) {
      all.push(line);
    }
    assert.deepEqual(all, ["a", "bc", "d"]);
  });
});

/**
 * A fake of a process of Claude Code that stays: each line on its stdin gets the lines
 * that answer it, until it ends by itself, by kill, or by the end of its input.
 */
function liveProcess(
  answer: (row: Record<string, unknown>) => string[],
  stderr: string[] = [],
) {
  const written: Record<string, unknown>[] = [];
  const queue: string[] = [];
  const closing: ((code: number | null) => void)[] = [];
  let wake: (() => void) | null = null;
  let over = false;
  const state = { kills: 0 };
  const end = (code: number | null) => {
    over = true;
    wake?.();
    for (const listener of closing) {
      setImmediate(() => listener(code));
    }
  };
  async function* stdout(): AsyncGenerator<string> {
    for (;;) {
      while (queue.length > 0) {
        yield queue.shift() as string;
      }
      if (over) {
        return;
      }
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
      wake = null;
    }
  }
  const child = {
    kill: () => {
      state.kills += 1;
      end(143);
    },
    stdin: {
      write: (text: string) => {
        const row = JSON.parse(text) as Record<string, unknown>;
        written.push(row);
        // An ended process answers nothing.
        if (!over) {
          queue.push(...answer(row).map((line) => `${line}\n`));
        }
        wake?.();
        return true;
      },
      end: () => end(0),
    },
    stdout: stdout(),
    stderr: chunks(...stderr),
    on: (event: string, listener: (code: number | null) => void) => {
      if (event === "close") {
        closing.push(listener);
      }
      return child;
    },
  };
  return { child: child as unknown as AgentProcess, written, state, end };
}

/** The text of a message that a line of the input of Claude Code carries. */
function said(row: Record<string, unknown> | undefined): string {
  const message = row?.message as { content: { text: string }[] } | undefined;
  return message?.content[0]?.text ?? "";
}

const recorded = recording.trim().split("\n");
const TURN: ClaudeTurn = {
  command: "claude",
  configFile: "mcp.json",
  session: null,
  read: false,
  model: "",
  effort: "medium",
};

/** A chat whose processes answer each message with the recording, and each request for a model as `taken` says. */
function chatWith(
  taken: (model: string) => boolean | null = () => true,
  wait = 20,
) {
  const started: { args: readonly string[]; command: string }[] = [];
  const processes: ReturnType<typeof liveProcess>[] = [];
  const chat = new ClaudeChat((args, command) => {
    started.push({ args, command });
    const made = liveProcess((row) => {
      if (row.type === "user") {
        return recorded;
      }
      const request = row.request as { model: string };
      const answer = taken(request.model);
      return answer === null
        ? []
        : [
            JSON.stringify({
              type: "control_response",
              response: {
                subtype: answer ? "success" : "error",
                request_id: row.request_id,
              },
            }),
          ];
    });
    processes.push(made);
    return made.child;
  }, wait);
  return { chat, started, processes };
}

describe("the lines of an agent", () => {
  /** The lines of a text whose bytes come in chunks of a size. */
  const inChunks = async (text: string, size: number) => {
    const bytes = Buffer.from(text);
    const read: string[] = [];
    const chunked = async function* () {
      for (let at = 0; at < bytes.length; at += size) {
        yield bytes.subarray(at, at + size);
      }
    };
    for await (const line of lines(chunked())) {
      read.push(line);
    }
    return read;
  };

  it("keep their letters wherever a chunk ends, also in the middle of one", async () => {
    const said = ["Größe für 3 Flächen – fertig 🦊", "", "  ", "Ä", "end"];
    for (let size = 1; size < 40; size += 1) {
      assert.deepEqual(
        await inChunks(said.join("\n"), size),
        ["Größe für 3 Flächen – fertig 🦊", "Ä", "end"],
        `chunks of ${size} bytes`,
      );
      assert.deepEqual(await inChunks(`${said.join("\n")}\n`, size), [
        "Größe für 3 Flächen – fertig 🦊",
        "Ä",
        "end",
      ]);
    }
    // A stream that ends in the middle of a letter says so in its place.
    const cut = Buffer.from("aß").subarray(0, 2);
    const read: string[] = [];
    for await (const line of lines(chunks(cut))) {
      read.push(line);
    }
    assert.deepEqual(read, ["a\ufffd"]);
    assert.deepEqual(await inChunks("", 1), []);
  });
});

describe("the chat with Claude Code in one process", () => {
  it("keeps one process for the messages of a chat, each a line of its input", async () => {
    const { chat, started, processes } = chatWith();
    const first = await collect(chat.turn("Draw a red circle", TURN));
    assert.equal(first.at(-1)?.type, "done");
    assert.deepEqual(first[0], { type: "session", id: "session-1" });
    assert.deepEqual(started[0]?.args.slice(0, 5), [
      "-p",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
    ]);
    assert.equal(started[0]?.command, "claude");
    assert.ok(!started[0]?.args.includes("--resume"));
    // The next message of the chat goes to the same process, in its session.
    await collect(
      chat.turn("And a blue one", { ...TURN, session: "session-1" }),
    );
    assert.equal(started.length, 1);
    assert.deepEqual(processes[0]?.written.map(said), [
      "Draw a red circle",
      "And a blue one",
    ]);
    assert.equal(
      userLine("Hi"),
      `${JSON.stringify({
        type: "user",
        message: { role: "user", content: [{ type: "text", text: "Hi" }] },
        parent_tool_use_id: null,
        session_id: "",
      })}\n`,
    );
  });

  it("says the last words of a process that ended, however many it said before", async () => {
    const words = Array.from({ length: 70 }, (_, at) => `word ${at + 1}\n`);
    const made = liveProcess(() => {
      setImmediate(() => made.end(1));
      return [];
    }, words);
    const chat = new ClaudeChat(() => made.child, 20);
    const events = await collect(chat.turn("x", TURN));
    const why = JSON.stringify(events);
    assert.match(why, /word 70/);
    assert.doesNotMatch(why, /word 1\\n|word 1"/);
  });

  it("asks the process for another model, and starts a new one where it doesn't take it", async () => {
    const answers: (boolean | null)[] = [true, false, null];
    const { chat, started, processes } = chatWith(
      () => answers.shift() as boolean | null,
    );
    const go = (model: string) =>
      collect(chat.turn("x", { ...TURN, session: "session-1", model }));
    await go("opus");
    // Taken: the same process goes on in Sonnet.
    await go("sonnet");
    assert.equal(started.length, 1);
    assert.deepEqual(processes[0]?.written[1], {
      type: "control_request",
      request_id: "model-1",
      request: { subtype: "set_model", model: "sonnet" },
    });
    // Refused: a new process starts in the session with the model.
    await go("haiku");
    assert.equal(started.length, 2);
    assert.equal(processes[0]?.state.kills, 1);
    const second = started[1]?.args ?? [];
    assert.equal(second[second.indexOf("--model") + 1], "haiku");
    assert.deepEqual(second.slice(-2), ["--resume", "session-1"]);
    // No answer in time: a new one again.
    await go("opus");
    assert.equal(started.length, 3);
    // The default of Claude Code has no alias to ask for: a new process.
    await go("");
    assert.equal(started.length, 4);
    assert.ok(!started[3]?.args.includes("--model"));
  });

  it("doesn't wait for the answer to another model once the user stops", async () => {
    // Long enough that only the stop can end the wait.
    const { chat, processes } = chatWith(() => null, 60_000);
    await collect(chat.turn("x", { ...TURN, model: "opus" }));
    const stop = new AbortController();
    const stopped = collect(
      chat.turn(
        "y",
        { ...TURN, session: "session-1", model: "sonnet" },
        undefined,
        stop.signal,
      ),
    );
    await new Promise((resolve) => setImmediate(resolve));
    stop.abort();
    assert.deepEqual((await stopped).at(-1), {
      type: "done",
      ok: false,
      text: "",
    });
    assert.deepEqual(processes.at(-1)?.written ?? [], []);
    chat.close();
  });

  it("hands a message to a new process where the one that waited ended just then", async () => {
    const { chat, started, processes } = chatWith();
    await collect(chat.turn("x", TURN));
    // It ends, and the message comes before the app hears of it.
    processes[0]?.end(0);
    const events = await collect(
      chat.turn("y", { ...TURN, session: "session-1" }),
    );
    assert.equal(events.at(-1)?.type, "done");
    assert.equal(started.length, 2);
    assert.deepEqual(started[1]?.args.slice(-2), ["--resume", "session-1"]);
    assert.deepEqual(processes[1]?.written.map(said), ["y"]);
  });

  it("starts the process ahead of the message, which then goes to it at once", async () => {
    const { chat, started, processes } = chatWith();
    chat.warm({ ...TURN, session: "session-1", model: "opus" });
    assert.equal(started.length, 1);
    assert.equal(chat.running, true);
    assert.equal(processes[0]?.written.length, 0);
    const args = started[0]?.args ?? [];
    assert.equal(args[args.indexOf("--model") + 1], "opus");
    assert.deepEqual(args.slice(-2), ["--resume", "session-1"]);
    // Asked again, as the user clicks into the field again: the same process waits.
    chat.warm({ ...TURN, session: "session-1", model: "opus" });
    assert.equal(started.length, 1);
    // The message takes it, another model by a request, without a new process.
    const events = await collect(
      chat.turn("y", { ...TURN, session: "session-1", model: "haiku" }),
    );
    assert.equal(events.at(-1)?.type, "done");
    assert.equal(started.length, 1);
    assert.deepEqual(
      processes[0]?.written.map((row) => row.type),
      ["control_request", "user"],
    );
    // Another chat, as of another tab, gets a process of its own; the one before ends.
    chat.warm({ ...TURN, session: "other" });
    assert.equal(started.length, 2);
    assert.equal(processes[0]?.state.kills, 1);
    assert.deepEqual(started[1]?.args.slice(-2), ["--resume", "other"]);
  });

  it("starts nothing ahead while a turn runs", async () => {
    const { chat, started } = chatWith();
    const turn = chat.turn("x", TURN);
    const first = await turn.next();
    assert.equal(first.value?.type, "session");
    chat.warm({ ...TURN, effort: "low" });
    assert.equal(started.length, 1);
    await collect(turn);
    // Once it is done, a turn of another pace starts its process ahead.
    chat.warm({ ...TURN, session: "session-1", effort: "low" });
    assert.equal(started.length, 2);
  });

  it("hands the message to a new process where the one started ahead ended meanwhile", async () => {
    const { chat, started, processes } = chatWith();
    chat.warm(TURN);
    processes[0]?.end(0);
    const events = await collect(chat.turn("x", TURN));
    assert.equal(events.at(-1)?.type, "done");
    assert.equal(started.length, 2);
    assert.deepEqual(processes[1]?.written.map(said), ["x"]);
  });

  it("starts none ahead again where the one started ahead ended before its message", async () => {
    const { chat, started, processes } = chatWith();
    chat.warm(TURN);
    processes[0]?.end(1);
    await new Promise((resolve) => setImmediate(resolve));
    // Asked again ahead, as where Claude Code isn't installed: no new one.
    chat.warm(TURN);
    assert.equal(started.length, 1);
    // Another pace starts one ahead all the same, and the message one of its own.
    chat.warm({ ...TURN, effort: "low" });
    assert.equal(started.length, 2);
    const events = await collect(chat.turn("x", TURN));
    assert.equal(events.at(-1)?.type, "done");
    assert.equal(started.length, 3);
  });

  it("starts a new one where a process ends while it is asked for a model", async () => {
    const { chat, started, processes } = chatWith(() => null);
    await collect(
      chat.turn("x", { ...TURN, session: "session-1", model: "opus" }),
    );
    const asking = collect(
      chat.turn("y", { ...TURN, session: "session-1", model: "sonnet" }),
    );
    setImmediate(() => processes[0]?.end(1));
    await asking;
    assert.equal(started.length, 2);
  });

  it("starts a new process where the pace, the files or the session of the chat change", async () => {
    const { chat, started } = chatWith();
    await collect(chat.turn("x", TURN));
    await collect(
      chat.turn("x", { ...TURN, session: "session-1", effort: "low" }),
    );
    assert.equal(started.length, 2);
    const paced = started[1]?.args ?? [];
    assert.equal(paced[paced.indexOf("--effort") + 1], "low");
    assert.deepEqual(paced.slice(-2), ["--resume", "session-1"]);
    await collect(
      chat.turn("x", {
        ...TURN,
        session: "session-1",
        effort: "low",
        read: true,
      }),
    );
    assert.equal(started.length, 3);
    // Another chat, such as that of another project, goes on with its own session.
    await collect(
      chat.turn("x", { ...TURN, session: "other", effort: "low", read: true }),
    );
    assert.equal(started.length, 4);
    assert.deepEqual(started[3]?.args.slice(-2), ["--resume", "other"]);
  });

  it("says why when the process ends without a result or doesn't start, and starts anew", async () => {
    const started: string[] = [];
    let failing = true;
    const chat = new ClaudeChat(() => {
      started.push("claude");
      if (!failing) {
        return liveProcess(() => recorded).child;
      }
      const made = liveProcess(() => [], ["Error: not signed in"]);
      setImmediate(() => made.end(1));
      return made.child;
    });
    assert.deepEqual(await collect(chat.turn("x", TURN)), [
      {
        type: "error",
        message: "Claude Code ended with 1: Error: not signed in.",
      },
    ]);
    failing = false;
    assert.equal((await collect(chat.turn("x", TURN))).at(-1)?.type, "done");
    assert.equal(started.length, 2);
    // One that ends without a word.
    const silent = new ClaudeChat(() => {
      const made = liveProcess(() => []);
      setImmediate(() => made.end(null));
      return made.child;
    });
    assert.deepEqual(await collect(silent.turn("x", TURN)), [
      { type: "error", message: "Claude Code ended with -1." },
    ]);
    // A command that doesn't start.
    const missing = new ClaudeChat(() => {
      const made = liveProcess(() => []);
      const child = made.child as unknown as {
        on: (event: string, listener: (value: unknown) => void) => unknown;
      };
      const on = child.on;
      child.on = (event, listener) => {
        if (event === "error") {
          setImmediate(() => {
            listener(new Error("spawn claude ENOENT"));
            made.end(null);
          });
          return child;
        }
        return on(event, () => {});
      };
      return made.child;
    });
    const [event] = await collect(missing.turn("x", TURN));
    assert.match(
      (event as { message: string }).message,
      /^Claude Code didn't start: spawn claude ENOENT\.$/,
    );
  });

  it("goes on without the summaries of the thoughts where Claude Code doesn't know them", async () => {
    const started: (readonly string[])[] = [];
    const chat = new ClaudeChat((args) => {
      started.push(args);
      if (!args.includes(THOUGHTS)) {
        return liveProcess(() => recorded).child;
      }
      const made = liveProcess(
        () => [],
        [`error: unknown option '${THOUGHTS}'`],
      );
      setImmediate(() => made.end(1));
      return made.child;
    });
    assert.equal((await collect(chat.turn("x", TURN))).at(-1)?.type, "done");
    assert.equal(started.length, 2);
    // And stays without them.
    chat.close();
    assert.equal((await collect(chat.turn("y", TURN))).at(-1)?.type, "done");
    assert.equal(started.length, 3);
    assert.ok(!started[2]?.includes(THOUGHTS));
  });

  it("ends the process when the stop button asks, and goes on in a new one", async () => {
    const half = [
      '{"type":"assistant","message":{"content":[{"type":"text","text":"Half"}]}}',
    ];
    const made: ReturnType<typeof liveProcess>[] = [];
    const args: (readonly string[])[] = [];
    const chat = new ClaudeChat((given) => {
      args.push(given);
      const each = liveProcess(() => (made.length === 1 ? half : recorded));
      made.push(each);
      return each.child;
    });
    const stop = new AbortController();
    const events: ChatEvent[] = [];
    for await (const event of chat.turn(
      "x",
      { ...TURN, session: "s-0" },
      undefined,
      stop.signal,
    )) {
      events.push(event);
      stop.abort();
    }
    assert.equal(made[0]?.state.kills, 1);
    assert.deepEqual(events, [
      { type: "text", text: "Half" },
      { type: "done", ok: false, text: "" },
    ]);
    await collect(chat.turn("x", { ...TURN, session: "s-0" }));
    assert.equal(made.length, 2);
    assert.deepEqual(args[1]?.slice(-2), ["--resume", "s-0"]);
    // A stop before the turn starts starts nothing.
    const early = new AbortController();
    early.abort();
    assert.deepEqual(
      await collect(chat.turn("x", TURN, undefined, early.signal)),
      [{ type: "done", ok: false, text: "" }],
    );
    assert.equal(made.length, 2);
    // The app ends the process that waits as it quits, once.
    chat.close();
    chat.close();
    assert.equal(made[1]?.state.kills, 1);
  });

  it("sends nothing of a message that is stopped while its process takes another model or the one before runs", async () => {
    const stop = new AbortController();
    const made = liveProcess((row) => {
      if (row.type === "user") {
        return recorded;
      }
      // The stop button comes while Claude Code still takes the model.
      stop.abort();
      return [
        JSON.stringify({
          type: "control_response",
          response: { subtype: "success", request_id: row.request_id },
        }),
      ];
    });
    let spawned = 0;
    const chat = new ClaudeChat(() => {
      spawned += 1;
      return made.child;
    });
    const asked = () => made.written.filter((row) => row.type === "user");
    chat.warm({ ...TURN, model: "opus" });
    const haiku = { ...TURN, model: "haiku" };
    const stopped = [{ type: "done", ok: false, text: "" }];
    assert.deepEqual(
      await collect(chat.turn("Draw", haiku, undefined, stop.signal)),
      stopped,
    );
    assert.equal(asked().length, 0);
    // The process got nothing of it, and takes the next message.
    assert.equal(made.state.kills, 0);
    const waiting = new AbortController();
    const both = Promise.all([
      collect(chat.turn("Draw a box", haiku)),
      collect(chat.turn("And a lid", haiku, undefined, waiting.signal)),
    ]);
    waiting.abort();
    const [first, second] = await both;
    assert.equal(first.at(-1)?.type, "done");
    assert.deepEqual(second, stopped);
    assert.equal(spawned, 1);
    assert.equal(asked().length, 1);
  });

  it("hands a stopped message to no new process, though the one that waited said nothing yet", async () => {
    let users = 0;
    const made = liveProcess((row) =>
      row.type === "user" && users++ === 0 ? recorded : [],
    );
    let spawned = 0;
    const chat = new ClaudeChat(() => {
      spawned += 1;
      return made.child;
    }, 20);
    await collect(chat.turn("x", TURN));
    const stop = new AbortController();
    const asking = collect(
      chat.turn("y", { ...TURN, session: "session-1" }, undefined, stop.signal),
    );
    setImmediate(() => stop.abort());
    assert.deepEqual(await asking, [{ type: "done", ok: false, text: "" }]);
    assert.equal(made.state.kills, 1);
    assert.equal(spawned, 1);
  });

  it("starts one process for messages that come at once, the second after the first", async () => {
    const { chat, started, processes } = chatWith();
    const turn = { ...TURN, session: "session-1" };
    const [first, second] = await Promise.all([
      collect(chat.turn("x", turn)),
      collect(chat.turn("y", turn)),
    ]);
    assert.equal(first.at(-1)?.type, "done");
    assert.equal(second.at(-1)?.type, "done");
    assert.equal(started.length, 1);
    assert.deepEqual(processes[0]?.written.map(said), ["x", "y"]);
  });

  it("ends its process and waits until it ended, or a while", async () => {
    const { chat, processes } = chatWith();
    assert.equal(chat.running, false);
    await chat.end();
    await collect(chat.turn("x", TURN));
    assert.equal(chat.running, true);
    await chat.end(1000);
    assert.equal(chat.running, false);
    assert.equal(processes[0]?.state.kills, 1);
    // A process that doesn't end is waited for only so long.
    const stuck = liveProcess(() => recorded);
    const waiting = new ClaudeChat(() => ({ ...stuck.child, kill: () => {} }));
    await collect(waiting.turn("x", TURN));
    // Of two timers of one process, the shorter one rings first however busy it is.
    const late = new Promise((resolve) => {
      setTimeout(resolve, 1000, "late").unref();
    });
    assert.equal(await Promise.race([waiting.end(20), late]), undefined);
    assert.equal(waiting.running, false);
  });

  it("reads the answer of a request of the protocol", () => {
    const answer = (subtype: string, id: string) =>
      JSON.stringify({
        type: "control_response",
        response: { subtype, request_id: id },
      });
    assert.equal(controlAnswer(answer("success", "m-1"), "m-1"), true);
    assert.equal(controlAnswer(answer("error", "m-1"), "m-1"), false);
    assert.equal(controlAnswer(answer("success", "m-2"), "m-1"), null);
    assert.equal(controlAnswer('{"type":"system"}', "m-1"), null);
    assert.equal(controlAnswer("not json", "m-1"), null);
  });
});

/** Lines of Claude Code for the turns that the user steers. */
const line = (event: object) => JSON.stringify(event);
const INIT = line({ type: "system", subtype: "init", session_id: "s-1" });
const replayOf = (row: Record<string, unknown>) =>
  line({ ...row, isReplay: true });
const TOOL = line({
  type: "assistant",
  message: {
    content: [
      {
        type: "tool_use",
        id: "t1",
        name: "mcp__promptline__get_document",
        input: {},
      },
    ],
  },
});
const TOOL_DONE = line({
  type: "user",
  message: {
    content: [{ type: "tool_result", tool_use_id: "t1", content: "{}" }],
  },
});
const say = (words: string) =>
  line({
    type: "assistant",
    message: { content: [{ type: "text", text: words }] },
  });
const RESULT = line({ type: "result", subtype: "success", result: "ok" });

describe("what the user writes while Claude Code works", () => {
  it("says again each message that it reads, where the process stays", () => {
    assert.ok(
      claudeArgs("c.json", null, false, "", "", true).includes(
        "--replay-user-messages",
      ),
    );
    assert.ok(!claudeArgs("c.json", null).includes("--replay-user-messages"));
    assert.deepEqual(
      parseClaudeLine(replayOf({ type: "user", message: { content: [] } })),
      [{ type: "steered", id: "" }],
    );
  });

  it("gives it to the turn that runs, which reads it after the tool and goes on", async () => {
    const steering = new Steering();
    let rows = 0;
    const made = liveProcess((row) => {
      rows += 1;
      return rows === 1
        ? [INIT, replayOf(row), TOOL]
        : [TOOL_DONE, replayOf(row), say("Blue it is."), RESULT];
    });
    const chat = new ClaudeChat(() => made.child);
    const events: ChatEvent[] = [];
    for await (const event of chat.turn(
      "Draw a box",
      TURN,
      undefined,
      undefined,
      steering,
    )) {
      events.push(event);
      if (event.type === "tool") {
        steering.add({ id: "s1", prompt: "Make it blue" });
      }
    }
    assert.deepEqual(
      events.map((event) => event.type),
      ["session", "tool", "tool-result", "steered", "text", "done"],
    );
    assert.deepEqual(events[3], { type: "steered", id: "s1" });
    assert.deepEqual(made.written.map(said), [
      "Draw a box",
      steerPrompt(["Make it blue"]),
    ]);
    // What comes after the turn waits for a message of its own.
    steering.add({ id: "s2", prompt: "Later" });
    assert.equal(made.written.length, 2);
    assert.equal(steering.waiting, 1);
  });

  it("gives a note of Promptline as it is, not as words of the user", async () => {
    const steering = new Steering();
    let rows = 0;
    const made = liveProcess((row) => {
      rows += 1;
      return rows === 1
        ? [INIT, replayOf(row), TOOL]
        : [TOOL_DONE, replayOf(row), say("Kept."), RESULT];
    });
    const chat = new ClaudeChat(() => made.child);
    for await (const event of chat.turn(
      "Draw a box",
      TURN,
      undefined,
      undefined,
      steering,
    )) {
      if (event.type === "tool") {
        steering.add({
          id: "n1",
          prompt: "(A note of Promptline)",
          note: true,
        });
      }
    }
    assert.deepEqual(made.written.map(said), [
      "Draw a box",
      "(A note of Promptline)",
    ]);
  });

  it("gives it with its files as parts of it, as a message of a turn may come with them", async () => {
    const picture: MessageBlock = {
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: "/9g=" },
    };
    const note: MessageBlock = {
      type: "document",
      source: { type: "text", media_type: "text/plain", data: "a;b" },
      title: "d.csv",
    };
    const steering = new Steering();
    let rows = 0;
    const made = liveProcess((row) => {
      rows += 1;
      return rows === 1
        ? [INIT, replayOf(row), TOOL]
        : [TOOL_DONE, replayOf(row), say("Seen."), RESULT];
    });
    const chat = new ClaudeChat(() => made.child);
    for await (const event of chat.turn(
      "Look at this",
      TURN,
      undefined,
      undefined,
      steering,
      [picture],
    )) {
      if (event.type === "tool") {
        steering.add({ id: "s1", prompt: "And this", blocks: [note] });
      }
    }
    const contents = made.written.map(
      (row) => (row.message as { content: unknown[] }).content,
    );
    assert.deepEqual(contents, [
      [{ type: "text", text: "Look at this" }, picture],
      [{ type: "text", text: steerPrompt(["And this"]) }, note],
    ]);
  });

  it("goes on past a result that came before it read what the user wrote", async () => {
    const steering = new Steering();
    let rows = 0;
    const made = liveProcess((row) => {
      rows += 1;
      return rows === 1
        ? [INIT, replayOf(row), say("Done."), RESULT]
        : [INIT, replayOf(row), say("Blue now."), RESULT];
    });
    const chat = new ClaudeChat(() => made.child);
    const events: ChatEvent[] = [];
    for await (const event of chat.turn(
      "Draw a box",
      TURN,
      undefined,
      undefined,
      steering,
    )) {
      events.push(event);
      if (event.type === "text" && event.text === "Done.") {
        steering.add({ id: "s1", prompt: "Make it blue" });
      }
    }
    assert.deepEqual(
      events.map((event) => event.type),
      ["session", "text", "session", "steered", "text", "done"],
    );
    assert.equal(events.filter((event) => event.type === "done").length, 1);
  });

  it("keeps it for a message of its own where Claude Code doesn't say again what it reads", async () => {
    const steering = new Steering();
    const made = liveProcess(() => [INIT, say("x"), RESULT]);
    const chat = new ClaudeChat(() => made.child);
    for await (const event of chat.turn(
      "Draw",
      TURN,
      undefined,
      undefined,
      steering,
    )) {
      if (event.type === "text") {
        steering.add({ id: "s1", prompt: "Make it blue" });
      }
    }
    assert.deepEqual(made.written.map(said), ["Draw"]);
    assert.equal(steering.waiting, 1);
  });

  it("gives a new process again what the one that ended didn't read", async () => {
    const steering = new Steering();
    const processes: ReturnType<typeof liveProcess>[] = [];
    const chat = new ClaudeChat(() => {
      const first = processes.length === 0;
      const made = liveProcess((row) => {
        if (first) {
          if (said(row) === "First") {
            return [INIT, replayOf(row), say("ok"), RESULT];
          }
          // It reads the second message, and ends before a word of it.
          if (said(row) === "Second") {
            setImmediate(() => made.end(0));
            return [replayOf(row)];
          }
          return [];
        }
        return said(row) === "Second"
          ? [INIT, replayOf(row), TOOL]
          : [TOOL_DONE, replayOf(row), say("Blue"), RESULT];
      });
      processes.push(made);
      return made.child;
    });
    await collect(chat.turn("First", TURN));
    steering.add({ id: "s1", prompt: "Make it blue" });
    const events = await collect(
      chat.turn(
        "Second",
        { ...TURN, session: "s-1" },
        undefined,
        undefined,
        steering,
      ),
    );
    assert.equal(processes.length, 2);
    assert.deepEqual(processes[1]?.written.map(said), [
      "Second",
      steerPrompt(["Make it blue"]),
    ]);
    assert.deepEqual(
      events.map((event) => event.type),
      ["session", "tool", "tool-result", "steered", "text", "done"],
    );
    assert.deepEqual(events[3], { type: "steered", id: "s1" });
  });

  it("says of a message it reads that the chat didn't give it, without an id", async () => {
    const made = liveProcess((row) => [
      INIT,
      replayOf(row),
      replayOf(row),
      say("x"),
      RESULT,
    ]);
    const chat = new ClaudeChat(() => made.child);
    const events = await collect(chat.turn("Draw", TURN));
    assert.deepEqual(events[1], { type: "steered", id: "" });
  });
});

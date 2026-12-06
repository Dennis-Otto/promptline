import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  type AgentProcess,
  askClaude,
  type ChatEvent,
  CLAUDE_ENVIRONMENT,
  claudeArgs,
  lines,
  mcpConfig,
  parseClaudeLine,
  toolName,
} from "../src/main/agents/claude.ts";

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
    stdin: { end: (text: string) => prompts.push(text) },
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
    // None of its own tools and skills, which would only make each request longer.
    assert.equal(args[args.indexOf("--tools") + 1], "");
    assert.ok(args.includes("--disable-slash-commands"));
    assert.ok(!args.includes("--effort"));
    const reading = claudeArgs("config.json", null, true, "sonnet", "low");
    assert.equal(reading[reading.indexOf("--tools") + 1], "Read");
    assert.equal(
      reading[reading.indexOf("--allowedTools") + 1],
      "mcp__promptline,Read",
    );
    assert.equal(reading[reading.indexOf("--model") + 1], "sonnet");
    assert.equal(reading[reading.indexOf("--effort") + 1], "low");
    // The tools of Promptline come at once, without a search for them first.
    assert.deepEqual(CLAUDE_ENVIRONMENT, { ENABLE_TOOL_SEARCH: "false" });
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

describe("askClaude", () => {
  it("sends the prompt on stdin and yields the events, over chunks that split lines", async () => {
    const half = Math.floor(recording.length / 2);
    const { child, prompts } = fakeProcess(
      [recording.slice(0, half), recording.slice(half)],
      0,
    );
    let args: readonly string[] = [];
    const events = await collect(
      askClaude(
        (given) => {
          args = given;
          return child;
        },
        "Draw a red circle",
        "config.json",
        "s-0",
      ),
    );
    assert.deepEqual(prompts, ["Draw a red circle"]);
    assert.deepEqual(args.slice(-2), ["--resume", "s-0"]);
    assert.equal(events.at(-1)?.type, "done");
  });

  it("says why when Claude Code ends without a result, or doesn't start", async () => {
    const failed = fakeProcess(["{}\n"], 1, ["Error: not signed in\n"]);
    assert.deepEqual(
      await collect(askClaude(() => failed.child, "x", "c", null)),
      [
        {
          type: "error",
          message: "Claude Code ended with 1: Error: not signed in.",
        },
      ],
    );
    const silent = fakeProcess([], null);
    assert.deepEqual(
      await collect(askClaude(() => silent.child, "x", "c", null)),
      [{ type: "error", message: "Claude Code ended with -1." }],
    );
    const missing = fakeProcess([], new Error("spawn claude ENOENT"));
    const [event] = await collect(
      askClaude(() => missing.child, "x", "c", null),
    );
    assert.match(
      (event as { message: string }).message,
      /didn't start \(spawn claude ENOENT\)\. Install it/,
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
    for await (const event of askClaude(
      () => stopped.child,
      "x",
      "c",
      null,
      undefined,
      false,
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
      askClaude(
        () => ended.child,
        "x",
        "c",
        null,
        undefined,
        false,
        unused.signal,
      ),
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

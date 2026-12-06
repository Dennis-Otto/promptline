/**
 * The bridge to Claude Code, as docs/decisions/0004-the-agents-are-the-command-line-tools-of-the-user.md
 * decides: the `claude` that the user installed and signed in to, started as a process
 * of its own for each message, with the MCP server of Promptline as its only tools.
 * The prompt goes in on stdin, never on the command line, and its stream of JSON
 * comes back as the events of the chat.
 */

import { type Text, textOf } from "../../shared/i18n.ts";

/** What the chat shows of a turn of an agent. */
export type ChatEvent =
  | { readonly type: "session"; readonly id: string }
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "thinking" }
  | {
      readonly type: "tool";
      readonly id: string;
      readonly name: string;
      readonly input: unknown;
    }
  | {
      readonly type: "tool-result";
      readonly id: string;
      readonly ok: boolean;
      readonly text: string;
    }
  | { readonly type: "done"; readonly ok: boolean; readonly text: string }
  | { readonly type: "error"; readonly message: string }
  /** After a turn: how many steps the agent made, which the chat keeps or takes back. */
  | { readonly type: "changes"; readonly count: number };

/** The name of the MCP server of Promptline in the configuration of the agent. */
export const SERVER = "promptline";
const PREFIX = `mcp__${SERVER}__`;

/** The tool's own name, without the prefix that Claude Code gives the tools of a server. */
export function toolName(name: string): string {
  return name.startsWith(PREFIX) ? name.slice(PREFIX.length) : name;
}

function contentText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === "object" && "text" in part
          ? String(part.text)
          : "",
      )
      .join("");
  }
  return "";
}

/**
 * The events of the chat in one line of the stream of Claude Code; none for a line
 * that it doesn't know, such as a limit of the plan or a summary, or that is no JSON.
 */
export function parseClaudeLine(line: string): ChatEvent[] {
  let event: Record<string, unknown>;
  try {
    event = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return [];
  }
  if (
    event.type === "system" &&
    event.subtype === "init" &&
    typeof event.session_id === "string"
  ) {
    return [{ type: "session", id: event.session_id }];
  }
  if (event.type === "result") {
    return [
      {
        type: "done",
        ok: event.is_error !== true && event.subtype === "success",
        text: String(event.result ?? ""),
      },
    ];
  }
  const message = event.message as { content?: unknown } | undefined;
  if (
    (event.type !== "assistant" && event.type !== "user") ||
    !Array.isArray(message?.content)
  ) {
    return [];
  }
  const events: ChatEvent[] = [];
  for (const block of message.content as Record<string, unknown>[]) {
    if (block.type === "text" && typeof block.text === "string") {
      events.push({ type: "text", text: block.text });
    } else if (block.type === "thinking") {
      events.push({ type: "thinking" });
    } else if (
      block.type === "tool_use" &&
      toolName(String(block.name)) !== String(block.name)
    ) {
      // Only the tools of Promptline: the search for a tool is no step of the chat.
      events.push({
        type: "tool",
        id: String(block.id),
        name: toolName(String(block.name)),
        input: block.input,
      });
    } else if (block.type === "tool_result" && contentText(block.content)) {
      events.push({
        type: "tool-result",
        id: String(block.tool_use_id),
        ok: block.is_error !== true,
        text: contentText(block.content),
      });
    }
  }
  return events;
}

/** The configuration of MCP that gives Claude Code the server of Promptline and nothing else. */
export function mcpConfig(url: string, token: string): string {
  return JSON.stringify({
    mcpServers: {
      [SERVER]: {
        type: "http",
        url,
        headers: { Authorization: `Bearer ${token}` },
      },
    },
  });
}

/**
 * What the process of Claude Code gets beside its arguments: the tools of Promptline
 * at once, not behind a search for them, which would cost a round of the model at
 * every message.
 */
export const CLAUDE_ENVIRONMENT: Readonly<Record<string, string>> = {
  ENABLE_TOOL_SEARCH: "false",
};

/**
 * The arguments of `claude`: print mode with a stream of JSON, only the tools of
 * Promptline, and Read where files go with the message, and the session to go on
 * with, if any. Its own tools and skills stay out, as the chat has no use for them and
 * they would make every request ten times as long; the effort sets how long the model
 * thinks. The prompt is not among them.
 */
export function claudeArgs(
  configFile: string,
  session: string | null,
  read = false,
  model = "",
  effort = "",
): string[] {
  return [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--mcp-config",
    configFile,
    "--strict-mcp-config",
    "--tools",
    read ? "Read" : "",
    "--disable-slash-commands",
    "--allowedTools",
    read ? `mcp__${SERVER},Read` : `mcp__${SERVER}`,
    ...(model ? ["--model", model] : []),
    ...(effort ? ["--effort", effort] : []),
    ...(session ? ["--resume", session] : []),
  ];
}

/** A process as node:child_process gives it, so that the tests can give a fake. */
export interface AgentProcess {
  readonly stdin: { end(text: string): void };
  readonly stdout: AsyncIterable<string | Buffer>;
  readonly stderr: AsyncIterable<string | Buffer>;
  on(event: "close", listener: (code: number | null) => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  /** Ends the process and what it started, as the stop button of the chat asks. */
  kill(): void;
}

export type Spawn = (args: readonly string[]) => AgentProcess;

/** Lines of text from a stream of chunks, which may split a line anywhere. */
export async function* lines(
  chunks: AsyncIterable<string | Buffer>,
): AsyncGenerator<string> {
  let rest = "";
  for await (const chunk of chunks) {
    const parts = (rest + chunk.toString()).split("\n");
    rest = parts.pop() as string;
    yield* parts.filter((part) => part.trim());
  }
  if (rest.trim()) {
    yield rest;
  }
}

/**
 * Sends one message to Claude Code and yields what it does, until it is done. A
 * process that fails to start or ends without a result yields an error that says why;
 * one that the signal stopped ends as a turn that wasn't done, and says no more.
 */
export async function* askClaude(
  spawn: Spawn,
  prompt: string,
  configFile: string,
  session: string | null,
  text: Text = textOf("en"),
  read = false,
  signal?: AbortSignal,
  model = "",
  effort = "",
): AsyncGenerator<ChatEvent> {
  yield* agentTurn(
    spawn(claudeArgs(configFile, session, read, model, effort)),
    prompt,
    parseClaudeLine,
    text,
    signal,
  );
}

/**
 * One turn of an agent's process: the prompt in on stdin, its lines out as the events
 * of the chat, read by the parser of its kind, until it is done. A process that fails
 * to start or ends without a result yields an error that says why; one that the
 * signal stopped ends as a turn that wasn't done, and says no more.
 */
export async function* agentTurn(
  child: AgentProcess,
  prompt: string,
  parse: (line: string) => ChatEvent[],
  text: Text = textOf("en"),
  signal?: AbortSignal,
): AsyncGenerator<ChatEvent> {
  const stop = () => child.kill();
  signal?.addEventListener("abort", stop, { once: true });
  const exit = new Promise<number | string>((resolve) => {
    child.on("close", (code) => resolve(code ?? -1));
    child.on("error", (error) => resolve(error.message));
  });
  const errors: string[] = [];
  const stderr = (async () => {
    for await (const line of lines(child.stderr)) {
      errors.push(line);
    }
  })();
  child.stdin.end(prompt);
  let done = false;
  for await (const line of lines(child.stdout)) {
    for (const event of parse(line)) {
      done ||= event.type === "done";
      yield event;
    }
  }
  await stderr;
  const code = await exit;
  signal?.removeEventListener("abort", stop);
  if (!done && signal?.aborted) {
    yield { type: "done", ok: false, text: "" };
  } else if (!done) {
    yield {
      type: "error",
      message:
        typeof code === "string"
          ? text("chat.notStarted", { reason: code })
          : errors.length
            ? text("chat.endedWith", {
                code,
                detail: errors.slice(-3).join(" "),
              })
            : text("chat.ended", { code }),
    };
  }
}

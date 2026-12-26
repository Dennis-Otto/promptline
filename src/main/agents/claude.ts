/**
 * The bridge to Claude Code, as docs/decisions/0004-the-agents-are-the-command-line-tools-of-the-user.md
 * decides: the `claude` that the user installed and signed in to, with the MCP server
 * of Promptline as its only tools. One process stays for the messages of the chat and
 * reads each as a line of JSON on stdin, never on the command line, so that a message
 * doesn't wait for a new process; its stream of JSON comes back as the events of the
 * chat.
 */

import {
  type AgentLimits,
  FIVE_HOURS,
  type LimitWindow,
  type TokenCount,
  WEEK,
} from "../../shared/agent-usage.ts";
import { sessionId } from "../../shared/chat-log.ts";
import { type Text, textOf } from "../../shared/i18n.ts";
import { limitHitIn } from "../../shared/limit-stop.ts";
import {
  type MessageBlock,
  type Steer,
  type Steering,
  steerPrompt,
} from "./steer.ts";

/** What the chat shows of a turn of an agent. */
export type ChatEvent =
  | { readonly type: "session"; readonly id: string }
  | { readonly type: "text"; readonly text: string }
  /** A thought of the agent, as a summary; empty where the agent shows none. */
  | { readonly type: "thinking"; readonly text: string }
  /** What the agent thinks or writes, a few words at a time; the whole follows. */
  | {
      readonly type: "delta";
      readonly kind: "thinking" | "text";
      readonly text: string;
    }
  /** A tool of Promptline that the agent starts to call, before it wrote what for. */
  | { readonly type: "calling"; readonly id: string; readonly name: string }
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
  /**
   * What the agent waits for, which the chat shows until it goes on: its service, which
   * didn't answer, tried again for the nth time of so many where it says so, or the
   * summary that it makes of a chat that got too long for it.
   */
  | {
      readonly type: "status";
      readonly status: "retry" | "compacting";
      readonly attempt?: number;
      readonly most?: number;
    }
  /** After a turn: how many steps the agent made, which the chat keeps or takes back. */
  | { readonly type: "changes"; readonly count: number }
  /**
   * The agent read a message that the user wrote while it worked: the one of the id,
   * or, as Claude Code says it of each message, empty for the next one it read.
   */
  | { readonly type: "steered"; readonly id: string }
  /**
   * What a turn of the agent cost, as it told it: its tokens, and the estimate of
   * Claude Code in US dollars; each null where it told none.
   */
  | {
      readonly type: "usage";
      readonly tokens: TokenCount | null;
      readonly usd: number | null;
    }
  /**
   * The limits of the user's plan, as the agent told them; `start` where it told them
   * before it began the turn, as the limits before the task.
   */
  | {
      readonly type: "limits";
      readonly limits: AgentLimits;
      readonly start?: boolean;
    }
  /**
   * A limit of the user's plan stopped the agent: when it starts anew, in ms since
   * 1970, where the agent said so.
   */
  | { readonly type: "limit-hit"; readonly resets: number | null };

/** The name of the MCP server of Promptline in the configuration of the agent. */
export const SERVER = "promptline";
const PREFIX = `mcp__${SERVER}__`;

/** The search of the web in the chat, whichever agent made it; its input holds the query. */
export const WEB_SEARCH = "web_search";

/**
 * The name of a tool in the chat: its own, without the prefix that Claude Code gives the
 * tools of a server, and that of the search of the web, which is Claude Code's.
 */
export function toolName(name: string): string {
  return name === "WebSearch"
    ? WEB_SEARCH
    : name.startsWith(PREFIX)
      ? name.slice(PREFIX.length)
      : name;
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

/** A number that Claude Code gives, or null for anything else. */
function numberOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * The tokens of a turn of Claude Code, from the usage of its result: all that went in,
 * that written to the cache and that read from it included, and all that came out.
 */
export function claudeTokens(raw: unknown): TokenCount | null {
  const usage = (raw ?? {}) as Record<string, unknown>;
  const input = numberOf(usage.input_tokens);
  const output = numberOf(usage.output_tokens);
  if (input === null || output === null) {
    return null;
  }
  const written = numberOf(usage.cache_creation_input_tokens) ?? 0;
  const cached = numberOf(usage.cache_read_input_tokens) ?? 0;
  return { input: input + written + cached, cached, output };
}

/** What the session of Claude Code cost so far, in US dollars, as a line of its result says; null for any other line. */
export function costSoFar(line: string): number | null {
  try {
    const event = JSON.parse(line) as Record<string, unknown>;
    return event.type === "result" ? numberOf(event.total_cost_usd) : null;
  } catch {
    return null;
  }
}

/** The names of the windows of the limits of Claude Code, with their lengths in minutes. */
const CLAUDE_WINDOWS = [
  ["five_hour", FIVE_HOURS],
  ["seven_day", WEEK],
] as const;

/**
 * Whether a `rate_limit_event` of Claude Code says that a limit stopped it: rejected,
 * and no usage beyond the plan that goes on in its place.
 */
function stoppedBy(info: Record<string, unknown>): boolean {
  return (
    info.status === "rejected" &&
    info.isUsingOverage !== true &&
    !["allowed", "allowed_warning"].includes(String(info.overageStatus))
  );
}

/**
 * The limits of a `rate_limit_event` of Claude Code: its windows of five hours and of
 * the week, each used as a share from 0 to 1, with when it starts anew in seconds; the
 * one that stopped it used up, where it said no share of it.
 */
function rateLimits(
  info: Record<string, unknown>,
  now: number,
): AgentLimits | null {
  const unified = (info.unifiedWindows ?? {}) as Record<string, unknown>;
  const windows = CLAUDE_WINDOWS.flatMap(([name, minutes]): LimitWindow[] => {
    const named = info.rateLimitType === name;
    const window = (unified[name] ?? (named ? info : {})) as Record<
      string,
      unknown
    >;
    const used =
      numberOf(window.utilization) ?? (named && stoppedBy(info) ? 1 : null);
    const resets = numberOf(window.resetsAt);
    return used === null
      ? []
      : [
          {
            minutes,
            used: Math.round(used * 1000) / 10,
            resets: resets === null ? null : resets * 1000,
          },
        ];
  });
  return windows.length > 0 ? { agent: "claude", at: now, windows } : null;
}

/**
 * The answer of Claude Code to the request get_usage: the id that it answers, and the
 * limits of the plan where it read them, each window used in percent, its finer share
 * first, with when it starts anew as a time of ISO 8601; null for any other line.
 */
export function usageAnswer(
  line: string,
  now: number = Date.now(),
): { readonly id: string; readonly limits: AgentLimits | null } | null {
  // Each line of the stream is asked first: only one that has the id is read for it.
  if (!line.includes(USAGE_REQUEST)) {
    return null;
  }
  let event: Record<string, unknown>;
  try {
    event = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  const response = (event.response ?? {}) as Record<string, unknown>;
  const id = response.request_id;
  if (
    event.type !== "control_response" ||
    typeof id !== "string" ||
    !id.startsWith(USAGE_REQUEST)
  ) {
    return null;
  }
  const answer = (response.response ?? {}) as Record<string, unknown>;
  const limits = (answer.rate_limits ?? {}) as Record<string, unknown>;
  const windows = CLAUDE_WINDOWS.flatMap(([name, minutes]): LimitWindow[] => {
    const window = (limits[name] ?? {}) as Record<string, unknown>;
    const used =
      numberOf(window.utilization_precise) ?? numberOf(window.utilization);
    const resets =
      typeof window.resets_at === "string" ? Date.parse(window.resets_at) : NaN;
    return used === null
      ? []
      : [{ minutes, used, resets: Number.isNaN(resets) ? null : resets }];
  });
  const plan = answer.subscription_type;
  return {
    id,
    limits:
      windows.length > 0
        ? {
            agent: "claude",
            at: now,
            windows,
            ...(typeof plan === "string" ? { plan } : {}),
          }
        : null,
  };
}

/** The ids of the requests for the usage start with it, which tells their answers apart. */
const USAGE_REQUEST = "usage-";

/**
 * The events of the chat in one line of the stream of Claude Code; none for a line
 * that it doesn't know, such as a summary, or that is no JSON. A result says what the
 * turn cost before it ends it, where it says that, without the dollars, which
 * ClaudeChat counts by the session (costSoFar); a limit of the plan says the limits as
 * of `now`.
 */
export function parseClaudeLine(
  line: string,
  now: number = Date.now(),
): ChatEvent[] {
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
  if (event.type === "system") {
    return statusEvents(event);
  }
  if (event.type === "result") {
    const tokens = claudeTokens(event.usage);
    const done: ChatEvent = {
      type: "done",
      ok: event.is_error !== true && event.subtype === "success",
      // One that didn't get to an answer, as of a session that is gone, says why in a list.
      text: String(
        event.result ??
          (Array.isArray(event.errors) ? event.errors.join(" ") : ""),
      ),
    };
    // A turn that a limit of the plan ended says so before it ends.
    const hit = done.ok ? null : limitHitIn(done.text, now);
    const ending: ChatEvent[] = hit
      ? [{ type: "limit-hit", resets: hit.resets }, done]
      : [done];
    // What it cost, where it says that.
    return tokens || numberOf(event.total_cost_usd) !== null
      ? [{ type: "usage", tokens, usd: null }, ...ending]
      : ending;
  }
  if (event.type === "rate_limit_event") {
    const info = (event.rate_limit_info ?? {}) as Record<string, unknown>;
    const limits = rateLimits(info, now);
    const resets = numberOf(info.resetsAt);
    return [
      ...(limits ? [{ type: "limits", limits } as const] : []),
      ...(stoppedBy(info)
        ? [
            {
              type: "limit-hit",
              resets: resets === null ? null : resets * 1000,
            } as const,
          ]
        : []),
    ];
  }
  if (event.type === "stream_event") {
    return streamEvents(event.event as Record<string, unknown> | undefined);
  }
  // A message of the input that Claude Code read now, which it says again.
  if (event.type === "user" && event.isReplay === true) {
    return [{ type: "steered", id: "" }];
  }
  const message = event.message as { content?: unknown } | undefined;
  if (
    (event.type !== "assistant" && event.type !== "user") ||
    !Array.isArray(message?.content)
  ) {
    return [];
  }
  const events: ChatEvent[] = [];
  // A message of Claude Code itself that a request failed, whose words its result says too.
  const failed = event.type === "assistant" && typeof event.error === "string";
  for (const block of message.content as Record<string, unknown>[]) {
    if (block.type === "text" && typeof block.text === "string" && !failed) {
      events.push({ type: "text", text: block.text });
    } else if (block.type === "thinking") {
      events.push({
        type: "thinking",
        text: typeof block.thinking === "string" ? block.thinking : "",
      });
    } else if (
      block.type === "tool_use" &&
      toolName(String(block.name)) !== String(block.name)
    ) {
      // The tools of Promptline and the search of the web: that for a tool is no step of the chat.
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
  // The one that a limit of the plan stopped it.
  const hit =
    failed && event.error === "rate_limit"
      ? limitHitIn(contentText(message.content), now)
      : null;
  return hit ? [...events, { type: "limit-hit", resets: hit.resets }] : events;
}

/** What Claude Code says of itself while it works: that it tries a request again, or sums up a long chat. */
function statusEvents(event: Record<string, unknown>): ChatEvent[] {
  if (event.subtype === "status" && event.status === "compacting") {
    return [{ type: "status", status: "compacting" }];
  }
  if (event.subtype !== "api_retry") {
    return [];
  }
  const attempt = numberOf(event.attempt);
  const most = numberOf(event.max_retries);
  return [
    {
      type: "status",
      status: "retry",
      ...(attempt !== null && most !== null ? { attempt, most } : {}),
    },
  ];
}

/**
 * The events of a part of a message as Claude Code streams it: the words of a thought
 * or of the answer as they come, and a tool of Promptline as its call starts.
 */
function streamEvents(event: Record<string, unknown> | undefined): ChatEvent[] {
  const delta = (event?.delta ?? {}) as Record<string, unknown>;
  const block = (event?.content_block ?? {}) as Record<string, unknown>;
  if (delta.type === "thinking_delta" && typeof delta.thinking === "string") {
    return [{ type: "delta", kind: "thinking", text: delta.thinking }];
  }
  if (delta.type === "text_delta" && typeof delta.text === "string") {
    return [{ type: "delta", kind: "text", text: delta.text }];
  }
  if (
    event?.type === "content_block_start" &&
    block.type === "tool_use" &&
    toolName(String(block.name)) !== String(block.name)
  ) {
    return [
      {
        type: "calling",
        id: String(block.id),
        name: toolName(String(block.name)),
      },
    ];
  }
  return [];
}

/**
 * The option that shows the thoughts of Claude Code as summaries, which its help
 * doesn't list: a Claude Code that doesn't know it says so and ends, and the chat
 * goes on without it.
 */
export const THOUGHTS = "--thinking-display";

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
 * From how many tokens on an agent of the chat sums its conversation up and goes on with
 * the summary. Every step reads the whole conversation again, and the models of today take
 * a million tokens before they do so themselves: a chat of a day had grown to 800,000,
 * and opening its drawing in xTool Studio alone read five million. The rules and the tools
 * take some 60,000 of them, and what the drawing holds, an agent reads again
 * (docs/decisions/0795-an-agent-sums-its-chat-up-at-200000-tokens.md).
 */
export const COMPACT_AT = 200_000;

/** The variable of Claude Code that says when it sums up, which the user may set to their own. */
const COMPACT_VARIABLE = "CLAUDE_CODE_AUTO_COMPACT_WINDOW";

/**
 * What the process of Claude Code gets beside its arguments: the tools of Promptline that
 * nearly every chat needs at once (core.ts), the others behind its search for tools, as
 * all of them take more than half of what the model keeps in mind; and the rules of the
 * server and the descriptions of its tools whole: Claude Code cuts them unless told, which
 * left the agent 6 of the 43 rules.
 */
export const CLAUDE_ENVIRONMENT: Readonly<Record<string, string>> = {
  ENABLE_TOOL_SEARCH: "true",
  CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH: "32768",
  [COMPACT_VARIABLE]: String(COMPACT_AT),
};

/** The same, with the user's own word on when Claude Code sums up, where they gave one. */
export function claudeEnvironment(
  own: Readonly<Record<string, string | undefined>>,
): Readonly<Record<string, string>> {
  const at = own[COMPACT_VARIABLE];
  return at
    ? { ...CLAUDE_ENVIRONMENT, [COMPACT_VARIABLE]: at }
    : CLAUDE_ENVIRONMENT;
}

/**
 * The arguments of `claude`: print mode with a stream of JSON, only the tools of
 * Promptline, Read for the files of the chat, in `folder`, where some go with the message, and with `web` its search of the
 * web, whose pages read_web_page opens; and the session to go on with, if any. Its other
 * tools and its skills stay out, as the chat has no use for them and
 * they would make every request ten times as long; the effort sets how long the model
 * thinks. The prompt is not among them; with `lasting`, the messages come as lines
 * of JSON on stdin, one after the other, to the same process, which says each again
 * as it reads it, so that the chat knows when it read what the user wrote while it
 * worked. Every message comes as it is written, and with `thoughts`, the thoughts as
 * summaries, which the chat shows live.
 */
export function claudeArgs(
  configFile: string,
  session: string | null,
  read = false,
  model = "",
  effort = "",
  lasting = false,
  thoughts = true,
  web = false,
  folder = "",
): string[] {
  const search = web ? ["WebSearch"] : [];
  const resumed = sessionId(session);
  return [
    "-p",
    ...(lasting ? ["--input-format", "stream-json"] : []),
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    ...(lasting ? ["--replay-user-messages"] : []),
    ...(thoughts ? [THOUGHTS, "summarized"] : []),
    "--mcp-config",
    configFile,
    "--strict-mcp-config",
    // Without its search, Claude Code loads every tool of the server at once.
    "--tools",
    ["ToolSearch", ...search, ...(read ? ["Read"] : [])].join(),
    // Read opens the files of the chat, and no other of the computer.
    ...(read && folder ? ["--add-dir", folder] : []),
    "--disable-slash-commands",
    "--allowedTools",
    [`mcp__${SERVER}`, ...search].join(),
    ...(model ? ["--model", model] : []),
    ...(effort ? ["--effort", effort] : []),
    ...(resumed ? ["--resume", resumed] : []),
  ];
}

/** A process as node:child_process gives it, so that the tests can give a fake. */
export interface AgentProcess {
  readonly stdin: { write(text: string): unknown; end(text?: string): void };
  readonly stdout: AsyncIterable<string | Buffer>;
  readonly stderr: AsyncIterable<string | Buffer>;
  on(event: "close", listener: (code: number | null) => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  /** Ends the process and what it started, as the stop button of the chat asks. */
  kill(): void;
}

export type Spawn = (args: readonly string[]) => AgentProcess;

/**
 * A process of an agent whose kill ends it with all that it started: on Windows, where
 * cmd.exe started it, by taskkill of its tree, and elsewhere by the kill that the
 * process came with, which the new one keeps, so that it never calls itself.
 */
export function withTreeKill<
  T extends { readonly pid?: number | undefined; kill(): unknown },
>(child: T, platform: NodeJS.Platform, taskkill: (pid: number) => void): T {
  const own = child.kill.bind(child);
  return Object.assign(child, {
    kill: () => {
      if (platform === "win32" && child.pid !== undefined) {
        taskkill(child.pid);
      } else {
        own();
      }
    },
  });
}

/**
 * The text of a stream of chunks, which may split it anywhere: also a letter of several
 * bytes, such as an umlaut, whose bytes one decoder keeps until the rest of them came.
 */
export async function* decoded(
  chunks: AsyncIterable<string | Uint8Array>,
): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  for await (const chunk of chunks) {
    yield typeof chunk === "string"
      ? chunk
      : decoder.decode(chunk, { stream: true });
  }
  yield decoder.decode();
}

/**
 * Lines of text from a stream of chunks, which may split a line anywhere. A line that
 * isn't whole yet is kept in its pieces, and joined once: one of 20 MB, as a message
 * with its files that Claude Code says again, comes in 300 of them.
 */
export async function* lines(
  chunks: AsyncIterable<string | Uint8Array>,
): AsyncGenerator<string> {
  let pieces: string[] = [];
  for await (const text of decoded(chunks)) {
    const [first, ...others] = text.split("\n") as [string, ...string[]];
    pieces.push(first);
    const last = others.pop();
    if (last !== undefined) {
      const whole = [pieces.join(""), ...others];
      pieces = [last];
      yield* whole.filter((line) => line.trim());
    }
  }
  const rest = pieces.join("");
  if (rest.trim()) {
    yield rest;
  }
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
  agent = "Claude Code",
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
  if (!done) {
    yield ended(code, errors, text, signal, agent);
  }
}

/**
 * How a turn ends whose process ended before its result: as a turn that wasn't done
 * where the stop button ended it, else with an error that says why.
 */
function ended(
  code: number | string,
  errors: readonly string[],
  text: Text,
  signal?: AbortSignal,
  agent = "Claude Code",
): ChatEvent {
  if (signal?.aborted) {
    return { type: "done", ok: false, text: "" };
  }
  return {
    type: "error",
    message:
      typeof code === "string"
        ? text("chat.notStarted", { agent, reason: code })
        : errors.length
          ? text("chat.endedWith", {
              agent,
              code,
              detail: errors.slice(-3).join(" "),
            })
          : text("chat.ended", { agent, code }),
  };
}

/** A message of the chat as a line of the input of Claude Code, with the files that go with it as parts of it. */
export function userLine(
  prompt: string,
  blocks: readonly MessageBlock[] = [],
): string {
  return `${JSON.stringify({
    type: "user",
    message: {
      role: "user",
      content: [{ type: "text", text: prompt }, ...blocks],
    },
    parent_tool_use_id: null,
    session_id: "",
  })}\n`;
}

/**
 * A message that the user wrote while Claude Code worked, as a line of its input, with
 * its files; a note of Promptline as it is.
 */
function steerLine(steer: Steer): string {
  return userLine(
    steer.note ? steer.prompt : steerPrompt([steer.prompt]),
    steer.blocks,
  );
}

/** What a message of the chat asks of Claude Code: its process, session, model and pace. */
export interface ClaudeTurn {
  /** The command that starts Claude Code, as the settings name it. */
  readonly command: string;
  readonly configFile: string;
  /** The session of the chat to go on with, if any. */
  readonly session: string | null;
  /** Whether files go with the message, which the tool Read opens. */
  readonly read: boolean;
  /** The folder of the files of the chat, the only one beside its own that Read opens. */
  readonly folder?: string;
  /** Whether it may search the web; not unless given. */
  readonly web?: boolean;
  /** An alias of a model, such as opus, or "" for the default of Claude Code. */
  readonly model: string;
  readonly effort: string;
}

/** The process of Claude Code that waits for the next message of the chat. */
interface Live {
  readonly child: AgentProcess;
  /** What it was started with that only a new process changes. */
  readonly key: string;
  model: string;
  session: string | null;
  readonly lines: AsyncIterator<string>;
  readonly errors: string[];
  readonly exit: Promise<number | string>;
  closed: boolean;
  /** How many messages it was given. */
  turns: number;
  /** Whether it was started ahead of its first message, which it waited for. */
  readonly warm?: boolean;
  /** Whether it started a session of its own, whose cost starts at nothing. */
  readonly fresh: boolean;
  /** The line asked for that came too late for its reader, which the next reader gets. */
  held: Promise<IteratorResult<string>> | null;
}

/**
 * The next line of the process: the one held for it, or the next one; null where none
 * comes within `ms`, and the line read then goes to the next reader.
 */
async function nextLine(
  live: Live,
  ms?: number,
): Promise<IteratorResult<string> | null> {
  const next = live.held ?? live.lines.next();
  live.held = null;
  if (ms === undefined) {
    return next;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), Math.max(0, ms));
  });
  const line = await Promise.race([next, late]);
  clearTimeout(timer);
  if (line === null) {
    live.held = next;
  }
  return line;
}

/** How many of the last lines that a process wrote on stderr are kept. */
const KEPT_ERRORS = 50;

/** How long the chat waits for the limits after a turn, at most, in ms. */
const LIMITS_WAIT = 3000;

/**
 * The chat with Claude Code through one process that stays: each message is a line of
 * its input, so that only the first waits for Claude Code to start and to load its
 * session. A new process takes over, going on with the session, where the chat changes
 * what only a start sets (the command, the configuration of MCP, the tool Read, the
 * pace) or its session, where the stop button ends the turn, and where the process
 * ended. Another model comes by a request of the protocol, without a new process.
 */
export class ClaudeChat {
  readonly #spawn: (args: readonly string[], command: string) => AgentProcess;
  readonly #wait: number;
  /** Whether each turn asks Claude Code for the limits of the plan, before it and after it. */
  readonly #limits: boolean;
  /** What each session cost so far, in US dollars, as its last result said. */
  readonly #costs = new Map<string, number>();
  #live: Live | null = null;
  #requests = 0;
  /** Whether Claude Code doesn't know the option of the thoughts, as it said once. */
  #plain = false;
  /** The turn before, which the next one waits for, so that only one process starts. */
  #queue: Promise<void> = Promise.resolve();
  /** How many turns run or wait for the one before. */
  #turning = 0;

  /**
   * `wait` is how long a request for another model may take, in ms; with `limits`,
   * each turn asks Claude Code for the limits of the user's plan, by the request
   * get_usage of its protocol, before its message and after its result.
   */
  constructor(
    spawn: (args: readonly string[], command: string) => AgentProcess,
    wait = 10_000,
    limits = false,
  ) {
    this.#spawn = spawn;
    this.#wait = wait;
    this.#limits = limits;
  }

  /** Whether a process of the chat runs. */
  get running(): boolean {
    return this.#live !== null && !this.#live.closed;
  }

  /**
   * Ends the process of the chat, with all that it started, as the chat of a tab goes
   * or a new one starts.
   */
  close(): void {
    if (this.#live && !this.#live.closed) {
      this.#live.child.kill();
    }
    this.#live = null;
  }

  /** Ends the process of the chat and waits until it ended, at most `wait` ms, as the app quits. */
  async end(wait = 3000): Promise<void> {
    const live = this.#live;
    this.close();
    if (live) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        live.exit,
        new Promise((resolve) => {
          timer = setTimeout(resolve, wait);
        }),
      ]);
      clearTimeout(timer);
    }
  }

  /**
   * Sends one message and yields what Claude Code does, until it is done. A process
   * that fails to start or ends without a result yields an error that says why; one
   * that the signal stopped ends as a turn that wasn't done, and says no more. A
   * process that waited and ended before it said a word of the message, as one may
   * just when the message comes, hands it to a new one. What the user writes while it
   * works comes from `steering`, and the turn ends once Claude Code read all of it.
   * The `blocks` are the files that go with the message as parts of it.
   */
  async *turn(
    prompt: string,
    turn: ClaudeTurn,
    text: Text = textOf("en"),
    signal?: AbortSignal,
    steering?: Steering,
    blocks: readonly MessageBlock[] = [],
  ): AsyncGenerator<ChatEvent> {
    // One message at a time, so that a second one can't start a second process.
    const before = this.#queue;
    const { promise, resolve: release } = Promise.withResolvers<void>();
    this.#queue = promise;
    this.#turning += 1;
    try {
      await before;
      // Stopped before its turn came: no process starts for it.
      if (signal?.aborted) {
        yield { type: "done", ok: false, text: "" };
        return;
      }
      yield* this.#turn(prompt, turn, text, signal, steering, blocks);
    } finally {
      this.#turning -= 1;
      steering?.listen(null);
      release();
    }
  }

  /**
   * Starts the process for the next message ahead of it, as the user starts to write
   * one: Claude Code takes seconds to start, to connect to the server of Promptline and
   * to list its tools, which the first message of a chat waited for, and every message
   * after a new process, as after the stop button or another tab. Nothing happens while
   * a turn runs, or where a process that fits waits already; one that doesn't fit, which
   * the message would end, ends now.
   */
  warm(turn: ClaudeTurn): void {
    if (this.#turning > 0) {
      return;
    }
    const key = keyOf(turn);
    const live = this.#live;
    if (live && fits(live, key, turn)) {
      return;
    }
    // One started ahead that ended before its message, as where Claude Code isn't
    // installed, starts no other ahead: the message starts one, and says why.
    if (
      live?.closed &&
      live.warm &&
      live.turns === 0 &&
      live.key === key &&
      live.session === turn.session
    ) {
      return;
    }
    this.close();
    this.#start(turn, key, true);
  }

  async *#turn(
    prompt: string,
    turn: ClaudeTurn,
    text: Text,
    signal: AbortSignal | undefined,
    steering: Steering | undefined,
    blocks: readonly MessageBlock[],
  ): AsyncGenerator<ChatEvent> {
    let live = await this.#ready(turn, signal);
    // The messages of the user that Claude Code has on its input and didn't read yet.
    const unread: Steer[] = [];
    for (;;) {
      // Stopped while its process started or took another model: a signal that ended
      // already tells nobody, so it is asked. The process, which got nothing of the
      // message, waits for the next.
      if (signal?.aborted) {
        yield { type: "done", ok: false, text: "" };
        return;
      }
      const asked = live;
      const waited = asked.turns > 0 || asked.warm === true;
      asked.turns += 1;
      const stop = () => asked.child.kill();
      signal?.addEventListener("abort", stop, { once: true });
      // The limits before the message, which Claude Code answers before it begins.
      const opening = this.#limits ? this.#askUsage(asked) : null;
      asked.child.stdin.write(userLine(prompt, blocks));
      // A new process gets again what the one before didn't read.
      for (const steer of unread) {
        asked.child.stdin.write(steerLine(steer));
      }
      // Whether Claude Code says each message again as it reads it, as it did with
      // the message of the turn: only then does what the user writes go to it at once,
      // as it can't be told apart from a turn of its own else.
      let replays = false;
      const give = () => {
        if (replays) {
          for (const steer of steering?.take() ?? []) {
            unread.push(steer);
            asked.child.stdin.write(steerLine(steer));
          }
        }
      };
      steering?.listen(give);
      let done = false;
      let said = false;
      try {
        while (!done) {
          const next = (await nextLine(asked)) as IteratorResult<string>;
          if (next.done) {
            break;
          }
          const answer = usageAnswer(next.value);
          if (answer) {
            if (answer.limits) {
              yield limitsEvent(answer.limits, answer.id === opening);
            }
            continue;
          }
          for (const parsed of parseClaudeLine(next.value)) {
            // The dollars of the turn, from what its session cost so far.
            const event: ChatEvent =
              parsed.type === "usage"
                ? { ...parsed, usd: this.#cost(asked, next.value) }
                : parsed;
            if (event.type === "steered") {
              // The first that it says again is the message of the turn.
              if (replays) {
                yield { type: "steered", id: unread.shift()?.id ?? "" };
              }
              replays = true;
              give();
              continue;
            }
            if (event.type === "session") {
              asked.session = event.id;
            }
            said = true;
            // A result before it read what the user wrote: it reads it in a turn after.
            if (event.type === "done" && unread.length > 0) {
              continue;
            }
            if (event.type === "done") {
              // What the user writes now goes with a message of its own.
              steering?.listen(null);
              done = true;
            }
            yield event;
          }
        }
      } finally {
        steering?.listen(null);
        signal?.removeEventListener("abort", stop);
      }
      if (done) {
        if (this.#limits) {
          yield* this.#closing(asked, opening);
        }
        return;
      }
      // The process ended before its result: the next message starts a new one.
      asked.closed = true;
      this.#live = null;
      if (waited && !said && !signal?.aborted) {
        live = this.#start(turn, asked.key);
        continue;
      }
      const code = await asked.exit;
      if (
        !(said || this.#plain) &&
        asked.errors.some((error) => error.includes(THOUGHTS))
      ) {
        this.#plain = true;
        live = this.#start(turn, asked.key);
        continue;
      }
      yield ended(code, asked.errors, text, signal);
      return;
    }
  }

  /** Asks the process for the limits of the plan; the id of the request. */
  #askUsage(live: Live): string {
    this.#requests += 1;
    const id = `${USAGE_REQUEST}${this.#requests}`;
    live.child.stdin.write(
      `${JSON.stringify({
        type: "control_request",
        request_id: id,
        request: { subtype: "get_usage", skip_behaviors: true },
      })}\n`,
    );
    return id;
  }

  /**
   * The limits after a turn: asked for once its result came, and read until Claude Code
   * answered, at most a few seconds; a line that comes later goes to the next turn.
   */
  async *#closing(
    live: Live,
    opening: string | null,
  ): AsyncGenerator<ChatEvent> {
    if (live.closed) {
      return;
    }
    const id = this.#askUsage(live);
    const until = Date.now() + Math.min(this.#wait, LIMITS_WAIT);
    for (;;) {
      const next = await nextLine(live, until - Date.now());
      if (next === null || next.done) {
        return;
      }
      const answer = usageAnswer(next.value);
      if (answer?.limits) {
        yield limitsEvent(answer.limits, answer.id === opening);
      }
      if (answer?.id === id) {
        return;
      }
    }
  }

  /**
   * What a turn cost in US dollars, from what its session cost so far and what it cost
   * at the result before: from nothing in a session that the process started, unknown
   * at the first result of one it went on with, and all of it after a reset.
   */
  #cost(live: Live, line: string): number | null {
    const total = costSoFar(line);
    const session = live.session;
    if (total === null || session === null) {
      return null;
    }
    const last = this.#costs.get(session) ?? (live.fresh ? 0 : null);
    this.#costs.set(session, total);
    if (last === null) {
      return null;
    }
    return total >= last ? total - last : total;
  }

  /** The process for a message: the one that waits, where it fits, or a new one. */
  async #ready(turn: ClaudeTurn, signal?: AbortSignal): Promise<Live> {
    const key = keyOf(turn);
    let live = this.#live;
    if (live && !fits(live, key, turn)) {
      this.close();
      live = null;
    }
    if (live && live.model !== turn.model) {
      if (await this.#model(live, turn.model, signal)) {
        live.model = turn.model;
      } else {
        this.close();
        live = null;
      }
    }
    return live ?? this.#start(turn, key);
  }

  /**
   * Asks the process for another model; whether it answered that it took it. A stop of the
   * turn doesn't wait for the answer, which may be ten seconds away.
   */
  async #model(
    live: Live,
    model: string,
    signal?: AbortSignal,
  ): Promise<boolean> {
    this.#requests += 1;
    const id = `model-${this.#requests}`;
    live.child.stdin.write(
      `${JSON.stringify({
        type: "control_request",
        request_id: id,
        request: { subtype: "set_model", model },
      })}\n`,
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), this.#wait);
    });
    const answered = (async () => {
      for (;;) {
        const next = (await nextLine(live)) as IteratorResult<string>;
        if (next.done) {
          return false;
        }
        const answer = controlAnswer(next.value, id);
        if (answer !== null) {
          return answer;
        }
      }
    })();
    const over = new AbortController();
    const stopped = new Promise<false>((resolve) => {
      signal?.addEventListener("abort", () => resolve(false), {
        once: true,
        signal: over.signal,
      });
    });
    const taken = await Promise.race([answered, late, stopped]);
    over.abort();
    clearTimeout(timer);
    return taken;
  }

  /** Starts Claude Code for the chat, going on with its session, if any; `warm` ahead of its message. */
  #start(turn: ClaudeTurn, key: string, warm = false): Live {
    const child = this.#spawn(
      claudeArgs(
        turn.configFile,
        turn.session,
        turn.read,
        turn.model,
        turn.effort,
        true,
        !this.#plain,
        turn.web,
        turn.folder,
      ),
      turn.command,
    );
    const errors: string[] = [];
    const live: Live = {
      child,
      key,
      model: turn.model,
      session: turn.session,
      lines: lines(child.stdout)[Symbol.asyncIterator](),
      errors,
      exit: new Promise<number | string>((resolve) => {
        child.on("close", (code) => {
          live.closed = true;
          resolve(code ?? -1);
        });
        child.on("error", (error) => {
          live.closed = true;
          resolve(error.message);
        });
      }),
      closed: false,
      turns: 0,
      ...(warm ? { warm } : {}),
      fresh: turn.session === null,
      held: null,
    };
    void (async () => {
      for await (const line of lines(child.stderr)) {
        errors.push(line);
        // The process stays for the whole chat, and only its last words are read.
        if (errors.length > KEPT_ERRORS) {
          errors.shift();
        }
      }
    })();
    this.#live = live;
    return live;
  }
}

/** The limits as an event of the chat, marked where they are those before the turn. */
function limitsEvent(limits: AgentLimits, start: boolean): ChatEvent {
  return start ? { type: "limits", limits, start } : { type: "limits", limits };
}

/** What a process of Claude Code is started with that only a new process changes. */
function keyOf(turn: ClaudeTurn): string {
  return JSON.stringify([
    turn.command,
    turn.configFile,
    turn.read,
    turn.web === true,
    turn.effort,
  ]);
}

/**
 * Whether the process that waits takes a message of the turn: it runs, was started so,
 * goes on with its session, and takes its model by a request where it is another,
 * which the default of Claude Code, without an alias to ask for, doesn't.
 */
function fits(live: Live, key: string, turn: ClaudeTurn): boolean {
  return (
    !live.closed &&
    live.key === key &&
    live.session === turn.session &&
    (live.model === "") === (turn.model === "")
  );
}

/** Whether a line answers the request of the id, and how; null for any other line. */
export function controlAnswer(line: string, id: string): boolean | null {
  let event: Record<string, unknown>;
  try {
    event = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  const response = event.response as Record<string, unknown> | undefined;
  if (event.type !== "control_response" || response?.request_id !== id) {
    return null;
  }
  return response.subtype === "success";
}

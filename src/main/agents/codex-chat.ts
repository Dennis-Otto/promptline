/**
 * Codex as the agent of the chat, with the user's ChatGPT: `codex exec` for each
 * message, the prompt on stdin, its stream of JSON lines as the events of the chat.
 * Its only tools are those of Promptline, approved as Claude Code's are, and its search of
 * the web where the user lets the chat onto it: no shell, no apps, plugins or browser, and
 * none of its own pictures, which go through generate_pictures so that the chat shows them. The configuration of the
 * user stays out, and the token of the server comes in the environment, never on the
 * command line.
 */
import { randomUUID } from "node:crypto";
import { sessionId } from "../../shared/chat-log.ts";
import type { Text } from "../../shared/i18n.ts";
import { limitHitIn } from "../../shared/limit-stop.ts";
import {
  type AgentProcess,
  agentTurn,
  type ChatEvent,
  COMPACT_AT,
  decoded,
  lines,
  SERVER,
  WEB_SEARCH,
} from "./claude.ts";
import { type CodexRollouts, tokensBetween } from "./codex-usage.ts";
import { type Steering, steerPrompt } from "./steer.ts";

/** The variable of the environment that gives Codex the token of the server of Promptline. */
export const CODEX_TOKEN_VARIABLE = "PROMPTLINE_CHAT_TOKEN";

/**
 * The file with the rules of Promptline in the folder that Codex runs in, which it reads
 * as the instructions of a project: of those of a server of MCP it shows its model only
 * the first line, and the command line of Windows is too short for them. A name of its
 * own, so that no other agent reads it too.
 */
export const CODEX_RULES_FILE = "promptline-rules.md";

/** How much of the file with the rules Codex reads at most, in bytes. */
export const CODEX_RULES_BYTES = 131_072;

/** The features of Codex that the chat leaves off: all that reaches beyond Promptline. */
const OFF = [
  "shell_tool",
  "image_generation",
  "apps",
  "plugins",
  "browser_use",
  "computer_use",
  "in_app_browser",
];

/** What a message to Codex needs: the server, its session, its model and the pictures that go with it. */
export interface CodexTurn {
  /** The address of the server of Promptline. */
  readonly url: string;
  readonly session: string | null;
  /** The slug of a model of the catalog of Codex, or empty for its own default. */
  readonly model: string;
  /** How long the model reasons, as Codex names it; empty for its own default. */
  readonly effort?: string;
  /** Pictures that go with the message, as files. */
  readonly images: readonly string[];
  /** Whether it may search the web; not unless given. */
  readonly web?: boolean;
}

/**
 * The arguments of `codex exec` for a message, or `codex exec resume` to go on with a
 * session. The values of the configuration need no quotes, as Codex takes what isn't
 * TOML as text, so that the command line of Windows passes them as they are.
 */
export function codexChatArgs(turn: CodexTurn): string[] {
  const server = `mcp_servers.${SERVER}`;
  const session = sessionId(turn.session);
  return [
    "exec",
    ...(session ? ["resume"] : []),
    // The pictures first: --image takes each value up to the next flag.
    ...turn.images.flatMap((file) => ["--image", file]),
    "--json",
    "--skip-git-repo-check",
    "--ignore-user-config",
    ...OFF.flatMap((feature) => ["--disable", feature]),
    "-c",
    `${server}.url=${turn.url}`,
    "-c",
    `${server}.bearer_token_env_var=${CODEX_TOKEN_VARIABLE}`,
    "-c",
    `${server}.default_tools_approval_mode=approve`,
    // A tool of Promptline may take minutes, such as the pictures that Codex makes.
    "-c",
    `${server}.tool_timeout_sec=900`,
    // The index of OpenAI rather than the web itself, so that no page that asks for it gets
    // Codex to open an address with words of the chat in it; read_web_page reads pages as
    // they are now.
    "-c",
    `web_search=${turn.web ? "cached" : "disabled"}`,
    "-c",
    "approval_policy=never",
    "-c",
    `project_doc_fallback_filenames=['${CODEX_RULES_FILE}']`,
    // Codex cuts it after 32 KB unless told.
    "-c",
    `project_doc_max_bytes=${CODEX_RULES_BYTES}`,
    // As Claude Code: every step reads the whole chat again.
    "-c",
    `model_auto_compact_token_limit=${COMPACT_AT}`,
    ...(turn.model ? ["--model", turn.model] : []),
    ...(turn.effort ? ["-c", `model_reasoning_effort=${turn.effort}`] : []),
    ...(session ? [session] : ["--sandbox", "read-only"]),
    "-",
  ];
}

function contentText(content: unknown): string {
  return Array.isArray(content)
    ? content
        .map((part) =>
          part && typeof part === "object" && "text" in part
            ? String(part.text)
            : "",
        )
        .join("")
    : "";
}

/**
 * The events of the chat in one line of the stream of Codex: its thread as the
 * session, what it says, that it thinks, the tools of Promptline that it calls and how
 * they end, and the end of the turn, with that a limit of the plan stopped it, as of
 * `now`; none for a line it doesn't know or that is no JSON.
 */
export function parseCodexLine(
  line: string,
  now: number = Date.now(),
): ChatEvent[] {
  let event: Record<string, unknown>;
  try {
    event = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return [];
  }
  switch (event.type) {
    case "thread.started":
      return typeof event.thread_id === "string"
        ? [{ type: "session", id: event.thread_id }]
        : [];
    case "turn.completed":
      return [{ type: "done", ok: true, text: "" }];
    case "turn.failed": {
      const error = (event.error ?? {}) as { message?: unknown };
      const text = String(error.message ?? "");
      return [...limitHit(text, now), { type: "done", ok: false, text }];
    }
    case "error": {
      const message = String(event.message ?? "");
      // It says so of each new try too, after which it goes on.
      const again = RECONNECTING.exec(message);
      if (again) {
        const [attempt, most] = [Number(again[1]), Number(again[2])];
        return [
          {
            type: "status",
            status: "retry",
            ...(attempt > 0 && most > 0 ? { attempt, most } : {}),
          },
        ];
      }
      return [...limitHit(message, now), { type: "error", message }];
    }
    case "item.started":
    case "item.completed":
      return itemEvents(
        event.type === "item.completed",
        (event.item ?? {}) as Record<string, unknown>,
      );
    default:
      return [];
  }
}

/** What Codex says as it tries to reach its service again: "Reconnecting... 2/5 (…)", or that it waits for the network. */
const RECONNECTING = /^Reconnecting\b(?:\W+(\d+)\/(\d+))?/;

/** That a limit of the plan stopped Codex, where its error says so. */
function limitHit(message: string, now: number): ChatEvent[] {
  const hit = limitHitIn(message, now);
  return hit ? [{ type: "limit-hit", resets: hit.resets }] : [];
}

/**
 * The events of a search of the web by Codex, which says only as it is done what it
 * searched for, or which page of its index it opened, with the addresses that it found.
 */
function searchEvents(
  completed: boolean,
  id: string,
  item: Record<string, unknown>,
): ChatEvent[] {
  if (!completed) {
    return [{ type: "calling", id, name: WEB_SEARCH }];
  }
  const found = (Array.isArray(item.results) ? item.results : []).flatMap(
    (each: { url?: unknown } | null) =>
      typeof each?.url === "string" ? [each.url] : [],
  );
  const action = (item.action ?? {}) as Record<string, unknown>;
  const query = action.type === "search" ? String(item.query ?? "") : "";
  const [page] = found;
  // One that names neither, such as a look for a word on a page, tells the user nothing.
  if (!query && !page) {
    return [];
  }
  return [
    {
      type: "tool",
      id,
      name: WEB_SEARCH,
      input: query ? { query } : { url: page },
    },
    { type: "tool-result", id, ok: true, text: found.join("\n") },
  ];
}

/** The events of an item of a turn of Codex, as it starts or as it is done. */
function itemEvents(
  completed: boolean,
  item: Record<string, unknown>,
): ChatEvent[] {
  if (item.type === "agent_message" && completed) {
    return typeof item.text === "string" && item.text
      ? [{ type: "text", text: item.text }]
      : [];
  }
  if (item.type === "reasoning" && completed) {
    return [
      {
        type: "thinking",
        text: typeof item.text === "string" ? item.text : "",
      },
    ];
  }
  const id = String(item.id);
  if (item.type === "web_search") {
    return searchEvents(completed, id, item);
  }
  if (item.type !== "mcp_tool_call" || item.server !== SERVER) {
    return [];
  }
  if (!completed) {
    return [
      {
        type: "tool",
        id,
        name: String(item.tool),
        input: item.arguments ?? {},
      },
    ];
  }
  const error = item.error as { message?: unknown } | null | undefined;
  const result = item.result as { content?: unknown } | null | undefined;
  const said = error
    ? String(error.message ?? "")
    : contentText(result?.content);
  return said
    ? [
        {
          type: "tool-result",
          id,
          ok: !error && item.status === "completed",
          text: said,
        },
      ]
    : [];
}

/**
 * What a line of Codex says of the progress of its turn: that the turn started, or that
 * a tool of Promptline starts or ended, by its id; null for any other line.
 */
export function progressOf(
  line: string,
): "turn" | { readonly id: string; readonly started: boolean } | null {
  let event: Record<string, unknown>;
  try {
    event = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (event.type === "turn.started") {
    return "turn";
  }
  const item = (event.item ?? {}) as Record<string, unknown>;
  return (event.type === "item.started" || event.type === "item.completed") &&
    item.type === "mcp_tool_call" &&
    item.server === SERVER
    ? { id: String(item.id), started: event.type === "item.started" }
    : null;
}

/**
 * Sends one message to Codex and yields what it does, until it is done; as Claude
 * Code's turn, a process that fails says why, and one that is stopped says no more.
 * What the user writes while it works comes from `steering`: as Codex reads its input
 * only once, it stops at the next step where no tool of Promptline runs, so that no
 * change is cut in half, and goes on in its session with what the user wrote, all
 * that it did before kept, with the pictures that went with it. What comes after its
 * turn ended waits in `steering`. With `rollouts`, it says the limits of the plan
 * that Codex wrote last before it begins, and after each run what the run cost and
 * the limits then, from the file of its session.
 */
export async function* askCodex(
  spawn: (args: readonly string[]) => AgentProcess,
  prompt: string,
  turn: CodexTurn,
  text: Text,
  signal?: AbortSignal,
  steering?: Steering,
  rollouts?: Pick<CodexRollouts, "thread" | "latest">,
): AsyncGenerator<ChatEvent> {
  let message = prompt;
  let asked = turn;
  const first = await rollouts?.latest();
  if (first) {
    yield { type: "limits", limits: first, start: true };
  }
  for (;;) {
    // The tokens of the thread before the run: none in a thread that it starts.
    const before = asked.session
      ? ((await rollouts?.thread(asked.session))?.totals ?? null)
      : { input: 0, cached: 0, output: 0 };
    // Stopped before it runs, as while the links of the message or the rollouts were
    // read: a signal that ended already tells nobody, so it is asked.
    if (signal?.aborted) {
      yield { type: "done", ok: false, text: "" };
      return;
    }
    const cut = new AbortController();
    const running = new Set<string>();
    // Only once its turn started does the session hold the message.
    let begun = false;
    // Stops the process where a message waits and no tool of Promptline runs.
    const cutWhereSafe = () => {
      if (begun && (steering?.waiting ?? 0) > 0 && running.size === 0) {
        cut.abort();
      }
    };
    const parse = (line: string) => {
      const progress = progressOf(line);
      if (progress === "turn") {
        begun = true;
      } else if (progress?.started) {
        running.add(progress.id);
      } else if (progress) {
        running.delete(progress.id);
      }
      cutWhereSafe();
      return parseCodexLine(line);
    };
    steering?.listen(cutWhereSafe);
    // Codex numbers the items of each run from the start: the calls of a run get a
    // mark of their own, so that the chat shows each in a row of its own.
    const mark = randomUUID().slice(0, 8);
    let session = asked.session;
    // Why it failed, in the first words of it: Codex says it as an error, again as the
    // end of its turn, and its process ends with a code; the chat says it once.
    let failure: string | null = null;
    let done = false;
    try {
      for await (const event of agentTurn(
        spawn(codexChatArgs(asked)),
        message,
        parse,
        text,
        signal ? AbortSignal.any([signal, cut.signal]) : cut.signal,
        "Codex",
      )) {
        if (event.type === "error") {
          failure ??= event.message;
          continue;
        }
        if (event.type === "session") {
          session = event.id;
        }
        if (event.type === "done") {
          // The end of the turn that was stopped, or that ended just as a message
          // came: the turn goes on with it, unless the stop button ended it too.
          if (cut.signal.aborted && !signal?.aborted) {
            continue;
          }
          steering?.listen(null);
          done = true;
          if (!event.ok && !event.text && failure !== null) {
            yield { ...event, text: failure };
            continue;
          }
        }
        yield event.type === "tool" || event.type === "tool-result"
          ? { ...event, id: `${mark}-${event.id}` }
          : event;
      }
      if (failure !== null && !done && !cut.signal.aborted) {
        yield { type: "error", message: failure };
      }
    } finally {
      steering?.listen(null);
    }
    const after = rollouts && session ? await rollouts.thread(session) : null;
    if (after) {
      yield {
        type: "usage",
        tokens: tokensBetween(before, after.totals),
        usd: null,
      };
      if (after.limits) {
        yield { type: "limits", limits: after.limits };
      }
    }
    if (!cut.signal.aborted || signal?.aborted) {
      return;
    }
    // Only a message that waits stops it.
    const steers = (steering as Steering).take();
    for (const steer of steers) {
      yield { type: "steered", id: steer.id };
    }
    message = steerPrompt(
      steers.map((steer) => steer.prompt),
      true,
    );
    // The pictures of the first message went with it; those written meanwhile go now.
    asked = {
      ...asked,
      session,
      images: steers.flatMap((steer) => steer.images ?? []),
    };
  }
}

/** A model of the catalog of Codex: its slug, and its name as the chat shows it. */
export interface CodexModel {
  readonly slug: string;
  readonly name: string;
}

/** The models of a catalog of Codex that it lists for the user, as `codex debug models` prints it. */
export function catalogModels(json: string): CodexModel[] {
  let catalog: unknown;
  try {
    catalog = JSON.parse(json);
  } catch {
    return [];
  }
  const list = (
    Array.isArray(catalog)
      ? catalog
      : ((catalog as { models?: unknown } | null)?.models ?? [])
  ) as Record<string, unknown>[];
  return Array.isArray(list)
    ? list.flatMap((model) =>
        model &&
        typeof model.slug === "string" &&
        /^[a-z0-9][a-z0-9.-]{0,63}$/.test(model.slug) &&
        model.visibility === "list"
          ? [
              {
                slug: model.slug,
                name:
                  typeof model.display_name === "string"
                    ? model.display_name
                    : model.slug,
              },
            ]
          : [],
      )
    : [];
}

/** The models that Codex offers the user, read from its catalog; none where it can't say. */
export async function codexModels(child: AgentProcess): Promise<CodexModel[]> {
  child.stdin.end("");
  const exit = new Promise<void>((resolve) => {
    child.on("close", () => resolve());
    child.on("error", () => resolve());
  });
  const drained = (async () => {
    for await (const _ of lines(child.stderr)) {
      // What it says on stderr doesn't matter.
    }
  })();
  let json = "";
  for await (const text of decoded(child.stdout)) {
    json += text;
  }
  await drained;
  await exit;
  return catalogModels(json);
}

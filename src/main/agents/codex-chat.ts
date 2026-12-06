/**
 * Codex as the agent of the chat, with the user's ChatGPT: `codex exec` for each
 * message, the prompt on stdin, its stream of JSON lines as the events of the chat.
 * Its only tools are those of Promptline, approved as Claude Code's are: no shell, no
 * search of the web, no apps, plugins or browser, and none of its own pictures, which
 * go through generate_pictures so that the chat shows them. The configuration of the
 * user stays out, and the token of the server comes in the environment, never on the
 * command line.
 */
import type { Text } from "../../shared/i18n.ts";
import {
  type AgentProcess,
  agentTurn,
  type ChatEvent,
  lines,
  SERVER,
} from "./claude.ts";

/** The variable of the environment that gives Codex the token of the server of Promptline. */
export const CODEX_TOKEN_VARIABLE = "PROMPTLINE_CHAT_TOKEN";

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
}

/**
 * The arguments of `codex exec` for a message, or `codex exec resume` to go on with a
 * session. The values of the configuration need no quotes, as Codex takes what isn't
 * TOML as text, so that the command line of Windows passes them as they are.
 */
export function codexChatArgs(turn: CodexTurn): string[] {
  const server = `mcp_servers.${SERVER}`;
  return [
    "exec",
    ...(turn.session ? ["resume"] : []),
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
    "-c",
    "web_search=disabled",
    "-c",
    "approval_policy=never",
    ...(turn.model ? ["--model", turn.model] : []),
    ...(turn.effort ? ["-c", `model_reasoning_effort=${turn.effort}`] : []),
    ...(turn.session ? [turn.session] : ["--sandbox", "read-only"]),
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
 * they end, and the end of the turn; none for a line it doesn't know or that is no JSON.
 */
export function parseCodexLine(line: string): ChatEvent[] {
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
      return [{ type: "done", ok: false, text: String(error.message ?? "") }];
    }
    case "error":
      return [{ type: "error", message: String(event.message ?? "") }];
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
  if (item.type !== "mcp_tool_call" || item.server !== SERVER) {
    return [];
  }
  const id = String(item.id);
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
 * Sends one message to Codex and yields what it does, until it is done; as Claude
 * Code's turn, a process that fails says why, and one that is stopped says no more.
 */
export async function* askCodex(
  spawn: (args: readonly string[]) => AgentProcess,
  prompt: string,
  turn: CodexTurn,
  text: Text,
  signal?: AbortSignal,
): AsyncGenerator<ChatEvent> {
  yield* agentTurn(
    spawn(codexChatArgs(turn)),
    prompt,
    parseCodexLine,
    text,
    signal,
  );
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
  for await (const chunk of child.stdout) {
    json += chunk.toString();
  }
  await drained;
  await exit;
  return catalogModels(json);
}

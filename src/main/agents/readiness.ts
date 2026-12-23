/**
 * Whether the agents of the chat are there and signed in, which the setup of the first
 * start shows: Claude Code by `claude auth status`, whose JSON says loggedIn, and Codex
 * by `codex login status`, which ends with 0 once it is signed in. Only that answer is
 * read; the name and the address of the account stay in the process.
 */
import { type AgentProcess, decoded } from "./claude.ts";

/**
 * Not there, there but not signed in, too old for the chat to count on it, or ready for
 * the chat.
 */
export type AgentState = "missing" | "signed-out" | "outdated" | "ready";

export interface Readiness {
  readonly claude: AgentState;
  readonly codex: AgentState;
}

/** Starts a program of an agent with the arguments, as the chat starts it. */
export type RunAgent = (
  args: readonly string[],
  program: string,
) => AgentProcess;

/** How long an answer may take before the agent counts as not there, in ms. */
export const READINESS_WAIT = 15_000;

/**
 * The time that a process has, which doesn't keep Node running by itself: the process
 * does while it runs, and one that ended leaves nothing to wait for.
 */
const giveUp = (done: () => void, ms: number) => setTimeout(done, ms).unref();

/** What a process wrote and how it ended; null where it didn't start or took too long. */
export async function finished(
  child: AgentProcess,
  most: number = READINESS_WAIT,
  wait: (done: () => void, ms: number) => unknown = giveUp,
): Promise<{ readonly code: number | null; readonly out: string } | null> {
  child.stdin.end("");
  let out = "";
  const read = (async () => {
    for await (const text of decoded(child.stdout)) {
      out += text;
    }
  })().catch(() => {});
  // What it says on stderr doesn't matter, but it is read, so that the process ends.
  const drained = (async () => {
    for await (const _ of child.stderr) {
      // Nothing to keep.
    }
  })().catch(() => {});
  // A process that ended is never killed after: Windows may have given its number to
  // another one by then, which a kill would end with its children.
  let ended = false;
  return new Promise((resolve) => {
    child.on("error", () => {
      ended = true;
      resolve(null);
    });
    child.on("close", (code) => {
      ended = true;
      void Promise.all([read, drained]).then(() => resolve({ code, out }));
    });
    wait(() => {
      if (!ended) {
        child.kill();
        resolve(null);
      }
    }, most);
  });
}

/** Whether a line of JSON says that Claude Code is signed in; null where it isn't that JSON. */
export function claudeSignedIn(out: string): boolean | null {
  try {
    const status = JSON.parse(out) as { loggedIn?: unknown } | null;
    return typeof status?.loggedIn === "boolean" ? status.loggedIn : null;
  } catch {
    return null;
  }
}

/**
 * Whether Claude Code and Codex are ready: Claude Code by the command of the settings,
 * Codex by its program, null where it isn't installed. A Claude Code that names its
 * version but doesn't know `auth status` is an old one: the chat may still work.
 */
export async function readiness(
  run: RunAgent,
  claudeCommand: string,
  codexProgram: string | null,
  most: number = READINESS_WAIT,
): Promise<Readiness> {
  const [claude, codex] = await Promise.all([
    agentReadiness("claude", run, claudeCommand, codexProgram, most),
    agentReadiness("codex", run, claudeCommand, codexProgram, most),
  ]);
  return { claude, codex };
}

/**
 * Whether one of the agents is ready, as readiness tells it, such as the one that may
 * take over where a limit of the plan stopped the other.
 */
export async function agentReadiness(
  agent: keyof Readiness,
  run: RunAgent,
  claudeCommand: string,
  codexProgram: string | null,
  most: number = READINESS_WAIT,
): Promise<AgentState> {
  if (agent === "codex") {
    if (codexProgram === null) {
      return "missing";
    }
    const status = await finished(run(["login", "status"], codexProgram), most);
    return status?.code === 0 ? "ready" : "signed-out";
  }
  const status = await finished(run(["auth", "status"], claudeCommand), most);
  const signedIn = status ? claudeSignedIn(status.out.trim()) : null;
  if (signedIn !== null) {
    return signedIn ? "ready" : "signed-out";
  }
  const version = await finished(run(["--version"], claudeCommand), most);
  return version?.code === 0 && /\d+\.\d+/.test(version.out)
    ? "outdated"
    : "missing";
}

/**
 * What the agent of the chat costs: the tokens of a task, how long it took, and how much
 * of the limits of the user's plan it used, and the limits that are left, as Claude Code
 * and Codex tell them. Each agent says them in its own words; these are the plain values
 * that the main process keeps, the chat logs and the page shows. Read leniently: a value
 * that is missing or wrong is left out, never a reason to fail.
 */
import type { ChatAgent } from "./chat-log.ts";

/**
 * The agents of the chat, as chat-log.ts lists them in CHAT_AGENTS, which its entries
 * of costs take from here: a list of its own, so that neither module needs the other
 * as it loads.
 */
export const USAGE_AGENTS: readonly ChatAgent[] = ["claude", "codex"];

/** The tokens of a task: all that went in, the part of it read from the cache, and all that came out. */
export interface TokenCount {
  readonly input: number;
  readonly cached: number;
  readonly output: number;
}

/** The length of the window of five hours, in minutes, as both agents count it. */
export const FIVE_HOURS = 300;

/** The length of the window of a week, in minutes. */
export const WEEK = 10_080;

/** A window of the limits of the plan: how long it is, how much of it is used, and when it starts anew. */
export interface LimitWindow {
  /** How long it is, in minutes: FIVE_HOURS or WEEK. */
  readonly minutes: number;
  /** How much of it is used, in percent: 0 to 100, more where the agent ran past it. */
  readonly used: number;
  /** When it starts anew, in ms since 1970; null where the agent didn't say. */
  readonly resets: number | null;
}

/** The limits of the plan of an agent, as it said them last. */
export interface AgentLimits {
  readonly agent: ChatAgent;
  /** When the agent said them, in ms since 1970. */
  readonly at: number;
  /** The window of five hours first, then that of the week, where the agent told them. */
  readonly windows: readonly LimitWindow[];
  /** The plan, such as plus or max, where the agent told it. */
  readonly plan?: string;
}

/** The limits of both agents, as the main process keeps them and sends them to the page. */
export type KnownLimits = Partial<Record<ChatAgent, AgentLimits>>;

/** What a task of the chat cost, as the row under its answer says it. */
export interface TaskCost {
  readonly agent: ChatAgent;
  /** How long it took, from the message of the user to the end of the last turn, in ms. */
  readonly ms: number;
  /** Its tokens, where the agent told them. */
  readonly tokens?: TokenCount;
  /** How much of the window of five hours it used, in percent points, where it is known. */
  readonly quota?: number;
  /** How much of the window of the week it used, in percent points, where it is known. */
  readonly week?: number;
  /** What the agent estimates that it cost, in US dollars, where it says so. */
  readonly usd?: number;
}

/** A count of tokens that the agent gives: a whole number, not below 0; null for anything else. */
function count(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : null;
}

/** A share in percent or a number of points: finite and not below 0; null for anything else. */
function share(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

/** The tokens that a file or a message gives; null where they aren't tokens. */
export function tokensFrom(raw: unknown): TokenCount | null {
  const tokens = (raw ?? {}) as Record<string, unknown>;
  const input = count(tokens.input);
  const cached = count(tokens.cached);
  const output = count(tokens.output);
  return input === null || cached === null || output === null
    ? null
    : { input, cached: Math.min(cached, input), output };
}

/** The tokens of two turns of a task together; those of one where the other is unknown. */
export function addTokens(
  a: TokenCount | null,
  b: TokenCount | null,
): TokenCount | null {
  if (a === null || b === null) {
    return a ?? b;
  }
  return {
    input: a.input + b.input,
    cached: a.cached + b.cached,
    output: a.output + b.output,
  };
}

/** A window of limits that a file or a message gives; null where it is none. */
function windowFrom(raw: unknown): LimitWindow | null {
  const window = (raw ?? {}) as Record<string, unknown>;
  const minutes = count(window.minutes);
  const used = share(window.used);
  const resets = window.resets === null ? null : count(window.resets);
  return minutes === null || minutes === 0 || used === null
    ? null
    : { minutes, used, resets };
}

/** The limits of an agent that a file or a message gives; null where they are none. */
export function limitsFrom(raw: unknown): AgentLimits | null {
  const limits = (raw ?? {}) as Record<string, unknown>;
  const at = count(limits.at);
  const windows = Array.isArray(limits.windows)
    ? limits.windows.flatMap((each) => windowFrom(each) ?? [])
    : [];
  if (
    !USAGE_AGENTS.includes(limits.agent as ChatAgent) ||
    at === null ||
    windows.length === 0
  ) {
    return null;
  }
  return {
    agent: limits.agent as ChatAgent,
    at,
    windows,
    ...(typeof limits.plan === "string" && /^[\w .-]{1,40}$/.test(limits.plan)
      ? { plan: limits.plan }
      : {}),
  };
}

/** The limits of both agents that a file or a message gives, each where it is right. */
export function knownLimitsFrom(raw: unknown): KnownLimits {
  const known = (raw ?? {}) as Record<string, unknown>;
  return Object.fromEntries(
    USAGE_AGENTS.flatMap((agent) => {
      const limits = limitsFrom(known[agent]);
      return limits?.agent === agent ? [[agent, limits]] : [];
    }),
  );
}

/** The window of limits of a length, such as that of five hours; null where the agent told none. */
export function windowOf(
  limits: AgentLimits | null | undefined,
  minutes: number,
): LimitWindow | null {
  return limits?.windows.find((window) => window.minutes === minutes) ?? null;
}

/** How much of a window is used at a time: nothing once it started anew. */
export function usedAt(window: LimitWindow, now: number): number {
  return window.resets !== null && window.resets <= now ? 0 : window.used;
}

/** How much a reset time may move between two reports of one window, in ms. */
const SAME_WINDOW = 5 * 60_000;

/**
 * How much of a window a task used, in percent points, from the limits before it and
 * after it: the growth within the same window, or all that is used of a window that
 * started anew meanwhile; null where either doesn't tell the window.
 */
export function windowUsed(
  before: AgentLimits | null | undefined,
  after: AgentLimits | null | undefined,
  minutes: number,
): number | null {
  const was = windowOf(before, minutes);
  const is = windowOf(after, minutes);
  if (!(was && is && after)) {
    return null;
  }
  const same =
    was.resets === null ||
    is.resets === null ||
    Math.abs(was.resets - is.resets) <= SAME_WINDOW;
  const start = same ? usedAt(was, after.at) : 0;
  return Math.max(0, is.used - start);
}

/**
 * What a task cost: how long it took, its tokens, and what it used of the windows of
 * five hours and of the week, from the limits before and after it; the estimate in
 * dollars where the agent gave one.
 */
export function taskCost(
  agent: ChatAgent,
  ms: number,
  tokens: TokenCount | null,
  usd: number | null,
  before: AgentLimits | null | undefined,
  after: AgentLimits | null | undefined,
): TaskCost {
  const quota = windowUsed(before, after, FIVE_HOURS);
  const week = windowUsed(before, after, WEEK);
  return {
    agent,
    ms: Math.max(0, Math.round(ms)),
    ...(tokens ? { tokens } : {}),
    ...(quota === null ? {} : { quota }),
    ...(week === null ? {} : { week }),
    ...(usd === null ? {} : { usd }),
  };
}

/** What a task cost as a file or a message gives it; null where it isn't that. */
export function taskCostFrom(raw: unknown): TaskCost | null {
  const cost = (raw ?? {}) as Record<string, unknown>;
  const ms = count(cost.ms);
  if (!USAGE_AGENTS.includes(cost.agent as ChatAgent) || ms === null) {
    return null;
  }
  const tokens = tokensFrom(cost.tokens);
  const quota = share(cost.quota);
  const week = share(cost.week);
  const usd = share(cost.usd);
  return {
    agent: cost.agent as ChatAgent,
    ms,
    ...(tokens ? { tokens } : {}),
    ...(quota === null ? {} : { quota }),
    ...(week === null ? {} : { week }),
    ...(usd === null ? {} : { usd }),
  };
}

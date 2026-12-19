/**
 * What Codex costs and the limits of the user's ChatGPT, as Codex writes them into the
 * file of each of its sessions, the rollout `sessions/YYYY/MM/DD/rollout-…-<thread>.jsonl`
 * in its home: each `token_count` that it writes after an answer of the model holds the
 * tokens of the thread so far and the limits of the plan as the server told them. The
 * stream of `codex exec --json` says neither, so the chat reads the file before and
 * after each run. A file can grow to many MB, so only its end is read.
 */
import { open, readdir, stat } from "node:fs/promises";
import path from "node:path";
import type {
  AgentLimits,
  LimitWindow,
  TokenCount,
} from "../../shared/agent-usage.ts";

/** The tokens of a thread so far and the limits of the plan, as the end of its rollout says them. */
export interface RolloutUsage {
  readonly totals: TokenCount | null;
  readonly limits: AgentLimits | null;
}

/** A number that Codex writes, or null for anything else. */
function numberOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** The tokens of a thread so far, as `total_token_usage` says them: the cached ones are among those that went in. */
function totalsOf(raw: unknown): TokenCount | null {
  const usage = (raw ?? {}) as Record<string, unknown>;
  const input = numberOf(usage.input_tokens);
  const cached = numberOf(usage.cached_input_tokens) ?? 0;
  const output = numberOf(usage.output_tokens);
  return input === null || output === null
    ? null
    : { input, cached: Math.min(cached, input), output };
}

/** A window of the limits of Codex: how much of it is used in percent, its length, and when it starts anew in seconds. */
function windowOf(raw: unknown): LimitWindow[] {
  const window = (raw ?? {}) as Record<string, unknown>;
  const used = numberOf(window.used_percent);
  const minutes = numberOf(window.window_minutes);
  const resets = numberOf(window.resets_at);
  return used === null || minutes === null || minutes <= 0
    ? []
    : [{ minutes, used, resets: resets === null ? null : resets * 1000 }];
}

/**
 * The limits of the plan in a `token_count` of Codex, as of the time of its line: its
 * windows the shorter first; null where it has none, as where the limit was reached,
 * or where they are those of another limit than that of Codex itself.
 */
function limitsOf(raw: unknown, at: number): AgentLimits | null {
  const limits = (raw ?? {}) as Record<string, unknown>;
  if (limits.limit_id !== undefined && limits.limit_id !== "codex") {
    return null;
  }
  const windows = [
    ...windowOf(limits.primary),
    ...windowOf(limits.secondary),
  ].sort((a, b) => a.minutes - b.minutes);
  if (windows.length === 0) {
    return null;
  }
  return {
    agent: "codex",
    at,
    windows,
    ...(typeof limits.plan_type === "string" ? { plan: limits.plan_type } : {}),
  };
}

/** The tokens and the limits that a line of a rollout tells, each null where it tells none; null for a line that isn't a `token_count`. */
export function tokenCountOf(
  line: string,
  now = Date.now(),
): RolloutUsage | null {
  if (!/"type":\s*"token_count"/.test(line)) {
    return null;
  }
  let event: Record<string, unknown>;
  try {
    event = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  const payload = (event.payload ?? {}) as Record<string, unknown>;
  if (payload.type !== "token_count") {
    return null;
  }
  const at = Date.parse(String(event.timestamp));
  const info = (payload.info ?? {}) as Record<string, unknown>;
  return {
    totals: totalsOf(info.total_token_usage),
    limits: limitsOf(payload.rate_limits, Number.isNaN(at) ? now : at),
  };
}

/** How much of the end of a rollout is read, more each time where it found nothing. */
const TAILS = [256 * 1024, 4 * 1024 * 1024, 32 * 1024 * 1024];

/**
 * The tokens of the thread so far and the limits, as the last `token_count` of its
 * rollout that tells each says them; null where the file can't be read. Only its end
 * is read, a longer one where that holds none.
 */
export async function lastUsage(file: string): Promise<RolloutUsage | null> {
  let handle: Awaited<ReturnType<typeof open>>;
  try {
    handle = await open(file, "r");
  } catch {
    return null;
  }
  try {
    const { size } = await handle.stat();
    let totals: TokenCount | null = null;
    let limits: AgentLimits | null = null;
    for (const tail of TAILS) {
      const start = Math.max(0, size - tail);
      const buffer = Buffer.alloc(size - start);
      await handle.read(buffer, 0, buffer.length, start);
      const lines = buffer.toString("utf8").split("\n");
      // The first line of a part from the middle of the file is cut.
      if (start > 0) {
        lines.shift();
      }
      for (let at = lines.length - 1; at >= 0 && !(totals && limits); at -= 1) {
        const usage = tokenCountOf(lines[at] as string);
        totals ??= usage?.totals ?? null;
        limits ??= usage?.limits ?? null;
      }
      if ((totals && limits) || start === 0) {
        break;
      }
    }
    return { totals, limits };
  } finally {
    await handle.close();
  }
}

/** The names in a folder, newest first by their names, which Codex writes as numbers of the date; none where it can't be read. */
async function namesOf(folder: string): Promise<string[]> {
  try {
    return (await readdir(folder)).sort().reverse();
  } catch {
    return [];
  }
}

/** The folders of the days of the sessions of Codex, newest first, at most `count`. */
async function dayFolders(home: string, count: number): Promise<string[]> {
  const sessions = path.join(home, "sessions");
  const days: string[] = [];
  for (const year of await namesOf(sessions)) {
    for (const month of await namesOf(path.join(sessions, year))) {
      for (const day of await namesOf(path.join(sessions, year, month))) {
        days.push(path.join(sessions, year, month, day));
        if (days.length === count) {
          return days;
        }
      }
    }
  }
  return days;
}

/** How many days of sessions the search for a rollout looks through, the newest first. */
const DAYS = 400;

/** How many days the newest rollout is looked for in: a thread goes on in the file of the day it started. */
const RECENT_DAYS = 7;

/** When a file was written last, in ms since 1970; null where it can't be read, as one gone meanwhile. */
export async function modifiedAt(file: string): Promise<number | null> {
  try {
    return (await stat(file)).mtimeMs;
  } catch {
    return null;
  }
}

/** Whether a file is a rollout of Codex. */
function isRollout(name: string): boolean {
  return name.startsWith("rollout-") && name.endsWith(".jsonl");
}

/**
 * The rollouts of the sessions of Codex in its home, the folder that CODEX_HOME names:
 * the file of a thread, found once, and the one written last, whose end has the limits
 * that the server told last.
 */
export class CodexRollouts {
  readonly #home: string;
  readonly #files = new Map<string, string>();

  constructor(home: string) {
    this.#home = home;
  }

  /** The tokens and the limits of a thread, as its rollout ends; null where it has none. */
  async thread(thread: string): Promise<RolloutUsage | null> {
    const file = await this.#find(thread);
    return file ? lastUsage(file) : null;
  }

  /** The limits of the plan as the rollout written last ends with them; null where there are none. */
  async latest(): Promise<AgentLimits | null> {
    let newest: { file: string; at: number } | null = null;
    for (const day of await dayFolders(this.#home, RECENT_DAYS)) {
      for (const name of (await namesOf(day)).filter(isRollout)) {
        const file = path.join(day, name);
        const at = await modifiedAt(file);
        if (at !== null && at > (newest?.at ?? -1)) {
          newest = { file, at };
        }
      }
    }
    return newest ? ((await lastUsage(newest.file))?.limits ?? null) : null;
  }

  /** The rollout of a thread, by its id at the end of its name; null where there is none. */
  async #find(thread: string): Promise<string | null> {
    const known = this.#files.get(thread);
    if (known) {
      return known;
    }
    const end = `-${thread}.jsonl`;
    for (const day of await dayFolders(this.#home, DAYS)) {
      const name = (await namesOf(day)).find(
        (each) => isRollout(each) && each.endsWith(end),
      );
      if (name) {
        const file = path.join(day, name);
        this.#files.set(thread, file);
        return file;
      }
    }
    return null;
  }
}

/** The tokens of a run, from those of its thread before and after it; null where either is unknown or they don't add up. */
export function tokensBetween(
  before: TokenCount | null,
  after: TokenCount | null,
): TokenCount | null {
  if (!(before && after)) {
    return null;
  }
  const input = after.input - before.input;
  const cached = after.cached - before.cached;
  const output = after.output - before.output;
  return input < 0 || cached < 0 || output < 0
    ? null
    : { input, cached: Math.min(cached, input), output };
}

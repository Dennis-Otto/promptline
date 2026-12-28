/**
 * When a limit of the user's plan runs short or stops the agent of the chat: the window
 * that is nearly used up, which the chat warns of and tells the agent of, so that it
 * keeps its state and notes what is left; the words of Claude Code and of Codex that
 * say that a limit stopped them, and when it starts anew; and what the agent reads as
 * it goes on after the reset, or as the other agent takes over, which can't go on in
 * the session of the first: where the task stopped, what is left of it, the steps made
 * in the drawing and the drawing as it is. Plain functions, for the main process, the
 * window and the tests.
 */
import {
  type AgentLimits,
  FIVE_HOURS,
  type LimitWindow,
  USAGE_AGENTS,
  usedAt,
  WEEK,
} from "./agent-usage.ts";
import type { ChatAgent, ChatEntry } from "./chat-log.ts";
import type { Document } from "./document/model.ts";

/** Below how many percent left of a window the chat warns and tells the agent. */
export const LOW_LEFT = 10;

/** The share left of a window at a time, in percent. */
function leftAt(window: LimitWindow, now: number): number {
  return Math.max(0, 100 - usedAt(window, now));
}

/**
 * The window of the limits that runs short: of those with less than `threshold`
 * percent left, the one with the least; null where none runs short, as one that
 * started anew meanwhile.
 */
export function lowWindow(
  limits: AgentLimits | null | undefined,
  now: number,
  threshold: number = LOW_LEFT,
): LimitWindow | null {
  let low: LimitWindow | null = null;
  for (const window of limits?.windows ?? []) {
    if (
      leftAt(window, now) < threshold &&
      (low === null || leftAt(window, now) < leftAt(low, now))
    ) {
      low = window;
    }
  }
  return low;
}

/** How much a reset time may move between two reports of one window, in ms. */
const SAME_WINDOW = 5 * 60_000;

/**
 * Whether the chat warns of a window that runs short: not where it warned of the same
 * window before, by when it starts anew, which may move a little from one report to
 * the next. `warned` holds when each window that it warned of starts anew, by its
 * agent and its length.
 */
export function warnsOf(
  warned: ReadonlyMap<string, number | null>,
  agent: ChatAgent,
  window: LimitWindow,
): boolean {
  const key = warnKey(agent, window);
  if (!warned.has(key)) {
    return true;
  }
  const before = warned.get(key) ?? null;
  return (
    before !== null &&
    window.resets !== null &&
    Math.abs(before - window.resets) > SAME_WINDOW
  );
}

/** The key of a window among those warned of: its agent and its length. */
export function warnKey(agent: ChatAgent, window: LimitWindow): string {
  return `${agent}:${window.minutes}`;
}

/** A time to come, roughly, for the agent: in hours and minutes, or in minutes. */
function aboutText(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** The name of a window for the agent. */
function windowName(window: LimitWindow): string {
  if (window.minutes === FIVE_HOURS) {
    return "5-hour";
  }
  return window.minutes === WEEK ? "weekly" : `${window.minutes}-minute`;
}

/**
 * What Promptline tells the agent where a window runs short: how much is left and
 * when it starts anew, and that it keeps its state and notes what is left, so that the
 * task goes on after the reset or with the other agent, which reads only what it left.
 */
export function limitNote(window: LimitWindow, now: number): string {
  const until =
    window.resets !== null && window.resets > now
      ? `, which starts anew in about ${aboutText(window.resets - now)}`
      : "";
  return `(A note of Promptline: only ${Math.round(leftAt(window, now))} % of the ${windowName(window)} limit of the user's plan is left${until}. Where the limit stops you, the task goes on after the reset or with the other agent, which knows only what you leave. So that nothing is lost: keep a checkpoint now, named before limit, and note with note_progress what of the task is done and what is still left, both in one message with your next calls, as each round of its own takes from the limit too; note it again only after a large part, likewise beside other calls; and go on with the task.)`;
}

/** The words of Claude Code and of Codex that say a limit of the user's plan stopped them. */
export const LIMIT_WORDS =
  /you['’]ve hit your\b[^.·|]*?\blimit|usage limit reached|you['’]ve reached your\b[^.·|]*?\blimit/i;

/** The months as Codex writes them, by their place. */
const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

/** The ms of each unit of a time that Codex says to wait. */
const UNITS: Readonly<Record<string, number>> = {
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

/**
 * When a limit starts anew, as the words of the agent say it, in ms since 1970: Claude
 * Code of before after a bar, in seconds; Codex in so many hours and minutes, or at a
 * time of the day where the user is, maybe with its date; null where they say no time.
 */
function resetIn(words: string, now: number): number | null {
  const epoch = /limit reached\|(\d{9,11})\b/i.exec(words);
  if (epoch) {
    return Number(epoch[1]) * 1000;
  }
  const within = /try again in ([^.]+)/i.exec(words)?.[1] ?? "";
  const parts = [...within.matchAll(/(\d+(?:\.\d+)?)\s*(d|h|m|s)[a-z]*/gi)].map(
    (part) =>
      Number(part[1]) * (UNITS[(part[2] as string).toLowerCase()] as number),
  );
  if (parts.length > 0) {
    return now + parts.reduce((sum, part) => sum + part, 0);
  }
  const at =
    /try again at (?:([a-z]{3})[a-z]* (\d{1,2})(?:st|nd|rd|th)?,? (\d{4}),? )?(\d{1,2}):(\d{2}) ?([ap])\.?m/i.exec(
      words,
    );
  if (!at) {
    return null;
  }
  const hours = (Number(at[4]) % 12) + (/p/i.test(at[6] as string) ? 12 : 0);
  const minutes = Number(at[5]);
  if (at[1]) {
    const month = MONTHS.indexOf((at[1] as string).toLowerCase());
    return month < 0
      ? null
      : new Date(Number(at[3]), month, Number(at[2]), hours, minutes).getTime();
  }
  // A time of the day alone: today, or tomorrow where it passed.
  const day = new Date(now);
  day.setHours(hours, minutes, 0, 0);
  if (day.getTime() <= now) {
    // The same time of the next day, which is 23 or 25 hours on where the clocks change.
    day.setDate(day.getDate() + 1);
  }
  return day.getTime();
}

/**
 * Whether words of the agent, such as its error or the end of its turn, say that a
 * limit of the user's plan stopped it, and when the limit starts anew where they say
 * so; null for any other words.
 */
export function limitHitIn(
  words: string,
  now: number,
): { readonly resets: number | null } | null {
  return LIMIT_WORDS.test(words) ? { resets: resetIn(words, now) } : null;
}

/** How long after a reset the chat goes on, in ms, so that the limit surely started anew. */
export const RESUME_MARGIN = 60_000;

/**
 * When the task goes on after a stop at a limit: a little after the time that the
 * agent said, or after now where that passed, so that a wrong time never has it try
 * again and again; else after the window that is used up starts anew, the later where
 * both are; null where neither tells.
 */
export function resumeTime(
  said: number | null,
  limits: AgentLimits | null | undefined,
  now: number,
): number | null {
  if (said !== null) {
    return Math.max(said, now) + RESUME_MARGIN;
  }
  const full = (limits?.windows ?? []).flatMap((window) =>
    window.used >= 100 && window.resets !== null && window.resets > now
      ? [window.resets]
      : [],
  );
  return full.length > 0 ? Math.max(...full) + RESUME_MARGIN : null;
}

/** Whether the limits of an agent leave it something now: none of its windows used up. */
export function hasQuota(
  limits: AgentLimits | null | undefined,
  now: number,
): boolean {
  return !(limits?.windows ?? []).some((window) => leftAt(window, now) <= 0);
}

/** Where the user's task stands, as the agent noted it: what is done and what is still left. */
export interface Progress {
  readonly done: readonly string[];
  readonly left: readonly string[];
}

/** The most items of each list of a note of the progress. */
export const MAX_PROGRESS_ITEMS = 20;

/** The most characters of an item of a note of the progress. */
export const MAX_PROGRESS_ITEM = 200;

/** The items of a list of a note, each a short text, the empty ones left out. */
function itemsOf(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw
        .flatMap((item) =>
          typeof item === "string" && item.trim()
            ? [item.trim().slice(0, MAX_PROGRESS_ITEM)]
            : [],
        )
        .slice(0, MAX_PROGRESS_ITEMS)
    : [];
}

/** A note of the progress as a file or the agent gives it; null where it says nothing. */
export function progressFrom(raw: unknown): Progress | null {
  const progress = (raw ?? {}) as Record<string, unknown>;
  const done = itemsOf(progress.done);
  const left = itemsOf(progress.left);
  return done.length + left.length > 0 ? { done, left } : null;
}

/** A stop of the agent at a limit of the user's plan, as the chat keeps it under its task. */
export interface LimitStop {
  /** The agent that stopped. */
  readonly agent: ChatAgent;
  /** When the task goes on, in ms since 1970; null where no time is known. */
  readonly resets: number | null;
  /** Whether it goes on by itself then, as the settings said and until the user cancels it. */
  readonly resume: boolean;
  /** What the steps of the agent in the drawing were called, in the task that stopped. */
  readonly steps?: readonly string[];
  /** The other agent, where it was set up and had quota as this one stopped, to take over. */
  readonly other?: ChatAgent;
}

/** The most steps that a stop keeps, the newest. */
export const MAX_STEPS = 30;

/** The most characters of the name of a step that a stop keeps. */
const MAX_STEP = 80;

/** The names of the steps that a stop keeps: the newest, each short. */
export function stepNames(labels: readonly string[]): string[] {
  return labels
    .flatMap((label) =>
      typeof label === "string" && label.trim()
        ? [label.trim().slice(0, MAX_STEP)]
        : [],
    )
    .slice(-MAX_STEPS);
}

/** A stop at a limit as a file or a message gives it; null where it isn't one. */
export function limitStopFrom(raw: unknown): LimitStop | null {
  const stop = (raw ?? {}) as Record<string, unknown>;
  if (!USAGE_AGENTS.includes(stop.agent as ChatAgent)) {
    return null;
  }
  const resets =
    Number.isSafeInteger(stop.resets) && (stop.resets as number) > 0
      ? (stop.resets as number)
      : null;
  const steps = Array.isArray(stop.steps) ? stepNames(stop.steps) : [];
  const other =
    USAGE_AGENTS.includes(stop.other as ChatAgent) && stop.other !== stop.agent
      ? (stop.other as ChatAgent)
      : null;
  return {
    agent: stop.agent as ChatAgent,
    resets,
    resume: stop.resume === true && resets !== null,
    ...(steps.length > 0 ? { steps } : {}),
    ...(other ? { other } : {}),
  };
}

/**
 * The place of the stop at a limit that the chat ends with: the last of them, with no
 * message of the user after it; -1 where there is none.
 */
export function limitAtEnd(entries: readonly ChatEntry[]): number {
  for (let at = entries.length - 1; at >= 0; at -= 1) {
    const type = (entries[at] as ChatEntry).type;
    if (type === "user") {
      return -1;
    }
    if (type === "limit") {
      return at;
    }
  }
  return -1;
}

/**
 * Where a task stands that a stop at a limit ended, by the place of the stop: the note
 * of its progress that the agent wrote last, and the steps made in the drawing, back
 * over each time that it went on after a stop before; never from a task before it.
 */
export function stoppedTask(
  entries: readonly ChatEntry[],
  at: number,
): { readonly progress: Progress | null; readonly steps: readonly string[] } {
  let progress: Progress | null = null;
  const steps: (readonly string[])[] = [];
  for (let each = at; each >= 0; each -= 1) {
    const entry = entries[each] as ChatEntry;
    if (entry.type === "limit") {
      steps.unshift(entry.steps ?? []);
    } else if (entry.type === "progress") {
      progress ??= { done: entry.done, left: entry.left };
    } else if (entry.type === "user" && entry.steered !== true) {
      // The message that went on after a stop before belongs to the same task.
      let before = each - 1;
      while (
        before >= 0 &&
        !["user", "limit"].includes((entries[before] as ChatEntry).type)
      ) {
        before -= 1;
      }
      if (entries[before]?.type !== "limit") {
        break;
      }
    }
  }
  return { progress, steps: steps.flat().slice(-MAX_STEPS) };
}

/** The name of an agent as the agent reads it. */
function agentName(agent: ChatAgent): string {
  return agent === "codex" ? "Codex" : "Claude Code";
}

/** The most layers whose names the state of the drawing says. */
const MAX_LAYER_NAMES = 8;

/**
 * The drawing as it is now, in a line for the agent that goes on: how many objects on
 * which layers, how many plates, and the checkpoints kept.
 */
export function drawingState(
  document: Document,
  checkpoints: readonly { readonly name: string }[],
): string {
  const names = document.layers.map((layer) => layer.name);
  const shown =
    names.length > MAX_LAYER_NAMES
      ? `${names.slice(0, MAX_LAYER_NAMES).join(", ")}, …`
      : names.join(", ");
  const kept =
    checkpoints.length > 0
      ? `; checkpoints: ${checkpoints.map((each) => each.name).join(", ")}`
      : "";
  return `The drawing now: ${Object.keys(document.objects).length} object(s) on ${names.length} layer(s) (${shown}), ${document.plates ?? 1} plate(s)${kept}.`;
}

/**
 * What the agent reads before the message that goes on after a stop at a limit, by
 * the place of the stop: the same agent goes on in its session from where it stopped;
 * the other one takes over, with the steps made, what was noted as done and as left,
 * and the drawing as it is, as the chat so far comes before it. The message of the
 * user follows it.
 */
export function goOnText(
  entries: readonly ChatEntry[],
  at: number,
  agent: ChatAgent,
  drawing: string,
): string {
  const stop = entries[at] as { readonly type: "limit" } & LimitStop;
  const { progress, steps } = stoppedTask(entries, at);
  const left =
    progress && progress.left.length > 0
      ? `\nStill left, as noted:\n${progress.left.map((item) => `- ${item}`).join("\n")}`
      : "";
  if (stop.agent === agent) {
    return `Your work on the task stopped at a limit of the user's plan, which started anew; go on with it from where you stopped. Look at the drawing as it is now with get_document, and do what is left, without doing again what is done.${left}\n\nThe user's message:\n`;
  }
  const made =
    steps.length > 0
      ? `\nThe steps it made in the drawing: ${steps.join("; ")}.`
      : "";
  const done =
    progress && progress.done.length > 0
      ? `\nDone, as noted: ${progress.done.join("; ")}.`
      : "";
  return `${agentName(stop.agent)} worked on the task of the chat above until a limit of the user's plan stopped it, and you take over, as its session can't go on with you.${made}${done}${left}\n${drawing}\nLook at the drawing with get_document first, then do what is left, without doing again what is done.\n\nThe user's message:\n`;
}

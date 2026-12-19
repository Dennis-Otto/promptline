/**
 * What the agent of the chat cost and what is left of the limits of the user's plan,
 * in words, as the window and the phone show them: the line under the last answer of a
 * task, and the line under the field with the limits of the agent chosen.
 */
import {
  type AgentLimits,
  FIVE_HOURS,
  type LimitWindow,
  type TaskCost,
  type TokenCount,
  usedAt,
  WEEK,
} from "./agent-usage.ts";
import type { MessageKey, Text } from "./i18n.ts";

/** A number with at most one decimal, as the language writes it. */
function decimal(value: number, text: Text): string {
  const tenths = Math.round(value * 10);
  return tenths % 10 === 0
    ? String(tenths / 10)
    : text("usage.decimal", {
        whole: Math.floor(tenths / 10),
        tenth: tenths % 10,
      });
}

/** How long a task took: in seconds below a minute, in minutes and seconds below an hour, else in hours and minutes. */
export function durationText(ms: number, text: Text): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) {
    return text("usage.seconds", { s: seconds });
  }
  if (seconds < 3600) {
    return text("usage.minutes", {
      m: Math.floor(seconds / 60),
      s: seconds % 60,
    });
  }
  return text("usage.hours", {
    h: Math.floor(seconds / 3600),
    m: Math.floor((seconds % 3600) / 60),
  });
}

/** A count of tokens, short: whole below a thousand, else in thousands or millions with a decimal. */
function countText(count: number, text: Text): string {
  if (count < 1000) {
    return String(count);
  }
  return count < 999_950
    ? text("usage.thousand", { n: decimal(count / 1000, text) })
    : text("usage.million", { n: decimal(count / 1_000_000, text) });
}

/** The tokens of a task: all of them, and the share that came from the cache. */
export function tokensText(tokens: TokenCount, text: Text): string {
  const all = text("usage.tokens", {
    n: countText(tokens.input + tokens.output, text),
  });
  return tokens.cached > 0
    ? text("usage.cached", {
        tokens: all,
        share: percentText((tokens.cached / tokens.input) * 100, text),
      })
    : all;
}

/** A share in percent, with a decimal below 10. */
export function percentText(points: number, text: Text): string {
  return text("usage.percent", {
    n: points < 10 ? decimal(points, text) : String(Math.round(points)),
  });
}

/**
 * A share of a limit that a task used: under 1 % where it shows as nothing, as a
 * gauge of whole points shows less than a point.
 */
export function shareText(points: number, text: Text): string {
  return points < 0.05 ? text("usage.underOne") : percentText(points, text);
}

/** An estimate in US dollars, with its cents. */
function usdText(usd: number, text: Text): string {
  const cents = Math.round(usd * 100);
  return text("usage.usd", {
    whole: Math.floor(cents / 100),
    cents: String(cents % 100).padStart(2, "0"),
  });
}

/**
 * What a task cost, as the line under its last answer says it: how long it took, its
 * tokens, and how much of the limits of the plan it used; the estimate in dollars only
 * where no share of a limit is known.
 */
export function costText(cost: TaskCost, text: Text): string {
  const parts = [durationText(cost.ms, text)];
  if (cost.tokens) {
    parts.push(tokensText(cost.tokens, text));
  }
  if (cost.quota !== undefined) {
    parts.push(text("usage.fiveHours", { share: shareText(cost.quota, text) }));
  }
  if (cost.week !== undefined) {
    parts.push(text("usage.week", { share: shareText(cost.week, text) }));
  }
  if (cost.quota === undefined && cost.week === undefined && cost.usd) {
    parts.push(usdText(cost.usd, text));
  }
  return parts.join(" · ");
}

/** The rows of the costs made, for each entry in each language. */
const costRows = new WeakMap<TaskCost, { text: Text; html: string }>();

/**
 * The row under the last answer of a task with what it cost, made once for its entry:
 * the window and the phone draw their rows again as the chat streams and scrolls, and
 * find it finished.
 */
export function costRowHtml(cost: TaskCost, text: Text): string {
  const made = costRows.get(cost);
  if (made?.text === text) {
    return made.html;
  }
  const html = `<li class="cost-row" title="${escapeText(text("usage.costHint"))}">${escapeText(costText(cost, text))}</li>`;
  costRows.set(cost, { text, html });
  return html;
}

/** Text for HTML, its signs that mark up escaped. */
function escapeText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Two digits of a time of the day. */
function two(value: number): string {
  return String(value).padStart(2, "0");
}

/** When a window starts anew, where the user is: the time of the day within a day, else the date. */
export function resetText(resets: number, now: number, text: Text): string {
  const date = new Date(resets);
  return resets - now < 86_400_000
    ? text("usage.time", {
        hours: two(date.getHours()),
        minutes: two(date.getMinutes()),
      })
    : text("usage.date", {
        day: two(date.getDate()),
        month: two(date.getMonth() + 1),
      });
}

/** The words of each window that the line of the limits names, by its length in minutes. */
const WINDOW_TEXTS: readonly (readonly [number, MessageKey])[] = [
  [FIVE_HOURS, "usage.leftFiveHours"],
  [WEEK, "usage.leftWeek"],
];

/** The share left of a window, in percent. */
export function leftOf(window: LimitWindow, now: number): number {
  return Math.max(0, 100 - usedAt(window, now));
}

/** Below how many percent left a window is short, which the line marks. */
export const SHORT = 10;

/**
 * The limits of an agent as the line under the field says them: how much is left of
 * the windows of five hours and of the week, and until when; whether one is short; and
 * when the agent told them, for the hint. Null where it told neither window.
 */
export function limitsText(
  limits: AgentLimits,
  now: number,
  text: Text,
): {
  readonly line: string;
  readonly short: boolean;
  readonly hint: string;
} | null {
  const shown = WINDOW_TEXTS.flatMap(([minutes, key]) => {
    const window = limits.windows.find((each) => each.minutes === minutes);
    if (!window) {
      return [];
    }
    const left = text(key, { share: percentText(leftOf(window, now), text) });
    const open = window.resets !== null && window.resets > now;
    return [
      {
        words: open
          ? text("usage.until", {
              left,
              time: resetText(window.resets as number, now, text),
            })
          : left,
        short: leftOf(window, now) < SHORT,
      },
    ];
  });
  if (shown.length === 0) {
    return null;
  }
  const said = new Date(limits.at);
  return {
    line: shown.map((each) => each.words).join(" · "),
    short: shown.some((each) => each.short),
    hint: text(
      limits.agent === "codex" ? "usage.hintCodex" : "usage.hintClaude",
      {
        time: `${two(said.getHours())}:${two(said.getMinutes())}`,
      },
    ),
  };
}

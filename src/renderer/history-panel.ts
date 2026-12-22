/**
 * The list of the history in the sidebar: each step with what it did and who did it,
 * the user or an agent of the chat, the newest at the top; the steps that undo took
 * back stand above the current one, paler, until a new step drops them. A click on a
 * step goes back or forward to it, and the bottom row is the document as it opened.
 * A step that measured the height with the red dot shows, once clicked, where it
 * measured and what (data-heights). A checkpoint stands right above the step after
 * which it was kept, marked with a flag, and a click on it brings its drawing back as
 * a new step; one whose place the history no longer has stands at the top. Of a long
 * history, the steps far from the current one come behind a button, as the list is made
 * anew with each step.
 */
import { Flag, FolderOpen, Sparkles, User } from "lucide";
import { HEIGHT_LABELS } from "../shared/document/bed.ts";
import type { HistoryList } from "../shared/document/history.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";
import { stepLabel } from "./step-labels.ts";

/** How many steps before and after the current one the list shows at first. */
export const STEPS_SHOWN = 200;

/**
 * The rows of the list, each going to its position: how many steps are done after it;
 * at most so many either side of the current one, and the checkpoints among the others.
 */
export function historyHtml(
  list: HistoryList,
  locale: Locale = "en",
  most = STEPS_SHOWN,
): string {
  const text = textOf(locale);
  const current = list.done.length;
  const row = (
    position: number,
    label: string,
    icon: string,
    who: string,
    undone: boolean,
    heights = false,
  ) =>
    `<li class="step${undone ? " undone" : ""}"${position === current ? ' aria-current="step"' : ""}>` +
    `<button type="button" data-step="${position}"${heights ? " data-heights" : ""} title="${escapeHtml(text(heights ? "history.heights" : "history.goTo", { label }))}">` +
    `<span class="icon" aria-hidden="true">${icon}</span>` +
    `<span class="label">${escapeHtml(label)}</span>` +
    `<span class="who">${escapeHtml(who)}</span></button></li>`;
  const step = (
    entry: HistoryList["done"][number],
    position: number,
    undone: boolean,
  ) =>
    row(
      position,
      stepLabel(entry.label, locale),
      iconSvg(entry.agent === null ? User : Sparkles),
      entry.agent ?? text("history.you"),
      undone,
      HEIGHT_LABELS.includes(entry.label),
    );
  // The checkpoints by their place, the newest first.
  const marks = new Map<number | null, string>();
  for (const { name, position } of list.checkpoints ?? []) {
    marks.set(
      position,
      `<li class="checkpoint">` +
        `<button type="button" data-checkpoint="${escapeHtml(name)}" title="${escapeHtml(text("history.backTo", { name }))}">` +
        `<span class="icon" aria-hidden="true">${iconSvg(Flag)}</span>` +
        `<span class="label">${escapeHtml(name)}</span>` +
        `<span class="who">${escapeHtml(text("history.checkpoint"))}</span></button></li>` +
        (marks.get(position) ?? ""),
    );
  }
  const marked = (position: number, html: string) =>
    (marks.get(position) ?? "") + html;
  /** The button that shows the steps left out, where some are. */
  const more = (left: number) =>
    left > 0
      ? `<li class="more-steps"><button type="button" data-more-steps>${escapeHtml(text("history.more", { count: formatNumber(locale, left) }))}</button></li>`
      : "";
  // The undone steps from the farthest down to the next, then the done ones from the newest.
  const undone = list.undone
    .map((entry, at) =>
      marked(
        current + at + 1,
        at < most ? step(entry, current + at + 1, true) : "",
      ),
    )
    .reverse();
  const older = current - most;
  const done = list.done
    .map((entry, at) =>
      marked(at + 1, at >= older ? step(entry, at + 1, false) : ""),
    )
    .reverse();
  return [
    marks.get(null) ?? "",
    more(list.undone.length - most),
    ...undone,
    ...done,
    more(older),
    marked(0, row(0, text("history.start"), iconSvg(FolderOpen), "", false)),
  ].join("");
}

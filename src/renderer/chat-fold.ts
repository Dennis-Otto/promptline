/**
 * The steps of a finished answer, folded: an answer that called thirty tools pushed the
 * question and its pictures out of sight, so a run of steps that ended well becomes one
 * row, "28 steps", which a click opens. What went wrong, what the agent wrote and what it
 * made stay in sight, and so do the steps of an answer that still goes on. Plain
 * functions over the rows of the chat, which src/renderer/index.ts folds, for the tests.
 */
import type { Text } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/**
 * What a row of the chat is to the fold: a tool that ended well, a closed thought, the
 * row that folds a run, or any other, which ends a run.
 */
export type RowKind = "step" | "thought" | "fold" | "other";

/** How many rows a run has at least to fold: fewer take no more room than what folds them is worth. */
export const FOLD_FROM = 4;

/** How many names of steps the row says, as its tooltip. */
const NAMES = 8;

/** A run of rows that folds: its first and its last row, and how many tools it called. */
export interface Fold {
  readonly from: number;
  readonly to: number;
  readonly steps: number;
}

/**
 * The runs of rows that fold, of those before `end`, where an answer that still goes on
 * begins: at least FOLD_FROM steps and thoughts in a row, with a tool among them. The
 * rows that fold them already count for nothing, so that two runs that meet, as older
 * messages come in above, become one.
 */
export function foldsOf(
  rows: readonly RowKind[],
  end: number = rows.length,
): Fold[] {
  const folds: Fold[] = [];
  let from = -1;
  let to = -1;
  let count = 0;
  let steps = 0;
  const close = () => {
    if (count >= FOLD_FROM && steps > 0) {
      folds.push({ from, to, steps });
    }
    from = -1;
    count = 0;
    steps = 0;
  };
  for (const [at, kind] of rows.slice(0, Math.max(0, end)).entries()) {
    if (kind === "other") {
      close();
      continue;
    }
    from = from < 0 ? at : from;
    to = at;
    count += kind === "fold" ? 0 : 1;
    steps += kind === "step" ? 1 : 0;
  }
  close();
  return folds;
}

/** What the row says of its steps as a tooltip: their names, each once, the first few of them. */
export function foldTitle(names: readonly string[]): string {
  const each = [...new Set(names)];
  return each.slice(0, NAMES).join(" · ") + (each.length > NAMES ? " · …" : "");
}

/** The row that folds a run of steps, with the button that shows them. */
export function foldRowHtml(
  steps: number,
  names: readonly string[],
  text: Text,
): string {
  return `<li class="step-fold" data-steps="${steps}"><button type="button" aria-expanded="false" title="${escapeHtml(foldTitle(names))}"><span class="fold-state" aria-hidden="true"></span>${escapeHtml(text("chat.steps", { count: steps }))}</button></li>`;
}

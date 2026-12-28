/**
 * How the jobs on a material came out, in its sheet: for each process the values that
 * are proven, and below them the results, the newest first, each with its values, what
 * the user said of it, its photo and its note, so that the way to the right value shows.
 * As plain functions, so that the tests run them without a page.
 * docs/results.md
 */
import { Check, Trash2 } from "lucide";
import { laserText } from "../shared/document/laser-text.ts";
import type { LaserModule } from "../shared/document/materials.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { doneText, valuesText } from "../shared/orders/job-values.ts";
import {
  allProven,
  type Proven,
  type Result,
} from "../shared/results/result.ts";
import { resultDay, verdictText } from "../shared/results/words.ts";
import { escapeHtml } from "./html.ts";
import { iconOfSize } from "./page.ts";

/** How many results show at once; the older ones fold away. */
const SHOWN = 5;

function provenHtml({ result, times }: Proven, locale: Locale): string {
  const { work, device, at } = result;
  const date = resultDay(at, locale);
  return (
    `<li class="result-kept"><span class="result-mark">${iconOfSize(Check, 14)}</span><span><strong>${escapeHtml(doneText(work, device, locale))}</strong> ${escapeHtml(valuesText(work, locale))} ` +
    `<span class="result-when">${escapeHtml(textOf(locale)(times > 1 ? "results.provenTimes" : "results.proven", { count: times, date }))}</span></span></li>`
  );
}

function resultHtml(result: Result, locale: Locale): string {
  const text = textOf(locale);
  const { id, work, device, material, verdict, at, note, photo, kept } = result;
  const date = resultDay(at, locale);
  const remove = escapeHtml(text("results.delete", { date }));
  return (
    `<li class="result-item">` +
    (photo
      ? `<img class="result-thumbnail" src="${escapeHtml(photo)}" alt="${escapeHtml(text("results.photoShown"))}">`
      : "") +
    '<div class="result-told">' +
    `<p class="result-line"><span class="result-said ${verdict}">${escapeHtml(verdictText(work, device, material.name, verdict, locale))}</span> <strong>${escapeHtml(doneText(work, device, locale))}</strong> <span class="result-when">${escapeHtml(date)}</span></p>` +
    `<p class="result-line">${escapeHtml(valuesText(work, locale))}</p>` +
    (kept && verdict !== "good"
      ? `<p class="result-line result-when">${escapeHtml(text("results.tookOver", { values: laserText(kept.laser, work.process, work.module as LaserModule, locale) }))}</p>`
      : "") +
    (note ? `<p class="result-line">${escapeHtml(note)}</p>` : "") +
    "</div>" +
    `<button type="button" class="material-icon-button" data-result-delete="${escapeHtml(id)}" title="${remove}" aria-label="${remove}">${iconOfSize(Trash2, 14)}</button>` +
    "</li>"
  );
}

/** The section of the results in the sheet of the materials, of the material that shows. */
export function materialResultsHtml(
  results: readonly Result[],
  locale: Locale,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const proven = allProven(results);
  const list = (some: readonly Result[]) =>
    `<ul class="result-list">${some.map((each) => resultHtml(each, locale)).join("")}</ul>`;
  const older = results.slice(SHOWN);
  return (
    `<h3 class="material-heading"><span>${say("results.history")}</span></h3>` +
    `<p class="material-hint">${say("results.historyHint")}</p>` +
    (proven.length > 0
      ? `<ul class="result-proven">${proven.map((each) => provenHtml(each, locale)).join("")}</ul>`
      : "") +
    (results.length === 0
      ? `<p class="material-note">${say("results.none")}</p>`
      : list(results.slice(0, SHOWN)) +
        (older.length > 0
          ? `<details class="result-older"><summary class="result-more">${escapeHtml(text("results.more", { count: older.length }))}</summary>${list(older)}</details>`
          : "")) +
    `<div class="material-sample-buttons"><button type="button" class="material-button" data-result-act="tell">${say("results.open")}</button></div>`
  );
}

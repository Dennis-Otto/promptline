/**
 * The sheet that reports a problem: the report of the last errors as the user will
 * share it, to read first, then to copy and paste into an issue. Nothing leaves the
 * computer by itself. As a plain function, so that the tests run it without a page.
 */
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** The form of the sheet as HTML, with the report, or a word while it is read. */
export function problemSheetHtml(
  report: string | null,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return (
    `<p class="hint">${escapeHtml(text("problem.intro"))}</p>` +
    `<textarea name="report" class="problem-report" rows="12" readonly spellcheck="false" aria-label="${escapeHtml(text("problem.title"))}">${escapeHtml(report ?? text("problem.reading"))}</textarea>` +
    `<p class="hint problem-copied" role="status" hidden>${escapeHtml(text("problem.copied"))}</p>` +
    `<div class="alert-buttons"><button type="button" data-problem="close">${escapeHtml(text("settings.closeShort"))}</button>` +
    `<button type="button" data-problem="copy"${report === null ? " disabled" : ""}>${escapeHtml(text("problem.copy"))}</button>` +
    `<button type="submit" class="default" data-problem="issue"${report === null ? " disabled" : ""}>${escapeHtml(text("problem.issue"))}</button></div>`
  );
}

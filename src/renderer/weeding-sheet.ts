/**
 * The sheet that weeds a design of vinyl: how far the frame and the lines keep from
 * the parts, and which way the lines run. As plain functions, so that the tests run
 * them without a page.
 */
import {
  DEFAULT_WEEDING,
  MAX_WEEDING_MARGIN,
  WEEDING_LINES,
  type Weeding,
  type WeedingLines,
} from "../shared/document/weeding.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** The form of the sheet as HTML, in the language. */
export function weedingSheetHtml(locale: Locale = "en"): string {
  const text = textOf(locale);
  const options = WEEDING_LINES.map(
    (lines) =>
      `<option value="${lines}"${lines === DEFAULT_WEEDING.lines ? " selected" : ""}>${escapeHtml(text(`weeding.${lines}`))}</option>`,
  ).join("");
  return (
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("weeding.margin"))}</span><span class="with-unit"><input name="margin" value="${escapeHtml(formatNumber(locale, DEFAULT_WEEDING.margin))}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>` +
    `<label class="setting"><span>${escapeHtml(text("weeding.lines"))}</span><select name="lines">${options}</select></label></div>` +
    `<p class="hint">${escapeHtml(text("weeding.hint"))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-weeding="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("weeding.make"))}</button></div>`
  );
}

/** The weeding from the values of the form, or why it isn't one. */
export function readWeedingSheet(
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
): Weeding | string {
  const margin = parseMm(values.margin ?? "");
  if (margin === null || margin <= 0 || margin > MAX_WEEDING_MARGIN) {
    return textOf(locale)("weeding.refused", {
      most: formatNumber(locale, MAX_WEEDING_MARGIN),
    });
  }
  const lines = WEEDING_LINES.includes(values.lines as WeedingLines)
    ? (values.lines as WeedingLines)
    : DEFAULT_WEEDING.lines;
  return { margin, lines };
}

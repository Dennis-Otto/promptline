/**
 * The sheet that stretches a path, such as the stakes of a cake topper: down or
 * across, by how many mm (more than 0 lengthens, less shortens), and where it cuts,
 * which the path finds itself in its longest stretch of straight lines unless typed.
 * As plain functions, so that the tests run them without a page.
 */
import type {
  StretchAxis,
  StretchRequest,
} from "../shared/document/stretch.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { formatMm, parseMm } from "./inspector.ts";

/** What the sheet starts with: the way the last stretch took, and a place to cut, if any. */
export interface StretchSheetStart {
  readonly axis?: StretchAxis | undefined;
  readonly at?: number | undefined;
}

/** The form of the sheet as HTML, in the language. */
export function stretchSheetHtml(
  locale: Locale = "en",
  start: StretchSheetStart = {},
): string {
  const text = textOf(locale);
  const axis = start.axis ?? "y";
  const ways = (["y", "x"] as const)
    .map(
      (way) =>
        `<option value="${way}"${way === axis ? " selected" : ""}>${escapeHtml(text(way === "y" ? "stretch.down" : "stretch.across"))}</option>`,
    )
    .join("");
  const at =
    start.at === undefined ? "" : formatNumber(locale, formatMm(start.at));
  return (
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("stretch.axis"))}</span><select name="axis">${ways}</select></label>` +
    `<label class="setting"><span>${escapeHtml(text("stretch.by"))}</span>` +
    `<span class="with-unit"><input name="by" value="" inputmode="decimal" autocomplete="off" placeholder="${escapeHtml(text("stretch.byHint"))}"><span class="unit">mm</span></span></label>` +
    `<label class="setting"><span>${escapeHtml(text("stretch.at"))}</span>` +
    `<span class="with-unit"><input name="at" value="${escapeHtml(at)}" inputmode="decimal" autocomplete="off" placeholder="${escapeHtml(text("stretch.auto"))}"><span class="unit">mm</span></span></label></div>` +
    `<p class="hint">${escapeHtml(text("stretch.hint"))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-stretch="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("stretch.make"))}</button></div>`
  );
}

/** The stretch from the values of the form, or why it isn't one. */
export function readStretchSheet(
  values: Readonly<Record<string, string | boolean>>,
  locale: Locale = "en",
): StretchRequest | string {
  const text = textOf(locale);
  const by = parseMm(String(values.by ?? ""));
  if (by === null || by === 0) {
    return text("stretch.refusedBy");
  }
  const typed = String(values.at ?? "").trim();
  const at = typed === "" ? undefined : parseMm(typed);
  if (at === null) {
    return text("stretch.refusedAt");
  }
  return {
    axis: values.axis === "x" ? "x" : "y",
    by,
    ...(at === undefined ? {} : { at }),
  };
}

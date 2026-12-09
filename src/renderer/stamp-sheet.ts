/**
 * The sheet that makes a rubber stamp of the selection: how far the frame keeps from
 * the design, and whether its top edge has the notch that shows which way up the stamp
 * goes onto its handle; what the stamp does, and the rubber that it takes. As plain
 * functions, so that the tests run them without a page.
 */
import {
  DEFAULT_STAMP,
  MAX_STAMP_MARGIN,
  type Stamp,
} from "../shared/document/stamp.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/**
 * The form of the sheet as HTML, in the language, with the name of the rubber that the
 * drawing takes, starting from the values given, such as those of the last stamp.
 */
export function stampSheetHtml(
  rubber: string,
  locale: Locale = "en",
  stamp: Stamp = DEFAULT_STAMP,
): string {
  const text = textOf(locale);
  return (
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("stamp.margin"))}</span><span class="with-unit"><input name="margin" value="${escapeHtml(formatNumber(locale, stamp.margin))}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>` +
    `<label class="setting"><span>${escapeHtml(text("stamp.handle"))}</span><input type="checkbox" role="switch" name="handle"${stamp.handle ? " checked" : ""}></label></div>` +
    `<p class="hint">${escapeHtml(text("stamp.hint", { material: rubber }))}</p>` +
    '<p class="refusal" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-stamp="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("stamp.make"))}</button></div>`
  );
}

/** The stamp from the values of the form, a switch "on" or nothing, or why it isn't one. */
export function readStampSheet(
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
): Stamp | string {
  const margin = parseMm(values.margin ?? "");
  if (margin === null || margin <= 0 || margin > MAX_STAMP_MARGIN) {
    return textOf(locale)("stamp.refused", {
      most: formatNumber(locale, MAX_STAMP_MARGIN),
    });
  }
  return { margin, handle: values.handle === "on" };
}

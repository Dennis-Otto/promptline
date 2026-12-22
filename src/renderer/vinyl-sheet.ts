/**
 * The sheet that cuts the selection in vinyl: how the colours find each other, the
 * weeding lines of each, the margin, and whether it is iron-on vinyl, which leaves
 * mirrored. As plain functions, so that the tests run them without a page.
 */
import {
  DEFAULT_VINYL,
  MAX_VINYL_MARGIN,
  VINYL_ALIGNS,
  VINYL_WEEDING,
  type Vinyl,
  type VinylAlign,
  type VinylNames,
  type VinylWeeding,
} from "../shared/document/vinyl.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** The form of the sheet as HTML, in the language. */
export function vinylSheetHtml(locale: Locale = "en"): string {
  const text = textOf(locale);
  const select = <T extends string>(
    name: string,
    choices: readonly T[],
    chosen: T,
    label: (choice: T) => string,
  ) =>
    `<select name="${name}">${choices
      .map(
        (each) =>
          `<option value="${each}"${each === chosen ? " selected" : ""}>${escapeHtml(label(each))}</option>`,
      )
      .join("")}</select>`;
  return (
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("vinyl.align"))}</span>${select("align", VINYL_ALIGNS, DEFAULT_VINYL.align, (each) => text(`vinyl.align.${each}`))}</label>` +
    `<label class="setting"><span>${escapeHtml(text("vinyl.weeding"))}</span>${select("weeding", VINYL_WEEDING, DEFAULT_VINYL.weeding, (each) => text(`vinyl.weeding.${each}`))}</label>` +
    `<label class="setting"><span>${escapeHtml(text("vinyl.margin"))}</span><span class="with-unit"><input name="margin" value="${escapeHtml(formatNumber(locale, DEFAULT_VINYL.margin))}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>` +
    `<label class="setting"><span>${escapeHtml(text("vinyl.iron"))}</span><input type="checkbox" role="switch" name="iron"></label></div>` +
    `<p class="hint">${escapeHtml(text("vinyl.hint"))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-vinyl="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("vinyl.make"))}</button></div>`
  );
}

/** The vinyl from the values of the form, its switch on as "on", or why it isn't one. */
export function readVinylSheet(
  values: Readonly<Record<string, string | boolean>>,
  locale: Locale = "en",
): Vinyl | string {
  const margin = parseMm(String(values.margin ?? ""));
  if (margin === null || margin <= 0 || margin > MAX_VINYL_MARGIN) {
    return textOf(locale)("vinyl.refused", {
      most: formatNumber(locale, MAX_VINYL_MARGIN),
    });
  }
  return {
    align: VINYL_ALIGNS.includes(values.align as VinylAlign)
      ? (values.align as VinylAlign)
      : DEFAULT_VINYL.align,
    weeding: VINYL_WEEDING.includes(values.weeding as VinylWeeding)
      ? (values.weeding as VinylWeeding)
      : DEFAULT_VINYL.weeding,
    margin,
    iron: values.iron === true,
  };
}

/** The names of what the sheet adds, in the language of the window. */
export function vinylNamesOf(locale: Locale = "en"): VinylNames {
  const text = textOf(locale);
  return {
    layer: text("vinyl.layer"),
    plate: text("vinyl.plate"),
    mark: text("vinyl.mark"),
    frame: text("vinyl.frame"),
    weeding: {
      group: text("weeding.groupName"),
      frame: text("weeding.frameName"),
      lines: text("weeding.linesName"),
      layer: text("sticker.layer"),
    },
    laser: text("vinyl.laser"),
    printer: text("vinyl.printer"),
  };
}

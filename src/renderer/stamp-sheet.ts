/**
 * The sheet that makes a rubber stamp of the selection: the material that the drawing
 * takes, the rubber of the library unless the user chooses another in the picker that
 * every place of a material has; how far the frame keeps from the design, and whether
 * its top edge has the notch that shows which way up the stamp goes onto its handle;
 * and what the stamp does. As plain functions, so that the tests run them without a
 * page.
 */
import type { Material } from "../shared/document/materials.ts";
import {
  DEFAULT_STAMP,
  MAX_STAMP_MARGIN,
  rubberIn,
  STAMP_RUBBER,
  type Stamp,
} from "../shared/document/stamp.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";
import { materialPickerHtml } from "./material-picker.ts";

/** The material that a stamp takes where the user chooses none: the rubber of the library, else the one that the stamp adds to it. */
export function stampRubber(library: readonly Material[]): Material {
  return rubberIn(library) ?? STAMP_RUBBER;
}

/** The material that the picker of the sheet chose, else the rubber. */
export function stampMaterial(
  chosen: string | undefined,
  library: readonly Material[],
): Material {
  return library.find((each) => each.id === chosen) ?? stampRubber(library);
}

/**
 * The form of the sheet as HTML, in the language, with the material of the library
 * chosen, by default its rubber, which a library without one gets with the stamp;
 * starting from the values given, such as those of the last stamp.
 */
export function stampSheetHtml(
  library: readonly Material[],
  locale: Locale = "en",
  stamp: Stamp = DEFAULT_STAMP,
  chosen: string = stampRubber(library).id,
): string {
  const text = textOf(locale);
  return (
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("grid.material"))}</span>${materialPickerHtml(
      "material",
      library,
      locale,
      {
        chosen,
        extra: rubberIn(library) ? [] : [STAMP_RUBBER],
      },
    )}</label>` +
    `<label class="setting"><span>${escapeHtml(text("stamp.margin"))}</span><span class="with-unit"><input name="margin" value="${escapeHtml(formatNumber(locale, stamp.margin))}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>` +
    `<label class="setting"><span>${escapeHtml(text("stamp.handle"))}</span><input type="checkbox" role="switch" name="handle"${stamp.handle ? " checked" : ""}></label></div>` +
    `<p class="hint">${escapeHtml(text("stamp.hint"))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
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

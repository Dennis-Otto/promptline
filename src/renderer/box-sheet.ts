/**
 * The sheet of a box with finger joints: its sizes inside or outside, the thickness
 * of the material, about how wide a finger is, the kerf of the laser, and whether it
 * has a lid, glued on by its fingers or lying on top for a hinge. As plain functions, so that the tests run them without a page.
 */
import type { BoxSize } from "../shared/document/box.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { formatMm, parseMm } from "./inspector.ts";

const FIELDS = [
  "width",
  "depth",
  "height",
  "thickness",
  "finger",
  "kerf",
] as const;
type BoxField = (typeof FIELDS)[number];

/** The values that the sheet starts with, a small box, of 3 mm plywood where nothing says another. */
export const BOX_DEFAULTS: Record<BoxField, string> = {
  width: "100",
  depth: "80",
  height: "50",
  thickness: "3",
  finger: "",
  kerf: "0,1",
};

/** What the drawing says of the material of a new box: how thick it is, and the kerf of its cuts. */
export interface BoxSheetStart {
  readonly thickness?: number | undefined;
  readonly kerf?: number | undefined;
}

/**
 * The form of the sheet as HTML, in the language, with the thickness and the kerf of the
 * drawing's material, so that the fingers fit the sheet that the user cuts.
 */
export function boxSheetHtml(
  locale: Locale = "en",
  start: BoxSheetStart = {},
): string {
  const text = textOf(locale);
  const own: Partial<Record<BoxField, number | undefined>> = {
    thickness: start.thickness,
    kerf: start.kerf,
  };
  const fields = FIELDS.map((key) => {
    const given = own[key];
    const value = formatNumber(
      locale,
      given === undefined
        ? BOX_DEFAULTS[key].replace(",", ".")
        : formatMm(given),
    );
    const placeholder =
      key === "finger"
        ? ` placeholder="${escapeHtml(text("box.fingerAuto"))}"`
        : "";
    return (
      `<label class="setting"><span>${escapeHtml(text(`box.${key}`))}</span>` +
      `<span class="with-unit"><input name="${key}" value="${escapeHtml(value)}" inputmode="decimal" autocomplete="off"${placeholder}><span class="unit">mm</span></span></label>`
    );
  }).join("");
  return (
    `<div class="settings-group">${fields}` +
    `<label class="setting"><span>${escapeHtml(text("box.outer"))}</span><input type="checkbox" role="switch" name="outer"></label>` +
    `<label class="setting"><span>${escapeHtml(text("box.lid"))}</span><input type="checkbox" role="switch" name="lid"></label>` +
    `<label class="setting"><span>${escapeHtml(text("box.hinged"))}</span><input type="checkbox" role="switch" name="hinged"></label></div>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-box="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("box.make"))}</button></div>`
  );
}

/** The size of the box from the values of the form, or why it isn't one. */
export function readBoxSheet(
  values: Readonly<Record<string, string | boolean>>,
  locale: Locale = "en",
): BoxSize | string {
  const text = textOf(locale);
  const numbers: Partial<Record<BoxField, number>> = {};
  for (const key of FIELDS) {
    const typed = String(values[key] ?? "").trim();
    if (typed === "" && (key === "finger" || key === "kerf")) {
      continue;
    }
    const value = parseMm(typed);
    if (value === null || value < 0 || (value === 0 && key !== "kerf")) {
      return text("box.refused", { field: text(`box.${key}`) });
    }
    numbers[key] = value;
  }
  const thickness = numbers.thickness as number;
  if (numbers.finger !== undefined && numbers.finger < thickness) {
    return text("box.narrow", {
      least: formatNumber(locale, formatMm(thickness)),
    });
  }
  return {
    width: numbers.width as number,
    depth: numbers.depth as number,
    height: numbers.height as number,
    thickness,
    finger: numbers.finger,
    kerf: numbers.kerf,
    lid: values.lid === true || values.hinged === true,
    outer: values.outer === true,
    // A lid that a hinge turns lies on top, without fingers.
    ...(values.hinged === true ? { hinged: true } : {}),
  };
}

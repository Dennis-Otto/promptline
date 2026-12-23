/**
 * The sheet that scales a kit of plates while its slots keep the thickness of the
 * material: one size, as a scale in %, a width or a height; the thickness the slots
 * take; and a fit, the allowance that makes each slot that much wider than the
 * material, or none to keep each as it is drawn. A kit drawn for another thickness says
 * how wide its slots are now, as the sheet measured them, and needs no size: its slots
 * become as wide as the material. As plain functions, so that the tests run them without
 * a page.
 */
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { formatMm, parseMm } from "./inspector.ts";

/** The sizes of the sheet, one of which it takes, in the order it shows them. */
const SIZES = ["scale", "width", "height"] as const;

/** What the sheet starts with: the thickness of the material, and a fit, if any. */
export interface SlotsSheetStart {
  readonly thickness: number;
  /** How wide the slots of the selection are, in mm, as slotWidthOf measures them; none or null without slots. */
  readonly from?: number | null | undefined;
  readonly fit?: number | undefined;
}

/** A scale that keeps the slots, as the sheet reads it: one size, the scale as a factor, the thickness, the fit unless left empty, and the width of slots drawn for another board. */
export interface SlotsSheetValues {
  readonly from?: number;
  readonly scale?: number;
  readonly width?: number;
  readonly height?: number;
  readonly thickness: number;
  readonly fit?: number;
}

/** A field of numbers with its unit, its value and what it shows while empty. */
function field(
  label: string,
  name: string,
  unit: string,
  value: string,
  placeholder = "",
): string {
  return (
    `<label class="setting"><span>${escapeHtml(label)}</span>` +
    `<span class="with-unit"><input name="${name}" value="${escapeHtml(value)}" inputmode="decimal" autocomplete="off"${placeholder ? ` placeholder="${escapeHtml(placeholder)}"` : ""}><span class="unit">${unit}</span></span></label>`
  );
}

/** The form of the sheet as HTML, in the language. */
export function slotsSheetHtml(
  locale: Locale = "en",
  start: SlotsSheetStart = { thickness: 3 },
): string {
  const text = textOf(locale);
  const number = (value: number) => formatNumber(locale, formatMm(value));
  const sizes = SIZES.map((key) =>
    field(
      text(`slots.${key}`),
      key,
      key === "scale" ? "%" : "mm",
      "",
      key === "scale" ? "100" : "",
    ),
  ).join("");
  return (
    `<div class="settings-group">${sizes}</div>` +
    `<div class="settings-group">` +
    field(
      text("slots.from"),
      "from",
      "mm",
      start.from ? number(start.from) : "",
      text("slots.none"),
    ) +
    field(text("slots.thickness"), "thickness", "mm", number(start.thickness)) +
    field(
      text("slots.fit"),
      "fit",
      "mm",
      start.fit === undefined ? "" : number(start.fit),
      text("slots.fitKeep"),
    ) +
    `</div><p class="hint">${escapeHtml(text("slots.hint"))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-slots="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("slots.make"))}</button></div>`
  );
}

/** The scale from the values of the form, or why it isn't one. */
export function readSlotsSheet(
  values: Readonly<Record<string, string | boolean>>,
  locale: Locale = "en",
): SlotsSheetValues | string {
  const text = textOf(locale);
  const sizes: Partial<Record<(typeof SIZES)[number], number>> = {};
  for (const key of SIZES) {
    const typed = String(values[key] ?? "").trim();
    if (typed === "") {
      continue;
    }
    const value = parseMm(typed);
    if (value === null || value <= 0) {
      return text("slots.refused", { field: text(`slots.${key}`) });
    }
    sizes[key] = key === "scale" ? value / 100 : value;
  }
  const thickness = parseMm(String(values.thickness ?? ""));
  if (thickness === null || thickness <= 0) {
    return text("slots.refused", { field: text("slots.thickness") });
  }
  const now = String(values.from ?? "").trim();
  const from = now === "" ? undefined : parseMm(now);
  if (from === null || (from !== undefined && from <= 0)) {
    return text("slots.refused", { field: text("slots.from") });
  }
  const typed = String(values.fit ?? "").trim();
  const fit = typed === "" ? undefined : parseMm(typed);
  if (fit === null || (fit !== undefined && thickness + fit <= 0)) {
    return text("slots.refusedFit");
  }
  // Slots as wide as the material already keep that width; others come to it, or to a fit.
  const other =
    from !== undefined &&
    (Math.abs(from - thickness) >= 0.05 || fit !== undefined);
  const many = Object.keys(sizes).length;
  if (many > 1 || (many === 0 && !other)) {
    return text("slots.oneSize");
  }
  return {
    ...sizes,
    thickness,
    ...(fit === undefined ? {} : { fit }),
    ...(other ? { from } : {}),
  };
}

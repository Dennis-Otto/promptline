/**
 * The tag beside the pointer while a drag changes the drawing, as in the programs of
 * CAD: the size of a shape being drawn or scaled, and how far a move goes, in mm to a
 * tenth, in the language of the window. Plain functions, so that the tests run them.
 */
import { formatNumber, type Locale } from "../shared/i18n.ts";
import { formatPosition } from "./canvas/grid.ts";

const mm = (value: number, locale: Locale) =>
  formatNumber(locale, formatPosition(value));

/** The size of a box, such as "40.0 × 20.0 mm". */
export function sizeText(
  box: { readonly width: number; readonly height: number },
  locale: Locale = "en",
): string {
  return `${mm(box.width, locale)} × ${mm(box.height, locale)} mm`;
}

/** How far a move goes across and down, such as "Δ 12.5, −3.0 mm". */
export function offsetText(
  dx: number,
  dy: number,
  locale: Locale = "en",
): string {
  const signed = (value: number) => mm(value, locale).replace("-", "−");
  return `Δ ${signed(dx)}${locale === "de" ? "; " : ", "}${signed(dy)} mm`;
}

/** A distance, such as "12.5 mm". */
export function distanceText(value: number, locale: Locale = "en"): string {
  return `${mm(value, locale)} mm`;
}

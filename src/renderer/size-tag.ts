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

/**
 * The distance typed while a drag moves the selection, after a key: digits and one
 * comma or point, at most eight characters, and Backspace takes the last back; null
 * for a key that types nothing into it.
 */
export function typedDistance(typed: string, key: string): string | null {
  if (key === "Backspace") {
    return typed.slice(0, -1);
  }
  if (
    /^[0-9]$/.test(key) ||
    ((key === "," || key === ".") && !/[.,]/.test(typed))
  ) {
    return typed.length < 8 ? typed + key : typed;
  }
  return key === "," || key === "." ? typed : null;
}

/**
 * How far a drag moves at the distance typed: along the direction dragged, straight
 * along an axis within 10° of it, in mm to a hundredth; null without a distance.
 */
export function typedMove(
  dx: number,
  dy: number,
  typed: string,
): [number, number] | null {
  const distance = Number(typed.replace(",", "."));
  if (typed === "" || !Number.isFinite(distance)) {
    return null;
  }
  const angle = Math.atan2(dy, dx);
  const axis = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
  const along = Math.abs(angle - axis) <= (10 * Math.PI) / 180 ? axis : angle;
  // + 0 turns -0 into 0.
  const round = (value: number) => Math.round(value * 100) / 100 + 0;
  return [round(Math.cos(along) * distance), round(Math.sin(along) * distance)];
}

/** The tag while a distance is typed: the distance, and Enter that puts it there. */
export function typedText(typed: string, locale: Locale = "en"): string {
  const shown = locale === "de" ? typed.replace(".", ",") : typed;
  return `→ ${shown} mm ↵`;
}

/** A distance, such as "12.5 mm". */
export function distanceText(value: number, locale: Locale = "en"): string {
  return `${mm(value, locale)} mm`;
}

/** The words for a part of an assembly guide, its size and the plates that it is cut from, as its page and the phone say them. */
import type { Text } from "./i18n.ts";

/** A size in mm: whole mm, or a tenth below 10 mm, as the language writes it. */
export function partMm(value: number, text: Text): string {
  const tenths = Math.round(value * 10);
  return value < 10 && tenths % 10 !== 0
    ? text("usage.decimal", {
        whole: Math.floor(tenths / 10),
        tenth: tenths % 10,
      })
    : String(Math.round(value));
}

/**
 * The size of a part in words, such as "120 × 90 mm", or "120 × 90 × 5 mm" where the
 * guide says how thick it is; of pieces of several sheets each thickness.
 */
export function partSize(
  part: {
    readonly width: number;
    readonly height: number;
    readonly sheets?: readonly number[] | undefined;
  },
  text: Text,
): string {
  const sheets = (part.sheets ?? []).map((sheet) => {
    const tenths = Math.round(sheet * 10);
    return tenths % 10 === 0
      ? String(tenths / 10)
      : text("usage.decimal", {
          whole: Math.floor(tenths / 10),
          tenth: tenths % 10,
        });
  });
  return `${[
    partMm(part.width, text),
    partMm(part.height, text),
    ...(sheets.length > 0 ? [sheets.join(" / ")] : []),
  ].join(" × ")} mm`;
}

/** The plates of a part in words, such as "Plate 1" or "Plates 1 + 2"; "" where the guide needs none. */
export function onPlates(
  plates: readonly number[] | undefined,
  text: Text,
): string {
  const [first, ...more] = plates ?? [];
  return first === undefined
    ? ""
    : more.length === 0
      ? text("guide.plate", { n: first })
      : text("guide.onPlates", { plates: [first, ...more].join(" + ") });
}

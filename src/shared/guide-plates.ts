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

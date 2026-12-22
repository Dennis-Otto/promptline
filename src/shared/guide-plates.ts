/** The words for the plates that a part of an assembly guide is cut from, as its page and the phone say them. */
import type { Text } from "./i18n.ts";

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

/**
 * What the fonts of texts lack: a font draws an empty box in place of a character that
 * it doesn't have, such as the Ł of a Polish name, and a font of single strokes leaves a
 * gap, and the machine makes the one as well as the other. The text is written all the
 * same; the window says so beside it, and the agent hears it with the answer of the
 * tool that wrote it. Plain functions, for the window, the main process and the tests.
 */
import type { Text as Words } from "../i18n.ts";
import type { Document, DrawObject } from "./model.ts";
import { isSingleLine } from "./single-line.ts";
import { missingCharacters, type OutlineFont } from "./text.ts";

/** The characters that a font lacks, each once. */
export interface Lacking {
  readonly family: string;
  readonly characters: readonly string[];
}

/** A font by its family, where it has been read; null for one that hasn't. */
export type FontOf = (family: string) => OutlineFont | null;

/** What the font of a text lacks of its words; null for any other object, and where it has them all. */
export function lackingIn(object: DrawObject, fontOf: FontOf): Lacking | null {
  const font = object.kind === "text" ? fontOf(object.fontFamily) : null;
  if (!(object.kind === "text" && font)) {
    return null;
  }
  const characters = missingCharacters(font, object.text);
  return characters.length > 0
    ? { family: object.fontFamily, characters }
    : null;
}

/** What fonts lack of the texts that are new or say other words, or in another font, since a document before. */
export function lackingSince(
  before: Document,
  after: Document,
  fontOf: FontOf,
): Lacking[] {
  const found = new Map<string, Set<string>>();
  for (const object of Object.values(after.objects)) {
    const old = before.objects[object.id];
    if (
      object === old ||
      object.kind !== "text" ||
      (old?.kind === "text" &&
        old.text === object.text &&
        old.fontFamily === object.fontFamily)
    ) {
      continue;
    }
    const lacking = lackingIn(object, fontOf);
    if (lacking) {
      const characters = found.get(lacking.family) ?? new Set();
      found.set(lacking.family, characters);
      for (const character of lacking.characters) {
        characters.add(character);
      }
    }
  }
  return [...found].map(([family, characters]) => ({
    family,
    characters: [...characters],
  }));
}

/** What a font lacks, and what it draws instead, in the words of a language. */
export function lackingText(text: Words, lacking: Lacking): string {
  return text(
    isSingleLine(lacking.family) ? "fonts.lacksGap" : "fonts.lacksBox",
    { font: lacking.family, characters: lacking.characters.join(" ") },
  );
}

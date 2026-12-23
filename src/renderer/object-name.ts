/**
 * The name of an object as the window shows it. Whoever draws a shape or writes a text
 * gives it no name, so it is named by its id, such as path-1, which says nothing to
 * somebody who looks for it in the layers: such an object shows the words of its text, or
 * what it is with its number. The drawing keeps the name that it has. As a plain function,
 * so that the tests run it without a page.
 */
import type { BoxWords } from "../shared/document/box.ts";
import type { DrawObject } from "../shared/document/model.ts";
import {
  type Locale,
  type MessageKey,
  type Text,
  textOf,
} from "../shared/i18n.ts";

/** The most letters of a text that stand for its name. */
export const NAME_LETTERS = 40;

/** The ids that the window and the tools give, each a kind of shape and a number. */
const GIVEN = /^(?:rect|ellipse|path|text|image|polygon|star)-(\d+)$/;

/** What an object is called in the window: its name, or for one named by its id what it is. */
export function shownName(object: DrawObject, text: Text): string {
  const number = object.name === object.id ? GIVEN.exec(object.id)?.[1] : null;
  if (!number) {
    return object.name;
  }
  if (object.kind === "text") {
    const words = object.text.trim().split(/\s*\n/, 1)[0] as string;
    if (words !== "") {
      return words.length > NAME_LETTERS
        ? `${words.slice(0, NAME_LETTERS - 1).trimEnd()}…`
        : words;
    }
  }
  const kind =
    (object.kind === "path" && object.generator?.type) || object.kind;
  return `${text(`kind.${kind}` as MessageKey)} ${number}`;
}

/** What the panels of a box that the window makes are called. */
export function boxWords(locale: Locale): BoxWords {
  const text = textOf(locale);
  return {
    bottom: text("box.part.bottom"),
    lid: text("box.part.lid"),
    front: text("box.part.front"),
    back: text("box.part.back"),
    left: text("box.part.left"),
    right: text("box.part.right"),
  };
}

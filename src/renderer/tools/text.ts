/**
 * The text tool: a click puts a text where it is, on the top layer that isn't locked,
 * and the inspector changes its words and its size. The text keeps its outline, which
 * the font gives it, so that the canvas and the export draw it as a path. Each change
 * is one step of the history. As plain functions, so that the tests run them without
 * a page; the page gives them the outline of its font.
 */
import { boxOfIds } from "../../shared/document/measure.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  newId,
  topOpenLayer,
} from "../../shared/document/model.ts";
import { paintFor } from "../../shared/document/single-line.ts";
import {
  FONT_FAMILY,
  layoutOf,
  layoutProblem,
  type TextLayout,
} from "../../shared/document/text.ts";
import { removeEdit } from "./select.ts";
import type { Edit } from "./shapes.ts";

/**
 * The outline of a text in a size and a layout, or null where the font isn't there or
 * no glyph draws.
 */
export type Outline = (
  text: string,
  fontSize: number,
  layout?: TextLayout,
  family?: string,
) => string | null;

/** The size of a new text, in mm, where nothing says how much of the sheet shows. */
export const TEXT_SIZE = 10;

/** The sizes that a new text takes, in mm, round ones that one would type. */
const SIZES = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100];

/** The share of the sheet that shows, or of the shape it is written into, that a new text is high. */
const OF_SHEET = 0.08;
const OF_SHAPE = 0.4;
/** How many times as wide as high the first word is, about, with some room beside it. */
const WORD = 3;

/**
 * The size of a new text at a point: so high that it reads on the screen, as 10 mm on the
 * whole bed of a laser are a dozen pixels, and on a tag seen from near too large; and never
 * wider or higher than the smallest closed shape round the point has room for.
 */
export function newTextSize(
  document: Document,
  [x, y]: readonly [number, number],
  visible: { readonly width: number; readonly height: number },
): number {
  const sheet = Math.min(visible.width, visible.height) * OF_SHEET;
  let room = Number.POSITIVE_INFINITY;
  let area = Number.POSITIVE_INFINITY;
  for (const layer of document.layers.filter((each) => each.visible)) {
    for (const id of layer.objects) {
      const object = document.objects[id] as DrawObject;
      const box =
        object.kind === "text" || object.kind === "image"
          ? null
          : boxOfIds(document, [id]);
      if (
        box &&
        box.width * box.height < area &&
        x > box.x &&
        y > box.y &&
        x < box.x + box.width &&
        y < box.y + box.height
      ) {
        area = box.width * box.height;
        room = Math.min(box.height * OF_SHAPE, box.width / WORD);
      }
    }
  }
  const most = Math.min(sheet, room);
  return SIZES.findLast((size) => size <= most) ?? (SIZES[0] as number);
}

/** The step that puts a text at a point; null without an open layer or an outline. */
export function newTextEdit(
  document: Document,
  at: readonly [number, number],
  text: string,
  outline: Outline,
  fontSize: number = TEXT_SIZE,
): Edit | null {
  const layer = topOpenLayer(document);
  const d = outline(text, fontSize);
  if (!(layer && d)) {
    return null;
  }
  const id = newId(document, "text");
  const object: DrawObject = {
    id,
    kind: "text",
    name: id,
    transform: [1, 0, 0, 1, at[0], at[1]],
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    text,
    fontFamily: FONT_FAMILY,
    fontSize,
    d,
  };
  return {
    label: "Write a text",
    operations: [
      {
        type: "add-object",
        object,
        layer: layer.id,
        index: layer.objects.length,
      },
    ],
  };
}

/**
 * The step that gives each text of a selection the same size, as the labels of a set take
 * it, each with the outline of its own words; why not where one can't, null where none
 * changes.
 */
export function sizesEdit(
  document: Document,
  ids: readonly Id[],
  fontSize: number,
  outline: Outline,
  refused: Parameters<typeof textEdit>[4],
): Edit | string | null {
  const operations: Edit["operations"][number][] = [];
  for (const id of ids) {
    const edit = textEdit(document, id, { fontSize }, outline, refused);
    if (typeof edit === "string") {
      return edit;
    }
    operations.push(...(edit?.operations ?? []));
  }
  return operations.length === 0
    ? null
    : { label: "Change the size of the texts", operations };
}

/**
 * The step that gives a text other words or another size, and the outline of them;
 * why not where the size isn't one or no glyph would draw; null where it stays.
 */
export function textEdit(
  document: Document,
  id: Id,
  change: {
    readonly text?: string;
    readonly fontSize?: number;
    readonly fontFamily?: string;
  } & TextLayout,
  outline: Outline,
  refused: {
    readonly size: string;
    readonly empty: string;
    readonly layout?: string;
  },
): Edit | string | null {
  const object = document.objects[id];
  if (object?.kind !== "text") {
    return null;
  }
  const {
    text: words,
    fontSize: size,
    fontFamily: family,
    ...changedLayout
  } = change;
  const text = words ?? object.text;
  const fontFamily = family ?? object.fontFamily;
  const fontSize =
    size === undefined ? object.fontSize : Math.round(size * 100) / 100;
  if (!(fontSize > 0)) {
    return refused.size;
  }
  const layout = { ...layoutOf(object), ...layoutOf(changedLayout) };
  if (layoutProblem(layout)) {
    return refused.layout ?? refused.size;
  }
  const before = layoutOf(object);
  const sameLayout =
    layout.letterSpacing === before.letterSpacing &&
    layout.lineHeight === before.lineHeight &&
    layout.align === before.align &&
    layout.arc === before.arc;
  if (
    text === object.text &&
    fontSize === object.fontSize &&
    fontFamily === object.fontFamily &&
    sameLayout
  ) {
    return null;
  }
  const d = outline(text, fontSize, layout, fontFamily);
  if (!d) {
    return refused.empty;
  }
  // Into a single-line font or out of one, the text is stroked or filled.
  const paint = paintFor(object.style, object.fontFamily, fontFamily);
  return {
    label:
      text !== object.text
        ? "Change the text"
        : fontSize !== object.fontSize
          ? "Change the size of the text"
          : fontFamily !== object.fontFamily
            ? "Change the font of the text"
            : "Change the layout of the text",
    operations: [
      {
        type: "update-object",
        id,
        patch: {
          text,
          fontSize,
          fontFamily,
          ...layout,
          d,
          ...(paint ? { style: paint } : {}),
        },
      },
    ],
  };
}

/**
 * The step that gives a text the words typed into its field: as textEdit does, and
 * where nothing but spaces is left of them, the step that takes the text away, as
 * xTool Studio does with a text emptied, since an empty text draws nothing.
 */
export function wordsEdit(
  document: Document,
  id: Id,
  words: string,
  outline: Outline,
  refused: { readonly size: string; readonly empty: string },
): Edit | string | null {
  const object = document.objects[id];
  if (object?.kind === "text" && words.trim() === "") {
    return removeEdit(document, [id]);
  }
  return textEdit(document, id, { text: words }, outline, refused);
}

/**
 * What the user typed for a text just written before its field could take it, as
 * with a large drawing, whose document comes back a moment later: its words, null
 * while none were typed and the field still has "Text" to type over, and whether
 * Enter or Escape asked to leave the field once it is there.
 */
export interface TypedAhead {
  readonly words: string | null;
  readonly leave: boolean;
}

/**
 * The words typed ahead after a key, which then types nothing else: a letter adds
 * itself, Backspace takes the last away, or "Text" where nothing was typed, and Enter
 * or Escape leave. Null for a key that is no part of the words, such as a shortcut
 * with Ctrl or ⌘, or any key once they left.
 */
export function typeAhead(
  typed: TypedAhead,
  key: {
    readonly key: string;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
  },
): TypedAhead | null {
  if (key.ctrlKey || key.metaKey || typed.leave) {
    return null;
  }
  if (key.key === "Enter" || key.key === "Escape") {
    return { ...typed, leave: true };
  }
  if (key.key === "Backspace") {
    return { ...typed, words: [...(typed.words ?? "")].slice(0, -1).join("") };
  }
  return [...key.key].length === 1
    ? { ...typed, words: (typed.words ?? "") + key.key }
    : null;
}

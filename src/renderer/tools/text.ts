/**
 * The text tool: a click puts a text where it is, on the top layer that isn't locked,
 * and the inspector changes its words and its size. The text keeps its outline, which
 * the font gives it, so that the canvas and the export draw it as a path. Each change
 * is one step of the history. As plain functions, so that the tests run them without
 * a page; the page gives them the outline of its font.
 */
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

/** The size of a new text, in mm. */
export const TEXT_SIZE = 10;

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

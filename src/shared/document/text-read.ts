/**
 * The text of a picture, read here on the computer by Tesseract, the engine of text
 * recognition that HP began and Google carried on, under the Apache License 2.0, in
 * the build of Tesseract.js for a browser: the page reads each line with how sure it is
 * and its box, as shares of the picture, and the main process puts it in mm and, where
 * asked, writes each line as a text in its place, its letters filling the line's box.
 */
import type { Matrix, Picture } from "./model.ts";
import { type Bounds, boundsOf, outlinesOfData } from "./region.ts";
import { multiply } from "./transform.ts";

/** The languages that Promptline reads, each with its language data downloaded once. */
export const TEXT_LANGUAGES = ["deu", "eng"] as const;
export type TextLanguage = (typeof TEXT_LANGUAGES)[number];

/** How long the window may be quiet while it reads a text, in ms: it says that it is at work every few seconds. */
export const TEXT_QUIET = 30_000;

/** How long the window has at most for a text, the download of the language data included, in ms. */
export const TEXT_LONGEST = 5 * 60_000;

/** How sure of a line Tesseract is, from 0 to 100, at least, for it to be written as a text. */
export const SURE_ENOUGH = 50;

/** A box as shares of the picture, from its top left corner, each from 0 to 1. */
export interface ReadBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A line of text that Tesseract read: its words, how sure it is from 0 to 100, and its box. */
export interface ReadLine {
  readonly text: string;
  readonly confidence: number;
  readonly box: ReadBox;
}

/** The text of a picture, line by line from the top, as Tesseract reads its blocks. */
export interface ReadText {
  readonly lines: readonly ReadLine[];
}

const share = (value: unknown): value is number =>
  typeof value === "number" && value >= 0 && value <= 1;

/** A line that the page sent, or null for anything else. */
function lineOf(raw: unknown): ReadLine | null {
  const line = (raw ?? {}) as Record<string, unknown>;
  const box = (line.box ?? {}) as Record<string, unknown>;
  return typeof line.text === "string" &&
    typeof line.confidence === "number" &&
    line.confidence >= 0 &&
    line.confidence <= 100 &&
    share(box.x) &&
    share(box.y) &&
    share(box.width) &&
    share(box.height)
    ? {
        text: line.text,
        confidence: line.confidence,
        box: { x: box.x, y: box.y, width: box.width, height: box.height },
      }
    : null;
}

/** The text that the page sent, or null for anything that isn't one. */
export function readTextOf(raw: unknown): ReadText | null {
  const sent = (raw ?? {}) as Record<string, unknown>;
  if (!Array.isArray(sent.lines)) {
    return null;
  }
  const lines = sent.lines.map(lineOf);
  return lines.every((line) => line !== null)
    ? { lines: lines as ReadLine[] }
    : null;
}

/** The corners of a box of Tesseract, in pixels from the top left corner. */
interface PixelBox {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

const isPixelBox = (raw: unknown): raw is PixelBox => {
  const box = (raw ?? {}) as Record<string, unknown>;
  return ["x0", "y0", "x1", "y1"].every(
    (key) => typeof box[key] === "number" && Number.isFinite(box[key]),
  );
};

/** A value kept between 0 and 1. */
const clamped = (value: number) => Math.min(1, Math.max(0, value));

/** The entries of a list, or none where it isn't one. */
const entries = (raw: unknown): readonly unknown[] =>
  Array.isArray(raw) ? raw : [];

/** The entries of a list that a part of Tesseract's JSON holds under a key, or none. */
const within = (raw: unknown, key: string): readonly unknown[] =>
  entries(((raw ?? {}) as Record<string, unknown>)[key]);

/**
 * The lines of Tesseract's blocks, as its JSON gives them, of a picture of width ×
 * height pixels: each with its words on one line, how sure it is, and its box as
 * shares of the picture; a line without a letter or a digit, or without its box, is
 * left out.
 */
export function linesOfBlocks(
  blocks: unknown,
  width: number,
  height: number,
): ReadLine[] {
  const lines: ReadLine[] = [];
  for (const block of entries(blocks)) {
    for (const paragraph of within(block, "paragraphs")) {
      for (const raw of within(paragraph, "lines")) {
        const line = (raw ?? {}) as Record<string, unknown>;
        const text =
          typeof line.text === "string"
            ? line.text.replace(/\s+/g, " ").trim()
            : "";
        if (!/[\p{L}\p{N}]/u.test(text) || !isPixelBox(line.bbox)) {
          continue;
        }
        const { x0, y0, x1, y1 } = line.bbox;
        const x = clamped(x0 / width);
        const y = clamped(y0 / height);
        lines.push({
          text,
          confidence:
            typeof line.confidence === "number"
              ? Math.round(clamped(line.confidence / 100) * 100)
              : 0,
          box: {
            x,
            y,
            width: clamped(x1 / width) - x,
            height: clamped(y1 / height) - y,
          },
        });
      }
    }
  }
  return lines;
}

/** The text of all lines, one under the other. */
export function textOfLines(text: ReadText): string {
  return text.lines.map((line) => line.text).join("\n");
}

/** A line's box in mm on the canvas, of a picture that stands upright and unscaled. */
export interface CanvasBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The box of a line in mm on the canvas, around the corners of its box on the picture
 * as the picture's transform puts them.
 */
export function canvasBoxOf(picture: Picture, box: ReadBox): CanvasBox {
  const [a, b, c, d, e, f] = picture.transform;
  const corners = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height],
  ].map(([across, down]) => {
    const x = (across as number) * picture.width;
    const y = (down as number) * picture.height;
    return [a * x + c * y + e, b * x + d * y + f] as const;
  });
  const bounds = boundsOf([corners]) as CanvasBox;
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    x: round(bounds.x),
    y: round(bounds.y),
    width: round(bounds.width),
    height: round(bounds.height),
  };
}

/** A line written as a text in its place: its size of font, its transform and its outline. */
export interface PlacedLine {
  readonly text: string;
  readonly fontSize: number;
  readonly transform: Matrix;
  readonly d: string;
}

/**
 * A line of a picture written as a text in a font, its letters as large as fill the
 * line's box without leaving it, from its left side and in its middle, with the
 * picture's transform, so that it lies where the picture shows it, turned and mirrored
 * as the picture is; null where the font draws no letter of it. `outline` gives the
 * outline of the text at a size of font in mm, from its top left corner.
 */
export function placedLine(
  picture: Picture,
  line: ReadLine,
  outline: (text: string, fontSize: number) => string | null,
): PlacedLine | null {
  const left = line.box.x * picture.width;
  const top = line.box.y * picture.height;
  const width = line.box.width * picture.width;
  const height = line.box.height * picture.height;
  const first = outline(line.text, height);
  const drawn = first === null ? null : outlinesOfData(first);
  const letters = drawn && boundsOf([...drawn.loops, ...drawn.lines]);
  if (!letters || letters.width <= 0 || letters.height <= 0) {
    return null;
  }
  const scale = Math.min(width / letters.width, height / letters.height);
  const fontSize = Math.round(height * scale * 1000) / 1000;
  const d = outline(line.text, fontSize) as string;
  // The letters at the size of font that the text keeps, which is rounded.
  const sized = outlinesOfData(d);
  const drawnBox = boundsOf([...sized.loops, ...sized.lines]) as Bounds;
  const shift: Matrix = [
    1,
    0,
    0,
    1,
    left - drawnBox.x,
    top + (height - drawnBox.height) / 2 - drawnBox.y,
  ];
  return {
    text: line.text,
    fontSize,
    transform: multiply(picture.transform, shift),
    d,
  };
}

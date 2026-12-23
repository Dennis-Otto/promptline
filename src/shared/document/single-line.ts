/**
 * Fonts of single strokes, which Promptline brings for letters that the laser engraves
 * as lines, as a plotter draws them: fast, and fine on metal, glass or a small size,
 * where a filled letter takes long or runs. Each is a font of the text as any other, so
 * that the layout, the arc, the curve and the height of the capitals take it, but its
 * glyphs are open strokes: a text in it has a stroke and no fill, and the chat puts it
 * on a layer that scores.
 */
import type { Style } from "./model.ts";
import { EMS_FONTS } from "./single-line-ems.ts";
import { HERSHEY_FONTS } from "./single-line-hershey.ts";
import { composed } from "./single-line-letters.ts";
import { movedPath, type OutlineFont, type OutlineGlyph } from "./text.ts";

/** Each character of a font: its advance and its strokes, y up, 1000 units to the em. */
export type SingleLineFace = Readonly<
  Record<string, readonly [number, string]>
>;

/** The units of the glyphs to the em, the top of a line above the baseline, and the advance of a character the font lacks. */
const UNITS = 1000;
const ASCENT = 800;
const MISSING = 378;

/**
 * The characters that the fonts lack and draw by others of theirs: how often one after
 * the other, and how far on each next one stands, as a share of its advance. Phones, macOS
 * and Word type them by themselves, such as the apostrophe of Anna’s.
 */
const STAND_INS: Readonly<
  Record<
    string,
    { readonly by: string; readonly times: number; readonly step: number }
  >
> = {
  "‘": { by: "'", times: 1, step: 1 },
  "’": { by: "'", times: 1, step: 1 },
  "‚": { by: ",", times: 1, step: 1 },
  "„": { by: ",", times: 2, step: 0.55 },
  "…": { by: ".", times: 3, step: 0.8 },
  ẞ: { by: "ß", times: 1, step: 1 },
  // The hyphens, the minus and the narrow spaces that a text pasted from the web brings.
  "\u2010": { by: "-", times: 1, step: 1 },
  "\u2011": { by: "-", times: 1, step: 1 },
  "−": { by: "-", times: 1, step: 1 },
  "•": { by: "·", times: 1, step: 1 },
  "\u2009": { by: " ", times: 1, step: 1 },
  "\u202F": { by: " ", times: 1, step: 1 },
};

/** The advance and the strokes of a character in a face, by others or made of them where it has none of its own; undefined where it lacks those too. */
function drawnBy(
  face: SingleLineFace,
  character: string,
): readonly [number, string] | undefined {
  const own = face[character];
  const other = STAND_INS[character];
  const part = other && face[other.by];
  if (own || !part) {
    return own ?? composed(face, character);
  }
  const [advance, d] = part;
  const on = advance * other.step;
  return [
    advance + on * (other.times - 1),
    Array.from({ length: other.times }, (_, at) =>
      movedPath(d, (x, y) => [x + on * at, y]),
    ).join(""),
  ];
}

/** The width in mm of the stroke of a text in a single-line font, which the canvas shows. */
export const SINGLE_LINE_STROKE = 0.2;

const FACES: Readonly<Record<string, SingleLineFace>> = {
  ...HERSHEY_FONTS,
  ...EMS_FONTS,
};

/** The single-line fonts, by the names that a text gives them. */
export const SINGLE_LINE_FAMILIES: readonly string[] = Object.keys(FACES);

/** Whether a family is one of the single-line fonts. */
export function isSingleLine(family: string): boolean {
  return Object.hasOwn(FACES, family);
}

const made = new Map<string, OutlineFont>();

/** The font of a single-line family, made once; null for another family. */
export function singleLineFont(family: string): OutlineFont | null {
  if (!isSingleLine(family)) {
    return null;
  }
  const face = FACES[family] as SingleLineFace;
  let font = made.get(family);
  if (!font) {
    const glyphs = new Map<string, OutlineGlyph>();
    const glyphOf = (character: string): OutlineGlyph => {
      let glyph = glyphs.get(character);
      if (!glyph) {
        const [advance, d] = drawnBy(face, character) ?? [MISSING, ""];
        glyph = {
          advanceWidth: advance,
          getPath: (x, y, fontSize) => {
            const scale = fontSize / UNITS;
            return {
              toPathData: () =>
                d
                  ? movedPath(d, (px, py) => [x + px * scale, y - py * scale])
                  : "",
            };
          },
        };
        glyphs.set(character, glyph);
      }
      return glyph;
    };
    // The capitals are as high as the top of the H.
    const tops = (face.H as readonly [number, string])[1].match(
      /-?\d+(?:\.\d+)?/g,
    ) as string[];
    font = {
      unitsPerEm: UNITS,
      ascender: ASCENT,
      tables: {
        os2: {
          sCapHeight: Math.max(
            0,
            ...tops.filter((_, at) => at % 2 === 1).map(Number),
          ),
        },
      },
      charToGlyph: glyphOf,
      getKerningValue: () => 0,
      hasChar: (character) => drawnBy(face, character) !== undefined,
    };
    made.set(family, font);
  }
  return font;
}

/**
 * The paint of a text that goes from one font to another: its strokes in a single-line
 * font, which has nothing to fill, and filled in another; its colour stays. Null where
 * both fonts are of one kind, or it fits already.
 */
export function paintFor(
  style: Style,
  before: string,
  family: string,
): Style | null {
  if (isSingleLine(before) === isSingleLine(family)) {
    return null;
  }
  if (isSingleLine(family)) {
    return style.fill === null && style.stroke !== null && style.strokeWidth > 0
      ? null
      : {
          fill: null,
          stroke: style.stroke ?? style.fill ?? "#000000",
          strokeWidth:
            style.strokeWidth > 0 ? style.strokeWidth : SINGLE_LINE_STROKE,
        };
  }
  return style.fill !== null
    ? null
    : { fill: style.stroke ?? "#000000", stroke: null, strokeWidth: 0 };
}

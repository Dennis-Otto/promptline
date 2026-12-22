/**
 * Text as the machine takes it: its outline as a path, in mm, from the glyphs of the
 * font that Promptline brings, Inter, so that the canvas, the export and the check
 * treat it as a path, as xTool Studio needs it. The glyphs are laid out one after the
 * other with their advances and their kerning, line by line, from the top left
 * corner; without the shaping of the font, which Latin text doesn't need.
 */

/** The part of a font of opentype.js that the outline takes. */
export interface OutlineFont {
  readonly unitsPerEm: number;
  readonly ascender: number;
  /** The tables of the font, of which the height of the capitals is read. */
  readonly tables?: { readonly os2?: { readonly sCapHeight?: number } };
  charToGlyph(character: string): OutlineGlyph;
  getKerningValue(left: OutlineGlyph, right: OutlineGlyph): number;
  /** Whether the font draws a character, rather than the box of one it lacks; all where it doesn't say. */
  hasChar?(character: string): boolean;
}

/** A character that draws nothing by itself, such as a soft hyphen or the joiner of two others. */
const UNSEEN = /\p{Default_Ignorable_Code_Point}/u;

/** How many spaces a tab is as wide as. */
const TAB = 4;

/** The breaks of the lines of a text, as Windows, macOS and older programs write them. */
const BREAK = /\r\n?|\n/;

/**
 * The characters of a line that a font draws: a letter and its accent as one where
 * there is one, a tab as spaces, a space that the font lacks, such as the narrow one of
 * "z. B.", as its own, and nothing for what draws nothing. Each of them drew the empty
 * box that a font has for a character it lacks.
 */
function charactersOf(font: OutlineFont, line: string): string[] {
  return [...line.normalize("NFC")].flatMap((character) =>
    character === "\t"
      ? Array.from({ length: TAB }, () => " ")
      : UNSEEN.test(character)
        ? []
        : /\s/u.test(character) && font.hasChar?.(character) === false
          ? [" "]
          : [character],
  );
}

/**
 * The characters of words that a font lacks, each once in the order they come, such as
 * the ł of a Polish name in a font of Western letters: it would draw an empty box in
 * their place. Spaces and breaks of lines draw nothing in any font, so they count as there.
 */
export function missingCharacters(font: OutlineFont, words: string): string[] {
  const characters = words
    .split(BREAK)
    .flatMap((line) => charactersOf(font, line));
  return [...new Set(characters)].filter(
    (character) => character !== " " && font.hasChar?.(character) === false,
  );
}

export interface OutlineGlyph {
  readonly advanceWidth?: number;
  getPath(
    x: number,
    y: number,
    fontSize: number,
  ): { toPathData(decimals: number): string };
}

/** The font that Promptline brings, and the name that the document gives it. */
export const FONT_FAMILY = "Inter";

/**
 * The height of the capitals as a share of the size of the font, for a font that
 * doesn't say it: that of most fonts of signs.
 */
export const CAP_HEIGHT = 0.7;

/**
 * The height of the capitals of a font as a share of its size, as its table OS/2 says
 * it: a sign with letters 12 mm high means capitals of 12 mm, which a size of font of
 * about 16.5 mm gives in Inter.
 */
export function capShare(font: OutlineFont): number {
  const cap = font.tables?.os2?.sCapHeight ?? 0;
  return cap > 0 && font.unitsPerEm > 0 ? cap / font.unitsPerEm : CAP_HEIGHT;
}

/** The size of a font in mm whose capitals are as high as given, to the hundredth. */
export function sizeForCaps(font: OutlineFont, capHeight: number): number {
  return Math.round((capHeight / capShare(font)) * 100) / 100;
}

/** The distance of the lines, as a share of the size of the font. */
export const LINE_HEIGHT = 1.2;

export const TEXT_ALIGNS = ["left", "center", "right"] as const;
export type TextAlign = (typeof TEXT_ALIGNS)[number];

/** How the lines of a text lie: the space between letters, the lines, and their side. */
export interface TextLayout {
  /** The space added between two letters, in mm; less than 0 brings them closer. */
  readonly letterSpacing?: number;
  /** The distance of the lines as a share of the size of the font, 1.2 unless given. */
  readonly lineHeight?: number;
  /** Which side the lines of a text of several line up on, the left unless given. */
  readonly align?: TextAlign;
  /**
   * The radius in mm of the circle that the text runs along, its middle at the top;
   * less than 0 for a text along the bottom of a circle; 0 or none for a straight one.
   */
  readonly arc?: number;
}

/** Why a layout is wrong, or null for one that is right. */
export function layoutProblem(layout: TextLayout): string | null {
  if (
    layout.letterSpacing !== undefined &&
    !Number.isFinite(layout.letterSpacing)
  ) {
    return "its letter spacing is a length in mm";
  }
  if (
    layout.lineHeight !== undefined &&
    !(Number.isFinite(layout.lineHeight) && layout.lineHeight > 0)
  ) {
    return "its line height is more than 0";
  }
  if (layout.align !== undefined && !TEXT_ALIGNS.includes(layout.align)) {
    return "it lines up on the left, the center or the right";
  }
  if (layout.arc !== undefined && !Number.isFinite(layout.arc)) {
    return "the radius of its arc is a length in mm";
  }
  return null;
}

/** The layout of a text, of the keys that it has. */
export function layoutOf(text: {
  readonly letterSpacing?: number | undefined;
  readonly lineHeight?: number | undefined;
  readonly align?: TextAlign | undefined;
  readonly arc?: number | undefined;
}): TextLayout {
  return {
    ...(text.arc === undefined ? {} : { arc: text.arc }),
    ...(text.letterSpacing === undefined
      ? {}
      : { letterSpacing: text.letterSpacing }),
    ...(text.lineHeight === undefined ? {} : { lineHeight: text.lineHeight }),
    ...(text.align === undefined ? {} : { align: text.align }),
  };
}

/** The glyphs of each line of a text where they start, and the width of each line. */
export function laidLines(
  font: OutlineFont,
  text: string,
  scale: number,
  spacing: number,
): { glyphs: { glyph: OutlineGlyph; x: number }[]; width: number }[] {
  return text.split(BREAK).map((line) => {
    const glyphs: { glyph: OutlineGlyph; x: number }[] = [];
    let x = 0;
    let previous: OutlineGlyph | null = null;
    for (const character of charactersOf(font, line)) {
      const glyph = font.charToGlyph(character);
      if (previous) {
        x += font.getKerningValue(previous, glyph) * scale + spacing;
      }
      glyphs.push({ glyph, x });
      x += (glyph.advanceWidth ?? 0) * scale;
      previous = glyph;
    }
    return { glyphs, width: x };
  });
}

/**
 * The width in mm of the widest line of a text, straight: the length that a bent text
 * lays along its circle.
 */
export function textWidth(
  font: OutlineFont,
  text: string,
  fontSize: number,
  layout: TextLayout = {},
): number {
  const lines = laidLines(
    font,
    text,
    fontSize / font.unitsPerEm,
    layout.letterSpacing ?? 0,
  );
  return Math.max(...lines.map((line) => line.width));
}

/**
 * The outline of a text in a size of font in mm, from its top left corner, as path
 * data, its lines as the layout says; null for a text without a glyph that draws,
 * such as spaces.
 */
export function textOutline(
  font: OutlineFont,
  text: string,
  fontSize: number,
  layout: TextLayout = {},
): string | null {
  const scale = fontSize / font.unitsPerEm;
  const lineHeight = layout.lineHeight ?? LINE_HEIGHT;
  const lines = laidLines(font, text, scale, layout.letterSpacing ?? 0);
  const widest = Math.max(...lines.map((line) => line.width));
  const parts: string[] = [];
  const radius = layout.arc ?? 0;
  if (Math.abs(radius) > 1e-9) {
    return arcOutline(lines, widest, radius, {
      font,
      fontSize,
      scale,
      lineHeight,
      align: layout.align,
    });
  }
  lines.forEach(({ glyphs, width }, row) => {
    const baseline = font.ascender * scale + row * fontSize * lineHeight;
    const offset =
      layout.align === "center"
        ? (widest - width) / 2
        : layout.align === "right"
          ? widest - width
          : 0;
    for (const { glyph, x } of glyphs) {
      const data = glyph.getPath(x + offset, baseline, fontSize).toPathData(3);
      if (data) {
        parts.push(data);
      }
    }
  });
  return parts.length > 0 ? parts.join(" ") : null;
}

const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;

/** Path data of absolute commands, as opentype.js writes them, each point moved. */
export function movedPath(
  d: string,
  move: (x: number, y: number) => readonly [number, number],
): string {
  const tokens = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const out: string[] = [];
  let pending: number[] = [];
  for (const token of tokens) {
    if (/[A-Za-z]/.test(token)) {
      out.push(token);
      continue;
    }
    pending.push(Number(token));
    if (pending.length === 2) {
      const [x, y] = move(pending[0] as number, pending[1] as number);
      out.push(`${tidy(x)} ${tidy(y)}`);
      pending = [];
    }
  }
  return out.join(" ");
}

/**
 * The outline of lines along a circle: the middle of the widest line at the top of it
 * (or at its bottom for a radius below 0), each glyph turned with the circle, each
 * further line a line height further down; from the top left corner, as a straight
 * text is.
 */
function arcOutline(
  lines: readonly {
    readonly glyphs: readonly { glyph: OutlineGlyph; x: number }[];
    readonly width: number;
  }[],
  widest: number,
  radius: number,
  {
    font,
    fontSize,
    scale,
    lineHeight,
    align,
  }: {
    font: OutlineFont;
    fontSize: number;
    scale: number;
    lineHeight: number;
    align: TextAlign | undefined;
  },
): string | null {
  const parts: string[] = [];
  const top = font.ascender * scale;
  lines.forEach(({ glyphs, width }, row) => {
    // The circle of this line: a line further down lies closer to the centre of a
    // top arc, and further from that of a bottom one. One that would lie on the centre
    // or beyond it runs round it as closely as its letters go, rather than nowhere.
    const around =
      radius < 0
        ? radius - row * fontSize * lineHeight
        : Math.max(
            radius - row * fontSize * lineHeight,
            Math.min(radius, fontSize / 2),
          );
    const offset =
      align === "center"
        ? (widest - width) / 2
        : align === "right"
          ? widest - width
          : 0;
    for (const { glyph, x } of glyphs) {
      const advance = (glyph.advanceWidth ?? 0) * scale;
      const angle = (x + offset + advance / 2 - widest / 2) / around;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const data = glyph.getPath(-advance / 2, 0, fontSize).toPathData(3);
      if (data) {
        parts.push(
          movedPath(data, (px, py) => [
            px * cos - py * sin + around * sin + widest / 2,
            px * sin + py * cos + radius - around * cos + top,
          ]),
        );
      }
    }
  });
  return parts.length > 0 ? parts.join(" ") : null;
}

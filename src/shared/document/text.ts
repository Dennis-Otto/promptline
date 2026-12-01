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
  charToGlyph(character: string): OutlineGlyph;
  getKerningValue(left: OutlineGlyph, right: OutlineGlyph): number;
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
  return null;
}

/** The layout of a text, of the keys that it has. */
export function layoutOf(text: {
  readonly letterSpacing?: number | undefined;
  readonly lineHeight?: number | undefined;
  readonly align?: TextAlign | undefined;
}): TextLayout {
  return {
    ...(text.letterSpacing === undefined
      ? {}
      : { letterSpacing: text.letterSpacing }),
    ...(text.lineHeight === undefined ? {} : { lineHeight: text.lineHeight }),
    ...(text.align === undefined ? {} : { align: text.align }),
  };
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
  const spacing = layout.letterSpacing ?? 0;
  const lineHeight = layout.lineHeight ?? LINE_HEIGHT;
  // Each line laid out first, so that its width places it on its side.
  const lines = text.split("\n").map((line) => {
    const glyphs: { glyph: OutlineGlyph; x: number }[] = [];
    let x = 0;
    let previous: OutlineGlyph | null = null;
    for (const character of line) {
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
  const widest = Math.max(...lines.map((line) => line.width));
  const parts: string[] = [];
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

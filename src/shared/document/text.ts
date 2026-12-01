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

/**
 * The outline of a text in a size of font in mm, from its top left corner, as path
 * data; null for a text without a glyph that draws, such as spaces.
 */
export function textOutline(
  font: OutlineFont,
  text: string,
  fontSize: number,
): string | null {
  const scale = fontSize / font.unitsPerEm;
  const parts: string[] = [];
  text.split("\n").forEach((line, row) => {
    const baseline = font.ascender * scale + row * fontSize * LINE_HEIGHT;
    let x = 0;
    let previous: OutlineGlyph | null = null;
    for (const character of line) {
      const glyph = font.charToGlyph(character);
      if (previous) {
        x += font.getKerningValue(previous, glyph) * scale;
      }
      const data = glyph.getPath(x, baseline, fontSize).toPathData(3);
      if (data) {
        parts.push(data);
      }
      x += (glyph.advanceWidth ?? 0) * scale;
      previous = glyph;
    }
  });
  return parts.length > 0 ? parts.join(" ") : null;
}

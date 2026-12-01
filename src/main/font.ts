/**
 * The font that Promptline brings, Inter, for the outlines of the texts that the chat
 * writes: read once from its package, as the page reads its own copy.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import opentype from "opentype.js";
import type { OutlineFont } from "../shared/document/text.ts";

/** The file of the font in its package. */
export const FONT_FILE = "@fontsource/inter/files/inter-latin-400-normal.woff";

let font: OutlineFont | null = null;

/** The font, read and parsed at the first text. */
export function mainFont(): OutlineFont {
  if (!font) {
    const bytes = readFileSync(
      createRequire(import.meta.url).resolve(FONT_FILE),
    );
    font = opentype.parse(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );
  }
  return font;
}

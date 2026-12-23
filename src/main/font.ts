/**
 * The font that Promptline brings, Inter, for the outlines of the texts that the chat
 * writes: read once from its package, as the page reads its own copy.
 */

import type { NonSharedBuffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import opentype from "opentype.js";
import { alongOperations } from "../shared/document/along.ts";
import type { Document } from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import { singleLineFont } from "../shared/document/single-line.ts";
import { FONT_FAMILY, type OutlineFont } from "../shared/document/text.ts";

/** The file of the font in its package. */
export const FONT_FILE = "@fontsource/inter/files/inter-latin-400-normal.woff";

let font: OutlineFont | null = null;
let fontBytes: NonSharedBuffer | null = null;

/** The bytes of the font, read once, for a worker that parses it itself. */
export function mainFontBytes(): NonSharedBuffer {
  fontBytes ??= readFileSync(createRequire(import.meta.url).resolve(FONT_FILE));
  return fontBytes;
}

/** The font, read and parsed at the first text. */
export function mainFont(): OutlineFont {
  if (!font) {
    const bytes = mainFontBytes();
    font = opentype.parse(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );
  }
  return font;
}

/** The fonts read once, by where their bytes came from. */
const known = new Map<string, OutlineFont>();

/**
 * A font parsed from its bytes, once for each key, its letters as they are asked for: a
 * font of Chinese with all its letters takes a second and tens of megabytes. Its bytes
 * are asked for only then, as each step looks for the font of each text along a curve.
 */
export function parsedOnce(key: string, bytes: () => Uint8Array): OutlineFont {
  let parsed = known.get(key);
  if (!parsed) {
    parsed = opentype.parse(new Uint8Array(bytes()).buffer, {
      lowMemory: true,
    }) as OutlineFont;
    known.set(key, parsed);
  }
  return parsed;
}

/** A font that a document keeps in its data URL, parsed once. */
export function keptFont({ src }: { readonly src: string }): OutlineFont {
  return parsedOnce(src, () =>
    Buffer.from(src.slice(src.indexOf(",") + 1), "base64"),
  );
}

/**
 * The font of a family that the main process has at hand, at once: Inter, a font of
 * single strokes of Promptline, a font that the document keeps, or one of this computer that it has read before; null for one
 * that it hasn't, which `learnFont` reads.
 */
export function knownFont(
  document: Document,
  family: string,
): OutlineFont | null {
  if (family === FONT_FAMILY) {
    return mainFont();
  }
  const single = singleLineFont(family);
  if (single) {
    return single;
  }
  const kept = document.fonts?.[family];
  return kept ? keptFont(kept) : (known.get(`system:${family}`) ?? null);
}

/**
 * A font that a job of a series brings as bytes, parsed once for its family and its
 * length, as the same font comes again with each plan that the sheet asks for.
 */
export function jobFont(family: string, bytes: Uint8Array): OutlineFont {
  return parsedOnce(`job:${family}:${bytes.byteLength}`, () => bytes);
}

/** Keeps a font of this computer that the main process read, for the texts along a curve. */
export function learnFont(family: string, bytes: Uint8Array | null): void {
  if (bytes) {
    try {
      parsedOnce(`system:${family}`, () => bytes);
    } catch {
      // A file that is no font draws no text; the window says so.
    }
  }
}

/** What each step brings for the texts along a curve, in the fonts that the main process knows. */
export function mainLayout(document: Document): Operation[] {
  return alongOperations(document, (family) => knownFont(document, family));
}

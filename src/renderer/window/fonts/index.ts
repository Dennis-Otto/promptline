/**
 * The fonts that the window has read, and how wide a text is in one.
 */

import { dataUrlBytes } from "../../../shared/base64.ts";
import type { DrawObject } from "../../../shared/document/model.ts";
import { singleLineFont } from "../../../shared/document/single-line.ts";
import {
  capShare,
  FONT_FAMILY,
  type OutlineFont,
  sizeForCaps,
  textWidth,
} from "../../../shared/document/text.ts";
import { FontCache } from "../../font-cache.ts";
import { opentype, opentypeLoaded } from "../later/index.ts";
import { current } from "../state/index.ts";

/** The font that the page brings, Inter, once it is read; texts wait for it. */
export let font: OutlineFont | null = null;

/** The bytes of a data URL. */
export function bytesOfUrl(url: string): ArrayBuffer {
  return dataUrlBytes(url).buffer as ArrayBuffer;
}

/** A font of its bytes, whose letters are read as they are asked for: a font of Chinese holds tens of thousands. */
export async function parsedFont(bytes: ArrayBuffer): Promise<OutlineFont> {
  await opentypeLoaded();
  return opentype.parse(bytes, { lowMemory: true });
}

/**
 * The font of a family from what the document keeps of it, or of this computer; null
 * where neither has it. One `listed` is only for its preview in the list of the fonts,
 * and the main process doesn't keep it for texts along a curve.
 */
async function readFont(
  family: string,
  own: string | null,
  listed = false,
): Promise<OutlineFont | null> {
  const bytes = own
    ? bytesOfUrl(own)
    : family === FONT_FAMILY
      ? null
      : ((await window.app.fontBytes(family, listed))?.slice().buffer ?? null);
  return bytes
    ? parsedFont(bytes as ArrayBuffer).catch((): null => null)
    : null;
}

/** The fonts that the page has read, by their families: Inter, and those of its texts. */
export const fonts = new FontCache<OutlineFont>(readFont);

/**
 * The font of a family, read once: one that the document keeps, or one of this
 * computer; null for one that neither has.
 */
export async function fontFor(family: string): Promise<OutlineFont | null> {
  const single = fonts.has(family) ? null : singleLineFont(family);
  if (single) {
    fonts.set(family, single);
  }
  return fonts.read(family, current?.fonts?.[family]?.src ?? null);
}

/** A font for its preview in the list, which goes again once it is drawn: together, the fonts of a computer take gigabytes. */
export async function listedFont(family: string): Promise<OutlineFont | null> {
  return (
    fonts.get(family) ??
    singleLineFont(family) ??
    readFont(family, current?.fonts?.[family]?.src ?? null, true)
  );
}

/** The height of the capitals of a text, in a font that the page has read. */
export function capOf(object: DrawObject): number | null {
  const font = object.kind === "text" ? fonts.get(object.fontFamily) : null;
  return object.kind === "text" && font
    ? object.fontSize * capShare(font)
    : null;
}

/**
 * The size of font that gives a text capitals as high, in its font that the page has
 * read; not a number before it has, which the field refuses.
 */
export function sizeOfCaps(
  object: DrawObject | undefined,
  height: number,
): number {
  const font = object?.kind === "text" ? fonts.get(object.fontFamily) : null;
  return font && height > 0 ? sizeForCaps(font, height) : Number.NaN;
}

/** The width of the widest line of a text, straight, in a font that the page has read. */
export function widthOf(object: DrawObject): number | null {
  const font = object.kind === "text" ? fonts.get(object.fontFamily) : null;
  return object.kind === "text" && font
    ? textWidth(font, object.text, object.fontSize, {
        ...(object.letterSpacing === undefined
          ? {}
          : { letterSpacing: object.letterSpacing }),
      })
    : null;
}

export function wireFonts(): void {
  // The text tool: a click writes a text there, which the inspector then changes; its
  // outline comes from the font that the page brings.
  void fetch("fonts/Inter-Regular.woff")
    .then((response) => response.arrayBuffer())
    .then(async (bytes) => {
      await opentypeLoaded();
      font = opentype.parse(bytes);
      fonts.set(FONT_FAMILY, font);
    })
    .catch((error: Error) => console.warn("The font didn't load:", error));
  // A font may have been installed while another program was in front.
  addEventListener("focus", () => fonts.forgetMissing());
}

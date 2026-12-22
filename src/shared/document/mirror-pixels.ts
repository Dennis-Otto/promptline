/**
 * A picture turned left for right by its pixels, as transfer paper for light fabric is
 * printed mirrored: only a PNG, which Promptline decodes everywhere.
 */
import { base64Bytes } from "../base64.ts";
import { decodePng, encodePng } from "../png.ts";
import { dataUrlOf } from "./image.ts";
import { mirroredPixels as turnedOver } from "./pass-mask.ts";

/** How the data URL of a PNG begins. */
const PNG_URL = "data:image/png;base64,";

/** How many characters of base64 hold the header of a PNG, its first 33 bytes. */
const HEADER = 44;

/**
 * Whether a picture can be turned by its pixels, as the header of a PNG says without a
 * look at them: samples of 8 or 16 bits, not interlaced, as decodePng reads them. A
 * PNG of which the check keeps no more than its size counts as one that can.
 */
export function mirrorable(src: string): boolean {
  if (!src.startsWith(PNG_URL)) {
    return false;
  }
  const header = base64Bytes(
    src.slice(PNG_URL.length, PNG_URL.length + HEADER),
  );
  const [depth = 8, interlaced = 0] = [header[24], header[28]];
  return (depth === 8 || depth === 16) && interlaced === 0;
}

/** A picture of PNG with its pixels turned left for right; null for another. */
export function mirroredPixels(src: string): string | null {
  const pixels = mirrorable(src)
    ? decodePng(base64Bytes(src.slice(PNG_URL.length)))
    : null;
  return pixels ? dataUrlOf(encodePng(turnedOver(pixels)), "image/png") : null;
}

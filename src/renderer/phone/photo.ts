/**
 * How a photo of the phone, or a picture of its gallery, goes to Promptline: index.ts
 * makes it smaller and packs it with the browser.
 */
import { opaque } from "../../shared/document/sharp-upscale.ts";
import type { Pixels } from "../../shared/png.ts";

/**
 * The most bytes that a picture goes as a PNG with: six of them, as text of base64, fit
 * into the most that a message takes.
 */
export const PNG_MOST = 4 * 1024 * 1024;

/**
 * As what a file of the phone is packed: as a PNG where it is clear somewhere, as a logo
 * is, since a JPEG has no clear pixels and shows them black, else as a JPEG, in fewer
 * bytes. A photo that is a JPEG is never clear, so its pixels aren't read.
 */
export function packedAs(
  type: string,
  pixels: () => Pixels,
): "image/png" | "image/jpeg" {
  return type === "image/jpeg" || opaque(pixels()) ? "image/jpeg" : "image/png";
}

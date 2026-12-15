/**
 * A picture turned left for right by its pixels, as transfer paper for light fabric is
 * printed mirrored: only a PNG, which Promptline decodes everywhere.
 */
import { decodePng, encodePng } from "../png.ts";
import { dataUrlOf } from "./image.ts";

/** A picture of PNG with its pixels turned left for right; null for another. */
export function mirroredPixels(src: string): string | null {
  if (!src.startsWith("data:image/png;base64,")) {
    return null;
  }
  const bytes = Uint8Array.from(atob(src.slice(src.indexOf(",") + 1)), (each) =>
    each.charCodeAt(0),
  );
  const pixels = decodePng(bytes);
  if (!pixels) {
    return null;
  }
  const { width, height, rgba } = pixels;
  const turned = new Uint8Array(rgba.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4;
      const to = (y * width + (width - 1 - x)) * 4;
      turned.set(rgba.subarray(from, from + 4), to);
    }
  }
  return dataUrlOf(encodePng({ width, height, rgba: turned }), "image/png");
}

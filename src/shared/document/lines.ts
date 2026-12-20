/**
 * A picture drawn again as clean lines here on the computer, by the contour style of
 * Informative Drawings (Chan, Durand and Isola, 2022), as a drawing for the laser and
 * for vectorize_picture: the picture on white where it is clear, made no larger than
 * LINES_LONGEST on its longer side and a multiple of eight each way, its RGB from 0 to
 * 1, a plane for each channel; its answer, the paper at 1 and the lines towards 0,
 * made the picture's own proportions again, in grey on opaque white. Plain functions,
 * for the worker of the window and for the tests.
 */
import { resized } from "../crystal/image3d.ts";
import type { Pixels } from "../png.ts";

/** The longest side of the picture that the model of lines sees, in pixels. */
export const LINES_LONGEST = 1024;

/** The sides of the model's picture are a multiple of this, as its layers halve them three times. */
const STEP = 8;

/** A size made no larger than LINES_LONGEST on its longer side, kept in its proportions. */
export function linesSize(
  width: number,
  height: number,
): { readonly width: number; readonly height: number } {
  const scale = Math.min(1, LINES_LONGEST / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * The picture as the model of lines takes it: on white where it is clear, made a
 * multiple of eight each way near LINES_LONGEST, RGB from 0 to 1, a plane for each
 * channel; and its size.
 */
export function linesInput(pixels: Pixels): {
  readonly input: Float32Array;
  readonly width: number;
  readonly height: number;
} {
  const { width, height, rgba } = pixels;
  const rgb = new Float32Array(width * height * 3);
  for (let at = 0; at < width * height; at += 1) {
    const alpha = (rgba[at * 4 + 3] as number) / 255;
    for (let channel = 0; channel < 3; channel += 1) {
      rgb[at * 3 + channel] =
        ((rgba[at * 4 + channel] as number) * alpha + 255 * (1 - alpha)) / 255;
    }
  }
  const size = linesSize(width, height);
  const side = (value: number) =>
    Math.max(STEP, Math.round(value / STEP) * STEP);
  const [inWidth, inHeight] = [side(size.width), side(size.height)];
  return {
    input: resized(rgb, width, height, inWidth, inHeight),
    width: inWidth,
    height: inHeight,
  };
}

/**
 * The model's lines, of the size it saw, as a picture in grey on opaque white of the
 * size given: the paper white, each line as dark as the model draws it.
 */
export function linesPixels(
  lines: Float32Array,
  inWidth: number,
  inHeight: number,
  width: number,
  height: number,
): Pixels {
  const grey = resized(lines, inWidth, inHeight, width, height, 1);
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    const value = Math.round(
      Math.min(Math.max(grey[at] as number, 0), 1) * 255,
    );
    rgba.fill(value, at * 4, at * 4 + 3);
    rgba[at * 4 + 3] = 255;
  }
  return { width, height, rgba };
}

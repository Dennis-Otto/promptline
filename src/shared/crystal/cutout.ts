/**
 * The subject of a photo cut out here on the computer by ISNet, before TripoSR sees
 * it: the picture made the square that ISNet takes, as rembg gives it to the model,
 * and the share of each pixel that ISNet finds of the subject made the alpha of the
 * picture. The same cuts the background of any picture away, as remove_background
 * does, and makes the silhouette that vectorize_picture traces. Plain functions, for
 * the workers of the window and for the tests.
 */
import type { Pixels } from "../png.ts";
import { resized, SUBJECT_ALPHA } from "./image3d.ts";

/** The side of the square picture that ISNet takes, in pixels. */
export const CUTOUT_SIZE = 1024;

/**
 * The picture as ISNet takes it: on white where it is clear, as it shows, made
 * CUTOUT_SIZE pixels square, whatever its sides, its RGB divided by its brightest value
 * and less a half, a plane for each channel.
 */
export function cutoutInput(pixels: Pixels): Float32Array {
  const { width, height, rgba } = pixels;
  const rgb = new Float32Array(width * height * 3);
  for (let at = 0; at < width * height; at += 1) {
    const alpha = (rgba[at * 4 + 3] as number) / 255;
    for (let channel = 0; channel < 3; channel += 1) {
      rgb[at * 3 + channel] =
        (rgba[at * 4 + channel] as number) * alpha + 255 * (1 - alpha);
    }
  }
  const planes = resized(rgb, width, height, CUTOUT_SIZE, CUTOUT_SIZE);
  let brightest = 1;
  for (const value of planes) {
    brightest = Math.max(brightest, value);
  }
  for (let at = 0; at < planes.length; at += 1) {
    planes[at] = (planes[at] as number) / brightest - 0.5;
  }
  return planes;
}

/**
 * The picture with its subject alone: the share of the subject that ISNet gives each
 * pixel of its square, made the size of the picture, times the alpha that the pixel
 * had. Null where no pixel is of the subject, as where ISNet finds none: its shares as
 * they are, not stretched, so that nothing is made a subject.
 */
export function cutOut(pixels: Pixels, mask: Float32Array): Pixels | null {
  const { width, height } = pixels;
  const shares = resized(mask, CUTOUT_SIZE, CUTOUT_SIZE, width, height, 1);
  const rgba = Uint8Array.from(pixels.rgba);
  let found = false;
  for (let at = 0; at < width * height; at += 1) {
    const share = Math.min(Math.max(shares[at] as number, 0), 1);
    const alpha = Math.round(share * (rgba[at * 4 + 3] as number));
    rgba[at * 4 + 3] = alpha;
    found ||= alpha >= SUBJECT_ALPHA;
  }
  return found ? { width, height, rgba } : null;
}

/**
 * The subject cut out as one solid black silhouette on white, opaque: each pixel as
 * dark as it is of the subject, so that its edge stays smooth where a trace follows it.
 */
export function silhouetteOf(pixels: Pixels): Pixels {
  const { width, height } = pixels;
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    const grey = 255 - (pixels.rgba[at * 4 + 3] as number);
    rgba.fill(grey, at * 4, at * 4 + 3);
    rgba[at * 4 + 3] = 255;
  }
  return { width, height, rgba };
}

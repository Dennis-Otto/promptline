/**
 * One object of a picture cut out where the user points, here on the computer, by
 * SlimSAM, a smaller Segment Anything of Meta under the Apache License 2.0: the picture
 * on white where it is clear, made SAM_SIZE pixels square as ISNet takes it, its RGB
 * from 0 to 1 less the mean of ImageNet and divided by its spread; the point in the
 * pixels of that square; and of the three masks that SAM gives, of 256 pixels square,
 * the whole object, a part of it or a detail, by their sizes, made the mask of
 * CUTOUT_SIZE that cutOut takes. Plain functions, for the worker of the window and for
 * the tests.
 */

import type { Pixels } from "../png.ts";
import { CUTOUT_SIZE } from "./cutout.ts";
import { resized } from "./image3d.ts";

/** The side of the square picture that SAM sees, in pixels. */
export const SAM_SIZE = 1024;

/** The side of each of SAM's masks, in pixels. */
export const SAM_MASK = 256;

/** How much of what lies at the point SAM cuts out: the whole object, a part of it, or a detail. */
export const SAM_PARTS = ["whole", "part", "detail"] as const;
export type SamPart = (typeof SAM_PARTS)[number];

/** The mean and the spread of the colours of ImageNet, which SAM learnt on. */
const MEAN = [0.485, 0.456, 0.406] as const;
const SPREAD = [0.229, 0.224, 0.225] as const;

/** The picture as SAM takes it: on white where it is clear, SAM_SIZE square, a plane for each channel. */
export function samInput(pixels: Pixels): Float32Array {
  const { width, height, rgba } = pixels;
  const rgb = new Float32Array(width * height * 3);
  for (let at = 0; at < width * height; at += 1) {
    const alpha = (rgba[at * 4 + 3] as number) / 255;
    for (let channel = 0; channel < 3; channel += 1) {
      rgb[at * 3 + channel] =
        ((rgba[at * 4 + channel] as number) * alpha + 255 * (1 - alpha)) / 255;
    }
  }
  const planes = resized(rgb, width, height, SAM_SIZE, SAM_SIZE);
  const plane = SAM_SIZE * SAM_SIZE;
  for (let channel = 0; channel < 3; channel += 1) {
    for (let at = channel * plane; at < (channel + 1) * plane; at += 1) {
      planes[at] =
        ((planes[at] as number) - (MEAN[channel] as number)) /
        (SPREAD[channel] as number);
    }
  }
  return planes;
}

/** A point of the picture, as shares of its width and its height, in the pixels of SAM's square. */
export function samPoint([across, down]: readonly [number, number]): [
  number,
  number,
] {
  return [across * SAM_SIZE, down * SAM_SIZE];
}

/**
 * Of SAM's three masks, the logits of SAM_MASK pixels square one after the other, the
 * one of the part asked: the largest for the whole object, the smallest for a detail,
 * the middle one for a part; as the share of the object in each pixel of CUTOUT_SIZE
 * square, its edge soft; null where that mask holds nothing.
 */
export function samMask(
  masks: Float32Array,
  part: SamPart,
): Float32Array | null {
  const plane = SAM_MASK * SAM_MASK;
  const sizes = [0, 1, 2].map((mask) => {
    let size = 0;
    for (let at = mask * plane; at < (mask + 1) * plane; at += 1) {
      size += (masks[at] as number) > 0 ? 1 : 0;
    }
    return { mask, size };
  });
  sizes.sort((one, other) => other.size - one.size);
  const chosen = sizes[SAM_PARTS.indexOf(part)] as {
    mask: number;
    size: number;
  };
  if (chosen.size === 0) {
    return null;
  }
  const logits = resized(
    masks.subarray(chosen.mask * plane, (chosen.mask + 1) * plane),
    SAM_MASK,
    SAM_MASK,
    CUTOUT_SIZE,
    CUTOUT_SIZE,
    1,
  );
  for (let at = 0; at < logits.length; at += 1) {
    logits[at] = 1 / (1 + Math.exp(-(logits[at] as number)));
  }
  return logits;
}

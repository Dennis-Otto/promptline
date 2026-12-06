/**
 * How bright a photo of a camera came out. A camera measures the light of what it sees
 * over a few frames; a photo taken before it has measured the fill light that just went
 * on comes out blown to white, and shows no material. xTool Studio's photos of the X1's
 * bed have a mean light of about 110 of 255, with less than 0.2 % of them blown out.
 */

import type { Rgba } from "./lens.ts";

/** The light of a photo: its mean from 0 to 255, and the share of it blown out to white. */
export interface Exposure {
  readonly mean: number;
  readonly blown: number;
}

/** A colour this bright or brighter in any of its channels is blown out. */
const WHITE = 250;
/** Every how many pixels one is looked at: a photo has millions, and a few suffice. */
const STEP = 7;

/** How bright a photo is, from a sample of its pixels. */
export function exposure(image: Rgba): Exposure {
  const { data } = image;
  let sum = 0;
  let blown = 0;
  let count = 0;
  for (let at = 0; at + 3 < data.length; at += 4 * STEP) {
    const [red, green, blue] = [
      data[at] as number,
      data[at + 1] as number,
      data[at + 2] as number,
    ];
    sum += 0.299 * red + 0.587 * green + 0.114 * blue;
    if (Math.max(red, green, blue) >= WHITE) {
      blown += 1;
    }
    count += 1;
  }
  return count === 0
    ? { mean: 0, blown: 0 }
    : { mean: sum / count, blown: blown / count };
}

/** The share of a photo blown out beyond which it shows too little: 3 %. */
export const TOO_BRIGHT = 0.03;

/** Whether a photo is too bright to show the material on the bed. */
export function tooBright(found: Exposure): boolean {
  return found.blown > TOO_BRIGHT;
}

/** Whether one photo is brighter than another: more of it blown out, or as much and lighter. */
export function brighter(one: Exposure, other: Exposure): boolean {
  return one.blown === other.blown
    ? one.mean > other.mean
    : one.blown > other.blown;
}

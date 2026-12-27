/**
 * Pictures that go all the way round a cup, as pixels in RGBA: the right edge goes on
 * at the left one, so that columns count round and round. What the other files of this
 * folder take to roll such a picture, to cut a part out of it and to widen it past its
 * ends. Plain functions, for the thread of the long work, the window and the tests.
 */
import type { Pixels } from "../png.ts";

/** A place among `count` places in a ring, for any whole number. */
export function round(at: number, count: number): number {
  return ((at % count) + count) % count;
}

/**
 * Columns of a picture that goes round, from one of them on, as many as asked: past the
 * right edge it goes on at the left. From 0 with all of them it is the picture; from the
 * middle with all of them the picture rolled by half, its ends meeting in the middle;
 * from before the first with a few more the picture with what lies beyond its edges.
 */
export function columnsOf(pixels: Pixels, from: number, count: number): Pixels {
  const { width, height, rgba } = pixels;
  const out = new Uint8Array(count * height * 4);
  for (let y = 0; y < height; y += 1) {
    let x = 0;
    while (x < count) {
      const at = round(from + x, width);
      const run = Math.min(width - at, count - x);
      const start = (y * width + at) * 4;
      out.set(rgba.subarray(start, start + run * 4), (y * count + x) * 4);
      x += run;
    }
  }
  return { width: count, height, rgba: out };
}

/** Rows of a picture, from one of them on. */
export function rowsOf(pixels: Pixels, from: number, count: number): Pixels {
  const { width, rgba } = pixels;
  return {
    width,
    height: count,
    rgba: rgba.slice(from * width * 4, (from + count) * width * 4),
  };
}

/** Pictures of one height side by side, from the left. */
export function beside(parts: readonly Pixels[]): Pixels {
  const width = parts.reduce((sum, part) => sum + part.width, 0);
  const height = (parts[0] as Pixels).height;
  const out = new Uint8Array(width * height * 4);
  let left = 0;
  for (const part of parts) {
    for (let y = 0; y < height; y += 1) {
      const start = y * part.width * 4;
      out.set(
        part.rgba.subarray(start, start + part.width * 4),
        (y * width + left) * 4,
      );
    }
    left += part.width;
  }
  return { width, height, rgba: out };
}

/** How many columns beyond its ends a picture is made anew with: more than any sharpening, dithering or resampling looks to the side. */
const PAST = 32;

/**
 * A picture that goes round with what lies beyond its ends, for what makes its pixels
 * anew and would take its ends for edges, such as a sharpening, a dithering or a model
 * that makes it larger.
 */
export function widened(pixels: Pixels): Pixels {
  return columnsOf(pixels, -PAST, pixels.width + 2 * PAST);
}

/** How wide what widened gives becomes where the picture itself becomes so wide. */
export function widenedTo(from: number, to: number): number {
  return to + 2 * Math.round((PAST * to) / from);
}

/** The picture itself, so wide, of what was made of a widened one. */
export function narrowedTo(made: Pixels, width: number): Pixels {
  return columnsOf(made, (made.width - width) / 2, width);
}

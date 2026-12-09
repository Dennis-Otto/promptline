/**
 * Small pictures made larger smoothly, before they are traced or engraved. A picture
 * of few pixels, drawn as large as the drawing wants, shows each pixel as a block, and
 * a trace follows the steps of their edges. Made larger by the cubic convolution of
 * Catmull and Rom, its edges run between its pixels instead, so that the trace finds
 * a circle round. Plain functions on pixels in RGBA, for the window and the tests.
 */

/** How many times larger a picture is made at most, which finds its edges to a quarter of a pixel. */
export const MOST_UPSCALE = 4;

/** The most pixels that a picture is traced at, so that a large one stays quick. */
export const MOST_TRACE_PIXELS = 4_000_000;

/** The weight of a pixel at a distance, by the cubic of Catmull and Rom. */
function weight(distance: number): number {
  const d = Math.abs(distance);
  return d < 1
    ? 1.5 * d * d * d - 2.5 * d * d + 1
    : d < 2
      ? -0.5 * d * d * d + 2.5 * d * d - 4 * d + 2
      : 0;
}

/**
 * The weights of the four pixels around each place along a side of a factor times as
 * many pixels: which pixel comes first, and the four weights.
 */
function tapsOf(
  size: number,
  factor: number,
): { first: Int32Array; weights: Float64Array } {
  const count = size * factor;
  const first = new Int32Array(count);
  const weights = new Float64Array(count * 4);
  for (let at = 0; at < count; at += 1) {
    // The middle of the new pixel, among the old ones.
    const place = (at + 0.5) / factor - 0.5;
    const base = Math.floor(place) - 1;
    first[at] = base;
    for (let tap = 0; tap < 4; tap += 1) {
      weights[at * 4 + tap] = weight(place - (base + tap));
    }
  }
  return { first, weights };
}

/**
 * A picture in RGBA made a whole factor times larger, by the cubic of Catmull and Rom
 * across and then down, its edge pixels taken as going on beyond it. A factor of 1
 * gives the pixels as they are.
 */
export function upscaled(
  rgba: Uint8Array,
  width: number,
  height: number,
  factor: number,
): { rgba: Uint8Array; width: number; height: number } {
  if (factor <= 1) {
    return { rgba, width, height };
  }
  const wide = width * factor;
  const high = height * factor;
  const across = tapsOf(width, factor);
  const down = tapsOf(height, factor);
  const clamp = (value: number, most: number) =>
    Math.min(most, Math.max(0, value));
  // Across first, into numbers that may go beyond 0 and 255.
  const rows = new Float64Array(wide * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < wide; x += 1) {
      const base = across.first[x] as number;
      for (let channel = 0; channel < 4; channel += 1) {
        let sum = 0;
        for (let tap = 0; tap < 4; tap += 1) {
          const from = clamp(base + tap, width - 1);
          sum +=
            (across.weights[x * 4 + tap] as number) *
            (rgba[(y * width + from) * 4 + channel] as number);
        }
        rows[(y * wide + x) * 4 + channel] = sum;
      }
    }
  }
  const made = new Uint8Array(wide * high * 4);
  for (let y = 0; y < high; y += 1) {
    const base = down.first[y] as number;
    for (let x = 0; x < wide; x += 1) {
      for (let channel = 0; channel < 4; channel += 1) {
        let sum = 0;
        for (let tap = 0; tap < 4; tap += 1) {
          const from = clamp(base + tap, height - 1);
          sum +=
            (down.weights[y * 4 + tap] as number) *
            (rows[(from * wide + x) * 4 + channel] as number);
        }
        made[(y * wide + x) * 4 + channel] = clamp(Math.round(sum), 255);
      }
    }
  }
  return { rgba: made, width: wide, height: high };
}

/**
 * The pixels that a picture is traced at, from its own pixels and its size in mm: a
 * picture with at least a density of pixels per mm, or with too many pixels, drawn at
 * that density, at most MOST_TRACE_PIXELS of them, as before; a coarser one at its own
 * pixels, made a whole factor larger, up to MOST_UPSCALE times, but not finer than the
 * density. The factor says how many of the pixels traced make one of the picture.
 */
export function traceScale(
  own: { readonly width: number; readonly height: number },
  widthMm: number,
  heightMm: number,
  perMm: number,
): { width: number; height: number; factor: number } {
  const density = Math.max(own.width / widthMm, own.height / heightMm);
  if (density >= perMm || own.width * own.height > MOST_TRACE_PIXELS) {
    const width = Math.max(1, Math.round(widthMm * perMm));
    const height = Math.max(1, Math.round(heightMm * perMm));
    const shrink = Math.min(1, Math.sqrt(MOST_TRACE_PIXELS / (width * height)));
    return {
      width: Math.max(1, Math.floor(width * shrink)),
      height: Math.max(1, Math.floor(height * shrink)),
      factor: 1,
    };
  }
  let factor = Math.max(1, Math.min(MOST_UPSCALE, Math.floor(perMm / density)));
  while (
    factor > 1 &&
    own.width * own.height * factor * factor > MOST_TRACE_PIXELS
  ) {
    factor -= 1;
  }
  return { width: own.width, height: own.height, factor };
}

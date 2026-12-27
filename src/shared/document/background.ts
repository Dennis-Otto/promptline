/**
 * The plain background of a picture made clear, here on the computer, without the
 * picture model: the colour that most of its edge shares, white, near-uniform or any
 * other, and everything of that colour within a tolerance that the edge reaches,
 * from the edges inwards, so that the inside of a letter of that colour stays. The
 * pixels along the line between them become partly clear, so that the edge stays
 * smooth. Plain functions on pixels in RGBA, for the window and the tests.
 */

/** The least share of the edge of a picture that one colour must cover to be a plain background. */
export const PLAIN_SHARE = 0.6;

/** The tolerance where none is given: how far a colour may lie from that of the background, as a share of the whole range. */
export const BACKGROUND_TOLERANCE = 0.12;

/** The least and the most tolerance. */
export const BACKGROUND_LIMITS = [0.01, 0.5] as const;

/**
 * How a background goes: auto clears a plain one and cuts the subject of any other out
 * with ISNet, as of a photo; plain clears only the colour of its edge; subject has
 * ISNet cut the subject out, here on the computer, whatever the background.
 */
export const BACKGROUND_METHODS = ["auto", "plain", "subject"] as const;

export type BackgroundMethod = (typeof BACKGROUND_METHODS)[number];

/** Below this alpha a pixel counts as clear already. */
const CLEAR = 8;

type Colour = readonly [number, number, number];

/** How far a pixel lies from a colour, in the largest difference of its red, green and blue. */
function distance(rgba: Uint8Array, pixel: number, colour: Colour): number {
  const at = pixel * 4;
  return Math.max(
    Math.abs((rgba[at] as number) - colour[0]),
    Math.abs((rgba[at + 1] as number) - colour[1]),
    Math.abs((rgba[at + 2] as number) - colour[2]),
  );
}

/** The pixels along the edge of a picture, each once; its top and its bottom alone for one that goes all the way round a cup. */
function edgeOf(width: number, height: number, wraps: boolean): number[] {
  const edge = new Set<number>();
  for (let x = 0; x < width; x += 1) {
    edge.add(x);
    edge.add((height - 1) * width + x);
  }
  for (let y = 0; y < height && !wraps; y += 1) {
    edge.add(y * width);
    edge.add(y * width + width - 1);
  }
  return [...edge];
}

/** The middle one of numbers. */
function median(values: number[]): number {
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)] as number;
}

/**
 * The colour of the plain background of a picture: the middle colour of the opaque
 * pixels of its edge, where at least PLAIN_SHARE of them lie within a tolerance of
 * it, in 0 to 255; null where its edge is clear already or shows no one colour.
 */
export function backgroundOf(
  rgba: Uint8Array,
  width: number,
  height: number,
  tolerance: number,
  wraps = false,
): Colour | null {
  const opaque = edgeOf(width, height, wraps).filter(
    (pixel) => (rgba[pixel * 4 + 3] as number) >= CLEAR,
  );
  if (opaque.length === 0) {
    return null;
  }
  const middle = (channel: number) =>
    median(opaque.map((pixel) => rgba[pixel * 4 + channel] as number));
  const colour: Colour = [middle(0), middle(1), middle(2)];
  const near = opaque.filter(
    (pixel) => distance(rgba, pixel, colour) <= tolerance,
  ).length;
  return near >= PLAIN_SHARE * opaque.length ? colour : null;
}

/**
 * A picture in RGBA with its plain background made clear: from each pixel of its edge
 * of the colour of its background, within a tolerance as a share of the whole range,
 * or clear already, on to each neighbour that is so too; and the neighbours of what
 * went, up to twice the tolerance off, partly clear by how near they lie. Null where
 * it has no plain background. What went, as a share of the pixels. A picture that goes
 * all the way round a cup has its edges at the top and the bottom alone, and its right
 * end goes on at its left one, so that the outline runs through where they meet.
 */
export function clearedBackground(
  rgba: Uint8Array,
  width: number,
  height: number,
  tolerance = BACKGROUND_TOLERANCE,
  wraps = false,
): { rgba: Uint8Array; share: number } | null {
  const reach = tolerance * 255;
  const colour = backgroundOf(rgba, width, height, reach, wraps);
  if (!colour) {
    return null;
  }
  const count = width * height;
  const gone = new Uint8Array(count);
  // The pixels that went, in the order that they were found, each once.
  const queue = new Int32Array(count);
  let found = 0;
  const take = (pixel: number) => {
    if (
      !gone[pixel] &&
      ((rgba[pixel * 4 + 3] as number) < CLEAR ||
        distance(rgba, pixel, colour) <= reach)
    ) {
      gone[pixel] = 1;
      queue[found] = pixel;
      found += 1;
    }
  };
  /** Calls with each neighbour of a pixel: on its left, on its right, above and below. */
  const around = (pixel: number, call: (next: number) => void) => {
    const x = pixel % width;
    if (x > 0 || wraps) {
      call(x > 0 ? pixel - 1 : pixel + width - 1);
    }
    if (x < width - 1 || wraps) {
      call(x < width - 1 ? pixel + 1 : pixel - x);
    }
    if (pixel >= width) {
      call(pixel - width);
    }
    if (pixel < count - width) {
      call(pixel + width);
    }
  };
  edgeOf(width, height, wraps).forEach(take);
  for (let at = 0; at < found; at += 1) {
    around(queue[at] as number, take);
  }
  const made = Uint8Array.from(rgba);
  // Clear already, they don't count as gone; the edge of the colour of the background does.
  let went = 0;
  for (let at = 0; at < found; at += 1) {
    const alpha = (queue[at] as number) * 4 + 3;
    went += (rgba[alpha] as number) >= CLEAR ? 1 : 0;
    made[alpha] = 0;
  }
  // The line between them partly clear, by how near each pixel along it lies.
  const soften = (next: number) => {
    if (!gone[next]) {
      const off = distance(rgba, next, colour);
      const kept = Math.min(1, (off - reach) / reach);
      made[next * 4 + 3] = Math.min(
        made[next * 4 + 3] as number,
        Math.round((rgba[next * 4 + 3] as number) * kept),
      );
    }
  };
  for (let at = 0; at < found; at += 1) {
    around(queue[at] as number, soften);
  }
  return { rgba: made, share: went / count };
}

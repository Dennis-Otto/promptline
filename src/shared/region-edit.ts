/**
 * One spot of a picture changed and the rest kept exactly: the user marks the region
 * with a brush or a lasso, the picture model remakes the picture, and Promptline lays
 * the new pixels into the region alone, softly towards its edge, so that every pixel
 * outside it stays as it was. The API of OpenAI gets the region as the mask of its
 * edits, Codex as the picture with the region marked in colour, as its image_gen takes
 * no mask. Plain functions on pixels in RGBA, for the main process and the tests.
 */
import type { Pixels } from "./png.ts";

/** How many pixels the new picture fades in over at the inner edge of the region. */
export const FEATHER = 6;

/** The colour that marks the region for Codex, magenta, which few pictures have. */
export const MARK: readonly [number, number, number] = [255, 0, 255];

/**
 * The region of a mask as a weight from 0 to 1 for each pixel: the mask's alpha, or
 * where it is opaque everywhere, its brightness, so that a white brush on black is
 * one too; made as large as the picture where it is not.
 */
export function regionOf(
  mask: Pixels,
  width: number,
  height: number,
): Float32Array {
  const sized =
    mask.width === width && mask.height === height
      ? mask
      : resized(mask, width, height);
  const { rgba } = sized;
  let opaque = true;
  for (let at = 3; at < rgba.length; at += 4) {
    if ((rgba[at] as number) < 255) {
      opaque = false;
      break;
    }
  }
  const weight = new Float32Array(width * height);
  for (let pixel = 0; pixel < weight.length; pixel += 1) {
    const at = pixel * 4;
    weight[pixel] = opaque
      ? ((rgba[at] as number) +
          (rgba[at + 1] as number) +
          (rgba[at + 2] as number)) /
        765
      : (rgba[at + 3] as number) / 255;
  }
  return weight;
}

/** A box in shares of a picture's width and height, from its top left. */
export interface RegionShare {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The region of a box, as the agent names one: full weight inside it, a rectangle, or
 * the ellipse in it where round, and nothing outside.
 */
export function boxRegion(
  width: number,
  height: number,
  box: RegionShare,
  round = false,
): Float32Array {
  const weight = new Float32Array(width * height);
  const left = box.x * width;
  const top = box.y * height;
  const right = (box.x + box.width) * width;
  const bottom = (box.y + box.height) * height;
  const middleX = (left + right) / 2;
  const middleY = (top + bottom) / 2;
  const radiusX = (right - left) / 2;
  const radiusY = (bottom - top) / 2;
  for (let y = 0; y < height; y += 1) {
    const centreY = y + 0.5;
    for (let x = 0; x < width; x += 1) {
      const centreX = x + 0.5;
      const inside = round
        ? radiusX > 0 &&
          radiusY > 0 &&
          ((centreX - middleX) / radiusX) ** 2 +
            ((centreY - middleY) / radiusY) ** 2 <=
            1
        : centreX >= left &&
          centreX < right &&
          centreY >= top &&
          centreY < bottom;
      if (inside) {
        weight[y * width + x] = 1;
      }
    }
  }
  return weight;
}

/**
 * The weight of the new pixels: full well inside the region, fading over FEATHER pixels
 * towards its edge by how far each lies from the nearest pixel outside it, and nothing
 * outside it, so that no pixel outside changes.
 */
export function feathered(
  region: Float32Array,
  width: number,
  height: number,
  feather = FEATHER,
): Float32Array {
  // How far each pixel lies from outside the region, in thirds of a pixel, by the
  // chamfer of 3 and 4: once from the top left, once from the bottom right. Beyond the
  // picture counts as inside, so that a region at its edge stays whole there.
  const far = new Float32Array(region.length).fill(Number.POSITIVE_INFINITY);
  const reach = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height
      ? Number.POSITIVE_INFINITY
      : (far[y * width + x] as number);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = y * width + x;
      far[pixel] =
        (region[pixel] as number) <= 0
          ? 0
          : Math.min(
              reach(x - 1, y) + 3,
              reach(x, y - 1) + 3,
              reach(x - 1, y - 1) + 4,
              reach(x + 1, y - 1) + 4,
            );
    }
  }
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      const pixel = y * width + x;
      far[pixel] = Math.min(
        far[pixel] as number,
        reach(x + 1, y) + 3,
        reach(x, y + 1) + 3,
        reach(x + 1, y + 1) + 4,
        reach(x - 1, y + 1) + 4,
      );
    }
  }
  const weight = new Float32Array(region.length);
  for (let pixel = 0; pixel < region.length; pixel += 1) {
    weight[pixel] =
      (region[pixel] as number) *
      Math.min(1, (far[pixel] as number) / (3 * feather));
  }
  return weight;
}

/** Four values about a point, each as near as it is: two above, `dx` of a step between them, and two below, `dy` down. */
const between = (
  a: number,
  b: number,
  c: number,
  d: number,
  dx: number,
  dy: number,
) => (a * (1 - dx) + b * dx) * (1 - dy) + (c * (1 - dx) + d * dx) * dy;

/**
 * Pixels made another size, each from the four nearest of the old ones, their colours
 * weighed by their alpha: a clear pixel is black, which would darken the edge of what
 * lies beside it.
 */
export function resized(pixels: Pixels, width: number, height: number): Pixels {
  const { rgba } = pixels;
  const out = new Uint8Array(width * height * 4);
  const scaleX = pixels.width / width;
  const scaleY = pixels.height / height;
  for (let y = 0, to = 0; y < height; y += 1) {
    const fy = Math.min(
      pixels.height - 1,
      Math.max(0, (y + 0.5) * scaleY - 0.5),
    );
    const y0 = Math.floor(fy);
    const above = y0 * pixels.width;
    const below = Math.min(pixels.height - 1, y0 + 1) * pixels.width;
    const dy = fy - y0;
    for (let x = 0; x < width; x += 1, to += 4) {
      const fx = Math.min(
        pixels.width - 1,
        Math.max(0, (x + 0.5) * scaleX - 0.5),
      );
      const x0 = Math.floor(fx);
      const x1 = Math.min(pixels.width - 1, x0 + 1);
      const dx = fx - x0;
      const a = (above + x0) * 4;
      const b = (above + x1) * 4;
      const c = (below + x0) * 4;
      const d = (below + x1) * 4;
      const aa = rgba[a + 3] as number;
      const ab = rgba[b + 3] as number;
      const ac = rgba[c + 3] as number;
      const ad = rgba[d + 3] as number;
      const alpha = between(aa, ab, ac, ad, dx, dy);
      const alike = aa === ab && aa === ac && aa === ad;
      for (let channel = 0; channel < 3; channel += 1) {
        const va = rgba[a + channel] as number;
        const vb = rgba[b + channel] as number;
        const vc = rgba[c + channel] as number;
        const vd = rgba[d + channel] as number;
        out[to + channel] = Math.round(
          alike || alpha === 0
            ? between(va, vb, vc, vd, dx, dy)
            : between(va * aa, vb * ab, vc * ac, vd * ad, dx, dy) / alpha,
        );
      }
      out[to + 3] = Math.round(alpha);
    }
  }
  return { width, height, rgba: out };
}

/**
 * The picture with the new one laid into the region: each pixel mixed by its weight,
 * so that a pixel of weight 0 stays exactly, its colours weighed by their alpha, so that
 * new pixels that fade in over a clear ground keep their colour; the new picture made as
 * large as the old one first, where the model made it another size.
 */
export function composited(
  original: Pixels,
  made: Pixels,
  weight: Float32Array,
): Pixels {
  const { width, height } = original;
  const fresh =
    made.width === width && made.height === height
      ? made
      : resized(made, width, height);
  const old = original.rgba;
  const out = new Uint8Array(old);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const w = weight[pixel] as number;
    if (w <= 0) {
      continue;
    }
    const at = pixel * 4;
    const kept = (old[at + 3] as number) * (1 - w);
    const laid = (fresh.rgba[at + 3] as number) * w;
    const alpha = kept + laid;
    // As much of the new colour as its share of what shows; by its weight where both
    // show alike, or neither shows.
    const share =
      old[at + 3] === fresh.rgba[at + 3] || alpha === 0 ? w : laid / alpha;
    for (let channel = at; channel < at + 3; channel += 1) {
      out[channel] = Math.round(
        (old[channel] as number) * (1 - share) +
          (fresh.rgba[channel] as number) * share,
      );
    }
    out[at + 3] = Math.round(alpha);
  }
  return { width, height, rgba: out };
}

/**
 * The mask of the API of OpenAI for an edit: as large as the picture, clear where it
 * may change, the region, and opaque elsewhere.
 */
export function apiMask(
  region: Float32Array,
  width: number,
  height: number,
): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let pixel = 0; pixel < region.length; pixel += 1) {
    rgba[pixel * 4 + 3] = (region[pixel] as number) > 0 ? 0 : 255;
  }
  return { width, height, rgba };
}

/**
 * The picture with the region marked for Codex: tinted half in MARK, so that the
 * picture model sees where it may change and what lies there.
 */
export function markedRegion(original: Pixels, region: Float32Array): Pixels {
  const rgba = new Uint8Array(original.rgba);
  for (let pixel = 0; pixel < region.length; pixel += 1) {
    if ((region[pixel] as number) <= 0) {
      continue;
    }
    for (let channel = 0; channel < 3; channel += 1) {
      const at = pixel * 4 + channel;
      rgba[at] = Math.round(
        ((rgba[at] as number) + (MARK[channel] as number)) / 2,
      );
    }
    rgba[pixel * 4 + 3] = 255;
  }
  return { width: original.width, height: original.height, rgba };
}

/**
 * Where the region lies in the picture, as shares of its width and height from the
 * top left: its box, for the words to the picture model; null for an empty region.
 */
export function regionBox(
  region: Float32Array,
  width: number,
): { x: number; y: number; width: number; height: number } | null {
  let [left, top, right, bottom] = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    -1,
    -1,
  ];
  const height = region.length / width;
  for (let pixel = 0; pixel < region.length; pixel += 1) {
    if ((region[pixel] as number) > 0) {
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) {
    return null;
  }
  return {
    x: left / width,
    y: top / height,
    width: (right - left + 1) / width,
    height: (bottom - top + 1) / height,
  };
}

/** What the picture model is told for a region: what changes there, and that nothing else may. */
export function regionWords(
  prompt: string,
  box: { x: number; y: number; width: number; height: number },
  marked: boolean,
): string {
  const percent = (value: number) => `${Math.round(value * 100)} %`;
  const where = `about ${percent(box.x)} to ${percent(box.x + box.width)} from the left and ${percent(box.y)} to ${percent(box.y + box.height)} from the top`;
  return [
    marked
      ? `Change only the region that the second attached picture marks in magenta, ${where}, in the first attached picture, and make the result as the whole first picture without any magenta.`
      : `Change only the masked region, ${where}.`,
    "Keep everything outside it exactly as it is: the same framing, size, colours, light and style, so that the new part blends in seamlessly.",
    `What changes there: ${prompt}`,
  ].join(" ");
}

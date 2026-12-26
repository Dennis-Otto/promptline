/**
 * The masks of the print passes made on the pixels of their picture: the recipe of a
 * PassMask run in its order on a grid of the picture's own pixels, at any resolution,
 * as its areas and distances are in mm. The export makes them at the picture's
 * resolution, the window smaller while it shows one as it is edited. Plain functions
 * of typed arrays, so that the main process, the page and the tests make them alike.
 */
import type { Pixels } from "../png.ts";
import { round } from "../wrap/pixels.ts";
import type { Point } from "./path-data.ts";
import {
  EVEN_INKS,
  PAPER_THRESHOLD,
  type PassInk,
  type PassMask,
} from "./print-passes.ts";

/** The alpha under which a pixel counts as clear, as xTool Studio drops white there. */
export const CLEAR_ALPHA = 15;

/** The size of a picture in mm, which the areas and distances of a mask are measured by. */
export interface PictureMm {
  readonly width: number;
  readonly height: number;
  /** Whether it goes all the way round a cup, so that nothing ends at its left and its right edge. */
  readonly wraps?: true;
}

/** How far apart two colours lie, in % of the whole range of RGB. */
export function colorDistance(
  [r1, g1, b1]: readonly [number, number, number],
  [r2, g2, b2]: readonly [number, number, number],
): number {
  return (Math.hypot(r1 - r2, g1 - g2, b1 - b2) / (255 * Math.sqrt(3))) * 100;
}

/** A colour as #rrggbb, as its three numbers. */
export function rgbOf(color: string): [number, number, number] {
  const value = Number.parseInt(color.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

const hex = (value: number) => Math.round(value).toString(16).padStart(2, "0");

/**
 * The colour of a picture at a point given as shares of its width and height: the mean
 * of the pixels around it that aren't clear, as #rrggbb; null where all are clear.
 */
export function colorAt(pixels: Pixels, x: number, y: number): string | null {
  const { width, height, rgba } = pixels;
  const cx = Math.min(width - 1, Math.max(0, Math.floor(x * width)));
  const cy = Math.min(height - 1, Math.max(0, Math.floor(y * height)));
  let [red, green, blue] = [0, 0, 0];
  let count = 0;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const px = cx + dx;
      const py = cy + dy;
      if (px < 0 || py < 0 || px >= width || py >= height) {
        continue;
      }
      const at = (py * width + px) * 4;
      if ((rgba[at + 3] as number) < CLEAR_ALPHA) {
        continue;
      }
      red += rgba[at] as number;
      green += rgba[at + 1] as number;
      blue += rgba[at + 2] as number;
      count += 1;
    }
  }
  return count === 0
    ? null
    : `#${hex(red / count)}${hex(green / count)}${hex(blue / count)}`;
}

/** Where a pixel isn't clear. */
function solid(pixels: Pixels): Uint8Array {
  const { rgba } = pixels;
  const out = new Uint8Array(pixels.width * pixels.height);
  for (let at = 0; at < out.length; at += 1) {
    out[at] = (rgba[at * 4 + 3] as number) >= CLEAR_ALPHA ? 1 : 0;
  }
  return out;
}

/** Where a pixel is neither clear nor the white of the paper, within a threshold. */
function printed(pixels: Pixels, threshold: number): Uint8Array {
  const { rgba } = pixels;
  const out = new Uint8Array(pixels.width * pixels.height);
  for (let at = 0; at < out.length; at += 1) {
    const i = at * 4;
    const lightest = Math.min(
      rgba[i] as number,
      rgba[i + 1] as number,
      rgba[i + 2] as number,
    );
    out[at] =
      (rgba[i + 3] as number) >= CLEAR_ALPHA && 255 - lightest > threshold
        ? 1
        : 0;
  }
  return out;
}

/** Whether a pixel lies within a tolerance of a colour, and isn't clear. */
function near(
  rgba: Uint8Array,
  at: number,
  [r, g, b]: readonly [number, number, number],
  most: number,
): boolean {
  const i = at * 4;
  if ((rgba[i + 3] as number) < CLEAR_ALPHA) {
    return false;
  }
  const dr = (rgba[i] as number) - r;
  const dg = (rgba[i + 1] as number) - g;
  const db = (rgba[i + 2] as number) - b;
  return dr * dr + dg * dg + db * db <= most;
}

/**
 * The pixels of a colour within a tolerance in %: all of them, or those that the pixel
 * at a point reaches through pixels of the colour, side by side, and over the ends of a
 * picture that goes all the way round a cup.
 */
export function pickedPixels(
  pixels: Pixels,
  pick: {
    readonly x: number;
    readonly y: number;
    readonly color: string;
    readonly tolerance: number;
    readonly connected: boolean;
  },
  wraps = false,
): Uint8Array {
  const { width, height, rgba } = pixels;
  const out = new Uint8Array(width * height);
  const color = rgbOf(pick.color);
  const most = ((pick.tolerance / 100) * 255 * Math.sqrt(3)) ** 2;
  if (!pick.connected) {
    for (let at = 0; at < out.length; at += 1) {
      out[at] = near(rgba, at, color, most) ? 1 : 0;
    }
    return out;
  }
  const sx = Math.min(width - 1, Math.max(0, Math.floor(pick.x * width)));
  const sy = Math.min(height - 1, Math.max(0, Math.floor(pick.y * height)));
  const start = sy * width + sx;
  if (!near(rgba, start, color, most)) {
    return out;
  }
  const stack = new Int32Array(width * height);
  let top = 0;
  stack[top++] = start;
  out[start] = 1;
  while (top > 0) {
    const at = stack[--top] as number;
    const x = at % width;
    const next = [
      x > 0 ? at - 1 : wraps ? at + width - 1 : -1,
      x < width - 1 ? at + 1 : wraps ? at - x : -1,
      at - width,
      at + width,
    ];
    for (const each of next) {
      if (
        each >= 0 &&
        each < out.length &&
        out[each] === 0 &&
        near(rgba, each, color, most)
      ) {
        out[each] = 1;
        stack[top++] = each;
      }
    }
  }
  return out;
}

/**
 * The areas of the pixels of one value that touch side by side, each with its pixels,
 * which the next takes the place of, and whether it reaches the edge of the picture.
 */
function areas(
  mask: Uint8Array,
  width: number,
  value: number,
  each: (pixels: Int32Array, edge: boolean) => void,
): void {
  const seen = new Uint8Array(mask.length);
  // The pixels of the area, those whose neighbours weren't looked at yet at its end.
  const found = new Int32Array(mask.length);
  let end = 0;
  const take = (at: number) => {
    if (seen[at] === 0 && mask[at] === value) {
      seen[at] = 1;
      found[end] = at;
      end += 1;
    }
  };
  const lastRow = mask.length - width;
  for (let start = 0; start < mask.length; start += 1) {
    end = 0;
    take(start);
    let edge = false;
    for (let next = 0; next < end; next += 1) {
      const at = found[next] as number;
      const x = at % width;
      if (x === 0 || x === width - 1 || at < width || at >= lastRow) {
        edge = true;
      }
      if (x > 0) {
        take(at - 1);
      }
      if (x < width - 1) {
        take(at + 1);
      }
      if (at >= width) {
        take(at - width);
      }
      if (at < lastRow) {
        take(at + width);
      }
    }
    if (end > 0) {
      each(found.subarray(0, end), edge);
    }
  }
}

/** Farther than any pixel of a picture from another, in mm². */
const FAR = 1e20;

/**
 * The squared distance of each pixel to the nearest pixel where `from` is 1, in mm², by
 * the transform of Felzenszwalb and Huttenlocher, along the rows and then the columns,
 * each scaled by the size of a pixel in mm.
 */
export function distances(
  from: Uint8Array,
  width: number,
  height: number,
  mmX: number,
  mmY: number,
): Float64Array {
  const out = new Float64Array(width * height);
  for (let at = 0; at < out.length; at += 1) {
    out[at] = from[at] ? 0 : FAR;
  }
  // The same few arrays for each row and column.
  const longest = Math.max(width, height);
  const f = new Float64Array(longest);
  const v = new Int32Array(longest);
  const z = new Float64Array(longest + 1);
  /** The pixels from `start` on, `stride` apart, whose neighbours lie `mm` apart. */
  const line = (start: number, stride: number, count: number, mm: number) => {
    let near = false;
    for (let i = 0; i < count; i += 1) {
      const value = out[start + i * stride] as number;
      f[i] = value;
      near ||= value < FAR;
    }
    // Far from all, as it is.
    if (!near) {
      return;
    }
    const w = mm * mm;
    // Where the parabola of p and that of q cross.
    const cross = (p: number, q: number) =>
      ((f[q] as number) + w * q * q - ((f[p] as number) + w * p * p)) /
      (2 * w * (q - p));
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < count; q += 1) {
      let s = cross(v[k] as number, q);
      // z[0] is -Infinity, which no crossing lies at or below.
      while (s <= (z[k] as number)) {
        k -= 1;
        s = cross(v[k] as number, q);
      }
      k += 1;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < count; q += 1) {
      while ((z[k + 1] as number) < q) {
        k += 1;
      }
      const p = v[k] as number;
      out[start + q * stride] = w * (q - p) * (q - p) + (f[p] as number);
    }
  };
  for (let y = 0; y < height; y += 1) {
    line(y * width, 1, width, mmX);
  }
  for (let x = 0; x < width; x += 1) {
    line(x, width, height, mmY);
  }
  return out;
}

/** A mask grown by a distance in mm, or shrunk where it is less than 0; beyond its edge is outside it. */
function grown(
  mask: Uint8Array,
  width: number,
  height: number,
  mmX: number,
  mmY: number,
  by: number,
): Uint8Array {
  const reach = by * by;
  if (by > 0) {
    const far = distances(mask, width, height, mmX, mmY);
    const out = new Uint8Array(far.length);
    for (let at = 0; at < out.length; at += 1) {
      out[at] = (far[at] as number) <= reach ? 1 : 0;
    }
    return out;
  }
  // Shrunk: what lies within the distance of the outside goes, the edge of the
  // picture counting as outside, a ring of a pixel round it.
  const ringed = new Uint8Array((width + 2) * (height + 2)).fill(1);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      ringed[(y + 1) * (width + 2) + x + 1] = mask[y * width + x] ? 0 : 1;
    }
  }
  const far = distances(ringed, width + 2, height + 2, mmX, mmY);
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      out[y * width + x] =
        (far[(y + 1) * (width + 2) + x + 1] as number) > reach ? 1 : 0;
    }
  }
  return out;
}

/** A mask with its edge made round: blurred by a box twice in each direction, then cut at half. */
function smoothed(
  mask: Uint8Array,
  width: number,
  height: number,
  rx: number,
  ry: number,
): Uint8Array {
  let values: Float32Array = Float32Array.from(mask);
  const blur = (
    input: Float32Array,
    radius: number,
    along: "row" | "column",
  ): Float32Array => {
    const out = new Float32Array(input.length);
    const [lines, length, down, stride] =
      along === "row" ? [height, width, width, 1] : [width, height, 1, width];
    const span = 2 * radius + 1;
    for (let line = 0; line < lines; line += 1) {
      const first = line * down;
      const last = first + (length - 1) * stride;
      // The edge repeats beyond the picture.
      const at = (i: number) =>
        input[Math.min(last, Math.max(first, first + i * stride))] as number;
      let sum = 0;
      for (let i = -radius; i <= radius; i += 1) {
        sum += at(i);
      }
      for (let i = 0; i < length; i += 1) {
        out[first + i * stride] = sum / span;
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
    return out;
  };
  for (let round = 0; round < 2; round += 1) {
    values = blur(values, rx, "row");
    values = blur(values, ry, "column");
  }
  const out = new Uint8Array(values.length);
  for (let at = 0; at < out.length; at += 1) {
    out[at] = (values[at] as number) >= 0.5 ? 1 : 0;
  }
  return out;
}

/** The squared distance in mm² of a point to a segment, all in mm. */
function segmentDistance(
  px: number,
  py: number,
  [ax, ay]: Point,
  [bx, by]: Point,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t =
    length === 0
      ? 0
      : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  const x = ax + t * dx - px;
  const y = ay + t * dy - py;
  return x * x + y * y;
}

/** A stroke of a brush laid on a mask: each pixel whose middle lies within half its width. */
function stroked(
  mask: Uint8Array,
  width: number,
  height: number,
  size: PictureMm,
  stroke: {
    readonly points: readonly Point[];
    readonly width: number;
    readonly keep: boolean;
  },
): void {
  const mmX = size.width / width;
  const mmY = size.height / height;
  const radius = stroke.width / 2;
  const points = stroke.points.map(
    ([x, y]): Point => [x * size.width, y * size.height],
  );
  const segments: [Point, Point][] =
    points.length === 1
      ? [[points[0] as Point, points[0] as Point]]
      : points.slice(1).map((point, at) => [points[at] as Point, point]);
  for (const [from, to] of segments) {
    const left = Math.max(
      0,
      Math.floor((Math.min(from[0], to[0]) - radius) / mmX),
    );
    const right = Math.min(
      width - 1,
      Math.ceil((Math.max(from[0], to[0]) + radius) / mmX),
    );
    const top = Math.max(
      0,
      Math.floor((Math.min(from[1], to[1]) - radius) / mmY),
    );
    const bottom = Math.min(
      height - 1,
      Math.ceil((Math.max(from[1], to[1]) + radius) / mmY),
    );
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        if (
          segmentDistance((x + 0.5) * mmX, (y + 0.5) * mmY, from, to) <=
          radius * radius
        ) {
          mask[y * width + x] = stroke.keep ? 1 : 0;
        }
      }
    }
  }
}

/** A mask without its small holes and its specks, grown or shrunk and with its edge made round, as its recipe says. */
function shaped(
  mask: Uint8Array,
  width: number,
  height: number,
  mmX: number,
  mmY: number,
  { fillHoles = 0, specks = 0, grow = 0, smooth = 0 }: PassMask,
): Uint8Array {
  const pixelArea = mmX * mmY;
  let out = mask;
  if (fillHoles > 0) {
    areas(out, width, 0, (found, edge) => {
      if (!edge && found.length * pixelArea < fillHoles) {
        for (const at of found) {
          out[at] = 1;
        }
      }
    });
  }
  if (specks > 0) {
    areas(out, width, 1, (found) => {
      if (found.length * pixelArea < specks) {
        for (const at of found) {
          out[at] = 0;
        }
      }
    });
  }
  if (grow !== 0) {
    out = grown(out, width, height, mmX, mmY, grow);
  }
  if (smooth > 0) {
    out = smoothed(
      out,
      width,
      height,
      Math.max(1, Math.round(smooth / mmX)),
      Math.max(1, Math.round(smooth / mmY)),
    );
  }
  return out;
}

/** How far beyond the ends of a picture that goes round its mask is made, in mm, so that nothing of its recipe takes them for an edge. */
function pastEnds({
  fillHoles = 0,
  specks = 0,
  grow = 0,
  smooth = 0,
}: PassMask): number {
  return (
    Math.abs(grow) + 2 * smooth + 2 * Math.sqrt(Math.max(fillHoles, specks))
  );
}

/** Columns of a mask of a picture that goes round, from one of them on, past its ends too. */
function maskColumns(
  mask: Uint8Array,
  width: number,
  from: number,
  count: number,
): Uint8Array {
  const height = mask.length / width;
  const out = new Uint8Array(count * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < count; x += 1) {
      out[y * count + x] = mask[y * width + round(from + x, width)] as number;
    }
  }
  return out;
}

/**
 * The mask of a pass on the pixels of its picture, 1 where it prints and 0 where not, in
 * the order of a PassMask: start, picks, invert, holes, specks, grow, smooth, strokes. A
 * picture that goes all the way round a cup has no edge at its left and its right, so
 * that a white that is a little smaller than the colours leaves no line where they meet.
 */
export function passMask(
  pixels: Pixels,
  size: PictureMm,
  mask: PassMask,
): Uint8Array {
  const { width, height } = pixels;
  const mmX = size.width / width;
  const mmY = size.height / height;
  const wraps = size.wraps === true;
  const total = width * height;
  let out =
    mask.start === "all"
      ? solid(pixels)
      : mask.start === "printed"
        ? printed(pixels, mask.threshold ?? PAPER_THRESHOLD)
        : new Uint8Array(total);
  for (const pick of mask.picks ?? []) {
    const picked = pickedPixels(pixels, pick, wraps);
    for (let at = 0; at < total; at += 1) {
      if (picked[at]) {
        out[at] = pick.keep ? 1 : 0;
      }
    }
  }
  if (mask.invert) {
    const seen = solid(pixels);
    for (let at = 0; at < total; at += 1) {
      out[at] = seen[at] && !out[at] ? 1 : 0;
    }
  }
  const past = wraps ? Math.ceil(pastEnds(mask) / mmX) : 0;
  if (past > 0) {
    const wide = width + 2 * past;
    out = maskColumns(
      shaped(
        maskColumns(out, width, -past, wide),
        wide,
        height,
        mmX,
        mmY,
        mask,
      ),
      wide,
      past,
      width,
    );
  } else {
    out = shaped(out, width, height, mmX, mmY, mask);
  }
  for (const stroke of mask.strokes ?? []) {
    stroked(out, width, height, size, stroke);
  }
  return out;
}

/** How many masks are kept: those of the passes of a picture or two. */
const KEPT_MASKS = 16;

/** The masks made last, by the recipe, with what they were made for. */
const keptMasks = new Map<
  PassMask,
  {
    readonly pixels: Pixels;
    readonly size: PictureMm;
    readonly made: Uint8Array;
  }
>();

/**
 * The mask of a pass as passMask makes it, kept for the same recipe, pixels and size: the
 * window shows it again while its picture is dragged, and those of the passes that a
 * change leaves alone, each of which took up to half a second of the page.
 */
export function keptPassMask(
  pixels: Pixels,
  size: PictureMm,
  mask: PassMask,
): Uint8Array {
  const known = keptMasks.get(mask);
  if (
    known?.pixels === pixels &&
    known.size.width === size.width &&
    known.size.height === size.height &&
    known.size.wraps === size.wraps
  ) {
    return known.made;
  }
  const made = passMask(pixels, size, mask);
  keptMasks.delete(mask);
  keptMasks.set(mask, { pixels, size, made });
  if (keptMasks.size > KEPT_MASKS) {
    keptMasks.delete(keptMasks.keys().next().value as PassMask);
  }
  return made;
}

/** Pixels turned over left to right, as a mirrored pass prints them. */
export function mirroredPixels(pixels: Pixels): Pixels {
  const { width, height, rgba } = pixels;
  const out = new Uint8Array(rgba.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4;
      const to = (y * width + (width - 1 - x)) * 4;
      out[to] = rgba[from] as number;
      out[to + 1] = rgba[from + 1] as number;
      out[to + 2] = rgba[from + 2] as number;
      out[to + 3] = rgba[from + 3] as number;
    }
  }
  return { width, height, rgba: out };
}

/**
 * The picture of a pass as the O1 prints it, its mask in its alpha: an ink of colour
 * prints the picture where the mask is, as clear as the picture is there; white and
 * varnish print the whole mask evenly, the picture's colours shown on white so that
 * xTool Studio shows what it lies under. Turned over where the passes are mirrored.
 */
export function passPixels(
  pixels: Pixels,
  mask: Uint8Array,
  ink: PassInk,
  mirror: boolean,
): Pixels {
  const { width, height, rgba } = pixels;
  const out = new Uint8Array(rgba.length);
  const even = EVEN_INKS.includes(ink);
  for (let at = 0; at < mask.length; at += 1) {
    const i = at * 4;
    const alpha = rgba[i + 3] as number;
    const on = mask[at] === 1;
    if (even) {
      const a = alpha / 255;
      out[i] = Math.round((rgba[i] as number) * a + 255 * (1 - a));
      out[i + 1] = Math.round((rgba[i + 1] as number) * a + 255 * (1 - a));
      out[i + 2] = Math.round((rgba[i + 2] as number) * a + 255 * (1 - a));
      out[i + 3] = on ? 255 : 0;
    } else {
      out[i] = rgba[i] as number;
      out[i + 1] = rgba[i + 1] as number;
      out[i + 2] = rgba[i + 2] as number;
      out[i + 3] = on ? alpha : 0;
    }
  }
  const made = { width, height, rgba: out };
  return mirror ? mirroredPixels(made) : made;
}

/** How large a picture is made to show its mask while it is edited, on its longer side. */
export const PREVIEW_SIDE = 1024;

/** The size of a smaller copy of a picture whose longer side is at most `side` pixels. */
export function smallerSize(
  width: number,
  height: number,
  side: number = PREVIEW_SIDE,
): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** A mask as a tint over its picture, its colour where it prints and clear elsewhere. */
export function maskTint(
  mask: Uint8Array,
  width: number,
  height: number,
  [r, g, b]: readonly [number, number, number],
  alpha = 140,
): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < mask.length; at += 1) {
    if (mask[at]) {
      rgba[at * 4] = r;
      rgba[at * 4 + 1] = g;
      rgba[at * 4 + 2] = b;
      rgba[at * 4 + 3] = alpha;
    }
  }
  return { width, height, rgba };
}

/** The share of the pixels where a mask prints, 0 to 1. */
export function maskShare(mask: Uint8Array): number {
  let on = 0;
  for (const value of mask) {
    on += value;
  }
  return mask.length === 0 ? 0 : on / mask.length;
}

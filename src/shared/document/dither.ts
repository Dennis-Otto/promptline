/**
 * Raster engraving, as milestone 5 of the concept wants it: a photo in grey, or in
 * dots of black and white that a laser burns or leaves, by error diffusion (Floyd and
 * Steinberg, Atkinson, Jarvis, Judice and Ninke, Stucki), by an ordered pattern (Bayer),
 * in round dots of a halftone or at a threshold, at the lines per mm of the machine. On pixels in
 * RGBA, as CanvasKit reads them, so that the tests run without a page; what is clear,
 * as the background of a cut-out, the laser leaves, however the greys are adjusted, and
 * also where they are inverted.
 */

import { narrowedTo, widened } from "../wrap/pixels.ts";

export const RASTER_MODES = [
  "grey",
  "threshold",
  "floyd-steinberg",
  "atkinson",
  "jarvis",
  "stucki",
  "ordered",
  "halftone",
] as const;
export type RasterMode = (typeof RASTER_MODES)[number];

/** How a picture is engraved: its mode, and where black starts for a threshold. */
export interface Raster {
  readonly mode: RasterMode;
  /** The grey from 0 to 255 under which a dot is black, for the threshold. */
  readonly threshold?: number;
  /** Lighter above 0, darker below, from -100 to 100. */
  readonly brightness?: number;
  /** Harder above 0, softer below, from -100 to 100. */
  readonly contrast?: number;
  /** Lighter middle greys above 1, darker below, from 0.1 to 10. */
  readonly gamma?: number;
  /** Whether light and dark swap, as for a dark material that the laser lightens. */
  readonly invert?: boolean;
  /**
   * Whether the greys stretch to the whole range first: the darkest half percent
   * black, the lightest white, as a picture that is grey all over needs.
   */
  readonly levels?: boolean;
  /** How much the edges and the fine details are sharpened, from 0 to 3, which dots blur. */
  readonly sharpen?: number;
  /**
   * The lines per mm at which it is engraved, from 1 to 50, each line a row of dots;
   * those of the machine of the artboard where it names none.
   */
  readonly linesPerMm?: number;
  /**
   * For a halftone: how far apart its round dots are, in mm, from 0.2 to 5;
   * HALFTONE_CELL where it names none.
   */
  readonly cell?: number;
}

/** How far apart the round dots of a halftone are where its raster names nothing: 0.6 mm. */
export const HALFTONE_CELL = 0.6;

/**
 * The adjustments of the greys, which the inspector shows as sliders and which Reset
 * takes back to the values that change nothing.
 */
export const ADJUSTMENTS = [
  "brightness",
  "contrast",
  "gamma",
  "sharpen",
] as const;
export type Adjustment = (typeof ADJUSTMENTS)[number];

/** The value of each adjustment that leaves the greys as they are. */
export const NEUTRAL: Readonly<Record<Adjustment, number>> = {
  brightness: 0,
  contrast: 0,
  gamma: 1,
  sharpen: 0,
};

/** Whether a raster adjusts the greys of its picture, so that Reset has something to take back. */
export function adjusts(raster: Raster): boolean {
  return ADJUSTMENTS.some(
    (key) => (raster[key] ?? NEUTRAL[key]) !== NEUTRAL[key],
  );
}

/** A raster without its adjustments: its mode, its lines and the rest as they are. */
export function unadjusted(raster: Raster): Raster {
  const {
    brightness: _brightness,
    contrast: _contrast,
    gamma: _gamma,
    sharpen: _sharpen,
    ...rest
  } = raster;
  return rest;
}

/**
 * The raster that suits most pictures for a laser: dots by Floyd and Steinberg, which
 * keep every tone, the greys stretched to their whole range, sharpened, a little
 * harder and lighter in the middle greys, as wood burns darker than it shows; swapped
 * on a dark material, which the laser lightens.
 */
export function engravingRaster(material: "light" | "dark" = "light"): Raster {
  return {
    // Floyd and Steinberg keep every tone of a photo; Atkinson loses the deepest and
    // the lightest, which makes it harsh.
    mode: "floyd-steinberg",
    levels: true,
    sharpen: 1,
    contrast: 15,
    gamma: 1.3,
    ...(material === "dark" ? { invert: true } : {}),
  };
}

/** The ranges of the numbers of a raster, by their names. */
const RANGES = {
  threshold: [0, 255],
  brightness: [-100, 100],
  contrast: [-100, 100],
  gamma: [0.1, 10],
  sharpen: [0, 3],
  linesPerMm: [1, 50],
  cell: [0.2, 5],
} as const;

/** The dots per mm that a picture takes for engraving where nothing names any: 10, a line every 0.1 mm. */
export const DOTS_PER_MM = 10;

/**
 * The lines per mm that a picture is engraved at: those that its raster names, else
 * those of the machine of the artboard, else 10.
 */
export function linesOf(
  raster: Raster,
  machine?: { readonly linesPerMm: number },
): number {
  return raster.linesPerMm ?? machine?.linesPerMm ?? DOTS_PER_MM;
}

/** The most pixels a picture takes, so that a large one can't freeze the window. */
export const MAX_RASTER_PIXELS = 25_000_000;

/** Why a raster is wrong, or null for one that is right. */
export function rasterProblem(raster: unknown): string | null {
  const raw = (raster ?? {}) as Record<string, unknown>;
  if (!RASTER_MODES.includes(raw.mode as RasterMode)) {
    return `its mode is one of ${RASTER_MODES.join(", ")}`;
  }
  for (const [key, [low, high]] of Object.entries(RANGES)) {
    const value = raw[key];
    if (
      value !== undefined &&
      !(typeof value === "number" && value >= low && value <= high)
    ) {
      return `its ${key} is ${low} to ${high}`;
    }
  }
  if (raw.invert !== undefined && typeof raw.invert !== "boolean") {
    return "whether it is inverted is true or false";
  }
  if (raw.levels !== undefined && typeof raw.levels !== "boolean") {
    return "whether its levels stretch is true or false";
  }
  return null;
}

/**
 * The grey of each pixel, 0 black to 255 white, a clear one as what lies behind it,
 * which is white unless another grey is given.
 */
export function greys(
  rgba: Uint8Array,
  width: number,
  height: number,
  behind = 255,
): Float32Array {
  const grey = new Float32Array(width * height);
  for (let at = 0; at < grey.length; at += 1) {
    const r = rgba[at * 4] as number;
    const g = rgba[at * 4 + 1] as number;
    const b = rgba[at * 4 + 2] as number;
    const a = (rgba[at * 4 + 3] as number) / 255;
    // The luminance of Rec. 709, over what lies behind where the pixel is clear.
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    grey[at] = luminance * a + behind * (1 - a);
  }
  return grey;
}

/**
 * The greys adjusted as the raster says, in place: the gamma first, then the
 * contrast about the middle and the brightness, kept within 0 and 255, and swapped
 * where it inverts.
 */
export function adjust(grey: Float32Array, raster: Raster): Float32Array {
  const gamma = raster.gamma ?? 1;
  const contrast = 1 + (raster.contrast ?? 0) / 100;
  const brightness = (raster.brightness ?? 0) * 2.55;
  for (let at = 0; at < grey.length; at += 1) {
    let value = 255 * ((grey[at] as number) / 255) ** (1 / gamma);
    value = (value - 127.5) * contrast + 127.5 + brightness;
    value = Math.min(255, Math.max(0, value));
    grey[at] = raster.invert ? 255 - value : value;
  }
  return grey;
}

/** Whether a pixel is wholly clear, as the background of a cut-out: no part of the picture. */
const isClear = (rgba: Uint8Array, at: number): boolean =>
  rgba[at * 4 + 3] === 0;

/**
 * The greys stretched to the whole range, in place: the darkest half percent goes to
 * black and the lightest to white, the others between; a picture of one grey stays. By
 * the greys of the picture alone: the pixels that are clear in it, where it is given,
 * don't count.
 */
export function levelled(grey: Float32Array, rgba?: Uint8Array): Float32Array {
  const counts = new Uint32Array(256);
  let drawn = 0;
  for (let at = 0; at < grey.length; at += 1) {
    if (rgba && isClear(rgba, at)) {
      continue;
    }
    const bin = Math.max(0, Math.min(255, Math.round(grey[at] as number)));
    counts[bin] = (counts[bin] as number) + 1;
    drawn += 1;
  }
  const cut = drawn * 0.005;
  let low = 0;
  for (let seen = counts[0] as number; seen <= cut && low < 255; ) {
    low += 1;
    seen += counts[low] as number;
  }
  let high = 255;
  for (let seen = counts[255] as number; seen <= cut && high > 0; ) {
    high -= 1;
    seen += counts[high] as number;
  }
  if (high <= low) {
    return grey;
  }
  for (let at = 0; at < grey.length; at += 1) {
    grey[at] = Math.min(
      255,
      Math.max(0, (((grey[at] as number) - low) * 255) / (high - low)),
    );
  }
  return grey;
}

/**
 * The greys sharpened by an unsharp mask: each grey moved away from the mean of its
 * neighbours by the amount, which brings out the edges and the fine details.
 */
export function sharpened(
  grey: Float32Array,
  width: number,
  height: number,
  amount: number,
): Float32Array {
  if (amount <= 0) {
    return grey;
  }
  const source = grey.slice();
  const place = (at: number, mean: number) => {
    const value = source[at] as number;
    grey[at] = Math.min(255, Math.max(0, value + amount * (value - mean)));
  };
  for (let y = 0; y < height; y += 1) {
    const inner = y > 0 && y < height - 1;
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      if (inner && x > 0 && x < width - 1) {
        // All nine are there, in the order that the loops below take them.
        const above = at - width;
        const below = at + width;
        const sum =
          (source[above - 1] as number) +
          (source[above] as number) +
          (source[above + 1] as number) +
          (source[at - 1] as number) +
          (source[at] as number) +
          (source[at + 1] as number) +
          (source[below - 1] as number) +
          (source[below] as number) +
          (source[below + 1] as number);
        place(at, sum / 9);
        continue;
      }
      let sum = 0;
      let count = 0;
      for (let ny = Math.max(0, y - 1); ny <= y + 1 && ny < height; ny += 1) {
        for (let nx = Math.max(0, x - 1); nx <= x + 1 && nx < width; nx += 1) {
          sum += source[ny * width + nx] as number;
          count += 1;
        }
      }
      place(at, sum / count);
    }
  }
  return grey;
}

/** The ordered pattern of Bayer of 4 × 4, as thresholds from 0 to 255. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(
  (value) => ((value + 0.5) * 255) / 16,
);

/** How finely the spot of a halftone is told apart: 1024 steps from its edge to its middle. */
const SPOT_STEPS = 1024;

/**
 * The spot of a cell of a halftone, from 0 at its corners to 1 in its middle: a round
 * dot where it is small, a checkerboard at half grey, a round hole where it is large.
 */
function spot(u: number, v: number): number {
  return (Math.cos(2 * Math.PI * u) + Math.cos(2 * Math.PI * v)) / 4 + 0.5;
}

/** The step of a spot. */
function spotStep(value: number): number {
  return Math.min(SPOT_STEPS - 1, Math.floor(value * SPOT_STEPS));
}

/**
 * For each step of the spot, the share of a cell whose spot lies above it: a pixel
 * is black where that share is less than its darkness, so that a cell is as much
 * black as its grey is dark, and the dot grows from the middle.
 */
const SPOT_SHARES = ((): Float32Array => {
  const side = 128;
  const counts = new Uint32Array(SPOT_STEPS);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const at = spotStep(spot((x + 0.5) / side, (y + 0.5) / side));
      counts[at] = (counts[at] as number) + 1;
    }
  }
  const shares = new Float32Array(SPOT_STEPS);
  let above = 0;
  for (let at = SPOT_STEPS - 1; at >= 0; at -= 1) {
    const count = counts[at] as number;
    shares[at] = (above + count / 2) / (side * side);
    above += count;
  }
  return shares;
})();

/** The screen of a halftone turns by 45°, as in print, where the eye sees its rows least. */
const SCREEN = Math.SQRT1_2;

/**
 * Whether a pixel of a halftone is black: its place on the screen turned by 45°, in
 * cells of so many pixels, and the darkness of its grey.
 */
function halftoneBlack(
  x: number,
  y: number,
  grey: number,
  cell: number,
): boolean {
  const u = ((x + 0.5 + y + 0.5) * SCREEN) / cell;
  const v = ((y - x) * SCREEN) / cell;
  return (SPOT_SHARES[spotStep(spot(u, v))] as number) < 1 - grey / 255;
}

/** The neighbours of the two rows below, by their share of the error, out of a whole. */
function spread(
  whole: number,
  right: readonly [number, number],
  below: readonly [number, number, number, number, number],
  further: readonly [number, number, number, number, number],
): (readonly [number, number, number])[] {
  return [
    [1, 0, right[0] / whole],
    [2, 0, right[1] / whole],
    ...below.map((share, at) => [at - 2, 1, share / whole] as const),
    ...further.map((share, at) => [at - 2, 2, share / whole] as const),
  ];
}

/** The neighbours that error diffusion hands the error of a pixel to, with their shares. */
const DIFFUSION: Record<
  "floyd-steinberg" | "atkinson" | "jarvis" | "stucki",
  readonly (readonly [number, number, number])[]
> = {
  "floyd-steinberg": [
    [1, 0, 7 / 16],
    [-1, 1, 3 / 16],
    [0, 1, 5 / 16],
    [1, 1, 1 / 16],
  ],
  // Atkinson hands on three quarters only, which keeps the light parts light.
  atkinson: [
    [1, 0, 1 / 8],
    [2, 0, 1 / 8],
    [-1, 1, 1 / 8],
    [0, 1, 1 / 8],
    [1, 1, 1 / 8],
    [0, 2, 1 / 8],
  ],
  // Jarvis, Judice and Ninke, and Stucki, hand it over two rows, which makes the dots
  // calmer than those of Floyd and Steinberg in the even greys of a photo.
  jarvis: spread(48, [7, 5], [3, 5, 7, 5, 3], [1, 3, 5, 3, 1]),
  stucki: spread(42, [8, 4], [2, 4, 8, 4, 2], [1, 2, 4, 2, 1]),
};

/**
 * The greys as dots of black and white by error diffusion, in place: 0 for a dot and 255
 * for none, the error of each handed to the neighbours after it. A picture of 12 million
 * pixels took seconds where the neighbours of each pixel were looked at one by one
 * against the edges: only those near an edge need that.
 */
function diffused(
  grey: Float32Array,
  width: number,
  height: number,
  neighbours: readonly (readonly [number, number, number])[],
): Float32Array {
  const count = neighbours.length;
  const steps = Int32Array.from(neighbours, ([dx, dy]) => dy * width + dx);
  const shares = Float64Array.from(neighbours, ([, , share]) => share);
  const aside = Math.max(...neighbours.map(([dx]) => Math.abs(dx)));
  const below = Math.max(...neighbours.map(([, dy]) => dy));
  for (let y = 0; y < height; y += 1) {
    const inner = y + below < height;
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      const value = grey[at] as number;
      const level = value < 128 ? 0 : 255;
      const error = value - level;
      grey[at] = level;
      if (inner && x >= aside && x + aside < width) {
        for (let each = 0; each < count; each += 1) {
          const next = at + (steps[each] as number);
          grey[next] =
            (grey[next] as number) + error * (shares[each] as number);
        }
        continue;
      }
      for (const [dx, dy, share] of neighbours) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < width && ny < height) {
          const next = ny * width + nx;
          grey[next] = (grey[next] as number) + error * share;
        }
      }
    }
  }
  return grey;
}

/** How light each grey is engraved, from 0 for black to 255 for nothing, by its place and its value. */
type Levels = (x: number, y: number, value: number) => number;

/** The levels of the methods that take each pixel by itself. */
function levelsOf(raster: Raster): Levels {
  const threshold = raster.threshold ?? 128;
  // The cell of a halftone in pixels, at the lines per mm that the raster is engraved at.
  const cell = Math.max(
    2,
    (raster.cell ?? HALFTONE_CELL) * (raster.linesPerMm ?? DOTS_PER_MM),
  );
  switch (raster.mode) {
    case "threshold":
      return (_x, _y, value) => (value < threshold ? 0 : 255);
    case "ordered":
      return (x, y, value) =>
        value < (BAYER[(y % 4) * 4 + (x % 4)] as number) ? 0 : 255;
    case "halftone":
      return (x, y, value) => (halftoneBlack(x, y, value, cell) ? 0 : 255);
    default:
      // The greys as they are, and the dots of error diffusion, which are black or white.
      return (_x, _y, value) => Math.round(value);
  }
}

/** A raster as the pixels of one picture take it. */
export interface PictureRaster extends Raster {
  /** Whether the picture goes all the way round a cup, so that its dots run on over its ends. */
  readonly wraps?: true;
}

/**
 * The raster of a halftone whose dots go into the width of a picture without a rest, in
 * pixels, so that its screen runs on where the ends of the picture meet; any other as it is.
 */
function roundScreen(raster: Raster, width: number): Raster {
  if (raster.mode !== "halftone") {
    return raster;
  }
  const lines = raster.linesPerMm ?? DOTS_PER_MM;
  const across = (width * SCREEN) / lines;
  const cell = raster.cell ?? HALFTONE_CELL;
  return { ...raster, cell: across / Math.max(1, Math.round(across / cell)) };
}

/** The pixels engraved as the raster says: black as deep as the laser burns, clear where it leaves the material. */
export function engrave(
  rgba: Uint8Array,
  width: number,
  height: number,
  { wraps, ...raster }: PictureRaster,
): Uint8Array {
  if (wraps) {
    const wide = widened({ width, height, rgba });
    const made = engrave(
      wide.rgba,
      wide.width,
      height,
      roundScreen(raster, width),
    );
    return narrowedTo({ ...wide, rgba: made }, width).rgba;
  }
  // Stretched and sharpened first, then the gamma, the contrast and the brightness. What
  // is clear in part, as the edge of a cut-out, goes over to what the laser leaves: to
  // white, or to the black that becomes it where the greys are inverted.
  const read = greys(rgba, width, height, raster.invert ? 0 : 255);
  const grey = adjust(
    sharpened(
      raster.levels ? levelled(read, rgba) : read,
      width,
      height,
      raster.sharpen ?? 0,
    ),
    raster,
  );
  // What is clear stays so: no setting burns the background of a cut-out.
  for (let at = 0; at < grey.length; at += 1) {
    if (isClear(rgba, at)) {
      grey[at] = 255;
    }
  }
  const neighbours = Object.hasOwn(DIFFUSION, raster.mode)
    ? DIFFUSION[raster.mode as keyof typeof DIFFUSION]
    : null;
  if (neighbours) {
    diffused(grey, width, height, neighbours);
  }
  const levelOf = levelsOf(raster);
  // Black where the laser burns, as deep as the grey says; what it leaves is clear, so
  // that the picture shows no white sheet over the artboard or the material.
  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      out[at * 4 + 3] = 255 - levelOf(x, y, grey[at] as number);
    }
  }
  return out;
}

/**
 * The size in pixels that a picture of a size in mm takes for engraving at so many
 * lines per mm, within the limit, or within fewer pixels where `most` says so.
 */
export function engravingSize(
  widthMm: number,
  heightMm: number,
  linesPerMm = DOTS_PER_MM,
  most = MAX_RASTER_PIXELS,
): { width: number; height: number } {
  let width = Math.max(1, Math.round(widthMm * linesPerMm));
  let height = Math.max(1, Math.round(heightMm * linesPerMm));
  if (width * height > most) {
    const shrink = Math.sqrt(most / (width * height));
    width = Math.max(1, Math.floor(width * shrink));
    height = Math.max(1, Math.floor(height * shrink));
  }
  return { width, height };
}

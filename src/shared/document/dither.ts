/**
 * Raster engraving, as milestone 5 of the concept wants it: a photo in grey, or in
 * dots of black and white that a laser burns or leaves, by error diffusion (Floyd and
 * Steinberg, Atkinson, Jarvis, Judice and Ninke, Stucki), by an ordered pattern (Bayer)
 * or at a threshold, at the lines per mm of the machine. On pixels in
 * RGBA, as CanvasKit reads them, so that the tests run without a page; what is clear
 * counts as white, the colour of the material that the laser leaves.
 */

export const RASTER_MODES = [
  "grey",
  "threshold",
  "floyd-steinberg",
  "atkinson",
  "jarvis",
  "stucki",
  "ordered",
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

/** The grey of each pixel, 0 black to 255 white, a clear pixel white. */
export function greys(
  rgba: Uint8Array,
  width: number,
  height: number,
): Float32Array {
  const grey = new Float32Array(width * height);
  for (let at = 0; at < grey.length; at += 1) {
    const r = rgba[at * 4] as number;
    const g = rgba[at * 4 + 1] as number;
    const b = rgba[at * 4 + 2] as number;
    const a = (rgba[at * 4 + 3] as number) / 255;
    // The luminance of Rec. 709, over white where the pixel is clear.
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    grey[at] = luminance * a + 255 * (1 - a);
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

/**
 * The greys stretched to the whole range, in place: the darkest half percent goes to
 * black and the lightest to white, the others between; a picture of one grey stays.
 */
export function levelled(grey: Float32Array): Float32Array {
  const counts = new Uint32Array(256);
  for (const value of grey) {
    const bin = Math.max(0, Math.min(255, Math.round(value)));
    counts[bin] = (counts[bin] as number) + 1;
  }
  const cut = grey.length * 0.005;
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
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            sum += source[ny * width + nx] as number;
            count += 1;
          }
        }
      }
      const at = y * width + x;
      const value = source[at] as number;
      grey[at] = Math.min(
        255,
        Math.max(0, value + amount * (value - sum / count)),
      );
    }
  }
  return grey;
}

/** The ordered pattern of Bayer of 4 × 4, as thresholds from 0 to 255. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(
  (value) => ((value + 0.5) * 255) / 16,
);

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

/** The pixels engraved as the raster says: black as deep as the laser burns, clear where it leaves the material. */
export function engrave(
  rgba: Uint8Array,
  width: number,
  height: number,
  raster: Raster,
): Uint8Array {
  // Stretched and sharpened first, then the gamma, the contrast and the brightness.
  const read = greys(rgba, width, height);
  const grey = adjust(
    sharpened(
      raster.levels ? levelled(read) : read,
      width,
      height,
      raster.sharpen ?? 0,
    ),
    raster,
  );
  const out = new Uint8Array(width * height * 4);
  const threshold = raster.threshold ?? 128;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      const value = grey[at] as number;
      let level: number;
      switch (raster.mode) {
        case "grey":
          level = Math.round(value);
          break;
        case "threshold":
          level = value < threshold ? 0 : 255;
          break;
        case "ordered":
          level = value < (BAYER[(y % 4) * 4 + (x % 4)] as number) ? 0 : 255;
          break;
        default: {
          level = value < 128 ? 0 : 255;
          const error = value - level;
          for (const [dx, dy, share] of DIFFUSION[raster.mode]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && nx < width && ny < height) {
              const next = ny * width + nx;
              grey[next] = (grey[next] as number) + error * share;
            }
          }
        }
      }
      // Black where the laser burns, as deep as the grey says; what it leaves is clear,
      // so that the picture shows no white sheet over the artboard or the material.
      out[at * 4] = 0;
      out[at * 4 + 1] = 0;
      out[at * 4 + 2] = 0;
      out[at * 4 + 3] = 255 - level;
    }
  }
  return out;
}

/**
 * The size in pixels that a picture of a size in mm takes for engraving at so many
 * lines per mm, within the limit.
 */
export function engravingSize(
  widthMm: number,
  heightMm: number,
  linesPerMm = DOTS_PER_MM,
): { width: number; height: number } {
  let width = Math.max(1, Math.round(widthMm * linesPerMm));
  let height = Math.max(1, Math.round(heightMm * linesPerMm));
  if (width * height > MAX_RASTER_PIXELS) {
    const shrink = Math.sqrt(MAX_RASTER_PIXELS / (width * height));
    width = Math.max(1, Math.floor(width * shrink));
    height = Math.max(1, Math.floor(height * shrink));
  }
  return { width, height };
}

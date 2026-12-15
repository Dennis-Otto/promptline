/**
 * The scans of the C1 on the mat. The C1 keeps, among its calibration, an affine matrix
 * from its own frame in mm to the pixels of a raw scan at 600 dpi, which runs mirrored,
 * as the scanner sees the mat from below. The mat's top left corner, the corner of its
 * grid, lies in that frame beside the square that the calibration found at the top
 * right of the raw scan. Each pixel of the mat in mm is read from where the matrix puts
 * it in the raw scan: on a C1, this lay within 0.3 mm of the scan that xTool Studio
 * made straight from the same raw scan. The sensor's columns differ a little in how
 * bright they see, which draws fine stripes along the scan; each column is evened out
 * against its neighbours first. The bare mat is told from what lies on it by its colour
 * beside the white lines of its grid, which show only where nothing covers them.
 */
import type { Point } from "../document/bed.ts";
import type { Rgba } from "./lens.ts";

/** The rows of an affine matrix: x' = a x + b y + c, y' = d x + e y + f. */
export type Affine = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
];

/** A mat of 12 inches, which a scan covers across, in mm, and one of 24 inches. */
export const C1_MAT = { width: 304.8, height: 304.8 } as const;
export const C1_LONG_MAT = 609.6;
/** The pixels per mm of a scan made straight onto the mat. */
export const MAT_SCALE = 8;
/** The resolution of the scan that the matrix of the calibration is for, in dpi. */
export const CALIBRATED_DPI = 600;
/** Where the mat's corner lies from the square that the calibration found, in mm. */
export const MAT_FROM_SQUARE: Point = [1.03, 2.52];
/** Where the mat's corner lies in the C1's frame where the calibration names no square. */
export const MAT_CORNER: Point = [65.6, 81.6];

/** The entry of the calibration of the C1 at a resolution, where it has one. */
function entryOf(
  calibration: unknown,
  dpi: string,
): Record<string, unknown> | null {
  const entry =
    typeof calibration === "object" && calibration !== null
      ? (calibration as Record<string, unknown>)[dpi]
      : undefined;
  return typeof entry === "object" && entry !== null
    ? (entry as Record<string, unknown>)
    : null;
}

/** The first two numbers of a list, where they are finite. */
function pairOf(values: unknown, length = 2): number[] | null {
  return Array.isArray(values) &&
    values.length >= length &&
    values.slice(0, length).every((value) => Number.isFinite(value))
    ? (values.slice(0, length) as number[])
    : null;
}

/** The matrix of the calibration of the C1 at a resolution, where it has one. */
export function c1Affine(calibration: unknown, dpi = "600"): Affine | null {
  const rows = entryOf(calibration, dpi)?.affine_matrix;
  if (!Array.isArray(rows) || rows.length < 2) {
    return null;
  }
  const first = pairOf(rows[0], 3);
  const second = pairOf(rows[1], 3);
  return first && second
    ? [first as [number, number, number], second as [number, number, number]]
    : null;
}

/** Where the mat's top left corner lies in the C1's frame, in mm, by its calibration. */
export function matOrigin(calibration: unknown, dpi = "600"): Point {
  const square = pairOf(
    entryOf(calibration, dpi)?.top_right_square_print_coord,
  );
  return square
    ? [
        (square[0] as number) + MAT_FROM_SQUARE[0],
        (square[1] as number) + MAT_FROM_SQUARE[1],
      ]
    : MAT_CORNER;
}

/** How long the mat of a raw scan is, in mm: 12 inches, or 24 where the scan is longer. */
export function matLength(raw: Pick<Rgba, "height">, dpi: number): number {
  const long = (raw.height / dpi) * 25.4;
  return long > (C1_MAT.height + C1_LONG_MAT) / 2 ? C1_LONG_MAT : C1_MAT.height;
}

/** How far the columns around one reach, which even it out. */
const NEIGHBOURS = 7;
/** How much brighter or darker than its neighbours a column's stripe is at most. */
const STRIPE = 0.2;

/**
 * The gain of each column of a raw scan that evens out its stripes: how much brighter
 * the columns around it see the same rows, where they differ by no more than a stripe
 * does, so that edges and the lines of the mat don't count.
 */
export function columnGains(raw: Rgba): Float32Array {
  const { width, height, data } = raw;
  const sums = new Float64Array(width);
  const counts = new Uint32Array(width);
  const grey = new Float64Array(width);
  const running = new Float64Array(width + 1);
  for (let y = 0; y < height; y += 2) {
    for (let x = 0, at = y * width * 4; x < width; x += 1, at += 4) {
      grey[x] =
        ((data[at] as number) +
          (data[at + 1] as number) +
          (data[at + 2] as number)) /
        3;
      running[x + 1] = (running[x] as number) + (grey[x] as number);
    }
    for (let x = 0; x < width; x += 1) {
      const from = Math.max(0, x - NEIGHBOURS);
      const to = Math.min(width, x + NEIGHBOURS + 1);
      const around =
        ((running[to] as number) - (running[from] as number)) / (to - from);
      const ratio = around / Math.max(1, grey[x] as number);
      // Counted where it differs by no more than a stripe; elsewhere it adds 0, the
      // ratio being a finite number of 0 or more.
      const counted = Number(Math.abs(ratio - 1) < STRIPE);
      sums[x] = (sums[x] as number) + ratio * counted;
      counts[x] = (counts[x] as number) + counted;
    }
  }
  const gains = new Float32Array(width);
  for (let x = 0; x < width; x += 1) {
    gains[x] =
      (counts[x] as number) > 0
        ? (sums[x] as number) / (counts[x] as number)
        : 1;
  }
  return gains;
}

/**
 * The raw scan made straight onto the mat: each pixel of the mat, at `scale` pixels
 * per mm from its corner at `origin` in the C1's frame, read from where the matrix of
 * the calibration puts it in the raw scan, whose resolution is `ratio` of that the
 * matrix is for, between its four neighbours, each column evened out by its gain;
 * clear black beyond the raw scan, as a straight photo of the X1 is beyond its own.
 */
export function matScan(
  raw: Rgba,
  affine: Affine,
  ratio: number,
  origin: Point,
  size: { readonly width: number; readonly height: number },
  scale: number = MAT_SCALE,
  gains: Float32Array = columnGains(raw),
): Rgba {
  const width = Math.max(1, Math.round(size.width * scale));
  const height = Math.max(1, Math.round(size.height * scale));
  const [[a, b, c], [d, e, f]] = affine;
  const out = new Uint8ClampedArray(width * height * 4);
  const { data } = raw;
  const [lastX, lastY] = [raw.width - 1, raw.height - 1];
  // The pixel after and the one below are the pixel itself in a raw scan of one
  // column or one row: the first and the last column, or row, are the same then.
  const after = Number(lastX > 0);
  const below = raw.width * 4 * Number(lastY > 0);
  // What each column of the mat adds to u and v, the same in every row.
  const acrossU = new Float64Array(width);
  const acrossV = new Float64Array(width);
  for (let x = 0; x < width; x += 1) {
    const mx = origin[0] + (x + 0.5) / scale;
    acrossU[x] = a * mx;
    acrossV[x] = d * mx;
  }
  for (let y = 0, to = 0; y < height; y += 1) {
    const my = origin[1] + (y + 0.5) / scale;
    const [downU, downV] = [b * my, e * my];
    for (let x = 0; x < width; x += 1, to += 4) {
      // The centre of a raw pixel lies half a pixel into it.
      const u = ((acrossU[x] as number) + downU + c) * ratio - 0.5;
      const v = ((acrossV[x] as number) + downV + f) * ratio - 0.5;
      // Within the raw scan: both from 0 to its last pixel, NaN nowhere.
      if (!(Math.min(u, v) >= 0 && Math.max(u - lastX, v - lastY) <= 0)) {
        continue;
      }
      const u0 = Math.min(Math.floor(u), Math.max(0, lastX - 1));
      const v0 = Math.min(Math.floor(v), Math.max(0, lastY - 1));
      const su = u - u0;
      const sv = v - v0;
      const p00 = (v0 * raw.width + u0) * 4;
      const p01 = p00 + 4 * after;
      const p10 = p00 + below;
      const p11 = p10 + 4 * after;
      const left = (1 - su) * (gains[u0] as number);
      const right = su * (gains[u0 + after] as number);
      out[to + 3] = 255;
      out[to] =
        (1 - sv) *
          (left * (data[p00] as number) + right * (data[p01] as number)) +
        sv * (left * (data[p10] as number) + right * (data[p11] as number));
      out[to + 1] =
        (1 - sv) *
          (left * (data[p00 + 1] as number) +
            right * (data[p01 + 1] as number)) +
        sv *
          (left * (data[p10 + 1] as number) +
            right * (data[p11 + 1] as number));
      out[to + 2] =
        (1 - sv) *
          (left * (data[p00 + 2] as number) +
            right * (data[p01 + 2] as number)) +
        sv *
          (left * (data[p10 + 2] as number) +
            right * (data[p11 + 2] as number));
    }
  }
  return { data: out, width, height };
}

/** The grid of the mat: a white line each inch from its corner, in mm. */
export const MAT_GRID = 25.4;
/** How far from where it belongs a line of the grid is looked for, in mm. */
const GRID_SEARCH = 1.5;
/** How far beside a line of the grid the mat itself is, in mm. */
const GRID_SIDE = 2;
/** How much brighter than the mat beside it a line of the grid is at least. */
const GRID_LINE = 20;
/** How much the mat on either side of a line differs at most, where nothing else lies. */
const GRID_EVEN = 12;
/** How close to the mat's colour a pixel is the mat, in steps of RGB. */
export const MAT_LIKE = 40;

/**
 * The grey of a pixel of an image, 0 beyond its far edges: the lines of the grid begin
 * an inch from the corner, so nothing is looked for before it.
 */
function greyAt(image: Rgba, x: number, y: number): number {
  if (x >= image.width || y >= image.height) {
    return 0;
  }
  const at = (y * image.width + x) * 4;
  return (
    ((image.data[at] as number) +
      (image.data[at + 1] as number) +
      (image.data[at + 2] as number)) /
    3
  );
}

/**
 * The colour of the bare mat on a scan made straight onto it, at `scale` pixels per
 * mm: the middle colour beside the lines of its grid, where they show, as material
 * covers them; null where the grid shows nowhere, as a sheet covers all of the mat.
 */
export function matColour(
  image: Rgba,
  scale: number = MAT_SCALE,
): readonly [number, number, number] | null {
  const counts = [0, 1, 2].map(() => new Uint32Array(256));
  let samples = 0;
  const search = Math.round(GRID_SEARCH * scale);
  const side = Math.round(GRID_SIDE * scale);
  const sample = (x: number, y: number) => {
    const at = (y * image.width + x) * 4;
    for (const channel of [0, 1, 2]) {
      const histogram = counts[channel] as Uint32Array;
      const value = image.data[at + channel] as number;
      histogram[value] = (histogram[value] as number) + 1;
    }
    samples += 1;
  };
  // Along each line of the grid, across it at each second pixel: the brightest pixel
  // near where it belongs is the line, if the mat beside it is even and darker.
  const across = (
    length: number,
    lines: number,
    at: (along: number, across: number) => [number, number],
  ) => {
    for (let line = 1; line * MAT_GRID < lines; line += 1) {
      const middle = Math.round(line * MAT_GRID * scale);
      for (let along = 0; along < length; along += 2) {
        let peak = middle;
        for (let offset = -search; offset <= search; offset += 1) {
          if (
            greyAt(image, ...at(along, middle + offset)) >
            greyAt(image, ...at(along, peak))
          ) {
            peak = middle + offset;
          }
        }
        const before = at(along, peak - side);
        const after = at(along, peak + side);
        const [left, right] = [
          greyAt(image, ...before),
          greyAt(image, ...after),
        ];
        if (
          right > 0 &&
          greyAt(image, ...at(along, peak)) - Math.max(left, right) >=
            GRID_LINE &&
          Math.abs(left - right) <= GRID_EVEN
        ) {
          sample(...before);
          sample(...after);
        }
      }
    }
  };
  const width = image.width / scale;
  const height = image.height / scale;
  across(image.height, width, (along, x) => [x, along]);
  across(image.width, height, (along, y) => [along, y]);
  // An inch of the grid at least, so that a stray edge doesn't count as the mat.
  if (samples < MAT_GRID * scale) {
    return null;
  }
  const middle = (histogram: Uint32Array) => {
    let value = 0;
    let seen = histogram[0] as number;
    while (seen * 2 < samples) {
      value += 1;
      seen += histogram[value] as number;
    }
    return value;
  };
  return [
    middle(counts[0] as Uint32Array),
    middle(counts[1] as Uint32Array),
    middle(counts[2] as Uint32Array),
  ];
}

/**
 * The scan with the bare mat left out: each pixel within MAT_LIKE of the mat's colour
 * clear, so that what is looked for on it finds only the material that lies on it.
 */
export function withoutMat(
  image: Rgba,
  colour: readonly [number, number, number],
  like: number = MAT_LIKE,
): Rgba {
  const data = new Uint8ClampedArray(image.data);
  const [red, green, blue] = colour;
  for (let at = 0; at < data.length; at += 4) {
    const distance =
      ((data[at] as number) - red) ** 2 +
      ((data[at + 1] as number) - green) ** 2 +
      ((data[at + 2] as number) - blue) ** 2;
    if (distance < like * like) {
      data[at + 3] = 0;
    }
  }
  return { data, width: image.width, height: image.height };
}

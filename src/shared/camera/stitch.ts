/**
 * The O1's scan of its board from the strips of its scanner, as xTool Studio stitches
 * them. The scanner is a line across the board that the head carries along it: each
 * strip's columns run across the board, its rows along the head's way, at a finer
 * resolution than its columns. The O1 keeps, in its calibration, a perspective matrix
 * from a strip, its rows brought to the resolution of its columns, to the board at 10
 * pixels per mm; the large board takes two strips, the second as far further down as
 * the calibration says. Each pixel of the board is read from the first strip that
 * reaches it, the nearest pixel, and from the nearest edge where none reaches it. On
 * the user's O1 this lay within half a step of grey of xTool Studio's stitched scan.
 * Studio then makes the scan brighter by a curve of its own, which the tone below
 * follows as it was measured on scans of both boards.
 */
import type { Rgba } from "./lens.ts";

/** The pixels per mm of xTool Studio's scan of a board, which its matrix maps to. */
export const BOARD_SCALE = 10;

/** How the strips of the scanner lie on the board, as the O1's calibration says. */
export interface StripGeometry {
  /** The perspective matrix from a strip to the board's pixels, row by row. */
  readonly perspective: readonly number[];
  /** How much finer the rows of a strip are than its columns: its dpi by the scanner's. */
  readonly stretch: number;
  /** How far each strip lies further down the board than the one before, in mm. */
  readonly step: number;
}

/** The inverse of a matrix of 3 × 3, row by row; null where it has none. */
export function inverse(matrix: readonly number[]): number[] | null {
  const [a, b, c, d, e, f, g, h, i] = matrix as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const A = e * i - f * h;
  const B = f * g - d * i;
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!(Number.isFinite(det) && Math.abs(det) > 1e-12)) {
    return null;
  }
  return [
    A / det,
    (c * h - b * i) / det,
    (b * f - c * e) / det,
    B / det,
    (a * i - c * g) / det,
    (c * d - a * f) / det,
    C / det,
    (b * g - a * h) / det,
    (a * e - b * d) / det,
  ];
}

/**
 * The board of `size` mm stitched from its strips, at `scale` pixels per mm: each
 * pixel from the first strip that reaches it, else from the nearest edge of the strip
 * nearest to it; null where the matrix has no inverse or no strip is given.
 */
export function stitchBoard(
  strips: readonly Rgba[],
  geometry: StripGeometry,
  size: { readonly width: number; readonly height: number },
  scale: number = BOARD_SCALE,
): Rgba | null {
  const inv = inverse(geometry.perspective);
  if (!inv || strips.length === 0) {
    return null;
  }
  const width = Math.round(size.width * scale);
  const height = Math.round(size.height * scale);
  const out = new Uint8ClampedArray(width * height * 4);
  const unit = BOARD_SCALE / scale;
  const shift = geometry.step * BOARD_SCALE;
  const k = geometry.stretch;
  const [a, b, c, d, e, f, g, h, i] = inv as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  // Where a pixel of the board lies in a strip, as its column and its row.
  const place = (strip: Rgba, bx: number, by: number): [number, number] => {
    const w = g * bx + h * by + i;
    const x = (a * bx + b * by + c) / w;
    const y = (d * bx + e * by + f) / w;
    return [Math.round(y), Math.round((strip.height / k - 1 - x) * k)];
  };
  for (let row = 0; row < height; row += 1) {
    const by = row * unit;
    for (let column = 0; column < width; column += 1) {
      const bx = column * unit;
      let from: Rgba | null = null;
      let at = 0;
      let nearest = Number.POSITIVE_INFINITY;
      for (let index = 0; index < strips.length; index += 1) {
        const strip = strips[index] as Rgba;
        const [col, r] = place(strip, bx, by - index * shift);
        const cc = Math.min(strip.width - 1, Math.max(0, col));
        const rr = Math.min(strip.height - 1, Math.max(0, r));
        const off = Math.abs(col - cc) + Math.abs(r - rr);
        if (off < nearest) {
          nearest = off;
          from = strip;
          at = (rr * strip.width + cc) * 4;
          if (off === 0) {
            break;
          }
        }
      }
      const to = (row * width + column) * 4;
      const data = (from as Rgba).data;
      out[to] = data[at] as number;
      out[to + 1] = data[at + 1] as number;
      out[to + 2] = data[at + 2] as number;
      out[to + 3] = 255;
    }
  }
  return { data: out, width, height };
}

/**
 * How xTool Studio makes a stitched scan brighter before it keeps it, as measured on
 * scans of both boards: a grey of the stitched scan and the grey it became, between
 * which the curve runs straight. It is near enough for the material to be found as
 * on Studio's own scan, not the same picture.
 */
export const STUDIO_TONE: readonly (readonly [number, number])[] = [
  [0, 0],
  [24, 83],
  [40, 99],
  [56, 131],
  [72, 155],
  [88, 175],
  [104, 190],
  [120, 202],
  [136, 211],
  [184, 217],
  [255, 240],
];

/** The table of a curve through points, for each grey from 0 to 255. */
export function toneTable(
  points: readonly (readonly [number, number])[],
): Uint8Array {
  const table = new Uint8Array(256);
  let segment = 0;
  for (let grey = 0; grey < 256; grey += 1) {
    while (
      segment < points.length - 2 &&
      grey > (points[segment + 1] as readonly [number, number])[0]
    ) {
      segment += 1;
    }
    const [x0, y0] = points[segment] as readonly [number, number];
    const [x1, y1] = points[segment + 1] as readonly [number, number];
    table[grey] = Math.round(y0 + ((grey - x0) * (y1 - y0)) / (x1 - x0));
  }
  return table;
}

/** The picture with its colours through the table of a curve, in place. */
export function toned(image: Rgba, table: Uint8Array): Rgba {
  const { data } = image;
  for (let at = 0; at < data.length; at += 4) {
    data[at] = table[data[at] as number] as number;
    data[at + 1] = table[data[at + 1] as number] as number;
    data[at + 2] = table[data[at + 2] as number] as number;
  }
  return image;
}

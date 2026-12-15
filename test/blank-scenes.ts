/**
 * Synthetic scans of the O1's board at 10 pixels per mm, for the tests of the exact
 * blank outlines: blanks of every class of material on the board's grey, each with an
 * outline known exactly, and what a scan does to them. The board is a flat grey with
 * thin light print and ticks, the scanner's stripes run along its rows, and its light
 * comes from one side, so that a thick or clear blank glows or darkens along its rim and
 * casts a shadow on the board beside it. Clear acrylic shows the board through it a
 * little lighter, a sharp step at its rim with a bright band inside on the side away
 * from the light and a dark band on the side towards it, and a shadow outside. Then
 * the optics blur the scan, the sensor adds noise and the file is a JPEG: each 8 × 8
 * block quantized in YCbCr, its colours at half the resolution. All made up here.
 */
import type { Rgba } from "../src/shared/camera/lens.ts";

export type Point = readonly [number, number];

/** A shape known exactly: its outline and its holes, as fine polylines in mm. */
export interface Shape {
  readonly outline: Point[];
  readonly holes: Point[][];
}

/** The classes of material that a scene may lay on the board. */
export type MaterialKind =
  | "wood"
  | "white-card"
  | "red-card"
  | "blue-card"
  | "black-card"
  | "grey-card"
  | "metal"
  | "mirror"
  | "frosted"
  | "clear"
  | "glass"
  | "film"
  | "leather"
  | "cork"
  | "slate"
  | "printed";

/** A blank on the board: its shape and its material. */
export interface Laid {
  readonly shape: Shape;
  readonly material: MaterialKind;
}

/** A scene: the board's size in mm, the blanks, and what the scan does. */
export interface Scene {
  readonly width: number;
  readonly height: number;
  readonly blanks: readonly Laid[];
  readonly seed?: number;
  /** The blur of the optics, as a spread in pixels. */
  readonly blur?: number;
  /** The noise of the sensor, as a spread in steps of grey. */
  readonly noise?: number;
  /** The quality of the JPEG, 0 for none. */
  readonly quality?: number;
  /** How strong the stripes of the scanner are, in steps of grey. */
  readonly stripes?: number;
  /** How many specks of dust lie on the board. */
  readonly dust?: number;
  /** The board's own print: ticks along two edges and short lines of text. */
  readonly print?: boolean;
}

/**
 * How far inside its outline each material's top face ends, in mm: glass and metal show
 * a narrow chamfer at their edge, which is no part of the face printed on.
 */
export const TOP_INSET: Readonly<Record<MaterialKind, number>> = {
  wood: 0,
  "white-card": 0,
  "red-card": 0,
  "blue-card": 0,
  "black-card": 0,
  "grey-card": 0,
  metal: 0.12,
  mirror: 0,
  frosted: 0,
  clear: 0,
  glass: 0.1,
  film: 0,
  leather: 0,
  cork: 0,
  slate: 0,
  printed: 0,
};

/** The scan's pixels per mm, as Studio keeps a scan of the O1's board. */
export const SCALE = 10;
/** The grey of the bare board, as the O1's scans show it. */
export const BOARD: readonly [number, number, number] = [84, 84, 84];

// ---------- shapes ----------

/** Points along an arc, from one angle to another in radians, y down, every 0.05 mm at most. */
function arcPoints(
  centre: Point,
  radius: number,
  from: number,
  to: number,
): Point[] {
  const steps = Math.max(2, Math.ceil((Math.abs(to - from) * radius) / 0.05));
  return Array.from({ length: steps }, (_, at): Point => {
    const angle = from + ((to - from) * at) / steps;
    return [
      centre[0] + radius * Math.cos(angle),
      centre[1] + radius * Math.sin(angle),
    ];
  });
}

/** Points along a straight line, every 0.5 mm at most, its end left out. */
function linePoints(from: Point, to: Point): Point[] {
  const steps = Math.max(
    1,
    Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.5),
  );
  return Array.from(
    { length: steps },
    (_, at): Point => [
      from[0] + ((to[0] - from[0]) * at) / steps,
      from[1] + ((to[1] - from[1]) * at) / steps,
    ],
  );
}

/** A rectangle with round corners, clockwise on the screen. */
export function roundedRect(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): Point[] {
  const r = Math.min(radius, width / 2, height / 2);
  const h = Math.PI / 2;
  if (r === 0) {
    return [
      ...linePoints([x, y], [x + width, y]),
      ...linePoints([x + width, y], [x + width, y + height]),
      ...linePoints([x + width, y + height], [x, y + height]),
      ...linePoints([x, y + height], [x, y]),
    ];
  }
  return [
    ...linePoints([x + r, y], [x + width - r, y]),
    ...arcPoints([x + width - r, y + r], r, -h, 0),
    ...linePoints([x + width, y + r], [x + width, y + height - r]),
    ...arcPoints([x + width - r, y + height - r], r, 0, h),
    ...linePoints([x + width - r, y + height], [x + r, y + height]),
    ...arcPoints([x + r, y + height - r], r, h, 2 * h),
    ...linePoints([x, y + height - r], [x, y + r]),
    ...arcPoints([x + r, y + r], r, 2 * h, 3 * h),
  ];
}

/** A circle, clockwise on the screen. */
export function circle(cx: number, cy: number, radius: number): Point[] {
  return arcPoints([cx, cy], radius, 0, 2 * Math.PI);
}

/**
 * The night light's arch: a body of a width with a half circle on top, standing on a
 * narrower foot, from its top left corner, clockwise.
 */
export function arch(
  x: number,
  y: number,
  width: number,
  height: number,
  foot: { readonly width: number; readonly height: number },
): Point[] {
  const r = width / 2;
  const bottom = y + height - foot.height;
  const inset = (width - foot.width) / 2;
  return [
    ...arcPoints([x + r, y + r], r, Math.PI, 2 * Math.PI),
    ...linePoints([x + width, y + r], [x + width, bottom]),
    ...linePoints([x + width, bottom], [x + width - inset, bottom]),
    ...linePoints([x + width - inset, bottom], [x + width - inset, y + height]),
    ...linePoints([x + width - inset, y + height], [x + inset, y + height]),
    ...linePoints([x + inset, y + height], [x + inset, bottom]),
    ...linePoints([x + inset, bottom], [x, bottom]),
    ...linePoints([x, bottom], [x, y + r]),
  ];
}

/** A free form: a blob whose radius about a middle waves by some harmonics, clockwise. */
export function blob(
  cx: number,
  cy: number,
  radius: number,
  waves: readonly (readonly [number, number, number])[],
): Point[] {
  const steps = Math.ceil((2 * Math.PI * radius * 1.5) / 0.05);
  return Array.from({ length: steps }, (_, at): Point => {
    const angle = (2 * Math.PI * at) / steps;
    let r = radius;
    for (const [k, amplitude, phase] of waves) {
      r += amplitude * Math.cos(k * angle + phase);
    }
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  });
}

/** A shape moved by an offset. */
export function moved(shape: Shape, dx: number, dy: number): Shape {
  const move = (loop: Point[]) => loop.map(([x, y]): Point => [x + dx, y + dy]);
  return { outline: move(shape.outline), holes: shape.holes.map(move) };
}

// ---------- noise ----------

/** A seeded generator of numbers from 0 to 1. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A normal number from a generator. */
function gauss(next: () => number): number {
  return (
    Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next())
  );
}

/** Smooth value noise from -1 to 1 at a point, its lattice a cell of `size` mm. */
function valueNoise(x: number, y: number, size: number, seed: number): number {
  const [gx, gy] = [x / size, y / size];
  const [x0, y0] = [Math.floor(gx), Math.floor(gy)];
  const [fx, fy] = [gx - x0, gy - y0];
  const hash = (i: number, j: number) => {
    let h =
      Math.imul(i, 374761393) ^
      Math.imul(j, 668265263) ^
      Math.imul(seed, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const top = hash(x0, y0) * (1 - sx) + hash(x0 + 1, y0) * sx;
  const bottom = hash(x0, y0 + 1) * (1 - sx) + hash(x0 + 1, y0 + 1) * sx;
  return top * (1 - sy) + bottom * sy;
}

// ---------- materials ----------

/** Where the scanner's light comes from, along the board: the right, a little from below. */
const LIGHT: Point = [0.99, 0.14];

/** What a material looks like at a point: inside at a depth, or its effect on the board outside. */
interface Look {
  /** The colour of the top face at a point in mm, the board's colour there given. */
  top(x: number, y: number, board: readonly number[]): [number, number, number];
  /** What the rim adds inside at a depth below 0 in mm, the side facing the light from -1 to 1. */
  rimInside?(depth: number, facing: number): number;
  /** What it adds to the board outside at a distance in mm, by its facing. */
  outside?(distance: number, facing: number): number;
  /** A band outside its top face, its side wall, how wide in mm by its facing, and its grey. */
  wall?: {
    width(facing: number): number;
    colour: readonly [number, number, number];
  };
  /** How soft its edge is, in mm. */
  readonly soft?: number;
}

/** The shadow that a blank casts beside it, away from the light, and a little light towards it. */
function shadow(strength: number, reach: number) {
  return (distance: number, facing: number) =>
    (-strength * Math.max(0, -facing) + 0.25 * strength * Math.max(0, facing)) *
    Math.exp(-distance / reach);
}

/** Grain of wood along a way, its waves `period` mm apart. */
function wood(seed: number): Look {
  return {
    top: (x, y) => {
      const along = x * 0.94 + y * 0.34;
      const wave = Math.sin(
        (2 * Math.PI * (x * 0.34 - y * 0.94)) / 2.6 +
          2.5 * valueNoise(along, 0, 9, seed),
      );
      const line = wave > 0.85 ? -30 : 0;
      const tone = 18 * wave + line + 6 * valueNoise(x, y, 0.4, seed + 1);
      return [196 + tone, 156 + tone * 0.9, 106 + tone * 0.7];
    },
    wall: {
      width: (facing) => 0.3 * Math.max(0, -facing),
      colour: [120, 84, 52],
    },
    outside: shadow(30, 0.7),
  };
}

/** A card of a colour, thin, with a faint shadow. */
function card(colour: readonly [number, number, number], seed: number): Look {
  return {
    top: (x, y) => {
      const grain = 3 * valueNoise(x, y, 0.3, seed);
      return [colour[0] + grain, colour[1] + grain, colour[2] + grain];
    },
    outside: shadow(12, 0.4),
  };
}

/** The looks of the classes of material, each from a seed. */
function lookOf(kind: MaterialKind, seed: number): Look {
  switch (kind) {
    case "wood":
      return wood(seed);
    case "white-card":
      return card([236, 234, 228], seed);
    case "red-card":
      return card([196, 46, 52], seed);
    case "blue-card":
      return card([38, 78, 168], seed);
    case "black-card":
      return card([30, 30, 32], seed);
    case "grey-card":
      // Close to the board's grey, a dark seam along its edge.
      return {
        top: (x, y) => {
          const grain = 1.5 * valueNoise(x, y, 0.3, seed);
          return [96 + grain, 95 + grain, 93 + grain];
        },
        outside: (distance, facing) =>
          (distance < 0.15 ? -16 : 0) + shadow(8, 0.5)(distance, facing),
      };
    case "metal":
      // Brushed: streaks along it, some of them as bright as the sensor goes.
      return {
        top: (x, y) => {
          const streak =
            valueNoise(x * 0.02, y, 0.35, seed) +
            0.4 * valueNoise(x, y, 3, seed + 3);
          const value = streak > 0.75 ? 255 : 178 + 45 * streak;
          return [value, value + 2, value + 5];
        },
        rimInside: (depth) => (depth > -0.12 ? -45 : 0),
        outside: shadow(22, 0.5),
      };
    case "mirror":
      // Mostly dark, where the light goes past the sensor, with bright blotches.
      return {
        top: (x, y) => {
          const blotch =
            valueNoise(x, y, 6, seed) + 0.3 * valueNoise(x, y, 1, seed + 5);
          const value = blotch > 0.55 ? 252 : 24 + 10 * blotch;
          return [value, value, value + 2];
        },
        outside: shadow(25, 0.5),
      };
    case "frosted":
      return {
        top: (x, y) => {
          const grain = 1.5 * valueNoise(x, y, 0.5, seed);
          return [210 + grain, 212 + grain, 215 + grain];
        },
        soft: 0.12,
        rimInside: (depth) => (depth > -0.2 ? 18 : 0),
        outside: shadow(14, 0.6),
      };
    case "clear":
      // The board through it, a little lighter; a bright band inside away from the
      // light, a dark one towards it, a shadow outside away from it.
      return {
        top: (_x, _y, board) => [
          (board[0] as number) + 10,
          (board[1] as number) + 10,
          (board[2] as number) + 10,
        ],
        rimInside: (depth, facing) =>
          (facing <= 0 ? 30 : 30 - 70 * facing) * Math.exp(depth / 0.8),
        outside: (distance, facing) =>
          (-38 * Math.max(0, -facing) -
            8 * (1 - Math.abs(facing)) +
            8 * Math.max(0, facing)) *
          Math.exp(-distance / 1),
      };
    case "glass":
      // Thicker and greenish, its ground edge a thin bright and a thin dark line.
      return {
        top: (_x, _y, board) => [
          (board[0] as number) + 6,
          (board[1] as number) + 11,
          (board[2] as number) + 7,
        ],
        rimInside: (depth, facing) =>
          (depth > -0.1 ? -30 : depth > -0.22 ? 40 : 0) +
          12 * (facing <= 0 ? 1 : 1 - 2 * facing) * Math.exp(depth / 0.6),
        outside: shadow(20, 0.8),
      };
    case "film":
      // Clear acrylic under a blue protective film with bubbles under it.
      return {
        top: (x, y, board) => {
          const bubble = valueNoise(x, y, 2.2, seed);
          const lift = bubble > 0.72 ? 24 : bubble > 0.66 ? -18 : 0;
          return [
            (board[0] as number) * 0.8 + lift,
            (board[1] as number) * 0.92 + 6 + lift,
            (board[2] as number) * 1.05 + 30 + lift,
          ];
        },
        rimInside: (depth, facing) =>
          (facing <= 0 ? 22 : 22 - 50 * facing) * Math.exp(depth / 0.7),
        outside: shadow(30, 0.9),
      };
    case "leather":
      return {
        top: (x, y) => {
          const pore = valueNoise(x, y, 0.25, seed) > 0.6 ? -28 : 0;
          const wrinkle = 12 * valueNoise(x, y, 2.5, seed + 2);
          return [
            122 + pore + wrinkle,
            74 + pore + wrinkle * 0.7,
            46 + pore + wrinkle * 0.5,
          ];
        },
        wall: {
          width: (facing) => 0.25 * Math.max(0, -facing),
          colour: [80, 50, 34],
        },
        outside: shadow(28, 0.7),
      };
    case "cork":
      return {
        top: (x, y) => {
          const granule = 26 * valueNoise(x, y, 0.45, seed);
          const speck = valueNoise(x, y, 0.2, seed + 4) > 0.7 ? -45 : 0;
          return [
            190 + granule + speck,
            148 + granule + speck,
            102 + granule * 0.8 + speck,
          ];
        },
        wall: {
          width: (facing) => 0.3 * Math.max(0, -facing),
          colour: [140, 100, 64],
        },
        outside: shadow(26, 0.7),
      };
    case "slate":
      return {
        top: (x, y) => {
          const rough =
            7 * valueNoise(x, y, 0.25, seed) +
            9 * valueNoise(x, y, 4, seed + 1);
          return [60 + rough, 62 + rough, 66 + rough];
        },
        outside: shadow(20, 0.6),
      };
    case "printed":
      // White card with print on it, some of it out to the edge.
      return {
        top: (x, y) => {
          const ring =
            Math.abs(Math.hypot((x % 30) - 15, (y % 30) - 15) - 8) < 1.2;
          const band = Math.floor(y / 6) % 4 === 0;
          if (ring) {
            return [24, 22, 26];
          }
          if (band) {
            return [222, 60, 40];
          }
          return [236, 234, 228];
        },
        outside: shadow(12, 0.4),
      };
  }
}

// ---------- the scan ----------

/** A segment of an outline, outward to its left as it runs clockwise, y down. */
interface Segment {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** The segments of a shape's loops, in a grid of cells of 1 mm, as far as `reach` from each. */
function segmentGrid(shape: Shape, reach: number) {
  const segments: Segment[] = [];
  for (const loop of [shape.outline, ...shape.holes]) {
    loop.forEach(([x0, y0], at) => {
      const [x1, y1] = loop[(at + 1) % loop.length] as Point;
      segments.push({ x0, y0, x1, y1 });
    });
  }
  // Each segment as five numbers, its start, its run across and down, and the square of
  // its length, as `nearest` reads them in its loop.
  const flat = new Float64Array(segments.length * 5);
  segments.forEach(({ x0, y0, x1, y1 }, index) => {
    const [dx, dy] = [x1 - x0, y1 - y0];
    flat.set([x0, y0, dx, dy, dx * dx + dy * dy], index * 5);
  });
  const cells = new Map<number, number[]>();
  segments.forEach((segment, index) => {
    const [left, right] = [
      Math.floor(Math.min(segment.x0, segment.x1) - reach),
      Math.floor(Math.max(segment.x0, segment.x1) + reach),
    ];
    const [top, bottom] = [
      Math.floor(Math.min(segment.y0, segment.y1) - reach),
      Math.floor(Math.max(segment.y0, segment.y1) + reach),
    ];
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        const key = y * 100000 + x;
        const list = cells.get(key);
        if (list) {
          list.push(index);
        } else {
          cells.set(key, [index]);
        }
      }
    }
  });
  // The segments that can be nearest to a point of a block, by the block, for each size
  // of BLOCKS, as `nearest` keeps them.
  const blocks = BLOCKS.map(() => new Map<number, Int32Array>());
  return { segments, flat, cells, blocks };
}

/**
 * The sides of the blocks in mm, each half the one before, the first half a cell: the
 * points of a block share the segments that can be nearest to them.
 */
const BLOCKS = [0.5, 0.25];

/**
 * The nearest of some segments to a point: its distance and the point on it, the first
 * of two as near. Written out without calls, as it runs for each pixel round a blank and
 * each segment near it.
 */
function nearestOf(
  flat: Float64Array,
  list: ArrayLike<number>,
  x: number,
  y: number,
): { distance: number; px: number; py: number } {
  let [distance, px, py] = [Number.POSITIVE_INFINITY, 0, 0];
  for (let each = 0; each < list.length; each += 1) {
    const from = (list[each] as number) * 5;
    const [x0, y0, dx, dy, length] = [
      flat[from] as number,
      flat[from + 1] as number,
      flat[from + 2] as number,
      flat[from + 3] as number,
      flat[from + 4] as number,
    ];
    const share =
      length === 0
        ? 0
        : Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / length));
    const [nx, ny] = [x0 + share * dx, y0 + share * dy];
    const away = Math.hypot(x - nx, y - ny);
    if (away < distance) {
      [distance, px, py] = [away, nx, ny];
    }
  }
  return { distance, px, py };
}

/**
 * The segments of a list that can be nearest to some point of a block: none farther
 * from the block's middle than the nearest one is, and the block's diagonal, as no point
 * of the block lies nearer to those than to that one. The order of the list stays, so
 * that of two as near the first is still taken.
 */
function blockList(
  grid: ReturnType<typeof segmentGrid>,
  list: ArrayLike<number>,
  level: number,
  x: number,
  y: number,
): Int32Array {
  const size = BLOCKS[level] as number;
  const [column, row] = [Math.floor(x / size), Math.floor(y / size)];
  const blocks = grid.blocks[level] as Map<number, Int32Array>;
  const key = row * 1_000_000 + column;
  const known = blocks.get(key);
  if (known) {
    return known;
  }
  const [cx, cy] = [(column + 0.5) * size, (row + 0.5) * size];
  const { flat } = grid;
  const distances = new Float64Array(list.length);
  let least = Number.POSITIVE_INFINITY;
  for (let each = 0; each < list.length; each += 1) {
    const from = (list[each] as number) * 5;
    const [x0, y0, dx, dy, length] = [
      flat[from] as number,
      flat[from + 1] as number,
      flat[from + 2] as number,
      flat[from + 3] as number,
      flat[from + 4] as number,
    ];
    const share =
      length === 0
        ? 0
        : Math.max(0, Math.min(1, ((cx - x0) * dx + (cy - y0) * dy) / length));
    const away = Math.hypot(cx - x0 - share * dx, cy - y0 - share * dy);
    distances[each] = away;
    least = Math.min(least, away);
  }
  // A little more than the bound, against the rounding of the distances.
  const limit = least + size * Math.SQRT2 + 1e-9;
  const kept: number[] = [];
  for (let each = 0; each < list.length; each += 1) {
    if ((distances[each] as number) <= limit) {
      kept.push(list[each] as number);
    }
  }
  const made = Int32Array.from(kept);
  blocks.set(key, made);
  return made;
}

/** The nearest segment to a point, its distance, and the point on it. */
function nearest(
  grid: ReturnType<typeof segmentGrid>,
  x: number,
  y: number,
): { distance: number; px: number; py: number } | null {
  const list = grid.cells.get(Math.floor(y) * 100000 + Math.floor(x));
  if (!list) {
    return null;
  }
  // Only the segments that can be nearest to a point of its block, block by block.
  let kept: ArrayLike<number> = list;
  for (let level = 0; level < BLOCKS.length; level += 1) {
    kept = blockList(grid, kept, level, x, y);
  }
  return nearestOf(grid.flat, kept, x, y);
}

/** Which pixels of a row lie inside a shape, by the even and odd crossings of its loops. */
function insideRow(shape: Shape, y: number, width: number): Uint8Array {
  const crossings: number[] = [];
  for (const loop of [shape.outline, ...shape.holes]) {
    loop.forEach(([x0, y0], at) => {
      const [x1, y1] = loop[(at + 1) % loop.length] as Point;
      if (y0 <= y !== y1 <= y) {
        crossings.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
      }
    });
  }
  crossings.sort((one, two) => one - two);
  const row = new Uint8Array(width);
  for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
    const from = Math.max(
      0,
      Math.ceil((crossings[pair] as number) * SCALE - 0.5),
    );
    const to = Math.min(
      width - 1,
      Math.floor((crossings[pair + 1] as number) * SCALE - 0.5),
    );
    for (let x = from; x <= to; x += 1) {
      row[x] = 1;
    }
  }
  return row;
}

/**
 * The sum of the weights times the values from an index on, added in order as a loop
 * adds them; written out for the seven of the blur of a scan, which runs for each of
 * its pixels, as a loop costs more there where the tests count every step of it.
 */
function weighed(
  weights: Float64Array,
  values: Float64Array,
  from: number,
): number {
  let sum = 0;
  if (weights.length === 7) {
    sum += (weights[0] as number) * (values[from] as number);
    sum += (weights[1] as number) * (values[from + 1] as number);
    sum += (weights[2] as number) * (values[from + 2] as number);
    sum += (weights[3] as number) * (values[from + 3] as number);
    sum += (weights[4] as number) * (values[from + 4] as number);
    sum += (weights[5] as number) * (values[from + 5] as number);
    sum += (weights[6] as number) * (values[from + 6] as number);
    return sum;
  }
  for (let at = 0; at < weights.length; at += 1) {
    sum += (weights[at] as number) * (values[from + at] as number);
  }
  return sum;
}

/** A plane blurred by a Gaussian of a spread in pixels, along rows then columns. */
function blurred(
  plane: Float32Array,
  width: number,
  height: number,
  spread: number,
): Float32Array {
  if (spread <= 0) {
    return plane;
  }
  const reach = Math.ceil(3 * spread);
  const weights = Array.from({ length: 2 * reach + 1 }, (_, at) =>
    Math.exp(-((at - reach) ** 2) / (2 * spread * spread)),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  // Each row, then each column, copied with its edge pixels repeated beyond it, so that
  // the sums take the same values in the same order, the same to the bit as clamped.
  const kernel = Float64Array.from(weights);
  const pass = (
    from: Float32Array,
    lines: number,
    length: number,
    step: number,
    stride: number,
  ): Float32Array => {
    const to = new Float32Array(from.length);
    const padded = new Float64Array(length + 2 * reach);
    for (let line = 0; line < lines; line += 1) {
      const start = line * stride;
      for (let at = 0; at < padded.length; at += 1) {
        const along = Math.min(length - 1, Math.max(0, at - reach));
        padded[at] = from[start + along * step] as number;
      }
      for (let at = 0; at < length; at += 1) {
        to[start + at * step] = weighed(kernel, padded, at) / total;
      }
    }
    return to;
  };
  const across = pass(plane, height, width, 1, width);
  return pass(across, width, height, width, 1);
}

/** The standard tables of JPEG, luminance and chrominance. */
const LUMA = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16,
  24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109,
  103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101,
  72, 92, 95, 98, 112, 100, 103, 99,
];
const CHROMA = [
  17,
  18,
  24,
  47,
  99,
  99,
  99,
  99,
  18,
  21,
  26,
  66,
  99,
  99,
  99,
  99,
  24,
  26,
  56,
  99,
  99,
  99,
  99,
  99,
  47,
  66,
  99,
  99,
  99,
  99,
  99,
  99,
  ...Array.from({ length: 32 }, () => 99),
];

/**
 * The sum of eight products of two arrays, each from an index in steps of its own, added
 * in order as a loop adds them, written out so that the many blocks of a scan go fast.
 */
function dot8(
  one: Float64Array,
  from: number,
  step: number,
  two: Float64Array,
  start: number,
  stride: number,
): number {
  let sum = 0;
  sum += (one[from] as number) * (two[start] as number);
  sum += (one[from + step] as number) * (two[start + stride] as number);
  sum += (one[from + 2 * step] as number) * (two[start + 2 * stride] as number);
  sum += (one[from + 3 * step] as number) * (two[start + 3 * stride] as number);
  sum += (one[from + 4 * step] as number) * (two[start + 4 * stride] as number);
  sum += (one[from + 5 * step] as number) * (two[start + 5 * stride] as number);
  sum += (one[from + 6 * step] as number) * (two[start + 6 * stride] as number);
  sum += (one[from + 7 * step] as number) * (two[start + 7 * stride] as number);
  return sum;
}

/** A plane's 8 × 8 blocks quantized as JPEG does at a quality, in place. */
function quantized(
  plane: Float32Array,
  width: number,
  height: number,
  table: readonly number[],
  quality: number,
) {
  const factor = quality < 50 ? 5000 / quality : 200 - 2 * quality;
  const steps = table.map((value) =>
    Math.max(1, Math.floor((value * factor + 50) / 100)),
  );
  const cos = Float64Array.from({ length: 64 }, (_, at) => {
    const [k, n] = [Math.floor(at / 8), at % 8];
    return (
      (k === 0 ? Math.SQRT1_2 : 1) *
      0.5 *
      Math.cos(((2 * n + 1) * k * Math.PI) / 16)
    );
  });
  const block = new Float64Array(64);
  const temp = new Float64Array(64);
  for (let by = 0; by < height; by += 8) {
    for (let bx = 0; bx < width; bx += 8) {
      for (let y = 0; y < 8; y += 1) {
        for (let x = 0; x < 8; x += 1) {
          const [px, py] = [
            Math.min(width - 1, bx + x),
            Math.min(height - 1, by + y),
          ];
          block[y * 8 + x] = (plane[py * width + px] as number) - 128;
        }
      }
      // Forward: rows, then columns.
      for (let y = 0; y < 8; y += 1) {
        for (let k = 0; k < 8; k += 1) {
          temp[y * 8 + k] = dot8(cos, k * 8, 1, block, y * 8, 1);
        }
      }
      for (let x = 0; x < 8; x += 1) {
        for (let k = 0; k < 8; k += 1) {
          const sum = dot8(cos, k * 8, 1, temp, x, 8);
          const step = steps[k * 8 + x] as number;
          block[k * 8 + x] = Math.round(sum / step) * step;
        }
      }
      // Back: columns, then rows.
      for (let x = 0; x < 8; x += 1) {
        for (let n = 0; n < 8; n += 1) {
          temp[n * 8 + x] = dot8(cos, n, 8, block, x, 8);
        }
      }
      for (let y = 0; y < 8; y += 1) {
        for (let n = 0; n < 8; n += 1) {
          const sum = dot8(cos, n, 8, temp, y * 8, 1);
          const [px, py] = [bx + n, by + y];
          if (px < width && py < height) {
            plane[py * width + px] = sum + 128;
          }
        }
      }
    }
  }
}

/** An image as a JPEG at a quality would give it back: YCbCr, colours at half the resolution. */
function jpegged(
  planes: Float32Array[],
  width: number,
  height: number,
  quality: number,
) {
  const [red, green, blue] = planes as [
    Float32Array,
    Float32Array,
    Float32Array,
  ];
  const count = width * height;
  const luma = new Float32Array(count);
  const [halfW, halfH] = [Math.ceil(width / 2), Math.ceil(height / 2)];
  const cb = new Float32Array(halfW * halfH);
  const cr = new Float32Array(halfW * halfH);
  const counts = new Float32Array(halfW * halfH);
  for (let at = 0; at < count; at += 1) {
    const [r, g, b] = [
      red[at] as number,
      green[at] as number,
      blue[at] as number,
    ];
    luma[at] = 0.299 * r + 0.587 * g + 0.114 * b;
    const half =
      Math.floor(Math.floor(at / width) / 2) * halfW +
      Math.floor((at % width) / 2);
    cb[half] =
      (cb[half] as number) + (-0.168736 * r - 0.331264 * g + 0.5 * b + 128);
    cr[half] =
      (cr[half] as number) + (0.5 * r - 0.418688 * g - 0.081312 * b + 128);
    counts[half] = (counts[half] as number) + 1;
  }
  for (let at = 0; at < cb.length; at += 1) {
    cb[at] = (cb[at] as number) / (counts[at] as number);
    cr[at] = (cr[at] as number) / (counts[at] as number);
  }
  quantized(luma, width, height, LUMA, quality);
  quantized(cb, halfW, halfH, CHROMA, quality);
  quantized(cr, halfW, halfH, CHROMA, quality);
  // Back to full resolution as decoders do, between the samples, each at the middle of its 2 × 2.
  const upsampled = (plane: Float32Array, x: number, y: number) => {
    const [u, v] = [
      Math.max(0, Math.min(halfW - 1, (x - 0.5) / 2)),
      Math.max(0, Math.min(halfH - 1, (y - 0.5) / 2)),
    ];
    const [u0, v0] = [Math.floor(u), Math.floor(v)];
    const [u1, v1] = [Math.min(halfW - 1, u0 + 1), Math.min(halfH - 1, v0 + 1)];
    const [fu, fv] = [u - u0, v - v0];
    return (
      ((plane[v0 * halfW + u0] as number) * (1 - fu) +
        (plane[v0 * halfW + u1] as number) * fu) *
        (1 - fv) +
      ((plane[v1 * halfW + u0] as number) * (1 - fu) +
        (plane[v1 * halfW + u1] as number) * fu) *
        fv
    );
  };
  for (let at = 0; at < count; at += 1) {
    const [x, row] = [at % width, Math.floor(at / width)];
    const [y, b, r] = [
      luma[at] as number,
      upsampled(cb, x, row) - 128,
      upsampled(cr, x, row) - 128,
    ];
    red[at] = y + 1.402 * r;
    green[at] = y - 0.344136 * b - 0.714136 * r;
    blue[at] = y + 1.772 * b;
  }
}

/** How far a rim's effects reach on either side, in mm. */
const REACH = 4;

/** The scans made so far in this process, by their scene, as each takes a while to make. */
const scans = new Map<string, Rgba>();

/**
 * A synthetic scan of a scene, at SCALE pixels per mm: a copy of the one made before for
 * the same scene, as a scene always makes the same scan.
 */
export function renderScene(scene: Scene): Rgba {
  const key = JSON.stringify(scene);
  let made = scans.get(key);
  if (!made) {
    made = drawScene(scene);
    scans.set(key, made);
  }
  return { ...made, data: made.data.slice() };
}

/** A synthetic scan of a scene, at SCALE pixels per mm, as renderScene gives it. */
function drawScene(scene: Scene): Rgba {
  const width = Math.round(scene.width * SCALE);
  const height = Math.round(scene.height * SCALE);
  const count = width * height;
  const next = random(scene.seed ?? 1);
  const planes: Float32Array[] = [0, 1, 2].map(() => new Float32Array(count));
  // The board, a flat grey with a faint texture and, where asked, its own light print.
  const boardAt = (x: number, y: number): [number, number, number] => {
    const grain = 1.2 * valueNoise(x, y, 0.6, 7);
    return [BOARD[0] + grain, BOARD[1] + grain, BOARD[2] + grain];
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const colour = boardAt((x + 0.5) / SCALE, (y + 0.5) / SCALE);
      for (let channel = 0; channel < 3; channel += 1) {
        (planes[channel] as Float32Array)[y * width + x] = colour[
          channel
        ] as number;
      }
    }
  }
  if (scene.print !== false) {
    const light = (x0: number, y0: number, x1: number, y1: number) => {
      for (
        let y = Math.max(0, Math.round(y0 * SCALE));
        y < Math.min(height, Math.round(y1 * SCALE));
        y += 1
      ) {
        for (
          let x = Math.max(0, Math.round(x0 * SCALE));
          x < Math.min(width, Math.round(x1 * SCALE));
          x += 1
        ) {
          for (const plane of planes) {
            plane[y * width + x] = (plane[y * width + x] as number) + 26;
          }
        }
      }
    };
    // Ticks every 10 mm along the left and the bottom edges, and two lines of "text".
    for (let at = 10; at < scene.height; at += 10) {
      light(0.6, at, 2.6, at + 0.3);
    }
    for (let at = 10; at < scene.width; at += 10) {
      light(at, scene.height - 2.6, at + 0.3, scene.height - 0.6);
    }
    for (let letter = 0; letter < 9; letter += 1) {
      const x = 6 + letter * 3.2;
      light(x, 5, x + 0.5, 9);
      light(x, 5, x + 2.2, 5.5);
      light(x + 1.7, 5, x + 2.2, 9);
    }
  }
  // The blanks: each pixel inside one takes its top face, the rims and shadows round it.
  const owner = new Int32Array(count).fill(-1);
  const depth = new Float32Array(count).fill(Number.POSITIVE_INFINITY);
  scene.blanks.forEach((laid, index) => {
    for (let y = 0; y < height; y += 1) {
      const row = insideRow(laid.shape, (y + 0.5) / SCALE, width);
      for (let x = 0; x < width; x += 1) {
        if (row[x]) {
          owner[y * width + x] = index;
        }
      }
    }
  });
  scene.blanks.forEach((laid, index) => {
    const look = lookOf(laid.material, (scene.seed ?? 1) * 31 + index);
    const grid = segmentGrid(laid.shape, REACH + 0.5);
    const xs = laid.shape.outline.map(([x]) => x);
    const ys = laid.shape.outline.map(([, y]) => y);
    const [left, right] = [
      Math.max(0, Math.floor((Math.min(...xs) - REACH) * SCALE)),
      Math.min(width - 1, Math.ceil((Math.max(...xs) + REACH) * SCALE)),
    ];
    const [top, bottom] = [
      Math.max(0, Math.floor((Math.min(...ys) - REACH) * SCALE)),
      Math.min(height - 1, Math.ceil((Math.max(...ys) + REACH) * SCALE)),
    ];
    for (let py = top; py <= bottom; py += 1) {
      for (let px = left; px <= right; px += 1) {
        const at = py * width + px;
        const [x, y] = [(px + 0.5) / SCALE, (py + 0.5) / SCALE];
        const mine = owner[at] === index;
        if (!mine && (owner[at] as number) >= 0) {
          continue;
        }
        const near = nearest(grid, x, y);
        const distance = near ? near.distance : Number.POSITIVE_INFINITY;
        if (!mine && distance > REACH) {
          continue;
        }
        // Outward from the shape, at the nearest point of its rim.
        const outward: Point = near
          ? distance > 1e-9
            ? [
                ((x - near.px) / distance) * (mine ? -1 : 1),
                ((y - near.py) / distance) * (mine ? -1 : 1),
              ]
            : [0, 0]
          : [0, 0];
        const facing = outward[0] * LIGHT[0] + outward[1] * LIGHT[1];
        const board = [0, 1, 2].map(
          (channel) => (planes[channel] as Float32Array)[at] as number,
        );
        const signed = mine ? -distance : distance;
        let colour: number[];
        if (mine) {
          const add = look.rimInside ? look.rimInside(signed, facing) : 0;
          colour = look.top(x, y, board).map((value) => value + add);
        } else {
          const wall = look.wall ? look.wall.width(facing) : 0;
          if (distance < wall) {
            colour = [...(look.wall as NonNullable<Look["wall"]>).colour];
          } else {
            const add = look.outside
              ? look.outside(distance - wall, facing)
              : 0;
            colour = board.map((value) => value + add);
          }
        }
        // The pixel straddles the rim: its share inside, a pixel wide or the soft edge.
        const soft = (look.soft ?? 0) + 0.5 / SCALE;
        if (Math.abs(signed) < soft && Number.isFinite(distance)) {
          const share = Math.max(0, Math.min(1, 0.5 - signed / (2 * soft)));
          const inside = mine
            ? colour
            : look
                .top(x, y, board)
                .map(
                  (value) => value + (look.rimInside?.(-0.001, facing) ?? 0),
                );
          const outside = mine
            ? board.map(
                (value) =>
                  value +
                  (look.outside
                    ? look.outside(look.wall?.width(facing) ?? 0, facing)
                    : 0),
              )
            : colour;
          colour = inside.map(
            (value, channel) =>
              share * value + (1 - share) * (outside[channel] as number),
          );
        }
        if (mine || distance < REACH) {
          depth[at] = Math.min(depth[at] as number, signed);
          for (let channel = 0; channel < 3; channel += 1) {
            (planes[channel] as Float32Array)[at] = colour[channel] as number;
          }
        }
      }
    }
  });
  // The optics, the stripes of the scanner, the sensor, dust, and the JPEG.
  const blur = scene.blur ?? 0.7;
  for (let channel = 0; channel < 3; channel += 1) {
    planes[channel] = blurred(
      planes[channel] as Float32Array,
      width,
      height,
      blur,
    );
  }
  const stripes = scene.stripes ?? 1.5;
  const rowOffsets = Array.from({ length: height }, () =>
    next() < 0.06
      ? stripes * 3 * (next() - 0.5) * 2
      : stripes * gauss(next) * 0.5,
  );
  const noise = scene.noise ?? 2;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      const grain = noise * gauss(next);
      for (let channel = 0; channel < 3; channel += 1) {
        const plane = planes[channel] as Float32Array;
        plane[at] =
          (plane[at] as number) * (1 + (rowOffsets[y] as number) / 200) +
          (rowOffsets[y] as number) +
          grain;
      }
    }
  }
  for (let speck = 0; speck < (scene.dust ?? 20); speck += 1) {
    const [cx, cy, size, bright] = [
      next() * width,
      next() * height,
      1 + next() * 2,
      next() < 0.5,
    ];
    for (let y = Math.floor(cy - size); y <= cy + size; y += 1) {
      for (let x = Math.floor(cx - size); x <= cx + size; x += 1) {
        if (
          x >= 0 &&
          y >= 0 &&
          x < width &&
          y < height &&
          Math.hypot(x - cx, y - cy) <= size
        ) {
          for (const plane of planes) {
            plane[y * width + x] = bright ? 200 : 30;
          }
        }
      }
    }
  }
  if ((scene.quality ?? 85) > 0) {
    jpegged(planes, width, height, scene.quality ?? 85);
  }
  const data = new Uint8ClampedArray(count * 4);
  for (let at = 0; at < count; at += 1) {
    data[at * 4] = (planes[0] as Float32Array)[at] as number;
    data[at * 4 + 1] = (planes[1] as Float32Array)[at] as number;
    data[at * 4 + 2] = (planes[2] as Float32Array)[at] as number;
    data[at * 4 + 3] = 255;
  }
  return { data, width, height };
}

/**
 * How far a found outline lies from the true one, in mm, both ways: each true point's
 * distance to the nearest found loop and each found point's to the nearest true loop,
 * as the root of their mean square and the largest.
 */
export function outlineError(
  truth: readonly (readonly Point[])[],
  found: readonly (readonly Point[])[],
  inset = 0,
): { rms: number; max: number } {
  const dense = (loop: readonly Point[]) => {
    const points: Point[] = [];
    loop.forEach((point, at) => {
      const after = loop[(at + 1) % loop.length] as Point;
      const steps = Math.max(
        1,
        Math.ceil(Math.hypot(after[0] - point[0], after[1] - point[1]) / 0.05),
      );
      for (let step = 0; step < steps; step += 1) {
        points.push([
          point[0] + ((after[0] - point[0]) * step) / steps,
          point[1] + ((after[1] - point[1]) * step) / steps,
        ]);
      }
    });
    return points;
  };
  const gridOf = (loops: readonly (readonly Point[])[]) =>
    segmentGrid(
      {
        outline: [...(loops[0] ?? [])],
        holes: loops.slice(1).map((loop) => [...loop]),
      },
      3,
    );
  let [sum, count, max] = [0, 0, 0];
  const measure = (
    from: readonly (readonly Point[])[],
    to: readonly (readonly Point[])[],
  ) => {
    const grid = gridOf(to);
    for (const loop of from) {
      for (const [x, y] of dense(loop)) {
        const near = nearest(grid, x, y);
        const distance = near ? Math.abs(near.distance - inset) : 3;
        sum += distance * distance;
        count += 1;
        max = Math.max(max, distance);
      }
    }
  };
  measure(truth, found);
  measure(found, truth);
  return { rms: Math.sqrt(sum / count), max };
}

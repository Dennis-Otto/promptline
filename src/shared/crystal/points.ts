/**
 * The points inside a crystal, made of the columns of its objects: on the front and
 * the back of each span, along the walls where a neighbour leaves a span open, and,
 * for a filled solid, all through it, each on a lattice of the pitch side by side and
 * of the layer in depth, shifted a little at random so that no two stand in a straight
 * row, which would crack the glass, and so that no pattern shows. A cell of the lattice
 * takes one point at most, of whichever object comes first, so that objects that touch
 * or overlap never crowd the glass. The front of a picture keeps its points by the
 * dither of its tone, the rest at random by it. A point closer to a face of the block
 * than its margin is left out and counted. The points come deepest first, as a laser
 * that shines in through the front makes them, so that it never fires through a crack.
 */
import type { Point } from "../document/region.ts";
import type { Block, Columns, Piece } from "./columns.ts";
import { distanceInside, filled, gridOver } from "./raster.ts";

/** The most points that a crystal takes: more would make a PLY too large for xTool Studio. */
export const MOST_POINTS = 6_000_000;

/** The points of a crystal, and what was left out. */
export interface CrystalPoints {
  /** x, y and z of each point, in mm from the left, the top and the front face of the block. */
  readonly points: Float32Array;
  readonly count: number;
  /**
   * Points left out as closer to a face than the margin, at most: a cell of a corner
   * counts for each of its open sides, and one of objects that overlap for each.
   */
  readonly outside: number;
  /** Whether more points would have come than MOST_POINTS, which were left out. */
  readonly full: boolean;
  /** The points of each object, by its id, and how many of it were left out. */
  readonly pieces: readonly {
    readonly id: string;
    readonly name: string;
    readonly count: number;
    readonly outside: number;
  }[];
}

/** A number from 0 to 1 of four whole numbers, always the same for the same. */
export function hash(a: number, b: number, c: number, seed: number): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
  h = Math.imul(h ^ Math.imul(c | 0, 0x9e3779b1) ^ seed, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The outline of a heart that fills a box, as the front of a beveled heart of crystal. */
export function heartOutline(width: number, height: number): Point[] {
  const steps = 240;
  const raw: Point[] = [];
  for (let at = 0; at < steps; at += 1) {
    const t = (at / steps) * 2 * Math.PI;
    raw.push([
      16 * Math.sin(t) ** 3,
      -(
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t)
      ),
    ]);
  }
  const xs = raw.map(([x]) => x);
  const ys = raw.map(([, y]) => y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  return raw.map(([x, y]) => [
    ((x - left) / (right - left)) * width,
    ((y - top) / (bottom - top)) * height,
  ]);
}

/** How much farther the chamfer of 3 and 4 counts than the straight distance, at most. */
const CHAMFER_MOST = Math.sqrt(10 / 9);

/**
 * Whether each cell of the front of the block lies wholly inside the margin from its
 * sides, of a cuboid or of the outline of a heart: so that a point shifted anywhere in
 * its cell, or of a cloud, never comes closer to a side than the margin.
 */
function safeFront(block: Block): {
  readonly columns: number;
  readonly rows: number;
  readonly safe: Uint8Array;
} {
  const grid = gridOver(
    { x: 0, y: 0, width: block.width, height: block.height },
    block.pitch,
  );
  const cells = grid.columns * grid.rows;
  const safe = new Uint8Array(cells);
  if (block.shape === "heart") {
    const inside = distanceInside(
      grid,
      filled(grid, [heartOutline(block.width, block.height)]),
    );
    for (let cell = 0; cell < cells; cell += 1) {
      // The distance runs from the middle of the cell to that of the nearest cell
      // outside: the outline lies half a cell nearer, and a point anywhere in its cell
      // half a cell more. The chamfer counts up to 5.4 % too far, across.
      safe[cell] =
        ((inside[cell] as number) / CHAMFER_MOST - 1) * block.pitch >=
        block.margin
          ? 1
          : 0;
    }
  } else {
    // The tolerance of a millionth of a mm keeps a cell whose edge lies on the margin.
    const near = 1e-6;
    for (let row = 0; row < grid.rows; row += 1) {
      const rowSafe =
        row * block.pitch >= block.margin - near &&
        (row + 1) * block.pitch <= block.height - block.margin + near;
      for (let column = 0; column < grid.columns; column += 1) {
        safe[row * grid.columns + column] =
          rowSafe &&
          column * block.pitch >= block.margin - near &&
          (column + 1) * block.pitch <= block.width - block.margin + near
            ? 1
            : 0;
      }
    }
  }
  return { columns: grid.columns, rows: grid.rows, safe };
}

/** The cells of the lattice that hold a point already, by their number. */
class Taken {
  private keys = new Float64Array(1 << 16).fill(-1);
  private size = 0;

  /** Whether the cell was free, which it takes now. */
  take(key: number): boolean {
    if (this.size * 2 >= this.keys.length) {
      const old = this.keys;
      this.keys = new Float64Array(old.length * 2).fill(-1);
      this.size = 0;
      for (const each of old) {
        if (each >= 0) {
          this.take(each);
        }
      }
    }
    const mask = this.keys.length - 1;
    let at =
      (Math.imul(key | 0, 0x9e3779b1) ^ Math.floor(key / 4294967296)) & mask;
    for (;;) {
      const there = this.keys[at] as number;
      if (there === key) {
        return false;
      }
      if (there < 0) {
        this.keys[at] = key;
        this.size += 1;
        return true;
      }
      at = (at + 1) & mask;
    }
  }
}

/**
 * The dither of a tone on a grid, 1 for each cell that keeps its point, by the error
 * that Floyd and Steinberg spread forward, a little noise of the seed added so that
 * the layers of one picture don't keep the same cells.
 */
export function dithered(
  columns: number,
  rows: number,
  tone: Float32Array,
  seed: number,
): Uint8Array {
  const error = Float32Array.from(tone);
  const kept = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row += 1) {
    // Each row the other way round, so that no streaks run along the rows.
    const ahead = row % 2 === 0 ? 1 : -1;
    for (let step = 0; step < columns; step += 1) {
      const column = ahead > 0 ? step : columns - 1 - step;
      const cell = row * columns + column;
      const value = error[cell] as number;
      const noise = seed === 0 ? 0 : (hash(column, row, seed, 7) - 0.5) * 0.3;
      const on = value + noise >= 0.5 ? 1 : 0;
      kept[cell] = on;
      const rest = value - on;
      const spread = (dc: number, dr: number, share: number) => {
        const c = column + dc * ahead;
        const r = row + dr;
        if (c >= 0 && c < columns && r < rows) {
          error[r * columns + c] =
            (error[r * columns + c] as number) + rest * share;
        }
      };
      spread(1, 0, 7 / 16);
      spread(-1, 1, 3 / 16);
      spread(0, 1, 5 / 16);
      spread(1, 1, 1 / 16);
    }
  }
  return kept;
}

/** The layers of the lattice that a span of the columns covers, from its front to its back. */
function layersOf(
  front: number,
  back: number,
  layer: number,
): [number, number] {
  return [Math.round(front / layer), Math.round(back / layer)];
}

/**
 * The runs of layers strictly between `first` and `last` that no span of a cell of the
 * columns covers, each from its first layer to its last: all of them off the grid.
 */
export function openRuns(
  columns: Columns,
  column: number,
  row: number,
  first: number,
  last: number,
  layer: number,
): [number, number][] {
  const { grid, start, spans } = columns;
  const covered: [number, number][] = [];
  if (column >= 0 && row >= 0 && column < grid.columns && row < grid.rows) {
    const cell = row * grid.columns + column;
    for (
      let at = start[cell] as number;
      at < (start[cell + 1] as number);
      at += 1
    ) {
      covered.push(
        layersOf(spans[at * 2] as number, spans[at * 2 + 1] as number, layer),
      );
    }
    covered.sort((one, other) => one[0] - other[0]);
  }
  const runs: [number, number][] = [];
  let from = first + 1;
  for (const [low, high] of covered) {
    if (low > from) {
      runs.push([from, Math.min(low - 1, last - 1)]);
    }
    from = Math.max(from, high + 1);
  }
  if (from <= last - 1) {
    runs.push([from, last - 1]);
  }
  return runs.filter(([low, high]) => low <= high);
}

/** The nearest layer of the front of a neighbour's spans to a layer, or null where it has none. */
function nearestFront(
  columns: Columns,
  column: number,
  row: number,
  k: number,
  layer: number,
): number | null {
  const { grid, start, spans } = columns;
  if (column < 0 || row < 0 || column >= grid.columns || row >= grid.rows) {
    return null;
  }
  const cell = row * grid.columns + column;
  let best: number | null = null;
  for (
    let at = start[cell] as number;
    at < (start[cell + 1] as number);
    at += 1
  ) {
    const front = Math.round((spans[at * 2] as number) / layer);
    if (best === null || Math.abs(front - k) < Math.abs(best - k)) {
      best = front;
    }
  }
  return best;
}

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * The points of the pieces of a crystal in its block, as this file says, at most
 * `most`; each piece in turn, so that the first of two that overlap keeps the cells.
 */
export function crystalPoints(
  block: Block,
  pieces: readonly Piece[],
  most: number = MOST_POINTS,
): CrystalPoints {
  const { pitch, layer } = block;
  const front = safeFront(block);
  const deepest = Math.max(1, Math.round(block.depth / layer));
  const taken = new Taken();
  let points = new Float32Array(3 * 65536);
  let count = 0;
  let outside = 0;
  let full = false;
  const kept: CrystalPoints["pieces"][number][] = [];
  for (const [index, piece] of pieces.entries()) {
    const { columns } = piece;
    const { grid, start, spans, tone } = columns;
    const offsetColumn = Math.round(grid.x / pitch);
    const offsetRow = Math.round(grid.y / pitch);
    const seed = index * 977 + 1;
    let pieceCount = 0;
    let pieceOutside = 0;
    // The point of a cell of the lattice, kept where it is free and inside the margin.
    const add = (column: number, row: number, k: number) => {
      if (full) {
        return;
      }
      const c = column + offsetColumn;
      const r = row + offsetRow;
      const x = (c + 0.5 + (hash(c, r, k, seed) - 0.5) * 0.6) * pitch;
      const y = (r + 0.5 + (hash(c, r, k, seed + 1) - 0.5) * 0.6) * pitch;
      const z = (k + (hash(c, r, k, seed + 2) - 0.5) * 0.5) * layer;
      if (
        c < 0 ||
        r < 0 ||
        c >= front.columns ||
        r >= front.rows ||
        k < 0 ||
        k > deepest ||
        !front.safe[r * front.columns + c] ||
        z < block.margin ||
        z > block.depth - block.margin
      ) {
        outside += 1;
        pieceOutside += 1;
        return;
      }
      if (!taken.take(c + front.columns * (r + front.rows * k))) {
        return;
      }
      if (count === most) {
        full = true;
        return;
      }
      if (count * 3 === points.length) {
        const more = new Float32Array(points.length * 2);
        more.set(points);
        points = more;
      }
      points[count * 3] = x;
      points[count * 3 + 1] = y;
      points[count * 3 + 2] = z;
      count += 1;
      pieceCount += 1;
    };
    // A cloud: each of its points as it is, in the cell of the lattice that it falls in.
    const cloud = piece.cloud ?? new Float32Array(0);
    for (let at = 0; at < cloud.length; at += 3) {
      const x = cloud[at] as number;
      const y = cloud[at + 1] as number;
      const z = cloud[at + 2] as number;
      const c = Math.floor(x / pitch);
      const r = Math.floor(y / pitch);
      const k = Math.round(z / layer);
      if (hash(c, r, k, seed + 4) >= (piece.density ?? 1)) {
        continue;
      }
      if (
        c < 0 ||
        r < 0 ||
        c >= front.columns ||
        r >= front.rows ||
        !front.safe[r * front.columns + c] ||
        z < block.margin ||
        z > block.depth - block.margin
      ) {
        outside += 1;
        pieceOutside += 1;
        continue;
      }
      if (!taken.take(c + front.columns * (r + front.rows * k)) || full) {
        continue;
      }
      if (count === most) {
        full = true;
        continue;
      }
      if (count * 3 === points.length) {
        const more = new Float32Array(points.length * 2);
        more.set(points);
        points = more;
      }
      points.set([x, y, z], count * 3);
      count += 1;
      pieceCount += 1;
    }
    // The front of each layer of a picture by its dither, the rest by its tone at random.
    const dithers = piece.dither
      ? Array.from({ length: piece.layers }, (_, at) =>
          dithered(grid.columns, grid.rows, tone, at === 0 ? 0 : seed + at),
        )
      : null;
    const chance = (column: number, row: number, k: number, cell: number) =>
      hash(column + offsetColumn, row + offsetRow, k, seed + 3) <
      (tone[cell] as number);
    for (let row = 0; row < grid.rows; row += 1) {
      for (let column = 0; column < grid.columns; column += 1) {
        const cell = row * grid.columns + column;
        for (
          let at = start[cell] as number;
          at < (start[cell + 1] as number);
          at += 1
        ) {
          const [first, last] = layersOf(
            spans[at * 2] as number,
            spans[at * 2 + 1] as number,
            layer,
          );
          // The front: in each of the layers of a flat object, one gap apart.
          for (let copy = 0; copy < piece.layers; copy += 1) {
            const k =
              first +
              Math.round(((copy - (piece.layers - 1) / 2) * piece.gap) / layer);
            const keep = dithers
              ? (dithers[copy] as Uint8Array)[cell] === 1
              : chance(column, row, k, cell);
            if (keep) {
              add(column, row, k);
            }
          }
          if (last > first) {
            if (chance(column, row, last, cell)) {
              add(column, row, last);
            }
            if (piece.fill === "volume") {
              for (let k = first + 1; k < last; k += 1) {
                if (chance(column, row, k, cell)) {
                  add(column, row, k);
                }
              }
            } else {
              // The walls, where a neighbour leaves the span open.
              for (const [dc, dr] of NEIGHBOURS) {
                for (const [low, high] of openRuns(
                  columns,
                  column + dc,
                  row + dr,
                  first,
                  last,
                  layer,
                )) {
                  for (let k = low; k <= high; k += 1) {
                    if (chance(column, row, k, cell)) {
                      add(column, row, k);
                    }
                  }
                }
              }
            }
          } else {
            // A surface of no depth that steps away from a neighbour: half the step
            // each, so that a steep relief stays closed.
            for (const [dc, dr] of NEIGHBOURS) {
              const there = nearestFront(
                columns,
                column + dc,
                row + dr,
                first,
                layer,
              );
              if (there === null || Math.abs(there - first) < 2) {
                continue;
              }
              const toward = there > first ? 1 : -1;
              const halfway = Math.floor(Math.abs(there - first) / 2);
              for (let step = 1; step <= halfway; step += 1) {
                const k = first + toward * step;
                if (chance(column, row, k, cell)) {
                  add(column, row, k);
                }
              }
            }
          }
        }
      }
    }
    kept.push({
      id: piece.id,
      name: piece.name,
      count: pieceCount,
      outside: pieceOutside,
    });
  }
  return {
    points: deepestFirst(points, count, layer),
    count,
    outside,
    full,
    pieces: kept,
  };
}

/** The points sorted by their layer, the deepest first, each layer in the order it came. */
function deepestFirst(
  points: Float32Array,
  count: number,
  layer: number,
): Float32Array {
  let top = 0;
  const layers = new Int32Array(count);
  for (let at = 0; at < count; at += 1) {
    const k = Math.round((points[at * 3 + 2] as number) / layer);
    layers[at] = k;
    top = Math.max(top, k);
  }
  const starts = new Int32Array(top + 2);
  for (let at = 0; at < count; at += 1) {
    starts[top - (layers[at] as number) + 1] =
      (starts[top - (layers[at] as number) + 1] as number) + 1;
  }
  for (let at = 1; at < starts.length; at += 1) {
    starts[at] = (starts[at] as number) + (starts[at - 1] as number);
  }
  const sorted = new Float32Array(count * 3);
  for (let at = 0; at < count; at += 1) {
    const slot = top - (layers[at] as number);
    const to = starts[slot] as number;
    starts[slot] = to + 1;
    sorted[to * 3] = points[at * 3] as number;
    sorted[to * 3 + 1] = points[at * 3 + 1] as number;
    sorted[to * 3 + 2] = points[at * 3 + 2] as number;
  }
  return sorted;
}

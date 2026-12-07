/**
 * What the lines of a design do on the machine, beyond what each object shows alone:
 * lines that two objects share, which the laser follows twice; outlines of parts that
 * cross, which cut the parts into pieces; and details or gaps narrower than the kerf,
 * which the laser burns away. Over the outlines as polylines on the artboard, in mm,
 * with a grid of cells that keeps the search to the lines nearby.
 */

import type { Point } from "./bed.ts";
import type { Id } from "./model.ts";

/** An outline of an object on the artboard: its points in mm and whether it closes. */
export interface Line {
  readonly id: Id;
  readonly points: readonly Point[];
  readonly closed: boolean;
}

/** How close two lines lie, in mm, to count as one: the precision of a machine. */
export const SAME = 0.02;

/** How long a line two objects share must be, in mm, to count: shorter ones are corners that touch. */
export const SHARED = 0.5;

/** The most points that the search for details finer than the kerf tests in one design. */
const MOST_SAMPLES = 300_000;

interface Segment {
  readonly id: Id;
  /** The outline of the object that it belongs to, by its index among all outlines. */
  readonly line: number;
  readonly from: Point;
  readonly to: Point;
  /** How far along its outline it starts, in mm, and how long the outline is. */
  readonly along: number;
  readonly perimeter: number;
  readonly closed: boolean;
}

/** The segments of the outlines, each with its place along its outline. */
function segmentsOf(lines: readonly Line[]): Segment[] {
  const segments: Segment[] = [];
  lines.forEach((line, index) => {
    const { points, closed } = line;
    const count = closed ? points.length : points.length - 1;
    let perimeter = 0;
    for (let at = 0; at < count; at += 1) {
      const from = points[at] as Point;
      const to = points[(at + 1) % points.length] as Point;
      perimeter += Math.hypot(to[0] - from[0], to[1] - from[1]);
    }
    let along = 0;
    for (let at = 0; at < count; at += 1) {
      const from = points[at] as Point;
      const to = points[(at + 1) % points.length] as Point;
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      if (length > 1e-9) {
        segments.push({
          id: line.id,
          line: index,
          from,
          to,
          along,
          perimeter,
          closed,
        });
      }
      along += length;
    }
  });
  return segments;
}

/**
 * A grid of square cells, each with the segments that pass near it. Each segment keeps
 * the range of cells that it passes and the number of its object, so that a pair of
 * segments is visited once, in the first cell they share, and never within one object,
 * without a list or a set of all the pairs: a design whose curves lie dense in a few
 * cells has millions of them.
 */
class Grid {
  readonly #cells = new Map<number, number[]>();
  readonly #size: number;
  /** The first and last column and row of the cells of each segment, four to a segment. */
  readonly #ranges: Int32Array;
  /** The number of the object of each segment. */
  readonly #objects: Int32Array;
  readonly segments: readonly Segment[];

  constructor(segments: readonly Segment[], size: number, reach: number) {
    this.segments = segments;
    this.#size = size;
    this.#ranges = new Int32Array(segments.length * 4);
    this.#objects = new Int32Array(segments.length);
    const objects = new Map<Id, number>();
    segments.forEach((segment, index) => {
      let object = objects.get(segment.id);
      if (object === undefined) {
        object = objects.size;
        objects.set(segment.id, object);
      }
      this.#objects[index] = object;
      const x0 = Math.floor(
        (Math.min(segment.from[0], segment.to[0]) - reach) / size,
      );
      const x1 = Math.floor(
        (Math.max(segment.from[0], segment.to[0]) + reach) / size,
      );
      const y0 = Math.floor(
        (Math.min(segment.from[1], segment.to[1]) - reach) / size,
      );
      const y1 = Math.floor(
        (Math.max(segment.from[1], segment.to[1]) + reach) / size,
      );
      this.#ranges.set([x0, x1, y0, y1], index * 4);
      for (let cx = x0; cx <= x1; cx += 1) {
        for (let cy = y0; cy <= y1; cy += 1) {
          const key = cellKey(cx, cy);
          const cell = this.#cells.get(key);
          if (cell) {
            cell.push(index);
          } else {
            this.#cells.set(key, [index]);
          }
        }
      }
    });
  }

  /** The indices of the segments that pass near the point, each once. */
  near([x, y]: Point): number[] {
    // A point of a segment lies in a cell that the segment passes.
    return this.#cells.get(
      cellKey(Math.floor(x / this.#size), Math.floor(y / this.#size)),
    ) as number[];
  }

  /**
   * Visits each pair of segments of two objects that share a cell once, the lower
   * index first: in the first cell of both, where the ranges of their cells overlap.
   */
  forEachPair(visit: (a: number, b: number) => void): void {
    const ranges = this.#ranges;
    const objects = this.#objects;
    for (const [key, cell] of this.#cells) {
      const [cx, cy] = cellOf(key);
      for (let i = 0; i < cell.length; i += 1) {
        const a = cell[i] as number;
        for (let j = i + 1; j < cell.length; j += 1) {
          const b = cell[j] as number;
          if (
            objects[a] === objects[b] ||
            Math.max(ranges[a * 4] as number, ranges[b * 4] as number) !== cx ||
            Math.max(
              ranges[a * 4 + 2] as number,
              ranges[b * 4 + 2] as number,
            ) !== cy
          ) {
            continue;
          }
          visit(Math.min(a, b), Math.max(a, b));
        }
      }
    }
  }
}

/**
 * The cells of a design lie within a few thousand of the origin either way: a column
 * and a row in one number, as a map keys numbers faster than strings.
 */
const CELL_SPAN = 1 << 21;
const cellKey = (cx: number, cy: number) =>
  (cx + CELL_SPAN / 2) * CELL_SPAN + (cy + CELL_SPAN / 2);
const cellOf = (key: number): [number, number] => [
  Math.floor(key / CELL_SPAN) - CELL_SPAN / 2,
  (key % CELL_SPAN) - CELL_SPAN / 2,
];

const cross = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** How long two segments run along each other, in mm, within SAME; 0 where they don't. */
export function sharedLength(
  [p, q]: readonly [Point, Point],
  [r, s]: readonly [Point, Point],
): number {
  const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
  // Both ends of the other within SAME of the line through the one.
  if (
    Math.abs(cross(p, q, r)) / length > SAME ||
    Math.abs(cross(p, q, s)) / length > SAME
  ) {
    return 0;
  }
  const direction: Point = [(q[0] - p[0]) / length, (q[1] - p[1]) / length];
  const along = (point: Point) =>
    (point[0] - p[0]) * direction[0] + (point[1] - p[1]) * direction[1];
  const [low, high] = [
    Math.min(along(r), along(s)),
    Math.max(along(r), along(s)),
  ];
  return Math.max(0, Math.min(length, high) - Math.max(0, low));
}

/** Whether two segments cross each other, each through the other, not where they only touch. */
export function crosses(
  a: readonly [Point, Point],
  b: readonly [Point, Point],
): boolean {
  const [p, q] = a;
  const [r, s] = b;
  // The ends of each on either side of the other, beyond what rounding leaves.
  const limit =
    (Math.hypot(q[0] - p[0], q[1] - p[1]) *
      Math.hypot(s[0] - r[0], s[1] - r[1]) *
      1e-9) **
    2;
  return (
    cross(p, q, r) * cross(p, q, s) < -limit &&
    cross(r, s, p) * cross(r, s, q) < -limit
  );
}

/** The nearest point of a segment to a point, and how far along the segment it lies, from 0 to 1. */
function nearestOn(
  point: Point,
  from: Point,
  to: Point,
): { at: Point; share: number } {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const share = Math.max(
    0,
    Math.min(
      1,
      ((point[0] - from[0]) * dx + (point[1] - from[1]) * dy) /
        (dx * dx + dy * dy),
    ),
  );
  return { at: [from[0] + dx * share, from[1] + dy * share], share };
}

/** The pairs of objects, each as its two ids, whose lines run along each other for SHARED mm or more. */
export function doubleLines(lines: readonly Line[]): [Id, Id][] {
  const segments = segmentsOf(lines);
  const grid = new Grid(segments, 5, SAME);
  const shared = new Map<string, number>();
  grid.forEachPair((i, j) => {
    const a = segments[i] as Segment;
    const b = segments[j] as Segment;
    // The shorter along the longer, which tests both ends of the shorter.
    const [long, short] =
      Math.hypot(a.to[0] - a.from[0], a.to[1] - a.from[1]) >=
      Math.hypot(b.to[0] - b.from[0], b.to[1] - b.from[1])
        ? [a, b]
        : [b, a];
    const length = sharedLength([long.from, long.to], [short.from, short.to]);
    if (length > 0) {
      const key = a.id < b.id ? `${a.id}\n${b.id}` : `${b.id}\n${a.id}`;
      shared.set(key, (shared.get(key) ?? 0) + length);
    }
  });
  return [...shared]
    .filter(([, length]) => length >= SHARED)
    .map(([key]) => key.split("\n") as [Id, Id]);
}

/** The pairs of objects whose closed outlines cross each other. */
export function crossings(lines: readonly Line[]): [Id, Id][] {
  const segments = segmentsOf(lines.filter((line) => line.closed));
  const grid = new Grid(segments, 5, 0);
  const found = new Map<string, [Id, Id]>();
  grid.forEachPair((i, j) => {
    const a = segments[i] as Segment;
    const b = segments[j] as Segment;
    if (crosses([a.from, a.to], [b.from, b.to])) {
      const pair: [Id, Id] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
      found.set(pair.join("\n"), pair);
    }
  });
  return [...found.values()];
}

/**
 * The objects with a detail or a gap narrower than the width: a point of an outline
 * that lies nearer than the width to another part of an outline, of the same object
 * far enough along it, as across a thin web, or of another object, as across a narrow
 * gap, and across the line. Lines that touch or run along each other are left to the
 * other checks, and a sharp corner counts only where it is sharper than about 30°.
 */
export function finerThan(lines: readonly Line[], width: number): Id[] {
  const closed = lines.filter((line) => line.closed);
  const segments = segmentsOf(closed);
  const total = segments.reduce(
    (sum, each) =>
      sum + Math.hypot(each.to[0] - each.from[0], each.to[1] - each.from[1]),
    0,
  );
  // A point every half width, fewer in a large design.
  const step = Math.max(width / 2, total / MOST_SAMPLES);
  const grid = new Grid(segments, Math.max(1, width * 4), width);
  const found = new Set<Id>();
  for (const segment of segments) {
    if (found.has(segment.id)) {
      continue;
    }
    const length = Math.hypot(
      segment.to[0] - segment.from[0],
      segment.to[1] - segment.from[1],
    );
    const count = Math.max(1, Math.ceil(length / step));
    for (let index = 0; index < count && !found.has(segment.id); index += 1) {
      const share = (index + 0.5) / count;
      const point: Point = [
        segment.from[0] + (segment.to[0] - segment.from[0]) * share,
        segment.from[1] + (segment.to[1] - segment.from[1]) * share,
      ];
      const here = segment.along + length * share;
      for (const other of grid.near(point)) {
        const near = grid.segments[other] as Segment;
        const { at, share: there } = nearestOn(point, near.from, near.to);
        const distance = Math.hypot(at[0] - point[0], at[1] - point[1]);
        // Only across the line, as over a web or a gap: along it, as where the line of
        // another object meets it, the points nearby are as near as they come.
        const across =
          Math.abs(
            ((at[0] - point[0]) * (segment.to[0] - segment.from[0]) +
              (at[1] - point[1]) * (segment.to[1] - segment.from[1])) /
              (distance * length),
          ) < 0.5;
        if (distance < SAME || distance >= width || !across) {
          continue;
        }
        if (near.line === segment.line) {
          // Along the same outline only far enough along it, past the corners nearby.
          const apart = Math.abs(
            near.along +
              Math.hypot(near.to[0] - near.from[0], near.to[1] - near.from[1]) *
                there -
              here,
          );
          if (Math.min(apart, segment.perimeter - apart) <= 4 * width) {
            continue;
          }
        }
        found.add(segment.id);
        found.add(near.id);
        break;
      }
    }
  }
  return lines
    .map((line) => line.id)
    .filter((id, index, ids) => found.has(id) && ids.indexOf(id) === index);
}

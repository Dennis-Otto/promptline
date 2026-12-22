/**
 * What the lines of a design do on the machine, beyond what each object shows alone:
 * lines that two objects share, which the laser follows twice; outlines of parts that
 * cross, which cut the parts into pieces; and details or gaps narrower than the kerf,
 * which the laser burns away. Over the outlines as polylines on the artboard, in mm,
 * with a grid of cells that keeps the search to the lines nearby.
 */

import { inZone, type Point } from "./bed.ts";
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
  /** How long it is, in mm. */
  readonly length: number;
  /** How far along its outline it starts, in mm, and how long the outline is. */
  readonly along: number;
  readonly perimeter: number;
  readonly closed: boolean;
}

/**
 * A length in mm far more than the rounding of the numbers of a design, and far less
 * than any width that a check looks for: what lies further than a width and a hair
 * away surely lies further than the width, rounded as it may be.
 */
const HAIR = 1e-6;

/**
 * Whether both ends of a segment lie further than a distance to one side of a place,
 * along one axis: then each of its points does, so that its nearest point, as rounded
 * as the numbers are, lies further than that distance less a hair.
 */
const beyond = (at: number, one: number, two: number, distance: number) =>
  (one - at > distance && two - at > distance) ||
  (at - one > distance && at - two > distance);

/** The ends of segments in plain numbers, four to a segment: from x and y, to x and y. */
function endsOf(segments: readonly Segment[]): Float64Array {
  const ends = new Float64Array(segments.length * 4);
  segments.forEach(({ from, to }, index) => {
    ends[index * 4] = from[0];
    ends[index * 4 + 1] = from[1];
    ends[index * 4 + 2] = to[0];
    ends[index * 4 + 3] = to[1];
  });
  return ends;
}

/**
 * The length of each side of a line of points, the last back to the first, kept with
 * its points, which are never changed: the searches of a check take the same lines.
 */
const sideLengths = new WeakMap<readonly Point[], Float64Array>();

/** The lengths of the sides of a line of points, the last back to the first. */
function lengthsOf(points: readonly Point[]): Float64Array {
  let lengths = sideLengths.get(points);
  if (!lengths) {
    lengths = new Float64Array(points.length);
    for (let at = 0; at < points.length; at += 1) {
      const from = points[at] as Point;
      const to = points[(at + 1) % points.length] as Point;
      lengths[at] = Math.hypot(to[0] - from[0], to[1] - from[1]);
    }
    sideLengths.set(points, lengths);
  }
  return lengths;
}

/** The segments of the outlines, each with its place along its outline. */
function segmentsOf(lines: readonly Line[]): Segment[] {
  const segments: Segment[] = [];
  lines.forEach((line, index) => {
    const { points, closed } = line;
    const count = closed ? points.length : points.length - 1;
    const lengths = lengthsOf(points);
    let perimeter = 0;
    for (let at = 0; at < count; at += 1) {
      perimeter += lengths[at] as number;
    }
    let along = 0;
    for (let at = 0; at < count; at += 1) {
      const length = lengths[at] as number;
      if (length > 1e-9) {
        segments.push({
          id: line.id,
          line: index,
          from: points[at] as Point,
          to: points[(at + 1) % points.length] as Point,
          length,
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
 * How many cells the box of a segment covers at most to lie in all of them: one that
 * lies aslant over more lies only in those that its line passes, about as many as the
 * box is long, where the box of a line across the bed covers 200,000 cells of a mm.
 */
const MOST_BOXED = 64;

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
  readonly #reach: number;
  /** The first and last column and row of the cells of each segment, four to a segment. */
  readonly #ranges: Int32Array;
  /**
   * The first column and row of the cells, and how many rows there are: the key of a
   * cell counts from there, a small integer, which a map keys at once, where a large
   * number is a number on the heap for each key; 0 rows where the cells span too many
   * for that, as kilometres of a drawing do, which cellKey keys.
   */
  readonly #left: number;
  readonly #top: number;
  readonly #rows: number;
  /** The segments that lie only in the cells that their line passes (MOST_BOXED), in order. */
  readonly #aslant: number[] = [];
  /** Whether each segment is one of them: 1 where it is. */
  readonly #isAslant: Uint8Array;
  /** The number of the object of each segment, counted from 0 in the order of the segments. */
  readonly objects: Int32Array;
  /** How many objects the segments belong to. */
  readonly count: number;
  readonly segments: readonly Segment[];

  constructor(segments: readonly Segment[], size: number, reach: number) {
    this.segments = segments;
    this.#size = size;
    this.#reach = reach;
    const ranges = new Int32Array(segments.length * 4);
    this.#ranges = ranges;
    this.#isAslant = new Uint8Array(segments.length);
    this.objects = new Int32Array(segments.length);
    const objects = new Map<Id, number>();
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    segments.forEach((segment, index) => {
      let object = objects.get(segment.id);
      if (object === undefined) {
        object = objects.size;
        objects.set(segment.id, object);
      }
      this.objects[index] = object;
      ranges[index * 4] = Math.floor(
        (Math.min(segment.from[0], segment.to[0]) - reach) / size,
      );
      ranges[index * 4 + 1] = Math.floor(
        (Math.max(segment.from[0], segment.to[0]) + reach) / size,
      );
      ranges[index * 4 + 2] = Math.floor(
        (Math.min(segment.from[1], segment.to[1]) - reach) / size,
      );
      ranges[index * 4 + 3] = Math.floor(
        (Math.max(segment.from[1], segment.to[1]) + reach) / size,
      );
      left = Math.min(left, ranges[index * 4] as number);
      right = Math.max(right, ranges[index * 4 + 1] as number);
      top = Math.min(top, ranges[index * 4 + 2] as number);
      bottom = Math.max(bottom, ranges[index * 4 + 3] as number);
    });
    this.count = objects.size;
    const rows = bottom - top + 1;
    this.#left = left;
    this.#top = top;
    this.#rows = (right - left + 1) * rows <= SMALL_KEYS ? rows : 0;
    // The cells of each segment in its order, so that the cells keep the order in
    // which they come.
    for (let index = 0; index < segments.length; index += 1) {
      const first = ranges[index * 4] as number;
      const last = ranges[index * 4 + 1] as number;
      let low = ranges[index * 4 + 2] as number;
      let high = ranges[index * 4 + 3] as number;
      const [wide, tall] = [last - first + 1, high - low + 1];
      const aslant = Math.min(wide, tall) > 2 && wide * tall > MOST_BOXED;
      if (aslant) {
        this.#aslant.push(index);
        this.#isAslant[index] = 1;
      }
      for (let cx = first; cx <= last; cx += 1) {
        if (aslant) {
          [low, high] = this.#rowsAt(index, cx);
        }
        for (let cy = low; cy <= high; cy += 1) {
          const key = this.#keyOf(cx, cy);
          const cell = this.#cells.get(key);
          if (cell) {
            cell.push(index);
          } else {
            this.#cells.set(key, [index]);
          }
        }
      }
    }
  }

  /** The key of the cell of a column and a row. */
  #keyOf(cx: number, cy: number): number {
    return this.#rows > 0
      ? (cx - this.#left) * this.#rows + (cy - this.#top)
      : cellKey(cx, cy);
  }

  /** The column and the row of the cell of a key. */
  #cellOf(key: number): [number, number] {
    return this.#rows > 0
      ? [
          this.#left + Math.floor(key / this.#rows),
          this.#top + (key % this.#rows),
        ]
      : cellOf(key);
  }

  /**
   * The first and the last row of the cells of a column that the line of a segment
   * aslant passes within the reach, and a hair for the rounding, of those of its box.
   */
  #rowsAt(index: number, cx: number): [number, number] {
    const { from, to } = this.segments[index] as Segment;
    const reach = this.#reach + HAIR;
    const slope = (to[1] - from[1]) / (to[0] - from[0]);
    const least = Math.min(from[0], to[0]);
    const most = Math.max(from[0], to[0]);
    const at = (x: number) =>
      from[1] + (Math.min(most, Math.max(least, x)) - from[0]) * slope;
    const one = at(cx * this.#size - reach);
    const two = at((cx + 1) * this.#size + reach);
    return [
      Math.max(
        this.#ranges[index * 4 + 2] as number,
        Math.floor((Math.min(one, two) - reach) / this.#size),
      ),
      Math.min(
        this.#ranges[index * 4 + 3] as number,
        Math.floor((Math.max(one, two) + reach) / this.#size),
      ),
    ];
  }

  /** The indices of the segments that pass near a point of a segment, each once. */
  near(x: number, y: number): number[] {
    // A point of a segment lies in a cell that the segment passes.
    return this.#cells.get(
      this.#keyOf(Math.floor(x / this.#size), Math.floor(y / this.#size)),
    ) as number[];
  }

  /**
   * Visits each pair of segments of two objects that come as near as `within` once, the
   * lower index first, and may visit some that don't; `within` is at most twice the
   * reach of the grid, and a hair where it has none. In the order of the first cell of
   * both, where the boxes of their cells overlap, also of segments aslant.
   */
  forEachPair(within: number, visit: (a: number, b: number) => void): void {
    if (this.#aslant.length === 0) {
      this.#boxedPairs(visit);
      return;
    }
    const pairs: [number, number][] = [];
    const take = (a: number, b: number) => {
      if (
        !apart(this.segments[a] as Segment, this.segments[b] as Segment, within)
      ) {
        pairs.push([a, b]);
      }
    };
    this.#boxedPairs(take);
    this.#aslantPairs(take);
    for (const [a, b] of this.#inOrder(pairs)) {
      visit(a, b);
    }
  }

  /** The pairs of two objects with a segment aslant that lie in a cell together, each once. */
  #aslantPairs(take: (a: number, b: number) => void): void {
    const ranges = this.#ranges;
    // The segment aslant that each was taken with last.
    const taken = new Int32Array(this.segments.length).fill(-1);
    for (const a of this.#aslant) {
      const last = ranges[a * 4 + 1] as number;
      for (let cx = ranges[a * 4] as number; cx <= last; cx += 1) {
        const [low, high] = this.#rowsAt(a, cx);
        for (let cy = low; cy <= high; cy += 1) {
          for (const b of this.#cells.get(this.#keyOf(cx, cy)) as number[]) {
            if (
              taken[b] !== a &&
              this.objects[a] !== this.objects[b] &&
              (this.#isAslant[b] === 0 || a < b)
            ) {
              taken[b] = a;
              take(Math.min(a, b), Math.max(a, b));
            }
          }
        }
      }
    }
  }

  /**
   * Pairs in the order in which a grid visits them whose segments lie in every cell of
   * their box, as those of a design without a line aslant do: by the first segment in
   * the first cell of both, then by the column and the row of that cell. So which of
   * several places is found first doesn't depend on how the cells are kept.
   */
  #inOrder(pairs: [number, number][]): [number, number][] {
    const ranges = this.#ranges;
    const firsts = new Map<number, number>();
    const firstIn = (cx: number, cy: number): number => {
      const key = this.#keyOf(cx, cy);
      let first = firsts.get(key);
      if (first === undefined) {
        const covers = (index: number) =>
          cx >= (ranges[index * 4] as number) &&
          cx <= (ranges[index * 4 + 1] as number) &&
          cy >= (ranges[index * 4 + 2] as number) &&
          cy <= (ranges[index * 4 + 3] as number);
        first = Math.min(
          this.#cells.get(key)?.[0] ?? Number.POSITIVE_INFINITY,
          this.#aslant.find(covers) ?? Number.POSITIVE_INFINITY,
        );
        firsts.set(key, first);
      }
      return first;
    };
    return pairs
      .map((pair) => {
        const [a, b] = pair;
        const cx = Math.max(ranges[a * 4] as number, ranges[b * 4] as number);
        const cy = Math.max(
          ranges[a * 4 + 2] as number,
          ranges[b * 4 + 2] as number,
        );
        return { pair, first: firstIn(cx, cy), cx, cy };
      })
      .sort(
        (one, two) =>
          one.first - two.first ||
          one.cx - two.cx ||
          one.cy - two.cy ||
          one.pair[0] - two.pair[0] ||
          one.pair[1] - two.pair[1],
      )
      .map(({ pair }) => pair);
  }

  /** Visits each pair of segments of two objects that share a cell once, but those aslant. */
  #boxedPairs(visit: (a: number, b: number) => void): void {
    const ranges = this.#ranges;
    const objects = this.objects;
    // Whether each segment of a cell starts in its column (2) and in its row (1): the
    // first cell of two lies in the column and the row where the later starts, so where
    // one of them starts in the column of this cell and one in its row. One aslant (4)
    // makes no such pair.
    let starts = new Uint8Array(16);
    for (const [key, cell] of this.#cells) {
      const [cx, cy] = this.#cellOf(key);
      if (starts.length < cell.length) {
        starts = new Uint8Array(cell.length * 2);
      }
      for (let i = 0; i < cell.length; i += 1) {
        const a = cell[i] as number;
        starts[i] =
          this.#isAslant[a] === 1
            ? 4
            : (ranges[a * 4] === cx ? 2 : 0) |
              (ranges[a * 4 + 2] === cy ? 1 : 0);
      }
      for (let i = 0; i < cell.length; i += 1) {
        const a = cell[i] as number;
        const first = starts[i] as number;
        for (let j = i + 1; j < cell.length; j += 1) {
          const b = cell[j] as number;
          if (
            (first | (starts[j] as number)) !== 3 ||
            objects[a] === objects[b]
          ) {
            continue;
          }
          visit(Math.min(a, b), Math.max(a, b));
        }
      }
    }
  }
}

/** The most cells that a grid keys as small integers from its first column and row. */
const SMALL_KEYS = 2 ** 30;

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

/** A place where two objects meet on the artboard: their ids, and the point in mm. */
export interface Spot {
  readonly ids: readonly [Id, Id];
  readonly at: Point;
}

/** The pairs of objects, each as its two ids, whose lines run along each other for SHARED mm or more. */
export function doubleLines(lines: readonly Line[]): [Id, Id][] {
  return doubleLineSpots(lines).map((spot) => [...spot.ids]);
}

/**
 * The pairs of objects whose lines run along each other for SHARED mm or more, each
 * with the middle of the first stretch that they share.
 */
export function doubleLineSpots(lines: readonly Line[]): Spot[] {
  const segments = segmentsOf(lines);
  const grid = new Grid(segments, 5, SAME);
  const shared = new Map<string, { length: number; at: Point }>();
  grid.forEachPair(2 * SAME, (i, j) => {
    const a = segments[i] as Segment;
    const b = segments[j] as Segment;
    // Segments whose boxes lie further apart than twice SAME share no stretch, and most
    // in a cell don't: a stretch that they share lies within SAME of both.
    if (apart(a, b, 2 * SAME)) {
      return;
    }
    // The shorter along the longer, which tests both ends of the shorter.
    const [long, short] = a.length >= b.length ? [a, b] : [b, a];
    const length = sharedLength([long.from, long.to], [short.from, short.to]);
    if (length > 0) {
      const key = a.id < b.id ? `${a.id}\n${b.id}` : `${b.id}\n${a.id}`;
      const known = shared.get(key);
      shared.set(key, {
        length: (known?.length ?? 0) + length,
        at: known?.at ?? middle(short.from, short.to),
      });
    }
  });
  return [...shared]
    .filter(([, { length }]) => length >= SHARED)
    .map(([key, { at }]) => ({ ids: key.split("\n") as [Id, Id], at }));
}

/** The middle between two points. */
const middle = (a: Point, b: Point): Point => [
  (a[0] + b[0]) / 2,
  (a[1] + b[1]) / 2,
];

/** Where two segments that cross meet. */
function crossingPoint(p: Point, q: Point, r: Point, s: Point): Point {
  const share = cross(p, r, s) / (cross(p, r, s) - cross(q, r, s));
  return [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share];
}

/**
 * The objects with a detail or a gap narrower than the width: a point of an outline
 * that lies nearer than the width to another part of an outline, of the same object
 * far enough along it, as across a thin web, or of another object, as across a narrow
 * gap, and across the line. Lines that touch or run along each other are left to the
 * other checks, and a sharp corner counts only where it is sharper than about 30°.
 */
export function finerThan(lines: readonly Line[], width: number): Id[] {
  return [...new Set(narrowSpots(lines, width).map((spot) => spot.id))];
}

/** A narrow place of an object: its id, the object across it, and its middle. */
export interface NarrowSpot {
  readonly id: Id;
  /** The object across the narrow place, the same one across a web. */
  readonly other: Id;
  readonly at: Point;
}

/**
 * The narrow places of finerThan, the first found of each object, in the order of the
 * lines, each with the object across it and the middle of the place.
 */
export function narrowSpots(
  lines: readonly Line[],
  width: number,
): NarrowSpot[] {
  const closed = lines.filter((line) => line.closed);
  const segments = segmentsOf(closed);
  const total = segments.reduce((sum, each) => sum + each.length, 0);
  // A point every half width, fewer in a large design.
  const step = Math.max(width / 2, total / MOST_SAMPLES);
  const grid = new Grid(segments, Math.max(1, width * 4), width);
  const found = new Map<Id, NarrowSpot>();
  // In plain numbers, as it runs for every point and the segments near it: the ends of
  // each segment, and whether the object of each has a narrow place found already.
  const ends = endsOf(segments);
  const objects = grid.objects;
  const done = new Uint8Array(grid.count);
  const limit = width + HAIR;
  for (const [index, segment] of segments.entries()) {
    const object = objects[index] as number;
    if (done[object]) {
      continue;
    }
    const fromX = ends[index * 4] as number;
    const fromY = ends[index * 4 + 1] as number;
    const dx = (ends[index * 4 + 2] as number) - fromX;
    const dy = (ends[index * 4 + 3] as number) - fromY;
    const length = segment.length;
    const count = Math.max(1, Math.ceil(length / step));
    for (let at = 0; at < count && !done[object]; at += 1) {
      const share = (at + 0.5) / count;
      const x = fromX + dx * share;
      const y = fromY + dy * share;
      const here = segment.along + length * share;
      for (const other of grid.near(x, y)) {
        const nearX = ends[other * 4] as number;
        const nearY = ends[other * 4 + 1] as number;
        const toX = ends[other * 4 + 2] as number;
        const toY = ends[other * 4 + 3] as number;
        // Both ends further than the width to one side: so is its nearest point.
        if (beyond(x, nearX, toX, limit) || beyond(y, nearY, toY, limit)) {
          continue;
        }
        // The nearest point of the other segment.
        const nearDx = toX - nearX;
        const nearDy = toY - nearY;
        const there = Math.max(
          0,
          Math.min(
            1,
            ((x - nearX) * nearDx + (y - nearY) * nearDy) /
              (nearDx * nearDx + nearDy * nearDy),
          ),
        );
        const atX = nearX + nearDx * there;
        const atY = nearY + nearDy * there;
        const vx = atX - x;
        const vy = atY - y;
        // Without Math.hypot, which is slow, where the sides of the way to it tell
        // enough: as far as the width or further either way, it lies at least as far;
        // nearer than half of SAME both ways, it lies nearer than SAME; and where the
        // way to it runs along the line rather than across, it lies along it.
        const sideX = Math.abs(vx);
        const sideY = Math.abs(vy);
        const dot = Math.abs(vx * dx + vy * dy);
        if (
          !(sideX < width && sideY < width) ||
          (sideX < SAME / 2 && sideY < SAME / 2) ||
          dot >= 0.51 * (sideX + sideY) * length
        ) {
          continue;
        }
        const distance = Math.hypot(vx, vy);
        // Only across the line, as over a web or a gap: along it, as where the line of
        // another object meets it, the points nearby are as near as they come.
        const across =
          Math.abs((vx * dx + vy * dy) / (distance * length)) < 0.5;
        if (distance < SAME || distance >= width || !across) {
          continue;
        }
        const near = segments[other] as Segment;
        if (near.line === segment.line) {
          // Along the same outline only far enough along it, past the corners nearby.
          const apart = Math.abs(near.along + near.length * there - here);
          if (Math.min(apart, segment.perimeter - apart) <= 4 * width) {
            continue;
          }
        }
        const spot = middle([x, y], [atX, atY]);
        found.set(segment.id, { id: segment.id, other: near.id, at: spot });
        done[object] = 1;
        if (!found.has(near.id)) {
          found.set(near.id, { id: near.id, other: segment.id, at: spot });
          done[objects[other] as number] = 1;
        }
        break;
      }
    }
  }
  const order = firstLines(lines);
  return [...found.values()].sort(
    (a, b) => (order.get(a.id) as number) - (order.get(b.id) as number),
  );
}

/** The place of the first line of each object among the lines. */
function firstLines(lines: readonly Line[]): Map<Id, number> {
  const order = new Map<Id, number>();
  lines.forEach((line, index) => {
    if (!order.has(line.id)) {
      order.set(line.id, index);
    }
  });
  return order;
}

/** A thin web of material between two closed outlines: the objects on either side, its width and its middle. */
export interface WebSpot {
  /** The objects of the two outlines, in order; one object twice for two outlines of it. */
  readonly ids: readonly [Id, Id];
  /** How wide it is at the narrowest place found, in mm. */
  readonly width: number;
  /** The middle of that place. */
  readonly at: Point;
}

/** The signed area of a closed outline: more than 0 where it turns from x towards y. */
function signedArea(points: readonly Point[]): number {
  let twice = 0;
  points.forEach(([x, y], at) => {
    const [nx, ny] = points[(at + 1) % points.length] as Point;
    twice += x * ny - nx * y;
  });
  return twice / 2;
}

/** How many cells of Around the box of an outline covers each way, about, at most. */
const MOST_ACROSS = 250;

/** The box of an outline: its least and its greatest x and y. */
type Bounds = readonly [number, number, number, number];

/**
 * The closed outlines around a point, found by the boxes of their points in a grid of
 * cells, so that a design of many outlines asks only those nearby. The cells are as
 * large as given, or larger where the design is, so that no box covers more than about
 * MOST_ACROSS of them each way.
 */
class Around {
  readonly #cells = new Map<number, number[]>();
  readonly #boxes: readonly Bounds[];
  readonly #lines: readonly Line[];
  readonly #size: number;

  constructor(lines: readonly Line[], least: number) {
    this.#lines = lines;
    this.#boxes = lines.map(({ points }) =>
      points.reduce<Bounds>(
        ([x0, y0, x1, y1], [x, y]) => [
          Math.min(x0, x),
          Math.min(y0, y),
          Math.max(x1, x),
          Math.max(y1, y),
        ],
        [Infinity, Infinity, -Infinity, -Infinity],
      ),
    );
    const size = this.#boxes.reduce(
      (most, [x0, y0, x1, y1]) =>
        Math.max(most, (x1 - x0) / MOST_ACROSS, (y1 - y0) / MOST_ACROSS),
      least,
    );
    this.#size = size;
    this.#boxes.forEach(([x0, y0, x1, y1], index) => {
      for (let cx = Math.floor(x0 / size); cx <= x1 / size; cx += 1) {
        for (let cy = Math.floor(y0 / size); cy <= y1 / size; cy += 1) {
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

  /**
   * How many of the outlines other than one hold its first point inside them, which
   * lies in a cell of its own box.
   */
  around(line: number): number {
    const point = (this.#lines[line] as Line).points[0] as Point;
    const [x, y] = point;
    const near = this.#cells.get(
      cellKey(Math.floor(x / this.#size), Math.floor(y / this.#size)),
    ) as number[];
    return near.filter((index) => {
      const [x0, y0, x1, y1] = this.#boxes[index] as Bounds;
      return (
        index !== line &&
        x >= x0 &&
        x <= x1 &&
        y >= y0 &&
        y <= y1 &&
        inZone([(this.#lines[index] as Line).points], point)
      );
    }).length;
  }
}

/**
 * The thin webs of material between closed outlines, narrower than the width: a point of
 * an outline from which another outline lies nearer than the width across the line, on
 * the side of the material, as between a hole and the edge of its part or between two
 * holes. Material lies inside an outline that an even number of others hold, as a part,
 * and outside one that an odd number hold, as a hole, by the rule of even and odd: a gap
 * between two parts, or between a part and the edge of the hole that it lies in, is no
 * web. Where the same outline comes first across, as over a tooth or a finger, the place
 * is a detail of its part and no web of two outlines either; outlines that touch are left
 * to the other checks. For each pair of objects the narrowest place found, in the order
 * of the lines. In plain numbers, as it runs for every point and the segments near it.
 */
export function webSpots(lines: readonly Line[], width: number): WebSpot[] {
  const closed = lines.filter((line) => line.closed && line.points.length > 2);
  const segments = segmentsOf(closed);
  const total = segments.reduce((sum, each) => sum + each.length, 0);
  // A point every quarter width along each outline, fewer in a large design.
  const step = Math.max(width / 4, total / MOST_SAMPLES);
  const grid = new Grid(segments, Math.max(1, width * 2), width);
  const ends = endsOf(segments);
  // The side of each outline where its material lies, 1 for its left, -1 for its
  // right: inside it where an even number of other outlines hold it, else outside.
  const around = new Around(closed, Math.max(10, width * 4));
  const sides = closed.map((line, index) => {
    const inward = around.around(index) % 2 === 0 ? 1 : -1;
    return signedArea(line.points) > 0 ? inward : -inward;
  });
  const square = width * width;
  const narrowest = new Map<string, WebSpot>();
  for (const segment of segments) {
    const [fromX, fromY] = segment.from;
    const dx = segment.to[0] - fromX;
    const dy = segment.to[1] - fromY;
    const length = segment.length;
    const side = sides[segment.line] as number;
    // The points of the outline a step apart that lie on this segment.
    for (
      let index = Math.max(0, Math.ceil((segment.along - step / 2) / step));
      (index + 0.5) * step < segment.along + length;
      index += 1
    ) {
      const share = ((index + 0.5) * step - segment.along) / length;
      const x = fromX + dx * share;
      const y = fromY + dy * share;
      // The nearest point across on the side of the material, and its segment.
      let least = square;
      let limit = width + HAIR;
      let nearest = -1;
      let nearX = 0;
      let nearY = 0;
      for (const other of grid.near(x, y)) {
        const ax = ends[other * 4] as number;
        const ay = ends[other * 4 + 1] as number;
        const bx = ends[other * 4 + 2] as number;
        const by = ends[other * 4 + 3] as number;
        // Both ends further to one side than the nearest found: so is its nearest point.
        if (beyond(x, ax, bx, limit) || beyond(y, ay, by, limit)) {
          continue;
        }
        const ex = bx - ax;
        const ey = by - ay;
        const along = Math.max(
          0,
          Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)),
        );
        const vx = ax + ex * along - x;
        const vy = ay + ey * along - y;
        const distance = vx * vx + vy * vy;
        const dot = vx * dx + vy * dy;
        // Only across the line, on the side of the material, as over a web: along it,
        // as where the line of another object meets it, the points nearby are as near
        // as they come.
        if (
          distance < least &&
          distance >= SAME * SAME &&
          (dx * vy - dy * vx) * side > 0 &&
          dot * dot < 0.25 * distance * length * length
        ) {
          least = distance;
          limit = Math.sqrt(least) + HAIR;
          nearest = other;
          nearX = x + vx;
          nearY = y + vy;
        }
      }
      const found = grid.segments[nearest];
      // Across a narrow place of the same outline lies no web of two.
      if (found === undefined || found.line === segment.line) {
        continue;
      }
      const ids: [Id, Id] =
        segment.id <= found.id
          ? [segment.id, found.id]
          : [found.id, segment.id];
      const key = `${ids[0]}\n${ids[1]}`;
      const distance = Math.sqrt(least);
      if ((narrowest.get(key)?.width ?? width) > distance) {
        narrowest.set(key, {
          ids,
          width: distance,
          at: middle([x, y], [nearX, nearY]),
        });
      }
    }
  }
  const order = firstLines(lines);
  // The first line of either object first.
  const first = (spot: WebSpot) =>
    Math.min(
      order.get(spot.ids[0]) as number,
      order.get(spot.ids[1]) as number,
    );
  return [...narrowest.values()].sort((a, b) => first(a) - first(b));
}

/** An outline of an object of a part, such as a group, which other parts keep apart from. */
export interface PartLine extends Line {
  /** The part that the object belongs to: its group, or the object alone. */
  readonly part: string;
}

/** How near two objects of different parts come: their ids, how far apart, and where. */
export interface Approach {
  readonly ids: readonly [Id, Id];
  /** The least distance in mm, 0 where their lines meet. */
  readonly distance: number;
  /** Whether their lines cross, each through the other. */
  readonly crossing: boolean;
  /** The middle between the nearest points, or a point where they cross. */
  readonly at: Point;
}

/**
 * The nearest points of two segments, and how far apart they are; 0 at a point where
 * they cross. In plain numbers, as it runs for every pair of segments near each other.
 */
function segmentGap(
  p: Point,
  q: Point,
  r: Point,
  s: Point,
): { distance: number; at: Point; crossing: boolean } {
  if (crosses([p, q], [r, s])) {
    return { distance: 0, at: crossingPoint(p, q, r, s), crossing: true };
  }
  // The square of the least distance of an end of one to the other, and its points.
  let least = Number.POSITIVE_INFINITY;
  let x = 0;
  let y = 0;
  const towards = (point: Point, from: Point, to: Point) => {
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
    const nx = from[0] + dx * share;
    const ny = from[1] + dy * share;
    const square = (nx - point[0]) ** 2 + (ny - point[1]) ** 2;
    if (square < least) {
      least = square;
      x = (point[0] + nx) / 2;
      y = (point[1] + ny) / 2;
    }
  };
  towards(p, r, s);
  towards(q, r, s);
  towards(r, p, q);
  towards(s, p, q);
  return { distance: Math.sqrt(least), at: [x, y], crossing: false };
}

/** Whether the boxes of two segments lie further apart than a distance, in x or in y. */
function apart(a: Segment, b: Segment, distance: number): boolean {
  return (
    Math.min(a.from[0], a.to[0]) - Math.max(b.from[0], b.to[0]) > distance ||
    Math.min(b.from[0], b.to[0]) - Math.max(a.from[0], a.to[0]) > distance ||
    Math.min(a.from[1], a.to[1]) - Math.max(b.from[1], b.to[1]) > distance ||
    Math.min(b.from[1], b.to[1]) - Math.max(a.from[1], a.to[1]) > distance
  );
}

/** An outline that meetings takes: its part, and whether its crossings count. */
export interface MeetLine extends Line {
  /** The part that it belongs to, or null for an outline that only crosses others. */
  readonly part: string | null;
  /** Whether it is a closed outline to cut, whose crossings with others count. */
  readonly crossable: boolean;
}

/** Where outlines meet, as meetings finds them. */
export interface Meetings {
  /** The pairs of objects whose crossable outlines cross, each with a point where they do. */
  readonly crossings: Spot[];
  /**
   * How near the objects of different parts come, for those nearer than the reach,
   * other than those whose crossable outlines cross.
   */
  readonly approaches: Approach[];
}

/**
 * Where outlines meet. First the pairs of objects whose closed outlines to cut cross,
 * each with a point where they do, on a grid as fine as their segments need. Then for
 * each other pair of objects of different parts whose lines come nearer than the reach,
 * how near they come and where: 0 where they cross, at a point where they do. The grid
 * of this second pass takes only the segments that come near an object of another part
 * that they don't cross already, as most segments of parts laid on each other don't.
 * Lines of one part, such as a sign with its holes and its text, never count against
 * each other.
 */
export function meetings(lines: readonly MeetLine[], reach: number): Meetings {
  const segments = segmentsOf(lines);
  // The objects and the parts by number, so that a pair has a number of its own, not a
  // string; -1 for an outline of no part.
  const numbers = new Map<Id, number>();
  const parts = new Map<string, number>();
  const numberOf = new Int32Array(lines.length);
  const partOf = new Int32Array(lines.length);
  lines.forEach((line, index) => {
    if (!numbers.has(line.id)) {
      numbers.set(line.id, numbers.size);
    }
    numberOf[index] = numbers.get(line.id) as number;
    if (line.part !== null && !parts.has(line.part)) {
      parts.set(line.part, parts.size);
    }
    partOf[index] = line.part === null ? -1 : (parts.get(line.part) as number);
  });
  const count = numbers.size;
  const pairKey = (one: number, two: number) =>
    one < two ? one * count + two : two * count + one;
  const keyOf = (a: Segment, b: Segment) =>
    pairKey(numberOf[a.line] as number, numberOf[b.line] as number);
  // The outlines to cut that cross, the first place found of each pair of objects.
  const crossed = new Map<number, Spot>();
  const sharp = segments.filter(
    (segment) => (lines[segment.line] as MeetLine).crossable,
  );
  new Grid(sharp, 5, 0).forEachPair(HAIR, (i, j) => {
    const a = sharp[i] as Segment;
    const b = sharp[j] as Segment;
    const key = keyOf(a, b);
    // Segments whose boxes lie apart don't cross, and most in a cell don't meet.
    if (
      !crossed.has(key) &&
      !apart(a, b, HAIR) &&
      crosses([a.from, a.to], [b.from, b.to])
    ) {
      crossed.set(key, {
        ids: pairOf(a.id, b.id),
        at: crossingPoint(a.from, a.to, b.from, b.to),
      });
    }
  });
  // The box of each object of a part, its part, and its segments.
  const left = new Float64Array(count).fill(Infinity);
  const right = new Float64Array(count).fill(-Infinity);
  const top = new Float64Array(count).fill(Infinity);
  const bottom = new Float64Array(count).fill(-Infinity);
  const partOfObject = new Int32Array(count);
  const own = new Map<number, Segment[]>();
  for (const segment of segments) {
    const { line, from, to } = segment;
    const part = partOf[line] as number;
    if (part < 0) {
      continue;
    }
    const object = numberOf[line] as number;
    partOfObject[object] = part;
    left[object] = Math.min(left[object] as number, from[0], to[0]);
    right[object] = Math.max(right[object] as number, from[0], to[0]);
    top[object] = Math.min(top[object] as number, from[1], to[1]);
    bottom[object] = Math.max(bottom[object] as number, from[1], to[1]);
    const list = own.get(object);
    if (list) {
      list.push(segment);
    } else {
      own.set(object, [segment]);
    }
  }
  // Whether a segment comes within the reach of the box of an object.
  const close = ({ from, to }: Segment, object: number) =>
    Math.min(from[0], to[0]) - (right[object] as number) <= reach &&
    (left[object] as number) - Math.max(from[0], to[0]) <= reach &&
    Math.min(from[1], to[1]) - (bottom[object] as number) <= reach &&
    (top[object] as number) - Math.max(from[1], to[1]) <= reach;
  // Each pair of objects of different parts whose boxes come within the reach of each
  // other and that don't cross, with the segments of each near the box of the other.
  const nearest: Approach[] = [];
  const order = [...own.keys()].sort(
    (one, two) => (left[one] as number) - (left[two] as number),
  );
  order.forEach((one, index) => {
    for (let next = index + 1; next < order.length; next += 1) {
      const two = order[next] as number;
      // In the order of their left edges, those further right come no nearer.
      if ((left[two] as number) - (right[one] as number) > reach) {
        break;
      }
      if (
        partOfObject[one] === partOfObject[two] ||
        (top[two] as number) - (bottom[one] as number) > reach ||
        (top[one] as number) - (bottom[two] as number) > reach ||
        crossed.has(pairKey(one, two))
      ) {
        continue;
      }
      const ones = own.get(one) as Segment[];
      const twos = own.get(two) as Segment[];
      const gap = nearestGap(
        [
          ...ones.filter((segment) => close(segment, two)),
          ...twos.filter((segment) => close(segment, one)),
        ],
        reach,
      );
      if (gap) {
        nearest.push({
          ids: pairOf((ones[0] as Segment).id, (twos[0] as Segment).id),
          ...gap,
        });
      }
    }
  });
  return { crossings: [...crossed.values()], approaches: nearest };
}

/**
 * How near the segments of two objects come, where nearer than the reach, on a grid of
 * their own: 0 where they cross, at a point where they do. In plain numbers, with few
 * branches, as it runs for every pair of their segments near each other.
 */
function nearestGap(
  segments: readonly Segment[],
  reach: number,
): Omit<Approach, "ids"> | null {
  let best: Omit<Approach, "ids"> | null = null;
  new Grid(segments, Math.max(1, reach * 4), reach).forEachPair(
    reach,
    (i, j) => {
      const a = segments[i] as Segment;
      const b = segments[j] as Segment;
      // Boxes further apart than the reach, or than the nearest found, come no nearer;
      // and a crossing found is as near as they come.
      if (best?.crossing || apart(a, b, best ? best.distance : reach)) {
        return;
      }
      const gap = segmentGap(a.from, a.to, b.from, b.to);
      if (
        gap.distance < reach &&
        (best === null || gap.crossing || gap.distance < best.distance)
      ) {
        best = gap;
      }
    },
  );
  return best;
}

/** Two ids in their order. */
function pairOf(one: Id, two: Id): [Id, Id] {
  return one < two ? [one, two] : [two, one];
}

/** The pairs of objects whose closed outlines cross each other, as meetings finds them. */
export function crossings(lines: readonly Line[]): [Id, Id][] {
  return meetings(
    lines.map((line) => ({ ...line, part: null, crossable: line.closed })),
    0,
  ).crossings.map((spot) => [...spot.ids]);
}

/**
 * For each pair of objects of different parts whose lines come nearer than the reach,
 * how near they come and where, as meetings finds them.
 */
export function approaches(
  lines: readonly PartLine[],
  reach: number,
): Approach[] {
  return meetings(
    lines.map((line) => ({ ...line, crossable: false })),
    reach,
  ).approaches;
}

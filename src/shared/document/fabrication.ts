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
  const total = segments.reduce(
    (sum, each) =>
      sum + Math.hypot(each.to[0] - each.from[0], each.to[1] - each.from[1]),
    0,
  );
  // A point every half width, fewer in a large design.
  const step = Math.max(width / 2, total / MOST_SAMPLES);
  const grid = new Grid(segments, Math.max(1, width * 4), width);
  const found = new Map<Id, NarrowSpot>();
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
        const spot = middle(point, at);
        found.set(segment.id, { id: segment.id, other: near.id, at: spot });
        if (!found.has(near.id)) {
          found.set(near.id, { id: near.id, other: segment.id, at: spot });
        }
        break;
      }
    }
  }
  const order = lines.map((line) => line.id);
  return [...found.values()].sort(
    (a, b) => order.indexOf(a.id) - order.indexOf(b.id),
  );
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
  new Grid(sharp, 5, 0).forEachPair((i, j) => {
    const a = sharp[i] as Segment;
    const b = sharp[j] as Segment;
    const key = keyOf(a, b);
    if (!crossed.has(key) && crosses([a.from, a.to], [b.from, b.to])) {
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
  new Grid(segments, Math.max(1, reach * 4), reach).forEachPair((i, j) => {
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
  });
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

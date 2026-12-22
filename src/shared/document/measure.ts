/**
 * Measuring a drawing as a workshop does: the box of what is drawn, by its outline and
 * not by the handles of its curves; the diameter of a round part, by the circle that
 * fits its largest outline best, which a hanger on top of a bauble doesn't sway; how far
 * apart two parts are, outline to outline and middle to middle; and the largest empty
 * rectangle of a plate, the rest of the material that the next job can take. Plain
 * functions, for the chat and the inspector alike.
 */

import { zoneTestOf } from "./bed.ts";
import { polylines } from "./dxf.ts";
import { FREE_CELLS, outlinesOfObject, plateGrid } from "./free-place.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  plateArtboard,
} from "./model.ts";
import { type Named, namedOf, partsOf } from "./refs.ts";
import {
  type Bounds,
  boundsOf,
  type Outlines,
  ownOutlines,
  type Point,
  SegmentGrid,
  segmentDistance,
  segmentsOf,
} from "./region.ts";

export type { Bounds };
export { FREE_CELLS, outlinesOfObject };

/** The outlines of objects together. */
function outlinesOfObjects(objects: readonly DrawObject[]): Outlines {
  const all = objects.map(outlinesOfObject);
  return {
    loops: all.flatMap((each) => each.loops),
    lines: all.flatMap((each) => each.lines),
  };
}

/** The objects of ids, without those that aren't there. */
function objectsOf(document: Document, ids: readonly Id[]): DrawObject[] {
  const objects: DrawObject[] = [];
  for (const id of ids) {
    const object = document.objects[id];
    if (object) {
      objects.push(object);
    }
  }
  return objects;
}

/**
 * The box of what an object draws on the artboard, in mm: by the points of its outline,
 * so that the handles of a curve, which reach beyond it, don't count; that of an
 * ellipse exactly, as its points come every quarter of a mm. Null for a text without
 * its outline yet.
 */
export function outlineBox(object: DrawObject): Bounds | null {
  if (outlineBoxes.has(object)) {
    return outlineBoxes.get(object) as Bounds | null;
  }
  const box = outlineBoxAnew(object);
  outlineBoxes.set(object, box);
  return box;
}

/**
 * The box of each object as outlineBox found it, which never changes for the same
 * object: the box around the parts of a drawing, for its price at every step, took a
 * third of a second for 10,000 objects, most of it for those turned.
 */
const outlineBoxes = new WeakMap<DrawObject, Bounds | null>();

function outlineBoxAnew(object: DrawObject): Bounds | null {
  const [a, b, c, d, e, f] = object.transform;
  if (object.kind === "ellipse") {
    const across = Math.hypot(a * object.radiusX, c * object.radiusY);
    const down = Math.hypot(b * object.radiusX, d * object.radiusY);
    return { x: e - across, y: f - down, width: 2 * across, height: 2 * down };
  }
  // A path or a text that is moved or scaled but not turned: the edges of its outline in
  // its own coordinates, kept for its data, moved and scaled as each point would be, so
  // that a selection of thousands of paths is measured at once, to the same numbers.
  if (
    (object.kind === "path" || object.kind === "text") &&
    b === 0 &&
    c === 0
  ) {
    const edges = ownEdges(object);
    if (!edges) {
      return null;
    }
    const [left, top, right, bottom] = edges;
    const [x0, x1] = [a * left + e, a * right + e];
    const [y0, y1] = [d * top + f, d * bottom + f];
    const x = Math.min(x0, x1);
    const y = Math.min(y0, y1);
    return { x, y, width: Math.max(x0, x1) - x, height: Math.max(y0, y1) - y };
  }
  const { loops, lines } = outlinesOfObject(object);
  return boundsOf([...loops, ...lines]);
}

/** The edges of the outlines of a path or a text in their own coordinates, by its polylines. */
const ownEdgesOf = new WeakMap<
  object,
  readonly [number, number, number, number] | null
>();
function ownEdges(
  object: DrawObject,
): readonly [number, number, number, number] | null {
  const lines = polylines(object);
  if (!lines) {
    return null;
  }
  // The polylines of the same data at the same size are the same, as dxf.ts keeps them.
  const known = ownEdgesOf.get(lines);
  if (known !== undefined) {
    return known;
  }
  let [left, top] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  let [right, bottom] = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const { points } of ownOutlines(object)) {
    for (const [x, y] of points) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  const edges =
    left === Number.POSITIVE_INFINITY
      ? null
      : ([left, top, right, bottom] as const);
  ownEdgesOf.set(lines, edges);
  return edges;
}

/** The box of what objects draw together, such as the shapes of a file; null where none draws. */
export function boxOfObjects(objects: readonly DrawObject[]): Bounds | null {
  // The corners of each box in turn, as boundsOf takes them, without a list of each.
  let [left, top] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  let [right, bottom] = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const object of objects) {
    const box = outlineBox(object);
    if (box) {
      for (const [x, y] of [
        [box.x, box.y],
        [box.x + box.width, box.y + box.height],
      ] as const) {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
    }
  }
  return left === Number.POSITIVE_INFINITY
    ? null
    : { x: left, y: top, width: right - left, height: bottom - top };
}

/** The box of what objects of a document draw together; null where none draws. */
export function boxOfIds(
  document: Document,
  ids: readonly Id[],
): Bounds | null {
  return boxOfObjects(objectsOf(document, ids));
}

/** A round part: the middle and the diameter of the circle that fits it, and how well. */
export interface Round {
  readonly centre: Point;
  readonly diameter: number;
  /** The share of its outline within 1 % of the radius from the circle, from 0 to 1. */
  readonly roundness: number;
}

/** The least roundness of a part that counts as round, such as a bauble with its hanger. */
export const ROUND = 0.6;

/** How many points of an outline the circle is fitted to. */
const FIT_POINTS = 720;

/** The area of a loop, whichever way it turns. */
function areaOf(loop: readonly Point[]): number {
  let twice = 0;
  loop.forEach(([x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length] as Point;
    twice += x * ny - nx * y;
  });
  return Math.abs(twice) / 2;
}

/** Points evenly along a closed loop, by its length, so that dense curves don't weigh more. */
function evenly(loop: readonly Point[], count: number): Point[] {
  const sides = loop.map((from, at) => {
    const to = loop[(at + 1) % loop.length] as Point;
    return Math.hypot(to[0] - from[0], to[1] - from[1]);
  });
  const length = sides.reduce((sum, side) => sum + side, 0);
  const points: Point[] = [];
  let side = 0;
  let before = 0;
  for (let at = 0; at < count; at += 1) {
    const along = (length * at) / count;
    while (before + (sides[side] as number) < along) {
      before += sides[side] as number;
      side += 1;
    }
    const from = loop[side] as Point;
    const to = loop[(side + 1) % loop.length] as Point;
    const share = (along - before) / ((sides[side] as number) || 1);
    points.push([
      from[0] + (to[0] - from[0]) * share,
      from[1] + (to[1] - from[1]) * share,
    ]);
  }
  return points;
}

/** A circle: its middle and its radius, in mm. */
export interface Circle {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
}

/**
 * The circle that fits points best, as the sum of the squares of how far they lie off
 * it, without their roots (Kåsa); null for points on a line.
 */
export function fitCircle(points: readonly Point[]): Circle | null {
  const n = points.length;
  const mx = points.reduce((sum, [x]) => sum + x, 0) / n;
  const my = points.reduce((sum, [, y]) => sum + y, 0) / n;
  let [suu, svv, suv, suuu, svvv, suvv, svuu] = [0, 0, 0, 0, 0, 0, 0];
  for (const [x, y] of points) {
    const [u, v] = [x - mx, y - my];
    suu += u * u;
    svv += v * v;
    suv += u * v;
    suuu += u * u * u;
    svvv += v * v * v;
    suvv += u * v * v;
    svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (!(Math.abs(det) > 1e-12 * Math.max(1, suu * svv))) {
    return null;
  }
  // The middle in the frame of the mean, from u² + v² - 2·a·u - 2·b·v = c.
  const right1 = (suuu + suvv) / 2;
  const right2 = (svvv + svuu) / 2;
  const a = (right1 * svv - right2 * suv) / det;
  const b = (right2 * suu - right1 * suv) / det;
  const r = Math.sqrt(a * a + b * b + (suu + svv) / n);
  return { cx: a + mx, cy: b + my, r };
}

/** The median of numbers. */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((one, two) => one - two);
  return sorted[Math.floor(sorted.length / 2)] as number;
}

/**
 * The circle fitted again to those points that lie near a circle, at most three times
 * as far off it as the median of them, so that what sticks out leaves it; the circle
 * as it was where those points lie on a line.
 */
export function refit(points: readonly Point[], circle: Circle): Circle {
  const { cx, cy, r } = circle;
  const off = points.map(([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - r));
  const tolerance = Math.max(3 * median(off), 0.001 * r);
  return (
    fitCircle(points.filter((_, at) => (off[at] as number) <= tolerance)) ??
    circle
  );
}

/** How often the circle of an outline is fitted again to the points near it. */
const REFITS = 8;

/**
 * The circle of a closed outline, fitted again to the points near it a few times, so
 * that what sticks out, such as the hanger of a bauble, doesn't sway it; null for an
 * outline on a line.
 */
export function roundOfLoop(loop: readonly Point[]): Round | null {
  const points = evenly(loop, FIT_POINTS);
  const first = fitCircle(points);
  if (!first) {
    return null;
  }
  let circle = first;
  for (let round = 0; round < REFITS; round += 1) {
    circle = refit(points, circle);
  }
  const { cx, cy, r } = circle;
  const on = points.filter(
    ([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - r) <= 0.01 * r,
  ).length;
  return {
    centre: [cx, cy],
    diameter: 2 * r,
    roundness: on / points.length,
  };
}

/** The round part of objects of a document: the circle of their largest closed outline; null without one. */
export function roundOf(document: Document, ids: readonly Id[]): Round | null {
  return roundOfObjects(objectsOf(document, ids));
}

/** What roundSelected found for each document, by the ids of the selection. */
const roundKnown = new WeakMap<Document, Map<string, Round | null>>();

/**
 * The round part of a selection, as the inspector shows its diameter: null where it
 * has none, or one less round than ROUND. Kept for each document, as the inspector
 * asks again at each change of the window.
 */
export function roundSelected(
  document: Document,
  ids: readonly Id[],
): Round | null {
  const known = roundKnown.get(document) ?? new Map<string, Round | null>();
  roundKnown.set(document, known);
  const key = ids.join(" ");
  if (!known.has(key)) {
    const round = roundOf(document, ids);
    known.set(key, round && round.roundness >= ROUND ? round : null);
  }
  return known.get(key) as Round | null;
}

/** The round part of objects, such as the shapes of a file: the circle of their largest closed outline; null without one. */
export function roundOfObjects(objects: readonly DrawObject[]): Round | null {
  const { loops } = outlinesOfObjects(objects);
  const largest = loops
    .filter((loop) => loop.length >= 3)
    .reduce<readonly Point[] | null>(
      (best, loop) => (!best || areaOf(loop) > areaOf(best) ? loop : best),
      null,
    );
  return largest ? roundOfLoop(largest) : null;
}

/** How far apart two parts are. */
export interface Apart {
  /** The least distance from an outline of one to one of the other, in mm; 0 where they cross. */
  readonly outline: number;
  /** The distance between the middles of their boxes, and across and down from the first. */
  readonly centres: number;
  readonly dx: number;
  readonly dy: number;
  /** Whether they overlap: their outlines cross, or one lies inside the other. */
  readonly overlap: boolean;
}

/** The box of a segment. */
function boxOfSegment([a, b]: readonly [Point, Point]): Bounds {
  const [x, y] = [Math.min(a[0], b[0]), Math.min(a[1], b[1])];
  return {
    x,
    y,
    width: Math.max(a[0], b[0]) - x,
    height: Math.max(a[1], b[1]) - y,
  };
}

/** How far two boxes lie apart, 0 where they meet: what they hold is no nearer. */
function boxGap(one: Bounds, other: Bounds): number {
  return Math.hypot(
    Math.max(other.x - one.x - one.width, one.x - other.x - other.width, 0),
    Math.max(other.y - one.y - one.height, one.y - other.y - other.height, 0),
  );
}

/** At most so many of the points of segments, evenly, for a first guess. */
function some(segments: readonly [Point, Point][], count: number): Point[] {
  const step = Math.max(1, Math.floor(segments.length / count));
  return segments.filter((_, at) => at % step === 0).map(([a]) => a);
}

/** An object of a part with its box, and its outlines once they are asked for. */
class Shape {
  readonly object: DrawObject;
  readonly box: Bounds;
  #outlines: Outlines | undefined;
  #segments: [Point, Point][] | undefined;

  constructor(object: DrawObject, box: Bounds) {
    this.object = object;
    this.box = box;
  }

  get outlines(): Outlines {
    this.#outlines ??= outlinesOfObject(this.object);
    return this.#outlines;
  }

  get segments(): [Point, Point][] {
    this.#segments ??= segmentsOf(this.outlines);
    return this.#segments;
  }

  /** Whether an outline of another begins inside, its holes left out. */
  holds(other: Shape): boolean {
    const { loops } = this.outlines;
    const inside = zoneTestOf(loops);
    return (
      loops.length > 0 &&
      [...other.outlines.loops, ...other.outlines.lines].some((line) =>
        inside(line[0] as Point),
      )
    );
  }
}

/** The objects of ids that draw something, with their boxes. */
function shapesOf(document: Document, ids: readonly Id[]): Shape[] {
  return objectsOf(document, ids).flatMap((object) => {
    const box = outlineBox(object);
    return box ? [new Shape(object, box)] : [];
  });
}

/** The most pairs of segments that are measured one by one rather than by a grid. */
const FEW_PAIRS = 5000;

/**
 * The least distance between the outlines of two shapes where it is less than the best
 * so far, else the best: by those of their segments that lie as near to the box of the
 * other.
 */
function nearer(one: Shape, other: Shape, before: number): number {
  let best = before;
  if (best === Number.POSITIVE_INFINITY) {
    // A first guess from some of their points, which the least distance doesn't exceed.
    const near = some(other.segments, 200);
    for (const [x, y] of some(one.segments, 200)) {
      for (const [u, v] of near) {
        best = Math.min(best, Math.hypot(u - x, v - y));
      }
    }
  }
  const within = (from: Shape, to: Shape) =>
    from.segments
      .map((segment) => ({
        segment,
        gap: boxGap(boxOfSegment(segment), to.box),
      }))
      .filter(({ gap }) => gap <= best)
      .sort((a, b) => a.gap - b.gap);
  const [own, theirs] = [within(one, other), within(other, one)];
  const grid =
    own.length * theirs.length > FEW_PAIRS
      ? new SegmentGrid(
          theirs.map(({ segment }) => segment),
          Math.max(best / 2, Math.max(other.box.width, other.box.height) / 64),
        )
      : null;
  for (const { segment, gap } of own) {
    if (gap > best || best === 0) {
      break;
    }
    if (grid) {
      best = Math.min(best, grid.distance(...segment, best));
      continue;
    }
    for (const { segment: their, gap: far } of theirs) {
      if (far > best) {
        break;
      }
      best = Math.min(best, segmentDistance(...segment, ...their));
    }
  }
  return best;
}

/** Into how many cells the longer side of a part is cut, to find its shapes near a box. */
const SHAPE_CELLS = 32;

/** The shapes of a part by the cells that their boxes lie in, so that those near a box are found at once. */
class ShapeGrid {
  readonly #cells = new Map<number, Shape[]>();
  readonly #box: Bounds;
  readonly #cell: number;

  constructor(shapes: readonly Shape[], box: Bounds) {
    this.#box = box;
    // A part that is one point has one cell.
    this.#cell = Math.max(box.width, box.height, 1e-9) / SHAPE_CELLS;
    for (const shape of shapes) {
      for (const key of this.#keys(shape.box, 0)) {
        const cell = this.#cells.get(key);
        if (cell) {
          cell.push(shape);
        } else {
          this.#cells.set(key, [shape]);
        }
      }
    }
  }

  /** The numbers of the cells that a box, grown by a reach, lies in. */
  *#keys(box: Bounds, reach: number): Generator<number> {
    const cell = (value: number) =>
      Math.min(SHAPE_CELLS, Math.max(0, Math.floor(value / this.#cell)));
    const [x, y] = [box.x - this.#box.x, box.y - this.#box.y];
    for (
      let row = cell(y - reach);
      row <= cell(y + box.height + reach);
      row += 1
    ) {
      for (
        let column = cell(x - reach);
        column <= cell(x + box.width + reach);
        column += 1
      ) {
        yield row * (SHAPE_CELLS + 1) + column;
      }
    }
  }

  /** The shapes whose boxes may lie within a reach of a box. */
  near(box: Bounds, reach: number): Set<Shape> {
    const found = new Set<Shape>();
    for (const key of this.#keys(box, reach)) {
      for (const shape of this.#cells.get(key) ?? []) {
        found.add(shape);
      }
    }
    return found;
  }
}

/**
 * How far apart two parts are, each the objects named: the least distance between their
 * outlines, which a nesting gap is, and between the middles of their boxes; null where
 * either draws nothing. The inspector asks it at every step for a selection of two
 * groups, of thousands of shapes each: so only those shapes are measured whose boxes lie
 * nearer than the best found, from the nearest on, and whether one part lies in the other
 * is asked only where no outline crosses, of the shapes whose boxes meet.
 */
export function apart(
  document: Document,
  one: readonly Id[],
  other: readonly Id[],
): Apart | null {
  const first = shapesOf(document, one);
  const second = shapesOf(document, other);
  const boxA = boxOfObjects(first.map(({ object }) => object));
  const boxB = boxOfObjects(second.map(({ object }) => object));
  if (!boxA || !boxB) {
    return null;
  }
  const dx = boxB.x + boxB.width / 2 - (boxA.x + boxA.width / 2);
  const dy = boxB.y + boxB.height / 2 - (boxA.y + boxA.height / 2);
  const order = first
    .map((shape) => ({ shape, gap: boxGap(shape.box, boxB) }))
    .sort((a, b) => a.gap - b.gap);
  const nearest = (order[0] as (typeof order)[number]).shape;
  let best = nearer(
    nearest,
    second.reduce((least, shape) =>
      boxGap(shape.box, nearest.box) < boxGap(least.box, nearest.box)
        ? shape
        : least,
    ),
    Number.POSITIVE_INFINITY,
  );
  const grid = new ShapeGrid(second, boxB);
  let inside = false;
  for (const { shape, gap } of order) {
    if (gap > best || best === 0) {
      break;
    }
    for (const near of grid.near(shape.box, best)) {
      const between = boxGap(shape.box, near.box);
      if (between > best) {
        continue;
      }
      best = nearer(shape, near, best);
      if (best === 0) {
        break;
      }
      // One in the other: each object tells for itself, as a plaque and the frame that is
      // engraved on it are two outlines round what lies on them, not one and its hole.
      inside ||= between === 0 && (near.holds(shape) || shape.holds(near));
    }
  }
  return {
    outline: best,
    centres: Math.hypot(dx, dy),
    dx,
    dy,
    overlap: best === 0 || inside,
  };
}

/** How far apart the two parts of selections were, for each document. */
const apartKnown = new WeakMap<Document, Map<string, Apart | null>>();

/**
 * How far apart a selection of two parts is, such as two objects or a group and an
 * object, which the inspector shows; null for fewer or more parts. Kept for each
 * document, as the inspector asks again at each change of the window.
 */
export function partsApart(
  document: Document,
  ids: readonly Id[],
): Apart | null {
  const known = apartKnown.get(document) ?? new Map<string, Apart | null>();
  apartKnown.set(document, known);
  const key = ids.join(" ");
  if (!known.has(key)) {
    const [one, other, ...more] = partsOf(document, ids);
    known.set(
      key,
      one && other && more.length === 0 ? apart(document, one, other) : null,
    );
  }
  return known.get(key) as Apart | null;
}

/** The largest empty rectangle of a plate, in mm on the canvas. */
export interface Free extends Bounds {
  /** The plate, counted from 0. */
  readonly plate: number;
  readonly area: number;
  /** Its share of the plate, from 0 to 1. */
  readonly share: number;
}

/**
 * The largest empty rectangle of a plate, upright, that nothing drawn there takes, and
 * on the plate of the bed within the zone of the material where it has one: the rest
 * that the next job can take. Found on cells of the plate, so to a cell's size, which
 * the plate's longer side over FREE_CELLS is; null where all of it is taken.
 */
export function freeRectangle(
  document: Document,
  plate: number,
  cells = FREE_CELLS,
): Free | null {
  const free = plateGrid(document, plate, cells).largest();
  if (!free) {
    return null;
  }
  const { width, height } = plateArtboard(document, plate);
  return {
    plate,
    ...free,
    area: free.width * free.height,
    share: (free.width * free.height) / (width * height),
  };
}

/** A length as the chat reads it: in mm to a hundredth. */
const hundredth = (value: number) => Math.round(value * 100) / 100 + 0;

/** A box as the chat reads it, in mm to a hundredth. */
export function boxReport(box: Bounds) {
  return {
    x: hundredth(box.x),
    y: hundredth(box.y),
    width: hundredth(box.width),
    height: hundredth(box.height),
  };
}

/** A round part as the chat reads it, or null for none. */
export function roundReport(round: Round | null) {
  return round
    ? {
        diameter: hundredth(round.diameter),
        roundness: Math.round(round.roundness * 100) / 100,
        centre: [hundredth(round.centre[0]), hundredth(round.centre[1])],
      }
    : { diameter: null };
}

/** What measure takes: whether to fit the diameters, and the plate whose free rectangle to find. */
export interface MeasureOptions {
  readonly diameter?: boolean | undefined;
  /** The plate, counted from 0. */
  readonly free?: number | undefined;
}

/**
 * The most boxes that one answer of the chat gives, about 8 kB: those of the 5,000 objects
 * of a traced drawing were 430 kB, more than an agent keeps in mind, for a question about
 * a few of them. The answer says how many more there are.
 */
export const LISTED_BOXES = 100;

/**
 * What the chat measures of what it names, each an object, a group or a layer: its
 * box, and where asked, its round part, of the first LISTED_BOXES; several also as one
 * box, two also how far apart they are; and where asked, the largest empty rectangle of
 * a plate.
 */
export function measureReport(
  document: Document,
  refs: readonly string[],
  options: MeasureOptions = {},
) {
  const parts = refs.map((ref) => namedOf(document, ref, { layers: true }));
  const measured = parts.slice(0, LISTED_BOXES).map((part) => {
    const box = boxOfIds(document, part.ids);
    return {
      name: part.name,
      id: part.id,
      ...(part.kind === "object"
        ? {}
        : { kind: part.kind, objects: part.ids.length }),
      ...(box ? boxReport(box) : { drawn: false }),
      ...(options.diameter && box
        ? roundReport(roundOf(document, part.ids))
        : {}),
    };
  });
  const all = boxOfIds(
    document,
    parts.flatMap((part) => part.ids),
  );
  const between =
    parts.length === 2
      ? apart(document, (parts[0] as Named).ids, (parts[1] as Named).ids)
      : null;
  const free =
    options.free === undefined ? null : freeRectangle(document, options.free);
  return {
    ...(refs.length > 0 ? { parts: measured } : {}),
    ...(parts.length > LISTED_BOXES
      ? { more: parts.length - LISTED_BOXES }
      : {}),
    ...(parts.length > 1 && all ? { together: boxReport(all) } : {}),
    ...(between
      ? {
          apart: {
            outline: hundredth(between.outline),
            centres: hundredth(between.centres),
            dx: hundredth(between.dx),
            dy: hundredth(between.dy),
            overlap: between.overlap,
          },
        }
      : {}),
    ...(options.free === undefined
      ? {}
      : {
          free: free
            ? {
                plate: free.plate + 1,
                ...boxReport(free),
                area: Math.round(free.area),
                share: Math.round(free.share * 1000) / 1000,
              }
            : null,
        }),
  };
}

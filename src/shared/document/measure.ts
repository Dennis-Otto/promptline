/**
 * Measuring a drawing as a workshop does: the box of what is drawn, by its outline and
 * not by the handles of its curves; the diameter of a round part, by the circle that
 * fits its largest outline best, which a hanger on top of a bauble doesn't sway; how far
 * apart two parts are, outline to outline and middle to middle; and the largest empty
 * rectangle of a plate, the rest of the material that the next job can take. Plain
 * functions, for the chat and the inspector alike.
 */

import { inZone } from "./bed.ts";
import { polylines } from "./dxf.ts";
import {
  bedPlate,
  type Document,
  type DrawObject,
  IDENTITY,
  type Id,
  plateLeft,
  plateTop,
  withoutHelpers,
} from "./model.ts";
import { plateObjects } from "./plates.ts";
import { type Named, namedOf, partsOf } from "./refs.ts";
import {
  type Bounds,
  boundsOf,
  moved,
  type Outlines,
  outlinesOf,
  type Point,
  SegmentGrid,
  segmentsOf,
} from "./region.ts";

export type { Bounds };

/** The outlines of an object on the artboard: a picture by its frame. */
export function outlinesOfObject(object: DrawObject): Outlines {
  if (object.kind === "image") {
    const corners: Point[] = [
      [0, 0],
      [object.width, 0],
      [object.width, object.height],
      [0, object.height],
    ];
    return {
      loops: [corners.map((corner) => moved(object.transform, corner))],
      lines: [],
    };
  }
  return outlinesOf(object);
}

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
  return ids.flatMap((id) => {
    const object = document.objects[id];
    return object ? [object] : [];
  });
}

/** The outlines of objects of a document together. */
function outlinesOfIds(document: Document, ids: readonly Id[]): Outlines {
  return outlinesOfObjects(objectsOf(document, ids));
}

/**
 * The box of what an object draws on the artboard, in mm: by the points of its outline,
 * so that the handles of a curve, which reach beyond it, don't count; that of an
 * ellipse exactly, as its points come every quarter of a mm. Null for a text without
 * its outline yet.
 */
export function outlineBox(object: DrawObject): Bounds | null {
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
  // The polylines of the same data are the same, as dxf.ts keeps them.
  const known = ownEdgesOf.get(lines);
  if (known !== undefined) {
    return known;
  }
  const own = outlinesOf({ ...object, transform: IDENTITY });
  let [left, top] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  let [right, bottom] = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const line of [...own.loops, ...own.lines]) {
    for (const [x, y] of line) {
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
  const boxes = objects.flatMap((object) => {
    const box = outlineBox(object);
    return box ? [box] : [];
  });
  return boundsOf(
    boxes.map(({ x, y, width, height }) => [
      [x, y],
      [x + width, y + height],
    ]),
  );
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

/** How far a segment lies from a box at least. */
function boxDistance([a, b]: readonly [Point, Point], box: Bounds): number {
  const dx = Math.max(
    box.x - Math.max(a[0], b[0]),
    Math.min(a[0], b[0]) - (box.x + box.width),
    0,
  );
  const dy = Math.max(
    box.y - Math.max(a[1], b[1]),
    Math.min(a[1], b[1]) - (box.y + box.height),
    0,
  );
  return Math.hypot(dx, dy);
}

/** At most so many of the points of segments, evenly, for a first guess. */
function some(segments: readonly [Point, Point][], count: number): Point[] {
  const step = Math.max(1, Math.floor(segments.length / count));
  return segments.filter((_, at) => at % step === 0).map(([a]) => a);
}

/**
 * How far apart two parts are, each the objects named: the least distance between their
 * outlines, which a nesting gap is, and between the middles of their boxes; null where
 * either draws nothing.
 */
export function apart(
  document: Document,
  one: readonly Id[],
  other: readonly Id[],
): Apart | null {
  const first = outlinesOfIds(document, one);
  const second = outlinesOfIds(document, other);
  const a = segmentsOf(first);
  const b = segmentsOf(second);
  const boxA = boundsOf([...first.loops, ...first.lines]);
  const boxB = boundsOf([...second.loops, ...second.lines]);
  if (!boxA || !boxB || a.length === 0 || b.length === 0) {
    return null;
  }
  const dx = boxB.x + boxB.width / 2 - (boxA.x + boxA.width / 2);
  const dy = boxB.y + boxB.height / 2 - (boxA.y + boxA.height / 2);
  // A first guess from some of their points, which the least distance doesn't exceed.
  const near = some(b, 200);
  let best = Math.min(
    ...some(a, 200).map(([x, y]) =>
      Math.min(...near.map(([u, v]) => Math.hypot(u - x, v - y))),
    ),
  );
  // Only the segments within that guess of the other part count.
  const own = a.filter((segment) => boxDistance(segment, boxB) <= best);
  const theirs = b.filter((segment) => boxDistance(segment, boxA) <= best);
  const grid = new SegmentGrid(
    theirs,
    Math.max(best / 2, Math.max(boxB.width, boxB.height) / 64),
  );
  for (const [from, to] of own) {
    best = Math.min(best, grid.distance(from, to, best));
    if (best === 0) {
      break;
    }
  }
  const inside =
    (second.loops.length > 0 &&
      [...first.loops, ...first.lines].some((line) =>
        inZone(second.loops, line[0] as Point),
      )) ||
    (first.loops.length > 0 &&
      [...second.loops, ...second.lines].some((line) =>
        inZone(first.loops, line[0] as Point),
      ));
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
  const parts = partsOf(document, ids);
  if (parts.length !== 2) {
    return null;
  }
  const known = apartKnown.get(document) ?? new Map<string, Apart | null>();
  apartKnown.set(document, known);
  const key = ids.join(" ");
  if (!known.has(key)) {
    known.set(key, apart(document, parts[0] as Id[], parts[1] as Id[]));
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

/** Into how many cells the longer side of a plate is cut, to find its empty rectangle. */
export const FREE_CELLS = 400;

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
  const view = withoutHelpers(document);
  const { width, height } = document.artboard;
  const left = plateLeft(document, plate);
  const top = plateTop(document, plate);
  const cell = Math.max(width, height) / cells;
  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const taken = new Uint8Array(columns * rows);
  const mark = (x: number, y: number) => {
    const column = Math.floor((x - left) / cell);
    const row = Math.floor((y - top) / cell);
    if (column >= 0 && column < columns && row >= 0 && row < rows) {
      taken[row * columns + column] = 1;
    }
  };
  // Off the material, where the photo of the bed lies under the plate.
  const zone = plate === bedPlate(document) ? document.bed?.zone : undefined;
  if (zone) {
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        if (!inZone(zone, [(column + 0.5) * cell, (row + 0.5) * cell])) {
          taken[row * columns + column] = 1;
        }
      }
    }
  }
  for (const id of plateObjects(view, plate)) {
    const outlines = outlinesOfObject(view.objects[id] as DrawObject);
    // Each line, cell by cell along it.
    for (const [from, to] of segmentsOf(outlines)) {
      const steps = Math.max(
        1,
        Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (cell / 2)),
      );
      for (let step = 0; step <= steps; step += 1) {
        const share = step / steps;
        mark(
          from[0] + (to[0] - from[0]) * share,
          from[1] + (to[1] - from[1]) * share,
        );
      }
    }
    // What each closed outline holds, row by row through the middles of the cells.
    for (const loop of outlines.loops) {
      for (let row = 0; row < rows; row += 1) {
        const y = top + (row + 0.5) * cell;
        const crossings: number[] = [];
        loop.forEach((from, at) => {
          const to = loop[(at + 1) % loop.length] as Point;
          if (from[1] <= y !== to[1] <= y) {
            crossings.push(
              from[0] + ((y - from[1]) * (to[0] - from[0])) / (to[1] - from[1]),
            );
          }
        });
        crossings.sort((one, two) => one - two);
        for (let at = 0; at + 1 < crossings.length; at += 2) {
          const start = Math.max(
            0,
            Math.ceil(((crossings[at] as number) - left) / cell - 0.5),
          );
          const end = Math.min(
            columns - 1,
            Math.floor(((crossings[at + 1] as number) - left) / cell - 0.5),
          );
          for (let column = start; column <= end; column += 1) {
            taken[row * columns + column] = 1;
          }
        }
      }
    }
  }
  // The largest rectangle under the free cells above each row, by a stack.
  const heights = new Array<number>(columns).fill(0);
  let best = { area: 0, row: 0, from: 0, to: 0, height: 0 };
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      heights[column] = taken[row * columns + column]
        ? 0
        : (heights[column] as number) + 1;
    }
    const stack: number[] = [];
    for (let column = 0; column <= columns; column += 1) {
      const here = column === columns ? 0 : (heights[column] as number);
      while (
        stack.length > 0 &&
        (heights[stack.at(-1) as number] as number) >= here
      ) {
        const tall = heights[stack.pop() as number] as number;
        const from = stack.length === 0 ? 0 : (stack.at(-1) as number) + 1;
        const area = tall * (column - from);
        if (area > best.area) {
          best = { area, row, from, to: column, height: tall };
        }
      }
      stack.push(column);
    }
  }
  if (best.area === 0) {
    return null;
  }
  const x = left + best.from * cell;
  const y = top + (best.row - best.height + 1) * cell;
  const free = {
    x,
    y,
    width: Math.min(left + width, left + best.to * cell) - x,
    height: Math.min(top + height, top + (best.row + 1) * cell) - y,
  };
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
 * What the chat measures of what it names, each an object, a group or a layer: its
 * box, and where asked, its round part; several also as one box, two also how far apart
 * they are; and where asked, the largest empty rectangle of a plate.
 */
export function measureReport(
  document: Document,
  refs: readonly string[],
  options: MeasureOptions = {},
) {
  const parts = refs.map((ref) => namedOf(document, ref, { layers: true }));
  const measured = parts.map((part) => {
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

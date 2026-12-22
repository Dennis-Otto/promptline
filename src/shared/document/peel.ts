/**
 * Peel helpers for die-cut stickers, which the knife of the C1 cuts out through the
 * sticker and its backing, so that each sticker is a loose piece to peel off later. A
 * peel tab: the outline cut through bulges into a small round tab at the sharpest
 * corner of the sticker, or else at the point of it farthest to the lower right, and a
 * kiss cut across the base of the tab closes the sticker's own contour, so that bending
 * the tab lifts the edge of the sticker off its backing. A peel border: the cut through
 * runs at a distance around the sticker and the kiss cut on its contour, so that the
 * rim of backing peels off first. The kiss cuts go on a layer below the cuts through,
 * so that the job runs them first, while the backing still holds the piece. Plain
 * functions, so that the window and the chat make the same.
 */
import { CUT_STYLE } from "./folding.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  processOf,
  stacked,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import type { Point } from "./path-data.ts";
import { type Running, running } from "./running.ts";
import { inside, objectLines } from "./weeding.ts";

/** How a die-cut sticker peels: as it is, by a tab, or by a border around it. */
export const PEELS = ["none", "tab", "border"] as const;
export type Peel = (typeof PEELS)[number];

/** The size of a peel tab in mm: across its base, and how far it reaches out. */
export interface PeelTab {
  readonly width: number;
  readonly depth: number;
}

export const DEFAULT_TAB: PeelTab = { width: 5, depth: 3 };
/** The smallest and the largest width and depth of a tab, in mm. */
export const TAB_WIDTHS = [2, 20] as const;
export const TAB_DEPTHS = [1, 10] as const;
/** The distance of a peel border around the sticker, in mm, and the largest. */
export const DEFAULT_BORDER = 1.5;
export const MAX_BORDER = 10;
/** How far a tab keeps from the outlines of other stickers, in mm. */
export const TAB_CLEARANCE = 1;
/** The widest corner in degrees that a tab goes to, before the point farthest to the lower right. */
export const SHARP = 120;
/** How far along the outline to either side of a point its corner is measured, in mm. */
const SPAN = 0.5;
/** How many short lines round the end of a tab. */
const ROUND = 12;
/** The style of a kiss cut: thin and orange, beside the red of the cuts through. */
export const KISS_STYLE = { fill: null, stroke: "#f08c00", strokeWidth: 0.1 };

/** A line of an outline in mm, closed or not. */
export interface Outline {
  readonly points: readonly Point[];
  readonly closed: boolean;
}

type Vector = readonly [number, number];

const minus = (one: Point, two: Point): Vector => [
  one[0] - two[0],
  one[1] - two[1],
];
const dot = (one: Vector, two: Vector) => one[0] * two[0] + one[1] * two[1];
const unit = ([x, y]: Vector): Vector => {
  const length = Math.hypot(x, y);
  return [x / length, y / length];
};
const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;

/** The length of a closed outline. */
function perimeter(loop: readonly Point[]): number {
  return loop.reduce(
    (sum, point, at) =>
      sum + Math.hypot(...minus(loop[(at + 1) % loop.length] as Point, point)),
    0,
  );
}

/**
 * The point a distance along a closed outline from its point at, forward or back; the
 * outline is longer than the distance.
 */
function along(
  loop: readonly Point[],
  at: number,
  distance: number,
  way: 1 | -1,
): Point {
  const count = loop.length;
  const point = (step: number) =>
    loop[(((at + way * step) % count) + count) % count] as Point;
  let left = distance;
  let step = 1;
  let from = loop[at] as Point;
  let length = Math.hypot(...minus(point(step), from));
  while (length < left) {
    left -= length;
    from = point(step);
    step += 1;
    length = Math.hypot(...minus(point(step), from));
  }
  const to = point(step);
  return [
    from[0] + (left / length) * (to[0] - from[0]),
    from[1] + (left / length) * (to[1] - from[1]),
  ];
}

/** A place for a tab: the point of the outline, the way out of it, and its corner in degrees. */
export interface Spot {
  readonly at: number;
  readonly out: Vector;
  readonly angle: number;
}

/**
 * The places for a tab on a closed outline, the best first: its convex corners sharper
 * than SHARP, the sharpest first and of the same the one farthest to the lower right;
 * then its points farthest to the lower right, the right, the bottom and so on round,
 * each with the way straight out of the outline there. None on an outline too short.
 */
export function tabSpots(loop: readonly Point[]): Spot[] {
  const length = perimeter(loop);
  if (length <= 4 * SPAN) {
    return [];
  }
  const runs: number[] = [0];
  loop.forEach((point, at) => {
    runs.push(
      (runs[at] as number) +
        Math.hypot(...minus(loop[(at + 1) % loop.length] as Point, point)),
    );
  });
  const apart = (one: number, two: number) => {
    const distance = Math.abs((runs[one] as number) - (runs[two] as number));
    return Math.min(distance, length - distance);
  };
  const corners = loop.flatMap((point, at): Spot[] => {
    const back = along(loop, at, SPAN, -1);
    const ahead = along(loop, at, SPAN, 1);
    const [one, two] = [unit(minus(back, point)), unit(minus(ahead, point))];
    const angle =
      (Math.acos(Math.max(-1, Math.min(1, dot(one, two)))) * 180) / Math.PI;
    const middle: Point = [(back[0] + ahead[0]) / 2, (back[1] + ahead[1]) / 2];
    return angle < SHARP && inside(loop, middle)
      ? [{ at, out: unit([-one[0] - two[0], -one[1] - two[1]]), angle }]
      : [];
  });
  // A rounded corner has several points: the sharpest of them stands for it.
  const sharpest = corners.filter(
    (corner) =>
      !corners.some(
        (other) =>
          other !== corner &&
          apart(other.at, corner.at) < 2 * SPAN &&
          (other.angle < corner.angle ||
            (other.angle === corner.angle && other.at < corner.at)),
      ),
  );
  const reach = ({ at }: Spot) => {
    const [x, y] = loop[at] as Point;
    return x + y;
  };
  sharpest.sort(
    (one, two) =>
      Math.round(one.angle) - Math.round(two.angle) || reach(two) - reach(one),
  );
  const ways: Vector[] = [
    [1, 1],
    [1, 0],
    [0, 1],
    [-1, 1],
    [1, -1],
    [-1, 0],
    [0, -1],
    [-1, -1],
  ];
  const extremes = ways.map((way): Spot => {
    let best = 0;
    loop.forEach((point, at) => {
      if (dot(point, way) > dot(loop[best] as Point, way) + 1e-9) {
        best = at;
      }
    });
    const [x, y] = unit(
      minus(along(loop, best, SPAN, 1), along(loop, best, SPAN, -1)),
    );
    const point = loop[best] as Point;
    const out: Vector = inside(loop, [point[0] + y * 0.01, point[1] - x * 0.01])
      ? [-y, x]
      : [y, -x];
    return { at: best, out, angle: 180 };
  });
  return [
    ...sharpest,
    ...extremes.filter(
      (spot, index) =>
        !sharpest.some((corner) => corner.at === spot.at) &&
        extremes.findIndex((other) => other.at === spot.at) === index,
    ),
  ];
}

/** Whether two lines cross between their ends. */
function crossing(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const [one, two] = [side(a, b, c), side(a, b, d)];
  const [three, four] = [side(c, d, a), side(c, d, b)];
  const tiny = 1e-9;
  return (
    ((one > tiny && two < -tiny) || (one < -tiny && two > tiny)) &&
    ((three > tiny && four < -tiny) || (three < -tiny && four > tiny))
  );
}

/** The distance of a point from a line between two points. */
function fromSide(p: Point, a: Point, b: Point): number {
  const [dx, dy] = minus(b, a);
  const squared = dx * dx + dy * dy;
  const share =
    squared === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / squared),
        );
  return Math.hypot(p[0] - a[0] - share * dx, p[1] - a[1] - share * dy);
}

/** The lines between the points of an outline, the closing one too where it closes. */
function sides({ points, closed }: Outline): [Point, Point][] {
  const count = closed ? points.length : points.length - 1;
  return Array.from({ length: Math.max(0, count) }, (_, at) => [
    points[at] as Point,
    points[(at + 1) % points.length] as Point,
  ]);
}

/** A box by its left, top, right and bottom edge. */
type Edges = readonly [number, number, number, number];

/** The edges of each outline, by the outline, which never changes. */
const edges = new WeakMap<Outline, Edges>();

/** The edges of an outline. */
function edgesOf(outline: Outline): Edges {
  let known = edges.get(outline);
  if (!known) {
    let [left, top] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    let [right, bottom] = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const [x, y] of outline.points) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    known = [left, top, right, bottom];
    edges.set(outline, known);
  }
  return known;
}

/** The edges of the box around outlines. */
function edgesAround(lines: readonly Outline[]): Edges {
  return edgesOf({
    points: lines.flatMap(({ points }) => points),
    closed: false,
  });
}

/** More than the rounding of a distance, so that the boxes rule out nothing that counts. */
const HAIR = 1e-6;

/** Whether two boxes lie farther from each other than a distance, across or down. */
function apart(one: Edges, two: Edges, distance: number): boolean {
  const reach = distance + HAIR;
  return (
    two[0] > one[2] + reach ||
    two[2] < one[0] - reach ||
    two[1] > one[3] + reach ||
    two[3] < one[1] - reach
  );
}

/** Whether two outlines come closer than a distance anywhere, or cross. */
export function near(one: Outline, two: Outline, distance: number): boolean {
  // Most outlines of a sheet of stickers lie far from each other, as their boxes say at
  // once: line by line, the tabs of 200 stickers took 40 seconds.
  const box = edgesOf(one);
  if (apart(box, edgesOf(two), distance)) {
    return false;
  }
  const [left, top, right, bottom] = box;
  const reach = distance + HAIR;
  const close = sides(two).filter(
    ([c, d]) =>
      Math.min(c[0], d[0]) <= right + reach &&
      Math.max(c[0], d[0]) >= left - reach &&
      Math.min(c[1], d[1]) <= bottom + reach &&
      Math.max(c[1], d[1]) >= top - reach,
  );
  return sides(one).some(([a, b]) =>
    close.some(
      ([c, d]) =>
        crossing(a, b, c, d) ||
        Math.min(
          fromSide(a, c, d),
          fromSide(b, c, d),
          fromSide(c, a, b),
          fromSide(d, a, b),
        ) < distance,
    ),
  );
}

/** A tab on an outline: the outline cut through, the kiss line across its base, and the tab alone. */
export interface Tabbed {
  readonly through: Point[];
  readonly kiss: Point[];
  readonly tab: Point[];
}

/**
 * The tab at a spot of a closed outline: its sides run straight out at half its width
 * to either side of the spot, from where they meet the outline to a round end at its
 * depth beyond the spot. The kiss line follows the outline between where the sides
 * meet it. Null where the sides don't meet the outline on both sides, the outline
 * reaches beyond the tab between them, or the tab crosses the outline elsewhere.
 */
export function tabAt(
  loop: readonly Point[],
  spot: Spot,
  tab: PeelTab = DEFAULT_TAB,
): Tabbed | null {
  const count = loop.length;
  const ring = (at: number) => loop[((at % count) + count) % count] as Point;
  const origin = loop[spot.at] as Point;
  const [u, v]: [Vector, Vector] = [spot.out, [-spot.out[1], spot.out[0]]];
  const half = tab.width / 2;
  // The end of the tab is round: half an ellipse as wide as the tab, no deeper than it.
  const end = Math.min(half, tab.depth);
  const middle = tab.depth - end;
  const local = (point: Point): Vector => [
    dot(minus(point, origin), u),
    dot(minus(point, origin), v),
  ];
  const placed = (forth: number, across: number): Point => [
    origin[0] + forth * u[0] + across * v[0],
    origin[1] + forth * u[1] + across * v[1],
  ];
  // Where the outline, from the spot forward or back, first reaches a side of the tab.
  const meet = (way: 1 | -1) => {
    for (let step = 0; step < count - 1; step += 1) {
      const from = ring(spot.at + way * step);
      const to = ring(spot.at + way * (step + 1));
      const [, before] = local(from);
      const [, after] = local(to);
      if (Math.abs(after) >= half) {
        const side = Math.sign(after);
        const share = (side * half - before) / (after - before);
        return {
          point: [
            from[0] + share * (to[0] - from[0]),
            from[1] + share * (to[1] - from[1]),
          ] as Point,
          side,
          step,
        };
      }
    }
    return null;
  };
  const ahead = meet(1);
  const back = meet(-1);
  if (!(ahead && back) || ahead.side === back.side) {
    return null;
  }
  const kiss: Point[] = [back.point];
  for (let step = -back.step; step <= ahead.step; step += 1) {
    kiss.push(ring(spot.at + step));
  }
  kiss.push(ahead.point);
  // The outline between the sides stays inside the tab, short of its end.
  const within = kiss.every((point) => {
    const [x, y] = local(point);
    return (
      x < middle + end * Math.sqrt(Math.max(0, 1 - (y / half) ** 2)) - 0.01
    );
  });
  if (!within) {
    return null;
  }
  const cap: Point[] = [ahead.point];
  for (let step = 0; step <= ROUND; step += 1) {
    const angle = ahead.side * (Math.PI / 2) * (1 - (2 * step) / ROUND);
    cap.push(placed(middle + end * Math.cos(angle), half * Math.sin(angle)));
  }
  cap.push(back.point);
  const rest: Point[] = [];
  for (let step = back.step + 1; step < count - ahead.step; step += 1) {
    rest.push(ring(spot.at - step));
  }
  const kept: Outline = {
    points: [back.point, ...rest, ahead.point],
    closed: false,
  };
  const around = sides(kept);
  if (
    sides({ points: cap, closed: false }).some(([a, b]) =>
      around.some(([c, d]) => crossing(a, b, c, d)),
    )
  ) {
    return null;
  }
  return { through: [...cap, ...rest], kiss, tab: cap };
}

/**
 * The tab of a closed outline at the first of its spots where it fits and keeps
 * TAB_CLEARANCE from the other outlines; null where none does.
 */
export function tabbed(
  loop: readonly Point[],
  tab: PeelTab = DEFAULT_TAB,
  others: readonly Outline[] = [],
): Tabbed | null {
  for (const spot of tabSpots(loop)) {
    const made = tabAt(loop, spot, tab);
    // One outline for all the others, so that near measures its box once.
    const cap = made && { points: made.tab, closed: false };
    if (cap && !others.some((other) => near(cap, other, TAB_CLEARANCE))) {
      return made;
    }
  }
  return null;
}

/** The closed outlines of a shape that no other of them holds: the outer ones, not its holes. */
export function outerLoops(lines: readonly Outline[]): Outline[] {
  const closed = lines.filter((line) => line.closed && line.points.length > 2);
  return closed.filter(
    (line) =>
      !closed.some(
        (other) =>
          other !== line && inside(other.points, line.points[0] as Point),
      ),
  );
}

/** The lines of a shape with peel tabs: those to cut through, the kiss lines, and how many tabs fit. */
export interface Peeled {
  readonly through: Outline[];
  readonly kiss: Outline[];
  readonly tabs: number;
}

/**
 * The lines of a shape with a peel tab on each of its outer outlines where one fits,
 * clear of the other outlines and of each other; its holes and open lines stay.
 */
export function peelLines(
  lines: readonly Outline[],
  tab: PeelTab = DEFAULT_TAB,
  others: readonly Outline[] = [],
): Peeled {
  const outer = outerLoops(lines);
  const through: Outline[] = [];
  const kiss: Outline[] = [];
  const made: Outline[] = [];
  for (const line of lines) {
    const tabs = outer.includes(line)
      ? tabbed(line.points, tab, [
          ...others,
          ...made,
          ...outer.filter((other) => other !== line),
        ])
      : null;
    if (tabs) {
      through.push({ points: tabs.through, closed: true });
      kiss.push({ points: tabs.kiss, closed: false });
      made.push({ points: tabs.tab, closed: false });
    } else {
      through.push(line);
    }
  }
  return { through, kiss, tabs: made.length };
}

/** Lines as the data of a path, to a thousandth of a mm. */
export function linesData(lines: readonly Outline[]): string {
  return lines
    .map(
      ({ points, closed }) =>
        points
          .map(([x, y], at) => `${at === 0 ? "M" : "L"}${tidy(x)} ${tidy(y)}`)
          .join(" ") + (closed ? " Z" : ""),
    )
    .join(" ");
}

/** The names of the layers of the kiss cuts and the cuts through, and of what goes on them. */
export interface PeelNames {
  readonly kissLayer: string;
  readonly throughLayer: string;
  /** After the name of a shape, its kiss line. */
  readonly kiss: string;
  /** After the name of a shape, its peel border. */
  readonly border: string;
}

export const PEEL_NAMES: PeelNames = {
  kissLayer: "Kiss cut",
  throughLayer: "Die cut",
  kiss: "kiss cut",
  border: "peel border",
};

/**
 * The layer that cuts through, found or added: the first of that cut mode; else the
 * layer that cuts the shapes already, or the first that cuts, set to cut through.
 */
export function throughLayerOf(
  steps: Running,
  names: PeelNames,
  own: Id | null = null,
): Id {
  const now = steps.layers();
  const plain = (layer: Layer) =>
    layer.process === "cut" && layer.cutMode === undefined;
  const found =
    now.find(
      (layer) => layer.process === "cut" && layer.cutMode === "through",
    ) ??
    now.find((layer) => layer.id === own && plain(layer)) ??
    now.find(plain);
  if (found) {
    if (found.cutMode === undefined) {
      steps.run({
        type: "update-layer",
        id: found.id,
        patch: { cutMode: "through" },
      });
    }
    return found.id;
  }
  const id = steps.newId("layer");
  steps.run({
    type: "add-layer",
    layer: {
      id,
      name: names.throughLayer,
      visible: true,
      locked: false,
      process: "cut",
      cutMode: "through",
      objects: [],
    },
    index: now.length,
  });
  return id;
}

/**
 * The layer that kiss cuts, found or added, below the layer that cuts through, so that
 * the job runs it first, while the backing still holds the piece whole.
 */
export function kissLayerBelow(
  steps: Running,
  names: PeelNames,
  through: Id,
): Id {
  const now = steps.layers;
  const at = () => now().findIndex((layer) => layer.id === through);
  const found = now().find(
    (layer) => layer.process === "cut" && layer.cutMode === "kiss",
  );
  if (!found) {
    const id = steps.newId("layer");
    steps.run({
      type: "add-layer",
      layer: {
        id,
        name: names.kissLayer,
        visible: true,
        locked: false,
        process: "cut",
        cutMode: "kiss",
        objects: [],
      },
      index: at(),
    });
    return id;
  }
  if (now().indexOf(found) > at()) {
    steps.run({ type: "move-layer", id: found.id, index: at() });
  }
  return found.id;
}

/** How to help a die-cut shape peel: by a tab of a size, or by a border at a distance. */
export type PeelHelp =
  | { readonly kind: "tab"; readonly tab: PeelTab }
  | { readonly kind: "border"; readonly border: number };

/** Why the numbers of a peel help are wrong, or null where they are right. */
export function peelProblem(help: PeelHelp): string | null {
  if (help.kind === "border") {
    return help.border > 0 && help.border <= MAX_BORDER
      ? null
      : `a peel border lies more than 0 and at most ${MAX_BORDER} mm around the shape`;
  }
  const { width, depth } = help.tab;
  return width >= TAB_WIDTHS[0] &&
    width <= TAB_WIDTHS[1] &&
    depth >= TAB_DEPTHS[0] &&
    depth <= TAB_DEPTHS[1]
    ? null
    : `a peel tab is ${TAB_WIDTHS[0]} to ${TAB_WIDTHS[1]} mm wide and ${TAB_DEPTHS[0]} to ${TAB_DEPTHS[1]} mm deep`;
}

/**
 * The closed shapes among objects, which a peel help takes: no picture, no helper.
 * Where some of them cut, only those: a sticker selected whole gets its help on its
 * contour, and its print stays.
 */
export function peelable(document: Document, ids: readonly Id[]): Id[] {
  const closed = stacked(document, ids).filter((id) => {
    const object = document.objects[id] as DrawObject;
    return (
      object.kind !== "image" &&
      object.helper !== true &&
      outerLoops(objectLines(object)).length > 0
    );
  });
  const cut = closed.filter((id) => processOf(document, id) === "cut");
  return cut.length > 0 ? cut : closed;
}

/**
 * The step that helps closed shapes peel as die-cut stickers. With tabs, each shape
 * gives way to its outline with a tab, cut through, and its kiss lines, each where a
 * tab fits clear of the other shapes that cut; a shape where none fits stays. With a
 * border, each shape becomes the kiss cut and its outline at the distance, which the
 * caller computes, is cut through. Throws a DocumentError where nothing takes it.
 */
export function peelEdit(
  document: Document,
  ids: readonly Id[],
  help: PeelHelp,
  names: PeelNames = PEEL_NAMES,
  borders: ReadonlyMap<Id, string> = new Map(),
): {
  label: string;
  operations: Operation[];
  ids: Id[];
  without: string[];
} {
  const problem = peelProblem(help);
  if (problem) {
    throw new DocumentError(`The peel help is wrong: ${problem}.`);
  }
  const chosen = peelable(document, ids);
  if (chosen.length === 0) {
    throw new DocumentError("None of the objects is a closed shape to peel.");
  }
  const lines = new Map(
    chosen.map((id) => [id, objectLines(document.objects[id] as DrawObject)]),
  );
  const own = new Set(chosen);
  const others = Object.values(document.objects)
    .filter(
      (object) =>
        !own.has(object.id) &&
        object.helper !== true &&
        processOf(document, object.id) === "cut",
    )
    .flatMap(objectLines);
  const made = new Map<Id, Peeled>();
  const without: string[] = [];
  // The box around each shape so far, with its tab once it has one. A tab reaches no
  // farther out of its shape than its own size, so that of a sheet of stickers only
  // those around a shape are looked through line by line.
  const boxes = help.kind === "tab" ? [...lines.values()].map(edgesAround) : [];
  for (const [index, id] of chosen.entries()) {
    const object = document.objects[id] as DrawObject;
    if (help.kind === "tab") {
      const box = boxes[index] as Edges;
      const reach =
        Math.hypot(help.tab.width / 2, help.tab.depth) + TAB_CLEARANCE;
      const peeled = peelLines(lines.get(id) as Outline[], help.tab, [
        ...others.filter((other) => !apart(box, edgesOf(other), reach)),
        ...chosen
          .filter(
            (_, at) => at !== index && !apart(box, boxes[at] as Edges, reach),
          )
          .flatMap(
            (other) =>
              made.get(other)?.through ?? (lines.get(other) as Outline[]),
          ),
      ]);
      if (peeled.tabs > 0) {
        made.set(id, peeled);
        boxes[index] = edgesAround(peeled.through);
      } else {
        without.push(object.name);
      }
    } else if (!borders.has(id)) {
      without.push(object.name);
    }
  }
  const done =
    help.kind === "tab"
      ? chosen.filter((id) => made.has(id))
      : chosen.filter((id) => borders.has(id));
  if (done.length === 0) {
    throw new DocumentError(
      help.kind === "tab"
        ? "No peel tab fits any of the shapes, clear of the others that cut."
        : "The peel border of the shapes can't be computed.",
    );
  }
  const steps = running(document);
  const cutting = document.layers.find(
    (layer) => layer.process === "cut" && layer.objects.includes(done[0] as Id),
  );
  const through = throughLayerOf(steps, names, cutting?.id ?? null);
  const layers = { through, kiss: kissLayerBelow(steps, names, through) };
  const added: Id[] = [];
  const add = (layer: Id, object: DrawObject) => {
    steps.run({ type: "add-object", layer, index: steps.end(layer), object });
    added.push(object.id);
  };
  for (const id of done) {
    const object = document.objects[id] as DrawObject;
    const group = object.group ? { group: object.group } : {};
    if (help.kind === "tab") {
      const peeled = made.get(id) as Peeled;
      steps.run({ type: "remove-object", id });
      add(layers.through, {
        id: steps.newId("path"),
        kind: "path",
        name: object.name,
        transform: [1, 0, 0, 1, 0, 0],
        style: CUT_STYLE,
        process: null,
        ...group,
        d: linesData(peeled.through),
      });
      add(layers.kiss, {
        id: steps.newId("path"),
        kind: "path",
        name: `${object.name} ${names.kiss}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: KISS_STYLE,
        process: null,
        ...group,
        d: linesData(peeled.kiss),
      });
    } else {
      steps.run({
        type: "move-object",
        id,
        layer: layers.kiss,
        index: steps.end(layers.kiss),
      });
      steps.run({
        type: "update-object",
        id,
        patch: { style: KISS_STYLE, process: null },
      });
      added.push(id);
      add(layers.through, {
        id: steps.newId("path"),
        kind: "path",
        name: `${object.name} ${names.border}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: CUT_STYLE,
        process: null,
        ...group,
        d: borders.get(id) as string,
      });
    }
  }
  const count = done.length;
  return {
    label:
      help.kind === "tab"
        ? `Add peel tabs to ${count} shape(s)`
        : `Add a peel border to ${count} shape(s)`,
    operations: steps.operations,
    ids: added,
    without,
  };
}

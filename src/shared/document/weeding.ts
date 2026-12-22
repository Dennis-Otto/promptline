/**
 * Weeding for vinyl: once the cutter has cut a design into vinyl on its carrier, the
 * vinyl around the design, the waste, is peeled off, which goes easier in pieces than
 * in one. A frame around the design at a margin closes the waste in; lines through the
 * empty space between the parts of the design, across, down or both, cut it into
 * pieces. Each line lies halfway between two parts that lie one above the other, or
 * side by side, and runs from the frame to the frame, but stops a margin before any
 * part in its way, so that no line touches or crosses a part. The frame and the lines
 * go on the layer that cuts the design, as one group, whose open lines the check of
 * the machine leaves alone. Plain functions, so that the window and the chat weed the
 * same.
 */
import { boxOf } from "./check.ts";
import { polylines } from "./dxf.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  newId,
} from "./model.ts";
import { apply, type Operation } from "./operations.ts";
import type { Point } from "./path-data.ts";
import { CUT_LAYERS } from "./print-cut.ts";

/** Which way the lines run: across (horizontal), down (vertical) or both. */
export const WEEDING_LINES = ["across", "down", "both"] as const;
export type WeedingLines = (typeof WEEDING_LINES)[number];

/** How far the frame and the lines keep from the parts, in mm, and which lines there are. */
export interface Weeding {
  readonly margin: number;
  readonly lines: WeedingLines;
}

export const DEFAULT_WEEDING: Weeding = { margin: 3, lines: "both" };

/** The widest margin, in mm. */
export const MAX_WEEDING_MARGIN = 50;

/** Why the numbers of a weeding are wrong, or null where they are right. */
export function weedingProblem(raw: unknown): string | null {
  const weeding = (raw ?? {}) as Record<string, unknown>;
  return typeof weeding.margin === "number" &&
    weeding.margin > 0 &&
    weeding.margin <= MAX_WEEDING_MARGIN &&
    WEEDING_LINES.includes(weeding.lines as WeedingLines)
    ? null
    : `its margin is above 0 and at most ${MAX_WEEDING_MARGIN} mm, and its lines run ${WEEDING_LINES.join(", ")}`;
}

/** A rectangle in mm on the artboard. */
export interface Rectangle {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A part of the design: its outer outline, its box, and every line of it. */
interface Part {
  readonly outline: readonly Point[] | null;
  readonly box: Rectangle;
}

/** A line of an outline, closed or not, in mm on the artboard. */
interface Line {
  readonly points: readonly Point[];
  readonly closed: boolean;
}

/** The cuts of a weeding: the frame, and the lines from one end to the other. */
export interface WeedingCuts {
  readonly frame: Rectangle;
  readonly lines: readonly (readonly [Point, Point])[];
}

/** Whether a point lies inside a closed outline, by the rule of even and odd. */
export function inside(outline: readonly Point[], [x, y]: Point): boolean {
  let within = false;
  for (
    let at = 0, before = outline.length - 1;
    at < outline.length;
    before = at, at += 1
  ) {
    const [x1, y1] = outline[at] as Point;
    const [x0, y0] = outline[before] as Point;
    if (y1 > y !== y0 > y && x < ((x0 - x1) * (y - y1)) / (y0 - y1) + x1) {
      within = !within;
    }
  }
  return within;
}

/** The least and the most of x and of y of points. */
interface Reach {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * How far points reach, one after the other: handed to Math.min all at once, more than
 * some hundred thousand of them overflow the stack.
 */
function reachOf(points: readonly Point[]): Reach {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { left, right, top, bottom };
}

function boxOfReach({ left, right, top, bottom }: Reach): Rectangle {
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Far more than the rounding of a place in mm, so that a box only rules out what is surely outside. */
const SURELY = 1e-6;

/** How far each line reaches, once for all the heights that ask. */
const reaches = new WeakMap<Line, Reach>();
function keptReach(line: Line): Reach {
  const kept = reaches.get(line) ?? reachOf(line.points);
  reaches.set(line, kept);
  return kept;
}

/** How many rows rowsOf makes at most. */
const MOST_ROWS = 256;

/**
 * The outlines that may reach the height of a point of one of them, found by rows as
 * high as the middle outline: each letter of a page of thousands asks only those of its
 * line of text.
 */
function rowsOf<Outlined extends { readonly reach: Reach }>(
  outlines: readonly Outlined[],
): (y: number) => readonly Outlined[] {
  const heights = outlines
    .map(({ reach }) => reach.bottom - reach.top)
    .sort((one, two) => one - two);
  let [first, last] = [Infinity, -Infinity];
  for (const { reach } of outlines) {
    first = Math.min(first, reach.top);
    last = Math.max(last, reach.bottom);
  }
  const height = Math.max(
    // Of no outline there is none, and nobody asks.
    heights[heights.length >> 1] as number,
    (last - first) / MOST_ROWS,
    SURELY,
  );
  const rowAt = (y: number) => Math.floor((y - first) / height);
  const rows = new Map<number, Outlined[]>();
  for (const outline of outlines) {
    const { top, bottom } = outline.reach;
    for (let row = rowAt(top); row <= rowAt(bottom); row += 1) {
      const there = rows.get(row);
      if (there) {
        there.push(outline);
      } else {
        rows.set(row, [outline]);
      }
    }
  }
  // The outline whose point asks lies in its row itself.
  return (y) => rows.get(rowAt(y)) as Outlined[];
}

/**
 * The parts of the design and all their lines: each closed outline that no other
 * closed outline of its object holds is a part, as each letter of a text is; a hole
 * belongs to the part around it. An open line is a part of its own, without an inside.
 */
function partsOf(lines: readonly Line[]): Part[] {
  // Few outlines reach a point at all, which saves asking each of a design of
  // thousands of shapes for each other one.
  const closed = lines.flatMap((line, index) =>
    line.closed ? [{ index, points: line.points, reach: keptReach(line) }] : [],
  );
  const reaching = rowsOf(closed);
  return lines.flatMap((line, index): Part[] => {
    if (!line.closed) {
      return [{ outline: null, box: boxOfReach(keptReach(line)) }];
    }
    const [x, y] = line.points[0] as Point;
    const hole = reaching(y).some(
      (other) =>
        y >= other.reach.top &&
        y <= other.reach.bottom &&
        x >= other.reach.left - SURELY &&
        x <= other.reach.right + SURELY &&
        other.index !== index &&
        inside(other.points, [x, y]),
    );
    return hole
      ? []
      : [{ outline: line.points, box: boxOfReach(keptReach(line)) }];
  });
}

/**
 * Where along a line across, at the height c, the points lie within a distance of a
 * side from p to q: an interval of x, or null. The points near a side are those near
 * either end and those beside it, which together are convex, so the line crosses them
 * in one interval.
 */
export function nearSide(
  p: Point,
  q: Point,
  c: number,
  distance: number,
): readonly [number, number] | null {
  const spans: (readonly [number, number])[] = [];
  for (const [x, y] of [p, q]) {
    const off = Math.abs(c - y);
    if (off <= distance) {
      const half = Math.sqrt(distance * distance - off * off);
      spans.push([x - half, x + half]);
    }
  }
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
  const length = Math.hypot(dx, dy);
  if (length > 0) {
    const [ux, uy] = [dx / length, dy / length];
    // Along the side t from 0 to its length, across it s within the distance, each a
    // linear function of x on the line.
    let [low, high] = [-Infinity, Infinity];
    for (const [slope, offset, from, to] of [
      [ux, (c - p[1]) * uy - p[0] * ux, 0, length],
      [-uy, (c - p[1]) * ux + p[0] * uy, -distance, distance],
    ] as const) {
      if (slope === 0) {
        if (offset < from || offset > to) {
          [low, high] = [1, 0];
        }
        continue;
      }
      const [one, two] = [(from - offset) / slope, (to - offset) / slope];
      low = Math.max(low, Math.min(one, two));
      high = Math.min(high, Math.max(one, two));
    }
    if (low <= high) {
      spans.push([low, high]);
    }
  }
  return spans.length === 0
    ? null
    : [
        Math.min(...spans.map(([low]) => low)),
        Math.max(...spans.map(([, high]) => high)),
      ];
}

/**
 * The pieces of a line across at the height c, from x0 to x1, that keep at least a
 * distance from every line of the design and lie outside every part, each at least
 * `shortest` long.
 */
export function clearPieces(
  lines: readonly Line[],
  parts: readonly Part[],
  c: number,
  [x0, x1]: readonly [number, number],
  distance: number,
  shortest: number,
): (readonly [number, number])[] {
  const blocked: (readonly [number, number])[] = [];
  for (const line of lines) {
    // A line that lies higher or lower than the distance blocks nothing.
    const { top, bottom } = keptReach(line);
    if (c < top - distance - SURELY || c > bottom + distance + SURELY) {
      continue;
    }
    const count = line.closed ? line.points.length : line.points.length - 1;
    for (let at = 0; at < count; at += 1) {
      const span = nearSide(
        line.points[at] as Point,
        line.points[(at + 1) % line.points.length] as Point,
        c,
        distance,
      );
      if (span) {
        blocked.push(span);
      }
    }
  }
  // Inside a part, between the places where the line crosses its outline.
  for (const { outline, box } of parts) {
    if (!outline || c < box.y || c > box.y + box.height + SURELY) {
      continue;
    }
    const crossings: number[] = [];
    for (
      let at = 0, before = outline.length - 1;
      at < outline.length;
      before = at, at += 1
    ) {
      const [xa, ya] = outline[before] as Point;
      const [xb, yb] = outline[at] as Point;
      if (yb > c !== ya > c) {
        crossings.push(xb + ((xa - xb) * (c - yb)) / (ya - yb));
      }
    }
    crossings.sort((one, two) => one - two);
    for (let at = 0; at + 1 < crossings.length; at += 2) {
      blocked.push([crossings[at] as number, crossings[at + 1] as number]);
    }
  }
  blocked.sort((one, two) => one[0] - two[0]);
  const pieces: (readonly [number, number])[] = [];
  let from = x0;
  for (const [low, high] of blocked) {
    if (low > from) {
      pieces.push([from, Math.min(low, x1)]);
    }
    from = Math.max(from, high);
  }
  if (from < x1) {
    pieces.push([from, x1]);
  }
  return pieces.filter(([low, high]) => high - low >= shortest);
}

/** Points mirrored across the diagonal, x for y, so that lines down are found as lines across. */
function swapped(points: readonly Point[]): Point[] {
  return points.map(([x, y]): Point => [y, x]);
}

/**
 * The lines across between the parts: halfway between each part and the next one
 * below it whose width overlaps its own, where they lie more than twice the margin
 * apart; lines closer than that to each other become one. Each runs over the frame
 * from x0 to x1 in the pieces that keep the margin.
 */
function linesAcross(
  lines: readonly Line[],
  parts: readonly Part[],
  span: readonly [number, number],
  margin: number,
): (readonly [Point, Point])[] {
  const heights: number[] = [];
  for (const one of parts) {
    let below: Rectangle | null = null;
    for (const { box } of parts) {
      if (
        box.y > one.box.y + one.box.height + 2 * margin &&
        box.x < one.box.x + one.box.width &&
        one.box.x < box.x + box.width &&
        (below === null || box.y < below.y)
      ) {
        below = box;
      }
    }
    if (below) {
      heights.push((one.box.y + one.box.height + below.y) / 2);
    }
  }
  heights.sort((one, two) => one - two);
  const kept: number[] = [];
  for (const height of heights) {
    const last = kept.at(-1);
    if (last === undefined || height - last > 2 * margin) {
      kept.push(height);
    }
  }
  return kept.flatMap((c) =>
    clearPieces(lines, parts, c, span, margin, margin).map(
      ([from, to]): readonly [Point, Point] => [
        [from, c],
        [to, c],
      ],
    ),
  );
}

const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;

/**
 * The frame and the lines that weed the design of these outlines, in mm on the
 * artboard; null where it has none.
 */
export function weedingCuts(
  lines: readonly Line[],
  weeding: Weeding = DEFAULT_WEEDING,
  within?: Rectangle,
): WeedingCuts | null {
  const used = lines.filter((line) => line.points.length > 1);
  if (used.length === 0) {
    return null;
  }
  const { margin } = weeding;
  // The frame goes around the box that it is given too, as the same frame of each
  // colour of a design of vinyl.
  const all = boxOfReach(
    reachOf([
      ...used.flatMap((line) => line.points),
      ...(within
        ? ([
            [within.x, within.y],
            [within.x + within.width, within.y + within.height],
          ] as const)
        : []),
    ]),
  );
  const frame = {
    x: all.x - margin,
    y: all.y - margin,
    width: all.width + 2 * margin,
    height: all.height + 2 * margin,
  };
  const parts = partsOf(used);
  const across =
    weeding.lines === "down"
      ? []
      : linesAcross(used, parts, [frame.x, frame.x + frame.width], margin);
  const turned = used.map((line) => ({
    points: swapped(line.points),
    closed: line.closed,
  }));
  const down =
    weeding.lines === "across"
      ? []
      : linesAcross(
          turned,
          partsOf(turned),
          [frame.y, frame.y + frame.height],
          margin,
        ).map(([from, to]): readonly [Point, Point] => [
          [from[1], from[0]],
          [to[1], to[0]],
        ]);
  return {
    frame: {
      x: tidy(frame.x),
      y: tidy(frame.y),
      width: tidy(frame.width),
      height: tidy(frame.height),
    },
    lines: [...across, ...down].map(([from, to]): readonly [Point, Point] => [
      [tidy(from[0]), tidy(from[1])],
      [tidy(to[0]), tidy(to[1])],
    ]),
  };
}

/** The outlines of an object on the artboard: its lines, or the box of a picture. */
export function objectLines(object: DrawObject): Line[] {
  const [a, b, c, d, e, f] = object.transform;
  const lines = (object.kind === "image" ? null : polylines(object)) ?? [];
  if (lines.length === 0) {
    const box = boxOf(object);
    return box
      ? [
          {
            points: [
              [box.x, box.y],
              [box.x + box.width, box.y],
              [box.x + box.width, box.y + box.height],
              [box.x, box.y + box.height],
            ],
            closed: true,
          },
        ]
      : [];
  }
  return lines.map(({ points, closed }) => ({
    points: points.map(
      ([x, y]): Point => [a * x + c * y + e, b * x + d * y + f],
    ),
    closed,
  }));
}

/** The names of a weeding group and its two objects, as the window or the chat gives them. */
export interface WeedingNames {
  readonly group: string;
  readonly frame: string;
  readonly lines: string;
  readonly layer: string;
}

export const WEEDING_NAMES: WeedingNames = {
  group: "Weeding",
  frame: "Weeding frame",
  lines: "Weeding lines",
  layer: CUT_LAYERS[0] as string,
};

/**
 * The step that weeds the design of these objects: the frame and the lines as a group
 * on the layer that cuts the design, else the first layer that cuts, else a new one,
 * in the red of cutting. Throws a DocumentError where the objects have no outline.
 */
export function weedingEdit(
  document: Document,
  ids: readonly Id[],
  weeding: Weeding = DEFAULT_WEEDING,
  names: WeedingNames = WEEDING_NAMES,
  within?: Rectangle,
): { label: string; operations: Operation[]; group: Id; ids: Id[] } {
  const problem = weedingProblem(weeding);
  if (problem) {
    throw new DocumentError(`The weeding is wrong: ${problem}.`);
  }
  const objects = ids.map((id) => document.objects[id] as DrawObject);
  const cuts = weedingCuts(objects.flatMap(objectLines), weeding, within);
  if (!cuts) {
    throw new DocumentError("None of the objects has an outline to weed.", {
      key: "refused.noOutline",
    });
  }
  const own = document.layers.find(
    (layer) =>
      layer.process === "cut" && ids.some((id) => layer.objects.includes(id)),
  );
  const cutting =
    own ?? document.layers.find((layer) => layer.process === "cut");
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  const layer = cutting?.id ?? newId(running, "layer");
  if (!cutting) {
    run({
      type: "add-layer",
      layer: {
        id: layer,
        name: names.layer,
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
      index: running.layers.length,
    });
  }
  const group = newId(running, "group");
  run({
    type: "add-group",
    group: { id: group, name: names.group, weeding },
  });
  const style = { fill: null, stroke: "#e03131", strokeWidth: 0.1 };
  const frame = newId(running, "rect");
  const count = () =>
    (running.layers.find((each) => each.id === layer) as Layer).objects.length;
  run({
    type: "add-object",
    layer,
    index: count(),
    object: {
      id: frame,
      kind: "rect",
      name: names.frame,
      transform: [1, 0, 0, 1, cuts.frame.x, cuts.frame.y],
      style,
      process: null,
      group,
      width: cuts.frame.width,
      height: cuts.frame.height,
      cornerRadius: 0,
    },
  });
  const made: Id[] = [frame];
  if (cuts.lines.length > 0) {
    const path = newId(running, "path");
    run({
      type: "add-object",
      layer,
      index: count(),
      object: {
        id: path,
        kind: "path",
        name: names.lines,
        transform: [1, 0, 0, 1, 0, 0],
        style,
        process: null,
        group,
        d: cuts.lines
          .map(([from, to]) => `M${from[0]} ${from[1]} L${to[0]} ${to[1]}`)
          .join(" "),
      },
    });
    made.push(path);
  }
  return {
    label: `Weed ${ids.length} object(s) with ${cuts.lines.length} line(s)`,
    operations,
    group,
    ids: made,
  };
}

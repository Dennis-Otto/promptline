/**
 * Paths made smooth for the laser: the steps of the pixels in a trace, and the jagged
 * lines of a drawing of few points, become smooth curves, true arcs and circles within
 * a tolerance in mm, while the real corners stay corners. A part whose smooth line
 * would stray farther than the tolerance from it anywhere, or that is too small for
 * it, stays as it is, so that no pattern is lost. And the steps that are left: short
 * bends that turn one way and back the other, as stairs do, which a smooth line has
 * none of. Plain functions, for the window and the chat alike.
 */
import { heldPins } from "./constraints.ts";
import { followedAnew } from "./follow.ts";
import { worldParts, worldStyle } from "./join.ts";
import { type Document, type DrawObject, IDENTITY, type Id } from "./model.ts";
import type { Operation } from "./operations.ts";
import {
  type Anchor,
  type Draft,
  type Point,
  parsePath,
  toPathData,
} from "./path-data.ts";
import { type Bounds, boundsOf, SegmentGrid, toSegment } from "./region.ts";
import { fitLine, fitLoop, type Segment } from "./vectorize.ts";

/** The tolerance in mm where none is given and the path shows no steps: a tenth of a mm. */
export const SMOOTH_TOLERANCE = 0.1;

/** The least and the most tolerance in mm. */
export const SMOOTH_LIMITS = [0.01, 5] as const;

/** The least turn in degrees of a bend that counts as a step. */
const STEP_TURN = 15;

/** A turn in degrees below which a line goes straight on. */
const STRAIGHT = 0.2;

/** The points of a cubic curve, or a line, from a to d. */
function pointOf(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  t: number,
): [number, number] {
  const s = 1 - t;
  return [
    s * s * s * a[0] +
      3 * s * s * t * b[0] +
      3 * s * t * t * c[0] +
      t * t * t * d[0],
    s * s * s * a[1] +
      3 * s * s * t * b[1] +
      3 * s * t * t * c[1] +
      t * t * t * d[1],
  ];
}

/**
 * The points along a part, about a step apart or closer, from its first point; a
 * closed part without its first point again at the end.
 */
export function pointsAlong(part: Draft, step: number): Point[] {
  const anchors = part.anchors;
  const points: Point[] = [(anchors[0] as Anchor).at];
  const segments = part.closed ? anchors.length : anchors.length - 1;
  for (let segment = 0; segment < segments; segment += 1) {
    const from = anchors[segment] as Anchor;
    const to = anchors[(segment + 1) % anchors.length] as Anchor;
    const [a, d] = [from.at, to.at];
    // A line as a curve whose handles lie at its thirds, which runs evenly along it.
    const third = (share: number): Point => [
      a[0] + (d[0] - a[0]) * share,
      a[1] + (d[1] - a[1]) * share,
    ];
    const [b, c] = [from.out ?? third(1 / 3), to.in ?? third(2 / 3)];
    const reach =
      Math.hypot(b[0] - a[0], b[1] - a[1]) +
      Math.hypot(c[0] - b[0], c[1] - b[1]) +
      Math.hypot(d[0] - c[0], d[1] - c[1]);
    const count = Math.min(10_000, Math.max(1, Math.ceil(reach / step)));
    for (let at = 1; at <= count; at += 1) {
      points.push(pointOf(a, b, c, d, at / count));
    }
  }
  return part.closed ? points.slice(0, -1) : points;
}

/** The turn in degrees at a point of a line from which it is kept where it is, as a corner may be. */
const KEPT_TURN = 45;

/**
 * The points along a line at even distances apart, its ends and its sharp turns kept
 * where they are, so that the corner of a square stays its corner; all round where it
 * is closed.
 */
function evenly(points: readonly Point[], spacing: number, closed: boolean) {
  const line = closed ? [...points, points[0] as Point] : points;
  const made: Point[] = [line[0] as Point];
  let left = spacing;
  for (let at = 1; at < line.length; at += 1) {
    let [px, py] = line[at - 1] as Point;
    const [qx, qy] = line[at] as Point;
    let length = Math.hypot(qx - px, qy - py);
    while (length >= left) {
      const t = left / length;
      [px, py] = [px + (qx - px) * t, py + (qy - py) * t];
      made.push([px, py]);
      length -= left;
      left = spacing;
    }
    left -= length;
    const next = line[at + 1];
    const [bx, by] = line[at - 1] as Point;
    if (next) {
      const turn =
        Math.atan2(next[1] - qy, next[0] - qx) - Math.atan2(qy - by, qx - bx);
      const degrees =
        (Math.abs(turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI))) *
          180) /
        Math.PI;
      if (degrees >= KEPT_TURN) {
        // The turn itself, for the point just before it where that lies near.
        if (spacing - left < spacing / 2 && made.length > 1) {
          made.pop();
        }
        made.push([qx, qy]);
        left = spacing;
      }
    }
  }
  // The end of an open line where it is; the start of a closed one once.
  const last = line.at(-1) as Point;
  const end = made.at(-1) as Point;
  if (Math.hypot(last[0] - end[0], last[1] - end[1]) > spacing / 2) {
    made.push(last);
  } else {
    made[made.length - 1] = last;
  }
  return closed ? made.slice(0, -1) : made;
}

/** A run of turns one way along points: how far it turns in degrees, where along the line it lies, and its first and last point. */
interface Bend {
  turn: number;
  at: number;
  from: number;
  to: number;
}

/** The bends along points: each run of turns one way. */
function bendsOf(points: readonly Point[], closed: boolean): Bend[] {
  const count = points.length;
  const bends: Bend[] = [];
  let along = 0;
  // The run of turns so far: from how far along to how far, and from which point to which.
  let current: {
    turn: number;
    start: number;
    end: number;
    from: number;
    to: number;
  } | null = null;
  const end = () => {
    if (current) {
      const { turn, start, from, to } = current;
      bends.push({ turn, at: (start + current.end) / 2, from, to });
      current = null;
    }
  };
  for (
    let index = closed ? 0 : 1;
    index < (closed ? count : count - 1);
    index += 1
  ) {
    const before = points[(index - 1 + count) % count] as Point;
    const point = points[index] as Point;
    const after = points[(index + 1) % count] as Point;
    along +=
      index === 0 ? 0 : Math.hypot(point[0] - before[0], point[1] - before[1]);
    const into = Math.atan2(point[1] - before[1], point[0] - before[0]);
    const out = Math.atan2(after[1] - point[1], after[0] - point[0]);
    let turn = ((out - into) * 180) / Math.PI;
    turn -= 360 * Math.round(turn / 360);
    if (Math.abs(turn) < STRAIGHT) {
      end();
      continue;
    }
    const open = current as typeof current;
    if (open && Math.sign(open.turn) === Math.sign(turn)) {
      open.turn += turn;
      open.end = along;
      open.to = index;
    } else {
      end();
      current = { turn, start: along, end: along, from: index, to: index };
    }
  }
  end();
  return bends;
}

/** The turn in degrees below which both bends of a step make a wobble, not a tooth. */
const GENTLE = 45;

/** How far in degrees off the axes the line between the bends of a step of the pixels runs at most. */
const AXIS = 15;

/** How far in degrees a direction runs off the nearest axis. */
function offAxis(dx: number, dy: number): number {
  const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 90;
  return Math.min(angle, 90 - angle);
}

/**
 * The stairs of a line: each two bends next to each other that turn back and forth, at
 * most a length apart; and the lengths of those that look like the steps of pixels: a
 * wobble of gentle bends, or two sharp ones with the line between them along an axis,
 * where few of its sharp steps run slanted and few of its sharp bends turn the same
 * way one after the other, as on a battlement. Sharp teeth that run slanted, and
 * battlements, are patterns.
 */
function stairsOf(
  points: readonly Point[],
  closed: boolean,
  longest: number,
): { steps: number[]; pixels: number[] } {
  const bends = bendsOf(points, closed).filter(
    (bend) => Math.abs(bend.turn) >= STEP_TURN,
  );
  const steps: number[] = [];
  const wobbles: number[] = [];
  const sharp: number[] = [];
  let [slanted, alike] = [0, 0];
  for (let at = 1; at < bends.length; at += 1) {
    const [one, two] = [bends[at - 1], bends[at]] as [Bend, Bend];
    const apart = two.at - one.at;
    if (apart > longest) {
      continue;
    }
    const gentle = Math.abs(one.turn) < GENTLE && Math.abs(two.turn) < GENTLE;
    if (Math.sign(one.turn) === Math.sign(two.turn)) {
      alike += gentle ? 0 : 1;
      continue;
    }
    steps.push(apart);
    if (gentle) {
      wobbles.push(apart);
      continue;
    }
    // The line between them, from the end of the one to the start of the other.
    const [ax, ay] = points[one.to] as Point;
    const [bx, by] = points[two.from] as Point;
    if (offAxis(bx - ax, by - ay) <= AXIS) {
      sharp.push(apart);
    } else {
      slanted += 1;
    }
  }
  // Pixels have each sharp step along an axis, and turn the same way twice seldom.
  const pixels = 4 * (alike + slanted) <= sharp.length;
  return { steps, pixels: pixels ? [...wobbles, ...sharp] : wobbles };
}

/**
 * How many steps of stairs parts have: two bends of STEP_TURN degrees or more that turn
 * back and forth, at most a length in mm apart, as the edges of pixels make them; and
 * the length of a step that looks like those of pixels, the middle one of them, or
 * null where none does.
 */
export function staircaseOf(
  parts: readonly Draft[],
  longest: number,
): { steps: number; size: number | null } {
  const found = parts.map((part) =>
    stairsOf(pointsAlong(part, longest / 8), part.closed, longest),
  );
  const pixels = found.flatMap((each) => each.pixels).sort((a, b) => a - b);
  return {
    steps: found.reduce((sum, each) => sum + each.steps.length, 0),
    size:
      pixels.length === 0
        ? null
        : (pixels[Math.floor(pixels.length / 2)] as number),
  };
}

/**
 * How many steps of stairs drawings traced from a picture have, all their parts on the
 * artboard together, as staircaseOf counts them; a job of the thread of the work, as
 * the 1.7 MB of path data of a photo traced in colours held up the main process for
 * half a second.
 */
export function drawingStairs(
  drawings: readonly (DrawObject & { kind: "path" })[],
  longest: number,
): number {
  return staircaseOf(drawings.flatMap(worldParts), longest).steps;
}

/** The steps of stairs in path data, as staircaseOf counts them; none in data that isn't a path. */
export function staircaseSteps(d: string, longest: number): number {
  return staircaseOf(parsePath(d) ?? [], longest).steps;
}

/** A part of the start and the segments of a fit, closed or open. */
function draftOf(
  start: Point,
  segments: readonly Segment[],
  closed: boolean,
): Draft {
  const anchors: Anchor[] = [{ at: start }];
  for (const segment of segments) {
    const last = anchors.at(-1) as Anchor;
    if ("c1" in segment) {
      anchors[anchors.length - 1] = { ...last, out: segment.c1 };
      anchors.push({ at: segment.to, in: segment.c2 });
    } else {
      anchors.push({ at: segment.to });
    }
  }
  if (closed) {
    // The last point is the first again: its handle goes to the first.
    const last = anchors.pop() as Anchor;
    const first = anchors[0] as Anchor;
    anchors[0] = { ...first, ...(last.in ? { in: last.in } : {}) };
  }
  return { closed, anchors };
}

/** The short lines between points, all round where they are closed. */
function linesOf(points: readonly Point[], closed: boolean): [Point, Point][] {
  return points
    .slice(closed ? 0 : 1)
    .map((point, at): [Point, Point] =>
      closed
        ? [point, points[(at + 1) % points.length] as Point]
        : [points[at] as Point, point],
    );
}

/** Whether a point lies within a tolerance of a short line, whose ends count for themselves. */
function touches(
  point: Point,
  [from, to]: [Point, Point],
  tolerance: number,
): boolean {
  return (
    toSegment(point, from, to) <= tolerance ||
    Math.hypot(point[0] - from[0], point[1] - from[1]) <= tolerance ||
    Math.hypot(point[0] - to[0], point[1] - to[1]) <= tolerance
  );
}

/** How many of the next short lines are looked at first for the next point. */
const AHEAD = 6;

/**
 * Whether every point lies within a tolerance of the short lines. Both run side by side,
 * so the line near a point is the one near the point before or one of the next; only a
 * point that none of these is near goes to the grid of them all.
 */
function within(
  points: readonly Point[],
  lines: readonly [Point, Point][],
  tolerance: number,
): boolean {
  let grid: SegmentGrid | null = null;
  let at = 0;
  return points.every((point) => {
    for (let step = 0; step < Math.min(AHEAD, lines.length); step += 1) {
      const next = (at + step) % lines.length;
      if (touches(point, lines[next] as [Point, Point], tolerance)) {
        at = next;
        return true;
      }
    }
    grid ??= new SegmentGrid(lines, tolerance * 2);
    for (const line of grid.near(point, point, tolerance * 1.5)) {
      if (touches(point, line, tolerance)) {
        at = lines.indexOf(line);
        return true;
      }
    }
    return false;
  });
}

/** Whether every point of one line lies within a tolerance of the other, both ways. */
function near(
  one: readonly Point[],
  two: readonly Point[],
  closed: boolean,
  tolerance: number,
): boolean {
  return (
    within(one, linesOf(two, closed), tolerance) &&
    within(two, linesOf(one, closed), tolerance)
  );
}

/**
 * A part made smooth within a tolerance in mm: its points evenly spaced at half the
 * tolerance, its corners found over twice the tolerance, so that the steps of pixels
 * no bigger than it are none, smoothed between them, and fitted with lines, arcs,
 * circles and cubic curves. Null where it stays as it is: smaller than four
 * tolerances, or the smooth line would stray farther than the tolerance from it.
 */
export function smoothPart(part: Draft, tolerance: number): Draft | null {
  const flat = pointsAlong(part, tolerance / 4);
  const { width, height } = boundsOf([flat]) as Bounds;
  if (Math.hypot(width, height) < 4 * tolerance) {
    return null;
  }
  // In steps of the spacing, as the fit takes the edges of pixels, two to a tolerance.
  const spacing = tolerance / 2;
  const even = evenly(flat, spacing, part.closed).map(
    ([x, y]): Point => [x / spacing, y / spacing],
  );
  const fitted = part.closed ? fitLoop(even, 1, 3) : fitLine(even, 1, 3);
  const back = ([x, y]: Point): Point => [x * spacing, y * spacing];
  const made = draftOf(
    back(fitted.start),
    fitted.segments.map((segment) =>
      "c1" in segment
        ? { c1: back(segment.c1), c2: back(segment.c2), to: back(segment.to) }
        : { to: back(segment.to) },
    ),
    part.closed,
  );
  return near(pointsAlong(made, tolerance / 4), flat, part.closed, tolerance)
    ? made
    : null;
}

/** What smoothing paths did: the parts made smooth and those kept, the points and the steps before and after. */
export interface Smoothed {
  readonly smoothed: number;
  readonly kept: number;
  readonly points: { readonly before: number; readonly after: number };
  readonly steps: { readonly before: number; readonly after: number };
}

/** The longest step in mm that the tolerance is found from, and the most tolerance found. */
const AUTO_STEP = 2;
const AUTO_MOST = 1;

/** The share of the length of a step that the tolerance is: enough to cut through it. */
const AUTO_SHARE = 0.75;

/**
 * The tolerance that smooths the steps of the pixels in parts away: three quarters of
 * the length of their steps of up to 2 mm, at most 1 mm, else a tenth of a mm, which
 * keeps teeth and battlements as they are.
 */
export function smoothTolerance(parts: readonly Draft[]): number {
  const { size } = staircaseOf(parts, AUTO_STEP);
  return size === null
    ? SMOOTH_TOLERANCE
    : Math.max(SMOOTH_LIMITS[0], Math.min(AUTO_MOST, size * AUTO_SHARE));
}

/**
 * The step that makes the paths among ids smooth within a tolerance in mm, each in its
 * place on the artboard; the tolerance from their steps where none is given. What it
 * did, and the tolerance; no operations where no part would change, and null where
 * no path is among them.
 */
export function smoothEdit(
  document: Document,
  ids: readonly Id[],
  tolerance?: number,
): {
  label: string;
  operations: Operation[];
  done: Smoothed;
  tolerance: number;
} | null {
  const paths = ids
    .map((id) => document.objects[id])
    .filter(
      (object): object is DrawObject & { kind: "path" } =>
        object?.kind === "path",
    );
  const each = paths.map((path) => worldParts(path));
  const all = each.flat();
  const chosen = tolerance ?? smoothTolerance(all);
  // Steps up to four tolerances long, so that those left after it count too.
  const longest = Math.max(4 * chosen, 0.2);
  let [smoothed, kept, before, after] = [0, 0, 0, 0];
  const operations: Operation[] = [];
  const made = each.map((parts, index) => {
    const path = paths[index] as DrawObject & { kind: "path" };
    const next = parts.map((part) => {
      before += part.anchors.length;
      const smooth = smoothPart(part, chosen);
      if (smooth) {
        smoothed += 1;
      } else {
        kept += 1;
      }
      after += (smooth ?? part).anchors.length;
      return smooth ?? part;
    });
    // Only where the data changes: a square stays a square, in its place.
    const d = toPathData(next);
    if (d !== toPathData(parts)) {
      const changed = { d, transform: IDENTITY };
      operations.push(
        {
          type: "update-object",
          id: path.id,
          patch: {
            ...changed,
            ...worldStyle(path),
            generator: undefined,
            constraints: undefined,
          },
        },
        // The sides between its new points are others: each that follows one keeps its place.
        ...followedAnew(document, path.id, changed, 2 * chosen),
      );
    }
    return next;
  });
  if (paths.length === 0) {
    return null;
  }
  return {
    label: `Smooth ${paths.length} path(s)`,
    operations: heldPins(document, operations),
    done: {
      smoothed,
      kept,
      points: { before, after },
      steps: {
        before: staircaseOf(all, longest).steps,
        after: staircaseOf(made.flat(), longest).steps,
      },
    },
    tolerance: chosen,
  };
}

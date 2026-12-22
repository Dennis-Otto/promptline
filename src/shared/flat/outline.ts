/**
 * The closed lines of a cut as the path of a part: a round hole or a round corner, which
 * a file of 3D writes as many short lines, is an arc again, so that the laser cuts it
 * round, and everything else stays to the point as the model has it. Plain functions, for
 * the thread of the work and the tests alike.
 */
import { type Anchor, type Point, toPathData } from "../document/path-data.ts";

/** How far a point may lie off a circle and still be of it at least, in mm. */
const ROUND = 0.01;

/**
 * How far it may lie off at most, where the lines of the file stray as far from the
 * circle themselves, as those of a ball of a few faces do, in mm.
 */
const MOST_ROUND = 0.1;

/** The most that a line of an arc turns from the one before, in radians: a polygon of twelve sides is a circle, one of eleven stays a polygon. */
const MOST_TURN = (31 * Math.PI) / 180;

/** The fewest points that show an arc, as any three lie on a circle. */
const LEAST_POINTS = 4;

/** The largest radius of an arc, in mm; a flatter one stays lines. */
const MOST_RADIUS = 5000;

/** The longest piece of an arc that one curve draws, in radians: within a millionth of its radius. */
const PIECE = Math.PI / 4;

/** The circle through three points; null where they lie on a line. */
function circleThrough(
  [ax, ay]: Point,
  [bx, by]: Point,
  [cx, cy]: Point,
): { readonly at: Point; readonly radius: number } | null {
  const [ux, uy, vx, vy] = [bx - ax, by - ay, cx - ax, cy - ay];
  const twice = 2 * (ux * vy - uy * vx);
  if (Math.abs(twice) < 1e-9) {
    return null;
  }
  const [u, v] = [ux * ux + uy * uy, vx * vx + vy * vy];
  const [x, y] = [(vy * u - uy * v) / twice, (ux * v - vx * u) / twice];
  return { at: [ax + x, ay + y], radius: Math.hypot(x, y) };
}

/** How far the line after a point turns from the one before it, in radians, positive to the left. */
function turnAt(before: Point, at: Point, after: Point): number {
  const [ux, uy] = [at[0] - before[0], at[1] - before[1]];
  const [vx, vy] = [after[0] - at[0], after[1] - at[1]];
  return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
}

/** The anchors of an arc round a point from one to another, the last one left out. */
function arcAnchors(
  centre: Point,
  radius: number,
  from: number,
  sweep: number,
): Anchor[] {
  const pieces = Math.max(1, Math.ceil(Math.abs(sweep) / PIECE - 1e-9));
  const step = sweep / pieces;
  const reach = (4 / 3) * Math.tan(step / 4) * radius;
  return Array.from({ length: pieces + 1 }, (_, at) => {
    const angle = from + at * step;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const point: Point = [centre[0] + radius * cos, centre[1] + radius * sin];
    const handle = (way: number): Point => [
      point[0] - way * reach * sin,
      point[1] + way * reach * cos,
    ];
    return {
      at: point,
      ...(at > 0 ? { in: handle(-1) } : {}),
      ...(at < pieces ? { out: handle(1) } : {}),
    };
  });
}

/** The anchors of a closed line, its arcs as curves. */
function anchorsOf(loop: readonly Point[]): Anchor[] {
  const count = loop.length;
  const point = (at: number) => loop[at % count] as Point;
  const turns = loop.map((each, at) =>
    turnAt(point(at + count - 1), each, point(at + 1)),
  );
  // From its sharpest corner on, so that no arc runs over the start, but for a circle.
  const start = turns.reduce(
    (best, turn, at) =>
      Math.abs(turn) > Math.abs(turns[best] as number) + 1e-9 ? at : best,
    0,
  );
  const end = start + count;
  /** The circle that a run of points lies on; null where they lie on none. */
  const circleOf = (from: number, to: number) => {
    // The ends of an arc stay where they are; a whole circle has none.
    const steps = to - from === count ? [1 / 3, 2 / 3] : [1 / 2, 1];
    const [second, third] = steps.map((part) =>
      point(from + Math.round((to - from) * part)),
    ) as [Point, Point];
    const circle = circleThrough(point(from), second, third);
    if (!circle || circle.radius > MOST_RADIUS) {
      return null;
    }
    const way = Math.sign(turns[(from + 1) % count] as number);
    let widest = 0;
    for (let at = from + 1; at < to; at += 1) {
      const turn = turns[at % count] as number;
      if (Math.sign(turn) !== way || Math.abs(turn) > MOST_TURN) {
        return null;
      }
      widest = Math.max(widest, Math.abs(turn));
    }
    // As far as the lines of a circle of such turns lie off it in their middle.
    const own = circle.radius * (1 - Math.cos(widest / 2));
    const free = Math.min(MOST_ROUND, Math.max(ROUND, own));
    // A line may lie farther off where the next ones are shorter, but a straight edge
    // beside a rounded corner is no part of its arc.
    const line = Math.max(ROUND, own * 1.5, Math.min(MOST_ROUND, own * 4.5));
    for (let at = from; at <= to; at += 1) {
      const [x, y] = point(at);
      const off = Math.hypot(x - circle.at[0], y - circle.at[1]);
      const [a, b] = point(at + 1);
      const half = Math.hypot(a - x, b - y) / 2;
      const bulge =
        at === to
          ? 0
          : circle.radius -
            Math.sqrt(Math.max(0, circle.radius ** 2 - half ** 2));
      if (Math.abs(off - circle.radius) > free || bulge > line) {
        return null;
      }
    }
    return circle;
  };
  const anchors: Anchor[] = [];
  let at = start;
  while (at < end) {
    // The longest arc from here: twice as long each time, then between the two last.
    let good = 0;
    let bad = end - at + 1;
    for (let next = LEAST_POINTS - 1; good < bad - 1; ) {
      if (next < bad && circleOf(at, at + next)) {
        good = next;
      } else {
        bad = Math.min(bad, next);
        if (good === 0) {
          break;
        }
      }
      next =
        bad > end - at
          ? Math.min(good * 2, end - at)
          : Math.floor((good + bad) / 2);
    }
    const circle = good > 0 ? circleOf(at, at + good) : null;
    if (!circle) {
      join(anchors, [{ at: point(at) }]);
      at += 1;
      continue;
    }
    const angle = (each: number) => {
      const [x, y] = point(each);
      return Math.atan2(y - circle.at[1], x - circle.at[0]);
    };
    let sweep = 0;
    for (let each = at; each < at + good; each += 1) {
      const by = angle(each + 1) - angle(each);
      sweep += by - Math.round(by / (2 * Math.PI)) * 2 * Math.PI;
    }
    join(anchors, arcAnchors(circle.at, circle.radius, angle(at), sweep));
    at += good;
  }
  // The end of a last arc is the start again.
  const [first, tail] = [anchors[0], anchors.at(-1)] as [Anchor, Anchor];
  if (
    anchors.length > 1 &&
    Math.hypot(first.at[0] - tail.at[0], first.at[1] - tail.at[1]) < 1e-3
  ) {
    anchors.pop();
    anchors[0] = { ...first, in: tail.in as Point };
  }
  return anchors;
}

/** Puts anchors after others, the first of them one with the last where they lie on each other. */
function join(anchors: Anchor[], more: readonly Anchor[]): void {
  const [first, ...rest] = more as [Anchor, ...Anchor[]];
  const last = anchors.at(-1);
  if (
    last &&
    Math.hypot(last.at[0] - first.at[0], last.at[1] - first.at[1]) < 1e-3
  ) {
    anchors[anchors.length - 1] = {
      ...last,
      ...(first.out ? { out: first.out } : {}),
    };
    anchors.push(...rest);
  } else {
    anchors.push(...more);
  }
}

/** The path data of closed lines, their arcs round, or of open ones as they are. */
export function outlineData(
  loops: readonly (readonly Point[])[],
  closed = true,
): string {
  return toPathData(
    loops.map((loop) => ({
      anchors: closed ? anchorsOf(loop) : loop.map((at) => ({ at })),
      closed,
    })),
  );
}

/**
 * The parts of a path as cubic curves that can be cut anywhere: points along them with
 * their directions, the curves from one of these to another, and parts made anew of such
 * pieces. What makes edges exact and rounds corners between curves works on them. Plain
 * functions.
 */
import type { Anchor, Draft, Point } from "./path-data.ts";

export const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
export const scale = (a: Point, s: number): Point => [a[0] * s, a[1] * s];
export const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
export const distance = (a: Point, b: Point) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]);
export const unit = (a: Point): Point => scale(a, 1 / (Math.hypot(...a) || 1));
export const mix = (a: Point, b: Point, t: number): Point =>
  add(scale(a, 1 - t), scale(b, t));

/** A segment of a part as a cubic curve; a line with its handles at its thirds. */
export type Cubic = readonly [Point, Point, Point, Point];

/** A point along a part: where, its direction, which segment and where within it, and how far it is to the next. */
export interface Sample {
  readonly at: Point;
  readonly way: Point;
  readonly segment: number;
  readonly t: number;
}

/** How far it is along the handles of a curve, which is at least as long as the curve. */
const reachOf = ([a, b, c, d]: Cubic) =>
  distance(a, b) + distance(b, c) + distance(c, d);

/**
 * The curves of a part, one from each point to the next, all round where it is closed;
 * two points at one place have none between them.
 */
export function cubicsOf({ anchors, closed }: Draft): Cubic[] {
  return (closed ? anchors : anchors.slice(0, -1))
    .map((from, index): Cubic => {
      const to = anchors[(index + 1) % anchors.length] as Anchor;
      return [
        from.at,
        from.out ?? mix(from.at, to.at, 1 / 3),
        to.in ?? mix(from.at, to.at, 2 / 3),
        to.at,
      ];
    })
    .filter((curve) => reachOf(curve) > 1e-9);
}

/** A cubic curve in two at t. */
export function split([a, b, c, d]: Cubic, t: number): [Cubic, Cubic] {
  const [ab, bc, cd] = [mix(a, b, t), mix(b, c, t), mix(c, d, t)];
  const [abc, bcd] = [mix(ab, bc, t), mix(bc, cd, t)];
  const middle = mix(abc, bcd, t);
  return [
    [a, ab, abc, middle],
    [middle, bcd, cd, d],
  ];
}

/** Whether a curve is a line: its handles on it. */
const isStraight = ([a, b, c, d]: Cubic) =>
  Math.abs(cross(sub(d, a), sub(b, a))) +
    Math.abs(cross(sub(d, a), sub(c, a))) <
  1e-9 * (1 + distance(a, d));

/** The points all along a closed part, about a step apart, without its first again at the end. */
export function samplesOf(curves: readonly Cubic[], step: number): Sample[] {
  return curves.flatMap((curve, segment) => {
    const count = Math.ceil(reachOf(curve) / step);
    return Array.from({ length: count }, (_, index) => {
      const t = index / count;
      // Towards its next handle, or what comes after it where that lies on the point itself.
      const [, [at, ...further]] = split(curve, t);
      const ahead = further.find((each) => distance(each, at) > 1e-9) as Point;
      return { at, way: unit(sub(ahead, at)), segment, t };
    });
  });
}

/** A piece of the new outline: a point to go straight to, or a curve with its handles. */
export type Piece = {
  readonly c1?: Point;
  readonly c2?: Point;
  readonly to: Point;
};

/** The curves of a part from one sample to another later one. */
export function between(
  curves: readonly Cubic[],
  from: Sample,
  to: Sample,
  whole: number,
): Piece[] {
  const pieces: Piece[] = [];
  const last = to.segment + whole * curves.length;
  for (let at = from.segment; at <= last; at += 1) {
    const curve = curves[at % curves.length] as Cubic;
    const end = at === last ? to.t : 1;
    const start = at === from.segment ? from.t : 0;
    if (end <= start) {
      continue;
    }
    const [, c1, c2, stop] = split(split(curve, end)[0], start / end)[1];
    pieces.push(isStraight(curve) ? { to: stop } : { c1, c2, to: stop });
  }
  return pieces;
}

/** Whether the way from one point to another goes straight on to a third. */
const goesOn = (from: Point, over: Point, to: Point) => {
  const [into, out] = [unit(sub(over, from)), unit(sub(to, over))];
  return Math.abs(cross(into, out)) < 1e-4 && dot(into, out) > 0;
};

/** A closed part of pieces from a point; pieces of no length left out, and lines that go straight on made one. */
export function partOf(start: Point, pieces: readonly Piece[]): Draft {
  const anchors: Anchor[] = [{ at: start }];
  for (const { c1, c2, to } of pieces) {
    const last = anchors.at(-1) as Anchor;
    if (distance(last.at, to) < 1e-4) {
      continue;
    }
    if (c1 && c2) {
      anchors[anchors.length - 1] = { ...last, out: c1 };
      anchors.push({ at: to, in: c2 });
    } else {
      // A line that goes on as the one before it is one with it.
      const before = anchors.at(-2);
      if (
        before &&
        !(before.out || last.in) &&
        goesOn(before.at, last.at, to)
      ) {
        anchors.pop();
      }
      anchors.push({ at: to });
    }
  }
  const [first, last] = [anchors[0] as Anchor, anchors.at(-1) as Anchor];
  if (anchors.length > 1 && distance(first.at, last.at) < 1e-4) {
    anchors.pop();
    anchors[0] = { ...first, ...(last.in ? { in: last.in } : {}) };
  }
  return { anchors, closed: true };
}

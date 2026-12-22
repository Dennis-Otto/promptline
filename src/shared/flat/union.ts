/**
 * Closed areas that overlap, touch or share an edge made one: what the bodies of a model
 * hold together where one plane cuts them, such as a board with the ends of the others in
 * its slots. Plain functions, for the thread of the work and the tests alike.
 */
import type { Point } from "../document/path-data.ts";
import { fromLine, mainWay, straightened, turnedLines } from "./section.ts";

/** How far beside an edge it is looked whether material lies there, in mm: narrower gaps between two areas close. */
const BESIDE = 1e-3;

/** How far apart two ends may lie and still be one, in mm. */
const JOINED = 4e-3;

/** A stretch of an edge, its material to the left. */
type Stretch = readonly [Point, Point];

/**
 * How many times closed lines run round a point: outlines, which run anticlockwise, count
 * one each and their holes take it away, so that it is more than none where any of the
 * areas has material.
 */
export function timesAround(
  loops: readonly (readonly Point[])[],
  [x, y]: Point,
): number {
  let times = 0;
  for (const loop of loops) {
    for (
      let at = 0, before = loop.length - 1;
      at < loop.length;
      before = at, at += 1
    ) {
      const [ax, ay] = loop[before] as Point;
      const [bx, by] = loop[at] as Point;
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
        times += by > ay ? 1 : -1;
      }
    }
  }
  return times;
}

/** Where a line meets another, by how far along the first: where they cross, or the ends of the other that lie on it. */
function meetings([a, b]: Stretch, [c, d]: Stretch): number[] {
  const [ux, uy] = [b[0] - a[0], b[1] - a[1]];
  const [vx, vy] = [d[0] - c[0], d[1] - c[1]];
  const long = ux * ux + uy * uy;
  const over = ux * vy - uy * vx;
  const along = ([x, y]: Point) => ((x - a[0]) * ux + (y - a[1]) * uy) / long;
  const off = ([x, y]: Point) =>
    Math.abs((x - a[0]) * uy - (y - a[1]) * ux) / Math.sqrt(long);
  const ends = [c, d].filter((end) => off(end) <= BESIDE).map(along);
  if (over !== 0) {
    const [wx, wy] = [c[0] - a[0], c[1] - a[1]];
    const across = (wx * uy - wy * ux) / over;
    if (across >= 0 && across <= 1) {
      ends.push((wx * vy - wy * vx) / over);
    }
  }
  return ends.filter((part) => part > 0 && part < 1);
}

/**
 * Numbers that lie within a hair of each other as one of them, along one axis. A file has
 * the same edge of two bodies a few millionths apart, and in a body turned in space no two
 * alike.
 */
function snapped(values: readonly number[]): Map<number, number> {
  const same = new Map<number, number>();
  let first = Number.NEGATIVE_INFINITY;
  for (const value of values.toSorted((a, b) => a - b)) {
    if (value - first > JOINED) {
      first = value;
    }
    same.set(value, first);
  }
  return same;
}

/**
 * Closed areas made one, each outline anticlockwise and each hole clockwise, as sectionOf
 * gives them: turned so that most of their edges run along the axes, where those of
 * several areas that lie on each other become one, then turned back.
 */
export function united(loops: readonly (readonly Point[])[]): Point[][] {
  const { turn } = mainWay(loops);
  const straight = turnedLines(loops, -turn);
  const [xs, ys] = [0, 1].map((axis) =>
    snapped(straight.flat().map((point) => point[axis] as number)),
  ) as [Map<number, number>, Map<number, number>];
  return turnedLines(
    merged(
      straight.map((loop) =>
        loop.map(([x, y]): Point => [xs.get(x) as number, ys.get(y) as number]),
      ),
    ),
    turn,
  );
}

function merged(loops: readonly (readonly Point[])[]): Point[][] {
  const edges = loops.flatMap((loop) =>
    loop.map(
      (from, at): Stretch => [from, loop[(at + 1) % loop.length] as Point],
    ),
  );
  const kept: Stretch[] = [];
  edges.forEach((edge, own) => {
    const [a, b] = edge;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const long = Math.hypot(dx, dy);
    const stops = edges.flatMap((other, at) =>
      at !== own && near(edge, other) ? meetings(edge, other) : [],
    );
    const parts = [0, ...stops.sort((one, other) => one - other), 1];
    for (let at = 0; at + 1 < parts.length; at += 1) {
      const [from, to] = [parts[at] as number, parts[at + 1] as number];
      if ((to - from) * long < BESIDE) {
        continue;
      }
      const middle = (from + to) / 2;
      const beside = (way: number): Point => [
        a[0] + dx * middle - (way * dy * BESIDE) / long,
        a[1] + dy * middle + (way * dx * BESIDE) / long,
      ];
      // An edge of all of them together has material on its left alone.
      if (
        timesAround(loops, beside(1)) > 0 &&
        timesAround(loops, beside(-1)) <= 0
      ) {
        kept.push([
          [a[0] + dx * from, a[1] + dy * from],
          [a[0] + dx * to, a[1] + dy * to],
        ]);
      }
    }
  });
  return chained(single(kept));
}

/** Stretches of edges without those that lie on a longer one, as where two areas share a side. */
function single(stretches: readonly Stretch[]): Stretch[] {
  const long = ([[ax, ay], [bx, by]]: Stretch) => Math.hypot(bx - ax, by - ay);
  const kept: Stretch[] = [];
  for (const stretch of stretches.toSorted((a, b) => long(b) - long(a))) {
    const [from, to] = stretch;
    if (
      !kept.some(
        (other) =>
          near(stretch, other) &&
          fromLine(from, ...other) <= JOINED &&
          fromLine(to, ...other) <= JOINED &&
          long([other[0], from]) <= long([other[0], to]),
      )
    ) {
      kept.push(stretch);
    }
  }
  return kept;
}

/** Whether the boxes of two edges touch. */
function near([a, b]: Stretch, [c, d]: Stretch): boolean {
  return [0, 1].every(
    (axis) =>
      Math.min(a[axis] as number, b[axis] as number) <=
        Math.max(c[axis] as number, d[axis] as number) + JOINED &&
      Math.min(c[axis] as number, d[axis] as number) <=
        Math.max(a[axis] as number, b[axis] as number) + JOINED,
  );
}

/** Whether two ends lie on each other. */
function together([x, y]: Point, [a, b]: Point): boolean {
  return Math.hypot(x - a, y - b) <= JOINED;
}

/** Stretches of edges put together into closed lines, by the ends that lie on each other. */
function chained(stretches: readonly Stretch[]): Point[][] {
  const open = [...stretches];
  const loops: Point[][] = [];
  for (let first = open.pop(); first; first = open.pop()) {
    const loop = [...first];
    for (;;) {
      const end = loop.at(-1) as Point;
      const next = open.findIndex(([from]) => together(from, end));
      if (together(loop[0] as Point, end) || next < 0) {
        break;
      }
      const [[, to]] = open.splice(next, 1) as [Stretch];
      loop.push(to);
    }
    const line = straightened(loop);
    if (line.length > 2) {
      loops.push(line);
    }
  }
  return loops;
}

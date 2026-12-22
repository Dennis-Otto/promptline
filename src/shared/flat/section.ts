/**
 * The cut of a plane through a body: closed lines on the plane, each outline anticlockwise
 * and each hole clockwise as one looks at the plane from the tip of its normal. The lines
 * run from edge to edge of the triangles that the plane cuts, so that they close by the
 * edges they share, not by how near their points lie. A point right on the plane counts as
 * above it, for each triangle alike.
 */
import type { Point } from "../document/path-data.ts";
import { dot, minus, plus, times, type Vec3 } from "../papercraft/mesh.ts";
import type { Body } from "./bodies.ts";

/** A plane with directions of its own: x and y on it, and its normal, x crossed with y, each of length 1. */
export interface Plane {
  readonly x: Vec3;
  readonly y: Vec3;
  readonly normal: Vec3;
}

/** How far a point may lie off the line between its neighbours and still go, in mm. */
export const STRAIGHT = 0.002;

/** How far apart the ends of two lines may lie and still be one line, in mm. */
const BRIDGE = 0.05;

/** The place of a point of space on a plane. */
export function onPlane(plane: Plane, point: Vec3): Point {
  return [dot(point, plane.x), dot(point, plane.y)];
}

/** The area within a closed line, positive where it runs anticlockwise, in mm². */
export function areaOf(loop: readonly Point[]): number {
  let twice = 0;
  loop.forEach(([x, y], at) => {
    const [a, b] = loop[(at + 1) % loop.length] as Point;
    twice += x * b - a * y;
  });
  return twice / 2;
}

/** How far a point lies from the line through two others, in mm. */
function offLine([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const long = Math.hypot(bx - ax, by - ay);
  // One that goes there and back lies on its line.
  return long === 0
    ? 0
    : Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / long;
}

/**
 * A closed line without the points that lie on the straight between their neighbours, as
 * the halves of each flat side give them, and without those that lie on each other.
 */
export function straightened(loop: readonly Point[]): Point[] {
  const apart = ([x, y]: Point, [a, b]: Point) =>
    Math.hypot(x - a, y - b) > STRAIGHT;
  // Those that lie on each other first, as a few in a corner would each go for the others.
  const single = loop.reduce<Point[]>((kept, point) => {
    const last = kept.at(-1);
    if (!last || apart(point, last)) {
      kept.push(point);
    }
    return kept;
  }, []);
  while (
    single.length > 1 &&
    !apart(single[0] as Point, single.at(-1) as Point)
  ) {
    single.pop();
  }
  let points = single;
  for (;;) {
    const kept: Point[] = [];
    points.forEach((point, at) => {
      const before = (kept.at(-1) ?? points.at(-1)) as Point;
      const after = points[(at + 1) % points.length] as Point;
      if (offLine(point, before, after) > STRAIGHT) {
        kept.push(point);
      }
    });
    if (kept.length === points.length || kept.length < 3) {
      return kept;
    }
    points = kept;
  }
}

/** The closed lines in which a plane at a height along its normal cuts a body. */
export function sectionOf(body: Body, plane: Plane, height: number): Point[][] {
  const { points, triangles } = body;
  const [nx, ny, nz] = plane.normal;
  const over = new Float64Array(points.length);
  for (let at = 0; at < points.length; at += 1) {
    const [x, y, z] = points[at] as Vec3;
    over[at] = x * nx + y * ny + z * nz - height;
  }
  const above = (point: number) => (over[point] as number) >= 0;
  // From each edge that the plane cuts to the next, with the point on the first.
  const next = new Map<number, number[]>();
  const place = new Map<number, Point>();
  const crossing = (a: number, b: number) => {
    const [low, high] = a < b ? [a, b] : [b, a];
    const key = low * points.length + high;
    if (!place.has(key)) {
      const [from, to] = [points[low] as Vec3, points[high] as Vec3];
      const [d, e] = [over[low] as number, over[high] as number];
      place.set(
        key,
        onPlane(plane, plus(from, times(minus(to, from), d / (d - e)))),
      );
    }
    return key;
  };
  for (const [a, b, c] of triangles) {
    const [one, two, three] = [above(a), above(b), above(c)];
    if (one === two && two === three) {
      continue;
    }
    // Along the plane with the material to the left: from the side of the triangle that
    // goes down through the plane to the one that comes up.
    const from =
      one && !two
        ? crossing(a, b)
        : two && !three
          ? crossing(b, c)
          : crossing(c, a);
    const to =
      !one && two
        ? crossing(a, b)
        : !two && three
          ? crossing(b, c)
          : crossing(c, a);
    const list = next.get(from);
    if (list) {
      list.push(to);
    } else {
      next.set(from, [to]);
    }
  }
  bridge(next, place);
  const loops: Point[][] = [];
  for (const start of [...next.keys()]) {
    let at = start;
    const loop: Point[] = [];
    for (
      let to = next.get(at)?.pop();
      to !== undefined;
      to = next.get(at)?.pop()
    ) {
      loop.push(place.get(at) as Point);
      at = to;
    }
    // One that doesn't come back, as of a body that is open, is no outline.
    if (at === start) {
      const line = straightened(loop);
      if (line.length > 2) {
        loops.push(line);
      }
    }
  }
  return loops;
}

/**
 * Joins the lines that end where none goes on to the nearest that begins where none ends,
 * as where an edge of one triangle meets those of two others, whose ends the plane then
 * cuts beside each other rather than in one.
 */
function bridge(
  next: Map<number, number[]>,
  place: ReadonlyMap<number, Point>,
): void {
  const over = new Map<number, number>();
  for (const [from, list] of next) {
    over.set(from, (over.get(from) ?? 0) + list.length);
    for (const to of list) {
      over.set(to, (over.get(to) ?? 0) - 1);
    }
  }
  const begins = [...over].flatMap(([key, count]) => (count > 0 ? [key] : []));
  for (const [end, count] of over) {
    if (count >= 0) {
      continue;
    }
    const [x, y] = place.get(end) as Point;
    const off = (key: number) => {
      const [a, b] = place.get(key) as Point;
      return Math.hypot(a - x, b - y);
    };
    const at = begins.reduce(
      (best, key, index) =>
        off(key) < off(begins[best] as number) ? index : best,
      0,
    );
    const nearest = begins[at];
    if (nearest !== undefined && off(nearest) <= BRIDGE) {
      next.set(end, [...(next.get(end) ?? []), nearest]);
      begins.splice(at, 1);
    }
  }
}

/**
 * Whether two parts are copies of one outline, however each is turned or turned over:
 * as large, and lying on each other line by line, their holes too. The letters of
 * label_parts and the list of the parts of a guide ask it: two walls whose slots sit ten
 * mm apart have the same area and the same length, but the piece takes each only in its
 * own place. Plain functions, so that both tell copies alike.
 */
import { fewerLines } from "../document/fewer-lines.ts";
import type { Point } from "../document/path-data.ts";
import { toSegment } from "../document/region.ts";
import type { SolidPart } from "./parts.ts";

/** How far a point of a run of short lines may lie off the fewer lines that stand for them here, in mm. */
const LINE_TOLERANCE = 0.1;

/** How far apart the lines of two copies may lie at least, in mm, where a share of their size is less. */
const LEAST_APART = 0.3;

/** How many points of one part the farthest point of another is laid on at most. */
const MOST_TURNS = 64;

/** What copies of an outline share, however each is turned or turned over. */
interface Shape {
  readonly length: number;
  /** How far its material spreads from its middle: its polar moment by its area. */
  readonly spread: number;
  readonly holeAreas: readonly number[];
  /** The points of its outline, and the corners of it and of its holes, from the middle of its material. */
  readonly points: readonly Point[];
  readonly outline: readonly Point[];
  readonly holes: readonly (readonly Point[])[];
  /** The longer side of its box. */
  readonly size: number;
}

/** The area and the polar moment of a loop about a point, whichever way it turns. */
function moments(
  loop: readonly Point[],
  [cx, cy]: Point,
): { area: number; polar: number; length: number } {
  let twice = 0;
  let polar = 0;
  let length = 0;
  loop.forEach(([x0, y0], at) => {
    const [x1, y1] = loop[(at + 1) % loop.length] as Point;
    const [a, b, c, d] = [x0 - cx, y0 - cy, x1 - cx, y1 - cy];
    const cross = a * d - c * b;
    twice += cross;
    polar += cross * (a * a + a * c + c * c + b * b + b * d + d * d);
    length += Math.hypot(c - a, d - b);
  });
  return {
    area: Math.abs(twice) / 2,
    polar: Math.abs(polar) / 12,
    length,
  };
}

/** The points of a loop from a point. */
function pointsFrom(loop: readonly Point[], [cx, cy]: Point): Point[] {
  return loop.map(([x, y]): Point => [x - cx, y - cy]);
}

/** The corners of a loop, a curve of many short lines as fewer. */
function cornersOf(loop: readonly Point[]): Point[] {
  const anchors = loop.map((at) => ({ at }));
  return fewerLines({ closed: true, anchors }, LINE_TOLERANCE).anchors.map(
    ({ at }) => at,
  );
}

/** The shape of each part, worked out once for it. */
const shapes = new WeakMap<SolidPart, Shape>();

function shapeOf(part: SolidPart): Shape {
  let shape = shapes.get(part);
  if (!shape) {
    const outline = moments(part.outline, part.centroid);
    const holes = part.holeLines.map((line) => moments(line, part.centroid));
    const polar = holes.reduce((sum, hole) => sum - hole.polar, outline.polar);
    const points = pointsFrom(part.outline, part.centroid);
    shape = {
      length: holes.reduce((sum, hole) => sum + hole.length, outline.length),
      spread: polar / Math.max(part.area, 1e-9),
      holeAreas: holes.map((hole) => hole.area).sort((a, b) => a - b),
      points,
      outline: cornersOf(points),
      holes: part.holeLines.map((line) =>
        cornersOf(pointsFrom(line, part.centroid)),
      ),
      size: Math.max(part.box.width, part.box.height),
    };
    shapes.set(part, shape);
  }
  return shape;
}

/** Whether every point of some lines lies on one of the other lines, within so many mm. */
function on(
  lines: readonly (readonly Point[])[],
  others: readonly (readonly Point[])[],
  within: number,
): boolean {
  return lines.every((line) =>
    line.every((point) =>
      others.some((other) =>
        other.some(
          (from, at) =>
            toSegment(point, from, other[(at + 1) % other.length] as Point) <=
            within,
        ),
      ),
    ),
  );
}

/** How far a point lies from the middle. */
const reachOf = ([x, y]: Point) => Math.hypot(x, y);

/**
 * Whether two parts lie on each other within so many mm, middle on middle, one turned or
 * turned over: its point farthest from the middle laid in turn on each point of the
 * other that lies about as far, the nearest to it first.
 */
function coincide(one: Shape, other: Shape, within: number): boolean {
  const top = one.points.reduce((best, point) =>
    reachOf(point) > reachOf(best) ? point : best,
  );
  const off = (point: Point) => Math.abs(reachOf(point) - reachOf(top));
  const corners = other.points
    .filter((point) => off(point) <= within)
    .sort((a, b) => off(a) - off(b))
    .slice(0, MOST_TURNS);
  return [1, -1].some((side) =>
    corners.some((corner) => {
      const angle =
        Math.atan2(corner[1], corner[0]) - Math.atan2(top[1], side * top[0]);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const laid = (points: readonly Point[]) =>
        points.map(
          ([x, y]): Point => [
            cos * side * x - sin * y,
            sin * side * x + cos * y,
          ],
        );
      const outline = [laid(one.outline)];
      const holes = one.holes.map(laid);
      return (
        on(outline, [other.outline], within) &&
        on(holes, other.holes, within) &&
        on([other.outline], outline, within) &&
        on(other.holes, holes, within)
      );
    }),
  );
}

/**
 * Whether two parts are copies of one outline: as much material, as long lines, spread as
 * far, and holes as large, each within a share of itself, and lying on each other within
 * that share of their size, at least LEAST_APART.
 */
export function areCopies(
  one: SolidPart,
  other: SolidPart,
  share: number,
): boolean {
  if (one === other) {
    return true;
  }
  const near = (a: number, b: number) =>
    Math.abs(a - b) <= share * Math.max(a, b) + 0.01;
  if (one.holes !== other.holes || !near(one.area, other.area)) {
    return false;
  }
  const [a, b] = [shapeOf(one), shapeOf(other)];
  return (
    near(a.length, b.length) &&
    near(a.spread, b.spread) &&
    a.holeAreas.every((area, at) => near(area, b.holeAreas[at] as number)) &&
    coincide(a, b, Math.max(LEAST_APART, share * Math.max(a.size, b.size)))
  );
}

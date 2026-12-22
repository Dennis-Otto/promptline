/**
 * Whether two parts are copies of one, however each is turned or turned over: as large,
 * and lying on each other line by line, their holes too, and what is engraved, scored or
 * printed on them. The letters of label_parts and the list of the parts of a guide ask
 * it: two walls whose slots sit ten mm apart have the same area and the same length, but
 * the piece takes each only in its own place; and the discs of a number lock are one
 * outline turned about its middle, but each has its notch at another of its digits, so
 * that a lock with two of them swapped opens at another code. One of 5 mm is no copy of
 * one of 3 mm either, as each fits only the slots made for it. Plain functions, so that
 * both tell copies alike.
 */
import { checkThickness } from "../document/check.ts";
import { fewerLines } from "../document/fewer-lines.ts";
import type { Document, DrawObject, Process } from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import { toSegment } from "../document/region.ts";
import { markLines, markPoints } from "./mark-check.ts";
import {
  backArea,
  backPoint,
  faceObjects,
  frontArea,
  isLetter,
  layerOfObjects,
} from "./marks.ts";
import type { SolidPart } from "./parts.ts";

/** How far a point of a run of short lines may lie off the fewer lines that stand for them here, in mm. */
const LINE_TOLERANCE = 0.1;

/** How far apart the lines of two copies may lie at least, in mm, where a share of their size is less. */
const LEAST_APART = 0.3;

/**
 * How far apart the marks of two copies may lie at most, in mm, however large they are:
 * less than two digits of 2 mm, the least that a disc of a lock has, differ by.
 */
const MARKS_APART = 0.5;

/** How many points along its lines tell a mark from another. */
const MARK_POINTS = 256;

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

/** What the laser or a printer leaves on a part, from the middle of the part's material, as its front reads. */
interface Mark {
  readonly back: boolean;
  readonly process: Process;
  /** The data of a picture; null for a drawing. */
  readonly src: string | null;
  /** Points along its lines, evenly apart from where it was begun; those of its box for a picture. */
  readonly points: readonly Point[];
  /** Its lines, each closed: an open one goes there and back. */
  readonly lines: readonly (readonly Point[])[];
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

/** The marks of the parts of each document, worked out once for it. */
const marksKept = new WeakMap<Document, Map<SolidPart, readonly Mark[]>>();

/**
 * What lies on the front of a part, and on the back that place_parts gave it, but for the
 * letters of label_parts, which copies take where each hides them best.
 */
function marksOf(document: Document, part: SolidPart): readonly Mark[] {
  const kept = marksKept.get(document) ?? new Map<SolidPart, readonly Mark[]>();
  marksKept.set(document, kept);
  let marks = kept.get(part);
  if (!marks) {
    const layers = layerOfObjects(document);
    const back = document.assembly?.parts[part.id]?.back;
    const [cx, cy] = part.centroid;
    const front = (at: Point): Point => [at[0] - cx, at[1] - cy];
    const faces = [{ area: frontArea(part), from: front, back: false }];
    if (back) {
      const area = backArea(document, part, back);
      const from = ([x, y]: Point): Point => {
        const [u, v] = backPoint(part, back.flip, [
          x - area.box.x,
          y - area.box.y,
        ]);
        return front([u + part.box.x, v + part.box.y]);
      };
      faces.push({ area, from, back: true });
    }
    marks = faces.flatMap((face) =>
      faceObjects(document, face.area).flatMap((id): Mark[] => {
        const object = document.objects[id] as DrawObject;
        const layer = layers.get(id) as Document["layers"][number];
        return isLetter(object, layer)
          ? []
          : [
              {
                back: face.back,
                process: object.process ?? layer.process,
                src: object.kind === "image" ? object.src : null,
                points: markPoints(object, MARK_POINTS).map(face.from),
                lines: markLines(object).map((line) => {
                  const points = line.map(face.from);
                  return [...points, ...points.slice(1, -1).reverse()];
                }),
              },
            ];
      }),
    );
    kept.set(part, marks);
  }
  return marks;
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
 * Whether two marks are the same within so many mm: point by point, as copies are drawn,
 * or line on line, a drawing begun elsewhere. A picture is the same only as it stands.
 */
function sameMark(one: Mark, other: Mark, within: number): boolean {
  return (
    one.back === other.back &&
    one.process === other.process &&
    one.src === other.src &&
    (one.points.every(([x, y], at) => {
      const to = other.points[at];
      return to !== undefined && Math.hypot(x - to[0], y - to[1]) <= within;
    }) ||
      (one.src === null &&
        on([one.points], other.lines, within) &&
        on([other.points], one.lines, within)))
  );
}

/** Whether each mark of some is among others, first looked for at its own place, where copies have it. */
function among(
  marks: readonly Mark[],
  others: readonly Mark[],
  within: number,
): boolean {
  return marks.every(
    (mark, at) =>
      sameMark(mark, others[at] as Mark, within) ||
      others.some((other) => sameMark(mark, other, within)),
  );
}

/** The turns that lay the farthest of some points on each of others that lies about as far, the nearest to it first. */
function turnsOf(
  points: readonly Point[],
  others: readonly Point[],
  side: number,
  within: number,
): number[] {
  const [top, ...rest] = points;
  if (!top) {
    return [];
  }
  const farthest = rest.reduce(
    (best, point) => (reachOf(point) > reachOf(best) ? point : best),
    top,
  );
  const off = (point: Point) => Math.abs(reachOf(point) - reachOf(farthest));
  return others
    .filter((point) => off(point) <= within)
    .sort((a, b) => off(a) - off(b))
    .slice(0, MOST_TURNS)
    .map(
      (corner) =>
        Math.atan2(corner[1], corner[0]) -
        Math.atan2(farthest[1], side * farthest[0]),
    );
}

/**
 * Whether two parts lie on each other within so many mm with their marks, middle on
 * middle, one turned or turned over: laid by the points of its outline farthest from the
 * middle, and by those of its marks, as a round part fits its outline at every turn. A
 * part with marks isn't turned over, as they would lie on its other side.
 */
function coincide(
  one: Shape,
  other: Shape,
  marks: readonly Mark[],
  others: readonly Mark[],
  within: number,
): boolean {
  if (marks.length !== others.length) {
    return false;
  }
  const apart = Math.min(within, MARKS_APART);
  const pointsOf = (of: readonly Mark[]) => of.flatMap((mark) => mark.points);
  return (marks.length > 0 ? [1] : [1, -1]).some((side) =>
    [
      ...turnsOf(pointsOf(marks), pointsOf(others), side, apart),
      ...turnsOf(one.points, other.points, side, within),
    ].some((angle) => {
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
      if (
        !(
          on(outline, [other.outline], within) &&
          on(holes, other.holes, within) &&
          on([other.outline], outline, within) &&
          on(other.holes, holes, within)
        )
      ) {
        return false;
      }
      const turned = marks.map((mark) => ({
        ...mark,
        points: laid(mark.points),
        lines: mark.lines.map(laid),
      }));
      return among(turned, others, apart) && among(others, turned, apart);
    }),
  );
}

/**
 * Whether two parts of a document are copies of one: as thick, as much material, as long lines,
 * spread as far, and holes as large, each within a share of itself, and lying on each
 * other within that share of their size, at least LEAST_APART, with the same marks.
 */
export function areCopies(
  document: Document,
  one: SolidPart,
  other: SolidPart,
  share: number,
): boolean {
  if (one === other) {
    return true;
  }
  const near = (a: number, b: number) =>
    Math.abs(a - b) <= share * Math.max(a, b) + 0.01;
  const sheetOf = (part: SolidPart) =>
    document.assembly?.parts[part.id]?.thickness ?? checkThickness(document);
  if (
    sheetOf(one) !== sheetOf(other) ||
    one.holes !== other.holes ||
    !near(one.area, other.area)
  ) {
    return false;
  }
  const [a, b] = [shapeOf(one), shapeOf(other)];
  return (
    near(a.length, b.length) &&
    near(a.spread, b.spread) &&
    a.holeAreas.every((area, at) => near(area, b.holeAreas[at] as number)) &&
    coincide(
      a,
      b,
      marksOf(document, one),
      marksOf(document, other),
      Math.max(LEAST_APART, share * Math.max(a.size, b.size)),
    )
  );
}

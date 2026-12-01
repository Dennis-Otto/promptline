/**
 * Relations between objects, a step of decision 0040 beyond the constraints of one
 * path: an object follows a point on a side of a path, such as a hole that stays at
 * the middle of a side of a panel, its centre where the side is at a share of its
 * length, from its point `side` to the next. After each step the history moves every
 * object that follows to where its side is now, in the same step, so that one undo
 * takes both back. Plain functions, for the window and the chat alike.
 */
import { boxOf } from "./check.ts";
import { nextPoint, pointsOf } from "./constraints.ts";
import type { Document, DrawObject, Follow } from "./model.ts";
import type { Operation } from "./operations.ts";
import { type Point, parsePath } from "./path-data.ts";

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** The path and the two points of the side that an object follows; null where it is gone. */
function sideOf(
  document: Document,
  follow: Follow,
): { path: DrawObject; a: Point; b: Point } | null {
  const path = document.objects[follow.id];
  const corners = path ? cornersOf(path) : null;
  const to = corners ? corners.next(follow.side) : null;
  if (!(path && corners && to !== null)) {
    return null;
  }
  const { points } = corners;
  return { path, a: points[follow.side] as Point, b: points[to] as Point };
}

/**
 * The points where the sides of an object start, in its own coordinates, and the point
 * where each side ends: those of a path, or the corners of a rectangle clockwise from
 * its top left, its rounded corners left out; null for an object without sides.
 */
function cornersOf(
  object: DrawObject,
): { points: Point[]; next: (side: number) => number | null } | null {
  if (object.kind === "rect") {
    const { width, height } = object;
    return {
      points: [
        [0, 0],
        [width, 0],
        [width, height],
        [0, height],
      ],
      next: (side) =>
        Number.isInteger(side) && side >= 0 && side < 4 ? (side + 1) % 4 : null,
    };
  }
  const parts = object.kind === "path" ? parsePath(object.d) : null;
  return parts
    ? { points: pointsOf(parts), next: (side) => nextPoint(parts, side) }
    : null;
}

/** An angle in degrees from -180 up to 180. */
const normal = (degrees: number) =>
  ((((degrees + 180) % 360) + 360) % 360) - 180;

/** The way of a side on the artboard, in degrees, as the screen shows it with y down. */
function sideAngle(side: { path: DrawObject; a: Point; b: Point }): number {
  const [m0, m1, m2, m3] = side.path.transform;
  const [x, y] = [side.b[0] - side.a[0], side.b[1] - side.a[1]];
  return (Math.atan2(m1 * x + m3 * y, m0 * x + m2 * y) * 180) / Math.PI;
}

/** The angle of an object on the artboard, in degrees, from its transform. */
const angleOf = (transform: readonly number[]) =>
  (Math.atan2(transform[1] as number, transform[0] as number) * 180) / Math.PI;

/**
 * The angle between an object with a transform and the way of the side that it
 * follows, in degrees, rounded to a hundredth; null where the side is gone.
 */
export function turnOf(
  document: Document,
  follow: Follow,
  transform: readonly number[],
): number | null {
  const side = sideOf(document, follow);
  return side
    ? Math.round(normal(angleOf(transform) - sideAngle(side)) * 100) / 100 + 0
    : null;
}

/** Where on the artboard an object that follows has its centre; null where its side is gone. */
export function followPoint(document: Document, follow: Follow): Point | null {
  const side = sideOf(document, follow);
  if (!side) {
    return null;
  }
  const { path, a, b } = side;
  // Across the side by its distance, to the right of the way from its start as the
  // screen shows it, y down: inside a path drawn clockwise, as a rectangle is.
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const offset = follow.offset ?? 0;
  const [x, y] = [
    a[0] + (b[0] - a[0]) * follow.at - ((b[1] - a[1]) / length) * offset,
    a[1] + (b[1] - a[1]) * follow.at + ((b[0] - a[0]) / length) * offset,
  ];
  const [m0, m1, m2, m3, m4, m5] = path.transform;
  return [m0 * x + m2 * y + m4, m1 * x + m3 * y + m5];
}

/**
 * The moves that bring every object that follows a side to where the side is now:
 * its box centred on the point; none for one that is there, or whose side is gone.
 */
export function followOperations(document: Document): Operation[] {
  return Object.values(document.objects).flatMap((object): Operation[] => {
    const follows = object.follows;
    const target = follows ? followPoint(document, follows) : null;
    // One that turns with its side first takes the angle of the side and its own.
    const turned =
      follows && target ? turnedTransform(document, object, follows) : null;
    const box = turned
      ? boxOf({ ...object, transform: turned } as DrawObject)
      : null;
    if (!(target && turned && box)) {
      return [];
    }
    const dx = target[0] - (box.x + box.width / 2);
    const dy = target[1] - (box.y + box.height / 2);
    if (
      Math.abs(dx) < 1e-6 &&
      Math.abs(dy) < 1e-6 &&
      turned === object.transform
    ) {
      return [];
    }
    const [a, b, c, d, e, f] = turned;
    return [
      {
        type: "update-object",
        id: object.id,
        patch: { transform: [a, b, c, d, tidy(e + dx), tidy(f + dy)] },
      },
    ];
  });
}

/**
 * Where on its own side an object that follows would be with its centre at a point on
 * the artboard: the share of the side nearest to the point, from 0 to 1, and how far
 * across the side the point is, positive inside a path drawn clockwise; null where
 * the side is gone or the transform of the path can't be turned back.
 */
export function slideFollow(
  document: Document,
  follow: Follow,
  point: Point,
): Follow | null {
  const side = sideOf(document, follow);
  const local = side ? toPath(side.path, point) : null;
  if (!(side && local)) {
    return null;
  }
  const { a, b } = side;
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return { ...follow, at: 0 };
  }
  const [px, py] = [local[0] - a[0], local[1] - a[1]];
  const at = Math.min(1, Math.max(0, (px * dx + py * dy) / length / length));
  const offset = Math.round(((dx * py - dy * px) / length) * 100) / 100 + 0;
  const { offset: _, ...rest } = follow;
  return {
    ...rest,
    at: Math.round(at * 1000) / 1000,
    ...(offset ? { offset } : {}),
  };
}

/**
 * The changes of what the objects follow that a step makes when it moves them: each
 * object that follows and that the step moves without saying what it follows slides
 * along its side to where its centre is now, so that a drag on the canvas or a move
 * by an agent takes it along the side instead of back to where it was.
 */
export function slideOperations(
  document: Document,
  operations: readonly Operation[],
): Operation[] {
  const moved = new Set(
    operations.flatMap((operation) =>
      operation.type === "update-object" &&
      "transform" in operation.patch &&
      !("follows" in operation.patch)
        ? [operation.id]
        : [],
    ),
  );
  return [...moved].flatMap((id): Operation[] => {
    const object = document.objects[id];
    const follows = object?.follows;
    const box = follows ? boxOf(object as DrawObject) : null;
    if (!(follows && box)) {
      return [];
    }
    const placed = slideFollow(document, follows, [
      box.x + box.width / 2,
      box.y + box.height / 2,
    ]);
    // One that turns with its side keeps the angle to it that the step gave it.
    const slid =
      placed && follows.turn !== undefined
        ? {
            ...placed,
            turn: turnOf(
              document,
              follows,
              (object as DrawObject).transform,
            ) as number,
          }
        : placed;
    return slid &&
      (slid.at !== follows.at ||
        slid.offset !== follows.offset ||
        slid.turn !== follows.turn)
      ? [{ type: "update-object", id, patch: { follows: slid } }]
      : [];
  });
}

/** A point on the artboard in the coordinates of a path; null where its transform can't be turned back. */
function toPath(path: DrawObject, point: Point): Point | null {
  const [a, b, c, d, e, f] = path.transform;
  const det = a * d - b * c;
  if (det === 0) {
    return null;
  }
  const [x, y] = [point[0] - e, point[1] - f];
  return [(d * x - c * y) / det, (a * y - b * x) / det];
}

/**
 * The transform of an object that follows, turned on the artboard to the angle of
 * its side and its own; the same transform for one that keeps its own angle, or that
 * has it.
 */
function turnedTransform(
  document: Document,
  object: DrawObject,
  follow: Follow,
): readonly [number, number, number, number, number, number] {
  const side = sideOf(document, follow) as NonNullable<
    ReturnType<typeof sideOf>
  >;
  const by =
    follow.turn === undefined
      ? 0
      : normal(sideAngle(side) + follow.turn - angleOf(object.transform));
  if (Math.abs(by) < 1e-6) {
    return object.transform;
  }
  const [cos, sin] = [
    Math.cos((by * Math.PI) / 180),
    Math.sin((by * Math.PI) / 180),
  ];
  const [a, b, c, d, e, f] = object.transform;
  return [
    cos * a - sin * b,
    sin * a + cos * b,
    cos * c - sin * d,
    sin * c + cos * d,
    e,
    f,
  ];
}

/**
 * The side of a path nearest to a point on the artboard, and the share of its length
 * where the point is nearest to it, from 0 to 1; null for a path without sides or
 * whose transform can't be turned back.
 */
export function nearestSide(
  path: DrawObject,
  point: Point,
): { side: number; at: number; distance: number } | null {
  const corners = cornersOf(path);
  const local = toPath(path, point);
  if (!(corners && local)) {
    return null;
  }
  const { points } = corners;
  let best: { side: number; at: number; distance: number } | null = null;
  for (const [side, start] of points.entries()) {
    const to = corners.next(side);
    if (to === null) {
      continue;
    }
    const end = points[to] as Point;
    const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
    const length = dx * dx + dy * dy;
    const at =
      length === 0
        ? 0
        : Math.min(
            1,
            Math.max(
              0,
              ((local[0] - start[0]) * dx + (local[1] - start[1]) * dy) /
                length,
            ),
          );
    const distance = Math.hypot(
      local[0] - (start[0] + dx * at),
      local[1] - (start[1] + dy * at),
    );
    if (!best || distance < best.distance) {
      best = { side, at: Math.round(at * 1000) / 1000, distance };
    }
  }
  return best;
}

/**
 * What an object follows with one of its numbers typed anew: the share of the side in
 * percent, from 0 to 100, the distance across it in mm, at most 1000 either way, where
 * 0 keeps the centre on the side, or the angle to it in degrees, at most 360 either
 * way, where none keeps its own angle; null for a number out of its range or none.
 */
export function followWith(
  follow: Follow,
  field: "at" | "offset" | "turn",
  value: number | null,
): Follow | null {
  if (field === "turn" && value === null) {
    const { turn: _, ...free } = follow;
    return free;
  }
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  if (field === "turn") {
    return Math.abs(value) <= 360
      ? { ...follow, turn: Math.round(normal(value) * 100) / 100 + 0 }
      : null;
  }
  if (field === "at") {
    return value >= 0 && value <= 100
      ? { ...follow, at: Math.round(value * 10) / 1000 }
      : null;
  }
  const { offset: _, ...rest } = follow;
  const offset = Math.round(value * 100) / 100 + 0;
  return Math.abs(offset) <= 1000
    ? { ...rest, ...(offset ? { offset } : {}) }
    : null;
}

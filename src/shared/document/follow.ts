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

/** Where on the artboard an object that follows has its centre; null where its side is gone. */
export function followPoint(document: Document, follow: Follow): Point | null {
  const path = document.objects[follow.id];
  const parts = path?.kind === "path" ? parsePath(path.d) : null;
  const to = parts ? nextPoint(parts, follow.side) : null;
  if (!(path && parts && to !== null)) {
    return null;
  }
  const points = pointsOf(parts);
  const [a, b] = [points[follow.side] as Point, points[to] as Point];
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
    const target = object.follows
      ? followPoint(document, object.follows)
      : null;
    const box = target ? boxOf(object as DrawObject) : null;
    if (!(target && box)) {
      return [];
    }
    const dx = target[0] - (box.x + box.width / 2);
    const dy = target[1] - (box.y + box.height / 2);
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) {
      return [];
    }
    const [a, b, c, d, e, f] = object.transform;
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
  const path = document.objects[follow.id];
  const parts = path?.kind === "path" ? parsePath(path.d) : null;
  const to = parts ? nextPoint(parts, follow.side) : null;
  const local = path ? toPath(path, point) : null;
  if (!(parts && to !== null && local)) {
    return null;
  }
  const points = pointsOf(parts);
  const [a, b] = [points[follow.side] as Point, points[to] as Point];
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
    const slid = slideFollow(document, follows, [
      box.x + box.width / 2,
      box.y + box.height / 2,
    ]);
    return slid && (slid.at !== follows.at || slid.offset !== follows.offset)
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
 * The side of a path nearest to a point on the artboard, and the share of its length
 * where the point is nearest to it, from 0 to 1; null for a path without sides or
 * whose transform can't be turned back.
 */
export function nearestSide(
  path: DrawObject,
  point: Point,
): { side: number; at: number; distance: number } | null {
  const parts = path.kind === "path" ? parsePath(path.d) : null;
  const local = toPath(path, point);
  if (!(parts && local)) {
    return null;
  }
  const points = pointsOf(parts);
  let best: { side: number; at: number; distance: number } | null = null;
  for (const [side, start] of points.entries()) {
    const to = nextPoint(parts, side);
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
 * percent, from 0 to 100, or the distance across it in mm, at most 1000 either way,
 * where 0 keeps the centre on the side; null for a number out of its range or none.
 */
export function followWith(
  follow: Follow,
  field: "at" | "offset",
  value: number | null,
): Follow | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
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

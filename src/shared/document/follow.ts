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
  const [x, y] = [
    a[0] + (b[0] - a[0]) * follow.at,
    a[1] + (b[1] - a[1]) * follow.at,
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

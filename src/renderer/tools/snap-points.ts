/**
 * Snapping to the points of the objects, as in the programs of CAD: while snapping is
 * on, the pointer catches a corner, a point of a path or the middle of another object
 * within reach, before the grid. Plain functions, so that the tests run them.
 */
import type { Document, DrawObject, Id } from "../../shared/document/model.ts";
import { type Point, parsePath } from "../../shared/document/path-data.ts";

/** The points of an object on the artboard that the pointer snaps to. */
export function snapPoints(object: DrawObject): Point[] {
  const local: Point[] =
    object.kind === "rect" || object.kind === "image"
      ? [
          [0, 0],
          [object.width, 0],
          [object.width, object.height],
          [0, object.height],
          [object.width / 2, object.height / 2],
        ]
      : object.kind === "ellipse"
        ? [
            [0, 0],
            [object.radiusX, 0],
            [-object.radiusX, 0],
            [0, object.radiusY],
            [0, -object.radiusY],
          ]
        : object.kind === "path"
          ? (parsePath(object.d) ?? []).flatMap((part) =>
              part.anchors.map((anchor) => anchor.at),
            )
          : [];
  const [a, b, c, d, e, f] = object.transform;
  return local.map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]);
}

/** The points of the objects on the visible layers but those left out, such as the selection. */
export function documentPoints(
  document: Document,
  without: readonly Id[] = [],
): Point[] {
  return document.layers
    .filter((layer) => layer.visible)
    .flatMap((layer) =>
      layer.objects
        .filter((id) => !without.includes(id))
        .flatMap((id) => snapPoints(document.objects[id] as DrawObject)),
    );
}

/** The point nearest to a point within a tolerance in mm, or null. */
export function nearestPoint(
  [x, y]: Point,
  points: readonly Point[],
  tolerance: number,
): Point | null {
  let nearest: Point | null = null;
  let distance = tolerance;
  for (const point of points) {
    const away = Math.hypot(point[0] - x, point[1] - y);
    if (away <= distance) {
      nearest = point;
      distance = away;
    }
  }
  return nearest;
}

/**
 * Snapping to the points of the objects, as in the programs of CAD: while snapping is
 * on, the pointer catches a corner, a point of a path or the middle of a rectangle,
 * a picture or an ellipse within reach, before the grid. Plain functions, so that the tests run them.
 */
import type { Document, DrawObject, Id } from "../../shared/document/model.ts";
import { type Point, parsePath } from "../../shared/document/path-data.ts";
import type { Box } from "./shapes.ts";

/** The points of each object, for as long as it is there: a path is read once for them. */
const pointsOf = new WeakMap<DrawObject, readonly Point[]>();

/** The points of an object on the artboard that the pointer snaps to. */
export function snapPoints(object: DrawObject): readonly Point[] {
  let points = pointsOf.get(object);
  if (!points) {
    points = readPoints(object);
    pointsOf.set(object, points);
  }
  return points;
}

/** The points of an object, read from its shape. */
function readPoints(object: DrawObject): Point[] {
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

/**
 * The point nearest to a place within a tolerance in mm of the objects on the visible
 * layers but those left out, such as the selection; null for none. The points of an
 * object lie in its box, so only an object whose box is within reach is asked for them:
 * with each move of the pointer, those of thousands of paths would take several frames.
 */
export function snapPointAt(
  document: Document,
  [x, y]: Point,
  tolerance: number,
  boxOf: (object: DrawObject) => Box | null,
  without: ReadonlySet<Id> = new Set(),
): Point | null {
  let nearest: Point | null = null;
  let distance = tolerance;
  for (const layer of document.layers) {
    if (!layer.visible) {
      continue;
    }
    for (const id of layer.objects) {
      if (without.has(id)) {
        continue;
      }
      const object = document.objects[id] as DrawObject;
      const box = boxOf(object);
      // A hair more than the box, whose sides CanvasKit rounds.
      const reach = distance + 0.01;
      if (
        box === null ||
        x < box.x - reach ||
        y < box.y - reach ||
        x > box.x + box.width + reach ||
        y > box.y + box.height + reach
      ) {
        continue;
      }
      for (const point of snapPoints(object)) {
        const away = Math.hypot(point[0] - x, point[1] - y);
        if (away <= distance) {
          nearest = point;
          distance = away;
        }
      }
    }
  }
  return nearest;
}

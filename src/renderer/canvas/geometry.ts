/**
 * The geometry that CanvasKit does for the window and the chat: the outline of a shape
 * on the artboard, two outlines combined, the contour at a distance, and the area that
 * a stroke covers, each as path data in mm.
 *
 * CanvasKit gives its results to be filled by the rule of even and odd, with a hole
 * running the same way round as the outline around it; the canvas, the export and the
 * next combination read path data by the rule of the winding number, as SVG does. So
 * each result turns its holes the other way round before it becomes path data, and a
 * hole stays a hole: a ring united with another shape keeps its opening.
 */
import type { BooleanOp, Geometry } from "../tools/boolean.ts";
import type { Kit, Path, PathBuilder } from "./kit.ts";

const PATH_OPS = {
  union: "Union",
  subtract: "Difference",
  intersect: "Intersect",
  exclude: "XOR",
} as const;

/**
 * The path data of a path of CanvasKit, which it deletes, its holes turned to be filled
 * by the winding number; null for an empty one. A path whose parts cross, which can't
 * be turned so, stays as it is.
 */
export function windingData(path: Path | null): string | null {
  if (!path) {
    return null;
  }
  if (path.isEmpty()) {
    path.delete();
    return null;
  }
  const turned = path.makeAsWinding();
  const data = (turned ?? path).toSVGString();
  turned?.delete();
  path.delete();
  return data;
}

/** The geometry of a kit, as the window and the tests of the steps run it. */
export function kitGeometry(kit: Kit): Geometry {
  const parsed = (d: string) => kit.Path.MakeFromSVGString(d);
  return {
    outline(object) {
      let builder: PathBuilder;
      if (object.kind === "rect") {
        builder = new kit.PathBuilder();
        const rect = kit.XYWHRect(0, 0, object.width, object.height);
        if (object.cornerRadius > 0) {
          builder.addRRect(
            kit.RRectXY(rect, object.cornerRadius, object.cornerRadius),
          );
        } else {
          builder.addRect(rect);
        }
      } else if (object.kind === "ellipse") {
        builder = new kit.PathBuilder();
        builder.addOval(
          kit.XYWHRect(
            -object.radiusX,
            -object.radiusY,
            2 * object.radiusX,
            2 * object.radiusY,
          ),
        );
      } else if (
        object.kind === "path" ||
        (object.kind === "text" && object.d)
      ) {
        // A text takes part by its outline, as a path.
        const path = parsed(object.d as string);
        if (!path) {
          return null;
        }
        builder = new kit.PathBuilder(path);
        path.delete();
      } else {
        return null;
      }
      const [a, b, c, d, e, f] = object.transform;
      builder.transform([a, c, e, b, d, f, 0, 0, 1]);
      const path = builder.detachAndDelete();
      // The outline as it is drawn, which needs no turning.
      const data = path.isEmpty() ? null : path.toSVGString();
      path.delete();
      return data;
    },
    combine(a: string, b: string, op: BooleanOp) {
      const one = parsed(a);
      const two = parsed(b);
      const combined =
        one && two
          ? kit.Path.MakeFromOp(one, two, kit.PathOp[PATH_OPS[op]])
          : null;
      one?.delete();
      two?.delete();
      return windingData(combined);
    },
    offset(d, distance) {
      const path = parsed(d);
      if (!path) {
        return null;
      }
      // The outline of a stroke twice as wide as the distance, with round corners:
      // with the shape, it grows it; taken from the shape, it shrinks it.
      const ring = path.makeStroked({
        width: 2 * Math.abs(distance),
        join: kit.StrokeJoin.Round,
        cap: kit.StrokeCap.Round,
      });
      const grown = ring
        ? kit.Path.MakeFromOp(
            path,
            ring,
            distance > 0 ? kit.PathOp.Union : kit.PathOp.Difference,
          )
        : null;
      ring?.delete();
      path.delete();
      return windingData(grown);
    },
    stroke(d, width, round = false) {
      const path = parsed(d);
      // As the canvas draws a stroke: sharp corners and flat ends, or round ones as an
      // icon has them; its overlaps united.
      const stroked = path?.makeStroked({
        width,
        join: round ? kit.StrokeJoin.Round : kit.StrokeJoin.Miter,
        cap: round ? kit.StrokeCap.Round : kit.StrokeCap.Butt,
      });
      const area = stroked
        ? kit.Path.MakeFromOp(stroked, stroked, kit.PathOp.Union)
        : null;
      stroked?.delete();
      path?.delete();
      return windingData(area);
    },
  };
}

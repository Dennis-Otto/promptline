/**
 * The geometry of the page for the tests: CanvasKit, loaded from its package into
 * Node, outlines objects and combines them as the window does, so that the tests of
 * the steps that unite and subtract see real shapes.
 */
import { createRequire } from "node:module";
import type { Kit, Path, PathBuilder } from "../src/renderer/canvas/kit.ts";
import type { BooleanOp, Geometry } from "../src/renderer/tools/boolean.ts";

const require = createRequire(import.meta.url);
const init = require("canvaskit-wasm") as (options: {
  locateFile(file: string): string;
}) => Promise<Kit>;

const kit = await init({
  locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`),
});

const OPS: Record<BooleanOp, "Union" | "Difference" | "Intersect" | "XOR"> = {
  union: "Union",
  subtract: "Difference",
  intersect: "Intersect",
  exclude: "XOR",
};

/** Path data of a path, which it deletes; null for an empty one. */
function dataOf(path: Path | null): string | null {
  if (!path) {
    return null;
  }
  const empty = path.isEmpty();
  const data = path.toSVGString();
  path.delete();
  return empty ? null : data;
}

/** The geometry of CanvasKit, as the page does it for rectangles, ellipses, paths and texts. */
export const kitGeometry: Geometry = {
  outline(object) {
    let builder: PathBuilder;
    if (object.kind === "rect") {
      builder = new kit.PathBuilder().addRect(
        kit.XYWHRect(0, 0, object.width, object.height),
      );
    } else if (object.kind === "ellipse") {
      builder = new kit.PathBuilder().addOval(
        kit.XYWHRect(
          -object.radiusX,
          -object.radiusY,
          2 * object.radiusX,
          2 * object.radiusY,
        ),
      );
    } else if (object.kind === "path" || (object.kind === "text" && object.d)) {
      const path = kit.Path.MakeFromSVGString(object.d as string) as Path;
      builder = new kit.PathBuilder(path);
      path.delete();
    } else {
      return null;
    }
    const [a, b, c, d, e, f] = object.transform;
    builder.transform([a, c, e, b, d, f, 0, 0, 1]);
    return dataOf(builder.detachAndDelete());
  },
  combine(a, b, op) {
    const one = kit.Path.MakeFromSVGString(a) as Path;
    const two = kit.Path.MakeFromSVGString(b) as Path;
    const combined = kit.Path.MakeFromOp(one, two, kit.PathOp[OPS[op]]);
    one.delete();
    two.delete();
    return dataOf(combined);
  },
  offset: () => null,
  stroke: () => null,
};

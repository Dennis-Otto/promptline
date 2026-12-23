/**
 * Rectangles and ellipses as path data, their round corners as curves, for what works on
 * points: the editing of points in the window and a part cut into pieces. A plain function.
 */
import type { DrawObject } from "./model.ts";
import { type Anchor, toPathData } from "./path-data.ts";

/** How far a handle of a quarter of an ellipse reaches, as a share of its radius. */
const KAPPA = 0.5522847498;

/** The outline of a rectangle or an ellipse as path data in its own coordinates; null for others. */
export function shapePath(object: DrawObject): string | null {
  if (object.kind === "ellipse") {
    const { radiusX: rx, radiusY: ry } = object;
    const [kx, ky] = [rx * KAPPA, ry * KAPPA];
    return toPathData([
      {
        closed: true,
        anchors: [
          { at: [rx, 0], in: [rx, -ky], out: [rx, ky] },
          { at: [0, ry], in: [kx, ry], out: [-kx, ry] },
          { at: [-rx, 0], in: [-rx, ky], out: [-rx, -ky] },
          { at: [0, -ry], in: [-kx, -ry], out: [kx, -ry] },
        ],
      },
    ]);
  }
  if (object.kind !== "rect") {
    return null;
  }
  const { width: w, height: h } = object;
  const r = Math.min(object.cornerRadius, w / 2, h / 2);
  if (r <= 0) {
    return toPathData([
      {
        closed: true,
        anchors: [
          { at: [0, 0] },
          { at: [w, 0] },
          { at: [w, h] },
          { at: [0, h] },
        ],
      },
    ]);
  }
  const k = r * (1 - KAPPA);
  const anchors: Anchor[] = [
    { at: [r, 0], in: [k, 0] },
    { at: [w - r, 0], out: [w - k, 0] },
    { at: [w, r], in: [w, k] },
    { at: [w, h - r], out: [w, h - k] },
    { at: [w - r, h], in: [w - k, h] },
    { at: [r, h], out: [k, h] },
    { at: [0, h - r], in: [0, h - k] },
    { at: [0, r], out: [0, k] },
  ];
  return toPathData([{ closed: true, anchors }]);
}

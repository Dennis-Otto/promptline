/**
 * The step that rounds the sharp corners of the selected paths by a radius, on the
 * artboard, each path's transform applied to its points; a polygon or a star becomes a
 * plain path. As a plain function, so that the tests run it without a page.
 */
import type { Document, DrawObject, Id } from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import { type Point, parsePath } from "../../shared/document/path-data.ts";
import { roundCorners } from "../../shared/document/round.ts";
import { toPathData, toWorld } from "./points.ts";
import { stillThere } from "./select.ts";
import type { Edit } from "./shapes.ts";

/** The step, or null where no selected path has a sharp corner to round. */
export function roundEdit(
  document: Document,
  ids: readonly Id[],
  radius: number,
): Edit | null {
  let rounded = 0;
  const operations: Operation[] = stillThere(document, ids).flatMap((id) => {
    const object = document.objects[id] as DrawObject;
    const parts = object.kind === "path" ? parsePath(object.d) : null;
    if (!parts) {
      return [];
    }
    const place = (point: Point) => toWorld(object.transform, point);
    const placed = parts.map((part) => ({
      closed: part.closed,
      anchors: part.anchors.map((anchor) => ({
        at: place(anchor.at),
        ...(anchor.in ? { in: place(anchor.in) } : {}),
        ...(anchor.out ? { out: place(anchor.out) } : {}),
      })),
    }));
    const made = roundCorners(placed, radius);
    if (made.rounded === 0) {
      return [];
    }
    rounded += made.rounded;
    return [
      {
        type: "update-object",
        id,
        patch: {
          d: toPathData(made.parts),
          transform: [1, 0, 0, 1, 0, 0],
          generator: undefined,
        },
      } as Operation,
    ];
  });
  return operations.length === 0
    ? null
    : { label: `Round ${rounded} corner(s)`, operations };
}

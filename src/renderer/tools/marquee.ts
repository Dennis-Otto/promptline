/**
 * The selection rectangle: a drag of the tool Select on the empty canvas selects every
 * object that its rectangle touches, on the layers that show and aren't locked, each
 * group as a whole; with Shift, it adds them to the selection. It touches a shape by its
 * line, or by its area where it is filled, not by the box round it: a drag inside a frame
 * takes what lies in it and leaves the frame, and one beside a slanted line leaves the
 * line. A plain function, so that the tests run it without a page.
 */
import { inZone } from "../../shared/document/bed.ts";
import type { Document, DrawObject, Id } from "../../shared/document/model.ts";
import { outlinesOf, segmentsOf } from "../../shared/document/region.ts";
import { withGroups } from "./groups.ts";
import type { Box } from "./shapes.ts";

type Point = readonly [number, number];

/** The rectangle between two corners, whichever way the drag went. */
export function marqueeRect(from: Point, to: Point): Box {
  const x = Math.min(from[0], to[0]);
  const y = Math.min(from[1], to[1]);
  return {
    x,
    y,
    width: Math.abs(to[0] - from[0]),
    height: Math.abs(to[1] - from[1]),
  };
}

function touches(one: Box, two: Box): boolean {
  return (
    one.x <= two.x + two.width &&
    two.x <= one.x + one.width &&
    one.y <= two.y + two.height &&
    two.y <= one.y + one.height
  );
}

/** Whether a rectangle holds a box whole. */
function holds(rect: Box, box: Box): boolean {
  return (
    box.x >= rect.x &&
    box.y >= rect.y &&
    box.x + box.width <= rect.x + rect.width &&
    box.y + box.height <= rect.y + rect.height
  );
}

/** Whether a segment passes through a rectangle, by the shares of it between the sides (Liang and Barsky, 1984). */
function crosses([x0, y0]: Point, [x1, y1]: Point, rect: Box): boolean {
  let from = 0;
  let to = 1;
  for (const [start, way, low, size] of [
    [x0, x1 - x0, rect.x, rect.width],
    [y0, y1 - y0, rect.y, rect.height],
  ] as const) {
    if (way === 0) {
      if (start < low || start > low + size) {
        return false;
      }
      continue;
    }
    const [one, other] = [(low - start) / way, (low + size - start) / way];
    from = Math.max(from, Math.min(one, other));
    to = Math.min(to, Math.max(one, other));
  }
  return from <= to;
}

/**
 * Whether a rectangle touches what an object shows, whose box it touches: a text and a
 * picture by their box, as a click takes them, a shape by its line, and by its area where
 * it is filled, which it touches without its line only where it lies in it whole.
 */
function touchesShown(object: DrawObject, rect: Box): boolean {
  if (object.kind === "text" || object.kind === "image") {
    return true;
  }
  const outlines = outlinesOf(object);
  const { fill, gradient } = object.style;
  return (
    segmentsOf(outlines).some(([from, to]) => crosses(from, to, rect)) ||
    ((fill !== null || Boolean(gradient)) &&
      inZone(outlines.loops, [rect.x, rect.y]))
  );
}

/** The selection of a rectangle: what it touches, added to what was selected with Shift. */
export function marqueeSelection(
  document: Document,
  rect: Box,
  boxOf: (object: DrawObject) => Box | null,
  selected: readonly Id[],
  extend: boolean,
): Id[] {
  const touched = document.layers
    .filter((layer) => layer.visible && !layer.locked)
    .flatMap((layer) =>
      layer.objects.filter((id) => {
        const object = document.objects[id] as DrawObject;
        // A locked object stays out of it, as out of a click.
        const box = object.locked ? null : boxOf(object);
        return (
          box !== null &&
          touches(box, rect) &&
          (holds(rect, box) || touchesShown(object, rect))
        );
      }),
    );
  const picked = withGroups(document, touched);
  return extend ? [...new Set([...selected, ...picked])] : picked;
}

/**
 * The selection rectangle: a drag of the tool Select on the empty canvas selects every
 * object that its rectangle touches, on the layers that show and aren't locked, each
 * group as a whole; with Shift, it adds them to the selection. A plain function, so
 * that the tests run it without a page.
 */
import type { Document, DrawObject, Id } from "../../shared/document/model.ts";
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
        return box !== null && touches(box, rect);
      }),
    );
  const picked = withGroups(document, touched);
  return extend ? [...new Set([...selected, ...picked])] : picked;
}

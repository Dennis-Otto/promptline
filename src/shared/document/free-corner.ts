/**
 * Where a material test or a kerf test goes that is given no place: at the top left of
 * its plate while nothing lies there, else in the largest free area of the plate, and
 * where that is too small, on a new plate, so that it never lies on the design. Plain
 * functions, so that the sheets of the window and the tools of the chat place them alike.
 */
import { drawnOn, outlinesOfObject, plateGrid } from "./free-place.ts";
import { boxOfObjects } from "./measure.ts";
import {
  type Document,
  type DrawObject,
  isReserved,
  plateAt,
  plateCornerOf,
  platesOf,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { addPlateEdit, plateObjects } from "./plates.ts";
import type { Bounds } from "./region.ts";

/** How far a test starts from the corner of an empty plate, in mm. */
const CORNER = 10;

/** How far a test stays from what lies on its plate and from the edge, in mm. */
const MARGIN = 5;

/** The plate that a test lies on, counted from 0. */
export interface Laid {
  readonly plate: number;
}

/**
 * The step that lays a test out where it says, an edge that it doesn't say 10 mm from
 * the artboard's; without a place, on the plate given, the one that the window shows,
 * where that has room for it, else on a new plate, which the step adds first. Where the
 * drawing takes no more plates, at the top left of the plate given.
 */
export function layOut<T extends { readonly operations: Operation[] }>(
  document: Document,
  place: { readonly x?: number; readonly y?: number },
  shown: number,
  lay: (x: number, y: number) => T,
): T & Laid {
  if (place.x !== undefined || place.y !== undefined) {
    const [x, y] = [place.x ?? CORNER, place.y ?? CORNER];
    return { ...lay(x, y), plate: plateAt(document, x, y) };
  }
  const at = (plate: number): T & Laid => {
    const [left, top] = plateCornerOf(document, plate);
    return { ...lay(left + CORNER, top + CORNER), plate };
  };
  const plate = Math.min(shown, platesOf(document) - 1);
  const made = at(plate);
  // An area kept free takes room as well, though it only helps to draw.
  const reserved = plateObjects(document, plate)
    .map((id) => document.objects[id] as DrawObject)
    .filter(isReserved);
  if (reserved.length === 0 && drawnOn(document, plate).length === 0) {
    return made;
  }
  const grid = plateGrid(document, plate);
  for (const object of reserved) {
    grid.markOutlines(outlinesOfObject(object));
  }
  const box = boxOfObjects(
    made.operations.flatMap((operation) =>
      operation.type === "add-object" ? [operation.object] : [],
    ),
  ) as Bounds;
  // At the top left of the largest free area, and where that is too narrow or too low,
  // at the free place nearest to the top left of the plate.
  const free = grid.largest();
  const spot =
    free &&
    box.width + 2 * MARGIN <= free.width &&
    box.height + 2 * MARGIN <= free.height
      ? { x: free.x + MARGIN, y: free.y + MARGIN }
      : grid.place(box.width, box.height, "top-left", MARGIN);
  if (spot) {
    const [left, top] = plateCornerOf(document, plate);
    return {
      ...lay(
        Math.ceil(left + CORNER + spot.x - box.x),
        Math.ceil(top + CORNER + spot.y - box.y),
      ),
      plate,
    };
  }
  const added = addPlateEdit(document);
  if (!added) {
    return made;
  }
  const next = at(platesOf(document));
  return { ...next, operations: [...added.operations, ...next.operations] };
}

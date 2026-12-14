/**
 * Which plate an object lies on, and the objects of a plate: by the middle of the box of
 * each, as plateCorner lays the plates out. Apart from the rest of the plates, so that
 * the check and the parts in 3D count them without the edits of the plates.
 */
import { boxOf } from "./check.ts";
import { type Document, type Id, plateAt } from "./model.ts";

/**
 * The plate, counted from 0, that an object lies on, by the middle of its box; by its
 * origin where it has no box yet, as a text before its letters are drawn.
 */
export function plateOf(document: Document, id: Id): number {
  const object = document.objects[id];
  if (!object) {
    return 0;
  }
  const box = boxOf(object);
  return box
    ? plateAt(document, box.x + box.width / 2, box.y + box.height / 2)
    : plateAt(
        document,
        object.transform[4] as number,
        object.transform[5] as number,
      );
}

/**
 * The objects that lie on a plate, from the bottom layer to the top. The drafts B and C
 * of variants beside the artboard lie on none: they are choices, not parts to make.
 */
export function plateObjects(document: Document, at: number): Id[] {
  return document.layers.flatMap((layer) =>
    layer.objects.filter((id) => {
      const variant = document.objects[id]?.variant;
      return (!variant || variant === "A") && plateOf(document, id) === at;
    }),
  );
}

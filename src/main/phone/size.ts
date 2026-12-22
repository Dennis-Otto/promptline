/**
 * The size of the objects that a phone points at, for who stands at the laser with a part
 * in the hand: as the window measures them on the canvas, to the outline, and where they
 * are two parts, how far apart these are.
 */
import { boxOfIds, partsApart } from "../../shared/document/measure.ts";
import type { Document } from "../../shared/document/model.ts";
import { membersOf } from "../../shared/document/refs.ts";
import type { PhoneSize } from "../../shared/phone.ts";

/** The size of objects and groups of a document by their ids; null where it has none of them that draws. */
export function sizeOfPicked(
  document: Document,
  ids: readonly string[],
): PhoneSize | null {
  const objects = [
    ...new Set(
      ids.flatMap((id) =>
        Object.hasOwn(document.objects, id) ? [id] : membersOf(document, id),
      ),
    ),
  ];
  const box = boxOfIds(document, objects);
  if (!box) {
    return null;
  }
  const between = partsApart(document, objects);
  return {
    width: box.width,
    height: box.height,
    ...(between ? { gap: between.overlap ? 0 : between.outline } : {}),
  };
}

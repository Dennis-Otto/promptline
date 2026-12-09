/**
 * The document as a drag would leave it, which the canvas shows while the drag goes on.
 * A move, a scale or a turn of a selection changes only its objects: the preview makes
 * those anew and keeps every other as it is, in one pass however many there are, so
 * that a drag of thousands of objects follows the pointer. Any other step is applied
 * as the history applies it. A plain function, so that the tests run it without a page.
 */
import type { Document, DrawObject, Id } from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";

type Update = Extract<Operation, { type: "update-object" }>;

/** The document after the operations of a drag, for the canvas to show. */
export function draggedTo(
  document: Document,
  operations: readonly Operation[],
): Document {
  const updates = operations.filter(
    (operation): operation is Update =>
      operation.type === "update-object" &&
      document.objects[operation.id] !== undefined,
  );
  if (updates.length < operations.length) {
    return applyAll(document, operations).document;
  }
  const objects: Record<Id, DrawObject> = { ...document.objects };
  for (const { id, patch } of updates) {
    objects[id] = { ...objects[id], ...patch } as DrawObject;
  }
  return { ...document, objects };
}

/**
 * The objects that a preview changes, by their identity, which the frames of a drag
 * draw over the picture of the others; null where it changes more than objects, such
 * as a step that adds one, or where it is the document itself.
 */
export function changedObjects(
  before: Document,
  after: Document,
): ReadonlySet<Id> | null {
  if (
    before === after ||
    before.layers !== after.layers ||
    before.artboard !== after.artboard
  ) {
    return null;
  }
  const changed = new Set<Id>();
  for (const id of Object.keys(after.objects)) {
    if (after.objects[id] !== before.objects[id]) {
      changed.add(id);
    }
  }
  return changed;
}

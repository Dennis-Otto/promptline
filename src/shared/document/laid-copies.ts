/**
 * Copies of a design, each laid where a matrix lays it, such as onto each blank or each
 * part that a scan of the O1's board found: turned, turned over or made smaller with
 * it, the references of its objects to each other kept among each copy's own, and
 * each copy of more than one object a group of its own. The design itself may take
 * the first matrix. Plain functions, which the window and the chat share.
 */
import { type Copying, copiedObject } from "./copied-relations.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  layerHolding,
  type Matrix,
  topOpenLayer,
} from "./model.ts";
import { newIds } from "./new-ids.ts";
import { applyAll, type Operation } from "./operations.ts";
import { laidOperations } from "./pieces.ts";

/** The most copies laid at once. */
export const MAX_LAID = 200;

/** Copies laid: the operations, the drawing after them, and the objects of each copy. */
export interface LaidCopies {
  readonly operations: Operation[];
  readonly document: Document;
  /** The objects of each copy, in the order of the matrices; the design's own where it took the first. */
  readonly copies: Id[][];
}

/**
 * The copies of a design laid by matrices, each on the layer of its original where
 * that is open and on the top open layer otherwise; with `move`, the design itself
 * takes the first matrix. `name` names the group of each copy of more than one object,
 * by its place among the matrices.
 */
export function laidCopies(
  document: Document,
  ids: readonly Id[],
  matrices: readonly Matrix[],
  name: (at: number) => string,
  move = false,
): LaidCopies {
  const objects = [...new Set(ids)].flatMap((id) => {
    const object = document.objects[id];
    return object ? [object] : [];
  });
  if (objects.length === 0) {
    throw new DocumentError("The design has no objects to lay.");
  }
  if (matrices.length > MAX_LAID) {
    throw new DocumentError(`At most ${MAX_LAID} copies are laid at once.`);
  }
  const operations: Operation[] = [];
  const fresh = newIds(document);
  // How many objects each layer holds as the step goes on, where the next goes on top.
  const heights = new Map<Id, number>();
  const top = topOpenLayer(document);
  const copies: Id[][] = [];
  matrices.forEach((matrix, at) => {
    if (at === 0 && move) {
      operations.push(...laidOperations(objects, matrix));
      copies.push(objects.map((object) => object.id));
      return;
    }
    const group = objects.length > 1 ? fresh.next("group") : null;
    if (group) {
      operations.push({
        type: "add-group",
        group: { id: group, name: name(at) },
      });
    }
    // The ids of the copy, taken before its objects are added, so that each reference
    // to another object of the design goes to that one's copy.
    const ids = new Map<Id, Id>();
    for (const object of objects) {
      ids.set(object.id, fresh.next(object.kind));
    }
    const copying: Copying = {
      copyOf: (id) => ids.get(id),
      matrix,
      stays: false,
    };
    for (const object of objects) {
      const { group: _group, ...copy } = copiedObject(
        document.objects,
        object,
        copying,
      );
      const own = layerHolding(document, object.id);
      const layer = own.locked ? top : own;
      if (!layer) {
        throw new DocumentError(
          "Every layer is locked: unlock one for the copies.",
        );
      }
      const index = heights.get(layer.id) ?? layer.objects.length;
      heights.set(layer.id, index + 1);
      operations.push({
        type: "add-object",
        layer: layer.id,
        index,
        object: {
          ...copy,
          ...(group ? { group } : {}),
          id: ids.get(object.id) as Id,
          name: `${object.name} ${at + 1}`,
        } as DrawObject,
      });
    }
    copies.push([...ids.values()]);
  });
  return {
    operations,
    document: applyAll(document, operations).document,
    copies,
  };
}

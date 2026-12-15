/**
 * Copies of a design, each laid where a matrix lays it, such as onto each blank or each
 * part that a scan of the O1's board found: turned, turned over or made smaller with
 * it, the references of its objects to each other kept among each copy's own, and
 * each copy of more than one object a group of its own. The design itself may take
 * the first matrix. Plain functions, which the window and the chat share.
 */
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  type Matrix,
  newId,
  topOpenLayer,
} from "./model.ts";
import { apply, type Operation } from "./operations.ts";
import { laidOperations, times, turnedCentre } from "./pieces.ts";

/** The most copies laid at once. */
export const MAX_LAID = 200;

/** Copies laid: the operations, the drawing after them, and the objects of each copy. */
export interface LaidCopies {
  readonly operations: Operation[];
  readonly document: Document;
  /** The objects of each copy, in the order of the matrices; the design's own where it took the first. */
  readonly copies: Id[][];
}

/** The references of an object to others that copies keep among their own. */
const REFERENCES = ["follows", "centres", "along", "arcFrom"] as const;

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
  let working = document;
  const operations: Operation[] = [];
  const add = (operation: Operation) => {
    working = apply(working, operation).document;
    operations.push(operation);
  };
  const copies: Id[][] = [];
  matrices.forEach((matrix, at) => {
    if (at === 0 && move) {
      for (const operation of laidOperations(objects, matrix)) {
        add(operation);
      }
      copies.push(objects.map((object) => object.id));
      return;
    }
    const group = objects.length > 1 ? newId(working, "group") : null;
    if (group) {
      add({ type: "add-group", group: { id: group, name: name(at) } });
    }
    // The ids of the copy, taken before its objects are added, so that each reference
    // to another object of the design goes to that one's copy.
    const fresh = new Map<Id, Id>();
    let taken = working;
    for (const object of objects) {
      const id = newId(taken, object.kind);
      fresh.set(object.id, id);
      taken = {
        ...taken,
        objects: { ...taken.objects, [id]: object },
      };
    }
    for (const object of objects) {
      const references = Object.fromEntries(
        REFERENCES.flatMap((key) => {
          const reference = (
            object as unknown as Record<string, { readonly id: Id } | undefined>
          )[key];
          return reference
            ? [
                [
                  key,
                  { ...reference, id: fresh.get(reference.id) ?? reference.id },
                ],
              ]
            : [];
        }),
      ) as Partial<DrawObject>;
      // The formulas of x and y would put the copy back where the design lies.
      const { group: _group, formulas, ...loose } = object;
      const { x: _x, y: _y, ...kept } = formulas ?? {};
      const own = working.layers.find((layer) =>
        layer.objects.includes(object.id),
      );
      const layer =
        own && !own.locked ? own : (topOpenLayer(working) as Layer | null);
      if (!layer) {
        throw new DocumentError(
          "Every layer is locked: unlock one for the copies.",
        );
      }
      const id = fresh.get(object.id) as Id;
      add({
        type: "add-object",
        layer: layer.id,
        index: layer.objects.length,
        object: {
          ...loose,
          ...references,
          ...(Object.keys(kept).length > 0 ? { formulas: kept } : {}),
          ...(references.centres
            ? { centres: turnedCentre(references.centres, matrix) }
            : {}),
          ...(group ? { group } : {}),
          id,
          name: `${object.name} ${at + 1}`,
          transform: times(matrix, object.transform),
        } as DrawObject,
      });
    }
    copies.push(objects.map((object) => fresh.get(object.id) as Id));
  });
  return { operations, document: working, copies };
}

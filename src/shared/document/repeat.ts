/**
 * Repeat: copies of the selection in a grid, or around a circle, as one step. The
 * selection is the first of them; each copy of a group is a group of its own, which
 * keeps the numbers of a box, so that a copied box stays one. Plain functions, so that
 * the window and the chat make the same; they take the boxes of the objects from their
 * caller, as the window measures curves with CanvasKit and the chat from their points.
 */
import type { BoxOf } from "./align.ts";
import { type Copying, copiedGroup, copiedObject } from "./copied-relations.ts";
import type { Document, DrawObject, Id, Matrix } from "./model.ts";
import { newIds } from "./new-ids.ts";
import type { Operation } from "./operations.ts";

export type Repeat =
  | {
      readonly kind: "grid";
      /** How many across and down, the selection counting as the first. */
      readonly columns: number;
      readonly rows: number;
      /** The space between the copies, in mm. */
      readonly gap: number;
    }
  | {
      readonly kind: "circle";
      /** How many around, the selection counting as the first. */
      readonly count: number;
      /** The distance of the middle of the selection from the centre, in mm; the selection sits at the top. */
      readonly radius: number;
    };

/** The most objects a repeat makes, so that a typo can't make a million. */
export const MAX_COPIES = 1000;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** Why a repeat makes nothing, or null for one that does. */
export function repeatProblem(repeat: Repeat, objects: number): string | null {
  const counts =
    repeat.kind === "grid" ? [repeat.columns, repeat.rows] : [repeat.count];
  if (!counts.every((count) => Number.isInteger(count) && count >= 1)) {
    return "A repeat takes whole numbers of 1 or more.";
  }
  const copies = counts.reduce((product, count) => product * count, 1);
  if (copies < 2) {
    return "A repeat makes at least one copy.";
  }
  if (copies * objects > MAX_COPIES) {
    return `A repeat makes at most ${MAX_COPIES} objects.`;
  }
  const length = repeat.kind === "grid" ? repeat.gap : repeat.radius;
  if (!Number.isFinite(length) || (repeat.kind === "circle" && length <= 0)) {
    return "The gap is a length in mm, and the radius more than 0 mm.";
  }
  return null;
}

/** The matrices that place the copies, the first one, which stays, left out. */
function placements(
  repeat: Repeat,
  box: { x: number; y: number; width: number; height: number },
): Matrix[] {
  if (repeat.kind === "grid") {
    const matrices: Matrix[] = [];
    for (let row = 0; row < repeat.rows; row += 1) {
      for (let column = 0; column < repeat.columns; column += 1) {
        if (row > 0 || column > 0) {
          matrices.push([
            1,
            0,
            0,
            1,
            column * (box.width + repeat.gap),
            row * (box.height + repeat.gap),
          ]);
        }
      }
    }
    return matrices;
  }
  // Turned about the centre below the middle of the selection.
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2 + repeat.radius;
  return Array.from({ length: repeat.count - 1 }, (_, at) => {
    const angle = ((at + 1) * 2 * Math.PI) / repeat.count;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return [
      cos,
      sin,
      -sin,
      cos,
      cx - cos * cx + sin * cy,
      cy - sin * cx - cos * cy,
    ];
  });
}

/**
 * The step that repeats the objects, with the ids of the copies; why not where the
 * repeat or the objects make nothing.
 */
export function repeatEdit(
  document: Document,
  ids: readonly Id[],
  repeat: Repeat,
  boxOf: BoxOf,
): { label: string; operations: Operation[]; ids: Id[] } | string {
  const chosen = new Set(ids);
  const originals = document.layers.flatMap((layer) =>
    layer.objects
      .filter((id) => chosen.has(id))
      .map((id) => ({ object: document.objects[id] as DrawObject, layer })),
  );
  const boxes = originals.flatMap(({ object }) => {
    const box = boxOf(object);
    return box ? [box] : [];
  });
  if (boxes.length === 0) {
    return "Select the objects to repeat.";
  }
  const problem = repeatProblem(repeat, originals.length);
  if (problem) {
    return problem;
  }
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const box = {
    x,
    y,
    width: Math.max(...boxes.map((each) => each.x + each.width)) - x,
    height: Math.max(...boxes.map((each) => each.y + each.height)) - y,
  };
  const made = copiesAt(document, ids, placements(repeat, box));
  return {
    label: `Repeat ${originals.length === 1 ? (originals[0] as { object: DrawObject }).object.name : `${originals.length} objects`}`,
    ...made,
  };
}

/**
 * The copies of objects, each set of them moved by a matrix on the artboard, on the
 * layers of the objects, each copy of a group a group of its own; each set numbered,
 * from 2 unless given, as the names of the copies say.
 */
export function copiesAt(
  document: Document,
  ids: readonly Id[],
  matrices: readonly Matrix[],
  first = 2,
): { operations: Operation[]; ids: Id[] } {
  const chosen = new Set(ids);
  const originals = document.layers.flatMap((layer) =>
    layer.objects
      .filter((id) => chosen.has(id))
      .map((id) => ({ object: document.objects[id] as DrawObject, layer })),
  );
  const fresh = newIds(document);
  const operations: Operation[] = [];
  const copies: Id[] = [];
  // How many objects each layer holds as the step goes on, where the next goes on top.
  const heights = new Map<Id, number>();
  matrices.forEach((matrix, at) => {
    const number = at + first;
    const copyOf = new Map<Id, Id>();
    for (const { object } of originals) {
      copyOf.set(object.id, fresh.next(object.kind));
    }
    const copying: Copying = {
      copyOf: (id) => copyOf.get(id),
      matrix,
      stays: false,
    };
    // Each group of the originals has a copy of its own in each place.
    const places = new Map<Id, Id>();
    for (const { object, layer } of originals) {
      const kept = object.group ? document.groups?.[object.group] : undefined;
      let group = kept && places.get(kept.id);
      if (kept && !group) {
        group = fresh.next("group");
        operations.push({
          type: "add-group",
          group: {
            ...copiedGroup(kept, copying.copyOf),
            id: group,
            name: `${kept.name} ${number}`,
          },
        });
        places.set(kept.id, group);
      }
      const id = copyOf.get(object.id) as Id;
      const index = heights.get(layer.id) ?? layer.objects.length;
      heights.set(layer.id, index + 1);
      const { group: _group, ...copy } = copiedObject(
        document.objects,
        object,
        copying,
      );
      operations.push({
        type: "add-object",
        layer: layer.id,
        index,
        object: {
          ...copy,
          id,
          name: `${object.name} ${number}`,
          transform: copy.transform.map(tidy) as unknown as Matrix,
          ...(group ? { group } : {}),
        } as DrawObject,
      });
      copies.push(id);
    }
  });
  return { operations, ids: copies };
}

/**
 * Repeat: copies of the selection in a grid, or around a circle, as one step. The
 * selection is the first of them; each copy of a group is a group of its own, which
 * keeps the numbers of a box, so that a copied box stays one. Plain functions, so that
 * the window and the chat make the same; they take the boxes of the objects from their
 * caller, as the window measures curves with CanvasKit and the chat from their points.
 */
import type { BoxOf } from "./align.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  type Matrix,
  newId,
} from "./model.ts";
import { apply, type Operation } from "./operations.ts";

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

function times(one: Matrix, two: Matrix): Matrix {
  const [a, b, c, d, e, f] = one;
  const [g, h, i, j, k, l] = two;
  return [
    tidy(a * g + c * h),
    tidy(b * g + d * h),
    tidy(a * i + c * j),
    tidy(b * i + d * j),
    tidy(a * k + c * l + e),
    tidy(b * k + d * l + f),
  ];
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
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  const copies: Id[] = [];
  matrices.forEach((matrix, at) => {
    const number = at + first;
    // Each group of the originals has a copy of its own in each place.
    const groups = new Map<Id, Id>();
    for (const { object, layer } of originals) {
      let group: Id | undefined;
      if (object.group) {
        const kept = document.groups?.[object.group];
        group = groups.get(object.group);
        if (!group && kept) {
          group = newId(running, "group");
          const { id: _id, ...rest } = kept;
          run({
            type: "add-group",
            group: { ...rest, id: group, name: `${kept.name} ${number}` },
          });
          groups.set(object.group, group);
        }
      }
      const id = newId(running, object.kind);
      const target = running.layers.find(
        (each) => each.id === layer.id,
      ) as Layer;
      // A formula of its place would put the copy back onto the original.
      const { formulas, group: _group, ...plain } = object;
      const { x: _x, y: _y, ...sized } = formulas ?? {};
      run({
        type: "add-object",
        layer: layer.id,
        index: target.objects.length,
        object: {
          ...plain,
          ...(Object.keys(sized).length > 0 ? { formulas: sized } : {}),
          id,
          name: `${object.name} ${number}`,
          transform: times(matrix, object.transform),
          ...(group ? { group } : {}),
        },
      });
      copies.push(id);
    }
  });
  return { operations, ids: copies };
}

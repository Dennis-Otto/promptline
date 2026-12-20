/**
 * Dimension lines: the width of a selection above it and its height to its left, as
 * in a drawing of a workshop, each a line between two extension lines with slashes at
 * its ends and its length in mm over it. They are helpers, which no export takes, on a
 * layer of their own, and one group, to move or remove at once.
 */
import { boxOf } from "./check.ts";
import { boxOfIds } from "./measure.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  type Matrix,
  newId,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import type { Outline } from "./test-grid.ts";

/** The names that the layer of the dimensions has, in each language. */
export const DIMENSION_LAYERS = ["Dimensions", "Bemaßung"] as const;

/** The size of the figures of a dimension in mm. */
const FIGURE = 3;

/**
 * The box around what the objects draw, by their outlines, so that the handles of a
 * curve don't make it larger; null where none draws.
 */
export function boxAround(
  document: Document,
  ids: readonly Id[],
): { x: number; y: number; width: number; height: number } | null {
  return boxOfIds(document, ids);
}

const n = (value: number) => String(Math.round(value * 1000) / 1000);

/**
 * The step that adds the width and the height of the objects as dimension lines,
 * `offset` mm away from them, each figure said by `figure`.
 */
export function dimensionEdit(
  document: Document,
  ids: readonly Id[],
  outline: Outline,
  figure: (mm: number) => string,
  layerName: string = DIMENSION_LAYERS[0],
  offset = 6,
): {
  label: string;
  operations: Operation[];
  group: Id;
  /** The box that the lines measure, in mm. */
  box: { x: number; y: number; width: number; height: number };
} {
  const box = boxAround(document, ids);
  if (!box) {
    throw new DocumentError("Dimensions need objects with a size.");
  }
  const operations: Operation[] = [];
  let working = document;
  const add = (operation: Operation) => {
    operations.push(operation);
    working = {
      ...working,
      ...(operation.type === "add-layer"
        ? { layers: [...working.layers, operation.layer] }
        : {}),
      ...(operation.type === "add-group"
        ? {
            groups: {
              ...working.groups,
              [operation.group.id]: operation.group,
            },
          }
        : {}),
      ...(operation.type === "add-object"
        ? {
            objects: {
              ...working.objects,
              [operation.object.id]: operation.object,
            },
            layers: working.layers.map((layer) =>
              layer.id === operation.layer
                ? { ...layer, objects: [...layer.objects, operation.object.id] }
                : layer,
            ),
          }
        : {}),
    };
  };
  // The layer of the dimensions, which the first of them adds.
  const existing = document.layers.find((layer) =>
    (DIMENSION_LAYERS as readonly string[]).includes(layer.name),
  );
  const layer = existing?.id ?? newId(working, "layer");
  if (!existing) {
    add({
      type: "add-layer",
      layer: {
        id: layer,
        name: layerName,
        visible: true,
        locked: false,
        process: "none",
        objects: [],
      },
      index: working.layers.length,
    });
  }
  const { x, y, width, height } = box;
  const group = newId(working, "group");
  add({
    type: "add-group",
    group: {
      id: group,
      name: `${layerName} ${figure(width)} × ${figure(height)}`,
      measures: [...ids],
    },
  });
  const place = (
    name: string,
    d: string,
    transform: Matrix,
    filled: boolean,
  ) => {
    const target = working.layers.find((each) => each.id === layer) as Layer;
    add({
      type: "add-object",
      layer,
      index: target.objects.length,
      object: {
        id: newId(working, "path"),
        kind: "path",
        name,
        transform,
        style: filled
          ? { fill: "#000000", stroke: null, strokeWidth: 0 }
          : { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        helper: true,
        group,
        d,
      } as DrawObject,
    });
  };
  // The figure of a dimension, its box first measured where it lies by itself.
  const label = (
    mm: number,
    at: (bounds: {
      x: number;
      y: number;
      width: number;
      height: number;
    }) => Matrix,
  ) => {
    const words = figure(mm);
    const d = outline(words, FIGURE);
    const bounds = d
      ? boxOf({
          kind: "path",
          d,
          transform: [1, 0, 0, 1, 0, 0],
        } as unknown as DrawObject)
      : null;
    if (d && bounds) {
      place(words, d, at(bounds), true);
    }
  };
  // The width, above.
  const top = y - offset;
  place(
    `${layerName} ${figure(width)}`,
    `M${n(x)} ${n(y - 1)} L${n(x)} ${n(top - 2)} ` +
      `M${n(x + width)} ${n(y - 1)} L${n(x + width)} ${n(top - 2)} ` +
      `M${n(x)} ${n(top)} L${n(x + width)} ${n(top)} ` +
      `M${n(x - 1)} ${n(top + 1)} L${n(x + 1)} ${n(top - 1)} ` +
      `M${n(x + width - 1)} ${n(top + 1)} L${n(x + width + 1)} ${n(top - 1)}`,
    [1, 0, 0, 1, 0, 0],
    false,
  );
  label(width, (bounds) => [
    1,
    0,
    0,
    1,
    x + width / 2 - bounds.width / 2 - bounds.x,
    top - 1 - bounds.height - bounds.y,
  ]);
  // The height, to the left, its figure turned a quarter to read from below.
  const left = x - offset;
  place(
    `${layerName} ${figure(height)}`,
    `M${n(x - 1)} ${n(y)} L${n(left - 2)} ${n(y)} ` +
      `M${n(x - 1)} ${n(y + height)} L${n(left - 2)} ${n(y + height)} ` +
      `M${n(left)} ${n(y)} L${n(left)} ${n(y + height)} ` +
      `M${n(left - 1)} ${n(y + 1)} L${n(left + 1)} ${n(y - 1)} ` +
      `M${n(left - 1)} ${n(y + height + 1)} L${n(left + 1)} ${n(y + height - 1)}`,
    [1, 0, 0, 1, 0, 0],
    false,
  );
  label(height, (bounds) => [
    0,
    -1,
    1,
    0,
    left - 1 - bounds.height - bounds.y,
    y + height / 2 + bounds.width / 2 + bounds.x,
  ]);
  return {
    label: `Add the dimensions ${figure(width)} × ${figure(height)}`,
    operations,
    group,
    box,
  };
}

/**
 * The groups of dimension lines that show the size of these objects: those that say
 * they measure them, and of older ones, which don't, those whose width begins at the
 * corner of the objects where they lie now.
 */
export function dimensionsOf(document: Document, ids: readonly Id[]): Id[] {
  const box = boxAround(document, ids);
  if (!box) {
    return [];
  }
  const onLayer = new Set(
    document.layers
      .filter((layer) =>
        (DIMENSION_LAYERS as readonly string[]).includes(layer.name),
      )
      .flatMap((layer) => layer.objects),
  );
  // No dimension lines at all, as in most drawings: nothing to look through, which
  // the inspector asks after every step.
  if (onLayer.size === 0) {
    return [];
  }
  const members = new Map<Id, DrawObject[]>();
  for (const object of Object.values(document.objects)) {
    if (object.group) {
      const inside = members.get(object.group);
      if (inside) {
        inside.push(object);
      } else {
        members.set(object.group, [object]);
      }
    }
  }
  const wanted = new Set(ids);
  const start = `M${n(box.x)} ${n(box.y - 1)} L${n(box.x)} `;
  const end = `M${n(box.x + box.width)} ${n(box.y - 1)} L`;
  return Object.values(document.groups ?? {}).flatMap((group) => {
    const inside = members.get(group.id) ?? [];
    if (
      inside.length === 0 ||
      !inside.every((object) => onLayer.has(object.id))
    ) {
      return [];
    }
    const measured = group.measures
      ? group.measures.length === wanted.size &&
        group.measures.every((id) => wanted.has(id))
      : inside.some(
          (object) =>
            object.kind === "path" &&
            object.d.startsWith(start) &&
            object.d.includes(end),
        );
    return measured ? [group.id] : [];
  });
}

/**
 * The step that takes dimension lines away: the groups and what they hold, and the
 * layer of the dimensions where nothing is left on it.
 */
export function undimensionEdit(
  document: Document,
  groups: readonly Id[],
): { label: string; operations: Operation[] } {
  const gone = new Set(groups);
  const objects = Object.values(document.objects).filter((object) =>
    Boolean(object.group && gone.has(object.group)),
  );
  const removed = new Set(objects.map((object) => object.id));
  const emptied = document.layers.filter(
    (layer) =>
      (DIMENSION_LAYERS as readonly string[]).includes(layer.name) &&
      layer.objects.length > 0 &&
      layer.objects.every((id) => removed.has(id)),
  );
  return {
    label: "Remove the dimensions",
    operations: [
      ...objects.map((object) => ({
        type: "remove-object" as const,
        id: object.id,
      })),
      ...groups.map((id) => ({ type: "remove-group" as const, id })),
      // A document keeps one layer at least.
      ...(emptied.length < document.layers.length
        ? emptied.map((layer) => ({
            type: "remove-layer" as const,
            id: layer.id,
          }))
        : []),
    ],
  };
}

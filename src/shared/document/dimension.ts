/**
 * Dimension lines: the width of a selection above it and its height to its left, as
 * in a drawing of a workshop, each a line between two extension lines with slashes at
 * its ends and its length in mm over it. They are helpers, which no export takes, on a
 * layer of their own, and one group, to move or remove at once.
 */
import { boxOf } from "./check.ts";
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

/** The box around the objects, or null where none has one. */
export function boxAround(
  document: Document,
  ids: readonly Id[],
): { x: number; y: number; width: number; height: number } | null {
  const boxes = ids.flatMap((id) => {
    const object = document.objects[id];
    const box = object ? boxOf(object) : null;
    return box ? [box] : [];
  });
  if (boxes.length === 0) {
    return null;
  }
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  };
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
): { label: string; operations: Operation[]; group: Id } {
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
  };
}

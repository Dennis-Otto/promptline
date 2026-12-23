/**
 * What the user reached for but can't change, as it or its layer is locked, and the step
 * that unlocks it: a click on it did nothing and said nothing before. As plain functions,
 * so that the tests run them without a page.
 */
import {
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  layerHolding,
} from "../shared/document/model.ts";
import { layerPatchEdit } from "./layers.ts";
import { objectAt, type PathBounds } from "./tools/select.ts";
import type { Edit } from "./tools/shapes.ts";

/** A locked object under the pointer, and the layer that locks it where the object itself isn't. */
export interface Locked {
  readonly object: DrawObject;
  readonly layer: Layer | null;
}

/** The locked object at a point where a click finds nothing that it could select; null for none. */
export function lockedAt(
  document: Document,
  point: readonly [number, number],
  tolerance: number,
  pathBounds: PathBounds,
): Locked | null {
  const id = objectAt(opened(document), point, tolerance, pathBounds);
  if (id === null) {
    return null;
  }
  const object = document.objects[id] as DrawObject;
  const layer = layerHolding(document, id);
  return { object, layer: object.locked ? null : layer };
}

/** The drawing with what is locked in it alone, open. */
function opened(document: Document): Document {
  const held = new Set<Id>(
    document.layers.flatMap((layer) =>
      layer.objects.filter(
        (id) => layer.locked || document.objects[id]?.locked === true,
      ),
    ),
  );
  return {
    ...document,
    layers: document.layers.map((layer) => ({
      ...layer,
      locked: false,
      objects: layer.objects.filter((id) => held.has(id)),
    })),
    objects: Object.fromEntries(
      [...held].map((id) => [
        id,
        { ...(document.objects[id] as DrawObject), locked: false },
      ]),
    ),
  };
}

/** The step that lets the user at it again: its layer unlocked, or it alone; null once it is gone. */
export function unlockEdit(document: Document, locked: Locked): Edit | null {
  if (locked.layer) {
    return layerPatchEdit(document, locked.layer.id, { locked: false });
  }
  const { id, name } = locked.object;
  return document.objects[id]
    ? {
        label: `Unlock ${name}`,
        operations: [{ type: "update-object", id, patch: { locked: false } }],
      }
    : null;
}

/** The step that unlocks the top layer that shows, where all of them are locked and nothing new has a place. */
export function openLayerEdit(document: Document): Edit | null {
  const top =
    [...document.layers].reverse().find((layer) => layer.visible) ??
    document.layers.at(-1);
  return top ? layerPatchEdit(document, top.id, { locked: false }) : null;
}

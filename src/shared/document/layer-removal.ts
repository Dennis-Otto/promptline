/**
 * Layers that go: one deleted with its objects, or after its objects moved onto
 * another, as the panel of the layers and the chat do it; and the layers that an agent
 * made and its tools left empty, which go with the step that emptied them, so that no
 * empty layer such as that of a picture which was vectorized stays behind. A layer of
 * the user stays, empty or not, and a document keeps one layer at least.
 */
import type { Transaction } from "./history.ts";
import type { Document, Id, Layer } from "./model.ts";
import type { Operation } from "./operations.ts";
import { emptiedGroups } from "./refs.ts";

/** A step of the history, as the window and the chat commit it. */
interface Edit {
  readonly label: string;
  readonly operations: Operation[];
}

function layerOrNull(document: Document, id: Id): Layer | null {
  return document.layers.find((layer) => layer.id === id) ?? null;
}

/**
 * The step that deletes a layer with its objects and the groups that then hold none,
 * whose names stayed taken otherwise, which undo brings back together; null for the last
 * layer, which a document keeps, or one that is gone.
 */
export function deleteLayerEdit(document: Document, id: Id): Edit | null {
  const layer = layerOrNull(document, id);
  if (!layer || document.layers.length === 1) {
    return null;
  }
  return {
    label: `Delete ${layer.name}`,
    operations: [
      ...layer.objects.map((object) => ({
        type: "remove-object" as const,
        id: object,
      })),
      ...emptiedGroups(document, layer.objects).map((group) => ({
        type: "remove-group" as const,
        id: group,
      })),
      { type: "remove-layer", id },
    ],
  };
}

/**
 * The step that moves the objects of a layer onto the top of another, in their order,
 * and deletes the layer; an object without a process of its own keeps that of its
 * layer. Null where either layer is gone, or they are the same.
 */
export function mergeLayerEdit(
  document: Document,
  id: Id,
  into: Id,
): Edit | null {
  const layer = layerOrNull(document, id);
  const target = layerOrNull(document, into);
  if (!layer || !target || layer === target) {
    return null;
  }
  const operations: Operation[] = layer.objects.flatMap((object, at) => [
    ...(document.objects[object]?.process === null &&
    layer.process !== target.process
      ? [
          {
            type: "update-object" as const,
            id: object,
            patch: { process: layer.process },
          },
        ]
      : []),
    {
      type: "move-object" as const,
      id: object,
      layer: target.id,
      index: target.objects.length + at,
    },
  ]);
  return {
    label: `Merge ${layer.name} into ${target.name}`,
    operations: [...operations, { type: "remove-layer", id }],
  };
}

/** The layers that steps of agents added, by their ids. */
export function agentLayers(steps: readonly Transaction[]): Set<Id> {
  const made = new Set<Id>();
  for (const step of steps) {
    if (step.author.kind !== "agent") {
      continue;
    }
    for (const operation of step.operations) {
      if (operation.type === "add-layer") {
        made.add(operation.layer.id);
      }
    }
  }
  return made;
}

/**
 * The layers among those given that are there and hold nothing, which then go, as at
 * the end of a run of calls that emptied them; never every layer of the document.
 */
export function stillEmpty(document: Document, among: ReadonlySet<Id>): Id[] {
  const empty = document.layers.filter(
    (layer) => among.has(layer.id) && layer.objects.length === 0,
  );
  return (empty.length === document.layers.length ? empty.slice(1) : empty).map(
    (layer) => layer.id,
  );
}

/**
 * The layers among those given that held objects before and hold none after, which
 * then go; never every layer of the document after.
 */
export function emptiedLayers(
  before: Document,
  after: Document,
  among: ReadonlySet<Id>,
): Id[] {
  const emptied = after.layers.filter(
    (layer) =>
      among.has(layer.id) &&
      layer.objects.length === 0 &&
      (layerOrNull(before, layer.id)?.objects.length ?? 0) > 0,
  );
  return (
    emptied.length === after.layers.length ? emptied.slice(1) : emptied
  ).map((layer) => layer.id);
}

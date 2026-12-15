/**
 * Copies, the order of objects in their layer, and what a click could select: the
 * commands of the menu Edit that the window runs on its selection and that the agent
 * runs on the objects that it names, each as one step of the history. Plain
 * functions, which the page and the main process share.
 */
import {
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  newId,
  processOf,
  topOpenLayer,
} from "./model.ts";
import { apply, type Operation } from "./operations.ts";

/** A step of the history: its label and its operations. */
export interface Step {
  readonly label: string;
  readonly operations: Operation[];
}

/** The selection without the objects that the document no longer has. */
export function stillThere(document: Document, selection: readonly Id[]): Id[] {
  return selection.filter((id) => document.objects[id] !== undefined);
}

/** Whether another object or group than the one of the id has the name. */
export function nameTaken(document: Document, name: string, id: Id): boolean {
  return (
    Object.values(document.objects).some(
      (object) => object.id !== id && object.name === name,
    ) ||
    Object.values(document.groups ?? {}).some(
      (group) => group.id !== id && group.name === name,
    )
  );
}

/** A name of a base that no object or group has yet, as "Group 2". */
export function freeName(document: Document, base: string): string {
  let number = 1;
  while (nameTaken(document, `${base} ${number}`, "")) {
    number += 1;
  }
  return `${base} ${number}`;
}

/** How far a duplicate or a pasted copy lies from its original, in mm, so that it shows. */
export const COPY_OFFSET = 5;

/** What copy keeps of an object: the object, and the layer that held it. */
export interface Copied {
  readonly object: DrawObject;
  readonly layer: Id;
}

export function named(count: number, single: string): string {
  return count === 1 ? single : `${count} objects`;
}

function moved(object: DrawObject, dx: number, dy: number): DrawObject {
  const [a, b, c, d, e, f] = object.transform;
  return { ...object, transform: [a, b, c, d, e + dx, f + dy] };
}

/**
 * The step that adds copies of the objects, each on its layer where that is open and
 * on the top open layer otherwise, or all on the layer named, moved by dx, dy, each
 * with an id of its own; null
 * without objects or without an open layer. It also gives the ids of the copies, which
 * become the selection.
 */
export function copiesEdit(
  document: Document,
  copied: readonly Copied[],
  dx: number,
  dy: number,
  verb: string,
  into?: Id,
): { edit: Step; ids: Id[] } | null {
  if (copied.length === 0 || !topOpenLayer(document)) {
    return null;
  }
  let working = document;
  const operations: Operation[] = [];
  const ids: Id[] = [];
  // A group whose every object is copied is copied as a group of its own, the numbers
  // of a box with it; the copies of some of a group, or of one that is gone, are loose.
  const groups = new Map<Id, Id | null>();
  const groupOf = (group: Id | null | undefined): Id | null => {
    if (!group) {
      return null;
    }
    const known = groups.get(group);
    if (known !== undefined) {
      return known;
    }
    const kept = working.groups?.[group];
    const members = Object.values(working.objects).filter(
      (each) => each.group === group,
    ).length;
    let made: Id | null = null;
    if (
      kept &&
      members === copied.filter((each) => each.object.group === group).length
    ) {
      made = newId(working, "group");
      // A copy of alignment marks frames nothing, as what they frame stays where it is.
      const { id: _id, marks: _marks, ...rest } = kept;
      const operation: Operation = {
        type: "add-group",
        group: {
          ...rest,
          id: made,
          name: freeName(working, kept.name.replace(/ \d+$/, "")),
        },
      };
      working = apply(working, operation).document;
      operations.push(operation);
    }
    groups.set(group, made);
    return made;
  };
  for (const { object: original, layer } of copied) {
    const { group: _group, ...loose } = original;
    const group = groupOf(original.group);
    const object: DrawObject = group ? { ...loose, group } : loose;
    // The layer of the original while it is open, else the top open one, which
    // exists, since the locks don't change here.
    const own = working.layers.find((each) => each.id === (into ?? layer));
    const target = own && !own.locked ? own : (topOpenLayer(working) as Layer);
    const id = newId(working, object.kind);
    const operation: Operation = {
      type: "add-object",
      object: { ...moved(object, dx, dy), id, name: id },
      layer: target.id,
      index: target.objects.length,
    };
    working = apply(working, operation).document;
    operations.push(operation);
    ids.push(id);
  }
  return {
    edit: {
      label: `${verb} ${named(copied.length, (copied[0] as Copied).object.name)}`,
      operations,
    },
    ids,
  };
}

/** What copy keeps of the selection, from the bottom up as the canvas stacks it. */
export function copyOf(document: Document, selection: readonly Id[]): Copied[] {
  const chosen = new Set(stillThere(document, selection));
  return document.layers.flatMap((layer) =>
    layer.objects
      .filter((id) => chosen.has(id))
      .map((id) => ({
        object: document.objects[id] as DrawObject,
        layer: layer.id,
      })),
  );
}

/** The step that duplicates the selection, a little beside it. */
export function duplicateEdit(
  document: Document,
  selection: readonly Id[],
  offset = COPY_OFFSET,
): { edit: Step; ids: Id[] } | null {
  return copiesEdit(
    document,
    copyOf(document, selection),
    offset,
    offset,
    "Duplicate",
  );
}

/** The step that pastes what copy kept, a little beside where it was. */
export function pasteEdit(
  document: Document,
  copied: readonly Copied[],
  offset = COPY_OFFSET,
): { edit: Step; ids: Id[] } | null {
  return copiesEdit(document, copied, offset, offset, "Paste");
}

export type Arrangement = "front" | "forward" | "backward" | "back";

const ARRANGED: Record<Arrangement, string> = {
  front: "Bring {} to the front",
  forward: "Bring {} forward",
  backward: "Send {} backward",
  back: "Send {} to the back",
};

/** The order of a layer from the bottom up after an arrangement of its chosen objects. */
export function arranged(
  order: readonly Id[],
  chosen: ReadonlySet<Id>,
  how: Arrangement,
): Id[] {
  const picked = order.filter((id) => chosen.has(id));
  const rest = order.filter((id) => !chosen.has(id));
  if (how === "front") {
    return [...rest, ...picked];
  }
  if (how === "back") {
    return [...picked, ...rest];
  }
  // One step: each chosen object swaps with the next one that isn't chosen.
  const result = [...order];
  const up = how === "forward";
  const indices = result.map((_, index) => index);
  for (const index of up ? indices.reverse() : indices) {
    const next = up ? index + 1 : index - 1;
    const id = result[index] as Id;
    const other = result[next];
    if (chosen.has(id) && other !== undefined && !chosen.has(other)) {
      result[index] = other;
      result[next] = id;
    }
  }
  return result;
}

/** The step that arranges the selection within each of its layers; null when nothing moves. */
export function arrangeEdit(
  document: Document,
  selection: readonly Id[],
  how: Arrangement,
): Step | null {
  const ids = stillThere(document, selection);
  const chosen = new Set(ids);
  const operations: Operation[] = [];
  for (const layer of document.layers) {
    const order = arranged(layer.objects, chosen, how);
    if (order.some((id, index) => id !== layer.objects[index])) {
      order.forEach((id, index) => {
        operations.push({ type: "move-object", id, layer: layer.id, index });
      });
    }
  }
  if (operations.length === 0) {
    return null;
  }
  const first = document.objects[ids[0] as Id] as DrawObject;
  return {
    label: ARRANGED[how].replace("{}", named(ids.length, first.name)),
    operations,
  };
}

/** Every object that a click could select: on the layers that are visible and not locked. */
export function selectAll(document: Document): Id[] {
  return document.layers
    .filter((layer) => layer.visible && !layer.locked)
    .flatMap((layer) =>
      layer.objects.filter((id) => !document.objects[id]?.locked),
    );
}

/** What Select Same compares: the colours of fill and stroke, or the process. */
export type Sameness = "color" | "process";

/**
 * The objects that a click could select which match the first of the selection: in
 * the colours of its fill, its gradient and its stroke, or in what the machine does
 * with it; the selection as it is without one.
 */
export function selectSame(
  document: Document,
  selection: readonly Id[],
  by: Sameness,
): Id[] {
  const first = stillThere(document, selection)[0];
  if (first === undefined) {
    return [...selection];
  }
  const key = (id: Id) => {
    const style = (document.objects[id] as DrawObject).style;
    return by === "color"
      ? JSON.stringify([style.fill, style.gradient ?? null, style.stroke])
      : processOf(document, id);
  };
  const wanted = key(first);
  return selectAll(document).filter((id) => key(id) === wanted);
}

/**
 * The step that copies a layer with its objects right above it, open, under the name
 * that `name` gives for the name of the layer; null for one that is gone.
 */
export function layerCopyEdit(
  document: Document,
  id: Id,
  name: (of: string) => string,
): { edit: Step; layer: Id } | null {
  const layer = document.layers.find((each) => each.id === id);
  if (!layer) {
    return null;
  }
  const copy = newId(document, "layer");
  const added: Operation = {
    type: "add-layer",
    layer: {
      ...layer,
      id: copy,
      name: name(layer.name),
      locked: false,
      objects: [],
    },
    index: document.layers.indexOf(layer) + 1,
  };
  const working = apply(document, added).document;
  const copies = copiesEdit(
    working,
    copyOf(working, layer.objects),
    0,
    0,
    "Copy",
    copy,
  );
  return {
    edit: {
      label: `Duplicate ${layer.name}`,
      operations: [added, ...(copies?.edit.operations ?? [])],
    },
    layer: copy,
  };
}

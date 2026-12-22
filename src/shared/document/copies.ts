/**
 * Copies, the order of objects in their layer, and what a click could select: the
 * commands of the menu Edit that the window runs on its selection and that the agent
 * runs on the objects that it names, each as one step of the history. Plain
 * functions, which the page and the main process share.
 */
import { type Copying, copiedGroup, copiedObject } from "./copied-relations.ts";
import {
  type Document,
  type DrawObject,
  type Group,
  type Id,
  newId,
  processOf,
  topOpenLayer,
} from "./model.ts";
import { type NewIds, newIds } from "./new-ids.ts";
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

/**
 * Names that no object or group of a document has yet, each another one: the base with
 * the next number that is free, as "Group 2". One look through the names of the drawing
 * serves all of them: a look for each number that was tried took a drawing of 3,000
 * paths called "Path 1", "Path 2" and so on more than a second.
 */
function freeNames(document: Document): (base: string) => string {
  const names = new Set<string>();
  for (const { name } of Object.values(document.objects)) {
    names.add(name);
  }
  for (const { name } of Object.values(document.groups ?? {})) {
    names.add(name);
  }
  // The number to look on from for each base: every one below it is taken.
  const numbers = new Map<string, number>();
  return (base) => {
    let number = numbers.get(base) ?? 1;
    while (names.has(`${base} ${number}`)) {
      number += 1;
    }
    numbers.set(base, number + 1);
    return `${base} ${number}`;
  };
}

/** A name of a base that no object or group has yet, as "Group 2". */
export function freeName(document: Document, base: string): string {
  return freeNames(document)(base);
}

/** How far a duplicate or a pasted copy lies from its original, in mm, so that it shows. */
export const COPY_OFFSET = 5;

/** What copy keeps of an object: the object, the layer that held it, and its group. */
export interface Copied {
  readonly object: DrawObject;
  readonly layer: Id;
  /**
   * Its group as it was, as another drawing that it is pasted into may have another
   * group of the same id, whose marks and numbers of a box aren't its own.
   */
  readonly group?: Group | undefined;
  /** Whether all of its group was copied with it, so that another drawing takes the group too. */
  readonly whole?: boolean;
}

export function named(count: number, single: string): string {
  return count === 1 ? single : `${count} objects`;
}

/**
 * The groups that the copies of a step come in: a group whose every object is copied is
 * copied as a group of its own, the numbers of a box with it; the copies of some of a
 * group, or of one that is gone, are loose. Those from another drawing, which has no
 * such group, go by what was copied there. The new group of each, by its original.
 */
function copiedGroups(
  document: Document,
  copied: readonly Copied[],
  copies: ReadonlyMap<Id, Id>,
  ids: NewIds,
  foreign: boolean,
): Map<Id, Group> {
  // How many objects of each group the document holds, and how many are copied.
  const members = new Map<Id, number>();
  for (const { group } of Object.values(document.objects)) {
    if (group) {
      members.set(group, (members.get(group) ?? 0) + 1);
    }
  }
  const chosen = new Map<Group, number>();
  const whole = new Set<Group>();
  for (const { group, whole: all } of copied) {
    if (group) {
      chosen.set(group, (chosen.get(group) ?? 0) + 1);
      if (all) {
        whole.add(group);
      }
    }
  }
  const nameOf = freeNames(document);
  const groups = new Map<Id, Group>();
  for (const [kept, count] of chosen) {
    if (
      foreign
        ? whole.has(kept)
        : document.groups?.[kept.id] && members.get(kept.id) === count
    ) {
      groups.set(kept.id, {
        ...copiedGroup(kept, (each) => copies.get(each)),
        id: ids.next("group"),
        name: nameOf(kept.name.replace(/ \d+$/, "")),
      });
    }
  }
  return groups;
}

/**
 * The step that adds copies of the objects, each on its layer where that is open and
 * on the top open layer otherwise, or all on the layer named, moved by dx, dy, each
 * with an id of its own, and related to the copies of what the original relates to; null
 * without objects or without an open layer. Copies of a `foreign` drawing relate to one
 * another alone, as an object of the same id here is another one. It also gives the ids
 * of the copies, which become the selection.
 */
export function copiesEdit(
  document: Document,
  copied: readonly Copied[],
  dx: number,
  dy: number,
  verb: string,
  into?: Id,
  foreign = false,
): { edit: Step; ids: Id[] } | null {
  const top = topOpenLayer(document);
  if (copied.length === 0 || !top) {
    return null;
  }
  const fresh = newIds(document);
  const copies = new Map<Id, Id>();
  for (const { object } of copied) {
    copies.set(object.id, fresh.next(object.kind));
  }
  const groups = copiedGroups(document, copied, copies, fresh, foreign);
  const layers = new Map(document.layers.map((layer) => [layer.id, layer]));
  // How many objects each layer holds as the step goes on, where the next goes on top.
  const heights = new Map<Id, number>();
  const copying: Copying = {
    copyOf: (id) => copies.get(id),
    matrix: [1, 0, 0, 1, dx, dy],
    stays: !foreign && dx === 0 && dy === 0,
    there: () => !foreign,
  };
  const operations: Operation[] = [];
  const added = new Set<Id>();
  for (const { object: original, layer } of copied) {
    const id = copies.get(original.id) as Id;
    const { group: old, ...loose } = copiedObject(
      document.objects,
      original,
      copying,
    );
    const group = old ? groups.get(old) : undefined;
    // Each group right before the first object that it holds.
    if (group && !added.has(group.id)) {
      added.add(group.id);
      operations.push({ type: "add-group", group });
    }
    // The layer of the original while it is open, else the top open one.
    const own = layers.get(into ?? layer);
    const target = own && !own.locked ? own : top;
    const index = heights.get(target.id) ?? target.objects.length;
    heights.set(target.id, index + 1);
    operations.push({
      type: "add-object",
      object: {
        ...loose,
        ...(group ? { group: group.id } : {}),
        id,
        name: id,
      } as DrawObject,
      layer: target.id,
      index,
    });
  }
  return {
    edit: {
      label: `${verb} ${named(copied.length, (copied[0] as Copied).object.name)}`,
      operations,
    },
    ids: [...copies.values()],
  };
}

/** What copy keeps of the selection, from the bottom up as the canvas stacks it. */
export function copyOf(document: Document, selection: readonly Id[]): Copied[] {
  const chosen = new Set(stillThere(document, selection));
  const broken = new Set(
    Object.values(document.objects).flatMap(({ id, group }) =>
      group && !chosen.has(id) ? [group] : [],
    ),
  );
  return document.layers.flatMap((layer) =>
    layer.objects
      .filter((id) => chosen.has(id))
      .map((id) => {
        const object = document.objects[id] as DrawObject;
        return {
          object,
          layer: layer.id,
          group: document.groups?.[object.group ?? ""],
          ...(object.group && !broken.has(object.group) ? { whole: true } : {}),
        };
      }),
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

/** What tells the shape of a copy from that of another object in its place. */
const SHAPE = [
  "kind",
  "d",
  "text",
  "width",
  "height",
  "radiusX",
  "radiusY",
  "src",
] as const;

/**
 * The step that pastes what copy kept, a little beside where it was; as much further on
 * for each paste of it that lies there already, as a second one right on the first
 * would look like one and be cut twice; `foreign` where it was copied from another
 * drawing.
 */
export function pasteEdit(
  document: Document,
  copied: readonly Copied[],
  offset = COPY_OFFSET,
  foreign = false,
): { edit: Step; ids: Id[] } | null {
  const first = copied[0]?.object;
  const objects = Object.values(document.objects);
  const pasted = (by: number) => {
    const [a, b, c, d, e, f] = (first as DrawObject).transform;
    const place = [a, b, c, d, e + by, f + by];
    return objects.some(
      (object) =>
        object.transform.every((value, at) => value === place[at]) &&
        SHAPE.every(
          (key) =>
            (object as unknown as Record<string, unknown>)[key] ===
            (first as unknown as Record<string, unknown>)[key],
        ),
    );
  };
  let times = 1;
  while (first && offset !== 0 && pasted(offset * times)) {
    times += 1;
  }
  const by = offset * times;
  return copiesEdit(document, copied, by, by, "Paste", undefined, foreign);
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

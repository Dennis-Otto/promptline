/**
 * Groups and names: the canvas selects a group as one, Ctrl+G groups the selection
 * on the layer of its top object, Shift+Ctrl+G takes the groups apart, and each name
 * is an alias that no other object or group has, so that the user and the chat can
 * call each by it. Each change is one step of the history. As plain functions, so
 * that the tests run them without a page.
 */
import {
  type Document,
  type DrawObject,
  type Id,
  newId,
} from "../../shared/document/model.ts";
import { apply, type Operation } from "../../shared/document/operations.ts";
import { stacked } from "./boolean.ts";
import type { Edit } from "./shapes.ts";

/** The objects of a group, from the bottom up. */
export function membersOf(document: Document, group: Id): Id[] {
  return document.layers.flatMap((layer) =>
    layer.objects.filter((id) => document.objects[id]?.group === group),
  );
}

/** The selection with every group whole whose member it has. */
export function withGroups(document: Document, ids: readonly Id[]): Id[] {
  const groups = new Set(
    ids.flatMap((id) => {
      const group = document.objects[id]?.group;
      return group ? [group] : [];
    }),
  );
  const whole = new Set(ids);
  for (const group of groups) {
    for (const member of membersOf(document, group)) {
      whole.add(member);
    }
  }
  return stacked(document, [...whole]);
}

/**
 * The selection after a click on the canvas: a group comes and goes as one; Shift
 * adds or takes away.
 */
export function selectOnCanvas(
  document: Document,
  selection: readonly Id[],
  hit: Id | null,
  extend: boolean,
): Id[] {
  const picked = hit === null ? [] : withGroups(document, [hit]);
  if (!extend) {
    return hit !== null && selection.includes(hit) ? [...selection] : picked;
  }
  if (hit === null) {
    return [...selection];
  }
  return selection.includes(hit)
    ? selection.filter((id) => !picked.includes(id))
    : [...selection, ...picked.filter((id) => !selection.includes(id))];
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

/**
 * The step that renames an object or a group; the message of the text where the
 * name is taken or empty; null where it stays.
 */
export function renameEdit(
  document: Document,
  id: Id,
  typed: string,
  taken: (name: string) => string,
): Edit | string | null {
  const name = typed.trim();
  const group = document.groups?.[id];
  const object = document.objects[id];
  const before = group?.name ?? object?.name;
  if (!name || before === undefined || name === before) {
    return null;
  }
  if (nameTaken(document, name, id)) {
    return taken(name);
  }
  return {
    label: `Rename ${before}`,
    operations: [
      group
        ? { type: "update-group", id, patch: { name } }
        : { type: "update-object", id, patch: { name } },
    ],
  };
}

/** The groups that would hold no object after the operations, which go with them. */
function emptied(before: Document, after: Document, groups: Set<Id>): Id[] {
  return [...groups].filter(
    (group) =>
      before.groups?.[group] !== undefined &&
      membersOf(after, group).length === 0,
  );
}

/**
 * The step that groups the selection under a name: its objects come together on the
 * layer of the top one, below it, in their order. Null for fewer than two objects,
 * or for a group that is whole already.
 */
export function groupEdit(
  document: Document,
  ids: readonly Id[],
  name: string,
): Edit | null {
  const order = stacked(document, ids);
  if (order.length < 2) {
    return null;
  }
  const first = document.objects[order[0] as Id]?.group;
  if (
    first &&
    order.every((id) => document.objects[id]?.group === first) &&
    membersOf(document, first).length === order.length
  ) {
    return null;
  }
  const top = order.at(-1) as Id;
  const layer = (
    document.layers.find((each) =>
      each.objects.includes(top),
    ) as Document["layers"][number]
  ).id;
  const id = newId(document, "group");
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  run({ type: "add-group", group: { id, name } });
  const old = new Set<Id>();
  for (const member of order) {
    const object = running.objects[member] as DrawObject;
    if (object.group) {
      old.add(object.group);
    }
    if (member !== top) {
      // Right below the top object, which keeps its place.
      const target = running.layers.find(
        (each) => each.id === layer,
      ) as Document["layers"][number];
      const index = target.objects
        .filter((each) => each !== member)
        .indexOf(top);
      run({ type: "move-object", id: member, layer, index });
    }
    run({ type: "update-object", id: member, patch: { group: id } });
  }
  for (const group of emptied(document, running, old)) {
    run({ type: "remove-group", id: group });
  }
  return { label: `Group ${order.length} objects`, operations };
}

/** The step that takes the groups of the selection apart; null without any. */
export function ungroupEdit(
  document: Document,
  ids: readonly Id[],
): Edit | null {
  const groups = new Set(
    stacked(document, ids).flatMap((id) => {
      const group = document.objects[id]?.group;
      return group ? [group] : [];
    }),
  );
  if (groups.size === 0) {
    return null;
  }
  const operations: Operation[] = [];
  for (const group of groups) {
    for (const member of membersOf(document, group)) {
      operations.push({
        type: "update-object",
        id: member,
        patch: { group: null },
      });
    }
    operations.push({ type: "remove-group", id: group });
  }
  return {
    label: `Ungroup ${groups.size} group(s)`,
    operations,
  };
}

/**
 * The step that drops an object in the tree: above another object, in its layer and
 * its group, or on a layer, on top of it and out of any group. Groups left without
 * an object go. Null where nothing changes.
 */
export function dropEdit(
  document: Document,
  id: Id,
  target: { readonly object: Id } | { readonly layer: Id },
): Edit | null {
  const object = document.objects[id];
  if (!object || ("object" in target && target.object === id)) {
    return null;
  }
  const layerId =
    "layer" in target
      ? target.layer
      : (document.layers.find((each) => each.objects.includes(target.object))
          ?.id as Id);
  const layer = document.layers.find((each) => each.id === layerId);
  if (!layer) {
    return null;
  }
  const without = layer.objects.filter((each) => each !== id);
  const index =
    "object" in target ? without.indexOf(target.object) + 1 : without.length;
  const group =
    "object" in target
      ? (document.objects[target.object]?.group ?? null)
      : null;
  const operations: Operation[] = [];
  const at = document.layers
    .find((each) => each.objects.includes(id))
    ?.objects.indexOf(id);
  if (layer.objects.includes(id) ? at !== index : true) {
    operations.push({ type: "move-object", id, layer: layer.id, index });
  }
  if ((object.group ?? null) !== group) {
    operations.push({ type: "update-object", id, patch: { group } });
  }
  if (operations.length === 0) {
    return null;
  }
  let after = document;
  for (const operation of operations) {
    after = apply(after, operation).document;
  }
  if (object.group) {
    for (const gone of emptied(document, after, new Set([object.group]))) {
      operations.push({ type: "remove-group", id: gone });
    }
  }
  return { label: `Move ${object.name}`, operations };
}

/**
 * Groups and names: the canvas selects a group as one, Ctrl+G groups the selection,
 * whose objects keep their layers, Shift+Ctrl+G takes the groups apart, and each name
 * is an alias that no other object or group has, so that the user and the chat can
 * call each by it. Each change is one step of the history. As plain functions, so
 * that the tests run them without a page.
 */

import { freeName, nameTaken } from "../../shared/document/copies.ts";
import { gatherMoves } from "../../shared/document/group.ts";
import { type Document, type Id, newId } from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import { running } from "../../shared/document/running.ts";
import { stacked } from "./boolean.ts";
import type { Edit } from "./shapes.ts";

export { freeName, nameTaken };

/**
 * The members of every group of a document, each from the bottom up, found in one pass
 * over its objects and kept by the document, which never changes: the tree of the
 * layers and the inspector ask for the members of each group in turn, which took a pass
 * over all objects per group.
 */
const groupMembers = new WeakMap<Document, ReadonlyMap<Id, readonly Id[]>>();
function membersByGroup(document: Document): ReadonlyMap<Id, readonly Id[]> {
  let members = groupMembers.get(document);
  if (!members) {
    const found = new Map<Id, Id[]>();
    for (const layer of document.layers) {
      for (const id of layer.objects) {
        const group = document.objects[id]?.group;
        if (group) {
          const list = found.get(group);
          if (list) {
            list.push(id);
          } else {
            found.set(group, [id]);
          }
        }
      }
    }
    members = found;
    groupMembers.set(document, members);
  }
  return members;
}

/** The objects of a group, from the bottom up. */
export function membersOf(document: Document, group: Id): Id[] {
  return [...(membersByGroup(document).get(group) ?? [])];
}

/**
 * What a selection names, for a message that points to it: each group of which it has
 * every member as the group, and the other objects one by one.
 */
export function namedUnits(document: Document, ids: readonly Id[]): Id[] {
  const chosen = new Set(ids);
  const whole = new Map<Id, boolean>();
  const isWhole = (group: Id) => {
    let known = whole.get(group);
    if (known === undefined) {
      known = membersOf(document, group).every((member) => chosen.has(member));
      whole.set(group, known);
    }
    return known;
  };
  const groups = new Set<Id>();
  const alone: Id[] = [];
  for (const id of ids) {
    const group = document.objects[id]?.group;
    if (group && isWhole(group)) {
      groups.add(group);
    } else {
      alone.push(id);
    }
  }
  return [...groups, ...alone];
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
  // By sets, as a group of an imported drawing has thousands of members.
  const [chosen, unit] = [new Set(selection), new Set(picked)];
  return chosen.has(hit)
    ? selection.filter((id) => !unit.has(id))
    : [...selection, ...picked.filter((id) => !chosen.has(id))];
}

/**
 * The step that renames an object or a group; the message of the text where the name
 * is taken; null where it stays, as an empty one leaves it.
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
 * The step that groups the selection under a name: each object stays on its layer,
 * and on each layer they come together below the top one there, in their order. Null
 * for fewer than two objects, or for a group that is whole already.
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
  const id = newId(document, "group");
  const operations: Operation[] = [
    { type: "add-group", group: { id, name } },
    ...gatherMoves(document, order),
    ...order.map(
      (member): Operation => ({
        type: "update-object",
        id: member,
        patch: { group: id },
      }),
    ),
  ];
  const old = new Set(
    order.flatMap((member) => document.objects[member]?.group ?? []),
  );
  const grouped = applyAll(document, operations).document;
  for (const group of emptied(document, grouped, old)) {
    operations.push({ type: "remove-group", id: group });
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
 * The step that drops objects in the tree, in the order in which they lie: above another
 * object, in its layer and its group, or on a layer, on top of it and out of any group;
 * a group dropped whole with others stays one where the place has no group of its own.
 * Groups left without an object go. Null where nothing changes.
 */
export function dropEdit(
  document: Document,
  dropped: readonly Id[],
  target: { readonly object: Id } | { readonly layer: Id },
): Edit | null {
  const ids = stacked(document, dropped);
  const onto = "object" in target ? target.object : null;
  if (ids.length === 0 || (onto !== null && ids.includes(onto))) {
    return null;
  }
  const holds = (layer: { readonly objects: readonly Id[] }, id: Id) =>
    layer.objects.includes(id);
  const layerId =
    "layer" in target
      ? target.layer
      : document.layers.find((each) => holds(each, target.object))?.id;
  const place = document.layers.find((each) => each.id === layerId);
  if (!place) {
    return null;
  }
  const group = onto === null ? null : (document.objects[onto]?.group ?? null);
  const chosen = new Set(ids);
  const stays = (own: Id) =>
    ids.length > 1 &&
    membersOf(document, own).every((member) => chosen.has(member));
  const steps = running(document);
  // The object that the next one goes right above; the bottom of the layer without one.
  let below: Id | null =
    onto ?? place.objects.filter((each) => !chosen.has(each)).at(-1) ?? null;
  for (const id of ids) {
    const own = document.objects[id]?.group ?? null;
    const layer = steps
      .layers()
      .find((each) => each.id === layerId) as Document["layers"][number];
    // Its place once it is taken out, which moves what lies above it down by one; without
    // a list of its own for each of thousands of objects.
    const from = layer.objects.indexOf(id);
    const under = below === null ? -1 : layer.objects.indexOf(below);
    const index = under + (from !== -1 && from < under ? 0 : 1);
    if (from !== index) {
      steps.run({ type: "move-object", id, layer: layer.id, index });
    }
    const next = group ?? (own !== null && stays(own) ? own : null);
    if (own !== next) {
      steps.run({ type: "update-object", id, patch: { group: next } });
    }
    below = id;
  }
  const { operations } = steps;
  if (operations.length === 0) {
    return null;
  }
  const old = new Set(ids.flatMap((id) => document.objects[id]?.group ?? []));
  const after = applyAll(document, operations).document;
  return {
    label:
      ids.length === 1
        ? `Move ${document.objects[ids[0] as Id]?.name}`
        : `Move ${ids.length} objects`,
    operations: [
      ...operations,
      ...emptied(document, after, old).map(
        (gone): Operation => ({ type: "remove-group", id: gone }),
      ),
    ],
  };
}

/**
 * What Tab selects on the canvas, or Shift+Tab going back: the next object that a click
 * could select, layer by layer as the document lists them, a group as one; null past
 * the last, or before the first, where the focus goes on out of the canvas.
 */
export function tabbedSelection(
  document: Document,
  selection: readonly Id[],
  back: boolean,
): Id[] | null {
  const units = tabbedUnits(document);
  const last = selection.at(back ? 0 : -1);
  const at = units.findIndex(
    (unit) => last !== undefined && unit.includes(last),
  );
  const next = at === -1 ? (back ? units.length - 1 : 0) : at + (back ? -1 : 1);
  const unit = units[next];
  return unit ? [...unit] : null;
}

/** The units of each document, which each press of Tab asks for twice. */
const unitsKnown = new WeakMap<Document, readonly Id[][]>();

/** What Tab goes through, in its order: each object a click could select, a group as one. */
export function tabbedUnits(document: Document): readonly Id[][] {
  const known = unitsKnown.get(document);
  if (known) {
    return known;
  }
  const units: Id[][] = [];
  const seen = new Set<Id>();
  for (const layer of document.layers) {
    if (!layer.visible || layer.locked) {
      continue;
    }
    for (const id of layer.objects) {
      const object = document.objects[id];
      if (!object || object.locked || seen.has(id)) {
        continue;
      }
      const unit = object.group ? membersOf(document, object.group) : [id];
      for (const each of unit) {
        seen.add(each);
      }
      units.push(unit);
    }
  }
  unitsKnown.set(document, units);
  return units;
}

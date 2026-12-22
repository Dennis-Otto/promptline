/**
 * What a call of the chat names: an object by its id or its name, a group, which stands
 * for its members, or a layer, which stands for its objects. Names are aliases, one each,
 * as the window keeps them. Where a call names something that isn't there, the error
 * lists what is, so that the agent finds it at its next call rather than after a
 * get_document.
 */
import {
  type Document,
  DocumentError,
  type Group,
  type Id,
  type Layer,
} from "./model.ts";

/** What a name stands for: one object, the members of a group, or the objects of a layer. */
export interface Named {
  readonly kind: "object" | "group" | "layer";
  readonly id: Id;
  readonly name: string;
  /** Its objects, from the bottom up as the canvas stacks them. */
  readonly ids: readonly Id[];
}

/** What a call may name besides objects. */
export interface Naming {
  /** Whether a group may stand for its members, true unless said. */
  readonly groups?: boolean;
  /** Whether a layer may stand for its objects, false unless said. */
  readonly layers?: boolean;
}

/** How many names the error lists before it says how many more there are. */
export const LISTED = 30;

/**
 * The objects of each group of a document, from the bottom up, by the document: what
 * asks for the members of every group, such as a step that takes an object away, looked
 * at all the objects of the drawing for each of them, 2 seconds for one object of a
 * drawing of 10,000 in 500 groups.
 */
const groupMembers = new WeakMap<Document, ReadonlyMap<Id, readonly Id[]>>();

/** The objects of each group that holds any, in one pass over the layers. */
function membersByGroup(document: Document): ReadonlyMap<Id, readonly Id[]> {
  const known = groupMembers.get(document);
  if (known) {
    return known;
  }
  const members = new Map<Id, Id[]>();
  for (const layer of document.layers) {
    for (const id of layer.objects) {
      const group = document.objects[id]?.group;
      if (typeof group === "string") {
        const list = members.get(group);
        if (list) {
          list.push(id);
        } else {
          members.set(group, [id]);
        }
      }
    }
  }
  groupMembers.set(document, members);
  return members;
}

/** The objects of a group, from the bottom up. */
export function membersOf(document: Document, group: Id): Id[] {
  // A copy, as a caller may change the list it gets.
  return [...(membersByGroup(document).get(group) ?? [])];
}

/** What a group stands for: its members. */
function groupFound(document: Document, group: Group): Named {
  return {
    kind: "group",
    id: group.id,
    name: group.name,
    ids: membersOf(document, group.id),
  };
}

/** What a layer stands for: its objects. */
function layerFound(layer: Layer): Named {
  return { kind: "layer", id: layer.id, name: layer.name, ids: layer.objects };
}

/**
 * The error for a name that the document doesn't have, with the names that it has: its
 * groups first, as imports and vectorizing make them, then its layers where they
 * count, then its objects, at most LISTED in all.
 */
export function unknownName(
  document: Document,
  ref: string,
  naming: Naming = {},
): DocumentError {
  const { groups = true, layers = false } = naming;
  const entries = [
    ...(groups
      ? Object.values(document.groups ?? {}).map(
          (group) => `group ${group.name} (${group.id})`,
        )
      : []),
    ...(layers
      ? [...document.layers]
          .reverse()
          .map((layer) => `layer ${layer.name} (${layer.id})`)
      : []),
    ...Object.values(document.objects).map((object) =>
      object.name === object.id
        ? `object ${object.id}`
        : `object ${object.name} (${object.id})`,
    ),
  ];
  const kinds = groups
    ? layers
      ? "object, group or layer"
      : "object or group"
    : layers
      ? "object or layer"
      : "object";
  const more =
    entries.length > LISTED
      ? `, and ${entries.length - LISTED} more, which get_document lists`
      : "";
  return new DocumentError(
    `The document has no ${kinds} with the id or the name ${ref}. ${
      entries.length === 0
        ? "It is empty."
        : `It has: ${entries.slice(0, LISTED).join(", ")}${more}.`
    }`,
  );
}

/** The ids of the objects that have a name. */
function objectsNamed(document: Document, name: string): Id[] {
  return Object.values(document.objects)
    .filter((object) => object.name === name)
    .map((object) => object.id);
}

/** Refuses a name that more than one object has, as the call must name one by its id. */
function oneOf(ids: readonly Id[], name: string): Id {
  if (ids.length > 1) {
    throw new DocumentError(
      `${ids.length} objects have the name ${name}: ${ids.join(", ")}; name one by its id.`,
    );
  }
  return ids[0] as Id;
}

/**
 * The id of an object that a call names by its id or by its name: a DocumentError
 * where no object has it, which lists what there is, or where more than one has it.
 */
export function objectRef(document: Document, ref: string): Id {
  if (document.objects[ref]) {
    return ref;
  }
  const named = objectsNamed(document, ref);
  if (named.length === 0) {
    throw unknownName(document, ref, { groups: false });
  }
  return oneOf(named, ref);
}

/**
 * What a call names, by an id first and then by a name, objects before groups before
 * layers: an object, a group with its members, or a layer with its objects, where the
 * call takes them.
 */
export function namedOf(
  document: Document,
  ref: string,
  naming: Naming = {},
): Named {
  const { groups = true, layers = false } = naming;
  const object = document.objects[ref];
  if (object) {
    return { kind: "object", id: ref, name: object.name, ids: [ref] };
  }
  const group = groups ? document.groups?.[ref] : undefined;
  if (group) {
    return groupFound(document, group);
  }
  const layer = layers
    ? document.layers.find((each) => each.id === ref)
    : undefined;
  if (layer) {
    return layerFound(layer);
  }
  const named = objectsNamed(document, ref);
  if (named.length > 0) {
    const id = oneOf(named, ref);
    return { kind: "object", id, name: ref, ids: [id] };
  }
  const groupByName = groups
    ? Object.values(document.groups ?? {}).find((each) => each.name === ref)
    : undefined;
  if (groupByName) {
    return groupFound(document, groupByName);
  }
  const layerByName = layers
    ? document.layers.find((each) => each.name === ref)
    : undefined;
  if (layerByName) {
    return layerFound(layerByName);
  }
  throw unknownName(document, ref, naming);
}

/**
 * The objects that a call names, each once, in the order of the names: an object, the
 * members of a group, and where the call takes layers, the objects of a layer.
 */
export function memberIds(
  document: Document,
  refs: readonly string[],
  naming: Naming = {},
): Id[] {
  return [
    ...new Set(refs.flatMap((ref) => namedOf(document, ref, naming).ids)),
  ];
}

/**
 * The parts of objects, each the ids that move as one: the objects of a group as one,
 * an object alone by itself; in the order of their first objects.
 */
export function partsOf(document: Document, ids: readonly Id[]): Id[][] {
  const parts = new Map<Id, Id[]>();
  for (const id of ids) {
    const group = document.objects[id]?.group;
    const key = group && document.groups?.[group] ? `group:${group}` : id;
    const part = parts.get(key);
    if (part) {
      part.push(id);
    } else {
      parts.set(key, [id]);
    }
  }
  return [...parts.values()];
}

/** The groups that hold no object once these objects go, which go with them. */
export function emptiedGroups(document: Document, gone: readonly Id[]): Id[] {
  const leaving = new Set(gone);
  const members = membersByGroup(document);
  return Object.keys(document.groups ?? {}).filter((group) =>
    members.get(group)?.every((member) => leaving.has(member)),
  );
}

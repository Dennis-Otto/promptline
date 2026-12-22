/**
 * What get_document gives an agent, kept short. A small document comes whole, as it
 * always did. A large one, such as a traced picture or an import of SVG with hundreds
 * of paths, comes as a summary: its layers and groups, each with how many objects of
 * which kinds it holds and where it lies; the agent then lists the objects of a layer,
 * a group or of ids a page at a time, with the properties that it asks for. A picture
 * never comes with its pixels, which fill the context of an agent with nothing it can
 * read: its type and its size in bytes and pixels instead, and render_preview shows it.
 * Path data longer than LONGEST_DATA comes only where the call asks for it, and no
 * answer is longer than ANSWER_CHARS unless one object alone is: a page stops there,
 * and next goes on, so that an agent reads all of a document and its context holds it.
 * Each answer carries the version of the drawing that it read, and since gives only
 * what changed after a version: an agent that read the drawing 15 times a turn, each
 * time whole, used up the user's quota of hours of its model.
 */
import { type PictureSize, pictureSize } from "../../shared/document/image.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Group,
  type Id,
  type Layer,
  noSuchLayer,
  type Picture,
  platesOf,
} from "../../shared/document/model.ts";
import { changedFields, documentPatch } from "../../shared/document/patch.ts";
import { plateOf } from "../../shared/document/plates.ts";
import { atPpi, ppiOf } from "../../shared/document/ppi.ts";
import {
  type Bounds,
  boundsOf,
  moved,
  outlinesOf,
} from "../../shared/document/region.ts";
import { srcPixels } from "../../shared/document/sharpness.ts";

/** From how many objects get_document gives the summary unless asked otherwise. */
export const SUMMARY_OBJECTS = 150;

/** How many objects outside groups a summary names on each layer. */
export const LISTED_LOOSE = 20;

/** How many groups a summary names. */
export const LISTED_GROUPS = 50;

/** How many objects a page lists unless asked otherwise: plainly, and with every property. */
export const PAGE = 100;
export const DETAIL_PAGE = 40;

/** The most objects a page lists. */
export const MAX_PAGE = 1000;

/** The longest path data that get_document gives unless the fields name d. */
export const LONGEST_DATA = 4_000;

/**
 * The most characters of an answer of get_document, about 5,000 tokens: a page of
 * objects stops before it, and a small document that would take more comes as its
 * summary, unless the call asks for it whole with summary false.
 */
export const ANSWER_CHARS = 20_000;

/** What a call of get_document asks for. */
export interface ReadRequest {
  readonly detail?: boolean | undefined;
  readonly summary?: boolean | undefined;
  readonly layer?: string | undefined;
  readonly group?: string | undefined;
  readonly ids?: readonly string[] | undefined;
  readonly offset?: number | undefined;
  readonly limit?: number | undefined;
  readonly fields?: readonly string[] | undefined;
}

/** How many versions of the drawing the read tools keep for since: the newest. */
export const KEPT_VERSIONS = 64;

/**
 * How many of them may be of other drawings than the one given last, such as those of
 * other tabs: more would keep the pictures of projects closed long ago in memory.
 */
export const KEPT_OTHERS = 8;

/** Whether two documents are of one drawing: a step leaves some object of it as it was. */
export function related(one: Document, other: Document): boolean {
  const ids = Object.keys(one.objects);
  return (
    ids.length === 0 || ids.some((id) => one.objects[id] === other.objects[id])
  );
}

/** The most ids of objects taken away that an answer with since lists. */
export const LISTED_REMOVED = 200;

/**
 * The versions of the drawing that the read tools gave an agent, each by a mark of its
 * own, so that a call with since gives only what changed after one: by the agent or by
 * the user in the window, as both change the one history. A drawing that a tool gave
 * before keeps its mark. The mark names the start of the app too, so that one of a
 * start before is never taken for a drawing of this one; the newest KEPT_VERSIONS are
 * kept, each a document that the history made, which shares all that a step left alone,
 * and of other drawings the newest KEPT_OTHERS.
 */
export class Versions {
  readonly #start: string;
  readonly #marks = new WeakMap<Document, string>();
  readonly #kept = new Map<string, Document>();
  #count = 0;

  constructor(start: string = Math.random().toString(36).slice(2, 6)) {
    this.#start = start;
  }

  /** The mark of a document, the one that it had where a tool gave it before. */
  mark(document: Document): string {
    let mark = this.#marks.get(document);
    if (mark === undefined) {
      this.#count += 1;
      mark = `${this.#start}.${this.#count}`;
      this.#marks.set(document, mark);
    }
    this.#kept.delete(mark);
    this.#kept.set(mark, document);
    let [all, others] = [0, 0];
    for (const [old, kept] of [...this.#kept].reverse()) {
      const other = !related(kept, document);
      all += 1;
      others += other ? 1 : 0;
      if (all > KEPT_VERSIONS || (other && others > KEPT_OTHERS)) {
        this.#kept.delete(old);
      }
    }
    return mark;
  }

  /** The document of a mark: undefined for one unknown, of a start before or too old. */
  document(mark: string): Document | undefined {
    return this.#kept.get(mark);
  }
}

/** The versions that the read tools of this start of the app gave. */
export const versions = new Versions();

/**
 * What an answer says of the version that it reads, first: its mark, and the one that
 * the call gave in since, or why the answer is whole although it asked for less.
 */
export function versionOf(
  document: Document,
  since: string | undefined,
): {
  readonly before: Document | undefined;
  readonly said: Record<string, string>;
} {
  const before = since === undefined ? undefined : versions.document(since);
  const version = versions.mark(document);
  return {
    before,
    said:
      since === undefined
        ? { version }
        : before
          ? { version, since }
          : {
              version,
              sinceUnknown: `Version ${since} isn't known: it is older than the last ${KEPT_VERSIONS} or from before Promptline started again. This answer is whole, as without since; give version as since next time.`,
            },
  };
}

/** The ids of the objects that changed from one document to another, and those removed. */
export interface Changes {
  /** Those added or changed, a move onto another layer among them. */
  readonly changed: ReadonlySet<Id>;
  readonly removed: readonly Id[];
  /** The keys of the document other than its objects that changed, or that went. */
  readonly fields: readonly string[];
}

/**
 * What changed from one document to another, by what each holds, as the window gets it
 * after a step: an object that is still the same is left out, also one that lies on
 * another layer now, which counts as changed.
 */
export function changesOf(before: Document, after: Document): Changes {
  const patch = documentPatch(before, after);
  const changed = new Set(patch.objects.map(([id]) => id));
  if (before.layers !== after.layers) {
    const was = new Map<Id, Id>();
    for (const layer of before.layers) {
      for (const id of layer.objects) {
        was.set(id, layer.id);
      }
    }
    for (const layer of after.layers) {
      for (const id of layer.objects) {
        if (was.has(id) && was.get(id) !== layer.id) {
          changed.add(id);
        }
      }
    }
  }
  return {
    changed,
    removed: patch.removed,
    fields: [
      ...changedFields(patch),
      ...Object.keys(before).filter((key) => !Object.hasOwn(after, key)),
    ],
  };
}

/** The ids of objects taken away, the first LISTED_REMOVED, and how many more. */
function removedList(removed: readonly Id[]) {
  return removed.length === 0
    ? {}
    : {
        removed: removed.slice(0, LISTED_REMOVED),
        ...(removed.length > LISTED_REMOVED
          ? { moreRemoved: removed.length - LISTED_REMOVED }
          : {}),
      };
}

/** The most ids of objects that a tool that changes objects gives back, about 2 kB. */
export const LISTED_IDS = 200;

/** How many of the objects selected an answer names with their kinds and layers. */
export const LISTED_SELECTED = 50;

/**
 * Ids under a key of an answer, the first LISTED_IDS, and how many more: the names of
 * thousands of objects of a drawing imported or traced fill the context of an agent with
 * what it named itself.
 */
export function listedIds<Key extends string>(
  key: Key,
  ids: readonly Id[],
): { [K in Key]: readonly Id[] } & { more?: number } {
  return {
    [key]: ids.slice(0, LISTED_IDS),
    ...(ids.length > LISTED_IDS ? { more: ids.length - LISTED_IDS } : {}),
  } as { [K in Key]: readonly Id[] } & { more?: number };
}

/**
 * The objects selected in the window as an answer gives them: each of a few with its
 * name, kind and layer; of more than LISTED_SELECTED, how many there are, the layers and
 * the groups selected whole, by whose names the tools take all of theirs, and the ids of
 * the others.
 */
export function selectedObjects(document: Document, selection: readonly Id[]) {
  const layerOf = new Map(
    document.layers.flatMap((layer) =>
      layer.objects.map((id) => [id, layer] as const),
    ),
  );
  const chosen = selection.filter((id) => layerOf.has(id));
  const selected = chosen.slice(0, LISTED_SELECTED).map((id) => {
    const { name, kind } = document.objects[id] as DrawObject;
    return { id, name, kind, layer: (layerOf.get(id) as Layer).name };
  });
  if (chosen.length <= LISTED_SELECTED) {
    return { selected };
  }
  const left = new Set(chosen);
  const whole = (ids: readonly Id[]) => {
    if (ids.length < 2 || !ids.every((id) => left.has(id))) {
      return false;
    }
    for (const id of ids) {
      left.delete(id);
    }
    return true;
  };
  const layers = document.layers.filter((layer) => whole(layer.objects));
  const all = Object.values(document.groups ?? {});
  const members = new Map(all.map((group): [Id, Id[]] => [group.id, []]));
  for (const id of layerOf.keys()) {
    members.get((document.objects[id] as DrawObject).group ?? "")?.push(id);
  }
  const groups = all.filter((group) => whole(members.get(group.id) as Id[]));
  const named = ({ id, name }: Layer | Group) => ({ id, name });
  return {
    selected,
    selectedCount: chosen.length,
    selectedWhole: {
      layers: layers.map(named),
      groups: groups.slice(0, LISTED_IDS).map(named),
    },
    ...(left.size > 0 ? { selectedOthers: listedIds("ids", [...left]) } : {}),
  };
}

/** A box on the artboard in mm, to a hundredth. */
type Box = Bounds;

const tidy = (value: number) => Math.round(value * 100) / 100 + 0;

function tidied(box: Bounds | null): Box | null {
  return box
    ? {
        x: tidy(box.x),
        y: tidy(box.y),
        width: tidy(box.width),
        height: tidy(box.height),
      }
    : null;
}

/**
 * The box of each object, kept while the object is the same, as a step leaves all but
 * its own as they were: get_document at L worked out the outlines of all 10,000 paths
 * for every call.
 */
const objectBoxes = new WeakMap<DrawObject, Box | null>();

/** The box of an object on the artboard; null for a text not drawn yet. */
export function objectBox(object: DrawObject): Box | null {
  let box = objectBoxes.get(object);
  if (box === undefined) {
    box = boxNow(object);
    objectBoxes.set(object, box);
  }
  // A copy, as a caller may change the box it gets.
  return box && { ...box };
}

function boxNow(object: DrawObject): Box | null {
  if (object.kind === "image") {
    const corners = [
      [0, 0],
      [object.width, 0],
      [0, object.height],
      [object.width, object.height],
    ] as const;
    return tidied(
      boundsOf([corners.map((corner) => moved(object.transform, corner))]),
    );
  }
  const { loops, lines } = outlinesOf(object);
  return tidied(boundsOf([...loops, ...lines]));
}

/** The box around boxes; null for none. */
function around(boxes: readonly (Box | null)[]): Box | null {
  return tidied(
    boundsOf(
      boxes.flatMap((box) =>
        box
          ? [
              [
                [box.x, box.y] as const,
                [box.x + box.width, box.y + box.height] as const,
              ],
            ]
          : [],
      ),
    ),
  );
}

/** How many characters of base64 hold the header of a picture, its size with it. */
const HEAD = 65_536;

/** A picture's data as get_document gives it: what it is and how large, not its pixels. */
export function pictureData(src: string): Record<string, unknown> {
  const comma = src.indexOf(",");
  const data = src.slice(comma + 1);
  const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
  const read = (base64: string) =>
    pictureSize(new Uint8Array(Buffer.from(base64, "base64")));
  // The size is in the header of a PNG, and of most JPEGs; else further on.
  const size: PictureSize | null =
    read(data.slice(0, HEAD)) ?? (data.length > HEAD ? read(data) : null);
  return {
    type: /^data:([^;,]*)/.exec(src)?.[1] ?? "unknown",
    bytes: Math.max(0, Math.floor((data.length * 3) / 4) - padding),
    ...(size ? { pixels: { width: size.width, height: size.height } } : {}),
    data: "left out: render_preview shows the picture",
  };
}

/**
 * The pixels per inch of a picture at the size that it lies at, of its pixels before an
 * engraving made them into dots: whether it keeps 500 whenever its size changes, as a
 * generated picture does, and whether it is being brought to them now.
 */
export function picturePpi(picture: Picture): {
  now: number | null;
  kept: boolean;
  making?: true;
} {
  const pixels = srcPixels(picture.original ?? picture.src, pictureSize);
  const kept = picture.unscaled !== undefined;
  return {
    now: pixels ? ppiOf(picture, pixels) : null,
    kept,
    ...(kept && pixels && !atPpi(picture, pixels)
      ? { making: true as const }
      : {}),
  };
}

/**
 * An object with its properties as get_document gives them: a picture without its
 * pixels, and path data longer than LONGEST_DATA left out unless the fields name d;
 * only the properties of the fields where there are some.
 */
export function readable(
  object: DrawObject,
  fields: ReadonlySet<string> | null = null,
): Record<string, unknown> {
  const read: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(object)) {
    if (fields && key !== "id" && !fields.has(key)) {
      continue;
    }
    if (
      (key === "src" || key === "original" || key === "unscaled") &&
      typeof value === "string"
    ) {
      read[key] = pictureData(value);
    } else if (
      key === "d" &&
      typeof value === "string" &&
      value.length > LONGEST_DATA &&
      !fields?.has("d")
    ) {
      read.dLeftOut = `${value.length} characters of path data: get_document with its id and fields ["d"] gives them`;
    } else {
      read[key] = value;
    }
  }
  // A picture says its pixels per inch at its size, and whether it keeps 500.
  if (object.kind === "image" && (!fields || fields.has("ppi"))) {
    read.ppi = picturePpi(object);
  }
  return read;
}

/** Where each object lies: its layer, in the order of the layers from the top. */
function placed(document: Document) {
  return [...document.layers].reverse().flatMap((layer) =>
    layer.objects.map((id) => ({
      layer,
      object: document.objects[id] as DrawObject,
    })),
  );
}

/** A layer that a call names by its id or its name. */
function layerNamed(document: Document, ref: string): Layer {
  const found =
    document.layers.find((layer) => layer.id === ref) ??
    document.layers.filter((layer) => layer.name === ref);
  if (!Array.isArray(found)) {
    return found;
  }
  if (found.length === 1) {
    return found[0] as Layer;
  }
  throw new DocumentError(
    found.length === 0
      ? noSuchLayer(document, ref).message
      : `${found.length} layers have the name ${ref}; name one by its id.`,
  );
}

/** A group that a call names by its id or its name. */
function groupNamed(document: Document, ref: string): Group {
  const groups = Object.values(document.groups ?? {});
  const found =
    document.groups?.[ref] ?? groups.filter((group) => group.name === ref);
  if (!Array.isArray(found)) {
    return found;
  }
  if (found.length === 1) {
    return found[0] as Group;
  }
  throw new DocumentError(
    found.length === 0
      ? `The document has no group with the id or the name ${ref}.`
      : `${found.length} groups have the name ${ref}; name one by its id.`,
  );
}

/** How many objects of each kind. */
function kindsOf(objects: readonly DrawObject[]): Record<string, number> {
  const kinds: Record<string, number> = {};
  for (const object of objects) {
    kinds[object.kind] = (kinds[object.kind] ?? 0) + 1;
  }
  return kinds;
}

/**
 * The summary of a document: its layers from the top and its groups, each with how
 * many objects of which kinds it holds and its box, and the first objects outside
 * groups on each layer.
 */
export function documentSummary<Base extends object>(
  document: Document,
  base: Base,
) {
  const count = Object.keys(document.objects).length;
  const boxes = new Map<Id, Box | null>();
  const boxOf = (object: DrawObject) => {
    if (!boxes.has(object.id)) {
      boxes.set(object.id, objectBox(object));
    }
    return boxes.get(object.id) as Box | null;
  };
  const groups = document.groups ?? {};
  const layers = [...document.layers].reverse().map((layer) => {
    const objects = layer.objects.map(
      (id) => document.objects[id] as DrawObject,
    );
    const loose = objects.filter(
      (object) => !(object.group && groups[object.group]),
    );
    return {
      id: layer.id,
      name: layer.name,
      process: layer.process,
      visible: layer.visible,
      locked: layer.locked,
      objects: objects.length,
      kinds: kindsOf(objects),
      box: around(objects.map(boxOf)),
      groups: new Set(
        objects.flatMap((object) =>
          object.group && groups[object.group] ? [object.group] : [],
        ),
      ).size,
      loose: loose.slice(0, LISTED_LOOSE).map((object) => ({
        id: object.id,
        kind: object.kind,
        name: object.name,
        box: boxOf(object),
      })),
      ...(loose.length > LISTED_LOOSE
        ? { moreLoose: loose.length - LISTED_LOOSE }
        : {}),
    };
  });
  const all = Object.values(groups);
  const layerOf = new Map<Id, Id>();
  for (const layer of document.layers) {
    for (const id of layer.objects) {
      layerOf.set(id, layer.id);
    }
  }
  const members = new Map<Id, DrawObject[]>();
  for (const object of Object.values(document.objects)) {
    if (object.group && groups[object.group]) {
      const held = members.get(object.group) ?? [];
      held.push(object);
      members.set(object.group, held);
    }
  }
  return {
    ...base,
    summary: `The document has ${count} objects, too many to read at once, so it comes as its layers and groups, with how many objects each holds and its box in mm. get_document with layer, group or ids, and offset and limit, lists the objects a page at a time; with detail or fields, their properties. summary false gives every object at once.`,
    objects: count,
    layers,
    groups: all.slice(0, LISTED_GROUPS).map((group) => {
      const held = members.get(group.id) ?? [];
      return {
        id: group.id,
        name: group.name,
        objects: held.length,
        kinds: kindsOf(held),
        layers: [...new Set(held.map((object) => layerOf.get(object.id)))],
        box: around(held.map(boxOf)),
      };
    }),
    ...(all.length > LISTED_GROUPS
      ? { moreGroups: all.length - LISTED_GROUPS }
      : {}),
  };
}

/**
 * The objects of a layer, a group or of ids, all where none is given, a page at a
 * time: each with its id, kind, name, layer, group, plate and box; with detail, every
 * property; with fields, only those named.
 */
export function objectPage(
  document: Document,
  request: ReadRequest,
  resolve: (document: Document, refs: readonly string[]) => string[],
  among: ((id: Id) => boolean) | null = null,
) {
  const layer =
    request.layer === undefined ? null : layerNamed(document, request.layer);
  const group =
    request.group === undefined ? null : groupNamed(document, request.group);
  const only =
    request.ids === undefined ? null : new Set(resolve(document, request.ids));
  const matching = placed(document).filter(
    ({ layer: on, object }) =>
      (layer === null || on === layer) &&
      (group === null || object.group === group.id) &&
      (only === null || only.has(object.id)) &&
      (among === null || among(object.id)),
  );
  const offset = request.offset ?? 0;
  const limit = request.limit ?? (request.detail ? DETAIL_PAGE : PAGE);
  const fields = request.fields ? new Set(request.fields) : null;
  const plates = platesOf(document) > 1;
  const groups = document.groups ?? {};
  const listed = matching
    .slice(offset, offset + limit)
    .map(({ layer: on, object }) => {
      const where = {
        layer: on.id,
        ...(object.group && groups[object.group]
          ? { group: (groups[object.group] as Group).name }
          : {}),
        ...(plates ? { plate: plateOf(document, object.id) + 1 } : {}),
      };
      if (fields) {
        const asked = readable(object, fields);
        return {
          ...asked,
          ...Object.fromEntries(
            Object.entries(where).filter(([key]) => fields.has(key)),
          ),
          ...(fields.has("box") ? { box: objectBox(object) } : {}),
        };
      }
      return request.detail
        ? { ...readable(object), ...where, box: objectBox(object) }
        : {
            id: object.id,
            kind: object.kind,
            name: object.name,
            ...where,
            box: objectBox(object),
          };
    });
  // As many as fit into an answer, one at least.
  let used = 0;
  const shown = listed.filter((each, at) => {
    used += JSON.stringify(each).length + 1;
    return at === 0 || used <= ANSWER_CHARS;
  });
  const end = offset + shown.length;
  return {
    total: matching.length,
    offset,
    limit,
    objects: shown,
    ...(end < matching.length ? { next: end } : {}),
    ...(shown.length < listed.length
      ? {
          cut: `The page stops after ${shown.length} objects, at about ${ANSWER_CHARS} characters: next goes on; fields gives fewer properties of more objects.`,
        }
      : {}),
  };
}

/** Whether a call asks for a page of objects rather than the drawing as a whole. */
function asksPage(request: ReadRequest): boolean {
  // Every property of every object comes a page at a time, as those of a layer do.
  return (
    request.layer !== undefined ||
    request.group !== undefined ||
    request.ids !== undefined ||
    request.offset !== undefined ||
    request.limit !== undefined ||
    request.fields !== undefined ||
    (request.detail === true && request.summary !== false)
  );
}

/**
 * What get_document gives: a page of objects where the call names a layer, a group,
 * ids, a page or fields, or asks for detail; the summary of a large document, of one
 * whose short view is longer than ANSWER_CHARS, or where asked; else the whole
 * document as the short view gives it, with every property of every object at once
 * only with detail and summary false.
 */
export function readDocument<Base extends object>(
  document: Document,
  request: ReadRequest,
  short: (document: Document) => Base,
  resolve: (document: Document, refs: readonly string[]) => string[],
) {
  if (asksPage(request)) {
    return objectPage(document, request, resolve);
  }
  const count = Object.keys(document.objects).length;
  const view = short(document);
  if (
    request.summary ??
    (count >= SUMMARY_OBJECTS || JSON.stringify(view).length > ANSWER_CHARS)
  ) {
    const {
      layers: _,
      groups: __,
      ...base
    } = view as Base & {
      layers?: unknown;
      groups?: unknown;
    };
    return documentSummary(document, base);
  }
  return request.detail
    ? {
        ...view,
        objects: Object.fromEntries(
          Object.entries(document.objects).map(([id, object]) => [
            id,
            readable(object),
          ]),
        ),
      }
    : view;
}

/** The ids that a reference names in a document; null where it names nothing there. */
function namedIn(
  document: Document,
  ref: string,
  resolve: (document: Document, refs: readonly string[]) => string[],
): string[] | null {
  try {
    return resolve(document, [ref]);
  } catch {
    return null;
  }
}

/**
 * The page of what changed after the version that since names, of a call that asks
 * for a page: the objects that it asks for that were added or changed, a page at a
 * time as without since, and the ids of those that went. Ids name objects of either
 * document, so that an object taken away since is no error.
 */
function changedPage(
  before: Document,
  after: Document,
  { changed, removed }: Changes,
  request: ReadRequest,
  resolve: (document: Document, refs: readonly string[]) => string[],
) {
  let asked: Set<Id> | null = null;
  if (request.ids !== undefined) {
    asked = new Set();
    for (const ref of request.ids) {
      const now = namedIn(after, ref, resolve);
      const then = namedIn(before, ref, resolve);
      if (now === null && then === null) {
        // Named in neither: why, as without since.
        resolve(after, [ref]);
      }
      for (const id of [...(now ?? []), ...(then ?? [])]) {
        asked.add(id);
      }
    }
  }
  const among = asked;
  const page = objectPage(
    after,
    { ...request, ids: undefined },
    resolve,
    (id) => changed.has(id) && (among === null || among.has(id)),
  );
  // Those that went from the layer or the group asked for, as they lay before.
  const layer =
    request.layer === undefined ? null : layerNamed(after, request.layer).id;
  const group =
    request.group === undefined ? null : groupNamed(after, request.group).id;
  const on =
    layer === null
      ? null
      : new Set(before.layers.find((each) => each.id === layer)?.objects);
  const gone = removed.filter(
    (id) =>
      (among === null || among.has(id)) &&
      (on === null || on.has(id)) &&
      (group === null || (before.objects[id] as DrawObject).group === group),
  );
  return { ...page, ...removedList(gone) };
}

/** A layer as an answer with since gives it: what it is and how many objects it holds. */
function layerBrief(layer: Layer) {
  return {
    id: layer.id,
    name: layer.name,
    process: layer.process,
    visible: layer.visible,
    locked: layer.locked,
    objects: layer.objects.length,
  };
}

/**
 * What changed after the version that since names, as get_document gives it. Of a
 * call that asks for a page, the objects that it asks for that were added or changed,
 * a page at a time, and the ids of those that went. Of a call for the whole drawing,
 * the values of its short view that changed, such as the artboard or the plates; the
 * layers added or changed, with how many objects each holds, those that went and their
 * order where it changed; the groups so; the first page of the objects added or
 * changed, each with its layer, group, plate and box, and the ids of those that went;
 * and the names of the other fields that changed, such as the assembly of list_parts
 * or the bed of read_bed. Nothing of it where nothing changed.
 */
export function readChanges<Base extends object>(
  before: Document,
  after: Document,
  request: ReadRequest,
  base: (document: Document) => Base,
  resolve: (document: Document, refs: readonly string[]) => string[],
) {
  const changes = changesOf(before, after);
  if (asksPage(request)) {
    return changedPage(before, after, changes, request, resolve);
  }
  const { changed, removed, fields } = changes;
  if (changed.size === 0 && removed.length === 0 && fields.length === 0) {
    return { unchanged: "Nothing changed since that version." };
  }
  const was = base(before) as Record<string, unknown>;
  const now = base(after) as Record<string, unknown>;
  const values = Object.fromEntries(
    Object.entries(now).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(was[key]),
    ),
  );
  const oldLayers = new Map(before.layers.map((layer) => [layer.id, layer]));
  const top = [...after.layers].reverse();
  const order = top.map((layer) => layer.id);
  const stayed = new Set(order);
  const oldOrder = [...before.layers]
    .reverse()
    .map((layer) => layer.id)
    .filter((id) => stayed.has(id));
  const layers = top.filter((layer) => oldLayers.get(layer.id) !== layer);
  const removedLayers = [...oldLayers.keys()].filter((id) => !stayed.has(id));
  const reordered =
    order.filter((id) => oldLayers.has(id)).join("\n") !== oldOrder.join("\n");
  const groups = after.groups ?? {};
  const oldGroups = before.groups ?? {};
  const newGroups = Object.values(groups).filter(
    (group) => oldGroups[group.id] !== group,
  );
  const removedGroups = Object.keys(oldGroups).filter(
    (id) => !Object.hasOwn(groups, id),
  );
  const shown = new Set(["objects", "layers", "groups", ...Object.keys(now)]);
  const also = fields.filter((key) => !shown.has(key));
  return {
    ...values,
    ...(layers.length > 0 ? { layers: layers.map(layerBrief) } : {}),
    ...(removedLayers.length > 0 ? { removedLayers } : {}),
    ...(reordered ? { layerOrder: order } : {}),
    ...(newGroups.length > 0
      ? {
          groups: newGroups.map((group) => ({
            id: group.id,
            name: group.name,
          })),
        }
      : {}),
    ...(removedGroups.length > 0 ? { removedGroups } : {}),
    ...objectPage(after, { detail: request.detail }, resolve, (id) =>
      changed.has(id),
    ),
    ...removedList(removed),
    ...(also.length > 0 ? { also } : {}),
  };
}

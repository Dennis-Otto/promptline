/**
 * What get_document gives an agent, kept short. A small document comes whole, as it
 * always did. A large one, such as a traced picture or an import of SVG with hundreds
 * of paths, comes as a summary: its layers and groups, each with how many objects of
 * which kinds it holds and where it lies; the agent then lists the objects of a layer,
 * a group or of ids a page at a time, with the properties that it asks for. A picture
 * never comes with its pixels, which fill the context of an agent with nothing it can
 * read: its type and its size in bytes and pixels instead, and render_preview shows it.
 * Path data longer than LONGEST_DATA comes only where the call asks for it.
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
export const PAGE = 200;
export const DETAIL_PAGE = 40;

/** The most objects a page lists. */
export const MAX_PAGE = 1000;

/** The longest path data that get_document gives unless the fields name d. */
export const LONGEST_DATA = 20_000;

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

/** The box of an object on the artboard; null for a text not drawn yet. */
export function objectBox(object: DrawObject): Box | null {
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
      members.set(object.group, [...(members.get(object.group) ?? []), object]);
    }
  }
  return {
    ...base,
    summary: `The document has ${count} objects, so it comes as its layers and groups, with how many objects each holds and its box in mm. get_document with layer, group or ids, and offset and limit, lists the objects a page at a time; with detail or fields, their properties. summary false gives every object at once.`,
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
      (only === null || only.has(object.id)),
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
  return {
    total: matching.length,
    offset,
    limit,
    objects: listed,
    ...(offset + limit < matching.length ? { next: offset + limit } : {}),
  };
}

/**
 * What get_document gives: a page of objects where the call names a layer, a group,
 * ids, a page or fields; the summary of a large document, or where asked; else the
 * whole document as the short view gives it, with every property where asked.
 */
export function readDocument<Base extends object>(
  document: Document,
  request: ReadRequest,
  short: (document: Document) => Base,
  resolve: (document: Document, refs: readonly string[]) => string[],
) {
  if (
    request.layer !== undefined ||
    request.group !== undefined ||
    request.ids !== undefined ||
    request.offset !== undefined ||
    request.limit !== undefined ||
    request.fields !== undefined
  ) {
    return objectPage(document, request, resolve);
  }
  const count = Object.keys(document.objects).length;
  if (request.summary ?? count >= SUMMARY_OBJECTS) {
    const {
      layers: _,
      groups: __,
      ...base
    } = short(document) as Base & {
      layers?: unknown;
      groups?: unknown;
    };
    return documentSummary(document, base);
  }
  return request.detail
    ? {
        ...short(document),
        objects: Object.fromEntries(
          Object.entries(document.objects).map(([id, object]) => [
            id,
            readable(object),
          ]),
        ),
      }
    : short(document);
}

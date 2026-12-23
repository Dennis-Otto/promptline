/**
 * What is left of a project file that doesn't open: a copy that broke off, or a file whose
 * drawing holds one object or one picture that is wrong. The whole project was refused for
 * the first fault in it, and with it hours of work. Here each part is taken by itself, as
 * the steps of a drawing are, and only what doesn't pass its check stays out, named, so
 * that the user knows what to draw again. The file itself is never changed.
 */
import { strFromU8 } from "fflate";
import { type ChatLog, chatLogFrom, EMPTY_CHAT } from "../chat-log.ts";
import { blobPlacer, documentSteps, type Manifest } from "./file.ts";
import { namesOf } from "./formula.ts";
import { migrated, type RawDocument } from "./migrations.ts";
import {
  checkArtboard,
  createDocument,
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  PROCESSES,
} from "./model.ts";
import { Draft, type Operation } from "./operations.ts";
import { foundEntries, unzipped } from "./unzip.ts";
import { withVouched } from "./vouched.ts";

/** The parts of a project beside its objects that can stay out, in the order in which they are said. */
export const LOST_PARTS = [
  "layers",
  "relations",
  "groups",
  "parameters",
  "fonts",
  "bed",
  "assembly",
  "artboard",
  "chat",
] as const;
export type LostPart = (typeof LOST_PARTS)[number];

/** What is left of a project, and what stayed out of it. */
export interface Rescued {
  readonly document: Document;
  readonly chat: ChatLog;
  /** The names of the objects that stayed out, or their ids where they have none. */
  readonly objects: readonly string[];
  readonly parts: readonly LostPart[];
}

type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The part that the user reads of where a step was taken only in part, or not at all. */
const PARTS: Partial<Record<Operation["type"], LostPart>> = {
  "add-layer": "layers",
  "add-object": "relations",
  "add-group": "groups",
  "set-parameter": "parameters",
  "set-font": "fonts",
  "set-bed": "bed",
  "set-assembly": "assembly",
};

/**
 * What an object can go without and still be the same shape: its ties to others, and what
 * it was made from. What keeps it from being cut, as an area kept free or a helper, is
 * none of it, nor the process: a shape that lost that would be burnt.
 */
const TIES = [
  "group",
  "follows",
  "centres",
  "constraints",
  "formulas",
  "generator",
  "tabs",
  "crystal",
  "traced",
  "variant",
];

/** What an entry of JSON says; undefined where it is missing or no JSON. */
function said(files: Record<string, Uint8Array>, name: string): unknown {
  try {
    return JSON.parse(strFromU8(files[name] as Uint8Array));
  } catch {
    return undefined;
  }
}

/** The entries of a file: by its directory, else as they lie in it one after the other. */
function entries(bytes: Uint8Array): Record<string, Uint8Array> {
  try {
    return unzipped(bytes);
  } catch {
    return foundEntries(bytes);
  }
}

/**
 * The data of a drawing with a layer for each object and an object for each place on a
 * layer, so that its steps can be made of it; `lost` gets the ids that a layer names and
 * the drawing lacks. Null where it holds no objects at all.
 */
function mended(
  raw: Fields,
  layerName: string,
  lost: string[],
  parts: Set<LostPart>,
): Fields | null {
  if (!isFields(raw.objects)) {
    return null;
  }
  const { objects } = raw;
  const there = (id: unknown): id is Id =>
    typeof id === "string" &&
    Object.hasOwn(objects, id) &&
    isFields(objects[id]) &&
    objects[id].id === id;
  const held = new Set<string>();
  const ids = new Set<string>();
  const layers: Fields[] = [];
  for (const layer of Array.isArray(raw.layers) ? raw.layers : []) {
    if (!isFields(layer)) {
      parts.add("layers");
      continue;
    }
    const id =
      typeof layer.id === "string" && layer.id && !ids.has(layer.id)
        ? layer.id
        : `rescued-${layers.length + 1}`;
    ids.add(id);
    const named = (Array.isArray(layer.objects) ? layer.objects : []).filter(
      (each) => typeof each === "string" && !held.has(each),
    );
    for (const each of named) {
      held.add(each);
    }
    lost.push(...named.filter((each) => !there(each)));
    layers.push({ ...layer, id, objects: named.filter(there) });
  }
  const stray = Object.keys(objects).filter((id) => !held.has(id));
  lost.push(...stray.filter((id) => !there(id)));
  const loose = stray.filter(there);
  if (loose.length > 0 || layers.length === 0) {
    // What no layer holds, on one that no machine works on until the user says so.
    layers.push({
      id: "rescued",
      name: layerName,
      visible: true,
      locked: false,
      process: "none",
      objects: loose,
    });
  }
  let { artboard } = raw;
  try {
    checkArtboard(artboard as Document["artboard"]);
  } catch {
    parts.add("artboard");
    artboard = createDocument().artboard;
  }
  const record = (key: "fonts" | "groups" | "parameters") => {
    const value = raw[key];
    if (value === undefined) {
      return {};
    }
    const kept = Object.entries(isFields(value) ? value : {}).filter(
      ([, each]) => isFields(each),
    );
    if (!isFields(value) || kept.length < Object.keys(value).length) {
      parts.add(key);
    }
    return { [key]: Object.fromEntries(kept) };
  };
  return {
    ...raw,
    units: "mm",
    artboard,
    layers,
    objects: Object.fromEntries(
      Object.entries(objects).filter(([id]) => there(id)),
    ),
    ...record("fonts"),
    ...record("groups"),
    ...record("parameters"),
  };
}

/** Whether every parameter that the formulas of an object name is there. */
function calculable({ formulas }: DrawObject, now: Document): boolean {
  try {
    return Object.values(formulas ?? {})
      .flatMap(namesOf)
      .every((name) => Object.hasOwn(now.parameters ?? {}, name));
  } catch {
    return false;
  }
}

/** A way to take a step, and whether it is the whole of it. */
interface Way {
  readonly operation: Operation;
  readonly whole: boolean;
}

/** The ways to take a step, the whole of it first, then with less of what may be wrong. */
function waysOf(operation: Operation, now: Document): Way[] {
  if (operation.type === "add-layer") {
    const { id, name, process, vinyl } = operation.layer;
    const layer: Layer = {
      id,
      name: typeof name === "string" && name ? name : id,
      visible: true,
      locked: false,
      process: PROCESSES.includes(process) ? process : "none",
      ...(vinyl === true ? { vinyl } : {}),
      objects: [],
    };
    return [
      { operation, whole: true },
      { operation: { ...operation, layer }, whole: false },
    ];
  }
  if (operation.type !== "add-object") {
    return [{ operation, whole: true }];
  }
  // Those below it that stayed out leave its place lower.
  const layer = now.layers.find((each) => each.id === operation.layer) as Layer;
  const index = Math.min(operation.index, layer.objects.length);
  const { object } = operation;
  // Without the ties to what stayed out: its group, or the parameters of its formulas,
  // so that its place and its size stay as they were.
  const gone = [
    ...(object.group && !now.groups?.[object.group] ? ["group"] : []),
    ...(calculable(object, now) ? [] : ["formulas"]),
  ];
  const without = (keys: readonly string[]): Operation => ({
    ...operation,
    index,
    object: Object.fromEntries(
      Object.entries(object).filter(([key]) => !keys.includes(key)),
    ) as unknown as DrawObject,
  });
  return [
    { operation: without(gone), whole: gone.length === 0 },
    { operation: without(TIES), whole: false },
  ];
}

/**
 * What is left of a project file: its drawing, without the parts that don't pass their
 * checks, and its chat; null where no object of it can be read. The layer for objects
 * that no layer holds any more gets the name given.
 */
export function rescueProject(
  bytes: Uint8Array,
  layerName: string,
): Rescued | null {
  const files = entries(bytes);
  const { blobs = {} } = (said(files, "manifest.json") ??
    {}) as Partial<Manifest>;
  const made = new Set<string>();
  // A picture that is gone leaves its reference, by which the object that has it fails.
  const placed = blobPlacer(files, blobs, made, (reference) => reference);
  const lost: string[] = [];
  const parts = new Set<LostPart>();
  return withVouched(made, () => {
    let data: Fields | null = null;
    try {
      const raw = placed(said(files, "document.json")) as RawDocument;
      data = mended(migrated(raw), layerName, lost, parts);
    } catch {
      // Neither a drawing nor one of a format that this Promptline knows.
    }
    if (!data) {
      return null;
    }
    const { empty, operations } = documentSteps(data);
    const draft = new Draft(empty);
    for (const operation of operations) {
      const taken = waysOf(operation, draft.now).find((way) => {
        try {
          draft.apply(way.operation);
          return true;
        } catch {
          // With less of it, or without it.
          return false;
        }
      });
      if (taken?.whole) {
        continue;
      }
      if (operation.type === "add-object" && !taken) {
        lost.push(operation.object.name || operation.object.id);
      } else {
        const part = PARTS[operation.type];
        if (part) {
          parts.add(part);
        }
      }
    }
    const document = draft.done();
    if (Object.keys(document.objects).length === 0) {
      return null;
    }
    let chat = EMPTY_CHAT;
    const spoken = placed(said(files, "chat.json"));
    if (spoken !== undefined) {
      chat = chatLogFrom(spoken);
    } else if (files["chat.json"]) {
      parts.add("chat");
    }
    return {
      document,
      chat,
      objects: lost.map((each) => String(each)),
      parts: LOST_PARTS.filter((part) => parts.has(part)),
    };
  });
}

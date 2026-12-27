/**
 * The project file of Promptline, as the concept decides: a zip with a manifest and
 * the document as JSON, and its chat beside it. From the format 3 on, each picture,
 * photo and font of the document and the chat is an entry of its own, its bytes as
 * they are under the SHA-256 of them, which the JSON names in its place (decision
 * record 0548). A document read from a file is built again operation by operation,
 * so that it passes every check that a step of the user or of an agent passes.
 */

import { createHash } from "node:crypto";
import { strFromU8, strToU8, type Zippable, zipSync } from "fflate";
import { base64Bytes, bytesBase64 } from "../base64.ts";
import { type ChatLog, chatLogFrom, EMPTY_CHAT } from "../chat-log.ts";
import type { MessageKey } from "../i18n.ts";
import type { Assembly } from "./assembly.ts";
import type { Bed } from "./bed.ts";
import { type DocumentBlank, documentBlankProblem } from "./document-blank.ts";
import { type DocumentStock, documentStockProblem } from "./document-stock.ts";
import { namesOf } from "./formula.ts";
import { migrated, type RawDocument } from "./migrations.ts";
import {
  type BoardSeries,
  type CheckMarks,
  checkArtboard,
  type Document,
  DocumentError,
  type DocumentFont,
  type DocumentMaterial,
  type DrawObject,
  documentMaterialProblem,
  FORMAT_VERSION,
  type Group,
  type Layer,
  type Parameter,
  type PlateBack,
  plateBacksProblem,
  plateMachinesProblem,
  plateNamesProblem,
  type RulerGuide,
  type StyleReference,
  seriesProblem,
  styleReferenceProblem,
  type Workflow,
  workflowProblem,
} from "./model.ts";
import { applyAll, type Operation } from "./operations.ts";
import { unzipped } from "./unzip.ts";
import { withVouched } from "./vouched.ts";

/** The extension of a project file. */
export const EXTENSION = "promptline";

/**
 * What the manifest of a project says: its format, the app that wrote it, and the type
 * of each entry of blobs/ by the SHA-256 of its bytes, as the data URL named it.
 */
export interface Manifest {
  readonly format: "promptline";
  readonly version: typeof FORMAT_VERSION;
  readonly app: string;
  readonly blobs?: Readonly<Record<string, string>>;
}

/** The folder of the entries of the pictures, photos and fonts of a project file. */
export const BLOBS = "blobs/";

/** What stands in the JSON for an entry of blobs/: this, then the SHA-256 in hex. */
export const BLOB_REFERENCE = "promptline-blob:";

/**
 * The fewest characters of a data URL that becomes an entry of its own: a small one,
 * as the head of a picture that the check reads, stays in the JSON.
 */
export const BLOB_LEAST = 4096;

/** How hard the zip deflates the JSON of the document and of the chat. */
const JSON_LEVEL = 1;

/** The types whose bytes are packed already, which the zip stores as they are. */
const PACKED = /^image\/(png|jpeg|webp|gif)$/;

/** Refuses a file: why, for an agent, and what the window says. */
function refuse(why: string, key: MessageKey = "file.broken"): never {
  throw new DocumentError(`The file is no project of Promptline: ${why}`, {
    key,
  });
}

/**
 * The document in data read from a file, built again by operations; a DocumentError
 * says what is wrong with it.
 */
export function documentFrom(data: unknown): Document {
  const { empty, operations } = documentSteps(data);
  return applyAll(empty, operations).document;
}

/**
 * The operations that build the document in data read from a file, and the empty document
 * that they start from; a DocumentError where the data is none.
 */
export function documentSteps(data: unknown): {
  readonly empty: Document;
  readonly operations: readonly Operation[];
} {
  if (!data || typeof data !== "object") {
    refuse("its document is no object.");
  }
  // A document of an older format comes up to the one of today, step by step.
  const raw = migrated(data as RawDocument);
  if (raw.units !== "mm") {
    refuse(`its units are ${String(raw.units)}, not mm.`);
  }
  const layers = raw.layers as Layer[];
  const objects = raw.objects as Record<string, DrawObject>;
  if (!Array.isArray(layers) || layers.length === 0) {
    refuse("it has no layers.");
  }
  if (!objects || typeof objects !== "object") {
    refuse("it has no objects.");
  }
  const artboard = raw.artboard as Document["artboard"];
  checkArtboard(artboard);
  const operations: Operation[] = [];
  // The fonts that the user loaded, which the texts name.
  const fonts = (raw.fonts ?? {}) as Record<string, DocumentFont>;
  if (typeof fonts !== "object") {
    refuse("its fonts are no object.");
  }
  for (const [family, font] of Object.entries(fonts)) {
    operations.push({ type: "set-font", family, font });
  }
  // The guides of the rulers.
  if (raw.guides !== undefined) {
    operations.push({
      type: "set-guides",
      guides: raw.guides as RulerGuide[],
    });
  }
  // The plates of the drawing, side by side from the artboard, and their names; names
  // that are wrong only go, as the plates keep their objects without them.
  const names =
    raw.plateNames !== undefined && !plateNamesProblem(raw.plateNames)
      ? (raw.plateNames as string[])
      : undefined;
  // The machines of the plates and their backs, which go alike where they are wrong,
  // so that the plates are made on the artboard's machine, each on one side.
  const machines =
    raw.plateMachines !== undefined && !plateMachinesProblem(raw.plateMachines)
      ? (raw.plateMachines as string[])
      : undefined;
  const backs =
    raw.plateBacks !== undefined && !plateBacksProblem(raw.plateBacks)
      ? (raw.plateBacks as PlateBack[])
      : undefined;
  if (raw.plates !== undefined || names || machines || backs) {
    operations.push({
      type: "set-plates",
      plates: (raw.plates ?? 1) as number,
      ...(names ? { names } : {}),
      ...(machines ? { machines } : {}),
      ...(backs ? { backs } : {}),
    });
  }
  // The material that the user chose; one that is wrong only goes, as it names the
  // material alone and the layers keep their values.
  if (raw.material !== undefined && !documentMaterialProblem(raw.material)) {
    operations.push({
      type: "set-material",
      material: raw.material as DocumentMaterial,
    });
  }
  // What the check keeps: the findings let stand, and those that came with a file.
  if (raw.check !== undefined) {
    operations.push({ type: "set-check", check: raw.check as CheckMarks });
  }
  // How the parts go together in 3D.
  if (raw.assembly !== undefined) {
    operations.push({
      type: "set-assembly",
      assembly: raw.assembly as Assembly,
    });
  }
  // The style reference of the pictures; one that is wrong only goes, as the pictures
  // of the drawing stay without it.
  if (
    raw.styleReference !== undefined &&
    !styleReferenceProblem(raw.styleReference)
  ) {
    operations.push({
      type: "set-style-reference",
      reference: raw.styleReference as StyleReference,
    });
  }
  // The last series on the O1's board; one that is wrong only goes, as its prints stay.
  if (raw.series !== undefined && !seriesProblem(raw.series)) {
    operations.push({ type: "set-series", series: raw.series as BoardSeries });
  }
  // The blank that the drawing is for; one that is wrong only goes, as the artboard keeps
  // its size without it.
  if (raw.blank !== undefined && !documentBlankProblem(raw.blank)) {
    operations.push({ type: "set-blank", blank: raw.blank as DocumentBlank });
  }
  // So does the sheet or the offcut that it is cut from.
  if (raw.stock !== undefined && !documentStockProblem(raw.stock)) {
    operations.push({ type: "set-stock", stock: raw.stock as DocumentStock });
  }
  // How a project on several devices goes from one to the next; one that is wrong only
  // goes, as it changes nothing that is made.
  if (raw.workflow !== undefined && !workflowProblem(raw.workflow)) {
    operations.push({
      type: "set-workflow",
      workflow: raw.workflow as Workflow,
    });
  }
  // The bed as the camera of the laser saw it.
  if (raw.bed !== undefined) {
    operations.push({ type: "set-bed", bed: raw.bed as Bed });
  }
  // The groups first, which the objects name.
  const groups = (raw.groups ?? {}) as Record<string, Group>;
  if (typeof groups !== "object") {
    refuse("its groups are no object.");
  }
  for (const group of Object.values(groups)) {
    operations.push({ type: "add-group", group });
  }
  // The parameters, all of them, before the objects whose formulas name them.
  const parameters = (raw.parameters ?? {}) as Record<string, Parameter>;
  if (typeof parameters !== "object") {
    refuse("its parameters are no object.");
  }
  // Each after those that its expression names, so that each step can compute.
  const ordered: Parameter[] = [];
  const visit = (parameter: Parameter, path: string[]) => {
    if (ordered.includes(parameter)) {
      return;
    }
    if (typeof parameter !== "object" || parameter === null) {
      refuse("one of its parameters is no object.");
    }
    if (path.includes(parameter.name)) {
      return;
    }
    let names: string[] = [];
    try {
      names = namesOf(String(parameter?.expression));
    } catch {
      // The step of the parameter says what is wrong with its expression.
    }
    for (const name of names) {
      if (Object.hasOwn(parameters, name)) {
        visit(parameters[name] as Parameter, [...path, parameter.name]);
      }
    }
    ordered.push(parameter);
  };
  for (const parameter of Object.values(parameters)) {
    visit(parameter, []);
  }
  for (const parameter of ordered) {
    operations.push({
      type: "set-parameter",
      name: String(parameter?.name),
      parameter,
    });
  }
  const held = new Set<string>();
  layers.forEach((layer, index) => {
    if (!Array.isArray(layer?.objects)) {
      refuse(`its layer ${index + 1} lists no objects.`);
    }
    operations.push({
      type: "add-layer",
      layer: { ...layer, objects: [] },
      index,
    });
    layer.objects.forEach((id, position) => {
      const object = objects[id];
      if (!object || object.id !== id) {
        refuse(`its layer ${layer.id} names the object ${id}, which it lacks.`);
      }
      held.add(id);
      operations.push({
        type: "add-object",
        object,
        layer: layer.id,
        index: position,
      });
    });
  });
  const stray = Object.keys(objects).filter((id) => !held.has(id));
  if (stray.length > 0) {
    refuse(`no layer holds the object(s) ${stray.join(", ")}.`);
  }
  const empty: Document = {
    version: FORMAT_VERSION,
    units: "mm",
    artboard,
    layers: [],
    objects: {},
  };
  return { empty, operations };
}

/**
 * The time that a zip of the build gives its entries, from SOURCE_DATE_EPOCH in seconds,
 * such as the time of the commit, else 1 January 1980, the first that a zip can say. A
 * zip keeps the time of the day without its zone, which fflate reads off the local
 * fields of a Date: so the Date holds the fields of the time in UTC, and the same
 * seconds give the same bytes in every time zone.
 */
export function archiveTime(epoch?: string): Date {
  const seconds = Number(epoch);
  const utc = new Date(
    epoch && Number.isInteger(seconds) && seconds >= 315532800
      ? seconds * 1000
      : 315532800000,
  );
  return new Date(
    utc.getUTCFullYear(),
    utc.getUTCMonth(),
    utc.getUTCDate(),
    utc.getUTCHours(),
    utc.getUTCMinutes(),
    utc.getUTCSeconds(),
  );
}

/**
 * The entries of blobs/ that a project file takes, by the data URLs that they stand
 * for: each data URL of base64 of at least BLOB_LEAST characters whose bytes give the
 * same base64 back, so that opening the file gives the very same string again; the
 * same bytes once, however often the document and the chat hold them.
 */
class BlobWriter {
  readonly files: Zippable = {};
  readonly types: Record<string, string> = {};
  readonly #references = new Map<string, string>();

  /** What stands in the JSON for a value: its reference, or the value itself. */
  readonly replace = (_key: string, value: unknown): unknown =>
    typeof value === "string" &&
    value.length >= BLOB_LEAST &&
    value.startsWith("data:")
      ? this.#reference(value)
      : value;

  #reference(url: string): string {
    const known = this.#references.get(url);
    if (known !== undefined) {
      return known;
    }
    const comma = url.indexOf(",");
    const head = url.slice(5, comma);
    let reference = url;
    if (comma !== -1 && head.endsWith(";base64")) {
      const base64 = url.slice(comma + 1);
      let bytes: Uint8Array | null = null;
      try {
        bytes = base64Bytes(base64);
      } catch {
        // Base64 that doesn't decode stays as it is.
      }
      // Only bytes that give the very same base64 back, without line breaks or
      // stray bits: else the file would open as another string. The same bytes
      // under another type stay as they are, as the manifest names one type each;
      // under the same type they are the same data URL, which has its reference.
      const hash =
        bytes && bytesBase64(bytes) === base64
          ? createHash("sha256").update(bytes).digest("hex")
          : null;
      if (bytes && hash && !Object.hasOwn(this.types, hash)) {
        const type = head.slice(0, -";base64".length);
        this.types[hash] = type;
        this.files[`${BLOBS}${hash}`] = [
          bytes,
          { level: PACKED.test(type) ? 0 : 6 },
        ];
        reference = `${BLOB_REFERENCE}${hash}`;
      }
    }
    this.#references.set(url, reference);
    return reference;
  }
}

/**
 * The project file of a document and its chat, written by the app of the version; a
 * chat without entries or session stays out. Its entries carry the time of the call,
 * or the time given, which a build gives so that the same source makes the same bytes.
 * Its pictures, photos and fonts are entries of their own, which the zip stores as
 * they are where their bytes are packed already: deflating their base64 took most of
 * the time of a save of a large drawing, for a file hardly smaller.
 */
export function packProject(
  document: Document,
  app: string,
  chat: ChatLog = EMPTY_CHAT,
  time?: Date,
): Uint8Array {
  // The photo of the bed only where the user keeps it with the project.
  const { bed } = document;
  const saved =
    bed?.photo && !bed.kept
      ? { ...document, bed: { ...bed, photo: undefined } }
      : document;
  const blobs = new BlobWriter();
  // The JSON without indentation and deflated quickly: of a drawing of 10,000 paths
  // it is a few MB, which the deepest deflate packs a tenth smaller in twice the time.
  const files: Zippable = {
    // The manifest first, whose list of the blobs the JSON below makes.
    "manifest.json": new Uint8Array(),
    "document.json": [
      strToU8(`${JSON.stringify(saved, blobs.replace)}\n`),
      { level: JSON_LEVEL },
    ],
  };
  if (chat.entries.length > 0 || chat.session) {
    // How many entries went off its start belongs to the chat while it is open.
    files["chat.json"] = [
      strToU8(
        `${JSON.stringify({ ...chat, dropped: undefined }, blobs.replace)}\n`,
      ),
      { level: JSON_LEVEL },
    ];
  }
  const manifest: Manifest = {
    format: "promptline",
    version: FORMAT_VERSION,
    app,
    ...(Object.keys(blobs.types).length > 0 ? { blobs: blobs.types } : {}),
  };
  files["manifest.json"] = strToU8(`${JSON.stringify(manifest, null, 2)}\n`);
  return zipSync({ ...files, ...blobs.files }, time ? { mtime: time } : {});
}

/**
 * Puts the data URL of an entry of blobs/ that the manifest names in place of each
 * reference to it in what the JSON held: made once for each entry, so that the document
 * and the chat hold the same string for the same picture; every other value stays as it
 * is, also a text that only looks like a reference. Each data URL of PNG or JPEG that it
 * makes goes into the set, as one whose base64 needs no check. After the parse, not as
 * its reviver, which JSON.parse calls for every number of every path of a drawing: four
 * times as long as the parse and this look together. What stands for an entry that the
 * file lacks says `missing`, which refuses the file unless given.
 */
export function blobPlacer(
  files: Record<string, Uint8Array>,
  types: Readonly<Record<string, string>>,
  made: Set<string>,
  missing: (reference: string) => string = (reference) =>
    refuse(
      `it lacks the entry ${BLOBS}${reference.slice(BLOB_REFERENCE.length)}.`,
    ),
): (value: unknown) => unknown {
  const urls = new Map<string, string>();
  const urlOf = (reference: string): string => {
    const hash = reference.slice(BLOB_REFERENCE.length);
    const type = Object.hasOwn(types, hash) ? types[hash] : undefined;
    if (typeof type !== "string") {
      return reference;
    }
    const known = urls.get(hash);
    if (known !== undefined) {
      return known;
    }
    const bytes = files[`${BLOBS}${hash}`];
    if (!bytes) {
      return missing(reference);
    }
    const url = `data:${type};base64,${bytesBase64(bytes)}`;
    urls.set(hash, url);
    if (bytes.length > 0 && (type === "image/png" || type === "image/jpeg")) {
      made.add(url);
    }
    return url;
  };
  const placed = (value: unknown): unknown => {
    if (typeof value === "string") {
      return value.startsWith(BLOB_REFERENCE) ? urlOf(value) : value;
    }
    if (value === null || typeof value !== "object") {
      return value;
    }
    // Only what is a text or holds more is written again: the numbers of the paths, by
    // far the most values of a drawing, are only passed by.
    const holder = value as Record<string, unknown>;
    for (const key of Object.keys(holder)) {
      const each = holder[key];
      if (typeof each === "string" || typeof each === "object") {
        const now = placed(each);
        if (now !== each) {
          holder[key] = now;
        }
      }
    }
    return holder;
  };
  return placed;
}

/**
 * What a project file holds that didn't come in though it opened, which a save over the
 * file takes away for good.
 */
export interface LeftBehind {
  /** The version of the newer Promptline that wrote it, where it holds what this one doesn't know. */
  readonly newer?: string;
  /** Whether bytes of it aren't those that Promptline wrote, as after a copy that lost some. */
  readonly damaged?: true;
  /** Whether its chat couldn't be read. */
  readonly chat?: true;
}

/** Whether a version of Promptline, such as 1.49.0, is newer than another. */
function isNewer(theirs: string, ours: string): boolean {
  const parts = (version: string) =>
    version.split(".", 3).map((part) => Number.parseInt(part, 10));
  const [mine, other] = [parts(ours), parts(theirs)];
  const at = other.findIndex((part, index) => part !== mine[index]);
  return (other[at] as number) > (mine[at] as number);
}

/**
 * Whether the data of a document holds something that the document made of it lacks, such
 * as what a newer Promptline added; nothing that says nothing, as no groups or one plate.
 */
function holdsMore(raw: unknown, document: Document): boolean {
  return Object.entries(raw as Record<string, unknown>).some(
    ([key, value]) =>
      !(key in document) &&
      value !== null &&
      !(key === "plates" && value === 1) &&
      !(typeof value === "object" && Object.keys(value).length === 0),
  );
}

/** What an entry of the file says in JSON; a DocumentError where it lacks it, or it is no JSON. */
function json(files: Record<string, Uint8Array>, name: string): unknown {
  const file = files[name];
  if (!file) {
    refuse(`it lacks ${name}.`);
  }
  try {
    return JSON.parse(strFromU8(file));
  } catch {
    return refuse(`its ${name} is no JSON.`);
  }
}

/** The document of a project file; a DocumentError says what is wrong with the file. */
export function unpackProject(bytes: Uint8Array): Document {
  return unpackProjectFile(bytes).document;
}

/**
 * The document of a project file and its chat; a DocumentError says what is wrong with
 * the file. A file without a chat, or with one that is no JSON, has an empty chat, as
 * the chat is no part of the drawing. What the file holds that didn't come in is `left`;
 * `app` is the version of this Promptline, which tells that a newer one wrote the file.
 */
export function unpackProjectFile(
  bytes: Uint8Array,
  app?: string,
): {
  document: Document;
  chat: ChatLog;
  left?: LeftBehind;
} {
  let files: Record<string, Uint8Array>;
  const damaged = new Set<string>();
  try {
    files = unzipped(bytes, damaged);
  } catch {
    return refuse("it is no zip.");
  }
  const manifest = json(files, "manifest.json") as Partial<Manifest> | null;
  if (manifest?.format !== "promptline") {
    refuse("its manifest names another format.", "file.noProject");
  }
  const writer = manifest.app;
  const newer =
    app !== undefined && typeof writer === "string" && isNewer(writer, app)
      ? writer
      : undefined;
  // The pictures of the format 3 in their places; a file of an older format has none.
  const types = manifest.blobs;
  const made = new Set<string>();
  const placed =
    types && typeof types === "object"
      ? blobPlacer(files, types, made)
      : (value: unknown) => value;
  const raw = placed(json(files, "document.json"));
  let document: Document;
  try {
    document = withVouched(made, () => documentFrom(raw));
  } catch (error) {
    // What a newer Promptline draws and this one doesn't know is no fault of the file.
    throw newer === undefined
      ? error
      : new DocumentError((error as Error).message, { key: "file.newer" });
  }
  let chat = EMPTY_CHAT;
  let chatless = false;
  try {
    if (files["chat.json"]) {
      const said = placed(json(files, "chat.json"));
      chat = withVouched(made, () => chatLogFrom(said));
    }
  } catch {
    // A chat that is no JSON, or names a picture that the file lacks, is no chat.
    chatless = true;
  }
  const left: LeftBehind = {
    ...(newer !== undefined && holdsMore(raw, document) ? { newer } : {}),
    ...(damaged.size > 0 ? { damaged: true } : {}),
    ...(chatless ? { chat: true } : {}),
  };
  return {
    document,
    chat,
    ...(Object.keys(left).length > 0 ? { left } : {}),
  };
}

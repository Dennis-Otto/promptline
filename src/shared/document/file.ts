/**
 * The project file of Promptline, as the concept decides: a zip with a manifest and
 * the document as JSON, and its chat beside it, which later holds its images too. A
 * document read from a file is built again operation by operation, so that it passes
 * every check that a step of the user or of an agent passes.
 */

import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { type ChatLog, chatLogFrom, EMPTY_CHAT } from "../chat-log.ts";
import type { Assembly } from "./assembly.ts";
import type { Bed } from "./bed.ts";
import { namesOf } from "./formula.ts";
import { migrated, type RawDocument } from "./migrations.ts";
import {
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
  styleReferenceProblem,
  type Workflow,
  workflowProblem,
} from "./model.ts";
import { applyAll, type Operation } from "./operations.ts";

/** The extension of a project file. */
export const EXTENSION = "promptline";

/** What the manifest of a project says: its format, and the app that wrote it. */
export interface Manifest {
  readonly format: "promptline";
  readonly version: typeof FORMAT_VERSION;
  readonly app: string;
}

function refuse(why: string): never {
  throw new DocumentError(`The file is no project of Promptline: ${why}`);
}

/**
 * The document in data read from a file, built again by operations; a DocumentError
 * says what is wrong with it.
 */
export function documentFrom(data: unknown): Document {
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
      const other = parameters[name];
      if (other) {
        visit(other, [...path, parameter.name]);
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
  return applyAll(empty, operations).document;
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
 * The project file of a document and its chat, written by the app of the version; a
 * chat without entries or session stays out. Its entries carry the time of the call,
 * or the time given, which a build gives so that the same source makes the same bytes.
 */
export function packProject(
  document: Document,
  app: string,
  chat: ChatLog = EMPTY_CHAT,
  time?: Date,
): Uint8Array {
  const manifest: Manifest = {
    format: "promptline",
    version: FORMAT_VERSION,
    app,
  };
  // The photo of the bed only where the user keeps it with the project.
  const { bed } = document;
  const saved =
    bed?.photo && !bed.kept
      ? { ...document, bed: { ...bed, photo: undefined } }
      : document;
  return zipSync(
    {
      "manifest.json": strToU8(`${JSON.stringify(manifest, null, 2)}\n`),
      "document.json": strToU8(`${JSON.stringify(saved, null, 2)}\n`),
      ...(chat.entries.length > 0 || chat.session
        ? {
            // How many entries went off its start belongs to the chat while it is open.
            "chat.json": strToU8(
              `${JSON.stringify({ ...chat, dropped: undefined })}\n`,
            ),
          }
        : {}),
    },
    time ? { mtime: time } : {},
  );
}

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
 * the chat is no part of the drawing.
 */
export function unpackProjectFile(bytes: Uint8Array): {
  document: Document;
  chat: ChatLog;
} {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    return refuse("it is no zip.");
  }
  const manifest = json(files, "manifest.json") as Partial<Manifest> | null;
  if (manifest?.format !== "promptline") {
    refuse("its manifest names another format.");
  }
  const document = documentFrom(json(files, "document.json"));
  let chat = EMPTY_CHAT;
  try {
    chat = files["chat.json"]
      ? chatLogFrom(JSON.parse(strFromU8(files["chat.json"])))
      : EMPTY_CHAT;
  } catch {
    // A chat that is no JSON is no chat.
  }
  return { document, chat };
}

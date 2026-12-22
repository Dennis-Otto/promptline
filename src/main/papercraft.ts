/**
 * Papercraft as the window and the chat make it: a model, of a shape, a file of STL,
 * OBJ, PLY, 3MF, AMF or GLB, a picture's model of 3D, made here by TripoSR where it has
 * none, a body of SolidCraft or the drawing's own 3D view, unfolded in the work thread,
 * its pieces laid onto the drawing one by one as the canvas shows them, nested onto
 * sheets, and the whole as one step. The same for the window and for the chat.
 */

import {
  type Mesh as CrystalMesh,
  ModelError,
  modelFormatOf,
  readModel,
} from "../shared/crystal/mesh.ts";
import { model3dOf } from "../shared/crystal/model3d.ts";
import { thickOf } from "../shared/document/assembly.ts";
import {
  type Document,
  DocumentError,
  type Id,
} from "../shared/document/model.ts";
import { NEST_GAP, NEST_MARGIN } from "../shared/document/nest.ts";
import { lookOf, type NestProgress } from "../shared/document/nest-job.ts";
import { applyAll, type Operation } from "../shared/document/operations.ts";
import type { NestLook } from "../shared/nest-look.ts";
import {
  MAX_FILE_TRIANGLES,
  modelFormat,
  type ObjMaterial,
  objLibraries,
  readMtl,
  readObj,
  readStl,
  tooMany,
} from "../shared/papercraft/formats.ts";
import {
  convexHull3d,
  hullPoints,
  plateMesh,
} from "../shared/papercraft/hull.ts";
import type {
  Mesh,
  PaperError,
  Triangle,
  Vec3,
} from "../shared/papercraft/mesh.ts";
import type { Unfolding } from "../shared/papercraft/model.ts";
import {
  DEFAULT_SHEETS,
  type FoldLines,
  PAPER_NAMES,
  type PaperMachine,
  type PaperNames,
  type PaperSheet,
  type Print,
  paperEdit,
  paperProblem,
  sheetArtboard,
} from "../shared/papercraft/paper.ts";
import {
  type Shape,
  shapeMesh,
  shapeName,
} from "../shared/papercraft/shapes.ts";
import { decodePng, type Pixels } from "../shared/png.ts";
import type { SolidModel } from "../shared/solid/model.ts";
import type { Nesting } from "./nesting.ts";
import type { Work } from "./work/jobs.ts";

/** Where the model comes from. */
export type PaperSource =
  | { readonly kind: "shape"; readonly shape: Shape }
  | { readonly kind: "file"; readonly file: string }
  | { readonly kind: "solidcraft"; readonly body?: string | undefined }
  | { readonly kind: "design"; readonly part?: string | undefined }
  /** A picture of the drawing by its id: the model of 3D that it holds, or one of its subject made first. */
  | { readonly kind: "picture"; readonly id: Id };

/** What papercraft is asked, from the window or the chat. */
export interface PaperAsk {
  readonly source: PaperSource;
  readonly machine?: PaperMachine | undefined;
  readonly sheet?: PaperSheet | undefined;
  readonly folds?: FoldLines | undefined;
  readonly print?: Print | undefined;
  readonly color?: string | undefined;
  readonly tabs?: boolean | undefined;
  readonly numbers?: boolean | undefined;
  /** The model's longest side in mm. */
  readonly size?: number | undefined;
  /** As large as the sheet takes it. */
  readonly fit?: boolean | undefined;
  /** The most triangles a detailed model keeps. */
  readonly faces?: number | undefined;
  readonly name?: string | undefined;
  /** The names of the objects, the layers and the step, in the language of the window; English unless given. */
  readonly names?: PaperNames | undefined;
}

/** The colour of faces that the model gives none: a light blue. */
export const PAPER_COLOR = "#74c0fc";

/** How long each piece shows alone before the next comes, in ms, so that the user sees them come. */
export const PIECE_PAUSE = 120;

/** How long all the pieces of a paper show so at most, in ms, however many they are. */
export const PIECES_LONGEST = 3000;

/** How long each of so many pieces shows alone, in ms. */
export function piecePause(pieces: number, pause = PIECE_PAUSE): number {
  return Math.min(pause, PIECES_LONGEST / pieces);
}

/** What papercraft takes from the app. */
export interface PaperHost {
  readonly history: { readonly document: Document };
  /** Commits the step of the paper. */
  commit(label: string, operations: Operation[]): void;
  /** The bytes of a file of the model, and of a file beside it by its name, such as its MTL; null for one that isn't there. */
  readonly file?:
    | {
        read(file: string): Uint8Array;
        beside(file: string, name: string): Uint8Array | null;
      }
    | undefined;
  /** The model of a body that SolidCraft has open, by its name; the only one where none is named. */
  readonly solidcraft?:
    | ((body: string | undefined) => Promise<Mesh>)
    | undefined;
  /** The drawing's 3D view, of its parts. */
  readonly model?: (() => SolidModel) | undefined;
  /** The model of 3D of the subject of a picture, made here by TripoSR, as a GLB. */
  readonly image3d?: ((src: string) => Promise<Uint8Array>) | undefined;
  /** The pixels of a picture other than a PNG, such as a JPEG; null where it can't read it. */
  readonly pixels?: ((bytes: Uint8Array) => Pixels | null) | undefined;
  readonly work: Work;
  readonly nesting: Nesting;
  /** Shows the window what comes, until the step; null when it ends. */
  readonly show: (look: NestLook | null) => void;
  /** Whether the window's own sheet asked, which the chat then doesn't show. */
  readonly window?: boolean | undefined;
  /** How long each piece shows alone; PIECE_PAUSE unless given. */
  readonly pause?: number | undefined;
}

/** What papercraft made, as the chat and the window tell it. */
export interface PaperMade {
  readonly groups: Id[];
  readonly name: string;
  readonly machine: PaperMachine;
  readonly sheet: PaperSheet;
  /** How many sheets the paper takes. */
  readonly sheets: number;
  /** The first sheet it lies on, counted from 0: after the sheets that the drawing fills already. */
  readonly plate: number;
  readonly report: Unfolding["report"];
  /** Whether a picture was asked that the paper doesn't print, as the model has none or was simplified. */
  readonly pictureLost: boolean;
  /** Whether the nesting was stopped, which leaves the pieces in a row. */
  readonly stopped: boolean;
  /** What the user should know, such as a model simplified or a picture left out. */
  readonly notes: string[];
}

/**
 * A model of a file of STL or OBJ, with the pictures that an OBJ's materials name, where
 * they are PNGs; null for one of another kind, which the codec of the app may read. The
 * thread of the work runs it (unfoldFile), as a large file takes it a second and more.
 */
export function fileModel(
  file: string,
  bytes: Uint8Array,
  beside: (name: string) => Uint8Array | null,
): { mesh: Mesh; pictures: (Pixels | null)[] } {
  const format = modelFormat(file);
  const other = format === null ? modelFormatOf(file) : null;
  if (other !== null) {
    return {
      mesh: fromCrystal(read(() => readModel(bytes, other))),
      pictures: [],
    };
  }
  if (format === null) {
    throw new DocumentError(
      "Papercraft reads files of STL, OBJ, PLY, 3MF, AMF and GLB.",
    );
  }
  try {
    if (format === "stl") {
      return { mesh: readStl(bytes), pictures: [] };
    }
    const text = new TextDecoder().decode(bytes);
    const materials = new Map<string, ObjMaterial>();
    for (const library of objLibraries(text)) {
      const found = beside(library);
      for (const [name, material] of found
        ? readMtl(new TextDecoder().decode(found))
        : []) {
        materials.set(name, material);
      }
    }
    const mesh = readObj(text, materials);
    const pictures = (mesh.textures ?? []).map((name) => {
      const found = beside(name);
      return found && decodePng(found);
    });
    return { mesh, pictures };
  } catch (error) {
    throw paperFailure(error);
  }
}

/**
 * The libraries of materials that the bytes of an OBJ file name, as objLibraries reads
 * them: only of the lines that hold the word, as all the others take a large file long.
 */
export function librariesOf(bytes: Uint8Array): string[] {
  const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lines: string[] = [];
  let at = text.indexOf("mtllib");
  while (at !== -1) {
    const next = text.indexOf("\n", at);
    const end = next === -1 ? text.length : next;
    lines.push(text.toString("utf8", text.lastIndexOf("\n", at) + 1, end));
    at = text.indexOf("mtllib", end);
  }
  return objLibraries(lines.join("\n"));
}

/**
 * The files beside a model's that reading it takes, by their names: the libraries of
 * materials of an OBJ and, where its pictures are printed, those that they name.
 */
export function besideFiles(
  file: string,
  bytes: Uint8Array,
  beside: (name: string) => Uint8Array | null,
  printed: boolean,
): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  const take = (name: string) => {
    const found = beside(name);
    if (found) {
      files.set(name, found);
    }
    return found;
  };
  for (const library of modelFormat(file) === "obj" ? librariesOf(bytes) : []) {
    const found = take(library);
    for (const { texture } of found && printed
      ? readMtl(new TextDecoder().decode(found)).values()
      : []) {
      if (texture !== undefined) {
        take(texture);
      }
    }
  }
  return files;
}

/** A model that the crystal's readers read, or why not, as words for the agent and for the window. */
function read(reading: () => CrystalMesh): CrystalMesh {
  try {
    return reading();
  } catch (error) {
    if (error instanceof ModelError || error instanceof RangeError) {
      throw new DocumentError(error.message, { key: "papercraft.why.unread" });
    }
    throw error;
  }
}

/** Why papercraft made nothing, as the error of the document that the agent and the window read. */
export function paperFailure(error: unknown): DocumentError {
  const { message, refusal } = error as PaperError;
  return new DocumentError(message, refusal);
}

/**
 * A model as the crystal reads it, of a file or of a picture, as papercraft takes it:
 * its points and its triangles, no more than a file may hold; why not where it has no
 * triangles, as a cloud of points.
 */
export function fromCrystal(mesh: CrystalMesh): Mesh {
  const count = mesh.triangles.length / 3;
  if (count === 0) {
    throw new DocumentError(
      "The model has no triangles to unfold: it is a cloud of points, which makes no paper.",
      { key: "flat.why.cloud" },
    );
  }
  if (count > MAX_FILE_TRIANGLES) {
    throw paperFailure(tooMany(count));
  }
  const positions: Vec3[] = [];
  for (let at = 0; at < mesh.positions.length; at += 3) {
    positions.push([
      mesh.positions[at] as number,
      mesh.positions[at + 1] as number,
      mesh.positions[at + 2] as number,
    ]);
  }
  const triangles: Triangle[] = [];
  for (let at = 0; at < mesh.triangles.length; at += 3) {
    triangles.push({
      corners: [
        mesh.triangles[at] as number,
        mesh.triangles[at + 1] as number,
        mesh.triangles[at + 2] as number,
      ],
    });
  }
  return { positions, triangles };
}

/** A model to unfold: its mesh, or a file with those beside it, which the thread of the work reads. */
type PaperModel =
  | { readonly mesh: Mesh }
  | {
      readonly file: string;
      readonly bytes: Uint8Array;
      readonly beside: ReadonlyMap<string, Uint8Array>;
    };

/**
 * The model of a picture of the drawing: the one that it holds, as add_3d_model made,
 * else one of its subject made here by TripoSR; and what the user should know of it.
 */
async function pictureModel(
  host: PaperHost,
  id: Id,
): Promise<{ model: PaperModel; name: string; note: string | null }> {
  const picture = host.history.document.objects[id];
  if (picture?.kind !== "image") {
    throw new DocumentError(
      `${picture?.name ?? id} is no picture; give a picture, or its model of 3D, to unfold.`,
    );
  }
  if (picture.model) {
    const held = model3dOf(picture.model);
    if (!held.mesh) {
      throw new DocumentError(
        `The model of ${picture.name} is joined of several, which papercraft doesn't unfold as one: unfold each of its models alone, or the file it came from.`,
      );
    }
    return {
      model: { mesh: fromCrystal(held.mesh) },
      name: picture.name,
      note: null,
    };
  }
  if (!host.image3d) {
    throw new DocumentError(
      "This client makes no models of pictures: only the chat of Promptline does.",
    );
  }
  const glb = await host.image3d(picture.original ?? picture.src);
  return {
    model: { file: "model.glb", bytes: glb, beside: new Map() },
    name: picture.name,
    note: `TripoSR made the model of ${picture.name} here first, from its subject.`,
  };
}

/** A model of the drawing's 3D view: the hull round all its parts, or one part as a plate. */
export function designModel(model: SolidModel, part?: string): Mesh {
  if (part !== undefined) {
    const found = model.parts.find(
      (each) => each.id === part || each.name === part,
    );
    if (!found) {
      throw new DocumentError(
        `The 3D view has no part ${part}: ${model.parts.map((each) => each.name).join(", ") || "none"}.`,
        { key: "papercraft.why.noPart", values: { name: part } },
      );
    }
    return plateMesh(
      found.outline,
      thickOf(found, model.thickness),
      found.frame,
    );
  }
  if (!model.assembled || model.parts.length === 0) {
    throw new DocumentError(
      "The parts of the drawing aren't put together in 3D: place_parts puts them together first, or name one part.",
      { key: "papercraft.why.apart" },
    );
  }
  const points = model.parts.flatMap((each) =>
    [0, thickOf(each, model.thickness)].flatMap((depth) =>
      hullPoints(each.outline).map(
        ([x, y]) =>
          [0, 1, 2].map(
            (axis) =>
              (each.frame.origin[axis] as number) +
              (each.frame.x[axis] as number) * x +
              (each.frame.down[axis] as number) * y -
              (each.frame.normal[axis] as number) * depth,
          ) as unknown as Vec3,
      ),
    ),
  );
  try {
    return convexHull3d(points);
  } catch (error) {
    throw paperFailure(error);
  }
}

/** The name of a group that the drawing doesn't have yet: the name, else with a number after it. */
export function freeTitle(document: Document, name: string): string {
  const taken = new Set(
    Object.values(document.groups ?? {}).map((group) => group.name),
  );
  // The pieces of a paper are named after it: Ball piece 1.
  const used = (title: string) =>
    [...taken].some((each) => each === title || each.startsWith(`${title} `));
  let title = name;
  for (let number = 2; used(title); number += 1) {
    title = `${name} ${number}`;
  }
  return title;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Makes the paper of a model: unfolds it in the work thread, lays its pieces onto the
 * drawing one by one, as the window shows them, on the sheet of the machine, nests them
 * onto as many sheets as they take, and commits all as one step. A DocumentError where
 * the ask makes none, or where the drawing has no plates left for all the pieces; null
 * where the drawing changed meanwhile, as the step would then undo what the user did.
 */
export async function makePaper(
  host: PaperHost,
  ask: PaperAsk,
): Promise<PaperMade | null> {
  const machine = ask.machine ?? "c1";
  const sheet = ask.sheet ?? DEFAULT_SHEETS[machine];
  const options = {
    machine,
    sheet,
    folds: ask.folds ?? "score",
    print: ask.print ?? "none",
    color: ask.color ?? PAPER_COLOR,
  } as const;
  const problem = paperProblem(options);
  if (problem) {
    throw new DocumentError(problem);
  }
  const notes: string[] = [];
  const source = ask.source;
  let model: PaperModel;
  let pictures: (Pixels | null)[] = [];
  let name: string;
  if (source.kind === "shape") {
    try {
      model = { mesh: shapeMesh(source.shape) };
    } catch (error) {
      throw paperFailure(error);
    }
    name = shapeName(source.shape.kind);
  } else if (source.kind === "file") {
    const files = host.file;
    if (!files) {
      throw new DocumentError("This client reads no files.");
    }
    const bytes = files.read(source.file);
    model = {
      file: source.file,
      bytes,
      beside: besideFiles(
        source.file,
        bytes,
        (other) => files.beside(source.file, other),
        options.print === "picture",
      ),
    };
    name = (source.file.split(/[\\/]/).pop() as string).replace(/\.[^.]*$/, "");
  } else if (source.kind === "picture") {
    const held = await pictureModel(host, source.id);
    model = held.model;
    name = held.name;
    if (held.note) {
      notes.push(held.note);
    }
  } else if (source.kind === "solidcraft") {
    if (!host.solidcraft) {
      throw new DocumentError("This client has no SolidCraft.");
    }
    model = { mesh: await host.solidcraft(source.body) };
    name = source.body ?? "SolidCraft";
  } else {
    if (!host.model) {
      throw new DocumentError("This client has no 3D view.");
    }
    model = { mesh: designModel(host.model(), source.part) };
    name = source.part ?? "Model";
  }
  const start = host.history.document;
  const artboard = sheetArtboard(machine, sheet);
  const room = {
    width: artboard.width - 2 * NEST_MARGIN,
    height: artboard.height - 2 * NEST_MARGIN,
  };
  let made: Unfolding;
  try {
    const asked = {
      faces: ask.faces,
      size: ask.size,
      fit: ask.fit,
      room,
      tabs: ask.tabs ?? true,
      numbers: ask.numbers ?? true,
    };
    if ("mesh" in model) {
      made = await host.work.run("unfold", { mesh: model.mesh, ...asked });
    } else {
      const { beside } = model;
      const read = await host.work.run("unfoldFile", { ...model, ...asked });
      made = read;
      // A picture other than a PNG, such as a JPEG, by the codec of the app.
      pictures = read.pictures.map((picture, at) => {
        const found = beside.get(read.textures[at] as string);
        return picture ?? (found ? (host.pixels?.(found) ?? null) : null);
      });
    }
  } catch (error) {
    throw paperFailure(error);
  }
  if (made.report.simplified !== null) {
    notes.push(
      `The model was simplified from ${made.report.triangles} to ${made.report.simplified} triangles.`,
    );
  }
  const pictureLost =
    options.print === "picture" &&
    (made.report.simplified !== null || !pictures.some(Boolean));
  if (pictureLost) {
    notes.push(
      "The model keeps no picture that Promptline reads: its faces are printed in colours.",
    );
  }
  if (made.report.open > 0) {
    notes.push(
      `The model is open: ${made.report.open} edges border no other face and get no tab.`,
    );
  }
  if (made.report.crowded > 0) {
    notes.push(
      `${made.report.crowded} tabs found no room of their own and touch another part: cut them shorter by hand.`,
    );
  }
  const title = freeTitle(start, ask.name ?? name);
  const names = ask.names ?? PAPER_NAMES;
  // The sheet first, so that the pieces lie on it and the nesting lays them onto it.
  const sized: Operation[] =
    start.artboard.width === artboard.width &&
    start.artboard.height === artboard.height &&
    start.artboard.machine === artboard.machine
      ? []
      : [
          {
            type: "set-artboard",
            artboard: { ...start.artboard, ...artboard },
          },
        ];
  const onSheet = applyAll(start, sized).document;
  const laid: Document[] = [];
  const paper = paperEdit(
    onSheet,
    made.solid,
    made.net,
    {
      ...options,
      title,
      at: [NEST_MARGIN, NEST_MARGIN],
      room,
      pictures: made.report.simplified === null ? pictures : [],
      names,
    },
    (_, drawing) => laid.push(drawing),
  );
  const window = host.window ? { window: true } : {};
  try {
    for (const [index, drawing] of laid.entries()) {
      if (host.history.document !== start) {
        return null;
      }
      host.show({
        kind: "unfolding",
        document: drawing,
        laid: index + 1,
        of: laid.length,
        ...window,
      });
      await wait(piecePause(laid.length, host.pause));
    }
    const pieces = laid[laid.length - 1] as Document;
    const nested = await host.nesting.run(
      {
        document: pieces,
        parts: paper.parts,
        gap: NEST_GAP,
        margin: NEST_MARGIN,
        // Each piece lies turned as it fits the sheet best already: half turns only,
        // which nest a piece in a second rather than in ten.
        turn: false,
        // A model of one piece stays one: its lines and its print move together.
        apart: false,
      },
      (told) => {
        const look = lookOf(pieces, told as NestProgress);
        host.show({ ...look, ...window });
      },
    );
    if (host.history.document !== start) {
      return null;
    }
    const result = nested.kind === "done" ? nested.result : null;
    if (nested.kind === "cancelled") {
      notes.push("The nesting was stopped: the pieces lie in a row.");
    }
    // The drawing has all the plates that it takes, or variants, which lie after its
    // own: a piece without a sheet would lie across the others, and be cut there.
    if (result && result.left > 0) {
      throw new DocumentError(
        `The paper takes more sheets than this drawing has room for: ${result.left} of its ${paper.parts.length} pieces found none. Make the model smaller, or make the paper in a new drawing.`,
        { key: "papercraft.why.sheets", values: { count: result.left } },
      );
    }
    // The sheets of the paper alone, which may come after those the drawing fills.
    const plates = [
      ...new Set(result?.placed.map((placed) => placed.plate)),
    ].sort((a, b) => a - b);
    const plate = plates[0] ?? 0;
    if (plate > 0) {
      notes.push(
        `The paper lies from sheet ${plate + 1} on, after the sheets that the drawing fills; the window shows it.`,
      );
    }
    const operations = [
      ...sized,
      ...paper.operations,
      ...(result ? result.operations : []),
    ];
    host.commit(names.step.replace("{name}", title), operations);
    return {
      groups: paper.groups,
      name: title,
      machine,
      sheet,
      sheets: Math.max(1, plates.length),
      plate,
      report: made.report,
      pictureLost,
      stopped: nested.kind === "cancelled",
      notes,
    };
  } finally {
    host.show(null);
  }
}

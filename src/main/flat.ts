/**
 * A model of 3D taken apart into flat parts for the laser, as the window and the chat do
 * it: a file, the model that a picture of the drawing holds, or a body of SolidCraft, cut
 * up in the thread of the work, its parts nested onto plates for the sheets that they are
 * cut from, put together again in the 3D view, and all of it one step.
 */
import { type Mesh, modelFormatOf } from "../shared/crystal/mesh.ts";
import { type SolidNode, solidProblem } from "../shared/crystal/solid.ts";
import { withoutPixels } from "../shared/document/dxf.ts";
import {
  type Document,
  DocumentError,
  type Id,
  plateNameOf,
  platesOf,
} from "../shared/document/model.ts";
import { NEST_GAP, NEST_MARGIN } from "../shared/document/nest.ts";
import { lookOf, type NestProgress } from "../shared/document/nest-job.ts";
import { applyAll, type Operation } from "../shared/document/operations.ts";
import { plateObjects } from "../shared/document/plate-objects.ts";
import { namePlateEdit, type PlatesEdit } from "../shared/document/plates.ts";
import { emptiedGroups } from "../shared/document/refs.ts";
import { type DescribedBoard, meshOfBoards } from "../shared/flat/boards.ts";
import {
  KIT_NAMES,
  type KitNames,
  kitAssembly,
  kitEdit,
  mainSheet,
  roomFor,
  sameSheet,
  sheetsOf,
} from "../shared/flat/edit.ts";
import {
  DEFAULT_SHEET,
  type Kit,
  type KitBody,
  type KitWay,
  type Up,
} from "../shared/flat/kit.ts";
import { type KitNote, note, noteText } from "../shared/flat/notes.ts";
import type { NestLook } from "../shared/nest-look.ts";
import type { Mesh as PaperMesh } from "../shared/papercraft/mesh.ts";
import type { Nesting } from "./nesting.ts";
import type { KitModel, Work } from "./work/jobs.ts";

/** The least and the most of each number that is asked, in mm. */
export const FLAT_LIMITS = {
  sheet: [0.1, 50],
  size: [5, 5000],
  pins: [0.5, 20],
} as const;

/** Where the model comes from. */
export type FlatSource =
  | { readonly kind: "file"; readonly file: string }
  /** A picture of the drawing that holds a model, by its id. */
  | { readonly kind: "picture"; readonly id: Id }
  | { readonly kind: "solidcraft"; readonly body?: string | undefined }
  /** A body that the chat describes as shapes, such as an animal, for layers. */
  | { readonly kind: "solid"; readonly solid: SolidNode }
  /** Boards that the chat describes, which make_board_kit makes a piece of. */
  | { readonly kind: "boards"; readonly boards: readonly DescribedBoard[] };

/** What the window or the chat asks. */
export interface FlatAsk {
  readonly source: FlatSource;
  readonly up?: Up | undefined;
  readonly size?: number | undefined;
  /** The thickness of the sheet, in mm; that of the drawing's material, else of the model's boards, unless given. */
  readonly sheet?: number | undefined;
  readonly scale?: boolean | undefined;
  /** Whether the boards stay as thick as the model has them where the sheet is another. */
  readonly keep?: boolean | undefined;
  /** Whether boards that take the same place get fingers, tabs and slots; yes unless given. */
  readonly fingers?: boolean | undefined;
  readonly way?: KitWay | undefined;
  readonly across?: Up | undefined;
  readonly pins?: number | undefined;
  /** Whether each part takes its letter where the assembled piece hides it; for a model in layers unless given. */
  readonly letters?: boolean | undefined;
  readonly name?: string | undefined;
  readonly names?: KitNames | undefined;
  /** The objects of an earlier kit that go in the same step, as the new one takes their place. */
  readonly replaces?: readonly Id[] | undefined;
}

/** What taking a model apart takes from the app. */
export interface FlatHost {
  readonly history: { readonly document: Document };
  /** Commits the step. */
  commit(label: string, operations: Operation[]): void;
  /** The bytes of a file of the model. */
  readonly read?: ((file: string) => Uint8Array) | undefined;
  /** The model of a body that SolidCraft has open, by its name; the only one where none is named. */
  readonly solidcraft?:
    | ((body: string | undefined) => Promise<PaperMesh>)
    | undefined;
  /** The thickness of the drawing's material, in mm; null where nothing says it. */
  readonly thickness: () => number | null;
  readonly work: Work;
  readonly nesting: Nesting;
  /** Shows the window what comes, until the step; null when it ends. */
  readonly show: (look: NestLook | null) => void;
  /** Whether the window's own sheet asked, which the chat then doesn't show. */
  readonly window?: boolean | undefined;
}

/** What came of a model, as the chat and the window tell it. */
export interface FlatMade {
  readonly name: string;
  /** The outline of each part, in the order of the bodies. */
  readonly parts: readonly {
    readonly id: Id;
    readonly name: string;
    readonly width: number;
    readonly height: number;
    readonly thickness: number;
  }[];
  readonly bodies: readonly KitBody[];
  readonly size: readonly [number, number, number];
  readonly scale: number;
  /** The thickness of the sheet that most of it is cut from, in mm. */
  readonly sheet: number;
  /** Each plate that it takes, counted from 0, with the thickness of its sheet. */
  readonly plates: readonly { readonly at: number; readonly sheet: number }[];
  /** How many parts stand together in the 3D view. */
  readonly placed: number;
  /** How many parts took a letter. */
  readonly letters: number;
  readonly stopped: boolean;
  /** What the user should know. */
  readonly notes: readonly KitNote[];
}

/** A mesh of SolidCraft as the readers of files give one. */
function plainMesh(mesh: PaperMesh): Mesh {
  return {
    positions: Float32Array.from(mesh.positions.flat()),
    triangles: Uint32Array.from(
      mesh.triangles.flatMap(({ corners }) => [...corners]),
    ),
  };
}

/** The first plate after all those that hold something, counted from 0. */
function firstEmptyPlate(document: Document): number {
  let at = platesOf(document);
  while (at > 0 && plateObjects(document, at - 1).length === 0) {
    at -= 1;
  }
  return at;
}

/** The model of a source, its name, and the axis that points up in it. */
async function modelFrom(
  host: FlatHost,
  source: FlatSource,
  sheet: number | null,
): Promise<{ model: KitModel; name: string; up: Up }> {
  if (source.kind === "boards") {
    return {
      model: { mesh: meshOfBoards(source.boards, sheet ?? DEFAULT_SHEET) },
      name: "Boards",
      up: "z",
    };
  }
  if (source.kind === "solidcraft") {
    if (!host.solidcraft) {
      throw new DocumentError("This client has no SolidCraft.");
    }
    return {
      model: { mesh: plainMesh(await host.solidcraft(source.body)) },
      name: source.body ?? "SolidCraft",
      up: "z",
    };
  }
  if (source.kind === "picture") {
    const picture = host.history.document.objects[source.id];
    if (picture?.kind !== "image" || !picture.model) {
      throw new DocumentError(
        `${picture?.name ?? source.id} holds no model of 3D to take apart: give its file, or an object that add_3d_model made.`,
      );
    }
    // A model on the drawing looks out of it, as a GLB does, its y up.
    return { model: { held: picture.model }, name: picture.name, up: "y" };
  }
  if (source.kind === "solid") {
    const problem = solidProblem(source.solid);
    if (problem) {
      throw new DocumentError(`The solid is wrong: ${problem}.`);
    }
    return { model: { held: { solid: source.solid } }, name: "Solid", up: "y" };
  }
  const format = modelFormatOf(source.file);
  if (!host.read || format === null) {
    throw new DocumentError(
      host.read
        ? "Promptline takes models apart of STL, 3MF, OBJ, AMF, PLY and GLB; a STEP is exported as one of them first."
        : "This client reads no files.",
    );
  }
  return {
    model: { bytes: host.read(source.file), format },
    name: (source.file.split(/[\\/]/).pop() as string).replace(/\.[^.]*$/, ""),
    up: format === "glb" ? "y" : "z",
  };
}

/** Whether an entry of an assembly stays, by its key and what it holds. */
type Stays<T> = (key: string, value: T) => boolean;

/** The operations that take objects away, with the groups that then hold nothing, and where they lay and moved in 3D. */
function removalOf(document: Document, ids: readonly Id[]): Operation[] {
  if (ids.length === 0) {
    return [];
  }
  const gone = new Set(ids);
  const { assembly } = document;
  const kept = <T>(each: Readonly<Record<string, T>>, stays: Stays<T>) =>
    Object.fromEntries(
      Object.entries(each).filter(([key, value]) => stays(key, value)),
    );
  const stays = (id: string) => !gone.has(id);
  return [
    ...ids.map((id): Operation => ({ type: "remove-object", id })),
    ...emptiedGroups(document, ids).map(
      (id): Operation => ({ type: "remove-group", id }),
    ),
    ...(assembly
      ? [
          {
            type: "set-assembly" as const,
            assembly: {
              ...assembly,
              parts: kept(assembly.parts, stays),
              ...(assembly.left ? { left: kept(assembly.left, stays) } : {}),
              ...(assembly.joints
                ? {
                    joints: kept(
                      assembly.joints,
                      (_, { part, base }) =>
                        stays(part) && (base === null || stays(base)),
                    ),
                  }
                : {}),
            },
          },
        ]
      : []),
  ];
}

/** Why nothing was made of a model, for the window in its language; its message says so in English. */
export class FlatRefused extends DocumentError {
  readonly why: KitNote;

  constructor(why: KitNote) {
    super(noteText(note("flat.failed", { why: noteText(why) })));
    this.why = why;
  }
}

/**
 * Takes a model apart into flat parts, lays them onto plates and puts them together in
 * the 3D view, as one step. A DocumentError where the ask makes none; null where the
 * drawing changed meanwhile, as the step would then undo what the user did.
 */
export async function makeFlat(
  host: FlatHost,
  ask: FlatAsk,
): Promise<FlatMade | null> {
  const known = host.thickness();
  const { model, name, up } = await modelFrom(
    host,
    ask.source,
    ask.sheet ?? known,
  );
  const title = (ask.name ?? name).slice(0, 60);
  const names = ask.names ?? KIT_NAMES;
  const start = host.history.document;
  // What the new kit takes the place of goes first, so that its room on the plates is free.
  const gone = removalOf(start, ask.replaces ?? []);
  const base = applyAll(start, gone).document;
  let read: Kit | { readonly refused: KitNote };
  try {
    read = await host.work.run("kit", {
      model,
      options: {
        up: ask.up ?? up,
        size: ask.size,
        sheet: ask.sheet ?? known ?? undefined,
        scale: ask.scale,
        keep: ask.keep,
        fingers: ask.fingers,
        way: ask.way,
        across: ask.across,
        pins: ask.pins,
        name: title,
        layer: names.layer,
      },
    });
  } catch (error) {
    throw new DocumentError((error as Error).message);
  }
  if ("refused" in read) {
    throw new FlatRefused(read.refused);
  }
  const kit = read;
  if (kit.parts.length === 0) {
    throw new FlatRefused(note("flat.why.none"));
  }
  const { width, height } = base.artboard;
  const { factor, part } = roomFor(
    kit,
    width - 2 * NEST_MARGIN,
    height - 2 * NEST_MARGIN,
  );
  if (part && factor < 1) {
    const longest = Math.max(...kit.size);
    throw new FlatRefused(
      note("flat.why.large", {
        name: part.name,
        width: part.width,
        height: part.height,
        across: width,
        down: height,
        size: Math.floor(longest * factor),
        now: longest,
      }),
    );
  }
  const notes = [...kit.notes];
  const main = mainSheet(kit);
  const drawn = kitEdit(base, kit, names);
  const operations = [...gone, ...drawn.operations];
  let document = applyAll(base, drawn.operations).document;
  const run = (more: readonly Operation[]) => {
    operations.push(...more);
    document = applyAll(document, more).document;
  };
  const window = host.window ? { window: true } : {};
  const plates: { at: number; sheet: number }[] = [];
  // Beside what the drawing has where that is of the same sheet, else on plates after it.
  const there = known ?? base.assembly?.thickness ?? null;
  let from =
    there !== null && sameSheet(there, main) ? 0 : firstEmptyPlate(base);
  let stopped = false;
  try {
    // The parts of each sheet on plates of their own, that of most of the model first.
    for (const sheet of sheetsOf(kit, main)) {
      const thickness = kit.parts[sheet[0] as number]?.thickness as number;
      const before = document;
      const nested = await host.nesting.run(
        {
          document: before,
          parts: sheet.map((at) => drawn.parts[at] as readonly Id[]),
          gap: NEST_GAP,
          margin: NEST_MARGIN,
          apart: false,
          from,
        },
        (told) => {
          host.show({ ...lookOf(before, told as NestProgress), ...window });
        },
      );
      if (host.history.document !== start) {
        return null;
      }
      if (nested.kind === "cancelled" || !nested.result) {
        stopped = true;
        break;
      }
      const { result } = nested;
      if (result.left > 0) {
        throw new FlatRefused(
          note("flat.why.plates", {
            count: result.left,
            all: kit.parts.length,
          }),
        );
      }
      run(result.operations);
      for (const at of new Set(result.placed.map(({ plate }) => plate))) {
        plates.push({ at, sheet: thickness });
        from = Math.max(from, at + 1);
      }
    }
    if (stopped) {
      notes.push(note("flat.note.stopped"));
    }
    plates.sort((a, b) => a.at - b.at);
    // A plate of another sheet says so by its name, unless it has one.
    for (const { at, sheet } of plates) {
      if (!sameSheet(sheet, main) && !plateNameOf(document, at)) {
        const name = `${Math.round(sheet * 100) / 100} mm`;
        const named = namePlateEdit(document, at, name) as PlatesEdit;
        run(named.operations);
      }
    }
    const assembly = kitAssembly(document, kit, drawn.outlines, main, names);
    run([{ type: "set-assembly", assembly }]);
    // The 3D view takes one thickness for all of its parts.
    const shown = known ?? (assembly.thickness as number);
    if (!sameSheet(shown, main)) {
      notes.push(note("flat.note.view", { shown, sheet: main }));
    }
    let letters = 0;
    if (ask.letters ?? kit.bodies.some(({ kind }) => kind === "layers")) {
      const placed = drawn.outlines.filter((id) => assembly.parts[id]);
      const edit = await host.work.run("letters", {
        document: withoutPixels(document),
        thickness: shown,
        request: { parts: placed },
      });
      letters = edit.places.filter(({ spot }) => spot).length;
      run(edit.operations);
      if (letters < placed.length) {
        notes.push(
          note("flat.note.letters", { count: placed.length - letters }),
        );
      }
    }
    if (host.history.document !== start) {
      return null;
    }
    host.commit(names.step.replace("{name}", title), operations);
    return {
      name: title,
      parts: kit.parts.map((each, at) => ({
        id: drawn.outlines[at] as Id,
        name: each.name,
        width: each.width,
        height: each.height,
        thickness: each.thickness,
      })),
      bodies: kit.bodies,
      size: kit.size,
      scale: kit.scale,
      sheet: main,
      plates,
      placed: drawn.outlines.filter((id) => assembly.parts[id]).length,
      letters,
      stopped,
      notes,
    };
  } finally {
    host.show(null);
  }
}

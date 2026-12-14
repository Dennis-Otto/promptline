/**
 * Builds a design in SolidCraft, part by part, as the user watches: a new design of its
 * own in a tab of SolidCraft's window, each part that the assembly places where it lies
 * (or, while it places none, every part flat as on its plates), each with what is marked
 * on its faces. Then it saves the design, reads back what SolidCraft made and checks it
 * against the plates, as decision 0000 says, and gives the view of the whole from the
 * front corner as a picture for the chat. A part that SolidCraft refuses stays out and is
 * named, and the others are still built.
 */
import path from "node:path";
import { worldBox } from "../../shared/document/assembly.ts";
import { type Document, DocumentError } from "../../shared/document/model.ts";
import { apartMoves } from "../../shared/solid/apart.ts";
import {
  buildParts,
  type PartBuild,
  partDecals,
  partSteps,
} from "../../shared/solid/build.ts";
import {
  type BuildProblem,
  centreMoves,
  checkBuild,
  designCanvases,
  type MeasuredBody,
  type Overlap,
  type PlannedPart,
} from "../../shared/solid/check.ts";
import {
  buildGlues,
  buildJoints,
  glueStep,
  groundSteps,
  jointStep,
  jointStop,
  type Swept,
  sweepSteps,
} from "../../shared/solid/joints.ts";
import {
  materialThickness,
  partSvg,
  solidParts,
} from "../../shared/solid/parts.ts";
import { type Look, type Pose, viewFrames } from "../../shared/solid/views.ts";
import { type ReadBack, readBack } from "./back.ts";
import type { Solidcraft } from "./link.ts";
import {
  type CapturedView,
  captureView,
  madeView,
  takeView,
  type ViewCodec,
  type ViewMemo,
  type ViewPart,
  viewMemo,
} from "./views.ts";

/** What a build takes besides the design. */
export interface BuildOptions {
  /** The name of the design in SolidCraft, that of the project. */
  readonly name: string;
  /** Where the design is saved, beside the project; null where the project has no file yet. */
  readonly file: string | null;
  /** The folder where the outlines, the pictures and a design without a project go. */
  readonly folder: string;
  /** The user's materials, whose thickness the material of the drawing takes. */
  readonly library: readonly {
    readonly id: string;
    readonly thickness: number;
  }[];
  /** Writes a file. */
  write(file: string, data: string | Uint8Array): void;
  /** Reads a file. */
  read(file: string): Uint8Array;
  /** Electron's codec of pictures, which cuts the model out of SolidCraft's window; none in the tests. */
  readonly codec?: ViewCodec | undefined;
  /** Told after each part, as the window shows it. */
  readonly progress?:
    | ((done: number, total: number, part: string) => void)
    | undefined;
}

/** What a build made. */
export interface BuildResult {
  /** How many parts SolidCraft built. */
  readonly parts: number;
  /** The thickness of the material, in mm. */
  readonly thickness: number;
  /** Whether the parts lie as the assembly places them, or flat as on their plates. */
  readonly assembled: boolean;
  /** Where the design was saved: beside the project, or in the folder of the builds. */
  readonly file: string;
  /** The parts that SolidCraft refused, each with its words. */
  readonly refused: readonly { readonly part: string; readonly why: string }[];
  /** Where the model differs from the plates; none where all is as they say. */
  readonly problems: readonly BuildProblem[];
  /** A picture of the model, as JPEG; null where SolidCraft gave none. */
  readonly picture: Uint8Array | null;
  /** The parts as the views show them, in the order of the assembly. */
  readonly views: readonly ViewPart[];
  /** The joints that SolidCraft made, by their names. */
  readonly joints: readonly string[];
}

/** The thickness that a build takes: the assembly's, else that of the material; null for none. */
export function buildThickness(
  document: Document,
  library: BuildOptions["library"],
): number | null {
  return document.assembly?.thickness ?? materialThickness(document, library);
}

/** A name as a file takes it, without the characters that Windows refuses. */
function fileName(name: string): string {
  const kept = [...name]
    .map((character) =>
      character < " " || '<>:"/\\|?*'.includes(character) ? "_" : character,
    )
    .join("")
    .trim();
  return kept || "Design";
}

/** The bytes of a data URL. */
function bytesOf(src: string): Uint8Array {
  return new Uint8Array(Buffer.from(src.slice(src.indexOf(",") + 1), "base64"));
}

/** The same file, whichever way its slashes and letters go. */
function sameFile(a: unknown, b: string): boolean {
  const plain = (file: string) => path.resolve(file).toLowerCase();
  return typeof a === "string" && plain(a) === plain(b);
}

/**
 * Closes SolidCraft's tab of an earlier build of the design, so that each build has one
 * tab; a tab that the user changed and didn't save stays.
 */
async function closeEarlier(
  link: Pick<Solidcraft, "command">,
  file: string,
): Promise<void> {
  const listed = await link.command("document.list").catch(() => null);
  const documents = ((listed?.data as { documents?: unknown[] } | null)
    ?.documents ?? []) as {
    document_id?: string;
    path?: unknown;
    dirty?: boolean;
  }[];
  for (const document of documents) {
    if (
      sameFile(document.path, file) &&
      !document.dirty &&
      document.document_id
    ) {
      await link
        .command("document.activate", { document_id: document.document_id })
        .then(() =>
          link.command("document.close", { document_id: document.document_id }),
        )
        .catch(() => undefined);
    }
  }
}

/** The view of a build: the model from the front corner, as it stands. */
const STILL = {
  look: "front-right",
  pose: {},
  moves: [],
  orbit: false,
  apart: false,
  steps: false,
  seconds: null,
  upTo: null,
  focus: [],
  pictures: true,
} as const;

/** Builds the parts of a design in SolidCraft and checks them against the plates. */
export async function buildInSolidcraft(
  link: Pick<Solidcraft, "call" | "command">,
  document: Document,
  options: BuildOptions,
): Promise<BuildResult> {
  const thickness = buildThickness(document, options.library);
  if (thickness === null) {
    throw new DocumentError(
      "The thickness of the material isn't known: choose the material of the drawing, or give the thickness to place_parts.",
    );
  }
  const parts = solidParts(document);
  const chosen = buildParts(parts, document.assembly, thickness);
  if (chosen.length === 0) {
    throw new DocumentError(
      "Nothing is cut out: a part to build is a closed outline on a shown layer that cuts.",
    );
  }
  const design =
    options.file ?? path.join(options.folder, `${fileName(options.name)}.sc`);
  await closeEarlier(link, design);
  await link.command("file.new", { name: options.name, new_tab: true });
  const refused: { part: string; why: string }[] = [];
  const planned: PlannedPart[] = [];
  for (const [at, each] of chosen.entries()) {
    const outline = path.join(options.folder, `part-${at + 1}.svg`);
    options.write(outline, partSvg(each.part));
    const decals = partDecals(document, each, thickness);
    planned.push({ ...each, decals });
    const files = decals.flatMap((decal, index) => {
      const { source } = decal;
      if (source.kind === "picture" && source.type === null) {
        return [];
      }
      const file = path.join(
        options.folder,
        `part-${at + 1}-${index + 1}.${source.kind === "svg" ? "svg" : source.type === "jpeg" ? "jpg" : "png"}`,
      );
      options.write(
        file,
        source.kind === "svg" ? source.svg : bytesOf(source.src),
      );
      return [{ ...decal, file }];
    });
    const build: PartBuild = { ...each, outline, decals: files };
    try {
      await link.call("batch", {
        commands: partSteps(build, thickness),
        verbose: false,
      });
    } catch (error) {
      refused.push({ part: each.name, why: (error as Error).message });
    }
    options.progress?.(at + 1, chosen.length, each.name);
  }
  // Read back what SolidCraft made: each picture's middle goes where the plate has it,
  // then the bodies and the pictures are checked against the plates.
  await link.command("file.save", { path: design });
  let canvases = designCanvases(options.read(design));
  const moves = centreMoves(planned, canvases);
  if (moves.length > 0) {
    await link.call("batch", { commands: moves, verbose: false });
    await link.command("file.save", { path: design });
    canvases = designCanvases(options.read(design));
  }
  // The joints: the parts that stay grounded, each part glued on another held to it,
  // and each joint holding its part as built.
  const assembled = Object.keys(document.assembly?.parts ?? {}).length > 0;
  const glued = assembled
    ? buildGlues(chosen)
    : { built: [], left: [] as { name: string }[] };
  const { built: joints, left } = assembled
    ? buildJoints(document.assembly?.joints ?? {}, chosen, glued.built)
    : { built: [], left: [] };
  const jointProblems: BuildProblem[] = [...glued.left, ...left].map(
    ({ name }) => ({ kind: "joint-left", joint: name }),
  );
  const made: typeof joints = [];
  if (joints.length > 0 || glued.built.length > 0) {
    await link.call("batch", {
      commands: groundSteps(chosen, joints, glued.built),
      verbose: false,
    });
    for (const glue of glued.built) {
      const step = glueStep(glue);
      await link.command(step.command, step.params).catch((error: Error) => {
        jointProblems.push({
          kind: "joint-failed",
          joint: glue.name,
          why: error.message,
        });
      });
    }
    for (const joint of joints) {
      const step = jointStep(joint);
      try {
        await link.command(step.command, step.params);
        made.push(joint);
      } catch (error) {
        jointProblems.push({
          kind: "joint-failed",
          joint: joint.name,
          why: (error as Error).message,
        });
      }
    }
    await link.command("file.save", { path: design });
  }
  const measured = await link.command("inspect.measure");
  const crossed = await link
    .command("inspect.interference", { budget_s: 60 })
    .catch(() => null);
  const problems = checkBuild(document, parts, planned, thickness, assembled, {
    bodies: (measured.data as { bodies?: MeasuredBody[] } | null)?.bodies ?? [],
    canvases,
    overlaps:
      (crossed?.data as { interferences?: Overlap[] } | null)?.interferences ??
      [],
  });
  // The mechanism: how far each joint moves each way before its part runs into another.
  const names = planned.map((each) => each.name);
  for (const joint of made) {
    for (const { side, step } of sweepSteps(joint, names)) {
      const swept = await link
        .command(step.command, step.params)
        .catch(() => null);
      // A sweep that failed or said nothing checked nothing of the joint.
      const data = (swept?.data ?? null) as Swept | null;
      const stop = data
        ? jointStop(joint, side, data)
        : { side, reached: 0, by: null };
      if (stop) {
        jointProblems.push(
          stop.by === null
            ? {
                kind: "joint-unchecked",
                joint: joint.name,
                reached: stop.reached,
              }
            : {
                kind: "joint-blocked",
                joint: joint.name,
                reached: stop.reached,
                wanted: joint.joint[side],
                by: stop.by,
              },
        );
      }
    }
  }
  const order = Object.keys(document.assembly?.parts ?? {});
  // The way that each part that SolidCraft built comes off, for the view apart.
  const lost = new Set(refused.map((each) => each.part));
  const ways = apartMoves(
    new Map(
      planned
        .filter((each) => !lost.has(each.name))
        .map((each) => [
          each.name,
          worldBox(each.placement, each.part.box, thickness),
        ]),
    ),
  );
  const views = [...planned]
    .sort((a, b) => order.indexOf(a.part.id) - order.indexOf(b.part.id))
    .map((each) => {
      const apart = ways.get(each.name);
      return {
        body: each.name,
        canvases: each.decals.map((decal) => decal.name),
        ...(apart ? { apart } : {}),
      };
    });
  const picture = options.codec
    ? await captureView(link, options.codec, STILL, views)
        .then((view) => view.still)
        .catch(() => null)
    : null;
  if (options.codec) {
    // The picture moved the camera and hid parts, which marks the design changed though
    // it is as built: saved again, the next build closes its tab as one the user didn't change.
    await link.command("file.save", { path: design });
  }
  return {
    parts: chosen.length - refused.length,
    thickness,
    assembled,
    file: design,
    refused,
    problems: [...problems, ...jointProblems],
    picture,
    views,
    joints: made.map((joint) => joint.name),
  };
}

/** Where a joint stands in a view: degrees or mm, or as far as it goes either way. */
export type JointAt = number | "min" | "max";

/** A view of the model as the chat asks it, its joints by their names. */
export interface ViewAsk {
  /** From where the camera looks; null where it aims at the parts of focus. */
  readonly look: Look | null;
  readonly pose: Readonly<Record<string, JointAt>>;
  readonly moves: readonly Readonly<Record<string, JointAt>>[];
  readonly orbit: boolean;
  readonly apart: boolean;
  readonly steps: boolean;
  /** How long each move, the turn or each part of the guide takes, in seconds; null as usual. */
  readonly seconds: number | null;
  /** How many parts show, as they were placed; null for all. */
  readonly upTo: number | null;
  /** The parts that a step of a guide adds, by their places from 1; none for a view of all. */
  readonly focus: readonly number[];
  /** Whether the engravings and pictures show, as the user makes them; false only where the user asked. */
  readonly pictures: boolean;
}

/** The poses of a view by the joints of the assembly, "min" and "max" as far as each goes. */
export function viewPoses(
  document: Document,
  ask: ViewAsk,
): { readonly pose: Pose; readonly moves: readonly Pose[] } {
  const joints = document.assembly?.joints ?? {};
  const known = Object.keys(joints);
  const resolved = (raw: Readonly<Record<string, JointAt>>): Pose =>
    Object.fromEntries(
      Object.entries(raw).map(([name, at]) => {
        const joint = joints[name];
        if (!joint) {
          throw new DocumentError(
            known.length > 0
              ? `No joint is named ${name}: the joints are ${known.join(", ")}.`
              : `No joint is named ${name}: the assembly has no joints yet; set_joints gives them.`,
          );
        }
        return [name, at === "min" ? joint.min : at === "max" ? joint.max : at];
      }),
    );
  return { pose: resolved(ask.pose), moves: ask.moves.map(resolved) };
}

/** The tabs of SolidCraft that have a design open, by its file. */
async function openDesigns(
  link: Pick<Solidcraft, "command">,
  file: string,
): Promise<
  { readonly id: string; readonly dirty: boolean; readonly active: boolean }[]
> {
  const listed = await link.command("document.list").catch(() => null);
  const documents = ((listed?.data as { documents?: unknown[] } | null)
    ?.documents ?? []) as {
    document_id?: string;
    path?: unknown;
    dirty?: boolean;
    active?: boolean;
  }[];
  return documents.flatMap((each) =>
    sameFile(each.path, file) && each.document_id
      ? [
          {
            id: each.document_id,
            dirty: each.dirty === true,
            active: each.active === true,
          },
        ]
      : [],
  );
}

/**
 * The tab of a build that was just made: the one in front with its file, else the last
 * with it, as a new tab comes last; null where SolidCraft names none.
 */
async function builtDesign(
  link: Pick<Solidcraft, "command">,
  file: string,
): Promise<string | null> {
  const open = await openDesigns(link, file);
  return (open.find((each) => each.active) ?? open.at(-1))?.id ?? null;
}

/**
 * Whether SolidCraft still has a design open, which then shows in its window: the tab of
 * the build where its id is known, not an earlier one of the same file that the user
 * changed and kept; with whether it was changed since it was saved.
 */
async function shownDesign(
  link: Pick<Solidcraft, "command">,
  file: string,
  id: string | null = null,
): Promise<{ readonly dirty: boolean } | null> {
  const open = (await openDesigns(link, file)).find(
    (each) => id === null || each.id === id,
  );
  if (!open) {
    return null;
  }
  await link.command("document.activate", { document_id: open.id });
  return { dirty: open.dirty };
}

/** SolidCraft as the app uses it: whether it is there, a build of a design, and views of it. */
export interface SolidcraftHost {
  status(): Promise<{ installed: boolean; running: boolean }>;
  build(
    document: Document,
    project: Pick<BuildOptions, "name" | "file" | "library" | "progress">,
  ): Promise<BuildResult>;
  /**
   * A view of the design as it is: of its last build where the design didn't change
   * since and SolidCraft still has it open, else of a new build, which comes with it.
   */
  view(
    document: Document,
    project: Pick<BuildOptions, "name" | "file" | "library" | "progress">,
    ask: ViewAsk,
  ): Promise<{
    readonly view: CapturedView;
    readonly built: BuildResult | null;
  }>;
  /**
   * The design as SolidCraft has it now against the plates: its last build where
   * SolidCraft still has it open, else the design saved beside the project, opened.
   */
  readBack(
    document: Document,
    project: Pick<BuildOptions, "file" | "library">,
  ): Promise<ReadBack>;
}

/**
 * SolidCraft as the app uses it, its files in a folder of their own: one build, view or
 * reading back at a time, in the order asked, as each moves the joints and the camera
 * of the one window, shows and hides its parts and takes its pictures. Views that the
 * chat asks for all at once, as the steps of a guide, would else take each other's
 * parts, poses and cameras. A view holds the window only while it takes its pictures:
 * it makes them into its JPEG or GIF while the next one takes its own; and the views of
 * one build share what it doesn't change, such as the camera that fits the model,
 * until the user changes the design in SolidCraft.
 */
export function solidcraftHost(
  link: Pick<Solidcraft, "status" | "call" | "command">,
  folder: string,
  files: Pick<BuildOptions, "write" | "read" | "codec">,
): SolidcraftHost {
  let queue: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const done = queue.then(work);
    queue = done.catch(() => undefined);
    return done;
  };
  let last: {
    document: Document;
    result: BuildResult;
    id: string | null;
    memo: ViewMemo;
  } | null = null;
  const build: SolidcraftHost["build"] = async (document, project) => {
    const result = await buildInSolidcraft(link, document, {
      ...project,
      folder,
      ...files,
    });
    last = {
      document,
      result,
      id: await builtDesign(link, result.file),
      memo: viewMemo(),
    };
    return result;
  };
  return {
    status: () => link.status(),
    build: (document, project) => inTurn(() => build(document, project)),
    view: async (document, project, ask) => {
      const codec = files.codec;
      if (!codec) {
        throw new DocumentError(
          "This takes the window of Promptline, which draws the views.",
        );
      }
      const { taken, built } = await inTurn(async () => {
        const { pose, moves } = viewPoses(document, ask);
        const kept = last;
        const open =
          kept !== null && kept.document === document
            ? await shownDesign(link, kept.result.file, kept.id)
            : null;
        const built = open ? null : await build(document, project);
        const result = (built ?? kept?.result) as BuildResult;
        // What the user changed in SolidCraft since, the views measure anew.
        if (open?.dirty && kept) {
          kept.memo = viewMemo();
        }
        const memo = (last as { memo: ViewMemo }).memo;
        const request = { ...ask, pose, moves };
        // A view that takes more frames than a few hundred would take minutes.
        if (viewFrames(request, result.views.length).length > MAX_FRAMES) {
          throw new DocumentError(
            `A view takes at most ${MAX_FRAMES} frames: fewer moves or fewer seconds.`,
          );
        }
        try {
          return {
            taken: await takeView(link, request, result.views, memo),
            built,
          };
        } finally {
          // The view puts all back as built, yet marks the design changed: one that was
          // saved before is saved again, so that the next build closes its tab.
          if (built !== null || open?.dirty === false) {
            await link
              .command("file.save", { path: result.file })
              .catch(() => undefined);
          }
        }
      });
      return { view: madeView(codec, taken), built };
    },
    readBack: (document, project) =>
      inTurn(async () => {
        const kept = last as { result: BuildResult; id: string | null } | null;
        const saved = project.file ?? null;
        const shown =
          (kept !== null &&
            (await shownDesign(link, kept.result.file, kept.id)) !== null) ||
          (saved !== null &&
            ((await shownDesign(link, saved)) !== null ||
              (await link
                .command("doc.open", { path: saved, new_tab: true })
                .then(
                  () => true,
                  () => false,
                ))));
        if (!shown) {
          throw new DocumentError(
            "SolidCraft has no build of this design: build_in_solidcraft builds it, then the user changes it there.",
          );
        }
        const thickness = buildThickness(document, project.library);
        if (thickness === null) {
          throw new DocumentError(
            "The design has no thickness: place_parts gives it, or a material of the drawing.",
          );
        }
        return readBack(link, document, thickness);
      }),
  };
}

/** The most frames of a view. */
export const MAX_FRAMES = 240;

/** Where the design of a project goes: beside its file, as .sc; null for a project without one. */
export function designFile(project: string | null): string | null {
  return project ? `${project.replace(/\.promptline$/i, "")}.sc` : null;
}

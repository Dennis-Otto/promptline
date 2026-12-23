/**
 * Builds a design in SolidCraft, part by part, as the user watches: a new design of its
 * own in a tab of SolidCraft's window, each part that the assembly places where it lies
 * (or, while it places none, every part flat as on its plates), each with what is marked
 * on its faces. Then it saves the design, reads back what SolidCraft made and checks it
 * against the plates, as decision 0384 says, and gives the view of the whole from the
 * front corner as a picture for the chat. A part that SolidCraft refuses stays out and is
 * named, and the others are still built.
 *
 * A build again of the same design changes the last build in its tab where it surely can:
 * it takes away the parts that changed or went and builds those that changed or came,
 * keeps the others as they are, and makes the joints and the checks again. Wherever it
 * isn't sure of what the tab holds, it builds all of it anew in a new tab, as the first
 * build does.
 */

import { createHash } from "node:crypto";
import path from "node:path";
import { worldBox } from "../../shared/document/assembly.ts";
import {
  type Document,
  DocumentError,
  type Picture,
} from "../../shared/document/model.ts";
import type { Text } from "../../shared/i18n.ts";
import type { Mesh } from "../../shared/papercraft/mesh.ts";
import { apartMoves } from "../../shared/solid/apart.ts";
import {
  buildParts,
  type DecalPlan,
  faceStep,
  type PartBuild,
  partDecals,
  partSteps,
  pictureSteps,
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
  type SolidPart,
  solidParts,
} from "../../shared/solid/parts.ts";
import { type Look, type Pose, viewFrames } from "../../shared/solid/views.ts";
import { related } from "../mcp/reading.ts";
import type { WrittenFiles } from "../written-files.ts";
import { type ReadBack, readBack } from "./back.ts";
import {
  oneWork,
  type Solidcraft,
  SolidcraftError,
  type SolidcraftReply,
} from "./link.ts";
import { bodyMesh } from "./mesh.ts";
import {
  type CapturedView,
  captureView,
  type GifMaker,
  madeView,
  takeView,
  type ViewCodec,
  type ViewMemo,
  type ViewPart,
  viewMemo,
} from "./views.ts";

/**
 * The design files that builds saved, each with the digest of what it held then, kept
 * from one start to the next, and whether a file lies at a path: a file whose digest is
 * another is one that the user changed and saved in SolidCraft.
 */
export interface DesignFiles extends WrittenFiles {
  exists(file: string): boolean;
}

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
  /**
   * The design files that builds saved, by which a build knows one that the user changed
   * since and saves beside it instead; without it, a build takes every file for its own.
   */
  readonly designs?: DesignFiles | undefined;
  /** Electron's codec of pictures, which cuts the model out of SolidCraft's window; none in the tests. */
  readonly codec?: ViewCodec | undefined;
  /** Told after each part, as the window shows it. */
  readonly progress?:
    | ((done: number, total: number, part: string) => void)
    | undefined;
  /** Told as the build goes on to what it does after its parts. */
  readonly stage?: ((stage: BuildStage) => void) | undefined;
  /**
   * The last build of a design in this session, with the tab that SolidCraft has it in,
   * which the build changes in place where that is surely the same design; none for a
   * build anew in a new tab.
   */
  readonly earlier?: EarlierBuild | null | undefined;
}

/**
 * What a build leaves for the next build of the same design, which then builds again
 * only the parts that changed since: what went into each part that SolidCraft built, its
 * pictures there and the joints that it made, which the next build takes away first.
 */
export interface BuildRecord {
  /** The design file that the build saved. */
  readonly file: string;
  /** The thickness of the material that it was built of, in mm. */
  readonly thickness: number;
  /**
   * Each part that SolidCraft built, by its name there, with the hash of all that goes
   * into its steps: its outline, where it lies and its pictures. A part that SolidCraft
   * refused isn't here, so that the next build tries it again.
   */
  readonly parts: ReadonlyMap<string, string>;
  /** The pictures that SolidCraft has on each part built, by the name of the part. */
  readonly canvases: ReadonlyMap<string, readonly string[]>;
  /** The joints, and those that hold parts glued on others, that SolidCraft made, by their names. */
  readonly joints: readonly string[];
  /** The hash of the design file as the build left it saved; null where it couldn't be read. */
  readonly saved: string | null;
}

/** The last build of a design, which the next build of it changes in place where it can. */
export interface EarlierBuild {
  /** The id of SolidCraft's tab that holds it. */
  readonly tab: string;
  readonly record: BuildRecord;
}

/** A build, with what the next build of the same design takes from it. */
export interface RecordedBuild extends BuildResult {
  readonly record: BuildRecord;
}

/**
 * What a build does after its parts: reads them back and checks them against the
 * plates (check), sweeps its joints (joints), takes the picture of the model (picture).
 */
export type BuildStage = "check" | "joints" | "picture";

/** What a build made. */
export interface BuildResult {
  /** How many parts SolidCraft built. */
  readonly parts: number;
  /** How many of them SolidCraft built anew: all of them, or those that changed since the last build. */
  readonly rebuilt: number;
  /** How many of them stayed as the last build made them, as they didn't change; 0 for a build anew. */
  readonly kept: number;
  /** Whether the build changed the last build in its tab, rather than building all of it in a new one. */
  readonly incremental: boolean;
  /** The thickness of the material, in mm. */
  readonly thickness: number;
  /** Whether the parts lie as the assembly places them, or flat as on their plates. */
  readonly assembled: boolean;
  /** Where the design was saved: beside the project, or in the folder of the builds. */
  readonly file: string;
  /**
   * The design file that the build left as it is, as the user may have changed it since
   * Promptline saved it, so that this build went into a file of its own; null for none.
   */
  readonly spared: string | null;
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

/**
 * What a build did, in words for the user: how many parts it built, or, where it
 * changed the last build in place, how many it built anew and how many it kept; and
 * where it went where it left a file that the user may have changed as it is.
 */
export function buildSummary(
  built: Pick<
    BuildResult,
    "parts" | "rebuilt" | "kept" | "incremental" | "file" | "spared"
  >,
  text: Text,
): string {
  const done = partsSummary(built, text);
  return built.spared === null
    ? done
    : `${done} ${text("solidcraft.spared", {
        spared: path.basename(built.spared),
        file: path.basename(built.file),
      })}`;
}

/** What a build did with its parts, in words for the user. */
function partsSummary(
  built: Pick<BuildResult, "parts" | "rebuilt" | "kept" | "incremental">,
  text: Text,
): string {
  if (!built.incremental) {
    return built.parts === 1
      ? text("solidcraft.builtOne")
      : text("solidcraft.built", { count: built.parts });
  }
  return text("solidcraft.incremental", {
    rebuilt:
      built.rebuilt === 1
        ? text("solidcraft.rebuiltOne")
        : text("solidcraft.rebuilt", { count: built.rebuilt }),
    kept:
      built.kept === 1
        ? text("solidcraft.keptOne")
        : text("solidcraft.kept", { count: built.kept }),
  });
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

/** A path as it is compared, whichever way its slashes and letters go. */
function plainPath(file: string): string {
  return path.resolve(file).toLowerCase();
}

/** The same file, whichever way its slashes and letters go. */
function sameFile(a: unknown, b: string): boolean {
  return typeof a === "string" && plainPath(a) === plainPath(b);
}

/** A design file with a number after its name, as those of xTool Studio have it; the first as it is. */
function numbered(file: string, count: number): string {
  return count === 1 ? file : `${file.replace(/\.sc$/i, "")} (${count}).sc`;
}

/**
 * Where a build saves its design: in the design's own file, or, where the file there
 * isn't as a build saved it, beside it with the next number that is free or a build's
 * own. The user changes the model in SolidCraft and saves it there, which a build must
 * never write over; nor a file that nobody noted, such as one of an older Promptline.
 */
function designPlace(
  file: string,
  { designs, read }: Pick<BuildOptions, "designs" | "read">,
): Pick<BuildPlan, "design" | "spared"> {
  if (!designs) {
    return { design: file, spared: null };
  }
  const saved = new Map(designs.entries());
  let design = file;
  let spared: string | null = null;
  // One that can't be read has no hash, which is none that a build noted.
  for (
    let count = 2;
    designs.exists(design) &&
    saved.get(plainPath(design)) !== fileHash(read, design);
    count += 1
  ) {
    spared = design;
    design = numbered(file, count);
  }
  return { design, spared };
}

/** The design file of the last build of a project, the one with the highest number. */
function lastDesign(file: string, designs: DesignFiles | undefined): string {
  let count = 1;
  while (designs?.exists(numbered(file, count + 1))) {
    count += 1;
  }
  return numbered(file, count);
}

/** Saves the design that shows into its file, and notes it as a build's own. */
async function saveDesign(
  link: Pick<Solidcraft, "command">,
  design: string,
  { designs, read }: Pick<BuildOptions, "designs" | "read">,
): Promise<void> {
  await link.command("file.save", { path: design });
  if (designs) {
    noteDesign(design, fileHash(read, design), designs);
  }
}

/** Notes what a design file holds as a build's own; nothing where it couldn't be read. */
function noteDesign(
  design: string,
  hash: string | null,
  designs: DesignFiles | undefined,
): void {
  if (hash) {
    designs?.set(plainPath(design), hash);
  }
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

/** What a build makes of the design before anything goes to SolidCraft. */
interface BuildPlan {
  readonly thickness: number;
  /** The parts that the laser cuts out, which the check takes. */
  readonly parts: readonly SolidPart[];
  /** The parts that the build takes, each where it lies, with its pictures. */
  readonly planned: readonly PlannedPart[];
  /** The hash of all that goes into the steps of each part, in the order of planned. */
  readonly signatures: readonly string[];
  /** Where the design is saved, and the file that the user may have changed, which stays as it is. */
  readonly design: string;
  readonly spared: string | null;
}

/**
 * The hash of each picture's data, kept for the picture: the same object while the
 * drawing doesn't change it, so that a build hashes only the pictures that changed.
 */
const pictureHashes = new WeakMap<Picture, string>();

/**
 * The hashes of the data of the pictures of a design, by their data URLs: each picture
 * hashed once while it is the same, where every build hashed all of them again, 60 MB
 * of pictures at 500 PPI for a large design.
 */
function pictureHashesOf(document: Document): ReadonlyMap<string, string> {
  const hashes = new Map<string, string>();
  for (const object of Object.values(document.objects)) {
    if (object.kind === "image") {
      let hash = pictureHashes.get(object);
      if (hash === undefined) {
        hash = createHash("sha256").update(object.src).digest("hex");
        pictureHashes.set(object, hash);
      }
      hashes.set(object.src, hash);
    }
  }
  return hashes;
}

/**
 * The hash of all that goes into the steps of a part in SolidCraft: its name, its
 * outline, where it lies and its pictures with what they show, each picture by the hash
 * of its data. A part whose hash is the same as at the last build is as that build made
 * it; the build keeps none of the pictures' data.
 */
function partSignature(
  planned: PlannedPart,
  pictures: ReadonlyMap<string, string>,
): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        name: planned.name,
        outline: partSvg(planned.part),
        placement: planned.placement,
        decals: planned.decals.map((decal) =>
          decal.source.kind === "picture"
            ? {
                ...decal,
                source: {
                  ...decal.source,
                  src: pictures.get(decal.source.src) as string,
                },
              }
            : decal,
        ),
      }),
    )
    .digest("hex");
}

/** The hash of a design file as it lies on the disk; null where it can't be read. */
function fileHash(read: BuildOptions["read"], file: string): string | null {
  try {
    return createHash("sha256").update(read(file)).digest("hex");
  } catch {
    return null;
  }
}

/** The parts of a design that a build takes, and where it goes; why it builds nothing. */
function planOf(document: Document, options: BuildOptions): BuildPlan {
  const thickness = buildThickness(document, options.library);
  if (thickness === null) {
    throw new DocumentError(
      "The thickness of the material isn't known: choose the material of the drawing, or give the thickness to place_parts.",
      { key: "solidcraft.noThickness" },
    );
  }
  const parts = solidParts(document);
  const chosen = buildParts(parts, document.assembly, thickness);
  if (chosen.length === 0) {
    throw new DocumentError(
      "Nothing is cut out: a part to build is a closed outline on a shown layer that cuts.",
      { key: "solidcraft.nothingCut" },
    );
  }
  const planned = chosen.map((each) => ({
    ...each,
    decals: partDecals(document, each, thickness),
  }));
  const pictures = pictureHashesOf(document);
  return {
    thickness,
    parts,
    planned,
    signatures: planned.map((each) => partSignature(each, pictures)),
    ...designPlace(
      options.file ?? path.join(options.folder, `${fileName(options.name)}.sc`),
      options,
    ),
  };
}

/**
 * Whether the tab of the last build can be changed in place: a build of the same design
 * file, of the same thickness, whose tab SolidCraft still has open as the build left it,
 * neither changed since nor saved with changes of the user's.
 */
async function keptTab(
  link: Pick<Solidcraft, "command">,
  plan: BuildPlan,
  earlier: EarlierBuild,
  read: BuildOptions["read"],
): Promise<boolean> {
  const { record } = earlier;
  if (
    !sameFile(record.file, plan.design) ||
    record.thickness !== plan.thickness ||
    record.saved === null
  ) {
    return false;
  }
  const open = (await openDesigns(link, plan.design)).find(
    (each) => each.id === earlier.tab,
  );
  return (
    open !== undefined &&
    !open.dirty &&
    fileHash(read, plan.design) === record.saved
  );
}

/** A deletion that SolidCraft says it couldn't make in full fails: the tab isn't as the build thinks. */
function deleted(reply: SolidcraftReply): void {
  const failed = (reply.data as { would_fail?: unknown } | null)?.would_fail;
  if (Array.isArray(failed) && failed.length > 0) {
    throw new Error(`SolidCraft couldn't delete ${JSON.stringify(failed)}.`);
  }
}

/**
 * Takes away from the tab of the last build what the build makes again: its joints,
 * which hold parts that may change, and each part that changed or went, its pictures
 * first, which may not go with their component, then its component with its body.
 */
async function takeAway(
  link: Pick<Solidcraft, "command">,
  record: BuildRecord,
  kept: ReadonlySet<string>,
): Promise<void> {
  const gone = [...record.parts.keys()].filter((name) => !kept.has(name));
  // Each part built has its pictures in the record, none where it has none.
  const canvases = gone.flatMap(
    (name) => record.canvases.get(name) as readonly string[],
  );
  if (record.joints.length > 0 || canvases.length > 0) {
    deleted(
      await link.command("selection.delete", {
        ...(record.joints.length > 0 ? { joints: record.joints } : {}),
        ...(canvases.length > 0 ? { canvases } : {}),
      }),
    );
  }
  if (gone.length > 0) {
    deleted(await link.command("selection.delete", { components: gone }));
  }
}

/**
 * Fails where SolidCraft has more of a kind than the build made, as a body or a picture
 * of a part that it took away, or two of one name: the tab wasn't as the build thought.
 */
function onlyBuilt(
  found: readonly { readonly name: string }[],
  wanted: ReadonlySet<string>,
  kind: string,
): void {
  // Each name that isn't wanted, and each again after its first.
  const seen = new Set<string>();
  const stray = found.flatMap(({ name }) => {
    const again = seen.has(name);
    seen.add(name);
    return !wanted.has(name) || again ? [name] : [];
  });
  if (stray.length > 0) {
    throw new Error(
      `SolidCraft has ${kind} that the build didn't make: ${stray.join(", ")}.`,
    );
  }
}

/**
 * Builds the parts of a design in SolidCraft and checks them against the plates. Where
 * the last build of the same design is still in its tab as it left it, only the parts
 * that changed since are built again, in that tab; otherwise, and wherever that fails,
 * all of them in a new tab.
 */
export async function buildInSolidcraft(
  link: Pick<Solidcraft, "call" | "command">,
  document: Document,
  options: BuildOptions,
): Promise<RecordedBuild> {
  const plan = planOf(document, options);
  const earlier = options.earlier ?? null;
  if (earlier && (await keptTab(link, plan, earlier, options.read))) {
    let shown = false;
    try {
      await link.command("document.activate", { document_id: earlier.tab });
      shown = true;
      return await built(link, document, plan, options, earlier.record);
    } catch {
      // Not sure of what the tab holds now: saved, so that the build anew closes it as
      // one that the user didn't change, and all of it built again in a new tab.
      if (shown) {
        await saveDesign(link, plan.design, options).catch(() => undefined);
      }
    }
  }
  await closeEarlier(link, plan.design);
  await link.command("file.new", { name: options.name, new_tab: true });
  return built(link, document, plan, options, null);
}

/**
 * The build in the tab that shows: of all the parts in a new tab, or, given the record of
 * the last build in it, of those that changed since, the others kept; then the pictures,
 * the joints and the check of all of them.
 */
async function built(
  link: Pick<Solidcraft, "call" | "command">,
  document: Document,
  plan: BuildPlan,
  options: BuildOptions,
  earlier: BuildRecord | null,
): Promise<RecordedBuild> {
  const { thickness, parts, planned, signatures, design, spared } = plan;
  // The parts that stay as the last build made them, as nothing that goes into their
  // steps changed; the others go, and those still wanted come again.
  const kept = new Set(
    earlier
      ? planned.flatMap((each, at) =>
          earlier.parts.get(each.name) === signatures[at] ? [each.name] : [],
        )
      : [],
  );
  if (earlier) {
    await takeAway(link, earlier, kept);
  }
  const building = planned.flatMap((each, at) =>
    kept.has(each.name) ? [] : [{ each, at }],
  );
  const refused: { part: string; why: string }[] = [];
  for (const [done, { each, at }] of building.entries()) {
    const outline = path.join(options.folder, `part-${at + 1}.svg`);
    options.write(outline, partSvg(each.part));
    const files = each.decals.flatMap((decal, index) => {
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
      await buildPart(link, build, thickness);
    } catch (error) {
      // SolidCraft closed takes none of the parts after it either.
      if (isClosed(error)) {
        throw error;
      }
      refused.push({ part: each.name, why: (error as Error).message });
    }
    options.progress?.(done + 1, building.length, each.name);
  }
  options.stage?.("check");
  const refusedNames = new Set(refused.map((each) => each.part));
  // Only the parts that SolidCraft made are grounded, glued and joined: one that it
  // refused has no placement to name, which would fail the steps of all the others.
  const made = planned.filter((each) => !refusedNames.has(each.name));
  // Read back what SolidCraft made: each picture's middle goes where the plate has it,
  // then the bodies and the pictures are checked against the plates.
  await saveDesign(link, design, options);
  let canvases = designCanvases(options.read(design));
  if (earlier) {
    onlyBuilt(
      canvases,
      new Set(made.flatMap((each) => each.decals.map((decal) => decal.name))),
      "pictures",
    );
  }
  const moves = centreMoves(planned, canvases);
  if (moves.length > 0) {
    await link.call("batch", { commands: moves, verbose: false });
    await saveDesign(link, design, options);
    canvases = designCanvases(options.read(design));
  }
  // The joints: the parts that stay grounded, each part glued on another held to it,
  // and each joint holding its part as built.
  const assembled = Object.keys(document.assembly?.parts ?? {}).length > 0;
  const glued = assembled
    ? buildGlues(made)
    : { built: [], left: [] as { name: string }[] };
  const { built: joints, left } = assembled
    ? buildJoints(document.assembly?.joints ?? {}, made, glued.built)
    : { built: [], left: [] };
  const jointProblems: BuildProblem[] = [...glued.left, ...left].map(
    ({ name }) => ({ kind: "joint-left", joint: name }),
  );
  const glues: string[] = [];
  const moving: typeof joints = [];
  if (joints.length > 0 || glued.built.length > 0) {
    await link.call("batch", {
      commands: groundSteps(made, joints, glued.built),
      verbose: false,
    });
    for (const glue of glued.built) {
      const step = glueStep(glue);
      await link.command(step.command, step.params).then(
        () => {
          glues.push(glue.name);
        },
        (error: Error) => {
          jointProblems.push({
            kind: "joint-failed",
            joint: glue.name,
            why: error.message,
          });
        },
      );
    }
    for (const joint of joints) {
      const step = jointStep(joint);
      try {
        await link.command(step.command, step.params);
        moving.push(joint);
      } catch (error) {
        jointProblems.push({
          kind: "joint-failed",
          joint: joint.name,
          why: (error as Error).message,
        });
      }
    }
    await saveDesign(link, design, options);
  }
  const measured = await link.command("inspect.measure");
  const bodies =
    (measured.data as { bodies?: MeasuredBody[] } | null)?.bodies ?? [];
  if (earlier) {
    onlyBuilt(bodies, new Set(made.map((each) => each.name)), "bodies");
  }
  const crossed = await link
    .command("inspect.interference", { budget_s: 60 })
    .catch(() => null);
  const problems = checkBuild(document, parts, planned, thickness, assembled, {
    bodies,
    canvases,
    overlaps:
      (crossed?.data as { interferences?: Overlap[] } | null)?.interferences ??
      [],
  });
  // The mechanism: how far each joint moves each way before its part runs into another.
  const names = made.map((each) => each.name);
  if (moving.length > 0) {
    options.stage?.("joints");
  }
  for (const joint of moving) {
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
  if (options.codec) {
    options.stage?.("picture");
  }
  const picture = options.codec
    ? await captureView(link, options.codec, STILL, views)
        .then((view) => view.still)
        .catch(() => null)
    : null;
  if (options.codec) {
    // The picture moved the camera and hid parts, which marks the design changed though
    // it is as built: saved again, the next build closes its tab as one the user didn't
    // change, or changes it in place.
    await saveDesign(link, design, options);
  }
  const shown = new Set(canvases.map((each) => each.name));
  return {
    parts: made.length,
    rebuilt: building.length - refused.length,
    kept: kept.size,
    incremental: earlier !== null,
    thickness,
    assembled,
    file: design,
    spared,
    refused,
    problems: [...problems, ...jointProblems],
    picture,
    views,
    joints: moving.map((joint) => joint.name),
    record: {
      file: design,
      thickness,
      parts: new Map(
        planned.flatMap((each, at) =>
          refusedNames.has(each.name)
            ? []
            : [[each.name, signatures[at] as string] as const],
        ),
      ),
      canvases: new Map(
        made.map((each) => [
          each.name,
          each.decals.flatMap((decal) =>
            shown.has(decal.name) ? [decal.name] : [],
          ),
        ]),
      ),
      joints: [...glues, ...moving.map((joint) => joint.name)],
      saved: fileHash(options.read, design),
    },
  };
}

/** Whether a step failed as SolidCraft was closed in the middle of the work, rather than refused it. */
function isClosed(error: unknown): boolean {
  return error instanceof SolidcraftError && error.problem === "closed";
}

/**
 * Builds one part in its component: its body, then its pictures on the faces of its
 * body. A picture lies on the face that SolidCraft gives for its side, by its index in
 * the body: a pick by its point alone is refused where the face of another part lies on
 * the same place, as the layers of parts glued on each other do. A part whose pictures
 * fail is taken away again, so that SolidCraft has each part whole or not at all.
 */
async function buildPart(
  link: Pick<Solidcraft, "call" | "command">,
  build: PartBuild,
  thickness: number,
): Promise<void> {
  if (build.decals.length === 0) {
    await link.call("batch", {
      commands: partSteps(build, thickness),
      verbose: false,
    });
    return;
  }
  await link.call("batch", {
    commands: partSteps({ ...build, decals: [] }, thickness),
    verbose: false,
  });
  try {
    const faces = new Map<DecalPlan["side"], number>();
    for (const side of new Set(build.decals.map((decal) => decal.side))) {
      const step = faceStep(build, side);
      const found = await link
        .command(step.command, step.params)
        .catch(() => null);
      // A SolidCraft that finds no one face picks the face at the point, as before.
      const [face] =
        (found?.data as { matches?: { index?: unknown }[] } | null)?.matches ??
        [];
      if (typeof face?.index === "number") {
        faces.set(side, face.index);
      }
    }
    await link.call("batch", {
      commands: pictureSteps(build, faces),
      verbose: false,
    });
  } catch (error) {
    await link
      .command("selection.delete", { components: [build.name] })
      .catch(() => undefined);
    throw error;
  }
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

/**
 * What SolidCraft as the app uses it does now: a build, a view, a reading back or the
 * model of a body, since when, and how far its build has come.
 */
export interface SolidcraftWork {
  readonly kind: "build" | "view" | "read" | "mesh";
  /** When it started, in milliseconds since 1970. */
  readonly started: number;
  /** How many parts its build built so far, of how many, and the last of them; 0 of 0 and null before the first. */
  readonly done: number;
  readonly total: number;
  readonly part: string | null;
  /** What its build does after its parts; null while it builds them, or builds nothing. */
  readonly stage: BuildStage | null;
}

/** SolidCraft as the app uses it: whether it is there, a build of a design, and views of it. */
export interface SolidcraftHost {
  status(): Promise<{ installed: boolean; running: boolean }>;
  /** What it does now, which the next work waits for; null while it does nothing. */
  busy(): SolidcraftWork | null;
  /** Done once it has done all that it was asked so far. */
  idle(): Promise<void>;
  build(
    document: Document,
    project: Pick<
      BuildOptions,
      "name" | "file" | "library" | "progress" | "stage"
    >,
  ): Promise<BuildResult>;
  /**
   * A view of the design as it is: of its last build where the design didn't change
   * since and SolidCraft still has it open, else of a new build, which comes with it.
   */
  view(
    document: Document,
    project: Pick<
      BuildOptions,
      "name" | "file" | "library" | "progress" | "stage"
    >,
    ask: ViewAsk,
  ): Promise<{
    readonly view: CapturedView;
    readonly built: BuildResult | null;
  }>;
  /**
   * The design as SolidCraft has it now against the plates: its last build, never one of
   * another project, where SolidCraft still has it open, else the design saved beside the
   * project, opened.
   */
  readBack(
    document: Document,
    project: Pick<BuildOptions, "file" | "library">,
  ): Promise<ReadBack>;
  /** The model of a body of the design that SolidCraft has open, by its name; the only one where none is named. */
  mesh?(body: string | undefined): Promise<Mesh>;
}

/** The last build of a design in a session, as SolidCraft as the app uses it keeps it. */
interface LastBuild {
  readonly document: Document;
  /** The design file beside its project, also where the build went beside that; null for a project without a file. */
  readonly project: string | null;
  readonly result: BuildResult;
  /** The id of SolidCraft's tab of the build; null where SolidCraft names none. */
  readonly id: string | null;
  readonly record: BuildRecord;
  /**
   * What the views of this build share, such as the camera that fits the model: made
   * anew where the user changed the design in SolidCraft since.
   */
  memo: ViewMemo;
}

/**
 * Whether the last build is of a design: of the same project, or of the same drawing, as
 * one that was saved since. SolidCraft keeps the tabs of other projects open too, whose
 * parts often have the same names, such as Lid: read back against this design, they would
 * put the outlines of the other one into its plates.
 */
function isOf(
  build: LastBuild,
  document: Document,
  project: string | null,
): boolean {
  return (
    (project !== null && sameFile(build.project, project)) ||
    related(build.document, document)
  );
}

/**
 * SolidCraft as the app uses it, its files in a folder of their own: one build, view or
 * reading back at a time, in the order asked, as each moves the joints and the camera
 * of the one window, shows and hides its parts and takes its pictures. Views that the
 * chat asks for all at once, as the steps of a guide, would else take each other's
 * parts, poses and cameras. Each work keeps to one window of SolidCraft: closed in the
 * middle of it, the work fails rather than go on in a new one. A view holds the window only while it takes its pictures:
 * it makes them into its JPEG or GIF while the next one takes its own; and the views of
 * one build share what it doesn't change, such as the camera that fits the model,
 * until the user changes the design in SolidCraft. The GIF of an animation comes from
 * `gif`: in the app from the thread of the long work, as it takes seconds.
 */
export function solidcraftHost(
  link: Pick<Solidcraft, "status" | "call" | "command">,
  folder: string,
  files: Pick<BuildOptions, "write" | "read" | "codec" | "designs">,
  gif?: GifMaker,
): SolidcraftHost {
  let queue: Promise<unknown> = Promise.resolve();
  // What SolidCraft does now, for the chat to know while it waits.
  let current: SolidcraftWork | null = null;
  const inTurn = <T>(
    kind: SolidcraftWork["kind"],
    work: (steps: Pick<Solidcraft, "call" | "command">) => Promise<T>,
  ): Promise<T> => {
    const done = queue.then(async () => {
      current = {
        kind,
        started: Date.now(),
        done: 0,
        total: 0,
        part: null,
        stage: null,
      };
      try {
        return await work(oneWork(link));
      } finally {
        current = null;
      }
    });
    queue = done.catch(() => undefined);
    return done;
  };
  // The last build of this session: its design, what it made, its tab, and what the
  // next build takes from it to build again only the parts that changed.
  let last: LastBuild | null = null;
  const build = async (
    steps: Pick<Solidcraft, "call" | "command">,
    ...[document, project]: Parameters<SolidcraftHost["build"]>
  ): Promise<BuildResult> => {
    const kept = last as LastBuild | null;
    const { record, ...result } = await buildInSolidcraft(steps, document, {
      ...project,
      folder,
      ...files,
      earlier: kept?.id ? { tab: kept.id, record: kept.record } : null,
      progress: (done, total, part) => {
        current = { ...(current as SolidcraftWork), done, total, part };
        project.progress?.(done, total, part);
      },
      stage: (stage) => {
        current = { ...(current as SolidcraftWork), stage };
        project.stage?.(stage);
      },
    });
    last = {
      document,
      project: project.file,
      result,
      id: await builtDesign(steps, result.file),
      record,
      memo: viewMemo(),
    };
    return result;
  };
  return {
    status: () => link.status(),
    busy: () => current,
    idle: () => queue.then(() => undefined),
    build: (document, project) =>
      inTurn("build", (steps) => build(steps, document, project)),
    mesh: (body) => inTurn("mesh", (steps) => bodyMesh(steps, body)),
    view: async (document, project, ask) => {
      const codec = files.codec;
      if (!codec) {
        throw new DocumentError(
          "This takes the window of Promptline, which draws the views.",
        );
      }
      const { taken, built } = await inTurn("view", async (steps) => {
        const { pose, moves } = viewPoses(document, ask);
        const kept = last as LastBuild | null;
        const open =
          kept !== null && kept.document === document
            ? await shownDesign(steps, kept.result.file, kept.id)
            : null;
        const built = open ? null : await build(steps, document, project);
        const result = (built ?? kept?.result) as BuildResult;
        // Whether the design file is still as the last build left it, not saved since
        // with changes of the user's: only then does the save after the view keep it
        // known to the next build, which may change it in place.
        const saved = (last as LastBuild).record.saved;
        const known =
          saved !== null && fileHash(files.read, result.file) === saved;
        // What the user changed in SolidCraft since, saved there or not, the views
        // measure anew.
        if (open && kept && (open.dirty || !known)) {
          kept.memo = viewMemo();
        }
        const memo = (last as LastBuild).memo;
        const request = { ...ask, pose, moves };
        // A view that takes more frames than a few hundred would take minutes.
        if (viewFrames(request, result.views.length).length > MAX_FRAMES) {
          throw new DocumentError(
            `A view takes at most ${MAX_FRAMES} frames: fewer moves or fewer seconds.`,
          );
        }
        try {
          return {
            taken: await takeView(steps, request, result.views, memo),
            built,
          };
        } finally {
          // The view puts all back as built, yet marks the design changed: one that was
          // saved before is saved again, so that the next build closes its tab, or
          // changes it in place as the file that it knows.
          if (built !== null || open?.dirty === false) {
            await steps.command("file.save", { path: result.file }).then(
              () => {
                const now = last as LastBuild;
                const saved = known ? fileHash(files.read, result.file) : null;
                noteDesign(result.file, saved, files.designs);
                last = { ...now, record: { ...now.record, saved } };
              },
              () => undefined,
            );
          }
        }
      });
      return { view: await madeView(codec, taken, gif), built };
    },
    readBack: (document, project) =>
      inTurn("read", async (steps) => {
        const kept = last as LastBuild | null;
        const saved = project.file
          ? lastDesign(project.file, files.designs)
          : null;
        const shown =
          (kept !== null &&
            isOf(kept, document, project.file) &&
            (await shownDesign(steps, kept.result.file, kept.id)) !== null) ||
          (saved !== null &&
            ((await shownDesign(steps, saved)) !== null ||
              (await steps
                .command("doc.open", { path: saved, new_tab: true })
                .then(
                  () => true,
                  (error: unknown) => {
                    // SolidCraft closed says nothing of whether it has the design.
                    if (isClosed(error)) {
                      throw error;
                    }
                    return false;
                  },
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
        return readBack(steps, document, thickness);
      }),
  };
}

/** The most frames of a view. */
export const MAX_FRAMES = 240;

/** Where the design of a project goes: beside its file, as .sc; null for a project without one. */
export function designFile(project: string | null): string | null {
  return project ? `${project.replace(/\.promptline$/i, "")}.sc` : null;
}

/**
 * "Change only this" under a picture of the chat: the user marks a region of it with a
 * brush or a lasso and writes what changes there, and a job of the picture model
 * remakes that region alone, the rest of the picture kept pixel for pixel. The agent
 * asks the same with change_picture_region. Plain functions, so that the tests run
 * them without Electron.
 */
import type { RegionEdit } from "../shared/drafts.ts";
import { shapeFor } from "../shared/picture-styles.ts";
import { decodePng, type Pixels } from "../shared/png.ts";
import { regionBox, regionOf } from "../shared/region-edit.ts";
import type { JobHooks, JobRun, Made } from "./picture-jobs.ts";
import type { PictureOptions } from "./pictures.ts";
import { inlineWork, type Work } from "./work/jobs.ts";

/** The longest description of a change, in characters. */
export const MAX_REGION_PROMPT = 2000;

/** The largest mask that a page sends, in bytes of its PNG. */
export const MAX_MASK_BYTES = 16_000_000;

/** A region of a picture of the chat to remake: the picture, its mask and what changes. */
export interface RegionAsk {
  readonly file: string;
  /** A PNG as large as the picture or of its proportions, opaque where it changes. */
  readonly mask: Uint8Array;
  readonly prompt: string;
}

/** Why no region can be remade, which the window and the agent each say in their words. */
export type RegionProblem = "gone" | "png" | "mask" | "empty";

/** The agent's words for each problem. */
export const REGION_PROBLEMS: Readonly<Record<RegionProblem, string>> = {
  gone: "That picture isn't in the chat any more.",
  png: "Only a PNG can have one region changed, and this picture is none.",
  mask: "The marked region isn't a PNG.",
  empty: "Nothing is marked: mark the region that changes first.",
};

/** The region asked by a page, checked; null where something is missing or wrong. */
export function regionAskOf(raw: unknown): RegionAsk | null {
  const { file, mask, prompt } = (raw ?? {}) as Record<string, unknown>;
  if (
    typeof file !== "string" ||
    file.length === 0 ||
    !(mask instanceof Uint8Array) ||
    mask.length === 0 ||
    mask.length > MAX_MASK_BYTES ||
    typeof prompt !== "string"
  ) {
    return null;
  }
  const said = prompt.trim();
  return said.length === 0 || said.length > MAX_REGION_PROMPT
    ? null
    : { file, mask, prompt: said };
}

/** What a region job needs of the app. */
export interface RegionHost {
  /** The bytes of a file of the chat; throws where it is no file of the chat. */
  read(file: string): Uint8Array;
  /** Makes new pictures, as generate_pictures does. */
  generate(
    prompt: string,
    count: number,
    from: readonly string[],
    framed: undefined,
    options: PictureOptions,
  ): Promise<Made>;
  /** Who reads the picture and its mask, off the main process in the app. */
  readonly work?: Work | undefined;
  /** Starts a job of pictures in the background, which the chat shows with its button. */
  start(
    count: number,
    make: (run: JobRun) => Promise<Made>,
    hooks?: JobHooks,
  ): string;
}

/** The picture of a region ask and the weight of each of its pixels, or why there is none. */
export function regionEditOf(
  bytes: Uint8Array,
  mask: Pixels | null,
): RegionEdit | { readonly problem: RegionProblem } {
  const original = decodePng(bytes);
  if (!original) {
    return { problem: "png" };
  }
  if (!mask) {
    return { problem: "mask" };
  }
  const region = regionOf(mask, original.width, original.height);
  return regionBox(region, original.width)
    ? { original, region }
    : { problem: "empty" };
}

/**
 * Starts the job that remakes a region: as many drafts as asked, each the picture with
 * the region alone new, in the format of the picture. The id of its job, or why none
 * starts.
 */
export async function startRegionEdit(
  host: RegionHost,
  ask: RegionAsk,
  count = 1,
  hooks: JobHooks = {},
): Promise<{ readonly job: string } | { readonly problem: RegionProblem }> {
  let bytes: Uint8Array;
  try {
    bytes = host.read(ask.file);
  } catch {
    return { problem: "gone" };
  }
  const edit = await (host.work ?? inlineWork).run("regionEdit", {
    bytes,
    mask: ask.mask,
  });
  if ("problem" in edit) {
    return edit;
  }
  const { original } = edit;
  const job = host.start(
    count,
    (run) =>
      host.generate(ask.prompt, count, [], undefined, {
        shape: shapeFor(original.width, original.height),
        region: edit,
        run,
      }),
    hooks,
  );
  return { job };
}

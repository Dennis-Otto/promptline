/**
 * Models of 3D of pictures here on the computer, which the main process asks the
 * window for: the page starts a worker of its own (image3d/index.ts), which tells first
 * whether the background of the picture is clear, of one colour or neither, as in a
 * photo. Where it isn't clear, the main process gets ISNet, the first time from
 * github.com, which cuts the subject out; then TripoSR's files, the first time from
 * huggingface.co, and the worker runs both, on the GPU where it can; the mesh comes
 * back as a GLB. The same worker gives ISNet's mask of the subject of any picture
 * alone, by which the window cuts its background away (remove_background) or makes its
 * silhouette. The side of the worker is here too, as plain functions, so that the
 * tests run both without a worker and without the models.
 */
import { cutOut, cutoutInput } from "../shared/crystal/cutout.ts";
import {
  type Background,
  backgroundOf,
  type FieldSteps,
  type Image3dStage,
  pictureMesh,
  subjectOf,
  type Triposr,
} from "../shared/crystal/image3d.ts";
import { writeModel } from "../shared/crystal/mesh.ts";
import {
  type SamPart,
  samInput,
  samMask,
  samPoint,
} from "../shared/crystal/segment.ts";
import { linesInput, linesPixels } from "../shared/document/lines.ts";
import type { Pixels } from "../shared/png.ts";

/** The addresses of TripoSR's files, as the app serves them from its folder of models. */
export interface Image3dFiles {
  readonly graph: string;
  readonly data: string;
  readonly decoder: string;
}

/** The addresses of SAM's files, as the app serves them from its folder of models. */
export interface SamFiles {
  readonly encoder: string;
  readonly decoder: string;
}

/**
 * What the page sends its worker: what the background of a picture is, its model with
 * the files of TripoSR, and the file of ISNet where the subject is to be cut out, or
 * ISNet's mask of its subject alone.
 */
export type Image3dMessage =
  | { readonly type: "check"; readonly src: string }
  | { readonly type: "mask"; readonly src: string; readonly cutter: string }
  | { readonly type: "lines"; readonly src: string; readonly model: string }
  | {
      readonly type: "segment";
      readonly src: string;
      readonly files: SamFiles;
      /** The point, as shares of the picture's width and height. */
      readonly point: readonly [number, number];
      readonly part: SamPart;
    }
  | {
      readonly type: "run";
      readonly src: string;
      readonly files: Image3dFiles;
      readonly cutter: string | null;
    };

/** How far the worker has come, and whether on the GPU. */
export type Image3dProgress = Image3dStage & { readonly gpu: boolean };

/** What the worker answers. */
export type Image3dReply =
  | { readonly type: "checked"; readonly background: Background }
  /** The share of the subject in each pixel of ISNet's square, CUTOUT_SIZE on each side. */
  | { readonly type: "masked"; readonly mask: Float32Array }
  /** The model of line drawings is at work, on the GPU or not. */
  | { readonly type: "drawing"; readonly gpu: boolean }
  /** The picture as lines, in grey on white, of the size that the worker read it at. */
  | { readonly type: "drawn"; readonly pixels: Pixels }
  | ({ readonly type: "stage" } & Image3dProgress)
  | {
      readonly type: "done";
      readonly positions: Float32Array;
      readonly triangles: Uint32Array;
    }
  | { readonly type: "failed"; readonly why: string };

/** Why a picture makes no model here: TripoSR can't tell its subject from what is round it, and ISNet isn't there to cut it out. */
export const NO_SUBJECT =
  "the picture doesn't show its subject alone: its background is neither clear nor of one colour, as in a photo, and ISNet, which cuts a subject out, didn't come. Make the picture with a clear background, or make the model with method online, whose service cuts the subject out itself";

/** What precedes why ISNet didn't come, for a photo that needs it. */
export const NEEDS_CUTTING =
  "the picture doesn't show its subject alone, as in a photo, so its subject is cut out first";

/** Why a photo makes no model: ISNet found nothing in it. */
export const NOTHING_CUT =
  "ISNet found no subject in the photo to cut out: give it a picture of one object, whole, that stands out from what is round it, or one with a clear background";

/** Why a model came out empty. */
export const NOTHING_SEEN =
  "TripoSR found no body in the picture: give it a picture of one object, whole and seen from a little above, on a clear background";

/** TripoSR as the worker runs it: on the GPU or not, and how its sessions end. */
export interface RunningTriposr extends Triposr {
  readonly gpu: boolean;
  release(): Promise<void>;
}

/** ISNet as the worker runs it: the shares of the subject in its square, on the GPU or not, and how its session ends. */
export interface RunningCutter {
  readonly gpu: boolean;
  cut(input: Float32Array): Promise<Float32Array>;
  release(): Promise<void>;
}

/** The model of line drawings as the worker runs it: the lines of a picture of a size, on the GPU or not, and how its session ends. */
export interface RunningLiner {
  readonly gpu: boolean;
  draw(
    input: Float32Array,
    width: number,
    height: number,
  ): Promise<Float32Array>;
  release(): Promise<void>;
}

/** SAM as the worker runs it: its three masks of the object at a point of a picture, on the GPU or not, and how its sessions end. */
export interface RunningSam {
  readonly gpu: boolean;
  segment(input: Float32Array, point: [number, number]): Promise<Float32Array>;
  release(): Promise<void>;
}

/** Why SAM cut nothing out: it found nothing at the point. */
export const NOTHING_AT_POINT =
  "SAM found no object at the point: point at the middle of the object, or ask for the whole of it";

/** What the worker needs of its scope: the pixels of a picture, ISNet, the model of line drawings, SAM and TripoSR from their files. */
export interface Image3dWorker {
  readonly pixels: (src: string) => Promise<Pixels>;
  readonly cutter: (file: string) => Promise<RunningCutter>;
  readonly liner: (file: string) => Promise<RunningLiner>;
  readonly sam: (files: SamFiles) => Promise<RunningSam>;
  readonly triposr: (files: Image3dFiles) => Promise<RunningTriposr>;
  /** The grids of the field: TripoSR's own, unless a test makes them smaller. */
  readonly steps?: FieldSteps;
}

/**
 * The worker's answer to a message: what the background of the picture is, or its
 * model, its subject cut out first where a file of ISNet came, with each stage as it
 * comes; why not where it fails. The mesh moves to the page, not copied.
 */
export async function answerImage3d(
  message: Image3dMessage,
  worker: Image3dWorker,
  post: (reply: Image3dReply, transfer?: ArrayBuffer[]) => void,
): Promise<void> {
  try {
    const pixels = await worker.pixels(message.src);
    if (message.type === "check") {
      post({ type: "checked", background: backgroundOf(pixels) });
      return;
    }
    if (message.type === "mask") {
      const cutter = await worker.cutter(message.cutter);
      try {
        post({ type: "stage", stage: "cutting", gpu: cutter.gpu });
        post({ type: "masked", mask: await cutter.cut(cutoutInput(pixels)) });
      } finally {
        await cutter.release();
      }
      return;
    }
    if (message.type === "segment") {
      const sam = await worker.sam(message.files);
      try {
        post({ type: "stage", stage: "cutting", gpu: sam.gpu });
        const mask = samMask(
          await sam.segment(samInput(pixels), samPoint(message.point)),
          message.part,
        );
        post(
          mask
            ? { type: "masked", mask }
            : { type: "failed", why: NOTHING_AT_POINT },
        );
      } finally {
        await sam.release();
      }
      return;
    }
    if (message.type === "lines") {
      const liner = await worker.liner(message.model);
      try {
        post({ type: "drawing", gpu: liner.gpu });
        const { input, width, height } = linesInput(pixels);
        const drawn = linesPixels(
          await liner.draw(input, width, height),
          width,
          height,
          pixels.width,
          pixels.height,
        );
        post({ type: "drawn", pixels: drawn }, [
          drawn.rgba.buffer as ArrayBuffer,
        ]);
      } finally {
        await liner.release();
      }
      return;
    }
    let subject: Pixels | null;
    if (message.cutter) {
      const cutter = await worker.cutter(message.cutter);
      try {
        post({ type: "stage", stage: "cutting", gpu: cutter.gpu });
        subject = cutOut(pixels, await cutter.cut(cutoutInput(pixels)));
      } finally {
        await cutter.release();
      }
      if (!subject) {
        post({ type: "failed", why: NOTHING_CUT });
        return;
      }
    } else {
      subject = subjectOf(pixels);
      if (!subject) {
        post({ type: "failed", why: NO_SUBJECT });
        return;
      }
    }
    // Its weights go into the GPU or the WebAssembly first, which takes a moment.
    post({ type: "stage", stage: "loading", gpu: false });
    const triposr = await worker.triposr(message.files);
    try {
      const mesh = await pictureMesh(
        subject,
        triposr,
        (stage) => post({ type: "stage", ...stage, gpu: triposr.gpu }),
        worker.steps,
      );
      if (!mesh) {
        post({ type: "failed", why: NOTHING_SEEN });
        return;
      }
      post(
        {
          type: "done",
          positions: mesh.positions,
          triangles: mesh.triangles,
        },
        [
          mesh.positions.buffer as ArrayBuffer,
          mesh.triangles.buffer as ArrayBuffer,
        ],
      );
    } finally {
      await triposr.release();
    }
  } catch (error) {
    post({ type: "failed", why: (error as Error).message });
  }
}

/** TripoSR's files as the main process sent them, or why they didn't come. */
export function image3dFilesOf(
  sent: unknown,
): Image3dFiles | { readonly why: string } {
  const files = (sent ?? {}) as Record<string, unknown>;
  if (
    typeof files.graph === "string" &&
    typeof files.data === "string" &&
    typeof files.decoder === "string"
  ) {
    return { graph: files.graph, data: files.data, decoder: files.decoder };
  }
  return {
    why:
      typeof files.why === "string"
        ? files.why
        : "the main process gave no files of TripoSR",
  };
}

/** The file of ISNet as the main process sent it, or why it didn't come. */
export function cutterFileOf(
  sent: unknown,
): { readonly model: string } | { readonly why: string } {
  const files = (sent ?? {}) as Record<string, unknown>;
  if (typeof files.model === "string") {
    return { model: files.model };
  }
  return {
    why:
      typeof files.why === "string"
        ? files.why
        : "the main process gave no file of ISNet",
  };
}

/** The worker as the page holds it. */
export interface WorkerLike {
  postMessage(message: Image3dMessage): void;
  onmessage: ((event: { readonly data: Image3dReply }) => void) | null;
  /** A worker that stopped, as by an error that it didn't catch or too little memory. */
  onerror: ((event: { readonly message?: string }) => void) | null;
  terminate(): void;
}

/** What the page needs for a model: its worker, the files of ISNet and TripoSR from the main process, and where the stages go. */
export interface Image3dPage {
  readonly worker: () => WorkerLike;
  /** The file of ISNet, downloaded once by the main process; why not where it doesn't come. */
  readonly cutter: () => Promise<
    { readonly model: string } | { readonly why: string }
  >;
  /** The files, downloaded once by the main process; why not where they don't come. */
  readonly files: () => Promise<Image3dFiles | { readonly why: string }>;
  readonly progress: (progress: Image3dProgress) => void;
}

/** What the page needs for ISNet's mask of a picture: a worker, ISNet's file, and where it hears that ISNet is at work. */
export interface MaskPage {
  readonly worker: () => WorkerLike;
  /** The file of ISNet, downloaded once by the main process; why not where it doesn't come. */
  readonly cutter: Image3dPage["cutter"];
  /** ISNet cuts the subject out, on the GPU or not. */
  readonly cutting: (gpu: boolean) => void;
}

/** What precedes why ISNet didn't come, where a subject is to be cut out. */
export const NO_CUTTER =
  "ISNet, which cuts the subject out here on the computer, didn't come";

/**
 * ISNet's mask of the subject of a picture, the share of the subject in each pixel of
 * its square, by a worker of its own, which ends with it; why not, as words for the
 * agent, where none comes.
 */
export async function maskOf(
  src: string,
  page: MaskPage,
): Promise<Float32Array | string> {
  const file = await page.cutter();
  if ("why" in file) {
    return `${NO_CUTTER}: ${file.why}`;
  }
  return askedMask(page, { type: "mask", src, cutter: file.model }, "ISNet");
}

/**
 * The mask that a worker of its own answers a message with, by ISNet or by SAM, as it
 * says at work, which ends with it; why not, as words for the agent.
 */
async function askedMask(
  page: Pick<MaskPage, "worker" | "cutting">,
  message: Image3dMessage,
  model: string,
): Promise<Float32Array | string> {
  const worker = page.worker();
  try {
    const reply = await new Promise<Image3dReply>((resolve) => {
      worker.onmessage = (event) => {
        if (event.data.type === "stage") {
          page.cutting(event.data.gpu);
          return;
        }
        resolve(event.data);
      };
      worker.onerror = (event) =>
        resolve({
          type: "failed",
          why: `the worker of ${model} stopped: ${event.message || "it said not why"}`,
        });
      worker.postMessage(message);
    });
    if (reply.type === "masked") {
      return reply.mask;
    }
    return reply.type === "failed" ? reply.why : `${model} gave no mask`;
  } finally {
    worker.terminate();
  }
}

/** What the page needs for SAM's mask of an object: a worker, SAM's files, and where it hears that SAM is at work. */
export interface SegmentPage {
  readonly worker: () => WorkerLike;
  /** SAM's files, downloaded once by the main process; why not where they don't come. */
  readonly files: () => Promise<SamFiles | { readonly why: string }>;
  /** SAM cuts the object out, on the GPU or not. */
  readonly cutting: (gpu: boolean) => void;
}

/** What precedes why SAM didn't come. */
export const NO_SAM =
  "SAM, which cuts out the object at a point here on the computer, didn't come";

/**
 * SAM's mask of the object at a point of a picture, the share of the object in each
 * pixel of its square, by a worker of its own, which ends with it; why not, as words
 * for the agent, where none comes.
 */
export async function segmentOf(
  src: string,
  point: readonly [number, number],
  part: SamPart,
  page: SegmentPage,
): Promise<Float32Array | string> {
  const files = await page.files();
  if ("why" in files) {
    return `${NO_SAM}: ${files.why}`;
  }
  return askedMask(page, { type: "segment", src, files, point, part }, "SAM");
}

/** SAM's files as the main process sent them, or why they didn't come. */
export function samFilesOf(sent: unknown): SamFiles | { readonly why: string } {
  const files = (sent ?? {}) as Record<string, unknown>;
  if (typeof files.encoder === "string" && typeof files.decoder === "string") {
    return { encoder: files.encoder, decoder: files.decoder };
  }
  return {
    why:
      typeof files.why === "string"
        ? files.why
        : "the main process gave no files of SAM",
  };
}

/**
 * The model of the subject of a picture, as a GLB, made by a worker of its own, which
 * ends with it; why not, as words for the agent, where none comes.
 */
export async function makeImage3d(
  src: string,
  page: Image3dPage,
): Promise<Uint8Array | string> {
  const worker = page.worker();
  let next: ((reply: Image3dReply) => void) | null = null;
  worker.onmessage = (event) => {
    if (event.data.type === "stage") {
      const { type: _type, ...progress } = event.data;
      page.progress(progress);
      return;
    }
    next?.(event.data);
  };
  // A worker that stopped answers nothing more: the page says why at once, not when
  // the main process stops waiting.
  let stopped: string | null = null;
  worker.onerror = (event) => {
    stopped = `the worker of TripoSR stopped: ${event.message || "it said not why"}`;
    next?.({ type: "failed", why: stopped });
  };
  const ask = (message: Image3dMessage) =>
    new Promise<Image3dReply>((resolve) => {
      if (stopped) {
        resolve({ type: "failed", why: stopped });
        return;
      }
      next = resolve;
      worker.postMessage(message);
    });
  try {
    const checked = await ask({ type: "check", src });
    if (checked.type !== "checked") {
      return checked.type === "failed" ? checked.why : NO_SUBJECT;
    }
    // ISNet cuts out the subject of any picture whose background isn't clear, better
    // than a plain background is cleared, which shadows survive; where it doesn't
    // come, a plain one is cleared as before, and a photo makes no model.
    let cutter: string | null = null;
    if (checked.background !== "clear") {
      const file = await page.cutter();
      if ("model" in file) {
        cutter = file.model;
      } else if (checked.background === "busy") {
        return `${NEEDS_CUTTING}: ${file.why}`;
      }
    }
    const files = await page.files();
    if ("why" in files) {
      return files.why;
    }
    const made = await ask({ type: "run", src, files, cutter });
    if (made.type !== "done") {
      return made.type === "failed" ? made.why : NOTHING_SEEN;
    }
    return writeModel(
      { positions: made.positions, triangles: made.triangles },
      "glb",
    );
  } finally {
    worker.terminate();
  }
}

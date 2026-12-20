/**
 * Models of 3D of pictures here on the computer, which the main process asks the
 * window for: the page starts a worker of its own (image3d/index.ts), which asks first
 * whether the picture shows its subject alone, so that nothing downloads for a photo;
 * then the main process gets TripoSR's files, the first time from huggingface.co, and
 * the worker runs it, on the GPU where it can; its mesh comes back as a GLB. The side
 * of the worker is here too, as plain functions, so that the tests run both without
 * a worker and without the model.
 */
import {
  type FieldSteps,
  type Image3dStage,
  pictureMesh,
  subjectOf,
  type Triposr,
} from "../shared/crystal/image3d.ts";
import { writeModel } from "../shared/crystal/mesh.ts";
import type { Pixels } from "../shared/png.ts";

/** The addresses of TripoSR's files, as the app serves them from its folder of models. */
export interface Image3dFiles {
  readonly graph: string;
  readonly data: string;
  readonly decoder: string;
}

/** What the page sends its worker: whether a picture shows a subject alone, or its model with the files of TripoSR. */
export type Image3dMessage =
  | { readonly type: "check"; readonly src: string }
  | {
      readonly type: "run";
      readonly src: string;
      readonly files: Image3dFiles;
    };

/** How far the worker has come, and whether on the GPU. */
export type Image3dProgress = Image3dStage & { readonly gpu: boolean };

/** What the worker answers. */
export type Image3dReply =
  | { readonly type: "checked"; readonly subject: boolean }
  | ({ readonly type: "stage" } & Image3dProgress)
  | {
      readonly type: "done";
      readonly positions: Float32Array;
      readonly triangles: Uint32Array;
    }
  | { readonly type: "failed"; readonly why: string };

/** Why a picture makes no model here: TripoSR can't tell its subject from what is round it. */
export const NO_SUBJECT =
  "the picture doesn't show its subject alone: its background is neither clear nor of one colour, as in a photo. Make the picture with a clear background, remove a plain one with remove_background, or make the model with method online, whose service cuts the subject out itself";

/** Why a model came out empty. */
export const NOTHING_SEEN =
  "TripoSR found no body in the picture: give it a picture of one object, whole and seen from a little above, on a clear background";

/** TripoSR as the worker runs it: on the GPU or not, and how its sessions end. */
export interface RunningTriposr extends Triposr {
  readonly gpu: boolean;
  release(): Promise<void>;
}

/** What the worker needs of its scope: the pixels of a picture, and TripoSR from its files. */
export interface Image3dWorker {
  readonly pixels: (src: string) => Promise<Pixels>;
  readonly triposr: (files: Image3dFiles) => Promise<RunningTriposr>;
  /** The grids of the field: TripoSR's own, unless a test makes them smaller. */
  readonly steps?: FieldSteps;
}

/**
 * The worker's answer to a message: whether the picture shows a subject alone, or its
 * model, with each stage as it comes; why not where it fails. The mesh moves to the
 * page, not copied.
 */
export async function answerImage3d(
  message: Image3dMessage,
  worker: Image3dWorker,
  post: (reply: Image3dReply, transfer?: ArrayBuffer[]) => void,
): Promise<void> {
  try {
    const subject = subjectOf(await worker.pixels(message.src));
    if (message.type === "check") {
      post({ type: "checked", subject: subject !== null });
      return;
    }
    if (!subject) {
      post({ type: "failed", why: NO_SUBJECT });
      return;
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

/** The worker as the page holds it. */
export interface WorkerLike {
  postMessage(message: Image3dMessage): void;
  onmessage: ((event: { readonly data: Image3dReply }) => void) | null;
  /** A worker that stopped, as by an error that it didn't catch or too little memory. */
  onerror: ((event: { readonly message?: string }) => void) | null;
  terminate(): void;
}

/** What the page needs for a model: its worker, TripoSR's files from the main process, and where the stages go. */
export interface Image3dPage {
  readonly worker: () => WorkerLike;
  /** The files, downloaded once by the main process; why not where they don't come. */
  readonly files: () => Promise<Image3dFiles | { readonly why: string }>;
  readonly progress: (progress: Image3dProgress) => void;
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
    if (!checked.subject) {
      return NO_SUBJECT;
    }
    const files = await page.files();
    if ("why" in files) {
      return files.why;
    }
    const made = await ask({ type: "run", src, files });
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

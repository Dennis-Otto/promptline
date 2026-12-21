/**
 * A picture drawn again as clean lines here on the computer: the page gets the file of
 * the model of line drawings from the main process, a worker of its own runs it, and
 * the bar above the canvas shows it at work and how it ended.
 */
import type { DepthLook } from "../shared/depth-look.ts";
import type { Pixels } from "../shared/png.ts";
import type { Image3dReply, WorkerLike } from "./image3d.ts";

/** What precedes why the model of line drawings didn't come. */
export const NO_LINER =
  "The model of line drawings, which draws a picture as lines here on the computer, didn't come";

/** Why a line drawing came, but couldn't be put in the picture's place. */
export const NOT_PLACED =
  "the line drawing couldn't be made a picture, as CanvasKit didn't read it";

/** The file of the model of line drawings as the main process sent it, or why it didn't come. */
export function linesFileOf(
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
        : "the main process gave no file of the model of line drawings",
  };
}

/** What the page needs for a line drawing: a worker, the model's file, and where it hears that the model is at work. */
export interface LinesPage {
  readonly worker: () => WorkerLike;
  /** The file of the model, downloaded once by the main process; why not where it doesn't come. */
  readonly model: () => Promise<
    { readonly model: string } | { readonly why: string }
  >;
  /** The model draws, on the GPU or not. */
  readonly drawing: (gpu: boolean) => void;
}

/**
 * The lines of a picture, in grey on white, by a worker of its own, which ends with
 * them; why not, as words for the agent, where none come.
 */
export async function lineDrawingOf(
  src: string,
  page: LinesPage,
): Promise<Pixels | string> {
  const file = await page.model();
  if ("why" in file) {
    return `${NO_LINER}: ${file.why}`;
  }
  const worker = page.worker();
  try {
    const reply = await new Promise<Image3dReply>((resolve) => {
      worker.onmessage = (event) => {
        if (event.data.type === "drawing") {
          page.drawing(event.data.gpu);
          return;
        }
        resolve(event.data);
      };
      worker.onerror = (event) =>
        resolve({
          type: "failed",
          why: `the worker of the model of line drawings stopped: ${event.message || "it said not why"}`,
        });
      worker.postMessage({ type: "lines", src, model: file.model });
    });
    if (reply.type === "drawn") {
      return reply.pixels;
    }
    return reply.type === "failed"
      ? reply.why
      : "the model of line drawings gave no lines";
  } finally {
    worker.terminate();
  }
}

/** What a line drawing takes: its lines, the picture made of them, and the bar. */
export interface LinesWork<Made> {
  readonly lines: () => Promise<Pixels | string>;
  /** The picture made of the lines, engraved again where it was engraved; null where CanvasKit can't. */
  readonly made: (pixels: Pixels) => Promise<Made | null>;
  readonly shown: (look: DepthLook) => void;
}

/**
 * The picture made of its line drawing, with the bar's look of how it ended; why not,
 * as words for the agent, where none came.
 */
export async function drawnBy<Made>(
  work: LinesWork<Made>,
): Promise<{ readonly made: Made } | { readonly why: string }> {
  const lines = await work.lines();
  const made = typeof lines === "string" ? null : await work.made(lines);
  if (!made) {
    const why = typeof lines === "string" ? lines : NOT_PLACED;
    work.shown({ kind: "lines-failed", why });
    return { why };
  }
  work.shown({ kind: "lines-done" });
  return { made };
}

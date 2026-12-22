/**
 * A picture made larger and sharp, for upscale_picture of the chat: the model,
 * Real-ESRGAN, is downloaded at the first one and the window runs it in a worker, tile
 * by tile, as the bar above the canvas shows; where it can't come, as offline, the
 * window makes the picture larger by Lanczos instead and says so. The picture keeps its
 * size in mm, and the change is one step. The inspector offers "Bring to 500 PPI"
 * instead (picture-ppi.ts), which runs the same model.
 */
import type { DepthLook } from "../shared/depth-look.ts";
import { type Document, DocumentError } from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import { objectSharpness } from "../shared/document/sharpness.ts";
import { DepthModelError } from "./depth-model.ts";
import type { AskGeometry } from "./geometry.ts";
import { stillAsRead } from "./mcp/asked.ts";

/** What making a picture sharper needs of the app: the drawing, the window and the model. */
export interface UpscaleHost {
  readonly history: { readonly document: Document };
  /** The window, which runs the model and makes the step. */
  readonly geometry?: AskGeometry | undefined;
  /** The model, downloaded at its first use; without it, Lanczos makes the picture larger. */
  readonly upscaleModel?:
    | {
        bytes(
          progress: (received: number, total: number) => void,
        ): Promise<unknown>;
      }
    | undefined;
  /** Shows the window how it comes along, in the bar of depth maps. */
  readonly showDepth?: ((look: DepthLook | null) => void) | undefined;
}

/** A call to make a picture sharper: which, and how many times larger. */
export interface UpscaleAsk {
  readonly id: string;
  readonly factor?: number | undefined;
}

/** What a call gives: the picture, the factor, how it was made, and why without the model. */
export interface Upscaled {
  readonly id: string;
  readonly factor: number;
  readonly method: "model" | "local";
  readonly why?: string;
}

/**
 * Makes a picture larger and sharp: by as much as asked, else as much as its size on
 * the drawing needs, else twice; `commit` makes it a step.
 */
export async function upscalePicture(
  host: UpscaleHost,
  ask: UpscaleAsk,
  commit: (label: string, operations: Operation[]) => void,
): Promise<Upscaled> {
  const document = host.history.document;
  const picture = document.objects[ask.id];
  if (picture?.kind !== "image") {
    throw new DocumentError(
      `${ask.id} is no picture of the drawing: name a picture by its id.`,
    );
  }
  if (picture.unscaled !== undefined) {
    throw new DocumentError(
      `${picture.name} keeps 500 pixels per inch of its size, made sharp from the picture that it came as whenever its size changes: it needs no more.`,
    );
  }
  const geometry = host.geometry;
  if (!geometry) {
    throw new DocumentError(
      "This takes the window of Promptline, which makes the picture larger.",
    );
  }
  const sharpness = objectSharpness(document, ask.id);
  const factor =
    ask.factor ?? (sharpness?.coarse ? sharpness.factor : undefined) ?? 2;
  let method: Upscaled["method"] = "local";
  let why: string | undefined;
  if (host.upscaleModel) {
    try {
      await host.upscaleModel.bytes((received, total) =>
        host.showDepth?.({ kind: "upscale-download", received, total }),
      );
      method = "model";
    } catch (error) {
      if (!(error instanceof DepthModelError)) {
        throw error;
      }
      why = error.message;
    }
  }
  const asked = host.history.document;
  const answer = await geometry(
    { kind: "upscale", ids: [ask.id], factor, method },
    asked,
  );
  if (!answer || "unavailable" in answer) {
    host.showDepth?.({ kind: "failed", reason: "window" });
    throw new DocumentError(
      `The window made the picture no larger${answer ? `: ${answer.unavailable}` : ", as it couldn't read the picture"}.`,
    );
  }
  try {
    stillAsRead(host, asked, [ask.id]);
    commit(answer.label, [...answer.operations]);
  } catch (error) {
    // Refused, as where the user cropped it meanwhile or stopped: the bar goes.
    host.showDepth?.(null);
    throw error;
  }
  host.showDepth?.({ kind: "upscaled", id: ask.id, factor, method });
  return { id: ask.id, factor, method, ...(why ? { why } : {}) };
}

/**
 * Depth maps, for the button of the window and for make_depth_map of the chat alike:
 * here on the computer, the model is downloaded at the first one and the window
 * estimates the depth in a worker; with the picture model, a job of pictures draws it
 * in the background, as generate_pictures does, and the depth map follows when it is
 * done. The window shows each stage above the canvas, and the map is one step.
 */

import type { DepthFailure, DepthLook } from "../shared/depth-look.ts";
import { DEPTH_PROMPT, depthTarget } from "../shared/document/depth.ts";
import {
  type DepthMethod,
  type Document,
  DocumentError,
  type Picture,
} from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import type { PictureModel } from "../shared/settings.ts";
import { DepthModelError } from "./depth-model.ts";
import type { AskGeometry } from "./geometry.ts";
import type { Made, PictureJobs } from "./picture-jobs.ts";
import { pictureUrl } from "./pictures.ts";

/** What a depth map needs of the app: the drawing, the window, the model and the picture model. */
export interface DepthHost {
  readonly history: { readonly document: Document };
  /** The window, which estimates the depth and makes the step. */
  readonly geometry?: AskGeometry | undefined;
  /** The model of depth maps, downloaded at its first use; without it, only the picture model makes them. */
  readonly depthModel?:
    | {
        bytes(
          progress: (received: number, total: number) => void,
        ): Promise<unknown>;
      }
    | undefined;
  /** New pictures from the picture model, as generate_pictures makes them. */
  readonly generate?:
    | ((
        prompt: string,
        count: number,
        from: readonly string[],
      ) => Promise<Made>)
    | undefined;
  /** The pictures made in the background, whose job the chat shows as it runs. */
  readonly pictureJobs?: PictureJobs | undefined;
  /** The bytes of a picture that the picture model made, by its file. */
  readonly attachment?: ((file: string) => Uint8Array) | undefined;
  /** The picture model that the user chose, off where none. */
  readonly pictureModel?: (() => PictureModel) | undefined;
  /** Shows the window how the depth map comes along; null hides it. */
  readonly showDepth?: ((look: DepthLook | null) => void) | undefined;
  /** The time now, in ms since 1970. */
  readonly now?: (() => number) | undefined;
}

/** A call for a depth map: of which picture, how, and whether near is black. */
export interface DepthAsk {
  readonly id: string;
  readonly method?: DepthMethod | undefined;
  readonly invert?: boolean | undefined;
}

/** What a call gives: the depth map, or the job of the picture model that draws it. */
export type DepthMade =
  | { readonly id: string; readonly method: DepthMethod }
  | { readonly job: string; readonly from: string };

/** What a picture made by the picture model is said to be, where it made none. */
const PICTURE_ROUTE =
  "make_depth_map with method local makes the depth map here on the computer, without the picture model.";

/** A failure as the window shows it and the agent reads it. */
function failed(
  host: DepthHost,
  reason: DepthFailure,
  message: string,
  why?: string,
): DocumentError {
  host.showDepth?.({ kind: "failed", reason, ...(why ? { why } : {}) });
  return new DocumentError(message);
}

/** Any other error, such as a full disk or a step that the drawing refuses, which the window shows as well. */
function brokeOff(host: DepthHost, error: unknown): DocumentError {
  const { message } = error as Error;
  return failed(host, "broke", message, message);
}

/**
 * Makes a depth map of a picture, right above it, or a new one in the place of a depth
 * map that the call names, made the way it says, here on the computer unless it says
 * the picture model; `commit` makes it a step. The picture model answers with its job
 * at once, and the depth map follows when the job is done.
 */
export async function makeDepthMap(
  host: DepthHost,
  ask: DepthAsk,
  commit: (label: string, operations: Operation[]) => void,
): Promise<DepthMade> {
  const document = host.history.document;
  const target = depthTarget(document, ask.id);
  if ("why" in target) {
    throw new DocumentError(target.why);
  }
  const geometry = host.geometry;
  if (!geometry) {
    throw new DocumentError(
      "This takes the window of Promptline, which makes the depth map.",
    );
  }
  const method = ask.method ?? "local";
  // Inverted as asked, else as the depth map made again was.
  const invert = ask.invert ?? target.invert;
  /** Asks the window for the step, and makes it one; the id of the depth map. */
  const place = async (drawn?: string): Promise<DepthMade> => {
    const now = host.history.document;
    const again = depthTarget(now, target.replace ?? target.from);
    if ("why" in again) {
      throw failed(host, "gone", again.why);
    }
    const answer = await geometry(
      {
        kind: "depth",
        ids: [again.from],
        method,
        invert,
        ...(drawn ? { drawn } : {}),
        ...(again.replace ? { replace: again.replace } : {}),
      },
      now,
    );
    if (!answer || "unavailable" in answer) {
      throw failed(
        host,
        "window",
        `The window made no depth map${answer ? `: ${answer.unavailable}` : ", as it couldn't read the picture"}.`,
      );
    }
    try {
      commit(answer.label, [...answer.operations]);
    } catch (error) {
      throw brokeOff(host, error);
    }
    const added = answer.operations.flatMap((operation) =>
      operation.type === "add-object" ? [operation.object.id] : [],
    );
    const id = again.replace ?? (added[0] as string);
    host.showDepth?.({ kind: "done", id, method });
    return { id, method };
  };
  if (method === "local") {
    const model = host.depthModel;
    if (!model) {
      throw new DocumentError(
        "This client has no model of depth maps: only Promptline keeps one; method picture-model makes it with the picture model.",
      );
    }
    try {
      await model.bytes((received, total) =>
        host.showDepth?.({ kind: "download", received, total }),
      );
    } catch (error) {
      throw error instanceof DepthModelError
        ? failed(host, error.reason, error.message)
        : brokeOff(host, error);
    }
    host.showDepth?.({ kind: "estimating" });
    return place();
  }
  const generate = host.generate;
  const read = host.attachment;
  if (!(generate && read)) {
    throw new DocumentError(
      `This client has no picture model: only the chat of Promptline has one. ${PICTURE_ROUTE}`,
    );
  }
  if (host.pictureModel?.() === "off") {
    throw failed(
      host,
      "picture-off",
      `The picture model is off: the user chooses one under the chat. ${PICTURE_ROUTE}`,
    );
  }
  const picture = document.objects[target.from] as Picture;
  const make = () =>
    generate(DEPTH_PROMPT, 1, [picture.original ?? picture.src]);
  /** The depth map from what the picture model made; why not, where it made none. */
  const drawn = async (made: Made): Promise<DepthMade> => {
    if ("why" in made) {
      throw failed(
        host,
        "picture",
        `The picture model made no depth map: ${made.why} ${PICTURE_ROUTE}`,
        made.why,
      );
    }
    let src: string;
    try {
      src = pictureUrl(read(made.files[0] as string));
    } catch (error) {
      throw brokeOff(host, error);
    }
    return place(src);
  };
  host.showDepth?.({ kind: "drawing", started: (host.now ?? Date.now)() });
  if (host.pictureJobs) {
    const job = host.pictureJobs.start(1, make, (made) => {
      // The window shows why, where it fails; the job is over then.
      drawn(made).catch(() => {});
    });
    return { job, from: target.from };
  }
  return drawn(await make());
}

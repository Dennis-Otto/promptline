/**
 * Models of 3D of pictures, for add_3d_model and for the button of the inspector
 * alike: here on the computer by TripoSR, which the window's worker runs, on the GPU
 * where it can, after ISNet cut the subject out of a photo, their files downloaded
 * once by the main process; or online by TRELLIS
 * on fal.ai with the user's own key, the picture uploaded to fal.ai. Either way a GLB
 * of the subject, closed on every side. The window shows each stage above the canvas.
 */
import type { Image3dStage } from "../shared/crystal/image3d.ts";
import type { DepthLook } from "../shared/depth-look.ts";
import { DocumentError } from "../shared/document/model.ts";
import type { Unavailable } from "./page.ts";

/** How a model of a picture is made: here on the computer, or online. */
export const IMAGE3D_METHODS = ["local", "online"] as const;
export type Image3dMethod = (typeof IMAGE3D_METHODS)[number];

/** What a model of a picture needs of the app. */
export interface Image3dHost {
  /** The window, which makes the model here on the computer: the GLB, or why not. */
  readonly window?:
    | ((src: string) => Promise<Uint8Array | Unavailable>)
    | undefined;
  /** The user's key of fal.ai; null where none is saved. */
  readonly falKey?: (() => string | null) | undefined;
  /** TRELLIS on fal.ai with a key: the GLB of a picture, as a data URL. */
  readonly online?:
    | ((key: string, picture: string) => Promise<Uint8Array>)
    | undefined;
  /** The picture as it goes to fal.ai, no larger than the model sees it. */
  readonly shrink?: ((picture: string) => string) | undefined;
  /** Shows the window how the model comes along; null hides it. */
  readonly showDepth?: ((look: DepthLook | null) => void) | undefined;
  /** The time now, in ms since 1970. */
  readonly now?: (() => number) | undefined;
}

/** The pixels on the longer side of a picture that goes to fal.ai: TRELLIS sees it smaller still. */
export const FAL_PIXELS = 1024;

/** How long the window may be quiet while it makes a model, in ms: it says that it is at work every few seconds. */
export const IMAGE3D_QUIET = 60_000;

/** How long the window has at most for a model, the download of TripoSR included, in ms: less than the 15 minutes that an agent waits for a tool. */
export const IMAGE3D_LONGEST = 14 * 60_000;

/** A stage that the window sent, where it is one. */
export function stageOf(
  sent: unknown,
): (Image3dStage & { readonly gpu: boolean }) | null {
  const stage = (sent ?? {}) as Record<string, unknown>;
  const gpu = stage.gpu === true;
  if (
    stage.stage === "loading" ||
    stage.stage === "cutting" ||
    stage.stage === "seeing"
  ) {
    return { stage: stage.stage, gpu };
  }
  return stage.stage === "shaping" &&
    typeof stage.share === "number" &&
    stage.share >= 0 &&
    stage.share <= 1
    ? { stage: "shaping", share: stage.share, gpu }
    : null;
}

/** What the bar shows of a stage of the window's worker, on the GPU or not. */
export function model3dLook(
  stage: Image3dStage & { readonly gpu: boolean },
): DepthLook {
  return {
    kind: "model3d",
    stage: stage.stage,
    share: stage.stage === "shaping" ? stage.share : 0,
    gpu: stage.gpu,
  };
}

/**
 * The model of the subject of a picture, a data URL, as a GLB, made as `method` says;
 * a DocumentError says why not, and the bar shows it.
 */
export async function image3dOf(
  host: Image3dHost,
  src: string,
  method: Image3dMethod,
): Promise<Uint8Array> {
  const failed = (why: string) => {
    host.showDepth?.({ kind: "model3d-failed", why });
    return new DocumentError(why);
  };
  if (method === "online") {
    const key = host.falKey?.() ?? null;
    if (!(host.online && key)) {
      throw new DocumentError(
        "A model online takes the user's own key of fal.ai, which they save in Settings > Pictures; without one, make the model with method local, here on the computer.",
      );
    }
    host.showDepth?.({
      kind: "model3d-online",
      started: (host.now ?? Date.now)(),
    });
    let glb: Uint8Array;
    try {
      glb = await host.online(key, host.shrink?.(src) ?? src);
    } catch (error) {
      throw failed((error as Error).message);
    }
    host.showDepth?.({ kind: "model3d-done", method });
    return glb;
  }
  if (!host.window) {
    throw new DocumentError(
      "This client makes no models of pictures here on the computer: only the window of Promptline runs TripoSR; method online makes it with fal.ai.",
    );
  }
  host.showDepth?.({
    kind: "model3d",
    stage: "starting",
    share: 0,
    gpu: false,
  });
  const made = await host.window(src);
  if ("unavailable" in made) {
    throw failed(`The window made no model: ${made.unavailable}.`);
  }
  host.showDepth?.({ kind: "model3d-done", method });
  return made;
}

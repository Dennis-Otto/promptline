/**
 * The background of a picture removed in the window, as remove_background, the button
 * of the inspector and the silhouette of vectorize_picture ask: a plain one cleared at
 * once, from the edges inwards, and the subject of any other, as of a photo, cut out by
 * ISNet here on the computer, as the method says. The window gives the work itself,
 * its pictures off the page and ISNet's mask from its worker, and the bar above the
 * canvas shows how ISNet comes along.
 */

import type { DepthLook } from "../shared/depth-look.ts";
import type { BackgroundMethod } from "../shared/document/background.ts";
import type { Remade } from "./picture-work.ts";

/** What removing a background needs of the window. */
export interface BackgroundWork {
  /**
   * Where the background is clear already, as SAM, ISNet or a PNG left it: "clear", or
   * the silhouette of its own clear pixels where one was asked; null where it isn't.
   */
  readonly kept: () => Promise<Remade | "clear" | null>;
  /** The picture with its plain background clear; null where its edge shows no one colour. */
  readonly plain: () => Promise<Remade | null>;
  /** ISNet's mask of the subject of the picture, or why none came. */
  readonly mask: () => Promise<Float32Array | string>;
  /** The picture cut to the mask; null where no pixel of it is the subject. */
  readonly subject: (mask: Float32Array) => Promise<Remade | null>;
  /** Shows above the canvas how ISNet came along. */
  readonly shown: (look: DepthLook) => void;
}

/** Why ISNet cut nothing out of a picture. */
export const NOTHING_FOUND =
  "ISNet found no subject in the picture to cut out: give it one whose subject stands out from what is round it";

/**
 * The picture with its background gone, as the method says, and how: plain, by ISNet,
 * or kept as it is where it is clear already, so that no model cuts out again what
 * another cut out; why not, as words for the agent, where ISNet didn't come or found
 * nothing; null where a plain background was asked for and there is none.
 */
export async function clearedBy(
  method: BackgroundMethod,
  work: BackgroundWork,
): Promise<
  | { readonly made: Remade; readonly by: "plain" | "subject" | "kept" }
  | { readonly kept: true }
  | { readonly why: string }
  | null
> {
  if (method !== "plain") {
    const kept = await work.kept();
    if (kept === "clear") {
      return { kept: true };
    }
    if (kept) {
      return { made: kept, by: "kept" };
    }
  }
  if (method !== "subject") {
    const plain = await work.plain();
    if (plain || method === "plain") {
      return plain && { made: plain, by: "plain" };
    }
  }
  const mask = await work.mask();
  const made = typeof mask === "string" ? null : await work.subject(mask);
  if (!made) {
    const why = typeof mask === "string" ? mask : NOTHING_FOUND;
    work.shown({ kind: "cutout-failed", why });
    return { why };
  }
  work.shown({ kind: "cutout-done" });
  return { made, by: "subject" };
}

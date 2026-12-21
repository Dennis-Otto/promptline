/**
 * The object at a point of a picture cut out here on the computer: SAM's mask of it,
 * the picture cut to that mask, and the bar's look of how it ended.
 */
import type { DepthLook } from "../shared/depth-look.ts";

/** Why SAM's mask came, but cut nothing out of the picture. */
export const NOTHING_LEFT =
  "the object that SAM found couldn't be cut out of the picture, as CanvasKit didn't read it, or nothing of it showed";

/** What a cut-out object takes: SAM's mask, the picture cut to it, and the bar. */
export interface SegmentWork<Made> {
  readonly mask: () => Promise<Float32Array | string>;
  /** The picture cut to the mask, engraved again where it was engraved; null where nothing came. */
  readonly cut: (mask: Float32Array) => Promise<Made | null>;
  readonly shown: (look: DepthLook) => void;
}

/**
 * The picture with the object alone, with the bar's look of how it ended; why not, as
 * words for the agent, where nothing came.
 */
export async function segmentedBy<Made>(
  work: SegmentWork<Made>,
): Promise<{ readonly made: Made } | { readonly why: string }> {
  const mask = await work.mask();
  const made = typeof mask === "string" ? null : await work.cut(mask);
  if (!made) {
    const why = typeof mask === "string" ? mask : NOTHING_LEFT;
    work.shown({ kind: "segment-failed", why });
    return { why };
  }
  work.shown({ kind: "segment-done" });
  return { made };
}

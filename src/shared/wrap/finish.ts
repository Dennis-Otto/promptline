/**
 * The steps of a picture that goes all the way round a cup, each from pixels to pixels,
 * as the thread of the long work runs them: what comes from outside made ready, the ends
 * joined here, the ask of a bridge, the bridge laid in, and the picture for the cup.
 */
import { clearedBackground } from "../document/background.ts";
import { opaque } from "../document/sharp-upscale.ts";
import type { RegionEdit } from "../drafts.ts";
import { type PictureShape, SHAPE_PIXELS } from "../picture-styles.ts";
import type { Pixels } from "../png.ts";
import { resized } from "../region-edit.ts";
import {
  bridgeCanvas,
  bridgedBy,
  cupPicture,
  type Ring,
  ringHere,
  shownOf,
} from "./make.ts";

/** The longest side of a picture that is joined, in pixels: a photo of a camera is made as small, which a cup still shows sharp. */
export const MOST_PIXELS = 3072;

/** A picture that goes round, and the share of the height of the picture it was made from that shows on the cup. */
export interface Wrapped {
  readonly ring: Ring;
  readonly shown: number;
}

/** A picture at most MOST_PIXELS on its longer side. */
function small(picture: Pixels): Pixels {
  const scale = MOST_PIXELS / Math.max(picture.width, picture.height);
  return scale >= 1
    ? picture
    : resized(
        picture,
        Math.round(picture.width * scale),
        Math.round(picture.height * scale),
      );
}

/** The picture on white, as the picture model sees it, which knows no clear pixels. */
function onWhite(picture: Pixels): Pixels {
  if (opaque(picture)) {
    return picture;
  }
  const rgba = new Uint8Array(picture.rgba.length);
  for (let at = 0; at < rgba.length; at += 4) {
    const alpha = picture.rgba[at + 3] as number;
    for (let channel = at; channel < at + 3; channel += 1) {
      rgba[channel] = Math.round(
        ((picture.rgba[channel] as number) * alpha) / 255 + 255 - alpha,
      );
    }
    rgba[at + 3] = 255;
  }
  return { ...picture, rgba };
}

/** The ends of a picture joined here, for a cup whose way round is so many times its height; and whether the picture has clear parts. */
export function wrapHere(
  picture: Pixels,
  ratio: number,
): Wrapped & { readonly clear: boolean } {
  const from = small(picture);
  const ring = ringHere(from, ratio);
  return { ring, shown: shownOf(from, ring, ratio), clear: !opaque(from) };
}

/** What the picture model is asked for the bridge between the ends of a picture, in its own pixels. */
export function wrapBridge(
  picture: Pixels,
  ratio: number,
): { readonly edit: RegionEdit; readonly shape: PictureShape } {
  const { canvas, region, plan } = bridgeCanvas(onWhite(small(picture)), ratio);
  const { width, height } = SHAPE_PIXELS[plan.shape];
  // The gap runs from the top to the bottom, so that one row tells every one.
  const row = Float32Array.from(
    { length: width },
    (_, x) => region[Math.floor(((x + 0.5) * canvas.width) / width)] as number,
  );
  const gap = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    gap.set(row, y * width);
  }
  return {
    shape: plan.shape,
    edit: { original: resized(canvas, width, height), region: gap },
  };
}

/** The picture with the bridge that the model made. */
export function wrapBridged(
  picture: Pixels,
  made: Pixels,
  ratio: number,
): Wrapped {
  const from = onWhite(small(picture));
  const ring = bridgedBy(from, bridgeCanvas(from, ratio), made);
  return { ring, shown: shownOf(from, ring, ratio) };
}

/**
 * The picture as the cup takes it, begun on its back or cut out behind its handle; with
 * its plain ground at the top and the bottom made clear where asked, all the way round,
 * so that nothing of a flowing edge ends where the picture does.
 */
export function wrapFinished(
  ring: Ring,
  ratio: number,
  handle: number,
  clear: boolean,
): Pixels {
  const picture = cupPicture(ring, ratio, handle);
  const { width, height } = picture;
  const cleared = clear
    ? clearedBackground(picture.rgba, width, height, undefined, true)
    : null;
  return cleared ? { width, height, rgba: cleared.rgba } : picture;
}

/**
 * Bleed for what is printed and cut: the print reaches a little beyond the line that
 * cuts it, so that no white rim shows where the knife runs a little off the print. A
 * picture's edge pixels are carried outward, each clear pixel within reach taking the
 * colour of the nearest one that shows, on a picture grown by the reach on each side;
 * the shapes that the C1 prints take xTool Studio's own bleed (c1-tools.ts). Plain
 * functions, so that the window and the chat bleed alike.
 */
import { boxOfIds } from "./measure.ts";
import type { Document, Id, Picture } from "./model.ts";
import type { ObjectPatch, Operation } from "./operations.ts";
import { maskOf } from "./trace.ts";

/** How far a sticker's print reaches beyond its cut, in mm, unless given. */
export const DEFAULT_BLEED = 1;

/** The farthest bleed, in mm. */
export const MAX_BLEED = 5;

/** The most pixels that a picture grows by on each side. */
export const MAX_BLEED_PIXELS = 600;

/** Pixels in RGBA, row by row. */
export interface BledPixels {
  readonly rgba: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/**
 * The pixels grown by `reach` on each side, what shows carried outward: each pixel
 * that shows nothing within `reach` steps of one that shows, across or down or along a
 * diagonal, takes the colour of the nearest, opaque; the others stay as they are, and
 * the new rim clear where nothing reaches it.
 */
export function bleedPixels(
  rgba: Uint8Array,
  width: number,
  height: number,
  reach: number,
): BledPixels {
  const mask = maskOf(rgba, width, height);
  const wide = width + 2 * reach;
  const high = height + 2 * reach;
  const out = new Uint8Array(wide * high * 4);
  // Where each pixel of the grown picture takes its colour from: -1 for none yet.
  const from = new Int32Array(wide * high).fill(-1);
  let front: number[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      const to = (y + reach) * wide + x + reach;
      out.set(rgba.subarray(at * 4, at * 4 + 4), to * 4);
      if (mask[at]) {
        from[to] = to;
        front.push(to);
      }
    }
  }
  // Step by step outward, as far as the reach, each pixel reached once.
  for (let step = 0; step < reach && front.length > 0; step += 1) {
    const next: number[] = [];
    for (const at of front) {
      const x = at % wide;
      const y = (at - x) / wide;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          // The picture grew by the reach on each side, so no step leaves it.
          const near = (y + dy) * wide + x + dx;
          if (from[near] !== -1) {
            continue;
          }
          const source = from[at] as number;
          from[near] = source;
          out.set(out.subarray(source * 4, source * 4 + 3), near * 4);
          out[near * 4 + 3] = 255;
          next.push(near);
        }
      }
    }
    front = next;
  }
  return { rgba: out, width: wide, height: high };
}

/** How many pixels of a picture of this many pixels across a reach in mm takes, at most MAX_BLEED_PIXELS. */
export function bleedReach(
  picture: Picture,
  pixels: number,
  reach: number,
): number {
  return Math.min(
    MAX_BLEED_PIXELS,
    Math.ceil((reach * pixels) / picture.width),
  );
}

/**
 * The change of a picture grown by `pixels` on each side of its `own` pixels across,
 * its new pixels `src`: as much larger in mm, its corner as far out, the reach in mm
 * kept, and the picture that it came from let go of, as its pixels are others now.
 */
export function bledPatch(
  picture: Picture,
  own: { readonly width: number; readonly height: number },
  pixels: number,
  src: string,
): ObjectPatch {
  const [a, b, c, d, e, f] = picture.transform;
  const [across, down] = [
    (pixels * picture.width) / own.width,
    (pixels * picture.height) / own.height,
  ];
  return {
    src,
    width: picture.width + 2 * across,
    height: picture.height + 2 * down,
    transform: [
      a,
      b,
      c,
      d,
      e - a * across - c * down,
      f - b * across - d * down,
    ],
    bleed: (picture.bleed ?? 0) + across,
    unscaled: undefined,
    original: undefined,
  };
}

/** Whether a picture takes a bleed: one that is printed, not engraved, cut to no part, and not bled yet. */
export function bleeds(picture: Picture): boolean {
  return (
    picture.raster === undefined &&
    picture.depth === undefined &&
    picture.clip === undefined &&
    picture.bleed === undefined
  );
}

/** The step that grows the pictures by their new pixels, as bledPatch makes them; null for none. */
export function bleedEdit(
  document: Document,
  patches: ReadonlyMap<Id, ObjectPatch>,
): { label: string; operations: Operation[] } | null {
  const operations: Operation[] = [...patches]
    .filter(([id]) => document.objects[id]?.kind === "image")
    .map(([id, patch]) => ({ type: "update-object", id, patch }));
  return operations.length === 0
    ? null
    : {
        label: `Let ${operations.length} picture(s) bleed`,
        operations,
      };
}

/**
 * How far the cut of a sticker lies beyond its pictures, in mm: the most that the box
 * of its contours reaches beyond the box of its pictures on a side, 0 where it doesn't
 * or the sticker has no picture.
 */
export function stickerGap(
  document: Document,
  sticker: {
    readonly objects: readonly Id[];
    readonly contours: readonly Id[];
  },
): number {
  const pictures = boxOfIds(
    document,
    sticker.objects.filter((id) => document.objects[id]?.kind === "image"),
  );
  const contours = boxOfIds(document, sticker.contours);
  return pictures && contours
    ? Math.max(
        0,
        pictures.x - contours.x,
        pictures.y - contours.y,
        contours.x + contours.width - pictures.x - pictures.width,
        contours.y + contours.height - pictures.y - pictures.height,
      )
    : 0;
}

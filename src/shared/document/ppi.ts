/**
 * Pictures at 500 pixels per inch of the size that they lie at on the drawing, about
 * 19.7 pixels per mm, so that the same settings of an engraving give the same result
 * on every picture and at every size. A generated picture keeps the picture that it
 * came as, and is made again from it whenever its size changes: larger by the model
 * that makes pictures sharp, then to the exact pixels by Lanczos; smaller by Lanczos
 * alone. Plain functions on pixels in RGBA, for the window, the main process and the
 * tests; the window runs the heavy ones in a worker.
 */
import { bytesBase64 } from "../base64.ts";
import type { Pixels } from "../png.ts";
import { engravingSize } from "./dither.ts";
import type { Document, DrawObject, Id, Picture } from "./model.ts";
import type { Operation } from "./operations.ts";
import {
  MODEL_SCALE,
  opaque,
  placeModelTiles,
  type RunTile,
} from "./sharp-upscale.ts";

export { opaque };

/** The pixels per inch of a picture that keeps them, at the size that it lies at. */
export const PICTURE_PPI = 500;

/**
 * The most pixels of a picture at 500 pixels per inch, which the window still makes
 * and a project file still holds: the bed of the X1 whole, 400 × 300 mm, has fewer. A
 * larger picture gets as many as this, in its proportions.
 */
export const MOST_PPI_PIXELS = 50_000_000;

/** How much larger than its own a picture must become before the model makes it so, rather than Lanczos alone. */
export const MODEL_FROM = 1.05;

/** The size of a picture on the drawing in mm, along its own sides, as its transform scales it. */
export function placedMm(picture: Picture): { width: number; height: number } {
  const [a, b, c, d] = picture.transform;
  return {
    width: picture.width * Math.hypot(a, b),
    height: picture.height * Math.hypot(c, d),
  };
}

/**
 * The pixels of a picture at 500 pixels per inch of the size that it lies at, fewer in
 * its proportions where they would be more than MOST_PPI_PIXELS; at least one a side.
 */
export function ppiSize(picture: Picture): { width: number; height: number } {
  const mm = placedMm(picture);
  let width = (mm.width / 25.4) * PICTURE_PPI;
  let height = (mm.height / 25.4) * PICTURE_PPI;
  if (width * height > MOST_PPI_PIXELS) {
    const share = Math.sqrt(MOST_PPI_PIXELS / (width * height));
    width *= share;
    height *= share;
  }
  return {
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
  };
}

/** The pixels per inch of a picture with these pixels at the size that it lies at, the coarser way. */
export function ppiOf(
  picture: Picture,
  pixels: { readonly width: number; readonly height: number },
): number {
  const mm = placedMm(picture);
  return Math.round(
    Math.min(
      (pixels.width * 25.4) / mm.width,
      (pixels.height * 25.4) / mm.height,
    ),
  );
}

/** Whether pixels are those of a picture at 500 pixels per inch of its size, to a pixel either way. */
export function atPpi(
  picture: Picture,
  pixels: { readonly width: number; readonly height: number },
): boolean {
  const aim = ppiSize(picture);
  return (
    Math.abs(pixels.width - aim.width) <= 1 &&
    Math.abs(pixels.height - aim.height) <= 1
  );
}

/**
 * A picture as it came, before an engraving made it into dots and before it was brought
 * to 500 pixels per inch: what a model takes that sees it, reads it or starts from it.
 */
export function asItCame(picture: Picture): string {
  return picture.unscaled ?? picture.original ?? picture.src;
}

/** Whether a picture keeps 500 pixels per inch of its size, as one that keeps the picture it came as. */
export function keptAtPpi(object: DrawObject | undefined): boolean {
  return object?.kind === "image" && object.unscaled !== undefined;
}

/** Pixels of a picture, as a reader of a data URL gives them. */
type PixelsOf = (src: string) => { width: number; height: number } | null;

/**
 * The pixels that ppiStale read of each picture, by the picture and the reader: the
 * main process asks after every step, which leaves all but a few pictures as they were,
 * and reading the head of forty pictures of 500 PPI took it a tenth of a second each time.
 */
const stalePixels = new WeakMap<
  DrawObject,
  {
    readonly pixels: PixelsOf;
    readonly own: { width: number; height: number } | null;
  }
>();

/**
 * The pictures of a document that keep 500 pixels per inch and have other pixels now,
 * as after a step that made one larger, by their ids; `pixels` reads the pixels of a
 * data URL, null where it can't.
 */
export function ppiStale(document: Document, pixels: PixelsOf): Id[] {
  return Object.values(document.objects).flatMap((object) => {
    if (object.kind !== "image" || object.unscaled === undefined) {
      return [];
    }
    let known = stalePixels.get(object);
    if (known?.pixels !== pixels) {
      known = { pixels, own: pixels(object.original ?? object.src) };
      stalePixels.set(object, known);
    }
    const own = known.own;
    return own && !atPpi(object, own) ? [object.id] : [];
  });
}

/**
 * The pixels of the engraving of each picture as engravingStale read them, by the picture
 * and the reader, as those of ppiStale.
 */
const engravedPixels = new WeakMap<
  DrawObject,
  {
    readonly pixels: PixelsOf;
    readonly own: { width: number; height: number } | null;
  }
>();

/**
 * The engraved pictures of a document whose dots no longer lie as far apart as their lines
 * per mm say, or those of the machine, as after a step that made one larger: its dots grew
 * with it, and the laser would burn them too far apart, or on each other where it became
 * smaller. By their ids; without those that keep 500 pixels per inch, which are engraved
 * again with their pixels, and without those that don't have the picture as it came.
 */
export function engravingStale(
  document: Document,
  pixels: PixelsOf,
  machineLines: number | undefined,
): Id[] {
  return Object.values(document.objects).flatMap((object) => {
    if (
      object.kind !== "image" ||
      !object.raster ||
      object.original === undefined ||
      object.unscaled !== undefined
    ) {
      return [];
    }
    let known = engravedPixels.get(object);
    if (known?.pixels !== pixels) {
      known = { pixels, own: pixels(object.src) };
      engravedPixels.set(object, known);
    }
    const own = known.own;
    const aim = engravingSize(
      object.width,
      object.height,
      object.raster.linesPerMm ?? machineLines,
    );
    return own &&
      (Math.abs(own.width - aim.width) > 1 ||
        Math.abs(own.height - aim.height) > 1)
      ? [object.id]
      : [];
  });
}

/**
 * The patch of an update of an object, with what a picture that keeps 500 pixels per
 * inch needs too: where the patch changes the pixels that it shows, as a crop or a
 * background made clear, without saying what it is made from, those pixels become what
 * it is made from, so that the next size makes them larger rather than the picture
 * before the change. An engraving changes no pixels of it: it keeps them as they came.
 */
export function keptPixels(
  object: DrawObject,
  patch: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  if (
    object.kind !== "image" ||
    object.unscaled === undefined ||
    "unscaled" in patch
  ) {
    return patch;
  }
  const shown = (picture: Record<string, unknown>) =>
    (picture.original ?? picture.src) as string;
  const before = shown(object as unknown as Record<string, unknown>);
  const after = shown({ ...object, ...patch });
  return after === before ? patch : { ...patch, unscaled: after };
}

/** How a picture becomes the pixels of 500 pixels per inch: by the model, larger by Lanczos, smaller by Lanczos, or as it is. */
export type PpiWay = "model" | "larger" | "smaller" | "same";

/**
 * Whether the model is worth making a picture sharp: not where its print passes on the
 * O1 print no colour, only white, varnish or a relief, whose masks Lanczos makes as
 * well, while the model took a core for minutes on each such picture.
 */
export function modelWorth(picture: Picture): boolean {
  const passes = picture.passes?.passes;
  return (
    passes === undefined ||
    passes.some(
      (pass) =>
        pass.hidden !== true &&
        (pass.ink === "color" || pass.ink === "color-white"),
    )
  );
}

/** How pixels become others: by the model where they grow by more than a twentieth, else by Lanczos. */
export function ppiWay(
  own: { readonly width: number; readonly height: number },
  aim: { readonly width: number; readonly height: number },
): PpiWay {
  if (own.width === aim.width && own.height === aim.height) {
    return "same";
  }
  const growth = Math.max(aim.width / own.width, aim.height / own.height);
  return growth > MODEL_FROM ? "model" : growth > 1 ? "larger" : "smaller";
}

/**
 * Pixels made another size, a little sharper where asked, as the worker of the window
 * does it, which takes the pixels that it gets.
 */
export type Resize = (
  pixels: Pixels,
  width: number,
  height: number,
  sharpen: boolean,
) => Promise<Pixels>;

/**
 * Pixels made four times larger by the model, tile by tile, up to `lanes` tiles at
 * once, as `progress` hears how many of how many are done: their red, green and blue,
 * opaque; null where the model failed on a tile.
 */
export async function modelTiles(
  pixels: Pixels,
  run: RunTile,
  progress: (done: number, total: number) => void = () => {},
  lanes = 1,
): Promise<Pixels | null> {
  const scale = MODEL_SCALE;
  const out: Pixels = {
    width: pixels.width * scale,
    height: pixels.height * scale,
    rgba: new Uint8Array(pixels.width * scale * pixels.height * scale * 4).fill(
      255,
    ),
  };
  return (await placeModelTiles(out, pixels, run, progress, lanes))
    ? out
    : null;
}

/** What the window needs to bring a picture to 500 pixels per inch. */
export interface PpiTools {
  readonly resize: Resize;
  /** The model, tile by tile; none where it can't come, as offline. */
  readonly run?: RunTile | undefined;
  /** How many tiles the model takes at once. */
  readonly lanes?: number | undefined;
  /** The picture made four times larger by the model before, which a new size takes again. */
  readonly larger?: Pixels | undefined;
  readonly progress?: ((done: number, total: number) => void) | undefined;
}

/** A picture at 500 pixels per inch: its pixels, how they were made, and the model's four times larger to keep. */
export interface PpiMade {
  readonly pixels: Pixels;
  readonly method: "model" | "local";
  readonly larger?: Pixels | undefined;
}

/**
 * The pixels of a picture as it came made those of another size, as `ppiSize` gives
 * them: where they grow by more than a twentieth, the model makes them four times
 * larger first, or what it made of them before, and Lanczos makes those the size,
 * the alpha made larger from the picture as it came; else, or where the model fails,
 * Lanczos alone, a little sharper where it makes them larger.
 */
export async function ppiPixels(
  pixels: Pixels,
  aim: { readonly width: number; readonly height: number },
  tools: PpiTools,
): Promise<PpiMade> {
  const way = ppiWay(pixels, aim);
  if (way === "same") {
    return { pixels, method: "local" };
  }
  if (way === "model" && (tools.larger || tools.run)) {
    const larger =
      tools.larger ??
      (await modelTiles(
        pixels,
        tools.run as RunTile,
        tools.progress,
        tools.lanes,
      ));
    if (larger) {
      // A copy, as the worker takes the pixels that it gets: those of the model stay.
      const made = await tools.resize(
        { ...larger, rgba: larger.rgba.slice() },
        aim.width,
        aim.height,
        false,
      );
      if (!opaque(pixels)) {
        const alpha = await tools.resize(pixels, aim.width, aim.height, false);
        for (let at = 3; at < made.rgba.length; at += 4) {
          made.rgba[at] = alpha.rgba[at] as number;
        }
      }
      return { pixels: made, method: "model", larger };
    }
  }
  return {
    pixels: await tools.resize(
      pixels,
      aim.width,
      aim.height,
      way !== "smaller",
    ),
    method: "local",
  };
}

/**
 * The step that keeps a picture at 500 pixels per inch of its size from now on: its
 * pixels as they are now, before an engraving made them into dots, become what it is
 * made from, and the main process makes it again from them. Null for anything but a
 * picture, and for one that keeps it already.
 */
export function keepAtPpiEdit(
  document: Document,
  id: Id,
): { label: string; operations: Operation[] } | null {
  const picture = document.objects[id];
  if (picture?.kind !== "image" || picture.unscaled !== undefined) {
    return null;
  }
  return {
    label: `Bring ${picture.name} to 500 PPI`,
    operations: [
      {
        type: "update-object",
        id,
        patch: { unscaled: picture.original ?? picture.src },
      },
    ],
  };
}

/** Encoded bytes as a data URL. */
export function encodedUrl(bytes: Uint8Array, type: string): string {
  return `data:${type};base64,${bytesBase64(bytes)}`;
}

/**
 * What the step says that the model made a picture sharp at 500 pixels per inch, as the
 * window answers where it had what the model made before: nothing more to do then.
 */
export const sharpLabel = (name: string) => `Make ${name} sharp at 500 PPI`;

/**
 * The step that gives a picture its pixels at 500 pixels per inch, its size in mm as it
 * is: engraved again where it is engraved, else as made; what it is made from stays.
 * Made sharp by the model, it says so. Null for anything but a picture that keeps 500
 * pixels per inch, and for an engraved one that the page couldn't engrave again, which
 * keeps its engraving then.
 */
export function ppiEdit(
  document: Document,
  id: Id,
  made: string,
  engraved: string | null,
  sharp: boolean,
): { label: string; operations: Operation[] } | null {
  const picture = document.objects[id];
  if (
    picture?.kind !== "image" ||
    picture.unscaled === undefined ||
    (picture.raster !== undefined && engraved === null)
  ) {
    return null;
  }
  return {
    label: sharp
      ? sharpLabel(picture.name)
      : `Bring ${picture.name} to 500 PPI`,
    operations: [
      {
        type: "update-object",
        id,
        patch: {
          src: engraved ?? made,
          original: engraved === null ? undefined : made,
          // Named, so that the new pixels don't count as a change of what it is made from.
          unscaled: picture.unscaled,
        },
      },
    ],
  };
}

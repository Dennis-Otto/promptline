/**
 * Depth maps of pictures, for relief engraving in greys: a picture in grey of how near
 * each point of a photo is, white near and black far, so that the laser burns the far
 * parts deepest and leaves the near ones. Depth Anything V2 Small estimates it here on
 * the computer (the window runs it in a worker), or the picture model draws it; both
 * answers are made alike from here on: stretched between robust percentiles, so that
 * one outlier doesn't flatten the map, turned round where asked, as large as the
 * picture, and engraved in grey. Plain functions on pixels and documents, for the
 * window, the main process and the tests.
 */
import type { Raster } from "./dither.ts";
import {
  type DepthMethod,
  type DepthOf,
  type Document,
  type Id,
  newId,
  type Picture,
} from "./model.ts";
import type { Operation } from "./operations.ts";

/** The side that the model takes a picture at, as its card says: 518 pixels. */
export const DEPTH_SIDE = 518;

/** The model reads patches of 14 pixels, so each side is a multiple of them. */
export const DEPTH_PATCH = 14;

/**
 * The longest side that a picture is estimated at, so that a panorama takes no more
 * time and memory than a photo of twice its height.
 */
export const DEPTH_LONGEST = 2 * DEPTH_SIDE;

/** The mean and the deviation of each colour that the model was trained with, of ImageNet. */
export const DEPTH_MEAN = [0.485, 0.456, 0.406] as const;
export const DEPTH_STD = [0.229, 0.224, 0.225] as const;

/**
 * The share of the values below which the map is black and above which it is white,
 * so that a few far or near outliers don't squeeze the rest into a few greys.
 */
export const DEPTH_PERCENTILES = [0.01, 0.99] as const;

/** How a depth map is engraved: in grey, where the power follows the grey. */
export const DEPTH_RASTER: Raster = { mode: "grey" };

/**
 * What the picture model is asked for: a depth map of the picture it is given, in the
 * same framing, near white and far black, without anything added.
 */
export const DEPTH_PROMPT =
  "Turn this picture into a greyscale depth map, as a depth estimation model makes one: the same framing, proportions and size, every object exactly where it is in the picture. Near surfaces are white, far ones black, with smooth gradients between them along every surface; plain grey only, no colour, no text, no labels, no frame and no border.";

/**
 * The size in pixels that a picture is estimated at, as the processor of the model
 * makes it: scaled as little as possible until one side is DEPTH_SIDE, keeping its
 * proportions, each side rounded to a multiple of DEPTH_PATCH, and at most
 * DEPTH_LONGEST either way.
 */
export function depthInputSize(own: {
  readonly width: number;
  readonly height: number;
}): { width: number; height: number } {
  const across = DEPTH_SIDE / own.width;
  const down = DEPTH_SIDE / own.height;
  // The scale nearer to 1 of the two, as the processor of the model takes it.
  let scale = Math.abs(1 - across) < Math.abs(1 - down) ? across : down;
  scale = Math.min(scale, DEPTH_LONGEST / Math.max(own.width, own.height));
  const side = (length: number) =>
    Math.max(DEPTH_PATCH, Math.round(length / DEPTH_PATCH) * DEPTH_PATCH);
  return { width: side(own.width * scale), height: side(own.height * scale) };
}

/**
 * The pixels of a picture as the model takes them: red, green and blue one after the
 * other, each from 0 to 1 less the mean of ImageNet and divided by its deviation.
 */
export function depthTensor(
  rgba: Uint8Array,
  width: number,
  height: number,
): Float32Array {
  const area = width * height;
  const tensor = new Float32Array(3 * area);
  for (let channel = 0; channel < 3; channel += 1) {
    const mean = DEPTH_MEAN[channel] as number;
    const std = DEPTH_STD[channel] as number;
    for (let at = 0; at < area; at += 1) {
      tensor[channel * area + at] =
        ((rgba[at * 4 + channel] as number) / 255 - mean) / std;
    }
  }
  return tensor;
}

/** The value at a share of sorted values, between the two nearest. */
function quantile(sorted: Float32Array, share: number): number {
  const at = share * (sorted.length - 1);
  const below = Math.floor(at);
  const low = sorted[below] as number;
  const high = sorted[Math.min(sorted.length - 1, below + 1)] as number;
  return low + (high - low) * (at - below);
}

/**
 * A depth map in grey, as RGBA, from how near each pixel is, the larger the nearer:
 * stretched from the first percentile, black, to the last, white, so that one outlier
 * doesn't flatten it; turned round where `invert` says so, near black. A map without
 * any difference is mid grey.
 */
export function depthGreys(
  nearness: Float32Array,
  width: number,
  height: number,
  invert = false,
): Uint8Array {
  const area = width * height;
  const sorted = nearness.slice(0, area).filter(Number.isFinite).sort();
  const low = sorted.length > 0 ? quantile(sorted, DEPTH_PERCENTILES[0]) : 0;
  const high = sorted.length > 0 ? quantile(sorted, DEPTH_PERCENTILES[1]) : 0;
  const range = high - low;
  const rgba = new Uint8Array(area * 4);
  for (let at = 0; at < area; at += 1) {
    const value = nearness[at] as number;
    const share =
      range > 1e-6 && Number.isFinite(value)
        ? Math.min(1, Math.max(0, (value - low) / range))
        : 0.5;
    const grey = Math.round(255 * (invert ? 1 - share : share));
    rgba[at * 4] = grey;
    rgba[at * 4 + 1] = grey;
    rgba[at * 4 + 2] = grey;
    rgba[at * 4 + 3] = 255;
  }
  return rgba;
}

/**
 * What a call to make a depth map aims at: the picture that it is made from, and the
 * depth map that takes the new one in its place where the call names one, with
 * whether that one is inverted; or why there is none.
 */
export function depthTarget(
  document: Document,
  id: Id,
):
  | { readonly from: Id; readonly replace: Id | null; readonly invert: boolean }
  | { readonly why: string } {
  const object = document.objects[id];
  if (object?.kind !== "image") {
    return {
      why: `${object?.name ?? id} is no picture; only a picture has a depth map.`,
    };
  }
  if (!object.depth) {
    return { from: id, replace: null, invert: false };
  }
  return document.objects[object.depth.from]?.kind === "image"
    ? {
        from: object.depth.from,
        replace: id,
        invert: object.depth.invert === true,
      }
    : {
        why: `The picture that ${object.name} was made from is gone, so it can't be made again.`,
      };
}

/** A name of a base that no object or group has yet: the base itself, else with 2, 3 … */
function freeName(document: Document, base: string): string {
  const taken = new Set(
    [
      ...Object.values(document.objects),
      ...Object.values(document.groups ?? {}),
    ].map((each) => each.name),
  );
  let number = 1;
  while (taken.has(number === 1 ? base : `${base} ${number}`)) {
    number += 1;
  }
  return number === 1 ? base : `${base} ${number}`;
}

/** A depth map as the window made it: in grey as a data URL of PNG, and engraved in grey where it could. */
export interface MadeDepth {
  readonly src: string;
  readonly engraved: string | null;
  readonly method: DepthMethod;
  readonly invert: boolean;
}

/**
 * The step that puts a depth map of a picture right above it, as large and in its
 * place, named by `name` (a number added where it is taken), engraved in grey, in the
 * process of raster engraving; the picture itself stays, but no longer engraved, so
 * that the laser burns only the relief. It also gives the id of the depth map, which
 * becomes the selection. Null where the picture is gone.
 */
export function depthEdit(
  document: Document,
  from: Id,
  made: MadeDepth,
  name: string,
): { label: string; operations: Operation[]; id: Id } | null {
  const picture = document.objects[from];
  const layer = document.layers.find((each) => each.objects.includes(from));
  if (picture?.kind !== "image" || !layer) {
    return null;
  }
  const id = newId(document, "image");
  const engraves = (picture.process ?? layer.process) === "engrave-raster";
  const depth: DepthOf = {
    from,
    method: made.method,
    ...(made.invert ? { invert: true } : {}),
  };
  const map: Picture = {
    id,
    kind: "image",
    name: freeName(document, name),
    transform: picture.transform,
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: layer.process === "engrave-raster" ? null : "engrave-raster",
    ...(picture.group ? { group: picture.group } : {}),
    width: picture.width,
    height: picture.height,
    ...(made.engraved
      ? { src: made.engraved, original: made.src, raster: DEPTH_RASTER }
      : { src: made.src }),
    depth,
  };
  return {
    label: `Make a depth map of ${picture.name}`,
    operations: [
      {
        type: "add-object",
        layer: layer.id,
        index: layer.objects.indexOf(from) + 1,
        object: map,
      },
      // The picture stays where it was, but only its depth map is engraved.
      ...(engraves
        ? [
            {
              type: "update-object" as const,
              id: from,
              patch: { process: "none" as const },
            },
          ]
        : []),
    ],
    id,
  };
}

/**
 * The step that gives a depth map a new one in its place, made the other way: its
 * engraving as it was set, or in grey, and what it was made from with the new way.
 * Null where it is no depth map.
 */
export function remadeDepthEdit(
  document: Document,
  id: Id,
  made: MadeDepth,
): { label: string; operations: Operation[]; id: Id } | null {
  const map = document.objects[id];
  if (map?.kind !== "image" || !map.depth) {
    return null;
  }
  const depth: DepthOf = {
    from: map.depth.from,
    method: made.method,
    ...(made.invert ? { invert: true } : {}),
  };
  return {
    label:
      made.method === "picture-model"
        ? `Remake ${map.name} with the picture model`
        : `Remake ${map.name} here on the computer`,
    operations: [
      {
        type: "update-object",
        id,
        patch: made.engraved
          ? {
              src: made.engraved,
              original: made.src,
              raster: map.raster ?? DEPTH_RASTER,
              depth,
            }
          : { src: made.src, original: undefined, raster: undefined, depth },
      },
    ],
    id,
  };
}

/**
 * The raster that a depth map is engraved with: that of the depth map that it takes
 * the place of, else grey.
 */
export function depthRasterOf(document: Document, replace?: Id): Raster {
  const map = replace ? document.objects[replace] : undefined;
  return (map?.kind === "image" ? map.raster : undefined) ?? DEPTH_RASTER;
}

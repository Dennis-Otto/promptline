/**
 * A step that changes a few objects of a large drawing draws anew only where they
 * were and where they are: the picture of the drawing before stays everywhere else, as
 * nothing else of it changed. A move of one part of thousands took the canvas as long
 * as their whole drawing, a second and more; this draws a few of them. Only where the
 * step changes nothing but objects, and nothing that one object draws depends on
 * another, so that what the canvas shows is the same as a drawing of the whole. Plain
 * functions, so that the tests run them without a canvas.
 */
import type { Box } from "../../shared/document/align.ts";
import type { Document, DrawObject, Id } from "../../shared/document/model.ts";
import { variantsOf } from "../../shared/document/variants.ts";
import { changedObjects } from "../tools/preview.ts";
import type { View } from "./view.ts";

/** A part of the canvas in its pixels, whole ones. */
export interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** How much of the canvas a step may draw anew at most, as a share of it; more draws it whole. */
export const MOST_REDRAWN = 0.5;

/**
 * What of a document its drawing shows besides its objects, each by its identity: a
 * step that changes one of these draws the whole drawing.
 */
const DRAWN = [
  "version",
  "units",
  "artboard",
  "layers",
  "bed",
  "material",
  "plates",
  "plateMachines",
  "plateBacks",
] as const satisfies readonly (keyof Document)[];

/**
 * What of an object says whether the drawing draws it and counts it so, and where its
 * variant lies beside the artboard: an object that changes one of these, such as a
 * path that its data changes, draws the whole drawing, so that its count stays true.
 * A picture that takes other data counts as it did, unless either data is known not to
 * decode, which the drawing skips.
 */
const COUNTED = ["kind", "d", "process", "variant"] as const;

/** Whether the drawing draws and counts an object as it did, as far as a step can change that. */
function countedAlike(
  before: DrawObject,
  after: DrawObject,
  failed: (src: string) => boolean,
): boolean {
  const one = before as unknown as Record<string, unknown>;
  const other = after as unknown as Record<string, unknown>;
  return (
    COUNTED.every((key) => one[key] === other[key]) &&
    (one.src === other.src ||
      !(failed(one.src as string) || failed(other.src as string)))
  );
}

/**
 * The pixels around an object's box that its drawing may reach, on the canvas: its
 * line, as wide as it shows and at least the thinnest line, twice over for the corners
 * that a line draws pointed, and a few for the smoothing of the edges.
 */
function reachOf(object: DrawObject, view: View, lineWidth: number): number {
  const [a, b, c, d] = object.transform;
  const line =
    object.style.strokeWidth * view.scale * Math.sqrt(Math.abs(a * d - b * c));
  return 2 * Math.max(line, lineWidth) + 3;
}

/** The pixels of the canvas that an object's drawing may cover, or null for none. */
function coverOf(
  object: DrawObject,
  view: View,
  boxOf: (object: DrawObject) => Box | null,
  lineWidth: number,
): Region | null {
  const box = boxOf(object);
  if (!box) {
    return null;
  }
  const reach = reachOf(object, view, lineWidth);
  return {
    x: box.x * view.scale + view.offsetX - reach,
    y: box.y * view.scale + view.offsetY - reach,
    width: box.width * view.scale + 2 * reach,
    height: box.height * view.scale + 2 * reach,
  };
}

/** Whether two parts of the canvas overlap. */
function overlap(one: Region, other: Region): boolean {
  return (
    one.x < other.x + other.width &&
    other.x < one.x + one.width &&
    one.y < other.y + other.height &&
    other.y < one.y + one.height
  );
}

/**
 * The part of a canvas of a size that a step from one document to another draws anew:
 * where each object that it changes was and is, in whole pixels within the canvas.
 * Null where the step draws the whole drawing: where it changes more than objects or
 * how one is counted, where a drawing of variants or of a turned front shows objects
 * apart from themselves, or where the part would be most of the canvas. `failed` tells
 * the data of pictures that are known not to decode.
 */
export function redrawRegion(
  before: Document,
  after: Document,
  view: View,
  boxOf: (object: DrawObject) => Box | null,
  lineWidth: number,
  width: number,
  height: number,
  failed: (src: string) => boolean = () => false,
): Region | null {
  if (DRAWN.some((key) => before[key] !== after[key])) {
    return null;
  }
  const changed = changedObjects(before, after);
  if (
    !changed ||
    (after.plateBacks ?? []).length > 0 ||
    variantsOf(after).length > 0
  ) {
    return null;
  }
  const reach = new Reach();
  for (const id of changed) {
    const was = before.objects[id];
    const is = after.objects[id] as DrawObject;
    if (!was || !countedAlike(was, is, failed)) {
      return null;
    }
    reach.add(coverOf(was, view, boxOf, lineWidth));
    reach.add(coverOf(is, view, boxOf, lineWidth));
  }
  return reach.region(after, view, boxOf, lineWidth, width, height);
}

/**
 * The part of a canvas of a size where objects of a document lie, which a drag lifts
 * off the picture of the drawing: there the drawing of the others is drawn anew. Null
 * where the whole drawing of the others is drawn: where a drawing of variants or of a
 * turned front shows objects apart from themselves, or where the part would be most of
 * the canvas.
 */
export function liftedRegion(
  document: Document,
  lifted: ReadonlySet<Id>,
  view: View,
  boxOf: (object: DrawObject) => Box | null,
  lineWidth: number,
  width: number,
  height: number,
): Region | null {
  if (
    (document.plateBacks ?? []).length > 0 ||
    variantsOf(document).length > 0
  ) {
    return null;
  }
  const reach = new Reach();
  for (const id of lifted) {
    const object = document.objects[id];
    reach.add(object ? coverOf(object, view, boxOf, lineWidth) : null);
  }
  return reach.region(document, view, boxOf, lineWidth, width, height);
}

/**
 * The part of a canvas of a size where the pictures of a document lie whose data came
 * decoded since the canvas drew: there the drawing is drawn anew, with them as they
 * came. Null where the whole drawing is drawn anew: where data came that no picture of
 * the document shows, such as the photo of the bed, where a drawing of variants or of
 * a turned front shows objects apart from themselves, or where the part would be most
 * of the canvas.
 */
export function picturesRegion(
  document: Document,
  came: ReadonlySet<string>,
  view: View,
  boxOf: (object: DrawObject) => Box | null,
  lineWidth: number,
  width: number,
  height: number,
): Region | null {
  if (
    (document.plateBacks ?? []).length > 0 ||
    variantsOf(document).length > 0
  ) {
    return null;
  }
  const reach = new Reach();
  const shown = new Set<string>();
  for (const object of Object.values(document.objects)) {
    if (object.kind === "image" && came.has(object.src)) {
      shown.add(object.src);
      reach.add(coverOf(object, view, boxOf, lineWidth));
    }
  }
  return shown.size === came.size
    ? reach.region(document, view, boxOf, lineWidth, width, height)
    : null;
}

/** Where the drawings of some objects reach on the canvas, together. */
class Reach {
  left = Number.POSITIVE_INFINITY;
  top = Number.POSITIVE_INFINITY;
  right = Number.NEGATIVE_INFINITY;
  bottom = Number.NEGATIVE_INFINITY;

  /** Takes in what one more drawing covers, if it covers anything. */
  add(cover: Region | null): void {
    if (cover) {
      this.left = Math.min(this.left, cover.x);
      this.top = Math.min(this.top, cover.y);
      this.right = Math.max(this.right, cover.x + cover.width);
      this.bottom = Math.max(this.bottom, cover.y + cover.height);
    }
  }

  /**
   * The part of a canvas of a size that it covers, in whole pixels within the canvas,
   * with the whole of each picture of the document that reaches in; none where nothing
   * draws, and null where the part would be most of the canvas.
   */
  region(
    document: Document,
    view: View,
    boxOf: (object: DrawObject) => Box | null,
    lineWidth: number,
    width: number,
    height: number,
  ): Region | null {
    // Objects that draw nothing: nothing to draw anew.
    if (this.left > this.right) {
      return { x: 0, y: 0, width: 0, height: 0 };
    }
    // A picture that reaches in is drawn anew whole, not cut by the edge of the part:
    // the GPU samples a picture that a clip cuts a little otherwise, by a shade.
    const reached = {
      x: this.left,
      y: this.top,
      width: this.right - this.left,
      height: this.bottom - this.top,
    };
    for (const layer of document.layers) {
      for (const id of layer.objects) {
        const object = document.objects[id] as DrawObject;
        const cover =
          object.kind === "image" && coverOf(object, view, boxOf, lineWidth);
        if (cover && overlap(cover, reached)) {
          this.add(cover);
        }
      }
    }
    const x = Math.max(0, Math.floor(this.left));
    const y = Math.max(0, Math.floor(this.top));
    const region = {
      x,
      y,
      width: Math.max(0, Math.min(width, Math.ceil(this.right)) - x),
      height: Math.max(0, Math.min(height, Math.ceil(this.bottom)) - y),
    };
    return region.width * region.height > MOST_REDRAWN * width * height
      ? null
      : region;
  }
}

/**
 * The objects of a document whose drawing may reach into a part of the canvas, which
 * a drawing of that part draws, each in its place among the others: those beyond it
 * draw nothing there. An object without a box draws nothing anywhere.
 */
export function objectsWithin(
  document: Document,
  region: Region,
  view: View,
  boxOf: (object: DrawObject) => Box | null,
  lineWidth: number,
): Set<Id> {
  const within = new Set<Id>();
  if (region.width === 0 || region.height === 0) {
    return within;
  }
  for (const layer of document.layers) {
    if (!layer.visible) {
      continue;
    }
    for (const id of layer.objects) {
      const object = document.objects[id];
      const cover = object && coverOf(object, view, boxOf, lineWidth);
      if (cover && overlap(cover, region)) {
        within.add(id);
      }
    }
  }
  return within;
}

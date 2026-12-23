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
import { type Look, lookedObject } from "../../shared/document/look.ts";
import type {
  Document,
  DrawObject,
  Id,
  Layer,
} from "../../shared/document/model.ts";
import { variantsOf } from "../../shared/document/variants.ts";
import type { Drawn } from "./draw.ts";
import { mostEnlarged, type View } from "./view.ts";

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
 * What of a document its drawing shows besides its objects and the order of them, each
 * by its identity: a step that changes one of these draws the whole drawing.
 */
const DRAWN = [
  "version",
  "units",
  "artboard",
  "bed",
  "material",
  "plates",
  "plateMachines",
  "plateBacks",
] as const satisfies readonly (keyof Document)[];

/**
 * What of an object says whether the drawing draws it and counts it so: an object that
 * changes one of these, such as a path that its data changes, is counted anew. A
 * picture that takes other data counts as it did, unless either data is known not to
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
 * The widest that a line of an object draws made of its material, in mm, as a cut: a
 * thinner line of its own draws as wide in the material preview.
 */
export const MADE_LINE = 0.3;

/**
 * The pixels around an object's box that its drawing may reach, on the canvas: its
 * line, as wide as it shows and at least the thinnest line, twice over for the corners
 * that a line draws pointed, and a few for the smoothing of the edges. A shape made
 * wider than high has wider lines across than along, which count.
 */
function reachOf(object: DrawObject, view: View, lineWidth: number): number {
  const [a, b, c, d] = object.transform;
  const most = mostEnlarged(object.transform);
  const line =
    Math.max(object.style.strokeWidth, MADE_LINE) * view.scale * most;
  // The thinnest line is as wide as that by the mean of both ways.
  const mean = Math.sqrt(Math.abs(a * d - b * c));
  const thinnest = mean > 0 ? (lineWidth * most) / mean : lineWidth;
  return 2 * Math.max(line, thinnest) + 3;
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

/** How many objects a record of them holds, counted once for each record. */
const sizes = new WeakMap<object, number>();
function sizeOf(objects: Document["objects"]): number {
  let size = sizes.get(objects);
  if (size === undefined) {
    size = Object.keys(objects).length;
    sizes.set(objects, size);
  }
  return size;
}

/** An object as a layer lists it, by its id, drawn in the order of the layers. */
interface Listed {
  readonly id: Id;
  readonly layer: Layer;
}

/**
 * Where two lists of the same layer differ: the objects that left it and those that
 * came into it, taken into `gone` and `come`; false where those that stay in it changed
 * their order, which changes how they lie over each other.
 */
function listedAnew(
  was: Layer,
  is: Layer,
  gone: Listed[],
  come: Listed[],
): boolean {
  const one = was.objects;
  const other = is.objects;
  // What stays alike at the start and at the end, as where one is added or removed.
  const shorter = Math.min(one.length, other.length);
  let start = 0;
  while (start < shorter && one[start] === other[start]) {
    start += 1;
  }
  let end = 0;
  while (
    end < shorter - start &&
    one[one.length - 1 - end] === other[other.length - 1 - end]
  ) {
    end += 1;
  }
  const left = one.slice(start, one.length - end);
  const came = other.slice(start, other.length - end);
  const stays = new Set(came);
  const kept = new Set(left);
  const leftStaying = left.filter((id) => stays.has(id));
  const cameKept = came.filter((id) => kept.has(id));
  if (
    leftStaying.length !== cameKept.length ||
    leftStaying.some((id, at) => cameKept[at] !== id)
  ) {
    return false;
  }
  for (const id of left) {
    if (!stays.has(id)) {
      gone.push({ id, layer: was });
    }
  }
  for (const id of came) {
    if (!kept.has(id)) {
      come.push({ id, layer: is });
    }
  }
  return true;
}

/**
 * Whether a drawing counts an object of a layer at all, as drawn or as skipped: one of
 * a layer that shows and, made of its material, one that is made.
 */
function counts(
  object: DrawObject | undefined,
  layer: Layer,
  look: Look | null,
): object is DrawObject {
  return (
    object !== undefined &&
    layer.visible &&
    (look === null ||
      lookedObject(object, object.process ?? layer.process, look) !== null)
  );
}

/**
 * The part of the canvas that a step draws anew, and the objects that it counts anew:
 * those of the drawing before that it took away or changed so that they may count
 * otherwise, as that drawing counted them, and those of the drawing after that it added
 * or changed so, each once for each layer that lists it.
 */
export interface Redrawn extends Region {
  readonly gone: readonly Id[];
  readonly come: readonly Id[];
}

/**
 * The part of a canvas of a size that a step from one document to another draws anew:
 * where each object that it changes, adds or takes away was and is, in whole pixels
 * within the canvas, with the objects whose count it changes. Null where the step draws
 * the whole drawing: where it changes more than objects and the lists of the layers,
 * or the order of those that stay, where a drawing of variants or of a turned front
 * shows objects apart from themselves, where the count of an object that it takes away
 * isn't known, or where the part would be most of the canvas. `failed` tells the data
 * of pictures that are known not to decode, `drawn` what the drawing before counted,
 * and `look` the material that the drawing is made of, if it is.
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
  drawn: Drawn = { objects: 0, skipped: 0 },
  look: Look | null = null,
): Redrawn | null {
  if (
    before === after ||
    DRAWN.some((key) => before[key] !== after[key]) ||
    (after.plateBacks ?? []).length > 0 ||
    variantsOf(after).length > 0
  ) {
    return null;
  }
  // The objects that left a layer or came into one.
  const left: Listed[] = [];
  const came: Listed[] = [];
  if (before.layers !== after.layers) {
    if (before.layers.length !== after.layers.length) {
      return null;
    }
    for (const [at, is] of after.layers.entries()) {
      const was = before.layers[at] as Layer;
      if (
        was.id !== is.id ||
        was.visible !== is.visible ||
        was.process !== is.process ||
        !listedAnew(was, is, left, came)
      ) {
        return null;
      }
    }
  }
  const reach = new Reach();
  const listed = new Set([...left, ...came].map(({ id }) => id));
  // The objects that changed where they are listed: those that count otherwise are
  // counted anew.
  const anew = new Set<Id>();
  let added = 0;
  if (before.objects !== after.objects) {
    const ids = Object.keys(after.objects);
    sizes.set(after.objects, ids.length);
    for (const id of ids) {
      const is = after.objects[id] as DrawObject;
      const was = before.objects[id];
      if (is === was) {
        continue;
      }
      const had = Object.hasOwn(before.objects, id);
      added += had ? 0 : 1;
      if (listed.has(id)) {
        continue;
      }
      if (had && countedAlike(was as DrawObject, is, failed)) {
        reach.add(coverOf(was as DrawObject, view, boxOf, lineWidth));
        reach.add(coverOf(is, view, boxOf, lineWidth));
      } else {
        anew.add(id);
      }
    }
  }
  // Each object taken away from the document left its layer too: else the drawing
  // before may have drawn one that no list here tells of.
  const removed = sizeOf(before.objects) - sizeOf(after.objects) + added;
  const leaving = new Set(
    left.flatMap(({ id }) => (Object.hasOwn(after.objects, id) ? [] : [id])),
  );
  if (removed !== leaving.size) {
    return null;
  }
  if (anew.size > 0) {
    for (const [at, is] of after.layers.entries()) {
      for (const id of is.objects) {
        if (anew.has(id)) {
          left.push({ id, layer: before.layers[at] as Layer });
          came.push({ id, layer: is });
        }
      }
    }
  }
  const gone: Id[] = [];
  for (const { id, layer } of left) {
    const object = before.objects[id];
    if (counts(object, layer, look)) {
      if (object.variant) {
        return null;
      }
      gone.push(id);
      reach.add(coverOf(object, view, boxOf, lineWidth));
    }
  }
  // What the drawing before counted of those it took away must be known.
  if (gone.length > 0 && (drawn.skips?.size ?? 0) !== drawn.skipped) {
    return null;
  }
  const come: Id[] = [];
  for (const { id, layer } of came) {
    const object = after.objects[id];
    if (counts(object, layer, look)) {
      come.push(id);
      reach.add(coverOf(object, view, boxOf, lineWidth));
    }
  }
  const region = reach.region(after, view, boxOf, lineWidth, width, height);
  return region && { ...region, gone, come };
}

/**
 * The objects that a drawing of the part of a step draws anew: those that reach into
 * it, and those that the step adds or changes beyond it, where the drawing of the whole
 * would draw them, so that they count as there. And how the drawing after the step
 * counts, from what the drawing before counted and the drawing of the part, `part`:
 * those of the step beyond the canvas, where the drawing of the whole leaves them out
 * (`culled`), count by whether they have a box.
 */
export function redrawnObjects(
  document: Document,
  region: Region | Redrawn,
  view: View,
  boxOf: (object: DrawObject) => Box | null,
  lineWidth: number,
  culled: () => boolean,
): {
  readonly redraw: Set<Id>;
  counted(before: Drawn, part: Drawn): Drawn;
} {
  const redraw = objectsWithin(document, region, view, boxOf, lineWidth);
  const gone = "gone" in region ? region.gone : [];
  const come = "come" in region ? region.come : [];
  const beyond = new Set(come.filter((id) => !redraw.has(id)));
  const boxed = beyond.size > 0 && culled();
  if (!boxed) {
    for (const id of beyond) {
      redraw.add(id);
    }
  }
  return {
    redraw,
    counted(before, part) {
      if (gone.length === 0 && come.length === 0) {
        return before;
      }
      let { objects, skipped } = before;
      const skips = new Set(before.skips);
      for (const id of gone) {
        if (skips.delete(id)) {
          skipped -= 1;
        } else {
          objects -= 1;
        }
      }
      for (const id of come) {
        const skipsIt =
          boxed && beyond.has(id)
            ? boxOf(document.objects[id] as DrawObject) === null
            : part.skips?.has(id) === true;
        if (skipsIt) {
          skipped += 1;
          skips.add(id);
        } else {
          objects += 1;
        }
      }
      return skips.size > 0
        ? { objects, skipped, skips }
        : { objects, skipped };
    },
  };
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
 * The parts of a canvas of a size where the pictures of a document lie whose data came
 * decoded since the canvas drew: there the drawing is drawn anew, with them as they
 * came. A part for each picture, or for several that touch, as the plates of a large
 * drawing have a few each: one part around them all was most of the canvas, and drew
 * every path of the drawing again each time some of its pictures came. Null where the
 * whole drawing is drawn anew: where data came that no picture of the document shows,
 * such as the photo of the bed, where a drawing of variants or of a turned front shows
 * objects apart from themselves, or where the parts would be most of the canvas.
 */
export function pictureRegions(
  document: Document,
  came: ReadonlySet<string>,
  view: View,
  boxOf: (object: DrawObject) => Box | null,
  lineWidth: number,
  width: number,
  height: number,
): Region[] | null {
  if (
    (document.plateBacks ?? []).length > 0 ||
    variantsOf(document).length > 0
  ) {
    return null;
  }
  const shown = new Set<string>();
  const covers: Region[] = [];
  let left: Region[] = [];
  for (const object of Object.values(document.objects)) {
    if (object.kind === "image") {
      const cover = coverOf(object, view, boxOf, lineWidth) as Region;
      if (came.has(object.src)) {
        shown.add(object.src);
        covers.push(cover);
      } else {
        left.push(cover);
      }
    }
  }
  if (shown.size < came.size) {
    return null;
  }
  const regions: Region[] = [];
  let area = 0;
  left = [...covers, ...left];
  for (let at = 0; at < covers.length; at += 1) {
    const first = covers[at] as Region;
    if (!left.includes(first)) {
      continue;
    }
    // A picture that reaches in is drawn anew whole, as in the part of a step.
    const reach = new Reach();
    reach.add(first);
    for (let found = 1; found > 0; ) {
      const around = reach.whole();
      const touching = left.filter((cover) => overlap(cover, around));
      for (const cover of touching) {
        reach.add(cover);
      }
      left = left.filter((cover) => !touching.includes(cover));
      found = touching.length;
    }
    const region = reach.within(width, height);
    if (region.width > 0 && region.height > 0) {
      regions.push(region);
      area += region.width * region.height;
    }
  }
  return area > MOST_REDRAWN * width * height ? null : regions;
}

/** A part of the canvas as a drawing of its own: the document with nothing but the objects that reach into it, each in its place among the others. */
export interface RegionDrawing {
  readonly region: Region;
  readonly document: Document;
  readonly redraw: ReadonlySet<Id>;
}

/**
 * The drawings of several parts of the canvas, such as those of pictureRegions, from one
 * look at the objects of the document rather than one for each part.
 */
export function regionDrawings(
  document: Document,
  regions: readonly Region[],
  view: View,
  boxOf: (object: DrawObject) => Box | null,
  lineWidth: number,
): RegionDrawing[] {
  const lists = regions.map(() => document.layers.map((): Id[] => []));
  for (const [place, layer] of document.layers.entries()) {
    for (const id of layer.visible ? layer.objects : []) {
      const object = document.objects[id];
      const cover = object && coverOf(object, view, boxOf, lineWidth);
      if (cover) {
        for (const [at, region] of regions.entries()) {
          if (overlap(cover, region)) {
            lists[at]?.[place]?.push(id);
          }
        }
      }
    }
  }
  return regions.map((region, at) => {
    const layers = lists[at] as Id[][];
    return {
      region,
      document: {
        ...document,
        layers: document.layers.map((layer, place) => ({
          ...layer,
          objects: layers[place] as Id[],
        })),
      },
      redraw: new Set(layers.flat()),
    };
  });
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

  /** All that it covers, in pixels of the canvas. */
  whole(): Region {
    return {
      x: this.left,
      y: this.top,
      width: this.right - this.left,
      height: this.bottom - this.top,
    };
  }

  /** What it covers of a canvas of a size, in whole pixels. */
  within(width: number, height: number): Region {
    const x = Math.max(0, Math.floor(this.left));
    const y = Math.max(0, Math.floor(this.top));
    return {
      x,
      y,
      width: Math.max(0, Math.min(width, Math.ceil(this.right)) - x),
      height: Math.max(0, Math.min(height, Math.ceil(this.bottom)) - y),
    };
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
    const reached = this.whole();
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
    const region = this.within(width, height);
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

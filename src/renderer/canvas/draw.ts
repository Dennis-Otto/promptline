/**
 * Draws a document with CanvasKit, as docs/decisions/0008-canvaskit-draws-the-canvas-on-webgl.md
 * decides: the artboard, then each visible layer from the bottom up, each object in
 * its transform, filled and stroked as its style says.
 */

import { dataUrlBytes } from "../../shared/base64.ts";
import {
  BED_SHOWN,
  type Bed,
  type BedView,
  inZone,
} from "../../shared/document/bed.ts";
import { c1ToolOf } from "../../shared/document/c1-tools.ts";
import { rgbOf } from "../../shared/document/compare.ts";
import {
  type BlankShape,
  blankOn,
  blankPlates,
} from "../../shared/document/document-blank.ts";
import { polylines } from "../../shared/document/dxf.ts";
import {
  type Gradient,
  gradientGeometry,
  sortedStops,
} from "../../shared/document/gradient.ts";
import { pictureSize } from "../../shared/document/image.ts";
import {
  grainPath,
  type Look,
  lookedObject,
} from "../../shared/document/look.ts";
import { isO1 } from "../../shared/document/machines.ts";
import {
  bedPlate,
  type Document,
  type DrawObject,
  type Id,
  isReserved,
  type Layer,
  type Matrix,
  type Picture,
  type Process,
  plateArtboard,
  plateAt,
  plateCornerOf,
  platesOf,
} from "../../shared/document/model.ts";
import type { Point } from "../../shared/document/path-data.ts";
import { srcPixels } from "../../shared/document/sharpness.ts";
import { type Turned, turnedFront } from "../../shared/document/sides.ts";
import { tabbedPath } from "../../shared/document/tabs.ts";
import { variantShift, variantsOf } from "../../shared/document/variants.ts";
import type { Pixels } from "../../shared/png.ts";
import type { Guide } from "../tools/guides.ts";
import type { Box } from "../tools/shapes.ts";
import {
  handlePoints,
  handlesOf,
  SIDE_WITH_HANDLE,
} from "../tools/transform.ts";
import { type GridSpacing, gridLines } from "./grid.ts";
import type { Canvas, ColorFilter, Kit, KitImage, Paint, Path } from "./kit.ts";
import { levelOf, levelSize, PictureCache } from "./picture-cache.ts";
import { drawSmooth, withMipmaps } from "./smooth.ts";
import { mostEnlarged, multiply, type View, viewMatrix } from "./view.ts";

/** The colours of the canvas around the document, which the appearance chooses. */
export interface CanvasColors {
  readonly background: string;
  readonly artboard: string;
  readonly edge: string;
  /** The thin and the thick lines of the grid, as rgba() so that they fade. */
  readonly minor: readonly [number, number, number, number];
  readonly major: readonly [number, number, number, number];
  /** The hairline of an object that only helps to draw. */
  readonly helper: string;
  /**
   * Whether an object without any colour, which the machine makes all the same, shows as
   * a hairline in the colour of its process; not in a picture to engrave or to print.
   */
  readonly bare: boolean;
}

export const LIGHT: CanvasColors = {
  background: "#e4e5e9",
  artboard: "#ffffff",
  edge: "#b8bac2",
  minor: [40, 60, 110, 0.07],
  major: [40, 60, 110, 0.16],
  helper: "#af52de",
  bare: true,
};
/** In the dark, the white of the artboard is softened, so that it doesn't glow. */
export const DARK: CanvasColors = {
  background: "#18181b",
  artboard: "#e8e8ea",
  edge: "#3a3a3c",
  minor: [40, 60, 110, 0.08],
  major: [40, 60, 110, 0.2],
  helper: "#af52de",
  bare: true,
};

/** How strongly the purple of a helper tints an area kept free, from 0 to 1. */
export const RESERVED_TINT = 0.16;

/** The grid that the canvas draws on the artboard: its spacing, and how strong its thin lines are. */
export interface Grid {
  readonly spacing: GridSpacing;
  readonly strength: number;
}

export interface Drawn {
  /** The objects drawn, and those that the canvas can't draw yet, such as text. */
  readonly objects: number;
  readonly skipped: number;
  /**
   * The ids of the objects skipped, where any are: a step that takes one away from a
   * drawing drawn by parts counts it as the drawing counted it.
   */
  readonly skips?: ReadonlySet<Id>;
}

/** CanvasKit takes a 3×3 matrix in rows. */
function rows(matrix: Matrix): number[] {
  return [
    matrix[0],
    matrix[2],
    matrix[4],
    matrix[1],
    matrix[3],
    matrix[5],
    0,
    0,
    1,
  ];
}

function paint(
  kit: Kit,
  color: string,
  style: "fill" | "stroke",
  width = 0,
): Paint {
  const result = new kit.Paint();
  result.setAntiAlias(true);
  result.setColor(kit.parseColorString(color));
  setUp(kit, result, style, width);
  return result;
}

/**
 * A paint that fills with a gradient, over the box of the shape in its own
 * coordinates, as the export draws it too.
 */
function gradientPaint(
  kit: Kit,
  object: DrawObject,
  gradient: Gradient,
): Paint {
  const result = new kit.Paint();
  result.setAntiAlias(true);
  setUp(kit, result, "fill", 0);
  const geometry = gradientGeometry(object, gradient);
  const stops = sortedStops(gradient);
  if (!geometry) {
    result.setColor(
      kit.parseColorString((stops[0] as { color: string }).color),
    );
    return result;
  }
  const colors = stops.map((stop) => kit.parseColorString(stop.color));
  const offsets = stops.map((stop) => stop.offset);
  const shader =
    geometry.kind === "linear"
      ? kit.Shader.MakeLinearGradient(
          [...geometry.start],
          [...geometry.end],
          colors,
          offsets,
          kit.TileMode.Clamp,
        )
      : kit.Shader.MakeRadialGradient(
          [...geometry.centre],
          geometry.radius,
          colors,
          offsets,
          kit.TileMode.Clamp,
        );
  result.setShader(shader);
  shader.delete();
  return result;
}

/** The pictures that CanvasKit decoded, by their data and level, for the next drawing. */
const pictures = new PictureCache();

/** The levels of pictures that a worker decodes now, by their data, each as it comes. */
const decoding = new Map<string, Map<number, Promise<void>>>();

/**
 * The data that each picture showed last, by the id of its object, which it shows on
 * while a worker decodes its new data, such as once the keeper of 500 PPI made it
 * larger; the objects drawn longest ago go first beyond LAST_SHOWN.
 */
const lastShown = new Map<string, string>();

/** How many objects lastShown keeps. */
export const LAST_SHOWN = 256;

/** How the window decodes a picture off the page at a size, and draws anew once it is. */
export interface OffPage {
  /** The pixels of the picture at that size; null where the worker failed. */
  decode(src: string, width: number, height: number): Promise<Pixels | null>;
  /**
   * A picture was decoded, by its data: the canvas draws again where it lies; `fine`
   * false where neither the worker nor the page could decode it, so that it now draws
   * nothing, and the canvas draws the whole anew, which counts it as skipped.
   */
  decoded(src: string, fine: boolean): void;
}

/**
 * How long the window waits after a picture was decoded before it draws, in ms, so
 * that the pictures that come together draw at once.
 */
export const DECODED_DRAW = 30;

/** The worker that decodes pictures, where the window gave one. */
let offPage: OffPage | null = null;

/**
 * How a drawing takes its pictures: the window's at the size that it shows them,
 * waiting for none; one at once for an export or for the chat, which can't come later,
 * whole or at the size that it shows them; or none at all, noting which it needs.
 */
interface Way {
  readonly atOnce: boolean;
  readonly whole: boolean;
  /** The levels that the drawing needs and that aren't kept, by their data. */
  readonly needs?: Map<string, Set<number>>;
}

/** The way of the drawing now. */
let way: Way = { atOnce: false, whole: false };

/**
 * Decodes the pictures of the canvas off the page from now on, or on it again with
 * null: the window stands still for none of them.
 */
export function decodeOffPage(given: OffPage | null): void {
  offPage = given;
}

/** A drawing in a way, the way before again after it. */
function drawnIn<T>(given: Way, draw: () => T): T {
  const was = way;
  way = given;
  try {
    return draw();
  } finally {
    way = was;
  }
}

/**
 * A drawing that waits for every picture, decoded on the page where it must be, as a
 * picture of the artboard for an export or for the chat, which can't come later: each
 * whole, as an export takes it, or at the size that the drawing shows it.
 */
export function drawnAtOnce<T>(draw: () => T, whole = true): T {
  return drawnIn({ atOnce: true, whole }, draw);
}

/**
 * Decodes off the page, at the size that it shows them, the pictures that a drawing at
 * once will need, so that it decodes none on the page: `draw` draws it without its
 * pictures, noting which it needs.
 */
export async function picturesReady(
  kit: Kit,
  draw: () => unknown,
): Promise<void> {
  const needs = new Map<string, Set<number>>();
  drawnIn({ atOnce: true, whole: false, needs }, draw);
  await Promise.all(
    [...needs].flatMap(([src, levels]) =>
      [...levels].map((level) => asked(kit, src, level)),
    ),
  );
}

/** The sizes of pictures by their objects, read from their data once. */
const sizes = new WeakMap<object, { width: number; height: number } | null>();

/** The pixels of a picture by the head of its data; null where it says none. */
function sizeOf(picture: { readonly src: string }): {
  width: number;
  height: number;
} | null {
  if (!sizes.has(picture)) {
    sizes.set(picture, srcPixels(picture.src, pictureSize));
  }
  return sizes.get(picture) as { width: number; height: number } | null;
}

/**
 * The picture whole that a drawing for an export decoded for the one picture that it
 * draws now, freed once it is drawn: forty of them at 500 PPI kept took more than the
 * 2 GB that CanvasKit's memory has.
 */
let passing: KitImage | null = null;

/**
 * A picture decoded here on the page, whole, with mipmaps: kept for the next drawing,
 * or, for an export, freed once drawn; null for data that CanvasKit can't decode.
 */
function decodedHere(kit: Kit, src: string, keep: boolean): KitImage | null {
  const decoded = kit.MakeImageFromEncoded(dataUrlBytes(src));
  // With mipmaps, the dots of an engraving average to greys at every zoom.
  const image = decoded ? withMipmaps(decoded) : null;
  if (keep || !image) {
    pictures.set(src, 0, image);
  } else {
    passing = image;
  }
  return image;
}

/** A picture of CanvasKit of pixels, as a worker decodes them; null where it can't. */
function imageOf(kit: Kit, pixels: Pixels): KitImage | null {
  return kit.MakeImage(
    {
      width: pixels.width,
      height: pixels.height,
      colorType: kit.ColorType.RGBA_8888,
      alphaType: kit.AlphaType.Unpremul,
      colorSpace: kit.ColorSpace.SRGB,
    },
    pixels.rgba,
    pixels.width * 4,
  );
}

/**
 * Has the worker decode a picture at a level, once however often it is asked, and
 * keeps it with its mipmaps; where the worker fails, or CanvasKit takes its pixels
 * not, the page decodes it whole, as it does without a worker, or for data that says
 * not how many pixels it has. Resolves once it is kept.
 */
function asked(kit: Kit, src: string, level: number): Promise<void> {
  const going = decoding.get(src)?.get(level);
  if (going) {
    return going;
  }
  const worker = offPage;
  const size = srcPixels(src, pictureSize);
  if (!worker || !size) {
    // The drawing decodes it here as it comes to it.
    return Promise.resolve();
  }
  const want = levelSize(size.width, size.height, level);
  let fine = true;
  const made = worker
    .decode(src, want.width, want.height)
    .then((pixels) => {
      const image = pixels ? imageOf(kit, pixels) : null;
      if (image) {
        pictures.set(src, level, withMipmaps(image));
      } else if (!pictures.has(src, 0)) {
        // The worker failed: the page decodes it whole once, which the drawings
        // after take at every size, with its mipmaps.
        fine = decodedHere(kit, src, true) !== null;
      }
    })
    .finally(() => {
      const left = decoding.get(src) as Map<number, Promise<void>>;
      left.delete(level);
      if (left.size === 0) {
        decoding.delete(src);
      }
      worker.decoded(src, fine);
    });
  const levels = decoding.get(src) ?? new Map<number, Promise<void>>();
  levels.set(level, made);
  decoding.set(src, levels);
  return made;
}

/** How many pictures a worker decodes now, which the canvas shows faintly or coarser until they come. */
export function decodingPictures(): number {
  return decoding.size;
}

/**
 * Forgets what CanvasKit held for the drawings, as after it was made anew: the
 * pictures, and the paths and bounds of the kit; nothing of the CanvasKit before is
 * freed, which went with its memory.
 */
export function forgetKit(kit: Kit): void {
  pictures.forget();
  parsedPaths.delete(kit);
  measuredBounds.delete(kit);
}

/**
 * Frees the pictures that a document doesn't show, as once a tab closed: the canvas would
 * keep those of the project closed, up to 192 MB of pixels beside their data, until
 * others took their place. The pictures of another tab decode again as it shows.
 */
export function keepPicturesOf(document: Document): void {
  const shown = new Set(
    Object.values(document.objects).flatMap((object) =>
      object.kind === "image" ? [object.src] : [],
    ),
  );
  if (document.bed?.photo) {
    shown.add(document.bed.photo.src);
  }
  pictures.keepOnly(shown);
  for (const [id, src] of [...lastShown]) {
    if (!shown.has(src)) {
      lastShown.delete(id);
    }
  }
}

/** The tab whose objects showed the pictures of lastShown. */
let shownFor: unknown;

/**
 * The canvas draws for a tab from now on: an object of another tab may have the id of one
 * of this, whose picture it never shows while its own decodes.
 */
export function picturesFor(tab: unknown): void {
  if (tab !== shownFor) {
    shownFor = tab;
    lastShown.clear();
  }
}

/** Whether the data of a picture is known not to decode, so that the canvas skips it. */
export function pictureFailed(src: string): boolean {
  return pictures.failed(src);
}

/** How many bytes the decoded pictures take now, in CanvasKit's memory. */
export function pictureBytes(): number {
  return pictures.bytes;
}

/** Notes the data that an object showed, as the one drawn last. */
function shownBy(id: string, src: string): void {
  lastShown.delete(id);
  lastShown.set(id, src);
  if (lastShown.size > LAST_SHOWN) {
    lastShown.delete(lastShown.keys().next().value as string);
  }
}

/** How faint the box of a picture shows while a worker decodes it. */
export const DECODING_TINT = 0.12;

/**
 * The level that a drawing shows a picture at: whole for an export, else halved as
 * often as it still shows no larger than its pixels.
 *
 * @param scale the pixels of the canvas for each mm of the picture
 */
function levelFor(
  picture: Pick<Picture, "src" | "width" | "height">,
  scale: number,
): number {
  const size = way.whole ? null : sizeOf(picture);
  return size
    ? levelOf(
        Math.max(size.width, size.height),
        Math.max(picture.width, picture.height) * scale,
      )
    : 0;
}

/**
 * The picture that a drawing shows for an object: at its level, decoded once and kept
 * for the next drawing; in the window, while a worker decodes that level, the nearest
 * level kept, else the picture that its object showed before; undefined for none yet,
 * and null for data that CanvasKit can't decode.
 */
function shownImage(
  kit: Kit,
  src: string,
  level: number,
  id: string,
  sized: boolean,
): KitImage | null | undefined {
  const keep = !(way.atOnce && way.whole);
  const kept = pictures.level(src, level, keep);
  if (kept !== undefined) {
    if (kept) {
      shownBy(id, src);
    }
    return kept;
  }
  // A finer level kept draws as well, with its mipmaps.
  const finer = pictures.finer(src, level, keep);
  if (finer) {
    shownBy(id, src);
    return finer;
  }
  if (way.atOnce || !offPage || !sized) {
    // Else the picture whole, decoded here, as one whose data says not how many pixels
    // it has: for a drawing at once, freed once drawn, so that forty of them never sit
    // in CanvasKit's memory together.
    const image = decodedHere(kit, src, !way.atOnce);
    if (image) {
      shownBy(id, src);
    }
    return image;
  }
  void asked(kit, src, level);
  const near = pictures.nearest(src, level);
  if (near) {
    shownBy(id, src);
    return near.image;
  }
  const before = lastShown.get(id);
  return before === undefined
    ? undefined
    : pictures.nearest(before, level)?.image;
}

/**
 * What burns a picture into a material: each pixel in the colour of the burn, as opaque as
 * it is dark, so that its light leaves the material, whether the laser darkens it, as
 * wood, or lightens it, as slate. An engraving, black as deep as it burns over nothing,
 * shows as the comparison of the methods tints it.
 */
function burning(kit: Kit, burn: string): ColorFilter {
  const [red, green, blue] = rgbOf(burn).map((value) => value / 255) as [
    number,
    number,
    number,
  ];
  return kit.ColorFilter.MakeMatrix([
    ...[0, 0, 0, 0, red],
    ...[0, 0, 0, 0, green],
    ...[0, 0, 0, 0, blue],
    ...[-0.2126, -0.7152, -0.0722, 1, 0],
  ]);
}

/**
 * Draws a picture into its box, at the size that the drawing shows it, decoded once
 * and kept for the next drawing; false for data that CanvasKit can't decode. While a
 * worker decodes it, the nearest size kept, or the picture that its object showed
 * before, else its box, faintly.
 *
 * @param burn the colour that it is burnt into a material in, as deep as it is dark; null for its own colours
 * @param scale the pixels of the canvas for each mm of the picture
 * @param id the object of the picture, which shows its last picture while it decodes
 */
function drawPicture(
  kit: Kit,
  canvas: Canvas,
  picture: Pick<Picture, "src" | "width" | "height"> &
    Partial<Pick<Picture, "raster">>,
  burn: string | null,
  scale: number,
  id: string,
): boolean {
  const src = picture.src;
  const level = levelFor(picture, scale);
  const needs = way.needs;
  if (needs) {
    // A drawing that notes what it needs draws nothing.
    if (!pictures.has(src, level)) {
      needs.set(src, (needs.get(src) ?? new Set()).add(level));
    }
    return true;
  }
  const image = shownImage(kit, src, level, id, sizeOf(picture) !== null);
  if (image === null) {
    return false;
  }
  if (!image) {
    const tint = paint(kit, "#808080", "fill");
    tint.setAlphaf(DECODING_TINT);
    canvas.drawRect(kit.XYWHRect(0, 0, picture.width, picture.height), tint);
    tint.delete();
    return true;
  }
  const smooth = new kit.Paint();
  smooth.setAntiAlias(true);
  const filter = burn === null ? null : burning(kit, burn);
  if (filter) {
    smooth.setColorFilter(filter);
    filter.delete();
  }
  drawSmooth(
    kit,
    canvas,
    image,
    kit.XYWHRect(0, 0, image.width(), image.height()),
    kit.XYWHRect(0, 0, picture.width, picture.height),
    smooth,
    // An engraving shows its dots, one for each dot of the machine.
    picture.raster !== undefined,
  );
  smooth.delete();
  if (image === passing) {
    // Drawn, or recorded with its own hold on it for the surface to draw.
    image.delete();
    passing = null;
  }
  return true;
}

/**
 * Whether a box in its own mm lies outside the part of the canvas that a drawing draws
 * on, by the matrix that brings it onto the canvas: a picture there needs no pixels.
 */
function outside(
  matrix: Matrix,
  width: number,
  height: number,
  clip: ArrayLike<number>,
): boolean {
  const [a, b, c, d, e, f] = matrix;
  const xs = [e, a * width + e, c * height + e, a * width + c * height + e];
  const ys = [f, b * width + f, d * height + f, b * width + d * height + f];
  return (
    Math.max(...xs) < (clip[0] as number) ||
    Math.min(...xs) > (clip[2] as number) ||
    Math.max(...ys) < (clip[1] as number) ||
    Math.min(...ys) > (clip[3] as number)
  );
}

/** The colour of the outline of the zone where objects belong on the material. */
export const ZONE_COLOR = "#34c759";

/** The colour of the outlines of the holders on the photo, such as clamps, which are no material. */
export const HOLDER_COLOR = "#ff9f0a";

/** The colour of the stretches of an edge of the material that the photo only guesses, which are dashed. */
export const UNSURE_COLOR = "#ff3b30";

/** The path data of the outlines of a zone, each closed. */
export function zonePath(
  zone: readonly (readonly (readonly [number, number])[])[],
): string {
  return zone
    .map((loop) => `M${loop.map(([x, y]) => `${x} ${y}`).join(" L")} Z`)
    .join(" ");
}

/** How much the veil hides of the bed beyond the artboard, the laser's reach. */
export const BED_VEIL = 0.35;

/**
 * The bed under the drawing, as the toggles of the status bar show it: the photo of
 * the X1's camera in its place, all of it as xTool Studio shows it, beyond the artboard
 * under a veil of the canvas's colour; over it what was found, the outline of the zone
 * where objects belong and those of the holders.
 */
function drawBed(
  kit: Kit,
  canvas: Canvas,
  bed: Bed,
  board: ReturnType<Kit["XYWHRect"]>,
  scale: number,
  veil: string,
  shown: BedView,
): void {
  const photo = shown.photo ? bed.photo : undefined;
  if (photo) {
    canvas.save();
    canvas.concat(rows([1, 0, 0, 1, photo.x, photo.y]));
    drawPicture(kit, canvas, photo, null, scale, "bed");
    canvas.restore();
    canvas.save();
    canvas.clipRect(board, kit.ClipOp.Difference, true);
    const fade = paint(kit, veil, "fill");
    fade.setAlphaf(BED_VEIL);
    canvas.drawRect(
      kit.XYWHRect(photo.x, photo.y, photo.width, photo.height),
      fade,
    );
    fade.delete();
    canvas.restore();
  }
  // Over it, the holders that the photo found, which are no material.
  if (!shown.found) {
    return;
  }
  for (const [loops, colour] of [
    [bed.zone, ZONE_COLOR],
    [bed.holders?.flat(), HOLDER_COLOR],
  ] as const) {
    const outline = loops ? keptPath(kit, zonePath(loops)) : null;
    if (outline) {
      const line = paint(kit, colour, "stroke", 1.5 / scale);
      canvas.drawPath(outline, line);
      line.delete();
    }
  }
  drawUnsure(kit, canvas, bed.unsure ?? [], scale);
}

/** The stretches of the edges of the material that the photo only guesses, each a dashed line. */
function drawUnsure(
  kit: Kit,
  canvas: Canvas,
  lines: readonly (readonly (readonly [number, number])[])[],
  scale: number,
): void {
  const data = lines
    .map((line) => `M${line.map(([x, y]) => `${x} ${y}`).join(" L")}`)
    .join(" ");
  const path = data ? keptPath(kit, data) : null;
  if (!path) {
    return;
  }
  const line = paint(kit, UNSURE_COLOR, "stroke", 2 / scale);
  const dash = kit.PathEffect.MakeDash([6 / scale, 4 / scale], 0);
  line.setPathEffect(dash);
  canvas.drawPath(path, line);
  dash.delete();
  line.delete();
}

/** A paint of a colour as red, green, blue and alpha, for the lines of the grid. */
function rgbaPaint(
  kit: Kit,
  [red, green, blue, alpha]: readonly [number, number, number, number],
  width: number,
): Paint {
  const result = new kit.Paint();
  result.setAntiAlias(false);
  result.setColor(kit.Color4f(red / 255, green / 255, blue / 255, alpha));
  setUp(kit, result, "stroke", width);
  return result;
}

function setUp(
  kit: Kit,
  result: Paint,
  style: "fill" | "stroke",
  width: number,
): void {
  result.setStyle(
    style === "fill" ? kit.PaintStyle.Fill : kit.PaintStyle.Stroke,
  );
  result.setStrokeWidth(width);
}

/**
 * How many parsed paths the canvas keeps, the ones drawn or measured last, and how many
 * characters of path data they may have in all. Both are far more than a traced
 * picture of thousands of paths needs: a drawing that has more paths than the canvas
 * keeps parses every one of them again at each frame, as the oldest goes just before
 * it is drawn.
 */
export const KEPT_PATHS = 50_000;
export const KEPT_PATH_DATA = 16_000_000;

/** Paths or bounds kept by their data, and how many characters of data they have. */
interface Kept<T> {
  readonly entries: Map<string, T>;
  data: number;
}

function keptOf<T>(store: WeakMap<Kit, Kept<T>>, kit: Kit): Kept<T> {
  let kept = store.get(kit);
  if (!kept) {
    kept = { entries: new Map(), data: 0 };
    store.set(kit, kept);
  }
  return kept;
}

/** Whether kept paths or bounds hold more than the canvas keeps. */
function overfull(kept: Kept<unknown>): boolean {
  return kept.entries.size > KEPT_PATHS || kept.data > KEPT_PATH_DATA;
}

/**
 * The paths of the canvas, parsed from their data once and kept while they are drawn:
 * a large path parsed again at each frame, such as the grain of the sample, is what
 * slows a drawing down. The ones drawn longest ago go, and free their memory.
 */
const parsedPaths = new WeakMap<Kit, Kept<Path | null>>();
export function keptPath(kit: Kit, d: string): Path | null {
  const kept = keptOf(parsedPaths, kit);
  const known = kept.entries.get(d);
  if (known !== undefined) {
    // Drawn now: the last to go.
    kept.entries.delete(d);
    kept.entries.set(d, known);
    return known;
  }
  const path = kit.Path.MakeFromSVGString(d);
  kept.entries.set(d, path);
  kept.data += d.length;
  // The ones drawn longest ago go, but never the one drawn now.
  while (overfull(kept) && kept.entries.size > 1) {
    const [oldest, gone] = kept.entries.entries().next().value as [
      string,
      Path | null,
    ];
    kept.entries.delete(oldest);
    kept.data -= oldest.length;
    gone?.delete();
  }
  return path;
}

/** The outline of a shape with tabs, kept for the object as long as it stays the same. */
const tabbedOutlines = new WeakMap<object, string | null>();
function tabbedOutline(object: Exclude<DrawObject, Picture>): string | null {
  if (!object.tabs) {
    return null;
  }
  if (!tabbedOutlines.has(object)) {
    tabbedOutlines.set(object, tabbedPath(object, object.tabs));
  }
  return tabbedOutlines.get(object) as string | null;
}

/** Draws one object with a paint, where the canvas knows how; false where it doesn't. */
function shape(
  kit: Kit,
  canvas: Canvas,
  object: Exclude<DrawObject, Picture>,
  with_: Paint,
): boolean {
  switch (object.kind) {
    case "rect": {
      const rect = kit.XYWHRect(0, 0, object.width, object.height);
      if (object.cornerRadius > 0) {
        canvas.drawRRect(
          kit.RRectXY(rect, object.cornerRadius, object.cornerRadius),
          with_,
        );
      } else {
        canvas.drawRect(rect, with_);
      }
      return true;
    }
    case "ellipse":
      canvas.drawOval(
        kit.XYWHRect(
          -object.radiusX,
          -object.radiusY,
          2 * object.radiusX,
          2 * object.radiusY,
        ),
        with_,
      );
      return true;
    case "path": {
      const path = keptPath(kit, object.d);
      if (!path) {
        return false;
      }
      canvas.drawPath(path, with_);
      return true;
    }
    case "text": {
      // A text draws its outline, which its font gave it.
      const path = object.d ? keptPath(kit, object.d) : null;
      if (!path) {
        return false;
      }
      canvas.drawPath(path, with_);
      return true;
    }
  }
}

/**
 * The colour of the hairline of each process in the outline by process, which the agent
 * looks at: what cuts red, what scores blue, what engraves black, a picture to engrave
 * grey, what prints green, and what has no process light grey.
 */
export const PROCESS_LINES: Record<Process, string> = {
  cut: "#e03131",
  score: "#1971c2",
  "engrave-vector": "#212529",
  "engrave-raster": "#868e96",
  "print-and-cut": "#2f9e44",
  none: "#ced4da",
};

/**
 * The thinnest that a line of the drawing shows in the window, in pixels of the screen,
 * as the phone shows them: a cut of 0.1 mm stays a clear line.
 */
export const LINE_PIXELS = 1.5;

/**
 * A part of the objects of a drawing: all but some, which a drag moves, for the picture
 * that its frames keep under them; or only those, which each frame draws over it; or,
 * on the artboard, only those that reach into the part of the canvas that a step
 * draws anew over the picture of the drawing before it.
 */
export type DrawPart =
  | { readonly skip: ReadonlySet<Id> }
  | { readonly only: ReadonlySet<Id> }
  | { readonly redraw: ReadonlySet<Id> };

/**
 * The objects that the canvas shows, of a drawing in which most lie beyond it, as on
 * another plate or zoomed in: the others draw nothing on it, so the drawing counts
 * them, as drawn where they would be drawn, and goes on.
 */
export interface Shown {
  readonly within: ReadonlySet<Id>;
  /** Whether the drawing draws an object at all, as a path whose data reads. */
  readonly drawable: (object: DrawObject) => boolean;
}

/**
 * A drawing of a document that goes on where it stopped: a project that was just opened,
 * whose thousands of paths CanvasKit has yet to read, shows as much of itself as a frame
 * may take, and the rest with the frames after it. All its parts together draw what
 * drawDocument draws at once, step by step in the same order.
 */
export interface DrawingRun {
  /** Draws on, an object at a time, until all is drawn or `enough` says so after one; whether all is drawn. */
  go(enough: () => boolean): boolean;
  /** What it drew so far. */
  readonly drawn: Drawn;
  /** Gives up what is left of it, and frees what it holds. */
  stop(): void;
}

/** What drawDocument takes. */
type DrawArguments = Parameters<typeof drawingSteps>;

/** The drawing of a document as drawDocument draws it, to be drawn in parts. */
export function drawingRun(...of: DrawArguments): DrawingRun {
  const steps = drawingSteps(...of);
  let drawn: Drawn = { objects: 0, skipped: 0 };
  let done = false;
  return {
    go(enough) {
      while (!done) {
        const step = steps.next();
        drawn = step.value;
        done = step.done === true;
        if (!done && enough()) {
          break;
        }
      }
      return done;
    },
    get drawn() {
      return drawn;
    },
    stop() {
      steps.return(drawn);
      done = true;
    },
  };
}

/** The middle of an object on the canvas, in mm, by its box in its own mm. */
function middleOn(kit: Kit, object: DrawObject): Point {
  const [left, top, right, bottom] =
    object.kind === "image" || object.kind === "rect"
      ? [0, 0, object.width, object.height]
      : object.kind === "ellipse"
        ? [0, 0, 0, 0]
        : (pathBounds(kit, object.d ?? "") ?? [0, 0, 0, 0]);
  const [a, b, c, d, e, f] = object.transform;
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  return [a * x + c * y + e, b * x + d * y + f];
}

/**
 * Tells of an object of a process whether an ink prints it in its colours on the plate
 * that it lies on, rather than a laser burning it: on the O1, and on the C1 where the
 * tool of its layer is the ink.
 */
function printing(
  kit: Kit,
  document: Document,
): (object: DrawObject, layer: Layer, process: Process) => boolean {
  const machines = Array.from(
    { length: platesOf(document) },
    (_, at) => plateArtboard(document, at).machine,
  );
  const alike = machines.every((each) => each === machines[0]);
  return (object, layer, process) => {
    const machine = alike
      ? machines[0]
      : machines[plateAt(document, ...middleOn(kit, object))];
    return (
      isO1(machine) ||
      (machine === "c1" && c1ToolOf({ ...layer, process }) === "print")
    );
  };
}

/** Draws a document at once, as drawingSteps says, and says what it drew. */
export function drawDocument(...of: DrawArguments): Drawn {
  const steps = drawingSteps(...of);
  let step = steps.next();
  while (!step.done) {
    step = steps.next();
  }
  return step.value;
}

/**
 * Draws the document in the view onto the canvas, and says what it drew; in the outline
 * view each shape as its hairline, in its own colour or, by "process", in the colour of
 * its process. With a part, only those objects: those that a drag moves come without
 * the artboard under them, over the picture of the rest. With the bed, its photo and
 * what was found on it under the drawing, or as the toggles show them. With a line width, in pixels
 * of the canvas, no line shows thinner, as on the phone: a cut of 0.1 mm stays a clear
 * line at any zoom; made of its material, a line keeps its own width. With the objects
 * that the canvas shows, only those. It stops before each object that it draws, and says
 * what it drew so far.
 */
function* drawingSteps(
  kit: Kit,
  canvas: Canvas,
  document: Document,
  view: View,
  colors: CanvasColors = LIGHT,
  grid: Grid | null = null,
  outline: boolean | "process" = false,
  look: Look | null = null,
  bed: boolean | BedView = false,
  plates = 1,
  part: DrawPart | null = null,
  hole: Hole | null = null,
  lineWidth = 0,
  shown: Shown | null = null,
): Generator<Drawn, Drawn> {
  const toScreen = viewMatrix(view);
  const redraw = part && "redraw" in part ? part.redraw : null;
  // A new drawing: the pictures that the one before showed may go from now on. Not
  // for a part drawn anew, whose picture of the rest still shows those beyond it.
  if (!redraw) {
    pictures.drawing();
  }
  const thinnest = look ? 0 : lineWidth;
  // The width of a line of an object in its own mm, at least the thinnest on the
  // screen, by the scale of the view and of the object itself.
  const widthOf = (object: DrawObject, width: number) => {
    const [a, b, c, d] = object.transform;
    const pixels = view.scale * Math.sqrt(Math.abs(a * d - b * c));
    return Math.max(width, thinnest / Math.max(pixels, 1e-9));
  };
  const only = part && "only" in part ? part.only : null;
  const skip = part && "skip" in part ? part.skip : null;
  // Drawn anew where the canvas clips it, the backdrop and of the objects those that
  // reach into it.
  const drawsOnly = only ?? redraw;
  if (!only) {
    drawBackdrop(kit, canvas, document, view, colors, grid, look, bed, plates);
    if (hole) {
      clearHole(kit, canvas, hole, view);
    }
  }

  let objects = 0;
  let skipped = 0;
  /** The ids of the objects skipped. */
  const skips = new Set<Id>();
  const skipOne = (id: Id) => {
    skipped += 1;
    skips.add(id);
  };
  const soFar = (): Drawn =>
    skips.size > 0 ? { objects, skipped, skips } : { objects, skipped };
  /** Where the canvas draws, in its pixels, read at the first picture. */
  let clip: ArrayLike<number> | undefined;
  // The outlines that a laser cuts or scores come last, over every fill: whatever the
  // order of the layers, a fill never hides a line that the machine will cut.
  const outlines: {
    id: Id;
    object: Exclude<DrawObject, Picture>;
    line: Paint;
    drawn: boolean;
  }[] = [];
  const printed = look ? printing(kit, document) : null;
  // A shape with tabs strokes its outline with their gaps.
  const tabbed = (
    object: Exclude<DrawObject, Picture>,
  ): Exclude<DrawObject, Picture> => {
    const d = tabbedOutline(object);
    return d ? { ...object, kind: "path", d } : object;
  };
  // One paint for each colour, style and width that the objects take, made once for
  // the drawing and freed at its end: thousands of paths in a few colours take a few.
  const paints = new Map<string, Paint>();
  const paintOf = (color: string, style: "fill" | "stroke", width = 0) => {
    const key = `${style} ${width} ${color}`;
    let made = paints.get(key);
    if (!made) {
      made = paint(kit, color, style, width);
      paints.set(key, made);
    }
    return made;
  };
  const draw = (object: Exclude<DrawObject, Picture>, each: Paint) => {
    canvas.save();
    canvas.concat(rows(multiply(toScreen, object.transform)));
    const drawn = shape(kit, canvas, object, each);
    canvas.restore();
    return drawn;
  };
  /** Draws with a paint of its own, such as a gradient, which goes after. */
  const drawOnce = (object: Exclude<DrawObject, Picture>, each: Paint) => {
    const drawn = draw(object, each);
    each.delete();
    return drawn;
  };
  try {
    for (const layer of document.layers) {
      if (!layer.visible) {
        continue;
      }
      for (const id of layer.objects) {
        const own = document.objects[id];
        if (!own || (drawsOnly ? !drawsOnly.has(id) : skip?.has(id))) {
          continue;
        }
        const process = own.process ?? layer.process;
        // Made of its material: in the colours of the burn or of its print, and only what
        // is made.
        const inked = printed?.(own, layer, process) ?? false;
        const object = look ? lookedObject(own, process, look, inked) : own;
        if (!object) {
          continue;
        }
        if (shown && !shown.within.has(id)) {
          if (shown.drawable(object)) {
            objects += 1;
          } else {
            skipOne(id);
          }
          continue;
        }
        yield soFar();
        // The outline view: each shape as the hairline of its outline, a picture as its
        // frame; one that only helps to draw is such a hairline in every view, in purple.
        if ((outline && !look) || object.helper) {
          const color = object.helper
            ? colors.helper
            : outline === "process"
              ? PROCESS_LINES[process]
              : (object.style.stroke ??
                object.style.gradient?.stops[0]?.color ??
                object.style.fill ??
                colors.edge);
          const outlined =
            object.kind === "image"
              ? ({
                  ...object,
                  kind: "rect",
                  cornerRadius: 0,
                } as unknown as Exclude<DrawObject, Picture>)
              : tabbed(object);
          // An area kept free shows the place it keeps, tinted in purple.
          if (isReserved(object)) {
            const tint = paint(kit, colors.helper, "fill");
            tint.setAlphaf(RESERVED_TINT);
            drawOnce(outlined, tint);
          }
          const shown = draw(
            outlined,
            paintOf(color, "stroke", widthOf(outlined, 0)),
          );
          if (shown) {
            objects += 1;
          } else {
            skipOne(id);
          }
          continue;
        }
        if (object.kind === "image") {
          const matrix = multiply(toScreen, object.transform);
          // A picture beyond what the canvas shows needs none of its pixels.
          clip ??= canvas.getDeviceClipBounds();
          if (outside(matrix, object.width, object.height, clip)) {
            objects += 1;
            continue;
          }
          canvas.save();
          canvas.concat(rows(matrix));
          // A depth map lies on the photo that it came from, which its clear light would
          // show: on a sheet of its own, it shows the relief alone. Made of its material,
          // the photo isn't made, so the burn shows on the material there.
          if (object.depth && !look) {
            const sheet = paint(kit, colors.artboard, "fill");
            canvas.drawRect(
              kit.XYWHRect(0, 0, object.width, object.height),
              sheet,
            );
            sheet.delete();
          }
          const shown = drawPicture(
            kit,
            canvas,
            object,
            look && !inked && process !== "print-and-cut" ? look.engrave : null,
            view.scale * mostEnlarged(object.transform),
            object.id,
          );
          canvas.restore();
          if (shown) {
            objects += 1;
          } else {
            skipOne(id);
          }
          continue;
        }
        const cuts = process === "cut" || process === "score";
        const { fill, gradient, stroke, strokeWidth } = object.style;
        // The machine makes one without any colour too: it shows as a hairline, so that
        // nobody cuts what they can't see.
        const bare =
          colors.bare &&
          !look &&
          process !== "none" &&
          !(fill || gradient || stroke);
        const line = bare ? PROCESS_LINES[process] : stroke;
        let drawn = true;
        if (gradient) {
          drawn = drawOnce(object, gradientPaint(kit, object, gradient));
        } else if (fill) {
          drawn = draw(object, paintOf(fill, "fill"));
        }
        if (line) {
          // A stroke of 0 mm is a hairline, as thin as the screen draws.
          const painted = paintOf(
            line,
            "stroke",
            widthOf(object, bare ? 0 : strokeWidth),
          );
          if (cuts) {
            outlines.push({ id, object, line: painted, drawn });
            continue;
          }
          drawn = draw(tabbed(object), painted) && drawn;
        }
        if (drawn) {
          objects += 1;
        } else {
          skipOne(id);
        }
      }
    }
    for (const { id, object, line, drawn } of outlines) {
      yield soFar();
      if (draw(tabbed(object), line) && drawn) {
        objects += 1;
      } else {
        skipOne(id);
      }
    }
  } finally {
    // Also where the drawing is given up before its end.
    for (const each of paints.values()) {
      each.delete();
    }
  }
  return soFar();
}

/**
 * A frame on the artboard in mm, such as where the live video of the X1 lies, which the
 * drawing leaves clear: its own layer under the canvas shows through.
 */
export interface Hole {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Clears a frame of the canvas to nothing, where the view shows it, for what lies
 * under the canvas; what is drawn after it comes over it, as the grid and the objects.
 */
export function clearHole(
  kit: Kit,
  canvas: Canvas,
  hole: Hole,
  view: View,
): void {
  canvas.save();
  canvas.clipRect(
    kit.XYWHRect(
      view.offsetX + hole.x * view.scale,
      view.offsetY + hole.y * view.scale,
      hole.width * view.scale,
      hole.height * view.scale,
    ),
    kit.ClipOp.Intersect,
    true,
  );
  canvas.clear(kit.Color4f(0, 0, 0, 0));
  canvas.restore();
}

/**
 * The background of a drawing: the canvas in its colour, the artboard and the sheets
 * beside it, the bed of the laser where it shows, and the grid.
 */
function drawBackdrop(
  kit: Kit,
  canvas: Canvas,
  document: Document,
  view: View,
  colors: CanvasColors,
  grid: Grid | null,
  look: Look | null,
  bed: boolean | BedView,
  plates: number,
): void {
  canvas.clear(kit.parseColorString(colors.background));
  const toScreen = viewMatrix(view);
  canvas.save();
  canvas.concat(rows(toScreen));
  const board = kit.XYWHRect(
    0,
    0,
    document.artboard.width,
    document.artboard.height,
  );
  // Made of its material, the sheet in its colour, and the grain across it of wood.
  const boardFill = paint(kit, look ? look.sheet : colors.artboard, "fill");
  canvas.drawRect(board, boardFill);
  // The places of the variants beside the artboard, each a sheet like it, by the
  // top left corner of each in mm.
  const corners: (readonly [number, number])[] = variantsOf(document)
    .filter((each) => each.name !== "A")
    .map((each) => [variantShift(document, each.name), 0] as const);
  // The further plates of the drawing, or of an order that a sheet shows, in rows
  // from it, each a sheet like it.
  // Each plate is as large as the working area of the machine that it is made on.
  const sizes: { width: number; height: number }[] = corners.map(
    () => document.artboard,
  );
  for (let at = 1; at < plates; at += 1) {
    corners.push(plateCornerOf(document, at));
    sizes.push(
      at < platesOf(document) ? plateArtboard(document, at) : document.artboard,
    );
  }
  const places = corners.map(([left, top], at) =>
    kit.XYWHRect(
      left,
      top,
      (sizes[at] as { width: number }).width,
      (sizes[at] as { height: number }).height,
    ),
  );
  for (const place of places) {
    canvas.drawRect(place, boardFill);
  }
  boardFill.delete();
  // The grain on each sheet, the artboard and those beside it.
  if (look?.grain) {
    const lines = paint(kit, look.grain, "stroke", 0.35);
    lines.setAlphaf(0.55);
    for (const [at, [left, top]] of [[0, 0] as const, ...corners].entries()) {
      const { width, height } =
        at === 0
          ? document.artboard
          : (sizes[at - 1] as { width: number; height: number });
      const grain = keptPath(kit, grainPath(width, height));
      if (grain) {
        canvas.save();
        canvas.concat(rows([1, 0, 0, 1, left, top]));
        canvas.drawPath(grain, lines);
        canvas.restore();
      }
    }
    lines.delete();
  }
  // The window shows the bed of the laser under the drawing, as the toggles show it;
  // the pictures of the artboard and its look as made of its material never.
  // It lies under its plate, the one shown when the photo was taken.
  const shown = bed === true ? BED_SHOWN : bed;
  if (shown && !look && document.bed) {
    canvas.save();
    const under = bedPlate(document);
    const [left, top] = plateCornerOf(document, under);
    const { width, height } = plateArtboard(document, under);
    canvas.concat(rows([1, 0, 0, 1, left, top]));
    drawBed(
      kit,
      canvas,
      document.bed,
      kit.XYWHRect(0, 0, width, height),
      view.scale,
      colors.background,
      shown,
    );
    canvas.restore();
  }
  // On the plate of a back, the front turned over: its blank, the line that it turns
  // over about, and the outlines of its parts, so that the back lands on them.
  if (!look) {
    drawTurnedFronts(kit, canvas, document, view.scale);
  }
  // The blank that the drawing is for, as the window shows it under the drawing.
  if (shown && !look) {
    drawBlanks(kit, canvas, document, view.scale, colors.background);
  }
  canvas.restore();
  // The grid on every sheet, the artboard and each place beside it, as large as it is.
  if (grid) {
    drawGrid(kit, canvas, view, colors, grid, [
      { left: 0, top: 0, ...document.artboard },
      ...corners.map(([left, top], at) => ({
        left,
        top,
        ...(sizes[at] as { width: number; height: number }),
      })),
    ]);
  }
  canvas.save();
  canvas.concat(rows(toScreen));
  const boardEdge = paint(kit, colors.edge, "stroke", 1 / view.scale);
  for (const place of [board, ...places]) {
    canvas.drawRect(place, boardEdge);
  }
  boardEdge.delete();
  canvas.restore();
}

/** The colour of the line round where a blank takes print, quiet beside those of the drawing. */
export const BLANK_COLOR = "#8e8e93";

/** How much of the artboard shows where a blank that is no rectangle has nothing to print on. */
const BESIDE_BLANK = 0.75;

/** The path data of what of its artboard lies beside a blank, kept for its outline. */
const besidePaths = new WeakMap<BlankShape, string>();

/**
 * What of an artboard lies beside a blank: the artboard with the outline of the blank as a
 * hole in it, whose loops turn against it, and against each other where one lies in another,
 * as a path without a rule of its own is filled by how its lines turn.
 */
export function besideBlank(
  outline: BlankShape,
  width: number,
  height: number,
): string {
  const known = besidePaths.get(outline);
  if (known !== undefined) {
    return known;
  }
  const loops = outline.map((loop, at) => {
    const twice = loop.reduce((sum, [x, y], next) => {
      const [nx, ny] = loop[(next + 1) % loop.length] as Point;
      return sum + x * ny - nx * y;
    }, 0);
    const within = outline.filter(
      (other, index) => index !== at && inZone([other], loop[0] as Point),
    ).length;
    return twice > 0 === (within % 2 === 0) ? [...loop].reverse() : loop;
  });
  const path = `M0 0 L${width} 0 L${width} ${height} L0 ${height} Z ${zonePath(loops)}`;
  besidePaths.set(outline, path);
  return path;
}

/**
 * The blank that the drawing lies on, on each plate that is one of it: what lies beside a
 * round one under a veil of the canvas's colour, its rim as a thin line, and where it takes
 * print as a dashed one, which the check goes by.
 */
function drawBlanks(
  kit: Kit,
  canvas: Canvas,
  document: Document,
  scale: number,
  veil: string,
): void {
  const { outline, area } = blankOn(document) ?? {};
  const { width, height } = document.artboard;
  for (const plate of outline || area ? blankPlates(document) : []) {
    canvas.save();
    canvas.concat(rows([1, 0, 0, 1, ...plateCornerOf(document, plate)]));
    const rim = outline ? keptPath(kit, zonePath(outline)) : null;
    if (outline && rim) {
      const line = paint(kit, BLANK_COLOR, "stroke", 1 / scale);
      canvas.drawPath(rim, line);
      line.delete();
      const fade = paint(kit, veil, "fill");
      fade.setAlphaf(BESIDE_BLANK);
      canvas.drawPath(
        keptPath(kit, besideBlank(outline, width, height)) as Path,
        fade,
      );
      fade.delete();
    }
    const inner = area ? keptPath(kit, zonePath(area)) : null;
    if (inner) {
      const line = paint(kit, BLANK_COLOR, "stroke", 1 / scale);
      const dash = kit.PathEffect.MakeDash([5 / scale, 4 / scale], 0);
      line.setPathEffect(dash);
      canvas.drawPath(inner, line);
      dash.delete();
      line.delete();
    }
    canvas.restore();
  }
}

/** The colour of what the plate of a back shows of its front, turned over. */
export const TURNED = "#0a84ff";

/** The path data of a front turned over, kept for it as long as it stays the same. */
const turnedPaths = new WeakMap<Turned, string>();

/**
 * The front of each back turned over onto its plate: the blank as a frame, the line
 * that it turns over about, and the outlines of the front's parts, in thin lines of
 * the accent, under the drawing.
 */
function drawTurnedFronts(
  kit: Kit,
  canvas: Canvas,
  document: Document,
  scale: number,
): void {
  for (const back of document.plateBacks ?? []) {
    const turned = turnedFront(document, back.plate);
    if (!turned) {
      continue;
    }
    const { blank, axis, outlines } = turned;
    const line = paint(kit, TURNED, "stroke", 1 / scale);
    canvas.drawRect(
      kit.XYWHRect(blank.x, blank.y, blank.width, blank.height),
      line,
    );
    let d = turnedPaths.get(turned);
    if (d === undefined) {
      d = [
        `M${axis[0][0]} ${axis[0][1]}L${axis[1][0]} ${axis[1][1]}`,
        ...outlines.map(
          (points) => `M${points.map(([x, y]) => `${x} ${y}`).join("L")}`,
        ),
      ].join("");
      turnedPaths.set(turned, d);
    }
    const path = keptPath(kit, d);
    if (path) {
      line.setAlphaf(0.7);
      canvas.drawPath(path, line);
    }
    line.delete();
  }
}

type Bounds = readonly [number, number, number, number];

/** The bounds of the path data measured last, by its data, for each CanvasKit. */
const measuredBounds = new WeakMap<Kit, Kept<Bounds | null>>();

/**
 * The bounds of SVG path data, as CanvasKit measures them; null for data it can't read.
 * Kept for the data, as the inspector, the snapping and the selection ask for the
 * same paths at each paint, and a move changes an object's place, not its data. The
 * path is parsed once, for its box and for its drawing alike, as the canvas measures
 * what a step brings just before it draws it: a traced picture parsed twice took the
 * canvas half a second.
 */
export function pathBounds(kit: Kit, d: string): Bounds | null {
  const kept = keptOf(measuredBounds, kit);
  const known = kept.entries.get(d);
  if (known !== undefined) {
    return known;
  }
  const path = keptPath(kit, d);
  let bounds: Bounds | null = null;
  if (path) {
    const [left = 0, top = 0, right = 0, bottom = 0] = Array.from(
      path.computeTightBounds(),
    );
    bounds = [left, top, right, bottom];
  }
  kept.entries.set(d, bounds);
  kept.data += d.length;
  if (overfull(kept)) {
    kept.entries.clear();
    kept.data = 0;
  }
  return bounds;
}

/** The size of the squares at the corners of a selection, in pixels of the canvas. */
export const HANDLE = 7;

/** How far above the box of the selection its turning handle sits, in pixels of the screen. */
export const ROTATE_GAP = 24;

/**
 * Draws the selection in the accent colour, in pixels of the screen so that it keeps
 * its size at every zoom: the outline of each box, and around them all the frame with
 * a square at each corner and at each edge that is long enough, and a circle above it on
 * a stem that turns it.
 */
export function drawSelection(
  kit: Kit,
  canvas: Canvas,
  boxes: readonly Box[],
  view: View,
  accent: string,
  ratio = 1,
  frame: Box | null = null,
): void {
  const line = paint(kit, accent, "stroke", ratio);
  const handleFill = paint(kit, "#ffffff", "fill");
  const size = HANDLE * ratio;
  const screen = (box: Box) => {
    const left = box.x * view.scale + view.offsetX;
    const top = box.y * view.scale + view.offsetY;
    return [
      left,
      top,
      box.width * view.scale,
      box.height * view.scale,
    ] as const;
  };
  // Each object of several gets its own outline, without handles.
  if (boxes.length > 1 || !frame) {
    for (const box of boxes) {
      const [left, top, width, height] = screen(box);
      canvas.drawRect(kit.XYWHRect(left, top, width, height), line);
    }
  }
  if (frame) {
    const [left, top, width, height] = screen(frame);
    canvas.drawRect(kit.XYWHRect(left, top, width, height), line);
    const middle = left + width / 2;
    const gap = ROTATE_GAP * ratio;
    canvas.drawLine(middle, top, middle, top - gap, line);
    const turn = kit.XYWHRect(
      middle - size / 2,
      top - gap - size / 2,
      size,
      size,
    );
    canvas.drawOval(turn, handleFill);
    canvas.drawOval(turn, line);
    const places = handlePoints({ x: left, y: top, width, height }, gap);
    for (const name of handlesOf(width, height, SIDE_WITH_HANDLE * ratio)) {
      if (name === "rotate") {
        continue;
      }
      const [x, y] = places[name];
      const handle = kit.XYWHRect(x - size / 2, y - size / 2, size, size);
      canvas.drawRect(handle, handleFill);
      canvas.drawRect(handle, line);
    }
  }
  line.delete();
  handleFill.delete();
}

/** A sheet that the grid lies on: its top left corner and its size, in mm. */
interface Sheet {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The grid on the artboard and on each sheet beside it, in pixels of the screen so that
 * its lines stay one pixel wide and sharp at every zoom: the thin lines as strong as the
 * zoom spreads them, the thick ones always.
 */
function drawGrid(
  kit: Kit,
  canvas: Canvas,
  view: View,
  colors: CanvasColors,
  grid: Grid,
  sheets: readonly Sheet[],
): void {
  // Only what the canvas shows: a sheet beyond it draws no line, one in it only its
  // lines within it, so that many plates at a close zoom stay fast.
  const [fromX = 0, fromY = 0, toX = 0, toY = 0] = canvas.getDeviceClipBounds();
  // Where the zoom lets no thin line show, the thick ones alone, as thin ones a tenth of
  // a mm apart on a large sheet are thousands.
  const spacing =
    grid.strength > 0
      ? grid.spacing
      : { minor: grid.spacing.major, major: grid.spacing.major };
  // The lines of a side that starts at a pixel, between two pixels of the canvas.
  const lines = (start: number, extent: number, from: number, to: number) =>
    gridLines(
      spacing,
      extent,
      (from - start - 1) / view.scale,
      (to - start + 1) / view.scale,
    );
  const shown = sheets
    .map((sheet) => ({
      left: view.offsetX + sheet.left * view.scale,
      top: view.offsetY + sheet.top * view.scale,
      width: sheet.width * view.scale,
      height: sheet.height * view.scale,
      sheet,
    }))
    .filter(
      ({ left, top, width, height }) =>
        left < toX && left + width > fromX && top < toY && top + height > fromY,
    )
    .map((place) => ({
      ...place,
      across: lines(place.left, place.sheet.width, fromX, toX),
      down: lines(place.top, place.sheet.height, fromY, toY),
    }));
  // The middle of a pixel, so that a line of one pixel covers exactly one.
  const crisp = (at: number) => Math.round(at) + 0.5;
  const draw = (
    color: readonly [number, number, number, number],
    which: "minor" | "major",
  ) => {
    const line = rgbaPaint(kit, color, 1);
    for (const { left, top, width, height, across, down } of shown) {
      for (const x of across[which]) {
        const at = crisp(left + x * view.scale);
        if (at > fromX && at < toX) {
          canvas.drawLine(at, top, at, top + height, line);
        }
      }
      for (const y of down[which]) {
        const at = crisp(top + y * view.scale);
        if (at > fromY && at < toY) {
          canvas.drawLine(left, at, left + width, at, line);
        }
      }
    }
    line.delete();
  };
  if (grid.strength > 0) {
    const [red, green, blue, alpha] = colors.minor;
    draw([red, green, blue, alpha * grid.strength], "minor");
  }
  draw(colors.major, "major");
}

/** The points and handles that the pen and the editing of points show on the canvas, in mm. */
export interface PointsOverlay {
  readonly anchors: readonly {
    readonly at: readonly [number, number];
    readonly selected?: boolean;
    /** Larger, such as the first point of the pen, which a click closes on. */
    readonly large?: boolean;
  }[];
  readonly handles: readonly {
    readonly from: readonly [number, number];
    readonly to: readonly [number, number];
  }[];
  /** The sides that constraints keep, from a point to the next, drawn thicker. */
  readonly kept?: readonly {
    readonly from: readonly [number, number];
    readonly to: readonly [number, number];
  }[];
}

/** The size of the square of a point, and of the circle of a handle, in pixels of the canvas. */
export const ANCHOR = 7;
export const HANDLE_END = 6;

/**
 * Draws the points and handles in the accent colour, in pixels of the screen so that
 * they keep their size at every zoom: each side that constraints keep a line of three
 * pixels, each handle a line from its point to a circle, each point a white square,
 * filled with the accent when it is selected.
 */
export function drawPoints(
  kit: Kit,
  canvas: Canvas,
  overlay: PointsOverlay,
  view: View,
  accent: string,
  ratio = 1,
): void {
  const screen = ([x, y]: readonly [number, number]) =>
    [x * view.scale + view.offsetX, y * view.scale + view.offsetY] as const;
  const line = paint(kit, accent, "stroke", ratio);
  const white = paint(kit, "#ffffff", "fill");
  const filled = paint(kit, accent, "fill");
  const thick = paint(kit, accent, "stroke", 3 * ratio);
  for (const side of overlay.kept ?? []) {
    const [x0, y0] = screen(side.from);
    const [x1, y1] = screen(side.to);
    canvas.drawLine(x0, y0, x1, y1, thick);
  }
  for (const handle of overlay.handles) {
    const [x0, y0] = screen(handle.from);
    const [x1, y1] = screen(handle.to);
    canvas.drawLine(x0, y0, x1, y1, line);
    const end = HANDLE_END * ratio;
    const circle = kit.XYWHRect(x1 - end / 2, y1 - end / 2, end, end);
    canvas.drawOval(circle, white);
    canvas.drawOval(circle, line);
  }
  for (const anchor of overlay.anchors) {
    const [x, y] = screen(anchor.at);
    const size = (anchor.large ? ANCHOR + 3 : ANCHOR) * ratio;
    const square = kit.XYWHRect(x - size / 2, y - size / 2, size, size);
    canvas.drawRect(square, anchor.selected ? filled : white);
    canvas.drawRect(square, line);
  }
  line.delete();
  white.delete();
  filled.delete();
  thick.delete();
}

/** The colour of the smart guides, apart from the accent of the selection. */
export const GUIDE_COLOR = "#ff2d55";
/** The colour of the distances of a move to the objects beside it. */
export const DISTANCE_COLOR = "#ff9f0a";
/** The colour of the guides of the rulers, which stay: a cyan apart from the smart guides. */
export const RULER_GUIDE_COLOR = "#00a6d6";

/** The point that the pointer snapped to: a small square around it, in the colour of the guides. */
export function drawSnapMark(
  kit: Kit,
  canvas: Canvas,
  [x, y]: readonly [number, number],
  view: View,
  ratio = 1,
): void {
  const line = paint(kit, GUIDE_COLOR, "stroke", ratio);
  const half = 4 * ratio;
  const sx = x * view.scale + view.offsetX;
  const sy = y * view.scale + view.offsetY;
  canvas.drawRect(kit.XYWHRect(sx - half, sy - half, 2 * half, 2 * half), line);
  line.delete();
}

/** The colour of the ring around the place of a finding of the check. */
export const FINDING_COLOR = "#ff3b30";

/**
 * The place of a finding of the check that the list shows: a ring around it, which
 * keeps its size in pixels at every zoom.
 */
export function drawFindingMark(
  kit: Kit,
  canvas: Canvas,
  [x, y]: readonly [number, number],
  view: View,
  ratio = 1,
): void {
  const line = paint(kit, FINDING_COLOR, "stroke", 2 * ratio);
  const radius = 12 * ratio;
  canvas.drawOval(
    kit.XYWHRect(
      x * view.scale + view.offsetX - radius,
      y * view.scale + view.offsetY - radius,
      2 * radius,
      2 * radius,
    ),
    line,
  );
  line.delete();
}

/** The smart guides while the selection moves, a line of a pixel each. */
export function drawGuides(
  kit: Kit,
  canvas: Canvas,
  guides: readonly Guide[],
  view: View,
  ratio = 1,
  color = GUIDE_COLOR,
): void {
  const line = paint(kit, color, "stroke", ratio);
  for (const guide of guides) {
    const at =
      guide.at * view.scale +
      (guide.axis === "x" ? view.offsetX : view.offsetY);
    const from =
      guide.from * view.scale +
      (guide.axis === "x" ? view.offsetY : view.offsetX);
    const to =
      guide.to * view.scale +
      (guide.axis === "x" ? view.offsetY : view.offsetX);
    if (guide.axis === "x") {
      canvas.drawLine(at, from, at, to, line);
    } else {
      canvas.drawLine(from, at, to, at, line);
    }
  }
  line.delete();
}

/** The selection rectangle while it is dragged: a faint fill in the accent, and its edge. */
export function drawMarquee(
  kit: Kit,
  canvas: Canvas,
  rect: Box,
  view: View,
  accent: string,
  ratio = 1,
): void {
  const screen = kit.XYWHRect(
    rect.x * view.scale + view.offsetX,
    rect.y * view.scale + view.offsetY,
    rect.width * view.scale,
    rect.height * view.scale,
  );
  const fill = paint(kit, accent, "fill");
  fill.setAlphaf(0.12);
  const edge = paint(kit, accent, "stroke", ratio);
  canvas.drawRect(screen, fill);
  canvas.drawRect(screen, edge);
  fill.delete();
  edge.delete();
}

/**
 * The outline of an object under the pointer that a click would take, while a side,
 * a curve or another object is chosen: in the accent colour, two pixels of the screen
 * wide, a picture by its frame; nothing for one without an outline.
 */
export function drawHighlight(
  kit: Kit,
  canvas: Canvas,
  object: DrawObject,
  view: View,
  accent: string,
  ratio = 1,
): void {
  const outlines =
    object.kind === "image"
      ? [
          {
            points: [
              [0, 0],
              [object.width, 0],
              [object.width, object.height],
              [0, object.height],
            ] as Point[],
            closed: true,
          },
        ]
      : polylines(object);
  const [a, b, c, d, e, f] = object.transform;
  const screen = ([x, y]: Point) =>
    `${(a * x + c * y + e) * view.scale + view.offsetX} ${(b * x + d * y + f) * view.scale + view.offsetY}`;
  const data = (outlines ?? [])
    .filter((line) => line.points.length > 1)
    .map(
      (line) =>
        `M${line.points.map(screen).join(" L")}${line.closed ? " Z" : ""}`,
    )
    .join(" ");
  const path = data ? kit.Path.MakeFromSVGString(data) : null;
  if (!path) {
    return;
  }
  const line = paint(kit, accent, "stroke", 2 * ratio);
  canvas.drawPath(path, line);
  line.delete();
  path.delete();
}

/** The line of the tool Measure from one point to another, its ends marked. */
export function drawMeasure(
  kit: Kit,
  canvas: Canvas,
  from: readonly [number, number],
  to: readonly [number, number],
  view: View,
  accent: string,
  ratio = 1,
): void {
  const screen = ([x, y]: readonly [number, number]) =>
    [x * view.scale + view.offsetX, y * view.scale + view.offsetY] as const;
  const [x0, y0] = screen(from);
  const [x1, y1] = screen(to);
  const line = paint(kit, accent, "stroke", ratio);
  const dot = paint(kit, accent, "fill");
  canvas.drawLine(x0, y0, x1, y1, line);
  for (const [x, y] of [
    [x0, y0],
    [x1, y1],
  ] as const) {
    canvas.drawOval(
      kit.XYWHRect(x - 3 * ratio, y - 3 * ratio, 6 * ratio, 6 * ratio),
      dot,
    );
  }
  line.delete();
  dot.delete();
}

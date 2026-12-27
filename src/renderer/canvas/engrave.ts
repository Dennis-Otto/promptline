/**
 * The engraving of a picture in the window, which has CanvasKit: the picture as it
 * came, decoded, drawn at the dots per mm of the laser onto white, read as pixels,
 * engraved in grey or in black and white, and encoded as PNG again. The step keeps the
 * picture as it came, so that Original brings it back.
 */

import { bytesBase64, dataUrlBytes } from "../../shared/base64.ts";
import { pixelsIn, shownBox } from "../../shared/clear-rim.ts";
import { cutOut, silhouetteOf } from "../../shared/crystal/cutout.ts";
import { clearedBackground } from "../../shared/document/background.ts";
import { clipPixels, pictureLoops } from "../../shared/document/clip.ts";
import {
  type Area,
  compareArea,
  type Pixels,
  type Tint,
} from "../../shared/document/compare.ts";
import {
  DEPTH_LONGEST,
  depthGreys,
  depthInputSize,
  type MadeDepth,
} from "../../shared/document/depth.ts";
import {
  DOTS_PER_MM,
  engrave,
  engravingSize,
  greys,
  linesOf,
  MAX_RASTER_PIXELS,
  type PictureRaster,
  type Raster,
  type RasterMode,
} from "../../shared/document/dither.ts";
import { type ExactFound, exactParts } from "../../shared/document/exact.ts";
import { boxArea } from "../../shared/document/frame-matters.ts";
import {
  type CropArea,
  pictureSize,
  withinPicture,
} from "../../shared/document/image.ts";
import { type Ink, inkOf, type TracedWhat } from "../../shared/document/ink.ts";
import {
  type LayeredOptions,
  layeredOutlines,
} from "../../shared/document/layered.ts";
import type {
  DepthMethod,
  Document,
  Id,
  Picture,
} from "../../shared/document/model.ts";
import type { Point } from "../../shared/document/path-data.ts";
import {
  type Draft,
  parsePath,
  toPathData,
} from "../../shared/document/path-data.ts";
import { traceOutline } from "../../shared/document/trace.ts";
import { traceColors } from "../../shared/document/trace-colors.ts";
import {
  MOST_TRACE_PIXELS,
  traceScale,
  upscaled,
} from "../../shared/document/upscale.ts";
import {
  type Smoothness,
  type VectorizeMode,
  vectorized,
} from "../../shared/document/vectorize.ts";
import {
  hasClearBackground,
  type Pixels as PicturePixels,
} from "../../shared/png.ts";
import type { DepthPixels, EstimateDepth } from "../depth.ts";
import type { Edit } from "../tools/shapes.ts";
import type { Dither } from "./ditherer.ts";
import type { Kit } from "./kit.ts";
import { drawSmooth, withMipmaps } from "./smooth.ts";

function urlOf(bytes: Uint8Array): string {
  return `data:image/png;base64,${bytesBase64(bytes)}`;
}

/**
 * The pixels of a picture as it came, or of a part of it in its own mm, drawn at a
 * size in pixels onto white or onto nothing, in RGBA; null where CanvasKit can't. The
 * size may follow from the picture's own pixels.
 */
function picturePixels(
  kit: Kit,
  picture: Picture,
  size:
    | { readonly width: number; readonly height: number }
    | ((own: { width: number; height: number }) => {
        readonly width: number;
        readonly height: number;
      }),
  white: boolean,
  area?: Area,
): Uint8Array | null {
  const decoded = kit.MakeImageFromEncoded(
    dataUrlBytes(picture.original ?? picture.src),
  );
  if (!decoded) {
    return null;
  }
  const { width, height } =
    typeof size === "function"
      ? size({ width: decoded.width(), height: decoded.height() })
      : size;
  // A large photo shrinks to the dots of the engraving through its mipmaps, smoothly.
  const image = withMipmaps(decoded);
  const surface = kit.MakeSurface(width, height);
  if (!surface) {
    image.delete();
    return null;
  }
  const canvas = surface.getCanvas();
  canvas.clear(
    white ? kit.parseColorString("#ffffff") : kit.Color4f(0, 0, 0, 0),
  );
  const smooth = new kit.Paint();
  smooth.setAntiAlias(true);
  // From the pixels of the picture, or of its part.
  const [sx, sy] = [
    image.width() / picture.width,
    image.height() / picture.height,
  ];
  drawSmooth(
    kit,
    canvas,
    image,
    area
      ? kit.XYWHRect(
          area.x * sx,
          area.y * sy,
          area.width * sx,
          area.height * sy,
        )
      : kit.XYWHRect(0, 0, image.width(), image.height()),
    kit.XYWHRect(0, 0, width, height),
    smooth,
  );
  smooth.delete();
  image.delete();
  const snapshot = surface.makeImageSnapshot();
  const info = infoOf(kit, width, height);
  const pixels = snapshot.readPixels(0, 0, info);
  snapshot.delete();
  surface.delete();
  return pixels instanceof Uint8Array ? pixels : null;
}

/** The pixels of a picture read as CanvasKit makes them, RGBA without premultiplied alpha. */
function infoOf(kit: Kit, width: number, height: number) {
  return {
    width,
    height,
    colorType: kit.ColorType.RGBA_8888,
    alphaType: kit.AlphaType.Unpremul,
    colorSpace: kit.ColorSpace.SRGB,
  };
}

/**
 * A part of a picture as it came, in mm of the picture, cut out at the pixels of the
 * picture, as a data URL of PNG; null where CanvasKit can't.
 */
export function croppedPicture(
  kit: Kit,
  picture: Picture,
  area: { x: number; y: number; width: number; height: number },
): string | null {
  const image = kit.MakeImageFromEncoded(
    dataUrlBytes(picture.original ?? picture.src),
  );
  if (!image) {
    return null;
  }
  const sx = image.width() / picture.width;
  const sy = image.height() / picture.height;
  const width = Math.max(1, Math.round(area.width * sx));
  const height = Math.max(1, Math.round(area.height * sy));
  const surface = kit.MakeSurface(width, height);
  if (!surface) {
    image.delete();
    return null;
  }
  const smooth = new kit.Paint();
  smooth.setAntiAlias(true);
  surface
    .getCanvas()
    .drawImageRect(
      image,
      kit.XYWHRect(area.x * sx, area.y * sy, area.width * sx, area.height * sy),
      kit.XYWHRect(0, 0, width, height),
      smooth,
    );
  smooth.delete();
  image.delete();
  const snapshot = surface.makeImageSnapshot();
  const png = snapshot.encodeToBytes();
  snapshot.delete();
  surface.delete();
  return png ? urlOf(png) : null;
}

/**
 * A picture as it came with its plain background made clear within a tolerance, made a
 * whole factor larger first where asked, up to MOST_TRACE_PIXELS pixels, as a data URL
 * of PNG, and the share of its pixels that went; null where CanvasKit can't, or where
 * its edge shows no plain background. With `trim`, without its clear rim, as shownOf.
 */
export function clearedPicture(
  kit: Kit,
  picture: Picture,
  tolerance: number,
  factor: number,
  trim = false,
): (Shown & { share: number }) | null {
  const made = largerPixels(kit, picture, factor);
  if (!made) {
    return null;
  }
  const cleared = clearedBackground(
    made.rgba,
    made.width,
    made.height,
    tolerance,
    picture.wraps === true,
  );
  const shown = cleared
    ? shownOf(kit, picture, { ...made, rgba: cleared.rgba }, trim)
    : null;
  return cleared && shown ? { ...shown, share: cleared.share } : null;
}

/** A picture made anew, and the part of the picture that it is, in its mm, where its clear rim went. */
export interface Shown {
  readonly src: string;
  readonly area?: CropArea;
}

/**
 * Pixels of a picture as a data URL of PNG, where asked without the clear rim round
 * what they show, so that the frame of the picture is the motif; whole where they have
 * none, or less than a crop keeps would stay. Null where CanvasKit can't.
 */
function shownOf(
  kit: Kit,
  picture: Picture,
  pixels: PicturePixels,
  trim: boolean,
): Shown | null {
  const box = trim ? shownBox(pixels) : null;
  const area = box && withinPicture(picture, boxArea(picture, box, pixels));
  const src = pixelsUrl(kit, box && area ? pixelsIn(pixels, box) : pixels);
  return src ? { src, ...(area ? { area } : {}) } : null;
}

/**
 * The pixels of a picture as it came, in RGBA on nothing, made a whole factor larger
 * first where asked, up to MOST_TRACE_PIXELS pixels; null where CanvasKit can't read it.
 */
function largerPixels(
  kit: Kit,
  picture: Picture,
  factor: number,
): PicturePixels | null {
  const own = ownPixels(kit, picture);
  if (!own) {
    return null;
  }
  let larger = factor;
  while (
    larger > 1 &&
    own.width * own.height * larger * larger > MOST_TRACE_PIXELS
  ) {
    larger -= 1;
  }
  return upscaled(own.rgba, own.width, own.height, larger);
}

/**
 * A picture as it came with its subject alone, by the mask that ISNet made of it, made
 * a whole factor larger first where asked, as a data URL of PNG; as one solid black
 * silhouette on white where asked. Null where CanvasKit can't, or no pixel is of the
 * subject. With `trim`, without its clear rim, as shownOf, which a silhouette has none of.
 */
export function subjectPicture(
  kit: Kit,
  picture: Picture,
  mask: Float32Array,
  factor: number,
  silhouette: boolean,
  trim = false,
): Shown | null {
  const made = largerPixels(kit, picture, factor);
  const subject = made && cutOut(made, mask);
  if (!subject) {
    return null;
  }
  return shownOf(
    kit,
    picture,
    silhouette ? silhouetteOf(subject) : subject,
    trim,
  );
}

/**
 * A picture whose background is clear already, as SAM, ISNet or a PNG left it, kept as
 * it is: true, or one solid black silhouette on white of its own clear pixels where
 * asked, or without its clear rim with `trim` where it has one; null where its
 * background isn't clear, or CanvasKit can't.
 */
export function keptPicture(
  kit: Kit,
  picture: Picture,
  silhouette: boolean,
  trim = false,
): Shown | true | null {
  const own = ownPixels(kit, picture);
  if (!own || !hasClearBackground(own)) {
    return null;
  }
  if (!silhouette && !(trim && shownBox(own))) {
    return true;
  }
  return shownOf(kit, picture, silhouette ? silhouetteOf(own) : own, trim);
}

/**
 * The pixels of a picture as it came, before an engraving, at its own size, in RGBA on
 * nothing; null where CanvasKit can't read it.
 */
export function ownPixels(kit: Kit, picture: Picture): PicturePixels | null {
  let own = { width: 1, height: 1 };
  const rgba = picturePixels(
    kit,
    picture,
    (size) => {
      own = size;
      return size;
    },
    false,
  );
  return rgba ? { width: own.width, height: own.height, rgba } : null;
}

/** Pixels in RGBA as a data URL of PNG; null where CanvasKit can't. */
export function pixelsUrl(kit: Kit, pixels: PicturePixels): string | null {
  return engravedUrl(kit, pixels.rgba, pixels.width, pixels.height);
}

/**
 * A picture as it came cut to closed outlines in mm on the artboard, filled even-odd,
 * at its own pixels: clear outside them, as a data URL of PNG, and how many of its
 * pixels show something still; null where CanvasKit can't, or the picture is flat.
 */
export function clippedPicture(
  kit: Kit,
  picture: Picture,
  loops: readonly (readonly Point[])[],
): { src: string; shown: number } | null {
  let own = { width: 1, height: 1 };
  const pixels = picturePixels(
    kit,
    picture,
    (size) => {
      own = size;
      return size;
    },
    false,
  );
  const inPicture = pixels && pictureLoops(picture, loops, own);
  if (!(pixels && inPicture)) {
    return null;
  }
  const made = clipPixels(pixels, own.width, own.height, inPicture);
  const src = engravedUrl(kit, made.rgba, own.width, own.height);
  return src ? { src, shown: made.shown } : null;
}

/** A size scaled down evenly until it is at most `longest` either way and has at most MAX_RASTER_PIXELS. */
function within(
  size: { readonly width: number; readonly height: number },
  longest: number,
): { width: number; height: number } {
  const scale = Math.min(
    1,
    longest / Math.max(size.width, size.height),
    Math.sqrt(MAX_RASTER_PIXELS / (size.width * size.height)),
  );
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}

/** The picture as if it had come as `src`, without its engraving. */
function cameAs(picture: Picture, src: string): Picture {
  const { original: _original, raster: _raster, ...rest } = picture;
  return { ...rest, src };
}

/** A depth map in grey drawn smoothly at another size, as a data URL of PNG; null where CanvasKit can't. */
function depthUrl(
  kit: Kit,
  map: DepthPixels,
  size: { readonly width: number; readonly height: number },
): string | null {
  const image = kit.MakeImage(
    infoOf(kit, map.width, map.height),
    map.rgba,
    map.width * 4,
  );
  const surface = image ? kit.MakeSurface(size.width, size.height) : null;
  if (!(image && surface)) {
    image?.delete();
    return null;
  }
  const smooth = new kit.Paint();
  smooth.setAntiAlias(true);
  drawSmooth(
    kit,
    surface.getCanvas(),
    image,
    kit.XYWHRect(0, 0, map.width, map.height),
    kit.XYWHRect(0, 0, size.width, size.height),
    smooth,
  );
  smooth.delete();
  image.delete();
  const snapshot = surface.makeImageSnapshot();
  const png = snapshot.encodeToBytes();
  snapshot.delete();
  surface.delete();
  return png ? urlOf(png) : null;
}

/** How a depth map is asked for: by the model, or from the map that the picture model drew. */
export interface DepthAsk {
  readonly method: DepthMethod;
  readonly invert: boolean;
  readonly drawn?: string | undefined;
}

/**
 * What a depth map of a picture is made from: the map that the picture model drew,
 * read in grey as large as the picture but no larger than needed, near white unless
 * `invert`, where `drawn` gives it; else the pixels of the picture at the size of the
 * model, on white, for the model to estimate. Null where CanvasKit can't read it.
 */
export function depthInput(
  kit: Kit,
  picture: Picture,
  ask: DepthAsk,
): { readonly map: DepthPixels } | { readonly pixels: DepthPixels } | null {
  const own = pictureSize(dataUrlBytes(picture.original ?? picture.src));
  if (!own) {
    return null;
  }
  if (ask.drawn) {
    // The picture model's map, as large as the picture but no larger than needed.
    const size = within(own, DEPTH_LONGEST);
    const drawn = picturePixels(kit, cameAs(picture, ask.drawn), size, true);
    return drawn
      ? {
          map: {
            rgba: depthGreys(
              greys(drawn, size.width, size.height),
              size.width,
              size.height,
              ask.invert,
            ),
            ...size,
          },
        }
      : null;
  }
  const size = depthInputSize(own);
  const pixels = picturePixels(kit, picture, size, true);
  return pixels ? { pixels: { rgba: pixels, ...size } } : null;
}

/**
 * The depth map of a picture made as large as the picture's own pixels from its map,
 * and engraved as the raster says by `dither`; null where CanvasKit can't read or
 * write it.
 */
export async function depthOf(
  dither: Dither,
  kit: Kit,
  picture: Picture,
  map: DepthPixels,
  ask: DepthAsk,
  raster: Raster,
  machineLines = DOTS_PER_MM,
): Promise<MadeDepth | null> {
  const own = pictureSize(dataUrlBytes(picture.original ?? picture.src));
  const src = own && depthUrl(kit, map, within(own, Number.POSITIVE_INFINITY));
  if (!src) {
    return null;
  }
  const engraved = await engravePictureBy(
    dither,
    kit,
    cameAs(picture, src),
    raster,
    machineLines,
  );
  return { src, engraved, method: ask.method, invert: ask.invert };
}

/**
 * The depth map of a picture, made as large as the picture's own pixels and engraved
 * as the raster says, off the page by `dither`: estimated by the model from the picture at the model's size, or
 * from the map that the picture model drew where `drawn` gives it, near white unless
 * `invert`; null where CanvasKit can't read or write it, or the model made none.
 */
export async function depthMade(
  dither: Dither,
  kit: Kit,
  picture: Picture,
  ask: DepthAsk,
  estimate: EstimateDepth,
  raster: Raster,
  machineLines = DOTS_PER_MM,
): Promise<MadeDepth | null> {
  const input = depthInput(kit, picture, ask);
  const map =
    input &&
    ("map" in input
      ? input.map
      : await estimate(
          input.pixels.rgba,
          input.pixels.width,
          input.pixels.height,
          ask.invert,
        ));
  return map
    ? depthOf(dither, kit, picture, map, ask, raster, machineLines)
    : null;
}

/** The most pixels of a read that the next engraving of the same picture takes again: 4 million, 16 MB. */
export const KEPT_PIXELS = 4_000_000;

/**
 * The pixels that the last engraving read, which the next one of the same picture at
 * the same size takes again, as the sliders of the adjustments engrave it many times.
 */
let lastRead: {
  readonly kit: Kit;
  readonly from: string;
  readonly pixels: Uint8Array;
  readonly width: number;
  readonly height: number;
} | null = null;

/**
 * The pixels of a picture as it came, drawn onto white at so many lines per mm, which
 * the engraving dots, at most `most` of them; null where CanvasKit can't.
 */
function engravingPixels(
  kit: Kit,
  picture: Picture,
  linesPerMm: number,
  most = MAX_RASTER_PIXELS,
): { pixels: Uint8Array; width: number; height: number } | null {
  const { width, height } = engravingSize(
    picture.width,
    picture.height,
    linesPerMm,
    most,
  );
  const from = picture.original ?? picture.src;
  if (
    lastRead?.kit === kit &&
    lastRead.from === from &&
    lastRead.width === width &&
    lastRead.height === height
  ) {
    return lastRead;
  }
  const pixels = picturePixels(kit, picture, { width, height }, true);
  if (pixels && width * height <= KEPT_PIXELS) {
    lastRead = { kit, from, pixels, width, height };
  }
  return pixels ? { pixels, width, height } : null;
}

/** Pixels in RGBA as PNG; null where CanvasKit can't. */
export function pngOf(
  kit: Kit,
  pixels: Uint8Array,
  width: number,
  height: number,
): Uint8Array | null {
  const image = kit.MakeImage(infoOf(kit, width, height), pixels, width * 4);
  const png = image?.encodeToBytes() ?? null;
  image?.delete();
  return png;
}

/** Engraved pixels as a data URL of PNG; null where CanvasKit can't. */
function engravedUrl(
  kit: Kit,
  pixels: Uint8Array,
  width: number,
  height: number,
): string | null {
  const png = pngOf(kit, pixels, width, height);
  return png ? urlOf(png) : null;
}

/**
 * A raster with the dots per mm of the pixels read for a picture, which a halftone
 * spaces its dots by, and whether they run on round a cup; the saved raster keeps the
 * lines that it names, or none.
 */
function atDots(
  raster: Raster,
  picture: Picture,
  read: { readonly width: number },
): PictureRaster {
  return {
    ...raster,
    linesPerMm: read.width / picture.width,
    ...(picture.wraps ? { wraps: true } : {}),
  };
}

/**
 * The picture engraved as the raster says, at the lines per mm that the raster names,
 * else those of the machine; a data URL of PNG, or null where CanvasKit can't.
 */
export function engravePicture(
  kit: Kit,
  picture: Picture,
  raster: Raster,
  machineLines = DOTS_PER_MM,
): string | null {
  const read = engravingPixels(
    kit,
    picture,
    linesOf(raster, { linesPerMm: machineLines }),
  );
  return read
    ? engravedUrl(
        kit,
        engrave(
          read.pixels,
          read.width,
          read.height,
          atDots(raster, picture, read),
        ),
        read.width,
        read.height,
      )
    : null;
}

/**
 * The picture engraved as engravePicture does, its dots made by the dithering of the
 * page, off the page where a worker makes them; at fewer dots where `most` says so,
 * as the sliders of the adjustments show it while they move.
 */
export async function engravePictureBy(
  dither: Dither,
  kit: Kit,
  picture: Picture,
  raster: Raster,
  machineLines = DOTS_PER_MM,
  most = MAX_RASTER_PIXELS,
): Promise<string | null> {
  const read = engravingPixels(
    kit,
    picture,
    linesOf(raster, { linesPerMm: machineLines }),
    most,
  );
  if (!read) {
    return null;
  }
  const pixels = await dither(
    read.pixels,
    read.width,
    read.height,
    atDots(raster, picture, read),
  );
  return engravedUrl(kit, pixels, read.width, read.height);
}

/** How a comparison of the methods went: at which lines, on which part of the picture. */
export interface Compared {
  readonly lines: number;
  readonly area: Area;
  readonly whole: boolean;
}

/** The pixels of the part of a picture that a comparison engraves, at its lines per mm. */
export interface CompareRead {
  readonly lines: number;
  readonly area: Area;
  readonly whole: boolean;
  readonly pixels: Pixels;
}

/**
 * The part of a picture that compareArea takes, read in its dots at the lines per mm
 * of its raster, else the machine's; null where CanvasKit can't read the picture.
 */
export function compareRead(
  kit: Kit,
  picture: Picture,
  raster: Raster,
  machineLines = DOTS_PER_MM,
): CompareRead | null {
  const lines = linesOf(raster, { linesPerMm: machineLines });
  const { dots, ...area } = compareArea(picture.width, picture.height, lines);
  const rgba = picturePixels(kit, picture, dots, true, area);
  return rgba
    ? {
        lines,
        area,
        whole: area.width === picture.width,
        pixels: { rgba, ...dots },
      }
    : null;
}

/**
 * The part of a picture that compareRead read, engraved in each mode, one after the
 * other, by the dithering of the page and in the colours of the material. Each goes to
 * `shown` as soon as it is ready, so that the sheet shows it at once; where `stopped`
 * says so, no more follow.
 */
export async function compareDithered(
  dither: Dither,
  read: CompareRead,
  raster: Raster,
  modes: readonly RasterMode[],
  tint: Tint,
  shown: (mode: RasterMode, pixels: Pixels) => void,
  stopped: () => boolean,
): Promise<Compared> {
  const { rgba, width, height } = read.pixels;
  for (const mode of modes) {
    if (stopped()) {
      break;
    }
    const engraved = await dither(
      rgba,
      width,
      height,
      { ...raster, mode, linesPerMm: read.lines },
      tint,
    );
    shown(mode, { rgba: engraved, width, height });
  }
  return { lines: read.lines, area: read.area, whole: read.whole };
}

/**
 * The picture engraved in each mode, one after the other, by the dithering of the
 * page and in the colours of the material: the part of it that compareArea takes, at
 * the lines per mm of its raster, else the machine's. Each goes to `shown` as soon as
 * it is ready, so that the sheet shows it at once; where `stopped` says so, no more
 * follow. Null where CanvasKit can't read the picture.
 */
export async function compareEngravings(
  dither: Dither,
  kit: Kit,
  picture: Picture,
  raster: Raster,
  modes: readonly RasterMode[],
  tint: Tint,
  shown: (mode: RasterMode, pixels: Pixels) => void,
  machineLines = DOTS_PER_MM,
  stopped: () => boolean = () => false,
): Promise<Compared | null> {
  const read = compareRead(kit, picture, raster, machineLines);
  return read
    ? compareDithered(dither, read, raster, modes, tint, shown, stopped)
    : null;
}

/**
 * The step that engraves a picture as the raster says, its engraving `src` made by
 * the page, or that brings back the picture as it came; null where nothing changes.
 */
export function rasterEdit(
  document: Document,
  id: Id,
  raster: Raster | null,
  src: string | null,
): Edit | null {
  const picture = document.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  if (!raster) {
    return picture.original === undefined
      ? null
      : {
          label: `Restore ${picture.name}`,
          operations: [
            {
              type: "update-object",
              id,
              patch: {
                src: picture.original,
                original: undefined,
                raster: undefined,
              },
            },
          ],
        };
  }
  if (!src) {
    return null;
  }
  return {
    label: `Engrave ${picture.name} (${raster.mode})`,
    operations: [
      {
        type: "update-object",
        id,
        patch: {
          src,
          original: picture.original ?? picture.src,
          raster,
        },
      },
    ],
  };
}

/** The dots per mm that a picture is traced at for its sticker contour. */
export const TRACE_PER_MM = 5;

/**
 * The outline of what a picture shows, on the artboard, as path data: traced from its
 * pixels at 5 per mm, at most 4 million of them, its outer outline alone, or with its
 * holes where asked; null where it shows nothing or CanvasKit can't read it.
 */
export function pictureOutline(
  kit: Kit,
  picture: Picture,
  holes = false,
): string | null {
  let width = Math.max(1, Math.round(picture.width * TRACE_PER_MM));
  let height = Math.max(1, Math.round(picture.height * TRACE_PER_MM));
  const shrink = Math.min(1, Math.sqrt(4_000_000 / (width * height)));
  width = Math.max(1, Math.floor(width * shrink));
  height = Math.max(1, Math.floor(height * shrink));
  const pixels = picturePixels(kit, picture, { width, height }, false);
  return pixels
    ? traceOutline(
        pixels,
        width,
        height,
        picture.width,
        picture.height,
        picture.transform,
        holes,
      )
    : null;
}

/** How many pixels per mm a picture is traced into a drawing at: 10, a pixel every 0.1 mm. */
export const DRAW_TRACE_PER_MM = 10;

/**
 * The pixels of a picture to trace into a drawing, on white or on nothing: at 10 per mm,
 * at most 4 million of them, where the picture has as many; a coarser picture at its own
 * pixels, to be made up to four times larger by the cubic of Catmull and Rom, so that its
 * edges are traced between its pixels rather than along their steps, with how many times.
 * Null where CanvasKit can't read it.
 */
function pixelsToTrace(
  kit: Kit,
  picture: Picture,
  white: boolean,
): (PicturePixels & { readonly factor: number }) | null {
  let scale = { width: 1, height: 1, factor: 1 };
  const rgba = picturePixels(
    kit,
    picture,
    (own) => {
      scale = traceScale(own, picture.width, picture.height, DRAW_TRACE_PER_MM);
      return scale;
    },
    white,
  );
  return rgba && { rgba, ...scale };
}

/** How many times larger the ink of a coarse picture is made at most: its soft edges say the rest. */
const INK_UPSCALE = 2;

/**
 * The ink of a picture to trace, as inkOf finds it in the pixels that pixelsToTrace
 * reads, made larger where the picture is coarse, with how many of its pixels make one of
 * the picture; null where CanvasKit can't read it.
 */
function inkToTrace(
  kit: Kit,
  picture: Picture,
  what: TracedWhat,
  threshold: number | null,
): (Ink & { width: number; height: number; pixel: number }) | null {
  const read = pixelsToTrace(kit, picture, false);
  if (!read) {
    return null;
  }
  const found = inkOf(read, what, threshold);
  const pixel = Math.min(INK_UPSCALE, read.factor);
  if (pixel === 1) {
    return { ...found, width: read.width, height: read.height, pixel };
  }
  const grey = new Uint8Array(found.ink.length * 4);
  found.ink.forEach((ink, at) => {
    grey[at * 4] = ink;
  });
  const { rgba, width, height } = upscaled(
    grey,
    read.width,
    read.height,
    pixel,
  );
  const ink = new Uint8Array(width * height);
  for (let at = 0; at < ink.length; at += 1) {
    ink[at] = rgba[at * 4] as number;
  }
  return { ...found, ink, width, height, pixel };
}

/**
 * The outlines of the sheets of a layered picture, from the bottom up, as layered.ts
 * makes them, at a density in pixels per mm and at most 4 million pixels: path data in
 * mm from the corner of a frame; null where the picture has one tone only or CanvasKit
 * can't read it. The preview of the sheet takes a lower density than the sheets.
 */
export function pictureLayers(
  kit: Kit,
  picture: Picture,
  options: LayeredOptions,
  perMm = DRAW_TRACE_PER_MM,
): string[] | null {
  let width = Math.max(1, Math.round(picture.width * perMm));
  let height = Math.max(1, Math.round(picture.height * perMm));
  const shrink = Math.min(1, Math.sqrt(4_000_000 / (width * height)));
  width = Math.max(1, Math.floor(width * shrink));
  height = Math.max(1, Math.floor(height * shrink));
  const pixels = picturePixels(kit, picture, { width, height }, true);
  return pixels
    ? layeredOutlines(
        pixels,
        width,
        height,
        picture.width,
        picture.height,
        options,
      )
    : null;
}

/** How a picture is made into a drawing for the laser. */
export interface VectorizeOptions {
  readonly mode: VectorizeMode;
  /** What of the picture is traced: what is dark, or its whole shape; as it looks unless given. */
  readonly what?: TracedWhat | undefined;
  /** The grey from 0 to 255 under which a pixel is dark; null as the picture says itself. */
  readonly threshold: number | null;
  /** How smooth the curves are; a whole shape strongly, and what is dark medium, where null. */
  readonly smoothness: Smoothness | null;
  /** Whether round and straight edges come out exact; those of a whole shape unless given. */
  readonly exact?: boolean | undefined;
  /** The area in mm² below which a shape or a hole is a speck and goes; 0 unless given. */
  readonly speck?: number | undefined;
}

/**
 * A picture made into a drawing: its path data, null where nothing of it counts, what of
 * the picture was traced, and the grey under which it took a pixel as dark, where that is
 * what counted.
 */
export interface Vectorized {
  readonly d: string | null;
  /** The round and straight edges that were made exact, where there were any. */
  readonly exact?: ExactFound;
  readonly what: Exclude<TracedWhat, "auto">;
  readonly threshold: number | null;
}

/**
 * A picture made into a drawing for the laser, as vectorize.ts makes it, from the ink
 * that inkToTrace finds: path data in mm on the artboard; null where CanvasKit can't
 * read it.
 */
export function pictureVectorized(
  kit: Kit,
  picture: Picture,
  options: VectorizeOptions,
): Vectorized | null {
  const read = inkToTrace(
    kit,
    picture,
    options.what ?? "auto",
    options.threshold,
  );
  if (!read) {
    return null;
  }
  const d = vectorized(
    read,
    read.width,
    read.height,
    picture.width,
    picture.height,
    picture.transform,
    {
      mode: options.mode,
      smoothness:
        options.smoothness ?? (read.what === "shape" ? "strong" : "medium"),
      speck: options.speck ?? 0,
      pixel: read.pixel,
    },
  );
  const { what, threshold } = read;
  // A sign with a ring is cut round, however oval a picture drew it.
  const exact =
    d !== null &&
    options.mode === "outline" &&
    (options.exact ?? what === "shape")
      ? exactParts(parsePath(d) as Draft[])
      : null;
  return exact
    ? { d: toPathData(exact.parts), exact: exact.found, what, threshold }
    : { d, what, threshold };
}

/**
 * A picture traced in colours: at most a count of them, each but the paper as the
 * outlines of its shapes with their holes, specks of less than an area in mm² left out,
 * from the pixels that pixelsToTrace reads; path data in mm on the artboard with the
 * colour of each, or none where CanvasKit can't read it.
 */
export function pictureColors(
  kit: Kit,
  picture: Picture,
  count: number,
  speck = 0,
): { color: string; d: string }[] {
  const read = pixelsToTrace(kit, picture, true);
  const made =
    read && upscaled(read.rgba, read.width, read.height, read.factor);
  return made
    ? traceColors(
        made.rgba,
        {
          width: made.width,
          height: made.height,
          widthMm: picture.width,
          heightMm: picture.height,
        },
        picture.transform,
        { count, pixel: read.factor, speck },
      )
    : [];
}

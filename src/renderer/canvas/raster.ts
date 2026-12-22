/**
 * The artboard as a picture, for raster engraving and for printing: drawn by CanvasKit
 * onto a surface of its own at a density, white where nothing is, without the grid
 * or the edge of the canvas, and encoded as PNG.
 */

import type { Look } from "../../shared/document/look.ts";
import type { Document } from "../../shared/document/model.ts";
import type { PictureView } from "../../shared/geometry-request.ts";
import { drawDocument, drawnAtOnce, LIGHT, picturesReady } from "./draw.ts";
import type { Canvas, Kit } from "./kit.ts";
import type { View } from "./view.ts";

/** The density of the picture unless asked otherwise, as raster engraving takes it. */
export const DPI = 300;

/** The most pixels a picture takes, so that a large artboard can't eat the memory. */
export const MAX_PIXELS = 50_000_000;

/** The size of the picture of the artboard, or of a region of it, at a density, in pixels. */
export function rasterSize(
  document: Document,
  dpi: number,
  region: {
    readonly width: number;
    readonly height: number;
  } = document.artboard,
): { width: number; height: number } {
  const scale = dpi / 25.4;
  return {
    width: Math.max(1, Math.round(region.width * scale)),
    height: Math.max(1, Math.round(region.height * scale)),
  };
}

/**
 * The artboard as PNG at a density, or the part and the way of it that the view says;
 * why not where it is too large or can't be drawn. Its pictures whole, as an export
 * takes them, or at the size that it shows them where the view says shrunk, which
 * picturesReady decoded off the page before.
 */
export function rasterize(
  kit: Kit,
  document: Document,
  dpi: number = DPI,
  look: Look | null = null,
  view: PictureView = {},
): Uint8Array | string {
  const drawn = rasterDrawing(kit, document, dpi, look, view);
  if (typeof drawn === "string") {
    return drawn;
  }
  return snapshot(kit, drawn.width, drawn.height, drawn.draw, !view.shrunk);
}

/**
 * The artboard as rasterize makes it, its pictures decoded off the page first, at the
 * size that it shows them, where the view says shrunk: a preview of a drawing of many
 * pictures of 500 PPI decodes none of them whole on the page.
 */
export async function rasterizeReady(
  kit: Kit,
  document: Document,
  dpi: number = DPI,
  look: Look | null = null,
  view: PictureView = {},
): Promise<Uint8Array | string> {
  const drawn = rasterDrawing(kit, document, dpi, look, view);
  if (view.shrunk && typeof drawn !== "string") {
    await picturesReady(kit, () =>
      drawn.draw(nothingCanvas(drawn.width, drawn.height)),
    );
  }
  return rasterize(kit, document, dpi, look, view);
}

/** The size of a picture of the artboard and how it draws onto a canvas; why not where it is too large. */
function rasterDrawing(
  kit: Kit,
  document: Document,
  dpi: number,
  look: Look | null,
  view: PictureView,
): { width: number; height: number; draw: (canvas: Canvas) => void } | string {
  const region = view.region ?? { x: 0, y: 0, ...document.artboard };
  const { width, height } = rasterSize(document, dpi, region);
  if (width * height > MAX_PIXELS) {
    return `${width} × ${height} pixels are more than a picture takes; take a lower density.`;
  }
  const scale = dpi / 25.4;
  // The photo of the bed, where asked for, whether the window shows it or not.
  const bed = view.bed === true && document.bed?.photo !== undefined;
  return {
    width,
    height,
    draw: (canvas) => {
      drawDocument(
        kit,
        canvas,
        document,
        { scale, offsetX: -region.x * scale, offsetY: -region.y * scale },
        {
          ...LIGHT,
          background: "#ffffff",
          artboard: "#ffffff",
          edge: "#ffffff",
          // The agent sees what the machine makes of an object without a colour; a file
          // to engrave or to print holds only what is painted.
          bare: view.shrunk === true,
        },
        null,
        view.outline ? "process" : false,
        look,
        bed,
      );
    },
  };
}

/** A canvas that draws nothing, of a size: a drawing on it only notes the pictures that it needs. */
export function nothingCanvas(width: number, height: number): Canvas {
  const none = () => {};
  return {
    drawImageRect: none,
    clear: none,
    save: () => 0,
    restore: none,
    concat: none,
    drawRect: none,
    drawRRect: none,
    drawOval: none,
    drawPath: none,
    drawLine: none,
    clipRect: none,
    getDeviceClipBounds: () => Int32Array.from([0, 0, width, height]),
  };
}

/**
 * The part of the canvas that a view shows on width × height pixels, as PNG, in the
 * colours of the light canvas with its photo of the bed and its plates, without the
 * grid, each shape as the hairline of its outline, a pixel wide at any size, as the
 * sketch of the chat shows it faint behind it; why not where it can't be drawn.
 */
export function rasterizeView(
  kit: Kit,
  document: Document,
  view: View,
  width: number,
  height: number,
  plates = 1,
): Uint8Array | string {
  // Its pictures at the size that it shows them, as the canvas keeps them.
  return snapshot(
    kit,
    width,
    height,
    (canvas) =>
      drawDocument(
        kit,
        canvas,
        document,
        view,
        LIGHT,
        null,
        true,
        null,
        true,
        plates,
      ),
    false,
  );
}

/**
 * What a drawing draws onto a surface of its own, encoded as PNG; why not where it
 * can't. Its pictures whole, or at the size that it shows them.
 */
function snapshot(
  kit: Kit,
  width: number,
  height: number,
  draw: (canvas: Canvas) => void,
  whole = true,
): Uint8Array | string {
  const surface = kit.MakeSurface(width, height);
  if (!surface) {
    return "CanvasKit has no surface of this size.";
  }
  // Every picture in it, which the canvas decodes off the page and may show later.
  drawnAtOnce(() => draw(surface.getCanvas()), whole);
  const image = surface.makeImageSnapshot();
  const bytes = image.encodeToBytes();
  image.delete();
  surface.delete();
  return bytes ?? "CanvasKit couldn't encode the picture.";
}

/**
 * The artboard as a picture, for raster engraving and for printing: drawn by CanvasKit
 * onto a surface of its own at a density, white where nothing is, without the grid
 * or the edge of the canvas, and encoded as PNG.
 */

import type { Look } from "../../shared/document/look.ts";
import type { Document } from "../../shared/document/model.ts";
import type { PictureView } from "../../shared/geometry-request.ts";
import { drawDocument, drawnAtOnce, LIGHT } from "./draw.ts";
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
 * why not where it is too large or can't be drawn.
 */
export function rasterize(
  kit: Kit,
  document: Document,
  dpi: number = DPI,
  look: Look | null = null,
  view: PictureView = {},
): Uint8Array | string {
  const region = view.region ?? { x: 0, y: 0, ...document.artboard };
  const { width, height } = rasterSize(document, dpi, region);
  if (width * height > MAX_PIXELS) {
    return `${width} × ${height} pixels are more than a picture takes; take a lower density.`;
  }
  const scale = dpi / 25.4;
  // The photo of the bed, where asked for, whether the window shows it or not.
  const bed = view.bed === true && document.bed?.photo !== undefined;
  return snapshot(kit, width, height, (canvas) =>
    drawDocument(
      kit,
      canvas,
      document,
      { scale, offsetX: -region.x * scale, offsetY: -region.y * scale },
      { ...LIGHT, background: "#ffffff", artboard: "#ffffff", edge: "#ffffff" },
      null,
      view.outline ? "process" : false,
      look,
      bed,
    ),
  );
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
  return snapshot(kit, width, height, (canvas) =>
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
  );
}

/** What a drawing draws onto a surface of its own, encoded as PNG; why not where it can't. */
function snapshot(
  kit: Kit,
  width: number,
  height: number,
  draw: (canvas: Canvas) => void,
): Uint8Array | string {
  const surface = kit.MakeSurface(width, height);
  if (!surface) {
    return "CanvasKit has no surface of this size.";
  }
  // Every picture in it, a large one too, which the canvas decodes off the page.
  drawnAtOnce(() => draw(surface.getCanvas()));
  const image = surface.makeImageSnapshot();
  const bytes = image.encodeToBytes();
  image.delete();
  surface.delete();
  return bytes ?? "CanvasKit couldn't encode the picture.";
}

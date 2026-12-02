/**
 * The artboard as a picture, for raster engraving and for printing: drawn by CanvasKit
 * onto a surface of its own at a density, white where nothing is, without the grid
 * or the edge of the canvas, and encoded as PNG.
 */

import type { Look } from "../../shared/document/look.ts";
import type { Document } from "../../shared/document/model.ts";
import { drawDocument, LIGHT } from "./draw.ts";
import type { Kit } from "./kit.ts";

/** The density of the picture unless asked otherwise, as raster engraving takes it. */
export const DPI = 300;

/** The most pixels a picture takes, so that a large artboard can't eat the memory. */
export const MAX_PIXELS = 50_000_000;

/** The size of the picture of the artboard at a density, in pixels. */
export function rasterSize(
  document: Document,
  dpi: number,
): { width: number; height: number } {
  const scale = dpi / 25.4;
  return {
    width: Math.max(1, Math.round(document.artboard.width * scale)),
    height: Math.max(1, Math.round(document.artboard.height * scale)),
  };
}

/** The artboard as PNG at a density; why not where it is too large or can't be drawn. */
export function rasterize(
  kit: Kit,
  document: Document,
  dpi: number = DPI,
  look: Look | null = null,
): Uint8Array | string {
  const { width, height } = rasterSize(document, dpi);
  if (width * height > MAX_PIXELS) {
    return `${width} × ${height} pixels are more than a picture takes; take a lower density.`;
  }
  const surface = kit.MakeSurface(width, height);
  if (!surface) {
    return "CanvasKit has no surface of this size.";
  }
  drawDocument(
    kit,
    surface.getCanvas(),
    document,
    { scale: dpi / 25.4, offsetX: 0, offsetY: 0 },
    { ...LIGHT, background: "#ffffff", artboard: "#ffffff", edge: "#ffffff" },
    null,
    false,
    look,
  );
  const image = surface.makeImageSnapshot();
  const bytes = image.encodeToBytes();
  image.delete();
  surface.delete();
  return bytes ?? "CanvasKit couldn't encode the picture.";
}

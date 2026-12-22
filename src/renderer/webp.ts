/**
 * A WebP written again by the page as a PNG or a JPEG: Chromium reads WebP, and the
 * main process reads none, as the document keeps PNG and JPEG and Electron's
 * nativeImage reads no other. A JPEG that its Exif says to turn is written upright the
 * same way, as Chromium shows it. The main process asks for it as a WebP comes in; the
 * example photo of a material comes this way too. The page gives its ways to read a
 * picture and to draw it off the page, so that the tests give theirs.
 */

import { turnedJpeg } from "../shared/document/image.ts";
import type { CanvasFile } from "./canvas-file.ts";

/** How the page reads a picture and draws it off the page. */
export interface PicturePage {
  /** The picture of the bytes of a file, as createImageBitmap reads it. */
  read(blob: Blob): Promise<ImageBitmap>;
  /** A canvas of a size off the page. */
  canvas(width: number, height: number): OffscreenCanvas;
  /** Writes what a canvas shows as the bytes of a file, off the thread of the page. */
  readonly file: CanvasFile;
}

/** The quality of the JPEG that a lossy WebP becomes, so that it keeps what it showed. */
export const JPEG_QUALITY = 0.92;

/** A WebP, or a JPEG to be turned, as a file of `type`, image/png or image/jpeg; why not where the page can't read it. */
export async function webpAs(
  bytes: Uint8Array,
  type: string,
  page: PicturePage,
): Promise<Uint8Array | string> {
  try {
    const bitmap = await page.read(
      new Blob([bytes as Uint8Array<ArrayBuffer>], {
        type: turnedJpeg(bytes) ? "image/jpeg" : "image/webp",
      }),
    );
    const canvas = page.canvas(bitmap.width, bitmap.height);
    (canvas.getContext("2d") as OffscreenCanvasRenderingContext2D).drawImage(
      bitmap,
      0,
      0,
    );
    bitmap.close();
    return (
      (await page.file(canvas, type, JPEG_QUALITY)) ??
      "the window made no file of the WebP"
    );
  } catch (error) {
    return `the window couldn't read the WebP: ${(error as Error).message}`;
  }
}

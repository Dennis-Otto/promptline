/**
 * A canvas of the page written as a file, a JPEG or a PNG, by a worker. On the thread of
 * the page, Chromium encodes a canvas only while the page rests, and starts after a
 * second where it never does: the 38 pictures of an assembly guide took 2 seconds in a
 * page at rest and 45 seconds in one that drew an answer or a live video meanwhile. A
 * worker encodes at once, and the page goes on with its own work.
 */
import type { Resizer } from "./resize-runner.ts";

/** A canvas that the page draws on. */
type PageCanvas = HTMLCanvasElement | OffscreenCanvas;

/**
 * Writes a canvas as the bytes of a file of a type, such as image/jpeg, of a quality from
 * 0 to 1; null where the browser makes no file of it, as of one that is too large.
 */
export type CanvasFile = (
  canvas: PageCanvas,
  type: string,
  quality?: number,
) => Promise<Uint8Array | null>;

/** The quality of a JPEG where the caller gives none. */
const QUALITY = 0.92;

/** A canvas written on the thread of the page, which waits until the page rests. */
export const pageFile: CanvasFile = async (canvas, type, quality = QUALITY) => {
  const blob =
    "convertToBlob" in canvas
      ? await canvas.convertToBlob({ type, quality })
      : await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, type, quality),
        );
  return blob && new Uint8Array(await blob.arrayBuffer());
};

/**
 * Writes canvases in a worker, each as it looks at the call; on the page, as pageFile
 * does, where the worker fails or the canvas can't move to it.
 */
export function canvasFiles(
  write: Resizer["write"],
  bitmapOf: (canvas: PageCanvas) => Promise<ImageBitmap>,
): CanvasFile {
  return async (canvas, type, quality = QUALITY) => {
    const written = await bitmapOf(canvas)
      .then((bitmap) => write(bitmap, type, quality))
      .catch(() => null);
    return written ?? pageFile(canvas, type, quality);
  };
}

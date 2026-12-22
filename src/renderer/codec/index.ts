/**
 * How a worker of the page decodes and encodes pictures with the browser: a picture
 * decoded at a size, made smaller in high quality, and pixels encoded by a canvas of
 * the worker, a JPEG where every pixel is opaque and a PNG where not. The worker that
 * makes pictures another size and the worker of the work on pictures both take them
 * from here, so that both make the same pixels and the same bytes.
 */
import { opaque } from "../../shared/document/ppi.ts";
import type { Pixels } from "../../shared/png.ts";
import type { Encoded } from "../resize-runner.ts";

/** How a JPEG of a picture is made: sharp enough that a laser engraves no trace of it. */
const QUALITY = 0.92;

/** The pixels encoded by a canvas of the worker. */
export async function encodePixels(pixels: Pixels): Promise<Encoded> {
  const canvas = new OffscreenCanvas(pixels.width, pixels.height);
  const context = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
  context.putImageData(
    new ImageData(
      new Uint8ClampedArray(
        pixels.rgba.buffer as ArrayBuffer,
        pixels.rgba.byteOffset,
        pixels.rgba.length,
      ),
      pixels.width,
      pixels.height,
    ),
    0,
    0,
  );
  const type = opaque(pixels) ? "image/jpeg" : "image/png";
  const blob = await canvas.convertToBlob({ type, quality: QUALITY });
  return { bytes: new Uint8Array(await blob.arrayBuffer()), type };
}

/** A picture as the bytes of a file of a type, by a canvas of the worker, which takes the picture over. */
export async function writePicture(
  bitmap: ImageBitmap,
  file: string,
  quality: number,
): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext(
    "bitmaprenderer",
  ) as ImageBitmapRenderingContext;
  context.transferFromImageBitmap(bitmap);
  const blob = await canvas.convertToBlob({ type: file, quality });
  return new Uint8Array(await blob.arrayBuffer());
}

/** The pixels of a picture of the browser, unpremultiplied, by a canvas of the worker. */
function pixelsOf(bitmap: ImageBitmap): Pixels {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d", {
    willReadFrequently: true,
  }) as OffscreenCanvasRenderingContext2D;
  context.drawImage(bitmap, 0, 0);
  const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  return {
    width: bitmap.width,
    height: bitmap.height,
    rgba: new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
  };
}

/**
 * A picture decoded by the browser off the page at a size, made smaller in high
 * quality, so that its dots average to their greys: the browser decodes a JPEG made
 * smaller in fewer steps and memory than whole.
 */
export async function decodePicture(
  bytes: Uint8Array,
  type: string,
  width: number,
  height: number,
): Promise<Pixels> {
  const bitmap = await createImageBitmap(
    new Blob([bytes as Uint8Array<ArrayBuffer>], { type }),
    {
      resizeWidth: width,
      resizeHeight: height,
      resizeQuality: "high",
      premultiplyAlpha: "none",
    },
  );
  try {
    return pixelsOf(bitmap);
  } finally {
    bitmap.close();
  }
}

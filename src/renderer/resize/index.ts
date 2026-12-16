/**
 * The worker that makes pictures another size by Lanczos and encodes them off the page,
 * as resize-runner.ts asks it to: the canvas of the worker encodes a JPEG where every
 * pixel is opaque, a PNG where not. esbuild bundles it apart from the page, as
 * dist/renderer/resize-worker.js.
 */
import { opaque } from "../../shared/document/ppi.ts";
import type { Pixels } from "../../shared/png.ts";
import {
  answerResize,
  type Encoded,
  type ResizeMessage,
} from "../resize-runner.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  onmessage:
    | ((event: {
        readonly data: ResizeMessage;
        readonly origin: string;
      }) => void)
    | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

/** How a JPEG of a picture is made: sharp enough that a laser engraves no trace of it. */
const QUALITY = 0.92;

/** The pixels encoded by a canvas of the worker. */
async function encode(pixels: Pixels): Promise<Encoded> {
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
async function decode(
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

scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  void answerResize(event.data, encode, decode).then((reply) =>
    // The pixels and the bytes move to the page, not copied.
    scope.postMessage(
      reply,
      "pixels" in reply
        ? [reply.pixels.rgba.buffer as ArrayBuffer]
        : "encoded" in reply
          ? [reply.encoded.bytes.buffer as ArrayBuffer]
          : [],
    ),
  );
};

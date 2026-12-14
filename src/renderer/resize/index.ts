/**
 * The worker that makes pictures another size by Lanczos and encodes them off the page,
 * as resize-runner.ts asks it to: the canvas of the worker encodes a JPEG where every
 * pixel is opaque, a PNG where not. esbuild bundles it apart from the page, as
 * dist/renderer/resize-worker.js.
 */
import { opaque } from "../../shared/document/ppi.ts";
import type { Pixels } from "../../shared/png.ts";
import type { LargePixels } from "../canvas/picture-cache.ts";
import {
  answerResize,
  type Encoded,
  type ResizeMessage,
  smallSize,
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
 * A picture decoded by the browser off the page, whole and as a small copy, which the
 * browser makes smaller in high quality, so that its dots average to their greys.
 */
async function decode(
  bytes: Uint8Array,
  type: string,
  side: number,
): Promise<LargePixels> {
  const whole = await createImageBitmap(
    new Blob([bytes as Uint8Array<ArrayBuffer>], { type }),
    { premultiplyAlpha: "none" },
  );
  try {
    const size = smallSize(whole.width, whole.height, side);
    const small = await createImageBitmap(whole, {
      resizeWidth: size.width,
      resizeHeight: size.height,
      resizeQuality: "high",
      premultiplyAlpha: "none",
    });
    try {
      return { whole: pixelsOf(whole), small: pixelsOf(small) };
    } finally {
      small.close();
    }
  } finally {
    whole.close();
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
          : "decoded" in reply
            ? [
                reply.decoded.whole.rgba.buffer as ArrayBuffer,
                reply.decoded.small.rgba.buffer as ArrayBuffer,
              ]
            : [],
    ),
  );
};

/**
 * The worker of the work on pictures, as picture-work.ts asks it to: CanvasKit of its
 * own draws, reads and encodes the pictures as the page did, the browser decodes and
 * encodes them as the worker that makes pictures another size does, and ONNX Runtime
 * Web runs Real-ESRGAN tile by tile, on one thread in WebAssembly, as a page without
 * cross-origin isolation can. esbuild bundles it apart from the page, as
 * dist/renderer/picture-worker.js; it loads the WebAssembly of CanvasKit and of ONNX
 * Runtime from beside it, as the page and the worker of depth maps do.
 */
import CanvasKitInit from "canvaskit";
import * as ort from "onnxruntime-web/wasm";
import { dataUrlBytes } from "../../shared/base64.ts";
import {
  lanczosResized,
  unsharp,
} from "../../shared/document/sharp-upscale.ts";
import type { Kit } from "../canvas/kit.ts";
import { decodePicture, encodePixels } from "../codec/index.ts";
import {
  answerPicture,
  type PictureMessage,
  type PictureReply,
  picturesMoved,
} from "../picture-work.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  readonly location: { readonly href: string };
  onmessage:
    | ((event: {
        readonly data: PictureMessage;
        readonly origin: string;
      }) => void)
    | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

// The WebAssembly of ONNX Runtime comes from beside this script, which app://bundle/
// serves from the archive of the app as well; its glue is in the bundle.
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {
  wasm: new URL("ort-wasm-simd-threaded.wasm", scope.location.href).href,
};

// CanvasKit loads once, while the first piece of work waits.
const kit = CanvasKitInit({
  locateFile: (file) => `./${file}`,
}) as Promise<Kit>;

let session: Promise<ort.InferenceSession> | null = null;

/** A tile made four times larger by the model; null where it has none or fails. */
async function runTile(
  tensor: Float32Array,
  width: number,
  height: number,
): Promise<Float32Array | null> {
  if (!session) {
    return null;
  }
  try {
    const loaded = await session;
    const ran = await loaded.run({
      [loaded.inputNames[0] as string]: new ort.Tensor("float32", tensor, [
        1,
        3,
        height,
        width,
      ]),
    });
    return (ran[loaded.outputNames[0] as string] as ort.Tensor)
      .data as Float32Array;
  } catch (error) {
    console.warn("The model that makes pictures sharp failed:", error);
    return null;
  }
}

/** The type of a data URL, and its pixels decoded by the browser; null where it can't. */
async function decode(src: string, width: number, height: number) {
  const type = /^data:([^;,]+)/.exec(src)?.[1];
  try {
    return type
      ? await decodePicture(dataUrlBytes(src), type, width, height)
      : null;
  } catch {
    return null;
  }
}

const post = (reply: PictureReply) =>
  scope.postMessage(reply, picturesMoved(reply));

scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  const message = event.data;
  if (message.type === "model") {
    session = ort.InferenceSession.create(message.bytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    // A model that doesn't load fails each tile, which Lanczos makes then.
    session.catch(() => {});
    return;
  }
  void kit
    .then(
      (loaded) =>
        answerPicture(
          message,
          {
            kit: loaded,
            decode,
            resize: (pixels, width, height, sharpen) => {
              const made = lanczosResized(pixels, width, height);
              return Promise.resolve(sharpen ? unsharp(made) : made);
            },
            encode: (pixels) => encodePixels(pixels).catch(() => null),
            run: runTile,
          },
          post,
        ),
      (error: unknown) => ({
        id: message.id,
        error: `CanvasKit didn't load: ${String(error)}`,
      }),
    )
    .then(post);
};

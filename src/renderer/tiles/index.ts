/**
 * A worker of tiles of the worker of the pictures, as tile-pool.ts asks it to: ONNX
 * Runtime Web runs Real-ESRGAN on one tile at a time, on one thread in WebAssembly, as
 * a page without cross-origin isolation can. esbuild bundles it apart, as
 * dist/renderer/tile-worker.js, with the WebAssembly of ONNX Runtime beside it.
 */
import * as ort from "onnxruntime-web/wasm";
import { answerTile, type TileMessage, type TileReply } from "../tile-pool.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  readonly location: { readonly href: string };
  onmessage:
    | ((event: { readonly data: TileMessage; readonly origin: string }) => void)
    | null;
  postMessage(message: TileReply, transfer: Transferable[]): void;
};

// The WebAssembly comes from beside this script, which app://bundle/ serves from the
// archive of the app as well; the glue of ONNX Runtime is in the bundle.
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {
  wasm: new URL("ort-wasm-simd-threaded.wasm", scope.location.href).href,
};

let session: Promise<ort.InferenceSession> | null = null;

scope.onmessage = (event) => {
  // Only the worker that started this one reaches it: through its own port, without
  // an origin, or from the page's origin, which is its too.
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
  void answerTile(message, async (tensor, width, height) => {
    if (!session) {
      throw new Error("The worker has no model that makes pictures sharp.");
    }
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
  }).then((reply) =>
    scope.postMessage(
      reply,
      "values" in reply ? [reply.values.buffer as ArrayBuffer] : [],
    ),
  );
};

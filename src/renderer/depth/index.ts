/**
 * The worker that estimates depth maps off the page, as depth.ts asks it to: ONNX
 * Runtime Web runs Depth Anything V2 Small in WebAssembly, on one thread, as a page
 * without cross-origin isolation can. esbuild bundles it apart from the page, as
 * dist/renderer/depth-worker.js, with the WebAssembly of ONNX Runtime beside it.
 */
import * as ort from "onnxruntime-web/wasm";
import { answerDepth, type DepthMessage } from "../depth.ts";
import { answerUpscale, type UpscaleMessage } from "../upscale-runner.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  readonly location: { readonly href: string };
  onmessage:
    | ((event: {
        readonly data: DepthMessage | UpscaleMessage;
        readonly origin: string;
      }) => void)
    | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

// The WebAssembly comes from beside this script, which app://bundle/ serves from the
// archive of the app as well; the glue of ONNX Runtime is in the bundle.
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {
  wasm: new URL("ort-wasm-simd-threaded.wasm", scope.location.href).href,
};

let session: Promise<ort.InferenceSession> | null = null;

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
    return;
  }
  // A tile of a picture made sharp, by Real-ESRGAN in an instance of its own.
  if (message.type === "upscale") {
    void answerUpscale(message, async (tensor, width, height) => {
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
    return;
  }
  void answerDepth(message, async (tensor, width, height) => {
    if (!session) {
      throw new Error("The worker has no model of depth maps.");
    }
    const loaded = await session;
    const input = loaded.inputNames[0] as string;
    const output = loaded.outputNames[0] as string;
    const ran = await loaded.run({
      [input]: new ort.Tensor("float32", tensor, [1, 3, height, width]),
    });
    const depth = ran[output] as ort.Tensor;
    // The depth comes as 1 × height × width, or with a channel between.
    const dims = depth.dims;
    return {
      values: depth.data as Float32Array,
      width: dims[dims.length - 1] as number,
      height: dims[dims.length - 2] as number,
    };
  }).then((reply) =>
    // The pixels move to the page, not copied.
    scope.postMessage(
      reply,
      "rgba" in reply ? [reply.rgba.buffer as ArrayBuffer] : [],
    ),
  );
};

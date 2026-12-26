/**
 * The worker that makes a closed model of 3D of a picture with TripoSR, its subject
 * cut out by ISNet first where its background isn't clear, or draws a picture as
 * lines with the model of line drawings, off the page, as image3d.ts asks it to, or
 * writes down with Whisper what someone says, as speech.ts has it: ONNX Runtime Web on
 * the GPU through WebGPU where the computer has one, else in WebAssembly on one thread,
 * as a page without cross-origin isolation can, which takes minutes. Its build with JSPI
 * runs both, so that its WebAssembly comes once. esbuild bundles it apart from the page,
 * as dist/renderer/image3d-worker.js, with that WebAssembly and its glue beside it.
 */
import * as ort from "onnxruntime-web/jspi";
import { CUTOUT_SIZE } from "../../shared/crystal/cutout.ts";
import {
  FEATURES,
  PLANES,
  TRIPOSR_SIZE,
} from "../../shared/crystal/image3d.ts";
import { SAM_MASK, SAM_SIZE } from "../../shared/crystal/segment.ts";
import type { Pixels } from "../../shared/png.ts";
import {
  SPEECH_BANDS,
  type SpeechFiles,
  type SpeechKind,
} from "../../shared/speech/kinds.ts";
import {
  answerImage3d,
  type Image3dFiles,
  type Image3dMessage,
  type RunningCutter,
  type RunningLiner,
  type RunningSam,
  type RunningTriposr,
  type SamFiles,
} from "../image3d.ts";
import {
  type RunningWhisper,
  type SessionLike,
  type SpeechMessage,
  speechAnswers,
  type TensorLike,
  whisperOf,
} from "../speech.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  readonly location: { readonly href: string };
  readonly navigator: {
    readonly gpu?: { requestAdapter(): Promise<unknown> };
  };
  onmessage:
    | ((event: {
        readonly data: Image3dMessage | SpeechMessage;
        readonly origin: string;
      }) => void)
    | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

// The WebAssembly and its glue come from beside this script, which app://bundle/
// serves from the archive of the app as well.
ort.env.wasm.numThreads = 1;
// Only its errors reach the console, not its notes on where each node runs.
ort.env.logLevel = "error";
const QUIET = 3;
ort.env.wasm.wasmPaths = {
  wasm: new URL("ort-wasm-simd-threaded.jspi.wasm", scope.location.href).href,
  mjs: new URL("ort-wasm-simd-threaded.jspi.mjs", scope.location.href).href,
};

/** The layers of the decoder of each Whisper that the GPU keeps the memory of; the processor keeps it where it is. */
const WHISPER_LAYERS: Readonly<Record<SpeechKind, readonly number[]>> = {
  turbo: [0, 1, 2, 3],
  small: [],
};

/** The longest side of a picture that the worker reads; TripoSR sees it at 512 pixels. */
const LONGEST = 1536;

/** The pixels of a picture, as a data URL of base64, no larger than LONGEST on its longer side. */
async function pixelsOf(src: string): Promise<Pixels> {
  // Read here, not fetched, as the page's policy lets a worker fetch only from the app.
  const comma = src.indexOf(",");
  const binary = atob(src.slice(comma + 1));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const type = src.slice(5, src.indexOf(";"));
  const bitmap = await createImageBitmap(new Blob([bytes], { type }));
  const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const { data } = context.getImageData(0, 0, width, height);
  return { width, height, rgba: new Uint8Array(data.buffer) };
}

/** The bytes of a file that the app serves. */
async function bytesOf(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `the worker couldn't read ${url} (HTTP ${response.status})`,
    );
  }
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * What `open` opens with the providers of the GPU where the computer has one, and
 * whether it did: a GPU that can't run the model leaves the processor to.
 */
async function onGpuOrNot<Opened>(
  open: (providers: string[]) => Promise<Opened>,
): Promise<{ gpu: boolean; opened: Opened }> {
  const gpu = (await scope.navigator.gpu?.requestAdapter()) != null;
  try {
    return { gpu, opened: await open(gpu ? ["webgpu"] : ["wasm"]) };
  } catch (error) {
    if (!gpu) {
      throw error;
    }
    return { gpu: false, opened: await open(["wasm"]) };
  }
}

/** ISNet's session, on the GPU where it runs it, else in WebAssembly. */
async function cutterOf(file: string): Promise<RunningCutter> {
  const bytes = await bytesOf(file);
  const { gpu, opened: session } = await onGpuOrNot((providers) =>
    ort.InferenceSession.create(bytes, {
      executionProviders: providers,
      graphOptimizationLevel: "all",
      logSeverityLevel: QUIET,
    }),
  );
  return {
    gpu,
    cut: async (input) => {
      // Its mask alone, not the masks of its other stages, which it gives as well.
      const ran = await session.run(
        {
          input_image: new ort.Tensor("float32", input, [
            1,
            3,
            CUTOUT_SIZE,
            CUTOUT_SIZE,
          ]),
        },
        ["output_image"],
      );
      const mask = ran.output_image as ort.Tensor;
      if (mask.size !== CUTOUT_SIZE * CUTOUT_SIZE) {
        throw new Error("ISNet gave a mask of another size than it should");
      }
      return (await mask.getData()) as Float32Array;
    },
    release: () => session.release(),
  };
}

/** The session of the model of line drawings, on the GPU where it runs it, else in WebAssembly. */
async function linerOf(file: string): Promise<RunningLiner> {
  const bytes = await bytesOf(file);
  const { gpu, opened: session } = await onGpuOrNot((providers) =>
    ort.InferenceSession.create(bytes, {
      executionProviders: providers,
      graphOptimizationLevel: "all",
      logSeverityLevel: QUIET,
    }),
  );
  return {
    gpu,
    draw: async (input, width, height) => {
      const ran = await session.run({
        image: new ort.Tensor("float32", input, [1, 3, height, width]),
      });
      const lines = ran.lines as ort.Tensor;
      if (lines.size !== width * height) {
        throw new Error(
          "the model of line drawings gave lines of another size than it should",
        );
      }
      return (await lines.getData()) as Float32Array;
    },
    release: () => session.release(),
  };
}

/** SAM's two sessions, on the GPU where it runs them, else in WebAssembly. */
async function samOf(files: SamFiles): Promise<RunningSam> {
  const [encoderBytes, decoderBytes] = await Promise.all([
    bytesOf(files.encoder),
    bytesOf(files.decoder),
  ]);
  // One after the other, as the WebAssembly of ONNX Runtime with JSPI takes one call at a time.
  const open = async (
    providers: string[],
  ): Promise<[ort.InferenceSession, ort.InferenceSession]> => {
    const encoder = await ort.InferenceSession.create(encoderBytes, {
      executionProviders: providers,
      graphOptimizationLevel: "all",
      logSeverityLevel: QUIET,
    });
    const decoder = await ort.InferenceSession.create(decoderBytes, {
      executionProviders: providers,
      graphOptimizationLevel: "all",
      logSeverityLevel: QUIET,
    });
    return [encoder, decoder];
  };
  const {
    gpu,
    opened: [encoder, decoder],
  } = await onGpuOrNot(open);
  return {
    gpu,
    segment: async (input, [x, y]) => {
      const seen = await encoder.run({
        pixel_values: new ort.Tensor("float32", input, [
          1,
          3,
          SAM_SIZE,
          SAM_SIZE,
        ]),
      });
      const ran = await decoder.run({
        image_embeddings: seen.image_embeddings as ort.Tensor,
        image_positional_embeddings:
          seen.image_positional_embeddings as ort.Tensor,
        input_points: new ort.Tensor(
          "float32",
          Float32Array.of(x, y),
          [1, 1, 1, 2],
        ),
        input_labels: new ort.Tensor("int64", BigInt64Array.of(1n), [1, 1, 1]),
      });
      const masks = ran.pred_masks as ort.Tensor;
      if (masks.size !== 3 * SAM_MASK * SAM_MASK) {
        throw new Error("SAM gave masks of another size than it should");
      }
      return (await masks.getData()) as Float32Array;
    },
    release: async () => {
      await Promise.all([encoder.release(), decoder.release()]);
    },
  };
}

/** TripoSR's two sessions, on the GPU where it runs them, else in WebAssembly. */
async function triposrOf(files: Image3dFiles): Promise<RunningTriposr> {
  const [graph, data, decoder] = await Promise.all([
    bytesOf(files.graph),
    bytesOf(files.data),
    bytesOf(files.decoder),
  ]);
  const name = files.data.split("/").pop() as string;
  // One after the other: the WebAssembly of ONNX Runtime with JSPI takes one call at a
  // time, and two sessions made at once wait for each other for ever.
  const open = async (
    providers: string[],
  ): Promise<[ort.InferenceSession, ort.InferenceSession]> => {
    const seeing = await ort.InferenceSession.create(graph, {
      executionProviders: providers,
      graphOptimizationLevel: "all",
      logSeverityLevel: QUIET,
      externalData: [{ path: name, data }],
    });
    const decoding = await ort.InferenceSession.create(decoder, {
      executionProviders: providers,
      graphOptimizationLevel: "all",
      logSeverityLevel: QUIET,
    });
    return [seeing, decoding];
  };
  const {
    gpu,
    opened: [seeing, decoding],
  } = await onGpuOrNot(open);
  return {
    gpu,
    see: async (input) => {
      const ran = await seeing.run({
        image: new ort.Tensor("float32", input, [
          1,
          3,
          TRIPOSR_SIZE,
          TRIPOSR_SIZE,
        ]),
      });
      const planes = ran.triplane as ort.Tensor;
      const expected =
        PLANES.count * PLANES.channels * PLANES.size * PLANES.size;
      if (planes.size !== expected) {
        throw new Error("TripoSR gave planes of another size than it should");
      }
      return (await planes.getData()) as Float32Array;
    },
    decode: async (features) => {
      const ran = await decoding.run({
        features: new ort.Tensor("float32", features, [
          features.length / FEATURES,
          FEATURES,
        ]),
      });
      return (await (ran.density as ort.Tensor).getData()) as Float32Array;
    },
    release: async () => {
      await Promise.all([seeing.release(), decoding.release()]);
    },
  };
}

/**
 * Whisper's two sessions: the larger one on the GPU, which keeps its memory of the
 * tokens before there, the smaller one in WebAssembly, as its kind says.
 */
async function openWhisper(
  kind: SpeechKind,
  files: SpeechFiles,
): Promise<{ gpu: boolean; whisper: RunningWhisper }> {
  const gpu = kind === "turbo";
  const open = async (file: string, kept: string[]) =>
    ort.InferenceSession.create(await bytesOf(file), {
      executionProviders: [gpu ? "webgpu" : "wasm"],
      graphOptimizationLevel: "all",
      logSeverityLevel: QUIET,
      ...(gpu
        ? {
            preferredOutputLocation: Object.fromEntries(
              kept.map((name) => [name, "gpu-buffer" as const]),
            ),
          }
        : {}),
    });
  // One after the other, as the WebAssembly of ONNX Runtime with JSPI takes one call at a time.
  const encoder = await open(files.encoder, ["last_hidden_state"]);
  const decoder = await open(
    files.decoder,
    WHISPER_LAYERS[kind].flatMap((layer) =>
      ["decoder", "encoder"].flatMap((of) =>
        ["key", "value"].map((part) => `present.${layer}.${of}.${part}`),
      ),
    ),
  );
  return {
    gpu,
    whisper: whisperOf(
      encoder as unknown as SessionLike,
      decoder as unknown as SessionLike,
      SPEECH_BANDS[kind],
      (type, data, dims) =>
        new ort.Tensor(type as "float32", data as Float32Array, [
          ...dims,
        ]) as unknown as TensorLike,
    ),
  };
}

const answerSpeech = speechAnswers(
  {
    text: async (url) => new TextDecoder().decode(await bytesOf(url)),
    whisper: openWhisper,
  },
  (reply) => scope.postMessage(reply, []),
);

scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  if (event.data.type === "speech" || event.data.type === "speech-load") {
    void answerSpeech(event.data);
    return;
  }
  void answerImage3d(
    event.data,
    {
      pixels: pixelsOf,
      cutter: cutterOf,
      liner: linerOf,
      sam: samOf,
      triposr: triposrOf,
    },
    (reply, transfer = []) => scope.postMessage(reply, transfer),
  );
};

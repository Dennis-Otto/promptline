/**
 * The model that makes pictures larger and sharp, Real-ESRGAN realesr-general-x4v3,
 * free under the BSD-3-Clause licence, as ONNX, 2.5 MB: Promptline downloads it once,
 * when the user first makes a picture sharper, never before, into the folder of models,
 * and keeps it only where its SHA-256 is the one written here, as it does the model of
 * depth maps.
 */
import type { DepthModelSpec, ModelWords } from "./depth-model.ts";

/** The page of the model as ONNX, which names its licence. */
export const UPSCALE_MODEL_CARD =
  "https://huggingface.co/julienkay/Real-ESRGAN-onnx";

/** Real-ESRGAN realesr-general-x4v3, pinned to a revision, checked by its SHA-256. */
export const UPSCALE_MODEL: DepthModelSpec = {
  url: `${UPSCALE_MODEL_CARD}/resolve/1ce5efdac214aba21df96f678ccbb8f823c4ab56/onnx/realesr-general-x4v3.onnx`,
  sha256: "2320f29a244ab02758a81283d627d9d86f4f7621da18f3ff51f48ceff4856a8a",
  bytes: 2_452_487,
  file: "realesr-general-x4v3.onnx",
};

/**
 * The model that the environment names in PROMPTLINE_UPSCALE_MODEL_URL and
 * PROMPTLINE_UPSCALE_MODEL_SHA256, as the end-to-end test does with a tiny one of its
 * own; Real-ESRGAN otherwise.
 */
export function upscaleModelSpec(env: NodeJS.ProcessEnv): DepthModelSpec {
  const url = env.PROMPTLINE_UPSCALE_MODEL_URL;
  const sha256 = env.PROMPTLINE_UPSCALE_MODEL_SHA256?.toLowerCase();
  return url && sha256 && /^[0-9a-f]{64}$/.test(sha256)
    ? {
        url,
        sha256,
        bytes: 0,
        file: `upscale-model-${sha256.slice(0, 12)}.onnx`,
      }
    : UPSCALE_MODEL;
}

/** What the model says where it didn't come: the picture is made larger without it. */
export const UPSCALE_WORDS: ModelWords = {
  offline: (why) =>
    `The model that makes pictures sharp, Real-ESRGAN, didn't download from huggingface.co (${why}), so the picture was made larger here without it, by Lanczos, which makes up no detail. Promptline downloads it once: check the connection to the internet and make it sharp again.`,
  mismatch:
    "The model that makes pictures sharp that downloaded isn't the one Promptline expects: its SHA-256 differs, so it wasn't kept, and the picture was made larger here without it, by Lanczos.",
};

/**
 * Whisper, the speech recognition of OpenAI, free under the MIT License, which writes
 * down here on the computer what the user says to the chat: Promptline downloads it once,
 * after the user said yes to its size, the larger one for a graphics card that takes
 * numbers of 16 bits, the smaller one for any other computer. Each of its files comes
 * from a pinned revision and stays only where its SHA-256 is the one written here, as
 * image3d-model.ts keeps every large model.
 */
import {
  SPEECH_PARTS,
  type SpeechKind,
  type SpeechPart,
} from "../shared/speech/kinds.ts";
import type { Fetched, ModelWords } from "./depth-model.ts";
import {
  inFolder,
  type LargeFiles,
  LargeModel,
  type LargeSpec,
  largeDisk,
  namedSpec,
} from "./image3d-model.ts";

/** Whisper: the folder of its files in the folder of models, and each file. */
export type SpeechSpec = LargeSpec<SpeechPart>;

/** The export of Whisper to ONNX by the makers of Transformers.js, whose cards name the models that they come from. */
export const SPEECH_CARDS: Readonly<Record<SpeechKind, string>> = {
  turbo: "https://huggingface.co/onnx-community/whisper-large-v3-turbo",
  small: "https://huggingface.co/onnx-community/whisper-small",
};

const TURBO = `${SPEECH_CARDS.turbo}/resolve/360ebcde2559d60bb474678be3c1de9ef347d01a`;
const SMALL = `${SPEECH_CARDS.small}/resolve/36050c46d777d46dc4b5f43f6d90574fc38f8732`;

/**
 * Whisper large v3 turbo with its weights in 4 bits and its numbers in 16, 565 MB, which
 * a graphics card runs in a second or two for a sentence; and Whisper small in 8 bits,
 * 250 MB, which the processor runs in ten seconds or more.
 */
export const SPEECH_MODELS: Readonly<Record<SpeechKind, SpeechSpec>> = {
  turbo: {
    folder: "whisper-turbo-aafd3383",
    parts: {
      encoder: {
        url: `${TURBO}/onnx/encoder_model_q4f16.onnx`,
        sha256:
          "aafd3383f1aa372db0825a885730ebbbae7e34871ec0460428663c69641a63d0",
        bytes: 369_974_078,
        file: "encoder_model_q4f16.onnx",
      },
      decoder: {
        url: `${TURBO}/onnx/decoder_model_merged_q4f16.onnx`,
        sha256:
          "45981cdd958a4c8e1447839850d2e6e27e30974ccbe31b4a1e5ebe9ad8965a5f",
        bytes: 193_505_017,
        file: "decoder_model_merged_q4f16.onnx",
      },
      vocabulary: {
        url: `${TURBO}/vocab.json`,
        sha256:
          "e2aa043ef015641d363d8288e7c241c85e36a5c761fb303598e0710233344387",
        bytes: 1_036_558,
        file: "vocab.json",
      },
    },
  },
  small: {
    folder: "whisper-small-2601c9eb",
    parts: {
      encoder: {
        url: `${SMALL}/onnx/encoder_model_int8.onnx`,
        sha256:
          "2601c9eb2d345c5916d4576d36f663a7c96589740fb2273828c48c3fc2c7db75",
        bytes: 92_326_127,
        file: "encoder_model_int8.onnx",
      },
      decoder: {
        url: `${SMALL}/onnx/decoder_model_merged_int8.onnx`,
        sha256:
          "ec07c3cbb64172c39791e26ee870a65ac22b458c36722bfe2776b3dbf741e0c9",
        bytes: 156_750_845,
        file: "decoder_model_merged_int8.onnx",
      },
      vocabulary: {
        url: `${SMALL}/vocab.json`,
        sha256:
          "50d6a919f0a0601d56a04eb583c780d18553aa388254ba3158eb6a00f13e2c1a",
        bytes: 1_036_584,
        file: "vocab.json",
      },
    },
  },
};

/** How large a Whisper is, in MB, as the user reads it before it downloads. */
export function speechMegabytes(kind: SpeechKind): number {
  const { parts } = SPEECH_MODELS[kind];
  return Math.round(
    SPEECH_PARTS.reduce((sum, part) => sum + parts[part].bytes, 0) / 1e6,
  );
}

/**
 * The model that the environment names for both kinds: PROMPTLINE_SPEECH_MODEL_URL, the
 * address of a folder with the files under their names, and PROMPTLINE_SPEECH_MODEL_SHA256,
 * their checksums in the order of SPEECH_PARTS with commas between, as the end-to-end
 * test does with a tiny model of its own; Whisper otherwise.
 */
export function speechSpec(
  kind: SpeechKind,
  env: NodeJS.ProcessEnv,
): SpeechSpec {
  return namedSpec(
    SPEECH_MODELS[kind],
    `whisper-${kind}`,
    env.PROMPTLINE_SPEECH_MODEL_URL,
    env.PROMPTLINE_SPEECH_MODEL_SHA256,
    inFolder,
  );
}

/** The words of a Whisper where it failed to download. */
export function speechWords(kind: SpeechKind): ModelWords {
  return {
    offline: (why) =>
      `Whisper, which writes down here on the computer what you say, didn't download from huggingface.co (${why}). Promptline downloads its ${speechMegabytes(kind)} MB once, at the first dictation: check the connection to the internet and try again.`,
    mismatch:
      "A file of Whisper that downloaded isn't the one Promptline expects: its SHA-256 differs, so it wasn't kept. Try again later.",
  };
}

/** A Whisper in the folder of models, its files downloaded once they are first asked for. */
export class SpeechModel extends LargeModel<SpeechPart> {
  constructor(
    kind: SpeechKind,
    folder: string,
    fetch: (url: string) => Promise<Fetched>,
    spec: () => SpeechSpec = () => SPEECH_MODELS[kind],
    files: LargeFiles = largeDisk,
  ) {
    super(folder, fetch, spec, speechWords(kind), files);
  }
}

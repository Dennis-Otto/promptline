/**
 * What someone says to the chat, written here on the computer: the worker of the models
 * (image3d/index.ts) runs Whisper, the larger one on a GPU that takes numbers of 16
 * bits, else the smaller one on the processor, and keeps it for the next dictation.
 * This is the side of the worker, as plain functions, so that the tests run it without
 * a worker and without the models; dictation.ts is that of the page.
 */
import type { SpeechFiles, SpeechKind } from "../shared/speech/kinds.ts";
import { MEL_FRAMES } from "../shared/speech/mel.ts";
import { type Said, saidIn, type Whisper } from "../shared/speech/whisper.ts";
import {
  type SpeechLanguage,
  speechTokens,
  type Vocabulary,
  vocabularyOf,
} from "../shared/speech/words.ts";

/** What the page sends the worker: a Whisper to load, or a part of a recording to write down, which goes on from the part before unless it is the first. */
export type SpeechMessage =
  | {
      readonly type: "speech-load";
      readonly kind: SpeechKind;
      readonly files: SpeechFiles;
    }
  | {
      readonly type: "speech";
      readonly id: number;
      readonly sound: Float32Array;
      readonly language: SpeechLanguage;
      /** Names that it may say, such as those of the drawing. */
      readonly names: string;
      readonly first: boolean;
    };

/** What the worker answers. */
export type SpeechReply =
  | { readonly type: "speech-ready"; readonly gpu: boolean }
  | { readonly type: "speech-text"; readonly id: number; readonly text: string }
  /** A part that failed, or the Whisper that didn't load, without an id. */
  | {
      readonly type: "speech-failed";
      readonly id?: number;
      readonly why: string;
    };

/** A tensor of ONNX Runtime, as far as this reads it. */
export interface TensorLike {
  readonly dims: readonly number[];
  getData(): Promise<unknown>;
  dispose(): void;
}

/** A session of ONNX Runtime, as far as this runs it. */
export interface SessionLike {
  readonly inputMetadata: readonly {
    readonly name: string;
    readonly type?: string;
    readonly shape?: readonly (number | string)[];
  }[];
  readonly outputMetadata: SessionLike["inputMetadata"];
  run(feeds: Record<string, TensorLike>): Promise<Record<string, TensorLike>>;
  release(): Promise<void>;
}

/** Makes a tensor of ONNX Runtime. */
export type MakeTensor = (
  type: "float32" | "float16" | "int64" | "bool",
  data: Float32Array | Uint16Array | BigInt64Array | Uint8Array,
  dims: readonly number[],
) => TensorLike;

/** A Whisper with its sessions, and how they end. */
export interface RunningWhisper extends Whisper {
  release(): Promise<void>;
}

/** The name of what the decoder keeps of the tokens before, as it takes it, by the name as it gives it. */
const kept = (given: string) => given.replace(/^present/, "past_key_values");

/**
 * Whisper by its two sessions, the encoder that hears and the decoder that speaks, whose
 * memory of the tokens before goes from one step to the next: what it keeps of the sound
 * comes with the first alone.
 */
export function whisperOf(
  encoder: SessionLike,
  decoder: SessionLike,
  bands: number,
  tensor: MakeTensor,
): RunningWhisper {
  const scoresOf = decoder.outputMetadata.find(({ name }) => name === "logits");
  const tokens = Number(scoresOf?.shape?.at(-1));
  if (!Number.isInteger(tokens)) {
    throw new Error("Whisper doesn't say how many tokens it knows");
  }
  const past = decoder.inputMetadata.filter(({ name }) =>
    name.startsWith("past_key_values"),
  );
  let heard: TensorLike | null = null;
  let memory: Record<string, TensorLike> = {};
  const forget = () => {
    for (const each of Object.values(memory)) {
      each.dispose();
    }
    memory = {};
  };
  return {
    bands,
    tokens,
    hear: async (mel) => {
      heard?.dispose();
      const input = tensor("float32", mel, [1, bands, mel.length / bands]);
      heard = (await encoder.run({ input_features: input }))
        .last_hidden_state as TensorLike;
    },
    say: async (said, first) => {
      if (first) {
        forget();
        for (const { name, type, shape } of past) {
          // Nothing yet: as many heads and as wide as the decoder has them.
          memory[name] = tensor(
            type === "float16" ? "float16" : "float32",
            type === "float16" ? new Uint16Array(0) : new Float32Array(0),
            [1, Number(shape?.[1]), 0, Number(shape?.[3])],
          );
        }
      }
      const gave = await decoder.run({
        ...memory,
        input_ids: tensor("int64", BigInt64Array.from(said, BigInt), [
          1,
          said.length,
        ]),
        encoder_hidden_states: heard as TensorLike,
        use_cache_branch: tensor("bool", Uint8Array.of(first ? 0 : 1), [1]),
      });
      for (const [name, value] of Object.entries(gave)) {
        if (name === "logits") {
          continue;
        }
        const place = kept(name);
        if (!first && place.includes(".encoder.")) {
          value.dispose();
          continue;
        }
        memory[place]?.dispose();
        memory[place] = value;
      }
      return (await (gave.logits as TensorLike).getData()) as Float32Array;
    },
    release: async () => {
      forget();
      heard?.dispose();
      heard = null;
      await encoder.release();
      await decoder.release();
    },
  };
}

/** What the worker needs of its scope for a Whisper: the text of a file, and the Whisper of its files, on the GPU or not. */
export interface SpeechWorker {
  readonly text: (url: string) => Promise<string>;
  readonly whisper: (
    kind: SpeechKind,
    files: SpeechFiles,
  ) => Promise<{ readonly gpu: boolean; readonly whisper: RunningWhisper }>;
}

/**
 * The answers of the worker to the messages about speech, one after the other, in the
 * order in which they came: a Whisper loads once, and each part is written with it.
 */
export function speechAnswers(
  worker: SpeechWorker,
  post: (reply: SpeechReply) => void,
): (message: SpeechMessage) => Promise<void> {
  let loaded: {
    readonly whisper: RunningWhisper;
    readonly vocabulary: Vocabulary;
  } | null = null;
  let last: Said | null = null;
  let queue: Promise<void> = Promise.resolve();
  const answer = async (message: SpeechMessage) => {
    try {
      if (message.type === "speech-load") {
        const vocabulary = vocabularyOf(
          await worker.text(message.files.vocabulary),
        );
        const { gpu, whisper } = await worker.whisper(
          message.kind,
          message.files,
        );
        if (gpu) {
          // The graphics card makes its programs at the first run, which takes seconds:
          // now, on silence, while the user still speaks.
          await whisper.hear(new Float32Array(whisper.bands * MEL_FRAMES));
          await whisper.say([speechTokens(whisper.tokens).start], true);
        }
        loaded = { whisper, vocabulary };
        post({ type: "speech-ready", gpu });
        return;
      }
      if (!loaded) {
        throw new Error("Whisper isn't loaded");
      }
      const said = await saidIn(
        message.sound,
        loaded.whisper,
        loaded.vocabulary,
        {
          language: message.language,
          names: message.names,
          before: message.first ? null : last,
        },
      );
      last = said;
      post({ type: "speech-text", id: message.id, text: said.text });
    } catch (error) {
      post({
        type: "speech-failed",
        ...(message.type === "speech" ? { id: message.id } : {}),
        why: (error as Error).message,
      });
    }
  };
  return (message) => {
    queue = queue.then(() => answer(message));
    return queue;
  };
}

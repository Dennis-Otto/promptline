import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type SessionLike,
  type SpeechReply,
  speechAnswers,
  type TensorLike,
  whisperOf,
} from "../src/renderer/speech.ts";
import { MEL_FRAMES } from "../src/shared/speech/mel.ts";
import {
  fakeWhisper,
  SPECIAL,
  scores,
  soundOf,
  TOKENS,
  VOCABULARY,
} from "./speech.ts";

/** A tensor made up, which says whether it was given back. */
interface FakeTensor extends TensorLike {
  readonly type: string;
  readonly data: ArrayLike<number | bigint>;
  gone: number;
}

const tensorOf = (
  type: string,
  data: ArrayLike<number | bigint>,
  dims: readonly number[],
): FakeTensor => ({
  type,
  data,
  dims,
  gone: 0,
  getData: async () => data,
  dispose() {
    this.gone += 1;
  },
});

/** Whisper's two sessions made up, with one layer of memory, and all that they were fed and gave. */
function sessions(float16: boolean, count: number | string = TOKENS) {
  const fed: Record<string, FakeTensor>[] = [];
  const gave: Record<string, FakeTensor>[] = [];
  const released: string[] = [];
  const names = ["decoder.key", "encoder.key"];
  const encoder = {
    inputMetadata: [],
    outputMetadata: [],
    run: async (feeds: Record<string, TensorLike>) => {
      fed.push(feeds as Record<string, FakeTensor>);
      const out = {
        last_hidden_state: tensorOf("float32", [1], [1, 1500, 768]),
      };
      gave.push(out);
      return out;
    },
    release: async () => {
      released.push("encoder");
    },
  } satisfies SessionLike;
  const decoder = {
    inputMetadata: [
      { name: "input_ids" },
      ...names.map((name) => ({
        name: `past_key_values.0.${name}`,
        type: float16 ? "float16" : "float32",
        shape: ["batch", 20, "past", 64],
      })),
      { name: "use_cache_branch" },
    ],
    outputMetadata: [
      { name: "logits", shape: ["batch", "sequence", count] },
      ...names.map((name) => ({ name: `present.0.${name}` })),
    ],
    run: async (feeds: Record<string, TensorLike>) => {
      // As they were when it was asked, before what came of it took their place.
      fed.push({ ...feeds } as Record<string, FakeTensor>);
      const out: Record<string, FakeTensor> = {
        logits: tensorOf("float32", scores(300), [1, 1, TOKENS]),
        ...Object.fromEntries(
          names.map((name) => [
            `present.0.${name}`,
            tensorOf("float32", [fed.length], [1, 20, 1, 64]),
          ]),
        ),
      };
      gave.push(out);
      return out;
    },
    release: async () => {
      released.push("decoder");
    },
  } satisfies SessionLike;
  return { encoder, decoder, fed, gave, released };
}

describe("Whisper by its two sessions", () => {
  for (const float16 of [true, false]) {
    it(`hears, says the first tokens without a memory in ${float16 ? 16 : 32} bits, and goes on with the one that they left`, async () => {
      const { encoder, decoder, fed, gave, released } = sessions(float16);
      const whisper = whisperOf(encoder, decoder, 80, tensorOf);
      assert.equal(whisper.tokens, TOKENS);
      assert.equal(whisper.bands, 80);
      await whisper.hear(new Float32Array(80 * MEL_FRAMES));
      assert.deepEqual(fed[0]?.input_features?.dims, [1, 80, MEL_FRAMES]);
      const first = await whisper.say([5, 6], true);
      assert.equal(first.length, TOKENS);
      const asked = fed[1] as Record<string, FakeTensor>;
      assert.deepEqual(Array.from(asked.input_ids?.data ?? []), [5n, 6n]);
      assert.deepEqual(asked.input_ids?.dims, [1, 2]);
      assert.deepEqual(Array.from(asked.use_cache_branch?.data ?? []), [0]);
      const empty = asked["past_key_values.0.decoder.key"] as FakeTensor;
      assert.deepEqual(empty.dims, [1, 20, 0, 64]);
      assert.equal(empty.type, float16 ? "float16" : "float32");
      assert.equal(asked.encoder_hidden_states, gave[0]?.last_hidden_state);
      await whisper.say([7], false);
      const next = fed[2] as Record<string, FakeTensor>;
      assert.deepEqual(Array.from(next.use_cache_branch?.data ?? []), [1]);
      assert.equal(
        next["past_key_values.0.decoder.key"],
        gave[1]?.["present.0.decoder.key"],
      );
      // What it kept of the sound stays the first; the second one's is given back.
      await whisper.say([8], false);
      const last = fed[3] as Record<string, FakeTensor>;
      assert.equal(
        last["past_key_values.0.encoder.key"],
        gave[1]?.["present.0.encoder.key"],
      );
      assert.equal(gave[2]?.["present.0.encoder.key"]?.gone, 1);
      assert.equal(gave[1]?.["present.0.decoder.key"]?.gone, 1);
      await whisper.hear(new Float32Array(80));
      assert.equal(gave[0]?.last_hidden_state?.gone, 1);
      await whisper.release();
      assert.deepEqual(released, ["encoder", "decoder"]);
      for (const each of gave) {
        for (const [name, tensor] of Object.entries(each)) {
          assert.equal(tensor.gone, name === "logits" ? 0 : 1, name);
        }
      }
      await whisper.release();
    });
  }

  it("fails where the decoder doesn't say how many tokens it knows", () => {
    const { encoder, decoder } = sessions(false, "vocabulary");
    assert.throws(
      () => whisperOf(encoder, decoder, 80, tensorOf),
      /how many tokens/,
    );
  });
});

describe("the worker's answers about speech", () => {
  const files = {
    encoder: "app://e",
    decoder: "app://d",
    vocabulary: "app://v",
  };
  const speech = soundOf([0.3, 0], [2, 0.2], [0.3, 0]);
  const part = {
    type: "speech",
    sound: speech,
    language: "de",
    names: "",
  } as const;

  /** The answers of a worker whose Whisper says these texts. */
  function worker(texts: readonly (readonly number[])[], gpu: boolean) {
    const replies: SpeechReply[] = [];
    const whisper = { ...fakeWhisper(texts), release: async () => {} };
    const answer = speechAnswers(
      {
        text: async (url) => {
          assert.equal(url, files.vocabulary);
          return VOCABULARY;
        },
        whisper: async () => ({ gpu, whisper }),
      },
      (reply) => replies.push(reply),
    );
    return { answer, replies, whisper };
  }

  it("load Whisper, warm the GPU up, and write each part in turn, on from the one before", async () => {
    const { answer, replies, whisper } = worker([[], [300], [301]], true);
    await Promise.all([
      answer({ type: "speech-load", kind: "turbo", files }),
      answer({ ...part, id: 1, first: true }),
      answer({ ...part, id: 2, first: false }),
    ]);
    assert.deepEqual(replies, [
      { type: "speech-ready", gpu: true },
      { type: "speech-text", id: 1, text: "" },
      { type: "speech-text", id: 2, text: "Hallo" },
    ]);
    // The start alone for the warmth, then for the language of each part.
    assert.equal(
      whisper.asked.filter(
        (asked) => asked.length === 1 && asked[0] === SPECIAL.start,
      ).length,
      3,
    );
    await answer({ ...part, id: 3, first: false });
    assert.deepEqual(replies.at(-1), {
      type: "speech-text",
      id: 3,
      text: "Welt",
    });
    assert.equal(whisper.asked.at(-2)?.at(-5), 300);
  });

  it("don't warm the processor up, which keeps nothing of it", async () => {
    const { answer, whisper } = worker([], false);
    await answer({ type: "speech-load", kind: "small", files });
    assert.deepEqual(whisper.asked, []);
  });

  it("say why a part or Whisper failed", async () => {
    const { answer, replies } = worker([], false);
    await answer({ ...part, id: 7, first: true });
    assert.deepEqual(replies, [
      { type: "speech-failed", id: 7, why: "Whisper isn't loaded" },
    ]);
    const broken: SpeechReply[] = [];
    await speechAnswers(
      {
        text: async () => VOCABULARY,
        whisper: async () => {
          throw new Error("no memory");
        },
      },
      (reply) => broken.push(reply),
    )({ type: "speech-load", kind: "turbo", files });
    assert.deepEqual(broken, [{ type: "speech-failed", why: "no memory" }]);
  });
});

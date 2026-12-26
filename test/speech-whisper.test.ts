import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MEL_FRAMES } from "../src/shared/speech/mel.ts";
import {
  NOTHING_SAID,
  saidIn,
  withoutLoop,
} from "../src/shared/speech/whisper.ts";
import { vocabularyOf } from "../src/shared/speech/words.ts";
import { fakeWhisper, SPECIAL, soundOf, VOCABULARY } from "./speech.ts";

const vocabulary = vocabularyOf(VOCABULARY);
const speech = soundOf([0.5, 0], [2, 0.2], [0.5, 0]);

describe("what someone says", () => {
  it("is written in the language of the window, with the words that it may expect before", async () => {
    const whisper = fakeWhisper([[300, 301]]);
    const said = await saidIn(speech, whisper, vocabulary, {
      language: "de",
      names: "Welt.",
    });
    assert.deepEqual(said, { text: "Hallo Welt", tokens: [300, 301] });
    assert.deepEqual(whisper.heard, [80 * MEL_FRAMES]);
    assert.deepEqual(whisper.asked[0], [SPECIAL.start]);
    const prompt = whisper.asked[1] as number[];
    assert.equal(prompt[0], SPECIAL.before);
    assert.deepEqual(prompt.slice(-4), [
      SPECIAL.start,
      SPECIAL.language + 2,
      SPECIAL.transcribe,
      SPECIAL.timeless,
    ]);
    // "Laser" of the trade, and the name last.
    assert.ok(prompt.includes(308) && prompt.includes(309));
    assert.equal(prompt.at(-5), 301);
    assert.deepEqual(whisper.asked.slice(2), [[300], [301]]);
  });

  it("is written in another language where Whisper is sure of it, else in that of the window", async () => {
    const french = fakeWhisper([[300]], { language: 6 });
    await saidIn(speech, french, vocabulary, { language: "de" });
    assert.equal(french.asked[1]?.at(-3), SPECIAL.language + 6);
    // No words of the trade in a language that has none here.
    assert.equal(french.asked[1]?.length, 5);
    const unsure = fakeWhisper([[300]], { language: 6, certain: false });
    await saidIn(speech, unsure, vocabulary, { language: "en" });
    assert.equal(unsure.asked[1]?.at(-3), SPECIAL.language);
  });

  it("goes on from the part before", async () => {
    const whisper = fakeWhisper([[302]]);
    await saidIn(speech, whisper, vocabulary, {
      language: "de",
      before: {
        text: "",
        tokens: Array.from({ length: 50 }, (_, at) => 400 + at),
      },
    });
    const prompt = whisper.asked[1] as number[];
    assert.deepEqual(prompt.slice(-6, -4), [448, 449]);
    assert.ok(!prompt.includes(409) && prompt.includes(410));
  });

  it("is nothing where nobody speaks, where Whisper is unsure, and where it says what it says of silence", async () => {
    const silent = fakeWhisper([[300]]);
    assert.equal(
      await saidIn(new Float32Array(16_000), silent, vocabulary, {
        language: "de",
      }),
      NOTHING_SAID,
    );
    assert.deepEqual(silent.heard, []);
    assert.equal(
      await saidIn(
        speech,
        fakeWhisper([[300, 301]], { sure: false }),
        vocabulary,
        { language: "de" },
      ),
      NOTHING_SAID,
    );
    assert.equal(
      await saidIn(speech, fakeWhisper([[304, 305, 306]]), vocabulary, {
        language: "de",
      }),
      NOTHING_SAID,
    );
  });

  it("ends a loop after its first round, and a text that is longer than anyone speaks", async () => {
    const looped = await saidIn(
      speech,
      fakeWhisper([[300, 301, 302, 301, 302, 301, 302, 301, 302, 303]]),
      vocabulary,
      { language: "de" },
    );
    assert.equal(looped.text, "Hallo Welt drei");
    const endless = await saidIn(
      speech,
      fakeWhisper([Array.from({ length: 400 }, (_, at) => 1000 + at)]),
      vocabulary,
      { language: "de" },
    );
    // Under 3 seconds of speech and one more, 12 tokens each.
    assert.ok(endless.tokens.length > 24 && endless.tokens.length <= 48);
  });
});

describe("a loop of tokens", () => {
  it("is the same few four times at the end", () => {
    assert.deepEqual(withoutLoop([1, 2, 2, 2, 2]), [1, 2]);
    assert.deepEqual(withoutLoop([9, 1, 2, 1, 2, 1, 2, 1, 2]), [9, 1, 2]);
    assert.equal(withoutLoop([1, 2, 2, 2]), null);
    assert.equal(withoutLoop(Array.from({ length: 100 }, (_, at) => at)), null);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  speechTokens,
  textOfTokens,
  tokensOfText,
  vocabularyOf,
} from "../src/shared/speech/words.ts";
import { VOCABULARY } from "./speech.ts";

describe("the tokens of Whisper", () => {
  it("are those of each model by how many it knows", () => {
    // As generation_config.json and added_tokens.json of the two models list them.
    assert.deepEqual(speechTokens(51_865), {
      end: 50_257,
      start: 50_258,
      language: 50_259,
      languages: 99,
      transcribe: 50_359,
      before: 50_361,
      timeless: 50_363,
    });
    assert.deepEqual(speechTokens(51_866), {
      end: 50_257,
      start: 50_258,
      language: 50_259,
      languages: 100,
      transcribe: 50_360,
      before: 50_362,
      timeless: 50_364,
    });
  });

  it("stand for the text of the vocabulary, bytes of a sign over two of them too", () => {
    const vocabulary = vocabularyOf(VOCABULARY);
    assert.equal(textOfTokens([300, 301], vocabulary), "Hallo Welt");
    assert.equal(textOfTokens([307], vocabulary), "ü");
    assert.equal(textOfTokens([300, 99_999], vocabulary), "Hallo");
  });

  it("make a text, the longest first, and leave out what the vocabulary doesn't know", () => {
    const vocabulary = vocabularyOf(VOCABULARY);
    assert.deepEqual(tokensOfText("Hallo Welt", vocabulary), [300, 301]);
    assert.deepEqual(tokensOfText(" Laser", vocabulary), [308, 309]);
    assert.deepEqual(tokensOfText("aQü", vocabulary), [311, 307]);
    assert.deepEqual(tokensOfText("", vocabulary), []);
  });

  it("knows no byte of a sign outside its alphabet", () => {
    const vocabulary = vocabularyOf(JSON.stringify({ "a€": 5 }));
    assert.equal(textOfTokens([5], vocabulary), "a");
  });
});

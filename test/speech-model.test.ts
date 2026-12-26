import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SPEECH_CARDS,
  SPEECH_MODELS,
  SpeechModel,
  speechMegabytes,
  speechSpec,
  speechWords,
} from "../src/main/speech-model.ts";
import {
  SPEECH_KINDS,
  SPEECH_PARTS,
  speechKind,
} from "../src/shared/speech/kinds.ts";

describe("Whisper's files", () => {
  it("are pinned with their checksums, each kind to one revision", () => {
    for (const kind of SPEECH_KINDS) {
      const { parts, folder } = SPEECH_MODELS[kind];
      assert.deepEqual(Object.keys(parts), [...SPEECH_PARTS]);
      assert.equal(
        folder,
        `whisper-${kind}-${parts.encoder.sha256.slice(0, 8)}`,
      );
      for (const { url, sha256, bytes } of Object.values(parts)) {
        assert.ok(url.startsWith(`${SPEECH_CARDS[kind]}/resolve/`));
        assert.match(url, /\/resolve\/[0-9a-f]{40}\//);
        assert.match(sha256, /^[0-9a-f]{64}$/);
        assert.ok(bytes > 0);
      }
    }
    assert.ok(speechMegabytes("turbo") > 2 * speechMegabytes("small"));
  });

  it("are those that the environment names, for both kinds, or Whisper's own", () => {
    const sums = ["a", "b", "c"].map((each) => each.repeat(64)).join(",");
    const env = {
      PROMPTLINE_SPEECH_MODEL_URL: "http://models.test/",
      PROMPTLINE_SPEECH_MODEL_SHA256: sums,
    };
    const own = speechSpec("small", env);
    assert.equal(own.folder, "whisper-small-aaaaaaaaaaaa");
    assert.match(own.parts.encoder.url, /^http:\/\/models\.test\/encoder/);
    assert.equal(own.parts.vocabulary.sha256, "c".repeat(64));
    assert.equal(speechSpec("turbo", {}), SPEECH_MODELS.turbo);
  });

  it("are of one of the two kinds that a page may ask for", () => {
    assert.equal(speechKind("turbo"), "turbo");
    assert.equal(speechKind("small"), "small");
    assert.equal(speechKind("large"), null);
    assert.equal(speechKind(undefined), null);
  });

  it("have their own addresses and words", () => {
    const model = new SpeechModel("small", "/models", async () => {
      throw new Error("offline");
    });
    assert.equal(
      model.addresses().vocabulary,
      `app://bundle/models/${SPEECH_MODELS.small.folder}/vocab.json`,
    );
    assert.equal(model.here(), false);
    const words = speechWords("turbo");
    assert.match(
      words.offline("offline"),
      new RegExp(
        `^Whisper.*\\(offline\\).* ${speechMegabytes("turbo")} MB once`,
      ),
    );
    assert.match(words.mismatch, /Whisper.*SHA-256 differs/);
  });
});

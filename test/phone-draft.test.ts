// The message that waits on the phone, as src/renderer/phone/draft.ts keeps it: one that
// didn't reach Promptline comes back whole, before what was written meanwhile.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_BODY, MAX_FILES } from "../src/main/phone/server.ts";
import {
  type Draft,
  emptyDraft,
  returnedDraft,
  sameDraft,
  unsentKey,
} from "../src/renderer/phone/draft.ts";
import { PNG_MOST, packedAs } from "../src/renderer/phone/photo.ts";
import { MAX_PICKS } from "../src/renderer/phone/view.ts";

const photo = { name: "photo.jpg", data: "AAAA" };
const sketch = { name: "Sketch.png", data: "BBBB", sketch: { frame: null } };
const draft = (more: Partial<Draft> = {}): Draft => ({
  prompt: "",
  files: [],
  objects: [],
  ...more,
});

describe("a picture that goes with a message of the phone", () => {
  const pixels = (alpha: number) => ({
    width: 2,
    height: 1,
    rgba: Uint8Array.of(0, 0, 0, 255, 0, 0, 0, alpha),
  });

  it("stays clear where it is, as a logo is, and goes as a JPEG else", () => {
    assert.equal(
      packedAs("image/png", () => pixels(0)),
      "image/png",
    );
    assert.equal(
      packedAs("image/webp", () => pixels(254)),
      "image/png",
    );
    assert.equal(
      packedAs("image/png", () => pixels(255)),
      "image/jpeg",
    );
    // A photo is never clear: its millions of pixels aren't read.
    assert.equal(
      packedAs("image/jpeg", () => assert.fail("Its pixels were read.")),
      "image/jpeg",
    );
  });

  it("fits into a message, six of them as PNG", () => {
    assert.ok((MAX_FILES * PNG_MOST * 4) / 3 < MAX_BODY);
  });
});

describe("the message that waits on the phone", () => {
  it("is empty without words and files, whatever it points at", () => {
    assert.equal(emptyDraft(draft({ prompt: "  ", objects: ["star"] })), true);
    assert.equal(emptyDraft(draft({ prompt: "Hello" })), false);
    assert.equal(emptyDraft(draft({ files: [photo] })), false);
  });

  it("comes back unsent with its words, its files and its objects", () => {
    const unsent = draft({
      prompt: "Make it round",
      files: [photo, sketch],
      objects: ["star"],
    });
    assert.deepEqual(returnedDraft(unsent, draft()), unsent);
    // What was written meanwhile stays, after it.
    assert.deepEqual(
      returnedDraft(
        unsent,
        draft({
          prompt: "And red",
          files: [{ name: "b.jpg", data: "CCCC" }],
          objects: ["star", "ring"],
        }),
      ),
      {
        prompt: "Make it round\nAnd red",
        files: [photo, sketch, { name: "b.jpg", data: "CCCC" }],
        objects: ["star", "ring"],
      },
    );
    const many = Array.from({ length: MAX_PICKS }, (_, at) => `o${at}`);
    assert.equal(
      returnedDraft(unsent, draft({ objects: many })).objects.length,
      MAX_PICKS,
    );
  });

  it("is the same message again until something of it changes", () => {
    const one = draft({ prompt: "Red", files: [photo], objects: ["star"] });
    assert.equal(sameDraft(one, { ...one, files: [{ ...photo }] }), true);
    for (const other of [
      { prompt: "Blue" },
      { files: [] },
      { files: [sketch] },
      { objects: ["ring"] },
    ]) {
      assert.equal(sameDraft(one, { ...one, ...other }), false);
    }
  });

  it("says why it wasn't sent", () => {
    assert.equal(unsentKey(null), "phone.notSentAway");
    assert.equal(unsentKey(413), "phone.notSentLarge");
    assert.equal(unsentKey(503), "phone.notSentNoWindow");
    assert.equal(unsentKey(400), "phone.notSentRefused");
  });
});

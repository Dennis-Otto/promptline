// The message that waits on the phone, as src/renderer/phone/draft.ts keeps it: one that
// didn't reach Promptline comes back whole, before what was written meanwhile.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Draft,
  emptyDraft,
  returnedDraft,
  sameDraft,
  unsentKey,
} from "../src/renderer/phone/draft.ts";
import { MAX_PICKS } from "../src/renderer/phone/view.ts";

const photo = { name: "photo.jpg", data: "AAAA" };
const sketch = { name: "Sketch.png", data: "BBBB", sketch: { frame: null } };
const draft = (more: Partial<Draft> = {}): Draft => ({
  prompt: "",
  files: [],
  objects: [],
  ...more,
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

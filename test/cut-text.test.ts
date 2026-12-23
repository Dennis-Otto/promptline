import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cutText } from "../src/shared/cut-text.ts";

describe("a text cut at a length", () => {
  it("keeps its first characters, and never half an emoji", () => {
    assert.equal(cutText("engrave", 4), "engr");
    assert.equal(cutText("engrave", 7), "engrave");
    assert.equal(cutText("cut", 100), "cut");
    assert.equal(cutText("", 3), "");
    // The emoji takes two places: whole or not at all.
    assert.equal(cutText("ab🔥cd", 3), "ab");
    assert.equal(cutText("ab🔥cd", 4), "ab🔥");
    assert.equal(cutText("ab🔥", 4), "ab🔥");
    assert.equal(cutText("🔥", 0), "");
  });
});

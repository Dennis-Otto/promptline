import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { offsetText, sizeText } from "../src/renderer/size-tag.ts";

describe("the tag beside the pointer", () => {
  it("shows the size of a box to a tenth of a mm, in the language of the window", () => {
    assert.equal(sizeText({ width: 40, height: 20.04 }), "40.0 × 20.0 mm");
    assert.equal(sizeText({ width: 12.25, height: 3 }, "de"), "12,3 × 3,0 mm");
  });

  it("shows how far a move goes, with a real minus", () => {
    assert.equal(offsetText(12.5, -3), "Δ 12.5, −3.0 mm");
    assert.equal(offsetText(-0.04, 2.5, "de"), "Δ 0,0; 2,5 mm");
  });
});

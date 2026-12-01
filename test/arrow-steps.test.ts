import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { steppedNumber } from "../src/renderer/inspector.ts";

describe("the arrow keys in a field of a number", () => {
  it("step it by 1, by 10 with Shift and by 0.1 with Alt, as the locale writes it", () => {
    assert.equal(steppedNumber("12", "ArrowUp", {}), "13");
    assert.equal(steppedNumber("12", "ArrowDown", {}), "11");
    assert.equal(steppedNumber("12", "ArrowUp", { shift: true }), "22");
    assert.equal(steppedNumber("0,5", "ArrowDown", { alt: true }, "de"), "0,4");
    assert.equal(steppedNumber("0.1", "ArrowDown", { alt: true }), "0");
    assert.equal(
      steppedNumber("-0,05", "ArrowUp", { alt: true }, "de"),
      "0,05",
    );
  });

  it("leave other keys, and a field that holds no number, alone", () => {
    assert.equal(steppedNumber("12", "ArrowLeft", {}), null);
    assert.equal(steppedNumber("=width/2", "ArrowUp", {}), null);
    assert.equal(steppedNumber("", "ArrowUp", {}), null);
  });
});

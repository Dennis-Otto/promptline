import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SliderHold } from "../src/renderer/slider-hold.ts";

describe("the hold of a slider of the inspector", () => {
  it("ends with its change, which comes after the pointer is let go", () => {
    const hold = new SliderHold();
    let unchanged = 0;
    const later: (() => void)[] = [];
    const up = () =>
      hold.pointerUp(
        () => {
          unchanged += 1;
        },
        (run) => later.push(run),
      );
    // The pointer let go elsewhere, with no slider held, asks nothing.
    up();
    assert.equal(later.length, 0);
    hold.move();
    hold.move();
    assert.equal(hold.held, true);
    up();
    // Still held until the change that comes with it had its turn.
    assert.equal(hold.held, true);
    hold.end();
    later.shift()?.();
    assert.equal(hold.held, false);
    assert.equal(unchanged, 0);
  });

  it("ends with the pointer where the slider is back where it began, as no change comes", () => {
    const hold = new SliderHold();
    let unchanged = 0;
    hold.move();
    hold.pointerUp(
      () => {
        // The inspector may be drawn anew now.
        assert.equal(hold.held, false);
        unchanged += 1;
      },
      (run) => run(),
    );
    assert.equal(hold.held, false);
    assert.equal(unchanged, 1);
  });
});

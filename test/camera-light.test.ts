import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Rgba } from "../src/shared/camera/lens.ts";
import {
  brighter,
  exposure,
  TOO_BRIGHT,
  tooBright,
} from "../src/shared/camera/light.ts";

/** A photo of a size, each pixel of a colour that its place gives. */
const photo = (
  width: number,
  height: number,
  colour: (at: number) => readonly [number, number, number],
): Rgba => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    data.set([...colour(at), 255], at * 4);
  }
  return { data, width, height };
};

describe("the light of a photo", () => {
  it("says how bright a photo is and how much of it is blown out to white", () => {
    const grey = exposure(photo(70, 10, () => [100, 100, 100]));
    assert.ok(Math.abs(grey.mean - 100) < 1e-9);
    assert.equal(grey.blown, 0);
    const white = exposure(photo(70, 10, () => [255, 255, 255]));
    assert.ok(Math.abs(white.mean - 255) < 1e-9);
    assert.equal(white.blown, 1);
    // One channel at the top is enough to lose the colour there.
    assert.equal(exposure(photo(70, 10, () => [40, 252, 40])).blown, 1);
    // Half of it blown out, by rows.
    const half = exposure(
      photo(70, 10, (at) => (at < 350 ? [255, 255, 255] : [100, 100, 100])),
    );
    assert.equal(half.blown, 0.5);
    // A photo without pixels shows nothing.
    assert.deepEqual(
      exposure({ data: new Uint8Array(), width: 0, height: 0 }),
      {
        mean: 0,
        blown: 0,
      },
    );
  });

  it("finds a photo too bright when more than a little of it is blown out", () => {
    assert.equal(tooBright({ mean: 240, blown: 0 }), false);
    assert.equal(tooBright({ mean: 110, blown: TOO_BRIGHT }), false);
    assert.equal(tooBright({ mean: 110, blown: TOO_BRIGHT + 0.01 }), true);
  });

  it("tells the brighter of two photos: more blown out, or as much and lighter", () => {
    assert.equal(
      brighter({ mean: 100, blown: 0.5 }, { mean: 200, blown: 0.1 }),
      true,
    );
    assert.equal(
      brighter({ mean: 200, blown: 0.1 }, { mean: 100, blown: 0.5 }),
      false,
    );
    assert.equal(
      brighter({ mean: 200, blown: 0 }, { mean: 100, blown: 0 }),
      true,
    );
    assert.equal(
      brighter({ mean: 100, blown: 0 }, { mean: 100, blown: 0 }),
      false,
    );
  });
});

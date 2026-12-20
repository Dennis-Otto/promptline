import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CUTOUT_SIZE,
  cutOut,
  cutoutInput,
  silhouetteOf,
} from "../src/shared/crystal/cutout.ts";
import type { Pixels } from "../src/shared/png.ts";

/** A picture of `width` by `height` pixels, each as `colour` says. */
function picture(
  width: number,
  height: number,
  colour: (x: number, y: number) => number[],
): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      rgba.set(colour(x, y), (y * width + x) * 4);
    }
  }
  return { width, height, rgba };
}

const SQUARE = CUTOUT_SIZE * CUTOUT_SIZE;

describe("the picture as ISNet takes it", () => {
  it("stretches any picture to its square, a plane for each channel, by its brightest value less a half", () => {
    // Red on the left, dark green on the right, two pixels by one.
    const input = cutoutInput(
      picture(2, 1, (x) => (x === 0 ? [200, 0, 0, 255] : [0, 100, 0, 255])),
    );
    assert.equal(input.length, 3 * SQUARE);
    const at = (channel: number, x: number, y: number) =>
      input[channel * SQUARE + y * CUTOUT_SIZE + x] as number;
    // The brightest value, 200, is 1 less a half.
    assert.ok(Math.abs(at(0, 0, 0) - 0.5) < 1e-6);
    assert.ok(Math.abs(at(0, 0, CUTOUT_SIZE - 1) - 0.5) < 1e-6);
    assert.ok(Math.abs(at(1, CUTOUT_SIZE - 1, 500) - 0) < 1e-6);
    assert.ok(Math.abs(at(0, CUTOUT_SIZE - 1, 500) + 0.5) < 1e-6);
    assert.ok(Math.abs(at(2, 300, 300) + 0.5) < 1e-6);
  });

  it("sees what is clear on white, as the picture shows", () => {
    const input = cutoutInput(picture(1, 1, () => [0, 0, 0, 0]));
    assert.ok(input.every((value) => value === 0.5));
  });

  it("leaves a black picture at less a half", () => {
    const input = cutoutInput(picture(3, 3, () => [0, 0, 0, 255]));
    assert.ok(input.every((value) => value === -0.5));
  });
});

describe("the silhouette of a subject cut out", () => {
  it("is black as far as each pixel is of the subject, on opaque white", () => {
    const made = silhouetteOf({
      width: 3,
      height: 1,
      rgba: Uint8Array.of(9, 80, 200, 255, 9, 80, 200, 0, 9, 80, 200, 128),
    });
    assert.deepEqual(
      [...made.rgba],
      [0, 0, 0, 255, 255, 255, 255, 255, 127, 127, 127, 255],
    );
    assert.equal(made.width, 3);
  });
});

describe("the subject that ISNet cuts out", () => {
  it("makes its share of each pixel the alpha, times the alpha there was, within 0 and 1", () => {
    const photo = picture(4, 2, (x) => [10, 20, 30, x === 1 ? 128 : 255]);
    // The subject in the left half of the square, a stray share above 1 there and below 0 on the right.
    const mask = Float32Array.from({ length: SQUARE }, (_, at) =>
      at % CUTOUT_SIZE < CUTOUT_SIZE / 2 ? 1.5 : -0.5,
    );
    const cut = cutOut(photo, mask);
    assert.ok(cut);
    assert.equal(cut.width, 4);
    assert.equal(cut.height, 2);
    const alphas = Array.from({ length: 8 }, (_, at) => cut.rgba[at * 4 + 3]);
    assert.deepEqual(alphas, [255, 128, 0, 0, 255, 128, 0, 0]);
    assert.deepEqual(Array.from(cut.rgba.subarray(0, 3)), [10, 20, 30]);
    // The picture that was given stays as it was.
    assert.equal(photo.rgba[3], 255);
    assert.equal(photo.rgba[11], 255);
  });

  it("is none where ISNet finds hardly any subject", () => {
    const photo = picture(4, 4, () => [10, 20, 30, 255]);
    assert.equal(cutOut(photo, new Float32Array(SQUARE).fill(0.05)), null);
    assert.equal(cutOut(photo, new Float32Array(SQUARE)), null);
  });
});

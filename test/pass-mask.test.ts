import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  colorAt,
  colorDistance,
  distances,
  keptPassMask,
  maskShare,
  maskTint,
  mirroredPixels,
  passMask,
  passPixels,
  pickedPixels,
  rgbOf,
  smallerSize,
} from "../src/shared/document/pass-mask.ts";
import type { Pixels } from "../src/shared/png.ts";

/** A picture of pixels drawn by a function of each pixel's place, [r, g, b, a]. */
function drawn(
  width: number,
  height: number,
  paint: (x: number, y: number) => readonly number[],
): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      rgba.set(paint(x, y), (y * width + x) * 4);
    }
  }
  return { width, height, rgba };
}

/** A mask as rows of 0 and 1, for a test to read. */
function rows(mask: Uint8Array, width: number): string[] {
  const out: string[] = [];
  for (let at = 0; at < mask.length; at += width) {
    out.push([...mask.slice(at, at + width)].join(""));
  }
  return out;
}

const SEA = [10, 60, 120, 255];
const SKY = [20, 20, 60, 255];
const PAPER = [255, 255, 255, 255];
const STAR = [250, 250, 240, 255];
const FISH = [240, 120, 20, 255];
const CLEAR = [0, 0, 0, 0];

describe("the colours of a picture", () => {
  it("measures how far colours lie, in % of RGB, and reads #rrggbb", () => {
    assert.equal(colorDistance([0, 0, 0], [255, 255, 255]), 100);
    assert.equal(colorDistance([10, 20, 30], [10, 20, 30]), 0);
    assert.deepEqual(rgbOf("#0a141e"), [10, 20, 30]);
  });

  it("takes the colour at a point as the mean of the pixels round it that aren't clear", () => {
    const picture = drawn(4, 4, (x) => (x < 2 ? [100, 0, 0, 255] : CLEAR));
    assert.equal(colorAt(picture, 0, 0), "#640000");
    // At the edge between, the clear pixels count for nothing.
    assert.equal(colorAt(picture, 0.5, 0.5), "#640000");
    assert.equal(colorAt(picture, 1, 1), null);
    // A point beyond the picture takes its edge.
    assert.equal(colorAt(picture, -1, 2), "#640000");
  });
});

describe("a pick of a colour", () => {
  // Sea on the left and right, an island of fish in the middle of each half.
  const picture = drawn(10, 3, (x, y) =>
    y === 1 && (x === 2 || x === 7) ? FISH : x === 5 ? PAPER : SEA,
  );
  const pick = {
    x: 0.05,
    y: 0.5,
    color: "#0a3c78",
    tolerance: 5,
    connected: true,
  };

  it("takes the pixels that it reaches without a gap", () => {
    assert.deepEqual(rows(pickedPixels(picture, pick), 10), [
      "1111100000",
      "1101100000",
      "1111100000",
    ]);
  });

  it("takes every pixel of the colour where it isn't connected", () => {
    assert.deepEqual(
      rows(pickedPixels(picture, { ...pick, connected: false }), 10),
      ["1111101111", "1101101011", "1111101111"],
    );
  });

  it("takes nothing where the pixel picked isn't of the colour, nor clear pixels", () => {
    assert.equal(
      maskShare(pickedPixels(picture, { ...pick, x: 0.25, y: 0.5 })),
      0,
    );
    const clear = drawn(2, 1, () => CLEAR);
    assert.equal(
      maskShare(
        pickedPixels(clear, { ...pick, color: "#000000", connected: false }),
      ),
      0,
    );
    // A pick beyond the picture starts at its edge.
    assert.equal(
      maskShare(pickedPixels(picture, { ...pick, x: 2, y: -1 })) > 0,
      true,
    );
  });
});

describe("the mask of a pass", () => {
  const size = { width: 10, height: 10 };

  it("starts from all that isn't clear, from what is printed, or from nothing", () => {
    const picture = drawn(10, 10, (x) =>
      x < 3 ? CLEAR : x < 6 ? PAPER : x < 8 ? STAR : SEA,
    );
    assert.equal(maskShare(passMask(picture, size, { start: "all" })), 0.7);
    assert.equal(maskShare(passMask(picture, size, { start: "printed" })), 0.2);
    // A lower threshold takes the light stars as printed too.
    assert.equal(
      maskShare(passMask(picture, size, { start: "printed", threshold: 4 })),
      0.4,
    );
    assert.equal(maskShare(passMask(picture, size, { start: "none" })), 0);
  });

  it("takes picked colours away and adds them, in order, and inverts what isn't clear", () => {
    const picture = drawn(10, 1, (x) =>
      x < 4 ? SKY : x < 6 ? FISH : x < 9 ? SEA : CLEAR,
    );
    const sky = {
      x: 0,
      y: 0.5,
      color: "#14143c",
      tolerance: 5,
      connected: true,
      keep: false,
    };
    const sea = { ...sky, x: 0.7, color: "#0a3c78" };
    assert.deepEqual(
      rows(
        passMask(
          picture,
          { width: 10, height: 1 },
          { start: "all", picks: [sky, sea] },
        ),
        10,
      ),
      ["0000110000"],
    );
    assert.deepEqual(
      rows(
        passMask(
          picture,
          { width: 10, height: 1 },
          {
            start: "none",
            picks: [{ ...sea, keep: true }],
          },
        ),
        10,
      ),
      ["0000001110"],
    );
    assert.deepEqual(
      rows(
        passMask(
          picture,
          { width: 10, height: 1 },
          {
            start: "all",
            picks: [sky],
            invert: true,
          },
        ),
        10,
      ),
      ["1111000000"],
    );
  });

  it("fills the holes below an area, such as the light middles of stars, but not those at the edge", () => {
    // A star of 3 by 3 with a light middle, and a hole open to the edge.
    const picture = drawn(10, 10, (x, y) =>
      x >= 2 && x <= 4 && y >= 2 && y <= 4
        ? x === 3 && y === 3
          ? STAR
          : FISH
        : x >= 6 && y <= 6
          ? x === 9 && y === 0
            ? PAPER
            : FISH
          : PAPER,
    );
    const filled = passMask(picture, size, { start: "printed", fillHoles: 2 });
    assert.equal(filled[3 * 10 + 3], 1);
    assert.equal(filled[9], 0);
    // A hole of more than the area stays.
    const kept = passMask(picture, size, { start: "printed", fillHoles: 0.5 });
    assert.equal(kept[3 * 10 + 3], 0);
  });

  it("takes away the specks below an area", () => {
    const picture = drawn(10, 10, (x, y) =>
      (x === 1 && y === 1) || (x >= 5 && y >= 5) ? FISH : PAPER,
    );
    const mask = passMask(picture, size, { start: "printed", specks: 2 });
    assert.equal(mask[11], 0);
    assert.equal(mask[99], 1);
  });

  it("grows and shrinks by a distance in mm, the edge of the picture outside it", () => {
    const picture = drawn(9, 9, (x, y) =>
      x >= 3 && x <= 5 && y >= 3 && y <= 5 ? FISH : PAPER,
    );
    const area = { width: 9, height: 9 };
    const grownBy = passMask(picture, area, { start: "printed", grow: 1 });
    assert.equal(maskShare(grownBy) * 81, 9 + 12);
    const shrunk = passMask(picture, area, { start: "printed", grow: -1 });
    assert.equal(maskShare(shrunk) * 81, 1);
    // All of the picture shrinks from its edge.
    const full = drawn(5, 5, () => FISH);
    assert.deepEqual(
      rows(
        passMask(full, { width: 5, height: 5 }, { start: "all", grow: -1 }),
        5,
      ),
      ["00000", "01110", "01110", "01110", "00000"],
    );
  });

  it("smooths the steps of its edge", () => {
    // A staircase that a smoothing rounds; a speck of one pixel goes.
    const picture = drawn(12, 12, (x, y) =>
      (x === 0 && y === 11) || x + y < 12 ? FISH : PAPER,
    );
    const mask = passMask(
      picture,
      { width: 12, height: 12 },
      {
        start: "printed",
        smooth: 1,
      },
    );
    assert.equal(mask[0], 1);
    assert.equal(mask[11 * 12 + 11], 0);
  });

  it("is kept for the same recipe, picture and size, those of the last sixteen", () => {
    const picture = drawn(10, 10, (x) => (x < 3 ? CLEAR : SEA));
    const recipe = { start: "all" } as const;
    const made = keptPassMask(picture, size, recipe);
    assert.deepEqual(made, passMask(picture, size, recipe));
    assert.equal(keptPassMask(picture, { ...size }, recipe), made);
    // Another size, another picture and another recipe make their own.
    const wide = { width: 20, height: 10 };
    const tall = { width: 10, height: 20 };
    const other = drawn(10, 10, () => SEA);
    let last = made;
    for (const [pixels, mm] of [
      [picture, wide],
      [picture, tall],
      [other, size],
    ] as const) {
      const next = keptPassMask(pixels, mm, recipe);
      assert.notEqual(next, last);
      last = next;
    }
    for (let at = 0; at < 15; at += 1) {
      keptPassMask(other, size, { start: "all" });
    }
    assert.equal(keptPassMask(other, size, recipe), last);
    keptPassMask(other, size, { start: "all" });
    assert.notEqual(keptPassMask(other, size, recipe), last);
  });

  it("lays the strokes of the brush last, kept or taken away", () => {
    const picture = drawn(10, 10, () => PAPER);
    const mask = passMask(picture, size, {
      start: "none",
      grow: 1,
      strokes: [
        {
          points: [
            [0.05, 0.5],
            [0.95, 0.5],
          ],
          width: 1,
          keep: true,
        },
        { points: [[0.5, 0.5]], width: 2, keep: false },
      ],
    });
    assert.deepEqual(rows(mask, 10).slice(4, 6), ["1111001111", "1111001111"]);
    assert.equal(maskShare(mask), 16 / 100);
  });
});

describe("the squared distances to a mask", () => {
  it("are exact in mm, also with pixels that aren't square", () => {
    const from = new Uint8Array(5 * 3);
    from[7] = 1;
    const far = distances(from, 5, 3, 2, 1);
    assert.equal(far[7], 0);
    assert.equal(far[5], 16);
    assert.equal(far[2], 1);
    assert.equal(far[0], 17);
  });
});

describe("the picture of a pass", () => {
  const picture = drawn(3, 1, (x) =>
    x === 0 ? [255, 0, 0, 255] : x === 1 ? [0, 0, 255, 128] : CLEAR,
  );
  const mask = Uint8Array.from([1, 1, 1]);

  it("prints the picture's colours where the mask is, as clear as it is", () => {
    const made = passPixels(
      picture,
      Uint8Array.from([1, 1, 0]),
      "color",
      false,
    );
    assert.deepEqual(
      [...made.rgba],
      [255, 0, 0, 255, 0, 0, 255, 128, 0, 0, 0, 0],
    );
  });

  it("prints white over the whole mask, the picture shown on white", () => {
    const made = passPixels(
      picture,
      Uint8Array.from([1, 1, 0]),
      "white",
      false,
    );
    assert.deepEqual(
      [...made.rgba],
      [255, 0, 0, 255, 127, 127, 255, 255, 255, 255, 255, 0],
    );
  });

  it("turns over left to right where mirrored", () => {
    const made = passPixels(picture, mask, "color", true);
    assert.deepEqual([...made.rgba.slice(8)], [255, 0, 0, 255]);
    assert.deepEqual(
      [...mirroredPixels(mirroredPixels(picture)).rgba],
      [...picture.rgba],
    );
  });
});

describe("showing a mask", () => {
  it("makes a smaller picture of at most a side, and a tint where the mask prints", () => {
    assert.deepEqual(smallerSize(4000, 2000), { width: 1024, height: 512 });
    assert.deepEqual(smallerSize(10, 20, 100), { width: 10, height: 20 });
    assert.deepEqual(smallerSize(5000, 1), { width: 1024, height: 1 });
    const tint = maskTint(Uint8Array.from([1, 0]), 2, 1, [1, 2, 3]);
    assert.deepEqual([...tint.rgba], [1, 2, 3, 140, 0, 0, 0, 0]);
    assert.equal(maskShare(new Uint8Array(0)), 0);
  });
});

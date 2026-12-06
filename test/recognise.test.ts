import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Rgba } from "../src/shared/camera/lens.ts";
import {
  guessMaterial,
  lookOfKind,
  MATERIAL_KINDS,
  MIN_CERTAINTY,
  pieceMaterial,
  presetFor,
  type Surface,
  surfaceOf,
} from "../src/shared/camera/recognise.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";

/** The red, green and blue of a hue, a chroma and a lightness, from 0 to 255. */
function rgbOf({ hue, chroma, lightness }: Surface): [number, number, number] {
  const side = (hue / 60) % 6;
  const second = chroma * (1 - Math.abs((side % 2) - 1));
  const [red, green, blue] =
    side < 1
      ? [chroma, second, 0]
      : side < 2
        ? [second, chroma, 0]
        : side < 3
          ? [0, chroma, second]
          : side < 4
            ? [0, second, chroma]
            : side < 5
              ? [second, 0, chroma]
              : [chroma, 0, second];
  const least = lightness - chroma / 2;
  return [red + least, green + least, blue + least].map((each) =>
    Math.round(each * 255),
  ) as [number, number, number];
}

/**
 * A straight photo at 4 pixels per mm of a sheet 100 × 80 mm from 10, 10 on dark cells:
 * the sheet in the colour of a look, its grey changing at random by as much as its
 * texture says on average between two spots.
 */
function sheet(look: Surface, seed = 5): Rgba {
  const [width, height] = [480, 400];
  const data = new Uint8ClampedArray(width * height * 4);
  const colour = rgbOf(look);
  let state = seed;
  const random = () => {
    state = (state * 16_807) % 2_147_483_647;
    return state / 2_147_483_647;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const inside = x >= 40 && x < 440 && y >= 40 && y < 360;
      // Two spots of a spread of ±a differ by 2a/3 on average.
      const change = inside ? (random() * 2 - 1) * 1.5 * look.texture : 0;
      for (let channel = 0; channel < 3; channel += 1) {
        data[at + channel] = inside ? (colour[channel] as number) + change : 20;
      }
      data[at + 3] = 255;
    }
  }
  return { data, width, height };
}

const PIECE = {
  loops: [
    [
      [10, 10],
      [110, 10],
      [110, 90],
      [10, 90],
    ] as const,
  ],
  box: { x: 10, y: 10, width: 100, height: 80 },
};

const near = (actual: number, expected: number, within: number) =>
  assert.ok(
    Math.abs(actual - expected) <= within,
    `${actual} is not within ${within} of ${expected}`,
  );

describe("the material that a photo suggests", () => {
  it("measures the colour and the texture of a piece inside its outline", () => {
    const look = lookOfKind("poplar");
    const surface = surfaceOf(sheet(look), 4, PIECE) as Surface;
    near(surface.hue, look.hue, 1);
    near(surface.chroma, look.chroma, 0.01);
    near(surface.lightness, look.lightness, 0.01);
    near(surface.texture, look.texture, 0.4);
  });

  it("tells each kind apart by its look, and names the preset of the thickness", () => {
    for (const kind of MATERIAL_KINDS) {
      const surface = surfaceOf(sheet(lookOfKind(kind)), 4, PIECE) as Surface;
      const guess = guessMaterial(surface, 3);
      assert.equal(guess?.kind, kind, JSON.stringify(surface));
      assert.ok(
        MATERIALS.some((each) => each.id === guess?.material),
        `${guess?.material} is no preset`,
      );
      assert.ok((guess?.certainty ?? 0) >= 0.5, `${kind}: ${guess?.certainty}`);
    }
    // Light plywood of 4 mm is poplar of 4 mm, as xTool sells it.
    assert.equal(
      pieceMaterial(sheet(lookOfKind("poplar")), 4, PIECE, 4)?.material,
      "poplar-4",
    );
  });

  it("is less sure between two looks, and suggests nothing like none", () => {
    // Halfway between birch and poplar: either, but not surely.
    const [birch, poplar] = [lookOfKind("birch"), lookOfKind("poplar")];
    const between = {
      hue: (birch.hue + poplar.hue) / 2,
      chroma: (birch.chroma + poplar.chroma) / 2,
      lightness: (birch.lightness + poplar.lightness) / 2,
      texture: (birch.texture + poplar.texture) / 2,
    };
    const guess = guessMaterial(between);
    assert.ok(guess && guess.certainty < 0.6, JSON.stringify(guess));
    // A bright green sheet is no material that Promptline knows.
    assert.equal(
      guessMaterial({ hue: 120, chroma: 0.8, lightness: 0.5, texture: 1 }),
      null,
    );
    // So far from every look that none is likely at all.
    assert.equal(
      guessMaterial({ hue: 0, chroma: 0, lightness: 0.5, texture: 1e6 }),
      null,
    );
    assert.ok(MIN_CERTAINTY > 0 && MIN_CERTAINTY < 0.5);
  });

  it("takes the preset nearest the thickness, else the first of the kind", () => {
    assert.equal(presetFor("poplar"), "poplar-3");
    assert.equal(presetFor("poplar", 5.5), "poplar-6");
    assert.equal(presetFor("birch", 6), "plywood-6");
    assert.equal(presetFor("walnut", 6), "walnut-3");
    assert.equal(presetFor("acrylic-black", 3), "acrylic-3");
    // Each kind names presets of materials.ts only.
    for (const kind of MATERIAL_KINDS) {
      for (const thickness of [undefined, 1, 3, 4, 6]) {
        const preset = presetFor(kind, thickness);
        assert.ok(
          MATERIALS.some((each) => each.id === preset),
          `${kind} names ${preset}`,
        );
      }
    }
  });

  it("reads the hue of a green or a blue sheet, leaves clear pixels out, and needs a piece of some size", () => {
    const green = surfaceOf(
      sheet({ hue: 150, chroma: 0.4, lightness: 0.5, texture: 1 }),
      4,
      PIECE,
    ) as Surface;
    near(green.hue, 150, 1);
    const blue = surfaceOf(
      sheet({ hue: 230, chroma: 0.4, lightness: 0.5, texture: 1 }),
      4,
      PIECE,
    ) as Surface;
    near(blue.hue, 230, 1);
    // Where the photo is clear at every other spot, only the spots it shows count,
    // and none has a neighbour to measure the texture by.
    const photo = sheet({ hue: 0, chroma: 0, lightness: 0.5, texture: 0 });
    for (let y = 0; y < photo.height; y += 1) {
      for (let x = 0; x < photo.width; x += 1) {
        if (x % 4 !== 2 || y % 4 !== 2 || x % 8 === 2) {
          photo.data[(y * photo.width + x) * 4 + 3] = 0;
        }
      }
    }
    const sparse = surfaceOf(photo, 4, PIECE) as Surface;
    assert.deepEqual(sparse, {
      hue: 0,
      chroma: 0,
      lightness: 0.502,
      texture: 0,
    });
    // A piece of a few mm, or one beyond the photo, is no sheet to guess.
    assert.equal(
      pieceMaterial(sheet(lookOfKind("mdf")), 4, {
        loops: [
          [
            [20, 20],
            [24, 20],
            [24, 24],
            [20, 24],
          ],
        ],
        box: { x: 20, y: 20, width: 4, height: 4 },
      }),
      null,
    );
    assert.equal(
      surfaceOf(sheet(lookOfKind("mdf")), 4, {
        loops: [
          [
            [200, 200],
            [300, 200],
            [300, 300],
            [200, 300],
          ],
        ],
        box: { x: 200, y: 200, width: 100, height: 100 },
      }),
      null,
    );
  });
});

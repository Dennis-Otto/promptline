import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Rgba } from "../src/shared/camera/lens.ts";
import {
  guessMaterial,
  lookOfKind,
  pieceMaterial,
  presetFor,
  type Surface,
  surfaceOf,
} from "../src/shared/camera/recognise.ts";
import {
  bedRegion,
  FILE_SCALE,
  fileRegion,
  sampleOf,
  THUMBNAIL_SIZE,
  thumbnailOf,
} from "../src/shared/camera/samples.ts";
import {
  MATERIALS,
  type Material,
  type Sample,
} from "../src/shared/document/materials.ts";

/** A photo of one colour, its grey changing a little from pixel to pixel. */
function plainPhoto(
  width: number,
  height: number,
  [red, green, blue]: readonly [number, number, number],
  wobble = 6,
): Rgba {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    const change = ((at * 7919) % 13) - 6;
    const amount = (change * wobble) / 6;
    data[at * 4] = red + amount;
    data[at * 4 + 1] = green + amount;
    data[at * 4 + 2] = blue + amount;
    data[at * 4 + 3] = 255;
  }
  return { data, width, height };
}

const PHOTO = { x: 10, y: 20, width: 100, height: 50 };

describe("the region of an example photo", () => {
  it("takes the box marked on the artboard as far as the photo reaches", () => {
    assert.deepEqual(
      bedRegion(PHOTO, undefined, { x: 20, y: 30, width: 10, height: 5 })?.box,
      { x: 10, y: 10, width: 10, height: 5 },
    );
    const clipped = bedRegion(PHOTO, undefined, {
      x: 0,
      y: 60,
      width: 30,
      height: 30,
    });
    assert.deepEqual(clipped, {
      loops: [
        [
          [0, 40],
          [20, 40],
          [20, 50],
          [0, 50],
        ],
      ],
      box: { x: 0, y: 40, width: 20, height: 10 },
    });
    assert.equal(
      bedRegion(PHOTO, undefined, { x: 200, y: 30, width: 10, height: 5 }),
      null,
    );
    assert.equal(
      bedRegion(PHOTO, undefined, { x: 20, y: 0, width: 10, height: 20 }),
      null,
    );
  });

  it("takes the zone of the material where nothing is marked, else the whole photo", () => {
    const zone = [
      [
        [0, 30],
        [60, 30],
        [60, 90],
        [0, 90],
      ] as [number, number][],
    ];
    assert.deepEqual(bedRegion(PHOTO, zone, null), {
      loops: [
        [
          [-10, 10],
          [50, 10],
          [50, 70],
          [-10, 70],
        ],
      ],
      box: { x: 0, y: 10, width: 50, height: 40 },
    });
    assert.equal(
      bedRegion(PHOTO, [
        [
          [300, 300],
          [310, 300],
          [310, 310],
        ],
      ]),
      null,
    );
    for (const none of [undefined, []]) {
      assert.deepEqual(bedRegion(PHOTO, none)?.box, {
        x: 0,
        y: 0,
        width: 100,
        height: 50,
      });
    }
  });

  it("takes the middle of a picture file", () => {
    assert.equal(FILE_SCALE, 1);
    assert.deepEqual(fileRegion({ width: 200, height: 100 }).box, {
      x: 20,
      y: 10,
      width: 160,
      height: 80,
    });
  });
});

describe("the small picture of an example photo", () => {
  it("is at most so large, each pixel the mean of those it covers", () => {
    const photo = plainPhoto(400, 200, [200, 100, 50], 0);
    const small = thumbnailOf(photo, 2, {
      x: 0,
      y: 0,
      width: 200,
      height: 100,
    });
    assert.equal(small.width, THUMBNAIL_SIZE);
    assert.equal(small.height, THUMBNAIL_SIZE / 2);
    assert.deepEqual([...small.data.slice(0, 4)], [200, 100, 50, 255]);
    // A box beyond the photo's edges takes what the photo has.
    const edge = thumbnailOf(photo, 1, {
      x: -10,
      y: -10,
      width: 30,
      height: 20,
    });
    assert.deepEqual([edge.width, edge.height], [20, 10]);
    // Even a box of no pixels gives a picture of one.
    const none = thumbnailOf(photo, 1, { x: 500, y: 500, width: 5, height: 5 });
    assert.deepEqual([none.width, none.height], [1, 1]);
    assert.deepEqual([...none.data], [0, 0, 0, 255]);
  });
});

describe("an example photo", () => {
  it("keeps how the material looks and a small picture of it", () => {
    const photo = plainPhoto(200, 120, [220, 190, 140]);
    const region = bedRegion({ x: 0, y: 0, width: 100, height: 60 });
    const pictures: Rgba[] = [];
    const made = sampleOf(
      photo,
      2,
      region as NonNullable<typeof region>,
      { id: "sample-1", source: "bed", taken: "2026-12-08T10:00:00.000Z" },
      (picture) => {
        pictures.push(picture);
        return "data:image/jpeg;base64,AAAA";
      },
    ) as Sample;
    assert.equal(made.id, "sample-1");
    assert.equal(made.source, "bed");
    assert.equal(made.thumbnail, "data:image/jpeg;base64,AAAA");
    assert.equal(made.taken, "2026-12-08T10:00:00.000Z");
    assert.deepEqual(made.surface, surfaceOf(photo, 2, region as never));
    assert.equal(pictures[0]?.width, THUMBNAIL_SIZE);
  });

  it("is none where too little of the material shows", () => {
    const photo = plainPhoto(200, 120, [220, 190, 140]);
    const tiny = bedRegion({ x: 0, y: 0, width: 100, height: 60 }, undefined, {
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    });
    assert.equal(
      sampleOf(
        photo,
        2,
        tiny as never,
        { id: "s", source: "bed", taken: "" },
        () => {
          throw new Error("No picture is made of nothing.");
        },
      ),
      null,
    );
  });
});

describe("the recognition with the user's example photos", () => {
  const felt: Surface = { hue: 130, chroma: 0.35, lightness: 0.45, texture: 6 };
  const sample = (
    surface: Surface,
    source: "bed" | "file" = "bed",
    id = "sample-1",
  ): Sample => ({
    id,
    surface,
    source,
    thumbnail: "data:image/jpeg;base64,AAAA",
    taken: "2026-12-08T10:00:00.000Z",
  });
  const own = (id: string, samples: Sample[]): Material => ({
    id,
    name: { en: `Sample ${id}`, de: `Muster ${id}` },
    thickness: 3,
    laser: {},
    samples,
  });

  it("names the user's material whose example photo looks like it", () => {
    const library = [...MATERIALS, own("own-felt", [sample(felt)])];
    assert.equal(guessMaterial(felt, 3), null);
    const guess = guessMaterial(felt, 3, library);
    assert.deepEqual(guess, {
      kind: "sample",
      material: "own-felt",
      name: { en: "Sample own-felt", de: "Muster own-felt" },
      certainty: 1,
      surface: felt,
    });
  });

  it("lets an example photo win over a material of Promptline's that looks alike", () => {
    // The user's oiled poplar, a little darker than the poplar of xTool.
    const poplar = lookOfKind("poplar");
    const oiled = { ...poplar, lightness: poplar.lightness - 0.03 };
    const library = [...MATERIALS, own("own-oiled", [sample(oiled)])];
    assert.equal(guessMaterial(oiled, 3)?.kind, "poplar");
    const guess = guessMaterial(oiled, 3, library);
    assert.equal(guess?.material, "own-oiled");
    assert.equal(guess?.kind, "sample");
    assert.ok((guess?.certainty ?? 0) > 0.3, JSON.stringify(guess));
    // The poplar of xTool still is poplar.
    assert.equal(guessMaterial(poplar, 3, library)?.material, "poplar-3");
  });

  it("leaves the texture of a picture file out, whose scale is not known", () => {
    const smooth = { ...felt, texture: 0 };
    const rough = { ...felt, texture: 40 };
    assert.equal(
      guessMaterial(rough, 3, [own("own-felt", [sample(smooth, "file")])])
        ?.material,
      "own-felt",
    );
    assert.equal(
      guessMaterial(rough, 3, [own("own-felt", [sample(smooth, "bed")])]),
      null,
    );
  });

  it("counts each material once, by its nearest example photo", () => {
    const library = [
      own("own-felt", [
        sample(felt),
        sample({ ...felt, lightness: 0.5 }, "bed", "sample-2"),
      ]),
      own("own-moss", [sample({ ...felt, hue: 100 })]),
    ];
    const guess = guessMaterial(felt, 3, library);
    assert.equal(guess?.material, "own-felt");
    assert.ok((guess?.certainty ?? 0) > 0.5, JSON.stringify(guess));
  });

  it("suggests only materials that the library has", () => {
    assert.equal(presetFor("slate", 5, []), null);
    assert.equal(guessMaterial(lookOfKind("slate"), 5, []), null);
    const withoutPoplar = MATERIALS.filter(
      (each) => !each.id.startsWith("poplar"),
    );
    assert.notEqual(
      guessMaterial(lookOfKind("poplar"), 3, withoutPoplar)?.kind,
      "poplar",
    );
    // A piece on a photo the same.
    const photo = plainPhoto(120, 120, [60, 140, 80]);
    const piece = bedRegion({ x: 0, y: 0, width: 60, height: 60 });
    const surface = surfaceOf(photo, 2, piece as never) as Surface;
    assert.equal(
      pieceMaterial(photo, 2, piece as never, 3, [
        own("own-green", [sample(surface)]),
      ])?.material,
      "own-green",
    );
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calmLimit,
  edgeDistance,
  gapsOf,
  grownFrom,
  inBox,
  inHull,
  inShade,
  isFrame,
  MATERIAL_SCALE,
  materialOf,
  type Piece,
  zoneOf,
} from "../src/shared/camera/material.ts";
import { inZone } from "../src/shared/document/bed.ts";
import { hullOf } from "../src/shared/document/region.ts";
import {
  bedPhoto,
  CLAMP,
  disc,
  FRAME,
  fallingOff,
  hexagon,
  inShadow,
  PHOTO_SCALE,
  POPLAR,
  rectangle,
  SLATE,
} from "./bed-photos.ts";

/** The box of a piece in whole mm, to compare with what was laid on the bed. */
const boxOf = (piece: Piece) =>
  [piece.box.x, piece.box.y, piece.box.width, piece.box.height].map((value) =>
    Math.round(value),
  );

/** Whether a box found lies within a few mm of the one expected. */
function near(
  found: readonly number[],
  expected: readonly number[],
  slack = 2,
): boolean {
  return found.every(
    (value, at) => Math.abs(value - (expected[at] as number)) <= slack,
  );
}

/** The pieces found, by their left edge, which is the order the tests lay them in. */
const byLeft = (pieces: readonly Piece[]) =>
  [...pieces].sort((one, two) => one.box.x - two.box.x).map(boxOf);

/** A board of poplar, held by white clamps at two edges and a white magnet on it. */
const CLAMPED = [
  { shape: rectangle(60, 50, 250, 160), colour: POPLAR },
  { shape: rectangle(120, 40, 20, 30), colour: CLAMP },
  { shape: rectangle(300, 120, 30, 20), colour: CLAMP },
  { shape: disc(200, 130, 9), colour: CLAMP },
];

describe("several pieces on a photo of the bed", () => {
  it("finds both of two coasters of coarse slate, each with its outline", () => {
    // The camera found only one of two slate coasters: its grey spreads nearly as
    // much as an even sheet may, and the second spreads a little more.
    for (const [texture, mottle] of [
      [0, 0],
      [12, 10],
      [16, 14],
    ] as const) {
      const found = materialOf(
        bedPhoto(300, 200, [
          { shape: hexagon(80, 100, 52), colour: SLATE, texture, mottle },
          {
            shape: hexagon(210, 100, 52),
            colour: SLATE,
            texture: texture * 1.3,
            mottle: mottle * 1.3,
          },
        ]),
        PHOTO_SCALE,
      );
      assert.equal(found.pieces.length, 2, `texture ${texture}`);
      const [left, right] = byLeft(found.pieces);
      // A hexagon of a radius of 52 mm is 104 mm across its corners and 90 mm high,
      // 7025 mm²: found out to its edges, but for a millimetre or two of its sharp
      // corners, where the camera found it 4 mm smaller on every side.
      assert.ok(near(left as number[], [29, 55, 102, 90]), `${left}`);
      assert.ok(near(right as number[], [159, 55, 102, 90]), `${right}`);
      for (const piece of found.pieces) {
        assert.equal(piece.loops.length, 1);
        assert.ok(piece.area > 6950 && piece.area < 7100, `${piece.area}`);
      }
      assert.deepEqual(found.holders, []);
    }
  });

  it("finds a dark piece out to its edges, at the border of the photo and round its hole", () => {
    // The camera found slate 2.5 mm smaller on every side than it is, and more at its
    // corners, which a path of its outline would cut off.
    const found = materialOf(
      bedPhoto(240, 150, [
        { shape: rectangle(0, 0, 60, 60), colour: SLATE, texture: 8 },
        {
          shape: (x, y) =>
            rectangle(120, 40, 80, 80)(x, y) &&
            !rectangle(150, 70, 20, 20)(x, y),
          colour: SLATE,
          texture: 8,
        },
      ]),
      PHOTO_SCALE,
    );
    const [corner, framed] = byLeft(found.pieces);
    assert.ok(near(corner as number[], [0, 0, 60, 60], 0.5), `${corner}`);
    assert.ok(near(framed as number[], [120, 40, 80, 80], 0.5), `${framed}`);
    const ring = found.pieces.find(({ box }) => box.x > 100) as Piece;
    assert.equal(ring.loops.length, 2);
    assert.ok(Math.abs(ring.area - (6400 - 400)) < 40, `${ring.area}`);
    // Without a honeycomb around it, nothing tells its edge apart: it stays as found.
    const alone = materialOf(
      bedPhoto(100, 80, [
        { shape: rectangle(0, 0, 100, 80), colour: SLATE, texture: 2 },
      ]),
      PHOTO_SCALE,
    );
    assert.deepEqual(byLeft(alone.pieces), [[0, 0, 100, 80]]);
  });

  it("finds two coasters that touch as two", () => {
    const found = materialOf(
      bedPhoto(300, 200, [
        { shape: disc(100, 100, 45), colour: POPLAR },
        { shape: disc(190, 100, 45), colour: POPLAR },
      ]),
      PHOTO_SCALE,
    );
    const [left, right] = byLeft(found.pieces);
    assert.equal(found.pieces.length, 2);
    assert.ok(near(left as number[], [55, 55, 90, 90]), `${left}`);
    assert.ok(near(right as number[], [145, 55, 90, 90]), `${right}`);
  });

  it("never takes the frame of the bed or an edge of the honeycomb for a piece", () => {
    // The camera took bands of the frame along the border of the photo for material.
    const found = materialOf(
      bedPhoto(400, 250, [
        { shape: rectangle(0, 0, 400, 16), colour: FRAME },
        { shape: rectangle(0, 0, 16, 250), colour: FRAME },
        // A thin edge of the honeycomb across the middle, and a bit of the frame in a
        // corner.
        { shape: rectangle(60, 220, 240, 8), colour: FRAME },
        { shape: rectangle(340, 236, 60, 14), colour: FRAME },
        { shape: rectangle(80, 60, 200, 120), colour: POPLAR },
      ]),
      PHOTO_SCALE,
    );
    assert.deepEqual(byLeft(found.pieces), [[80, 60, 200, 120]]);
    assert.deepEqual(found.holders, []);
    // The frame is no material in the mask either.
    const { cells, width } = found.mask;
    const at = (x: number, y: number) =>
      cells[
        Math.floor(y * MATERIAL_SCALE) * width + Math.floor(x * MATERIAL_SCALE)
      ];
    assert.equal(at(200, 8), 0);
    assert.equal(at(8, 120), 0);
    assert.equal(at(180, 224), 0);
    assert.equal(at(180, 120), 1);
  });

  it("never takes the honeycomb in shadow for a piece, and keeps black acrylic and slate", () => {
    // The camera took the honeycomb far from its fill light, where the photo loses
    // most of the light of its walls, for dark pieces of material.
    const found = materialOf(
      inShadow(
        bedPhoto(240, 140, [
          { shape: rectangle(20, 30, 80, 70), colour: POPLAR },
          // Black acrylic, and black slate with its grain, in the light.
          { shape: rectangle(110, 15, 45, 50), colour: [30, 30, 32] },
          {
            shape: rectangle(110, 75, 45, 50),
            colour: [36, 36, 38],
            texture: 12,
            mottle: 8,
          },
        ]),
        170,
        20,
        0.08,
        16,
      ),
      PHOTO_SCALE,
    );
    const [poplar, acrylic, slate] = byLeft(found.pieces).sort(
      (one, two) =>
        (one[0] as number) - (two[0] as number) ||
        (one[1] as number) - (two[1] as number),
    );
    assert.equal(found.pieces.length, 3);
    assert.ok(near(poplar as number[], [20, 30, 80, 70]), `${poplar}`);
    assert.ok(near(acrylic as number[], [110, 15, 45, 50]), `${acrylic}`);
    assert.ok(near(slate as number[], [110, 75, 45, 50], 3), `${slate}`);
    const { cells, width } = found.mask;
    assert.equal(
      cells[Math.floor(70 * MATERIAL_SCALE) * width + 215 * MATERIAL_SCALE],
      0,
    );
  });

  it("keeps the frame as material on a scan, which shows none", () => {
    const found = materialOf(
      bedPhoto(300, 200, [
        { shape: rectangle(0, 0, 300, 16), colour: FRAME },
        { shape: rectangle(60, 50, 200, 120), colour: POPLAR },
        { shape: rectangle(120, 40, 20, 30), colour: CLAMP },
      ]),
      PHOTO_SCALE,
      undefined,
      { bed: false },
    );
    assert.ok(
      found.pieces.some((piece) => near(boxOf(piece), [0, 0, 300, 16])),
    );
    assert.deepEqual(found.holders, []);
  });
});

describe("the grain of the material", () => {
  it("takes the specks of cork and coarse wood for the material's own, and keeps its burns", () => {
    // A board of cork: each speck of its grain was a hole of its own, 393 of them,
    // and the zone around them as many; a few more, and the bed refused the photo.
    const cork = materialOf(
      bedPhoto(300, 220, [
        {
          shape: rectangle(40, 30, 200, 150),
          colour: [170, 130, 90],
          texture: 30,
          mottle: 20,
        },
      ]),
      PHOTO_SCALE,
    );
    assert.equal(cork.pieces.length, 1);
    assert.ok((cork.pieces[0]?.loops.length ?? 0) <= 3);
    assert.ok(zoneOf(cork.mask).length <= 3);
    // A burn of 6 mm stays a hole of the board; a speck of 1 mm is the board's.
    const loopsWith = (radius: number) =>
      materialOf(
        bedPhoto(300, 220, [
          { shape: rectangle(40, 30, 200, 150), colour: POPLAR },
          { shape: disc(120, 100, radius), colour: [40, 30, 20] },
        ]),
        PHOTO_SCALE,
      ).pieces[0]?.loops.length;
    assert.equal(loopsWith(3), 2);
    assert.equal(loopsWith(0.5), 1);
  });
});

describe("the light on the material", () => {
  it("keeps a large sheet whole where the light falls off across it, but for its burns", () => {
    // Burnt at its light end and at its dark one, where the wood is as dark as a burn at
    // the light end: a third of the light is left there.
    const photo = bedPhoto(320, 120, [
      { shape: rectangle(10, 10, 300, 100), colour: POPLAR },
      { shape: disc(50, 60, 10), colour: [60, 48, 36] },
      { shape: disc(270, 60, 10), colour: [60, 48, 36] },
    ]);
    for (const least of [1, 0.6, 0.3]) {
      const { pieces, mask } = materialOf(
        fallingOff(photo, least),
        PHOTO_SCALE,
      );
      assert.deepEqual(pieces.map(boxOf), [[10, 10, 300, 100]], `${least}`);
      const [sheet] = pieces as [Piece];
      assert.equal(sheet.loops.length, 3, `${least}`);
      assert.ok(Math.abs(sheet.area - 29_372) < 150, `${sheet.area}`);
      // One zone with the two burns out of it.
      const zone = zoneOf(mask);
      assert.equal(zone.length, 3, `${least}`);
      assert.ok(inZone(zone, [300, 100]));
      assert.ok(!inZone(zone, [270, 60]) && !inZone(zone, [50, 60]));
    }
  });

  it("finds a blank as large as a coin out to its edges, and nothing smaller", () => {
    const found = (side: number) =>
      materialOf(
        bedPhoto(80, 80, [
          { shape: rectangle(25, 25, side, side), colour: POPLAR },
        ]),
        PHOTO_SCALE,
      ).pieces.map(boxOf);
    assert.deepEqual(found(25), [[25, 25, 25, 25]]);
    assert.deepEqual(found(22), [[25, 25, 22, 22]]);
    assert.deepEqual(found(18), []);
  });
});

describe("print and knots on the material", () => {
  it("are the material's own, while a hole, a burn, a holder and what a scan clears are not", () => {
    // A board of poplar with a knot, a red and a blue print, a black burn, a hole that
    // shows the honeycomb, and a light green magnet on it.
    const board = rectangle(40, 30, 200, 150);
    const hole = disc(170, 140, 8);
    const photo = bedPhoto(300, 220, [
      { shape: (x, y) => board(x, y) && !hole(x, y), colour: POPLAR },
      { shape: disc(80, 70, 6), colour: [125, 80, 45] },
      { shape: rectangle(120, 60, 30, 10), colour: [200, 40, 40] },
      { shape: disc(170, 70, 5), colour: [40, 60, 190] },
      { shape: disc(80, 140, 6), colour: [40, 32, 24] },
      { shape: disc(120, 140, 9), colour: [235, 250, 190] },
      { shape: disc(210, 100, 5), colour: [200, 40, 40] },
    ]);
    // Where a scan clears the bare mat: the last red disc, which the photo doesn't show.
    for (let at = 0; at < photo.data.length; at += 4) {
      const pixel = at / 4;
      const [x, y] = [
        ((pixel % photo.width) + 0.5) / PHOTO_SCALE,
        (Math.floor(pixel / photo.width) + 0.5) / PHOTO_SCALE,
      ];
      if (disc(210, 100, 5)(x, y)) {
        photo.data[at + 3] = 0;
      }
    }
    const found = materialOf(photo, PHOTO_SCALE);
    assert.deepEqual(byLeft(found.pieces), [[40, 30, 200, 150]]);
    assert.equal(found.holders.length, 1);
    // Its outline, the burn, the hole, the magnet and what the scan cleared.
    assert.equal(found.pieces[0]?.loops.length, 5);
    const zone = zoneOf(found.mask);
    for (const [point, inside] of [
      [[80, 70], true],
      [[135, 65], true],
      [[170, 70], true],
      [[80, 140], false],
      [[170, 140], false],
      [[120, 140], false],
      [[210, 100], false],
      [[60, 50], true],
    ] as const) {
      assert.equal(inZone(zone, point), inside, `${point}`);
    }
  });
});

describe("print at the edge of the material", () => {
  it("is the material's, while a clamp over the edge and a light magnet at it hold it", () => {
    // A board with black print over its left edge, a larger black block over its
    // bottom edge, red print over its top edge, a dark clamp over its right edge and a
    // white magnet at the bottom.
    const found = materialOf(
      bedPhoto(300, 220, [
        { shape: rectangle(40, 30, 200, 150), colour: POPLAR },
        { shape: rectangle(40, 80, 15, 20), colour: [25, 22, 20] },
        { shape: rectangle(150, 155, 30, 25), colour: [25, 22, 20] },
        { shape: rectangle(120, 30, 30, 10), colour: [200, 40, 40] },
        { shape: rectangle(225, 100, 25, 15), colour: [30, 30, 30] },
        { shape: rectangle(80, 166, 14, 14), colour: CLAMP },
      ]),
      PHOTO_SCALE,
    );
    assert.deepEqual(byLeft(found.pieces), [[40, 30, 200, 150]]);
    const holders = byLeft(found.holders);
    assert.equal(holders.length, 2, JSON.stringify(holders));
    assert.ok(near(holders[0] as number[], [80, 166, 14, 14]), `${holders[0]}`);
    assert.ok(
      near(holders[1] as number[], [225, 100, 25, 15]),
      `${holders[1]}`,
    );
    // The print is in the zone as the board's own, beside the black block too.
    const zone = zoneOf(found.mask);
    for (const [point, inside] of [
      [[47, 90], true],
      [[135, 35], true],
      [[165, 170], true],
      [[237, 107], false],
      [[87, 173], false],
    ] as const) {
      assert.equal(inZone(zone, point), inside, `${point}`);
    }
  });

  it("is print where told that a lighter patch is, on the material and at its edge", () => {
    // White print on the board and at its top edge, each the shape of a
    // magnet; told, they are the board's.
    const photo = bedPhoto(300, 220, [
      { shape: rectangle(40, 30, 200, 150), colour: POPLAR },
      { shape: rectangle(70, 60, 20, 20), colour: [246, 246, 243] },
      { shape: rectangle(150, 30, 14, 12), colour: [246, 246, 243] },
    ]);
    assert.equal(materialOf(photo, PHOTO_SCALE).holders.length, 2);
    const told = materialOf(photo, PHOTO_SCALE, undefined, { light: true });
    assert.deepEqual(told.holders, []);
    assert.deepEqual(byLeft(told.pieces), [[40, 30, 200, 150]]);
    assert.equal(told.pieces[0]?.loops.length, 1);
  });
});

describe("what holds the material down", () => {
  it("finds the white clamps at the edges of a board and a magnet on it, each with its outline", () => {
    const found = materialOf(bedPhoto(400, 250, CLAMPED), PHOTO_SCALE);
    assert.deepEqual(byLeft(found.pieces), [[60, 50, 250, 160]]);
    const holders = byLeft(found.holders);
    assert.equal(holders.length, 3);
    assert.ok(near(holders[0] as number[], [120, 40, 20, 30]), `${holders[0]}`);
    assert.ok(
      near(holders[1] as number[], [191, 121, 18, 18]),
      `${holders[1]}`,
    );
    assert.ok(
      near(holders[2] as number[], [300, 120, 30, 20]),
      `${holders[2]}`,
    );
    for (const holder of found.holders) {
      // Each is one solid outline, of all that it covers.
      assert.equal(holder.loops.length, 1);
      assert.ok(holder.grey > 200);
    }
    // The board's outline goes around the clamps: they are no material.
    const board = found.pieces[0] as Piece;
    assert.ok(board.area < 250 * 160 - 600, `${board.area}`);
  });

  it("takes a row of light patches along a side of the bed for its frame, and keeps the clamps there", () => {
    // A board near the lower edge, held by clamps at its corners; below it, the rail of
    // the bed in the light, cut into bits as large as a clamp. Then the same at a side.
    const corners = [
      [30, 17],
      [258, 16],
      [30, 150],
      [260, 155],
    ].map(([x, y]) => ({
      shape: rectangle(x as number, y as number, 20, 24),
      colour: CLAMP,
    }));
    const bits = Array.from({ length: 9 }, (_, at) => at);
    const lying = (
      board: ReturnType<typeof rectangle>,
      row: readonly ReturnType<typeof rectangle>[],
      width: number,
      height: number,
      clamps = corners,
    ) =>
      materialOf(
        bedPhoto(width, height, [
          { shape: board, colour: POPLAR },
          ...row.map((shape) => ({ shape, colour: CLAMP })),
          ...clamps,
        ]),
        PHOTO_SCALE,
      ).holders.map(boxOf);
    const below = (count: number, from = 40) =>
      bits.slice(0, count).map((at) => rectangle(from + at * 13, 193, 10, 13));
    const board = rectangle(33, 0, 240, 190);
    assert.equal(lying(board, [], 320, 206).length, 4);
    assert.equal(lying(board, below(9), 320, 206).length, 4);
    // Three beside each other may be clamps, and so may four that lie far apart.
    assert.equal(lying(board, below(3), 320, 206).length, 7);
    assert.equal(
      lying(
        board,
        bits.slice(0, 4).map((at) => rectangle(40 + at * 50, 193, 10, 13)),
        320,
        206,
      ).length,
      8,
    );
    // Beside each other, but no longer than they are deep, they are no rail.
    assert.equal(
      lying(
        rectangle(33, 0, 240, 182),
        bits.slice(0, 4).map((at) => rectangle(100 + at * 18, 178, 13, 28)),
        320,
        206,
        [],
      ).length,
      4,
    );
    // The same at each of the other sides.
    for (const row of [
      bits.map((at) => rectangle(1, 20 + at * 13, 13, 10)),
      bits.map((at) => rectangle(204, 20 + at * 13, 16, 10)),
    ]) {
      assert.deepEqual(
        lying(
          rectangle(18, 10, 184, 150),
          row.map((shape) => (x: number, y: number) => shape(x, y)),
          220,
          170,
          [],
        ),
        [],
      );
    }
    assert.deepEqual(
      lying(
        rectangle(20, 16, 200, 120),
        bits.map((at) => rectangle(40 + at * 13, 0, 10, 13)),
        260,
        170,
        [],
      ),
      [],
    );
  });

  it("finds a dark weight at the edge of a board, and takes a dark mark on it for a burn", () => {
    const found = materialOf(
      bedPhoto(300, 200, [
        { shape: rectangle(40, 40, 200, 120), colour: POPLAR },
        { shape: rectangle(225, 80, 30, 30), colour: [70, 70, 72] },
        { shape: rectangle(100, 80, 30, 30), colour: [60, 48, 36] },
      ]),
      PHOTO_SCALE,
    );
    assert.deepEqual(byLeft(found.pieces), [[40, 40, 200, 120]]);
    const [weight] = byLeft(found.holders);
    assert.equal(found.holders.length, 1);
    assert.ok(near(weight as number[], [225, 80, 30, 30]), `${weight}`);
    // The burn is a hole of the board, and the weight a notch in its edge.
    const board = found.pieces[0] as Piece;
    assert.equal(board.loops.length, 2);
    assert.ok(board.area < 200 * 120 - 900 - 400, `${board.area}`);
  });

  it("tells them from the print of a board printed all over, such as the parts of a model plane", () => {
    // A board of poplar that the O1 printed: a blue part over its top left corner, a
    // lighter blue bit at its left edge beside it, a light grey stripe on it and a
    // light grey angle in its bottom right corner. White clamps over its top and its
    // right edge, a dark clamp over its left edge, a dark weight over its bottom edge,
    // and a white magnet on it.
    const either =
      (...shapes: ((x: number, y: number) => boolean)[]) =>
      (x: number, y: number) =>
        shapes.some((shape) => shape(x, y));
    const found = materialOf(
      bedPhoto(360, 240, [
        { shape: rectangle(40, 30, 260, 170), colour: POPLAR },
        { shape: rectangle(40, 30, 60, 80), colour: [40, 60, 140] },
        { shape: rectangle(40, 114, 16, 16), colour: [70, 100, 170] },
        { shape: rectangle(150, 60, 6, 100), colour: [226, 226, 230] },
        {
          shape: either(rectangle(250, 192, 50, 8), rectangle(292, 150, 8, 50)),
          colour: [226, 226, 230],
        },
        { shape: rectangle(180, 20, 20, 25), colour: CLAMP },
        { shape: rectangle(290, 90, 25, 20), colour: CLAMP },
        { shape: disc(220, 140, 8), colour: CLAMP },
        { shape: rectangle(120, 190, 30, 25), colour: [70, 70, 72] },
        { shape: rectangle(30, 150, 20, 15), colour: [60, 62, 66] },
      ]),
      PHOTO_SCALE,
    );
    const holders = byLeft(found.holders);
    assert.equal(holders.length, 5, JSON.stringify(holders));
    for (const [at, expected] of [
      [30, 150, 20, 15],
      [120, 190, 30, 25],
      [180, 20, 20, 25],
      [212, 132, 16, 16],
      [290, 90, 25, 20],
    ].entries()) {
      assert.ok(near(holders[at] as number[], expected), `${holders[at]}`);
    }
    // The print is the board's: parts go on it.
    const zone = zoneOf(found.mask);
    for (const point of [
      [153, 110],
      [50, 122],
      [270, 196],
    ] as const) {
      assert.ok(inZone(zone, point), `${point}`);
    }
  });

  it("finds the clamp and the magnet on black acrylic, as dark as the honeycomb in shade", () => {
    const found = materialOf(
      bedPhoto(300, 220, [
        { shape: rectangle(40, 50, 200, 150), colour: [22, 22, 24] },
        { shape: rectangle(120, 40, 20, 30), colour: CLAMP },
        { shape: rectangle(180, 100, 14, 14), colour: CLAMP },
      ]),
      PHOTO_SCALE,
    );
    assert.deepEqual(byLeft(found.pieces), [[40, 50, 200, 150]]);
    const holders = byLeft(found.holders);
    assert.equal(holders.length, 2, JSON.stringify(holders));
    assert.ok(near(holders[0] as number[], [120, 40, 20, 30]), `${holders[0]}`);
    assert.ok(
      near(holders[1] as number[], [180, 100, 14, 14]),
      `${holders[1]}`,
    );
  });

  it("lets a piece of other colour be, that is too large to hold one, or lies far off", () => {
    const found = materialOf(
      bedPhoto(400, 250, [
        { shape: rectangle(40, 40, 120, 120), colour: POPLAR },
        // Of slate, beside it: larger than a third of it.
        { shape: rectangle(162, 40, 80, 80), colour: SLATE },
        // An offcut of poplar beside it, of its colour.
        { shape: rectangle(40, 163, 20, 15), colour: POPLAR },
        // Two small pieces side by side, neither a third of the other.
        { shape: rectangle(40, 190, 40, 40), colour: POPLAR },
        { shape: rectangle(83, 190, 40, 40), colour: SLATE },
        // A small white clamp far from all, and a black rubber foot.
        { shape: rectangle(320, 180, 15, 20), colour: CLAMP },
        { shape: rectangle(300, 60, 12, 12), colour: [4, 4, 4] },
      ]),
      PHOTO_SCALE,
    );
    assert.equal(found.pieces.length, 4);
    assert.deepEqual(found.holders, []);
  });
});

describe("the measures of the recognition", () => {
  it("counts more spread as calm where the honeycomb is busier, up to a limit", () => {
    const allowed = new Uint8Array(100).fill(1);
    assert.equal(calmLimit(new Float32Array(100), allowed), 9);
    assert.equal(calmLimit(new Float32Array(100).fill(48), allowed), 12);
    assert.equal(calmLimit(new Float32Array(100).fill(400), allowed), 20);
    // Only what may be material counts.
    const some = Uint8Array.from({ length: 100 }, (_, at) => (at < 10 ? 1 : 0));
    const spread = Float32Array.from({ length: 100 }, (_, at) =>
      at < 10 ? 60 : 0,
    );
    assert.equal(calmLimit(spread, some), 15);
  });

  it("grows each piece from its own seeds, so that two at a neck stay two", () => {
    // Two squares of 5 pixels joined by a neck of one pixel, a seed in each, and a
    // pixel that no seed reaches.
    const width = 13;
    const rows = [
      "1111100000001",
      "1111100000000",
      "1111111111111",
      "1111100001111",
      "1111100001111",
    ];
    const cells = Uint8Array.from(rows.join(""), (on) => (on === "1" ? 1 : 0));
    const seeds = new Uint8Array(cells.length);
    seeds[2 * width + 1] = 1;
    seeds[2 * width + 11] = 1;
    const pieces = grownFrom({ cells, width, height: rows.length }, seeds);
    assert.equal(pieces.length, 2);
    const [left, right] = pieces as [number[], number[]];
    assert.ok(left.includes(0) && !left.includes(2 * width + 12));
    assert.ok(right.includes(4 * width + 12));
    assert.ok(!left.includes(12) && !right.includes(12));
    assert.equal(
      left.length + right.length,
      cells.reduce((sum, on) => sum + on, 0) - 1,
    );
  });

  it("counts the border of a mask as its edge", () => {
    const inside = edgeDistance({
      cells: new Uint8Array(25).fill(1),
      width: 5,
      height: 5,
    });
    assert.equal(inside[0], 1);
    assert.equal(inside[12], 3);
  });

  it("tells the frame by its shape and where it lies", () => {
    const [width, height] = [200, 200];
    const border = edgeDistance({
      cells: new Uint8Array(width * height).fill(1),
      width,
      height,
    });
    const block = (left: number, top: number, across: number, down: number) =>
      Array.from({ length: across * down }, (_, at) => {
        return (top + Math.floor(at / across)) * width + left + (at % across);
      });
    // At 2 pixels per mm: a band of 10 by 90 mm along the border.
    assert.equal(isFrame(block(0, 0, 180, 20), width, border), true);
    // The same in the middle is material, but a thin long strip is not.
    assert.equal(isFrame(block(10, 80, 180, 20), width, border), false);
    assert.equal(isFrame(block(10, 80, 190, 10), width, border), true);
    // A small square along the border is a bit of the frame; one inside is none.
    assert.equal(isFrame(block(0, 0, 40, 40), width, border), true);
    assert.equal(isFrame(block(60, 60, 40, 40), width, border), false);
    // A large square along the border is material.
    assert.equal(isFrame(block(0, 0, 120, 120), width, border), false);
  });

  it("tells the honeycomb in shadow by its faint walls, that run all through it", () => {
    // Grey at MATERIAL_SCALE of 120 × 80 pixels, 60 × 40 mm, and a piece of all of it
    // but a margin.
    const [width, height] = [120, 80];
    let state = 3;
    const random = () => {
      state = (state * 16_807) % 2_147_483_647;
      return state / 2_147_483_647 - 0.5;
    };
    const greyOf = (value: (x: number, y: number) => number) =>
      Float32Array.from({ length: width * height }, (_, at) =>
        value(at % width, Math.floor(at / width)),
      );
    const pixels = (left: number, top: number, right: number, bottom: number) =>
      Array.from({ length: width * height }, (_, at) => at).filter((at) => {
        const [x, y] = [at % width, Math.floor(at / width)];
        return x >= left && x < right && y >= top && y < bottom;
      });
    const piece = { pixels: pixels(2, 2, 118, 78), median: 20 };
    // Walls of a pixel or two every 12 pixels, a cell of 6 mm, as faint as in shadow,
    // fading into the dark cells.
    const wall = (x: number, y: number) =>
      Math.max(0, 12 - 5 * Math.min(x % 12, y % 12));
    const walls = greyOf((x, y) => 18 + wall(x, y) + random());
    assert.ok(inShade(piece, walls, width, height));
    // Lighter than the shadow, or too small for a square of the size of a cell, it is
    // material whatever it shows.
    assert.ok(!inShade({ ...piece, median: 60 }, walls, width, height));
    assert.ok(
      !inShade(
        { pixels: pixels(10, 10, 26, 26), median: 20 },
        walls,
        width,
        height,
      ),
    );
    // The grain of black slate, noise from pixel to pixel as strong as the walls.
    const grain = greyOf(() => 20 + 24 * random());
    assert.ok(!inShade(piece, grain, width, height));
    // Walls too faint to stand out of the cells, and waves as dark as they are light,
    // as the grain of wood is.
    const faint = greyOf((x, y) => 18 + wall(x, y) / 3 + random());
    assert.ok(!inShade(piece, faint, width, height));
    const waves = greyOf(
      (x, y) => 20 + 10 * Math.sin(x / 2) * Math.cos(y / 3) + random(),
    );
    assert.ok(!inShade(piece, waves, width, height));
    // White text on black acrylic, in a few squares at its corner only.
    const text = greyOf(
      (x, y) => 20 + (x < 30 && y < 30 ? wall(x, y) : 0) + random(),
    );
    assert.ok(!inShade(piece, text, width, height));
  });

  it("tells what lies within a hull or a turned box, as far out as a slack", () => {
    const hull = hullOf([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [5, 5],
    ]);
    assert.ok(inHull(hull, [5, 5]));
    assert.ok(inHull(hull, [10, 10]));
    assert.ok(!inHull(hull, [11, 5]));
    assert.ok(inHull(hull, [11, 5], 1));
    assert.ok(!inHull(hull, [-2.5, 5], 2));
    // A box turned by 45°, its sides 10 mm long.
    const box = { centre: [0, 0] as const, width: 10, height: 10, angle: 45 };
    assert.ok(inBox(box, [6.5, 0]));
    assert.ok(!inBox(box, [7.5, 0]));
    assert.ok(inBox(box, [7.5, 0], 1));
    assert.ok(!inBox(box, [5, 5]));
  });

  it("measures the gaps between patches up to a reach", () => {
    const width = 20;
    const row = (from: number, to: number, y = 0) =>
      Array.from({ length: to - from }, (_, at) => y * width + from + at);
    const gaps = gapsOf(
      [row(0, 3), row(6, 9), row(8, 10), row(18, 20, 4)],
      width,
      5,
      4,
    );
    assert.equal(gaps.get("0 1"), 3);
    assert.equal(gaps.get("1 2"), 0);
    assert.equal(gaps.has("0 3"), false);
  });
});

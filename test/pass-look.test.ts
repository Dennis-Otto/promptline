import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Matrix } from "../src/shared/document/model.ts";
import {
  BOARD_GREY,
  boardPoint,
  GOLD,
  greyBoard,
  INK_WHITE,
  materialLook,
  pictureShare,
  placedSize,
  scanUnder,
  shrunkPixels,
} from "../src/shared/document/pass-look.ts";
import {
  LEAST_LIKENESS,
  registerOnScan,
  turnedAbout,
} from "../src/shared/document/pass-register.ts";
import type { Pixels } from "../src/shared/png.ts";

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

const at = (pixels: Pixels, x: number, y: number) => [
  ...pixels.rgba.slice(
    (y * pixels.width + x) * 4,
    (y * pixels.width + x) * 4 + 4,
  ),
];

describe("where a picture's pixels lie", () => {
  const picture = {
    transform: [0, 1, -1, 0, 100, 10] as Matrix,
    width: 40,
    height: 20,
  };

  it("on the canvas, mirrored or not, and back", () => {
    assert.deepEqual(boardPoint(picture, false, [0, 0]), [100, 10]);
    assert.deepEqual(boardPoint(picture, false, [1, 0]), [100, 50]);
    assert.deepEqual(boardPoint(picture, true, [1, 0]), [100, 10]);
    assert.deepEqual(pictureShare(picture, false, [90, 30]), [0.5, 0.5]);
    assert.deepEqual(pictureShare(picture, true, [95, 20]), [0.75, 0.25]);
    assert.equal(pictureShare(picture, false, [0, 0]), null);
    assert.equal(pictureShare(picture, false, [99, 51]), null);
    assert.equal(
      pictureShare(
        { ...picture, transform: [0, 0, 0, 0, 0, 0] },
        false,
        [0, 0],
      ),
      null,
    );
  });

  it("over the scan, on the picture's own grid, the board grey beyond it", () => {
    const scan = drawn(10, 10, (x) =>
      x < 5 ? [10, 20, 30, 255] : [200, 0, 0, 255],
    );
    const box = { x: 0, y: 0, width: 10, height: 10 };
    const flat = {
      transform: [1, 0, 0, 1, 0, 0] as Matrix,
      width: 10,
      height: 30,
    };
    const under = scanUnder(scan, box, flat, false, 2, 2);
    assert.deepEqual(at(under, 0, 0), [10, 20, 30, 255]);
    assert.deepEqual(at(under, 1, 0), [200, 0, 0, 255]);
    assert.deepEqual(at(under, 0, 1), [...BOARD_GREY, 255]);
    assert.deepEqual(at(greyBoard(2, 2), 1, 1), [...BOARD_GREY, 255]);
    // Mirrored, the picture's left lies on the right.
    assert.deepEqual(
      at(scanUnder(scan, box, flat, true, 2, 2), 0, 0),
      [200, 0, 0, 255],
    );
  });
});

describe("the look of the prints on the material", () => {
  const wood = drawn(1, 1, () => [100, 60, 40, 255]);
  const print = (rgba: readonly number[]) => drawn(1, 1, () => rgba);

  it("covers it with white, darkens it with colour, and shows the material through without white", () => {
    const colour = {
      ink: "color-white" as const,
      pixels: print([0, 128, 255, 255]),
    };
    const withWhite = materialLook(wood, [colour], true);
    const white = INK_WHITE.map((c, i) =>
      Math.round(([100, 60, 40][i] as number) * 0.1 + c * 0.9),
    );
    assert.deepEqual(at(withWhite, 0, 0), [
      0,
      Math.round(((white[1] as number) * 128) / 255),
      white[2],
      255,
    ]);
    const without = materialLook(wood, [colour], false);
    assert.deepEqual(at(without, 0, 0), [0, 30, 40, 255]);
    // White alone, and nothing where the mask is clear.
    assert.deepEqual(
      at(
        materialLook(
          wood,
          [{ ink: "white", pixels: print([0, 0, 0, 255]) }],
          true,
        ),
        0,
        0,
      ),
      [...white, 255],
    );
    assert.deepEqual(
      at(
        materialLook(
          wood,
          [{ ink: "color", pixels: print([0, 0, 0, 0]) }],
          true,
        ),
        0,
        0,
      ),
      [100, 60, 40, 255],
    );
  });

  it("lets varnish shine a little, and its gold be the foil's", () => {
    const gloss = materialLook(
      wood,
      [{ ink: "varnish", finish: "gloss", pixels: print([0, 0, 0, 255]) }],
      true,
    );
    assert.deepEqual(at(gloss, 0, 0), [112, 76, 57, 255]);
    const gold = materialLook(
      wood,
      [
        {
          ink: "raised-varnish",
          finish: "gold",
          pixels: print([0, 0, 0, 255]),
        },
      ],
      false,
    );
    assert.deepEqual(at(gold, 0, 0), [...GOLD, 255]);
  });
});

describe("a picture laid onto its print on the scan", () => {
  // A picture of 40 × 30 mm at 10 pixels a mm: a dark L, a disc and a bar, on clear.
  const source = drawn(400, 300, (x, y) => {
    const [mx, my] = [x / 10, y / 10];
    if (
      (mx > 3 && mx < 9 && my > 3 && my < 25) ||
      (mx > 3 && mx < 20 && my > 19 && my < 25)
    ) {
      return [20, 20, 20, 255];
    }
    if (Math.hypot(mx - 28, my - 10) < 6) {
      return [200, 30, 30, 255];
    }
    if (mx > 24 && mx < 37 && my > 21 && my < 24) {
      return [30, 30, 160, 255];
    }
    return [0, 0, 0, 0];
  });
  const placed = {
    transform: [1, 0, 0, 1, 30, 40] as Matrix,
    width: 40,
    height: 30,
  };
  const box = { x: 0, y: 0, width: 100, height: 100 };

  /** The scan of the board at 4 pixels a mm, with the picture printed where `truth` puts it. */
  const scanOf = (truth: Matrix, mirror: boolean) =>
    drawn(400, 400, (x, y) => {
      const share = pictureShare({ ...placed, transform: truth }, mirror, [
        (x + 0.5) / 4,
        (y + 0.5) / 4,
      ]);
      if (!share) {
        return [210, 200, 190, 255];
      }
      const px = Math.min(399, Math.floor(share[0] * 400));
      const py = Math.min(299, Math.floor(share[1] * 300));
      const i = (py * 400 + px) * 4;
      return source.rgba[i + 3]
        ? [...source.rgba.slice(i, i + 3), 255]
        : [210, 200, 190, 255];
    });

  it("finds the move and the turn of the print, with a small residual", () => {
    const truth = turnedAbout(placed.transform, [50, 55], 1.5, 3.2, -2.4);
    const found = registerOnScan(
      source,
      placed,
      false,
      scanOf(truth, false),
      box,
    );
    assert.ok(found);
    assert.ok(found.likeness > LEAST_LIKENESS);
    assert.ok(Math.abs(found.turn - 1.5) <= 0.2, `turn ${found.turn}`);
    // Where the middle of the picture lands, which the turn and the move together decide.
    const middle = (matrix: Matrix) => [
      matrix[0] * 20 + matrix[2] * 15 + matrix[4],
      matrix[1] * 20 + matrix[3] * 15 + matrix[5],
    ];
    const [fx, fy] = middle(found.transform);
    const [tx, ty] = middle(truth);
    assert.ok(
      Math.hypot(
        (fx as number) - (tx as number),
        (fy as number) - (ty as number),
      ) < 0.4,
    );
    assert.ok(found.residual <= 0.5, `residual ${found.residual}`);
  });

  it("finds the print of a picture that its transform scales, as well as of any other", () => {
    for (const scale of [0.25, 4, 10]) {
      const scaled = {
        transform: [scale, 0, 0, scale, 30, 40] as Matrix,
        width: 40 / scale,
        height: 30 / scale,
      };
      const truth = turnedAbout(placed.transform, [50, 55], 1.5, 3.2, -2.4);
      const found = registerOnScan(
        source,
        scaled,
        false,
        scanOf(truth, false),
        box,
      );
      assert.ok(found, `scaled by ${scale}`);
      assert.ok(Math.abs(found.turn - 1.5) <= 0.2, `turn ${found.turn}`);
      assert.ok(
        Math.hypot(found.dx - 3.2, found.dy + 2.4) < 0.4,
        `${found.dx}, ${found.dy} scaled by ${scale}`,
      );
      assert.equal(
        Math.round(Math.hypot(found.transform[0], found.transform[1]) * 1000),
        scale * 1000,
      );
    }
  });

  it("leaves the parts without edges out of the residual", () => {
    const left = drawn(400, 300, (x, y) =>
      x < 200 && source.rgba[(y * 400 + x) * 4 + 3]
        ? [...source.rgba.slice((y * 400 + x) * 4, (y * 400 + x) * 4 + 3), 255]
        : [0, 0, 0, 0],
    );
    const truth = turnedAbout(placed.transform, [50, 55], 0, 1, 1);
    const scan = drawn(400, 400, (x, y) => {
      const share = pictureShare({ ...placed, transform: truth }, false, [
        (x + 0.5) / 4,
        (y + 0.5) / 4,
      ]);
      if (!share) {
        return [210, 200, 190, 255];
      }
      const i =
        (Math.min(299, Math.floor(share[1] * 300)) * 400 +
          Math.min(399, Math.floor(share[0] * 400))) *
        4;
      return left.rgba[i + 3]
        ? [...left.rgba.slice(i, i + 3), 255]
        : [210, 200, 190, 255];
    });
    const found = registerOnScan(left, placed, false, scan, box);
    assert.ok(found);
    assert.deepEqual([found.dx, found.dy, found.residual], [1, 1, 0]);
  });

  it("finds a photo that fills its frame on a light board and on a dark one", () => {
    // Soft waves of grey without an edge: the strongest edge on the scan is that of the
    // print on the board, which the picture doesn't show.
    const photo = drawn(400, 300, (x, y) => {
      const v = Math.round(
        150 +
          30 * Math.sin(x / 23) * Math.cos(y / 31) +
          25 * Math.sin((x + 2 * y) / 47) +
          12 * Math.cos((x - y) / 11),
      );
      return [v, v, v, 255];
    });
    const truth = turnedAbout(placed.transform, [50, 55], 1, 3, -2);
    for (const board of [235, 40]) {
      const scan = drawn(400, 400, (x, y) => {
        const share = pictureShare({ ...placed, transform: truth }, false, [
          (x + 0.5) / 4,
          (y + 0.5) / 4,
        ]);
        const at = share
          ? (Math.min(299, Math.floor(share[1] * 300)) * 400 +
              Math.min(399, Math.floor(share[0] * 400))) *
            4
          : -1;
        const v = at < 0 ? board : (photo.rgba[at] as number);
        return [v, v, v, 255];
      });
      const found = registerOnScan(photo, placed, false, scan, box);
      assert.ok(found, `on a board of ${board}`);
      assert.deepEqual([found.dx, found.dy, found.residual], [3, -2, 0]);
      assert.ok(Math.abs(found.turn - 1) < 0.15, `turn ${found.turn}`);
      assert.ok(found.likeness > 0.9, `likeness ${found.likeness}`);
    }
  });

  it("goes by all of a picture too small to leave its rim out", () => {
    const small = { ...placed, width: 16, height: 12 };
    const truth = turnedAbout(small.transform, [38, 46], 0, 2, 1);
    const scan = drawn(400, 400, (x, y) => {
      const share = pictureShare({ ...small, transform: truth }, false, [
        (x + 0.5) / 4,
        (y + 0.5) / 4,
      ]);
      const i = share
        ? (Math.min(299, Math.floor(share[1] * 300)) * 400 +
            Math.min(399, Math.floor(share[0] * 400))) *
          4
        : -1;
      return i >= 0 && source.rgba[i + 3]
        ? [...source.rgba.slice(i, i + 3), 255]
        : [210, 200, 190, 255];
    });
    const found = registerOnScan(source, small, false, scan, box);
    assert.ok(found);
    assert.ok(Math.abs(found.dx - 2) < 0.4 && Math.abs(found.dy - 1) < 0.4);
  });

  it("finds a mirrored print, and none where the scan shows nothing like it", () => {
    const truth = turnedAbout(placed.transform, [50, 55], 0, -4, 5);
    const found = registerOnScan(
      source,
      placed,
      true,
      scanOf(truth, true),
      box,
    );
    assert.ok(found);
    assert.ok(Math.abs(found.dx + 4) < 0.4 && Math.abs(found.dy - 5) < 0.4);
    const blank = drawn(400, 400, () => [210, 200, 190, 255]);
    assert.equal(registerOnScan(source, placed, false, blank, box), null);
  });
});

describe("smaller copies of a picture", () => {
  it("average the pixels under each, their colour weighed by how clear they are", () => {
    // Four pixels: red, clear, blue half clear, and green.
    const pixels: Pixels = {
      width: 2,
      height: 2,
      rgba: Uint8Array.from([
        255, 0, 0, 255, 9, 9, 9, 0, 0, 0, 255, 128, 0, 255, 0, 255,
      ]),
    };
    assert.deepEqual([...shrunkPixels(pixels, 1, 1).rgba], [102, 102, 51, 160]);
    assert.deepEqual(
      [...shrunkPixels(pixels, 2, 1).rgba],
      [170, 0, 85, 192, 0, 255, 0, 128],
    );
    // Clear all over stays clear; one as large is the picture itself.
    const clear = { width: 2, height: 1, rgba: new Uint8Array(8) };
    assert.deepEqual([...shrunkPixels(clear, 1, 1).rgba], [0, 0, 0, 0]);
    assert.equal(shrunkPixels(pixels, 2, 2), pixels);
  });

  it("find the nearest point on the edge of a picture for a point beyond it, where asked", () => {
    const placed = {
      width: 40,
      height: 20,
      transform: [1, 0, 0, 1, 50, 60] as Matrix,
    };
    assert.equal(pictureShare(placed, false, [40, 100]), null);
    assert.deepEqual(pictureShare(placed, false, [40, 100], true), [0, 1]);
    assert.deepEqual(pictureShare(placed, true, [70, 70], true), [0.5, 0.5]);
  });

  it("know the size of a picture as placed, scaled and turned", () => {
    assert.deepEqual(
      placedSize({ width: 40, height: 20, transform: [0, 2, -2, 0, 5, 5] }),
      { width: 80, height: 40 },
    );
  });
});

/** What is left of a sheet or an offcut once parts are cut out of it, and the pieces that a photo of the bed found. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type Point, zoneArea } from "../src/shared/document/bed.ts";
import type { BlankShape } from "../src/shared/document/document-blank.ts";
import type { DocumentStock } from "../src/shared/document/document-stock.ts";
import type { Document } from "../src/shared/document/model.ts";
import { boundsOf } from "../src/shared/document/region.ts";
import {
  cutOut,
  foundPieces,
  insetShape,
  largestIn,
  outlineOf,
  rectangle,
  restsOf,
} from "../src/shared/stock/rest.ts";
import { drawing, ELL, part, path } from "./stock-scenes.ts";

const box = (x: number, y: number, width: number, height: number): Point[] => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
];

const near = (value: number, wanted: number, by: number) =>
  assert.ok(Math.abs(value - wanted) <= by, `${value} is not ${wanted}`);

const onSheet = (more: Partial<DocumentStock> = {}): DocumentStock => ({
  id: "sheet",
  kind: "sheet",
  name: "Pappel",
  width: 600,
  height: 300,
  material: "poplar-3",
  ...more,
});

describe("an outline of an offcut", () => {
  it("is its rectangle where it has none of its own", () => {
    assert.deepEqual(outlineOf({ width: 90, height: 40 }), rectangle(90, 40));
    assert.deepEqual(outlineOf({ width: 200, height: 150, outline: [ELL] }), [
      ELL,
    ]);
  });

  it("keeps a margin from its edges, those of its holes too", () => {
    assert.deepEqual(insetShape(rectangle(90, 40), 3), [box(3, 3, 84, 34)]);
    assert.deepEqual(insetShape(rectangle(90, 6), 3), []);
    const inset = insetShape([ELL], 3);
    const around = boundsOf(inset) as { x: number; width: number };
    near(around.x, 3, 0.6);
    near(around.width, 194, 1.2);
    near(zoneArea(inset), zoneArea([ELL]) - 700 * 3, 400);
    const ring: BlankShape = [box(0, 0, 100, 100), box(40, 40, 20, 20)];
    // The hole grows as the outside shrinks.
    near(zoneArea(insetShape(ring, 5)), 90 * 90 - 30 * 30, 250);
    assert.deepEqual(insetShape([ELL], 0).length, 1);
  });

  it("has room for a largest rectangle, whose place is on it", () => {
    assert.deepEqual(largestIn([box(5, 6, 90, 40)]), {
      x: 5,
      y: 6,
      width: 90,
      height: 40,
    });
    // An L whose foot is larger than what stands on it.
    const { x, y, width, height } = largestIn([
      ELL.map(([x, y]): Point => [x === 80 ? 60 : x, y]),
    ]);
    near(width, 200, 1.5);
    near(height, 60, 1.5);
    near(x, 0, 1);
    near(y, 90, 1);
  });
});

describe("parts cut out of a sheet", () => {
  it("leave a hole each, and a part within another goes with that one", () => {
    const sheet = rectangle(300, 200);
    const left = cutOut(sheet, [
      box(10, 10, 50, 50),
      box(100, 10, 60, 60),
      box(120, 30, 10, 10),
    ]);
    assert.equal(left.length, 3);
    assert.equal(zoneArea(left), 300 * 200 - 50 * 50 - 60 * 60);
  });

  it("that reach over its edge or into each other leave what is round them", () => {
    const over = cutOut(rectangle(300, 200), [box(-10, -10, 110, 250)]);
    assert.equal(over.length, 1);
    const { x, width } = boundsOf(over) as { x: number; width: number };
    near(x, 100, 1);
    near(width, 200, 1);
    const crossing = cutOut(rectangle(300, 200), [
      box(20, 20, 60, 60),
      box(50, 50, 60, 60),
    ]);
    assert.equal(crossing.length, 2);
    // What is round a cut by its cells is a little less than there is, never more.
    near(zoneArea(crossing), 60000 - 3600 - 3600 + 900, 800);
    assert.ok(zoneArea(crossing) < 53_700);
    // A part round a hole that is there already is no hole of its own.
    const round = cutOut(
      [box(0, 0, 200, 200), box(90, 90, 20, 20)],
      [box(60, 60, 80, 80)],
    );
    assert.equal(round.length, 2);
    near(zoneArea(round), 200 * 200 - 80 * 80, 700);
  });

  it("leave nothing where only crumbs are left", () => {
    assert.deepEqual(
      cutOut(rectangle(100, 60), [box(-5, -5, 100, 70)]).length,
      0,
    );
  });
});

describe("the pieces under a drawing", () => {
  it("are those of the photo, the largest first, crumbs left out", () => {
    const document = drawing([], {
      bed: {
        shown: true,
        kept: false,
        pieces: [
          [box(10, 10, 60, 40)],
          [ELL.map(([x, y]): Point => [x + 100, y + 20])],
          [box(300, 10, 10, 10)],
        ],
      } as NonNullable<Document["bed"]>,
    });
    const [ell, small, ...more] = foundPieces(document);
    assert.deepEqual(more, []);
    assert.deepEqual([ell?.width, ell?.height], [200, 150]);
    assert.equal(ell?.outline?.[0]?.length, 6);
    assert.deepEqual(small, { width: 60, height: 40 });
  });

  it("are those of the free area where no piece was told apart, and none without a bed", () => {
    const document = drawing([], {
      bed: {
        shown: true,
        kept: false,
        zone: [box(10, 10, 60, 40), box(100, 10, 90, 90), box(120, 30, 9, 9)],
      } as unknown as NonNullable<Document["bed"]>,
    });
    const found = foundPieces(document);
    assert.deepEqual(
      found.map(({ width, outline }) => [width, outline?.length]),
      [
        [90, 2],
        [60, undefined],
      ],
    );
    assert.deepEqual(foundPieces(drawing()), []);
  });
});

describe("what a job leaves", () => {
  it("is its artboard with a hole for each part that is cut", () => {
    const [rest, ...more] = restsOf(
      drawing([part("a", 3, 3, 60, 40), part("b", 70, 3, 60, 40)]),
    );
    assert.deepEqual(more, []);
    assert.deepEqual([rest?.plate, rest?.width, rest?.height], [0, 600, 300]);
    assert.equal(rest?.outline?.length, 3);
    near(rest?.largest.width ?? 0, 600, 2);
    near(rest?.largest.height ?? 0, 257, 2);
  });

  it("is nothing where nothing is cut or too little is left", () => {
    assert.deepEqual(restsOf(drawing()), []);
    // Of 600 × 300 mm, a strip of 30 mm is left.
    assert.deepEqual(restsOf(drawing([part("a", 0, 0, 570, 300)])), []);
    // All of it is cut away.
    assert.deepEqual(restsOf(drawing([part("a", -1, -1, 602, 302)])), []);
  });

  it("is of the whole sheet of the stock, larger than the machine takes, also turned", () => {
    const parts = [part("a", 3, 3, 60, 40)];
    const size = (stock: DocumentStock) => {
      const [rest] = restsOf(drawing(parts, { stock }));
      return [rest?.width, rest?.height];
    };
    assert.deepEqual(size(onSheet({ width: 900 })), [900, 300]);
    assert.deepEqual(size(onSheet({ width: 300, height: 900 })), [900, 300]);
    // One that is smaller than the artboard isn't what lies there.
    assert.deepEqual(size(onSheet({ width: 200, height: 100 })), [600, 300]);
  });

  it("is of the piece that most parts lie on, and of the offcut of the stock", () => {
    const parts = [part("a", 105, 115, 40, 30), part("b", 400, 10, 60, 40)];
    const bed = {
      shown: true,
      kept: false,
      pieces: [
        [box(380, 0, 100, 100)],
        [ELL.map(([x, y]): Point => [x + 100, y + 20])],
      ],
    } as unknown as NonNullable<Document["bed"]>;
    const one = restsOf(
      drawing([...parts, part("c", 160, 130, 40, 30)], { bed } as never),
    );
    assert.equal(one[0]?.width, 200);
    // Without a bed under it, the drawing knows the outline of its offcut itself.
    const stock = onSheet({
      id: "rest",
      kind: "offcut",
      width: 200,
      height: 150,
      outline: [ELL],
    });
    const own = restsOf(drawing([part("a", 5, 100, 40, 30)], { stock }));
    assert.deepEqual([own[0]?.width, own[0]?.outline?.length], [200, 2]);
    // Parts beside all pieces lie on the artboard.
    const beside = restsOf(
      drawing([part("a", 250, 200, 40, 30)], { bed } as never),
    );
    assert.equal(beside[0]?.width, 600);
  });

  it("is of each plate, but of no back", () => {
    const parts = [part("a", 3, 3, 60, 40), part("b", 700, 3, 60, 40)];
    const rests = restsOf(drawing(parts, { plates: 2 }));
    assert.deepEqual(
      rests.map(({ plate }) => plate),
      [0, 1],
    );
    const sided = restsOf(
      drawing(parts, {
        plates: 2,
        plateBacks: [{ plate: 1, flip: "x", align: "corner" }],
      } as never),
    );
    assert.ok(sided.every(({ plate }) => plate === 0));
  });

  it("has no more points than it needs, and is its largest rectangle where it has too many", () => {
    const many = Array.from({ length: 220 }, (_, at) =>
      part(`p${at}`, 4 + (at % 44) * 13, 4 + Math.floor(at / 44) * 13, 9, 9),
    );
    const [rest] = restsOf(drawing(many));
    assert.equal(rest?.outline, undefined);
    near(rest?.height ?? 0, 235, 3);
    const straight = path("a", "M0 0H30H60V40H0V20Z", 5, 5);
    const [plain] = restsOf(drawing([straight]));
    assert.equal(plain?.outline?.[1]?.length, 4);
  });
});

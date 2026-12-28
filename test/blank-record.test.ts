/**
 * The blanks of the user's shelf: what a file, a call or the form gives becomes a blank or
 * none, where it takes print, which machines take it, and how one is found by its words.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type BlankRecord,
  blankArea,
  blankArtboard,
  blankFrom,
  blankOutline,
  blankSize,
  blanksFound,
  byName,
  documentBlank,
  liesFlat,
  MAX_BLANK_PHOTO,
  machinesFor,
  namedOne,
  roundedShape,
  shapeFrom,
  takesBlank,
} from "../src/shared/blanks/blank-record.ts";
import { boundsOf } from "../src/shared/document/region.ts";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

const blank = (more: object = {}): BlankRecord | null =>
  blankFrom({
    id: "slate",
    name: " Schiefer Probe ",
    kind: "flat",
    width: 100,
    height: 60,
    ...more,
  });

const made = (more: object = {}): BlankRecord => {
  const record = blank(more);
  assert.ok(record);
  return record;
};

const glass = (more: object = {}) =>
  made({
    id: "glass",
    name: "Weinglas 350 ml",
    kind: "cup",
    height: 95,
    cup: { top: 64, bottom: 80.5 },
    ...more,
  });

const crystal = (more: object = {}) =>
  made({
    id: "crystal",
    name: "Kristall Probe",
    kind: "crystal",
    width: 50,
    height: 80,
    crystal: { depth: 50 },
    ...more,
  });

describe("a blank of the shelf", () => {
  it("is kept with its details, the wrong ones left out", () => {
    assert.deepEqual(blank(), {
      id: "slate",
      name: "Schiefer Probe",
      kind: "flat",
      width: 100,
      height: 60,
      machines: ["o1", "x1", "o1-small", "c1"],
    });
    const full = made({
      thickness: 5,
      corner: 4,
      margins: { top: 5, right: 5, bottom: 5, left: 5.004 },
      machines: ["x1", "o1", "x1", "x1-rotary", 3, "own-press"],
      material: { id: "slate-7", name: " Slate " },
      price: 1.499,
      supplier: " Muster ",
      article: "S-100",
      link: "https://shop.example/slate",
      note: "Rand brüchig",
      photo: PNG,
      colour: "black",
    });
    assert.deepEqual(full, {
      id: "slate",
      name: "Schiefer Probe",
      kind: "flat",
      width: 100,
      height: 60,
      thickness: 5,
      corner: 4,
      margins: { top: 5, right: 5, bottom: 5, left: 5 },
      machines: ["x1", "o1", "own-press"],
      material: { id: "slate-7", name: "Slate" },
      price: 1.5,
      supplier: "Muster",
      article: "S-100",
      link: "https://shop.example/slate",
      note: "Rand brüchig",
      photo: PNG,
    });
    const wrong = made({
      thickness: 0,
      corner: -1,
      margins: { top: 40, bottom: 40 },
      machines: "x1",
      material: { id: "", name: "" },
      price: -2,
      supplier: 7,
      article: "  ",
      link: "http://shop.example/slate",
      note: "",
      photo: "data:text/html;base64,AAAA",
    });
    assert.deepEqual(wrong, blank());
    assert.equal(
      made({ photo: `${PNG.slice(0, -1)}${"A".repeat(MAX_BLANK_PHOTO)}` })
        .photo,
      undefined,
    );
  });

  it("says the same as it is read again, also of a cup measured in inches", () => {
    // 2 7/8 and 3 1/4 inches, whose widths round otherwise than the diameters do.
    for (const cup of [
      { top: 73.025, bottom: 73.025 },
      { top: 82.555, bottom: 64.335 },
    ]) {
      const once = glass({ cup });
      assert.deepEqual(blankFrom(JSON.parse(JSON.stringify(once))), once);
    }
  });

  it("is none without an id, a name, a kind or its measures", () => {
    assert.equal(blankFrom(null), null);
    assert.equal(blank({ id: "a/b" }), null);
    assert.equal(blank({ id: 3 }), null);
    assert.equal(blank({ name: " " }), null);
    assert.equal(blank({ kind: "sheet" }), null);
    assert.equal(blank({ width: 0 }), null);
    assert.equal(blank({ height: "60" }), null);
    assert.equal(blank({ kind: "cup" }), null);
    assert.equal(
      blank({ kind: "cup", cup: { top: 2, bottom: 80 } }),
      null,
      "a cup narrower than any",
    );
    assert.equal(blank({ kind: "crystal", crystal: { depth: 1 } }), null);
    assert.equal(
      blank({ kind: "crystal", width: 4000, crystal: { depth: 50 } }),
      null,
    );
  });

  it("is as wide as the cup is round, less its handle", () => {
    const record = glass();
    assert.equal(record.width, 252.9);
    assert.deepEqual(record.cup, { top: 64, bottom: 80.5, handle: 0 });
    const mug = glass({
      cup: {
        top: 80,
        bottom: 80,
        handle: 90,
        grip: "outside",
        motorEnd: "top",
      },
    });
    assert.equal(mug.width, 188.5);
    assert.equal(mug.cup?.motorEnd, "top");
  });

  it("knows the depth and the shape of a crystal, and no area of its own", () => {
    // Without its depth, a block is none.
    assert.equal(blank({ kind: "crystal", width: 50, height: 50 }), null);
    const record = crystal({
      crystal: { depth: 50, shape: "heart" },
      margins: { top: 5 },
      area: [
        [
          [5, 5],
          [20, 5],
          [20, 20],
        ],
      ],
    });
    assert.equal(record.crystal?.depth, 50);
    assert.equal(record.crystal?.shape, "heart");
    assert.equal(record.margins, undefined);
    assert.equal(record.area, undefined);
  });

  it("takes an outline and an area of its own that lie within it", () => {
    const shape = [
      [
        [10, 10.001],
        [90, 10],
        [50, 50],
      ],
    ];
    const record = made({
      outline: shape,
      corner: 4,
      area: shape,
      margins: { top: 3 },
    });
    assert.deepEqual(record.outline?.[0]?.[0], [10, 10]);
    assert.equal(record.corner, undefined);
    assert.equal(record.margins, undefined);
    assert.deepEqual(blankArea(record), record.area);
    assert.deepEqual(blankOutline(record), record.outline);
    assert.equal(made({ area: shape, width: 60 }).area, undefined);
    assert.equal(made({ area: shape, height: 30 }).area, undefined);
    assert.equal(
      made({
        area: [
          [
            [-9, 0],
            [9, 0],
            [9, 9],
          ],
        ],
      }).area,
      undefined,
    );
    assert.equal(
      made({
        area: [
          [
            [0, -9],
            [9, 0],
            [9, 9],
          ],
        ],
      }).area,
      undefined,
    );
    assert.equal(shapeFrom(null), undefined);
    assert.equal(shapeFrom([[[0, 0]]]), undefined);
  });

  it("draws round corners fine enough, and margins that go round with them", () => {
    assert.equal(roundedShape(0, 0, 10, 10, 0)[0]?.length, 4);
    const round = made({ width: 100, height: 100, corner: 80 });
    assert.equal(round.corner, 50);
    const [loop] = blankOutline(round) as [[number, number][]];
    for (const [x, y] of loop) {
      assert.ok(Math.abs(Math.hypot(x - 50, y - 50) - 50) < 0.02);
    }
    // The middle of a side of the drawn circle stays within a few hundredths of it.
    const [a, b] = [loop[0] as [number, number], loop[1] as [number, number]];
    assert.ok(
      50 - Math.hypot((a[0] + b[0]) / 2 - 50, (a[1] + b[1]) / 2 - 50) < 0.04,
    );
    const framed = made({
      width: 100,
      height: 100,
      corner: 50,
      margins: { top: 10, right: 10, bottom: 10, left: 10 },
    });
    const area = blankArea(framed) as [[number, number][]];
    assert.deepEqual(boundsOf(area), { x: 10, y: 10, width: 80, height: 80 });
    assert.ok(area[0].length > 8);
    assert.equal(blankArea(made()), null);
    assert.equal(blankOutline(made()), null);
  });

  it("goes on the machines of its kind that hold it", () => {
    assert.ok(liesFlat("light"));
    assert.ok(!liesFlat("crystal"));
    assert.ok(takesBlank("own-press", "flat"));
    assert.ok(!takesBlank("own-press", "cup"));
    assert.ok(!takesBlank("x1", "cup"));
    assert.deepEqual(machinesFor(glass()), ["o1-rotary", "x1-rotary"]);
    assert.deepEqual(
      machinesFor(glass({ cup: { top: 2.5 * 100, bottom: 80 } })),
      ["o1-rotary"],
    );
    assert.deepEqual(crystal().machines, ["x1-crystal"]);
    // Larger than any, it stays on the usual one, whose check says so.
    assert.deepEqual(made({ width: 2000, height: 2000 }).machines, ["o1"]);
    // Upright or lying, it is as large.
    assert.deepEqual(
      made({ width: 200, height: 390 }).machines,
      made({ width: 390, height: 200 }).machines,
    );
  });
});

describe("what a drawing takes of a blank", () => {
  it("is its size, its outline, where it takes print and its price", () => {
    assert.deepEqual(documentBlank(made()), {
      id: "slate",
      name: "Schiefer Probe",
      kind: "flat",
      width: 100,
      height: 60,
    });
    const full = documentBlank(
      made({ thickness: 5, corner: 5, price: 2, margins: { top: 5 } }),
    );
    assert.equal(full.thickness, 5);
    assert.equal(full.price, 2);
    assert.ok(full.outline && full.area);
  });

  it("is an artboard of its size on its machine", () => {
    assert.deepEqual(blankArtboard(made(), "x1"), {
      width: 100,
      height: 60,
      machine: "x1",
    });
    const cup = blankArtboard(glass(), "o1-rotary");
    assert.equal(cup.machine, "o1-rotary");
    assert.equal(cup.width, 252.9);
    assert.equal(cup.cup?.top, 64);
    // A cup asked for on what lies flat goes round on the O1 all the same.
    assert.equal(blankArtboard(glass(), "x1").machine, "o1-rotary");
    const block = blankArtboard(crystal(), "x1-crystal");
    assert.equal(block.crystal?.depth, 50);
    assert.equal(block.height, 80);
  });
});

describe("the words of a blank", () => {
  it("say its size by its kind", () => {
    assert.equal(blankSize(made(), "de"), "100 × 60 mm");
    assert.equal(
      blankSize(made({ width: 100.5, thickness: 4.5 }), "de"),
      "100,5 × 60 × 4,5 mm",
    );
    assert.equal(
      blankSize(made({ width: 60, corner: 30, thickness: 5 }), "en"),
      "Ø 60 × 5 mm",
    );
    assert.equal(blankSize(glass(), "de"), "Ø 64/80,5 × 95 mm");
    assert.equal(
      blankSize(glass({ cup: { top: 80, bottom: 80 } }), "en"),
      "Ø 80 × 95 mm",
    );
    assert.equal(blankSize(crystal(), "en"), "50 × 80 × 50 mm");
  });

  it("find the one that a name means", () => {
    const shelf = [
      glass(),
      glass({ id: "glass-2", name: "Weinglas 500 ml" }),
      made(),
    ];
    assert.equal(namedOne(shelf, "weinglas 350 ML")?.id, "glass");
    assert.equal(namedOne(shelf, "glass-2")?.id, "glass-2");
    assert.equal(namedOne(shelf, "Schiefer")?.id, "slate");
    assert.equal(namedOne(shelf, "500 Weinglas")?.id, "glass-2");
    assert.equal(namedOne(shelf, "Weinglas"), null);
    assert.equal(namedOne(shelf, "Becher"), null);
    assert.equal(namedOne(shelf, "  "), null);
  });

  it("find those that have each word typed, by their names", () => {
    const shelf = [
      glass({ supplier: "Glas Muster", article: "WG-350" }),
      made({ note: "dunkel", material: { id: "slate-7", name: "Slate" } }),
      crystal(),
    ];
    const found = (typed: string) =>
      blanksFound(shelf, typed, "de").map(({ id }) => id);
    assert.deepEqual(found(""), ["glass", "slate", "crystal"]);
    assert.deepEqual(found("muster wg"), ["glass"]);
    assert.deepEqual(found("DUNKEL"), ["slate"]);
    assert.deepEqual(found("slate"), ["slate"]);
    assert.deepEqual(found("becher"), ["glass"]);
    assert.deepEqual(found("nichts"), []);
    assert.deepEqual(
      byName(shelf).map(({ id }) => id),
      ["crystal", "slate", "glass"],
    );
  });
});

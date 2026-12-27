/** A sheet or an offcut of the stock laid under a drawing, and its parts nested there by the app's own nesting. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inProcessThread, Nesting } from "../src/main/nesting.ts";
import {
  ENOUGH_FITS,
  nestOnStock,
  offcutsThatFit,
} from "../src/main/stock-nest.ts";
import type { Point } from "../src/shared/document/bed.ts";
import type { DocumentBlank } from "../src/shared/document/document-blank.ts";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { boundsOf } from "../src/shared/document/region.ts";
import type { NestLook } from "../src/shared/nest-look.ts";
import type { StockRecord } from "../src/shared/stock/stock-record.ts";
import { stockName } from "../src/shared/stock/stock-record.ts";
import {
  allParts,
  asItLies,
  laidParts,
  leaveStockEdit,
  offcutsToTry,
  ofMaterial,
  sheetsFor,
  stockNest,
  takeStockEdit,
  turnsFreely,
  waysToLie,
} from "../src/shared/stock/take-stock.ts";
import {
  around,
  drawing,
  ELL,
  offcut,
  part,
  path,
  record,
  words,
} from "./stock-scenes.ts";

const taking = { ...around, name: "Probe" };

const ell = offcut("ell", 200, 150, { outline: [ELL], price: 0.5 });

const taken = (document: Document, of: StockRecord, more: object = {}) =>
  applyAll(
    document,
    takeStockEdit(document, of, { ...taking, ...more }).operations,
  ).document;

const three = [
  part("a", 10, 10, 60, 40),
  part("b", 80, 10, 60, 40),
  part("c", 150, 10, 60, 40),
];

describe("how a piece lies", () => {
  it("is as its record has it or turned a quarter, with its outline", () => {
    assert.deepEqual(asItLies(record()), { width: 600, height: 300 });
    assert.deepEqual(asItLies(record(), true), { width: 300, height: 600 });
    assert.deepEqual(asItLies(ell), {
      width: 200,
      height: 150,
      outline: [ELL],
    });
    const turned = asItLies(ell, true);
    assert.deepEqual([turned.width, turned.height], [150, 200]);
    const { x, y, width, height } = boundsOf(turned.outline as Point[][]) as {
      x: number;
      y: number;
      width: number;
      height: number;
    };
    assert.deepEqual([x, y, width, height], [0, 0, 150, 200]);
  });

  it("is tried both ways, the one that the machine takes first, a square once", () => {
    const x1 = drawing().artboard;
    assert.deepEqual(waysToLie(record(), x1), [false, true]);
    assert.deepEqual(waysToLie(record({ width: 300, height: 600 }), x1), [
      true,
      false,
    ]);
    assert.deepEqual(waysToLie(record({ width: 300 }), x1), [false]);
    assert.deepEqual(waysToLie(offcut("a", 150, 150, { outline: [ELL] }), x1), [
      false,
      true,
    ]);
    // Without a machine nothing is too large.
    assert.deepEqual(
      waysToLie(record({ width: 300, height: 2000 }), {
        width: 100,
        height: 100,
      }),
      [false, true],
    );
  });
});

describe("a sheet or an offcut under a drawing", () => {
  it("is the artboard as a sheet, with its material and the values of the layers", () => {
    const before = drawing(three, {
      artboard: { width: 200, height: 100, machine: "x1" },
      material: { id: "acrylic-3", name: "Acryl" },
    });
    const { label, operations } = takeStockEdit(
      before,
      record({ width: 900, price: 4.5 }),
      taking,
    );
    assert.equal(label, "Lay onto the sheet Probe");
    const { document, inverses } = applyAll(before, operations);
    // As much of it as the X1 takes.
    assert.deepEqual(document.artboard, {
      width: 615,
      height: 300,
      machine: "x1",
    });
    assert.equal(document.material?.id, "poplar-3");
    assert.ok(document.layers[0]?.laser);
    assert.deepEqual(document.stock, {
      id: "sheet",
      kind: "sheet",
      name: "Probe",
      width: 900,
      height: 300,
      material: "poplar-3",
      price: 4.5,
    });
    assert.equal(document.bed, undefined);
    assert.equal(
      JSON.stringify(applyAll(document, inverses).document),
      JSON.stringify(before),
    );
  });

  it("is the material on the bed as an offcut, with a margin from its edges", () => {
    const { document } = applyAll(
      drawing(three),
      takeStockEdit(drawing(three), ell, taking).operations,
    );
    assert.deepEqual(document.artboard, drawing().artboard);
    assert.deepEqual(document.bed?.pieces, [[ELL]]);
    assert.equal(document.bed?.zoneBy, "user");
    const { x, width } = boundsOf(document.bed?.zone as Point[][]) as {
      x: number;
      width: number;
    };
    assert.ok(Math.abs(x - 3) < 0.6 && Math.abs(width - 194) < 1.2);
    // A plain one lies by its rectangle.
    const plain = taken(drawing(three), offcut("a", 180, 120), { margin: 5 });
    assert.deepEqual(boundsOf(plain.bed?.zone as Point[][]), {
      x: 5,
      y: 5,
      width: 170,
      height: 110,
    });
    // One that is larger makes the artboard larger.
    const small = drawing(three, {
      artboard: { width: 100, height: 100, machine: "x1" },
    });
    const wide = taken(small, offcut("a", 180, 60)).artboard;
    assert.deepEqual([wide.width, wide.height], [180, 100]);
  });

  it("takes the place of a blank, a cup's artboard and the offcut before", () => {
    const blank = {
      id: "slate",
      name: "Schiefer",
      kind: "flat",
      width: 600,
      height: 300,
    } as DocumentBlank;
    assert.equal(taken(drawing(three, { blank }), record()).blank, undefined);
    const cup = drawing(three, {
      artboard: { width: 220, height: 90, machine: "x1-rotary" },
    });
    assert.equal(taken(cup, ell).artboard.machine, "x1");
    const onEll = taken(drawing(three), ell);
    const sheet = taken(onEll, record());
    assert.deepEqual([sheet.bed, sheet.stock?.kind], [undefined, "sheet"]);
    // A photo of the bed stays, as it shows the machine and not the offcut.
    const photo = taken(
      {
        ...onEll,
        bed: { ...onEll.bed, photo: { hash: "a".repeat(64) } },
      } as unknown as Document,
      record(),
    );
    assert.ok(photo.bed);
  });

  it("brings a material that the library has no more by its name, and none where it is the same", () => {
    const own = record({ material: { id: "own-oak", name: "Eiche" } });
    assert.deepEqual(taken(drawing(three), own).material, {
      id: "own-oak",
      name: "Eiche",
    });
    const same = takeStockEdit(drawing(three), record(), taking).operations;
    assert.deepEqual(
      same.map(({ type }) => type),
      ["set-stock"],
    );
  });

  it("is left again in a step of its own", () => {
    assert.equal(leaveStockEdit(drawing()), null);
    const onEll = taken(drawing(three), ell);
    const left = leaveStockEdit(onEll);
    assert.equal(left?.label, "Cut from the stock no more: Probe");
    const { bed, stock } = applyAll(onEll, left?.operations ?? []).document;
    assert.deepEqual([bed, stock], [undefined, undefined]);
    const onSheet = taken(drawing(three), record());
    assert.deepEqual(leaveStockEdit(onSheet)?.operations, [
      { type: "set-stock", stock: null },
    ]);
  });
});

describe("what may go onto which record", () => {
  it("is every part that is made, no helper and none of a hidden layer", () => {
    assert.equal(allParts(drawing(three)).length, 3);
    const helper = { ...three[0], helper: true } as never;
    assert.equal(allParts(drawing([helper, three[1] as never])).length, 1);
    const hidden = drawing(three);
    assert.deepEqual(
      allParts({
        ...hidden,
        layers: hidden.layers.map((layer) => ({ ...layer, visible: false })),
      }),
      [],
    );
  });

  it("is of the material of the drawing and as thick", () => {
    const like = (more: object, document = drawing(three)) =>
      ofMaterial(document, record(more), words.library);
    assert.equal(like({}), true);
    assert.equal(like({ thickness: 3.4 }), true);
    assert.equal(like({ thickness: 4 }), false);
    assert.equal(like({ thickness: undefined }), true);
    assert.equal(like({ material: { id: "acrylic-3", name: "Acryl" } }), false);
    const own = { id: "own-oak", name: "Eiche" };
    assert.equal(
      like({ material: own, thickness: 9 }, drawing(three, { material: own })),
      true,
    );
    const { material: _, ...none } = drawing(three);
    assert.equal(like({ thickness: 9 }, none), true);
  });

  it("is each offcut as large as the parts together, and each sheet that is there, the smallest first", () => {
    const list = [
      record({ id: "large", width: 900 }),
      record(),
      record({ id: "none", count: 0 }),
      offcut("wide", 300, 200),
      offcut("tiny", 80, 60),
      offcut("fair", 180, 120),
      offcut("other", 180, 120, { material: { id: "slate", name: "Slate" } }),
    ];
    assert.deepEqual(
      offcutsToTry(drawing(three), list, words.library).map(({ id }) => id),
      ["fair", "wide"],
    );
    assert.deepEqual(
      sheetsFor(drawing(three), list, words.library).map(({ id }) => id),
      ["sheet", "large"],
    );
  });

  it("asks the nesting for one offcut, or for as many sheets as it takes", () => {
    const one = stockNest(drawing(three), ell, taking);
    assert.deepEqual([one.ask.limit, one.ask.margin], [1, undefined]);
    assert.equal(one.document.stock?.id, "ell");
    const sheets = stockNest(drawing(three), record(), {
      ...taking,
      margin: 7,
    });
    assert.deepEqual([sheets.ask.limit, sheets.ask.margin], [undefined, 7]);
  });

  it("lets the parts turn by the degree where the material has no grain, or as asked", () => {
    const clear = record({ material: { id: "acrylic-3", name: "Acryl" } });
    assert.equal(turnsFreely(clear), true);
    assert.equal(turnsFreely(record()), false);
    assert.equal(turnsFreely(record(), true), true);
    assert.equal(turnsFreely(clear, false), false);
    assert.equal(
      turnsFreely(record({ material: { id: "own-oak", name: "Eiche" } })),
      false,
    );
    assert.equal(turnsFreely({ ...record(), material: undefined }), false);
    assert.equal(stockNest(drawing(three), clear, taking).ask.turn, true);
    const tall = record({ width: 300, height: 600 });
    assert.deepEqual(waysToLie(tall, drawing().artboard, true), [true]);
  });

  it("shows the parts by their outlines, no more points than a small picture needs", () => {
    assert.deepEqual(
      laidParts(drawing(three)).map((loop) => loop.length),
      [4, 4, 4],
    );
    const spiky = `M0 0${Array.from({ length: 3200 }, (_, at) => `L${at / 8} ${at % 2 ? 10 : 20}`).join("")}Z`;
    assert.deepEqual(laidParts(drawing([path("s", spiky, 5, 5)])), []);
  });
});

/** The nesting beside the main process, in this one. */
const nestingHere = () => new Nesting(inProcessThread);

const takingOf = (of: StockRecord) => ({
  ...around,
  name: stockName(of, words),
});

describe("the offcuts that take a drawing", () => {
  it("are those that all parts fit onto, tried from the smallest, with the parts on them", async () => {
    const told: [number, number][] = [];
    const fits = await offcutsThatFit(
      nestingHere(),
      drawing(three),
      [
        // Large enough by its area, but too narrow for any part of it.
        offcut("strip", 590, 20),
        offcut("fair", 140, 100),
        offcut("tall", 60, 220),
      ],
      takingOf,
      (at, found) => told.push([at, found.length]),
    );
    assert.deepEqual(
      fits?.map(({ id, turned }) => [id, turned]),
      [
        ["fair", false],
        ["tall", true],
      ],
    );
    assert.deepEqual(told, [
      [1, 0],
      [2, 0],
      [3, 1],
    ]);
    assert.equal(fits?.[0]?.parts.length, 3);
  });

  it("are no more than are enough to choose from", async () => {
    const many = Array.from({ length: 5 }, (_, at) =>
      offcut(`o${at}`, 240 + at, 120),
    );
    const fits = await offcutsThatFit(
      nestingHere(),
      drawing(three),
      many,
      takingOf,
      () => {},
    );
    assert.equal(fits?.length, ENOUGH_FITS);
  });

  it("are none known where the user ends the search", async () => {
    const nesting = nestingHere();
    const search = offcutsThatFit(
      nesting,
      drawing(three),
      [offcut("fair", 140, 100)],
      takingOf,
      () => setImmediate(() => nesting.cancel()),
    );
    assert.equal(await search, null);
  });
});

describe("a drawing laid onto a record", () => {
  const lay = async (
    document: Document,
    of: StockRecord,
    during: (
      history: { document: Document },
      nesting: Nesting,
    ) => void = () => {},
  ) => {
    const history = { document };
    const nesting = nestingHere();
    const steps: { label: string; operations: Operation[] }[] = [];
    const shown: (NestLook | null)[] = [];
    const made = nestOnStock(
      nesting,
      history,
      of,
      takingOf,
      (look) => shown.push(look),
      (label, operations) => {
        steps.push({ label, operations });
        history.document = applyAll(history.document, operations).document;
      },
    );
    during(history, nesting);
    return { made: await made, history, steps, shown };
  };

  it("has its parts nested there in one step, which the window sees as it comes", async () => {
    const { made, history, steps, shown } = await lay(
      drawing(three),
      offcut("fair", 140, 100),
    );
    assert.deepEqual(made, { left: 0, plates: 1, turned: false });
    assert.equal(steps.length, 1);
    assert.equal(steps[0]?.label, "Lay onto the offcut Poplar plywood 3 mm");
    assert.equal(history.document.stock?.id, "fair");
    for (const loop of laidParts(history.document)) {
      const { x, y, width, height } = boundsOf([loop]) as {
        x: number;
        y: number;
        width: number;
        height: number;
      };
      assert.ok(x >= 2.9 && y >= 2.9, "too near to the edge");
      assert.ok(x + width <= 137.1 && y + height <= 97.1, "over the edge");
    }
    assert.equal(shown.at(-1), null);
    assert.ok(shown.length > 1);
  });

  it("is turned where only that takes all, and says how many have no room at all", async () => {
    const long = [part("a", 10, 10, 280, 50)];
    // 600 mm down is more than the X1 takes, so it lies turned.
    const turned = await lay(
      drawing(long, { artboard: { width: 600, height: 300, machine: "x1" } }),
      record({ width: 290, height: 600 }),
    );
    assert.deepEqual([turned.made?.left, turned.made?.turned], [0, true]);
    const { made, history } = await lay(drawing(three), offcut("a", 90, 60));
    assert.equal(made?.left, 2);
    assert.equal(history.document.stock?.id, "a");
    // Nothing drawn, nothing to nest: the sheet lies there alone.
    const empty = await lay(drawing(), record());
    assert.deepEqual(empty.made, { left: 0, plates: 1, turned: false });
  });

  it("moves nothing where the user ends it or the drawing changes meanwhile", async () => {
    const ended = await lay(drawing(three), ell, (_history, nesting) => {
      setImmediate(() => nesting.cancel());
    });
    assert.deepEqual([ended.made, ended.steps.length], [null, 0]);
    assert.equal(ended.shown.at(-1), null);
    const changed = await lay(drawing(three), ell, (history) => {
      history.document = drawing();
    });
    assert.deepEqual([changed.made, changed.steps.length], [null, 0]);
  });
});

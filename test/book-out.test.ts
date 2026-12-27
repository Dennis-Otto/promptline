/** A job booked out of the stock: what it took and what it left as a plan, the records after it, and what the shelf keeps. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { keepBooked, type StockShelf } from "../src/main/stock-shelf.ts";
import type { DocumentBlank } from "../src/shared/document/document-blank.ts";
import type { DocumentStock } from "../src/shared/document/document-stock.ts";
import type { Document } from "../src/shared/document/model.ts";
import { booked, bookOut } from "../src/shared/stock/book-out.ts";
import type { StockRecord } from "../src/shared/stock/stock-record.ts";
import {
  drawing,
  ELL,
  NOW,
  offcut,
  part,
  record,
  words,
} from "./stock-scenes.ts";

const { library } = words;

const parts = [part("a", 3, 3, 60, 40)];

/** Parts on each of two plates of 600 mm. */
const two = [...parts, part("b", 700, 3, 60, 40)];

const on = (of: StockRecord): DocumentStock => ({
  id: of.id,
  kind: of.kind as "sheet" | "offcut",
  name: "Pappel",
  width: of.width,
  height: of.height,
  material: "poplar-3",
  ...(of.outline ? { outline: of.outline } : {}),
});

const ell = offcut("ell", 200, 150, { outline: [ELL], price: 0.48 });

/** The lines of a plan as the ids of their records and how many go. */
const lines = (document: Document, stock: StockRecord[], times?: number) =>
  bookOut(document, stock, { library, times }).lines.map(
    ({ records, count }) => [records.map(({ id }) => id).join(), count],
  );

describe("what a job took and left", () => {
  it("is a sheet for each plate that something is made on, and its rest", () => {
    const stock = [record()];
    const plan = bookOut(drawing(parts), stock, { library });
    assert.deepEqual(plan.lines, [{ records: stock, count: 1 }]);
    assert.equal(plan.rests.length, 1);
    assert.equal(plan.unknown, undefined);
    assert.deepEqual(lines(drawing(two, { plates: 2 }), stock), [["sheet", 2]]);
    // An empty plate takes none, nor does the back of one.
    assert.deepEqual(lines(drawing(parts, { plates: 2 }), stock), [
      ["sheet", 1],
    ]);
    assert.deepEqual(
      lines(
        drawing(two, {
          plates: 2,
          plateBacks: [{ plate: 1, flip: "x", align: "corner" }],
        } as never),
        stock,
      ),
      [["sheet", 1]],
    );
    // An order of three takes three times as many.
    assert.deepEqual(lines(drawing(parts), stock, 3), [["sheet", 3]]);
    assert.deepEqual(lines(drawing(), stock), []);
  });

  it("offers the sheets that it may have been, the one that it was laid onto first", () => {
    const stock = [
      record({ id: "small", width: 300, height: 200 }),
      record({ id: "large", width: 1200, height: 600 }),
      record({ id: "turned", width: 300, height: 600 }),
      record({ id: "other", material: { id: "slate", name: "Slate" } }),
      offcut("rest", 600, 300),
    ];
    assert.deepEqual(lines(drawing(parts), stock), [["turned,large,small", 1]]);
    const laid = drawing(parts, { stock: on(stock[0] as StockRecord) });
    assert.deepEqual(lines(laid, stock), [["small,turned,large", 1]]);
  });

  it("is the offcut that it was laid onto, and sheets for the plates after it", () => {
    const stock = [record(), ell];
    const laid = drawing([part("a", 5, 100, 40, 30)], { stock: on(ell) });
    const plan = bookOut(laid, stock, { library });
    assert.deepEqual(plan.lines, [{ records: [ell], count: 1 }]);
    assert.equal(plan.rests[0]?.outline?.length, 2);
    assert.deepEqual(
      lines({ ...drawing(two, { plates: 2 }), stock: on(ell) }, stock),
      [
        ["ell", 1],
        ["sheet", 1],
      ],
    );
    // An offcut that is gone meanwhile is no line, and its plate a sheet.
    assert.deepEqual(lines(laid, [record()]), [["sheet", 1]]);
  });

  it("is the blank of the drawing, one for each plate", () => {
    const blank = {
      id: "slate",
      name: "Schiefer",
      kind: "flat",
      width: 600,
      height: 300,
    } as DocumentBlank;
    const stock = [
      record(),
      record({
        id: "slates",
        kind: "blank",
        blank: { id: "slate", name: "Schiefer" },
      }),
    ];
    const plan = bookOut(drawing(parts, { blank }), stock, {
      library,
      times: 2,
    });
    assert.deepEqual(plan, {
      lines: [{ records: [stock[1]], count: 2 }],
      rests: [],
    });
    assert.deepEqual(
      bookOut(drawing(parts, { blank }), [record()], { library }),
      { lines: [], rests: [], unknown: { name: "Schiefer" } },
    );
  });

  it("says what the stock has no record of, and leaves nothing of what nobody knows", () => {
    const none = bookOut(drawing(parts), [], { library });
    assert.deepEqual(none.unknown, { name: "Pappel" });
    // What is left of it can go into the stock all the same.
    assert.equal(none.rests.length, 1);
    const { material: _, ...unknown } = drawing(parts);
    assert.deepEqual(bookOut(unknown, [], { library }), {
      lines: [],
      rests: [],
    });
  });
});

describe("the stock after a job is booked out", () => {
  const book = (document: Document, stock: StockRecord[], choice: object) =>
    booked(document, stock, { take: [], keep: [], ...choice }, library, NOW);

  it("has fewer sheets and the rest as an offcut of the same material, for its share of the price", () => {
    const sheet = record({ price: 4.5 });
    const { changed, gone, offcuts } = book(drawing(parts), [sheet], {
      take: [{ id: "sheet", count: 1 }],
      keep: [{ plate: 0, place: " Regal 3 " }],
      why: " Auftrag Sommer ",
    });
    assert.deepEqual(gone, []);
    assert.deepEqual(
      changed.map(({ count, bookings }) => [count, bookings?.[0]]),
      [[4, { at: NOW, by: -1, count: 4, why: "Auftrag Sommer" }]],
    );
    const [rest] = offcuts;
    assert.equal(rest?.outline?.length, 2);
    assert.deepEqual(
      { ...rest, outline: undefined },
      {
        kind: "offcut",
        material: sheet.material,
        width: 600,
        height: 300,
        outline: undefined,
        thickness: 3,
        count: 1,
        price: 4.44,
        place: "Regal 3",
        since: NOW,
        bookings: [{ at: NOW, by: 1, count: 1, why: "Auftrag Sommer" }],
      },
    );
  });

  it("has only the largest rectangle of a rest where it was cut off square", () => {
    const { offcuts } = book(drawing(parts), [], {
      keep: [{ plate: 0, square: true }],
    });
    const [rest] = offcuts;
    assert.equal(rest?.outline, undefined);
    // Of the material of the drawing, as thick as the library has it, without a price.
    assert.deepEqual(rest?.material, { id: "poplar-3", name: "Pappel" });
    assert.deepEqual(
      [rest?.thickness, rest?.price, rest?.place, rest?.bookings],
      [3, undefined, undefined, [{ at: NOW, by: 1, count: 1 }]],
    );
    const own = book(
      drawing(parts, { material: { id: "own-oak", name: "Eiche" } }),
      [],
      { keep: [{ plate: 0 }] },
    );
    assert.equal(own.offcuts[0]?.thickness, undefined);
  });

  it("has an offcut no more that was used up, and what is left of it anew", () => {
    const laid = drawing([part("a", 5, 100, 40, 30)], { stock: on(ell) });
    const { changed, gone, offcuts } = book(laid, [ell, record()], {
      take: [{ id: "ell", count: 1 }],
      keep: [{ plate: 0 }],
    });
    assert.deepEqual([changed, gone], [[], [ell]]);
    assert.equal(offcuts[0]?.width, 200);
    assert.equal(offcuts[0]?.price, 0.45);
    // The rest of the second plate is one of the sheet, whose price it shares.
    const both = book(
      { ...drawing(two, { plates: 2 }), stock: on(ell) },
      [ell, record({ price: 4.5 })],
      {
        take: [
          { id: "ell", count: 1 },
          { id: "sheet", count: 1 },
        ],
        keep: [{ plate: 1 }],
      },
    );
    assert.equal(both.offcuts[0]?.price, 4.44);
    const alone = book(
      { ...drawing(two, { plates: 2 }), stock: on(ell) },
      [ell],
      { take: [{ id: "ell", count: 1 }], keep: [{ plate: 1 }] },
    );
    assert.equal(alone.offcuts.length, 1);
  });

  it("stays as it is for what is gone, nothing taken or a rest that there isn't", () => {
    const sheet = record({ count: 0 });
    const { changed, gone, offcuts } = book(drawing(parts), [sheet], {
      take: [
        { id: "sheet", count: 2 },
        { id: "sheet", count: 0 },
        { id: "gone", count: 1 },
      ],
      keep: [{ plate: 7 }],
      why: " ",
    });
    assert.deepEqual([changed, gone, offcuts], [[], [], []]);
    // Nothing that is left goes into the stock unless the user keeps it.
    const plain = book(drawing(parts), [record()], {
      take: [{ id: "sheet", count: 1 }],
    });
    assert.deepEqual([plain.changed[0]?.count, plain.offcuts], [4, []]);
    const { material: _, ...unknown } = drawing(parts);
    assert.deepEqual(book(unknown, [], { keep: [{ plate: 0 }] }).offcuts, []);
  });

  it("takes a record that is named twice as often as both say, and keeps each rest once", () => {
    const twice = book(drawing(parts), [record()], {
      take: [
        { id: "sheet", count: 1 },
        { id: "sheet", count: 2 },
      ],
      keep: [{ plate: 0, place: "Regal 1" }, { plate: 0 }],
    });
    assert.deepEqual(
      twice.changed.map(({ count }) => count),
      [2],
    );
    assert.deepEqual(
      twice.offcuts.map(({ place }) => place),
      ["Regal 1"],
    );
  });

  it("is written to the shelf, each new offcut with an id of its own", () => {
    const written: string[] = [];
    const shelf = {
      save: (raw: StockRecord) => {
        written.push(`save ${raw.kind} ${raw.id.length}`);
        return raw;
      },
      remove: (id: string) => {
        written.push(`remove ${id}`);
        return true;
      },
    } as unknown as StockShelf;
    const { id: _, ...rest } = offcut("new", 90, 60);
    const kept = keepBooked(shelf, {
      changed: [record()],
      gone: [ell],
      offcuts: [rest],
    });
    assert.deepEqual(written, ["save sheet 5", "remove ell", "save offcut 36"]);
    assert.equal(kept[0]?.width, 90);
  });
});

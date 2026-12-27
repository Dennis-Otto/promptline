/** The records of the stock: what is taken of a file or a form, their names, sizes, numbers and what is to be bought again. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type BlankRecord,
  blankFrom,
} from "../src/shared/blanks/blank-record.ts";
import {
  blankOf,
  buyingList,
  cornered,
  counted,
  inOrder,
  KEPT_BOOKINGS,
  MAX_COUNT,
  missing,
  recordArea,
  recordKept,
  type StockRecord,
  stockFound,
  stockFrom,
  stockName,
  stockNamed,
  stockSize,
  toBuy,
} from "../src/shared/stock/stock-record.ts";
import { ELL, NOW, offcut, record, words } from "./stock-scenes.ts";

const glass = blankFrom({
  id: "glass",
  name: "Weinglas 350 ml",
  kind: "cup",
  width: 100,
  height: 95,
  cup: { top: 64, bottom: 80 },
  supplier: "Glas Muster",
  article: "WG-350",
  link: "https://example.org/wg-350",
}) as BlankRecord;

const count = (more: object = {}) =>
  record({
    id: "glasses",
    kind: "blank",
    blank: { id: "glass", name: "Weinglas" },
    count: 2,
    least: 6,
    ...more,
  });

const by = { ...words, blanks: [glass] };

describe("a record of the stock from a file, a call or the window", () => {
  it("keeps what is right of a sheet and leaves out what isn't", () => {
    assert.deepEqual(
      stockFrom({
        id: "a",
        kind: "sheet",
        name: "  Pappel vom Baumarkt ",
        material: { id: "poplar-3", name: "Pappel " },
        width: 600.004,
        height: 300,
        thickness: 3,
        count: 4.6,
        least: 2,
        price: 4.499,
        place: " Regal 2 ",
        since: "2026-11-03",
        colour: "red",
        bookings: [
          { at: NOW, by: -1, count: 4, why: " Auftrag " },
          { at: NOW, by: 2, count: 5, why: 7 },
          { at: "never", by: 1, count: 1 },
          { at: NOW, by: "one", count: 1 },
          { at: NOW, by: 1, count: -1 },
          null,
        ],
      }),
      {
        id: "a",
        kind: "sheet",
        width: 600,
        height: 300,
        count: 5,
        name: "Pappel vom Baumarkt",
        material: { id: "poplar-3", name: "Pappel" },
        thickness: 3,
        least: 2,
        price: 4.5,
        place: "Regal 2",
        since: "2026-11-03T00:00:00.000Z",
        bookings: [
          { at: NOW, by: -1, count: 4, why: "Auftrag" },
          { at: NOW, by: 2, count: 5 },
        ],
      },
    );
    assert.deepEqual(
      stockFrom({
        id: "a",
        kind: "sheet",
        name: "",
        material: { id: "poplar-3", name: "Pappel" },
        blank: { id: "glass", name: "Weinglas" },
        width: 600,
        height: 300,
        thickness: -3,
        count: "many",
        least: 0,
        price: 0,
        place: 7,
        since: "soon",
        outline: [ELL],
        bookings: "none",
      }),
      {
        id: "a",
        kind: "sheet",
        width: 600,
        height: 300,
        count: 0,
        material: { id: "poplar-3", name: "Pappel" },
      },
    );
  });

  it("is none without its id, its kind, its size or what it is of", () => {
    const good = { ...record() };
    for (const wrong of [
      null,
      { ...good, id: "a b" },
      { ...good, id: 7 },
      { ...good, kind: "box" },
      { ...good, width: 0 },
      { ...good, height: "300" },
      { ...good, material: undefined },
      { ...good, material: { id: "poplar-3" } },
      { ...good, kind: "blank" },
      { ...good, kind: "blank", blank: { id: "a b", name: "Glas" } },
      { ...good, kind: "blank", blank: { id: 7, name: "Glas" } },
      { ...good, kind: "blank", blank: { id: "glass", name: " " } },
    ]) {
      assert.equal(stockFrom(wrong), null, JSON.stringify(wrong));
    }
  });

  it("counts an offcut as one and gives its outline from the corner of its box", () => {
    const ell = offcut("rest", 1, 1, {
      count: 7,
      least: 3,
      outline: [ELL.map(([x, y]) => [x + 10, y + 20])],
    });
    assert.deepEqual(
      [ell.count, ell.least, ell.width, ell.height],
      [1, undefined, 200, 150],
    );
    assert.deepEqual(ell.outline, [ELL]);
    assert.equal(recordArea(ell), 200 * 150 - 120 * 90);
    // An outline that is just its rectangle is none.
    const plain = offcut("plain", 1, 1, {
      outline: [
        [
          [0, 0],
          [90, 0],
          [90, 40],
          [0, 40],
        ],
      ],
    });
    assert.equal(plain.outline, undefined);
    assert.deepEqual([plain.width, plain.height], [90, 40]);
    assert.equal(recordArea(plain), 3600);
    // A line has no area, so the size given counts.
    const line = offcut("line", 70, 50, {
      outline: [
        [
          [0, 0],
          [9, 0],
          [4, 0],
        ],
      ],
    });
    assert.deepEqual([line.outline, line.width], [undefined, 70]);
  });

  it("knows a tilted square from its box, and a rectangle with a hole", () => {
    assert.ok(
      cornered([
        [
          [10, 0],
          [20, 10],
          [10, 20],
          [0, 10],
        ],
      ]).outline,
    );
    const hole = [
      [30, 30],
      [40, 30],
      [40, 40],
    ] as const;
    const box = [
      [0, 0],
      [90, 0],
      [90, 80],
      [0, 80],
    ] as const;
    assert.equal(cornered([box, hole]).outline?.length, 2);
  });
});

describe("what a record goes by", () => {
  it("is its own name, that of its blank or its material as they are now, and what it kept else", () => {
    assert.equal(stockName(record(), words), "Poplar plywood 3 mm");
    assert.equal(
      stockName(record(), { ...words, locale: "de" }),
      "Pappelsperrholz 3 mm",
    );
    assert.equal(
      stockName(record({ name: "Restposten" }), words),
      "Restposten",
    );
    assert.equal(stockName(record(), { ...words, library: [] }), "Pappel");
    assert.equal(stockName(count(), by), "Weinglas 350 ml");
    assert.equal(stockName(count(), words), "Weinglas");
    assert.equal(blankOf(count(), by.blanks), glass);
    assert.equal(blankOf(record(), by.blanks), undefined);
  });

  it("says its size, a blank as its shelf does", () => {
    assert.equal(
      stockSize(record({ width: 600.5 }), words),
      "600.5 × 300 × 3 mm",
    );
    assert.equal(
      stockSize(record({ thickness: undefined }), words),
      "600 × 300 mm",
    );
    assert.equal(stockSize(count(), by), "Ø 64/80 × 95 mm");
    assert.equal(stockSize(count(), words), "");
  });

  it("lists sheets, blanks and offcuts, by their names and the smaller first", () => {
    const list = [
      offcut("big", 200, 100),
      offcut("small", 90, 60),
      count(),
      record(),
      record({ id: "ten", name: "Pappel 10" }),
      record({ id: "nine", name: "Pappel 9" }),
    ];
    assert.deepEqual(
      inOrder(list, by).map(({ id }) => id),
      ["nine", "ten", "sheet", "glasses", "small", "big"],
    );
  });

  it("is found by each word of its name, kind, size, material or place", () => {
    const list = [
      record({ place: "Regal 2" }),
      offcut("rest", 90, 60),
      count(),
    ];
    const found = (typed: string) =>
      stockFound(list, by, typed).map(({ id }) => id);
    assert.deepEqual(found(""), ["sheet", "rest", "glasses"]);
    assert.deepEqual(found("regal pappel"), ["sheet"]);
    assert.deepEqual(found("OFFCUT 90"), ["rest"]);
    assert.deepEqual(found("weinglas"), ["glasses"]);
    assert.deepEqual(found("birch"), []);
  });

  it("is meant by its id or its name, and by none that several have", () => {
    const list = [record(), count(), offcut("rest", 90, 60)];
    assert.equal(stockNamed(list, by, "rest")?.id, "rest");
    assert.equal(stockNamed(list, by, "Weinglas 350 ml")?.id, "glasses");
    assert.equal(stockNamed(list, by, "Poplar plywood 3 mm"), null);
  });
});

describe("the number of a record", () => {
  it("changes with a booking that says when, how many and what for", () => {
    const less = counted(record(), 3, NOW, " Auftrag Sommer ");
    assert.equal(less.count, 3);
    assert.deepEqual(less.bookings, [
      { at: NOW, by: -2, count: 3, why: "Auftrag Sommer" },
    ]);
    const more = counted(less, 9.4, NOW);
    assert.deepEqual(more.bookings, [
      { at: NOW, by: 6, count: 9 },
      { at: NOW, by: -2, count: 3, why: "Auftrag Sommer" },
    ]);
  });

  it("stays within its bounds, and is no booking where it stays the same", () => {
    const five = record();
    assert.equal(counted(five, -4, NOW).count, 0);
    assert.equal(counted(five, 1e9, NOW).count, MAX_COUNT);
    assert.equal(counted(five, 5.2, NOW), five);
    const rest = offcut("rest", 90, 60);
    assert.equal(counted(rest, 3, NOW), rest);
  });

  it("keeps the last bookings only", () => {
    let kept: StockRecord = record({ count: 0 });
    for (let at = 1; at <= KEPT_BOOKINGS + 5; at += 1) {
      kept = counted(kept, at, NOW);
    }
    assert.equal(kept.bookings?.length, KEPT_BOOKINGS);
    assert.equal(kept.bookings?.[0]?.count, KEPT_BOOKINGS + 5);
  });

  it("warns below its lowest number, with a list to buy", () => {
    const list = [count(), record({ least: 5 }), record({ id: "b", least: 9 })];
    assert.deepEqual(list.map(missing), [4, 0, 4]);
    assert.equal(missing(offcut("rest", 90, 60)), 0);
    assert.deepEqual(
      toBuy(list, by).map(({ id }) => id),
      ["b", "glasses"],
    );
    assert.equal(
      buyingList(list, by),
      [
        "4 × Poplar plywood 3 mm, 600 × 300 × 3 mm, 5 left, at least 9",
        "4 × Weinglas 350 ml, Ø 64/80 × 95 mm, Glas Muster WG-350, https://example.org/wg-350, 2 left, at least 6",
      ].join("\n"),
    );
    assert.equal(buyingList([record()], by), "");
  });
});

describe("a record as the user keeps it", () => {
  it("is new with the time that it came", () => {
    const { since, bookings } = recordKept(null, record(), NOW) as StockRecord;
    assert.equal(since, NOW);
    assert.equal(bookings, undefined);
    assert.equal(recordKept(null, { id: "a" }, NOW), null);
  });

  it("keeps its bookings in place of another, one more where its number changed", () => {
    const before = counted(record({ since: "2026-11-03" }), 4, NOW, "Auftrag");
    const kept = recordKept(
      before,
      { ...before, count: 10, bookings: [], since: undefined },
      NOW,
    ) as StockRecord;
    assert.equal(kept.count, 10);
    assert.equal(kept.since, "2026-11-03T00:00:00.000Z");
    assert.deepEqual(
      kept.bookings?.map(({ by }) => by),
      [6, -1],
    );
    // A form that opened with 5 of them, of which one was booked out meanwhile: what the
    // user left alone stays as it is by now, and what they changed changes from there.
    const alone = recordKept(before, { ...before, count: 5 }, NOW, 5);
    assert.deepEqual(
      [alone?.count, alone?.bookings?.length],
      [4, before.bookings?.length],
    );
    assert.equal(recordKept(before, { ...before, count: 7 }, NOW, 5)?.count, 6);
    // Another kind of thing begins to count anew.
    const other = recordKept(
      before,
      { ...before, kind: "offcut" },
      NOW,
    ) as StockRecord;
    assert.deepEqual([other.kind, other.count], ["offcut", 1]);
  });
});

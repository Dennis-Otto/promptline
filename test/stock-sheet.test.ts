/** The markup and the forms of the sheet of the stock, its small drawings, and what the inspector says of it. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { shapePicture, stockPicture } from "../src/renderer/stock-picture.ts";
import {
  afterText,
  bookAfter,
  bookChoiceOf,
  offeredShapes,
  readStockForm,
  SEARCH_FROM,
  type StockDraft,
  stockBookHtml,
  stockDraftOf,
  stockFields,
  stockFitHtml,
  stockFormHtml,
  stockListHtml,
  stockRowsHtml,
} from "../src/renderer/stock-sheet.ts";
import {
  type BlankRecord,
  blankFrom,
} from "../src/shared/blanks/blank-record.ts";
import type { BookPlan } from "../src/shared/stock/book-out.ts";
import type { Rest } from "../src/shared/stock/rest.ts";
import type { StockRecord } from "../src/shared/stock/stock-record.ts";
import { asItLies } from "../src/shared/stock/take-stock.ts";
import { drawing, ELL, NOW, offcut, record, words } from "./stock-scenes.ts";

const slate = blankFrom({
  id: "slate",
  name: "Schiefer <rund>",
  kind: "flat",
  width: 100,
  height: 100,
}) as BlankRecord;

const de = { ...words, locale: "de", blanks: [slate] } as const;

const slates = record({
  id: "slates",
  kind: "blank",
  blank: { id: "slate", name: "Schiefer" },
  count: 2,
  least: 5,
});

const ell = offcut("ell", 200, 150, {
  outline: [ELL],
  place: "Regal 2",
  since: "2026-11-03",
});

const times = (html: string, what: string) => html.split(what).length - 1;

describe("the small drawing of a record", () => {
  it("is its outline with the parts on it, and a blank as its shelf draws it", () => {
    const picture = shapePicture(ell, [
      [
        [5, 5],
        [9.96, 5],
        [9, 9],
      ],
    ]);
    assert.match(picture, /viewBox="-8 -8 216 166"/);
    assert.match(picture, /class="stock-parts" d="M5 5L10 5L9 9Z"/);
    assert.doesNotMatch(stockPicture(record(), []), /stock-parts/);
    assert.match(stockPicture(record(), []), /M0 0L600 0L600 300L0 300Z/);
    assert.notEqual(stockPicture(slates, [slate]), stockPicture(slates, []));
  });
});

describe("the list of the stock", () => {
  it("has its buttons, those for the drawing only where something is drawn", () => {
    const empty = stockListHtml({ count: 0, drawn: false }, de);
    assert.equal(times(empty, " disabled"), 2);
    assert.match(empty, /name="stock-find"[^>]* hidden>/);
    assert.match(empty, /data-stock-act="new-offcut">Rest</);
    const full = stockListHtml({ count: SEARCH_FROM, drawn: true }, de);
    assert.equal(times(full, " disabled"), 0);
    assert.doesNotMatch(full, /name="stock-find"[^>]* hidden>/);
  });

  it("shows each record below its kind, with its number and where it lies", () => {
    const html = stockRowsHtml(
      [ell, record({ count: 0 }), slates],
      "",
      de,
      "ell",
    );
    assert.ok(html.indexOf(">Platten<") < html.indexOf(">Rohlinge<"));
    assert.ok(html.indexOf(">Rohlinge<") < html.indexOf(">Reste<"));
    assert.match(html, /200 × 150 × 3 mm · Regal 2 · seit 3\. Nov\. 2026/);
    assert.match(html, /Schiefer &lt;rund&gt;/);
    assert.equal(times(html, "stock-row chosen"), 1);
    // None of none can go, and an offcut is no number at all.
    assert.match(html, /data-stock-less="sheet"[^>]* disabled>/);
    assert.doesNotMatch(html, /data-stock-less="ell"/);
    // What is to be bought again stands above.
    assert.match(html, /stock-buy"><span>Nachkaufen: 3 × Schiefer/);
    assert.match(html, /stock-count low/);
    const english = stockRowsHtml([ell], "", words, null);
    assert.match(english, /since 3 Nov 2026/);
    assert.doesNotMatch(english, /stock-buy|chosen/);
  });

  it("says so where there is nothing, or nothing with the words typed", () => {
    assert.match(stockRowsHtml([], "", de, null), /Noch nichts im Lager/);
    const none = stockRowsHtml([ell], "birke", de, null);
    assert.match(none, /blank-note/);
    assert.doesNotMatch(none, /Noch nichts im Lager/);
  });
});

describe("the form of a record", () => {
  const offer = { currency: "EUR", shapes: [], counted: ["slate"] };

  it("asks a sheet for its material, its size and its number, the rest folded away", () => {
    const html = stockFormHtml(
      record({ width: 600.5, price: 4.5, name: 'Mit "Astloch"' }),
      de,
      offer,
    );
    assert.match(html, /<option value="poplar-3" selected/);
    assert.match(html, /name="width" value="600,5"/);
    assert.match(html, /name="price" value="4,50?"/);
    assert.match(html, /name="count" value="5"/);
    assert.match(html, /name="name" value="Mit &quot;Astloch&quot;"/);
    assert.doesNotMatch(html, /stock-bookings|data-stock-shape/);
    // A new one begins with one of it.
    const fresh = stockFormHtml({ kind: "sheet" }, words, offer);
    assert.match(fresh, /name="count" value="1"/);
    assert.match(fresh, /name="width" value=""/);
    const counted = stockFormHtml(
      { id: "a", kind: "sheet", width: 1.5 },
      words,
      offer,
    );
    assert.match(counted, /name="count" value="0"/);
    assert.match(counted, /name="width" value="1.5"/);
  });

  it("asks a count for a blank that isn't counted yet, or its own", () => {
    const html = stockFormHtml(slates, de, offer);
    assert.match(html, /<option value="slate" selected>/);
    assert.doesNotMatch(html, /name="width"|name="price"|name="name"/);
    const other = stockFormHtml({ kind: "blank" }, de, offer);
    assert.doesNotMatch(other, /<option value="slate"/);
    const open = stockFormHtml({ kind: "blank" }, de, {
      ...offer,
      counted: [],
    });
    assert.match(open, /<option value="slate">/);
  });

  it("offers an offcut the outlines there are, and names its own", () => {
    const shapes = offeredShapes(
      [{ width: 90, height: 60 }],
      [
        {
          plate: 0,
          width: 200,
          height: 150,
          outline: [ELL],
          largest: { width: 200, height: 60 },
        },
      ],
      { width: 30, height: 20 },
    );
    assert.deepEqual(
      shapes.map(({ from, width }) => [from, width]),
      [
        ["rest", 200],
        ["photo", 90],
        ["selection", 30],
      ],
    );
    assert.deepEqual(offeredShapes([], [], null), []);
    const html = stockFormHtml(
      {
        ...ell,
        bookings: [
          { at: NOW, by: 1, count: 1, why: "Auftrag <A>" },
          { at: NOW, by: -2, count: 0 },
        ],
      },
      de,
      { ...offer, shapes },
    );
    assert.equal(times(html, "data-stock-shape="), 3);
    assert.match(html, /200 × 150 mm<\/span>.*data-stock-act="drop-outline"/);
    assert.doesNotMatch(html, /name="width"|name="count"/);
    assert.match(html, /name="since" value="2026-11-03"/);
    assert.match(html, /\+1 → 1<\/span><span>Auftrag &lt;A&gt;/);
    assert.match(html, /−2 → 0<\/span><span>von Hand/);
    // A material that the library has no more keeps its name.
    const gone = stockFormHtml(
      { kind: "offcut", material: { id: "own-oak", name: "Eiche" } },
      words,
      offer,
    );
    assert.match(gone, /Eiche/);
  });

  it("is read into a record, or says why not", () => {
    const fields = stockFields(
      Object.entries({
        material: "poplar-3",
        width: " 600 ",
        height: "300,5",
        thickness: "3",
        count: "5",
        least: "",
        price: "4,50",
        place: "Regal 2",
        name: "",
        since: "",
      }),
    );
    const sheet: StockDraft = { kind: "sheet" };
    const read = (more: object = {}, before = sheet) =>
      readStockForm({ ...fields, ...more }, before, de);
    const kept = read() as StockRecord;
    assert.deepEqual(
      [kept.material?.name, kept.height, kept.price, kept.count, kept.place],
      ["Pappelsperrholz 3 mm", 300.5, 4.5, 5, "Regal 2"],
    );
    assert.match(read({ material: "" }) as string, /Material/);
    assert.match(read({ width: "" }) as string, /mm/);
    assert.equal(read({ count: "5,5" }), read({ count: "" }));
    assert.equal(read({ count: "1000000" }), read({ count: "" }));
    assert.match(read({ count: "viele" }) as string, /Zahl|Anzahl/);
    assert.match(read({ price: "umsonst" }) as string, /Preis/);
    assert.match(read({ blank: "" }, { kind: "blank" }) as string, /Rohling/);
    const count = read({ blank: "slate", price: "" }, slates) as StockRecord;
    assert.deepEqual([count.id, count.blank?.name], ["slates", slate.name]);
    // An offcut needs no number, and keeps the outline that it took.
    const rest = read({ count: "", width: "1" }, ell) as StockRecord;
    assert.deepEqual([rest.width, rest.count], [200, 1]);
    // Its material stays where the library has it no more.
    const own = record({ material: { id: "own-oak", name: "Eiche" } });
    assert.equal(
      (read({ material: "own-oak" }, own) as StockRecord).material?.name,
      "Eiche",
    );
    assert.equal(
      stockDraftOf({ ...fields, material: "gone" }, own, de).material,
      undefined,
    );
    assert.equal(stockDraftOf({}, sheet, de).width, undefined);
  });
});

describe("the offcuts that take the drawing", () => {
  const fit = { id: "ell", turned: true, parts: [] };
  const look = { at: 1, of: 2, running: false, fits: [fit], sheets: [] };
  const html = (more: object) =>
    stockFitHtml(
      { ...look, ...more },
      [ell, record({ count: 4 }), offcut("b", 90, 60)],
      de,
      asItLies,
    );

  it("show as they are found, with the parts on them", () => {
    const running = html({ running: true });
    assert.match(running, /class="ring"/);
    assert.match(running, /Rest 1 von 2/);
    assert.match(running, /data-stock="ell"/);
    assert.match(html({}), /Auf diesen passen alle Teile/);
    // It lies turned, as its picture shows it.
    assert.match(html({}), /viewBox="-8 -8 166 216"/);
    const both = html({ fits: [fit, { ...fit, id: "b", turned: false }] });
    assert.match(both, /Auf diese 2 passen/);
    assert.equal(times(both, 'stock-fit"'), 2);
  });

  it("say plainly where none does, with a sheet in their place", () => {
    const none = html({ fits: [], sheets: [record({ count: 4 })] });
    assert.match(none, /4 da/);
    assert.match(none, /data-stock="sheet"/);
    assert.notEqual(none, html({ fits: [], sheets: [], of: 1 }));
    assert.match(html({ fits: [], of: 0 }), /blank-note/);
    // One that is gone meanwhile is none.
    assert.doesNotMatch(
      html({ fits: [{ ...fit, id: "gone" }] }),
      /data-stock=/,
    );
    const waiting = html({ fits: [], running: true });
    assert.doesNotMatch(waiting, /blank-note|stock-fits/);
  });
});

describe("what booking a job out changes", () => {
  const rest: Rest = {
    plate: 0,
    width: 600,
    height: 300,
    outline: [ELL],
    largest: { width: 400, height: 300 },
  };
  const plan: BookPlan = {
    lines: [
      { records: [ell], count: 1 },
      { records: [record(), record({ id: "b", count: 0 })], count: 2 },
    ],
    rests: [rest, { ...rest, plate: 1, outline: undefined }],
  };

  it("shows a line for each record and each rest, to be changed before", () => {
    const html = stockBookHtml(plan, de, 'Auftrag "A"');
    assert.match(html, /name="take-0" value="1" checked/);
    assert.match(html, /<select name="which-1"/);
    assert.match(html, /name="take-1" value="2"/);
    assert.match(html, /name="keep-0"/);
    assert.match(html, /400 × 300 mm/);
    // A rest that is a rectangle has no smaller one to choose.
    assert.equal(times(html, 'value="square"'), 1);
    assert.match(html, /name="place"[^>]*value="Regal 2"/);
    assert.match(html, /name="why"[^>]*value="Auftrag &quot;A&quot;"/);
    assert.match(html, /data-stock-act="book-now"/);
    assert.equal(times(html, "Platte 1") + times(html, "Platte 2"), 2);
    const one = stockBookHtml(
      { lines: [{ records: [record()], count: 1 }], rests: [rest] },
      de,
      "",
    );
    assert.match(one, /type="hidden" name="which-0" value="sheet"/);
    assert.match(one, /name="place"[^>]*value=""/);
    assert.doesNotMatch(one, /Platte 1/);
  });

  it("says where the stock knows nothing of it, with nothing to book", () => {
    const none = stockBookHtml({ lines: [], rests: [] }, de, "");
    assert.doesNotMatch(none, /book-now|name="why"/);
    const unknown = stockBookHtml(
      { lines: [], rests: [rest], unknown: { name: "Pappel" } },
      de,
      "",
    );
    assert.match(unknown, /Pappel/);
    assert.match(unknown, /book-now/);
    assert.doesNotMatch(unknown, /name="take-0"/);
  });

  it("reckons the numbers after it as the fields change", () => {
    const after = (fields: Record<string, string>) =>
      bookAfter(plan, fields).map(({ record: { id }, after }) => [id, after]);
    assert.deepEqual(after({ "take-0": "1", "take-1": "2" }), [
      ["ell", 0],
      ["sheet", 3],
    ]);
    assert.deepEqual(after({ "which-1": "b", "take-1": "2" }), [
      ["ell", 1],
      ["b", -2],
    ]);
    assert.deepEqual(after({ "take-1": "-2" })[1], ["sheet", 5]);
    assert.equal(afterText({ record: record(), after: 3 }, de), "5 → 3");
    assert.match(afterText({ record: record(), after: -1 }, de), /5/);
  });

  it("is what the user chose", () => {
    assert.deepEqual(
      bookChoiceOf(plan, {
        "take-0": "1",
        "which-1": "b",
        "take-1": "2",
        "keep-0": "square",
        "keep-1": "none",
        place: "Regal 3",
        why: "Auftrag",
      }),
      {
        take: [
          { id: "ell", count: 1 },
          { id: "b", count: 2 },
        ],
        keep: [{ plate: 0, place: "Regal 3", square: true }],
        why: "Auftrag",
      },
    );
    const { keep } = bookChoiceOf(plan, { "keep-1": "whole" });
    assert.deepEqual(keep, [{ plate: 1, place: undefined, square: false }]);
  });
});

describe("the stock in the inspector and in the history", () => {
  it("is what the drawing is cut from, with what to do with it", () => {
    const acts = (more: object = {}) => {
      const document = drawing([], more);
      const { stock } = inspect(document, [], () => null, "de");
      assert.match(
        inspectorHtml(
          inspect(document, [], () => null, "de"),
          "de",
        ),
        /data-act="stock-book"/,
      );
      return [
        stock?.title,
        stock?.rows
          .flat()
          .map(({ act }) => act)
          .join(),
      ];
    };
    assert.deepEqual(acts(), ["Lager", "stock,stock-book,stock-fit"]);
    const stock = {
      id: "sheet",
      kind: "sheet",
      name: "Poplar plywood 3 mm",
      width: 600,
      height: 300,
      material: "poplar-3",
    };
    assert.deepEqual(acts({ stock }), [
      "Platte: Pappelsperrholz 3 mm",
      "stock,stock-book,stock-fit,leave-stock",
    ]);
    assert.equal(
      acts({ stock: { ...stock, kind: "offcut", name: "Eck" } })[0],
      "Rest: Eck",
    );
  });

  it("names its steps in German", () => {
    assert.equal(
      stepLabel("Lay onto the sheet Pappel", "de"),
      "Auf Platte „Pappel“ legen",
    );
    assert.equal(
      stepLabel("Lay onto the offcut Eck", "de"),
      "Auf Rest „Eck“ legen",
    );
    assert.equal(
      stepLabel("Cut from the stock no more: Eck", "de"),
      "„Eck“ lösen",
    );
  });
});

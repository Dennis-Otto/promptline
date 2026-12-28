/** The tools of the agent for the user's stock, and the short questions about it that the chat answers by itself. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RecordStore } from "../src/main/library/record-store.ts";
import { stockAnswer, stockRequestOf } from "../src/main/local-stock.ts";
import { localAnswer } from "../src/main/local-turn.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inProcessThread, Nesting } from "../src/main/nesting.ts";
import {
  type BlankRecord,
  blankFrom,
} from "../src/shared/blanks/blank-record.ts";
import { History } from "../src/shared/document/history.ts";
import type { Document } from "../src/shared/document/model.ts";
import {
  type StockRecord,
  stockFrom,
} from "../src/shared/stock/stock-record.ts";
import { drawing, ELL, offcut, part, record, words } from "./stock-scenes.ts";

const slate = blankFrom({
  id: "slate",
  name: "Schiefer Probe",
  kind: "flat",
  width: 100,
  height: 60,
}) as BlankRecord;

const slates = record({
  id: "slates",
  kind: "blank",
  blank: { id: "slate", name: "Schiefer Probe" },
  count: 2,
  least: 5,
});

const ell = offcut("ell", 200, 150, { outline: [ELL], place: "Regal 2" });

const parts = [part("a", 10, 10, 60, 40), part("b", 80, 10, 60, 40)];

function space(
  records: readonly StockRecord[] = [record(), slates, ell],
  document: Document = drawing(parts),
  more: Partial<Workspace> = {},
) {
  const stock = new RecordStore("stock", null, stockFrom);
  for (const each of records) {
    stock.save(each);
  }
  const blanks = new RecordStore("blanks", null, blankFrom);
  blanks.save(slate);
  const history = new History(document);
  const workspace: Workspace = {
    history,
    client: "Test agent",
    changed: () => {},
    stock,
    blanks,
    ...more,
  };
  // biome-ignore lint/suspicious/noExplicitAny: each tool answers with its own fields.
  const call = async (name: string, args: object = {}): Promise<any> => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(workspace, args as never);
  };
  return { workspace, history, stock, call };
}

describe("the tools for the stock", () => {
  it("list what there is, what is to be bought again and what the drawing is cut from", async () => {
    const { call } = space();
    const { stock, buyList, drawing: on } = await call("list_stock");
    assert.deepEqual(
      stock.map(({ id, name }: StockRecord) => [id, name]),
      [
        ["sheet", "Poplar plywood 3 mm"],
        ["slates", "Schiefer Probe"],
        ["ell", "Poplar plywood 3 mm"],
      ],
    );
    assert.equal(stock[1].blank, "slate");
    assert.equal(stock[1].buy, 3);
    assert.equal(stock[1].size, "100 × 60 mm");
    // An outline is told as the largest rectangle that fits into it.
    assert.equal(stock[2].outline, undefined);
    assert.equal(stock[2].outlined, true);
    assert.ok(stock[2].largest.width >= 79);
    assert.match(buyList, /^3 × Schiefer Probe/);
    assert.equal(on, null);
    const found = await call("list_stock", { find: "regal" });
    assert.deepEqual(
      found.stock.map(({ id }: StockRecord) => id),
      ["ell"],
    );
  });

  it("say so where the client has no stock", async () => {
    const { call } = space([], drawing(), {
      stock: undefined,
      blanks: undefined,
    });
    await assert.rejects(call("list_stock"), /has no stock/);
    const { call: alone } = space([], drawing(), { blanks: undefined });
    assert.deepEqual((await alone("list_stock")).stock, []);
  });

  it("keep a sheet, whose thickness is that of its material, and more that came", async () => {
    const { call, stock } = space([]);
    const { record: kept } = await call("save_stock", {
      kind: "sheet",
      material: "poplar-3",
      width: 600,
      height: 300,
      count: 5,
      least: 2,
      price: 4.5,
      place: "Regal 2",
    });
    assert.deepEqual(
      [kept.size, kept.count, kept.least, kept.price, kept.place],
      ["600 × 300 × 3 mm", 5, 2, 4.5, "Regal 2"],
    );
    const more = await call("save_stock", { id: kept.id, add: 10 });
    assert.equal(more.record.count, 15);
    assert.equal(more.record.lastBooking.by, 10);
    assert.equal(more.record.place, "Regal 2");
    const less = await call("save_stock", {
      id: "Poplar plywood 3 mm",
      add: -99,
      least: 0,
      price: 0,
    });
    assert.deepEqual(
      [less.record.count, less.record.least, less.record.price],
      [0, undefined, undefined],
    );
    // Another material brings its own thickness.
    const { record: other } = await call("save_stock", {
      id: kept.id,
      material: "poplar-6",
    });
    assert.equal(other.thickness, 6);
    assert.equal(stock.list().length, 1);
    const { record: added } = await call("save_stock", {
      kind: "sheet",
      material: "acrylic-3",
      width: 300,
      height: 300,
      add: 3,
      thickness: 4,
      name: "Acryl Restposten",
    });
    assert.deepEqual(
      [added.count, added.thickness, added.name],
      [3, 4, "Acryl Restposten"],
    );
  });

  it("count a blank once", async () => {
    const { call } = space([]);
    const { record: kept } = await call("save_stock", {
      kind: "blank",
      blank: "Schiefer Probe",
    });
    assert.deepEqual([kept.count, kept.blank], [1, "slate"]);
    await assert.rejects(
      call("save_stock", { kind: "blank", blank: "slate", count: 3 }),
      /counts Schiefer Probe already: give its id/,
    );
    const again = await call("save_stock", {
      id: kept.id,
      blank: "slate",
      count: 3,
    });
    assert.equal(again.record.count, 3);
  });

  it("keep an offcut by a size, the photo, what the drawing leaves or objects", async () => {
    const { call, stock } = space(
      [],
      drawing(parts, {
        bed: {
          shown: true,
          kept: false,
          pieces: [[ELL.map(([x, y]) => [x + 250, y + 20])]],
        } as never,
      }),
    );
    // It is of the drawing's material unless said otherwise.
    const { record: plain } = await call("save_stock", {
      kind: "offcut",
      width: 90,
      height: 60,
    });
    assert.deepEqual([plain.material.id, plain.thickness], ["poplar-3", 3]);
    const photo = await call("save_stock", { kind: "offcut", from: "photo" });
    assert.deepEqual([photo.record.width, photo.record.outlined], [200, true]);
    const left = await call("save_stock", { kind: "offcut", from: "drawing" });
    assert.deepEqual([left.record.width, left.record.outlined], [600, true]);
    const shape = await call("save_stock", {
      kind: "offcut",
      outlineFrom: ["a"],
    });
    assert.deepEqual(
      [shape.record.width, shape.record.height, shape.record.outlined],
      [60, 40, undefined],
    );
    // Another size makes it a rectangle again.
    const cut = await call("save_stock", {
      id: photo.record.id,
      width: 100,
      height: 50,
    });
    assert.equal(cut.record.outlined, undefined);
    const place = await call("save_stock", {
      id: left.record.id,
      place: "Regal 1",
    });
    assert.equal(place.record.outlined, true);
    assert.equal(stock.list().length, 4);
    await assert.rejects(
      call("save_stock", { kind: "offcut", from: "photo", piece: 2 }),
      /only 1 to take/,
    );
  });

  it("say what a record needs", async () => {
    const { call } = space([], drawing());
    const none: [object, RegExp][] = [
      [{}, /needs its kind/],
      [{ kind: "blank" }, /needs the blank that it is of/],
      [{ kind: "sheet", width: 60, height: 60 }, /A sheet needs its material/],
      [{ kind: "offcut" }, /or from or outlineFrom/],
      [{ kind: "offcut", from: "photo" }, /capture_bed/],
      [{ kind: "offcut", from: "drawing" }, /nothing worth keeping/],
      [{ id: "gone" }, /The stock is empty yet/],
    ];
    for (const [args, said] of none) {
      await assert.rejects(call("save_stock", args), said);
    }
    const { call: full } = space();
    await assert.rejects(
      full("delete_stock", { stock: "gone" }),
      /no one record gone in the stock. It has: Poplar plywood 3 mm, sheet 600 × 300 × 3 mm \(sheet\)/,
    );
  });

  it("delete a record, once the user agreed", async () => {
    const asked: string[] = [];
    let answer = false;
    const { call, stock } = space(undefined, undefined, {
      confirmDelete: async (what) => {
        asked.push(what);
        return answer;
      },
    });
    await assert.rejects(
      call("delete_stock", { stock: "Schiefer Probe" }),
      /they kept it/,
    );
    assert.ok(stock.find("slates"));
    answer = true;
    const { deleted } = await call("delete_stock", { stock: "Schiefer Probe" });
    assert.deepEqual(asked, Array(2).fill("Schiefer Probe, 100 × 60 mm"));
    assert.equal(deleted.id, "slates");
    assert.equal(stock.find("slates"), undefined);
  });

  it("find the offcuts that take the drawing, or a sheet in their place", async () => {
    const { call, history } = space([
      record(),
      offcut("strip", 590, 20),
      offcut("fair", 140, 60),
      ell,
    ]);
    const { fits, tried, material, sheets } = await call("find_offcut");
    assert.deepEqual(
      fits.map(({ id, turned }: { id: string; turned: boolean }) => [
        id,
        turned,
      ]),
      [
        ["fair", false],
        ["ell", false],
      ],
    );
    assert.deepEqual([tried, material, sheets], [3, "Pappel", undefined]);
    assert.equal(history.document.stock, undefined);
    const wide = await call("find_offcut", { margin: 60 });
    assert.deepEqual(wide.fits, []);
    assert.deepEqual(
      wide.sheets.map(({ id }: StockRecord) => id),
      ["sheet"],
    );
    const { material: _, ...none } = drawing(parts);
    const { call: any } = space([ell], none);
    assert.equal((await any("find_offcut")).material, null);
    const { call: empty } = space([ell], drawing());
    await assert.rejects(empty("find_offcut"), /no parts to lay/);
  });

  it("lay the drawing onto an offcut, onto a sheet and off again", async () => {
    const looks: unknown[] = [];
    const { call, history } = space(undefined, undefined, {
      progress: (look) => looks.push(look),
    });
    const made = await call("use_stock", { stock: "ell" });
    assert.deepEqual([made.left, made.stock.id], [0, "ell"]);
    // The agent reads of it in the drawing as well, without its points.
    const read = await call("get_document", {});
    assert.deepEqual([read.stock.id, read.stock.outlined], ["ell", true]);
    assert.ok(looks.length > 1);
    const sheet = await call("use_stock", { stock: "sheet", turn: true });
    assert.deepEqual(
      [sheet.stock.kind, sheet.artboard.width, history.document.bed],
      ["sheet", 600, undefined],
    );
    assert.deepEqual(await call("use_stock", { stock: null }), { stock: null });
    assert.equal(history.document.stock, undefined);
    const { document } = history;
    await call("use_stock", { stock: null });
    assert.equal(history.document, document);
    await assert.rejects(
      call("use_stock", { stock: "slates" }),
      /use_blank takes the blank/,
    );
    const { call: quiet } = space();
    assert.equal((await quiet("use_stock", { stock: "ell" })).left, 0);
  });

  it("move nothing where the user ends the search", async () => {
    const nesting = new Nesting(() => inProcessThread(25, 0));
    const { call, history } = space(undefined, undefined, { nesting });
    const { document } = history;
    for (const [name, args] of [
      ["find_offcut", {}],
      ["use_stock", { stock: "ell" }],
    ] as const) {
      const asked = assert.rejects(call(name, args), /Escape/);
      setImmediate(() => nesting.cancel());
      await asked;
    }
    assert.equal(history.document, document);
  });

  it("book a job out only in a second call, which names what the first one showed", async () => {
    const { call, stock } = space(
      [record({ least: 5 }), record({ id: "large", width: 900 }), slates],
      drawing(parts),
    );
    const first = await call("book_out");
    assert.equal(first.booked, false);
    assert.deepEqual(first.take, [
      {
        stock: "sheet",
        kind: "sheet",
        name: "Poplar plywood 3 mm",
        size: "600 × 300 × 3 mm",
        count: 1,
        now: 5,
        after: 4,
        instead: [
          {
            stock: "large",
            name: "Poplar plywood 3 mm",
            size: "900 × 300 × 3 mm",
            now: 5,
          },
        ],
      },
    ]);
    assert.deepEqual(
      first.keep.map(({ plate, width }: { plate: number; width: number }) => [
        plate,
        width,
      ]),
      [[1, 600]],
    );
    assert.equal(stock.find("sheet")?.count, 5);
    await assert.rejects(
      call("book_out", { look: "made-up" }),
      /changed since/,
    );
    assert.equal(stock.find("sheet")?.count, 5);
    const done = await call("book_out", {
      look: first.look,
      why: "Auftrag Sommer",
      keep: [{ plate: 1, place: "Regal 1" }],
    });
    assert.equal(done.booked, true);
    assert.equal(done.changed[0].count, 4);
    assert.match(done.buyList, /1 × Poplar plywood 3 mm/);
    assert.deepEqual(
      [done.offcuts[0].place, done.offcuts[0].outlined],
      ["Regal 1", true],
    );
    assert.equal(stock.find("sheet")?.bookings?.[0]?.why, "Auftrag Sommer");
    // The same look books no second time, as the stock changed.
    await assert.rejects(
      call("book_out", { look: first.look }),
      /changed since/,
    );
  });

  it("book what the user wants otherwise, and an offcut that is used up", async () => {
    const { call, stock } = space(
      [record(), record({ id: "large", width: 900 }), ell],
      drawing(parts),
    );
    const { look } = await call("book_out", { times: 2 });
    const other = await call("book_out", {
      times: 2,
      look,
      take: [{ stock: "large", count: 2 }],
    });
    assert.deepEqual(
      [stock.find("sheet")?.count, stock.find("large")?.count],
      [5, 3],
    );
    assert.deepEqual([other.offcuts, other.buyList], [[], undefined]);
    await call("use_stock", { stock: "ell" });
    const plan = await call("book_out");
    assert.deepEqual([plan.take[0].now, plan.take[0].after], [1, 0]);
    const used = await call("book_out", { look: plan.look });
    assert.deepEqual(
      used.usedUp.map(({ id }: StockRecord) => id),
      ["ell"],
    );
    const { call: bare } = space([], drawing(parts));
    assert.equal((await bare("book_out")).notInStock, "Pappel");
  });

  it("book nothing that the job didn't take, and a stock that has none left only once", async () => {
    const { call, stock } = space(
      [record({ count: 0 }), slates],
      drawing(parts),
    );
    const { look, take } = await call("book_out");
    assert.deepEqual([take[0].now, take[0].after], [0, 0]);
    await assert.rejects(
      call("book_out", { look, take: [{ stock: "slates", count: 2 }] }),
      /took nothing of slates/,
    );
    assert.equal(stock.find("slates")?.count, 2);
    // The rest is kept once, though the stock is the same before and after.
    const first = await call("book_out", { look, keep: [{ plate: 1 }] });
    assert.deepEqual([first.booked, first.offcuts.length], [true, 1]);
    await assert.rejects(
      call("book_out", { look, keep: [{ plate: 1 }] }),
      /changed since/,
    );
    const { look: next } = await call("book_out");
    assert.equal((await call("book_out", { look: next })).booked, false);
  });
});

describe("a question about the stock in the chat", () => {
  const blanks = [slate];
  const de = { ...words, blanks, locale: "de" } as const;
  const asked = (prompt: string, records: readonly StockRecord[] = [ell]) =>
    stockRequestOf(
      prompt,
      () => records,
      () => de,
    );
  const answer = (
    prompt: string,
    records: readonly StockRecord[],
    result: unknown = null,
  ) => stockAnswer("de", asked(prompt, records) as never, result);

  it("is taken where it asks nothing more", () => {
    for (const prompt of [
      "Was ist noch da?",
      "Was haben wir noch da?",
      "was ist im Lager",
      "Zeig mir bitte mein Lager",
      "What is left in stock?",
      "What's in my stock?",
    ]) {
      const request = asked(prompt);
      assert.deepEqual(
        [request?.tool, request?.stock?.buying],
        ["list_stock", false],
        prompt,
      );
    }
    for (const prompt of [
      "Was muss ich nachkaufen?",
      "What do I have to buy again?",
    ]) {
      assert.equal(asked(prompt)?.stock?.buying, true, prompt);
    }
    for (const prompt of [
      "Passt das auf einen Rest?",
      "Passen alle Teile auf ein Reststück?",
      "Does this fit onto an offcut?",
      "Passt das auf den Rest?",
    ]) {
      assert.equal(asked(prompt)?.tool, "find_offcut", prompt);
    }
  });

  it("is left to the agent where it asks for more, or for something else", () => {
    for (const prompt of [
      "",
      "Was ist noch da, und wie viele Boxen gehen daraus?",
      "Zeichne eine Lagerkiste",
      "Leg das auf den Rest aus Regal 2",
      "Passt der Text auf die Box?",
      "Do it again",
      "Show me that again",
      "Der Rest passt",
      "Passt der Rest?",
      "The rest fits",
      "again",
      "Rest",
      "Zeig mir das",
      "Kannst du mir bitte einmal sagen was da im Lager noch da ist und was ich nachkaufen muss und wo das liegt",
    ]) {
      assert.equal(asked(prompt), null, prompt);
    }
  });

  it("is answered with what there is and what is to be bought again", () => {
    const said = answer("Was ist noch da?", [record(), slates, ell]);
    assert.match(said, /^In deinem Lager:/);
    assert.match(said, /- Pappelsperrholz 3 mm, 600 × 300 × 3\u00a0mm: 5 da/);
    assert.match(said, /3\u00a0mm: Rest, Regal 2/);
    assert.match(said, /Nachkaufen:\n\n- 3 × Schiefer Probe/);
    assert.equal(
      localAnswer("de", asked("Was ist noch da?", [ell]) as never, null),
      answer("Was ist noch da?", [ell]),
    );
    assert.doesNotMatch(answer("Was ist noch da?", [ell]), /Nachkaufen/);
    assert.match(answer("Was ist noch da?", []), /noch nichts|leer/i);
    const many = Array.from({ length: 30 }, (_, at) =>
      offcut(`o${at}`, 90, 60),
    );
    assert.match(answer("Was ist noch da?", many), /und 5 weitere/);
    // A blank that its shelf has no more has no size to say.
    const gone = record({
      id: "gone",
      kind: "blank",
      blank: { id: "gone", name: "Tasse" },
      count: 1,
    });
    assert.match(answer("Was ist noch da?", [gone]), /- Tasse: 1 da/);
  });

  it("is answered with what is to be bought again alone", () => {
    const said = answer("Was muss ich nachkaufen?", [record(), slates]);
    assert.match(said, /^Nachkaufen:/);
    assert.doesNotMatch(said, /Pappel/);
    assert.match(
      answer("Was muss ich nachkaufen?", [record()]),
      /Nichts liegt unter dem Mindestbestand/,
    );
  });

  it("is answered with the offcuts that take the drawing, or plainly with none", () => {
    const records = [record(), ell, offcut("b", 90, 60)];
    const fit = (result: object) =>
      localAnswer("de", asked("Passt das auf einen Rest?", records) as never, {
        tried: 2,
        fits: [],
        ...result,
      });
    const one = fit({ fits: [{ id: "ell", turned: true }] });
    assert.match(one, /^Auf diesen passen alle Teile/);
    assert.match(one, /3\u00a0mm: Regal 2, /);
    const both = fit({
      fits: [
        { id: "b", turned: false },
        { id: "ell", turned: false },
      ],
    });
    assert.match(both, /^Auf diese 2 passen/);
    assert.match(both, /3\u00a0mm: Rest\n/);
    const sheet = fit({ sheets: [{ id: "sheet" }] });
    assert.match(sheet, /5 da/);
    const none = fit({});
    assert.match(
      none,
      /Auch eine Platte von diesem Material ist nicht im Lager/,
    );
    assert.equal(new Set([none, fit({ tried: 1 }), fit({ tried: 0 })]).size, 3);
  });
});

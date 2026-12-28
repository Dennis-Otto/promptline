import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DEFAULT_MODULES } from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
} from "../src/shared/document/model.ts";
import type { PrintPass } from "../src/shared/document/print-passes.ts";
import {
  type BookedOrder,
  isDay,
  MAX_ORDER_PICTURE,
  MAX_RUNS,
  orderFrom,
  orderText,
  PROJECT_ENDING,
  placeFrom,
  type Run,
  runFrom,
} from "../src/shared/orders/book.ts";
import {
  changedOrder,
  newOrder,
  nextNumber,
  numbersOf,
  typedPrice,
} from "../src/shared/orders/change.ts";
import { ordersCsv } from "../src/shared/orders/csv.ts";
import {
  jobDevice,
  jobValues,
  MAX_WORKS,
  sameWork,
  valuesText,
  type WorkValues,
  workFrom,
  workText,
} from "../src/shared/orders/job-values.ts";
import {
  dayOf,
  daysAfter,
  dayText,
  dueWord,
  finds,
  listedOrders,
  orderRows,
  sortedOrders,
} from "../src/shared/orders/list.ts";
import { fieldChanges } from "../src/shared/orders/page.ts";
import {
  askedRun,
  lastRan,
  ranRuns,
  shownRuns,
  withRan,
  withRun,
} from "../src/shared/orders/runs.ts";

const NOW = new Date("2026-12-18T10:00:00.000Z");
const TODAY = "2026-12-18";

const order = (changes: Partial<BookedOrder> = {}): BookedOrder => ({
  ...newOrder("one", 1, NOW, { name: "Coasters" }),
  ...changes,
});

const run = (changes: Partial<Run> = {}): Run => ({
  id: "r1",
  file: { here: "C:\\Work\\Box.xs" },
  hash: "ab",
  design: "cd",
  plate: 0,
  name: "Box",
  device: "X1",
  opened: "2026-12-18T09:00:00.000Z",
  values: [],
  ...changes,
});

/** A drawing on a machine with a layer for each of the given, a rectangle on each. */
function drawing(
  machine: string | undefined,
  layers: readonly (Partial<Omit<Layer, "objects">> & {
    objects?: readonly object[];
  })[],
): Document {
  const base = createDocument({ width: 100, height: 100 });
  const objects: Record<string, DrawObject> = {};
  const made = layers.map((layer, at) => {
    const ids = (layer.objects ?? [{}]).map((object, of) => {
      const id = `o${at}-${of}`;
      objects[id] = {
        id,
        kind: "rect",
        name: id,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width: 10,
        height: 10,
        cornerRadius: 0,
        ...object,
      } as DrawObject;
      return id;
    });
    return {
      id: `l${at}`,
      name: `Layer ${at}`,
      visible: true,
      locked: false,
      process: "cut",
      ...layer,
      objects: ids,
    } as Layer;
  });
  return {
    ...base,
    artboard: { ...base.artboard, ...(machine ? { machine } : {}) },
    layers: made,
    objects,
  };
}

describe("what a machine does in a job", () => {
  it("names the machine as a run keeps it", () => {
    const of = (machine?: string) => jobDevice(drawing(machine, []));
    assert.equal(of("x1"), "X1");
    assert.equal(of("o1"), "O1");
    assert.equal(of("c1"), "C1");
    assert.equal(of(), "");
    assert.equal(
      jobDevice(drawing("own-saw", []), [
        { id: "own-saw", name: "Own saw", width: 10, height: 10 },
      ] as never),
      "Own saw",
    );
  });

  it("reads the laser's values with the module, for each process of a layer", () => {
    const works = jobValues(
      drawing("x1", [
        {
          name: "Outline",
          process: "cut",
          laser: { power: 60, speed: 12, passes: 1 },
          objects: [{}, { process: "score" }, { process: "none" }],
        },
        { process: "engrave-vector", visible: false },
        { process: "engrave-vector", objects: [{ helper: true }] },
      ]),
      DEFAULT_MODULES,
      { "l0 score": { power: 20, speed: 80, passes: 1 } },
    );
    assert.deepEqual(
      works.map(({ layer, process, module }) => [layer, process, module]),
      [
        ["Outline", "cut", DEFAULT_MODULES.cut],
        ["Outline", "score", works[1]?.module],
      ],
    );
    assert.deepEqual(works[0]?.laser, { power: 60, speed: 12, passes: 1 });
    assert.match(
      workText(works[0] as WorkValues, "X1", "en"),
      /^Outline: Cut, .*60 %, 12 mm\/s, 1×$/,
    );
    // A machine without modules has none to name, and a layer without values says none.
    const [bare] = jobValues(drawing(undefined, [{ process: "cut" }]));
    assert.deepEqual(bare, { layer: "Layer 0", process: "cut" });
    assert.equal(workText(bare as WorkValues, "", "de"), "Layer 0: Schneiden");
    assert.equal(
      valuesText(
        {
          layer: "a",
          process: "cut",
          laser: { power: 60, speed: 12, passes: 1 },
        },
        "en",
      ),
      "60 %, 12 mm/s, 1×",
    );
  });

  it("reads the tool of the C1 with what it takes", () => {
    const works = jobValues(
      drawing("c1", [
        {
          process: "cut",
          c1: { tool: "fine-cut", pressure: 120 },
          cutMode: "kiss",
        },
        { process: "engrave-raster" },
        { process: "none", objects: [{ process: "none" }] },
      ] as never),
    );
    const [cut] = works;
    assert.equal(cut?.c1?.tool, "fine-cut");
    assert.equal(cut?.c1?.pressure, 120);
    assert.ok(cut?.c1?.speed !== undefined && cut.c1.passes !== undefined);
    assert.equal(cut?.cutMode, "kiss");
    assert.match(valuesText(cut as WorkValues, "en"), /120.*×$/);
    // A process that no tool of the C1 does names none.
    assert.ok(works.length >= 1);
  });

  it("says what a tool of the C1 is set to in words", () => {
    const values = valuesText(
      {
        layer: "a",
        process: "cut",
        c1: {
          tool: "fine-cut",
          pressure: 50,
          passes: 2,
        },
      },
      "en",
    );
    assert.match(values, / 50, 2×$/);
    const printed = {
      layer: "Print",
      process: "print-and-cut",
      c1: { tool: "print", effect: "vivid", bleed: true },
    } as unknown as WorkValues;
    assert.doesNotMatch(valuesText(printed, "en"), /false|true/);
    assert.match(valuesText(printed, "en"), /, Bleed$/);
    assert.doesNotMatch(
      valuesText(
        { ...printed, c1: { tool: "print", bleed: false } } as WorkValues,
        "en",
      ),
      /Bleed/,
    );
    // What the head of ink does is a print, whatever the process of its layer.
    assert.match(workText(printed, "C1", "en"), /^Print: Print, /);
    assert.match(
      workText(
        { layer: "a", process: "cut", c1: { tool: "fine-cut" } },
        "C1",
        "en",
      ),
      /^a: Cut, /,
    );
  });

  it("names the inks of the O1, those of the pass where the print goes in passes", () => {
    const picture = {
      kind: "image",
      width: 10,
      height: 10,
      src: "data:image/png;base64,AA==",
      passes: {
        passes: [
          { ink: "white" },
          { ink: "color", hidden: true },
          { ink: "varnish" },
        ],
      },
    };
    const made = drawing("o1", [
      {
        process: "print-and-cut",
        objects: [picture, { ...picture, passes: undefined }, {}],
      },
      { process: "cut" },
    ]);
    const works = jobValues(made);
    assert.equal(works.length, 1);
    assert.deepEqual(works[0]?.inks, ["white", "varnish"]);
    assert.match(
      workText(works[0] as WorkValues, "O1", "de"),
      /^Layer 0: Drucken, .+ \+ .+$/,
    );
    const pass = { ink: "color" } as PrintPass;
    assert.deepEqual(
      jobValues(made, DEFAULT_MODULES, {}, new Map([["o0-0", pass]]))[0]?.inks,
      ["color"],
    );
    assert.deepEqual(
      jobValues(drawing("o1", [{ process: "print-and-cut" }]))[0],
      { layer: "Layer 0", process: "print-and-cut" },
    );
  });

  it("keeps no more lines than a run holds, and reads them back without what is wrong", () => {
    const many = jobValues(
      drawing(
        "x1",
        Array.from({ length: MAX_WORKS + 5 }, () => ({})),
      ),
    );
    assert.equal(many.length, MAX_WORKS);
    assert.equal(workFrom(null), null);
    assert.equal(workFrom({ layer: "a", process: "melt" }), null);
    assert.deepEqual(
      workFrom({
        layer: "a",
        process: "cut",
        module: "none",
        laser: { power: 200 },
        c1: { tool: "axe" },
        cutMode: "deep",
        inks: ["pink"],
      }),
      { layer: "a", process: "cut" },
    );
    const [cut] = jobValues(
      drawing("c1", [
        { c1: { tool: "fine-cut", pressure: 90 }, cutMode: "kiss" },
      ] as never),
    );
    assert.deepEqual(workFrom(cut), cut);
    const laser: WorkValues = {
      layer: "a",
      process: "cut",
      module: DEFAULT_MODULES.cut,
      laser: { power: 60, speed: 12, passes: 1 },
    };
    assert.deepEqual(workFrom({ ...laser, inks: ["white"] }), {
      ...laser,
      inks: ["white"],
    });
    // The same work, whatever the layers are called.
    assert.ok(sameWork([laser], [{ ...laser, layer: "b" }]));
    assert.ok(sameWork([cut as WorkValues], [cut as WorkValues]));
    assert.ok(
      !sameWork(
        [laser],
        [{ ...laser, laser: { power: 61, speed: 12, passes: 1 } }],
      ),
    );
  });
});

describe("an order as its file has it", () => {
  it("is none without its number, its time or its title", () => {
    assert.equal(orderFrom(null), null);
    assert.equal(orderFrom({ ...order(), number: 0 }), null);
    assert.equal(orderFrom({ ...order(), created: "soon" }), null);
    assert.equal(orderFrom({ ...order(), name: "  " }), null);
    assert.equal(orderFrom({ ...order(), id: 4 }), null);
  });

  it("comes back as it was, with its project, its picture and its runs", () => {
    const full = order({
      customer: "Muster",
      contact: "Musterweg 1\nMusterstadt",
      due: "2026-12-24",
      quantity: 20,
      price: 4990,
      paid: true,
      note: "Two holes",
      state: "making",
      picture: "data:image/jpeg;base64,/9j/4AAQ",
      project: { here: "C:\\Work\\Box.promptline", shared: "Box.promptline" },
      runs: [
        run({
          part: { step: "print o1", print: 1, some: true },
          ran: "2026-12-18T09:30:00.000Z",
          edited: true,
          material: { id: "birch-3", name: "Birch" },
          values: [{ layer: "a", process: "cut" }],
        }),
      ],
    });
    assert.deepEqual(orderFrom(JSON.parse(JSON.stringify(full))), full);
  });

  it("loses only what is wrong of it", () => {
    const read = orderFrom({
      ...order(),
      due: "2026-02-31",
      quantity: 0.5,
      price: -1,
      paid: "yes",
      state: "lost",
      picture: "http://elsewhere/picture.png",
      project: { here: "C:\\Windows\\notes.exe" },
      runs: "none",
      contact: 5,
    });
    assert.deepEqual(read, order());
    assert.equal(
      orderFrom({
        ...order(),
        picture: `data:image/png;base64,${"A".repeat(MAX_ORDER_PICTURE)}`,
      })?.picture,
      undefined,
    );
    assert.deepEqual(orderFrom({ ...order(), runs: [null, run()] })?.runs, [
      run(),
    ]);
  });

  it("reads a run without what is wrong of it, and none without its file", () => {
    assert.equal(runFrom(null), null);
    assert.equal(runFrom({ ...run(), id: 1 }), null);
    assert.equal(runFrom({ ...run(), file: { here: "C:\\a.exe" } }), null);
    assert.equal(runFrom({ ...run(), opened: "" }), null);
    assert.equal(runFrom({ ...run(), hash: 5 }), null);
    assert.equal(runFrom({ ...run(), hash: "no digest" }), null);
    assert.deepEqual(
      runFrom({
        ...run(),
        design: "no digest",
        plate: -1,
        part: { step: 1, print: 1000 },
        material: { id: "a" },
        values: 5,
      }),
      run({ design: "" }),
    );
    assert.equal(runFrom({ ...run(), design: 5 })?.design, "");
  });

  it("takes only a path of the right kind for a file", () => {
    assert.equal(placeFrom(undefined, PROJECT_ENDING), null);
    assert.equal(placeFrom({ here: "a\0.promptline" }, PROJECT_ENDING), null);
    assert.deepEqual(
      placeFrom({ here: "a.promptline", shared: 5 }, PROJECT_ENDING),
      { here: "a.promptline" },
    );
  });

  it("knows a day of the calendar and a text of one or more lines", () => {
    assert.ok(isDay("2028-02-29"));
    assert.ok(!isDay("2026-02-29"));
    assert.ok(!isDay("2026-13-01"));
    assert.ok(!isDay("24.12.2026"));
    assert.ok(!isDay(5));
    assert.equal(orderText(" a\n b ", 10), "a b");
    assert.equal(orderText("a\r\nb\u0007c", 10, true), "a\nb c");
    assert.equal(orderText("abcdef", 3), "abc");
    // Cut short after a space, it says the same as it is read again.
    assert.equal(orderText("ab cdef", 3), "ab");
  });
});

describe("a new order and its changes", () => {
  it("counts on from the highest number", () => {
    assert.equal(nextNumber([]), 1);
    assert.equal(nextNumber([order({ number: 7 }), order({ number: 3 })]), 8);
  });

  it("tells apart two of the same number, the older one without a mark", () => {
    const numbers = numbersOf([
      order({ id: "b", number: 12, created: "2026-12-02T00:00:00.000Z" }),
      order({ id: "a", number: 12, created: "2026-12-01T00:00:00.000Z" }),
      order({ id: "d", number: 13 }),
      order({ id: "c", number: 13 }),
    ]);
    assert.deepEqual(Object.fromEntries(numbers), {
      a: "12",
      b: "12-2",
      c: "13",
      d: "13-2",
    });
  });

  it("reads an amount as people type it", () => {
    assert.equal(typedPrice("49,90"), 4990);
    assert.equal(typedPrice("49.9"), 4990);
    assert.equal(typedPrice("49"), 4900);
    assert.equal(typedPrice("1.234,50 €"), 123_450);
    assert.equal(typedPrice("EUR 1,234.50"), 123_450);
    assert.equal(typedPrice("1.234"), 123_400);
    assert.equal(typedPrice(" "), null);
    assert.equal(typedPrice("a lot"), undefined);
    assert.equal(typedPrice("-5"), undefined);
    assert.equal(typedPrice("100000001"), undefined);
  });

  it("takes changes, null away, and leaves what isn't named", () => {
    const made = newOrder("a", 4, NOW, {
      name: "Sign",
      due: "2026-12-24",
      price: 100,
    });
    assert.deepEqual([made.number, made.quantity, made.state], [4, 1, "offer"]);
    const changed = changedOrder(made, {
      due: null,
      price: undefined,
      quantity: 3,
    });
    assert.equal("due" in changed, false);
    assert.deepEqual([changed.price, changed.quantity], [100, 3]);
  });

  it("says what is wrong", () => {
    const refused = (changes: object, why: RegExp) =>
      assert.throws(() => changedOrder(order(), changes), why);
    refused({ name: " " }, /needs a title/);
    refused({ due: "tomorrow" }, /is no day/);
    refused({ quantity: 0 }, /1 to 100000 pieces/);
    refused({ quantity: 1.5 }, /pieces/);
    refused({ price: -1 }, /The price of an order/);
    refused({ price: 0.5 }, /The price of an order/);
    refused({ state: "lost" }, /one of the states/);
  });

  it("reads the fields of the sheet as they are typed", () => {
    assert.deepEqual(fieldChanges(undefined), { changes: {} });
    assert.deepEqual(
      fieldChanges({
        name: "A",
        customer: 5,
        due: "",
        quantity: " 3 ",
        price: "49,90",
        paid: true,
        state: "done",
      }),
      {
        changes: {
          name: "A",
          due: null,
          quantity: 3,
          price: 4990,
          paid: true,
          state: "done",
        },
      },
    );
    assert.deepEqual(fieldChanges({ due: "2026-12-24", price: "" }), {
      changes: { due: "2026-12-24", price: null },
    });
    assert.deepEqual(fieldChanges({ price: "a lot" }), {
      wrong: "orders.wrongPrice",
    });
    // An empty count is refused rather than read as none.
    const { changes } = fieldChanges({ quantity: "" }) as {
      changes: { quantity: number };
    };
    assert.ok(Number.isNaN(changes.quantity));
  });
});

describe("the list of the orders", () => {
  it("counts days across a change of the clocks", () => {
    assert.equal(daysAfter("2026-03-30", "2026-03-28"), 2);
    assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  });

  it("says how an order stands to its day, but not once it is handed over", () => {
    const word = (due?: string, state: BookedOrder["state"] = "offer") =>
      dueWord({ state, ...(due ? { due } : {}) }, TODAY);
    assert.equal(word("2026-12-17"), "late");
    assert.equal(word(TODAY), "today");
    assert.equal(word("2026-12-25"), "soon");
    assert.equal(word("2026-12-26"), "later");
    assert.equal(word(), "none");
    assert.equal(word("2026-12-17", "delivered"), "none");
  });

  const rows = orderRows([
    order({ id: "none", number: 1 }),
    order({
      id: "old",
      number: 2,
      state: "delivered",
      due: "2026-12-01",
      created: "2026-11-01T00:00:00.000Z",
    }),
    order({
      id: "new",
      number: 3,
      state: "delivered",
      created: "2026-12-01T00:00:00.000Z",
    }),
    order({
      id: "late",
      number: 4,
      due: "2026-12-10",
      customer: "Muster",
      contact: "Musterweg 1",
      note: "blue",
      paid: true,
      project: { here: "C:\\Work\\Türschild.promptline" },
      runs: [run({ ran: "2026-12-18T09:30:00.000Z" })],
    }),
    order({ id: "soon", number: 5, due: "2026-12-20", state: "making" }),
    order({
      id: "same",
      number: 6,
      due: "2026-12-20",
      created: "2026-12-19T00:00:00.000Z",
    }),
  ]);

  it("has no contact data and no runs, only that there are some", () => {
    const late = rows.find(({ id }) => id === "late");
    assert.equal(late?.contact, true);
    assert.equal(late?.project, "Türschild");
    assert.equal(late?.ran, "2026-12-18T09:30:00.000Z");
    assert.ok(!("runs" in (late ?? {})));
    assert.ok(!JSON.stringify(rows).includes("Musterweg"));
  });

  it("goes by the day, then those without one, and what is handed over last", () => {
    assert.deepEqual(
      sortedOrders(rows).map(({ id }) => id),
      ["late", "soon", "same", "none", "new", "old"],
    );
  });

  it("filters and finds", () => {
    const ids = (...given: Parameters<typeof listedOrders>) =>
      listedOrders(...given).map(({ id }) => id);
    assert.deepEqual(ids(rows, "open"), ["late", "soon", "same", "none"]);
    assert.deepEqual(ids(rows, "delivered"), ["new", "old"]);
    assert.deepEqual(ids(rows, "unpaid"), [
      "soon",
      "same",
      "none",
      "new",
      "old",
    ]);
    assert.equal(ids(rows, "all").length, 6);
    assert.deepEqual(ids(rows, "all", "BLUE muster"), ["late"]);
    assert.deepEqual(ids(rows, "all", "#4"), ["late"]);
    assert.deepEqual(ids(rows, "all", "türschild"), ["late"]);
    assert.ok(!finds(rows[0] as (typeof rows)[number], "Nr. 4"));
    assert.deepEqual(ids([], "all"), []);
    // Without a day, the one that came first.
    assert.deepEqual(
      ids(
        orderRows([
          order({ id: "b", created: "2026-12-02T00:00:00.000Z" }),
          order({ id: "a", created: "2026-12-01T00:00:00.000Z" }),
        ]),
        "open",
      ),
      ["a", "b"],
    );
  });

  it("writes a day short, and its year only where it is far away", () => {
    assert.equal(dayText("2026-12-24", TODAY, "de"), "Do., 24.12.");
    assert.equal(dayText("2027-01-04", TODAY, "de"), "Mo., 04.01.");
    assert.match(dayText("2028-01-04", TODAY, "en"), /^Tue, 0?4 Jan 2028$/);
  });

  it("goes into a table that a spreadsheet opens, and no cell is a formula", () => {
    const table = ordersCsv(
      [
        order({
          name: '=1+1 "x"',
          customer: "Muster; Sommer",
          contact: "a\nb",
          price: 4990,
          due: "2026-12-24",
          runs: [run({ ran: "2026-12-18T09:30:00.000Z" })],
          project: { here: "C:\\Work\\Box.promptline" },
          paid: true,
        }),
        order({ id: "two", number: 2 }),
      ],
      "EUR",
      "de",
    );
    const [head, first, , end] = table.split(/\r\n/);
    assert.ok(head?.startsWith("\uFEFFNr.;Titel;Kunde;"));
    assert.ok(
      first?.startsWith(`1;"'=1+1 ""x""";"Muster; Sommer";"a\nb";2026-12-18;`),
      first,
    );
    assert.match(first ?? "", /;1;49,90;ja;Anfrage;2026-12-18;;C:\\Work\\Box/);
    assert.equal(end, "");
    assert.match(
      ordersCsv([order({ price: 4990 })], "EUR", "en"),
      /\r\n1,Coasters,,,2026-12-18,,1,49\.90,no,Enquiry,,,\r\n$/,
    );
  });
});

describe("the runs of an order", () => {
  it("takes a file opened again without having run as the same run", () => {
    const once = withRun(order(), run());
    const again = withRun(
      once,
      run({ id: "r2", opened: "2026-12-18T09:10:00.000Z" }),
    );
    assert.deepEqual(
      again.runs.map(({ id, opened }) => [id, opened]),
      [["r1", "2026-12-18T09:10:00.000Z"]],
    );
    // Found by its place in the shared folder too, where the drive is another.
    const moved = withRun(
      withRun(order(), run({ file: { here: "C:\\a.xs", shared: "a.xs" } })),
      run({ id: "r3", file: { here: "D:\\a.xs", shared: "a.xs" } }),
    );
    assert.equal(moved.runs.length, 1);
    // Once it ran, the next time is a run of its own.
    const ran = withRun(withRan(once, "r1", NOW), run({ id: "r2" }));
    assert.equal(ran.runs.length, 2);
  });

  it("keeps as many as fit, and lets those go first that never ran", () => {
    let full = order();
    for (let at = 0; at < MAX_RUNS; at += 1) {
      full = withRun(
        full,
        run({
          id: `r${at}`,
          file: { here: `C:\\${at}.xs` },
          ...(at === 3 ? {} : { ran: NOW.toISOString() }),
        }),
      );
    }
    const more = withRun(full, run({ id: "x", file: { here: "C:\\x.xs" } }));
    assert.equal(more.runs.length, MAX_RUNS);
    assert.ok(!more.runs.some(({ id }) => id === "r3"));
    const most = withRun(more, run({ id: "y", file: { here: "C:\\y.xs" } }));
    assert.ok(!most.runs.some(({ id }) => id === "x"));
    // With none that is idle but the newest, the oldest goes.
    const last = withRun(
      { ...full, runs: full.runs.filter(({ id }) => id !== "r3") },
      run({ id: "z", file: { here: "C:\\z.xs" }, ran: NOW.toISOString() }),
    );
    const over = withRun(last, run({ id: "w", file: { here: "C:\\w.xs" } }));
    assert.deepEqual([over.runs[0]?.id, over.runs.at(-1)?.id], ["r1", "w"]);
  });

  it("puts an order into production once something of it ran, and takes it back", () => {
    const ran = withRan(
      order({ runs: [run(), run({ id: "r2" })] }),
      "r1",
      NOW,
      {
        hash: "ef",
      },
    );
    assert.equal(ran.state, "making");
    assert.deepEqual(
      ran.runs.map((each) => [each.id, each.hash, each.ran]),
      [
        ["r1", "ef", NOW.toISOString()],
        ["r2", "ab", undefined],
      ],
    );
    assert.equal(
      withRan(order({ state: "done", runs: [run()] }), "r1", NOW).state,
      "done",
    );
    const back = withRan(ran, "r1", null);
    assert.equal(back.runs[0]?.ran, undefined);
    assert.equal(back.state, "making");
  });

  it("offers what ran last of each plate, and what ran last of all", () => {
    const at = (hour: number) => `2026-12-18T0${hour}:00:00.000Z`;
    const runs = [
      run({ id: "front", ran: at(3) }),
      run({ id: "back", plate: 1, ran: at(4) }),
      run({ id: "front2", ran: at(5) }),
      run({ id: "idle", opened: at(9) }),
    ];
    assert.deepEqual(
      ranRuns({ runs }).map(({ id }) => id),
      ["back", "front2"],
    );
    assert.equal(lastRan({ runs })?.id, "front2");
    assert.equal(lastRan({ runs: [run()] }), undefined);
    assert.deepEqual(
      shownRuns({ runs }).map(({ id }) => id),
      ["idle", "front2", "back", "front"],
    );
  });

  it("asks about the newest file opened that nobody marked yet", () => {
    const asks = (...runs: Run[]) => askedRun({ runs }, NOW)?.id;
    assert.equal(asks(run()), "r1");
    assert.equal(
      asks(
        run(),
        run({ id: "r2", plate: 1, opened: "2026-12-18T09:05:00.000Z" }),
      ),
      "r2",
    );
    assert.equal(asks(run({ ran: NOW.toISOString() })), undefined);
    // Not one of a plate of which a later file ran, nor one opened days ago.
    assert.equal(
      asks(
        run(),
        run({
          id: "r2",
          opened: "2026-12-18T09:05:00.000Z",
          ran: NOW.toISOString(),
        }),
      ),
      undefined,
    );
    assert.equal(asks(run({ opened: "2026-12-14T09:00:00.000Z" })), undefined);
  });
});

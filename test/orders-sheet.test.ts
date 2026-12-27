import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  againText,
  askedHtml,
  dueText,
  newOrderHtml,
  noOrderHtml,
  orderChipHtml,
  orderDetailHtml,
  orderFilterHtml,
  orderListHtml,
  ordersSheetHtml,
  runValuesText,
} from "../src/renderer/orders-sheet.ts";
import type { BookedOrder, Run } from "../src/shared/orders/book.ts";
import { newOrder } from "../src/shared/orders/change.ts";
import { orderRows } from "../src/shared/orders/list.ts";
import type { OpenOrder } from "../src/shared/orders/page.ts";

const NOW = new Date("2026-12-18T10:00:00.000Z");
const TODAY = "2026-12-18";
const PICTURE = "data:image/jpeg;base64,AA==";

const order = (changes: Partial<BookedOrder> = {}): BookedOrder => ({
  ...newOrder("one", 1, NOW, { name: "Coasters <b>" }),
  ...changes,
});

const run = (changes: Partial<Run> = {}): Run => ({
  id: "r1",
  file: { here: "C:\\Work\\Box & Co.xs" },
  hash: "ab",
  design: "cd",
  plate: 0,
  name: "Box",
  device: "X1",
  opened: "2026-12-18T09:00:00.000Z",
  values: [
    {
      layer: "Outline",
      process: "cut",
      laser: { power: 60, speed: 12, passes: 1 },
    },
  ],
  ...changes,
});

const count = (html: string, part: string) => html.split(part).length - 1;

describe("the sheet of the orders", () => {
  it("has the search, the filter, the list and the buttons, in the language", () => {
    const html = ordersSheetHtml("de");
    for (const part of [
      'name="search"',
      'name="filter"',
      'data-orders-act="new"',
      "Neuer Auftrag",
      'data-orders-act="csv"',
      'data-orders-act="close"',
    ]) {
      assert.ok(html.includes(part), part);
    }
  });

  it("counts the orders of each filter", () => {
    const rows = orderRows([
      order(),
      order({ id: "two", number: 2, state: "delivered", paid: true }),
    ]);
    const html = orderFilterHtml(rows, "all", "en");
    assert.ok(html.includes('<option value="open">Open (1)</option>'));
    assert.ok(html.includes('<option value="all" selected>All (2)</option>'));
    assert.ok(html.includes("Not paid (1)"));
  });

  it("says when an order is due", () => {
    const said = (due?: string) =>
      dueText({ state: "offer", ...(due ? { due } : {}) }, TODAY, "en");
    assert.equal(said("2026-12-15"), "3 days late");
    assert.equal(said("2026-12-17"), "1 day late");
    assert.equal(said("2026-12-18"), "due today");
    assert.equal(said("2026-12-19"), "due tomorrow");
    assert.equal(said("2026-12-24"), "due Thu 24 Dec");
    assert.equal(said(), "");
  });

  it("lists the orders as rows that open them and their projects, their texts escaped", () => {
    const rows = orderRows([
      order({
        customer: "Muster",
        contact: "Musterweg 1",
        due: "2026-12-10",
        picture: PICTURE,
        project: { here: "C:\\Work\\Box.promptline" },
      }),
      order({ id: "two", number: 2, state: "done", quantity: 3 }),
      order({ id: "three", number: 3, state: "done", paid: true }),
    ]);
    const html = orderListHtml(rows, "open", "", "two", TODAY, "en");
    assert.equal(count(html, 'class="order-row"'), 3);
    assert.equal(count(html, "data-order-show="), 1);
    assert.equal(count(html, 'aria-current="true"'), 1);
    assert.ok(html.includes("Coasters &lt;b&gt;"));
    assert.ok(html.includes('class="order-due late">8 days late'));
    assert.ok(html.includes("No. 1 · Muster · Enquiry · 1 piece"));
    assert.ok(html.includes("No. 2 · Done · 3 pieces"));
    // Done and not paid says so in the place of the day.
    assert.equal(count(html, ">not paid<"), 1);
    assert.ok(!html.includes("Musterweg"));
    assert.ok(html.includes(PICTURE));
    assert.match(
      orderListHtml(rows, "open", "nothing", null, TODAY, "en"),
      /No order fits/,
    );
    assert.match(
      orderListHtml([], "open", "", null, TODAY, "en"),
      /No orders yet/,
    );
  });

  it("starts a new order from the drawing, with its picture and its price", () => {
    const html = newOrderHtml(
      { name: 'A "sign"', price: 4990, picture: PICTURE },
      "EUR",
      "de",
    );
    assert.ok(html.includes('value="A &quot;sign&quot;"'));
    assert.ok(html.includes('value="49,90"'));
    assert.ok(html.includes('<option value="offer" selected>'));
    assert.ok(html.includes('data-orders-act="price"'));
    assert.ok(html.includes('data-orders-act="add"'));
    assert.ok(html.includes(PICTURE));
    assert.ok(
      newOrderHtml({ name: "" }, "EUR", "en").includes("order-thumb none"),
    );
  });

  const detail = (open: Partial<OpenOrder>, runs: readonly Run[] = []) =>
    orderDetailHtml(
      {
        order: order({
          runs,
          ...(open.project === "none"
            ? {}
            : { project: { here: "C:\\Work\\Box.promptline" } }),
        }),
        number: "1",
        project: "open",
        ...open,
      },
      "EUR",
      NOW,
      "en",
    );

  it("shows the project as it lies here, with what gives it one", () => {
    const has = (html: string, act: string) =>
      html.includes(`data-orders-act="${act}"`);
    const open = detail({ project: "open" });
    assert.ok(has(open, "show") && has(open, "picture") && has(open, "price"));
    assert.ok(!has(open, "take"));
    const there = detail({ project: "there" });
    assert.ok(has(there, "show") && has(there, "take"));
    assert.ok(!has(there, "picture") && !has(there, "price"));
    const missing = detail({ project: "missing" });
    assert.ok(!has(missing, "show") && has(missing, "find"));
    assert.match(missing, /missing"[^>]*>Box\.promptline is no longer/);
    const none = detail({ project: "none" });
    assert.match(none, /No project yet/);
    assert.ok(has(none, "take") && has(none, "find"));
  });

  it("shows what went to xTool Studio: what it asks about, what ran, and the rest folded away", () => {
    assert.match(detail({}), /class="order-hint"/);
    const html = detail({}, [
      run({
        id: "old",
        name: "A",
        opened: "2026-12-01T09:00:00.000Z",
        values: [],
      }),
      run({
        id: "ran",
        ran: "2026-12-18T09:30:00.000Z",
        edited: true,
        material: { id: "birch", name: "Birch" },
      }),
      run({ id: "ask", plate: 1, name: "B" }),
    ]);
    const [top = "", rest = ""] = html.split("<details");
    assert.ok(top.includes('data-order-run="ask" data-run-act="ran"'));
    assert.ok(top.includes('data-order-run="ran" data-run-act="again"'));
    assert.ok(top.includes('data-order-run="ran" data-run-act="not"'));
    assert.ok(top.includes('data-order-run="ran" data-run-act="result"'));
    assert.ok(top.includes("material-button default"));
    assert.ok(top.includes("Box &amp; Co.xs"));
    assert.ok(top.includes("X1 · Plate 1 · Birch"));
    assert.ok(top.includes("Outline: Cut, 60 %, 12 mm/s, 1×"));
    assert.ok(top.includes("order-run-edited"));
    assert.ok(rest.includes("1 more file opened"));
    assert.ok(rest.includes('data-order-run="old"'));
    assert.ok(rest.includes("no values"));
    // What ran without values that anybody knows has nothing to say of it.
    const bare = detail({}, [
      run({ id: "x", ran: "2026-12-18T09:30:00.000Z", values: [] }),
    ]);
    assert.ok(!bare.includes('data-run-act="result"'));
    // None that ran and none asked about: the newest shows.
    const idle = detail({}, [
      run({ id: "a", opened: "2026-12-01T09:00:00.000Z" }),
      run({ id: "b", opened: "2026-12-02T09:00:00.000Z" }),
    ]);
    assert.ok(idle.split("<details")[0]?.includes('data-order-run="b"'));
  });

  it("offers what other parts add to an order", () => {
    const html = orderDetailHtml(
      {
        order: order({ due: "2026-12-24", paid: true }),
        number: "1",
        project: "none",
      },
      "EUR",
      NOW,
      "en",
      [{ id: "sheet", label: "Approval…" }],
    );
    assert.ok(html.includes('data-order-action="sheet">Approval…'));
    assert.ok(html.includes('name="due" value="2026-12-24"'));
    assert.ok(html.includes('name="paid" checked'));
  });

  it("says what to do while no order is chosen", () => {
    assert.match(noOrderHtml(true, "en"), /No orders yet/);
    assert.match(noOrderHtml(false, "en"), /Choose an order/);
  });
});

describe("what the window says of an order", () => {
  it("says the values of a file in a line", () => {
    assert.equal(runValuesText(run(), "en"), "Outline: Cut, 60 %, 12 mm/s, 1×");
    assert.equal(runValuesText(run({ values: [] }), "de"), "keine Werte");
  });

  it("says what came of making it again", () => {
    const said = {
      result: "opened",
      run: run({ ran: "2026-12-18T09:30:00.000Z" }),
      same: true,
      project: "open",
      design: "same",
    } as const;
    assert.match(
      againText(said, "en"),
      /^Box & Co\.xs is open in xTool Studio, exactly as it ran .+\.$/,
    );
    assert.match(
      againText(
        { ...said, same: false, design: "changed", project: "missing" },
        "en",
      ),
      /check the values\. The drawing has changed.*isn't there any more\.$/,
    );
    assert.match(
      againText({ ...said, project: "closed", run: run() }, "en"),
      /The project didn't open\.$/,
    );
    assert.equal(
      againText({ result: "failed", why: "No app." }, "en"),
      "No app.",
    );
    assert.match(againText({ result: "choose" }, "en"), /Choose one below/);
    assert.ok(againText({ result: "never" }, "en").length > 0);
    assert.match(
      againText({ result: "changed", run: run() }, "en"),
      /was changed since it ran$/,
    );
  });

  it("names the order of the project in the status bar", () => {
    const here = {
      id: "one",
      number: "12",
      name: "Box",
      state: "making",
      due: "2026-12-18",
    } as const;
    const html = orderChipHtml(here, TODAY, "en");
    assert.ok(html.includes("order-chip today"));
    assert.ok(html.includes("<span>No. 12</span>"));
    assert.ok(html.includes("In production, due today"));
    const { due: _due, ...none } = here;
    assert.ok(orderChipHtml(none, TODAY, "en").includes("order-chip none"));
  });

  it("asks whether the file opened last ran", () => {
    const here = {
      id: "one",
      number: "12",
      name: "Box",
      state: "making",
    } as const;
    assert.equal(askedHtml(here, "en"), "");
    const html = askedHtml({ ...here, asked: { id: "r", name: "Box" } }, "en");
    assert.ok(html.includes("No. 12: did Box run?"));
    assert.ok(html.includes('data-order-asked="ran"'));
    assert.ok(html.includes('data-order-asked="later"'));
  });
});

/** What the main process does for the sheet of the stock, and the menus that open it. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appMenu, menuBar } from "../src/main/app/menu-items.ts";
import { startStock } from "../src/main/app/stock.ts";
import { Shelves } from "../src/main/library/record-store.ts";
import { inProcessThread, Nesting } from "../src/main/nesting.ts";
import { History } from "../src/shared/document/history.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import type { Document } from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import { DEFAULT_SETTINGS } from "../src/shared/settings.ts";
import type { StockRecord } from "../src/shared/stock/stock-record.ts";
import { drawing, offcut, part, record } from "./stock-scenes.ts";

function app(document: Document = drawing([part("a", 10, 10, 60, 40)])) {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const sent: [string, unknown][] = [];
  const history = new History(document);
  const nesting = new Nesting(() => inProcessThread(25, 0));
  const looks: unknown[] = [];
  const steps: string[] = [];
  const ordered: string[] = [];
  const made = startStock(
    {
      electron: {
        ipcMain: {
          handle: (name: string, run: (...args: unknown[]) => unknown) =>
            handlers.set(name, run),
        },
      },
      shelves: new Shelves(null),
      history,
      materials: { list: () => MATERIALS },
      appWindows: () => [
        {
          webContents: {
            send: (name: string, value: unknown) => sent.push([name, value]),
          },
        },
      ],
      current: {
        locale: "de",
        settings: DEFAULT_SETTINGS,
        orders: { book: { booked: (id: string) => ordered.push(id) } },
      },
    } as never,
    {
      changed: (step: { label: string }) => steps.push(step.label),
      nesting,
      showLook: (look: unknown) => looks.push(look),
    } as never,
  );
  // biome-ignore lint/suspicious/noExplicitAny: each handle answers with its own fields.
  const call = async (name: string, ...args: unknown[]): Promise<any> =>
    handlers.get(name)?.({}, ...args);
  return { ...made, call, sent, history, nesting, looks, steps, ordered };
}

describe("the stock of the window", () => {
  it("keeps a new record with an id of its own, says why it kept none, and tells each window", async () => {
    const { call, sent } = app();
    const { id: _, ...fresh } = record();
    const saved = await call("stock-save", fresh);
    assert.match(saved.id, /^[\w-]{36}$/);
    assert.ok(saved.since);
    assert.deepEqual(await call("stock"), [saved]);
    assert.deepEqual(sent, [["stock-changed", [saved]]]);
    const { refused } = await call("stock-save", { kind: "sheet" });
    assert.equal(typeof refused, "string");
    assert.equal(typeof (await call("stock-save", null)).refused, "string");
    // In place of the one with its id, with a booking of the new number.
    const again = await call("stock-save", { ...saved, count: 9 });
    assert.deepEqual([again.id, again.bookings[0].by], [saved.id, 4]);
    // From a form that opened with 5 of them.
    const later = await call("stock-save", { ...saved, count: 6 }, 5);
    assert.equal(later.count, 10);
    // One that another computer deleted meanwhile comes back as it was typed.
    const back = await call("stock-save", { ...saved, id: "gone" });
    assert.equal(back.id, "gone");
  });

  it("counts by hand and deletes", async () => {
    const { call, stock } = app();
    stock.save(record());
    const less = await call("stock-count", "sheet", 4);
    assert.deepEqual([less.count, less.bookings[0].by], [4, -1]);
    assert.equal(await call("stock-count", "sheet", "4"), null);
    assert.equal(await call("stock-count", "gone", 4), null);
    assert.equal(await call("stock-delete", "sheet"), true);
    assert.equal(await call("stock-delete", "sheet"), false);
  });

  it("finds the offcuts that take the drawing and tells how far it is", async () => {
    const { call, stock, sent, nesting } = app();
    assert.deepEqual(await call("stock-fit"), { of: 0, fits: [] });
    stock.save(offcut("fair", 90, 60));
    sent.length = 0;
    const found = await call("stock-fit");
    assert.equal(found.of, 1);
    assert.equal(found.fits[0].id, "fair");
    assert.deepEqual(sent, [["stock-fitting", { at: 1, of: 1, fits: [] }]]);
    const ended = call("stock-fit");
    setImmediate(() => nesting.cancel());
    assert.equal(await ended, null);
  });

  it("lays the drawing onto a record as a step of the user, which the canvas shows", async () => {
    const { call, stock, history, looks, steps } = app();
    stock.save(offcut("fair", 90, 60));
    stock.save(
      record({ id: "b", kind: "blank", blank: { id: "a", name: "Tasse" } }),
    );
    const made = await call("stock-take", "fair");
    assert.deepEqual(made, { left: 0, plates: 1, turned: false });
    assert.equal(history.document.stock?.name, "Pappelsperrholz 3 mm");
    assert.equal(steps.length, 1);
    assert.equal(looks.at(-1), null);
    assert.ok(
      looks
        .filter((look) => look !== null)
        .every((look) => (look as { window?: boolean }).window),
    );
    assert.equal(await call("stock-take", "b"), null);
    assert.equal(await call("stock-take", "gone"), null);
  });

  it("books a job out as it was chosen, also for a drawing of its own", async () => {
    const { call, stock, book, ordered } = app();
    stock.save(record());
    const kept: StockRecord[] = await call(
      "stock-book",
      {
        take: [{ id: "sheet", count: 1 }],
        keep: [{ plate: 0, place: "Regal 3", square: true }],
        why: "Auftrag Sommer",
      },
      "order-1",
    );
    assert.deepEqual(ordered, ["order-1"]);
    assert.deepEqual([kept.length, kept[0]?.place], [1, "Regal 3"]);
    assert.equal(stock.find("sheet")?.count, 4);
    // What the page got wrong changes nothing.
    assert.deepEqual(await call("stock-book", null), []);
    assert.deepEqual(
      await call("stock-book", {
        take: [{ id: "sheet", count: "two" }],
        keep: [{ plate: 5, place: 7 }],
        why: 7,
      }),
      [],
    );
    assert.equal(stock.find("sheet")?.count, 4);
    const other = drawing([part("b", 10, 10, 200, 40)]);
    const [rest] = book(
      { take: [{ id: "sheet", count: 1 }], keep: [{ plate: 0 }] },
      other,
    );
    assert.equal(rest?.outline?.length, 2);
    assert.equal(stock.find("sheet")?.count, 3);
  });
});

describe("the menus", () => {
  it("open the stock from the title bar and on macOS", () => {
    let opened = 0;
    const open = () => {
      opened += 1;
    };
    const none = () => {};
    const de = textOf("de");
    const click = (items: readonly Electron.MenuItemConstructorOptions[]) =>
      (
        items.find(({ label }) => label === "Lager …")?.click as
          | (() => void)
          | undefined
      )?.();
    const more = [
      none,
      none,
      none,
      none,
      none,
      none,
      none,
      none,
      open,
    ] as const;
    click(appMenu(none, none, none, de, undefined, none, ...more));
    assert.equal(opened, 1);
    for (const { submenu } of menuBar(
      none,
      none,
      de,
      undefined,
      none,
      ...more,
    )) {
      click((submenu ?? []) as Electron.MenuItemConstructorOptions[]);
    }
    assert.equal(opened, 2);
  });
});

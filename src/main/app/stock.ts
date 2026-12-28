/**
 * The user's stock in the app: the shelf that keeps the sheets, the counts of blanks and the
 * offcuts, which holds for every project and which the computers of the user share, and what
 * the window does with it: laying the drawing onto one, looking for an offcut that takes it,
 * and booking a job out once the user said so. An agent does the same with its tools.
 */

import { randomUUID } from "node:crypto";
import { blankFrom } from "../../shared/blanks/blank-record.ts";
import type { Document } from "../../shared/document/model.ts";
import { modulesOf } from "../../shared/settings.ts";
import { type BookChoice, booked } from "../../shared/stock/book-out.ts";
import {
  counted,
  recordKept,
  type StockRecord,
  type StockWords,
  stockFrom,
  stockName,
} from "../../shared/stock/stock-record.ts";
import { offcutsToTry } from "../../shared/stock/take-stock.ts";
import { nestOnStock, offcutsThatFit, type TakingOf } from "../stock-nest.ts";
import { keepBooked } from "../stock-shelf.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";

/** What the window chose of a plan of a booking, as far as it is right. */
function choiceFrom(raw: unknown): BookChoice {
  const { take, keep, why } = (raw ?? {}) as Record<string, unknown>;
  const list = (value: unknown) =>
    (Array.isArray(value) ? value : []) as Record<string, unknown>[];
  return {
    take: list(take).map(({ id, count }) => ({
      id: String(id),
      count: Number(count) || 0,
    })),
    keep: list(keep).map(({ plate, place, square }) => ({
      plate: Number(plate),
      place: typeof place === "string" ? place : undefined,
      square: square === true,
    })),
    why: typeof why === "string" ? why : undefined,
  };
}

export function startStock(
  { electron, shelves, history, materials, appWindows, current }: AppHost,
  { changed, nesting, showLook }: DrawingPart,
) {
  const { ipcMain } = electron;
  const stock = shelves.open("stock", stockFrom);
  const blanks = shelves.open("blanks", blankFrom);
  const tellWindows = (channel: string, told: unknown) => {
    for (const window of appWindows()) {
      window.webContents.send(channel, told);
    }
  };
  stock.onChange((listed) => tellWindows("stock-changed", listed));
  const now = () => new Date().toISOString();
  const taking: TakingOf = (record) => {
    const words: StockWords = {
      blanks: blanks.list(),
      library: materials.list(),
      locale: current.locale,
    };
    return {
      library: words.library,
      locale: words.locale,
      modules: modulesOf(current.settings),
      name: stockName(record, words),
    };
  };
  /**
   * Books a job out of the stock as its plan was chosen (bookOut in book-out.ts): the drawing
   * that shows, or that of an order that is done; the offcuts kept.
   */
  const book = (
    choice: BookChoice,
    document: Document = history.document,
  ): StockRecord[] =>
    keepBooked(
      stock,
      booked(document, stock.list(), choice, materials.list(), now()),
    );
  ipcMain.handle("stock", () => stock.list());
  // A new record has no id yet, and gets one here; the answer names the record kept, or
  // says why none was.
  ipcMain.handle("stock-save", (_event, raw: unknown, from: unknown) => {
    const asked = (raw ?? {}) as Partial<StockRecord>;
    const before = asked.id === undefined ? null : stock.find(asked.id);
    try {
      return stock.save(
        recordKept(
          before ?? null,
          { ...asked, id: asked.id ?? randomUUID() },
          now(),
          Number.isInteger(from) ? (from as number) : undefined,
        ),
      );
    } catch (error) {
      return { refused: (error as Error).message };
    }
  });
  ipcMain.handle("stock-delete", (_event, id: unknown) =>
    stock.remove(String(id)),
  );
  // Another number by hand, which its bookings keep.
  ipcMain.handle("stock-count", (_event, id: unknown, count: unknown) => {
    const record = stock.find(String(id));
    return record && Number.isFinite(count)
      ? stock.save(counted(record, count as number, now()))
      : null;
  });
  // Which offcuts take all parts of the drawing, one tried after the other beside the main
  // process; null where Escape ended it.
  ipcMain.handle("stock-fit", async () => {
    const { document } = history;
    const offcuts = offcutsToTry(document, stock.list(), materials.list());
    const fits = await offcutsThatFit(
      nesting,
      document,
      offcuts,
      taking,
      (at, found) =>
        tellWindows("stock-fitting", { at, of: offcuts.length, fits: found }),
    );
    return fits && { of: offcuts.length, fits };
  });
  // Lays the drawing onto a sheet or an offcut and nests its parts there, one step.
  ipcMain.handle("stock-take", (_event, id: unknown) => {
    const record = stock.find(String(id));
    return record && record.kind !== "blank"
      ? nestOnStock(
          nesting,
          history,
          record,
          taking,
          (look) =>
            showLook(
              look?.kind === "nesting" ? { ...look, window: true } : look,
            ),
          (label, operations) =>
            changed(
              history.commit({ label, author: { kind: "user" }, operations }),
            ),
        )
      : null;
  });
  // An order that it is booked out for remembers it, so that nobody is asked again.
  ipcMain.handle("stock-book", (_event, choice: unknown, order: unknown) => {
    const kept = book(choiceFrom(choice));
    current.orders.book.booked(String(order));
    return kept;
  });
  return { stock, book };
}

/** What the other parts of the app take of the stock: its shelf, and booking a job out. */
export type StockPart = ReturnType<typeof startStock>;

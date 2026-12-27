/**
 * The orders of the user: the sheet that lists and changes them, the order of the project
 * that shows, which hears of each file that goes to xTool Studio, and what the chat's
 * agent asks about them. docs/orders.md
 */
import { randomUUID } from "node:crypto";
import path from "node:path";
import { chosenMaterial } from "../../shared/document/material-library.ts";
import { DocumentError } from "../../shared/document/model.ts";
import {
  type BookedOrder,
  orderFrom,
  PROJECT_ENDING,
} from "../../shared/orders/book.ts";
import { ordersCsv } from "../../shared/orders/csv.ts";
import { orderRows } from "../../shared/orders/list.ts";
import {
  type AgainSaid,
  fieldChanges,
  type OpenOrder,
  type OrderDraft,
  type OrderHere,
  type OrderSaved,
  type OrdersView,
} from "../../shared/orders/page.ts";
import { askedRun, untoldRun } from "../../shared/orders/runs.ts";
import { refusalWords } from "../../shared/refusal.ts";
import { failureWords } from "../failure-words.ts";
import type { LibrarySync } from "../library/sync.ts";
import { OrderBook } from "../orders/order-book.ts";
import { orderPicture } from "../orders/picture.ts";
import { writeWhole } from "../write-whole.ts";
import type { AsksPart } from "./asks.ts";
import type { FilesPart } from "./files.ts";
import type { GuidesPart } from "./guides.ts";
import type { AppHost } from "./host.ts";
import type { PicturesPart } from "./pictures.ts";
import type { ProjectPart } from "./project.ts";
import type { ResultsPart } from "./results.ts";
import type { SettingsPart } from "./settings.ts";

/** The shelf of the orders, which the computers of the user share: opened before the sharing first looks at the shelves. */
export const orderShelf = ({ shelves }: Pick<AppHost, "shelves">) =>
  shelves.open<BookedOrder>("orders", orderFrom);

export function startOrders(
  host: AppHost,
  { text, onSettings }: SettingsPart,
  { askPicture }: AsksPart,
  { shrink }: PicturesPart,
  { quoteOf }: GuidesPart,
  { opened }: ProjectPart,
  { openFile }: FilesPart,
  sync: Pick<LibrarySync, "folder">,
  results: ResultsPart,
) {
  const {
    electron,
    platform,
    history,
    work,
    materials,
    problems,
    appWindows,
    current,
  } = host;
  const { dialog, ipcMain } = electron;
  const store = orderShelf(host);
  const failed = (error: unknown) => problems.record("app", error as Error);
  const book = new OrderBook({
    store,
    folder: () => sync.folder,
    platform,
    now: () => new Date(),
    newId: randomUUID,
    materialOf: (document) => {
      const chosen = chosenMaterial(document, materials.list(), current.locale);
      return chosen
        ? {
            id: chosen.id,
            name: chosen.material?.name[current.locale] ?? chosen.name,
          }
        : undefined;
    },
    readXs: async (name, bytes) =>
      (await work.run("readXtool", { name, bytes })).document,
    openXtool: (file) => opened.openXtoolFile(file),
    projectFile: () => opened.file,
    openProject: openFile,
    designsNow: (part, offsets) => opened.designsNow(part, offsets),
    offsets: () => current.settings.deviceOffsets,
    failed,
  });

  // The order of the project that shows, for the status bar: worked out where the
  // project or an order changed, as every step of the drawing asks.
  let seen: { readonly file: string | null; readonly orders: unknown } | null =
    null;
  let shown = "null";
  const here = (): OrderHere | null => {
    const order = book.orderOf(opened.file);
    if (!order) {
      return null;
    }
    const asked = askedRun(order, new Date());
    const untold = asked
      ? undefined
      : untoldRun(order, new Date(), results.book);
    return {
      id: order.id,
      number: book.number(order),
      name: order.name,
      state: order.state,
      ...(order.due ? { due: order.due } : {}),
      ...(asked
        ? {
            asked: {
              id: asked.id,
              name: path.basename(asked.file.here, ".xs"),
            },
          }
        : {}),
      ...(untold
        ? {
            untold: {
              id: untold.id,
              name: path.basename(untold.file.here, ".xs"),
            },
          }
        : {}),
    };
  };
  current.orderHere = here;
  let changes = 0;
  const showOrder = () => {
    if (seen?.file === opened.file && seen.orders === changes) {
      return;
    }
    seen = { file: opened.file, orders: changes };
    const now = here();
    if (JSON.stringify(now) === shown) {
      return;
    }
    shown = JSON.stringify(now);
    for (const window of appWindows()) {
      window.webContents.send("order-here", now);
    }
  };
  current.showOrder = showOrder;
  store.onChange(() => {
    changes += 1;
    showOrder();
    for (const window of appWindows()) {
      window.webContents.send("orders-changed");
    }
  });
  // What came out of a run is no longer asked.
  results.onChange(() => {
    changes += 1;
    showOrder();
  });
  // Another language or currency writes the open sheet anew.
  onSettings(() => {
    changes += 1;
    showOrder();
  });
  opened.sent = (files) => void book.note(files);

  const isOpen = async (order: BookedOrder): Promise<OpenOrder["project"]> => {
    if (!order.project) {
      return "none";
    }
    return book.isOf(order, opened.file)
      ? "open"
      : (await book.projectOf(order))
        ? "there"
        : "missing";
  };
  const open = async (order: BookedOrder): Promise<OpenOrder> => ({
    order,
    number: book.number(order),
    project: await isOpen(order),
  });
  /** A change of an order: the order after it, or why it didn't happen, in the words of the window. */
  const changing = async (
    change: () => BookedOrder | null | Promise<BookedOrder | null>,
  ): Promise<OrderSaved | null> => {
    try {
      const order = await change();
      return order && (await open(order));
    } catch (error) {
      return {
        refused:
          error instanceof DocumentError
            ? refusalWords(error, current.locale)
            : failureWords(error, text),
      };
    }
  };
  /** The changes that the fields of the page ask for; an error with the words for the window where one is wrong. */
  const typed = (raw: unknown) => {
    const read = fieldChanges(raw);
    if ("wrong" in read) {
      throw new DocumentError("The price is no amount.", {
        key: read.wrong,
        values: { most: 100_000 },
      });
    }
    return read.changes;
  };
  const drawn = () => orderPicture(history.document, askPicture, shrink);
  // An order without a picture is still one, as where no window draws it.
  const picture = () =>
    drawn().catch((error: unknown) => {
      failed(error);
      return undefined;
    });
  current.orders = {
    book,
    projectFile: () => opened.file,
    saved: current.savedFirst,
    picture,
    currency: () => current.settings.currency,
  };

  ipcMain.handle(
    "orders",
    (): OrdersView => ({
      orders: orderRows(book.list()),
      currency: current.settings.currency,
    }),
  );
  ipcMain.handle("order-here", here);
  ipcMain.handle("order-open", (_event, id: unknown) =>
    changing(() => book.find(String(id))),
  );
  // What a new order starts from: the name of the project, its picture and, where every
  // figure is given, the price of a piece.
  ipcMain.handle("order-draft", async (): Promise<OrderDraft> => {
    if (opened.pristine) {
      return { name: "" };
    }
    const [small, quote] = await Promise.all([
      picture(),
      quoteOf(1).catch(() => null),
    ]);
    return {
      name: opened.name,
      ...(quote?.all ? { price: quote.all.gross } : {}),
      ...(small ? { picture: small } : {}),
    };
  });
  // A new order belongs to the project that shows, saved first where it has no file; an
  // empty drawing gives none.
  ipcMain.handle("order-add", (_event, fields: unknown) =>
    changing(async () => {
      const { name = "", ...rest } = typed(fields);
      const [file, small] = opened.pristine
        ? [null, undefined]
        : [await opened.saveFirst(text("orders.saveFirst")), await picture()];
      return book.add({
        ...rest,
        name,
        ...(file ? { project: book.place(file) } : {}),
        ...(small ? { picture: small } : {}),
      });
    }),
  );
  ipcMain.handle("order-save", (_event, id: unknown, fields: unknown) =>
    changing(() => book.change(String(id), typed(fields))),
  );
  ipcMain.handle("order-delete", (_event, id: unknown) =>
    changing(() => {
      book.remove(String(id));
      return null;
    }),
  );
  ipcMain.handle("order-picture", (_event, id: unknown) =>
    changing(async () =>
      book.change(String(id), { picture: (await drawn()) ?? null }),
    ),
  );
  // The project of an order: the one that shows, or a file that the user points at.
  ipcMain.handle("order-project", (_event, id: unknown, from: unknown) =>
    changing(async () => {
      const order = book.find(String(id));
      if (from === "open") {
        const file = await opened.saveFirst(text("orders.saveFirst"));
        return file
          ? book.change(order.id, {
              project: book.place(file),
              ...(order.picture ? {} : { picture: await picture() }),
            })
          : order;
      }
      const before = order.project?.here;
      const chosen = await dialog.showOpenDialog({
        title: text("orders.findProject"),
        ...(before ? { defaultPath: path.dirname(before) } : {}),
        filters: [{ name: "Promptline", extensions: ["promptline"] }],
        properties: ["openFile"],
      });
      const [file] = chosen.filePaths;
      return !chosen.canceled && file && PROJECT_ENDING.test(file)
        ? book.change(order.id, { project: book.place(file) })
        : order;
    }),
  );
  ipcMain.handle("order-show", async (_event, id: unknown) => {
    const file = await book.projectOf(book.find(String(id)));
    return file !== null && (await openFile(file));
  });
  // The price of so many pieces of the open drawing, as Quote reckons it; null where a
  // figure is missing, which its sheet names.
  ipcMain.handle("order-price", async (_event, count: unknown) => {
    const quote = await quoteOf(Number(count) || 1).catch(() => null);
    return quote?.all?.gross ?? null;
  });
  ipcMain.handle(
    "order-ran",
    (_event, id: unknown, run: unknown, ran: unknown) =>
      changing(
        async () =>
          (await book.ran(String(id), String(run), ran !== false)).order,
      ),
  );
  ipcMain.handle(
    "order-again",
    async (
      _event,
      id: unknown,
      run: unknown,
      anyway: unknown,
    ): Promise<AgainSaid> => {
      try {
        const made = await book.again(
          String(id),
          typeof run === "string" ? run : undefined,
          { anyway: anyway === true },
        );
        if (made.result === "failed") {
          return made;
        }
        // The page has the order; what it says of it needs only the run.
        const { order: _order, ...said } = made;
        return said;
      } catch (error) {
        return { result: "failed", why: failureWords(error, text) };
      }
    },
  );
  ipcMain.handle("orders-csv", async () => {
    const chosen = await dialog.showSaveDialog({
      defaultPath: `${text("orders.fileName")}.csv`,
      filters: [{ name: "CSV", extensions: ["csv"] }],
    });
    if (chosen.canceled || !chosen.filePath) {
      return null;
    }
    try {
      await writeWhole(
        chosen.filePath,
        Buffer.from(
          ordersCsv(book.list(), current.settings.currency, current.locale),
        ),
      );
    } catch (error) {
      return { problem: failureWords(error, text) };
    }
    return { name: path.basename(chosen.filePath) };
  });
  return { book };
}

/** What the other parts of the app take from this one. */
export type OrdersPart = ReturnType<typeof startOrders>;

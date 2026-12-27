/**
 * The orders in the main process as the window and the agent reach them: startOrders on
 * parts that stand in for the rest of the app.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { orderShelf, startOrders } from "../src/main/app/orders.ts";
import { startResults } from "../src/main/app/results.ts";
import { Shelves } from "../src/main/library/record-store.ts";
import type { SentFile } from "../src/main/sent-file.ts";
import { DEFAULT_MODULES } from "../src/shared/document/materials.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { type Locale, type Text, textOf } from "../src/shared/i18n.ts";
import type {
  AgainSaid,
  OpenOrder,
  OrderDraft,
  OrderHere,
  OrdersView,
} from "../src/shared/orders/page.ts";
import { tempFolder } from "./temp.ts";

/** The part of the orders, on an app of a drawing, its project and dialogs that the test answers. */
function started() {
  const folder = tempFolder("promptline-app-orders-");
  const file = path.join(folder, "Sign.promptline");
  const xs = path.join(folder, "Sign.xs");
  writeFileSync(file, "project");
  writeFileSync(xs, "job");
  const handlers = new Map<string, (...given: unknown[]) => unknown>();
  const messages: [string, unknown][] = [];
  const heard: (() => void)[] = [];
  const opened = {
    file: null as string | null,
    name: "Sign",
    pristine: false,
    saveFirst: async () => {
      opened.file ??= said.saves;
      return opened.file;
    },
    openXtoolFile: async () => said.refused,
    designsNow: async () => ["d1"],
    sent: (_files: readonly SentFile[]) => {},
  };
  const said = {
    saves: file as string | null,
    refused: null as string | null,
    material: null as unknown,
    openPath: undefined as string | undefined,
    noPicture: false,
    savePath: undefined as string | undefined,
    quote: { all: { gross: 1990 } } as unknown,
    asked: [] as object[],
    shown: [] as string[],
    failures: [] as unknown[],
  };
  const current = {
    locale: "en" as Locale,
    settings: { currency: "EUR", deviceOffsets: {} },
    savedFirst: async () => file,
  } as unknown as Record<string, unknown> & {
    locale: Locale;
    orders: { book: { list(): readonly { id: string }[] } } & Record<
      string,
      () => unknown
    >;
    orderHere: () => OrderHere | null;
    showOrder: () => void;
  };
  const text: Text = (key, values) => textOf(current.locale)(key, values);
  const shelves = new Shelves(path.join(folder, "data"));
  const host = {
    electron: {
      ipcMain: {
        handle: (name: string, handler: (...given: unknown[]) => unknown) =>
          handlers.set(name, handler),
      },
      dialog: {
        showOpenDialog: async (options: object) => {
          said.asked.push(options);
          return {
            canceled: said.openPath === undefined,
            filePaths: said.openPath === undefined ? [] : [said.openPath],
          };
        },
        showSaveDialog: async (options: object) => {
          said.asked.push(options);
          return {
            canceled: said.savePath === undefined,
            filePath: said.savePath,
          };
        },
      },
    },
    platform: process.platform,
    history: { document: createDocument() },
    work: {
      run: async () => ({ document: createDocument(), skipped: 0 }),
    },
    materials: { list: () => (said.material ? [said.material] : []) },
    problems: {
      record: (_kind: string, error: unknown) => said.failures.push(error),
    },
    appWindows: () => [
      {
        webContents: {
          send: (name: string, given: unknown) => messages.push([name, given]),
        },
      },
    ],
    current,
    shelves,
  };
  const { book: results, onChange } = startResults(
    host as never,
    { text } as never,
    { shrink: () => null } as never,
  );
  const { book } = startOrders(
    host as never,
    { text, onSettings: (each: () => void) => heard.push(each) } as never,
    {
      askPicture: async () => {
        if (said.noPicture) {
          throw new Error("no window");
        }
        return new Uint8Array([1]);
      },
    } as never,
    { shrink: () => new Uint8Array([2]) } as never,
    {
      quoteOf: async () => {
        if (said.quote instanceof Error) {
          throw said.quote;
        }
        return said.quote;
      },
    } as never,
    { opened } as never,
    {
      openFile: async (project: string) => {
        said.shown.push(project);
        return true;
      },
    } as never,
    { folder } as never,
    { book: results, onChange },
  );
  const ask = async (name: string, ...given: unknown[]): Promise<unknown> => {
    const handler = handlers.get(name);
    assert.ok(handler, name);
    return handler({}, ...given);
  };
  const job = (): SentFile => ({
    plate: 0,
    file: xs,
    name: "Sign",
    design: "d1",
    made: true,
    project: opened.file,
    document: createDocument(),
    modules: DEFAULT_MODULES,
    own: {},
  });
  return {
    folder,
    file,
    xs,
    opened,
    said,
    current,
    book,
    results,
    ask,
    job,
    messages,
    heard,
    host,
    shelves,
  };
}

/** A drawing with a mark on it, so that it has a picture. */
function marked(): Document {
  const base = createDocument();
  const [layer] = base.layers;
  assert.ok(layer);
  return {
    ...base,
    layers: [{ ...layer, objects: ["a"] }],
    objects: {
      a: {
        id: "a",
        kind: "rect",
        name: "A",
        transform: [1, 0, 0, 1, 10, 10],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width: 10,
        height: 10,
        cornerRadius: 0,
      },
    },
  };
}

describe("the orders of the app", () => {
  it("starts a new order from the drawing that is open, and saves its project first", async () => {
    const app = started();
    app.host.history.document = marked();
    assert.deepEqual(await app.ask("order-draft"), {
      name: "Sign",
      price: 1990,
      picture: "data:image/jpeg;base64,Ag==",
    } satisfies OrderDraft);
    const added = (await app.ask("order-add", {
      name: "Door sign",
      customer: "Muster",
      price: "19,90",
    })) as OpenOrder;
    assert.equal(added.number, "1");
    assert.equal(added.project, "open");
    assert.equal(added.order.project?.shared, "Sign.promptline");
    assert.equal(added.order.picture, "data:image/jpeg;base64,Ag==");
    const { orders, currency } = (await app.ask("orders")) as OrdersView;
    assert.equal(currency, "EUR");
    assert.deepEqual(
      orders.map(({ name, price }) => [name, price]),
      [["Door sign", 1990]],
    );
    // The window hears of it, and shows it in its status bar.
    assert.ok(app.messages.some(([name]) => name === "orders-changed"));
    assert.deepEqual(app.messages[0], [
      "order-here",
      {
        id: added.order.id,
        number: "1",
        name: "Door sign",
        state: "offer",
      },
    ]);
    // A quote that lacks a figure, or fails, gives no price.
    app.said.quote = { needs: ["hour"] };
    app.host.history.document = createDocument();
    assert.deepEqual(await app.ask("order-draft"), { name: "Sign" });
    assert.equal(await app.ask("order-price", 3), null);
    app.said.quote = new Error("no price");
    assert.deepEqual(await app.ask("order-draft"), { name: "Sign" });
    assert.equal(await app.ask("order-price", "x"), null);
    app.said.quote = { all: { gross: 500 } };
    assert.equal(await app.ask("order-price", 3), 500);
  });

  it("takes an order without a project from an empty drawing, or where the user doesn't save", async () => {
    const app = started();
    app.opened.pristine = true;
    assert.deepEqual(await app.ask("order-draft"), { name: "" });
    const none = (await app.ask("order-add", { name: "A" })) as OpenOrder;
    assert.equal(none.project, "none");
    app.opened.pristine = false;
    app.said.saves = null;
    const unsaved = (await app.ask("order-add", { name: "B" })) as OpenOrder;
    assert.equal(unsaved.project, "none");
    assert.deepEqual(await app.ask("order-add", {}), {
      refused: "An order needs a title.",
    });
  });

  it("keeps each field as it changes, and says in words what is wrong", async () => {
    const app = started();
    const { order } = (await app.ask("order-add", { name: "A" })) as OpenOrder;
    const save = (fields: object) => app.ask("order-save", order.id, fields);
    assert.equal(
      ((await save({ due: "2026-12-24" })) as OpenOrder).order.due,
      "2026-12-24",
    );
    assert.equal(app.current.orderHere()?.due, "2026-12-24");
    app.current.locale = "de";
    assert.deepEqual(await save({ price: "viel" }), {
      refused: textOf("de")("orders.wrongPrice", { most: 100_000 }),
    });
    app.current.locale = "en";
    assert.match(
      ((await app.ask("order-save", "none", {})) as { refused: string })
        .refused,
      /no longer there/,
    );
    assert.equal(
      ((await app.ask("order-open", order.id)) as OpenOrder).number,
      "1",
    );
    assert.equal(await app.ask("order-delete", order.id), null);
    assert.equal(app.book.list().length, 0);
    assert.equal(app.current.orderHere(), null);
  });

  it("gives an order its project: the open one, or a file that the user points at", async () => {
    const app = started();
    app.opened.pristine = true;
    app.host.history.document = marked();
    const { order } = (await app.ask("order-add", { name: "A" })) as OpenOrder;
    app.opened.pristine = false;
    const from = (way: string) =>
      app.ask("order-project", order.id, way) as Promise<OpenOrder>;
    app.said.saves = null;
    assert.equal((await from("open")).project, "none");
    app.said.saves = app.file;
    const taken = await from("open");
    assert.equal(taken.project, "open");
    assert.ok(taken.order.picture);
    // Taken again, its picture stays; a new one only where the user asks.
    app.host.history.document = createDocument();
    assert.ok((await from("open")).order.picture);
    assert.equal(
      ((await app.ask("order-picture", order.id)) as OpenOrder).order.picture,
      undefined,
    );
    // Where the window draws none, it says so and stays.
    app.host.history.document = marked();
    app.said.noPicture = true;
    assert.match(
      ((await app.ask("order-picture", order.id)) as { refused: string })
        .refused,
      /no window/,
    );
    // Cancelled, or no project: it stays as it was.
    assert.equal((await from("file")).order.project?.here, app.file);
    assert.equal(
      (app.said.asked[0] as { defaultPath?: string }).defaultPath,
      app.folder,
    );
    app.said.openPath = path.join(app.folder, "notes.txt");
    assert.equal((await from("file")).order.project?.here, app.file);
    const other = path.join(app.folder, "Other.promptline");
    writeFileSync(other, "other");
    app.said.openPath = other;
    assert.equal((await from("file")).project, "there");
    assert.equal(await app.ask("order-show", order.id), true);
    assert.deepEqual(app.said.shown, [other]);
    app.said.openPath = path.join(app.folder, "Gone.promptline");
    assert.equal((await from("file")).project, "missing");
    assert.equal(await app.ask("order-show", order.id), false);
    // One without a project starts the dialog where the system does, and one that the
    // window draws no picture for is an order all the same.
    const second = (await app.ask("order-add", { name: "B" })) as OpenOrder;
    assert.equal(second.order.picture, undefined);
    assert.equal(app.said.failures.length, 1);
    await app.ask("order-save", second.order.id, {});
    app.book.change(second.order.id, { project: null });
    await app.ask("order-project", second.order.id, "file");
    assert.ok(!("defaultPath" in (app.said.asked.at(-1) ?? {})));
  });

  it("notes what went to xTool Studio, asks whether it ran, and makes it again", async () => {
    const app = started();
    app.said.material = {
      id: "birch-3",
      name: { en: "Birch", de: "Birke" },
      thickness: 3,
      laser: {},
    };
    const { order } = (await app.ask("order-add", { name: "A" })) as OpenOrder;
    const job = app.job();
    app.opened.sent([
      {
        ...job,
        document: {
          ...job.document,
          material: { id: "birch-3", name: "Birch" },
        } as Document,
      },
    ]);
    const until = Date.now() + 5_000;
    while (!app.current.orderHere()?.asked && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const asked = app.current.orderHere()?.asked;
    assert.equal(asked?.name, "Sign");
    assert.ok(
      app.messages.some(
        ([name, given]) =>
          name === "order-here" && (given as OrderHere | null)?.asked,
      ),
    );
    const ran = (await app.ask("order-ran", order.id, asked?.id)) as OpenOrder;
    assert.ok(ran.order.runs[0]?.ran);
    assert.deepEqual(ran.order.runs[0]?.material, {
      id: "birch-3",
      name: "Birch",
    });
    assert.equal(app.current.orderHere()?.asked, undefined);
    const again = (await app.ask("order-again", order.id)) as AgainSaid;
    assert.ok(again.result === "opened");
    assert.ok(again.same && again.project === "open");
    assert.ok(!("order" in again));
    app.said.refused = "xTool Studio isn't there.";
    assert.deepEqual(await app.ask("order-again", order.id, asked?.id, true), {
      result: "failed",
      why: "xTool Studio isn't there.",
    });
    assert.equal(
      ((await app.ask("order-again", "none")) as AgainSaid).result,
      "failed",
    );
    const back = (await app.ask(
      "order-ran",
      order.id,
      asked?.id,
      false,
    )) as OpenOrder;
    assert.ok(back.order.runs.every((run) => !run.ran));
    // A file changed since is read back by the long work.
    writeFileSync(app.xs, "changed");
    const changed = (await app.ask(
      "order-ran",
      order.id,
      asked?.id,
      true,
    )) as OpenOrder;
    assert.equal(changed.order.runs.find((run) => run.ran)?.edited, true);
    assert.deepEqual(app.said.failures, []);
    // A material of Promptline's that the user deleted keeps its name.
    app.said.material = null;
    app.opened.sent([
      {
        ...job,
        plate: 1,
        document: {
          ...job.document,
          material: { id: "birch-plywood-3", name: "Birch plywood" },
        } as Document,
      },
    ]);
    await app.book.note([]);
    assert.ok(
      app.book
        .find(order.id)
        .runs.some((run) => run.material?.name === "Birch plywood"),
    );
    // One that is gone is told to the report of a problem, not to the user.
    app.opened.sent([{ ...job, file: path.join(app.folder, "Gone.xs") }]);
    while (app.said.failures.length === 0 && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.equal(app.said.failures.length, 1);
  });

  it("asks how the file that ran came out, until somebody says so", async () => {
    const app = started();
    const { order } = (await app.ask("order-add", { name: "A" })) as OpenOrder;
    const document = marked();
    await app.book.note([
      {
        ...app.job(),
        project: app.file,
        document: {
          ...document,
          material: { id: "birch-3", name: "Birch" },
          layers: document.layers.map((layer) => ({
            ...layer,
            process: "cut",
            laser: { power: 60, speed: 12, passes: 1 },
          })),
        } as Document,
      },
    ]);
    const asked = app.current.orderHere()?.asked;
    assert.ok(asked);
    assert.equal(app.current.orderHere()?.untold, undefined);
    await app.ask("order-ran", order.id, asked.id, true);
    assert.deepEqual(app.current.orderHere()?.untold, {
      id: asked.id,
      name: "Sign",
    });
    const [run] = app.book.find(order.id).runs;
    app.results.add({
      material: { id: "birch-3", name: "Birch" },
      device: "X1",
      note: "",
      run: asked.id,
      answers: (run?.values ?? []).map((work) => ({
        work,
        verdict: "good",
        next: false,
      })),
    });
    assert.equal(app.current.orderHere()?.untold, undefined);
    const last = app.messages.findLast(([name]) => name === "order-here");
    assert.equal((last?.[1] as OrderHere | undefined)?.untold, undefined);
  });

  it("shows another order only where the project, an order or the settings changed", async () => {
    const app = started();
    await app.ask("order-add", { name: "A" });
    assert.deepEqual(await app.ask("order-here"), app.current.orderHere());
    const count = () =>
      app.messages.filter(([name]) => name === "order-here").length;
    const before = count();
    app.current.showOrder();
    for (const each of app.heard) {
      each();
    }
    assert.equal(count(), before);
    app.opened.file = null;
    app.current.showOrder();
    assert.equal(count(), before + 1);
    assert.deepEqual(app.messages.at(-1), ["order-here", null]);
  });

  it("saves the list as a table where the user chooses", async () => {
    const app = started();
    await app.ask("order-add", { name: "A", contact: "Musterweg 1" });
    assert.equal(await app.ask("orders-csv"), null);
    app.said.savePath = path.join(app.folder, "Orders.csv");
    assert.deepEqual(await app.ask("orders-csv"), { name: "Orders.csv" });
    assert.match(readFileSync(app.said.savePath, "utf8"), /Musterweg 1/);
    app.said.savePath = path.join(app.folder, "no", "such", "Orders.csv");
    const { problem } = (await app.ask("orders-csv")) as { problem: string };
    assert.ok(problem.length > 0);
    assert.ok(!existsSync(app.said.savePath));
  });

  it("lends the agent the same orders, and shares them as a shelf of the library", async () => {
    const app = started();
    await app.ask("order-add", { name: "A" });
    assert.equal(app.current.orders.book.list().length, 1);
    assert.equal(app.current.orders.projectFile?.(), app.file);
    assert.equal(await app.current.orders.saved?.(), app.file);
    assert.equal(await app.current.orders.picture?.(), undefined);
    assert.equal(app.current.orders.currency?.(), "EUR");
    assert.equal(orderShelf(app).list().length, 1);
  });
});

import assert from "node:assert/strict";
import { appendFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { RecordStore } from "../src/main/library/record-store.ts";
import { OrderBook } from "../src/main/orders/order-book.ts";
import { designRegion, orderPicture } from "../src/main/orders/picture.ts";
import { candidates, isPlaceOf, placeOf } from "../src/main/orders/place.ts";
import type { SentFile } from "../src/main/sent-file.ts";
import { digestOf } from "../src/main/written-files.ts";
import { DEFAULT_MODULES } from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { type BookedOrder, orderFrom } from "../src/shared/orders/book.ts";
import { tempFolder } from "./temp.ts";

/** A drawing for the X1 with a rectangle to cut, at a power. */
function drawing(power = 60, name = "Outline"): Document {
  const base = createDocument({ width: 200, height: 100, machine: "x1" });
  const [layer] = base.layers;
  assert.ok(layer);
  return {
    ...base,
    layers: [
      {
        ...layer,
        name,
        process: "cut",
        laser: { power, speed: 12, passes: 1 },
        objects: ["part"],
      },
    ],
    objects: {
      part: {
        id: "part",
        kind: "rect",
        name: "Part",
        transform: [1, 0, 0, 1, 20, 10],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width: 60,
        height: 30,
        cornerRadius: 0,
      } as DrawObject,
    },
  };
}

/** A book in a folder of its own, with what the app lends it as the test sets it. */
function made(store = new RecordStore<BookedOrder>("orders", null, orderFrom)) {
  const folder = tempFolder("promptline-orders-");
  const project = path.join(folder, "Box.promptline");
  const xs = path.join(folder, "Box.xs");
  writeFileSync(project, "project");
  writeFileSync(xs, "first");
  const said = {
    now: new Date("2026-12-18T10:00:00.000Z"),
    open: project as string | null,
    designs: ["d1"] as readonly string[] | null,
    refused: null as string | null,
    projectOpens: true,
    material: undefined as { id: string; name: string } | undefined,
    read: (): Document => drawing(75, "Schneiden"),
    opened: [] as string[],
    projects: [] as string[],
    failures: [] as unknown[],
  };
  let id = 0;
  const book = new OrderBook({
    store,
    folder: () => folder,
    platform: process.platform,
    now: () => said.now,
    newId: () => {
      id += 1;
      return `id-${id}`;
    },
    materialOf: () => said.material,
    readXs: async () => said.read(),
    openXtool: async (file) => {
      said.opened.push(file);
      return said.refused;
    },
    projectFile: () => said.open,
    openProject: async (file) => {
      said.projects.push(file);
      return said.projectOpens;
    },
    designsNow: async () => said.designs,
    offsets: () => ({}),
    failed: (error) => said.failures.push(error),
  });
  const sent = (changes: Partial<SentFile> = {}): SentFile => ({
    plate: 0,
    file: xs,
    name: "Box",
    design: "d1",
    made: true,
    project,
    document: drawing(),
    modules: DEFAULT_MODULES,
    own: {},
    ...changes,
  });
  const order = () => book.add({ name: "Box", project: book.place(project) });
  const later = (minutes: number) => {
    said.now = new Date(said.now.getTime() + minutes * 60_000);
  };
  return { folder, project, xs, said, book, sent, order, later };
}

describe("where a file of an order lies", () => {
  it("is known by its path here and from the shared folder", () => {
    assert.deepEqual(
      placeOf(
        "D:\\Cloud\\Work\\Box.promptline",
        "D:\\Cloud\\Promptline",
        "win32",
      ),
      {
        here: "D:\\Cloud\\Work\\Box.promptline",
        shared: "../Work/Box.promptline",
      },
    );
    // Nothing shared, or on another drive: only its path here.
    assert.deepEqual(placeOf("D:\\Box.xs", null, "win32"), {
      here: "D:\\Box.xs",
    });
    assert.deepEqual(placeOf("C:\\Box.xs", "D:\\Cloud", "win32"), {
      here: "C:\\Box.xs",
    });
  });

  it("is found on another computer by the shared folder there", () => {
    const place = {
      here: "D:\\Cloud\\Work\\Box.xs",
      shared: "../Work/Box.xs",
    };
    assert.deepEqual(candidates(place, "/home/me/cloud/lib", "linux"), [
      "/home/me/cloud/Work/Box.xs",
    ]);
    // The one in the shared folder first: another file may lie at the path noted there.
    assert.deepEqual(candidates(place, "E:\\Cloud\\lib", "win32"), [
      "E:\\Cloud\\Work\\Box.xs",
      "D:\\Cloud\\Work\\Box.xs",
    ]);
    assert.deepEqual(candidates(place, "D:\\Cloud\\lib", "win32"), [
      "D:\\Cloud\\Work\\Box.xs",
    ]);
    assert.deepEqual(candidates({ here: "/a/b.xs" }, "/c", "linux"), [
      "/a/b.xs",
    ]);
    assert.ok(
      isPlaceOf(place, "e:\\cloud\\work\\box.XS", "E:\\Cloud\\lib", "win32"),
    );
    assert.ok(
      !isPlaceOf(
        place,
        "/home/me/cloud/work/Box.xs",
        "/home/me/cloud/lib",
        "linux",
      ),
    );
  });
});

describe("the book of the orders", () => {
  it("opens the file that ran, not another of its name at the path of the other computer", async () => {
    const store = new RecordStore<BookedOrder>("orders", null, orderFrom);
    const there = made(store);
    const here = made(store);
    const { id } = there.order();
    await there.book.note([there.sent()]);
    await there.book.ran(id);
    const [run] = there.book.find(id).runs;
    assert.ok(run);
    // The service brought the file here; at the path noted there lies another one now.
    writeFileSync(here.xs, "first");
    writeFileSync(there.xs, "of another job");
    assert.deepEqual(await here.book.fileOf(run), {
      state: "same",
      path: here.xs,
    });
    // The other way round, by what it holds and not by where it lies.
    writeFileSync(here.xs, "of another job");
    writeFileSync(there.xs, "first");
    assert.deepEqual(await here.book.fileOf(run), {
      state: "same",
      path: there.xs,
    });
    // Where neither is the one that ran, the one of the shared folder is the changed one.
    writeFileSync(there.xs, "of a third");
    assert.deepEqual(await here.book.fileOf(run), {
      state: "changed",
      path: here.xs,
    });
  });

  it("remembers that an order was booked out of the stock", () => {
    const { book, order, said } = made();
    const { id } = order();
    book.booked(id);
    assert.equal(book.find(id).booked, said.now.toISOString());
    book.booked("gone");
    assert.equal(book.list().length, 1);
  });

  it("counts, finds, changes and removes", () => {
    const { book } = made();
    const one = book.add({ name: "Box" });
    const two = book.add({ name: "Sign", customer: "Muster" });
    assert.deepEqual([one.number, two.number], [1, 2]);
    assert.equal(book.number(two), "2");
    for (const ref of [two.id, "2", "#2", "Nr. 2", "no 2"]) {
      assert.equal(book.find(ref).id, two.id, ref);
    }
    assert.throws(() => book.find("9"), /There is no order 9/);
    assert.equal(book.change("1", { state: "done" }).state, "done");
    book.remove("1");
    assert.deepEqual(
      book.list().map(({ name }) => name),
      ["Sign"],
    );
  });

  it("knows the order of a project, first the one in production", () => {
    const { book, project, order } = made();
    assert.equal(book.orderOf(project), undefined);
    const first = order();
    const second = order();
    assert.equal(book.orderOf(project)?.id, second.id);
    book.change(first.id, { state: "making" });
    assert.equal(book.orderOf(project)?.id, first.id);
    book.change(first.id, { state: "delivered" });
    assert.equal(book.orderOf(project)?.id, second.id);
    assert.equal(book.orderOf(null), undefined);
    assert.equal(book.isOf(book.add({ name: "None" }), project), false);
  });

  it("notes what went to xTool Studio with the values of the drawing", async () => {
    const { book, said, sent, order, xs, project } = made();
    said.material = { id: "birch-3", name: "Birch" };
    const { id } = order();
    await book.note([
      sent({
        step: "cut x1",
        print: 1,
        some: true,
        inks: { passes: new Map() } as never,
      }),
      sent({ project: null }),
    ]);
    const [run, ...more] = book.find(id).runs;
    assert.equal(more.length, 0);
    assert.equal(run?.hash, digestOf(Buffer.from("first")));
    assert.deepEqual(run?.part, { step: "cut x1", print: 1, some: true });
    assert.deepEqual(run?.material, said.material);
    assert.equal(run?.device, "X1");
    assert.equal(run?.file.here, xs);
    assert.equal(run?.values[0]?.laser?.power, 60);
    // One that is gone before it is read is told, and the next is noted all the same.
    await book.note([
      sent({ file: path.join(path.dirname(project), "Gone.xs") }),
      sent({ plate: 1 }),
    ]);
    assert.equal(said.failures.length, 1);
    assert.equal(book.find(id).runs.length, 1);
  });

  it("reads a file opened again only where xTool Studio changed it", async () => {
    const { book, said, sent, order, xs, later } = made();
    const { id } = order();
    const powers = () =>
      book
        .find(id)
        .runs.map(({ values, edited }) => [values[0]?.laser?.power, edited]);
    // Not known yet: what it holds, which here is another power than the drawing's.
    await book.note([sent({ made: false })]);
    assert.deepEqual(powers(), [[75, true]]);
    later(1);
    await book.note([sent({ made: false })]);
    assert.deepEqual(powers(), [[75, true]]);
    await book.note([sent()]);
    assert.deepEqual(powers(), [[60, undefined]]);
    await book.note([sent({ made: false })]);
    assert.deepEqual(powers(), [[60, undefined]]);
    // Changed there since: with its values, or marked alone where it can't be read.
    writeFileSync(xs, "changed");
    said.read = () => drawing(80);
    await book.note([sent({ made: false })]);
    assert.deepEqual(powers(), [[80, true]]);
    writeFileSync(xs, "changed again");
    said.read = () => {
      throw new Error("no file of xTool Studio");
    };
    await book.note([sent({ made: false })]);
    assert.deepEqual(powers(), [[60, true]]);
    assert.equal(said.failures.length, 1);
    // A file that Promptline wrote before it had an order, as the drawing has it.
    const other = made();
    other.said.read = () => drawing(60, "Schneiden");
    const its = other.order();
    await other.book.note([other.sent({ made: false })]);
    assert.equal(other.book.find(its.id).runs[0]?.edited, undefined);
    other.said.read = () => {
      throw new Error("no file of xTool Studio");
    };
    const third = made();
    third.said.read = other.said.read;
    const thirds = third.order();
    await third.book.note([third.sent({ made: false })]);
    assert.equal(third.book.find(thirds.id).runs[0]?.edited, undefined);
  });

  it("marks what ran, with what the file holds by then, and takes it back", async () => {
    const { book, said, sent, order, xs } = made();
    const { id } = order();
    await assert.rejects(
      book.ran(id),
      /no such file that went to xTool Studio/,
    );
    void book.note([sent()]);
    // The click right after waits for the note.
    const noted = await book.ran(id);
    assert.equal(noted.run.ran, said.now.toISOString());
    assert.equal(noted.order.state, "making");
    assert.equal(noted.run.edited, undefined);
    assert.equal((await book.ran(id, noted.run.id, false)).run.ran, undefined);
    appendFileSync(xs, " changed");
    said.read = () => drawing(80);
    const changed = await book.ran("1", noted.run.id);
    assert.equal(changed.run.edited, true);
    assert.equal(changed.run.values[0]?.laser?.power, 80);
    assert.equal(changed.run.hash, digestOf(Buffer.from("first changed")));
    // Marked once more, it stays; gone, it ran all the same.
    await book.ran("1", noted.run.id);
    // Without its id, what is taken back is what ran last, never a file that waits.
    assert.equal((await book.ran("1", undefined, false)).run.id, noted.run.id);
    rmSync(xs);
    assert.ok((await book.ran("1", noted.run.id)).run.ran);
    await assert.rejects(book.ran(id, "none"), /no such file/);
  });

  it("opens exactly the file that ran, with its project", async () => {
    const { book, said, sent, order, xs, project, later } = made();
    const { id } = order();
    assert.equal((await book.again(id)).result, "never");
    await book.note([sent()]);
    await book.ran(id);
    later(5);
    const again = await book.again(id);
    assert.ok(again.result === "opened");
    assert.deepEqual(
      [again.same, again.project, again.design],
      [true, "open", "same"],
    );
    assert.deepEqual(said.opened, [xs]);
    // It is asked about anew, as a run of its own.
    assert.equal(book.find(id).runs.length, 2);
    // Another project is shown first, and a design changed since is said.
    said.open = null;
    said.designs = ["d2"];
    const shown = await book.again(id);
    assert.ok(shown.result === "opened");
    assert.deepEqual([shown.project, shown.design], ["open", "changed"]);
    assert.deepEqual(said.projects, [project]);
    said.designs = null;
    const unknown = await book.again(id);
    assert.ok(unknown.result === "opened" && unknown.design === "unknown");
    // An agent at work keeps its tab: the project opens after it.
    const agents = await book.again(id, undefined, { later: true });
    assert.ok(agents.result === "opened" && agents.project === "later");
    said.projectOpens = false;
    const closed = await book.again(id);
    assert.ok(closed.result === "opened" && closed.project === "closed");
    rmSync(project);
    const gone = await book.again(id);
    assert.ok(gone.result === "opened" && gone.project === "missing");
    book.change(id, { project: null });
    const none = await book.again(id);
    assert.ok(none.result === "opened" && none.project === "none");
  });

  it("says where the file isn't the one that ran, or gone, and asks which of several", async () => {
    const { book, said, sent, order, xs } = made();
    const { id } = order();
    await book.note([sent()]);
    const { run } = await book.ran(id);
    writeFileSync(xs, "other");
    assert.equal((await book.again(id)).result, "changed");
    assert.equal(said.opened.length, 0);
    const anyway = await book.again(id, run.id, { anyway: true });
    assert.ok(anyway.result === "opened" && !anyway.same);
    said.refused = "xTool Studio isn't there.";
    assert.deepEqual(await book.again(id, run.id, { anyway: true }), {
      result: "failed",
      why: "xTool Studio isn't there.",
    });
    rmSync(xs);
    assert.equal((await book.again(id)).result, "missing");
    writeFileSync(xs, "first");
    await book.note([sent({ plate: 1, name: "Box 2" })]);
    await book.ran(id);
    const which = await book.again(id);
    assert.ok(which.result === "choose" && which.runs.length === 2);
    assert.equal((await book.again(id, "none")).result, "never");
  });

  it("finds no project where the path is a folder", async () => {
    const { book, folder } = made();
    const it = book.add({
      name: "A",
      project: { here: folder },
    });
    assert.equal(await book.projectOf(it), null);
    assert.equal(await book.projectOf(book.add({ name: "B" })), null);
  });
});

describe("the picture of an order", () => {
  it("shows what lies on the first plate, close around it", () => {
    const { x, y, width, height } = designRegion(drawing()) ?? {};
    assert.deepEqual(
      [x, y, width, height].map((each) => each?.toFixed(1)),
      ["16.4", "6.4", "67.2", "37.2"],
    );
    const hidden = drawing();
    assert.equal(
      designRegion({
        ...hidden,
        layers: hidden.layers.map((layer) => ({ ...layer, visible: false })),
      }),
      null,
    );
    // A text whose shape nobody knows yet takes no room of its own.
    const text = drawing();
    assert.equal(
      designRegion({
        ...text,
        objects: {
          part: { ...text.objects.part, kind: "text", text: "A" } as never,
        },
      }),
      null,
    );
  });

  it("is a small JPEG of the window's, or none", async () => {
    const asked: unknown[] = [];
    const ask = (async (...given: unknown[]) => {
      asked.push(given.slice(1));
      return new Uint8Array([1, 2, 3]);
    }) as never;
    assert.equal(
      await orderPicture(drawing(), ask, () => new Uint8Array([4])),
      "data:image/jpeg;base64,BA==",
    );
    assert.deepEqual(asked, [
      [181, true, { region: designRegion(drawing()), shrunk: true }],
    ]);
    const none = createDocument();
    const never = () => null;
    assert.equal(await orderPicture(none, ask, never), undefined);
    assert.equal(await orderPicture(drawing(), ask, never), undefined);
    assert.equal(
      await orderPicture(
        drawing(),
        (async () => ({ why: "no window" })) as never,
        never,
      ),
      undefined,
    );
    assert.equal(
      await orderPicture(drawing(), ask, () => new Uint8Array(60_000)),
      undefined,
    );
  });
});

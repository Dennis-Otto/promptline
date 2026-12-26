import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it, mock } from "node:test";
import { Worker } from "node:worker_threads";
import { deflateSync, strFromU8, unzipSync } from "fflate";
import { mainFont, mainFontBytes } from "../src/main/font.ts";
import { gifOf } from "../src/main/solidcraft/views.ts";
import {
  checkReport,
  designOf,
  inlineWork,
  JOBS,
  packTabs,
} from "../src/main/work/jobs.ts";
import {
  answer,
  SIDE_BY_SIDE,
  SIDE_IDLE,
  SIDE_THREADS,
  THREAD_FAILURES,
  transferOf,
  type WorkerLike,
  WorkPool,
  type WorkReply,
  type WorkRequest,
  WorkThread,
} from "../src/main/work/thread.ts";
import { zipFiles } from "../src/main/zip-pack.ts";
import { fromJson, inTexts } from "../src/shared/as-json.ts";
import {
  emptyMosaic,
  greyTile,
  mosaicPreview,
} from "../src/shared/camera/mosaic.ts";
import { type ChatLog, EMPTY_CHAT } from "../src/shared/chat-log.ts";
import {
  boxesOf,
  checkDocument,
  seedBoxes,
} from "../src/shared/document/check.ts";
import { packProject, unpackProjectFile } from "../src/shared/document/file.ts";
import { DEFAULT_MODULES } from "../src/shared/document/materials.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { personalRequest } from "../src/shared/document/personalize.ts";
import { workedAhead } from "../src/shared/document/plates.ts";
import { DEFAULT_RATES, priceOf } from "../src/shared/document/price.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { textOutline } from "../src/shared/document/text.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { tempFolder } from "./temp.ts";

const CHAT: ChatLog = {
  session: "s-1",
  entries: [{ type: "user", prompt: "Draw a frame", chips: [] }],
};

/** The start document with a square, beyond the artboard where x says so. */
function drawing(x = 20): Document {
  const start = startDocument("en");
  const layer = start.layers[0] as Document["layers"][number];
  const square = {
    id: "sq",
    name: "Square",
    kind: "rect",
    width: 10,
    height: 10,
    cornerRadius: 0,
    transform: [1, 0, 0, 1, x, 10],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
  } as DrawObject;
  return {
    ...start,
    objects: { ...start.objects, sq: square },
    layers: [
      { ...layer, objects: [...layer.objects, "sq"] },
      ...start.layers.slice(1),
    ],
  };
}

/** A thread that answers when the test says so, as node:worker_threads would. */
class FakeThread implements WorkerLike {
  readonly posted: WorkRequest[] = [];
  readonly listeners: Record<string, ((value: never) => void)[]> = {
    message: [],
    error: [],
    exit: [],
  };
  unrefed = false;
  terminated = 0;
  postMessage(request: WorkRequest): void {
    this.posted.push(request);
  }
  on(event: string, listener: (value: never) => void): this {
    this.listeners[event]?.push(listener);
    return this;
  }
  unref(): void {
    this.unrefed = true;
  }
  async terminate(): Promise<number> {
    this.terminated += 1;
    return 0;
  }
  /** Answers a job that was posted, as the thread does. */
  reply(at: number): void {
    this.send(answer(this.posted[at] as WorkRequest));
  }
  send(reply: WorkReply): void {
    for (const listener of this.listeners.message ?? []) {
      listener(reply as never);
    }
  }
  emit(event: "error" | "exit"): void {
    // As Node does: an error that nobody listens for ends the process.
    assert.ok(event === "exit" || this.listeners.error?.length, "Uncaught.");
    for (const listener of this.listeners[event] ?? []) {
      listener((event === "error" ? new Error("gone") : 1) as never);
    }
  }
}

describe("the long work of the main process", () => {
  it("packs a project and reads it back, its chat with it", () => {
    const bytes = JOBS.pack({ document: drawing(), chat: CHAT, app: "0.1.0" });
    assert.deepEqual(unpackProjectFile(bytes), {
      document: drawing(),
      chat: CHAT,
    });
    assert.deepEqual(JOBS.unpack(bytes), {
      document: drawing(),
      chat: CHAT,
    });
    assert.throws(() => JOBS.unpack(new Uint8Array([1, 2, 3])), DocumentError);
  });

  it("opens a project by its file as its JSON, and works out what is asked of it first, once, for the project opened last", () => {
    const folder = tempFolder("promptline-work-");
    const file = path.join(folder, "Probe.promptline");
    writeFileSync(
      file,
      JOBS.pack({ document: drawing(), chat: CHAT, app: "0.1.0" }),
    );
    const first = JOBS.open({ file: file });
    assert.deepEqual(fromJson(inTexts(first.json)), drawing());
    assert.deepEqual(fromJson(inTexts(first.chat)), CHAT);
    const second = JOBS.open({ file: file });
    assert.equal(second.opening, first.opening + 1);
    // What was asked of the first is gone with the second, and that of the second comes
    // once, its boxes before the rest.
    assert.equal(JOBS.openedAhead(first.opening), null);
    const document = fromJson<Document>(inTexts(second.json));
    const told: Float64Array[] = [];
    const ahead = JOBS.openedAhead(second.opening, (boxes) => {
      told.push(boxes);
    });
    assert.deepEqual(told, [boxesOf(document)]);
    assert.deepEqual(
      ahead,
      workedAhead(document, () => {}),
    );
    assert.equal(JOBS.openedAhead(second.opening), null);
    // Where nothing hears the boxes on the way, the rest comes all the same.
    const third = JOBS.open({ file: file });
    assert.deepEqual(JOBS.openedAhead(third.opening), ahead);
    writeFileSync(file, new Uint8Array([1, 2, 3]));
    assert.throws(() => JOBS.open({ file: file }), DocumentError);
    assert.throws(
      () => JOBS.open({ file: path.join(folder, "Gone") }),
      /ENOENT/,
    );
    // The main process takes the boxes for the same objects; boxes of another number it leaves.
    const boxes = told[0] as Float64Array;
    const copy = structuredClone(document);
    seedBoxes(copy, new Float64Array(3).fill(1234));
    assert.deepEqual(boxesOf(copy), boxes);
    const seeded = structuredClone(document);
    seedBoxes(seeded, boxes);
    assert.deepEqual(boxesOf(seeded), boxes);
    // An object that the thread found without a box keeps none.
    const boxless = structuredClone(document);
    const numbers = Object.keys(boxless.objects).length * 5;
    seedBoxes(boxless, new Float64Array(numbers));
    assert.deepEqual([...boxesOf(boxless)], new Array(numbers).fill(0));
  });

  it("packs the tabs with changes: one as its file, several stored in an archive", (t) => {
    // A project file carries the time it was packed, in steps of two seconds: the clock
    // stands still, so that the file packed below is the one in the archive, byte for
    // byte, even where a step of the clock falls between the two.
    t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 15, 12) });
    const one = packTabs([{ document: drawing(), chat: CHAT }], "0.1.0");
    assert.deepEqual(unpackProjectFile(one).chat, CHAT);
    const both = JOBS.packTabs({
      tabs: [
        { document: drawing(), chat: CHAT },
        { document: drawing(30), chat: EMPTY_CHAT },
      ],
      app: "0.1.0",
    });
    const files = unzipSync(both);
    assert.deepEqual(Object.keys(files).sort(), [
      "tab-1.promptline",
      "tab-2.promptline",
      "tabs.json",
    ]);
    // Stored, not packed again: each file is in the archive as it was made.
    const second = packProject(drawing(30), "0.1.0");
    assert.ok(Buffer.from(both).includes(Buffer.from(second)));
    assert.equal(
      (
        unpackProjectFile(files["tab-2.promptline"] as Uint8Array).document
          .objects.sq as DrawObject
      ).transform[4],
      30,
    );
  });

  it("checks a design as check_document tells it, and finds the problems of a turn", async () => {
    const report = checkReport(drawing(900), []);
    assert.deepEqual(report.findings, checkDocument(drawing(900), []));
    assert.ok(report.findings.some((finding) => finding.kind === "outside"));
    assert.ok(report.lengths.every(({ mm }) => Number.isFinite(mm)));
    assert.equal(typeof report.time.seconds, "number");
    assert.deepEqual(
      await inlineWork.run("check", { document: drawing(900), machines: [] }),
      report,
    );
    const problems = JOBS.newProblems({
      before: drawing(),
      after: drawing(900),
      machines: [],
      told: [],
    });
    assert.deepEqual(
      problems.map((problem) => [problem.kind, problem.ids]),
      [["outside", ["sq"]]],
    );
    // What the agent was told of in this chat, it isn't told again.
    assert.deepEqual(
      JOBS.newProblems({
        before: drawing(),
        after: drawing(900),
        machines: [],
        told: problems.flatMap((problem) =>
          problem.places.map((place) => place.key),
        ),
      }),
      [],
    );
  });

  it("makes the GIF of the frames of a view, as gifOf", async () => {
    const frames = [0, 90].map((red) => ({
      pixels: new Uint8Array([red, 20, 30, 255, 40, 50, 60, 255]),
      time: 100,
    }));
    const gif = gifOf(frames, 2, 1);
    assert.deepEqual(JOBS.gif({ frames, width: 2, height: 1 }), gif);
    assert.deepEqual(
      await inlineWork.run("gif", { frames, width: 2, height: 1 }),
      gif,
    );
  });

  it("times and prices a design as estimate_price and order_cuts tell it", async () => {
    const time = JOBS.time({ document: drawing(), machines: [] });
    assert.deepEqual(time, checkReport(drawing(), []).time);
    assert.deepEqual(
      await inlineWork.run("time", { document: drawing(), machines: [] }),
      time,
    );
    const price = JOBS.price({
      document: drawing(),
      rates: DEFAULT_RATES,
      quantity: 2,
    });
    assert.deepEqual(price, priceOf(drawing(), DEFAULT_RATES, 2));
    assert.equal(price?.quantity, 2);
  });

  it("previews and measures the prints of a picture whose PNG it can't read as nothing, and a scan it can't read as grey", () => {
    const broken = { png: new Uint8Array([1, 2, 3]) };
    const ask = {
      pixels: broken,
      scan: null,
      box: null,
      picture: { transform: [1, 0, 0, 1, 0, 0], width: 10, height: 10 },
      size: { width: 10, height: 10 },
      prints: [],
      mirror: false,
      white: true,
    } as const;
    assert.equal(JOBS.passPreview(ask), null);
    // Nor are the shares of its masks measured.
    assert.deepEqual(
      JOBS.passShares({
        pixels: broken,
        size: ask.size,
        masks: [{ start: "all" }],
      }),
      [null],
    );
    const grey = JOBS.passPreview({
      ...ask,
      pixels: { width: 2, height: 1, rgba: new Uint8Array(8).fill(255) },
      scan: broken,
      box: { x: 0, y: 0, width: 10, height: 10 },
    });
    assert.equal(grey?.onScan, false);
    assert.deepEqual([grey?.width, grey?.height], [2, 1]);
  });

  it("makes the files of a project of xTool Studio and the digest of its design, which the main process zips", async () => {
    const document = drawing();
    const made = JOBS.xs({
      document,
      name: "Box",
      now: 1000,
      modules: DEFAULT_MODULES,
    });
    // The design is the digest that Promptline notes beside each file it sent: the same
    // for the same work, whatever its name and its time are, and another for a change of
    // the drawing, of the modules that run it, of its inks or of a relief's depth map.
    const ask = { document, modules: DEFAULT_MODULES };
    assert.equal(made.design, designOf(ask));
    assert.match(made.design, /^[0-9a-f]{64}$/);
    const white = { ink: "white" as const, mask: { start: "all" as const } };
    const inks = { passes: new Map([["photo", white]]), depths: new Map() };
    const relief = new Map([["photo", { src: "data:,", inverted: false }]]);
    const designs = [
      ask,
      { ...ask, document: { ...document, plates: 2 } },
      { ...ask, modules: { ...DEFAULT_MODULES, cut: "20@blue" as const } },
      { ...ask, inks },
      { ...ask, inks: { ...inks, depths: relief } },
    ].map(designOf);
    assert.equal(new Set(designs).size, designs.length);
    // The files are those of documentXs, but for the ids, which are new each time.
    let next = 0;
    const plain = documentXs(document, "Box", 1000, () => {
      next += 1;
      return `id-${next}`;
    });
    const files = unzipSync(await zipFiles(made.files, Date.now()));
    const same = (bytes: Uint8Array, ids: string[]) =>
      ids.reduce(
        (text: string, id, at) => text.replaceAll(id, `<${at}>`),
        strFromU8(bytes),
      );
    const project = (zipped: Record<string, Uint8Array>) =>
      JSON.parse(strFromU8(zipped["project.json"] as Uint8Array));
    const ids = (zipped: Record<string, Uint8Array>): string[] => {
      const read = project(zipped);
      return [read.activeCanvasId, read.projectId, read.projectTraceID];
    };
    assert.deepEqual(
      same(files["project.json"] as Uint8Array, ids(files)),
      same(
        unzipSync(plain.bytes)["project.json"] as Uint8Array,
        ids(unzipSync(plain.bytes)),
      ),
    );
    assert.equal(
      Object.keys(files).length,
      Object.keys(unzipSync(plain.bytes)).length,
    );
    assert.deepEqual(made.skipped, plain.skipped);
    // The bytes of the files move to the main process rather than being copied.
    const reply = answer({
      id: 9,
      job: "xs",
      input: { document, name: "Box", now: 1, modules: DEFAULT_MODULES },
    });
    const output = (reply as { output: { files: Record<string, Uint8Array> } })
      .output;
    assert.deepEqual(
      new Set(transferOf(reply)),
      new Set(Object.values(output.files).map((file) => file.buffer)),
    );
    // A view into a buffer shared with others stays copied.
    const shared = new Uint8Array(8);
    assert.deepEqual(
      transferOf({
        id: 10,
        output: { files: { a: shared.subarray(0, 4), b: "text" } },
      }),
      [],
    );
    assert.deepEqual(transferOf({ id: 11, output: null }), []);
  });

  it("says what becomes of the names of a series, in the fonts that come with it", () => {
    const start = drawing();
    const layer = start.layers[0] as Document["layers"][number];
    const document = applyAll(start, [
      {
        type: "add-object",
        layer: layer.id,
        index: 0,
        object: {
          id: "name",
          name: "Name",
          kind: "text",
          transform: [1, 0, 0, 1, 10, 10],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          text: "Anna",
          fontFamily: "Inter",
          fontSize: 10,
          d: textOutline(mainFont(), "Anna", 10) as string,
        },
      },
    ]).document;
    const request = personalRequest(document, {
      design: ["name"],
      rows: [{ Name: "Ben" }, { Name: "Maximiliane-Sophie" }],
    });
    const fonts = { Inter: mainFontBytes() };
    const lines = JOBS.personalPlan({ document, request, fonts });
    assert.deepEqual(
      lines.map((line) => line.name),
      ["Ben", "Maximiliane-Sophie"],
    );
    assert.equal(lines[0]?.scale, 1);
    assert.ok((lines[1]?.scale ?? 1) < 0.7);
    // The font is read once, however often the sheet asks.
    assert.deepEqual(JOBS.personalPlan({ document, request, fonts }), lines);
  });

  it("answers each job in the thread by its number, with its bytes moved, or with why it failed", () => {
    const packed = answer({
      id: 4,
      job: "pack",
      input: { document: drawing(), chat: EMPTY_CHAT, app: "0.1.0" },
    });
    assert.equal(packed.id, 4);
    assert.ok("output" in packed && packed.output instanceof Uint8Array);
    assert.deepEqual(transferOf(packed), [
      (packed as { output: Uint8Array }).output.buffer,
    ]);
    // The pictures of a project just read, those of its document and those of its chat.
    const bytes = [new Uint8Array(3), new Uint8Array(4)] as const;
    const read = { json: "{}", places: [] };
    assert.deepEqual(
      transferOf({
        id: 8,
        output: {
          json: { ...read, beside: [bytes[0]] },
          chat: { ...read, beside: [bytes[1]] },
          opening: 1,
        },
      }),
      bytes.map(({ buffer }) => buffer),
    );
    const failed = answer({ id: 5, job: "unpack", input: new Uint8Array(1) });
    assert.ok("error" in failed);
    assert.equal(failed.error.name, "DocumentError");
    assert.deepEqual(transferOf(failed), []);
    assert.deepEqual(transferOf({ id: 6, output: { findings: [] } }), []);
    // The pixels of a picture move too, where they have a buffer of their own.
    const rgba = new Uint8Array(8);
    assert.deepEqual(
      transferOf({ id: 7, output: { width: 2, height: 1, rgba } }),
      [rgba.buffer],
    );
    assert.deepEqual(
      transferOf({
        id: 8,
        output: { width: 1, height: 1, rgba: rgba.subarray(0, 4) },
      }),
      [],
    );
    // And those of a detail photo, with the grey of a photo laid and its preview.
    const mosaic = emptyMosaic({ x: 0, y: 0, width: 2, height: 2 }, 1);
    const own = [
      mosaic.detail.buffer,
      mosaic.weights.buffer,
      mosaic.light.colours.buffer,
      mosaic.light.weights.buffer,
    ];
    assert.deepEqual(
      transferOf({ id: 12, output: { mosaic, grey: null, preview: null } }),
      own,
    );
    const grey = greyTile(
      { data: new Uint8ClampedArray(16), width: 2, height: 2 },
      [0, 0],
      1,
    );
    const preview = mosaicPreview(mosaic);
    assert.deepEqual(
      transferOf({ id: 13, output: { mosaic, grey, preview } }),
      [...own, grey.grey.buffer, grey.seen.buffer, preview.image.data.buffer],
    );
    // And those of a photo or a scan, as the camera's code keeps them.
    const data = new Uint8ClampedArray(8);
    assert.deepEqual(
      transferOf({ id: 11, output: { width: 2, height: 1, data } }),
      [data.buffer],
    );
    assert.deepEqual(
      transferOf({
        id: 9,
        output: { image: { width: 2, height: 1, data }, zone: [] },
      }),
      [data.buffer],
    );
    assert.deepEqual(
      transferOf({
        id: 10,
        output: { image: { width: 1, height: 1, data: data.subarray(0, 4) } },
      }),
      [],
    );
  });

  it("runs the jobs in a thread that starts at the first, and gives back what it answers", async () => {
    const threads: FakeThread[] = [];
    const work = new WorkThread(() => {
      const thread = new FakeThread();
      threads.push(thread);
      return thread;
    });
    const bytes = packProject(drawing(), "0.1.0", CHAT);
    const opened = work.run("unpack", bytes);
    const broken = work.run("unpack", new Uint8Array([1]));
    const thread = threads[0] as FakeThread;
    assert.equal(threads.length, 1);
    assert.equal(thread.unrefed, true);
    assert.deepEqual(
      thread.posted.map((request) => [request.id, request.job]),
      [
        [1, "unpack"],
        [2, "unpack"],
      ],
    );
    // An answer to no job of its own, as after a restart, counts for nothing.
    thread.send({ id: 99, output: null });
    thread.reply(1);
    thread.reply(0);
    assert.deepEqual(await opened, { document: drawing(), chat: CHAT });
    // What the document refuses comes back as such, so that the window says why.
    await assert.rejects(broken, (error: Error) => {
      assert.ok(error instanceof DocumentError);
      assert.deepEqual(error.refusal, { key: "file.broken" });
      return true;
    });
    // Any other error keeps its name, and one of the system what it is.
    const other = work.run("pack", null as never);
    thread.reply(2);
    await assert.rejects(other, (error: Error) => {
      assert.equal(error.name, "TypeError");
      assert.equal("code" in error, false);
      return true;
    });
    const gone = work.run("open", {
      file: path.join(tempFolder("promptline-work-"), "Gone.promptline"),
    });
    thread.reply(3);
    await assert.rejects(gone, { code: "ENOENT" });
  });

  it("does the jobs of a thread that failed itself, starts another for the next, and gives up after a few", async () => {
    const threads: FakeThread[] = [];
    const work = new WorkThread(() => {
      const thread = new FakeThread();
      threads.push(thread);
      return thread;
    });
    for (let failure = 1; failure <= THREAD_FAILURES; failure += 1) {
      const job = work.run("check", { document: drawing(900), machines: [] });
      const thread = threads.at(-1) as FakeThread;
      // One that ends by itself, as where it runs out of memory, says no error first.
      if (failure > 1) {
        thread.emit("error");
      }
      // Its end after the error counts once.
      thread.emit("exit");
      assert.equal(thread.terminated, 1);
      assert.deepEqual(await job, checkReport(drawing(900), []));
      assert.equal(threads.length, failure);
    }
    // Then the main process does the jobs itself.
    assert.deepEqual(
      await work.run("check", { document: drawing(), machines: [] }),
      checkReport(drawing(), []),
    );
    assert.equal(threads.length, THREAD_FAILURES);
  });

  it("does the jobs itself where no thread starts, and those left when the thread is closed", async () => {
    let starts = 0;
    const none = new WorkThread(() => {
      starts += 1;
      throw new Error("No threads here.");
    });
    const bytes = await none.run("pack", {
      document: drawing(),
      chat: EMPTY_CHAT,
      app: "0.1.0",
    });
    assert.deepEqual(unpackProjectFile(bytes).document, drawing());
    await none.run("check", { document: drawing(), machines: [] });
    assert.equal(starts, 1);
    await none.close();
    const thread = new FakeThread();
    const work = new WorkThread(() => thread);
    const left = work.run("check", { document: drawing(900), machines: [] });
    await work.close();
    assert.equal(thread.terminated, 1);
    assert.deepEqual(await left, checkReport(drawing(900), []));
    // Its end, after it was closed, leaves the next thread be.
    thread.emit("exit");
  });

  it("runs in a thread of node:worker_threads, as the app starts it", async () => {
    const work = new WorkThread(
      () => new Worker(new URL("../src/main/work/index.ts", import.meta.url)),
    );
    try {
      const bytes = await work.run("pack", {
        document: drawing(),
        chat: CHAT,
        app: "0.1.0",
      });
      assert.ok(bytes instanceof Uint8Array);
      assert.deepEqual(await work.run("unpack", bytes), {
        document: drawing(),
        chat: CHAT,
      });
      await assert.rejects(
        work.run("unpack", new Uint8Array([1])),
        DocumentError,
      );
    } finally {
      await work.close();
    }
  });
});

describe("a job that says how far it is", () => {
  it("passes on each stage that the thread tells, before its answer", async () => {
    const work = new WorkThread(
      () => new Worker(new URL("../src/main/work/index.ts", import.meta.url)),
    );
    try {
      const stages: string[] = [];
      const found = await work.run(
        "findBlanks",
        {
          photo: {
            width: 300,
            height: 300,
            data: new Uint8ClampedArray(300 * 300 * 4).fill(84),
          },
          scale: 10,
          board: [84, 84, 84],
        },
        (stage) => stages.push(stage.stage),
      );
      assert.deepEqual(found.blanks, []);
      assert.deepEqual(stages, ["rough", "fitted"]);
    } finally {
      await work.close();
    }
  });
});

describe("a pool of threads", () => {
  it("runs a job side by side on the least busy thread after the first, the others on the first in turn", async () => {
    assert.ok(SIDE_THREADS >= 1 && SIDE_THREADS <= 4);
    assert.deepEqual(
      [...SIDE_BY_SIDE],
      [
        "fits",
        "deflate",
        "passPicture",
        "smooth",
        "png",
        "trimmed",
        "finishedDraft",
        "wrapHere",
        "wrapBridge",
        "wrapBridged",
        "wrapFinished",
        "tracedShare",
      ],
    );
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const threads: FakeThread[] = [];
      const pool = new WorkPool(() => {
        const thread = new FakeThread();
        threads.push(thread);
        return thread;
      }, 2);
      const bytes = new TextEncoder().encode("a picture ".repeat(50));
      const one = pool.run("deflate", bytes);
      const two = pool.run("deflate", bytes);
      // The first side thread is busy with one, so the second takes the next; the
      // first thread, for the jobs in turn, starts at its own first job.
      assert.equal(threads.length, 2);
      const checked = pool.run("check", { document: drawing(), machines: [] });
      assert.equal(threads.length, 3);
      const [first, second, inTurn] = threads as [
        FakeThread,
        FakeThread,
        FakeThread,
      ];
      assert.deepEqual(
        threads.map((thread) => thread.posted.map((request) => request.job)),
        [["deflate"], ["deflate"], ["check"]],
      );
      second.reply(0);
      assert.deepEqual(await two, deflateSync(bytes));
      // The second is free again and takes the third.
      const three = pool.run("deflate", bytes);
      assert.equal(second.posted.length, 2);
      first.reply(0);
      second.reply(1);
      inTurn.reply(0);
      assert.deepEqual(await one, deflateSync(bytes));
      assert.deepEqual(await three, deflateSync(bytes));
      assert.deepEqual(await checked, checkReport(drawing(), []));
      // A side thread that waited long enough for its next job ends; the next starts it again.
      mock.timers.tick(SIDE_IDLE - 1);
      assert.equal(first.terminated, 0);
      const four = pool.run("deflate", bytes);
      mock.timers.tick(SIDE_IDLE);
      assert.deepEqual(
        threads.map((thread) => thread.terminated),
        [0, 1, 0],
      );
      first.reply(1);
      await four;
      mock.timers.tick(SIDE_IDLE);
      assert.equal(first.terminated, 1);
      assert.equal(inTurn.terminated, 0);
      const five = pool.run("deflate", bytes);
      assert.equal(threads.length, 4);
      // Closed, it does what its threads left itself.
      await pool.close();
      assert.deepEqual(await five, deflateSync(bytes));
      assert.equal(inTurn.terminated, 1);
    } finally {
      mock.timers.reset();
    }
  });

  it("deflates in threads of node:worker_threads as deflateSync does, with one at least", async () => {
    const pool = new WorkPool(
      () => new Worker(new URL("../src/main/work/index.ts", import.meta.url)),
      0,
    );
    try {
      const bytes = new TextEncoder().encode("a picture ".repeat(5000));
      const [one, two] = await Promise.all([
        pool.run("deflate", bytes),
        pool.run("deflate", bytes),
      ]);
      assert.deepEqual(one, deflateSync(bytes));
      assert.deepEqual(two, deflateSync(bytes));
    } finally {
      await pool.close();
    }
  });
});

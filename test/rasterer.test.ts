import assert from "node:assert/strict";
import { once } from "node:events";
import { createRequire } from "node:module";
import path from "node:path";
import { after, describe, it } from "node:test";
import { Worker } from "node:worker_threads";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import { rasterizeReady } from "../src/renderer/canvas/raster.ts";
import {
  answerRaster,
  drawsOffPage,
  RASTER_IDLE,
  type RasterJob,
  type RasterReply,
  type RasterWorker,
  rasterer,
  rasterTransfer,
} from "../src/renderer/rasterer.ts";
import { lookOf } from "../src/shared/document/look.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { encodePng } from "../src/shared/png.ts";

const require = createRequire(import.meta.url);
type Init = (options: { locateFile(file: string): string }) => Promise<Kit>;
const init = require("canvaskit-wasm") as Init;
const located = {
  locateFile: (file: string) => require.resolve(`canvaskit-wasm/bin/${file}`),
};
// CanvasKit of the page here, and that of the worker in a thread of its own, the same
// build, each with its memory and with the drawing code of its own, as the page and
// the worker have them.
const page = await init(located);
const thread = new Worker(new URL("./raster-thread.ts", import.meta.url));
after(() => thread.terminate());

/** What the thread draws for a job, posted to it as the page posts it to the worker. */
function drawnInThread(job: RasterJob): Promise<RasterReply> {
  return new Promise((done) => {
    const heard = (reply: RasterReply) => {
      if (reply.id === job.id) {
        thread.off("message", heard);
        done(reply);
      }
    };
    thread.on("message", heard);
    thread.postMessage(job);
  });
}

/**
 * Synthetic JPEGs of gradients, of the sizes asked for, as data URLs: encoded by the
 * full build of CanvasKit in a thread of its own, as the build of the app encodes no
 * JPEG and a second CanvasKit loads in no thread that has one.
 */
async function jpegs(sizes: readonly (readonly [number, number])[]) {
  const full = require.resolve("canvaskit-wasm/bin/full/canvaskit.js");
  const maker = new Worker(
    `
    const { parentPort, workerData } = require("node:worker_threads");
    require(workerData.full)({
      locateFile: (file) => workerData.folder + "/" + file,
    }).then((kit) => {
      parentPort.postMessage(
        workerData.sizes.map(([width, height]) => {
          const surface = kit.MakeSurface(width, height);
          const canvas = surface.getCanvas();
          const paint = new kit.Paint();
          for (let x = 0; x < width; x += 4) {
            paint.setColor(kit.Color4f(x / width, 1 - x / width, (x % 7) / 7, 1));
            canvas.drawRect(kit.LTRBRect(x, 0, x + 4, height), paint);
          }
          paint.delete();
          const image = surface.makeImageSnapshot();
          const bytes = image.encodeToBytes(kit.ImageFormat.JPEG, 85);
          image.delete();
          surface.delete();
          return bytes;
        }),
      );
    });
    `,
    {
      eval: true,
      workerData: { full, folder: path.dirname(full), sizes },
    },
  );
  const [made] = (await once(maker, "message")) as [Uint8Array[]];
  await maker.terminate();
  return made.map(
    (bytes) =>
      `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`,
  );
}

/** A synthetic PNG with a clear part, by the encoder of the app. */
function clearPng(width: number, height: number): string {
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < rgba.length; at += 4) {
    const x = (at / 4) % width;
    rgba.set([x * 3, 200 - x, 90, x < width / 3 ? 0 : 255], at);
  }
  const bytes = encodePng({ width, height, rgba }, true);
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}

/** The welcome drawing with a JPEG and a PNG clear in part, on a photo of the bed. */
async function drawing(): Promise<Document> {
  const [photo, bed] = (await jpegs([
    [240, 160],
    [300, 200],
  ])) as [string, string];
  const picture = (id: string, src: string, x: number): DrawObject => ({
    id,
    kind: "image",
    name: id,
    transform: [0.9, 0.2, -0.2, 0.9, x, 30],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: "engrave-raster",
    width: 60,
    height: 40,
    src,
  });
  const welcome = welcomeDocument();
  const layer = welcome.layers[0]?.id as string;
  const document = applyAll(welcome, [
    {
      type: "add-object",
      layer,
      index: 0,
      object: picture("photo", photo, 20),
    },
    {
      type: "add-object",
      layer,
      index: 1,
      object: picture("cutout", clearPng(120, 80), 120),
    },
  ]).document;
  return {
    ...document,
    bed: {
      shown: false,
      kept: false,
      photo: {
        src: bed,
        x: 0,
        y: 0,
        width: 300,
        height: 200,
        taken: "2026-12-05T10:00:00.000Z",
        camera: "far",
        thickness: 3,
      },
    },
  };
}

describe("the picture of an export, drawn off the page", () => {
  it("is drawn by the worker for an export, by the page for a look or a preview", () => {
    assert.equal(drawsOffPage(false), true);
    assert.equal(
      drawsOffPage(false, { region: { x: 0, y: 0, width: 1, height: 1 } }),
      true,
    );
    assert.equal(drawsOffPage(false, { shrunk: false }), true);
    assert.equal(drawsOffPage(true), false);
    assert.equal(drawsOffPage(false, { shrunk: true }), false);
  });

  it("is the PNG that the page draws, byte for byte, in every way an export asks", async () => {
    const document = await drawing();
    const views = [
      {},
      { region: { x: 10, y: 20, width: 150, height: 90 } },
      { outline: true },
      { bed: true },
    ];
    for (const [at, view] of views.entries()) {
      const drawn = await rasterizeReady(page, document, 150, null, view);
      assert.ok(drawn instanceof Uint8Array, JSON.stringify(view));
      const reply = await drawnInThread({ id: at, document, dpi: 150, view });
      assert.ok("answer" in reply && reply.answer instanceof Uint8Array);
      assert.equal(reply.id, at);
      assert.deepEqual(
        Buffer.from(reply.answer),
        Buffer.from(drawn),
        JSON.stringify(view),
      );
      // Its bytes are its own, which the worker moves to the page.
      assert.deepEqual(rasterTransfer(reply), [reply.answer.buffer]);
    }
    // Made of its material, as the preview that a customer sees.
    const look = lookOf("walnut-3");
    const made = await rasterizeReady(page, document, 100, look);
    assert.ok(made instanceof Uint8Array);
    const preview = await drawnInThread({
      id: 8,
      document,
      dpi: 100,
      view: {},
      look,
    });
    assert.ok("answer" in preview && preview.answer instanceof Uint8Array);
    assert.deepEqual(Buffer.from(preview.answer), Buffer.from(made));
    const plain = await rasterizeReady(page, document, 100);
    assert.notDeepEqual(Buffer.from(plain as Uint8Array), Buffer.from(made));
    // Too large a picture says so, as on the page.
    const huge = await drawnInThread({
      id: 9,
      document,
      dpi: 100_000,
      view: {},
    });
    assert.deepEqual(huge, {
      id: 9,
      answer: await rasterizeReady(page, document, 100_000),
    });
    assert.deepEqual(rasterTransfer(huge), []);
  });

  it("gives bytes of their own, and says why where CanvasKit fails", async () => {
    const document = createDocument({ width: 10, height: 10 });
    // A kit whose PNG lies in a larger buffer, after other bytes or before them, as one
    // in the memory of CanvasKit would.
    const inMemory = (before: number) =>
      ({
        ...page,
        MakeSurface: (width: number, height: number) => {
          const surface = page.MakeSurface(width, height);
          return (
            surface && {
              getCanvas: () => surface.getCanvas(),
              makeImageSnapshot: () => {
                const image = surface.makeImageSnapshot();
                return {
                  encodeToBytes: () => {
                    const bytes = image.encodeToBytes() as Uint8Array;
                    const wide = new Uint8Array(bytes.length + 8);
                    wide.set(bytes, before);
                    return wide.subarray(before, before + bytes.length);
                  },
                  delete: () => image.delete(),
                };
              },
              delete: () => surface.delete(),
            }
          );
        },
      }) as Kit;
    const own = await answerRaster(
      { id: 1, document, dpi: 25.4, view: {} },
      page,
    );
    for (const before of [0, 8]) {
      const reply = await answerRaster(
        { id: 1, document, dpi: 25.4, view: {} },
        inMemory(before),
      );
      assert.ok("answer" in reply && reply.answer instanceof Uint8Array);
      assert.equal(reply.answer.buffer.byteLength, reply.answer.byteLength);
      assert.deepEqual(reply, own);
    }
    const broken = {
      ...page,
      MakeSurface: () => {
        throw new Error("memory access out of bounds");
      },
    } as unknown as Kit;
    assert.deepEqual(
      await answerRaster({ id: 2, document, dpi: 25.4, view: {} }, broken),
      { id: 2, error: "memory access out of bounds" },
    );
    assert.deepEqual(
      await answerRaster(
        { id: 3, document, dpi: 25.4, view: {} },
        Promise.reject("no WebAssembly"),
      ),
      { id: 3, error: "no WebAssembly" },
    );
  });
});

/** A worker of the page that answers as told, and the jobs that it got. */
class FakeWorker implements RasterWorker {
  onmessage: ((event: { readonly data: RasterReply }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  readonly jobs: RasterJob[] = [];
  ended = false;
  refuses: unknown = null;
  postMessage(job: RasterJob): void {
    if (this.refuses !== null) {
      throw this.refuses;
    }
    this.jobs.push(job);
  }
  terminate(): void {
    this.ended = true;
  }
  answer(data: RasterReply): void {
    this.onmessage?.({ data });
  }
}

describe("the worker that draws the pictures of the page", () => {
  const document = createDocument({ width: 10, height: 10 });
  /** A rasterer with fake workers and timers, and what it started and said. */
  function made(start?: () => FakeWorker) {
    const workers: FakeWorker[] = [];
    const failures: string[] = [];
    const timers: { run: () => void; ms: number; gone: boolean }[] = [];
    const draw = rasterer(
      start ??
        (() => {
          const worker = new FakeWorker();
          workers.push(worker);
          return worker;
        }),
      (why) => failures.push(why),
      RASTER_IDLE,
      (run, ms) => {
        const timer = { run, ms, gone: false };
        timers.push(timer);
        return timer;
      },
      (timer) => {
        (timer as { gone: boolean }).gone = true;
      },
    );
    return { draw, workers, failures, timers };
  }

  it("starts at the first picture, answers each by its id, and ends a while after the last", async () => {
    const { draw, workers, timers } = made();
    const png = new Uint8Array([137, 80, 78, 71]);
    const first = draw(document, 300);
    const second = draw(document, 150, { outline: true }, lookOf(null));
    assert.equal(workers.length, 1);
    const [worker] = workers as [FakeWorker];
    assert.deepEqual(
      worker.jobs.map(({ id, dpi, view }) => [id, dpi, view]),
      [
        [1, 300, {}],
        [2, 150, { outline: true }],
      ],
    );
    // An answer to no picture asked for is not heard.
    worker.answer({ id: 7, answer: png });
    worker.answer({ id: 2, answer: "too large" });
    assert.equal(await second, "too large");
    assert.equal(timers.length, 0);
    worker.answer({ id: 1, answer: png });
    assert.equal(await first, png);
    // Nothing more to draw: it ends after a while, unless a picture comes first.
    assert.deepEqual(
      timers.map((timer) => timer.ms),
      [RASTER_IDLE],
    );
    const third = draw(document, 300);
    assert.equal((timers[0] as { gone: boolean }).gone, true);
    worker.answer({ id: 3, answer: png });
    assert.equal(await third, png);
    (timers[1] as { run: () => void }).run();
    assert.equal(worker.ended, true);
    // The next picture starts a new worker.
    void draw(document, 300);
    assert.equal(workers.length, 2);
  });

  it("leaves its pictures to the page where it fails, and starts anew", async () => {
    const { draw, workers, failures } = made();
    const lost = draw(document, 300);
    const [worker] = workers as [FakeWorker];
    worker.answer({ id: 1, error: "memory access out of bounds" });
    assert.equal(await lost, null);
    assert.equal(worker.ended, true);
    const crashed = draw(document, 300);
    const [, again] = workers as [FakeWorker, FakeWorker];
    // The worker ended before fails no picture of the next one.
    worker.onerror?.({});
    assert.equal(again.ended, false);
    again.onerror?.({});
    assert.equal(await crashed, null);
    const refused = draw(document, 300);
    const [, , third] = workers as [FakeWorker, FakeWorker, FakeWorker];
    third.refuses = new Error("could not be cloned");
    void draw(document, 300);
    assert.equal(await refused, null);
    const [, , , fourth] = workers as FakeWorker[];
    assert.equal(fourth, undefined);
    const thrown = draw(document, 300);
    (workers[3] as FakeWorker).refuses = "no clone";
    void draw(document, 300);
    assert.equal(await thrown, null);
    assert.deepEqual(failures, [
      "memory access out of bounds",
      "the worker that draws pictures failed",
      "could not be cloned",
      "no clone",
    ]);
    // A worker that doesn't start leaves every picture to the page.
    const none = made(() => {
      throw new Error("no workers here");
    });
    assert.equal(await none.draw(document, 300), null);
    assert.deepEqual(none.failures, ["no worker that draws pictures started"]);
  });

  it("waits with the timers of the page unless given others, and says nothing of a failure unless asked", async () => {
    const worker = new FakeWorker();
    const draw = rasterer(() => worker, undefined, 1);
    const failing = draw(document, 300);
    worker.onerror?.({});
    assert.equal(await failing, null);
    worker.ended = false;
    const png = new Uint8Array([1]);
    const first = draw(document, 300);
    worker.answer({ id: 2, answer: png });
    assert.equal(await first, png);
    // A picture before the while ends keeps the worker.
    const second = draw(document, 300);
    worker.answer({ id: 3, answer: png });
    assert.equal(await second, png);
    await new Promise((go) => setTimeout(go, 20));
    assert.equal(worker.ended, true);
  });
});

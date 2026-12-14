import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerResize,
  RESIZE_IDLE,
  type ResizeMessage,
  type ResizeReply,
  type ResizeWorker,
  resizeRunner,
  smallSize,
} from "../src/renderer/resize-runner.ts";
import type { Pixels } from "../src/shared/png.ts";

/** A worker that writes down what the page posts to it, and answers as the test says. */
class FakeWorker implements ResizeWorker {
  readonly posted: { message: ResizeMessage; transfer?: Transferable[] }[] = [];
  onmessage: ((event: { readonly data: ResizeReply }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  ended = 0;
  postMessage(message: ResizeMessage, transfer?: Transferable[]): void {
    this.posted.push({ message, ...(transfer ? { transfer } : {}) });
  }
  terminate(): void {
    this.ended += 1;
  }
  reply(data: ResizeReply): void {
    this.onmessage?.({ data });
  }
}

/** The workers that the runner started and the timers that it set. */
function harness() {
  const workers: FakeWorker[] = [];
  const timers: { run: () => void; ms: number; token: number }[] = [];
  const forgotten: unknown[] = [];
  const resizer = resizeRunner(
    () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    },
    1234,
    (run, ms) => {
      const token = timers.length + 1;
      timers.push({ run, ms, token });
      return token;
    },
    (timer) => forgotten.push(timer),
  );
  return { resizer, workers, timers, forgotten };
}

const pixels = (width: number, height: number, alpha = 255): Pixels => ({
  width,
  height,
  rgba: new Uint8Array(width * height * 4).map((_, at) =>
    at % 4 === 3 ? alpha : 90,
  ),
});

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

describe("the worker's answer to a picture", () => {
  const encode = async () => ({
    bytes: new Uint8Array([1]),
    type: "image/png" as const,
  });

  it("makes pixels another size by Lanczos, a little sharper where asked", async () => {
    const plain = await answerResize(
      {
        type: "resize",
        id: 3,
        pixels: pixels(4, 4),
        width: 2,
        height: 2,
        sharpen: false,
      },
      encode,
    );
    assert.equal(plain.id, 3);
    assert.equal("pixels" in plain && plain.pixels.width, 2);
    const sharp = await answerResize(
      {
        type: "resize",
        id: 4,
        pixels: pixels(2, 2),
        width: 5,
        height: 5,
        sharpen: true,
      },
      encode,
    );
    assert.equal("pixels" in sharp && sharp.pixels.height, 5);
  });

  it("encodes pixels by the canvas that it gets", async () => {
    assert.deepEqual(
      await answerResize(
        { type: "encode", id: 5, pixels: pixels(1, 1) },
        encode,
      ),
      { id: 5, encoded: { bytes: new Uint8Array([1]), type: "image/png" } },
    );
  });

  it("decodes a picture of a data URL by the browser, whole and small", async () => {
    const asked: unknown[] = [];
    const decoded = { whole: pixels(4, 2), small: pixels(2, 1) };
    const decode = async (bytes: Uint8Array, type: string, side: number) => {
      asked.push([Buffer.from(bytes).toString(), type, side]);
      return decoded;
    };
    assert.deepEqual(
      await answerResize(
        {
          type: "decode",
          id: 8,
          src: `data:image/jpeg;base64,${Buffer.from("jpeg").toString("base64")}`,
          small: 2048,
        },
        encode,
        decode,
      ),
      { id: 8, decoded },
    );
    assert.deepEqual(asked, [["jpeg", "image/jpeg", 2048]]);
    // Nothing but a data URL, and nothing without a way to decode.
    for (const src of ["data:,plain", "image.png", "data:image/png"]) {
      assert.deepEqual(
        await answerResize(
          { type: "decode", id: 9, src, small: 64 },
          encode,
          decode,
        ),
        { id: 9, error: "The picture is no data URL" },
      );
    }
    assert.deepEqual(
      await answerResize(
        {
          type: "decode",
          id: 10,
          src: "data:image/png;base64,AAAA",
          small: 64,
        },
        encode,
      ),
      { id: 10, error: "This worker decodes no pictures" },
    );
  });

  it("makes the small copy of a picture its longer side at most so long, never larger", () => {
    assert.deepEqual(smallSize(5906, 2953, 2048), {
      width: 2048,
      height: 1024,
    });
    assert.deepEqual(smallSize(1000, 4000, 2048), { width: 512, height: 2048 });
    assert.deepEqual(smallSize(100, 50, 2048), { width: 100, height: 50 });
    assert.deepEqual(smallSize(100_000, 1, 2048), { width: 2048, height: 1 });
  });

  it("says why it couldn't", async () => {
    assert.deepEqual(
      await answerResize({ type: "encode", id: 6, pixels: pixels(1, 1) }, () =>
        Promise.reject(new Error("no canvas")),
      ),
      { id: 6, error: "no canvas" },
    );
    assert.deepEqual(
      await answerResize({ type: "encode", id: 7, pixels: pixels(1, 1) }, () =>
        Promise.reject("lost"),
      ),
      { id: 7, error: "lost" },
    );
  });
});

describe("pictures made another size off the page", () => {
  it("starts a worker at the first picture, moves the pixels to it and gives back its answer", async () => {
    const { resizer, workers } = harness();
    const given = pixels(4, 2);
    const made = resizer.resize(given, 8, 4, true);
    assert.equal(workers.length, 1);
    const [posted] = (workers[0] as FakeWorker).posted;
    assert.deepEqual(posted?.message, {
      type: "resize",
      pixels: given,
      width: 8,
      height: 4,
      sharpen: true,
      id: 1,
    });
    assert.deepEqual(posted?.transfer, [given.rgba.buffer]);
    const answer = pixels(8, 4);
    (workers[0] as FakeWorker).reply({ id: 1, pixels: answer });
    assert.equal(await made, answer);
  });

  it("encodes pixels in the same worker, and gives null where it said why not", async () => {
    const { resizer, workers } = harness();
    const first = resizer.encode(pixels(1, 1));
    const second = resizer.encode(pixels(1, 1));
    const worker = workers[0] as FakeWorker;
    assert.equal(workers.length, 1);
    const encoded = { bytes: new Uint8Array([9]), type: "image/jpeg" as const };
    worker.reply({ id: 1, encoded });
    worker.reply({ id: 2, error: "no canvas" });
    assert.equal(await first, encoded);
    assert.equal(await second, null);
  });

  it("decodes a picture in the same worker, moving nothing to it, and gives null where it said why not", async () => {
    const { resizer, workers } = harness();
    const src = "data:image/png;base64,AAAA";
    const first = resizer.decode(src, 2048);
    const second = resizer.decode(src, 64);
    const worker = workers[0] as FakeWorker;
    assert.deepEqual(worker.posted[0], {
      message: { type: "decode", src, small: 2048, id: 1 },
      transfer: [],
    });
    const decoded = { whole: pixels(4, 2), small: pixels(2, 1) };
    worker.reply({ id: 1, decoded });
    worker.reply({ id: 2, error: "broken" });
    assert.equal(await first, decoded);
    assert.equal(await second, null);
  });

  it("fails a size where the worker said why not", async () => {
    const { resizer, workers } = harness();
    const made = resizer.resize(pixels(2, 2), 4, 4, false);
    (workers[0] as FakeWorker).reply({ id: 1, error: "out of memory" });
    await assert.rejects(
      made,
      /worker that makes pictures another size failed/,
    );
  });

  it("ends the worker a while after the last picture, and starts another for the next", async () => {
    const { resizer, workers, timers, forgotten } = harness();
    const first = resizer.encode(pixels(1, 1));
    (workers[0] as FakeWorker).reply({ id: 1, error: "x" });
    await first;
    assert.deepEqual(
      timers.map(({ ms }) => ms),
      [1234],
    );
    // A stray answer sets no second timer.
    (workers[0] as FakeWorker).reply({ id: 99, error: "late" });
    assert.equal(timers.length, 1);
    // A picture in time keeps the worker.
    const second = resizer.encode(pixels(1, 1));
    assert.deepEqual(forgotten, [1]);
    assert.equal(workers.length, 1);
    (workers[0] as FakeWorker).reply({ id: 2, error: "x" });
    await second;
    (timers[1] as { run: () => void }).run();
    assert.equal((workers[0] as FakeWorker).ended, 1);
    const third = resizer.encode(pixels(1, 1));
    assert.equal(workers.length, 2);
    (workers[1] as FakeWorker).reply({ id: 3, error: "x" });
    assert.equal(await third, null);
  });

  it("gives the pictures that wait nothing where the worker fails", async () => {
    const { resizer, workers } = harness();
    const made = resizer.resize(pixels(2, 2), 4, 4, false);
    const encoded = resizer.encode(pixels(1, 1));
    (workers[0] as FakeWorker).onerror?.(new Error("crashed"));
    await assert.rejects(made);
    assert.equal(await encoded, null);
    assert.equal((workers[0] as FakeWorker).ended, 1);
    await settle();
  });

  it("waits half a minute by default", () => {
    assert.equal(RESIZE_IDLE, 30_000);
    const worker = new FakeWorker();
    const resizer = resizeRunner(() => worker);
    void resizer.encode(pixels(1, 1));
    worker.reply({ id: 1, error: "x" });
    // The real timer, forgotten as the worker fails.
    worker.onerror?.(null);
    assert.equal(worker.ended, 1);
  });
});

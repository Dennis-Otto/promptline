import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerUpscale,
  tileRunner,
  UPSCALE_IDLE,
  type UpscaleMessage,
  type UpscaleReply,
  type UpscaleWorker,
} from "../src/renderer/upscale-runner.ts";

/** A worker that writes down what the page posts to it, and answers as the test says. */
class FakeWorker implements UpscaleWorker {
  readonly posted: { message: UpscaleMessage; transfer?: Transferable[] }[] =
    [];
  onmessage: ((event: { readonly data: UpscaleReply }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  ended = 0;
  postMessage(message: UpscaleMessage, transfer?: Transferable[]): void {
    this.posted.push({ message, ...(transfer ? { transfer } : {}) });
  }
  terminate(): void {
    this.ended += 1;
  }
  /** The worker answers a tile. */
  reply(data: UpscaleReply): void {
    this.onmessage?.({ data });
  }
  /** The ids of the tiles posted to it, in their order. */
  tiles(): number[] {
    return this.posted.flatMap(({ message }) =>
      message.type === "upscale" ? [message.id] : [],
    );
  }
}

/** The workers that the runner started, the loads of the model and the timers it set. */
function harness(bytes: Uint8Array | null = new Uint8Array([1, 2, 3])) {
  const workers: FakeWorker[] = [];
  const failures: string[] = [];
  const timers: { run: () => void; ms: number; token: number }[] = [];
  const forgotten: unknown[] = [];
  let loads = 0;
  const run = tileRunner(
    () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    },
    async () => {
      loads += 1;
      return bytes;
    },
    (why) => failures.push(why),
    1234,
    (callback, ms) => {
      const token = timers.length + 1;
      timers.push({ run: callback, ms, token });
      return token;
    },
    (timer) => forgotten.push(timer),
  );
  return {
    run,
    workers,
    failures,
    timers,
    forgotten,
    loads: () => loads,
  };
}

/** Lets the promises of the runner go on, as the loads of the model resolve. */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

const tile = (value = 0.5) => new Float32Array([value, value, value]);

describe("the worker's answer to a tile", () => {
  it("gives the values that the model made of the tile", async () => {
    const values = new Float32Array([0.1, 0.2]);
    const seen: [number, number, number][] = [];
    const reply = await answerUpscale(
      {
        type: "upscale",
        id: 7,
        tensor: new Float32Array(12),
        width: 2,
        height: 2,
      },
      async (tensor, width, height) => {
        seen.push([tensor.length, width, height]);
        return values;
      },
    );
    assert.deepEqual(reply, { id: 7, values });
    assert.deepEqual(seen, [[12, 2, 2]]);
  });

  it("says why the model failed, from an error or anything else it threw", async () => {
    const job = {
      type: "upscale" as const,
      id: 3,
      tensor: new Float32Array(3),
      width: 1,
      height: 1,
    };
    assert.deepEqual(
      await answerUpscale(job, async () => {
        throw new Error("out of memory");
      }),
      { id: 3, error: "out of memory" },
    );
    assert.deepEqual(
      await answerUpscale(job, () => Promise.reject("no backend")),
      { id: 3, error: "no backend" },
    );
  });
});

describe("the tiles of a picture made sharp, run by a worker", () => {
  it("starts the worker at the first tile, sends it the model once and gets each tile back", async () => {
    const page = harness();
    assert.equal(UPSCALE_IDLE, 60_000);
    const first = tile(0.25);
    const buffer = first.buffer;
    const coming = page.run(first, 4, 3);
    await settle();
    assert.equal(page.workers.length, 1);
    const worker = page.workers[0] as FakeWorker;
    assert.deepEqual(worker.posted[0], {
      message: { type: "model", bytes: new Uint8Array([1, 2, 3]) },
    });
    assert.deepEqual(worker.posted[1], {
      message: { type: "upscale", id: 1, tensor: first, width: 4, height: 3 },
      transfer: [buffer],
    });
    const values = new Float32Array([9, 8, 7]);
    worker.reply({ id: 1, values });
    assert.equal(await coming, values);
    // The second tile takes the same worker with the model it has.
    const second = page.run(tile(), 1, 1);
    await settle();
    assert.deepEqual(worker.tiles(), [1, 2]);
    worker.reply({ id: 2, values: new Float32Array([1]) });
    assert.deepEqual(await second, new Float32Array([1]));
    assert.equal(page.workers.length, 1);
    assert.equal(page.loads(), 1);
    assert.deepEqual(page.failures, []);
  });

  it("answers each waiting tile by its own id, whatever the order of the replies", async () => {
    const page = harness();
    const one = page.run(tile(), 1, 1);
    await settle();
    const two = page.run(tile(), 1, 1);
    await settle();
    const worker = page.workers[0] as FakeWorker;
    assert.deepEqual(worker.tiles(), [1, 2]);
    worker.reply({ id: 2, values: new Float32Array([2]) });
    // A tile still waits, so the worker keeps going without an idle timer.
    assert.equal(page.timers.length, 0);
    worker.reply({ id: 1, values: new Float32Array([1]) });
    assert.deepEqual(await one, new Float32Array([1]));
    assert.deepEqual(await two, new Float32Array([2]));
    assert.equal(page.timers.length, 1);
  });

  it("starts one worker, with the model loaded once, for tiles asked while it starts", async () => {
    const page = harness();
    const one = page.run(tile(), 1, 1);
    const two = page.run(tile(), 1, 1);
    await settle();
    assert.equal(page.workers.length, 1);
    assert.equal(page.loads(), 1);
    const worker = page.workers[0] as FakeWorker;
    assert.deepEqual(worker.tiles(), [1, 2]);
    worker.reply({ id: 1, values: new Float32Array([1]) });
    worker.reply({ id: 2, values: new Float32Array([2]) });
    assert.deepEqual(await one, new Float32Array([1]));
    assert.deepEqual(await two, new Float32Array([2]));
  });

  it("gives no values for a tile that the model failed on, and says why", async () => {
    const page = harness();
    const coming = page.run(tile(), 2, 2);
    await settle();
    (page.workers[0] as FakeWorker).reply({ id: 1, error: "too large" });
    assert.equal(await coming, null);
    assert.deepEqual(page.failures, ["too large"]);
  });

  it("gives up all waiting tiles where the worker fails, and starts a new one for the next", async () => {
    const page = harness();
    const one = page.run(tile(), 1, 1);
    await settle();
    const two = page.run(tile(), 1, 1);
    await settle();
    const worker = page.workers[0] as FakeWorker;
    worker.onerror?.(new Event("error"));
    assert.equal(await one, null);
    assert.equal(await two, null);
    assert.deepEqual(page.failures, [
      "the worker that makes pictures sharp failed",
    ]);
    assert.equal(worker.ended, 1);
    const three = page.run(tile(), 1, 1);
    await settle();
    assert.equal(page.workers.length, 2);
    assert.equal(page.loads(), 2);
    const again = page.workers[1] as FakeWorker;
    assert.equal(again.posted[0]?.message.type, "model");
    assert.deepEqual(again.tiles(), [3]);
    again.reply({ id: 3, values: new Float32Array([3]) });
    assert.deepEqual(await three, new Float32Array([3]));
  });

  it("makes nothing where the model of sharp pictures isn't there, without a worker", async () => {
    const page = harness(null);
    assert.equal(await page.run(tile(), 1, 1), null);
    assert.equal(await page.run(tile(), 1, 1), null);
    assert.equal(page.workers.length, 0);
    assert.equal(page.loads(), 2);
  });

  it("ends the worker a while after the last tile, and starts a new one with the next", async () => {
    const page = harness();
    const one = page.run(tile(), 1, 1);
    await settle();
    const worker = page.workers[0] as FakeWorker;
    worker.reply({ id: 1, values: new Float32Array([1]) });
    await one;
    assert.equal(page.timers.length, 1);
    assert.equal(page.timers[0]?.ms, 1234);
    // A tile within the while keeps the worker and forgets the timer.
    const two = page.run(tile(), 1, 1);
    assert.deepEqual(page.forgotten, [1]);
    await settle();
    worker.reply({ id: 2, values: new Float32Array([2]) });
    await two;
    assert.equal(worker.ended, 0);
    assert.equal(page.timers.length, 2);
    page.timers[1]?.run();
    assert.equal(worker.ended, 1);
    // The next tile after the while doesn't forget a timer that ran already.
    const three = page.run(tile(), 1, 1);
    assert.deepEqual(page.forgotten, [1]);
    await settle();
    assert.equal(page.workers.length, 2);
    assert.equal(page.loads(), 2);
    (page.workers[1] as FakeWorker).reply({
      id: 3,
      values: new Float32Array([3]),
    });
    assert.deepEqual(await three, new Float32Array([3]));
  });

  it("lets a late answer and a late timer of a failed worker pass without harm", async () => {
    const page = harness();
    const one = page.run(tile(), 1, 1);
    await settle();
    const worker = page.workers[0] as FakeWorker;
    worker.reply({ id: 1, values: new Float32Array([1]) });
    await one;
    assert.equal(page.timers.length, 1);
    worker.onerror?.("crashed");
    assert.equal(worker.ended, 1);
    // An answer to no waiting tile changes nothing but sets the timer again.
    worker.reply({ id: 99, values: new Float32Array([9]) });
    assert.equal(page.timers.length, 2);
    page.timers[0]?.run();
    page.timers[1]?.run();
    assert.equal(worker.ended, 1);
    assert.deepEqual(page.failures, [
      "the worker that makes pictures sharp failed",
    ]);
  });

  it("keeps quiet about failures and uses the timers of the page where none are given", async () => {
    const workers: FakeWorker[] = [];
    const run = tileRunner(
      () => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker;
      },
      async () => new Uint8Array([5]),
      undefined,
      5,
    );
    const one = run(tile(), 1, 1);
    await settle();
    const worker = workers[0] as FakeWorker;
    worker.reply({ id: 1, error: "broken" });
    assert.equal(await one, null);
    // The next tile comes within the while and clears the timer of the page.
    const two = run(tile(), 1, 1);
    await settle();
    worker.reply({ id: 2, values: new Float32Array([2]) });
    assert.deepEqual(await two, new Float32Array([2]));
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(worker.ended, 1);
    assert.equal(workers.length, 1);
  });
});

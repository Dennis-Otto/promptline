import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerTile,
  MOST_TILE_WORKERS,
  type TileMessage,
  type TileWorker,
  tileLanes,
  tilePool,
} from "../src/renderer/tile-pool.ts";
import { modelTiles } from "../src/shared/document/ppi.ts";
import {
  MODEL_SCALE,
  modelUpscale,
  placeModelTiles,
  type RunTile,
} from "../src/shared/document/sharp-upscale.ts";
import type { Pixels } from "../src/shared/png.ts";

/** Pixels of a picture whose colours change from pixel to pixel. */
function picture(width: number, height: number): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    rgba.set([(at * 7) % 256, (at * 13) % 256, (at * 29) % 256, 255], at * 4);
  }
  return { width, height, rgba };
}

/** The model as a fake: each value of the larger tile from the pixel it lies over. */
const nearest: RunTile = async (tensor, width, height) => {
  const out = new Float32Array(3 * width * MODEL_SCALE * height * MODEL_SCALE);
  const plane = width * height;
  const larger = width * MODEL_SCALE * height * MODEL_SCALE;
  for (let channel = 0; channel < 3; channel += 1) {
    for (let y = 0; y < height * MODEL_SCALE; y += 1) {
      for (let x = 0; x < width * MODEL_SCALE; x += 1) {
        out[channel * larger + y * width * MODEL_SCALE + x] = tensor[
          channel * plane +
            Math.floor(y / MODEL_SCALE) * width +
            Math.floor(x / MODEL_SCALE)
        ] as number;
      }
    }
  }
  return out;
};

/** The fake model, its answers coming in an order of their own. */
function shuffled(): RunTile {
  let call = 0;
  return async (tensor, width, height) => {
    call += 1;
    // Every other tile takes longer, so later tiles overtake it.
    await new Promise((resolve) => setTimeout(resolve, call % 2 === 0 ? 0 : 5));
    return nearest(tensor, width, height);
  };
}

describe("the tiles of the model, several at once", () => {
  it("makes the same picture whatever order the tiles come in", async () => {
    const pixels = picture(400, 330);
    const alone = await modelTiles(pixels, nearest);
    const heard: [number, number][] = [];
    const together = await modelTiles(
      pixels,
      shuffled(),
      (done, total) => heard.push([done, total]),
      3,
    );
    assert.ok(alone && together);
    assert.equal(
      Buffer.compare(Buffer.from(alone.rgba), Buffer.from(together.rgba)),
      0,
    );
    // Nine tiles, counted as each comes.
    assert.deepEqual(
      heard,
      Array.from({ length: 10 }, (_, at) => [at, 9]),
    );
    assert.deepEqual(
      (await modelUpscale(pixels, 4, shuffled(), undefined, 3))?.rgba,
      (await modelUpscale(pixels, 4, nearest))?.rgba,
    );
  });

  it("starts no tile after one failed, and places none that comes after", async () => {
    const pixels = picture(400, 330);
    const started: number[] = [];
    let call = 0;
    const out: Pixels = {
      width: 1600,
      height: 1320,
      rgba: new Uint8Array(1600 * 1320 * 4),
    };
    const placed = await placeModelTiles(
      out,
      pixels,
      async (tensor, width, height) => {
        call += 1;
        const mine = call;
        started.push(mine);
        // The first fails late, after the second came back.
        if (mine === 1) {
          await new Promise((resolve) => setTimeout(resolve, 10));
          return null;
        }
        if (mine === 2) {
          return nearest(tensor, width, height);
        }
        // The third comes after the first failed.
        await new Promise((resolve) => setTimeout(resolve, 20));
        return nearest(tensor, width, height);
      },
      () => {},
      3,
    );
    assert.equal(placed, false);
    // Two lanes took a new tile after the second, none after the failure.
    assert.ok(started.length <= 4);
    assert.equal(
      await modelTiles(pixels, async () => null, undefined, 2),
      null,
    );
    assert.equal(
      await modelUpscale(pixels, 2, async () => null, undefined, 2),
      null,
    );
  });

  it("runs on half the cores less one, one at least and three at most", () => {
    assert.deepEqual([1, 2, 4, 6, 8, 12, 32].map(tileLanes), [
      1,
      1,
      1,
      2,
      3,
      3,
      MOST_TILE_WORKERS,
    ]);
  });
});

describe("the workers of tiles", () => {
  it("answers a tile, and why it failed", async () => {
    const tensor = new Float32Array(3);
    const message = {
      type: "tile",
      id: 3,
      tensor,
      width: 1,
      height: 1,
    } as const;
    const values = new Float32Array(48);
    assert.deepEqual(await answerTile(message, async () => values), {
      id: 3,
      values,
    });
    assert.deepEqual(
      await answerTile(message, () => Promise.reject(new Error("no memory"))),
      { id: 3, error: "no memory" },
    );
    assert.deepEqual(await answerTile(message, () => Promise.reject("gone")), {
      id: 3,
      error: "gone",
    });
  });

  /** Workers that keep what they were posted, until the test answers or breaks them. */
  function fakeWorkers() {
    const workers: {
      worker: TileWorker;
      posted: { message: TileMessage; transfer?: Transferable[] }[];
      ended: boolean;
    }[] = [];
    const start = () => {
      const made = {
        posted: [] as { message: TileMessage; transfer?: Transferable[] }[],
        ended: false,
        worker: null as unknown as TileWorker,
      };
      made.worker = {
        postMessage: (message, transfer) => {
          made.posted.push({ message, ...(transfer ? { transfer } : {}) });
        },
        onmessage: null,
        onerror: null,
        terminate: () => {
          made.ended = true;
        },
      };
      workers.push(made);
      return made.worker;
    };
    /** The tile that a worker makes now. */
    const tileOf = (at: number) => {
      const last = workers[at]?.posted.at(-1)?.message;
      return last?.type === "tile" ? last : null;
    };
    const answer = (at: number, error?: string) => {
      const id = tileOf(at)?.id ?? 0;
      workers[at]?.worker.onmessage?.({
        data: error ? { id, error } : { id, values: new Float32Array([at]) },
      });
    };
    return { workers, start, answer, tileOf };
  }
  const settled = () => new Promise((resolve) => setImmediate(resolve));
  const tile = () => new Float32Array(3);

  it("gives each tile to a free worker, starting at most as many as it has lanes", async () => {
    const fake = fakeWorkers();
    const pool = tilePool(fake.start, 2);
    assert.equal(pool.lanes, 2);
    // Without the model, no worker starts and every tile fails.
    assert.equal(await pool.run(tile(), 1, 1), null);
    assert.equal(fake.workers.length, 0);
    const bytes = new Uint8Array([1, 2, 3]);
    pool.model(bytes);
    const first = pool.run(tile(), 1, 1);
    const second = pool.run(tile(), 1, 1);
    const third = pool.run(tile(), 1, 1);
    await settled();
    // Two workers, each with a copy of the model of its own, each with one tile.
    assert.equal(fake.workers.length, 2);
    for (const each of fake.workers) {
      const model = each.posted[0]?.message;
      assert.ok(model?.type === "model");
      assert.deepEqual(model.bytes, bytes);
      assert.notEqual(model.bytes, bytes);
      assert.equal(each.posted.length, 2);
      assert.equal(each.posted[1]?.transfer?.length, 1);
    }
    // A late answer of another tile goes nowhere.
    fake.workers[0]?.worker.onmessage?.({
      data: { id: 99, values: new Float32Array(1) },
    });
    fake.answer(1);
    assert.deepEqual(await second, new Float32Array([1]));
    // The third took the worker that came free.
    await settled();
    assert.equal(fake.tileOf(1)?.id, 3);
    fake.answer(0, "no memory");
    assert.equal(await first, null);
    fake.answer(1);
    assert.deepEqual(await third, new Float32Array([1]));
    // A free worker takes the next tile, without a new one.
    const fourth = pool.run(tile(), 1, 1);
    await settled();
    assert.equal(fake.workers.length, 2);
    const busy = fake.workers.findIndex(
      (each) => fake.tileOf(fake.workers.indexOf(each))?.id === 4,
    );
    fake.answer(busy);
    assert.ok(await fourth);
  });

  it("fails the tile of a worker that breaks, and starts another for the next", async () => {
    const fake = fakeWorkers();
    const pool = tilePool(fake.start, 1);
    pool.model(new Uint8Array(1));
    const first = pool.run(tile(), 1, 1);
    const waiting = pool.run(tile(), 1, 1);
    await settled();
    fake.workers[0]?.worker.onerror?.(new Error("crashed"));
    assert.equal(await first, null);
    assert.equal(fake.workers[0]?.ended, true);
    // The tile that waited gets a new worker.
    await settled();
    assert.equal(fake.workers.length, 2);
    fake.answer(1);
    assert.deepEqual(await waiting, new Float32Array([1]));
    // A worker that breaks while it waits, and one that doesn't start.
    fake.workers[1]?.worker.onerror?.(new Error("crashed"));
    const broken = tilePool(() => {
      throw new Error("no workers");
    }, 2);
    broken.model(new Uint8Array(1));
    assert.equal(await broken.run(tile(), 1, 1), null);
  });

  it("fails every tile that waits once no worker starts any more", async () => {
    const fake = fakeWorkers();
    let left = 1;
    const pool = tilePool(() => {
      left -= 1;
      if (left < 0) {
        throw new Error("no more workers");
      }
      return fake.start();
    }, 1);
    pool.model(new Uint8Array(1));
    const tiles = [1, 2, 3].map(() => pool.run(tile(), 1, 1));
    await settled();
    fake.workers[0]?.worker.onerror?.(new Error("crashed"));
    // The first of those that wait finds that none starts, and lets the next one know.
    const late = Symbol("waits for ever");
    assert.deepEqual(
      await Promise.race([
        Promise.all(tiles),
        new Promise((resolve) => setTimeout(resolve, 2000, late).unref()),
      ]),
      [null, null, null],
    );
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answer,
  type DitherWorker,
  ditherer,
  type Job,
} from "../src/renderer/canvas/ditherer.ts";
import { engrave } from "../src/shared/document/dither.ts";

/** Pixels of one grey, opaque, in RGBA. */
const flat = (grey: number, count: number) =>
  Uint8Array.from({ length: count * 4 }, (_, at) =>
    at % 4 === 3 ? 255 : grey,
  );

/** A fake worker, which keeps its jobs until the test answers or fails them. */
function fakeWorker() {
  const jobs: Job[] = [];
  let terminated = false;
  const worker: DitherWorker = {
    postMessage: (job) => jobs.push(job),
    onmessage: null,
    onerror: null,
    terminate: () => {
      terminated = true;
    },
  };
  return { worker, jobs, terminated: () => terminated };
}

describe("dithering off the page", () => {
  it("answers a job with the engraved pixels, by its id", () => {
    const pixels = flat(100, 4);
    const raster = { mode: "floyd-steinberg" } as const;
    assert.deepEqual(answer({ id: 7, pixels, width: 2, height: 2, raster }), {
      id: 7,
      pixels: engrave(flat(100, 4), 2, 2, raster),
    });
  });

  it("starts the worker once, at the first job, and hands each answer to its job", async () => {
    const fake = fakeWorker();
    let started = 0;
    const dither = ditherer(() => {
      started += 1;
      return fake.worker;
    });
    assert.equal(started, 0);
    const first = dither(flat(10, 1), 1, 1, { mode: "grey" });
    const second = dither(flat(20, 1), 1, 1, { mode: "threshold" });
    assert.equal(started, 1);
    assert.deepEqual(
      fake.jobs.map((job) => [job.id, job.raster.mode]),
      [
        [1, "grey"],
        [2, "threshold"],
      ],
    );
    // Answered out of order, and once more for a job that waits no longer.
    fake.worker.onmessage?.({ data: answer(fake.jobs[1] as Job) });
    fake.worker.onmessage?.({ data: answer(fake.jobs[0] as Job) });
    fake.worker.onmessage?.({ data: answer(fake.jobs[0] as Job) });
    assert.deepEqual([...(await first)], [0, 0, 0, 245]);
    assert.deepEqual([...(await second)], [0, 0, 0, 255]);
  });

  it("engraves on the page where the worker fails, what waits and what follows", async () => {
    const fake = fakeWorker();
    const dither = ditherer(() => fake.worker);
    const waiting = dither(flat(0, 1), 1, 1, { mode: "threshold" });
    fake.worker.onerror?.(new Error("gone"));
    assert.equal(fake.terminated(), true);
    assert.deepEqual([...(await waiting)], [0, 0, 0, 255]);
    const later = await dither(flat(255, 1), 1, 1, { mode: "threshold" });
    assert.deepEqual([...later], [0, 0, 0, 0]);
    assert.equal(fake.jobs.length, 1);
  });

  it("engraves on the page where no worker starts", async () => {
    let tried = 0;
    const dither = ditherer(() => {
      tried += 1;
      throw new Error("No workers here");
    });
    assert.deepEqual(
      [...(await dither(flat(0, 1), 1, 1, { mode: "grey" }))],
      [0, 0, 0, 255],
    );
    await dither(flat(0, 1), 1, 1, { mode: "grey" });
    assert.equal(tried, 1);
  });

  it("hands the worker the colours of the material where the sheet Compare asks for them", async () => {
    const fake = fakeWorker();
    const dither = ditherer(() => fake.worker);
    const tint = { sheet: "#ffffff", engrave: "#000000" };
    const tinted = dither(flat(0, 1), 1, 1, { mode: "threshold" }, tint);
    void dither(flat(0, 1), 1, 1, { mode: "threshold" });
    assert.deepEqual(
      fake.jobs.map((job) => job.tint),
      [tint, undefined],
    );
    assert.equal("tint" in (fake.jobs[1] as Job), false);
    fake.worker.onmessage?.({ data: answer(fake.jobs[0] as Job) });
    assert.deepEqual([...(await tinted)], [0, 0, 0, 255]);
  });
});

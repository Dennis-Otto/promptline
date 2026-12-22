import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerCheck,
  CHECK_DELAY,
  type CheckJob,
  type CheckWorker,
  checker,
} from "../src/renderer/checker.ts";
import {
  checkDocument,
  type Finding,
  leanDocument,
} from "../src/shared/document/check.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { startDocument } from "../src/shared/document/start.ts";

/** A document with a square beyond the artboard, which the check finds, and a picture. */
function document(x = 900): Document {
  const start = startDocument("en");
  const layer = start.layers[0] as Document["layers"][number];
  const square: DrawObject = {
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
  const picture: DrawObject = {
    id: "pic",
    name: "Picture",
    kind: "image",
    width: 10,
    height: 10,
    src: "data:image/png;base64,AAAA",
    original: "data:image/png;base64,BBBB",
    transform: [1, 0, 0, 1, 20, 20],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
  } as DrawObject;
  return {
    ...start,
    objects: { ...start.objects, sq: square, pic: picture },
    layers: [
      { ...layer, objects: [...layer.objects, "sq", "pic"] },
      ...start.layers.slice(1),
    ],
    fonts: { Inter: { family: "Inter", src: "data:font/woff2;base64,CCCC" } },
    bed: {
      photo: { src: "data:image/jpeg;base64,DDDD" },
      shown: true,
      kept: false,
    } as Document["bed"],
  } as Document;
}

/** A fake worker, which keeps its jobs until the test answers or fails them. */
function fakeWorker() {
  const jobs: CheckJob[] = [];
  let terminated = false;
  const worker: CheckWorker = {
    postMessage: (job) => jobs.push(job),
    onmessage: null,
    onerror: null,
    terminate: () => {
      terminated = true;
    },
  };
  return { worker, jobs, terminated: () => terminated };
}

/** Timers that the test runs by hand. */
function timers() {
  const waiting = new Map<number, () => void>();
  let next = 0;
  const delays: number[] = [];
  return {
    wait: (run: () => void, ms: number) => {
      next += 1;
      waiting.set(next, run);
      delays.push(ms);
      return next;
    },
    forget: (timer: unknown) => {
      waiting.delete(timer as number);
    },
    run: () => {
      const runs = [...waiting.values()];
      waiting.clear();
      for (const run of runs) {
        run();
      }
    },
    count: () => waiting.size,
    delays,
  };
}

describe("the check for the machine off the page", () => {
  it("answers a job with the findings of its document and how many stand, by its id", () => {
    const shown = document();
    assert.deepEqual(answerCheck({ id: 3, document: shown, machines: [] }), {
      id: 3,
      findings: checkDocument(shown, []),
      accepted: 0,
    });
  });

  it("hands the worker the document without its pixels, its photo and its fonts", () => {
    const full = document();
    const lean = leanDocument(full);
    const picture = lean.objects.pic as Extract<DrawObject, { kind: "image" }>;
    assert.equal(picture.src, "");
    assert.equal("original" in picture, false);
    assert.equal(lean.objects.sq, full.objects.sq);
    assert.equal(lean.fonts, undefined);
    assert.equal(lean.bed?.photo, undefined);
    assert.equal(lean.bed?.shown, true);
    const { bed: _bed, ...bedless } = full;
    assert.equal("bed" in leanDocument(bedless), false);
    // What the check finds stays the same.
    assert.deepEqual(checkDocument(lean, []), checkDocument(document(), []));
  });

  it("waits a moment after the last change, then checks the newest document in the worker", () => {
    const fake = fakeWorker();
    const clock = timers();
    let started = 0;
    const check = checker(
      () => {
        started += 1;
        return fake.worker;
      },
      clock.wait,
      clock.forget,
    );
    const found: Finding[][] = [];
    check(document(10), [], (findings) => found.push(findings));
    check(document(900), [], (findings) => found.push(findings));
    // One timer: the second change put off the first.
    assert.equal(clock.count(), 1);
    assert.deepEqual(clock.delays, [CHECK_DELAY, CHECK_DELAY]);
    assert.equal(started, 0);
    clock.run();
    assert.equal(started, 1);
    assert.deepEqual(
      fake.jobs.map((job) => job.id),
      [2],
    );
    const job = fake.jobs[0] as CheckJob;
    fake.worker.onmessage?.({ data: answerCheck(job) });
    assert.deepEqual(found, [checkDocument(document(900), [])]);
    // An answer again, or for a job since replaced, changes nothing.
    fake.worker.onmessage?.({ data: answerCheck(job) });
    assert.equal(found.length, 1);
    // The worker starts once.
    check(document(10), [], (findings) => found.push(findings));
    clock.run();
    check(document(900), [], (findings) => found.push(findings));
    clock.run();
    assert.equal(started, 1);
    fake.worker.onmessage?.({ data: answerCheck(fake.jobs[1] as CheckJob) });
    assert.equal(found.length, 1);
    fake.worker.onmessage?.({ data: answerCheck(fake.jobs[2] as CheckJob) });
    assert.equal(found.length, 2);
  });

  it("gives the worker one document at a time, and after its answer the newest alone", () => {
    const fake = fakeWorker();
    const clock = timers();
    const check = checker(() => fake.worker, clock.wait, clock.forget);
    const found: Finding[][] = [];
    const change = (x: number) =>
      check(document(x), [], (findings) => found.push(findings));
    const posted = () => fake.jobs.map((job) => job.id);
    const answer = () =>
      fake.worker.onmessage?.({
        data: answerCheck(fake.jobs.at(-1) as CheckJob),
      });
    // Twenty steps of an agent, each a moment after the one before, while the first is checked.
    for (let step = 0; step < 20; step += 1) {
      change(step === 19 ? 900 : 10);
      clock.run();
    }
    assert.deepEqual(posted(), [1]);
    answer();
    assert.deepEqual(posted(), [1, 20]);
    assert.equal(found.length, 0);
    // A change that comes while the newest is checked waits its moment first.
    change(10);
    answer();
    assert.deepEqual(posted(), [1, 20]);
    clock.run();
    assert.deepEqual(posted(), [1, 20, 21]);
    answer();
    assert.deepEqual(found, [checkDocument(document(10), [])]);
    // Nothing waits any more, and the next change goes at once.
    change(900);
    clock.run();
    assert.deepEqual(posted(), [1, 20, 21, 22]);
  });

  it("checks on the page what waits once the worker fails, and all that follows", () => {
    const fake = fakeWorker();
    const clock = timers();
    const check = checker(() => fake.worker, clock.wait, clock.forget);
    const found: Finding[][] = [];
    check(document(900), [], (findings) => found.push(findings));
    clock.run();
    fake.worker.onerror?.(new Error("gone"));
    assert.equal(fake.terminated(), true);
    assert.deepEqual(found, [checkDocument(document(900), [])]);
    // Nothing waits: a failure again checks nothing.
    fake.worker.onerror?.(new Error("gone"));
    assert.equal(found.length, 1);
    check(document(10), [], (findings) => found.push(findings));
    clock.run();
    assert.equal(fake.jobs.length, 1);
    assert.deepEqual(found[1], checkDocument(document(10), []));
  });

  it("checks on the page where no worker starts", () => {
    const clock = timers();
    const check = checker(
      () => {
        throw new Error("no workers here");
      },
      clock.wait,
      clock.forget,
    );
    const found: Finding[][] = [];
    check(document(900), [], (findings) => found.push(findings));
    clock.run();
    assert.deepEqual(found, [checkDocument(document(900), [])]);
  });

  it("waits with the timers of the page unless given others", async () => {
    const found: Finding[][] = [];
    const check = checker(() => {
      throw new Error("no workers here");
    });
    check(document(10), [], (findings) => found.push(findings));
    check(document(900), [], (findings) => found.push(findings));
    await new Promise((done) => setTimeout(done, CHECK_DELAY + 50));
    assert.deepEqual(found, [checkDocument(document(900), [])]);
  });
});

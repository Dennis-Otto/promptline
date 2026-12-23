import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerFit,
  type FitAnswer,
  type FitJob,
  type FitWorker,
  fitter,
} from "../src/renderer/fitter.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { countFits, FIT_PROGRESS_MS } from "../src/shared/document/fits.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";

const STYLE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

/** An artboard of 300 × 200 mm with objects on its one layer. */
function board(objects: readonly DrawObject[]): Document {
  const document = {
    ...createDocument(),
    artboard: { width: 300, height: 200 },
  };
  const layer = document.layers[0]?.id as string;
  return applyAll(
    document,
    objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer,
        index,
        object,
      }),
    ),
  ).document;
}

/** A square of 50 mm to cut, a picture and a text not yet outlined beside it. */
function parts(): Document {
  return board([
    {
      id: "sq",
      name: "Square",
      kind: "rect",
      width: 50,
      height: 50,
      cornerRadius: 0,
      transform: [1, 0, 0, 1, 3, 3],
      style: STYLE,
      process: null,
    },
    {
      id: "pic",
      name: "Picture",
      kind: "image",
      width: 40,
      height: 40,
      src: "data:image/png;base64,AAAA",
      transform: [1, 0, 0, 1, 250, 150],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
    } as DrawObject,
    {
      id: "words",
      name: "Words",
      kind: "text",
      text: "Probe",
      fontFamily: "Inter",
      fontSize: 10,
      transform: [1, 0, 0, 1, 200, 150],
      style: STYLE,
      process: null,
    },
  ]);
}

/** A fake worker, which keeps its jobs until the test answers or fails them. */
function fakeWorker() {
  const jobs: FitJob[] = [];
  let terminated = false;
  const worker: FitWorker = {
    postMessage: (job) => jobs.push(job),
    onmessage: null,
    onerror: null,
    terminate: () => {
      terminated = true;
    },
  };
  const answer = (data: FitAnswer) => worker.onmessage?.({ data });
  return { worker, jobs, answer, terminated: () => terminated };
}

describe("the count of how many more fit, off the page", () => {
  it("counts in the worker as on the page, saying how far it is every so often", () => {
    const document = parts();
    const said: FitAnswer[] = [];
    let clock = 0;
    answerFit(
      {
        id: 7,
        document,
        ids: ["sq"],
        boxes: { words: { x: 200, y: 150, width: 30, height: 8 } },
      },
      (answer) => said.push(answer),
      () => {
        clock += 40;
        return clock;
      },
    );
    const last = said.at(-1);
    const fits = countFits(document, ["sq"], (object) =>
      object.id === "words"
        ? { x: 200, y: 150, width: 30, height: 8 }
        : boxOf(object),
    );
    assert.deepEqual(last, {
      id: 7,
      done: true,
      count: fits?.count,
      capped: false,
      matrices: fits?.matrices,
    });
    assert.ok((fits?.count ?? 0) > 0);
    // Between, it said the count so far, every 100 ms of the clock.
    const between = said.slice(0, -1);
    assert.ok(between.length > 0);
    assert.ok(
      between.every((answer) => answer.id === 7 && answer.done === false),
    );
    assert.equal(FIT_PROGRESS_MS, 100);
  });

  it("lays the copies anew in the worker where rows lay more, as on the page", () => {
    // A circle of 20 mm on an artboard of 70 × 80 mm: eight one by one, nine in rows.
    const document = {
      ...board([
        {
          id: "ring",
          name: "Ring",
          kind: "path",
          d: `M${Array.from({ length: 36 }, (_, at) => {
            const angle = (at * Math.PI) / 18;
            return `${10 + 10 * Math.cos(angle)} ${10 + 10 * Math.sin(angle)}`;
          }).join(" L")} Z`,
          transform: [1, 0, 0, 1, 130, 0],
          style: STYLE,
          process: null,
        } as DrawObject,
      ]),
      artboard: { width: 70, height: 80 },
    };
    const said: FitAnswer[] = [];
    answerFit(
      { id: 3, document, ids: ["ring"], boxes: {} },
      (answer) => said.push(answer),
      () => 0,
      0,
    );
    const fits = countFits(document, ["ring"], boxOf);
    assert.equal(fits?.count, 9);
    assert.deepEqual(said.at(-1), {
      id: 3,
      done: true,
      count: 9,
      capped: false,
      matrices: fits?.matrices,
    });
    // The count went down once, where the rows started from none.
    const counts = said.slice(0, -1).map((answer) => answer.count);
    assert.ok(
      counts.some((count, at) => at > 0 && count < (counts[at - 1] as number)),
    );
  });

  it("ends a part without a size without copies", () => {
    const said: FitAnswer[] = [];
    answerFit(
      { id: 1, document: parts(), ids: ["words"], boxes: {} },
      (answer) => said.push(answer),
    );
    assert.deepEqual(said, [
      { id: 1, done: true, count: 0, capped: false, matrices: null },
    ]);
  });

  it("hands a count to its worker, says how far it is, and gives its end", async () => {
    const fake = fakeWorker();
    let started = 0;
    const count = fitter(() => {
      started += 1;
      return fake.worker;
    });
    const progress: number[] = [];
    const job = { document: parts(), ids: ["sq"], boxes: {} };
    const ended = count(job, (n) => progress.push(n));
    assert.equal(started, 1);
    assert.deepEqual(fake.jobs, [{ ...job, id: 1 }]);
    // Answers to another count go unheard.
    fake.answer({ id: 9, done: false, count: 99 });
    fake.answer({ id: 1, done: false, count: 3 });
    fake.answer({ id: 1, done: true, count: 5, capped: true, matrices: [] });
    assert.deepEqual(await ended, { count: 5, capped: true, matrices: [] });
    assert.deepEqual(progress, [3]);
    // Heard once only; the worker stays for the next count.
    fake.answer({ id: 1, done: true, count: 6, capped: false, matrices: [] });
    const next = count(job, () => {});
    assert.equal(started, 1);
    assert.equal(fake.jobs.at(-1)?.id, 2);
    fake.answer({ id: 2, done: true, count: 0, capped: false, matrices: null });
    assert.deepEqual(await next, { count: 0, capped: false, matrices: null });
    assert.equal(fake.terminated(), false);
  });

  it("ends the count before with its worker when a new one comes", async () => {
    const workers = [fakeWorker(), fakeWorker()];
    let started = 0;
    const count = fitter(
      () => (workers[started++] as ReturnType<typeof fakeWorker>).worker,
    );
    const job = { document: parts(), ids: ["sq"], boxes: {} };
    const first = count(job, () => {});
    const second = count(job, () => {});
    assert.equal(await first, null);
    assert.equal(workers[0]?.terminated(), true);
    assert.equal(started, 2);
    workers[1]?.answer({
      id: 2,
      done: true,
      count: 1,
      capped: false,
      matrices: [],
    });
    assert.deepEqual(await second, { count: 1, capped: false, matrices: [] });
  });

  it("leaves the count to the page where the worker fails or none starts", async () => {
    const fake = fakeWorker();
    let fail = false;
    const count = fitter(() => {
      if (fail) {
        throw new Error("No worker here");
      }
      return fake.worker;
    });
    const job = { document: parts(), ids: ["sq"], boxes: {} };
    const ended = count(job, () => {});
    fake.worker.onerror?.(new Error("The worker broke"));
    assert.equal(await ended, null);
    assert.equal(fake.terminated(), true);
    // A failed worker without a count fails quietly.
    fake.worker.onerror?.(new Error("Again"));
    fail = true;
    assert.equal(await count(job, () => {}), null);
  });
});

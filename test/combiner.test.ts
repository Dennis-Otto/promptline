import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerCombine,
  COMBINE_IDLE,
  COMBINE_OFF_PAGE,
  type CombineJob,
  type CombineReply,
  type CombineWorker,
  combiners,
  combineWeight,
  combineWorkers,
  outlineOfJob,
  outlinesHere,
} from "../src/renderer/combiner.ts";
import type { Geometry } from "../src/renderer/tools/boolean.ts";
import type { DrawObject } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { kitGeometry } from "./kit-geometry.ts";

const welcome = welcomeDocument();

/** Geometry that names what it did, as the page and each worker would compute it. */
const named: Geometry = {
  outline: (object) => (object.kind === "text" ? null : `outline ${object.id}`),
  combine: (a, b, op) => `${op}(${a}, ${b})`,
  offset: () => null,
  stroke: () => null,
};

/** A fake worker: what the page posted to it, and its answers as the test gives them. */
class FakeWorker implements CombineWorker {
  posted: CombineJob[] = [];
  onmessage: ((event: { readonly data: CombineReply }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  terminated = false;
  postMessage(job: CombineJob) {
    this.posted.push(job);
  }
  terminate() {
    this.terminated = true;
  }
  /** Answers the job last posted as the geometry above does. */
  answer() {
    const job = this.posted.at(-1) as CombineJob;
    this.onmessage?.({
      data: {
        id: job.id,
        d: outlineOfJob(job, named),
      },
    });
  }
}

/** A pool of fake workers with timers that the test runs itself. */
function pool(size: number, start?: () => CombineWorker) {
  const workers: FakeWorker[] = [];
  const timers: { run: () => void; ms: number; gone: boolean }[] = [];
  const failures: string[] = [];
  const geometry = combiners(
    start ??
      (() => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker;
      }),
    size,
    named,
    (why) => failures.push(why),
    COMBINE_IDLE,
    (run, ms) => {
      const timer = { run, ms, gone: false };
      timers.push(timer);
      return timer;
    },
    (timer) => {
      (timer as { gone: boolean }).gone = true;
    },
  );
  /** Runs the timers that are due: those of the page at once, or every one. */
  const tick = async (all = false) => {
    for (const timer of timers.splice(0)) {
      if (!timer.gone && (all || timer.ms === 0)) {
        timer.run();
      } else if (!timer.gone) {
        timers.push(timer);
      }
    }
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { geometry, workers, timers, failures, tick };
}

/** Whether a promise is settled yet, without waiting for it. */
async function settled(promise: Promise<unknown>): Promise<boolean> {
  const marker = Symbol();
  return (
    (await Promise.race([
      promise.then(
        () => true,
        () => true,
      ),
      new Promise((resolve) => setImmediate(() => resolve(marker))),
    ])) !== marker
  );
}

const star = welcome.objects.star as DrawObject;

describe("the worker that combines shapes", () => {
  it("outlines an object and combines two outlines with the geometry of its CanvasKit", async () => {
    assert.deepEqual(
      await answerCombine({ id: 1, kind: "outline", object: star }, named),
      { id: 1, d: "outline star" },
    );
    assert.deepEqual(
      await answerCombine(
        { id: 2, kind: "combine", a: "a", b: "b", op: "subtract" },
        Promise.resolve(named),
      ),
      { id: 2, d: "subtract(a, b)" },
    );
  });

  it("makes the outlines for a kerf, of a stencil and of welded letters as the page does", async () => {
    const plate = {
      id: "p",
      kind: "path",
      name: "p",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      d: "M0 0H20V20H0Z M5 5V15H15V5Z M30 0H40V20H30Z",
    } as const;
    const half = { ...kitGeometry, offset: (d: string) => d };
    const here = outlinesHere(half);
    const jobs = [
      [
        {
          id: 1,
          kind: "kerf",
          object: plate,
          inside: [false, false, false],
          half: 0.1,
        },
        here.kerf(plate, [false, false, false], 0.1),
      ],
      [
        { id: 2, kind: "stencil", object: plate, width: 2 },
        here.stencil(plate, 2),
      ],
      [
        { id: 3, kind: "weld", object: plate, options: { bar: true } },
        here.weld(plate, { bar: true }),
      ],
    ] as const;
    for (const [job, d] of jobs) {
      assert.match(String(await d), /^M/);
      assert.deepEqual(await answerCombine(job, half), {
        id: job.id,
        d: await d,
      });
    }
  });

  it("says why where CanvasKit didn't load or the geometry failed", async () => {
    const job: CombineJob = { id: 3, kind: "outline", object: star };
    assert.deepEqual(
      await answerCombine(job, Promise.reject(new Error("no WebAssembly"))),
      { id: 3, error: "no WebAssembly" },
    );
    assert.deepEqual(
      await answerCombine(job, {
        ...named,
        outline: () => {
          throw "out of memory";
        },
      }),
      { id: 3, error: "out of memory" },
    );
  });
});

describe("the work of a combination", () => {
  it("takes a worker for each core but the window's, four at most", () => {
    assert.equal(combineWorkers(1), 1);
    assert.equal(combineWorkers(2), 1);
    assert.equal(combineWorkers(4), 3);
    assert.equal(combineWorkers(16), 4);
    assert.equal(combineWorkers(0), 1);
    assert.equal(combineWorkers(Number.NaN), 1);
  });

  it("weighs the path data of paths and texts, and a little for any other shape", () => {
    const d = (welcome.objects.star as { d: string }).d;
    const title = welcome.objects.title as DrawObject & { d?: string };
    // A text not yet outlined has no path data.
    const { d: _outline, ...plain } = title;
    const bare = {
      ...welcome,
      objects: { ...welcome.objects, bare: plain as DrawObject },
    };
    assert.equal(
      combineWeight(bare, ["star", "frame", "title", "bare", "gone"]),
      d.length + 100 + (title.d?.length ?? 0) + 100,
    );
    assert.ok(combineWeight(welcome, ["star", "circle"]) < COMBINE_OFF_PAGE);
  });
});

describe("the workers that combine shapes", () => {
  it("hand the jobs to as many workers as given, side by side, the others in turn", async () => {
    const { geometry, workers, timers, tick } = pool(2);
    const a = geometry.outline(star);
    const b = geometry.combine("a", "b", "union");
    const c = geometry.combine("c", "d", "intersect");
    assert.equal(workers.length, 2);
    assert.deepEqual(workers[0]?.posted, [
      { id: 1, kind: "outline", object: star },
    ]);
    assert.deepEqual(workers[1]?.posted, [
      { id: 2, kind: "combine", a: "a", b: "b", op: "union" },
    ]);
    // The second answers first and takes the job that waits.
    workers[1]?.answer();
    assert.equal(await b, "union(a, b)");
    assert.equal(workers[1]?.posted.at(-1)?.id, 3);
    assert.equal(await settled(a), false);
    workers[0]?.answer();
    workers[1]?.answer();
    assert.equal(await a, "outline star");
    assert.equal(await c, "intersect(c, d)");
    // A while after the last job, the workers end, and the next job starts one anew.
    assert.equal(timers.at(-1)?.ms, COMBINE_IDLE);
    await tick(true);
    assert.ok(workers.every((worker) => worker.terminated));
    const again = geometry.combine("e", "f", "exclude");
    assert.equal(workers.length, 3);
    workers[2]?.answer();
    assert.equal(await again, "exclude(e, f)");
  });

  it("hand on the outlines for a kerf, of a stencil and of welded letters", async () => {
    const { geometry, workers } = pool(3);
    const none = { ...star, kind: "image" } as unknown as DrawObject;
    const made = [
      geometry.kerf(none, [], 0.1),
      geometry.stencil(none, 1),
      geometry.weld(none, {}),
    ];
    assert.deepEqual(
      workers.map((worker) => worker.posted.map(({ kind }) => kind)),
      [["kerf"], ["stencil"], ["weld"]],
    );
    for (const worker of workers) {
      worker.onmessage?.({ data: { id: worker.posted[0]?.id ?? 0, d: null } });
    }
    assert.deepEqual(await Promise.all(made), [null, null, null]);
  });

  it("keep the workers while jobs come, and leave alone an answer that isn't theirs", async () => {
    const { geometry, workers, timers, tick } = pool(1);
    const first = geometry.combine("a", "b", "union");
    // An answer to no job, and one to another job, change nothing.
    workers[0]?.onmessage?.({ data: { id: 9, d: "M0 0" } });
    workers[0]?.answer();
    assert.equal(await first, "union(a, b)");
    workers[0]?.onmessage?.({ data: { id: 1, d: "M0 0" } });
    const rest = timers.at(-1);
    const second = geometry.combine("c", "d", "union");
    assert.equal(rest?.gone, true);
    await tick(true);
    assert.equal(workers[0]?.terminated, false);
    workers[0]?.answer();
    assert.equal(await second, "union(c, d)");
  });

  it("combine on the page, a moment later each, where no worker starts", async () => {
    const { geometry, failures, tick } = pool(4, () => {
      throw new Error("no workers here");
    });
    const made = geometry.combine("a", "b", "union");
    const outline = geometry.outline(star);
    assert.equal(await settled(made), false);
    await tick();
    assert.equal(await made, "union(a, b)");
    assert.equal(await outline, "outline star");
    assert.deepEqual(failures, ["no worker that combines shapes started"]);
  });

  it("give the job of a worker that fails to the page, and what waits to the workers left, then to the page", async () => {
    const { geometry, workers, failures, tick } = pool(2);
    const a = geometry.combine("a", "b", "union");
    const b = geometry.combine("c", "d", "union");
    const c = geometry.combine("e", "f", "union");
    const d = geometry.combine("g", "h", "union");
    workers[0]?.onerror?.(new Event("error"));
    assert.equal(workers[0]?.terminated, true);
    assert.deepEqual(failures, ["the worker that combines shapes failed"]);
    await tick();
    assert.equal(await a, "union(a, b)");
    // No new worker starts after a failure; the one left goes on.
    assert.equal(workers.length, 2);
    workers[1]?.answer();
    assert.equal(await b, "union(c, d)");
    assert.equal(workers[1]?.posted.at(-1)?.id, 3);
    // A worker that answers with why it failed counts as failed too: the page takes
    // its job and what waits.
    workers[1]?.onmessage?.({ data: { id: 3, error: "out of memory" } });
    assert.deepEqual(failures.at(-1), "out of memory");
    await tick();
    assert.equal(await c, "union(e, f)");
    assert.equal(await d, "union(g, h)");
    // Once the pool rested, workers start again.
    await tick(true);
    const e = geometry.combine("i", "j", "union");
    assert.equal(workers.length, 3);
    workers[2]?.answer();
    assert.equal(await e, "union(i, j)");
  });

  it("fail the job where the page fails it too", async () => {
    const failing = combiners(
      () => {
        throw new Error("no workers here");
      },
      1,
      {
        ...named,
        outline: () => null,
        combine: () => {
          throw new Error("too large");
        },
      },
      undefined,
      COMBINE_IDLE,
      (run) => {
        run();
        return null;
      },
      () => {},
    );
    await assert.rejects(failing.combine("a", "b", "union"), /too large/);
    assert.equal(await failing.outline(star), null);
  });

  it("start real timers by default, which a pool that rests ends", async () => {
    const worker = new FakeWorker();
    const real = combiners(() => worker, 1, named, undefined, 0);
    const made = real.combine("a", "b", "union");
    worker.answer();
    assert.equal(await made, "union(a, b)");
    // The next job comes before the pool rests, and keeps the worker.
    const next = real.combine("c", "d", "union");
    worker.answer();
    assert.equal(await next, "union(c, d)");
    assert.equal(worker.terminated, false);
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(worker.terminated, true);
  });
});

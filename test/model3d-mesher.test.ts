import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type PartMesh, shapeMesh } from "../src/renderer/model3d/mesh.ts";
import {
  type MeshAnswer,
  type MeshMessage,
  MeshQueue,
  type MeshShape,
  type MeshWorker,
  meshBuffers,
  mesher,
} from "../src/renderer/model3d/mesher.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { packShape } from "../src/shared/solid/packed.ts";

/** A square of a side, for the batch or for a mesh of its own. */
function square(side: number, coloured = false): MeshShape {
  const outline: Point[] = [
    [0, 0],
    [side, 0],
    [side, side],
    [0, side],
  ];
  return {
    shape: packShape(outline, []),
    width: side,
    height: side,
    flip: "sideways",
    coloured,
  };
}

const COLOURS = {
  wood: [0.9, 0.6, 0.3] as [number, number, number],
  edge: [0.2, 0.1, 0.05] as [number, number, number],
};

/** A clock that moves on by a step each time it is read. */
function ticking(step: number): () => number {
  let now = 0;
  return () => {
    now += step;
    return now;
  };
}

/** What waits for the next turn, run when the test says. */
function turns() {
  const waiting: (() => void)[] = [];
  return {
    later: (run: () => void) => waiting.push(run),
    /** Runs what waits, and what that leaves waiting, until nothing does. */
    all() {
      while (waiting.length > 0) {
        (waiting.shift() as () => void)();
      }
    },
    get count() {
      return waiting.length;
    },
  };
}

describe("the queue that makes the meshes of the 3D view", () => {
  it("makes the shapes of each job in slices of time, handing each slice on as it ends", () => {
    const answers: MeshAnswer[] = [];
    const turn = turns();
    // Each mesh takes 6 ms of a slice of 12: two meshes a slice.
    const queue = new MeshQueue(
      (answer) => answers.push(answer),
      turn.later,
      ticking(6),
      12,
    );
    queue.take({
      kind: "make",
      id: 1,
      thickness: 3,
      colours: COLOURS,
      shapes: [square(10), square(20, true), square(30), square(40)],
    });
    queue.take({
      kind: "make",
      id: 2,
      thickness: 6,
      colours: COLOURS,
      shapes: [square(5)],
    });
    // Nothing is made until the page's turn ends, and it waits only once.
    assert.equal(answers.length, 0);
    assert.equal(turn.count, 1);
    turn.all();
    assert.deepEqual(
      answers.map(({ id, at, meshes, done }) => [id, at, meshes.length, done]),
      [
        [1, 0, 2, false],
        [1, 2, 2, true],
        [2, 0, 1, true],
      ],
    );
    const [first] = answers;
    const [plain, coloured] = (first as MeshAnswer).meshes as PartMesh[];
    assert.equal(plain?.colours, null);
    assert.ok(coloured?.colours instanceof Float32Array);
    assert.deepEqual(
      [...(coloured as PartMesh).positions],
      [...shapeMesh(square(20), 3, COLOURS).positions],
    );
    assert.equal((answers[2] as MeshAnswer).meshes[0]?.max[2], 0);
    assert.equal((answers[2] as MeshAnswer).meshes[0]?.min[2], -6);
  });

  it("stops a job that the page no longer needs, and forgets one that it doesn't know", () => {
    const answers: MeshAnswer[] = [];
    const turn = turns();
    const queue = new MeshQueue(
      (answer) => answers.push(answer),
      turn.later,
      ticking(20),
      12,
    );
    const job = (id: number): MeshMessage => ({
      kind: "make",
      id,
      thickness: 3,
      colours: COLOURS,
      shapes: [square(1), square(2), square(3)],
    });
    queue.take(job(1));
    queue.take(job(2));
    turn.later(() => queue.take({ kind: "cancel", id: 1 }));
    turn.all();
    queue.take({ kind: "cancel", id: 9 });
    assert.deepEqual(
      answers.map(({ id, at }) => [id, at]),
      [
        [1, 0],
        [2, 0],
        [2, 1],
        [2, 2],
      ],
    );
  });

  it("names the arrays of meshes that the worker hands on without copying", () => {
    const plain = shapeMesh(square(3), 3, null);
    const coloured = shapeMesh(square(3), 3, COLOURS);
    assert.deepEqual(meshBuffers([plain, coloured]), [
      plain.positions.buffer,
      plain.normals.buffer,
      plain.uvs.buffer,
      plain.indices.buffer,
      coloured.positions.buffer,
      coloured.normals.buffer,
      coloured.uvs.buffer,
      coloured.indices.buffer,
      (coloured.colours as Float32Array).buffer,
    ]);
  });
});

/** A worker as the page starts it, which answers as the test says. */
function fakeWorker() {
  const posted: MeshMessage[] = [];
  const worker: MeshWorker & { terminated: boolean } = {
    terminated: false,
    onmessage: null,
    onerror: null,
    postMessage(message) {
      posted.push(message);
    },
    terminate() {
      this.terminated = true;
    },
  };
  /** Answers a job as the worker would: the meshes of its shapes from a place on. */
  const answer = (id: number, at: number, count: number, done: boolean) => {
    const job = posted.find(
      (message) => message.kind === "make" && message.id === id,
    ) as Extract<MeshMessage, { kind: "make" }>;
    worker.onmessage?.({
      data: {
        id,
        at,
        meshes: job.shapes
          .slice(at, at + count)
          .map((shape) => shapeMesh(shape, job.thickness, null)),
        done,
      },
    });
  };
  return { worker, posted, answer };
}

describe("the maker of the meshes of the 3D view", () => {
  it("has the worker make them, each given with its place in the list as it comes", () => {
    const { worker, posted, answer } = fakeWorker();
    const maker = mesher(() => worker);
    assert.equal(maker.offPage, true);
    const got: number[] = [];
    let finished = 0;
    maker.make(
      [square(1), square(2), square(3)],
      3,
      COLOURS,
      (at, mesh) => got.push(at * 100 + (mesh.max[0] as number)),
      () => {
        finished += 1;
      },
    );
    assert.deepEqual(
      posted.map((message) => message.kind === "make" && message.shapes.length),
      [3],
    );
    answer(1, 0, 2, false);
    assert.equal(finished, 0);
    answer(1, 2, 1, true);
    assert.deepEqual(got, [1, 102, 203]);
    assert.equal(finished, 1);
    // What comes of a job that is done, or that the page never asked for, is dropped.
    answer(1, 0, 1, true);
    assert.deepEqual(got, [1, 102, 203]);
    maker.dispose();
    assert.equal(worker.terminated, true);
    assert.equal(maker.offPage, false);
  });

  it("asks the worker to stop a job, and only once", () => {
    const { worker, posted } = fakeWorker();
    const maker = mesher(() => worker);
    const job = maker.make(
      [square(1)],
      3,
      COLOURS,
      () => assert.fail("no mesh comes of a stopped job"),
      () => assert.fail("a stopped job never ends"),
    );
    job.cancel();
    job.cancel();
    assert.deepEqual(posted.slice(1), [{ kind: "cancel", id: 1 }]);
    worker.onmessage?.({
      data: {
        id: 1,
        at: 0,
        meshes: [shapeMesh(square(1), 3, null)],
        done: true,
      },
    });
  });

  it("ends a job of no shapes at once", () => {
    const { worker, posted } = fakeWorker();
    const maker = mesher(() => worker);
    let finished = false;
    maker
      .make(
        [],
        3,
        COLOURS,
        () => undefined,
        () => {
          finished = true;
        },
      )
      .cancel();
    assert.equal(finished, true);
    assert.equal(posted.length, 0);
  });

  it("makes on the page what the worker had yet to make, once the worker fails", () => {
    const { worker, answer } = fakeWorker();
    const turn = turns();
    const maker = mesher(() => worker, turn.later);
    const got: [number, number][] = [];
    let finished = 0;
    maker.make(
      [square(1), square(2), square(3), square(4)],
      3,
      COLOURS,
      (at, mesh) => got.push([at, mesh.max[0] as number]),
      () => {
        finished += 1;
      },
    );
    answer(1, 0, 1, false);
    worker.onerror?.(new Event("error"));
    assert.equal(worker.terminated, true);
    assert.equal(maker.offPage, false);
    turn.all();
    assert.deepEqual(got, [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ]);
    assert.equal(finished, 1);
    // The next job is made on the page too.
    maker.make(
      [square(5)],
      3,
      COLOURS,
      (at, mesh) => got.push([at, mesh.max[0] as number]),
      () => {
        finished += 1;
      },
    );
    turn.all();
    assert.deepEqual(got.at(-1), [0, 5]);
    assert.equal(finished, 2);
  });

  it("makes them on the page where no worker starts, and stops what is left when it goes", () => {
    for (const start of [
      null,
      () => {
        throw new Error("No worker here");
      },
    ]) {
      const turn = turns();
      const maker = mesher(start, turn.later);
      assert.equal(maker.offPage, false);
      const got: number[] = [];
      maker.make(
        [square(1), square(2)],
        3,
        COLOURS,
        (at) => got.push(at),
        () => undefined,
      );
      const stopped = maker.make(
        [square(3)],
        3,
        COLOURS,
        () => assert.fail("no mesh comes of a stopped job"),
        () => undefined,
      );
      stopped.cancel();
      turn.all();
      assert.deepEqual(got, [0, 1]);
      maker.make(
        [square(4)],
        3,
        COLOURS,
        () => assert.fail("no mesh comes once the maker went"),
        () => undefined,
      );
      maker.dispose();
      turn.all();
    }
  });

  it("waits for the page's next turn by itself between its slices", async () => {
    const maker = mesher(null);
    const got: number[] = [];
    await new Promise<void>((done) => {
      maker.make(
        [square(1), square(2)],
        3,
        COLOURS,
        (at) => got.push(at),
        done,
      );
      // Nothing is made before the page's turn ends.
      assert.deepEqual(got, []);
    });
    assert.deepEqual(got, [0, 1]);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerSmooth,
  type SmoothJob,
  type SmoothReply,
  type SmoothWorker,
  smoothOffPage,
  stillAsked,
} from "../src/renderer/smoother.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { smoothEdit } from "../src/shared/document/smooth-path.ts";

/** The outline of a disc of a radius in mm in steps of pixels of 0.2 mm. */
function pixelDisc(radius: number): string {
  const points = Array.from({ length: 120 }, (_, at) => {
    const angle = (at / 120) * 2 * Math.PI;
    const step = (value: number) => (Math.round(value * 5) / 5).toFixed(1);
    return `${step(radius * Math.cos(angle))} ${step(radius * Math.sin(angle))}`;
  });
  return `M${points.join("L")}Z`;
}

/** A drawing of a few such discs, and a rectangle beside them. */
function drawing(): Document {
  const document = createDocument();
  const layer = document.layers[0]?.id as string;
  const style = { fill: null, stroke: "#000000", strokeWidth: 0.1 };
  const discs = [6, 9, 12].map(
    (radius, at): DrawObject => ({
      id: `path-${at + 1}`,
      kind: "path",
      name: `Disc ${radius}`,
      d: pixelDisc(radius),
      transform: [1, 0, 0, 1, 20 + at * 30, 20],
      style,
      process: null,
    }),
  );
  const plate: DrawObject = {
    id: "rect-1",
    kind: "rect",
    name: "Plate",
    width: 50,
    height: 30,
    cornerRadius: 0,
    transform: [1, 0, 0, 1, 0, 60],
    style,
    process: null,
  };
  return applyAll(
    document,
    [...discs, plate].map(
      (object, index): Operation => ({
        type: "add-object",
        layer,
        index,
        object,
      }),
    ),
  ).document;
}

/** A worker that answers as given, once posted to; what it got, and whether it ended. */
function fakeWorker(answer: (worker: SmoothWorker, job: SmoothJob) => void) {
  const seen: { job?: SmoothJob; ended: boolean } = { ended: false };
  const worker: SmoothWorker = {
    onmessage: null,
    onerror: null,
    postMessage(job) {
      seen.job = structuredClone(job);
      setTimeout(() => answer(worker, seen.job as SmoothJob));
    },
    terminate() {
      seen.ended = true;
    },
  };
  return { worker, seen };
}

describe("paths made smooth off the page", () => {
  const document = drawing();
  const ids = Object.keys(document.objects);
  const here = smoothEdit(document, ids);

  it("come from the worker as the page would make them, which gets the paths alone", async () => {
    const { worker, seen } = fakeWorker((to, job) =>
      to.onmessage?.({ data: structuredClone(answerSmooth(job)) }),
    );
    const made = await smoothOffPage(() => worker, document, ids);
    assert.ok((here?.operations.length ?? 0) > 0);
    assert.deepEqual(made, here);
    assert.deepEqual(
      seen.job?.paths.map((path) => path.id),
      ["path-1", "path-2", "path-3"],
    );
    assert.equal(seen.ended, true);
  });

  it("come from the page where no worker starts, or it fails", async () => {
    const none = await smoothOffPage(
      () => {
        throw new Error("no workers");
      },
      document,
      ids,
    );
    assert.deepEqual(none, here);
    const { worker, seen } = fakeWorker((to) => to.onerror?.({}));
    assert.deepEqual(await smoothOffPage(() => worker, document, ids), here);
    assert.equal(seen.ended, true);
  });

  it("say why where neither can", async () => {
    const reply = (data: SmoothReply) =>
      fakeWorker((to) => to.onmessage?.({ data })).worker;
    await assert.rejects(
      smoothOffPage(() => reply({ error: "out of memory" }), document, ids),
      /out of memory/,
    );
    const broken = {
      ...document,
      objects: {
        "path-1": { ...document.objects["path-1"], transform: null },
      },
    } as unknown as Document;
    const { worker } = fakeWorker((to) => to.onerror?.({}));
    await assert.rejects(smoothOffPage(() => worker, broken, ["path-1"]));
    // What was thrown is no Error where a library throws a text.
    const thrower = {
      get paths(): never {
        throw "a text";
      },
    } as unknown as SmoothJob;
    assert.deepEqual(answerSmooth(thrower), { error: "a text" });
  });

  it("are none without a path", async () => {
    const { worker } = fakeWorker((to, job) =>
      to.onmessage?.({ data: answerSmooth(job) }),
    );
    assert.equal(
      await smoothOffPage(() => worker, document, ["rect-1", "gone"]),
      null,
    );
  });

  it("leave what changed meanwhile, and all of another drawing", () => {
    const operations = here?.operations ?? [];
    const moved = applyAll(document, [
      {
        type: "update-object",
        id: "path-2",
        patch: { transform: [1, 0, 0, 1, 0, 0] },
      },
      { type: "remove-object", id: "path-3" },
    ]).document;
    assert.deepEqual(stillAsked(operations, document, document), operations);
    assert.deepEqual(
      stillAsked(operations, document, moved),
      operations.slice(0, 1),
    );
    assert.deepEqual(stillAsked(operations, document, drawing()), []);
    // Of paths alone a step is made of changes of objects alone.
    assert.deepEqual(
      stillAsked([{ type: "remove-object", id: "path-1" }], document, document),
      [],
    );
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerImage3d,
  type Image3dMessage,
  type Image3dReply,
  image3dFilesOf,
  makeImage3d,
  NO_SUBJECT,
  NOTHING_SEEN,
  type RunningTriposr,
  type WorkerLike,
} from "../src/renderer/image3d.ts";
import { PLANES, RADIUS, THRESHOLD } from "../src/shared/crystal/image3d.ts";
import { readModel } from "../src/shared/crystal/mesh.ts";
import type { Pixels } from "../src/shared/png.ts";

const FILES = {
  graph: "app://bundle/models/t/triplane_q8.onnx",
  data: "app://bundle/models/t/triplane_q8.onnx.data",
  decoder: "app://bundle/models/t/decoder.onnx",
};

/** A disc of colour on a clear picture, or on a photo's noise. */
function disc(clear = true): Pixels {
  const [width, height] = [24, 24];
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside = Math.hypot(x - 12, y - 12) < 8;
      rgba.set(
        inside
          ? [220, 90, 30, 255]
          : clear
            ? [0, 0, 0, 0]
            : [
                (x * 41 + y * 7) % 256,
                (x * 3 + y * 67) % 256,
                (x * 29) % 256,
                255,
              ],
        (y * width + x) * 4,
      );
    }
  }
  return { width, height, rgba };
}

/** A TripoSR whose planes hold where their cells lie, and whose decoder gives a ball of that radius. */
function ballTriposr(radius: number, released: string[]): RunningTriposr {
  const { count, channels, size } = PLANES;
  const planes = new Float32Array(count * channels * size * size);
  const at = (cell: number) => ((2 * cell + 1) / size - 1) * RADIUS;
  for (let plane = 0; plane < count; plane += 1) {
    for (let row = 0; row < size; row += 1) {
      for (let column = 0; column < size; column += 1) {
        const base = plane * channels * size * size + row * size + column;
        planes[base] = at(column);
        planes[base + size * size] = at(row);
      }
    }
  }
  return {
    gpu: true,
    see: async () => planes,
    decode: async (features) =>
      Float32Array.from({ length: features.length / 120 }, (_, point) => {
        const x = features[point * 120] as number;
        const y = features[point * 120 + 1] as number;
        const z = features[point * 120 + 41] as number;
        return THRESHOLD + 100 * (radius - Math.hypot(x, y, z));
      }),
    release: async () => {
      released.push("released");
    },
  };
}

/** The worker's replies to a message, with a picture and TripoSR as given. */
async function replies(
  message: Image3dMessage,
  pixels: () => Promise<Pixels>,
  triposr: () => Promise<RunningTriposr>,
): Promise<{ reply: Image3dReply; transfer: number }[]> {
  const sent: { reply: Image3dReply; transfer: number }[] = [];
  const steps = { coarse: 12, fine: 2, chunk: 500 };
  await answerImage3d(
    message,
    { pixels, triposr, steps },
    (reply, transfer = []) => sent.push({ reply, transfer: transfer.length }),
  );
  return sent;
}

describe("the worker of models of pictures", () => {
  it("says whether a picture shows its subject alone", async () => {
    const clear = await replies(
      { type: "check", src: "data:," },
      async () => disc(),
      async () => assert.fail("no model to check"),
    );
    assert.deepEqual(clear, [
      { reply: { type: "checked", subject: true }, transfer: 0 },
    ]);
    const photo = await replies(
      { type: "check", src: "data:," },
      async () => disc(false),
      async () => assert.fail("no model to check"),
    );
    assert.deepEqual(photo[0]?.reply, { type: "checked", subject: false });
  });

  it("makes the model with each stage, moves it to the page, and ends TripoSR", async () => {
    const released: string[] = [];
    const sent = await replies(
      { type: "run", src: "data:,", files: FILES },
      async () => disc(),
      async () => ballTriposr(0.3, released),
    );
    const last = sent.at(-1) as { reply: Image3dReply; transfer: number };
    assert.equal(last.reply.type, "done");
    assert.equal(last.transfer, 2);
    assert.ok(
      sent.some(
        ({ reply }) =>
          reply.type === "stage" && reply.stage === "seeing" && reply.gpu,
      ),
    );
    // TripoSR loads first, before it is known where it runs.
    assert.deepEqual(sent[0]?.reply, {
      type: "stage",
      stage: "loading",
      gpu: false,
    });
    assert.ok(
      sent.some(
        ({ reply }) => reply.type === "stage" && reply.stage === "shaping",
      ),
    );
    assert.deepEqual(released, ["released"]);
  });

  it("says why there is no model: no subject, no body, or what failed", async () => {
    const released: string[] = [];
    const photo = await replies(
      { type: "run", src: "data:,", files: FILES },
      async () => disc(false),
      async () => assert.fail("nothing to run"),
    );
    assert.deepEqual(photo, [
      { reply: { type: "failed", why: NO_SUBJECT }, transfer: 0 },
    ]);
    const empty = await replies(
      { type: "run", src: "data:,", files: FILES },
      async () => disc(),
      async () => ballTriposr(-1, released),
    );
    assert.deepEqual(empty.at(-1)?.reply, {
      type: "failed",
      why: NOTHING_SEEN,
    });
    assert.deepEqual(released, ["released"]);
    const broken = await replies(
      { type: "run", src: "data:,", files: FILES },
      async () => {
        throw new Error("the picture is broken");
      },
      async () => assert.fail("nothing to run"),
    );
    assert.deepEqual(broken[0]?.reply, {
      type: "failed",
      why: "the picture is broken",
    });
  });
});

describe("the files of TripoSR for the worker", () => {
  it("are the addresses that the main process sent, or why none came", () => {
    assert.deepEqual(image3dFilesOf({ ...FILES, more: 1 }), FILES);
    assert.deepEqual(image3dFilesOf({ why: "offline" }), { why: "offline" });
    assert.deepEqual(image3dFilesOf(null), {
      why: "the main process gave no files of TripoSR",
    });
    assert.deepEqual(
      Object.hasOwn(image3dFilesOf({ graph: "a", data: 3 }), "why"),
      true,
    );
  });
});

/** A worker that answers each message as `answer` says, and says whether it ended. */
function fakeWorker(
  answer: (message: Image3dMessage) => Image3dReply[],
  ended: string[],
): WorkerLike {
  const worker: WorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage: (message) => {
      for (const reply of answer(message)) {
        queueMicrotask(() => worker.onmessage?.({ data: reply }));
      }
    },
    terminate: () => {
      ended.push("ended");
    },
  };
  return worker;
}

describe("the page's model of a picture", () => {
  it("checks the picture, gets the files, runs the worker and gives a GLB", async () => {
    const ended: string[] = [];
    const stages: unknown[] = [];
    const asked: string[] = [];
    const glb = await makeImage3d("data:image/png;base64,", {
      worker: () =>
        fakeWorker((message) => {
          asked.push(message.type);
          return message.type === "check"
            ? [{ type: "checked", subject: true }]
            : [
                { type: "stage", stage: "seeing", gpu: false },
                {
                  type: "done",
                  positions: Float32Array.of(
                    0,
                    0,
                    0,
                    10,
                    0,
                    0,
                    0,
                    10,
                    0,
                    0,
                    0,
                    10,
                  ),
                  triangles: Uint32Array.of(0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3),
                },
              ];
        }, ended),
      files: async () => FILES,
      progress: (stage) => stages.push(stage),
    });
    assert.ok(glb instanceof Uint8Array);
    const mesh = readModel(glb as Uint8Array, "glb");
    assert.equal(mesh.triangles.length, 12);
    assert.deepEqual(asked, ["check", "run"]);
    assert.deepEqual(stages, [{ stage: "seeing", gpu: false }]);
    assert.deepEqual(ended, ["ended"]);
  });

  it("says why not, and downloads nothing for a picture without a subject alone", async () => {
    const ended: string[] = [];
    let fetched = 0;
    const page = (
      replies: (message: Image3dMessage) => Image3dReply[],
      files: () => Promise<typeof FILES | { why: string }> = async () => {
        fetched += 1;
        return FILES;
      },
    ) => ({
      worker: () => fakeWorker(replies, ended),
      files,
      progress: () => {},
    });
    assert.equal(
      await makeImage3d(
        "data:,",
        page(() => [{ type: "checked", subject: false }]),
      ),
      NO_SUBJECT,
    );
    assert.equal(fetched, 0);
    assert.equal(
      await makeImage3d(
        "data:,",
        page(() => [{ type: "failed", why: "unreadable" }]),
      ),
      "unreadable",
    );
    assert.equal(
      await makeImage3d(
        "data:,",
        page(
          () => [{ type: "checked", subject: true }],
          async () => ({ why: "offline" }),
        ),
      ),
      "offline",
    );
    assert.equal(
      await makeImage3d(
        "data:,",
        page((message) =>
          message.type === "check"
            ? [{ type: "checked", subject: true }]
            : [{ type: "failed", why: "no GPU memory" }],
        ),
      ),
      "no GPU memory",
    );
    assert.equal(
      await makeImage3d(
        "data:,",
        page((message) =>
          message.type === "check"
            ? [{ type: "checked", subject: true }]
            : [{ type: "checked", subject: true }],
        ),
      ),
      NOTHING_SEEN,
    );
    assert.equal(
      await makeImage3d(
        "data:,",
        page(() => [
          {
            type: "done",
            positions: new Float32Array(0),
            triangles: new Uint32Array(0),
          },
        ]),
      ),
      NO_SUBJECT,
    );
    assert.equal(ended.length, 6);
  });

  it("says at once that a worker stopped, while it works or before it is asked", async () => {
    const ended: string[] = [];
    const stopping = (when: "check" | "run", message?: string) => {
      const worker = fakeWorker(
        (asked) =>
          asked.type === "check" ? [{ type: "checked", subject: true }] : [],
        ended,
      );
      const post = worker.postMessage;
      worker.postMessage = (asked) => {
        post(asked);
        if (asked.type === when) {
          queueMicrotask(() =>
            queueMicrotask(() =>
              worker.onerror?.(message === undefined ? {} : { message }),
            ),
          );
        }
      };
      return {
        worker: () => worker,
        files: async () => FILES,
        progress: () => {},
      };
    };
    assert.equal(
      await makeImage3d("data:,", stopping("run", "out of memory")),
      "the worker of TripoSR stopped: out of memory",
    );
    // Stopped once the check was answered: the run asks nothing of it.
    assert.equal(
      await makeImage3d("data:,", stopping("check")),
      "the worker of TripoSR stopped: it said not why",
    );
    assert.equal(ended.length, 2);
  });
});

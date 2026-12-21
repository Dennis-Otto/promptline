import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerImage3d,
  cutterFileOf,
  type Image3dMessage,
  type Image3dReply,
  image3dFilesOf,
  type MaskPage,
  makeImage3d,
  maskOf,
  NEEDS_CUTTING,
  NO_CUTTER,
  NO_SAM,
  NO_SUBJECT,
  NOTHING_AT_POINT,
  NOTHING_CUT,
  NOTHING_SEEN,
  type RunningCutter,
  type RunningLiner,
  type RunningSam,
  type RunningTriposr,
  type SamFiles,
  type SegmentPage,
  samFilesOf,
  segmentOf,
  type WorkerLike,
} from "../src/renderer/image3d.ts";
import {
  drawnBy,
  type LinesPage,
  type LinesWork,
  lineDrawingOf,
  linesFileOf,
  NO_LINER,
  NOT_PLACED,
} from "../src/renderer/line-drawing.ts";
import { CUTOUT_SIZE } from "../src/shared/crystal/cutout.ts";
import { PLANES, RADIUS, THRESHOLD } from "../src/shared/crystal/image3d.ts";
import { readModel } from "../src/shared/crystal/mesh.ts";
import type { DepthLook } from "../src/shared/depth-look.ts";
import type { Pixels } from "../src/shared/png.ts";

const FILES = {
  graph: "app://bundle/models/t/triplane_q8.onnx",
  data: "app://bundle/models/t/triplane_q8.onnx.data",
  decoder: "app://bundle/models/t/decoder.onnx",
};

/** The address of ISNet's file, as the main process serves it. */
const CUTTER = "app://bundle/models/isnet/isnet-general-use.onnx";

/** A disc of colour on a clear picture, on white, or on a photo's noise. */
function disc(clear: boolean | "white" = true): Pixels {
  const [width, height] = [24, 24];
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside = Math.hypot(x - 12, y - 12) < 8;
      rgba.set(
        inside
          ? [220, 90, 30, 255]
          : clear === "white"
            ? [255, 255, 255, 255]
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

/**
 * An ISNet that finds a disc in the middle of its square, of the share of its side
 * that `radius` says, or nothing where it is 0; it says what it was given.
 */
function discCutter(
  radius: number,
  released: string[],
  given: string[] = [],
): (file: string) => Promise<RunningCutter> {
  return async (file) => {
    given.push(file);
    return {
      gpu: true,
      cut: async (input) => {
        assert.equal(input.length, 3 * CUTOUT_SIZE * CUTOUT_SIZE);
        const middle = CUTOUT_SIZE / 2;
        return Float32Array.from(
          { length: CUTOUT_SIZE * CUTOUT_SIZE },
          (_, at) =>
            Math.hypot(
              (at % CUTOUT_SIZE) - middle,
              Math.floor(at / CUTOUT_SIZE) - middle,
            ) <
            radius * CUTOUT_SIZE
              ? 1
              : 0,
        );
      },
      release: async () => {
        released.push("cutter released");
      },
    };
  };
}

/** The worker's replies to a message, with a picture, TripoSR and ISNet as given. */
async function replies(
  message: Image3dMessage,
  pixels: () => Promise<Pixels>,
  triposr: () => Promise<RunningTriposr>,
  cutter: (file: string) => Promise<RunningCutter> = async () =>
    assert.fail("no photo to cut"),
  liner: (file: string) => Promise<RunningLiner> = async () =>
    assert.fail("no picture to draw as lines"),
  sam: (files: SamFiles) => Promise<RunningSam> = async () =>
    assert.fail("no object to cut out"),
): Promise<{ reply: Image3dReply; transfer: number }[]> {
  const sent: { reply: Image3dReply; transfer: number }[] = [];
  const steps = { coarse: 12, fine: 2, chunk: 500 };
  await answerImage3d(
    message,
    { pixels, cutter, liner, sam, triposr, steps },
    (reply, transfer = []) => sent.push({ reply, transfer: transfer.length }),
  );
  return sent;
}

describe("the worker of models of pictures", () => {
  it("says whether the background of a picture is clear, plain or neither", async () => {
    const checked = async (clear: boolean | "white") =>
      (
        await replies(
          { type: "check", src: "data:," },
          async () => disc(clear),
          async () => assert.fail("no model to check"),
        )
      ).map(({ reply }) => reply);
    assert.deepEqual(await checked(true), [
      { type: "checked", background: "clear" },
    ]);
    assert.deepEqual(await checked("white"), [
      { type: "checked", background: "plain" },
    ]);
    assert.deepEqual(await checked(false), [
      { type: "checked", background: "busy" },
    ]);
  });

  it("cuts the subject of a photo out with ISNet first, and ends ISNet before TripoSR starts", async () => {
    const released: string[] = [];
    const given: string[] = [];
    const sent = await replies(
      { type: "run", src: "data:,", files: FILES, cutter: CUTTER },
      async () => disc(false),
      async () => {
        released.push("triposr loads");
        return ballTriposr(0.3, released);
      },
      discCutter(0.3, released, given),
    );
    assert.equal(sent.at(-1)?.reply.type, "done");
    assert.deepEqual(given, [CUTTER]);
    assert.deepEqual(sent[0]?.reply, {
      type: "stage",
      stage: "cutting",
      gpu: true,
    });
    assert.deepEqual(released, [
      "cutter released",
      "triposr loads",
      "released",
    ]);
  });

  it("says that ISNet found no subject in a photo, and ends it", async () => {
    const released: string[] = [];
    const sent = await replies(
      { type: "run", src: "data:,", files: FILES, cutter: CUTTER },
      async () => disc(false),
      async () => assert.fail("nothing to run"),
      discCutter(0, released),
    );
    assert.deepEqual(sent.at(-1)?.reply, { type: "failed", why: NOTHING_CUT });
    assert.deepEqual(released, ["cutter released"]);
  });

  it("makes the model with each stage, moves it to the page, and ends TripoSR", async () => {
    const released: string[] = [];
    const sent = await replies(
      { type: "run", src: "data:,", files: FILES, cutter: null },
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
      { type: "run", src: "data:,", files: FILES, cutter: null },
      async () => disc(false),
      async () => assert.fail("nothing to run"),
    );
    assert.deepEqual(photo, [
      { reply: { type: "failed", why: NO_SUBJECT }, transfer: 0 },
    ]);
    const empty = await replies(
      { type: "run", src: "data:,", files: FILES, cutter: null },
      async () => disc(),
      async () => ballTriposr(-1, released),
    );
    assert.deepEqual(empty.at(-1)?.reply, {
      type: "failed",
      why: NOTHING_SEEN,
    });
    assert.deepEqual(released, ["released"]);
    const broken = await replies(
      { type: "run", src: "data:,", files: FILES, cutter: null },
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

describe("the file of ISNet for the worker", () => {
  it("is the address that the main process sent, or why none came", () => {
    assert.deepEqual(cutterFileOf({ model: CUTTER, more: 1 }), {
      model: CUTTER,
    });
    assert.deepEqual(cutterFileOf({ why: "offline" }), { why: "offline" });
    assert.deepEqual(cutterFileOf(null), {
      why: "the main process gave no file of ISNet",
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
            ? [{ type: "checked", background: "clear" }]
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
      cutter: async () => assert.fail("a clear picture needs no ISNet"),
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

  it("gets ISNet for a picture whose background isn't clear, and clears a plain one where it doesn't come", async () => {
    const ended: string[] = [];
    const cutters: (string | null)[] = [];
    const made = (
      background: "plain" | "busy",
      cutter: { model: string } | { why: string },
    ) =>
      makeImage3d("data:,", {
        worker: () =>
          fakeWorker((message) => {
            if (message.type === "check") {
              return [{ type: "checked", background }];
            }
            cutters.push((message as { cutter: string | null }).cutter);
            return [{ type: "failed", why: "made" }];
          }, ended),
        cutter: async () => cutter,
        files: async () => FILES,
        progress: () => {},
      });
    assert.equal(await made("busy", { model: CUTTER }), "made");
    assert.equal(await made("plain", { model: CUTTER }), "made");
    assert.equal(await made("plain", { why: "offline" }), "made");
    assert.deepEqual(cutters, [CUTTER, CUTTER, null]);
    assert.equal(ended.length, 3);
  });

  it("says why not, and downloads no TripoSR for a photo without ISNet", async () => {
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
      cutter: async () => ({ why: "ISNet didn't download (offline)" }),
      files,
      progress: () => {},
    });
    assert.equal(
      await makeImage3d(
        "data:,",
        page(() => [{ type: "checked", background: "busy" }]),
      ),
      `${NEEDS_CUTTING}: ISNet didn't download (offline)`,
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
          () => [{ type: "checked", background: "clear" }],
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
            ? [{ type: "checked", background: "clear" }]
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
            ? [{ type: "checked", background: "clear" }]
            : [{ type: "checked", background: "clear" }],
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
          asked.type === "check"
            ? [{ type: "checked", background: "clear" }]
            : [],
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
        cutter: async () => ({ model: CUTTER }),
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

describe("ISNet's mask of a picture alone", () => {
  it("is what the worker's ISNet gives, after its stage, and ends ISNet", async () => {
    const released: string[] = [];
    const given: string[] = [];
    const sent = await replies(
      { type: "mask", src: "data:,", cutter: CUTTER },
      async () => disc(false),
      async () => assert.fail("no TripoSR for a mask"),
      discCutter(0.3, released, given),
    );
    assert.deepEqual(given, [CUTTER]);
    assert.deepEqual(sent[0]?.reply, {
      type: "stage",
      stage: "cutting",
      gpu: true,
    });
    const masked = sent[1]?.reply;
    assert.ok(masked?.type === "masked");
    assert.equal(masked.mask.length, CUTOUT_SIZE * CUTOUT_SIZE);
    assert.equal(
      masked.mask[(CUTOUT_SIZE / 2) * CUTOUT_SIZE + CUTOUT_SIZE / 2],
      1,
    );
    assert.deepEqual(released, ["cutter released"]);
  });

  it("comes to the page from a worker of its own, which ends with it", async () => {
    const ended: string[] = [];
    const cutting: boolean[] = [];
    const mask = Float32Array.of(0.5);
    const page = (replies: Image3dReply[]): MaskPage => ({
      worker: () => fakeWorker(() => replies, ended),
      cutter: async () => ({ model: CUTTER }),
      cutting: (gpu) => cutting.push(gpu),
    });
    assert.equal(
      await maskOf(
        "data:,",
        page([
          { type: "stage", stage: "cutting", gpu: false },
          { type: "masked", mask },
        ]),
      ),
      mask,
    );
    assert.deepEqual(cutting, [false]);
    // Why not: ISNet didn't come, it failed, it answered otherwise, or its worker stopped.
    assert.equal(
      await maskOf("data:,", {
        ...page([]),
        cutter: async () => ({ why: "offline" }),
      }),
      `${NO_CUTTER}: offline`,
    );
    assert.equal(
      await maskOf("data:,", page([{ type: "failed", why: "too large" }])),
      "too large",
    );
    assert.equal(
      await maskOf("data:,", page([{ type: "checked", background: "busy" }])),
      "ISNet gave no mask",
    );
    const stopped = (message?: string): MaskPage => ({
      ...page([]),
      worker: () => {
        const worker = fakeWorker(() => [], ended);
        worker.postMessage = () =>
          queueMicrotask(() =>
            worker.onerror?.(message === undefined ? {} : { message }),
          );
        return worker;
      },
    });
    assert.equal(
      await maskOf("data:,", stopped("out of memory")),
      "the worker of ISNet stopped: out of memory",
    );
    assert.equal(
      await maskOf("data:,", stopped()),
      "the worker of ISNet stopped: it said not why",
    );
    // Each worker ended; none started where ISNet didn't come.
    assert.equal(ended.length, 5);
  });
});

describe("a picture drawn as lines by the worker", () => {
  /** The address of the model's file, as the main process serves it. */
  const MODEL = "app://bundle/models/lines/contour_fp32.onnx";

  it("is what the model draws, of the picture's size, after its stage, and ends the model", async () => {
    const released: string[] = [];
    const given: { file: string; width: number; height: number }[] = [];
    const liner =
      (fail: boolean) =>
      async (file: string): Promise<RunningLiner> => ({
        gpu: false,
        draw: async (input, width, height) => {
          given.push({ file, width, height });
          assert.equal(input.length, 3 * width * height);
          if (fail) {
            throw new Error("the GPU went away");
          }
          // Paper where the picture is light, a line where it is dark.
          return Float32Array.from({ length: width * height }, (_, at) =>
            (input[at] as number) > 0.9 ? 1 : 0,
          );
        },
        release: async () => {
          released.push("liner released");
        },
      });
    const sent = await replies(
      { type: "lines", src: "data:,", model: MODEL },
      async () => disc("white"),
      async () => assert.fail("no TripoSR for lines"),
      undefined,
      liner(false),
    );
    assert.deepEqual(given, [{ file: MODEL, width: 24, height: 24 }]);
    assert.deepEqual(sent[0], {
      reply: { type: "drawing", gpu: false },
      transfer: 0,
    });
    const drawn = sent[1];
    assert.ok(drawn?.reply.type === "drawn");
    assert.equal(drawn.transfer, 1);
    const { width, height, rgba } = drawn.reply.pixels;
    assert.deepEqual([width, height], [24, 24]);
    // The disc dark in the middle, the paper white at the corner, every pixel opaque.
    assert.deepEqual([...rgba.slice(0, 4)], [255, 255, 255, 255]);
    const middle = (12 * 24 + 12) * 4;
    assert.deepEqual([...rgba.slice(middle, middle + 4)], [0, 0, 0, 255]);
    assert.deepEqual(released, ["liner released"]);
    // Where the model fails, it says why, and ends.
    const failed = await replies(
      { type: "lines", src: "data:,", model: MODEL },
      async () => disc("white"),
      async () => assert.fail("no TripoSR for lines"),
      undefined,
      liner(true),
    );
    assert.deepEqual(failed.at(-1)?.reply, {
      type: "failed",
      why: "the GPU went away",
    });
    assert.deepEqual(released, ["liner released", "liner released"]);
  });

  it("comes to the page from a worker of its own, which ends with it", async () => {
    const ended: string[] = [];
    const drawing: boolean[] = [];
    const pixels = disc("white");
    const page = (answers: Image3dReply[]): LinesPage => ({
      worker: () => fakeWorker(() => answers, ended),
      model: async () => ({ model: MODEL }),
      drawing: (gpu) => drawing.push(gpu),
    });
    assert.equal(
      await lineDrawingOf(
        "data:,",
        page([
          { type: "drawing", gpu: true },
          { type: "drawn", pixels },
        ]),
      ),
      pixels,
    );
    assert.deepEqual(drawing, [true]);
    // Why not: the model didn't come, it failed, it answered otherwise, or its worker stopped.
    assert.equal(
      await lineDrawingOf("data:,", {
        ...page([]),
        model: async () => ({ why: "offline" }),
      }),
      `${NO_LINER}: offline`,
    );
    assert.equal(
      await lineDrawingOf(
        "data:,",
        page([{ type: "failed", why: "too large" }]),
      ),
      "too large",
    );
    assert.equal(
      await lineDrawingOf(
        "data:,",
        page([{ type: "checked", background: "busy" }]),
      ),
      "the model of line drawings gave no lines",
    );
    const stopped = (message?: string): LinesPage => ({
      ...page([]),
      worker: () => {
        const worker = fakeWorker(() => [], ended);
        worker.postMessage = () =>
          queueMicrotask(() =>
            worker.onerror?.(message === undefined ? {} : { message }),
          );
        return worker;
      },
    });
    assert.equal(
      await lineDrawingOf("data:,", stopped("out of memory")),
      "the worker of the model of line drawings stopped: out of memory",
    );
    assert.equal(
      await lineDrawingOf("data:,", stopped()),
      "the worker of the model of line drawings stopped: it said not why",
    );
    assert.equal(ended.length, 5);
  });

  it("takes the model's file as the main process sent it, or says why not", () => {
    assert.deepEqual(linesFileOf({ model: MODEL }), { model: MODEL });
    assert.deepEqual(linesFileOf({ why: "offline" }), { why: "offline" });
    assert.deepEqual(linesFileOf(null), {
      why: "the main process gave no file of the model of line drawings",
    });
  });

  it("puts the picture made of the lines in place, with the bar's look of how it ended", async () => {
    const looks: DepthLook[] = [];
    const pixels = disc("white");
    const work = (
      lines: Pixels | string,
      made: string | null,
    ): LinesWork<string> => ({
      lines: async () => lines,
      made: async (given) => {
        assert.equal(given, pixels);
        return made;
      },
      shown: (look) => looks.push(look),
    });
    assert.deepEqual(await drawnBy(work(pixels, "drawn")), { made: "drawn" });
    assert.deepEqual(await drawnBy(work("offline", null)), {
      why: "offline",
    });
    assert.deepEqual(await drawnBy(work(pixels, null)), { why: NOT_PLACED });
    assert.deepEqual(looks, [
      { kind: "lines-done" },
      { kind: "lines-failed", why: "offline" },
      { kind: "lines-failed", why: NOT_PLACED },
    ]);
  });
});

describe("the object at a point cut out by SAM in the worker", () => {
  const SAM_FILES = {
    encoder: "app://bundle/models/sam/vision_encoder.onnx",
    decoder: "app://bundle/models/sam/prompt_encoder_mask_decoder.onnx",
  };
  /** SAM that finds a disc of a radius at the point, and the same at half and a quarter of it. */
  const discSam =
    (released: string[], seen: [number, number][], radius = 64) =>
    async (files: SamFiles): Promise<RunningSam> => {
      assert.deepEqual(files, SAM_FILES);
      return {
        gpu: true,
        segment: async (input, point) => {
          assert.equal(input.length, 3 * 1024 * 1024);
          seen.push(point);
          const plane = 256 * 256;
          return Float32Array.from({ length: 3 * plane }, (_, at) => {
            const mask = Math.floor(at / plane);
            const pixel = at % plane;
            const inside =
              Math.hypot((pixel % 256) - 128, Math.floor(pixel / 256) - 128) <
              radius / 2 ** ([1, 0, 2][mask] as number);
            return inside ? 8 : -8;
          });
        },
        release: async () => {
          released.push("sam released");
        },
      };
    };

  it("gives the mask of the part asked, after its stage, and ends SAM", async () => {
    const released: string[] = [];
    const seen: [number, number][] = [];
    const sent = await replies(
      {
        type: "segment",
        src: "data:,",
        files: SAM_FILES,
        point: [0.5, 0.25],
        part: "whole",
      },
      async () => disc(false),
      async () => assert.fail("no TripoSR for an object"),
      undefined,
      undefined,
      discSam(released, seen),
    );
    assert.deepEqual(seen, [[512, 256]]);
    assert.deepEqual(sent[0]?.reply, {
      type: "stage",
      stage: "cutting",
      gpu: true,
    });
    const masked = sent[1]?.reply;
    assert.ok(masked?.type === "masked");
    assert.equal(masked.mask.length, CUTOUT_SIZE * CUTOUT_SIZE);
    assert.ok((masked.mask[512 * 1024 + 512] as number) > 0.99);
    assert.ok((masked.mask[0] as number) < 0.01);
    assert.deepEqual(released, ["sam released"]);
    // Nothing at the point: why, and SAM ends all the same.
    const empty = await replies(
      {
        type: "segment",
        src: "data:,",
        files: SAM_FILES,
        point: [0.5, 0.5],
        part: "detail",
      },
      async () => disc(false),
      async () => assert.fail("no TripoSR for an object"),
      undefined,
      undefined,
      discSam(released, seen, 0),
    );
    assert.deepEqual(empty.at(-1)?.reply, {
      type: "failed",
      why: NOTHING_AT_POINT,
    });
    assert.deepEqual(released, ["sam released", "sam released"]);
  });

  it("comes to the page from a worker of its own, which ends with it", async () => {
    const ended: string[] = [];
    const cutting: boolean[] = [];
    const mask = Float32Array.of(0.5);
    const asked: Image3dMessage[] = [];
    const page = (answers: Image3dReply[]): SegmentPage => ({
      worker: () =>
        fakeWorker((message) => {
          asked.push(message);
          return answers;
        }, ended),
      files: async () => SAM_FILES,
      cutting: (gpu) => cutting.push(gpu),
    });
    assert.equal(
      await segmentOf(
        "data:,",
        [0.2, 0.3],
        "part",
        page([
          { type: "stage", stage: "cutting", gpu: false },
          { type: "masked", mask },
        ]),
      ),
      mask,
    );
    assert.deepEqual(asked, [
      {
        type: "segment",
        src: "data:,",
        files: SAM_FILES,
        point: [0.2, 0.3],
        part: "part",
      },
    ]);
    assert.deepEqual(cutting, [false]);
    assert.equal(
      await segmentOf("data:,", [0, 0], "whole", {
        ...page([]),
        files: async () => ({ why: "offline" }),
      }),
      `${NO_SAM}: offline`,
    );
    assert.equal(
      await segmentOf(
        "data:,",
        [0, 0],
        "whole",
        page([{ type: "drawing", gpu: true }]),
      ),
      "SAM gave no mask",
    );
    const stopped: SegmentPage = {
      ...page([]),
      worker: () => {
        const worker = fakeWorker(() => [], ended);
        worker.postMessage = () =>
          queueMicrotask(() => worker.onerror?.({ message: "out of memory" }));
        return worker;
      },
    };
    assert.equal(
      await segmentOf("data:,", [0, 0], "whole", stopped),
      "the worker of SAM stopped: out of memory",
    );
    assert.equal(ended.length, 3);
  });

  it("takes SAM's files as the main process sent them, or says why not", () => {
    assert.deepEqual(samFilesOf(SAM_FILES), SAM_FILES);
    assert.deepEqual(samFilesOf({ encoder: "a" }), {
      why: "the main process gave no files of SAM",
    });
    assert.deepEqual(samFilesOf({ why: "offline" }), { why: "offline" });
    assert.deepEqual(samFilesOf(undefined), {
      why: "the main process gave no files of SAM",
    });
  });
});

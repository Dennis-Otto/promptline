import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { depthMade } from "../src/renderer/canvas/engrave.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import {
  answerDepth,
  DEPTH_IDLE,
  type DepthMessage,
  type DepthReply,
  type DepthWorker,
  depthEstimator,
} from "../src/renderer/depth.ts";
import { depthLookText, depthSaid } from "../src/renderer/depth-bar.ts";
import {
  type Inspection,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import { contextMenu } from "../src/renderer/menu.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  DEPTH_LONGEST,
  DEPTH_MEAN,
  DEPTH_RASTER,
  DEPTH_STD,
  depthEdit,
  depthGreys,
  depthInputSize,
  depthRasterOf,
  depthTarget,
  depthTensor,
  type MadeDepth,
  remadeDepthEdit,
} from "../src/shared/document/depth.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  depthOfProblem,
  type Picture,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";

/** The header of a PNG of a size, enough for its size to be read. */
function pngOf(width: number, height: number): string {
  const bytes = new Uint8Array(33);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}

/** A picture of 20 × 10 mm with 40 × 20 pixels, as the samples here have it. */
function photo(id = "photo", extra: Partial<Picture> = {}): Picture {
  return {
    id,
    kind: "image",
    name: "Muster",
    transform: [1, 0, 0, 1, 30, 40],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 20,
    height: 10,
    src: pngOf(40, 20),
    ...extra,
  };
}

/** A document with a picture on its layer, of a process, and a rectangle beside it. */
function withPhoto(
  process: "none" | "engrave-raster" = "none",
  extra: Partial<Picture> = {},
): Document {
  const document = createDocument({ width: 100, height: 100 });
  return applyAll(
    {
      ...document,
      layers: document.layers.map((layer) => ({ ...layer, process })),
    },
    [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: photo("photo", extra),
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: {
          id: "box",
          kind: "rect",
          name: "Probe",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 5,
          height: 5,
          cornerRadius: 0,
        },
      },
    ],
  ).document;
}

const MADE: MadeDepth = {
  src: "data:image/png;base64,bWFw",
  engraved: "data:image/png;base64,Z3JleQ==",
  method: "local",
  invert: false,
};

describe("the numbers of a depth map", () => {
  it("sizes a picture as the model takes it: one side 518, multiples of 14, at most 1036", () => {
    assert.deepEqual(depthInputSize({ width: 1600, height: 1200 }), {
      width: 686,
      height: 518,
    });
    assert.deepEqual(depthInputSize({ width: 100, height: 50 }), {
      width: 518,
      height: 266,
    });
    // A panorama no longer than twice the side, and a thread of pixels at least a patch.
    assert.deepEqual(depthInputSize({ width: 4000, height: 500 }), {
      width: DEPTH_LONGEST,
      height: 126,
    });
    assert.deepEqual(depthInputSize({ width: 10_000, height: 10 }), {
      width: 518,
      height: 14,
    });
  });

  it("gives the model red, green and blue one after the other, as ImageNet has them", () => {
    const tensor = depthTensor(
      new Uint8Array([255, 0, 51, 255, 0, 255, 0, 0]),
      2,
      1,
    );
    const expect = (value: number, channel: number) =>
      (value / 255 - (DEPTH_MEAN[channel] as number)) /
      (DEPTH_STD[channel] as number);
    assert.equal(tensor.length, 6);
    assert.ok(Math.abs((tensor[0] as number) - expect(255, 0)) < 1e-6);
    assert.ok(Math.abs((tensor[1] as number) - expect(0, 0)) < 1e-6);
    assert.ok(Math.abs((tensor[2] as number) - expect(0, 1)) < 1e-6);
    assert.ok(Math.abs((tensor[3] as number) - expect(255, 1)) < 1e-6);
    assert.ok(Math.abs((tensor[4] as number) - expect(51, 2)) < 1e-6);
  });

  it("stretches the depth between its percentiles, near white, and turns it round where asked", () => {
    const ramp = Float32Array.from({ length: 101 }, (_, at) => at);
    // Two outliers that the percentiles leave out.
    ramp[0] = -1000;
    ramp[100] = 1000;
    const grey = depthGreys(ramp, 101, 1);
    assert.equal(grey[0], 0);
    assert.equal(grey[100 * 4], 255);
    assert.equal(grey[50 * 4], 128);
    assert.deepEqual([...grey.slice(50 * 4, 50 * 4 + 4)], [128, 128, 128, 255]);
    const inverted = depthGreys(ramp, 101, 1, true);
    assert.equal(inverted[0], 255);
    assert.equal(inverted[100 * 4], 0);
    // A flat map, a map of nothing that counts and a value that isn't one are mid grey.
    assert.deepEqual(
      [...depthGreys(new Float32Array([3, 3]), 2, 1)],
      [128, 128, 128, 255, 128, 128, 128, 255],
    );
    assert.equal(depthGreys(new Float32Array([Number.NaN]), 1, 1)[0], 128);
    const holed = depthGreys(new Float32Array([0, Number.NaN, 10]), 3, 1);
    assert.deepEqual([holed[0], holed[4], holed[8]], [0, 128, 255]);
  });

  it("keeps what a depth map was made from, and refuses it where it is wrong", () => {
    assert.equal(
      depthOfProblem({ from: "photo", method: "local" }, "map"),
      null,
    );
    assert.equal(
      depthOfProblem(
        { from: "photo", method: "picture-model", invert: true },
        "map",
      ),
      null,
    );
    for (const wrong of [
      null,
      { from: 3, method: "local" },
      { from: "map", method: "local" },
      { from: "photo", method: "guess" },
      { from: "photo", method: "local", invert: "yes" },
    ]) {
      assert.match(depthOfProblem(wrong, "map") ?? "", /names another picture/);
    }
    assert.throws(
      () =>
        apply(createDocument(), {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: photo("map", { depth: { from: "map", method: "local" } }),
        }),
      (error: unknown) =>
        error instanceof DocumentError &&
        /What the depth map .* was made from is wrong/.test(error.message),
    );
  });
});

describe("the step of a depth map", () => {
  it("puts the depth map right above its picture, as large, engraved in grey and selected", () => {
    const document = withPhoto();
    const made = depthEdit(document, "photo", MADE, "Tiefenkarte von Muster");
    assert.ok(made);
    assert.equal(made.label, "Make a depth map of Muster");
    assert.equal(made.id, "image-1");
    const after = applyAll(document, made.operations).document;
    assert.deepEqual(after.layers[0]?.objects, ["photo", "image-1", "box"]);
    const map = after.objects["image-1"] as Picture;
    assert.deepEqual(
      {
        name: map.name,
        transform: map.transform,
        width: map.width,
        height: map.height,
        process: map.process,
        src: map.src,
        original: map.original,
        raster: map.raster,
        depth: map.depth,
      },
      {
        name: "Tiefenkarte von Muster",
        transform: [1, 0, 0, 1, 30, 40],
        width: 20,
        height: 10,
        process: "engrave-raster",
        src: MADE.engraved,
        original: MADE.src,
        raster: DEPTH_RASTER,
        depth: { from: "photo", method: "local" },
      },
    );
    // The picture that the layer engraved stays, but only its depth map is engraved.
    assert.equal((after.objects.photo as Picture).process, null);
    const raster = withPhoto("engrave-raster");
    const onRaster = depthEdit(raster, "photo", MADE, "Map") as never as {
      operations: never[];
    };
    const engraved = applyAll(raster, onRaster.operations).document;
    assert.equal((engraved.objects["image-1"] as Picture).process, null);
    assert.equal((engraved.objects.photo as Picture).process, "none");
  });

  it("names a second depth map apart, keeps the group, and makes one that couldn't be engraved", () => {
    const document = applyAll(createDocument(), [
      { type: "add-group", group: { id: "g", name: "Gruppe" } },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: photo("photo", { process: "engrave-raster", group: "g" }),
      },
    ]).document;
    const first = depthEdit(
      document,
      "photo",
      { ...MADE, invert: true },
      "Map",
    );
    assert.ok(first);
    const once = applyAll(document, first.operations).document;
    const map = once.objects["image-1"] as Picture;
    assert.equal(map.group, "g");
    assert.deepEqual(map.depth, {
      from: "photo",
      method: "local",
      invert: true,
    });
    assert.equal((once.objects.photo as Picture).process, "none");
    const second = depthEdit(
      once,
      "photo",
      { ...MADE, engraved: null, method: "picture-model" },
      "Map",
    );
    assert.ok(second);
    const twice = applyAll(once, second.operations).document;
    const other = twice.objects["image-2"] as Picture;
    assert.equal(other.name, "Map 2");
    assert.equal(other.src, MADE.src);
    assert.equal(other.original, undefined);
    assert.equal(other.raster, undefined);
    // Only one step on the picture; a rectangle or a picture gone has none.
    assert.equal(second.operations.length, 1);
    assert.equal(depthEdit(once, "box", MADE, "Map"), null);
    assert.equal(depthEdit(once, "gone", MADE, "Map"), null);
  });

  it("makes a depth map again in its place, the other way, as it was engraved", () => {
    const document = withPhoto();
    const made = depthEdit(document, "photo", MADE, "Map");
    assert.ok(made);
    const once = applyAll(document, [
      ...made.operations,
      {
        type: "update-object",
        id: "image-1",
        patch: { raster: { mode: "grey", contrast: 20 } },
      },
    ]).document;
    const drawn = remadeDepthEdit(once, "image-1", {
      ...MADE,
      method: "picture-model",
      invert: true,
    });
    assert.ok(drawn);
    assert.equal(drawn.label, "Remake Map with the picture model");
    const again = applyAll(once, drawn.operations).document.objects[
      "image-1"
    ] as Picture;
    assert.deepEqual(again.raster, { mode: "grey", contrast: 20 });
    assert.deepEqual(again.depth, {
      from: "photo",
      method: "picture-model",
      invert: true,
    });
    const plain = remadeDepthEdit(once, "image-1", { ...MADE, engraved: null });
    assert.ok(plain);
    assert.equal(plain.label, "Remake Map here on the computer");
    const bare = applyAll(once, plain.operations).document.objects[
      "image-1"
    ] as Picture;
    assert.equal(bare.src, MADE.src);
    assert.equal(bare.original, undefined);
    assert.equal(bare.raster, undefined);
    // Engraved in grey where it wasn't, as the raster of the depth map else.
    const unset = applyAll(once, [
      { type: "update-object", id: "image-1", patch: { raster: undefined } },
    ]).document;
    const greyed = remadeDepthEdit(unset, "image-1", MADE);
    assert.deepEqual(
      (
        applyAll(unset, greyed?.operations ?? []).document.objects[
          "image-1"
        ] as Picture
      ).raster,
      DEPTH_RASTER,
    );
    assert.deepEqual(depthRasterOf(once, "image-1"), {
      mode: "grey",
      contrast: 20,
    });
    assert.deepEqual(depthRasterOf(unset, "image-1"), DEPTH_RASTER);
    assert.deepEqual(depthRasterOf(once), DEPTH_RASTER);
    assert.deepEqual(depthRasterOf(once, "box"), DEPTH_RASTER);
    assert.equal(remadeDepthEdit(once, "photo", MADE), null);
    assert.equal(remadeDepthEdit(once, "box", MADE), null);
  });

  it("aims at the picture, or at the picture of a depth map, which it takes the place of", () => {
    const document = withPhoto();
    const made = depthEdit(document, "photo", { ...MADE, invert: true }, "Map");
    assert.ok(made);
    const once = applyAll(document, made.operations).document;
    assert.deepEqual(depthTarget(once, "photo"), {
      from: "photo",
      replace: null,
      invert: false,
    });
    assert.deepEqual(depthTarget(once, "image-1"), {
      from: "photo",
      replace: "image-1",
      invert: true,
    });
    assert.deepEqual(depthTarget(once, "box"), {
      why: "Probe is no picture; only a picture has a depth map.",
    });
    assert.deepEqual(depthTarget(once, "gone"), {
      why: "gone is no picture; only a picture has a depth map.",
    });
    const orphan = applyAll(once, [
      { type: "remove-object", id: "photo" },
    ]).document;
    assert.match(
      (depthTarget(orphan, "image-1") as { why: string }).why,
      /The picture that Map was made from is gone/,
    );
  });
});

describe("the depth map in the window", () => {
  /** A fake of CanvasKit whose pictures are 4 × 2 pixels and whose surfaces read a ramp of greys. */
  function depthKit(
    fail:
      | "decode"
      | "surface"
      | "read"
      | "make"
      | "map-surface"
      | "encode"
      | "engrave"
      | null = null,
  ) {
    const calls: string[] = [];
    let surfaces = 0;
    let images = 0;
    let decoded = 0;
    const kit = {
      Paint: class {
        setAntiAlias() {}
        delete() {}
      },
      parseColorString: (color: string) => color,
      Color4f: () => [0, 0, 0, 0],
      XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
      ColorType: { RGBA_8888: "rgba" },
      AlphaType: { Unpremul: "unpremul" },
      ColorSpace: { SRGB: "srgb" },
      MakeImageFromEncoded: () => {
        decoded += 1;
        return fail === "decode" && decoded === 1
          ? null
          : { width: () => 4, height: () => 2, delete: () => {} };
      },
      MakeSurface: (width: number, height: number) => {
        surfaces += 1;
        calls.push(`surface ${width}x${height}`);
        if (fail === "surface" || (fail === "map-surface" && surfaces === 2)) {
          return null;
        }
        return {
          getCanvas: () => ({
            clear: () => {},
            drawImageRect: (_image: unknown, from: number[], to: number[]) =>
              calls.push(`draw ${from} ${to}`),
          }),
          makeImageSnapshot: () => ({
            readPixels: () => {
              if (fail === "read") {
                return null;
              }
              const rgba = new Uint8Array(width * height * 4);
              for (let at = 0; at < width * height; at += 1) {
                const grey = Math.round(
                  (255 * (at % width)) / Math.max(1, width - 1),
                );
                rgba.set([grey, grey, grey, 255], at * 4);
              }
              return rgba;
            },
            encodeToBytes: () =>
              fail === "encode" ? null : new Uint8Array([1, 2, 3]),
            delete: () => {},
          }),
          delete: () => {},
        };
      },
      MakeImage: (_info: unknown, bytes: Uint8Array) => {
        images += 1;
        calls.push(`image ${bytes.length}`);
        if (
          (fail === "make" && images === 1) ||
          (fail === "engrave" && images === 2)
        ) {
          return null;
        }
        return {
          encodeToBytes: () => new Uint8Array([4, 5, 6]),
          delete: () => {},
        };
      },
    } as unknown as Kit;
    return { kit, calls };
  }
  const dithered: string[] = [];
  const dither = async (
    pixels: Uint8Array,
    _w: number,
    _h: number,
    raster: { mode: string },
  ) => {
    dithered.push(raster.mode);
    return pixels;
  };

  it("estimates the picture at the model's size and makes the map as large as the picture", async () => {
    const fake = depthKit();
    const asked: unknown[] = [];
    const made = await depthMade(
      dither,
      fake.kit,
      photo(),
      { method: "local", invert: true },
      async (rgba, width, height, invert) => {
        asked.push([rgba.length, width, height, invert]);
        return { rgba: new Uint8Array(4 * 4), width: 2, height: 2 };
      },
      DEPTH_RASTER,
    );
    assert.deepEqual(made, {
      src: "data:image/png;base64,AQID",
      engraved: "data:image/png;base64,BAUG",
      method: "local",
      invert: true,
    });
    // 40 × 20 pixels become 518 × 266 for the model, then the map 40 × 20 again.
    assert.deepEqual(asked, [[518 * 266 * 4, 518, 266, true]]);
    assert.deepEqual(fake.calls.slice(0, 5), [
      "surface 518x266",
      "draw 0,0,4,2 0,0,518,266",
      "image 16",
      "surface 40x20",
      "draw 0,0,2,2 0,0,40,20",
    ]);
    assert.equal(dithered.at(-1), "grey");
  });

  it("makes the map from what the picture model drew, as large as the picture", async () => {
    const fake = depthKit();
    let estimated = false;
    const made = await depthMade(
      dither,
      fake.kit,
      photo("photo", {
        original: pngOf(4000, 2000),
        raster: { mode: "atkinson" },
      }),
      { method: "picture-model", invert: false, drawn: pngOf(1024, 512) },
      async () => {
        estimated = true;
        return null;
      },
      { mode: "grey", contrast: 10 },
      5,
    );
    assert.equal(estimated, false);
    assert.equal(made?.method, "picture-model");
    // The drawn map at most 1036 pixels long; the map at the picture's own 4000 × 2000.
    assert.equal(fake.calls[0], "surface 1036x518");
    assert.ok(fake.calls.includes("surface 4000x2000"));
    const huge = depthKit();
    await depthMade(
      dither,
      huge.kit,
      photo("photo", { src: pngOf(10_000, 5000) }),
      { method: "picture-model", invert: true, drawn: pngOf(10, 5) },
      async () => null,
      DEPTH_RASTER,
    );
    // No more pixels than a raster may have.
    assert.ok(huge.calls.includes("surface 7071x3536"));
  });

  it("makes none where the picture, the model or CanvasKit gives nothing", async () => {
    const estimate = async () => ({
      rgba: new Uint8Array(16),
      width: 2,
      height: 2,
    });
    const local = { method: "local", invert: false } as const;
    assert.equal(
      await depthMade(
        dither,
        depthKit().kit,
        photo("photo", { src: "data:image/png;base64,AAAA" }),
        local,
        estimate,
        DEPTH_RASTER,
      ),
      null,
    );
    for (const fail of [
      "decode",
      "surface",
      "read",
      "make",
      "map-surface",
      "encode",
    ] as const) {
      assert.equal(
        await depthMade(
          dither,
          depthKit(fail).kit,
          photo(),
          local,
          estimate,
          DEPTH_RASTER,
        ),
        null,
        fail,
      );
    }
    assert.equal(
      await depthMade(
        dither,
        depthKit().kit,
        photo(),
        local,
        async () => null,
        DEPTH_RASTER,
      ),
      null,
    );
    assert.equal(
      await depthMade(
        dither,
        depthKit("decode").kit,
        photo(),
        { method: "picture-model", invert: false, drawn: pngOf(4, 2) },
        estimate,
        DEPTH_RASTER,
      ),
      null,
    );
    // A map that couldn't be engraved is still a map.
    const plain = await depthMade(
      dither,
      depthKit("engrave").kit,
      photo(),
      local,
      estimate,
      DEPTH_RASTER,
    );
    assert.deepEqual(plain, {
      src: "data:image/png;base64,AQID",
      engraved: null,
      method: "local",
      invert: false,
    });
  });
});

describe("the worker of depth maps", () => {
  /** A worker that keeps what it was posted, ended once terminated. */
  function fakeWorker() {
    const worker = {
      posted: [] as { message: DepthMessage; transfer?: Transferable[] }[],
      ended: 0,
      onmessage: null as DepthWorker["onmessage"],
      onerror: null as DepthWorker["onerror"],
      postMessage(message: DepthMessage, transfer?: Transferable[]) {
        worker.posted.push({ message, ...(transfer ? { transfer } : {}) });
      },
      terminate() {
        worker.ended += 1;
      },
      answer(data: DepthReply) {
        worker.onmessage?.({ data });
      },
    };
    return worker;
  }
  const tick = () => new Promise((resolve) => setImmediate(resolve));

  it("answers with the map in grey, or with why the model failed", async () => {
    const job = {
      type: "estimate",
      id: 4,
      rgba: new Uint8Array([255, 255, 255, 255, 0, 0, 0, 255]),
      width: 2,
      height: 1,
      invert: false,
    } as const;
    const tensors: number[] = [];
    const reply = await answerDepth(job, async (tensor, width, height) => {
      tensors.push(tensor.length, width, height);
      return { values: new Float32Array([1, 0]), width: 2, height: 1 };
    });
    assert.deepEqual(tensors, [6, 2, 1]);
    assert.deepEqual(reply, {
      id: 4,
      rgba: new Uint8Array([255, 255, 255, 255, 0, 0, 0, 255]),
      width: 2,
      height: 1,
    });
    assert.deepEqual(
      await answerDepth(job, async () => {
        throw new Error("out of memory");
      }),
      { id: 4, error: "out of memory" },
    );
    assert.deepEqual(await answerDepth(job, () => Promise.reject("broken")), {
      id: 4,
      error: "broken",
    });
  });

  it("starts the worker with the model at the first map, and ends it a while after the last", async () => {
    const workers: ReturnType<typeof fakeWorker>[] = [];
    const timers: { run: () => void; ms: number }[] = [];
    const forgotten: unknown[] = [];
    const failures: string[] = [];
    let bytes: Uint8Array | null = new Uint8Array([7]);
    const estimate = depthEstimator(
      () => {
        const worker = fakeWorker();
        workers.push(worker);
        return worker;
      },
      async () => bytes,
      (why) => failures.push(why),
      50,
      (run, ms) => {
        timers.push({ run, ms });
        return timers.length;
      },
      (timer) => forgotten.push(timer),
    );
    const pixels = new Uint8Array(8);
    const first = estimate(pixels, 2, 1, true);
    await tick();
    const [worker] = workers;
    assert.ok(worker);
    assert.deepEqual(worker.posted[0], { message: { type: "model", bytes } });
    assert.deepEqual(worker.posted[1], {
      message: {
        type: "estimate",
        id: 1,
        rgba: pixels,
        width: 2,
        height: 1,
        invert: true,
      },
      transfer: [pixels.buffer],
    });
    const map = new Uint8Array(8);
    worker.answer({ id: 1, rgba: map, width: 2, height: 1 });
    assert.deepEqual(await first, { rgba: map, width: 2, height: 1 });
    assert.deepEqual(
      timers.map((each) => each.ms),
      [50],
    );
    // A second map keeps the worker.
    const second = estimate(new Uint8Array(8), 2, 1, false);
    await tick();
    assert.deepEqual(forgotten, [1]);
    assert.equal(workers.length, 1);
    worker.answer({ id: 2, rgba: map, width: 2, height: 1 });
    await second;
    // An answer to nothing that waits changes nothing but the time to rest.
    worker.answer({ id: 9, error: "late" });
    assert.deepEqual(forgotten, [1, 2]);
    timers.at(-1)?.run();
    assert.equal(worker.ended, 1);
    // The next map starts a new worker, which may fail as a whole.
    const third = estimate(new Uint8Array(8), 2, 1, false);
    await tick();
    assert.equal(workers.length, 2);
    workers[1]?.onerror?.(new Error("crashed"));
    assert.equal(await third, null);
    assert.equal(workers[1]?.ended, 1);
    assert.equal(failures.at(-1), "the worker of depth maps failed");
    // Two maps at once start one worker; without a model there is none.
    const both = [
      estimate(new Uint8Array(8), 2, 1, false),
      estimate(new Uint8Array(8), 2, 1, false),
    ];
    await tick();
    assert.equal(workers.length, 3);
    workers[2]?.answer({ id: 4, rgba: map, width: 2, height: 1 });
    workers[2]?.answer({ id: 5, rgba: map, width: 2, height: 1 });
    assert.equal((await Promise.all(both)).length, 2);
    workers[2]?.onerror?.(null);
    bytes = null;
    assert.equal(await estimate(new Uint8Array(8), 2, 1, false), null);
    assert.equal(workers.length, 3);
    assert.deepEqual(failures.length, 2);
  });

  it("starts a new worker after a model that failed, which would fail again and again", async () => {
    const workers: ReturnType<typeof fakeWorker>[] = [];
    const failures: string[] = [];
    let timers = 0;
    const estimate = depthEstimator(
      () => {
        const worker = fakeWorker();
        workers.push(worker);
        return worker;
      },
      async () => new Uint8Array([7]),
      (why) => failures.push(why),
      50,
      () => {
        timers += 1;
        return timers;
      },
      () => {},
    );
    const ask = () => estimate(new Uint8Array(8), 2, 1, false);
    const both = [ask(), ask()];
    await tick();
    workers[0]?.answer({ id: 1, error: "out of memory" });
    // The other map may still come: the worker stays until nothing waits.
    assert.equal(workers[0]?.ended, 0);
    workers[0]?.answer({ id: 2, error: "aborted" });
    assert.equal(workers[0]?.ended, 1);
    assert.deepEqual(await Promise.all(both), [null, null]);
    assert.deepEqual(failures, ["out of memory", "aborted"]);
    assert.equal(timers, 0);
    const again = ask();
    await tick();
    assert.equal(workers.length, 2);
    const map = new Uint8Array(8);
    workers[1]?.answer({ id: 3, rgba: map, width: 2, height: 1 });
    assert.deepEqual(await again, { rgba: map, width: 2, height: 1 });
  });

  it("rests by the clock of the page unless told otherwise", async () => {
    assert.equal(DEPTH_IDLE, 120_000);
    const worker = fakeWorker();
    const estimate = depthEstimator(
      () => worker,
      async () => new Uint8Array([1]),
      undefined,
      1,
    );
    // A failure that nobody listens for is quiet, and ends the worker at once.
    const failed = estimate(new Uint8Array(4), 1, 1, false);
    await tick();
    worker.answer({ id: 1, error: "quietly" });
    assert.equal(await failed, null);
    assert.equal(worker.ended, 1);
    const first = estimate(new Uint8Array(4), 1, 1, false);
    await tick();
    worker.answer({ id: 2, rgba: new Uint8Array(4), width: 1, height: 1 });
    await first;
    // The next comes before the worker rested, and keeps it.
    const second = estimate(new Uint8Array(4), 1, 1, false);
    await tick();
    worker.answer({ id: 3, rgba: new Uint8Array(4), width: 1, height: 1 });
    await second;
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(worker.ended, 2);
  });
});

describe("the bar of a depth map", () => {
  it("says how far the model downloaded, then what happens, in German too", () => {
    const de = (look: Parameters<typeof depthLookText>[0], now = 0) =>
      depthLookText(look, "de", now);
    assert.deepEqual(
      de({ kind: "download", received: 12_400_000, total: 27_258_801 }),
      {
        title: "Tiefenmodell wird geladen …",
        detail: "12 von 27 MB",
        share: 12_400_000 / 27_258_801,
        busy: true,
      },
    );
    assert.equal(
      de({ kind: "download", received: 2_350_000, total: 0 }).detail,
      "2,4 MB",
    );
    assert.equal(de({ kind: "download", received: 5, total: 0 }).share, 0);
    assert.equal(de({ kind: "download", received: 9, total: 3 }).share, 1);
    assert.deepEqual(de({ kind: "estimating" }), {
      title: "Tiefenkarte wird berechnet …",
      detail: "",
      busy: true,
    });
    assert.equal(de({ kind: "drawing", started: 1000 }, 66_000).detail, "1:05");
    assert.deepEqual(de({ kind: "done", id: "image-1", method: "local" }), {
      title: "Tiefenkarte erstellt",
      detail: "",
      busy: false,
      remake: "Mit Bildmodell neu erstellen",
    });
    assert.equal(
      de({ kind: "done", id: "image-1", method: "picture-model" }).remake,
      undefined,
    );
    assert.deepEqual(de({ kind: "failed", reason: "offline" }), {
      title: "Keine Tiefenkarte",
      detail:
        "Das Tiefenmodell ließ sich nicht laden: Prüfe die Internetverbindung.",
      busy: false,
    });
    assert.equal(
      depthLookText(
        { kind: "failed", reason: "picture", why: "No quota." },
        "en",
        0,
      ).detail,
      "The picture model made none: No quota.",
    );
    assert.equal(
      depthLookText({ kind: "failed", reason: "picture" }, "en", 0).detail,
      "The picture model made none: ",
    );
  });
});

describe("what a screen reader says of the bar of a depth map", () => {
  it("is each stage once, and at the end what came of it", () => {
    const said = (look: Parameters<typeof depthLookText>[0], now = 0) =>
      depthSaid(depthLookText(look, "en", now));
    const downloading = said({ kind: "download", received: 1, total: 9 });
    assert.equal(downloading, "Loading the depth model…");
    // Neither the megabytes nor the seconds that it counts.
    assert.equal(
      said({ kind: "download", received: 8, total: 9 }),
      downloading,
    );
    assert.equal(
      said({ kind: "drawing", started: 0 }, 1000),
      said({ kind: "drawing", started: 0 }, 65_000),
    );
    assert.equal(
      said({ kind: "done", id: "a", method: "local" }),
      "Depth map made",
    );
    assert.match(
      said({ kind: "failed", reason: "picture", why: "No quota." }),
      /^No depth map: The picture model made none: No quota\.$/,
    );
  });
});

describe("depth maps in the menu, the inspector and the history", () => {
  const state = {
    selected: 1,
    canPaste: false,
    gridShown: true,
    snapping: true,
    picture: true,
  };
  const ids = (items: ReturnType<typeof contextMenu>) =>
    items.flatMap((item) => ("separator" in item ? [] : [item.id]));

  it("offers a depth map of a picture, and a depth map again the other way", () => {
    assert.ok(ids(contextMenu(state)).includes("depth-map"));
    assert.ok(
      contextMenu(state, "de").some(
        (item) =>
          !("separator" in item) && item.label === "Tiefenkarte erstellen",
      ),
    );
    const local = ids(contextMenu({ ...state, depthMap: "local" }));
    assert.ok(local.includes("depth-map-picture-model"));
    assert.ok(!local.includes("depth-map"));
    assert.ok(
      ids(contextMenu({ ...state, depthMap: "picture-model" })).includes(
        "depth-map-local",
      ),
    );
    assert.ok(
      !ids(contextMenu({ ...state, picture: false })).includes("depth-map"),
    );
  });

  it("puts a button with its icon among those of a picture, and the other way on a depth map", () => {
    const document = withPhoto();
    const made = depthEdit(document, "photo", MADE, "Tiefenkarte von Muster");
    assert.ok(made);
    const once = applyAll(document, made.operations).document;
    const act = (id: string) =>
      (inspect(once, [id], () => null, "de") as Inspection).actions?.find(
        (each) => each.act.startsWith("depth"),
      );
    assert.equal(act("photo")?.act, "depth");
    assert.equal(act("photo")?.label, "Tiefenkarte erstellen");
    assert.equal(act("image-1")?.act, "depth:picture-model");
    const drawn = applyAll(once, [
      {
        type: "update-object",
        id: "image-1",
        patch: { depth: { from: "photo", method: "picture-model" } },
      },
    ]).document;
    assert.equal(
      (inspect(drawn, ["image-1"], () => null) as Inspection).actions?.find(
        (each) => each.act.startsWith("depth"),
      )?.label,
      "Remake on This Computer",
    );
    const html = inspectorHtml(
      inspect(once, ["photo"], () => null, "de"),
      "de",
    );
    assert.match(
      html,
      /<button type="button" class="labelled-action" data-act="depth" title="Eine Tiefenkarte[^"]*"><svg[^>]*>.*?<\/svg>Tiefenkarte erstellen<\/button>/,
    );
    // Not among the buttons of icons alone, which have no names.
    assert.doesNotMatch(html, /class="icon-action" data-act="depth"/);
  });

  it("names the steps in German", () => {
    assert.equal(
      stepLabel("Make a depth map of Muster", "de"),
      "Tiefenkarte von Muster erstellen",
    );
    assert.equal(
      stepLabel("Remake Tiefenkarte von Muster with the picture model", "de"),
      "Tiefenkarte von Muster mit dem Bildmodell neu erstellen",
    );
    assert.equal(
      stepLabel("Remake Tiefenkarte von Muster here on the computer", "de"),
      "Tiefenkarte von Muster auf dem Computer neu erstellen",
    );
  });
});

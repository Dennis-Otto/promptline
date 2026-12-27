import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import {
  clearedPicture,
  clippedPicture,
  compareRead,
  croppedPicture,
  depthMade,
  engravePicture,
  engravePictureBy,
  keptPicture,
  ownPixels,
  pictureColors,
  pictureLayers,
  pictureOutline,
  pictureVectorized,
  pixelsUrl,
  pngOf,
  subjectPicture,
} from "../src/renderer/canvas/engrave.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import {
  answerPicture,
  PICTURE_FAILURES,
  type PictureJob,
  type PictureMessage,
  type PictureReply,
  type PictureTools,
  type PictureWorker,
  picturesMoved,
  pictureWork,
  pictureWorkDone,
} from "../src/renderer/picture-work.ts";
import { dataUrlBytes } from "../src/shared/base64.ts";
import { CUTOUT_SIZE } from "../src/shared/crystal/cutout.ts";
import {
  bledPatch,
  bleedPixels,
  bleedReach,
} from "../src/shared/document/bleed.ts";
import { engrave, engravingRaster } from "../src/shared/document/dither.ts";
import { pictureSize } from "../src/shared/document/image.ts";
import type { Picture } from "../src/shared/document/model.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import {
  lanczosResized,
  sharperUpscale,
  unsharp,
} from "../src/shared/document/sharp-upscale.ts";
import type { Pixels } from "../src/shared/png.ts";

const require = createRequire(import.meta.url);
const init = require("canvaskit-wasm") as (options: {
  locateFile(file: string): string;
}) => Promise<Kit>;
const kit = await init({
  locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`),
});

/** A data URL of PNG of the pixels, as CanvasKit encodes them. */
function urlOf(rgba: Uint8Array, width: number, height: number): string {
  const bytes = pngOf(kit, rgba, width, height) as Uint8Array;
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}

/** 40 × 20 pixels: white, with a dark disc and a red square, the corners clear where asked. */
function art(clear = false): Uint8Array {
  const rgba = new Uint8Array(40 * 20 * 4);
  for (let y = 0; y < 20; y += 1) {
    for (let x = 0; x < 40; x += 1) {
      const at = (y * 40 + x) * 4;
      const disc = (x - 12) ** 2 + (y - 10) ** 2 < 36;
      const square = x >= 26 && x < 34 && y >= 6 && y < 14;
      const corner = clear && (x < 3 || x > 36) && (y < 3 || y > 16);
      rgba.set(
        disc
          ? [20, 20, 20, 255]
          : square
            ? [220, 30, 30, 255]
            : [255, 255, 255, corner ? 0 : 255],
        at,
      );
    }
  }
  return rgba;
}

/** A picture of 20 × 10 mm of the pixels of art(). */
function picture(extra: Partial<Picture> = {}): Picture {
  return {
    id: "photo",
    kind: "image",
    name: "Muster",
    transform: [1, 0, 0, 1, 30, 40],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 20,
    height: 10,
    src: urlOf(art(), 40, 20),
    ...extra,
  };
}

const UNREADABLE = "data:image/png;base64,AAAA";

/** The tools of the worker, with Lanczos, CanvasKit's PNG and a model that answers grey. */
function tools(
  extra: Partial<PictureTools> = {},
): PictureTools & { heard: [number, number][] } {
  const heard: [number, number][] = [];
  return {
    kit,
    decode: async (src) => ownPixels(kit, picture({ src })),
    resize: async (pixels, width, height, sharpen) => {
      const made = lanczosResized(pixels, width, height);
      return sharpen ? unsharp(made) : made;
    },
    encode: async (pixels) => ({
      bytes: pngOf(kit, pixels.rgba, pixels.width, pixels.height) as Uint8Array,
      type: "image/png",
    }),
    run: async (_tensor, width, height) =>
      new Float32Array(3 * width * 4 * height * 4).fill(0.5),
    progress: (done, total) => {
      heard.push([done, total]);
    },
    heard,
    ...extra,
  };
}

/** The dots of an engraving, as the worker of the dithering makes them. */
const dither = (
  pixels: Uint8Array,
  width: number,
  height: number,
  raster: Parameters<typeof engrave>[3],
) => Promise.resolve(engrave(pixels, width, height, raster));

/** A kit whose MakeImage fails, as where it has no memory left to encode in. */
const noEncoding = Object.create(kit, {
  MakeImage: { value: () => null },
}) as Kit;

describe("the work on pictures, off the page", () => {
  it("engraves a picture the same as the page does", async () => {
    const raster = { mode: "floyd-steinberg" } as const;
    const job: PictureJob = {
      kind: "engrave",
      picture: picture(),
      raster,
      lines: 10,
      most: 1_000_000,
    };
    assert.equal(
      await pictureWorkDone(job, tools()),
      await engravePictureBy(dither, kit, picture(), raster, 10, 1_000_000),
    );
  });

  it("reads the part of a picture that the sheet Compare engraves", async () => {
    const raster = { mode: "atkinson" } as const;
    const read = await pictureWorkDone(
      { kind: "compare", picture: picture(), raster, lines: 10 },
      tools(),
    );
    assert.deepEqual(read, compareRead(kit, picture(), raster, 10));
    assert.equal(read?.whole, true);
    assert.equal(
      await pictureWorkDone(
        {
          kind: "compare",
          picture: picture({ src: UNREADABLE }),
          raster,
          lines: 10,
        },
        tools(),
      ),
      null,
    );
  });

  it("crops, clears and clips a picture, engraved again where it is engraved", async () => {
    const raster = { mode: "atkinson" } as const;
    const engraved = picture({ raster });
    const area = { x: 2, y: 1, width: 10, height: 6 };
    const cropped = croppedPicture(kit, engraved, area) as string;
    assert.deepEqual(
      await pictureWorkDone(
        { kind: "crop", picture: engraved, area, lines: undefined },
        tools(),
      ),
      {
        src: cropped,
        engraved: engravePicture(
          kit,
          { ...picture({ raster }), src: cropped, width: 10, height: 6 },
          raster,
        ),
      },
    );
    assert.equal(
      await pictureWorkDone(
        {
          kind: "crop",
          picture: picture({ src: UNREADABLE }),
          area,
          lines: undefined,
        },
        tools(),
      ),
      null,
    );
    // Cleared: its src as the page clears it, and no engraving where it isn't engraved.
    const clear = picture({ src: urlOf(art(), 40, 20) });
    assert.deepEqual(
      await pictureWorkDone(
        {
          kind: "background",
          picture: clear,
          tolerance: 0.12,
          upscale: 1,
          lines: undefined,
        },
        tools(),
      ),
      { src: clearedPicture(kit, clear, 0.12, 1)?.src, engraved: null },
    );
    assert.equal(
      await pictureWorkDone(
        {
          kind: "background",
          picture: picture({ src: UNREADABLE }),
          tolerance: 0.12,
          upscale: 1,
          lines: undefined,
        },
        tools(),
      ),
      null,
    );
    // Cut to ISNet's mask, and as a silhouette where asked.
    const mask = new Float32Array(CUTOUT_SIZE * CUTOUT_SIZE).fill(1);
    for (const silhouette of [false, true]) {
      assert.deepEqual(
        await pictureWorkDone(
          {
            kind: "background",
            picture: clear,
            tolerance: 0.12,
            upscale: 1,
            lines: undefined,
            mask,
            silhouette,
          },
          tools(),
        ),
        {
          src: subjectPicture(kit, clear, mask, 1, silhouette)?.src,
          engraved: null,
        },
      );
    }
    assert.equal(
      await pictureWorkDone(
        {
          kind: "background",
          picture: clear,
          tolerance: 0.12,
          upscale: 1,
          lines: undefined,
          mask: new Float32Array(CUTOUT_SIZE * CUTOUT_SIZE),
        },
        tools(),
      ),
      null,
    );
    // Clear already, as SAM or ISNet left it: kept, or its silhouette of its own pixels.
    const cutAlready = picture({
      src: urlOf(
        Uint8Array.from({ length: 40 * 20 * 4 }, (_, at) => {
          const x = (at >> 2) % 40;
          const y = Math.floor(at / 4 / 40);
          const inside = x > 10 && x < 30 && y > 5 && y < 15;
          return at % 4 === 3 ? (inside ? 255 : 0) : 80;
        }),
        40,
        20,
      ),
    });
    assert.equal(
      await pictureWorkDone(
        {
          kind: "kept",
          picture: cutAlready,
          silhouette: false,
          lines: undefined,
        },
        tools(),
      ),
      "clear",
    );
    assert.deepEqual(
      await pictureWorkDone(
        {
          kind: "kept",
          picture: cutAlready,
          silhouette: true,
          lines: undefined,
        },
        tools(),
      ),
      {
        src: (keptPicture(kit, cutAlready, true) as { src: string }).src,
        engraved: null,
      },
    );
    assert.equal(
      await pictureWorkDone(
        { kind: "kept", picture: clear, silhouette: true, lines: undefined },
        tools(),
      ),
      null,
    );
    // Without its clear rim where asked: what it shows, and where that lay in it, in mm.
    const byMask = {
      kind: "background",
      tolerance: 0.12,
      upscale: 1,
      lines: undefined,
      mask,
      trim: true,
    } as const;
    for (const raster of [undefined, engravingRaster()]) {
      const cutOut = {
        ...cutAlready,
        ...(raster ? { raster, original: cutAlready.src } : {}),
      };
      for (const job of [
        { ...byMask, picture: cutOut },
        {
          kind: "kept",
          picture: cutOut,
          silhouette: false,
          lines: undefined,
          trim: true,
        },
      ] as const) {
        const made = await pictureWorkDone(job, tools());
        assert.ok(made && made !== "clear");
        const [across, down] = [cutOut.width / 40, cutOut.height / 20];
        assert.deepEqual(made.area, {
          x: 11 * across,
          y: 6 * down,
          width: 19 * across,
          height: 9 * down,
        });
        const size = pictureSize(dataUrlBytes(made.src));
        assert.deepEqual([size?.width, size?.height], [19, 9]);
        assert.equal(made.engraved !== null, raster !== undefined);
      }
    }
    // Less than a crop keeps stays in the whole picture.
    const tiny = await pictureWorkDone(
      { ...byMask, picture: { ...cutAlready, width: 0.8, height: 0.4 } },
      tools(),
    );
    assert.equal(tiny?.area, undefined);
    // A line drawing in its place, engraved again where it is engraved.
    const lines = {
      width: 2,
      height: 1,
      rgba: Uint8Array.of(0, 0, 0, 255, 255, 255, 255, 255),
    };
    assert.deepEqual(
      await pictureWorkDone(
        { kind: "drawn", picture: clear, pixels: lines, lines: undefined },
        tools(),
      ),
      { src: pixelsUrl(kit, lines), engraved: null },
    );
    assert.equal(
      await pictureWorkDone(
        {
          kind: "drawn",
          picture: clear,
          pixels: { width: 0, height: 0, rgba: new Uint8Array(0) },
          lines: undefined,
        },
        tools(),
      ),
      null,
    );
    const loops: Point[][] = [
      [
        [30, 40],
        [40, 40],
        [40, 50],
      ],
    ];
    assert.deepEqual(
      await pictureWorkDone(
        { kind: "clip", picture: engraved, loops, lines: 5 },
        tools(),
      ),
      {
        src: clippedPicture(kit, engraved, loops)?.src,
        engraved: engravePicture(
          kit,
          {
            ...picture({ raster }),
            src: clippedPicture(kit, engraved, loops)?.src as string,
          },
          raster,
          5,
        ),
      },
    );
    // Nothing of it inside the outline, or nothing to read.
    const away: Point[][] = [
      [
        [0, 0],
        [5, 0],
        [5, 5],
      ],
    ];
    for (const job of [
      { kind: "clip", picture: engraved, loops: away, lines: 5 },
      {
        kind: "clip",
        picture: picture({ src: UNREADABLE }),
        loops,
        lines: 5,
      },
    ] as const) {
      assert.equal(await pictureWorkDone(job, tools()), null);
    }
  });

  it("carries the edge pixels of a picture outward, as the page does", async () => {
    const shown = picture({ src: urlOf(art(true), 40, 20) });
    const own = ownPixels(kit, shown) as Pixels;
    const pixels = bleedReach(shown, own.width, 1);
    assert.deepEqual(
      await pictureWorkDone(
        { kind: "bleed", picture: shown, reach: 1 },
        tools(),
      ),
      bledPatch(
        shown,
        own,
        pixels,
        pixelsUrl(
          kit,
          bleedPixels(own.rgba, own.width, own.height, pixels),
        ) as string,
      ),
    );
    assert.equal(
      await pictureWorkDone(
        { kind: "bleed", picture: picture({ src: UNREADABLE }), reach: 1 },
        tools(),
      ),
      null,
    );
    assert.equal(
      await pictureWorkDone(
        { kind: "bleed", picture: shown, reach: 1 },
        tools({ kit: noEncoding }),
      ),
      null,
    );
  });

  it("traces, vectorizes and layers a picture as the page does", async () => {
    const shown = picture();
    const options = {
      mode: "outline",
      threshold: 128,
      smoothness: "medium",
    } as const;
    const layered = { count: 3, mode: "levels", frame: 2 } as const;
    assert.deepEqual(
      await pictureWorkDone(
        { kind: "colors", picture: shown, count: 3 },
        tools(),
      ),
      pictureColors(kit, shown, 3),
    );
    assert.equal(
      await pictureWorkDone(
        { kind: "outline", picture: shown, holes: true },
        tools(),
      ),
      pictureOutline(kit, shown, true),
    );
    assert.deepEqual(
      await pictureWorkDone(
        { kind: "vectorize", picture: shown, options },
        tools(),
      ),
      pictureVectorized(kit, shown, options),
    );
    assert.deepEqual(
      await pictureWorkDone(
        { kind: "layers", picture: shown, options: layered, perMm: 3 },
        tools(),
      ),
      pictureLayers(kit, shown, layered, 3),
    );
  });

  it("makes a depth map in two pieces around the model, as the page made it in one", async () => {
    const shown = picture({ raster: { mode: "grey" } });
    const ask = { method: "local", invert: false } as const;
    const raster = { mode: "grey", contrast: 10 } as const;
    const estimate = async (
      _rgba: Uint8Array,
      width: number,
      height: number,
    ) => ({
      rgba: new Uint8Array(width * height * 4).fill(128),
      width,
      height,
    });
    const input = await pictureWorkDone(
      { kind: "depth-input", picture: shown, ask },
      tools(),
    );
    assert.ok(input && "pixels" in input);
    const map = await estimate(
      input.pixels.rgba,
      input.pixels.width,
      input.pixels.height,
    );
    assert.deepEqual(
      await pictureWorkDone(
        { kind: "depth", picture: shown, map, ask, raster, lines: 10 },
        tools(),
      ),
      await depthMade(dither, kit, shown, ask, estimate, raster, 10),
    );
    // The map that the picture model drew needs no model.
    const drawn = await pictureWorkDone(
      {
        kind: "depth-input",
        picture: shown,
        ask: { ...ask, drawn: urlOf(art(), 40, 20) },
      },
      tools(),
    );
    assert.ok(drawn && "map" in drawn);
    assert.equal(
      await pictureWorkDone(
        {
          kind: "depth",
          picture: picture({ src: UNREADABLE }),
          map,
          ask,
          raster,
          lines: 10,
        },
        tools(),
      ),
      null,
    );
  });

  it("makes a picture larger by the model, or by Lanczos where it has none or fails", async () => {
    const shown = picture();
    const own = ownPixels(kit, shown) as Pixels;
    const local = await pictureWorkDone(
      { kind: "upscale", picture: shown, factor: 2, model: false, lines: 10 },
      tools(),
    );
    assert.deepEqual(local, {
      src: pixelsUrl(kit, sharperUpscale(own, 2)),
      engraved: null,
      local: true,
    });
    const work = tools();
    const modelled = await pictureWorkDone(
      { kind: "upscale", picture: shown, factor: 2, model: true, lines: 10 },
      work,
    );
    assert.equal(modelled?.local, false);
    assert.notEqual(modelled?.src, local?.src);
    assert.deepEqual(work.heard.at(-1), [1, 1]);
    // A model that fails on a tile, or none: Lanczos.
    for (const run of [async () => null, undefined]) {
      assert.deepEqual(
        await pictureWorkDone(
          {
            kind: "upscale",
            picture: shown,
            factor: 2,
            model: true,
            lines: 10,
          },
          tools({ run }),
        ),
        local,
      );
    }
    // Engraved again where it is engraved.
    const engraved = await pictureWorkDone(
      {
        kind: "upscale",
        picture: picture({ raster: { mode: "threshold" } }),
        factor: 2,
        model: false,
        lines: 10,
      },
      tools(),
    );
    assert.ok(engraved?.engraved?.startsWith("data:image/png;base64,"));
    for (const [job, extra] of [
      [{ picture: picture({ src: UNREADABLE }) }, {}],
      [{ picture: shown }, { kit: noEncoding }],
      // Too many pixels to make twice as large.
      [
        {
          picture: picture({
            src: urlOf(new Uint8Array(2500 * 2500 * 4).fill(255), 2500, 2500),
          }),
        },
        {},
      ],
    ] as const) {
      assert.equal(
        await pictureWorkDone(
          {
            kind: "upscale",
            factor: 2,
            model: false,
            lines: 10,
            ...job,
          },
          tools(extra),
        ),
        null,
      );
    }
  });

  it("brings a picture to 500 PPI from what it came as, by the model or what it made before", async () => {
    const unscaled = urlOf(art(), 40, 20);
    const shown = picture({ src: unscaled, unscaled });
    const work = tools();
    const modelled = await pictureWorkDone(
      {
        kind: "ppi",
        picture: shown,
        width: 120,
        height: 60,
        model: true,
        larger: undefined,
        lines: 10,
      },
      work,
    );
    assert.equal(modelled?.sharp, true);
    assert.equal(modelled?.larger?.width, 160);
    assert.equal(modelled?.engraved, null);
    assert.deepEqual(work.heard[0], [0, 0]);
    // What the model made before makes it again, without the model.
    const again = await pictureWorkDone(
      {
        kind: "ppi",
        picture: shown,
        width: 120,
        height: 60,
        model: false,
        larger: modelled?.larger,
        lines: 10,
      },
      tools({ run: undefined }),
    );
    assert.equal(again?.src, modelled?.src);
    // Lanczos without the model, from CanvasKit where the browser can't decode it;
    // engraved again where it is engraved.
    const local = await pictureWorkDone(
      {
        kind: "ppi",
        picture: { ...shown, raster: { mode: "grey" } },
        width: 120,
        height: 60,
        model: false,
        larger: undefined,
        lines: 10,
      },
      tools({ decode: async () => null }),
    );
    assert.equal(local?.sharp, false);
    assert.equal(local?.larger, undefined);
    assert.ok(local?.engraved?.startsWith("data:image/png;base64,"));
    for (const [job, extra] of [
      [picture({ src: UNREADABLE, unscaled: UNREADABLE }), {}],
      [shown, { encode: async () => null }],
    ] as const) {
      assert.equal(
        await pictureWorkDone(
          {
            kind: "ppi",
            picture: job,
            width: 120,
            height: 60,
            model: false,
            larger: undefined,
            lines: 10,
          },
          tools(extra),
        ),
        null,
      );
    }
  });
});

describe("the messages of the worker of pictures", () => {
  const pixels = (): Pixels => ({
    rgba: new Uint8Array(16),
    width: 2,
    height: 2,
  });

  it("moves the model and the large pixels, and copies the rest", () => {
    const bytes = new Uint8Array(8);
    assert.deepEqual(picturesMoved({ type: "model", bytes }), [bytes.buffer]);
    const larger = pixels();
    const ppi: PictureJob = {
      kind: "ppi",
      picture: picture(),
      width: 1,
      height: 1,
      model: true,
      larger,
      lines: undefined,
    };
    assert.deepEqual(picturesMoved({ type: "job", id: 1, job: ppi }), [
      larger.rgba.buffer,
    ]);
    assert.deepEqual(
      picturesMoved({
        type: "job",
        id: 1,
        job: { ...ppi, larger: undefined },
      }),
      [],
    );
    assert.deepEqual(
      picturesMoved({
        type: "job",
        id: 1,
        job: { kind: "outline", picture: picture(), holes: true },
      }),
      [],
    );
    for (const result of [
      { src: "", engraved: null, sharp: true, larger },
      { map: larger },
      { pixels: larger },
    ]) {
      assert.deepEqual(picturesMoved({ id: 1, result }), [larger.rgba.buffer]);
    }
    for (const reply of [
      { id: 1, result: null },
      { id: 1, result: "M0 0" },
      { id: 1, result: ["M0 0"] },
      { id: 1, result: { src: "", engraved: null } },
      { id: 1, progress: [1, 2] },
      { id: 1, error: "no" },
    ] as PictureReply[]) {
      assert.deepEqual(picturesMoved(reply), []);
    }
  });

  it("answers a piece of work, tells how far the model came, and why it failed", async () => {
    const heard: PictureReply[] = [];
    const { progress: _progress, ...worker } = tools();
    const job: PictureJob = {
      kind: "upscale",
      picture: picture(),
      factor: 2,
      model: true,
      lines: undefined,
    };
    const answered = await answerPicture(
      { type: "job", id: 4, job },
      worker,
      (reply) => heard.push(reply),
    );
    assert.equal(answered.id, 4);
    assert.ok("result" in answered && answered.result);
    assert.deepEqual(heard, [
      { id: 4, progress: [0, 1] },
      { id: 4, progress: [1, 1] },
    ]);
    const failing = {
      ...worker,
      run: () => Promise.reject(new Error("no memory")),
    };
    assert.deepEqual(
      await answerPicture({ type: "job", id: 5, job }, failing, () => {}),
      { id: 5, error: "no memory" },
    );
    assert.deepEqual(
      await answerPicture(
        { type: "job", id: 6, job },
        { ...worker, run: () => Promise.reject("gone") },
        () => {},
      ),
      { id: 6, error: "gone" },
    );
  });
});

describe("the worker of pictures, from the page", () => {
  /** A worker that keeps what it was posted, until the test answers or fails. */
  function fakeWorker() {
    const posted: { message: PictureMessage; transfer?: Transferable[] }[] = [];
    let ended = 0;
    const worker: PictureWorker = {
      postMessage: (message, transfer) => {
        posted.push({ message, ...(transfer ? { transfer } : {}) });
      },
      onmessage: null,
      onerror: null,
      terminate: () => {
        ended += 1;
      },
    };
    return {
      worker,
      posted,
      ended: () => ended,
      reply: (data: PictureReply) => worker.onmessage?.({ data }),
    };
  }
  const trace = (threshold = 128): PictureJob => ({
    kind: "vectorize",
    picture: picture(),
    options: { mode: "outline", smoothness: "fine", threshold },
  });
  /** The page's own work: what it was asked, with the answer "here". */
  function page() {
    const asked: PictureJob[] = [];
    return {
      asked,
      here: async (job: PictureJob) => {
        asked.push(job);
        return "here";
      },
    };
  }
  /** Timers that run when the test says. */
  function timers() {
    const waiting = new Map<number, () => void>();
    let next = 0;
    return {
      waiting,
      wait: (run: () => void) => {
        next += 1;
        waiting.set(next, run);
        return next;
      },
      forget: (timer: unknown) => waiting.delete(timer as number),
      fire: () => {
        for (const [timer, run] of waiting) {
          waiting.delete(timer);
          run();
        }
      },
    };
  }
  const settled = () => new Promise((resolve) => setImmediate(resolve));

  it("starts a worker at the first piece, sends each piece and gets its answer", async () => {
    const fake = fakeWorker();
    const own = page();
    const clock = timers();
    let started = 0;
    const work = pictureWork(
      () => {
        started += 1;
        return fake.worker;
      },
      own.here,
      undefined,
      1000,
      clock.wait,
      clock.forget,
    );
    const heard: [number, number][] = [];
    const first = work(trace(1), (done, total) => heard.push([done, total]));
    const second = work(trace(2));
    await settled();
    assert.equal(started, 1);
    assert.deepEqual(
      fake.posted.map(({ message }) => message.type === "job" && message.id),
      [1, 2],
    );
    fake.reply({ id: 1, progress: [1, 3] });
    // Answers of pieces it doesn't wait for go nowhere.
    fake.reply({ id: 9, result: "M9 9" });
    fake.reply({ id: 1, result: "M0 0" });
    assert.equal(await first, "M0 0");
    assert.deepEqual(heard, [[1, 3]]);
    // Not yet idle while the second waits.
    assert.equal(clock.waiting.size, 0);
    // Progress of a piece that doesn't listen goes nowhere.
    fake.reply({ id: 2, progress: [0, 1] });
    fake.reply({ id: 2, error: "no memory" });
    // What the worker couldn't do, the page does.
    assert.equal(await second, "here");
    assert.deepEqual(own.asked, [trace(2)]);
    assert.equal(clock.waiting.size, 1);
    // A new piece before it is idle keeps it; the next idle ends it.
    const third = work(trace(3));
    await settled();
    assert.equal(clock.waiting.size, 0);
    fake.reply({ id: 3, result: null });
    assert.equal(await third, null);
    clock.fire();
    assert.equal(fake.ended(), 1);
    const fourth = work(trace(4));
    await settled();
    assert.equal(started, 2);
    fake.reply({ id: 4, result: "M4 4" });
    assert.equal(await fourth, "M4 4");
  });

  it("gives the worker the model once, where a piece asks for it", async () => {
    const fake = fakeWorker();
    const clock = timers();
    let models = 0;
    let bytes: Uint8Array | null = null;
    const work = pictureWork(
      () => fake.worker,
      page().here,
      async () => {
        models += 1;
        return bytes;
      },
      1000,
      clock.wait,
      clock.forget,
    );
    const upscale = (model: boolean): PictureJob => ({
      kind: "upscale",
      picture: picture(),
      factor: 2,
      model,
      lines: undefined,
    });
    // No model yet, as offline: the piece goes without, and the next asks again.
    const offline = work(upscale(true));
    await settled();
    fake.reply({ id: 1, result: null });
    await offline;
    assert.equal(models, 1);
    bytes = new Uint8Array(4);
    const first = work(upscale(true));
    const second = work({
      kind: "ppi",
      picture: picture(),
      width: 1,
      height: 1,
      model: true,
      larger: undefined,
      lines: undefined,
    });
    const without = work(upscale(false));
    await settled();
    assert.equal(models, 2);
    // The model before the pieces that wait for it, once.
    const types = fake.posted.map(({ message }) => message.type);
    assert.deepEqual(types, ["job", "model", "job", "job", "job"]);
    assert.deepEqual(fake.posted[1]?.transfer, [bytes.buffer]);
    for (const id of [2, 3, 4]) {
      fake.reply({ id, result: null });
    }
    await Promise.all([first, second, without]);
  });

  it("does the work on the page where the worker fails, and at last all of it", async () => {
    const fakes = [fakeWorker(), fakeWorker(), fakeWorker()];
    const own = page();
    let started = 0;
    let model: (bytes: Uint8Array | null) => void = () => {};
    const work = pictureWork(
      () => (fakes[started++] as ReturnType<typeof fakeWorker>).worker,
      own.here,
      () =>
        new Promise((resolve) => {
          model = resolve;
        }),
    );
    const larger = {
      rgba: new Uint8Array(new ArrayBuffer(0)),
      width: 2,
      height: 2,
    };
    const ppi: PictureJob = {
      kind: "ppi",
      picture: picture(),
      width: 1,
      height: 1,
      model: false,
      larger,
      lines: undefined,
    };
    const waiting = [work(trace(1)), work(ppi)];
    await settled();
    fakes[0]?.worker.onerror?.(new Error("crashed"));
    assert.deepEqual(await Promise.all(waiting), ["here", "here"]);
    // The pixels that went to the worker that failed are gone: the page goes without.
    assert.deepEqual(own.asked, [trace(1), { ...ppi, larger: undefined }]);
    assert.equal(fakes[0]?.ended(), 1);
    // The next starts a new worker, which fails while the model comes.
    const modelled = work({ ...ppi, model: true, larger: undefined });
    await settled();
    fakes[1]?.worker.onerror?.(new Error("crashed"));
    model(new Uint8Array(4));
    assert.equal(await modelled, "here");
    assert.equal(
      fakes[1]?.posted.some(({ message }) => message.type === "model"),
      false,
    );
    // Failed PICTURE_FAILURES times: the page does it all, without a worker.
    assert.equal(PICTURE_FAILURES, 2);
    assert.equal(await work(trace(5)), "here");
    assert.equal(started, 2);
    // A page where no worker starts does it all at once.
    const none = page();
    const alone = pictureWork(() => {
      throw new Error("no workers");
    }, none.here);
    assert.equal(await alone(trace(6)), "here");
    assert.equal(await alone(trace(7)), "here");
    assert.equal(none.asked.length, 2);
  });

  it("starts the worker early where a piece will likely come, and ends it without one", async () => {
    const fake = fakeWorker();
    const own = page();
    const clock = timers();
    let started = 0;
    const work = pictureWork(
      () => {
        started += 1;
        return fake.worker;
      },
      own.here,
      undefined,
      1000,
      clock.wait,
      clock.forget,
    );
    work.warm();
    assert.equal(started, 1);
    assert.equal(clock.waiting.size, 1);
    // Warm again: the same worker, its end put off.
    work.warm();
    assert.equal(started, 1);
    assert.equal(clock.waiting.size, 1);
    // The piece that came takes the warm worker.
    const done = work(trace());
    await settled();
    assert.equal(clock.waiting.size, 0);
    assert.equal(fake.posted.length, 1);
    // Warm while it works: no end before the answer.
    work.warm();
    assert.equal(clock.waiting.size, 0);
    fake.reply({ id: 1, result: "made" });
    assert.equal(await done, "made");
    clock.fire();
    assert.equal(fake.ended(), 1);
    // After it ended, warm starts another; where workers can't start, nothing.
    work.warm();
    assert.equal(started, 2);
    const none = pictureWork(() => {
      throw new Error("no workers");
    }, own.here);
    none.warm();
    assert.equal(await none(trace()), "here");
  });

  it("ends the worker a while after the last piece, with the timers of the page", async () => {
    const fake = fakeWorker();
    const work = pictureWork(() => fake.worker, page().here, undefined, 1);
    // Without a model, a piece that asks for it goes without.
    const first = work({
      kind: "upscale",
      picture: picture(),
      factor: 2,
      model: true,
      lines: undefined,
    });
    await settled();
    fake.reply({ id: 1, result: null });
    await first;
    // Forgets the timer for the next piece.
    const second = work(trace());
    await settled();
    fake.reply({ id: 2, result: null });
    await second;
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(fake.ended(), 1);
  });
});

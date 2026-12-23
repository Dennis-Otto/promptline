import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compareEngravings,
  engravePicture,
  engravePictureBy,
  KEPT_PIXELS,
  ownPixels,
  pixelsUrl,
  pngOf,
  rasterEdit,
} from "../src/renderer/canvas/engrave.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import type { Pixels, Tint } from "../src/shared/document/compare.ts";
import {
  adjust,
  engrave,
  engravingRaster,
  engravingSize,
  greys,
  levelled,
  linesOf,
  MAX_RASTER_PIXELS,
  RASTER_MODES,
  type RasterMode,
  rasterProblem,
  sharpened,
} from "../src/shared/document/dither.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type Picture,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";

const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** Pixels of one grey, opaque, in RGBA. */
function flat(grey: number, width: number, height: number): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    rgba.set([grey, grey, grey, 255], at * 4);
  }
  return rgba;
}

/** How many pixels of the engraving are black. */
/** The dots that the laser burns: black and opaque; what it leaves is clear. */
function blacks(rgba: Uint8Array): number {
  let count = 0;
  for (let at = 0; at < rgba.length; at += 4) {
    count += rgba[at] === 0 && rgba[at + 3] === 255 ? 1 : 0;
  }
  return count;
}

function withPicture(): Document {
  const picture: Picture = {
    id: "photo",
    kind: "image",
    name: "Photo",
    transform: [1, 0, 0, 1, 0, 0],
    style: DEFAULT_STYLE,
    process: null,
    width: 20,
    height: 10,
    src: PIXEL,
  };
  return apply(createDocument(), {
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object: picture,
  }).document;
}

describe("raster engraving", () => {
  it("reads greys by their luminance, a clear pixel as white", () => {
    const grey = greys(
      new Uint8Array([0, 0, 0, 255, 255, 0, 0, 255, 0, 0, 0, 0]),
      3,
      1,
    );
    assert.deepEqual(
      [...grey].map((value) => Math.round(value)),
      [0, 54, 255],
    );
  });

  it("engraves in grey, at a threshold, and in an ordered pattern", () => {
    // A grey burns as black as deep as it is dark, over clear: over white it is the same grey.
    assert.deepEqual(
      [...engrave(flat(100, 1, 1), 1, 1, { mode: "grey" })],
      [0, 0, 0, 155],
    );
    // What the laser leaves is clear, so that no white sheet lies over the artboard.
    assert.deepEqual(
      [...engrave(flat(255, 1, 1), 1, 1, { mode: "threshold" })],
      [0, 0, 0, 0],
    );
    assert.equal(
      blacks(engrave(flat(100, 2, 2), 2, 2, { mode: "threshold" })),
      4,
    );
    assert.equal(
      blacks(
        engrave(flat(100, 2, 2), 2, 2, { mode: "threshold", threshold: 50 }),
      ),
      0,
    );
    // Half grey makes half of the pattern black.
    assert.equal(
      blacks(engrave(flat(128, 4, 4), 4, 4, { mode: "ordered" })),
      8,
    );
  });

  it("diffuses the error, so that the dots keep the grey", () => {
    // A quarter grey makes about three quarters of the dots black.
    const floyd = blacks(
      engrave(flat(64, 16, 16), 16, 16, { mode: "floyd-steinberg" }),
    );
    assert.ok(floyd > 180 && floyd < 205, `${floyd} of 256 black`);
    // Atkinson keeps a light grey light.
    const atkinson = blacks(
      engrave(flat(220, 16, 16), 16, 16, { mode: "atkinson" }),
    );
    assert.ok(atkinson < 40, `${atkinson} of 256 black`);
    // Jarvis, Judice and Ninke, and Stucki, hand the whole error on over two rows.
    for (const mode of ["jarvis", "stucki"] as const) {
      const dots = blacks(engrave(flat(64, 16, 16), 16, 16, { mode }));
      assert.ok(dots > 180 && dots < 205, `${mode}: ${dots} of 256 black`);
      const light = blacks(engrave(flat(192, 16, 16), 16, 16, { mode }));
      assert.ok(light > 50 && light < 78, `${mode}: ${light} of 256 black`);
    }
    // At the edges, the error goes only to the pixels there are.
    assert.equal(blacks(engrave(flat(0, 1, 1), 1, 1, { mode: "stucki" })), 1);
  });

  it("refuses modes and thresholds it doesn't know, and sizes the picture by the dots per mm", () => {
    assert.equal(rasterProblem({ mode: "atkinson" }), null);
    assert.equal(rasterProblem({ mode: "threshold", threshold: 0 }), null);
    assert.match(String(rasterProblem({ mode: "sketch" })), /one of grey/);
    assert.match(String(rasterProblem(null)), /one of grey/);
    assert.match(
      String(rasterProblem({ mode: "threshold", threshold: 256 })),
      /0 to 255/,
    );
    assert.deepEqual(engravingSize(20, 10), { width: 200, height: 100 });
    assert.deepEqual(engravingSize(20, 10, 12.7), { width: 254, height: 127 });
    // The lines of the raster, else those of the machine, else 10.
    assert.equal(
      linesOf({ mode: "grey", linesPerMm: 20 }, { linesPerMm: 8 }),
      20,
    );
    assert.equal(linesOf({ mode: "grey" }, { linesPerMm: 8 }), 8);
    assert.equal(linesOf({ mode: "grey" }), 10);
    assert.equal(rasterProblem({ mode: "stucki", linesPerMm: 50 }), null);
    assert.match(
      String(rasterProblem({ mode: "jarvis", linesPerMm: 0.5 })),
      /linesPerMm is 1 to 50/,
    );
    assert.deepEqual(engravingSize(0.01, 0.01), { width: 1, height: 1 });
    const huge = engravingSize(2000, 2000);
    assert.ok(huge.width * huge.height <= MAX_RASTER_PIXELS);
    assert.equal(huge.width, huge.height);
  });

  it("adjusts the greys first: gamma, contrast, brightness, and inverts them", () => {
    const at = (value: number, raster: Parameters<typeof adjust>[1]) =>
      Math.round(
        (adjust(new Float32Array([value]), raster)[0] as number) * 10,
      ) / 10;
    assert.equal(at(64, { mode: "grey" }), 64);
    assert.equal(at(63.75, { mode: "grey", gamma: 2 }), 127.5);
    assert.equal(at(100, { mode: "grey", contrast: 100 }), 72.5);
    assert.equal(at(100, { mode: "grey", brightness: 10 }), 125.5);
    assert.equal(at(250, { mode: "grey", brightness: 100 }), 255);
    assert.equal(at(5, { mode: "grey", brightness: -100 }), 0);
    assert.equal(at(55, { mode: "grey", invert: true }), 200);
    // The engraving takes them: a light grey inverted comes out dark.
    assert.equal(
      blacks(
        engrave(flat(200, 2, 2), 2, 2, { mode: "threshold", invert: true }),
      ),
      4,
    );
    assert.match(
      String(rasterProblem({ mode: "grey", brightness: 101 })),
      /brightness is -100 to 100/,
    );
    assert.match(String(rasterProblem({ mode: "grey", gamma: 0 })), /gamma/);
    assert.match(
      String(rasterProblem({ mode: "grey", invert: "yes" })),
      /inverted/,
    );
  });

  it("leaves what is clear in a picture, however its greys are adjusted and also inverted", () => {
    // A cut-out: a light part of 4 × 4 in the middle of a clear picture of 12 × 12.
    const cutOut = (grey: number) => {
      const rgba = new Uint8Array(12 * 12 * 4);
      for (let y = 4; y < 8; y += 1) {
        for (let x = 4; x < 8; x += 1) {
          rgba.set([grey, grey, grey, 255], (y * 12 + x) * 4);
        }
      }
      return rgba;
    };
    const burnt = (rgba: Uint8Array, raster: Parameters<typeof engrave>[3]) => {
      const out = engrave(rgba, 12, 12, raster);
      let [part, around] = [0, 0];
      for (let at = 0; at < 144; at += 1) {
        const alpha = out[at * 4 + 3] as number;
        if (rgba[at * 4 + 3] === 0) {
          around += alpha;
        } else {
          part += alpha;
        }
      }
      return { part: Math.round(part / 16), around };
    };
    for (const mode of RASTER_MODES) {
      for (const more of [
        { invert: true },
        { brightness: -60 },
        { contrast: -80 },
        { invert: true, brightness: 60, sharpen: 3 },
        engravingRaster("dark"),
      ]) {
        const { around } = burnt(cutOut(200), { ...more, mode });
        assert.equal(around, 0, `${mode} ${JSON.stringify(more)}`);
      }
    }
    // On a dark material, its light part is what the laser burns.
    assert.deepEqual(burnt(cutOut(255), { mode: "grey", invert: true }), {
      part: 255,
      around: 0,
    });
    // An edge that is half clear burns half as deep, on either material.
    const edge = new Uint8Array([255, 255, 255, 128]);
    assert.equal(engrave(edge, 1, 1, { mode: "grey", invert: true })[3], 128);
    const dark = new Uint8Array([0, 0, 0, 128]);
    assert.equal(engrave(dark, 1, 1, { mode: "grey" })[3], 128);
    // Its greys stretch by themselves, not by the clear pixels round them: of a part of
    // 100 and 200, the lighter goes to white.
    const two = cutOut(100);
    for (let at = 0; at < 144; at += 1) {
      if (two[at * 4] === 100 && at % 2 === 0) {
        two.set([200, 200, 200], at * 4);
      }
    }
    const levels = engrave(two, 12, 12, { mode: "grey", levels: true });
    assert.deepEqual(
      [...new Set(levels.filter((_, at) => at % 4 === 3))].sort(),
      [0, 255],
    );
  });

  it("keeps the picture as it came beside its engraving, which undo and Original take back", () => {
    const document = withPicture();
    const engraved = rasterEdit(document, "photo", { mode: "atkinson" }, PIXEL);
    assert.equal(engraved?.label, "Engrave Photo (atkinson)");
    const after = applyAll(document, engraved?.operations ?? []).document;
    const picture = after.objects.photo as Picture;
    assert.equal(picture.original, PIXEL);
    assert.deepEqual(picture.raster, { mode: "atkinson" });
    // Engraved again, it starts from the picture as it came.
    const again = rasterEdit(after, "photo", { mode: "grey" }, PIXEL);
    assert.ok(again);
    assert.deepEqual(
      (again.operations[0] as unknown as { patch: { original: string } }).patch
        .original,
      PIXEL,
    );
    const restored = rasterEdit(after, "photo", null, null);
    assert.equal(restored?.label, "Restore Photo");
    const back = applyAll(after, restored?.operations ?? []).document.objects
      .photo as Picture;
    assert.equal(back.original, undefined);
    assert.equal(back.raster, undefined);
    assert.equal(rasterEdit(document, "photo", null, null), null);
    assert.equal(rasterEdit(document, "photo", { mode: "grey" }, null), null);
    assert.equal(rasterEdit(document, "gone", { mode: "grey" }, PIXEL), null);
    // The inspector shows the mode that is chosen.
    const bounds = () => [0, 0, 1, 1] as const;
    assert.deepEqual(
      inspect(after, ["photo"], bounds, "de")
        .actions?.filter((action) => action.pressed)
        .map((action) => [action.act, action.label]),
      [["raster:atkinson", "Atkinson"]],
    );
    // Engraved, it shows the lines per mm of the machine or its own, the sliders of
    // its adjustments, and the threshold among them where that is the mode.
    const inspected = inspect(after, ["photo"], bounds);
    assert.deepEqual(
      inspected.fields.slice(-2).map((each) => [each.key, each.value]),
      [
        ["rotation", "0"],
        ["linesPerMm", "10"],
      ],
    );
    assert.deepEqual(inspected.adjust, {
      values: { brightness: 0, contrast: 0, gamma: 1, sharpen: 0 },
      reset: false,
    });
    assert.equal(inspect(document, ["photo"], bounds).adjust, undefined);
    // The sliders come below the fields, and a picture as it came has none.
    const html = inspectorHtml(inspected, "de");
    assert.ok(
      html.indexOf('<div class="adjust">') >
        html.indexOf('<form class="fields">'),
    );
    assert.match(html, /name="adjust-brightness"/);
    assert.doesNotMatch(
      inspectorHtml(inspect(document, ["photo"], bounds), "de"),
      /class="adjust"/,
    );
    // Compare sits beside Optimise, and a halftone shows how far apart its dots are.
    const acts = inspected.actions?.map((action) => action.act) ?? [];
    assert.equal(acts[acts.indexOf("raster:optimize") + 1], "raster:compare");
    assert.ok(acts.includes("raster:halftone"));
    const halftone = (raster: Picture["raster"]) =>
      inspect(
        applyAll(after, [
          { type: "update-object", id: "photo", patch: { raster } },
        ]).document,
        ["photo"],
        bounds,
        "de",
      ).fields.slice(-2);
    assert.deepEqual(
      halftone({ mode: "halftone" }).map((each) => [
        each.key,
        each.value,
        each.kind,
      ]),
      [
        ["cell", "0,6", "mm"],
        ["linesPerMm", "10", "text"],
      ],
    );
    assert.equal(halftone({ mode: "halftone", cell: 1.5 })[0]?.value, "1,5");
    const onC1 = applyAll(after, [
      {
        type: "set-artboard",
        artboard: { width: 304.8, height: 304.8, machine: "c1" },
      },
    ]).document;
    const own = [
      {
        id: "own-1",
        name: "Fine",
        width: 100,
        height: 100,
        finest: 0.1,
        linesPerMm: 25,
        processes: ["engrave-raster"] as const,
      },
    ];
    const onOwn = applyAll(after, [
      {
        type: "set-artboard",
        artboard: { width: 100, height: 100, machine: "own-1" },
      },
    ]).document;
    const lines = (shown: Document, machines: typeof own = []) =>
      inspect(
        shown,
        ["photo"],
        bounds,
        "de",
        "2",
        undefined,
        "5",
        "2",
        undefined,
        machines,
      ).fields.at(-1)?.value;
    assert.equal(lines(onC1), "10");
    assert.equal(lines(onOwn, own), "25");
    assert.equal(lines(onOwn), "10");
    const thresholded = applyAll(document, [
      {
        type: "update-object",
        id: "photo",
        patch: {
          original: PIXEL,
          raster: { mode: "threshold", invert: true },
        },
      },
    ]).document;
    const shown = inspect(thresholded, ["photo"], bounds);
    assert.equal(shown.adjust?.values.threshold, 128);
    assert.equal(
      shown.actions?.find((action) => action.act === "raster:invert")?.pressed,
      true,
    );
    assert.equal(
      inspect(document, ["photo"], bounds).actions?.find(
        (action) => action.pressed,
      )?.label,
      "Original",
    );
  });

  it("refuses a picture as it came or an engraving that is wrong", () => {
    const document = withPicture();
    const update = (patch: Record<string, unknown>) =>
      apply(document, { type: "update-object", id: "photo", patch });
    assert.throws(() => update({ original: "data:text/plain,hi" }), /data URL/);
    assert.throws(
      () => update({ raster: { mode: "sketch" as RasterMode } }),
      /engraving of the object photo is wrong/,
    );
    const rect = applyAll(createDocument(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "r",
          kind: "rect",
          name: "r",
          transform: [1, 0, 0, 1, 0, 0],
          style: DEFAULT_STYLE,
          process: null,
          width: 1,
          height: 1,
          cornerRadius: 0,
        },
      },
    ]).document;
    assert.throws(
      () =>
        apply(rect, {
          type: "update-object",
          id: "r",
          patch: { raster: { mode: "grey" } } as never,
        }),
      DocumentError,
    );
  });
});

describe("the engraving in the window", () => {
  /** A fake of CanvasKit that decodes, draws, reads and encodes as told. */
  function fakeKit(
    fail: "decode" | "surface" | "read" | "make" | "encode" | null = null,
  ) {
    const calls: string[] = [];
    class Paint {
      setAntiAlias() {}
      delete() {
        calls.push("paint.delete");
      }
    }
    const kit = {
      Paint,
      parseColorString: (color: string) => color,
      Color4f: (r: number, g: number, b: number, a: number) => [r, g, b, a],
      XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
      ColorType: { RGBA_8888: "rgba" },
      AlphaType: { Unpremul: "unpremul" },
      ColorSpace: { SRGB: "srgb" },
      MakeImageFromEncoded: () =>
        fail === "decode"
          ? null
          : {
              width: () => 2,
              height: () => 1,
              delete: () => calls.push("image.delete"),
            },
      MakeSurface: (width: number, height: number) =>
        fail === "surface"
          ? null
          : {
              getCanvas: () => ({
                clear: (color: string) => calls.push(`clear ${color}`),
                drawImageRect: (
                  _image: unknown,
                  from: number[],
                  to: number[],
                ) => calls.push(`draw ${from} ${to}`),
              }),
              makeImageSnapshot: () => ({
                readPixels: () =>
                  fail === "read"
                    ? new Float32Array(1)
                    : flat(30, width, height),
                delete: () => calls.push("snapshot.delete"),
              }),
              delete: () => calls.push("surface.delete"),
            },
      MakeImage: (_info: unknown, bytes: Uint8Array) => {
        calls.push(`make ${bytes.length}`);
        return fail === "make"
          ? null
          : {
              encodeToBytes: () =>
                fail === "encode" ? null : new Uint8Array([1, 2, 3]),
              delete: () => calls.push("engraved.delete"),
            };
      },
    } as unknown as Kit;
    return { kit, calls };
  }
  const picture = withPicture().objects.photo as Picture;

  it("draws the picture at 10 dots per mm onto white, engraves and encodes it", () => {
    const fake = fakeKit();
    assert.equal(
      engravePicture(fake.kit, picture, { mode: "threshold" }),
      "data:image/png;base64,AQID",
    );
    assert.deepEqual(fake.calls, [
      "clear #ffffff",
      "draw 0,0,2,1 0,0,200,100",
      "paint.delete",
      "image.delete",
      "snapshot.delete",
      "surface.delete",
      `make ${200 * 100 * 4}`,
      "engraved.delete",
    ]);
  });

  it("draws it at the lines of the machine, or of its raster, and dots it off the page", async () => {
    const fake = fakeKit();
    engravePicture(fake.kit, picture, { mode: "threshold" }, 5);
    assert.equal(fake.calls[1], "draw 0,0,2,1 0,0,100,50");
    const own = fakeKit();
    engravePicture(own.kit, picture, { mode: "threshold", linesPerMm: 20 }, 5);
    assert.equal(own.calls[1], "draw 0,0,2,1 0,0,400,200");
    const off = fakeKit();
    const asked: number[][] = [];
    const url = await engravePictureBy(
      async (pixels, width, height, raster) => {
        asked.push([pixels.length, width, height, raster.linesPerMm ?? 0]);
        return new Uint8Array(width * height * 4);
      },
      off.kit,
      picture,
      { mode: "jarvis" },
    );
    assert.equal(url, "data:image/png;base64,AQID");
    // The halftone spaces its dots by the lines that the pixels were read at.
    assert.deepEqual(asked, [[200 * 100 * 4, 200, 100, 10]]);
    assert.equal(off.calls.at(-2), `make ${200 * 100 * 4}`);
    assert.equal(
      await engravePictureBy(
        async () => new Uint8Array(0),
        fakeKit("decode").kit,
        picture,
        { mode: "grey" },
        12,
      ),
      null,
    );
  });

  it("gives nothing where CanvasKit can't decode, draw, read, make or encode", () => {
    for (const fail of [
      "decode",
      "surface",
      "read",
      "make",
      "encode",
    ] as const) {
      assert.equal(
        engravePicture(fakeKit(fail).kit, picture, { mode: "grey" }),
        null,
        fail,
      );
    }
  });

  it("reads the pixels of a picture as it came at its own size, onto nothing", () => {
    const fake = fakeKit();
    assert.deepEqual(ownPixels(fake.kit, picture), {
      width: 2,
      height: 1,
      rgba: flat(30, 2, 1),
    });
    assert.deepEqual(fake.calls, [
      "clear 0,0,0,0",
      "draw 0,0,2,1 0,0,2,1",
      "paint.delete",
      "image.delete",
      "snapshot.delete",
      "surface.delete",
    ]);
    // The pixels before an engraving, not those of the engraving.
    const engraved = {
      ...picture,
      src: "data:image/png;base64,AAAA",
      original: PIXEL,
    };
    assert.equal(ownPixels(fakeKit().kit, engraved)?.width, 2);
    for (const fail of ["decode", "surface", "read"] as const) {
      assert.equal(ownPixels(fakeKit(fail).kit, picture), null, fail);
    }
  });

  it("encodes pixels as a data URL of PNG, or gives nothing where CanvasKit can't", () => {
    const pixels = { width: 1, height: 2, rgba: flat(0, 1, 2) };
    const fake = fakeKit();
    assert.equal(pixelsUrl(fake.kit, pixels), "data:image/png;base64,AQID");
    assert.deepEqual(fake.calls, ["make 8", "engraved.delete"]);
    assert.equal(pixelsUrl(fakeKit("make").kit, pixels), null);
    assert.equal(pixelsUrl(fakeKit("encode").kit, pixels), null);
  });
});

describe("the methods compared in the window", () => {
  /** A fake of CanvasKit that draws and reads pixels, and the rectangles that it drew from and to. */
  function drawingKit(decodes = true) {
    const drawn: number[][] = [];
    const kit = {
      Paint: class {
        setAntiAlias() {}
        delete() {}
      },
      parseColorString: (color: string) => color,
      XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
      ColorType: { RGBA_8888: "rgba" },
      AlphaType: { Unpremul: "unpremul" },
      ColorSpace: { SRGB: "srgb" },
      MakeImageFromEncoded: () =>
        decodes
          ? { width: () => 200, height: () => 100, delete: () => {} }
          : null,
      MakeSurface: (width: number, height: number) => ({
        getCanvas: () => ({
          clear: () => {},
          drawImageRect: (_image: unknown, from: number[], to: number[]) =>
            drawn.push([...from, ...to]),
        }),
        makeImageSnapshot: () => ({
          readPixels: () => flat(30, width, height),
          delete: () => {},
        }),
        delete: () => {},
      }),
      MakeImage: () => ({
        encodeToBytes: () => new Uint8Array([1, 2, 3]),
        delete: () => {},
      }),
    } as unknown as Kit;
    return { kit, drawn };
  }
  const picture = withPicture().objects.photo as Picture;
  const tint: Tint = { sheet: "#d8b98a", engrave: "#3a2a1a" };

  it("engraves the picture once in each method, in the colours of the material, each shown as it is ready", async () => {
    const { kit, drawn } = drawingKit();
    const asked: unknown[] = [];
    const shown: [string, number, number][] = [];
    const compared = await compareEngravings(
      async (pixels, width, height, raster, given) => {
        asked.push([pixels.length, width, height, raster, given]);
        return new Uint8Array(width * height * 4);
      },
      kit,
      picture,
      { mode: "atkinson", brightness: 20 },
      ["grey", "halftone"],
      tint,
      (mode, pixels: Pixels) => shown.push([mode, pixels.width, pixels.height]),
      5,
    );
    // At the lines of the machine, the whole picture read once.
    assert.deepEqual(compared, {
      lines: 5,
      area: { x: 0, y: 0, width: 20, height: 10 },
      whole: true,
    });
    assert.deepEqual(drawn, [[0, 0, 200, 100, 0, 0, 100, 50]]);
    assert.deepEqual(asked, [
      [
        100 * 50 * 4,
        100,
        50,
        { mode: "grey", brightness: 20, linesPerMm: 5 },
        tint,
      ],
      [
        100 * 50 * 4,
        100,
        50,
        { mode: "halftone", brightness: 20, linesPerMm: 5 },
        tint,
      ],
    ]);
    assert.deepEqual(shown, [
      ["grey", 100, 50],
      ["halftone", 100, 50],
    ]);
  });

  it("compares the middle of a large picture, stops where told, and gives nothing where it can't read it", async () => {
    const { kit, drawn } = drawingKit();
    const large = { ...picture, width: 400, height: 200 };
    const shown: string[] = [];
    const compared = await compareEngravings(
      async (_pixels, width, height) => new Uint8Array(width * height * 4),
      kit,
      large,
      { mode: "grey", linesPerMm: 10 },
      ["grey", "jarvis", "stucki"],
      tint,
      (mode) => shown.push(mode),
      5,
      () => shown.length > 0,
    );
    assert.equal(compared?.lines, 10);
    assert.equal(compared?.whole, false);
    assert.ok(compared && compared.area.x > 0 && compared.area.width < 400);
    // Drawn from the middle of the picture's own pixels, half a pixel each mm.
    const [from] = drawn;
    assert.ok(
      from && Math.abs((from[0] as number) - compared.area.x / 2) < 1e-9,
    );
    assert.deepEqual(shown, ["grey"]);
    assert.equal(
      await compareEngravings(
        async () => new Uint8Array(0),
        drawingKit(false).kit,
        picture,
        { mode: "grey" },
        ["grey"],
        tint,
        () => assert.fail("nothing is shown"),
      ),
      null,
    );
  });

  it("encodes pixels as PNG, or gives nothing where CanvasKit can't", () => {
    const { kit } = drawingKit();
    assert.deepEqual(
      pngOf(kit, flat(0, 1, 1), 1, 1),
      new Uint8Array([1, 2, 3]),
    );
    const failing = {
      ...kit,
      MakeImage: () => null,
    } as unknown as Kit;
    assert.equal(pngOf(failing, flat(0, 1, 1), 1, 1), null);
  });

  it("reads a picture once while its sliders engrave it again and again, unless it is very large", async () => {
    const { kit, drawn } = drawingKit();
    const dither = async (_pixels: Uint8Array, width: number, height: number) =>
      new Uint8Array(width * height * 4);
    await engravePictureBy(dither, kit, picture, { mode: "grey" });
    await engravePictureBy(dither, kit, picture, { mode: "grey", gamma: 2 });
    assert.equal(drawn.length, 1);
    // At other dots it reads it again.
    await engravePictureBy(dither, kit, picture, { mode: "grey" }, 10, 5000);
    assert.equal(drawn.length, 2);
    const huge = { ...picture, width: 201, height: 200 };
    assert.ok(201 * 200 * 100 > KEPT_PIXELS);
    await engravePictureBy(dither, kit, huge, { mode: "grey" });
    await engravePictureBy(dither, kit, huge, { mode: "grey" });
    assert.equal(drawn.length, 4);
  });
});

describe("a picture optimised for engraving", () => {
  it("stretches its greys to the whole range, and leaves one grey as it is", () => {
    const grey = Float32Array.from([100, 110, 120, 130, 140, 150]);
    assert.deepEqual(
      [...levelled(grey)].map(Math.round),
      [0, 51, 102, 153, 204, 255],
    );
    const flat = Float32Array.from([90, 90, 90]);
    assert.deepEqual([...levelled(flat)], [90, 90, 90]);
  });

  it("sharpens an edge, and nothing where the amount is none", () => {
    const edge = Float32Array.from([100, 100, 200, 200]);
    assert.deepEqual(
      [...sharpened(edge.slice(), 4, 1, 0)],
      [100, 100, 200, 200],
    );
    const sharp = sharpened(edge.slice(), 4, 1, 1);
    assert.ok((sharp[1] as number) < 100 && (sharp[2] as number) > 200);
    assert.ok([...sharp].every((value) => value >= 0 && value <= 255));
  });

  it("suits a laser on a light and on a dark material, and checks its numbers", () => {
    assert.deepEqual(engravingRaster(), {
      mode: "floyd-steinberg",
      levels: true,
      sharpen: 1,
      contrast: 15,
      gamma: 1.3,
    });
    assert.equal(engravingRaster("dark").invert, true);
    assert.equal(rasterProblem(engravingRaster("dark")), null);
    assert.match(
      String(rasterProblem({ mode: "grey", sharpen: 4 })),
      /sharpen is 0 to 3/,
    );
    assert.match(
      String(rasterProblem({ mode: "grey", levels: "yes" })),
      /levels/,
    );
    // The whole way: stretched and sharpened, then in dots.
    const rgba = new Uint8Array(4 * 4 * 4).map((_, at) =>
      at % 4 === 3 ? 255 : 90 + ((at >> 2) % 4) * 10,
    );
    const out = engrave(rgba, 4, 4, engravingRaster());
    assert.ok([...out].every((value) => value === 0 || value === 255));
  });
});

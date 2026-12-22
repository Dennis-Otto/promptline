import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  atPpi,
  encodedUrl,
  engravingStale,
  keepAtPpiEdit,
  keptAtPpi,
  keptPixels,
  MODEL_FROM,
  MOST_PPI_PIXELS,
  modelTiles,
  modelWorth,
  opaque,
  PICTURE_PPI,
  placedMm,
  ppiEdit,
  ppiOf,
  ppiPixels,
  ppiSize,
  ppiStale,
  ppiWay,
  type Resize,
} from "../src/shared/document/ppi.ts";
import { lanczosResized } from "../src/shared/document/sharp-upscale.ts";
import {
  objectSharpness,
  pictureSharpness,
  sharpnessPixels,
} from "../src/shared/document/sharpness.ts";
import { encodePng, type Pixels } from "../src/shared/png.ts";

/** A PNG of a size as a data URL, its pixels grey and opaque. */
const pngUrl = (width: number, height: number, alpha = 255) =>
  `data:image/png;base64,${Buffer.from(
    encodePng({
      width,
      height,
      rgba: new Uint8Array(width * height * 4).map((_, at) =>
        at % 4 === 3 ? alpha : 128,
      ),
    }),
  ).toString("base64")}`;

/** A picture of a size in mm, 25.4 mm wide and 12.7 mm high unless given. */
const picture = (extra: Partial<Picture> = {}): Picture =>
  ({
    id: "photo",
    name: "Photo",
    kind: "image",
    transform: [1, 0, 0, 1, 10, 10],
    style: DEFAULT_STYLE,
    process: null,
    width: 25.4,
    height: 12.7,
    src: pngUrl(4, 2),
    ...extra,
  }) as Picture;

/** A drawing that holds the objects on its first layer, engraved in raster. */
function drawing(...objects: DrawObject[]): Document {
  return applyAll(createDocument({ width: 300, height: 300, machine: "x1" }), [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: "engrave-raster" },
    },
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ]).document;
}

/** Pixels of a size, each the same colour, opaque unless given. */
const solid = (width: number, height: number, alpha = 255): Pixels => ({
  width,
  height,
  rgba: new Uint8Array(width * height * 4).map((_, at) =>
    at % 4 === 3 ? alpha : 100,
  ),
});

/** Lanczos on the page, as the worker of the window does it, and what it was asked. */
function resizer() {
  const asked: { width: number; height: number; sharpen: boolean }[] = [];
  const resize: Resize = async (pixels, width, height, sharpen) => {
    asked.push({ width, height, sharpen });
    return lanczosResized(pixels, width, height);
  };
  return { asked, resize };
}

describe("pictures at 500 pixels per inch of their size", () => {
  it("measures a picture along its own sides, as its transform scales it", () => {
    assert.deepEqual(placedMm(picture()), { width: 25.4, height: 12.7 });
    const turned = placedMm(picture({ transform: [0, 2, -4, 0, 0, 0] }));
    assert.deepEqual(turned, { width: 50.8, height: 50.8 });
  });

  it("gives the pixels of 500 per inch, at least one a side", () => {
    assert.equal(PICTURE_PPI, 500);
    assert.deepEqual(ppiSize(picture()), { width: 500, height: 250 });
    assert.deepEqual(ppiSize(picture({ width: 0.001, height: 0.001 })), {
      width: 1,
      height: 1,
    });
  });

  it("gives a picture too large for them as many as it may hold, in its proportions", () => {
    // 300 × 300 mm: 5906 × 5906 pixels, about 35 million, fewer than the most.
    assert.deepEqual(ppiSize(picture({ width: 300, height: 300 })), {
      width: 5906,
      height: 5906,
    });
    const huge = ppiSize(picture({ width: 1000, height: 500 }));
    assert.ok(huge.width * huge.height <= MOST_PPI_PIXELS * 1.001);
    assert.ok(Math.abs(huge.width / huge.height - 2) < 0.001);
  });

  it("reads the pixels per inch of a picture, the coarser way", () => {
    assert.equal(ppiOf(picture(), { width: 500, height: 250 }), 500);
    assert.equal(ppiOf(picture(), { width: 500, height: 100 }), 200);
  });

  it("takes pixels within one either way as those of 500 per inch", () => {
    assert.ok(atPpi(picture(), { width: 501, height: 249 }));
    assert.ok(!atPpi(picture(), { width: 502, height: 250 }));
    assert.ok(!atPpi(picture(), { width: 500, height: 248 }));
  });

  it("keeps 500 per inch where a picture has what it came as", () => {
    assert.ok(keptAtPpi(picture({ unscaled: pngUrl(4, 2) })));
    assert.ok(!keptAtPpi(picture()));
    assert.ok(!keptAtPpi(undefined));
    assert.ok(
      !keptAtPpi({
        id: "r",
        name: "R",
        kind: "rect",
        transform: [1, 0, 0, 1, 0, 0],
        style: DEFAULT_STYLE,
        process: null,
        width: 1,
        height: 1,
        cornerRadius: 0,
      } as DrawObject),
    );
  });

  it("lists the pictures that keep 500 per inch and have other pixels now", () => {
    const at500 = pngUrl(500, 250);
    const document = drawing(
      picture({ id: "coarse", unscaled: pngUrl(4, 2) }),
      picture({ id: "made", src: at500, unscaled: pngUrl(4, 2) }),
      picture({ id: "free" }),
      picture({
        id: "unread",
        src: "data:image/png;base64,AAAA",
        unscaled: pngUrl(4, 2),
      }),
      picture({
        id: "engraved",
        src: pngUrl(254, 127),
        original: at500,
        unscaled: pngUrl(4, 2),
      }),
    );
    const sizes = (src: string) =>
      src === "data:image/png;base64,AAAA"
        ? null
        : src === at500
          ? { width: 500, height: 250 }
          : { width: 4, height: 2 };
    assert.deepEqual(ppiStale(document, sizes), ["coarse"]);
    // Each picture is read once by a reader, as long as it stays the same picture.
    const read: string[] = [];
    const counted = (src: string) => {
      read.push(src);
      return sizes(src);
    };
    assert.deepEqual(ppiStale(document, counted), ["coarse"]);
    assert.equal(read.length, 4);
    assert.deepEqual(ppiStale(document, counted), ["coarse"]);
    assert.equal(read.length, 4);
    const moved = drawing(
      ...Object.values(document.objects).map((object) =>
        object.id === "made"
          ? ({ ...object, transform: [1, 0, 0, 1, 5, 0] } as DrawObject)
          : object,
      ),
    );
    assert.deepEqual(ppiStale(moved, counted), ["coarse"]);
    assert.deepEqual(read.slice(4), [at500]);
  });

  it("lists the engravings whose dots no longer lie as their lines say", () => {
    const came = pngUrl(4, 2);
    const DOTS = pngUrl(200, 100);
    const engraved = (id: string, extra: Partial<Picture> = {}) =>
      picture({
        id,
        width: 20,
        height: 10,
        original: came,
        src: DOTS,
        raster: { mode: "atkinson" },
        ...extra,
      });
    const document = drawing(
      engraved("as it lies"),
      engraved("to a pixel", { width: 20.1 }),
      engraved("larger", { width: 40, height: 20 }),
      engraved("flatter", { height: 5 }),
      engraved("other lines", { raster: { mode: "grey", linesPerMm: 20 } }),
      // Engraved again with its pixels, or by nothing that is still there.
      engraved("kept", { width: 40, unscaled: came }),
      picture({
        id: "came so",
        width: 40,
        src: DOTS,
        raster: { mode: "atkinson" },
      }),
      engraved("unread", { width: 40, src: "data:image/png;base64,AAAA" }),
      picture({ id: "photo", width: 40 }),
    );
    const read: string[] = [];
    const sizes = (src: string) => {
      read.push(src);
      return src === DOTS ? { width: 200, height: 100 } : null;
    };
    const stale = ["larger", "flatter", "other lines"];
    assert.deepEqual(engravingStale(document, sizes, 10), stale);
    // Where no machine is named, 10 lines per mm; and each picture is read once.
    assert.deepEqual(engravingStale(document, sizes, undefined), stale);
    assert.equal(read.length, 6);
    assert.deepEqual(engravingStale(document, sizes, 20), [
      "as it lies",
      "to a pixel",
      "larger",
      "flatter",
      "other lines",
    ]);
  });

  it("makes the new pixels of a step what a kept picture is made from", () => {
    const kept = picture({ unscaled: pngUrl(4, 2) });
    const cropped = pngUrl(3, 2);
    assert.deepEqual(keptPixels(kept, { src: cropped }), {
      src: cropped,
      unscaled: cropped,
    });
    // An engraving keeps the pixels as they came, as its original.
    const engraved = { src: pngUrl(2, 1), original: kept.src };
    assert.equal(keptPixels(kept, engraved), engraved);
    // What it is made from, named, stays as named; a move changes no pixels.
    const named = { src: cropped, unscaled: kept.unscaled };
    assert.equal(keptPixels(kept, named), named);
    const moved = { transform: [1, 0, 0, 1, 0, 0] };
    assert.equal(keptPixels(kept, moved), moved);
    // A picture that keeps no 500 per inch, and anything else, as asked.
    const free = { src: cropped };
    assert.equal(keptPixels(picture(), free), free);
  });

  it("applies that rule in every update of the drawing, and undoes it", () => {
    const unscaled = pngUrl(4, 2);
    const document = drawing(picture({ unscaled }));
    const cropped = pngUrl(3, 2);
    const applied = applyAll(document, [
      { type: "update-object", id: "photo", patch: { src: cropped } },
    ]);
    assert.equal((applied.document.objects.photo as Picture).unscaled, cropped);
    const undone = applyAll(applied.document, applied.inverses).document;
    assert.equal((undone.objects.photo as Picture).unscaled, unscaled);
    // A picture that keeps none gains none, nor takes a wrong one.
    const free = applyAll(drawing(picture()), [
      { type: "update-object", id: "photo", patch: { src: cropped } },
    ]).document;
    assert.equal((free.objects.photo as Picture).unscaled, undefined);
    assert.throws(
      () =>
        applyAll(document, [
          { type: "update-object", id: "photo", patch: { unscaled: "nope" } },
        ]),
      DocumentError,
    );
  });

  it("makes pixels larger by the model past a twentieth, else by Lanczos", () => {
    const own = { width: 100, height: 50 };
    assert.equal(ppiWay(own, own), "same");
    // The model only for a picture that prints colour: not for white or varnish alone.
    const passes = (...inks: string[]) =>
      ({
        passes: inks.map((ink) => ({ ink, mask: { start: "all" } })),
      }) as unknown as NonNullable<Picture["passes"]>;
    const placed = { id: "p" } as unknown as Picture;
    assert.equal(modelWorth(placed), true);
    assert.equal(modelWorth({ ...placed, passes: passes("color") }), true);
    assert.equal(
      modelWorth({ ...placed, passes: passes("varnish", "color-white") }),
      true,
    );
    assert.equal(
      modelWorth({ ...placed, passes: passes("white", "varnish", "relief") }),
      false,
    );
    assert.equal(
      modelWorth({
        ...placed,
        passes: {
          passes: [{ ink: "color", mask: { start: "all" }, hidden: true }],
        },
      }),
      false,
    );
    assert.equal(ppiWay(own, { width: 200, height: 100 }), "model");
    assert.equal(
      ppiWay(own, { width: 100 * MODEL_FROM, height: 50 }),
      "larger",
    );
    assert.equal(ppiWay(own, { width: 100, height: 51 }), "larger");
    assert.equal(ppiWay(own, { width: 50, height: 25 }), "smaller");
  });

  it("knows pixels that are all opaque", () => {
    assert.ok(opaque(solid(2, 2)));
    assert.ok(!opaque(solid(2, 2, 254)));
  });

  it("makes pixels four times larger by the model, tile by tile, opaque", async () => {
    const heard: [number, number][] = [];
    const made = await modelTiles(
      solid(3, 2),
      async (_, width, height) =>
        new Float32Array(width * 4 * height * 4 * 3).fill(0.5),
      (done, total) => heard.push([done, total]),
    );
    assert.equal(made?.width, 12);
    assert.equal(made?.height, 8);
    assert.deepEqual(
      [...(made as Pixels).rgba.slice(0, 4)],
      [128, 128, 128, 255],
    );
    assert.deepEqual(heard, [
      [0, 1],
      [1, 1],
    ]);
    assert.equal(await modelTiles(solid(3, 2), async () => null), null);
  });

  it("leaves pixels of the size as they are", async () => {
    const pixels = solid(4, 2);
    const { asked, resize } = resizer();
    assert.deepEqual(
      await ppiPixels(pixels, { width: 4, height: 2 }, { resize }),
      {
        pixels,
        method: "local",
      },
    );
    assert.deepEqual(asked, []);
  });

  it("makes them smaller by Lanczos alone, and larger by a little by Lanczos a little sharper", async () => {
    const { asked, resize } = resizer();
    const smaller = await ppiPixels(
      solid(8, 4),
      { width: 4, height: 2 },
      {
        resize,
        run: async () => null,
      },
    );
    assert.equal(smaller.method, "local");
    assert.equal(smaller.pixels.width, 4);
    await ppiPixels(solid(100, 50), { width: 102, height: 51 }, { resize });
    assert.deepEqual(asked, [
      { width: 4, height: 2, sharpen: false },
      { width: 102, height: 51, sharpen: true },
    ]);
  });

  it("makes them much larger by the model, then exactly the size by Lanczos", async () => {
    const { asked, resize } = resizer();
    const progress: number[] = [];
    const made = await ppiPixels(
      solid(3, 2),
      { width: 9, height: 6 },
      {
        resize,
        run: async (_, width, height) =>
          new Float32Array(width * 4 * height * 4 * 3).fill(1),
        progress: (done) => progress.push(done),
      },
    );
    assert.equal(made.method, "model");
    assert.equal(made.pixels.width, 9);
    assert.equal(made.larger?.width, 12);
    assert.deepEqual([...made.pixels.rgba.slice(0, 4)], [255, 255, 255, 255]);
    assert.deepEqual(asked, [{ width: 9, height: 6, sharpen: false }]);
    assert.deepEqual(progress, [0, 1]);
  });

  it("takes what the model made of the picture before, and keeps it whole", async () => {
    const { resize } = resizer();
    const larger = solid(12, 8);
    const made = await ppiPixels(
      solid(3, 2),
      { width: 6, height: 4 },
      {
        resize: async (pixels, width, height, sharpen) => {
          // The worker takes the pixels it gets.
          const out = await resize(pixels, width, height, sharpen);
          pixels.rgba.fill(0);
          return out;
        },
        larger,
      },
    );
    assert.equal(made.method, "model");
    assert.equal(made.larger, larger);
    assert.equal(larger.rgba[0], 100);
  });

  it("makes the alpha larger from the picture as it came", async () => {
    const { resize } = resizer();
    const made = await ppiPixels(
      solid(3, 2, 0),
      { width: 9, height: 6 },
      {
        resize,
        larger: solid(12, 8),
      },
    );
    assert.equal(made.pixels.rgba[3], 0);
    assert.equal(made.pixels.rgba[0], 100);
  });

  it("makes them larger by Lanczos where the model fails or can't come", async () => {
    const { asked, resize } = resizer();
    const failed = await ppiPixels(
      solid(3, 2),
      { width: 9, height: 6 },
      {
        resize,
        run: async () => null,
      },
    );
    assert.equal(failed.method, "local");
    assert.equal(failed.larger, undefined);
    await ppiPixels(solid(3, 2), { width: 9, height: 6 }, { resize });
    assert.deepEqual(asked, [
      { width: 9, height: 6, sharpen: true },
      { width: 9, height: 6, sharpen: true },
    ]);
  });

  it("keeps a picture at 500 per inch from now on in one step, from its pixels before an engraving", () => {
    const original = pngUrl(4, 2);
    const document = drawing(
      picture({
        src: pngUrl(2, 1),
        original,
        raster: { mode: "grey" },
      } as Partial<Picture>),
      picture({ id: "kept", unscaled: original }),
    );
    assert.deepEqual(keepAtPpiEdit(document, "photo"), {
      label: "Bring Photo to 500 PPI",
      operations: [
        { type: "update-object", id: "photo", patch: { unscaled: original } },
      ],
    });
    assert.equal(keepAtPpiEdit(document, "kept"), null);
    assert.equal(keepAtPpiEdit(document, "layer-1"), null);
    const plain = drawing(picture());
    assert.deepEqual(keepAtPpiEdit(plain, "photo")?.operations, [
      {
        type: "update-object",
        id: "photo",
        patch: { unscaled: picture().src },
      },
    ]);
  });

  it("encodes bytes as a data URL, a large picture in pieces", () => {
    assert.equal(
      encodedUrl(new Uint8Array([1, 2, 3]), "image/jpeg"),
      "data:image/jpeg;base64,AQID",
    );
    const large = new Uint8Array(0x8000 * 2 + 5).fill(7);
    assert.equal(
      Buffer.from(
        encodedUrl(large, "image/png").split(",")[1] as string,
        "base64",
      ).length,
      large.length,
    );
  });

  it("gives a picture its new pixels in a step, engraved again where it is engraved", () => {
    const unscaled = pngUrl(4, 2);
    const made = pngUrl(500, 250);
    const engraved = pngUrl(254, 127);
    const document = drawing(
      picture({ id: "plain", unscaled }),
      picture({
        id: "engraved",
        unscaled,
        raster: { mode: "grey" },
      } as Partial<Picture>),
      picture({ id: "free" }),
    );
    assert.deepEqual(ppiEdit(document, "plain", made, null, false), {
      label: "Bring Photo to 500 PPI",
      operations: [
        {
          type: "update-object",
          id: "plain",
          patch: { src: made, original: undefined, unscaled },
        },
      ],
    });
    const sharp = ppiEdit(document, "engraved", made, engraved, true) as {
      label: string;
      operations: Operation[];
    };
    assert.equal(sharp.label, "Make Photo sharp at 500 PPI");
    assert.deepEqual((sharp.operations[0] as { patch: unknown }).patch, {
      src: engraved,
      original: made,
      unscaled,
    });
    // Applied, what it is made from stays.
    const after = applyAll(document, sharp.operations).document;
    assert.equal((after.objects.engraved as Picture).unscaled, unscaled);
    // An engraved one that the page couldn't engrave keeps its engraving.
    assert.equal(ppiEdit(document, "engraved", made, null, false), null);
    assert.equal(ppiEdit(document, "free", made, null, false), null);
    assert.equal(ppiEdit(document, "layer-1", made, null, false), null);
  });
});

describe("how sharp a picture that keeps 500 per inch is", () => {
  it("aims a generated picture at 500 per inch", () => {
    const generated = picture({
      generated: { prompt: "a fox", provider: "chatgpt" },
    });
    assert.deepEqual(
      pictureSharpness(drawing(generated), generated, "engrave-raster", {
        width: 300,
        height: 150,
      }),
      { dpi: 300, needed: 500, coarse: true, factor: 2, print: false },
    );
  });

  it("judges a picture that keeps 500 per inch by the pixels that it gets", () => {
    const kept = picture({ unscaled: pngUrl(4, 2) });
    assert.deepEqual(sharpnessPixels(kept), { width: 500, height: 250 });
    assert.equal(sharpnessPixels(picture())?.width, 4);
    assert.equal(objectSharpness(drawing(kept), "photo")?.coarse, false);
  });
});

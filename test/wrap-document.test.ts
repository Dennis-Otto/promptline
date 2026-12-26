import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { unzipSync } from "fflate";
import {
  clearedPicture,
  engravePicture,
  pngOf,
} from "../src/renderer/canvas/engrave.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import {
  type PictureTools,
  pictureWorkDone,
} from "../src/renderer/picture-work.ts";
import { clearedBackground } from "../src/shared/document/background.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { cupArtboard } from "../src/shared/document/cup.ts";
import { engrave } from "../src/shared/document/dither.ts";
import { firstFreeName } from "../src/shared/document/free-name.ts";
import {
  checkObject,
  createDocument,
  type Document,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { placedSize } from "../src/shared/document/pass-look.ts";
import {
  keptPassMask,
  passMask,
  pickedPixels,
} from "../src/shared/document/pass-mask.ts";
import {
  lanczosResized,
  unsharp,
} from "../src/shared/document/sharp-upscale.ts";
import { wrapItems } from "../src/shared/document/wrap-check.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { decodePng, type Pixels } from "../src/shared/png.ts";
import { columnsOf } from "../src/shared/wrap/pixels.ts";
import { drawn, hills } from "./wrap-pixels.ts";

const require = createRequire(import.meta.url);
const init = require("canvaskit-wasm") as (options: {
  locateFile(file: string): string;
}) => Promise<Kit>;
const kit = await init({
  locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`),
});

const urlOf = (bytes: Uint8Array) =>
  `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
const pixelsOf = (url: string | null | undefined) =>
  decodePng(
    new Uint8Array(
      Buffer.from(
        (url as string).slice((url as string).indexOf(",") + 1),
        "base64",
      ),
    ),
  ) as Pixels;

/** What a picture has of its own here; no `wraps` is one that ends at its edges. */
type Extra = Partial<Omit<Picture, "wraps">> & { wraps?: true | undefined };

/** A picture of pixels that goes round a cup, 10 pixels per mm. */
function round(pixels: Pixels, extra: Extra = {}): Picture {
  return {
    id: "round",
    kind: "image",
    name: "Muster",
    transform: [1, 0, 0, 1, 0, 0],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: pixels.width / 10,
    height: pixels.height / 10,
    src: urlOf(
      pngOf(kit, pixels.rgba, pixels.width, pixels.height) as Uint8Array,
    ),
    wraps: true,
    ...extra,
  } as Picture;
}

/** A drawing round a cup of 80 mm with a picture that goes round it. */
function drawing(extra: Extra = {}, cup = {}): Document {
  const artboard = cupArtboard(
    { top: 80, bottom: 80, handle: 0, ...cup },
    90,
    "o1-rotary",
  );
  const document = applyAll(createDocument(), [
    { type: "set-artboard", artboard },
  ]).document;
  const layer = document.layers[0]?.id as string;
  return applyAll(document, [
    { type: "update-layer", id: layer, patch: { process: "print-and-cut" } },
    {
      type: "add-object",
      layer,
      index: 0,
      object: round(hills(40, 12), {
        width: artboard.width,
        height: artboard.height,
        ...extra,
      }),
    },
  ]).document;
}

describe("a picture that goes round, in the document", () => {
  it("says so in the project, where it was generated too, and nothing else than true", () => {
    const document = drawing({
      generated: { prompt: "Hügel", provider: "chatgpt", wraps: true },
    });
    const picture = document.objects.round as Picture;
    assert.equal(picture.wraps, true);
    assert.equal(picture.generated?.wraps, true);
    assert.throws(
      () => checkObject({ ...picture, wraps: false } as never),
      /goes all the way round a cup is true, or left out/,
    );
    assert.throws(
      () =>
        checkObject({
          ...picture,
          generated: { prompt: "Hügel", provider: "chatgpt", wraps: 1 },
        } as never),
      /whether it goes all the way round a cup/,
    );
    // A step may take it away, as where another picture comes in its place.
    const plain = applyAll(document, [
      { type: "update-object", id: "round", patch: { wraps: undefined } },
    ]).document;
    assert.equal((plain.objects.round as Picture).wraps, undefined);
  });

  it("names a new object as no other is named", () => {
    const document = applyAll(drawing({ name: "Rundum" }), [
      { type: "add-group", group: { id: "all", name: "Satz" } },
      { type: "update-object", id: "round", patch: { group: "all" } },
    ]).document;
    assert.equal(firstFreeName(document, "Rundum"), "Rundum 2");
    assert.equal(firstFreeName(document, "Satz"), "Satz 2");
    assert.equal(firstFreeName(document, "Muster"), "Muster");
  });

  it("is checked for ends that leave a gap or lie over each other", () => {
    const kinds = (document: Document) =>
      checkDocument(document)
        .filter(({ kind }) => kind.startsWith("wrap-"))
        .map(({ kind, size }) => [kind, size]);
    const width = drawing().artboard.width;
    assert.deepEqual(kinds(drawing()), []);
    assert.deepEqual(kinds(drawing({ width: width - 2 })), [["wrap-gap", 2]]);
    assert.deepEqual(kinds(drawing({ width: width + 0.5 })), [
      ["wrap-overlap", 0.5],
    ]);
    // Nor a picture that doesn't go round, nor one on a layer that is hidden, nor flat.
    assert.deepEqual(kinds(drawing({ width: 40, wraps: undefined })), []);
    const short = drawing({ width: width - 2 });
    const hidden = applyAll(short, [
      {
        type: "update-layer",
        id: short.layers[0]?.id as string,
        patch: { visible: false },
      },
    ]).document;
    assert.deepEqual(wrapItems(hidden), []);
    const flat = applyAll(short, [
      { type: "set-artboard", artboard: { width: 300, height: 300 } },
    ]).document;
    assert.deepEqual(wrapItems(flat), []);
  });

  it("goes to xTool Studio as wide as it is, also round a cup that tapers", () => {
    const corrected = (wraps: true | undefined) => {
      const { bytes } = documentXs(
        drawing({ wraps }, { bottom: 60 }),
        "Muster",
        1000,
        () => "00000000-0000-4000-8000-000000000000",
      );
      const files = unzipSync(bytes);
      const { profiles } = JSON.parse(
        Buffer.from(files["profiles.json"] as Uint8Array).toString(),
      ) as {
        profiles: Record<string, { values: { imageCorrection?: boolean } }>;
      };
      return Object.values(profiles).map((each) => each.values.imageCorrection);
    };
    assert.deepEqual(corrected(undefined), [true]);
    assert.deepEqual(corrected(true), [false]);
  });
});

describe("what makes the pixels of a picture that goes round anew", () => {
  it("clears its background round and round, from its top and its bottom alone", () => {
    // A white bay that only reaches the top past the ends, and a dark left and right edge.
    const picture = drawn(12, 8, (x, y) =>
      y === 0 || y === 7 || (x === 11 && y < 4) || (x === 0 && y === 3)
        ? [255, 255, 255]
        : [20, 60, 40],
    );
    const alpha = (made: ReturnType<typeof clearedBackground>) =>
      made?.rgba[3 * 12 * 4 + 3];
    assert.equal(
      alpha(clearedBackground(picture.rgba, 12, 8, undefined, true)),
      0,
    );
    // Tall and dark at its sides: they are no edge, so the white above and below is found.
    const tall = drawn(12, 40, (_x, y) =>
      y === 0 || y === 39 ? [255, 255, 255] : [20, 60, 40],
    );
    const above = (wraps: boolean) =>
      clearedBackground(tall.rgba, 12, 40, undefined, wraps)?.rgba[3];
    assert.equal(above(true), 0);
    assert.notEqual(above(false), 0);
    // From the left end to the right one as well.
    const other = drawn(12, 8, (x, y) =>
      y === 0 || y === 7 || (x === 0 && y < 4) || (x === 11 && y === 3)
        ? [255, 255, 255]
        : [20, 60, 40],
    );
    const made = clearedBackground(other.rgba, 12, 8, undefined, true);
    assert.equal(made?.rgba[(3 * 12 + 11) * 4 + 3], 0);
    // The picture of the canvas does so by itself.
    assert.ok(clearedPicture(kit, round(picture), 0.12, 1));
  });

  it("makes the white of a print run on over the ends", () => {
    const flat = { width: 6, height: 1 } as const;
    const size = { ...flat, wraps: true } as const;
    const row = (mask: Uint8Array, places: readonly number[]) =>
      places.map((x) => mask[5 * 60 + x]);
    // A clear stripe at the right end keeps the white from it on both of its sides.
    const striped = drawn(60, 10, (x) =>
      x > 56 ? [0, 0, 0, 0] : [20, 60, 40],
    );
    const recipe = { start: "printed", grow: -0.3 } as const;
    const places = [0, 1, 4, 52, 55, 58];
    assert.deepEqual(
      row(passMask(striped, size, recipe), places),
      [0, 0, 1, 1, 0, 0],
    );
    // Dark all round, the white has no edge there, where a picture that ends has two.
    const dark = drawn(60, 10, () => [20, 60, 40]);
    assert.deepEqual(row(passMask(dark, size, recipe), [0, 59]), [1, 1]);
    assert.deepEqual(row(passMask(dark, flat, recipe), [0, 59]), [0, 0]);
    // Holes and specks as well, whatever the recipe leaves out.
    const holes = { start: "printed", fillHoles: 1 } as const;
    assert.equal(passMask(striped, size, holes)[5 * 60 + 20], 1);
    // Without anything that reaches past the ends, the mask is made as it is.
    assert.deepEqual(
      row(passMask(striped, size, { start: "all" }), places),
      [1, 1, 1, 1, 1, 0],
    );
    // What is kept for a picture that ends isn't taken for one that goes round.
    const kept = keptPassMask(striped, size, recipe);
    assert.equal(keptPassMask(striped, size, recipe), kept);
    assert.notEqual(keptPassMask(striped, flat, recipe), kept);
  });

  it("picks a colour over the ends", () => {
    const picture = drawn(10, 1, (x) =>
      x < 2 || x > 7 ? [200, 0, 0] : [0, 0, 200],
    );
    const pick = {
      x: 0,
      y: 0,
      color: "#c80000",
      tolerance: 5,
      connected: true,
    };
    const count = (mask: Uint8Array) =>
      mask.reduce((sum, each) => sum + each, 0);
    assert.equal(count(pickedPixels(picture, pick, true)), 4);
    assert.equal(count(pickedPixels(picture, pick)), 2);
    const last = { ...pick, x: 0.95 };
    assert.equal(count(pickedPixels(picture, last, true)), 4);
  });

  it("runs the dots of an engraving on over the ends", () => {
    const grey = drawn(130, 60, () => [128, 128, 128]);
    // The screen of a halftone fits the width without a rest.
    const dots = (wraps?: true) =>
      engrave(grey.rgba, 130, 60, {
        mode: "halftone",
        cell: 0.7,
        ...(wraps ? { wraps } : {}),
      });
    const spread = (rgba: Uint8Array) => {
      // How many dark pixels lie in each strip as wide as a dot, over the ends too.
      const turned = columnsOf({ width: 130, height: 60, rgba }, -10, 20);
      let dark = 0;
      for (let at = 3; at < turned.rgba.length; at += 4) {
        dark += (turned.rgba[at] as number) > 0 ? 1 : 0;
      }
      return dark / (turned.rgba.length / 4);
    };
    assert.ok(Math.abs(spread(dots(true)) - 0.5) < 0.12);
    assert.notDeepEqual(dots(true), dots());
    const lines = engrave(grey.rgba, 130, 60, {
      mode: "halftone",
      linesPerMm: 5,
      wraps: true,
    });
    assert.equal(lines.length, 130 * 60 * 4);
    // A sharpened edge at the ends takes them for no edge.
    const light = drawn(40, 4, (x) =>
      x < 20 ? [90, 90, 90] : [160, 160, 160],
    );
    const sharp = (wraps?: true) =>
      engrave(light.rgba, 40, 4, {
        mode: "grey",
        sharpen: 1,
        ...(wraps ? { wraps } : {}),
      });
    assert.notEqual(sharp(true)[3], sharp()[3]);
    // The canvas engraves a picture that goes round so.
    const picture = round(hills(60, 20));
    const raster = { mode: "floyd-steinberg" } as const;
    assert.notEqual(
      engravePicture(kit, picture, raster),
      engravePicture(kit, round(hills(60, 20), { wraps: undefined }), raster),
    );
    assert.deepEqual(placedSize(picture), { width: 6, height: 2, wraps: true });
  });

  it("makes it larger, and brings it to 500 PPI, with what lies beyond its ends in view", async () => {
    const tools: PictureTools = {
      kit,
      decode: async (src) => pixelsOf(src),
      resize: async (pixels, width, height, sharpen) => {
        const made = lanczosResized(pixels, width, height);
        return sharpen ? unsharp(made) : made;
      },
      encode: async (pixels) => ({
        bytes: pngOf(
          kit,
          pixels.rgba,
          pixels.width,
          pixels.height,
        ) as Uint8Array,
        type: "image/png",
      }),
      run: undefined,
      progress: () => {},
    } as PictureTools;
    // Left as light as right is dark: an edge at the ends would be sharpened to one side alone.
    const steep = drawn(80, 20, (x) => {
      const value = 60 + (150 * x) / 80;
      return [value, value, value];
    });
    const picture = round(steep);
    const larger = (wraps: true | undefined) =>
      pictureWorkDone(
        {
          kind: "upscale",
          picture: round(steep, { wraps }),
          factor: 2,
          model: false,
          lines: 10,
        },
        tools,
      );
    const joined = pixelsOf((await larger(true))?.src);
    const ended = pixelsOf((await larger(undefined))?.src);
    assert.deepEqual([joined.width, joined.height], [160, 40]);
    // Next to the light right end, the left one is made anew by it.
    assert.notEqual(joined.rgba[20 * 160 * 4], ended.rgba[20 * 160 * 4]);
    const brought = await pictureWorkDone(
      {
        kind: "ppi",
        picture: { ...picture, unscaled: picture.src },
        width: 158,
        height: 39,
        model: false,
        larger: undefined,
        lines: 10,
      },
      tools,
    );
    const exact = pixelsOf(brought?.src);
    assert.deepEqual([exact.width, exact.height], [158, 39]);
  });
});

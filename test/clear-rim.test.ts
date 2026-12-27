import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { PictureJobs } from "../src/main/picture-jobs.ts";
import { withoutRim } from "../src/main/without-rim.ts";
import {
  mayHaveRim,
  pixelsIn,
  shownBox,
  trimmedPng,
} from "../src/shared/clear-rim.ts";
import { boxArea, frameMatters } from "../src/shared/document/frame-matters.ts";
import { History } from "../src/shared/document/history.ts";
import {
  dataUrlOf,
  pictureMm,
  pictureSize,
} from "../src/shared/document/image.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { decodePng, encodePng, type Pixels } from "../src/shared/png.ts";

/** Clear pixels with a box of red in them, whose alpha is given. */
function motif(
  width: number,
  height: number,
  [x, y, across, down]: readonly [number, number, number, number],
  alpha = 255,
): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let row = y; row < y + down; row += 1) {
    for (let column = x; column < x + across; column += 1) {
      rgba.set([200, 10, 10, alpha], (row * width + column) * 4);
    }
  }
  return { width, height, rgba };
}

/** A chunk of a PNG, whose checksum nobody reads. */
const chunk = (name: string, data: readonly number[]) => [
  ...[0, 0, data.length >> 8, data.length & 255],
  ...[...name].map((letter) => letter.charCodeAt(0)),
  ...data,
  ...[0, 0, 0, 0],
];

/** A PNG with chunks after its header. */
const withChunks = (png: Uint8Array, ...chunks: readonly number[][]) =>
  Uint8Array.from([
    ...png.subarray(0, 33),
    ...chunks.flat(),
    ...png.subarray(33),
  ]);

describe("the clear rim round what a picture shows", () => {
  it("is found on each side, a haze that nobody sees within it", () => {
    assert.deepEqual(shownBox(motif(40, 20, [10, 4, 12, 6])), {
      x: 10,
      y: 4,
      width: 12,
      height: 6,
    });
    // At one side alone, the first and the last row and column too.
    for (const box of [
      [0, 0, 30, 20],
      [10, 0, 30, 20],
      [0, 0, 40, 10],
      [0, 5, 40, 15],
    ] as const) {
      const [x, y, width, height] = box;
      assert.deepEqual(shownBox(motif(40, 20, box)), { x, y, width, height });
    }
    const hazy = motif(40, 20, [10, 4, 12, 6]);
    hazy.rgba[3] = 7;
    assert.equal(shownBox(hazy)?.x, 10);
    hazy.rgba[3] = 8;
    assert.equal(shownBox(hazy)?.x, 0);
    // A shape whose rows reach to other sides: the widest of all.
    const steps = motif(40, 20, [10, 4, 12, 6]);
    steps.rgba[(6 * 40 + 5) * 4 + 3] = 255;
    steps.rgba[(9 * 40 + 30) * 4 + 3] = 255;
    assert.deepEqual(shownBox(steps), { x: 5, y: 4, width: 26, height: 6 });
  });

  it("is none where the picture fills its frame, nearly so, or shows nothing", () => {
    assert.equal(shownBox(motif(40, 20, [0, 0, 40, 20])), null);
    assert.equal(shownBox(motif(200, 200, [1, 1, 198, 198])), null);
    assert.equal(shownBox(motif(200, 200, [2, 2, 196, 196]))?.x, 2);
    assert.equal(shownBox(motif(40, 20, [0, 0, 0, 0])), null);
  });

  it("goes with its pixels, the others as they were", () => {
    const pixels = motif(6, 4, [2, 1, 3, 2]);
    pixels.rgba.set([1, 2, 3, 128], (1 * 6 + 3) * 4);
    const cut = pixelsIn(pixels, { x: 2, y: 1, width: 3, height: 2 });
    assert.deepEqual([cut.width, cut.height], [3, 2]);
    assert.deepEqual([...cut.rgba.subarray(4, 8)], [1, 2, 3, 128]);
    assert.deepEqual([...cut.rgba.subarray(20, 24)], [200, 10, 10, 255]);
  });

  it("goes from a PNG, whose colours and density stay", () => {
    const profile = chunk("iCCP", [115, 0, 0, 1]);
    // 254 pixels per inch, ten a mm.
    const density = chunk("pHYs", [0, 0, 39, 16, 0, 0, 39, 16, 1]);
    const png = withChunks(
      encodePng(motif(40, 20, [10, 4, 12, 6], 200)),
      profile,
      chunk("tEXt", [65, 0, 66]),
      density,
    );
    const trimmed = trimmedPng(png);
    assert.ok(trimmed);
    assert.deepEqual(
      { ...trimmed, png: null },
      {
        png: null,
        box: { x: 10, y: 4, width: 12, height: 6 },
        width: 40,
        height: 20,
      },
    );
    assert.deepEqual(
      [...trimmed.png.subarray(33, 33 + profile.length + density.length)],
      [...profile, ...density],
    );
    assert.deepEqual(decodePng(trimmed.png), motif(12, 6, [0, 0, 12, 6], 200));
    const size = pictureSize(trimmed.png);
    assert.ok(size);
    assert.deepEqual(pictureMm(size), { width: 1.2, height: 0.6 });
    // Nothing goes where there is no rim, or the pixels can't be read.
    assert.equal(trimmedPng(encodePng(motif(4, 4, [0, 0, 4, 4], 200))), null);
    assert.equal(trimmedPng(png.subarray(0, 60)), null);
    // A JPEG has no clear rim, and nobody reads its pixels for it.
    assert.equal(trimmedPng(Uint8Array.of(255, 216, 255)), null);
  });

  it("can be only in a PNG with an alpha channel or clear colours, which its head says", () => {
    const clear = encodePng(motif(4, 4, [1, 1, 2, 2]));
    const kind = (type: number, ...chunks: readonly number[][]) => {
      const png = withChunks(clear, ...chunks);
      png[25] = type;
      return mayHaveRim(png);
    };
    assert.equal(kind(6), true);
    assert.equal(kind(2), false);
    assert.equal(kind(3), false);
    assert.equal(kind(3, chunk("tRNS", [0])), true);
    assert.equal(kind(4), true);
    // A profile of grey is wrong for what Promptline writes.
    assert.equal(kind(4, chunk("iCCP", [0])), false);
    assert.equal(mayHaveRim(Uint8Array.of(255, 216, 255)), false);
  });
});

/** A picture of 40 × 20 mm on a document. */
const photo: Picture = {
  id: "photo",
  kind: "image",
  name: "Muster",
  transform: [1, 0, 0, 1, 10, 10],
  style: DEFAULT_STYLE,
  process: null,
  width: 40,
  height: 20,
  src: dataUrlOf(encodePng(motif(40, 20, [10, 4, 12, 6])), "image/png"),
};
const withPicture = (picture: Picture = photo): Document =>
  applyAll(createDocument({ width: 200, height: 100 }), [
    { type: "add-object", layer: "layer-1", index: 0, object: picture },
  ]).document;

describe("the frame of a picture", () => {
  it("means nothing of its own unless something else goes by it", () => {
    const document = withPicture();
    assert.equal(frameMatters(document, photo), false);
    assert.equal(frameMatters(document, {}), false);
    const frame = {
      part: "tag",
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      box: { width: 10, height: 10 },
    };
    for (const with_ of [
      { clip: "tag" },
      { bleed: 1 },
      { passes: { passes: [] } },
      { model: {} },
      { depth: { from: "other" } },
      { crystal: { form: "flat" } },
      { generated: { prompt: "a fox", provider: "chatgpt", frame } },
      { formulas: { width: "wide" } },
      { follows: { id: "side", side: 0, at: 0.5 } },
      { centres: { id: "other" } },
      { wraps: true },
      { generated: { prompt: "a fox", provider: "chatgpt", wraps: true } },
    ]) {
      assert.equal(
        frameMatters(document, { ...photo, ...with_ } as unknown as Picture),
        true,
        Object.keys(with_)[0],
      );
    }
  });

  it("means something round a cup, and where another object or marks keep to it", () => {
    const document = withPicture();
    const { artboard } = document;
    for (const round of [
      { ...artboard, cup: { top: 80, bottom: 80, handle: 0 } },
      { ...artboard, machine: "o1-rotary" },
    ]) {
      assert.equal(frameMatters({ ...document, artboard: round }, photo), true);
    }
    const hole = applyAll(document, [
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: {
          id: "hole",
          kind: "ellipse",
          name: "Hole",
          transform: [1, 0, 0, 1, 30, 20],
          style: DEFAULT_STYLE,
          process: null,
          radiusX: 2,
          radiusY: 2,
          centres: { id: "photo" },
        },
      },
    ]).document;
    assert.equal(frameMatters(hole, photo), true);
    const group = { id: "g", name: "Marks" };
    for (const [marks, matters] of [
      [{ frames: ["photo"] }, true],
      [{ frames: ["other"] }, false],
      [undefined, false],
    ] as const) {
      const groups = { g: { ...group, ...(marks ? { marks } : {}) } };
      assert.equal(frameMatters({ ...document, groups }, photo), matters);
    }
  });

  it("gives a box of its pixels in its own mm", () => {
    assert.deepEqual(
      boxArea(
        { width: 80, height: 10 },
        { x: 10, y: 4, width: 12, height: 6 },
        { width: 40, height: 20 },
      ),
      { x: 20, y: 2, width: 24, height: 3 },
    );
  });
});

const fox = encodePng(motif(400, 200, [100, 40, 120, 60]));
const opaque = encodePng(motif(40, 20, [0, 0, 40, 20]));

/** To a tenth of a mm, as the density of a file gives its size in rounded mm. */
const near = (values: readonly unknown[]) =>
  values.map((value) => Math.round((value as number) * 10) / 10);

/** A workspace whose chat has pictures by their paths, and its tools. */
function chat(
  files: Readonly<Record<string, Uint8Array>>,
  more: Partial<Workspace> = {},
) {
  const space: Workspace = {
    history: new History(withPicture()),
    client: "Test agent",
    changed: () => {},
    attachment: (file) => {
      const bytes = files[file];
      if (!bytes) {
        throw new Error(`No file ${file}.`);
      }
      return bytes;
    },
    ...more,
  };
  const call = async (name: string, args: Record<string, unknown>) =>
    (await TOOLS.find((each) => each.name === name)?.run(
      space,
      args as never,
    )) as Record<string, unknown> & { id: string };
  const picture = (id: string) => space.history.document.objects[id] as Picture;
  return { space, call, picture };
}

describe("a picture placed by what it shows", () => {
  it("takes the size and the place that were asked, without its clear rim", async () => {
    const { call, picture, space } = chat({
      "fox.png": fox,
      "photo.png": opaque,
    });
    const placed = await call("add_picture", {
      file: "fox.png",
      x: 20,
      y: 30,
      width: 100,
    });
    assert.equal(placed.rim, "cut off");
    assert.deepEqual(near([placed.width, placed.height]), [100, 50]);
    const { src, transform, width, height } = picture(placed.id);
    assert.deepEqual([width, height], [placed.width, placed.height]);
    assert.deepEqual(transform, [1, 0, 0, 1, 20, 30]);
    assert.deepEqual(
      decodePng(Buffer.from(src.slice(src.indexOf(",") + 1), "base64")),
      motif(120, 60, [0, 0, 120, 60]),
    );
    // One without a rim comes as it is, and so does any with keep_rim.
    const whole = await call("add_picture", { file: "photo.png", x: 0, y: 0 });
    assert.equal("rim" in whole, false);
    assert.equal(picture(whole.id).src, dataUrlOf(opaque, "image/png"));
    const kept = await call("add_picture", {
      file: "fox.png",
      x: 0,
      y: 0,
      width: 100,
      name: "Whole",
      keep_rim: true,
    });
    assert.equal(kept.rim, undefined);
    assert.deepEqual(near([kept.width, kept.height]), [100, 50]);
    assert.equal(picture(kept.id).src, dataUrlOf(fox, "image/png"));
    // And one on a drawing that goes round a cup.
    const { document } = space.history;
    const cup = { top: 80, bottom: 80, handle: 0 };
    const round = { ...document, artboard: { ...document.artboard, cup } };
    assert.deepEqual(await withoutRim(undefined, round, fox, {}), {
      bytes: fox,
    });
    // One that looks as if it had a rim, and has none.
    const full = encodePng(motif(40, 20, [0, 0, 40, 20], 200));
    assert.deepEqual(await withoutRim(undefined, document, full, {}), {
      bytes: full,
    });
  });

  it("takes the place of another as wide as that was, by what it shows", async () => {
    const { call, picture } = chat({ "fox.png": fox });
    await call("replace_picture", { id: "photo", file: "fox.png" });
    const { width, height, src, transform } = picture("photo");
    assert.deepEqual(near([width, height]), [40, 20]);
    assert.deepEqual(transform, photo.transform);
    assert.notEqual(src, dataUrlOf(fox, "image/png"));
    // One that was made to go round a cup keeps its frame, whose ends meet.
    const round = chat(
      { "fox.png": fox },
      { origin: () => ({ prompt: "a fox", provider: "chatgpt", wraps: true }) },
    );
    await round.call("replace_picture", { id: "photo", file: "fox.png" });
    assert.equal(round.picture("photo").src, dataUrlOf(fox, "image/png"));
  });

  it("fits into the place that generate_pictures held for it, in its middle", async () => {
    const tall = encodePng(motif(200, 200, [80, 20, 40, 160]));
    const jobs = new PictureJobs(() => {});
    const { call, picture, space } = chat(
      { "/codex/tall.png": tall, "/codex/broken.png": Uint8Array.of(1, 2, 3) },
      {
        pictureJobs: jobs,
        origin: () => ({ prompt: "a fox", provider: "chatgpt" }),
        generate: async (prompt, _count, _from, _framed, options) => {
          const [name] = prompt.split("\n");
          const files = [`/codex/${name}.png`];
          options?.run?.landed(files);
          return { files };
        },
      },
    );
    const { job, placeholder } = await call("generate_pictures", {
      prompt: "tall",
      place: { x: 10, y: 20, width: 80 },
    });
    await jobs.wait(job as string);
    const placed = picture(placeholder as string);
    // Four times as high as wide, in the square of 80 mm.
    assert.deepEqual(near([placed.width, placed.height]), [20, 80]);
    assert.deepEqual(near(placed.transform), [1, 0, 0, 1, 40, 20]);
    // It keeps 500 pixels per inch from what it shows.
    assert.equal(placed.unscaled, placed.src);
    assert.notEqual(placed.src, dataUrlOf(tall, "image/png"));
    // Without a place, nothing is read of it; one that can't be read says so as it is placed.
    const free = await call("generate_pictures", { prompt: "tall" });
    assert.deepEqual(await jobs.wait(free.job as string), {
      files: ["/codex/tall.png"],
    });
    const broken = await call("generate_pictures", {
      prompt: "broken",
      place: { x: 10, y: 20, width: 80 },
    });
    assert.deepEqual(await jobs.wait(broken.job as string), {
      files: ["/codex/broken.png"],
    });
    assert.equal(picture(broken.placeholder as string).width, 80);
    // Round a cup, the whole picture takes the place, as wide as it is.
    const { document } = space.history;
    const cup = { top: 80, bottom: 80, handle: 0 };
    const round = chat(
      { "/codex/tall.png": tall },
      {
        history: new History({
          ...document,
          artboard: { ...document.artboard, cup },
        }),
        generate: async () => ({ files: ["/codex/tall.png"] }),
      },
    );
    const whole = await round.call("generate_pictures", {
      prompt: "tall",
      place: { x: 10, y: 20, width: 80 },
    });
    const { width, height, src } = round.picture(whole.placeholder as string);
    assert.deepEqual([width, height], [80, 80]);
    assert.equal(src, dataUrlOf(tall, "image/png"));
  });
});

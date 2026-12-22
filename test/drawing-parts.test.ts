/**
 * A drawing in parts with CanvasKit itself, loaded into Node: a part of the objects a
 * frame, over the picture of those before, until all are drawn, draws the very pixels of
 * the drawing at once; and a zoom, a step or another surface on the way begins it anew,
 * while what showed before stays until as much shows again.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import {
  type Drawn,
  drawDocument,
  drawingRun,
  LIGHT,
} from "../src/renderer/canvas/draw.ts";
import type { CanvasKit, Surface } from "../src/renderer/canvas/kit.ts";
import { Parts } from "../src/renderer/canvas/parts.ts";
import { drawScene, Scenes } from "../src/renderer/canvas/scene.ts";
import type { View } from "../src/renderer/canvas/view.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
} from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";

const require = createRequire(import.meta.url);
const kit = await (
  require("canvaskit-wasm") as (options: {
    locateFile(file: string): string;
  }) => Promise<CanvasKit>
)({ locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`) });

const [WIDTH, HEIGHT] = [400, 300];
const VIEW: View = { scale: 2, offsetX: 0, offsetY: 0 };
const CLOSER: View = { scale: 3, offsetX: -40, offsetY: -30 };

/** Forty parts in a grid, every fourth cut, some filled, one that CanvasKit can't read. */
function drawing(): Document {
  const base = createDocument({ width: 200, height: 150 });
  const layer = base.layers[0] as Layer;
  const parts = Array.from({ length: 40 }, (_, at) => ({
    id: `p${at}`,
    kind: "path",
    name: `p${at}`,
    transform: [1, 0, 0, 1, (at % 8) * 22 + 4, Math.floor(at / 8) * 26 + 6],
    style: {
      fill: at % 3 === 0 ? "#4dabf7" : null,
      stroke: at % 5 === 0 ? null : "#e03131",
      strokeWidth: 0.4,
    },
    process: at % 4 === 0 ? "cut" : "engrave-vector",
    d: at === 17 ? "M 1 x" : "M3 0 L18 0 A3 3 0 0 1 21 3 L21 22 L0 22 L0 3 Z",
  })) as unknown as DrawObject[];
  return {
    ...base,
    layers: [{ ...layer, objects: parts.map(({ id }) => id) }],
    objects: Object.fromEntries(parts.map((part) => [part.id, part])),
  };
}

function surfaceOf(): Surface {
  const surface = kit.MakeSurface(WIDTH, HEIGHT);
  assert.ok(surface);
  return surface as Surface;
}

/** The pixels that a surface shows. */
function pixelsOf(surface: Surface): Uint8Array {
  const image = surface.makeImageSnapshot();
  const pixels = (
    image as unknown as {
      readPixels(x: number, y: number, info: object): Uint8Array;
    }
  ).readPixels(0, 0, {
    width: WIDTH,
    height: HEIGHT,
    colorType: kit.ColorType.RGBA_8888,
    alphaType: kit.AlphaType.Unpremul,
    colorSpace: kit.ColorSpace.SRGB,
  });
  image.delete();
  return pixels;
}

/** How many pixels two surfaces show otherwise. */
const otherwise = (one: Uint8Array, other: Uint8Array) =>
  one.reduce((sum, value, at) => sum + (value === other[at] ? 0 : 1), 0);

/** A window that draws a document in parts of so many objects each. */
function canvas(each: number, timed = true) {
  const scenes = new Scenes();
  let time = 0;
  const parts = timed ? new Parts(() => time) : new Parts();
  const begun: number[] = [];
  let surface = surfaceOf();
  // As the window does on a canvas without a graphics card, as this one is.
  const put = (
    image: Parameters<Parameters<Parts["next"]>[6]>[0],
    view: View,
  ) =>
    drawScene(
      kit,
      surface.getCanvas(),
      { image, view },
      view,
      LIGHT.background,
      null,
      true,
    );
  return {
    scenes,
    parts,
    begun,
    get surface() {
      return surface;
    },
    resize() {
      surface = surfaceOf();
    },
    part(document: Document, view = VIEW, tab: unknown = 1, flush = 0) {
      let left = each;
      const part = parts.next(
        scenes,
        surface,
        view,
        [document, LIGHT],
        () => {
          begun.push(Object.keys(document.objects).length);
          return drawingRun(kit, surface.getCanvas(), document, view);
        },
        // From when the picture of the parts before lies there: how long that took is
        // nothing of the part.
        () => {
          left = each;
          return () => {
            time += 1;
            left -= 1;
            return left <= 0;
          };
        },
        (image) => {
          left = 0;
          put(image, view);
        },
        tab,
        flush,
      );
      if (part.over) {
        drawScene(kit, surface.getCanvas(), part.over, view, LIGHT.background);
      }
      return part;
    },
  };
}

/** The pixels of a drawing at once, and what it drew. */
function whole(document: Document, view = VIEW): [Uint8Array, Drawn] {
  const surface = surfaceOf();
  const drawn = drawDocument(kit, surface.getCanvas(), document, view);
  return [pixelsOf(surface), drawn];
}

const counts = ({ objects, skipped }: Drawn) => [objects, skipped];

describe("a drawing in parts", () => {
  it("draws the very pixels of the drawing at once, more with each part", () => {
    const document = drawing();
    const [pixels, all] = whole(document);
    const shown = canvas(12);
    const drawn: number[] = [];
    for (let done = false; !done; ) {
      const part = shown.part(document);
      assert.equal(part.over, null);
      drawn.push(part.drawn.objects);
      done = part.done;
      // The picture of the parts so far, for a click or a zoom between them.
      assert.deepEqual(
        shown.scenes.shown(shown.surface, [document, LIGHT], VIEW)?.drawn,
        part.drawn,
      );
      if (!done) {
        assert.ok(otherwise(pixelsOf(shown.surface), pixels) > 0);
      }
    }
    assert.ok(drawn.length > 3);
    assert.deepEqual(
      drawn,
      [...drawn].sort((one, other) => one - other),
    );
    assert.equal(drawn.at(-1), all.objects);
    assert.deepEqual(counts(all), [39, 1]);
    assert.deepEqual(shown.begun, [40]);
    assert.equal(otherwise(pixelsOf(shown.surface), pixels), 0);
  });

  it("keeps a picture of it only where it was slow, as of a drawing at once", () => {
    const document = drawing();
    const quick = canvas(1000);
    // 40 objects at a ms each, less than a frame more to reach the screen.
    assert.equal(quick.part(document).done, true);
    assert.ok(quick.scenes.slow());
    const small: Document = {
      ...document,
      layers: document.layers.map((layer) => ({
        ...layer,
        objects: layer.objects.slice(0, 3),
      })),
    };
    const tiny = canvas(1000);
    assert.equal(tiny.part(small).done, true);
    assert.equal(tiny.scenes.slow(), false);
    assert.equal(tiny.scenes.latest(tiny.surface), null);
    // The way to the screen counts too.
    const flushed = canvas(1000);
    flushed.part(small, VIEW, 1, 20);
    assert.equal(flushed.scenes.slow(), true);
  });

  it("begins anew for another view, and shows what it had until it is as far again", () => {
    const document = drawing();
    const shown = canvas(12);
    for (let at = 0; at < 4; at += 1) {
      shown.part(document);
    }
    const before = shown.scenes.latest(shown.surface);
    assert.ok(before);
    const first = shown.part(document, CLOSER);
    assert.equal(first.over, before);
    assert.deepEqual(first.drawn, before.drawn);
    assert.equal(first.done, false);
    // Another picture of the parts behind it each time, until they are as far.
    let part = shown.part(document, CLOSER);
    assert.equal(part.over, before);
    while (part.over) {
      part = shown.part(document, CLOSER);
    }
    assert.ok(part.drawn.objects >= before.drawn.objects);
    while (!part.done) {
      part = shown.part(document, CLOSER);
      assert.equal(part.over, null);
    }
    assert.deepEqual(shown.begun, [40, 40]);
    const [pixels] = whole(document, CLOSER);
    assert.equal(otherwise(pixelsOf(shown.surface), pixels), 0);
  });

  it("begins anew after a step, over the picture of the drawing that the step made", () => {
    const document = drawing();
    const shown = canvas(12);
    for (let at = 0; at < 3; at += 1) {
      shown.part(document);
    }
    const stepped = apply(document, {
      type: "remove-object",
      id: "p5",
    }).document;
    // The canvas drew the step over its picture, as the window does.
    const before = shown.scenes.latest(shown.surface);
    assert.ok(before);
    shown.scenes.redrew(shown.surface, [stepped, LIGHT], before.drawn);
    const latest = shown.scenes.latest(shown.surface);
    let part = shown.part(stepped);
    assert.equal(part.over, latest);
    while (!part.done) {
      part = shown.part(stepped);
    }
    const [pixels, all] = whole(stepped);
    assert.deepEqual(counts(part.drawn), counts(all));
    assert.equal(otherwise(pixelsOf(shown.surface), pixels), 0);
  });

  it("shows nothing of a drawing before it, nor of another surface or CanvasKit", () => {
    const document = drawing();
    const other = apply(document, { type: "remove-object", id: "p1" }).document;
    const shown = canvas(12, false);
    for (let at = 0; at < 4; at += 1) {
      shown.part(document);
    }
    // Another project opened: what the one before showed is not of it.
    shown.parts.drop(shown.scenes);
    // Nor does the tab chosen again show it as the whole of its drawing.
    assert.equal(shown.scenes.usable(shown.surface, [document, LIGHT]), null);
    const first = shown.part(other, VIEW, 2);
    assert.equal(first.over, null);
    assert.ok(first.drawn.objects < 20);
    // The parts behind a picture go with it.
    shown.part(other, VIEW, 2);
    assert.ok(shown.part(other, CLOSER, 2).over);
    shown.parts.drop(shown.scenes);
    assert.equal(shown.scenes.latest(shown.surface), null);
    shown.parts.drop(shown.scenes);
    assert.equal(shown.part(other, VIEW, 2).over, null);
    // A window of another size draws on another surface.
    shown.part(other, VIEW, 2);
    shown.resize();
    assert.equal(shown.part(other, VIEW, 2).over, null);
    // CanvasKit made anew: nothing of the one before is touched.
    shown.parts.forget();
    shown.scenes.drop();
    let part = shown.part(other, VIEW, 2);
    while (!part.done) {
      part = shown.part(other, VIEW, 2);
    }
    const [pixels] = whole(other);
    assert.equal(otherwise(pixelsOf(shown.surface), pixels), 0);
  });

  it("begins anew where its picture went, as where one of its pictures didn't decode", () => {
    const document = drawing();
    const shown = canvas(12);
    shown.part(document);
    shown.part(document);
    shown.scenes.forget();
    const part = shown.part(document);
    assert.deepEqual(shown.begun, [40, 40]);
    assert.equal(part.over, null);
    assert.ok(part.drawn.objects < 13);
  });

  it("gives up what is left of it when asked, and goes on no more", () => {
    const surface = surfaceOf();
    const run = drawingRun(kit, surface.getCanvas(), drawing(), VIEW);
    assert.deepEqual(run.drawn, { objects: 0, skipped: 0 });
    assert.equal(
      run.go(() => true),
      false,
    );
    run.stop();
    assert.equal(
      run.go(() => false),
      true,
    );
    // Before it began, too.
    const unbegun = drawingRun(kit, surface.getCanvas(), drawing(), VIEW);
    unbegun.stop();
    assert.equal(
      unbegun.go(() => false),
      true,
    );
  });
});

/**
 * Steps drawn by parts with CanvasKit itself, loaded into Node: a chain of steps that
 * add objects, take them away, move them between layers and change them, each drawn
 * over the picture of the drawing before only where it changed, counts the objects as
 * the drawing after it drawn whole, which differs from the drawing before only within
 * the part; and within it, the objects drawn anew draw what all of them draw there.
 * (Only within: CanvasKit smooths the edges of a path that a clip cuts a little
 * otherwise, by a few shades, here as on the GPU.)
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import {
  type Drawn,
  drawDocument,
  LIGHT,
  pathBounds,
  type Shown,
} from "../src/renderer/canvas/draw.ts";
import type { CanvasKit, Surface } from "../src/renderer/canvas/kit.ts";
import {
  objectsWithin,
  type Region,
  redrawnObjects,
  redrawRegion,
} from "../src/renderer/canvas/redraw.ts";
import { drawScene, type Scene } from "../src/renderer/canvas/scene.ts";
import type { View } from "../src/renderer/canvas/view.ts";
import { boundsOf } from "../src/renderer/tools/select.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";

const require = createRequire(import.meta.url);
const kit = await (
  require("canvaskit-wasm") as (options: {
    locateFile(file: string): string;
  }) => Promise<CanvasKit>
)({ locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`) });

const WIDTH = 480;
const HEIGHT = 360;
const LINE = 3;
const measure = (d: string) => pathBounds(kit, d);
const boxOf = (object: DrawObject) => boundsOf(object, measure);

/** Numbers of a seed, the same each run. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A drawing of three layers that show and one that doesn't. */
function start(): Document {
  const base = createDocument({ width: 200, height: 150 });
  const layer = (id: string, process: Layer["process"], visible = true) => ({
    ...(base.layers[0] as Layer),
    id,
    process,
    visible,
  });
  return {
    ...base,
    layers: [
      layer("engrave", "engrave-vector"),
      layer("cut", "cut"),
      layer("none", "none"),
      layer("hidden", "cut", false),
    ],
  };
}

/** An object of some kind, size and style at a place, turned now and then. */
function objectOf(next: () => number, id: string): DrawObject {
  const x = next() * 200 - 10;
  const y = next() * 150 - 10;
  const turn = next() < 0.3 ? next() * Math.PI : 0;
  const transform = [
    Math.cos(turn),
    Math.sin(turn),
    -Math.sin(turn),
    Math.cos(turn),
    x,
    y,
  ] as const;
  const style = {
    fill: next() < 0.5 ? "#4dabf7" : null,
    stroke: next() < 0.8 ? "#212529" : null,
    strokeWidth: [0, 0.1, 0.5, 1.5][Math.floor(next() * 4)] as number,
  };
  const common = {
    id,
    name: id,
    transform,
    style,
    process: null,
    ...(next() < 0.1 ? { helper: true } : {}),
  };
  const kind = next();
  if (kind < 0.3) {
    return {
      ...common,
      kind: "rect",
      width: 4 + next() * 30,
      height: 4 + next() * 20,
      cornerRadius: next() < 0.5 ? 2 : 0,
    } as DrawObject;
  }
  if (kind < 0.5) {
    return {
      ...common,
      kind: "ellipse",
      radiusX: 2 + next() * 15,
      radiusY: 2 + next() * 10,
    } as DrawObject;
  }
  // Now and then a path that CanvasKit can't read, which the drawing skips.
  const d =
    next() < 0.08
      ? "M 1 x"
      : `M0 0 L${(5 + next() * 30).toFixed(2)} ${(next() * 20).toFixed(2)} L${(next() * 10).toFixed(2)} ${(5 + next() * 25).toFixed(2)} Z`;
  return { ...common, kind: "path", d } as DrawObject;
}

/** A step of an editor or an agent: objects added, taken away, moved, changed. */
function stepOf(
  next: () => number,
  document: Document,
  n: number,
): Operation[] {
  const ids = document.layers.flatMap((layer) => layer.objects);
  const pick = () => ids[Math.floor(next() * ids.length)] as string;
  const layerOf = () =>
    document.layers[Math.floor(next() * document.layers.length)] as Layer;
  const kind = next();
  if (kind < 0.35 || ids.length < 5) {
    const layer = layerOf();
    return Array.from({ length: 1 + Math.floor(next() * 3) }, (_, at) => ({
      type: "add-object",
      object: objectOf(next, `new-${n}-${at}`),
      layer: layer.id,
      index: Math.floor(next() * (layer.objects.length + 1)),
    }));
  }
  if (kind < 0.6) {
    return [...new Set([pick(), ...(next() < 0.3 ? [pick()] : [])])].map(
      (id) => ({ type: "remove-object", id }),
    );
  }
  const id = pick();
  const object = document.objects[id] as DrawObject;
  if (kind < 0.75) {
    // Into another layer, at its end: the order of the others stays.
    const layer = layerOf();
    return [
      {
        type: "move-object",
        id,
        layer: layer.id,
        index: layer.objects.filter((one) => one !== id).length,
      },
    ];
  }
  if (kind < 0.9) {
    const [a, b, c, d, e, f] = object.transform;
    return [
      {
        type: "update-object",
        id,
        patch: { transform: [a, b, c, d, e + next() * 20 - 10, f + 3] },
      },
    ];
  }
  return [
    {
      type: "update-object",
      id,
      patch:
        object.kind === "path"
          ? { d: next() < 0.3 ? "M 1 x" : "M0 0 L12 3 L4 14 Z" }
          : { process: "cut" },
    },
  ];
}

/** The pixels of a surface. */
function pixelsOf(surface: Surface): Uint8Array {
  const image = surface.makeImageSnapshot();
  const pixels = image.readPixels(0, 0, {
    width: WIDTH,
    height: HEIGHT,
    colorType: kit.ColorType.RGBA_8888,
    alphaType: kit.AlphaType.Unpremul,
    colorSpace: kit.ColorSpace.SRGB,
  }) as Uint8Array;
  image.delete();
  return pixels;
}

/** How many pixels differ within a part of the canvas or beyond it, and by how much at most in a channel. */
function difference(
  one: Uint8Array,
  other: Uint8Array,
  part: Region,
  within: boolean,
): [number, number] {
  let count = 0;
  let most = 0;
  for (let at = 0; at < one.length; at += 4) {
    const x = (at / 4) % WIDTH;
    const y = Math.floor(at / 4 / WIDTH);
    const inside =
      x >= part.x &&
      x < part.x + part.width &&
      y >= part.y &&
      y < part.y + part.height;
    if (inside !== within) {
      continue;
    }
    let pixel = 0;
    for (let channel = 0; channel < 4; channel += 1) {
      pixel = Math.max(
        pixel,
        Math.abs(
          (one[at + channel] as number) - (other[at + channel] as number),
        ),
      );
    }
    if (pixel > 0) {
      count += 1;
      most = Math.max(most, pixel);
    }
  }
  return [count, most];
}

/** The objects that the canvas shows of a drawing in a view that shows part of it. */
function shownIn(document: Document, view: View): Shown {
  return {
    within: objectsWithin(
      document,
      { x: 0, y: 0, width: WIDTH, height: HEIGHT },
      view,
      boxOf,
      LINE,
    ),
    drawable: (object) => boxOf(object) !== null,
  };
}

/** Draws a document whole onto a new surface, as the canvas draws it. */
function whole(
  document: Document,
  view: View,
  culled: boolean,
): { surface: Surface; drawn: Drawn } {
  const surface = kit.MakeSurface(WIDTH, HEIGHT) as Surface;
  const drawn = drawDocument(
    kit,
    surface.getCanvas(),
    document,
    view,
    LIGHT,
    null,
    false,
    null,
    false,
    1,
    null,
    null,
    LINE,
    culled ? shownIn(document, view) : null,
  );
  return { surface, drawn };
}

/** A chain of steps, each drawn by parts where it can be, against the whole drawing after it. */
function walk(seed: number, view: View, culled: boolean, steps: number) {
  const next = random(seed);
  let document = start();
  for (let n = 0; n < 30; n += 1) {
    const layer = document.layers[n % 3] as Layer;
    document = applyAll(document, [
      {
        type: "add-object",
        object: objectOf(next, `o-${n}`),
        layer: layer.id,
        index: layer.objects.length,
      },
    ]).document;
  }
  let shown = whole(document, view, culled);
  let byParts = 0;
  let counted = 0;
  let skipping = 0;
  for (let n = 0; n < steps; n += 1) {
    let after = applyAll(document, stepOf(next, document, n)).document;
    // As the window takes a step: its layers as new objects, from a patch.
    if (next() < 0.5) {
      after = { ...after, layers: structuredClone(after.layers) };
    }
    const region = redrawRegion(
      document,
      after,
      view,
      boxOf,
      LINE,
      WIDTH,
      HEIGHT,
      () => false,
      shown.drawn,
    );
    const drawnWhole = whole(after, view, culled);
    if (region) {
      byParts += 1;
      counted += region.gone.length + region.come.length;
      skipping += drawnWhole.drawn.skipped > 0 ? 1 : 0;
      // The step changes nothing of the drawing beyond the part.
      const [beyond, most] = difference(
        pixelsOf(shown.surface),
        pixelsOf(drawnWhole.surface),
        region,
        false,
      );
      assert.equal(beyond, 0, `step ${n}: ${beyond} pixels by up to ${most}`);
      // Within it, the objects drawn anew draw what the whole drawing draws there.
      const parts = redrawnObjects(
        after,
        region,
        view,
        boxOf,
        LINE,
        () => culled,
      );
      const drawnOver = (part: { redraw: ReadonlySet<string> } | null) => {
        const picture = shown.surface.makeImageSnapshot();
        const surface = kit.MakeSurface(WIDTH, HEIGHT) as Surface;
        const canvas = surface.getCanvas();
        drawScene(
          kit,
          canvas,
          { image: picture, view } as unknown as Scene,
          view,
          LIGHT.background,
        );
        canvas.save();
        canvas.clipRect(
          kit.XYWHRect(region.x, region.y, region.width, region.height),
          kit.ClipOp.Intersect,
          false,
        );
        const drawn = drawDocument(
          kit,
          canvas,
          after,
          view,
          LIGHT,
          null,
          false,
          null,
          false,
          1,
          part,
          null,
          LINE,
        );
        canvas.restore();
        picture.delete();
        const pixels = pixelsOf(surface);
        surface.delete();
        return { drawn, pixels };
      };
      const byPart = drawnOver({ redraw: parts.redraw });
      const [within, by] = difference(
        byPart.pixels,
        drawnOver(null).pixels,
        region,
        true,
      );
      assert.equal(within, 0, `step ${n}: ${within} pixels by up to ${by}`);
      const drawn = parts.counted(shown.drawn, byPart.drawn);
      assert.deepEqual(drawn, drawnWhole.drawn, `counts after step ${n}`);
      shown.surface.delete();
      shown = { surface: drawnWhole.surface, drawn };
    } else {
      shown.surface.delete();
      shown = drawnWhole;
    }
    document = after;
  }
  shown.surface.delete();
  return { byParts, counted, skipping };
}

describe("steps drawn by parts with CanvasKit", () => {
  it("show the pixels and the counts of the whole drawing after them", () => {
    for (const seed of [1, 2, 3]) {
      const { byParts, counted, skipping } = walk(
        seed,
        { scale: 2, offsetX: 20, offsetY: 15 },
        false,
        60,
      );
      // Most steps go by parts, many of them counting objects anew.
      assert.ok(byParts > 30, `seed ${seed}: ${byParts} by parts`);
      assert.ok(counted > 30, `seed ${seed}: ${counted} counted anew`);
      // Some of them with objects that the drawing skips.
      assert.ok(skipping > 0, `seed ${seed}: ${skipping} with skipped ones`);
    }
  });

  it("also in a view that shows a part of the drawing, which leaves out the others", () => {
    const { byParts } = walk(
      4,
      { scale: 4, offsetX: -150, offsetY: -100 },
      true,
      60,
    );
    assert.ok(byParts > 30, `${byParts} by parts`);
  });
});

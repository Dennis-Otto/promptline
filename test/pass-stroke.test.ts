/** The stroke of the brush as the canvas draws it, on the real CanvasKit, against the mask that takes it. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type {
  Canvas,
  CanvasKit,
  Path,
  Surface,
} from "../src/renderer/canvas/kit.ts";
import {
  drawPassStroke,
  type PassStroke,
} from "../src/renderer/canvas/pass-overlay.ts";
import { pictureShare, placedSize } from "../src/shared/document/pass-look.ts";
import { passMask } from "../src/shared/document/pass-mask.ts";
import type { Point } from "../src/shared/document/path-data.ts";

const require = createRequire(import.meta.url);
const init = require("canvaskit-wasm") as (options: {
  locateFile(file: string): string;
}) => Promise<CanvasKit>;
const kit = await init({
  locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`),
});

/** Two pixels a mm, the picture a little inside. */
const view = { scale: 2, offsetX: 4, offsetY: 6 };
const SIDE = { width: 200, height: 160 };

/** The red, the green, the blue and the alpha of each pixel after a stroke is drawn. */
function drawn(stroke: PassStroke): Uint8Array {
  const surface = kit.MakeSurface(SIDE.width, SIDE.height) as Surface;
  drawPassStroke(kit, surface.getCanvas(), stroke, view);
  surface.flush();
  const image = surface.makeImageSnapshot();
  const pixels = image.readPixels(0, 0, {
    ...SIDE,
    colorType: kit.ColorType.RGBA_8888,
    alphaType: kit.AlphaType.Unpremul,
    colorSpace: kit.ColorSpace.SRGB,
  }) as Uint8Array;
  image.delete();
  surface.delete();
  return pixels;
}

/** Where the mask takes a stroke, as the canvas would show each of its pixels. */
function masked(stroke: PassStroke): boolean[] {
  const pixels = { width: 400, height: 300, rgba: new Uint8Array(480_000) };
  const mask = passMask(pixels, placedSize(stroke), {
    start: "none",
    strokes: [{ points: stroke.points, width: stroke.brush, keep: true }],
  });
  return Array.from({ length: SIDE.width * SIDE.height }, (_, at) => {
    const x = ((at % SIDE.width) + 0.5 - view.offsetX) / view.scale;
    const y = (Math.floor(at / SIDE.width) + 0.5 - view.offsetY) / view.scale;
    const share = pictureShare(stroke, false, [x, y]);
    return (
      share !== null &&
      mask[
        Math.floor(share[1] * pixels.height) * pixels.width +
          Math.floor(share[0] * pixels.width)
      ] === 1
    );
  });
}

const turn = Math.PI / 6;
const stroke = (points: Point[], more: Partial<PassStroke> = {}) => ({
  // Turned, and three times as wide as it is, so that the brush stays round only in mm.
  transform: [
    3 * Math.cos(turn),
    3 * Math.sin(turn),
    -Math.sin(turn),
    Math.cos(turn),
    25,
    5,
  ] as const,
  width: 20,
  height: 40,
  points,
  brush: 6,
  tint: [255, 0, 170] as const,
  ...more,
});

describe("the stroke of the brush while it is drawn", () => {
  it("shows where the mask will take it, in the tint of its pass", () => {
    for (const points of [
      [
        [0.3, 0.3],
        [0.6, 0.5],
        [0.4, 0.7],
      ],
      // A press alone is a dot.
      [[0.5, 0.5]],
    ] as Point[][]) {
      const shown = stroke(points);
      const pixels = drawn(shown);
      const mask = masked(shown);
      const area = mask.filter(Boolean).length;
      const other = mask.filter(
        (taken, at) => taken !== (pixels[4 * at + 3] as number) > 70,
      ).length;
      assert.ok(area > 80, `${area} pixels`);
      assert.ok(other < 0.1 * area, `${other} of ${area} pixels differ`);
      const inside = mask.findIndex(
        (taken, at) => taken && mask[at + 3] && mask[at + 3 * SIDE.width],
      );
      const at = 4 * (inside + 1 + SIDE.width);
      const [red, green, blue, alpha] = pixels.slice(at, at + 4);
      assert.ok((red as number) > 250 && (green as number) < 5);
      assert.ok(Math.abs((blue as number) - 170) < 4);
      assert.ok(Math.abs((alpha as number) - 140) < 3);
    }
  });

  it("is white where it takes the mask off, and nothing where CanvasKit makes no path", () => {
    const pixels = drawn(stroke([[0.5, 0.5]], { tint: null }));
    const at = pixels.findIndex(
      (value, index) => index % 4 === 3 && value > 130,
    );
    assert.deepEqual([...pixels.slice(at - 3, at)], [255, 255, 255]);
    const none = {
      ...kit,
      Path: { MakeFromSVGString: (): Path | null => null },
    } as unknown as CanvasKit;
    drawPassStroke(none, {} as Canvas, stroke([[0.5, 0.5]]), view);
  });
});

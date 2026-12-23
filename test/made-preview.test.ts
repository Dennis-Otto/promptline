/**
 * The material preview against the file that xTool Studio gets, with CanvasKit itself
 * loaded into Node: what the preview shows burnt, scored and cut is what the file has the
 * laser burn, score and cut, in the same place, size and turn. The file is drawn here as
 * the laser follows it: an area filled by the winding number, a line as thin as the beam,
 * a picture dot by dot, each only where the file has it processed. A customer approves
 * the preview, and a workpiece is burnt by the file.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import {
  drawDocument,
  pathBounds,
  type Shown,
} from "../src/renderer/canvas/draw.ts";
import type {
  CanvasKit,
  KitImage,
  Paint,
  Surface,
} from "../src/renderer/canvas/kit.ts";
import { objectsWithin } from "../src/renderer/canvas/redraw.ts";
import type { View } from "../src/renderer/canvas/view.ts";
import { boundsOf } from "../src/renderer/tools/select.ts";
import { rgbOf } from "../src/shared/document/compare.ts";
import { engrave } from "../src/shared/document/dither.ts";
import { BEAM, LOOKS, type Look } from "../src/shared/document/look.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
  type Matrix,
  type Process,
} from "../src/shared/document/model.ts";
import { xsFiles } from "../src/shared/document/xs.ts";
import { encodePng } from "../src/shared/png.ts";

const require = createRequire(import.meta.url);
const kit = await (
  require("canvaskit-wasm") as (options: {
    locateFile(file: string): string;
  }) => Promise<CanvasKit>
)({ locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`) });

const WIDTH = 140;
const HEIGHT = 100;
/** The pixels of a mm. */
const SCALE = 5;
const [WIDE, HIGH] = [WIDTH * SCALE, HEIGHT * SCALE];

/** A picture engraved in greys, from nothing at its left to black at its right, its top half empty. */
const STRIPES = (() => {
  const [wide, high] = [40, 20];
  const rgba = new Uint8Array(wide * high * 4);
  for (let at = 0; at < wide * high; at += 1) {
    const grey = at < (wide * high) / 2 ? 255 : 255 - Math.floor(at % wide) * 6;
    rgba.set([grey, grey, grey, 255], at * 4);
  }
  const png = encodePng({
    width: wide,
    height: high,
    rgba: engrave(rgba, wide, high, { mode: "grey" }),
  });
  return `data:image/png;base64,${Buffer.from(png).toString("base64")}`;
})();

let made = 0;
/** An object of a kind at a place, with its colours. */
function object(
  shape: Record<string, unknown>,
  transform: Matrix,
  style: Partial<DrawObject["style"]>,
): DrawObject {
  made += 1;
  return {
    id: `o${made}`,
    name: `o${made}`,
    process: null,
    transform,
    style: { fill: null, stroke: null, strokeWidth: 0.1, ...style },
    ...shape,
  } as unknown as DrawObject;
}

/** A drawing of a layer for each process, with its objects. */
function drawing(
  layers: readonly (readonly [Process, readonly DrawObject[]])[],
): Document {
  const base = createDocument({ width: WIDTH, height: HEIGHT });
  return {
    ...base,
    layers: layers.map(([process, objects], at) => ({
      ...(base.layers[0] as Layer),
      id: `layer-${at}`,
      name: process,
      process,
      objects: objects.map(({ id }) => id),
    })),
    objects: Object.fromEntries(
      layers.flatMap(([, objects]) => objects.map((each) => [each.id, each])),
    ),
  };
}

/** The pixels that a drawing leaves on a surface of the sheet, in RGBA. */
function pixelsOf(draw: (surface: Surface) => void): Uint8Array {
  const surface = kit.MakeSurface(WIDE, HIGH) as Surface;
  draw(surface);
  surface.flush();
  const image = surface.makeImageSnapshot();
  const pixels = image.readPixels(0, 0, {
    width: WIDE,
    height: HIGH,
    colorType: kit.ColorType.RGBA_8888,
    alphaType: kit.AlphaType.Unpremul,
    colorSpace: kit.ColorSpace.SRGB,
  }) as Uint8Array;
  image.delete();
  surface.delete();
  return pixels;
}

/** The sheet as the material preview shows it, without the grain and the edge of the sheet. */
function previewed(
  document: Document,
  look: Look,
  view: View = { scale: SCALE, offsetX: 0, offsetY: 0 },
  shown: Shown | null = null,
): Uint8Array {
  return pixelsOf((surface) =>
    drawDocument(
      kit,
      surface.getCanvas(),
      document,
      view,
      {
        background: look.sheet,
        artboard: look.sheet,
        edge: look.sheet,
        minor: [0, 0, 0, 0],
        major: [0, 0, 0, 0],
        helper: "#ff0000",
        bare: true,
      },
      null,
      false,
      { ...look, grain: null },
      false,
      1,
      null,
      null,
      0,
      shown,
    ),
  );
}

interface Display {
  readonly name: string;
  readonly type: "PATH" | "BITMAP";
  readonly customData: { readonly processingType?: string };
  readonly transform: Matrix;
  readonly dPath: string;
  readonly resourcePath: string;
}

/** The sheet as a laser makes it that follows the file for xTool Studio. */
function burnt(document: Document, look: Look): Uint8Array {
  let id = 0;
  const { files } = xsFiles(document, "Test", 0, () => {
    id += 1;
    return `id-${id}`;
  });
  const name = Object.keys(files).find((each) =>
    each.endsWith("displays-0.json"),
  );
  const { displays } = JSON.parse(
    new TextDecoder().decode(files[name as string]),
  ) as { displays: Display[] };
  const processes = new Map(
    document.layers.flatMap((layer) =>
      layer.objects.map((each) => [each, layer.process] as const),
    ),
  );
  return pixelsOf((surface) => {
    const canvas = surface.getCanvas();
    canvas.clear(kit.parseColorString(look.sheet));
    canvas.concat([SCALE, 0, 0, 0, SCALE, 0, 0, 0, 1]);
    const line = (color: string, width: number): Paint => {
      const paint = new kit.Paint();
      paint.setAntiAlias(true);
      paint.setColor(kit.parseColorString(color));
      paint.setStyle(width > 0 ? kit.PaintStyle.Stroke : kit.PaintStyle.Fill);
      paint.setStrokeWidth(width);
      return paint;
    };
    // The laser cuts and scores after what it engraves.
    const last = (each: Display) =>
      ["cut", "score"].includes(processes.get(each.name) as string) ? 1 : 0;
    for (const each of displays.toSorted((a, b) => last(a) - last(b))) {
      const type = each.customData.processingType;
      if (!type) {
        continue;
      }
      const [a, b, c, d, e, f] = each.transform;
      canvas.save();
      canvas.concat([a, c, e, b, d, f, 0, 0, 1]);
      if (each.type === "BITMAP") {
        const dots = kit.MakeImageFromEncoded(
          files[each.resourcePath] as Uint8Array,
        ) as KitImage;
        const [wide, high] = [dots.width(), dots.height()];
        const read = dots.readPixels(0, 0, {
          width: wide,
          height: high,
          colorType: kit.ColorType.RGBA_8888,
          alphaType: kit.AlphaType.Unpremul,
          colorSpace: kit.ColorSpace.SRGB,
        }) as Uint8Array;
        dots.delete();
        const burn = rgbOf(look.engrave).map((value) => value / 255);
        for (let at = 0; at < wide * high; at += 1) {
          const paint = new kit.Paint();
          paint.setColor(
            kit.Color4f(
              burn[0] as number,
              burn[1] as number,
              burn[2] as number,
              (read[at * 4 + 3] as number) / 255,
            ),
          );
          canvas.drawRect(
            kit.XYWHRect(at % wide, Math.floor(at / wide), 1, 1),
            paint,
          );
          paint.delete();
        }
      } else {
        const paint =
          type === "FILL_VECTOR_ENGRAVING"
            ? line(look.engrave, 0)
            : processes.get(each.name) === "cut"
              ? line(look.cut, 0.3)
              : processes.get(each.name) === "score"
                ? line(look.score, 0.2)
                : line(look.engrave, BEAM);
        const path = kit.Path.MakeFromSVGString(each.dPath);
        assert.ok(path);
        canvas.drawPath(path, paint);
        path.delete();
        paint.delete();
      }
      canvas.restore();
    }
  });
}

/** How many pixels two sheets show apart by more than the smoothing of an edge. */
function apart(one: Uint8Array, other: Uint8Array, tolerance: number): number {
  let count = 0;
  for (let at = 0; at < one.length; at += 4) {
    const far = [0, 1, 2].some(
      (channel) =>
        Math.abs(
          (one[at + channel] as number) - (other[at + channel] as number),
        ) > tolerance,
    );
    count += far ? 1 : 0;
  }
  return count;
}

const turned = (degrees: number, x: number, y: number): Matrix => {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [cos, sin, -sin, cos, x, y];
};

const RECT = { kind: "rect", width: 20, height: 12, cornerRadius: 0 };
const RING =
  "M0 0 L16 0 L16 16 L0 16 Z M4 4 L4 12 L12 12 L12 4 Z M20 0 C30 0 30 16 20 16 Z";

describe("the material preview", () => {
  const document = drawing([
    [
      "engrave-raster",
      [
        // As it is, turned, mirrored, and stretched.
        ...(
          [
            [1, 0, 0, 1, 5, 5],
            turned(30, 60, 5),
            [-1, 0, 0, 1, 130, 5],
            [0, 1.5, -0.4, 0, 45, 5],
          ] as Matrix[]
        ).map((transform) =>
          object(
            {
              kind: "image",
              width: 20,
              height: 10,
              src: STRIPES,
              raster: { mode: "grey" },
            },
            transform,
            {},
          ),
        ),
      ],
    ],
    [
      "engrave-vector",
      [
        // A white area burns; so does what is drawn in a thick line, as a thin one.
        object(RECT, [1, 0, 0, 1, 5, 45], { fill: "#ffffff" }),
        object(RECT, turned(20, 40, 45), {
          fill: "#000000",
          stroke: "#000000",
          strokeWidth: 3,
        }),
        object(RECT, [1, 0, 0, 1, 65, 45], {
          stroke: "#000000",
          strokeWidth: 3,
        }),
        // With holes, mirrored; and corners rounder than its sides are long.
        object({ kind: "path", d: RING }, [-1, 0, 0, 1, 130, 45], {
          fill: "#112233",
        }),
        object({ ...RECT, cornerRadius: 40 }, [1, 0, 0, 1, 5, 65], {
          fill: "#777777",
        }),
      ],
    ],
    [
      "score",
      [
        object(
          { kind: "ellipse", radiusX: 12, radiusY: 6 },
          turned(-15, 50, 75),
          { stroke: "#0000ff", strokeWidth: 0.1 },
        ),
        // Nothing is made of a picture to score.
        object(
          { kind: "image", width: 20, height: 10, src: STRIPES },
          [1, 0, 0, 1, 70, 65],
          {},
        ),
      ],
    ],
    [
      "cut",
      [
        // Also one that has no colour at all.
        object({ ...RECT, cornerRadius: 3 }, [1, 0, 0, 1, 95, 70], {}),
        object(RECT, turned(10, 10, 80), {
          fill: "#ff0000",
          tabs: undefined,
        } as never),
      ],
    ],
  ]);

  for (const material of ["plywood-3", "slate"]) {
    it(`shows what the file for xTool Studio has the laser make of ${material}`, () => {
      const look = LOOKS[material] as Look;
      const shown = previewed(document, look);
      const machine = burnt(document, look);
      const bare = pixelsOf((surface) =>
        surface.getCanvas().clear(kit.parseColorString(look.sheet)),
      );
      assert.ok(apart(machine, bare, 40) > 20_000, "the laser makes something");
      // The dots of a turned picture and the edges of curves are smoothed otherwise.
      const far = apart(shown, machine, 40);
      assert.ok(far < 40, `${far} pixels show what the laser doesn't make`);
    });
  }

  it("draws the same zoomed in where it leaves out what lies beyond the canvas", () => {
    const look = LOOKS["plywood-3"] as Look;
    // Views whose edges run along and through the shapes, a line of a cut among them.
    for (const [x, y] of [
      [25, 57],
      [95.1, 70.1],
      [41, 20],
      [115.15, 60],
    ] as const) {
      const view = { scale: 40, offsetX: -40 * x, offsetY: -40 * y };
      const within = objectsWithin(
        document,
        { x: 0, y: 0, width: WIDE, height: HIGH },
        view,
        (each) => boundsOf(each, (d) => pathBounds(kit, d)),
        1.5,
      );
      const all = Object.keys(document.objects).length;
      assert.ok(within.size < all, `${within.size} of ${all}`);
      assert.deepEqual(
        previewed(document, look, view, { within, drawable: () => true }),
        previewed(document, look, view),
      );
    }
  });
});

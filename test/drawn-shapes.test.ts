/**
 * The shapes that go to xTool Studio as pictures, against CanvasKit itself, loaded into
 * Node: what the file has engraved or printed is what the canvas draws, in the same place,
 * as deep and in the same colours.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type { CanvasKit, Paint, Surface } from "../src/renderer/canvas/kit.ts";
import {
  DRAWN_PER_MM,
  drawnPictures,
  LEAST_PER_MM,
  THINNEST_LINE,
} from "../src/shared/document/drawn-shapes.ts";
import {
  type Gradient,
  gradientGeometry,
  sortedStops,
} from "../src/shared/document/gradient.ts";
import type {
  DrawObject,
  Matrix,
  Picture,
} from "../src/shared/document/model.ts";
import { decodePng, type Pixels } from "../src/shared/png.ts";

const require = createRequire(import.meta.url);
const kit = await (
  require("canvaskit-wasm") as (options: {
    locateFile(file: string): string;
  }) => Promise<CanvasKit>
)({ locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`) });

/** A shape with its colours, at a place. */
function shape(
  name: string,
  what: Record<string, unknown>,
  style: Partial<DrawObject["style"]>,
  transform: Matrix = [1, 0, 0, 1, 0, 0],
): DrawObject {
  return {
    id: name,
    name,
    process: null,
    transform,
    style: { fill: null, stroke: null, strokeWidth: 0, ...style },
    ...what,
  } as unknown as DrawObject;
}

const rect = (width: number, height: number) => ({
  kind: "rect",
  width,
  height,
  cornerRadius: 0,
});

function pixelsOf(picture: Picture | undefined): Pixels {
  assert.ok(picture);
  const pixels = decodePng(
    new Uint8Array(Buffer.from(picture.src.split(",")[1] as string, "base64")),
  );
  assert.ok(pixels);
  return pixels;
}

/** The pixel of a picture at a point on the artboard, in RGBA. */
function at(picture: Picture | undefined, x: number, y: number): number[] {
  const { width, height, rgba } = pixelsOf(picture);
  const { transform, width: wide, height: high } = picture as Picture;
  const column = Math.floor(((x - transform[4]) / wide) * width);
  const row = Math.floor(((y - transform[5]) / high) * height);
  return [
    ...rgba.subarray(
      (row * width + column) * 4,
      (row * width + column + 1) * 4,
    ),
  ];
}

/** A gradient as the canvas has CanvasKit draw it (draw.ts). */
function shaded(object: DrawObject, gradient: Gradient): Paint {
  const geometry = gradientGeometry(object, gradient);
  assert.ok(geometry);
  const stops = sortedStops(gradient);
  const colors = stops.map((stop) => kit.parseColorString(stop.color));
  const offsets = stops.map((stop) => stop.offset);
  const paint = new kit.Paint();
  paint.setAntiAlias(true);
  paint.setShader(
    geometry.kind === "linear"
      ? kit.Shader.MakeLinearGradient(
          [...geometry.start],
          [...geometry.end],
          colors,
          offsets,
          kit.TileMode.Clamp,
        )
      : kit.Shader.MakeRadialGradient(
          [...geometry.centre],
          geometry.radius,
          colors,
          offsets,
          kit.TileMode.Clamp,
        ),
  );
  return paint;
}

/** The same shapes as CanvasKit draws them, over the same box at the same pixels. */
function asCanvas(
  shapes: readonly (DrawObject & { readonly outline: string })[],
  picture: Picture,
  { width, height }: Pixels,
): Uint8Array {
  const surface = kit.MakeSurface(width, height) as Surface;
  const canvas = surface.getCanvas();
  canvas.clear(kit.Color4f(0, 0, 0, 0));
  const [across, down] = [width / picture.width, height / picture.height];
  canvas.concat([
    across,
    0,
    -picture.transform[4] * across,
    0,
    down,
    -picture.transform[5] * down,
    0,
    0,
    1,
  ]);
  for (const each of shapes) {
    const [a, b, c, d, e, f] = each.transform;
    const { fill, stroke, strokeWidth, gradient } = each.style;
    canvas.save();
    canvas.concat([a, c, e, b, d, f, 0, 0, 1]);
    const path = kit.Path.MakeFromSVGString(each.outline);
    assert.ok(path);
    const plain = (color: string): Paint => {
      const paint = new kit.Paint();
      paint.setAntiAlias(true);
      paint.setColor(kit.parseColorString(color));
      return paint;
    };
    if (gradient) {
      canvas.drawPath(path, shaded(each, gradient));
    } else if (fill) {
      canvas.drawPath(path, plain(fill));
    }
    if (stroke) {
      const paint = plain(stroke);
      paint.setStyle(kit.PaintStyle.Stroke);
      paint.setStrokeWidth(strokeWidth);
      canvas.drawPath(path, paint);
    }
    canvas.restore();
  }
  surface.flush();
  const image = surface.makeImageSnapshot();
  return image.readPixels(0, 0, {
    width,
    height,
    colorType: kit.ColorType.RGBA_8888,
    alphaType: kit.AlphaType.Unpremul,
    colorSpace: kit.ColorSpace.SRGB,
  }) as Uint8Array;
}

const STAR =
  "M50 0L61.8 35.4L100 35.4L69.1 57.3L80.9 92.7L50 70.8L19.1 92.7L30.9 57.3L0 35.4L38.2 35.4Z";
const path = (d: string) => ({ kind: "path", d, outline: d });
const box = (width: number, height: number) => ({
  ...rect(width, height),
  outline: `M0 0H${width}V${height}H0Z`,
});

describe("shapes drawn as a picture", () => {
  it("look as the canvas draws them: holes, lines, gradients and what lies over another, turned, mirrored and stretched", () => {
    const shapes = [
      shape("Himmel", box(60, 40), {
        fill: "#112244",
        stroke: "#000000",
        strokeWidth: 1,
        gradient: {
          kind: "linear",
          angle: 60,
          stops: [
            { offset: 0, color: "#112244" },
            { offset: 0.4, color: "#aa3366" },
            { offset: 1, color: "#ffcc88" },
          ],
        },
      }),
      // Round from its middle, of a shape stretched and mirrored.
      shape(
        "Sonne",
        path("M-8 -8L8 -8L10 0L8 8L-8 8Z"),
        {
          fill: "#ffffff",
          gradient: {
            kind: "radial",
            angle: 0,
            stops: [
              { offset: 0, color: "#ffffff" },
              { offset: 1, color: "#ff8800" },
            ],
          },
        },
        [-1.4, 0.2, 0.1, 0.7, 30, 26],
      ),
      // Its corners sharp, its line as much wider as it is larger.
      shape(
        "Stern",
        path(STAR),
        { stroke: "#ffffff", strokeWidth: 6 },
        [0.15, 0.05, -0.05, 0.15, 10, 4],
      ),
      // A hole turns the other way; a part within that turns the same way fills.
      shape("Ring", path("M45 5H57V17H45Z M48 8V14H54V8Z M50 10H52V12H50Z"), {
        fill: "#22aa44",
      }),
      // An open line, whose end meets itself, and one that turns back.
      shape("Zug", path("M20 32L40 32L42 36L30 36"), {
        stroke: "#dd00aa",
        strokeWidth: 0.8,
      }),
      shape("Hin und her", path("M46 24L56 24L46 24.5"), {
        stroke: "#003355",
        strokeWidth: 0.6,
      }),
    ] as (DrawObject & { outline: string })[];
    const { pictures, empty } = drawnPictures(shapes);
    assert.deepEqual(empty, []);
    const [picture] = pictures;
    assert.ok(picture && pictures.length === 1);
    assert.equal(picture.name, "Himmel +5");
    assert.equal(picture.id, "Himmel");
    assert.deepEqual(picture.transform, [1, 0, 0, 1, -0.5, -0.5]);
    assert.deepEqual([picture.width, picture.height], [61, 41]);
    const mine = pixelsOf(picture);
    assert.deepEqual(
      [mine.width, mine.height],
      [61 * DRAWN_PER_MM, 41 * DRAWN_PER_MM],
    );
    const canvas = asCanvas(shapes, picture, mine);
    // Of 640,000 pixels, only some on an edge differ, where the smoothing does.
    let apart = 0;
    let most = 0;
    for (let pixel = 0; pixel < canvas.length; pixel += 4) {
      const far = Math.max(
        ...[0, 1, 2, 3].map((channel) =>
          Math.abs(
            (canvas[pixel + channel] as number) -
              (mine.rgba[pixel + channel] as number),
          ),
        ),
      );
      apart += far > 24 ? 1 : 0;
      most = Math.max(most, far);
    }
    assert.ok(apart < 200, `${apart} pixels apart, by up to ${most}`);
  });

  it("share a picture where their boxes overlap, also by one that joins two others, and get one each where they lie apart", () => {
    const black = { fill: "#000000" };
    const { pictures } = drawnPictures([
      shape("A", rect(10, 10), black),
      shape("Allein", rect(5, 5), black, [1, 0, 0, 1, 100, 0]),
      shape("B", rect(10, 10), black, [1, 0, 0, 1, 20, 0]),
      shape("Weiß", rect(14, 4), { fill: "#ffffff" }, [1, 0, 0, 1, 8, 2]),
      // Only touches.
      shape("Rand", rect(5, 5), black, [1, 0, 0, 1, 105, 0]),
    ]);
    assert.deepEqual(
      pictures.map(({ name, transform, width, height }) => [
        name,
        transform[4],
        width,
        height,
      ]),
      [
        ["A +2", 0, 30, 10],
        ["Allein", 100, 5, 5],
        ["Rand", 105, 5, 5],
      ],
    );
    // The white one hides the dark ones below it, and nothing is drawn beside them.
    assert.deepEqual(at(pictures[0], 5, 5), [0, 0, 0, 255]);
    assert.deepEqual(at(pictures[0], 9, 4), [255, 255, 255, 255]);
    assert.deepEqual(at(pictures[0], 15, 8).at(3), 0);
  });

  it("covers a pixel as far as a shape reaches into it", () => {
    // A rectangle of 1 mm and a fortieth: the last of its pixels a part of one.
    const { pictures } = drawnPictures([
      shape("Grund", rect(2, 2), { fill: "#ffffff" }),
      shape("Kante", rect(1 + 0.5 / DRAWN_PER_MM, 1), { fill: "#000000" }),
    ]);
    const row = (column: number) =>
      at(pictures[0], (column + 0.5) / DRAWN_PER_MM, 0.5);
    assert.deepEqual(row(DRAWN_PER_MM - 1), [0, 0, 0, 255]);
    assert.deepEqual(row(DRAWN_PER_MM), [128, 128, 128, 255]);
    assert.deepEqual(row(DRAWN_PER_MM + 1), [255, 255, 255, 255]);
  });

  it("draws a hairline as wide as the beam, a shape without a colour as a black one, and names what covers nothing", () => {
    const { pictures, empty } = drawnPictures([
      shape("Haar", path("M0 0H10"), { stroke: "#888888" }),
      shape("Farblos", rect(6, 4), {}, [1, 0, 0, 1, 20, 0]),
      shape(
        "Text",
        { kind: "text", text: "A", fontSize: 5 },
        { fill: "#000000" },
      ),
      shape("Strich", path("M0 9H5"), { fill: "#000000" }),
      shape("Punkt", path("M50 5L50 5Z"), {
        stroke: "#000000",
        strokeWidth: 1,
      }),
      // A line without an area is only its line.
      shape("Gefüllt", path("M0 20H5"), {
        fill: "#ff0000",
        stroke: "#000000",
        strokeWidth: 1,
      }),
      // Two lines of which one is a point.
      shape("Punkte", path("M30 5L30 5M30 5V9"), {
        stroke: "#000000",
        strokeWidth: 1,
      }),
    ]);
    const [hair, bare, flat, line] = pictures;
    assert.ok(Math.abs((hair?.height as number) - THINNEST_LINE) < 1e-9);
    assert.deepEqual(at(hair, 5, 0).slice(0, 3), [136, 136, 136]);
    assert.ok(Math.abs((bare?.width as number) - 6 - THINNEST_LINE) < 1e-9);
    assert.equal(at(bare, 20, 2)[3], 255);
    assert.equal(at(bare, 23, 2)[3], 0);
    assert.deepEqual([flat?.width, flat?.height], [5, 1]);
    assert.deepEqual(at(flat, 2, 20), [0, 0, 0, 255]);
    assert.deepEqual([line?.width, line?.height], [1, 4]);
    assert.deepEqual(
      empty.map(({ name }) => name),
      ["Text", "Strich", "Punkt"],
    );
  });

  it("is as fine as a laser engraves, coarser where it is large, and within the pixels that a picture may have", () => {
    const large = drawnPictures([
      shape("Platte", rect(240, 240), { fill: "#777777" }),
    ]).pictures;
    const across = pixelsOf(large[0]).width / 240;
    assert.ok(across > LEAST_PER_MM && across < DRAWN_PER_MM, `${across}`);
    const { pictures } = drawnPictures([
      shape("Bett", rect(615, 320), { fill: "#777777" }),
    ]);
    const { width, height, rgba } = pixelsOf(pictures[0]);
    assert.ok(width * height <= 25_000_000);
    assert.ok(width / 615 > 11, `${width / 615} pixels per mm`);
    assert.deepEqual([...rgba.subarray(-4)], [119, 119, 119, 255]);
  });
});

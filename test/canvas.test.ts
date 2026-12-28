import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import {
  ANCHOR,
  BED_VEIL,
  BLANK_COLOR,
  besideBlank,
  DARK,
  DECODED_DRAW,
  DECODING_TINT,
  decodeOffPage,
  decodingPictures,
  drawDocument,
  drawFindingMark,
  drawGuides,
  drawHighlight,
  drawMarquee,
  drawMeasure,
  drawnAtOnce,
  drawPoints,
  drawSelection,
  drawSnapMark,
  FINDING_COLOR,
  forgetKit,
  GUIDE_COLOR,
  HANDLE,
  HANDLE_END,
  HOLDER_COLOR,
  KEPT_PATHS,
  keepPicturesOf,
  LAST_SHOWN,
  LIGHT,
  PROCESS_LINES,
  pathBounds,
  pictureBytes,
  pictureFailed,
  picturesFor,
  picturesReady,
  RESERVED_TINT,
  ROTATE_GAP,
  TURNED,
  UNSURE_COLOR,
  ZONE_COLOR,
  zonePath,
} from "../src/renderer/canvas/draw.ts";
import type { Canvas, Kit } from "../src/renderer/canvas/kit.ts";
import {
  MAX_PIXELS,
  nothingCanvas,
  rasterize,
  rasterizeReady,
  rasterizeView,
  rasterSize,
} from "../src/renderer/canvas/raster.ts";
import {
  fit,
  fitBox,
  fitsAnew,
  LEAST_FIT,
  MARGIN,
  MAX_SCALE,
  MIN_SCALE,
  multiply,
  pan,
  toDocument,
  viewMatrix,
  zoom,
} from "../src/renderer/canvas/view.ts";
import {
  accentOf,
  canvasColors,
  chatEventHtml,
  escapeHtml,
  fileForKey,
  historyForKey,
  layerRows,
  markdownHtml,
  mount,
  offeredReplies,
  PANELS,
  TOOLS,
  toolForKey,
  userMessageHtml,
  zoomForKey,
} from "../src/renderer/page.ts";
import { measurement, measurementText } from "../src/renderer/tools/measure.ts";
import type { ChatEntry } from "../src/shared/chat-log.ts";
import type { DeviceTestsState } from "../src/shared/device-tests.ts";
import { rgbOf } from "../src/shared/document/compare.ts";
import type { DocumentBlank } from "../src/shared/document/document-blank.ts";
import { LOOKS, type Look } from "../src/shared/document/look.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  IDENTITY,
  type Matrix,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import {
  apply,
  applyAll,
  type Operation,
} from "../src/shared/document/operations.ts";
import { startVariantsEdit } from "../src/shared/document/variants.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";
import { encodePng } from "../src/shared/png.ts";
import { DEFAULT_SETTINGS } from "../src/shared/settings.ts";
import { solidModel } from "../src/shared/solid/model.ts";
import { packedModel } from "../src/shared/solid/packed.ts";
import { wholeChat } from "./whole-chat.ts";

describe("the view", () => {
  it("fits the artboard into the middle of the canvas, with its margin", () => {
    const view = fit({ width: 300, height: 200 }, 1000, 600);
    assert.equal(view.scale, (600 - 2 * MARGIN) / 200);
    assert.equal(view.offsetY, MARGIN);
    assert.equal(view.offsetX, (1000 - 300 * view.scale) / 2);
    assert.equal(fit({ width: 1, height: 1 }, 1e6, 1e6).scale, MAX_SCALE);
    // In the part that the controls leave free.
    const free = fit({ width: 300, height: 200 }, 1000, 600, {
      top: 64,
      right: 344,
      bottom: 0,
      left: 72,
    });
    assert.equal(
      free.scale,
      Math.min((1000 - 416 - 64) / 300, (600 - 64 - 64) / 200),
    );
    assert.equal(free.offsetX, 72 + (1000 - 416 - 300 * free.scale) / 2);
    assert.equal(free.offsetY, 64 + (600 - 64 - 200 * free.scale) / 2);
    // A bar below as one above: less room, and its middle higher.
    const above = fit({ width: 300, height: 200 }, 1000, 600, {
      top: 0,
      right: 0,
      bottom: 100,
      left: 0,
    });
    assert.equal(above.scale, (600 - 100 - 2 * MARGIN) / 200);
    assert.ok(Math.abs(above.offsetY - MARGIN) < 1e-9);
    assert.equal(fit({ width: 1e6, height: 1e6 }, 10, 10).scale, MIN_SCALE);
  });

  it("fits a drawing in place of another anew while the user never moved the view", () => {
    const x1 = { width: 615, height: 320 };
    const c1 = { width: 304.8, height: 304.8 };
    assert.equal(fitsAnew(x1, c1, true), true);
    assert.equal(fitsAnew(x1, { ...x1, height: 300 }, true), true);
    // A view that the user moved stays, as does that of an artboard of the same size.
    assert.equal(fitsAnew(x1, c1, false), false);
    assert.equal(fitsAnew(x1, { ...x1 }, true), false);
    // The first drawing fits by itself.
    assert.equal(fitsAnew(undefined, x1, true), false);
  });

  it("fits a box of the artboard, such as the selection, a line keeping some room", () => {
    const box = fitBox({ x: 100, y: 50, width: 20, height: 10 }, 1000, 600);
    assert.equal(box.scale, (1000 - 2 * MARGIN) / 20);
    // The middle of the box lies in the middle of the canvas.
    assert.deepEqual(toDocument(box, 500, 300), [110, 55]);
    const line = fitBox({ x: 0, y: 5, width: 10, height: 0 }, 1000, 600);
    assert.equal(line.scale, Math.min(936 / 10, 536 / LEAST_FIT));
    assert.deepEqual(toDocument(line, 500, 300), [5, 5]);
  });

  it("zooms about the point under the pointer, and pans", () => {
    const view = { scale: 2, offsetX: 10, offsetY: 20 };
    const before = toDocument(view, 110, 220);
    const zoomed = zoom(view, 3, 110, 220);
    assert.equal(zoomed.scale, 6);
    assert.deepEqual(toDocument(zoomed, 110, 220), before);
    assert.equal(zoom(view, 1e9, 0, 0).scale, MAX_SCALE);
    assert.deepEqual(pan(view, 5, -5), { scale: 2, offsetX: 15, offsetY: 15 });
  });

  it("multiplies transforms as SVG does, b first", async () => {
    await fc.assert(
      fc.property(
        // + 0 makes the -0 of fast-check a 0, which a product of matrices gives.
        fc.double({ min: -100, max: 100, noNaN: true }).map((x) => x + 0),
        fc.double({ min: -100, max: 100, noNaN: true }).map((y) => y + 0),
        (x, y) => {
          const view = { scale: 3, offsetX: x, offsetY: y };
          assert.deepEqual(
            multiply(viewMatrix(view), IDENTITY),
            viewMatrix(view),
          );
        },
      ),
    );
    // Translate by (1, 2), then scale by 2: the point (0, 0) lands at (2, 4).
    assert.deepEqual(
      multiply([2, 0, 0, 2, 0, 0], [1, 0, 0, 1, 1, 2]),
      [2, 0, 0, 2, 2, 4],
    );
    // Any two: b takes a point somewhere, and a takes it on from there.
    type Matrix = ReturnType<typeof multiply>;
    const at = ([a, b, c, d, e, f]: Matrix, [x, y]: readonly number[]) => [
      a * (x as number) + c * (y as number) + e,
      b * (x as number) + d * (y as number) + f,
    ];
    const [first, second]: Matrix[] = [
      [2, 3, 5, 7, 11, 13],
      [17, 19, 23, 29, 31, 37],
    ];
    for (const point of [
      [0, 0],
      [1, 0],
      [0, 1],
    ]) {
      assert.deepEqual(
        at(multiply(second as Matrix, first as Matrix), point),
        at(second as Matrix, at(first as Matrix, point)),
      );
    }
  });
});

/** A fake of CanvasKit and of its canvas, which records the calls of drawing. */
function fakeKit(
  pathParses = true,
  clip: readonly number[] = [-1e6, -1e6, 1e6, 1e6],
) {
  const calls: string[] = [];
  let deleted = 0;
  class Paint {
    color = "";
    style = "";
    width = 0;
    setAntiAlias() {}
    setColor(color: string) {
      this.color = color;
    }
    setStyle(style: string) {
      this.style = style;
    }
    setStrokeWidth(width: number) {
      this.width = width;
    }
    setShader(shader: string) {
      this.color = shader;
    }
    setAlphaf(alpha: number) {
      this.color = `${this.color}@${alpha}`;
    }
    setColorFilter(filter: string) {
      this.color = `${this.color}&${filter}`;
    }
    setPathEffect(effect: { dash: string }) {
      this.color = `${this.color}&${effect.dash}`;
    }
    delete() {
      deleted += 1;
    }
  }
  const kit = {
    Paint,
    PaintStyle: { Fill: "fill", Stroke: "stroke" },
    PathEffect: {
      MakeDash: (intervals: number[]) => ({
        dash: `dash ${intervals.join(" ")}`,
        delete() {
          deleted += 1;
        },
      }),
    },
    // A filter that burns a picture into a material, by its colour.
    ColorFilter: {
      MakeMatrix: (rows: number[]) =>
        Object.assign(
          new String(
            `burn ${[4, 9, 14].map((at) => Math.round((rows[at] as number) * 255)).join(",")}`,
          ),
          { delete: () => calls.push("filter.delete") },
        ),
    },
    ClipOp: { Intersect: "intersect", Difference: "difference" },
    parseColorString: (color: string) => color,
    Color4f: (r: number, g: number, b: number, a: number) =>
      `rgba(${[r, g, b].map((part) => Math.round(part * 255)).join(",")},${Math.round(a * 1000) / 1000})`,
    XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
    TileMode: { Clamp: "clamp" },
    // A picture decodes from four bytes or more, as a fake of two pixels by one.
    MakeImageFromEncoded: (bytes: Uint8Array) =>
      bytes.length >= 4
        ? {
            width: () => 2,
            height: () => 1,
            delete: () => calls.push("image.delete"),
          }
        : null,
    Shader: {
      MakeLinearGradient: (
        start: number[],
        end: number[],
        colors: string[],
        offsets: number[],
      ) =>
        Object.assign(
          new String(
            `linear(${start.join(",")} ${end.join(",")} ${colors.join(",")} ${offsets.join(",")})`,
          ),
          { delete: () => calls.push("shader.delete") },
        ),
      MakeRadialGradient: (
        centre: number[],
        radius: number,
        colors: string[],
        offsets: number[],
      ) =>
        Object.assign(
          new String(
            `radial(${centre.join(",")} ${radius} ${colors.join(",")} ${offsets.join(",")})`,
          ),
          { delete: () => calls.push("shader.delete") },
        ),
    },
    RRectXY: (rect: number[], rx: number) => [...rect, rx],
    Path: {
      MakeFromSVGString: (d: string) =>
        pathParses
          ? {
              d,
              computeTightBounds: () => new Float32Array([1, 2, 3, 4]),
              delete: () => calls.push("path.delete"),
            }
          : null,
    },
  } as unknown as Kit;
  const record =
    (name: string) =>
    (...args: unknown[]) =>
      calls.push(
        `${name} ${args.map((arg) => (arg instanceof Paint ? `${arg.style}:${arg.color}:${arg.width}` : JSON.stringify(arg))).join(" ")}`,
      );
  const canvas = {
    clear: record("clear"),
    save: record("save"),
    restore: record("restore"),
    concat: record("concat"),
    drawRect: record("rect"),
    drawRRect: record("rrect"),
    drawOval: record("oval"),
    drawPath: record("path"),
    drawLine: record("line"),
    clipRect: record("clip"),
    getDeviceClipBounds: () => Int32Array.from(clip),
    drawImageRect: (
      _image: unknown,
      from: number[],
      to: number[],
      { color }: Paint,
    ) => {
      calls.push(`image ${JSON.stringify(from)} ${JSON.stringify(to)}`);
      // How it is drawn, where not in its own colours.
      if (color) {
        calls.push(`image in ${color}`);
      }
    },
  } as unknown as Canvas;
  return { kit, canvas, calls, deleted: () => deleted };
}

describe("the picture of the artboard", () => {
  /** A fake kit whose surfaces draw on the fake canvas and encode as told. */
  function rasterKit(surface: boolean, encoded: Uint8Array | null) {
    const fake = fakeKit();
    const sizes: number[][] = [];
    Object.assign(fake.kit, {
      MakeSurface: (width: number, height: number) => {
        sizes.push([width, height]);
        return surface
          ? {
              getCanvas: () => fake.canvas,
              makeImageSnapshot: () => ({
                encodeToBytes: () => encoded,
                delete: () => fake.calls.push("snapshot.delete"),
              }),
              delete: () => fake.calls.push("surface.delete"),
            }
          : null;
      },
    });
    return { ...fake, sizes };
  }
  const document = createDocument({ width: 25.4, height: 50.8 });

  it("takes as many pixels as the density gives the artboard", () => {
    assert.deepEqual(rasterSize(document, 100), { width: 100, height: 200 });
    assert.deepEqual(
      rasterSize(createDocument({ width: 0.01, height: 1 }), 1),
      {
        width: 1,
        height: 1,
      },
    );
  });

  it("draws the artboard white, without its edge, and encodes it", () => {
    const png = new Uint8Array([137, 80, 78, 71]);
    const fake = rasterKit(true, png);
    assert.equal(rasterize(fake.kit, document), png);
    assert.deepEqual(fake.sizes, [[300, 600]]);
    assert.equal(fake.calls[0], 'clear "#ffffff"');
    assert.ok(
      fake.calls.includes(
        "rect [0,0,25.4,50.8] stroke:#ffffff:0.08466666666666667",
      ),
    );
    assert.deepEqual(fake.calls.slice(-2), [
      "snapshot.delete",
      "surface.delete",
    ]);
    // Its corner in the corner of the picture, at 10 pixels a mm.
    const whole = rasterKit(true, png);
    rasterize(whole.kit, document, 254);
    assert.equal(
      whole.calls.find((call) => call.startsWith("concat")),
      "concat [10,0,0,0,10,0,0,0,1]",
    );
  });

  it("draws a region of the artboard at full size, its outlines by process, over the bed", () => {
    const png = new Uint8Array([137, 80, 78, 71]);
    const welcome = welcomeDocument();
    const fake = rasterKit(true, png);
    assert.equal(
      rasterize(fake.kit, welcome, 254, null, {
        region: { x: 10, y: 20, width: 30, height: 15 },
        outline: true,
      }),
      png,
    );
    // 10 pixels per mm, from the corner of the region.
    assert.deepEqual(fake.sizes, [[300, 150]]);
    assert.ok(
      fake.calls.some((call) => call.startsWith("concat [10,0,-100,0,10,-200")),
    );
    // Each outline in the colour of its process, nothing filled.
    const lines = fake.calls.filter((call) =>
      /stroke:#[0-9a-f]+:0$/.test(call),
    );
    assert.ok(
      lines.some((call) => call.endsWith(`stroke:${PROCESS_LINES.cut}:0`)),
    );
    assert.ok(
      lines.some((call) =>
        call.endsWith(`stroke:${PROCESS_LINES["engrave-vector"]}:0`),
      ),
    );
    assert.ok(!fake.calls.some((call) => / fill:#(?!ffffff)/.test(call)));
    // The photo of the bed under the drawing, whether the window shows it or not.
    const bed = {
      shown: false,
      kept: false,
      photo: {
        src: "data:image/jpeg;base64,AAAAAA==",
        x: 0,
        y: 0,
        width: 300,
        height: 200,
        taken: "2026-12-05T10:00:00.000Z",
        camera: "far" as const,
        thickness: 3,
      },
    };
    const photographed = rasterKit(true, png);
    rasterize(photographed.kit, { ...welcome, bed }, 25.4, null, { bed: true });
    assert.ok(photographed.calls.includes("image [0,0,2,1] [0,0,300,200]"));
    const without = rasterKit(true, png);
    rasterize(without.kit, welcome, 25.4, null, { bed: true });
    assert.ok(!without.calls.some((call) => call.startsWith("image ")));
  });

  it("says why where the picture is too large, has no surface or no encoding", () => {
    assert.match(
      String(rasterize(rasterKit(true, null).kit, document, 100_000)),
      /lower density/,
    );
    assert.equal(MAX_PIXELS, 50_000_000);
    assert.match(
      String(rasterize(rasterKit(false, null).kit, document)),
      /no surface/,
    );
    assert.match(
      String(rasterize(rasterKit(true, null).kit, document)),
      /couldn't encode/,
    );
  });

  it("draws the part that a view shows as the light canvas does, for the sketch of the chat", () => {
    const png = new Uint8Array([137, 80, 78, 71]);
    const fake = rasterKit(true, png);
    const view = { scale: 2, offsetX: 10, offsetY: 20 };
    assert.equal(rasterizeView(fake.kit, document, view, 320, 240), png);
    assert.deepEqual(fake.sizes, [[320, 240]]);
    // The grey around the artboard and its edge show where the artboard ends.
    assert.equal(fake.calls[0], `clear "${LIGHT.background}"`);
    assert.ok(
      fake.calls.some((call) => call.includes(`stroke:${LIGHT.edge}`)),
      fake.calls.join("\n"),
    );
    assert.match(
      String(
        rasterizeView(rasterKit(false, null).kit, document, view, 1, 1, 2),
      ),
      /no surface/,
    );
    // Each shape as its hairline alone, over the photo of the bed.
    const drawn = rasterKit(true, png);
    const photo = {
      src: "data:image/jpeg;base64,AAAAAA==",
      x: 0,
      y: 0,
      width: 300,
      height: 200,
      taken: "2026-12-05T10:00:00.000Z",
      camera: "far" as const,
      thickness: 3,
    };
    const welcome = {
      ...welcomeDocument(),
      bed: { shown: true, kept: false, photo },
    };
    rasterizeView(drawn.kit, welcome, view, 320, 240);
    const from = drawn.calls.indexOf("image [0,0,2,1] [0,0,300,200]");
    assert.ok(from > 0);
    const shapes = drawn.calls
      .slice(from)
      .filter((call) => /^(path|rect|rrect|oval) /.test(call))
      // Not the veil over the photo and the edge of the artboard.
      .filter(
        (call) =>
          !call.includes(`fill:${LIGHT.background}`) &&
          !call.includes(`stroke:${LIGHT.edge}`),
      );
    assert.equal(shapes.length, Object.keys(welcome.objects).length);
    for (const call of shapes) {
      assert.match(call, /stroke:\S+:0$/);
    }
    // One artboard, unless there are more plates.
    const artboards = (plates?: number) => {
      const kit = rasterKit(true, png);
      rasterizeView(kit.kit, document, view, 320, 240, plates);
      return kit.calls.filter((call) => call.includes(`fill:${LIGHT.artboard}`))
        .length;
    };
    assert.equal(artboards(), 1);
    assert.equal(artboards(3), 3);
  });

  it("draws a preview for the chat with its pictures at the size that it shows them, decoded off the page first", async () => {
    const png = new Uint8Array([137, 80, 78, 71]);
    const fake = rasterKit(true, png);
    Object.assign(fake.kit, {
      ColorType: { RGBA_8888: "rgba" },
      AlphaType: { Unpremul: "unpremul" },
      ColorSpace: { SRGB: "srgb" },
      MakeImage: (info: { width: number; height: number }) => ({
        width: () => info.width,
        height: () => info.height,
        delete: () => {},
      }),
      MakeImageFromEncoded: () => assert.fail("nothing decodes on the page"),
    });
    // A picture of 8000 × 4000 pixels, by the head of its PNG, 20 mm wide.
    const head = Buffer.alloc(40);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head);
    head.writeUInt32BE(13, 8);
    head.write("IHDR", 12, "latin1");
    head.writeUInt32BE(8000, 16);
    head.writeUInt32BE(4000, 20);
    const withPicture = applyAll(
      createDocument({ width: 25.4, height: 50.8 }),
      [
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            id: "preview-picture",
            kind: "image",
            name: "preview-picture",
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 20,
            height: 10,
            src: `data:image/png;base64,${head.toString("base64")}`,
          },
        },
      ],
    ).document;
    const asked: string[] = [];
    decodeOffPage({
      decode: async (_src, width, height) => {
        asked.push(`${width} × ${height}`);
        return { width, height, rgba: new Uint8Array(0) };
      },
      decoded: () => {},
    });
    try {
      // At 25.4 dpi it shows 20 pixels wide: 500 × 250, halved four times.
      assert.equal(
        await rasterizeReady(fake.kit, withPicture, 25.4, null, {
          shrunk: true,
        }),
        png,
      );
      assert.deepEqual(asked, ["500 × 250"]);
      assert.ok(fake.calls.includes("image [0,0,500,250] [0,0,20,10]"));
      // Without shrunk, as for an export, nothing is decoded first.
      fake.calls.length = 0;
      assert.equal(await rasterizeReady(fake.kit, document, 25.4, null), png);
      assert.match(
        String(
          await rasterizeReady(fake.kit, document, 100_000, null, {
            shrunk: true,
          }),
        ),
        /lower density/,
      );
      assert.deepEqual(asked, ["500 × 250"]);
    } finally {
      decodeOffPage(null);
    }
    // The canvas that draws nothing answers as a canvas does.
    const none = nothingCanvas(30, 20);
    assert.equal(none.save(), 0);
    assert.deepEqual([...none.getDeviceClipBounds()], [0, 0, 30, 20]);
  });
});

describe("the smart guides", () => {
  it("draw a line of a pixel across or down, in the colour of the guides", () => {
    const fake = fakeKit();
    drawGuides(
      fake.kit,
      fake.canvas,
      [
        { axis: "x", at: 10, from: 0, to: 20 },
        { axis: "y", at: 5, from: 1, to: 2 },
      ],
      { scale: 2, offsetX: 10, offsetY: 5 },
      2,
    );
    assert.deepEqual(
      fake.calls.filter((call) => call.startsWith("line ")),
      [
        `line 30 5 30 45 stroke:${GUIDE_COLOR}:2`,
        `line 12 15 14 15 stroke:${GUIDE_COLOR}:2`,
      ],
    );
    assert.equal(fake.deleted(), 1);
  });
});

describe("the selection rectangle", () => {
  it("draws a faint fill in the accent and its edge", () => {
    const fake = fakeKit();
    drawMarquee(
      fake.kit,
      fake.canvas,
      { x: 1, y: 2, width: 3, height: 4 },
      { scale: 2, offsetX: 10, offsetY: 5 },
      "#0a84ff",
      2,
    );
    assert.deepEqual(
      fake.calls.filter((call) => call.startsWith("rect ")),
      [
        "rect [12,9,6,8] fill:#0a84ff@0.12:0",
        "rect [12,9,6,8] stroke:#0a84ff:2",
      ],
    );
    assert.equal(fake.deleted(), 2);
  });
});

describe("the tool Measure", () => {
  it("tells the distance and the angle counter-clockwise from the right", () => {
    assert.deepEqual(measurement([0, 0], [3, -4]), {
      distance: 5,
      angle: (Math.atan2(4, 3) * 180) / Math.PI,
    });
    assert.equal(measurement([0, 0], [-1, 0]).angle, 180);
    assert.equal(measurementText([10, 10], [20, 0]), "14.14 mm · 45°");
    assert.equal(measurementText([0, 0], [0, 2.5], "de"), "2,5 mm · -90°");
  });

  it("draws its line and marks its ends", () => {
    const fake = fakeKit();
    drawMeasure(
      fake.kit,
      fake.canvas,
      [0, 0],
      [10, 5],
      { scale: 2, offsetX: 10, offsetY: 5 },
      "#0a84ff",
      1,
    );
    assert.deepEqual(
      fake.calls.filter((call) => /^(line|oval) /.test(call)),
      [
        "line 10 5 30 15 stroke:#0a84ff:1",
        "oval [7,2,6,6] fill:#0a84ff:0",
        "oval [27,12,6,6] fill:#0a84ff:0",
      ],
    );
    assert.equal(fake.deleted(), 2);
  });
});

describe("drawDocument", () => {
  const view = { scale: 2, offsetX: 10, offsetY: 5 };

  it("shows the bed of the laser under the drawing, in the window alone", () => {
    const zone = [
      [
        [10, 0],
        [20, 0],
        [20, 10],
      ],
    ] as const;
    const bed = {
      shown: true,
      kept: false,
      photo: {
        src: "data:image/jpeg;base64,AAAAAA==",
        x: -5,
        y: 2,
        width: 615,
        height: 320,
        taken: "2026-12-05T10:00:00.000Z",
        camera: "far" as const,
        thickness: 3,
      },
      zone,
    };
    const document = { ...createDocument({ width: 20, height: 10 }), bed };
    assert.equal(zonePath(zone), "M10 0 L20 0 L20 10 Z");
    const window = fakeKit();
    drawDocument(
      window.kit,
      window.canvas,
      document,
      view,
      LIGHT,
      null,
      false,
      null,
      true,
    );
    // The plates of an order beside the artboard, each a sheet like it.
    const plated = fakeKit();
    drawDocument(
      plated.kit,
      plated.canvas,
      document,
      view,
      LIGHT,
      null,
      false,
      null,
      false,
      3,
    );
    for (const x of [40, 80]) {
      assert.ok(
        plated.calls.some((call) =>
          call.startsWith(`rect [${x},0,20,10] fill:${LIGHT.artboard}`),
        ),
        `a plate at ${x}`,
      );
    }
    assert.ok(
      !window.calls.some((call) => call.startsWith("rect [40,0,20,10]")),
    );
    // All of the photo, as xTool Studio shows it; beyond the artboard under a veil.
    const image = window.calls.indexOf("image [0,0,2,1] [0,0,615,320]");
    assert.ok(image > 0);
    assert.equal(window.calls[image - 1], "concat [1,0,-5,0,1,2,0,0,1]");
    const clip = window.calls.indexOf('clip [0,0,20,10] "difference" true');
    assert.ok(clip > image);
    assert.equal(
      window.calls[clip + 1],
      `rect [-5,2,615,320] fill:${LIGHT.background}@${BED_VEIL}:0`,
    );
    assert.ok(!window.calls.some((call) => call.includes('"intersect"')));
    assert.ok(
      window.calls.some(
        (call) =>
          call.startsWith('path {"d":"M10 0 L20 0 L20 10 Z"') &&
          call.endsWith(`stroke:${ZONE_COLOR}:0.75`),
      ),
    );
    // Not in a picture of the artboard, nor in the look of the material, nor hidden by
    // the toggles of the status bar, whatever an older drawing said; a zone without a
    // photo, and one that CanvasKit can't read, as they are.
    for (const [look, flag] of [
      [null, false],
      [Object.values(LOOKS)[0], true],
      [null, { photo: false, found: false }],
    ] as const) {
      const other = fakeKit();
      drawDocument(
        other.kit,
        other.canvas,
        { ...document, bed: { ...bed, shown: false } },
        view,
        LIGHT,
        null,
        false,
        look ?? null,
        flag,
      );
      assert.ok(!other.calls.some((call) => call.startsWith("clip")));
      assert.ok(!other.calls.some((call) => call.includes(ZONE_COLOR)));
    }
    // Each toggle alone: the photo without what was found, or what was found alone.
    for (const [photo, found] of [
      [true, false],
      [false, true],
    ] as const) {
      const half = fakeKit();
      drawDocument(
        half.kit,
        half.canvas,
        { ...document, bed: { ...bed, holders: [zone] } },
        view,
        LIGHT,
        null,
        false,
        null,
        { photo, found },
      );
      assert.equal(
        half.calls.some((call) => call.startsWith("image")),
        photo,
      );
      assert.equal(
        half.calls.some((call) => call.includes(ZONE_COLOR)),
        found,
      );
      assert.equal(
        half.calls.some((call) => call.includes(HOLDER_COLOR)),
        found,
      );
    }
    const bare = fakeKit();
    drawDocument(
      bare.kit,
      bare.canvas,
      { ...document, bed: { shown: true, kept: false, zone, holders: [zone] } },
      view,
      LIGHT,
      null,
      false,
      null,
      true,
    );
    assert.ok(!bare.calls.some((call) => call.startsWith("image")));
    assert.ok(bare.calls.some((call) => call.includes(ZONE_COLOR)));
    // An edge that the photo only guesses is dashed, on what is found alone.
    const guessed = {
      ...document,
      bed: {
        shown: true,
        kept: false,
        zone,
        unsure: [
          [
            [1, 2],
            [3, 4],
            [5, 6],
          ] as const,
        ],
      },
    };
    const dashed = fakeKit();
    drawDocument(
      dashed.kit,
      dashed.canvas,
      guessed,
      view,
      LIGHT,
      null,
      false,
      null,
      true,
    );
    assert.ok(
      dashed.calls.some(
        (call) =>
          call.includes("M1 2 L3 4 L5 6") &&
          call.includes(`${UNSURE_COLOR}&dash 3 2`),
      ),
      dashed.calls.join("\n"),
    );
    // The holders, such as clamps, in their own colour.
    assert.ok(
      bare.calls.some((call) => call.endsWith(`stroke:${HOLDER_COLOR}:0.75`)),
    );
    const unread = fakeKit(false);
    drawDocument(
      unread.kit,
      unread.canvas,
      { ...document, bed: { shown: true, kept: false, zone } },
      view,
      LIGHT,
      null,
      false,
      null,
      true,
    );
    assert.ok(!unread.calls.some((call) => call.includes(ZONE_COLOR)));
    const { zone: _zone, ...photoOnly } = bed;
    const plain = fakeKit();
    drawDocument(
      plain.kit,
      plain.canvas,
      { ...document, bed: photoOnly },
      view,
      LIGHT,
      null,
      false,
      null,
      true,
    );
    assert.ok(plain.calls.some((call) => call.startsWith("image")));
    assert.ok(!plain.calls.some((call) => call.includes(ZONE_COLOR)));
  });

  it("veils the photo of the bed beyond the plate that it lies under, as large as that plate's machine", () => {
    const document: Document = {
      ...createDocument({ width: 304.8, height: 304.8, machine: "c1" }),
      plates: 2,
      plateMachines: ["", "x1"],
      bed: {
        shown: true,
        kept: false,
        plate: 1,
        photo: {
          src: "data:image/jpeg;base64,AAAAAA==",
          x: 0,
          y: 0,
          width: 615,
          height: 320,
          taken: "2026-12-05T10:00:00.000Z",
          camera: "far",
          thickness: 3,
        },
      },
    };
    const fake = fakeKit();
    drawDocument(
      fake.kit,
      fake.canvas,
      document,
      view,
      LIGHT,
      null,
      false,
      null,
      true,
      2,
    );
    const clips = fake.calls.filter((call) => call.startsWith("clip"));
    assert.deepEqual(clips, ['clip [0,0,615,320] "difference" true']);
  });

  it("shows an object without a colour as a hairline where the machine makes it, not in a picture to engrave or print", () => {
    const bare = { fill: null, stroke: null, strokeWidth: 3 };
    const document = applyAll(createDocument(), [
      ...(
        [
          ["cut", "cut"],
          ["burnt", "engrave-vector"],
          ["nothing", "none"],
        ] as const
      ).map(
        ([id, process], index): Operation => ({
          type: "add-object",
          layer: "layer-1",
          index,
          object: {
            id,
            name: id,
            kind: "ellipse",
            transform: IDENTITY,
            process,
            style: bare,
            radiusX: 1,
            radiusY: index + 1,
          },
        }),
      ),
    ]).document;
    const drawn = (colors = LIGHT, look = false) => {
      const fake = fakeKit();
      const { objects } = drawDocument(
        fake.kit,
        fake.canvas,
        document,
        view,
        colors,
        null,
        false,
        look ? (LOOKS.slate ?? null) : null,
      );
      return [objects, fake.calls.filter((call) => call.startsWith("oval"))];
    };
    assert.deepEqual(drawn(), [
      3,
      [
        `oval [-1,-2,2,4] stroke:${PROCESS_LINES["engrave-vector"]}:0`,
        // What is cut comes over what is engraved.
        `oval [-1,-1,2,2] stroke:${PROCESS_LINES.cut}:0`,
      ],
    ]);
    assert.deepEqual(drawn({ ...LIGHT, bare: false }), [3, []]);
    assert.deepEqual(drawn(LIGHT, true), [
      2,
      [
        `oval [-1,-2,2,4] stroke:${LOOKS.slate?.engrave}:0.15`,
        `oval [-1,-1,2,2] stroke:${LOOKS.slate?.cut}:0.3`,
      ],
    ]);
  });

  it("outlines the object that a click would take, a picture by its frame", () => {
    const fake = fakeKit();
    const document = welcomeDocument();
    drawHighlight(
      fake.kit,
      fake.canvas,
      document.objects.circle as DrawObject,
      view,
      "#0a84ff",
      2,
    );
    assert.ok(
      fake.calls.some(
        (call) => call.startsWith("path") && call.includes("stroke:#0a84ff:4"),
      ),
    );
    const picture = {
      ...document.objects.frame,
      kind: "image",
      transform: [1, 0, 0, 1, 0, 0],
      width: 10,
      height: 5,
    } as unknown as DrawObject;
    const framed = fakeKit();
    drawHighlight(framed.kit, framed.canvas, picture, view, "#0a84ff");
    assert.ok(
      framed.calls.some((call) =>
        call.includes('"d":"M10 5 L30 5 L30 15 L10 15 Z"'),
      ),
    );
    // An open line stays open.
    const open = fakeKit();
    drawHighlight(
      open.kit,
      open.canvas,
      {
        ...document.objects.star,
        d: "M0 0 L10 0",
        transform: [1, 0, 0, 1, 0, 0],
      } as DrawObject,
      view,
      "#0a84ff",
    );
    assert.ok(open.calls.some((call) => call.includes('"d":"M10 5 L30 5"')));
    // Nothing for a text before its outline, nor where CanvasKit can't read it.
    const bare = fakeKit();
    drawHighlight(
      bare.kit,
      bare.canvas,
      { ...document.objects.title, d: undefined } as unknown as DrawObject,
      view,
      "#0a84ff",
    );
    assert.equal(bare.calls.length, 0);
    const unread = fakeKit(false);
    drawHighlight(
      unread.kit,
      unread.canvas,
      document.objects.circle as DrawObject,
      view,
      "#0a84ff",
    );
    assert.equal(unread.calls.length, 0);
  });

  it("draws an object that only helps as a purple hairline, a picture as its frame", () => {
    const helped = applyAll(welcomeDocument(), [
      { type: "update-object", id: "circle", patch: { helper: true } },
    ]).document;
    const fake = fakeKit();
    drawDocument(fake.kit, fake.canvas, helped, view);
    const circle = fake.calls.filter((call) => call.includes("#af52de"));
    assert.equal(circle.length, 1);
    assert.match(circle[0] as string, /stroke:#af52de:0/);
    // Not in its own colours any more.
    assert.equal(
      fake.calls.some(
        (call) => call.startsWith("oval") && call.includes("fill:"),
      ),
      false,
    );
  });

  it("tints an area kept free in purple under its hairline", () => {
    const kept = applyAll(welcomeDocument(), [
      {
        type: "update-object",
        id: "circle",
        patch: { helper: true, reserved: true },
      },
    ]).document;
    const fake = fakeKit();
    drawDocument(fake.kit, fake.canvas, kept, view);
    assert.deepEqual(
      fake.calls
        .filter((call) => call.includes("#af52de"))
        .map((call) => call.replace(/^oval .* (fill|stroke)/, "$1")),
      [`fill:#af52de@${RESERVED_TINT}:0`, "stroke:#af52de:0"],
    );
  });

  it("draws the place of each variant beside the artboard as a sheet like it, with its edge", () => {
    const document = applyAll(
      welcomeDocument(),
      (
        startVariantsEdit(welcomeDocument(), [], 3) as {
          operations: Operation[];
        }
      ).operations,
    ).document;
    const fake = fakeKit();
    drawDocument(fake.kit, fake.canvas, document, view);
    const sheets = fake.calls.filter((call) =>
      call.startsWith("rect [320,0,300,200]"),
    );
    assert.equal(sheets.length, 2);
    assert.ok(
      fake.calls.some((call) => call.startsWith("rect [640,0,300,200]")),
    );
  });

  it("draws no line thinner than the line width on the screen, as the phone does, but a wider one as it is and one made of its material as its own", () => {
    const rect = (
      id: string,
      strokeWidth: number,
      transform = [1, 0, 0, 1, 0, 0],
    ) => ({
      id,
      kind: "rect",
      name: id,
      transform,
      style: { fill: null, stroke: "#ff0000", strokeWidth },
      process: null,
      width: 10,
      height: 5,
      cornerRadius: 0,
    });
    const base = createDocument({ width: 100, height: 50 });
    const lines = {
      ...base,
      layers: [
        {
          ...base.layers[0],
          process: "cut",
          objects: ["thin", "wide", "twice"],
        },
        {
          id: "engrave",
          name: "Engrave",
          visible: true,
          locked: false,
          process: "engrave",
          objects: ["hairline"],
        },
      ],
      objects: {
        thin: rect("thin", 0.1),
        wide: rect("wide", 5),
        // Twice as large: its own mm are two of the drawing.
        twice: rect("twice", 0.1, [2, 0, 0, 2, 20, 0]),
        hairline: rect("hairline", 0),
      },
    } as unknown as Document;
    const widths = (calls: readonly string[]) =>
      calls
        .filter((call) => call.startsWith("rect [0,0,10,5] stroke:"))
        .map((call) => Number(call.split(":").at(-1)));
    // 3 pixels at 2 pixels a mm: 1.5 mm, 0.75 of the object twice as large.
    const fake = fakeKit();
    drawDocument(
      fake.kit,
      fake.canvas,
      lines,
      view,
      LIGHT,
      null,
      false,
      null,
      false,
      1,
      null,
      null,
      3,
    );
    assert.deepEqual(widths(fake.calls).sort(), [0.75, 1.5, 1.5, 5]);
    // The outline view shows its hairlines as wide.
    const outlined = fakeKit();
    drawDocument(
      outlined.kit,
      outlined.canvas,
      lines,
      view,
      LIGHT,
      null,
      true,
      null,
      false,
      1,
      null,
      null,
      3,
    );
    assert.deepEqual(widths(outlined.calls).sort(), [0.75, 1.5, 1.5, 1.5]);
    // Without a line width, and made of its material, each line has its own width.
    const own = fakeKit();
    drawDocument(own.kit, own.canvas, lines, view);
    assert.deepEqual(widths(own.calls).sort(), [0, 0.1, 0.1, 5]);
    // Made of its material, the lines are as wide as the burn, the line width or not.
    const made = (lineWidth: number) => {
      const fake = fakeKit();
      drawDocument(
        fake.kit,
        fake.canvas,
        lines,
        view,
        LIGHT,
        null,
        false,
        LOOKS["plywood-3"],
        false,
        1,
        null,
        null,
        lineWidth,
      );
      return widths(fake.calls);
    };
    assert.deepEqual(made(3), made(0));
  });

  it("strokes a shape with tabs as its outline with the gaps, on any layer", () => {
    const tabbed = applyAll(welcomeDocument(), [
      {
        type: "update-object",
        id: "frame",
        patch: { tabs: { count: 2, width: 2 } },
      },
      {
        type: "update-object",
        id: "circle",
        patch: { tabs: { count: 3, width: 1 } },
      },
    ]).document;
    const fake = fakeKit();
    drawDocument(fake.kit, fake.canvas, tabbed, view);
    const paths = fake.calls.filter((call) => call.startsWith("path "));
    // The frame on the cutting layer, the circle on the engraving one.
    // Both stroked as open outlines, without a Z, which their gaps leave open.
    assert.ok(
      paths.filter((call) => call.includes('"d":"M') && !call.includes("Z"))
        .length >= 2,
    );
  });

  it("draws the grid on the artboard, in sharp pixels, between its fill and its edge", () => {
    const fake = fakeKit();
    const document = createDocument({ width: 20, height: 10 });
    drawDocument(fake.kit, fake.canvas, document, view, LIGHT, {
      spacing: { minor: 1, major: 10 },
      strength: 0.5,
    });
    const lines = fake.calls.filter((call) => call.startsWith("line "));
    // 21 lines across and 11 down, the thick ones at 0, 10 and 20 mm.
    assert.equal(lines.length, 21 + 11);
    assert.ok(
      lines.includes("line 12.5 5 12.5 25 stroke:rgba(40,60,110,0.035):1"),
    );
    assert.ok(
      lines.includes("line 10.5 5 10.5 25 stroke:rgba(40,60,110,0.16):1"),
    );
    assert.ok(
      lines.includes("line 10 15.5 50 15.5 stroke:rgba(40,60,110,0.035):1"),
    );
    const fill = fake.calls.indexOf(
      `rect [0,0,20,10] fill:${LIGHT.artboard}:0`,
    );
    const edge = fake.calls.indexOf("rect [0,0,20,10] stroke:#b8bac2:0.5");
    assert.ok(fill < fake.calls.indexOf(lines[0] as string));
    assert.ok(edge > fake.calls.indexOf(lines.at(-1) as string));
    // Without strength, only the thick lines; without a grid, none.
    const faint = fakeKit();
    drawDocument(faint.kit, faint.canvas, document, view, DARK, {
      spacing: { minor: 1, major: 10 },
      strength: 0,
    });
    assert.equal(
      faint.calls.filter((call) => call.startsWith("line ")).length,
      3 + 2,
    );
    const none = fakeKit();
    drawDocument(none.kit, none.canvas, document, view);
    assert.ok(!none.calls.some((call) => call.startsWith("line ")));
  });

  it("draws the grid on every plate and on the place of each variant as on the artboard", () => {
    const grid = { spacing: { minor: 1, major: 10 }, strength: 0.5 };
    const minor = "stroke:rgba(40,60,110,0.035):1";
    const major = "stroke:rgba(40,60,110,0.16):1";
    // Four plates of 20 × 10 mm: the second and third 40 and 80 mm to the right of
    // the artboard, the fourth 50 mm under it.
    const plated = fakeKit();
    drawDocument(
      plated.kit,
      plated.canvas,
      createDocument({ width: 20, height: 10 }),
      view,
      LIGHT,
      grid,
      false,
      null,
      false,
      4,
    );
    const lines = plated.calls.filter((call) => call.startsWith("line "));
    assert.equal(lines.length, 4 * (21 + 11));
    for (const [left, top] of [
      [10, 5],
      [90, 5],
      [170, 5],
      [10, 105],
    ] as const) {
      // A thin line 1 mm in, the thick one at 10 mm, and one across 5 mm down, each
      // in the middle of a pixel and as long as the plate.
      assert.ok(
        lines.includes(
          `line ${left + 2.5} ${top} ${left + 2.5} ${top + 20} ${minor}`,
        ),
        `a thin line on the plate at ${left}, ${top}`,
      );
      assert.ok(
        lines.includes(
          `line ${left + 20.5} ${top} ${left + 20.5} ${top + 20} ${major}`,
        ),
        `a thick line on the plate at ${left}, ${top}`,
      );
      assert.ok(
        lines.includes(
          `line ${left} ${top + 10.5} ${left + 40} ${top + 10.5} ${minor}`,
        ),
        `a line across the plate at ${left}, ${top}`,
      );
    }
    // Between the fill of the sheets and their edges.
    const lastFill = plated.calls.indexOf(
      `rect [0,50,20,10] fill:${LIGHT.artboard}:0`,
    );
    const firstEdge = plated.calls.indexOf(
      "rect [0,0,20,10] stroke:#b8bac2:0.5",
    );
    assert.ok(lastFill < plated.calls.indexOf(lines[0] as string));
    assert.ok(firstEdge > plated.calls.indexOf(lines.at(-1) as string));
    // Variants B and C, 320 and 640 mm to the right of an artboard of 300 × 200 mm.
    const document = applyAll(
      welcomeDocument(),
      (
        startVariantsEdit(welcomeDocument(), [], 3) as {
          operations: Operation[];
        }
      ).operations,
    ).document;
    const single = fakeKit();
    drawDocument(
      single.kit,
      single.canvas,
      welcomeDocument(),
      view,
      LIGHT,
      grid,
    );
    const varied = fakeKit();
    drawDocument(varied.kit, varied.canvas, document, view, LIGHT, grid);
    const count = (calls: string[]) =>
      calls.filter((call) => call.startsWith("line ")).length;
    assert.equal(count(varied.calls), 3 * count(single.calls));
    for (const left of [650, 1290]) {
      assert.ok(
        varied.calls.includes(
          `line ${left + 0.5} 5 ${left + 0.5} 405 ${major}`,
        ),
        `a thick line at the left edge of the variant at ${left}`,
      );
    }
  });

  it("shows the blank of the drawing on each plate of it: its rim, a veil beside it and where it takes print", () => {
    const triangle: DocumentBlank = {
      id: "slate",
      name: "Schiefer",
      kind: "flat",
      width: 20,
      height: 10,
      outline: [
        [
          [0, 0],
          [20, 0],
          [10, 10],
        ],
      ],
      area: [
        [
          [5, 2],
          [15, 2],
          [10, 7],
        ],
      ],
    };
    const lines = (blank: DocumentBlank, parses = true, looked = false) => {
      const plated = fakeKit(parses);
      drawDocument(
        plated.kit,
        plated.canvas,
        applyAll(createDocument({ width: 20, height: 10 }), [
          { type: "set-blank", blank },
          { type: "set-plates", plates: 2 },
        ]).document,
        view,
        LIGHT,
        null,
        false,
        looked ? ({ material: null } as never) : null,
        true,
        2,
      );
      return {
        lines: plated.calls.filter((call) => call.includes(BLANK_COLOR)),
        veils: plated.calls.filter((call) =>
          call.includes("M0 0 L20 0 L20 10 L0 10 Z M"),
        ),
      };
    };
    const both = lines(triangle);
    assert.equal(both.lines.length, 4);
    assert.equal(both.veils.length, 2);
    const { area: _, ...bare } = triangle;
    assert.equal(lines(bare).lines.length, 2);
    const { outline: _outline, ...square } = triangle;
    assert.deepEqual(
      [lines(square).lines.length, lines(square).veils.length],
      [2, 0],
    );
    // Neither in the look of the finished piece nor where a path is none.
    assert.deepEqual(lines(triangle, true, true).lines, []);
    assert.deepEqual(lines({ ...triangle }, false).lines, []);
  });

  it("leaves the holes of a blank under the veil", () => {
    const outer: [number, number][] = [
      [0, 0],
      [20, 0],
      [20, 10],
      [0, 10],
    ];
    const hole: [number, number][] = [
      [5, 2],
      [8, 2],
      [8, 5],
      [5, 5],
    ];
    const outline = [outer, hole];
    const path = besideBlank(outline, 20, 10);
    // The blank turns against the artboard, and its hole with it.
    assert.equal(
      path,
      "M0 0 L20 0 L20 10 L0 10 Z M0 10 L20 10 L20 0 L0 0 Z M5 2 L8 2 L8 5 L5 5 Z",
    );
    assert.equal(besideBlank(outline, 20, 10), path);
    assert.equal(
      besideBlank([[...outer].reverse(), [...hole].reverse()], 20, 10),
      path,
    );
  });

  it("draws each plate at the size of its machine, and on a back the front turned over", () => {
    const base = createDocument({ width: 20, height: 10 });
    const layer = base.layers[0]?.id as string;
    const drawn = applyAll(base, [
      { type: "update-layer", id: layer, patch: { process: "cut" } },
      {
        type: "add-object",
        layer,
        index: 0,
        object: {
          id: "part",
          kind: "rect",
          name: "Part",
          transform: [1, 0, 0, 1, 5, 2],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 4,
          height: 4,
          cornerRadius: 0,
        },
      },
      {
        type: "set-plates",
        plates: 3,
        machines: ["", "", "c1"],
        backs: [{ plate: 1, flip: "sideways", align: "jig" }],
      },
    ]).document;
    const plated = fakeKit();
    drawDocument(
      plated.kit,
      plated.canvas,
      drawn,
      view,
      LIGHT,
      null,
      false,
      null,
      false,
      4,
    );
    // The third plate the C1's, the others the artboard's, in places as large as the C1.
    assert.ok(
      plated.calls.includes(`rect [0,0,20,10] fill:${LIGHT.artboard}:0`),
    );
    assert.ok(
      plated.calls.some((call) =>
        /^rect \[[0-9.]+,0,304.8,304.8\] fill:/.test(call),
      ),
    );
    // The blank on the back's plate, the axis and the part turned over.
    const turned = plated.calls.filter((call) => call.includes(TURNED));
    assert.equal(turned.length, 2);
    assert.match(turned[0] as string, /^rect \[334.8,0,14,10\] stroke:#0a84ff/);
    assert.match(turned[1] as string, /^path .*stroke:#0a84ff@0.7/);
    // As it looks lasered, none.
    const looked = fakeKit();
    drawDocument(looked.kit, looked.canvas, drawn, view, LIGHT, null, false, {
      material: null,
    } as never);
    assert.ok(!looked.calls.some((call) => call.includes(TURNED)));
    // A path that doesn't parse draws the blank alone.
    const broken = fakeKit(false);
    drawDocument(broken.kit, broken.canvas, drawn, view);
    assert.equal(
      broken.calls.filter((call) => call.includes(TURNED)).length,
      1,
    );
    // A back whose front makes nothing draws nothing.
    const empty = applyAll(drawn, [
      { type: "remove-object", id: "part" },
    ]).document;
    const none = fakeKit();
    drawDocument(none.kit, none.canvas, empty, view);
    assert.ok(!none.calls.some((call) => call.includes(TURNED)));
  });

  it("draws only the lines of the grid that the canvas shows, of the plates in it", () => {
    // A canvas that shows from 0 to 100 pixels across and from 12 to 60 down: all of
    // the first plate across, the second up to 4 mm in, the third and fourth not;
    // down only the lines from 4 mm on.
    const fake = fakeKit(true, [0, 12, 100, 60]);
    drawDocument(
      fake.kit,
      fake.canvas,
      createDocument({ width: 20, height: 10 }),
      view,
      LIGHT,
      { spacing: { minor: 1, major: 10 }, strength: 0.5 },
      false,
      null,
      false,
      4,
    );
    const lines = fake.calls.filter((call) => call.startsWith("line "));
    assert.equal(lines.length, 21 + 7 + 5 + 7);
    const [across, down] = [0, 1].map((axis) =>
      lines.map((call) => Number(call.split(" ")[axis + 1])),
    ) as [number[], number[]];
    assert.ok(across.every((at) => at > 0 && at < 100));
    assert.equal(Math.max(...across), 98.5);
    assert.equal(Math.min(...down), 5);
    assert.ok(
      lines
        .filter((call) => call.split(" ")[2] === call.split(" ")[4])
        .every((call) => Number(call.split(" ")[2]) > 12),
    );
  });

  it("draws the grid as far as each plate reaches, that of another machine too", () => {
    const ends = (scale: number, spacing: { minor: number; major: number }) => {
      const fake = fakeKit(true, [0, 0, 100_000, 100_000]);
      drawDocument(
        fake.kit,
        fake.canvas,
        {
          ...createDocument({ width: 615, height: 320, machine: "x1" }),
          plates: 2,
          plateMachines: ["", "c1"],
        },
        { scale, offsetX: 0, offsetY: 0 },
        LIGHT,
        { spacing, strength: 0 },
        false,
        null,
        false,
        2,
      );
      const lines = fake.calls
        .filter((call) => call.startsWith("line "))
        .map((call) => call.split(" ").slice(1, 5).map(Number));
      // The second plate begins 60 mm after the first, 304.8 mm wide and high.
      const [first, second] = [true, false].map((left) =>
        lines.filter(([x = 0]) => x < 675 * scale - 2 === left),
      ) as [number[][], number[][]];
      const reach = (of: number[][], axis: number) =>
        Math.max(...of.map((line) => line[axis] ?? 0)) / scale;
      return [reach(first, 2), reach(second, 2), reach(second, 3)].map(
        (mm) => Math.round(mm * 10) / 10,
      );
    };
    // The thick lines of a grid of 0.1 mm go on past 400 mm, and stop at each edge.
    assert.deepEqual(ends(10, { minor: 0.1, major: 1 }), [615.1, 979.8, 304.8]);
    assert.deepEqual(ends(1, { minor: 10, major: 100 }), [615, 979.8, 304.8]);
  });

  it("draws only the outlines as hairlines in the outline view, a picture as its frame", () => {
    const stops = [
      { offset: 0, color: "#ff0000" },
      { offset: 1, color: "#0000ff" },
    ];
    const document = applyAll(welcomeDocument(), [
      {
        type: "update-object",
        id: "star",
        patch: {
          style: {
            fill: "#ff0000",
            stroke: null,
            strokeWidth: 0,
            gradient: { kind: "linear", angle: 0, stops },
          },
        },
      },
      {
        type: "update-object",
        id: "title",
        patch: { style: { fill: null, stroke: null, strokeWidth: 0 } },
      },
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 10,
          height: 5,
          src: "data:image/png;base64,AAAAAA==",
        },
      },
    ] as never).document;
    const fake = fakeKit();
    const drawn = drawDocument(
      fake.kit,
      fake.canvas,
      document,
      view,
      LIGHT,
      null,
      true,
    );
    assert.deepEqual(drawn, { objects: 5, skipped: 0 });
    const shapes = fake.calls.filter((call) =>
      /^(path|rect|rrect|oval) /.test(call),
    );
    // Only the artboard is filled; every shape is a hairline, of 0 mm.
    assert.deepEqual(
      shapes.filter((call) => call.includes(" fill:")),
      [
        `rect [0,0,${document.artboard.width},${document.artboard.height}] fill:${LIGHT.artboard}:0`,
      ],
    );
    assert.ok(shapes.includes("rect [0,0,10,5] stroke:#b8bac2:0"));
    assert.ok(shapes.some((call) => call.endsWith("stroke:#ff0000:0")));
    assert.ok(!fake.calls.some((call) => call.startsWith("image ")));
    // A path that CanvasKit can't read is skipped there too.
    const broken = fakeKit(false);
    assert.ok(
      drawDocument(broken.kit, broken.canvas, document, view, LIGHT, null, true)
        .skipped > 0,
    );
  });

  it("rings the place of a finding of the check, its size in pixels at every zoom", () => {
    const fake = fakeKit();
    drawFindingMark(fake.kit, fake.canvas, [10, 5], view, 2);
    assert.deepEqual(fake.calls, [
      `oval [${10 * view.scale + view.offsetX - 24},${5 * view.scale + view.offsetY - 24},48,48] stroke:${FINDING_COLOR}:4`,
    ]);
    assert.equal(fake.deleted(), 1);
    drawFindingMark(fake.kit, fake.canvas, [0, 0], view);
    assert.match(fake.calls[1] as string, / stroke:#ff3b30:2$/);
  });

  it("marks the point that the pointer snapped to with a small square", () => {
    const fake = fakeKit();
    drawSnapMark(fake.kit, fake.canvas, [10, 5], view, 2);
    assert.deepEqual(
      fake.calls.filter((call) => call.startsWith("rect ")),
      [
        `rect [${10 * view.scale + view.offsetX - 8},${5 * view.scale + view.offsetY - 8},16,16] stroke:#ff2d55:2`,
      ],
    );
  });

  it("draws the artboard, then each object of the visible layers, and says what it drew", () => {
    const fake = fakeKit();
    const drawn = drawDocument(fake.kit, fake.canvas, welcomeDocument(), view);
    assert.deepEqual(drawn, { objects: 4, skipped: 0 });
    // A text without an outline, as an older Promptline left it, draws nothing.
    const { d: _outline, ...bare } = welcomeDocument().objects
      .title as DrawObject & {
      d: string;
    };
    const old = applyAll(welcomeDocument(), [
      { type: "remove-object", id: "title" },
      {
        type: "add-object",
        layer: "engrave",
        index: 2,
        object: bare as DrawObject,
      },
    ]).document;
    // It says which it skipped.
    assert.deepEqual(drawDocument(fakeKit().kit, fakeKit().canvas, old, view), {
      objects: 3,
      skipped: 1,
      skips: new Set(["title"]),
    });
    assert.equal(fake.calls[0], `clear ${JSON.stringify(LIGHT.background)}`);
    assert.ok(
      fake.calls.includes(`rect [0,0,300,200] fill:${LIGHT.artboard}:0`),
    );
    assert.ok(fake.calls.includes("rect [0,0,300,200] stroke:#b8bac2:0.5"));
    // The frame with its rounded corners, the star from its path, the circle around its centre.
    assert.ok(fake.calls.includes("rrect [0,0,260,160,8] stroke:#d6336c:0.1"));
    assert.ok(
      fake.calls.some(
        (call) => call.startsWith("path ") && call.endsWith("fill:#1c7ed6:0"),
      ),
    );
    assert.ok(fake.calls.includes("oval [-40,-40,80,80] fill:#f59f00:0"));
    assert.ok(fake.calls.includes("oval [-40,-40,80,80] stroke:#000000:0.5"));
    // Each object in the transform of the view times its own, as CanvasKit's rows.
    assert.ok(fake.calls.includes("concat [2,0,90,0,2,105,0,0,1]"));
    assert.equal(
      fake.calls.filter((call) => call === "save ").length,
      fake.calls.filter((call) => call === "restore ").length,
    );
    // The artboard's fill and edge, the frame's stroke, the star's fill, the circle's
    // fill and stroke, and the stroke of the title, which no shape draws.
    assert.equal(fake.deleted(), 2 + 1 + 1 + 2 + 1);
  });

  it("draws all but the objects that a drag moves, or only those over the rest", () => {
    const whole = fakeKit();
    drawDocument(whole.kit, whole.canvas, welcomeDocument(), view);
    const under = fakeKit();
    assert.deepEqual(
      drawDocument(
        under.kit,
        under.canvas,
        welcomeDocument(),
        view,
        undefined,
        null,
        false,
        null,
        false,
        1,
        { skip: new Set(["star", "title"]) },
      ),
      { objects: 2, skipped: 0 },
    );
    const over = fakeKit();
    assert.deepEqual(
      drawDocument(
        over.kit,
        over.canvas,
        welcomeDocument(),
        view,
        undefined,
        null,
        false,
        null,
        false,
        1,
        { only: new Set(["star", "title"]) },
      ),
      { objects: 2, skipped: 0 },
    );
    // The objects over the picture come without the canvas and the artboard under them.
    assert.equal(under.calls[0]?.startsWith("clear "), true);
    assert.equal(
      over.calls.some((call) => call.startsWith("clear ")),
      false,
    );
    assert.equal(
      over.calls.some((call) => call.startsWith("rect ")),
      false,
    );
    // Together they draw every path that the whole drawing draws.
    const paths = (calls: string[]) =>
      calls.filter((call) => call.startsWith("path ")).sort();
    assert.deepEqual(
      paths([...under.calls, ...over.calls]),
      paths(whole.calls),
    );
  });

  it("draws anew a part of the canvas: the artboard under it and the objects that reach into it", () => {
    const part = fakeKit();
    assert.deepEqual(
      drawDocument(
        part.kit,
        part.canvas,
        welcomeDocument(),
        view,
        undefined,
        null,
        false,
        null,
        false,
        1,
        { redraw: new Set(["star"]) },
      ),
      { objects: 1, skipped: 0 },
    );
    // The canvas and the artboard under it, as a whole drawing, and only the star.
    assert.equal(part.calls[0]?.startsWith("clear "), true);
    assert.equal(
      part.calls.some((call) => call.startsWith("rect ")),
      true,
    );
    const whole = fakeKit();
    drawDocument(whole.kit, whole.canvas, welcomeDocument(), view);
    const paths = (calls: string[]) =>
      calls.filter((call) => call.startsWith("path "));
    assert.equal(paths(part.calls).length, 1);
    assert.ok(paths(whole.calls).includes(paths(part.calls)[0] as string));
  });

  it("draws only the objects that the canvas shows, and counts the others as drawn", () => {
    const whole = fakeKit();
    const all = drawDocument(whole.kit, whole.canvas, welcomeDocument(), view);
    const shown = fakeKit();
    const drawn = drawDocument(
      shown.kit,
      shown.canvas,
      welcomeDocument(),
      view,
      undefined,
      null,
      false,
      null,
      false,
      1,
      null,
      null,
      0,
      { within: new Set(["star"]), drawable: () => true },
    );
    assert.deepEqual(drawn, all);
    const paths = (calls: string[]) =>
      calls.filter((call) => call.startsWith("path "));
    assert.equal(paths(shown.calls).length, 1);
    // One that the drawing wouldn't draw counts as left out.
    const none = drawDocument(
      fakeKit().kit,
      fakeKit().canvas,
      welcomeDocument(),
      view,
      undefined,
      null,
      false,
      null,
      false,
      1,
      null,
      null,
      0,
      { within: new Set(), drawable: (object) => object.id !== "title" },
    );
    assert.deepEqual(none, {
      objects: all.objects - 1,
      skipped: all.skipped + 1,
      skips: new Set(["title"]),
    });
  });

  it("leaves out a hidden layer and an object whose path doesn't parse", () => {
    let document: Document = welcomeDocument();
    document = apply(document, {
      type: "update-layer",
      id: "engrave",
      patch: { visible: false },
    }).document;
    assert.deepEqual(
      drawDocument(fakeKit().kit, fakeKit().canvas, document, view),
      { objects: 1, skipped: 0 },
    );
    const broken = fakeKit(false);
    assert.deepEqual(
      drawDocument(broken.kit, broken.canvas, welcomeDocument(), view),
      { objects: 2, skipped: 2, skips: new Set(["star", "title"]) },
    );
  });

  it("skips an id that no object has, and draws a rectangle without corners as one", () => {
    let document = createDocument();
    document = apply(document, {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "r",
        kind: "rect",
        name: "",
        transform: IDENTITY,
        style: { ...DEFAULT_STYLE, stroke: null, fill: null },
        process: null,
        width: 4,
        height: 2,
        cornerRadius: 0,
      },
    }).document;
    document = apply(document, {
      type: "update-object",
      id: "r",
      patch: { style: DEFAULT_STYLE },
    }).document;
    const dangling = {
      ...document,
      layers: [{ ...document.layers[0], objects: ["r", "ghost"] }],
    } as Document;
    const fake = fakeKit();
    assert.deepEqual(drawDocument(fake.kit, fake.canvas, dangling, view), {
      objects: 1,
      skipped: 0,
    });
    assert.ok(fake.calls.includes("rect [0,0,4,2] stroke:#000000:0.1"));
  });
});

describe("the live video under the canvas", () => {
  it("leaves its frame clear over the backdrop, where the view shows it, and only there", () => {
    const document = createDocument({ width: 20, height: 10 });
    const view = { scale: 2, offsetX: 5, offsetY: 1 };
    const hole = { x: -1, y: 2, width: 30, height: 15 };
    const holed = fakeKit();
    drawDocument(
      holed.kit,
      holed.canvas,
      document,
      view,
      LIGHT,
      null,
      false,
      null,
      false,
      1,
      null,
      hole,
    );
    const clip = holed.calls.indexOf('clip [3,5,60,30] "intersect" true');
    assert.ok(clip > 0);
    assert.deepEqual(holed.calls.slice(clip - 1, clip + 3), [
      "save ",
      'clip [3,5,60,30] "intersect" true',
      'clear "rgba(0,0,0,0)"',
      "restore ",
    ]);
    // After the artboard, before anything drawn on it.
    assert.ok(
      holed.calls.findIndex((call) => call.startsWith("rect [5,1,40,20]")) <
        clip,
    );
    // The objects that a drag moves, drawn over the kept picture, leave it as it is.
    const moved = fakeKit();
    drawDocument(
      moved.kit,
      moved.canvas,
      document,
      view,
      LIGHT,
      null,
      false,
      null,
      false,
      1,
      { only: new Set() },
      hole,
    );
    assert.ok(!moved.calls.some((call) => call.startsWith("clip")));
  });
});

describe("the outlines that a laser cuts", () => {
  it("come over every fill, whatever the order of the layers", () => {
    // The welcome document cuts its frame on the bottom layer; a filled box on the
    // engraving layer above lies over it.
    let document: Document = welcomeDocument();
    document = apply(document, {
      type: "add-object",
      layer: "engrave",
      index: 0,
      object: {
        id: "box",
        kind: "rect",
        name: "Box",
        transform: IDENTITY,
        style: { fill: "#a5d8ff", stroke: null, strokeWidth: 0 },
        process: null,
        width: 300,
        height: 200,
        cornerRadius: 0,
      },
    }).document;
    const fake = fakeKit();
    drawDocument(fake.kit, fake.canvas, document, {
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    });
    const box = fake.calls.indexOf("rect [0,0,300,200] fill:#a5d8ff:0");
    const frame = fake.calls.indexOf(
      "rrect [0,0,260,160,8] stroke:#d6336c:0.1",
    );
    assert.ok(box >= 0 && frame > box, "the frame to cut comes after the fill");
  });

  it("count as skipped where their path doesn't parse, and score as well as cut", () => {
    let document: Document = createDocument();
    document = apply(document, {
      type: "update-layer",
      id: "layer-1",
      patch: { process: "score" },
    }).document;
    document = apply(document, {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "p",
        kind: "path",
        name: "",
        transform: IDENTITY,
        style: DEFAULT_STYLE,
        process: null,
        d: "M0 0 L1 1",
      },
    }).document;
    const view = { scale: 1, offsetX: 0, offsetY: 0 };
    assert.deepEqual(
      drawDocument(fakeKit().kit, fakeKit().canvas, document, view),
      { objects: 1, skipped: 0 },
    );
    const broken = fakeKit(false);
    assert.deepEqual(drawDocument(broken.kit, broken.canvas, document, view), {
      objects: 0,
      skipped: 1,
      skips: new Set(["p"]),
    });
  });
});

describe("pictures on the canvas", () => {
  const picture = (id: string, bytes: string, x = 0) => ({
    type: "add-object" as const,
    layer: "layer-1",
    index: 0,
    object: {
      id,
      kind: "image" as const,
      name: id,
      transform: [1, 0, 0, 1, x, 0] as const,
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 20,
      height: 10,
      src: `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`,
    },
  });

  it("draws each picture into its box, decoded once, and counts one it can't decode", () => {
    const fake = fakeKit();
    const document = applyAll(createDocument(), [
      picture("photo", "four"),
      picture("broken", "x", 30),
    ]).document;
    const view = { scale: 1, offsetX: 0, offsetY: 0 };
    assert.deepEqual(drawDocument(fake.kit, fake.canvas, document, view), {
      objects: 1,
      skipped: 1,
      skips: new Set(["broken"]),
    });
    assert.ok(fake.calls.includes("image [0,0,2,1] [0,0,20,10]"));
    // Drawn again, it stays decoded; with more pixels than are kept, the oldest goes.
    drawDocument(fake.kit, fake.canvas, document, view);
    assert.equal(
      fake.calls.filter((call) => call.startsWith("image [")).length,
      2,
    );
    const huge = {
      ...fake.kit,
      MakeImageFromEncoded: () => ({
        width: () => 20_000,
        height: () => 20_000,
        delete: () => fake.calls.push("image.delete"),
      }),
    } as unknown as Kit;
    const many = applyAll(createDocument(), [
      picture("p0", "picture 0"),
      picture("p1", "picture 1"),
    ]).document;
    drawDocument(huge, fake.canvas, many, view);
    assert.ok(fake.calls.includes("image.delete"));
  });

  it("decodes each of a few dozen pictures once, however often they are drawn", () => {
    const fake = fakeKit();
    let decoded = 0;
    const kit = {
      ...fake.kit,
      MakeImageFromEncoded: (bytes: Uint8Array) => {
        decoded += 1;
        return fake.kit.MakeImageFromEncoded(bytes);
      },
    } as typeof fake.kit;
    // As render_preview draws a drawing of 24 pictures again and again.
    const document = applyAll(
      createDocument(),
      Array.from({ length: 24 }, (_, at) =>
        picture(`dozen${at}`, `one of two dozen ${at}`),
      ),
    ).document;
    const view = { scale: 1, offsetX: 0, offsetY: 0 };
    for (let again = 0; again < 3; again += 1) {
      drawDocument(kit, fake.canvas, document, view);
    }
    assert.equal(decoded, 24);
  });

  it("keeps the picture drawn last, however many others came after it was decoded", () => {
    const fake = fakeKit();
    const decoded: string[] = [];
    // Pictures of 4000 × 4000 pixels, of which two fit, not three.
    const kit = {
      ...fake.kit,
      MakeImageFromEncoded: (bytes: Uint8Array) => {
        decoded.push(Buffer.from(bytes).toString());
        return {
          width: () => 4000,
          height: () => 4000,
          delete: () => fake.calls.push("image.delete"),
        };
      },
    } as unknown as typeof fake.kit;
    const view = { scale: 1, offsetX: 0, offsetY: 0 };
    const alone = (id: string, bytes: string) =>
      applyAll(createDocument(), [picture(id, bytes)]).document;
    // The canvas draws its photo between pictures of parts of it, more than are kept.
    const photo = alone("bed", "the photo that the canvas shows");
    drawDocument(kit, fake.canvas, photo, view);
    for (let at = 0; at < 5; at += 1) {
      drawDocument(kit, fake.canvas, alone("part", `a part ${at}`), view);
      drawDocument(kit, fake.canvas, photo, view);
    }
    assert.equal(
      decoded.filter((bytes) => bytes === "the photo that the canvas shows")
        .length,
      1,
    );
    assert.equal(decoded.length, 6);
    assert.ok(fake.calls.includes("image.delete"));
  });

  it("decodes each picture off the page at the size that the canvas shows it, showing what it has until it comes", async () => {
    const fake = fakeKit();
    const made: string[] = [];
    const image = (name: string, width: number, height: number) => ({
      width: () => width,
      height: () => height,
      makeCopyWithDefaultMipmaps: () => {
        made.push(`mipmaps of ${name}`);
        return image(`${name} with mipmaps`, width, height);
      },
      delete: () => made.push(`delete ${name}`),
    });
    let takes = true;
    let decodes = true;
    const kit = {
      ...fake.kit,
      ColorType: { RGBA_8888: "rgba" },
      AlphaType: { Unpremul: "unpremul" },
      ColorSpace: { SRGB: "srgb" },
      MakeImageFromEncoded: (bytes: Uint8Array) => {
        made.push(`decoded here ${bytes.length}`);
        return decodes ? image("here", 6000, 3000) : null;
      },
      MakeImage: (info: { width: number; height: number }) => {
        if (!takes) {
          return null;
        }
        made.push(`made ${info.width} × ${info.height}`);
        return image("level", info.width, info.height);
      },
    } as unknown as Kit;
    /** A PNG of so many pixels by its head alone, as srcPixels reads it. */
    const large = (width: number, mark: number) => {
      const head = Buffer.alloc(33 + mark);
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head);
      head.writeUInt32BE(13, 8);
      head.write("IHDR", 12, "latin1");
      head.writeUInt32BE(width, 16);
      head.writeUInt32BE(width / 2, 20);
      return `data:image/png;base64,${head.toString("base64")}`;
    };
    const asked: string[] = [];
    const answers: ((pixels: unknown) => void)[] = [];
    let redrawn = 0;
    const told: string[] = [];
    decodeOffPage({
      decode: (src, width, height) => {
        asked.push(`${src.length} ${width} × ${height}`);
        return new Promise((resolve) => answers.push(resolve as never));
      },
      decoded: (src, fine) => {
        redrawn += 1;
        told.push(`${src.length} ${fine}`);
      },
    });
    const pixels = (width: number, height: number) => ({
      width,
      height,
      rgba: new Uint8Array(0),
    });
    const answer = async (at: number, value: unknown) => {
      answers[at]?.(value);
      await new Promise((resolve) => setImmediate(resolve));
    };
    const place = (src: string, scale: number, id = "big") => {
      fake.calls.length = 0;
      const document = applyAll(createDocument(), [
        {
          ...picture(id, ""),
          object: { ...picture(id, "").object, src },
        },
      ]).document;
      const drawn = drawDocument(kit, fake.canvas, document, {
        scale,
        offsetX: 0,
        offsetY: 0,
      });
      return {
        drawn,
        images: fake.calls.filter((call) => call.startsWith("image [")),
        tinted: fake.calls.some((call) =>
          call.includes(`fill:#808080@${DECODING_TINT}`),
        ),
      };
    };
    try {
      assert.equal(DECODED_DRAW, 30);
      // Shown 20 pixels wide, a picture of 6000 × 3000 comes at 375 × 188, halved four
      // times; while the worker decodes it, the box shows faintly, and it is asked once.
      const first = large(6000, 1);
      const waiting = place(first, 1);
      assert.equal(decodingPictures(), 1);
      assert.deepEqual(waiting.drawn, { objects: 1, skipped: 0 });
      assert.deepEqual(waiting.images, []);
      assert.ok(waiting.tinted);
      place(first, 1);
      assert.deepEqual(asked, [`${first.length} 375 × 188`]);
      // Once it comes, it is kept with its mipmaps, and the canvas draws again.
      await answer(0, pixels(375, 188));
      assert.equal(redrawn, 1);
      assert.equal(decodingPictures(), 0);
      assert.deepEqual(made, [
        "made 375 × 188",
        "mipmaps of level",
        "delete level",
      ]);
      assert.ok(pictureBytes() > 0);
      assert.deepEqual(place(first, 1).images, [
        "image [0,0,375,188] [0,0,20,10]",
      ]);
      // Shown 2000 pixels wide, it comes at 3000 × 1500; until then the coarser shows.
      made.length = 0;
      const zoomed = place(first, 100);
      assert.deepEqual(zoomed.images, ["image [0,0,375,188] [0,0,20,10]"]);
      assert.ok(!zoomed.tinted);
      assert.equal(asked[1], `${first.length} 3000 × 1500`);
      // A worker that failed leaves it to the page, which decodes it whole once; the
      // whole then draws it at every size, and the worker isn't asked again.
      await answer(1, null);
      assert.deepEqual(made, [
        `decoded here ${33 + 1}`,
        "mipmaps of here",
        "delete here",
      ]);
      assert.equal(redrawn, 2);
      assert.deepEqual(place(first, 100).images, [
        "image [0,0,6000,3000] [0,0,20,10]",
      ]);
      assert.equal(asked.length, 2);
      // Its object takes another picture: the one before shows until it comes.
      const second = large(6000, 2);
      const meanwhile = place(second, 1);
      assert.deepEqual(meanwhile.images, ["image [0,0,375,188] [0,0,20,10]"]);
      assert.ok(!meanwhile.tinted);
      // Pixels that CanvasKit takes not: the page decodes it whole.
      takes = false;
      made.length = 0;
      await answer(2, pixels(375, 188));
      assert.deepEqual(made, [
        `decoded here ${33 + 2}`,
        "mipmaps of here",
        "delete here",
      ]);
      takes = true;
      // An export takes each picture whole, decoded here at once, and frees it once
      // drawn: forty of them kept took more than CanvasKit's memory.
      const third = large(6000, 3);
      made.length = 0;
      const exported = drawnAtOnce(() => place(third, 1));
      assert.deepEqual(exported.images, ["image [0,0,6000,3000] [0,0,20,10]"]);
      assert.deepEqual(made, [
        `decoded here ${33 + 3}`,
        "mipmaps of here",
        "delete here",
        "delete here with mipmaps",
      ]);
      // A whole picture that the window keeps draws an export without decoding.
      made.length = 0;
      drawnAtOnce(() => place(first, 1));
      assert.deepEqual(made, []);
      // A preview for the chat takes the size that it shows: the worker decodes what
      // it needs first, and the drawing then decodes nothing on the page.
      const fourth = large(6000, 4);
      const ready = picturesReady(kit, () => place(fourth, 1));
      assert.equal(asked.at(-1), `${fourth.length} 375 × 188`);
      await answer(3, pixels(375, 188));
      await ready;
      made.length = 0;
      assert.deepEqual(drawnAtOnce(() => place(fourth, 1), false).images, [
        "image [0,0,375,188] [0,0,20,10]",
      ]);
      assert.deepEqual(made, []);
      // Nothing to wait for where all is kept; a preview without it decodes it whole here.
      await picturesReady(kit, () => place(fourth, 1));
      const fifth = large(6000, 5);
      drawnAtOnce(() => place(fifth, 1), false);
      assert.equal(made[0], `decoded here ${33 + 5}`);
      // A picture without a head that says its pixels decodes here.
      made.length = 0;
      place(
        `data:image/png;base64,${Buffer.from("plain bytes").toString("base64")}`,
        1,
      );
      assert.equal(made[0], "decoded here 11");
      // The objects drawn longest ago are forgotten beyond a number.
      const others = applyAll(
        createDocument(),
        Array.from({ length: LAST_SHOWN + 1 }, (_, at) =>
          picture(`shown${at}`, "a picture that many objects show"),
        ),
      ).document;
      drawDocument(kit, fake.canvas, others, {
        scale: 1,
        offsetX: 0,
        offsetY: 0,
      });
      // The canvas is told which picture came, and whether it decoded: one that
      // neither the worker nor the page decodes draws nothing, and counts as skipped.
      assert.deepEqual(told, [
        `${first.length} true`,
        `${first.length} true`,
        `${second.length} true`,
        `${fourth.length} true`,
      ]);
      const broken = large(6000, 6);
      place(broken, 1);
      decodes = false;
      await answer(4, null);
      decodes = true;
      assert.equal(told.at(-1), `${broken.length} false`);
      assert.deepEqual(place(broken, 1).drawn, {
        objects: 0,
        skipped: 1,
        skips: new Set(["big"]),
      });
      assert.equal(pictureFailed(broken), true);
      assert.equal(pictureFailed(first), false);
      // Without the worker, a picture decodes here; a preview decodes nothing before,
      // and its drawing frees each picture once drawn.
      decodeOffPage(null);
      made.length = 0;
      place(large(6000, 7), 1);
      assert.equal(made[0], `decoded here ${33 + 7}`);
      made.length = 0;
      await picturesReady(kit, () => place(large(6000, 8), 1));
      assert.deepEqual(made, []);
      drawnAtOnce(() => place(large(6000, 8), 1), false);
      assert.deepEqual(made, [
        `decoded here ${33 + 8}`,
        "mipmaps of here",
        "delete here",
        "delete here with mipmaps",
      ]);
      assert.equal(asked.length, 5);
      // After CanvasKit was made anew, nothing of the one before is kept or freed.
      made.length = 0;
      forgetKit(kit);
      assert.equal(pictureBytes(), 0);
      assert.deepEqual(made, []);
    } finally {
      decodeOffPage(null);
    }
  });

  it("takes as many pixels of a stretched picture as its longer way needs", async () => {
    const asked: string[] = [];
    decodeOffPage({
      decode: async (_src, width, height) => {
        asked.push(`${width}x${height}`);
        return null;
      },
      decoded: () => {},
    });
    try {
      const png = encodePng({
        width: 2048,
        height: 2048,
        rgba: new Uint8Array(2048 * 2048 * 4),
      });
      const src = `data:image/png;base64,${Buffer.from(png).toString("base64")}`;
      // 20 mm across, four times as wide and a quarter as high: 1600 pixels across.
      const stretched = picture("wide", "four");
      const document = applyAll(createDocument(), [
        {
          ...stretched,
          object: {
            ...stretched.object,
            src,
            height: 20,
            transform: [4, 0, 0, 0.25, 0, 0],
          },
        },
      ]).document;
      const fake = fakeKit();
      drawDocument(fake.kit, fake.canvas, document, {
        scale: 20,
        offsetX: 0,
        offsetY: 0,
      });
      assert.deepEqual(asked, ["2048x2048"]);
      await new Promise((resolve) => setTimeout(resolve));
    } finally {
      decodeOffPage(null);
    }
  });

  it("shows no picture of another tab while that of an object with the same id decodes", async () => {
    const waiting: (() => void)[] = [];
    decodeOffPage({
      decode: (_src, width, height) =>
        new Promise((resolve) =>
          waiting.push(() =>
            resolve({
              width,
              height,
              rgba: new Uint8Array(width * height * 4),
            }),
          ),
        ),
      decoded: () => {},
    });
    try {
      const fake = fakeKit();
      Object.assign(fake.kit, {
        ColorType: { RGBA_8888: "rgba" },
        AlphaType: { Unpremul: "apart" },
        ColorSpace: { SRGB: "srgb" },
        MakeImage: ({ width, height }: { width: number; height: number }) => ({
          width: () => width,
          height: () => height,
          delete: () => {},
        }),
      });
      const drawn = (shade: number, tab: number) => {
        const png = encodePng({
          width: 3,
          height: 2,
          rgba: new Uint8Array(24).fill(shade),
        });
        const { object, ...step } = picture("photo", "four");
        const src = `data:image/png;base64,${Buffer.from(png).toString("base64")}`;
        fake.calls.length = 0;
        picturesFor(tab);
        drawDocument(
          fake.kit,
          fake.canvas,
          applyAll(createDocument(), [{ ...step, object: { ...object, src } }])
            .document,
          { scale: 1, offsetX: 0, offsetY: 0 },
        );
        return fake.calls.some((call) => call.startsWith("image ["));
      };
      const settled = () => new Promise((resolve) => setTimeout(resolve));
      assert.equal(drawn(1, 1), false);
      waiting.pop()?.();
      await settled();
      assert.equal(drawn(1, 1), true);
      // Its data changed, as once it was engraved: it shows what it showed until then.
      assert.equal(drawn(2, 1), true);
      // The object of another tab, whose id is the same, doesn't.
      assert.equal(drawn(3, 2), false);
      for (const answer of waiting) {
        answer();
      }
      await settled();
      assert.equal(drawn(3, 2), true);
    } finally {
      decodeOffPage(null);
      picturesFor(undefined);
    }
  });

  it("frees the pictures of a closed tab, but not those that the drawing shows", () => {
    const fake = fakeKit();
    const view = { scale: 1, offsetX: 0, offsetY: 0 };
    const other = applyAll(createDocument(), [
      picture("photo", "of the tab closed"),
      picture("both", "of both tabs", 30),
    ]).document;
    const shown: Document = {
      ...applyAll(createDocument(), [
        picture("both", "of both tabs"),
        { ...picture("own", "of the tab shown", 30), index: 1 },
        {
          type: "add-object",
          layer: "layer-1",
          index: 2,
          object: {
            id: "ring",
            name: "Ring",
            kind: "ellipse",
            transform: IDENTITY,
            process: null,
            style: DEFAULT_STYLE,
            radiusX: 5,
            radiusY: 5,
          },
        },
      ]).document,
      bed: {
        shown: true,
        kept: false,
        photo: {
          src: "data:image/jpeg;base64,b2YgdGhlIGJlZA==",
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          taken: "2026-12-05T10:00:00.000Z",
          camera: "far",
          thickness: 3,
        },
      },
    };
    const draw = (document: Document) => {
      drawDocument(
        fake.kit,
        fake.canvas,
        document,
        view,
        LIGHT,
        null,
        false,
        null,
        true,
      );
    };
    // What the tests before left goes.
    keepPicturesOf(createDocument());
    assert.equal(pictureBytes(), 0);
    draw(other);
    draw(shown);
    const each = pictureBytes() / 4;
    assert.ok(each > 0);
    fake.calls.length = 0;
    keepPicturesOf(shown);
    assert.equal(pictureBytes(), 3 * each);
    assert.deepEqual(fake.calls, ["image.delete"]);
  });

  it("decodes no picture that lies beyond what the canvas shows", () => {
    const fake = fakeKit(true, [0, 0, 100, 100]);
    let decoded = 0;
    const kit = {
      ...fake.kit,
      MakeImageFromEncoded: (bytes: Uint8Array) => {
        decoded += 1;
        return fake.kit.MakeImageFromEncoded(bytes);
      },
    } as typeof fake.kit;
    const at = (id: string, x: number, y: number) => ({
      ...picture(id, `beyond ${id}`),
      object: {
        ...picture(id, `beyond ${id}`).object,
        transform: [1, 0, 0, 1, x, y] as const,
      },
    });
    // Left, right, above and below the canvas; and one on it.
    const document = applyAll(createDocument(), [
      at("left", -50, 0),
      at("right", 150, 0),
      at("above", 0, -50),
      at("below", 0, 150),
      at("shown", 10, 10),
    ]).document;
    const view = { scale: 1, offsetX: 0, offsetY: 0 };
    assert.deepEqual(drawDocument(kit, fake.canvas, document, view), {
      objects: 5,
      skipped: 0,
    });
    assert.equal(decoded, 1);
  });

  it("draws a depth map on a sheet of the artboard, so the photo under it doesn't show through", () => {
    const photo = picture("photo", "four");
    const map = picture("map", "depth", 0);
    const document = applyAll(createDocument(), [
      { ...photo, object: { ...photo.object, process: "none" as const } },
      {
        ...map,
        index: 1,
        object: {
          ...map.object,
          process: "engrave-raster" as const,
          depth: { from: "photo", method: "local" as const },
        },
      },
    ]).document;
    const view = { scale: 1, offsetX: 0, offsetY: 0 };
    const sheet = "rect [0,0,20,10] fill:#ffffff:0";
    const fake = fakeKit();
    drawDocument(fake.kit, fake.canvas, document, view);
    const pictures = fake.calls.filter(
      (call) => call === sheet || call.startsWith("image ["),
    );
    assert.deepEqual(pictures, [
      "image [0,0,2,1] [0,0,20,10]",
      sheet,
      "image [0,0,2,1] [0,0,20,10]",
    ]);
    // Made of its material, the photo isn't made, and the map burns into the sheet.
    const looked = fakeKit();
    drawDocument(
      looked.kit,
      looked.canvas,
      document,
      view,
      undefined,
      null,
      false,
      Object.values(LOOKS)[0] ?? null,
    );
    assert.deepEqual(
      looked.calls.filter(
        (call) => call === sheet || call.startsWith("image ["),
      ),
      ["image [0,0,2,1] [0,0,20,10]"],
    );
  });
});

describe("gradients on the canvas", () => {
  it("fill with a shader over the box of the shape, linear or radial", () => {
    const fake = fakeKit();
    const stops = [
      { offset: 1, color: "#ffffff" },
      { offset: 0, color: "#000000" },
    ];
    let document = welcomeDocument();
    document = applyAll(document, [
      {
        type: "update-object",
        id: "frame",
        patch: {
          style: {
            fill: "#000000",
            stroke: null,
            strokeWidth: 0,
            gradient: { kind: "linear", angle: 0, stops },
          },
        },
      },
      {
        type: "update-object",
        id: "circle",
        patch: {
          style: {
            fill: "#000000",
            stroke: null,
            strokeWidth: 0,
            gradient: { kind: "radial", angle: 0, stops },
          },
        },
      },
      {
        type: "update-object",
        id: "star",
        patch: {
          d: "M",
          style: {
            fill: "#123456",
            stroke: null,
            strokeWidth: 0,
            gradient: { kind: "linear", angle: 90, stops },
          },
        },
      },
    ]).document;
    drawDocument(fake.kit, fake.canvas, document, {
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    });
    assert.ok(
      fake.calls.includes(
        "rrect [0,0,260,160,8] fill:linear(0,80 260,80 #000000,#ffffff 0,1):0",
      ),
    );
    assert.ok(
      fake.calls.some((call) =>
        call.startsWith("oval [-40,-40,80,80] fill:radial(0,0 56.5685"),
      ),
    );
    // A path without a box takes the first colour.
    assert.ok(
      fake.calls.some(
        (call) => call.startsWith("path ") && call.endsWith("fill:#000000:0"),
      ),
    );
    assert.equal(
      fake.calls.filter((call) => call === "shader.delete").length,
      2,
    );
  });
});

describe("the selection on the canvas", () => {
  it("measures the bounds of a path with CanvasKit, and none of a path it can't read", () => {
    const fake = fakeKit();
    // The path stays, for its drawing.
    assert.deepEqual(pathBounds(fake.kit, "M1 2 L3 4"), [1, 2, 3, 4]);
    assert.deepEqual(fake.calls, []);
    const unread = fakeKit(false).kit;
    assert.equal(pathBounds(unread, "x"), null);
    // Kept for its data: the same data again takes no new path, nor does data unread.
    assert.deepEqual(pathBounds(fake.kit, "M1 2 L3 4"), [1, 2, 3, 4]);
    assert.deepEqual(fake.calls, []);
    assert.equal(pathBounds(unread, "x"), null);
  });

  it("keeps the bounds of so many paths, then starts afresh", () => {
    const fake = fakeKit();
    for (let at = 0; at <= KEPT_PATHS; at += 1) {
      pathBounds(fake.kit, `M${at} 0 L1 1`);
    }
    const made = fake.calls.length;
    pathBounds(fake.kit, "M0 0 L1 1");
    assert.equal(fake.calls.length, made + 1);
  });

  it("outlines each box, and frames them all with eight squares and a circle that turns them", () => {
    const fake = fakeKit();
    const view = { scale: 2, offsetX: 1, offsetY: 3 };
    const box = { x: 10, y: 20, width: 40, height: 40 };
    drawSelection(fake.kit, fake.canvas, [box], view, "#0a84ff", 2, box);
    // One object: only the frame, its stem, its circle and its eight squares.
    assert.equal(fake.calls[0], "rect [21,43,80,80] stroke:#0a84ff:2");
    assert.equal(
      fake.calls[1],
      `line 61 43 61 ${43 - ROTATE_GAP * 2} stroke:#0a84ff:2`,
    );
    assert.equal(fake.calls.length, 2 + 2 + 8 * 2);
    assert.ok(
      fake.calls.includes(
        `rect [${21 - HANDLE},${43 - HANDLE},${2 * HANDLE},${2 * HANDLE}] fill:#ffffff:0`,
      ),
    );
    assert.equal(fake.deleted(), 2);
    // Several objects: an outline each, then the frame.
    const two = fakeKit();
    const other = { x: 50, y: 20, width: 10, height: 10 };
    drawSelection(two.kit, two.canvas, [box, other], view, "#0a84ff", 1, {
      x: 10,
      y: 20,
      width: 50,
      height: 10,
    });
    // As low as it is on the screen, 20 pixels, it has none in the middle of its sides at
    // the left and the right.
    assert.equal(two.calls.length, 2 + 1 + 1 + 2 + 6 * 2);
    // A line of small text has those at its corners alone, which leave the words free.
    const line = fakeKit();
    drawSelection(line.kit, line.canvas, [box], view, "#0a84ff", 1, {
      x: 10,
      y: 20,
      width: 50,
      height: 5,
    });
    assert.equal(line.calls.length, 1 + 1 + 2 + 4 * 2);
    // Without a frame, as with another tool than the selection: outlines only.
    const bare = fakeKit();
    drawSelection(bare.kit, bare.canvas, [box], view, "#0a84ff");
    assert.deepEqual(bare.calls, ["rect [21,43,80,80] stroke:#0a84ff:1"]);
    const none = fakeKit();
    drawSelection(
      none.kit,
      none.canvas,
      [],
      { scale: 1, offsetX: 0, offsetY: 0 },
      "#000000",
    );
    assert.deepEqual(none.calls, []);
  });
});

describe("the points on the canvas", () => {
  it("draws each handle as a line to a circle, and each point as a square, filled when selected", () => {
    const fake = fakeKit();
    drawPoints(
      fake.kit,
      fake.canvas,
      {
        anchors: [
          { at: [10, 20], large: true },
          { at: [30, 20], selected: true },
        ],
        handles: [{ from: [30, 20], to: [40, 25] }],
        kept: [{ from: [10, 20], to: [30, 20] }],
      },
      { scale: 2, offsetX: 1, offsetY: 3 },
      "#0a84ff",
    );
    assert.ok(fake.calls.includes("line 61 43 81 53 stroke:#0a84ff:1"));
    assert.ok(fake.calls.includes("line 21 43 61 43 stroke:#0a84ff:3"));
    const end = HANDLE_END / 2;
    assert.ok(
      fake.calls.includes(
        `oval [${81 - end},${53 - end},${HANDLE_END},${HANDLE_END}] fill:#ffffff:0`,
      ),
    );
    const large = (ANCHOR + 3) / 2;
    assert.ok(
      fake.calls.includes(
        `rect [${21 - large},${43 - large},${ANCHOR + 3},${ANCHOR + 3}] fill:#ffffff:0`,
      ),
    );
    const small = ANCHOR / 2;
    assert.ok(
      fake.calls.includes(
        `rect [${61 - small},${43 - small},${ANCHOR},${ANCHOR}] fill:#0a84ff:0`,
      ),
    );
    assert.equal(fake.deleted(), 4);
    // The pen keeps no sides: its points alone.
    const pen = fakeKit();
    drawPoints(
      pen.kit,
      pen.canvas,
      { anchors: [{ at: [0, 0] }], handles: [] },
      { scale: 1, offsetX: 0, offsetY: 0 },
      "#0a84ff",
    );
    assert.equal(pen.calls.filter((call) => call.startsWith("line")).length, 0);
  });
});

describe("mount", () => {
  const deviceTestsState: DeviceTestsState = {
    results: {},
    now: null,
    devices: ["x1", "c1", "o1"],
    marks: {},
    drawing: false,
    shows: null,
  };
  const sharedLibrary = {
    state: "off" as const,
    folder: null,
    at: null,
    counts: {},
    aside: [],
  };
  const api = (document: Document) => ({
    document: async () => document,
    appearance: async () => ({ accent: null, platform: "linux" }),
    onDocumentChanged: () => {},
    onOpenedAhead: () => {},
    documentWhole: async () => ({ number: 1, document }),
    onNestProgress: () => {},
    nest: async () => null,
    nestCancel: async () => false,
    assemble: async () => "none" as const,
    onDepthProgress: () => {},
    depthMap: async () => null,
    depthModel: async () => null,
    onImage3d: () => {},
    answerImage3d: () => {},
    image3dProgress: () => {},
    image3dModel: async () => null,
    image3dCutter: async () => null,
    linesModel: async () => null,
    samModel: async () => null,
    onText: () => {},
    answerText: () => {},
    textProgress: () => {},
    textModel: async () => null,
    readTextHere: async () => null,
    speechOffer: async () => null,
    speechModel: async () => null,
    pictureModel3d: async () => null,
    printPass: async () => null,
    upscaleModel: async () => null,
    picturePpi: async () => false,
    cancelPictures: async () => false,
    regionEdit: async () => ({ problem: "gone" as const }),
    changeName: async () => ({ refused: "gone" }),
    namesLook: async () => ({ refused: "gone" }),
    namesDraw: async () => ({ refused: "gone" }),
    namesChange: async () => ({ refused: "gone" }),
    namesDrawn: async () => null,
    namesLay: async () => null,
    onNamesChanged: () => {},
    styleReference: async () => false,
    workflow: async () => null,
    inlay: async () => null,
    personalizePlan: async () => ({ lines: [] }),
    personalize: async () => null,
    papercraftFile: async () => null,
    papercraft: async () => null,
    flatFile: async () => null,
    flatThickness: async () => null,
    flatParts: async () => null,
    wrapPicture: async () => ({ refused: "" }),
    placeWrap: async () => false,
    onWrapLook: () => {},
    chat: async () => undefined,
    onChatEvent: () => {},
    edit: async () => null,
    undo: async () => null,
    redo: async () => null,
    exportSelection: async () => false,
    history: async () => ({ done: [], undone: [] }),
    goToStep: async () => ({ done: [], undone: [] }),
    checkpoint: async () => ({ done: [], undone: [] }),
    project: async () => "Untitled",
    onProjectChanged: () => {},
    tabs: async () => ({
      tabs: [{ id: 1, name: "Untitled", dirty: false }],
      active: 1,
    }),
    selectTab: async () => false,
    closeTab: async () => false,
    tabAction: async () => false,
    pickPicture: async () => false,
    onTabsChanged: () => {},
    fileMenu: async () => {},
    contextMenu: async () => {},
    onMenuCommand: () => {},
    settings: async () => DEFAULT_SETTINGS,
    chatModels: async () => ({ codex: null }),
    agentReadiness: async () => ({
      claude: "ready" as const,
      codex: "missing" as const,
    }),
    agentSetup: async () => true,
    reportProblem: async () => true,
    problemReport: async () => "No errors were recorded.",
    openIssue: async () => {},
    openLink: async () => true,
    orderFiles: async () => null,
    quote: async () => {
      throw new Error("no quote in this test");
    },
    quotePdf: async () => null,
    plate: async () => 0,
    onPlateShown: () => {},
    onImported: () => {},
    startMaterial: async () => true,
    crystalScene: async () => null,
    exportCrystal: async () => null,
    onCrystalShown: () => {},
    recentFiles: async () => [],
    updateState: async () => ({ state: "off" as const }),
    checkUpdates: async () => ({ state: "off" as const }),
    downloadUpdate: async () => ({ state: "off" as const }),
    installUpdate: async () => {},
    openUpdatePage: async () => {},
    onUpdate: () => {},
    onUpdateOpen: () => {},
    openRecent: async () => {},
    dropFile: async () => false,
    templates: async () => [],
    saveTemplate: async () => [],
    renameTemplate: async () => [],
    deleteTemplate: async () => [],
    materials: async () => ({ materials: [], deleted: [], restorable: false }),
    model3d: async () => ({
      kind: "whole" as const,
      number: 1,
      model: packedModel(solidModel(createDocument(), [])),
    }),
    solidcraft: async () => ({
      ok: true as const,
      parts: 0,
      rebuilt: 0,
      kept: 0,
      incremental: false,
      summary: "Built 0 parts in SolidCraft.",
      assembled: false,
      file: "Untitled.sc",
      refused: [],
      problems: [],
    }),
    saveMaterial: async () => ({
      materials: [],
      deleted: [],
      restorable: false,
    }),
    addMaterial: async () => ({
      materials: [],
      deleted: [],
      restorable: false,
      added: "",
    }),
    deleteMaterial: async () => ({
      materials: [],
      deleted: [],
      restorable: false,
    }),
    restoreMaterials: async () => ({
      materials: [],
      deleted: [],
      restorable: false,
    }),
    addMaterialSample: async () => ({
      materials: [],
      deleted: [],
      restorable: false,
    }),
    onMaterials: () => {},
    onTemplatesChanged: () => {},
    onRecipes: () => {},
    librarySharing: async () => sharedLibrary,
    chooseSharedLibrary: async () => sharedLibrary,
    shareLibraryNow: async () => sharedLibrary,
    leaveSharedLibrary: async () => sharedLibrary,
    showSharedLibrary: async () => {},
    takeSharedBack: async () => sharedLibrary,
    forgetShared: async () => sharedLibrary,
    onLibrarySharing: () => {},
    results: {
      list: async () => [],
      add: async () => [],
      remove: async () => null,
      photo: async () => null,
      onChanged: () => {},
    },
    orders: {
      list: async () => ({ orders: [], currency: "EUR" }),
      here: async () => null,
      open: async () => ({ refused: "" }),
      draft: async () => ({ name: "" }),
      add: async () => ({ refused: "" }),
      save: async () => ({ refused: "" }),
      remove: async () => null,
      picture: async () => ({ refused: "" }),
      project: async () => ({ refused: "" }),
      show: async () => false,
      price: async () => null,
      ran: async () => ({ refused: "" }),
      again: async () => ({ result: "never" }) as const,
      csv: async () => null,
      onChanged: () => {},
      onHere: () => {},
    },
    recipes: async () => [],
    saveRecipe: async () => [],
    deleteRecipe: async () => [],
    setSettings: async () => ({ settings: DEFAULT_SETTINGS, refused: [] }),
    onSettingsChanged: () => {},
    onOpenSettings: () => {},
    mcpClients: async () => ({ clients: [], url: null }),
    allowMcpClient: async () => ({ refused: "name" as const }),
    revokeMcpClient: async () => false,
    providerKeys: async () => ({
      available: false,
      openai: false,
      google: false,
      openrouter: false,
      fal: false,
    }),
    setProviderKey: async () => "empty" as const,
    removeProviderKey: async () => ({
      available: false,
      openai: false,
      google: false,
      openrouter: false,
      fal: false,
    }),
    openKeyPage: async () => {},
    pictureSpend: async () => ({ spent: 0, budget: null }),
    signInOpenRouter: async () => "cancelled" as const,
    openRouterCredit: async () => null,
    openRouterCreditPage: async () => {},
    onAlert: () => {},
    answerAlert: () => {},
    onGeometry: () => {},
    answerGeometry: () => {},
    geometryProgress: () => {},
    onAgentView: () => {},
    answerAgentView: () => {},
    onPicture: () => {},
    answerPicture: () => {},
    onWebp: () => {},
    answerWebp: () => {},
    onModelStills: () => {},
    answerModelStills: () => {},
    modelStillsProgress: () => {},
    onModelProduct: () => {},
    answerModelProduct: () => {},
    modelProductProgress: () => {},
    modelProductFrame: () => {},
    productPicture: async () => ({ error: "No window" }),
    productPreview: async () => ({ error: "No window" }),
    approval: async () => ({ error: "No window" }),
    approvalSave: async () => null,
    onCompare: () => {},
    answerCompare: () => {},
    laser: {
      status: async () => ({
        paired: false,
        ip: null,
        name: null,
        serial: null,
        busy: false,
      }),
      discover: async () => ({ ok: true as const, value: [] }),
      pair: async () => ({
        ok: false as const,
        problem: "pairing" as const,
        message: "",
      }),
      forget: async () => ({
        paired: false,
        ip: null,
        name: null,
        serial: null,
        busy: false,
      }),
      capture: async () => ({
        ok: false as const,
        problem: "pairing" as const,
        message: "",
      }),
      align: async () => ({
        ok: false as const,
        problem: "pairing" as const,
        message: "",
      }),
      measure: async () => ({ ok: true as const, value: null }),
      live: async () => ({
        ok: true as const,
        value: { state: "off" as const, camera: null },
      }),
      captureMeasured: async () => ({
        ok: false as const,
        problem: "pairing" as const,
        message: "",
      }),
      captureMosaic: async () => ({
        ok: false as const,
        problem: "pairing" as const,
        message: "",
      }),
      cancelMosaic: async () => {},
      cutPrint: async () => ({
        ok: false as const,
        problem: "input" as const,
        message: "",
      }),
      alignMarks: async () => ({
        ok: false as const,
        problem: "input" as const,
        message: "",
      }),
    },
    onLaserButton: () => {},
    onMosaicProgress: () => {},
    onLiveState: () => {},
    onLiveView: () => {},
    onLiveFrames: () => {},
    onWindowShown: () => {},
    cutter: {
      startScan: async () => ({ ok: true as const, value: null }),
      status: async () => ({
        paired: false,
        ip: null,
        name: null,
        serial: null,
        busy: false,
      }),
      discover: async () => ({ ok: true as const, value: [] }),
      pair: async () => ({
        ok: false as const,
        problem: "pairing" as const,
        message: "",
      }),
      forget: async () => ({
        paired: false,
        ip: null,
        name: null,
        serial: null,
        busy: false,
      }),
      scan: async () => ({
        ok: false as const,
        problem: "no-scan" as const,
        message: "",
      }),
      free: async () => ({
        ok: false as const,
        problem: "no-scan" as const,
        message: "",
      }),
      cut: async () => ({
        ok: false as const,
        problem: "no-scan" as const,
        message: "",
      }),
    },
    onCutterButton: () => {},
    deviceTests: {
      state: async () => deviceTestsState,
      act: async () => deviceTestsState,
      open: async () => true,
      report: async () => true as const,
    },
    onDeviceTests: () => {},
    printer: {
      startScan: async () => ({ ok: true as const, value: null }),
      status: async () => ({
        paired: false,
        ip: null,
        name: null,
        serial: null,
        busy: false,
      }),
      discover: async () => ({ ok: true as const, value: [] }),
      pair: async () => ({
        ok: false as const,
        problem: "pairing" as const,
        message: "",
      }),
      forget: async () => ({
        paired: false,
        ip: null,
        name: null,
        serial: null,
        busy: false,
      }),
      board: async () => ({
        ok: false as const,
        problem: "pairing" as const,
        message: "",
      }),
      scan: async () => ({
        ok: false as const,
        problem: "no-scan" as const,
        message: "",
      }),
      cut: async () => ({
        ok: false as const,
        problem: "no-scan" as const,
        message: "",
      }),
      blanks: async () => ({
        ok: false as const,
        problem: "no-scan" as const,
        message: "",
      }),
      parts: async () => ({
        ok: false as const,
        problem: "no-scan" as const,
        message: "",
      }),
      jig: async () => ({
        ok: false as const,
        problem: "no-scan" as const,
        message: "",
      }),
      jigFill: async () => ({
        ok: false as const,
        problem: "no-scan" as const,
        message: "",
      }),
      trace: async () => ({
        ok: false as const,
        problem: "failed" as const,
        message: "",
      }),
    },
    onPrinterButton: () => {},
    onScanProgress: () => {},
    phone: {
      status: async () => ({
        on: false,
        port: null,
        addresses: [],
        code: null,
        short: null,
        expires: null,
        phones: [],
        connected: 0,
        open: [],
        problem: null,
      }),
      set: async () => {
        throw new Error("not in the test");
      },
      remove: async () => {
        throw new Error("not in the test");
      },
      notify: async () => ({
        url: "",
        service: "",
        token: false,
        keychain: false,
      }),
      setNotify: async () => {
        throw new Error("not in the test");
      },
      testNotify: async () => null,
      onChanged: () => {},
      onPrompt: () => {},
      onRun: () => {},
      answerRun: () => {},
    },
    readClipboard: async () => ({
      svg: null,
      picture: null,
      pdf: false,
      files: [],
    }),
    pasteFile: async () => false,
    pastePdf: async () => false,
    writeClipboard: async () => true,
    fonts: async () => [],
    fontBytes: async () => null,
    loadFont: async () => null,
    chatLog: async () => ({ session: null, entries: [] }),
    agentLimits: async () => ({}),
    onAgentLimits: () => {},
    stopChat: async () => {},
    warmChat: () => {},
    retryChat: async () => {},
    cancelChatResume: async () => {},
    downloadFile: async () => "saved" as const,
    openFile: async () => true,
    chatPicture: async () => null,
    guideRead: async () => null,
    guidePictures: async () => [],
    guideSave: async () => ({ refused: [] }),
    guideUpdate: async () => ({ refused: [] }),
    steerChat: async () => true,
    copyText: async () => true,
    undoTurn: async () => ({ undone: 0, later: 0 }),
    redoTurn: async () => false,
    onTurnsChanged: () => {},
    turnBefore: async () => ({ document }),
    onChatReplaced: () => {},
    blanks: async () => [],
    saveBlank: async () => ({ refused: "" }),
    deleteBlank: async () => true,
    takeBlank: async () => true,
    onBlanksChanged: () => {},
    stock: async () => [],
    saveStock: async () => ({ refused: "no stock" }),
    countStock: async () => null,
    deleteStock: async () => true,
    fitStock: async () => null,
    takeStock: async () => null,
    bookStock: async () => [],
    onStockChanged: () => {},
    onStockFitting: () => {},
  });

  it("draws the document of the app, lists its layers and marks the canvas", async () => {
    const canvas = { dataset: {} as Record<string, string> };
    const layers = { innerHTML: "" };
    const root = {
      querySelector: (selector: string) =>
        selector === "#canvas" ? canvas : layers,
    } as unknown as globalThis.Document;
    const document = welcomeDocument();
    let painted: Document | undefined;
    const shown = await mount(root, api(document), (drawn) => {
      painted = drawn;
      return { objects: 3, skipped: 1 };
    });
    assert.equal(shown, document);
    assert.equal(painted, document);
    assert.deepEqual(canvas.dataset, { objects: "3", skipped: "1" });
    assert.equal(layers.innerHTML, layerRows(document));
  });

  it("says when the page lacks its canvas or its layers", async () => {
    const root = {
      querySelector: () => null,
    } as unknown as globalThis.Document;
    await assert.rejects(
      mount(root, api(createDocument()), () => ({ objects: 0, skipped: 0 })),
      /lacks the canvas #canvas or the list #layers/,
    );
  });
});

describe("the page", () => {
  const key = (k: string, more = {}) => ({
    key: k,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    inField: false,
    ...more,
  });

  it("zooms to the artboard with Shift+1 and to the selection with Shift+2, on each layout", () => {
    const shift = (code: string, more: object = {}) => ({
      ...key(code === "Digit1" ? "!" : '"'),
      shiftKey: true,
      ...more,
      code,
    });
    assert.equal(zoomForKey(shift("Digit1")), "zoom-fit");
    assert.equal(zoomForKey(shift("Digit2")), "zoom-selection");
    assert.equal(zoomForKey(shift("Digit0")), "zoom-actual");
    assert.equal(zoomForKey(shift("Digit3")), null);
    assert.equal(zoomForKey({ ...shift("Digit2"), shiftKey: false }), null);
    for (const modifier of ["ctrlKey", "metaKey", "altKey", "inField"]) {
      assert.equal(zoomForKey(shift("Digit2", { [modifier]: true })), null);
    }
  });

  it("chooses a tool by its key, but not with a modifier or in a field", () => {
    assert.equal(toolForKey(key("r")), "rectangle");
    assert.equal(toolForKey(key("V")), "select");
    assert.equal(toolForKey(key("x")), null);
    assert.equal(toolForKey(key("r", { ctrlKey: true })), null);
    assert.equal(toolForKey(key("r", { metaKey: true })), null);
    assert.equal(toolForKey(key("r", { altKey: true })), null);
    assert.equal(toolForKey(key("r", { inField: true })), null);
    assert.deepEqual(
      TOOLS.map((tool) => tool.key),
      ["v", "p", "r", "e", "t", "m", "h"],
    );
    assert.deepEqual(
      PANELS.map((panel) => panel.id),
      ["chat", "layers", "inspector", "history", "features"],
    );
  });

  it("runs the menu File by its shortcuts on Windows and Linux, which have no menu bar", () => {
    const press = (k: string, more = {}) => ({
      key: k,
      ctrlKey: true,
      shiftKey: false,
      altKey: false,
      ...more,
    });
    assert.equal(fileForKey(press("n"), "win32"), "new");
    assert.equal(fileForKey(press("O"), "linux"), "open");
    assert.equal(fileForKey(press("s"), "win32"), "save");
    assert.equal(
      fileForKey(press("S", { shiftKey: true }), "win32"),
      "save-as",
    );
    assert.equal(fileForKey(press("n", { shiftKey: true }), "win32"), null);
    assert.equal(fileForKey(press("o", { shiftKey: true }), "win32"), null);
    assert.equal(fileForKey(press("x"), "win32"), null);
    assert.equal(fileForKey(press("e"), "win32"), "export");
    assert.equal(fileForKey(press("i"), "win32"), "import");
    assert.equal(fileForKey(press("I", { shiftKey: true }), "win32"), null);
    assert.equal(fileForKey(press("E", { shiftKey: true }), "win32"), null);
    assert.equal(fileForKey(press("s", { ctrlKey: false }), "win32"), null);
    assert.equal(fileForKey(press("s", { altKey: true }), "win32"), null);
    assert.equal(fileForKey(press("s"), "darwin"), null);
  });

  it("takes a step of the history back and forth by the shortcuts of each system", () => {
    const shortcut = (k: string, more = {}) => ({
      shiftKey: false,
      ...key(k, more),
    });
    const ctrl = { ctrlKey: true };
    const cmd = { metaKey: true };
    assert.equal(historyForKey(shortcut("z", ctrl), "win32"), "undo");
    assert.equal(
      historyForKey(shortcut("Z", { ...ctrl, shiftKey: true }), "linux"),
      "redo",
    );
    assert.equal(historyForKey(shortcut("y", ctrl), "win32"), "redo");
    assert.equal(
      historyForKey(shortcut("y", { ...ctrl, shiftKey: true }), "win32"),
      null,
    );
    assert.equal(historyForKey(shortcut("x", ctrl), "win32"), null);
    assert.equal(historyForKey(shortcut("z", cmd), "darwin"), "undo");
    assert.equal(
      historyForKey(shortcut("z", { ...cmd, shiftKey: true }), "darwin"),
      "redo",
    );
    assert.equal(historyForKey(shortcut("y", cmd), "darwin"), null);
    assert.equal(historyForKey(shortcut("z", ctrl), "darwin"), null);
    assert.equal(historyForKey(shortcut("z", cmd), "win32"), null);
    assert.equal(historyForKey(shortcut("z"), "win32"), null);
    assert.equal(
      historyForKey(shortcut("z", { ...ctrl, altKey: true }), "win32"),
      null,
    );
    assert.equal(
      historyForKey(shortcut("z", { ...ctrl, inField: true }), "win32"),
      null,
    );
  });

  it("lists the layers from the top, with their process and number of objects, safely", () => {
    let document = welcomeDocument();
    document = apply(document, {
      type: "update-layer",
      id: "layer-1",
      patch: { name: '<b>"Cut" & co</b>', visible: false },
    }).document;
    const rows = layerRows(document);
    assert.ok(
      rows.indexOf('data-layer="engrave"') <
        rows.indexOf('data-layer="layer-1"'),
    );
    assert.ok(
      rows.includes(
        '<select class="process process-engrave-vector" data-act="process"',
      ),
    );
    assert.ok(rows.includes('<option value="engrave-vector" selected>Engrave'));
    assert.ok(rows.includes('<option value="print-and-cut">Print &amp; cut'));
    // On the O1, which only prints, what prints and cuts prints.
    const onO1 = apply(document, {
      type: "set-artboard",
      artboard: { width: 330, height: 122 },
    }).document;
    assert.ok(
      layerRows(onO1).includes('<option value="print-and-cut">Print</option>'),
    );
    assert.ok(
      rows.includes(
        '<li class="layer hidden" data-layer="layer-1" draggable="true">',
      ),
    );
    assert.ok(
      rows.includes(
        '<span class="name" title="Double-click to rename">&lt;b&gt;&quot;Cut&quot; &amp; co&lt;/b&gt;</span>',
      ),
    );
    assert.ok(rows.includes('data-act="visible" aria-pressed="false"'));
    assert.ok(!rows.includes("disabled"));
    assert.ok(rows.includes('aria-label="3 objects">3</span>'));
    assert.equal(escapeHtml("it's"), "it&#39;s");
  });

  it("takes the accent of the system where it has one, and the colours of the appearance", () => {
    assert.equal(
      accentOf({ accent: "#ff2d55", platform: "darwin" }),
      "#ff2d55",
    );
    assert.equal(accentOf({ accent: null, platform: "linux" }), "#0a84ff");
    assert.equal(accentOf({ accent: "red", platform: "linux" }), "#0a84ff");
    assert.equal(canvasColors(false), LIGHT);
    assert.equal(canvasColors(true), DARK);
    assert.notEqual(DARK.artboard, "#ffffff");
  });
});

describe("welcomeDocument", () => {
  it("shows a frame to cut, a star and a circle to engrave, and a title", () => {
    const document = welcomeDocument();
    assert.deepEqual(document.artboard, { width: 300, height: 200 });
    assert.deepEqual(
      document.layers.map((layer) => [
        layer.name,
        layer.process,
        layer.objects,
      ]),
      [
        ["Cut", "cut", ["frame"]],
        ["Engrave", "engrave-vector", ["star", "circle", "title"]],
      ],
    );
  });
});

describe("the chat", () => {
  it("shows the user's message, the agent's text, its tools and its failures, escaped", () => {
    assert.equal(
      userMessageHtml("<b>Box</b>"),
      '<li class="message user">&lt;b&gt;Box&lt;/b&gt;</li>',
    );
    // The reply keeps its own text for the button that copies it.
    assert.match(
      chatEventHtml({ type: "text", text: "Done & dusted" }) ?? "",
      /^<li class="message agent" data-text="Done &amp; dusted"><p>Done &amp; dusted<\/p><button type="button" class="copy" title="Copy" aria-label="Copy"><svg class="lucide"[\s\S]*<\/button><\/li>$/,
    );
    assert.equal(
      chatEventHtml({ type: "tool", id: "t1", name: "add_shape", input: {} }),
      '<li class="tool" data-call="t1"><span class="state" role="img" aria-label="Working"></span>Add a shape</li>',
    );
    assert.match(
      chatEventHtml({
        type: "tool",
        id: "t2",
        name: "future_tool",
        input: {},
      }) ?? "",
      /future_tool/,
    );
    assert.equal(
      chatEventHtml({ type: "error", message: "Not signed in" }),
      '<li class="message failure">Not signed in</li>',
    );
    assert.equal(chatEventHtml({ type: "done", ok: true, text: "ok" }), null);
    assert.match(
      chatEventHtml({ type: "done", ok: false, text: "" }) ?? "",
      /stopped before it was done/,
    );
    assert.match(
      chatEventHtml({ type: "done", ok: false, text: "Max turns" }) ?? "",
      /Max turns/,
    );
    assert.equal(chatEventHtml({ type: "thinking" }), null);
    assert.equal(chatEventHtml({ type: "session", id: "s" }), null);
    assert.equal(
      chatEventHtml({ type: "tool-result", id: "t1", ok: true, text: "" }),
      null,
    );
  });

  it("shows a word of the app between the messages, escaped", () => {
    assert.equal(
      chatEventHtml({ type: "note", text: "Pictures <cancelled>." }),
      '<li class="message note">Pictures &lt;cancelled&gt;.</li>',
    );
  });

  it("shows a build in SolidCraft with how many parts it built, what it does then, and nothing once it is done", () => {
    const row = {
      type: "solidcraft-job",
      id: "solidcraft-1",
      kind: "build",
      state: "running",
      started: 42,
      done: 0,
      total: 0,
      part: null,
      stage: null,
    } as const;
    assert.equal(
      chatEventHtml(row, textOf("de")),
      '<li class="tool picture-job solidcraft-job" data-job="solidcraft-1" data-started="42"><span class="state" role="img" aria-label="Läuft"></span>' +
        'SolidCraft beginnt den Bau<span class="job-time">0:00</span></li>',
    );
    const said = (
      more: Partial<typeof row> | object,
      locale: "en" | "de" = "en",
    ) =>
      /<\/span>([^<]*)<span class="job-time">/.exec(
        chatEventHtml({ ...row, ...more }, textOf(locale)) ?? "",
      )?.[1];
    assert.equal(
      said({ done: 87, total: 156, part: "Rad <3>" }, "de"),
      "SolidCraft baut: 87 von 156 Teilen · Rad &lt;3&gt;",
    );
    assert.equal(
      said({ done: 156, total: 156, part: "Rad 3", stage: "check" }),
      "SolidCraft checks the model: 156 parts built",
    );
    assert.equal(
      said({ done: 156, total: 156, stage: "joints" }, "de"),
      "SolidCraft bewegt die Gelenke: 156 Teile gebaut",
    );
    assert.equal(
      said({ stage: "picture" }),
      "SolidCraft takes the picture of the model",
    );
    assert.equal(said({ kind: "view" }), "SolidCraft takes the view");
    // A part that has no name yet says none.
    assert.equal(
      said({ done: 1, total: 3, part: null }),
      "SolidCraft builds: 1 of 3 parts",
    );
    assert.equal(chatEventHtml({ ...row, state: "done" }), null);
  });

  it("shows a job of pictures with how many came and the button that cancels it, and nothing once it ended", () => {
    assert.equal(
      chatEventHtml(
        {
          type: "picture-job",
          id: "pictures-1",
          state: "running",
          count: 4,
          started: 42,
          ready: 3,
        },
        textOf("de"),
      ),
      '<li class="tool picture-job" data-job="pictures-1" data-started="42"><span class="state" role="img" aria-label="Läuft"></span>' +
        'Bilder in Arbeit: 3 von 4 da<span class="job-time">0:00</span>' +
        '<button type="button" class="job-cancel" data-cancel-job="pictures-1">Abbrechen</button></li>',
    );
    assert.equal(
      chatEventHtml({
        type: "picture-job",
        id: "pictures-2",
        state: "running",
        ready: 0,
      }),
      '<li class="tool picture-job" data-job="pictures-2" data-started="0"><span class="state" role="img" aria-label="Working"></span>' +
        'Pictures in the making: 1<span class="job-time">0:00</span>' +
        '<button type="button" class="job-cancel" data-cancel-job="pictures-2">Cancel</button></li>',
    );
    assert.match(
      chatEventHtml({
        type: "picture-job",
        id: "pictures-3",
        state: "running",
        ready: 1,
      }) ?? "",
      /Pictures in the making: 1 of 1 there<span class="job-time">/,
    );
    // Done, its slideshow follows; cancelled, a note says so.
    for (const state of ["done", "cancelled"] as const) {
      assert.equal(
        chatEventHtml({ type: "picture-job", id: "pictures-1", state }),
        null,
        state,
      );
    }
    assert.equal(
      chatEventHtml({
        type: "picture-job",
        id: "pictures-4",
        state: "failed",
        why: "No <quota>",
      }),
      '<li class="message failure" data-job="pictures-4">No pictures: No &lt;quota&gt;</li>',
    );
    assert.equal(
      chatEventHtml({
        type: "picture-job",
        id: "pictures-6",
        state: "failed",
        why: "connect ECONNREFUSED 104.18.7.192:443",
      }),
      '<li class="message failure" data-job="pictures-6">No pictures: connect ECONNREFUSED 104.18.7.192:443</li>',
    );
    assert.equal(
      chatEventHtml({ type: "picture-job", id: "pictures-5", state: "failed" }),
      '<li class="message failure" data-job="pictures-5">No pictures: </li>',
    );
    assert.match(
      chatEventHtml({
        type: "picture-job",
        id: "pictures-6",
        state: "failed",
        why: "Rejected by the safety system",
      }) ?? "",
      /No pictures: Rejected by the safety system The picture model refused this/,
    );
  });

  it("marks the slideshow of a job, and offers under the chosen picture to change one spot or take its style", () => {
    const pictures = [
      { path: "/a.png", key: "k1" },
      { path: "/b.png", key: "k2" },
    ];
    const html =
      chatEventHtml({ type: "pictures", pictures, job: "pictures-7" }) ?? "";
    assert.match(
      html,
      /^<li class="slideshow" data-index="0" tabindex="0" data-slides-job="pictures-7" aria-label="/,
    );
    assert.match(
      html,
      /<div class="slide-after"><button type="button" class="slide-quiet" data-pick="vector"><svg[\s\S]*?<\/svg>Turn into vectors<\/button><button type="button" class="slide-quiet" data-pick="region"><svg[\s\S]*?<\/svg>Change only this<\/button><button type="button" class="slide-quiet" data-pick="style"><svg[\s\S]*?<\/svg>As style of the project<\/button><\/div><\/li>$/,
    );
    const chosen =
      chatEventHtml({ type: "pictures", pictures, chosen: 1 }, textOf("de")) ??
      "";
    assert.match(
      chosen,
      /^<li class="slideshow" data-index="1" tabindex="0" data-chosen="1" aria-label="/,
    );
    assert.doesNotMatch(chosen, /data-slides-job/);
    assert.match(chosen, /<\/svg>Nur das hier ändern<\/button>/);
    assert.match(
      chosen,
      /<\/svg>Als Stil des Projekts<\/button><\/div><\/li>$/,
    );
  });

  it("shows the whole chat of a project in one piece, each tool once with how it ended", () => {
    const entries: ChatEntry[] = [
      { type: "user", prompt: "Draw a <frame>", chips: [] },
      { type: "tool", id: "t1", name: "add_shape", input: {} },
      { type: "tool", id: "t1", name: "add_shape", input: {} },
      { type: "tool-result", id: "t1", ok: true },
      { type: "tool", id: "t2", name: "add_shape", input: {} },
      { type: "tool-result", id: "t2", ok: true },
      { type: "tool-result", id: "t2", ok: false },
      { type: "tool", id: "t3", name: "add_shape", input: {} },
      { type: "text", text: "Done" },
      { type: "done", ok: true, text: "" },
      { type: "user", prompt: "Faster", chips: [], steered: true },
    ];
    const html = wholeChat(entries);
    assert.equal(
      html,
      userMessageHtml("Draw a <frame>", [], textOf("en")) +
        '<li class="tool" data-call="t1" data-ok="true"><span class="state" role="img" aria-label="Done"></span>Add a shape</li>' +
        '<li class="tool" data-call="t2" data-ok="false"><span class="state" role="img" aria-label="Failed"></span>Add a shape</li>' +
        '<li class="tool" data-call="t3"><span class="state" role="img" aria-label="Working"></span>Add a shape</li>' +
        chatEventHtml({ type: "text", text: "Done" }) +
        userMessageHtml("Faster", [], textOf("en"), true),
    );
    assert.match(wholeChat(entries, textOf("de")), /Form hinzufügen/);
    assert.equal(wholeChat([]), "");
  });

  it("offers the answers of the agent's last message until the user writes or the turn fails", () => {
    const offered = ["Yes", "No"];
    assert.deepEqual(
      offeredReplies({ type: "text", text: "Go on?", replies: offered }, []),
      offered,
    );
    assert.deepEqual(
      offeredReplies({ type: "text", text: "Done" }, offered),
      [],
    );
    assert.equal(
      offeredReplies({ type: "tool", id: "t", name: "x", input: {} }, offered),
      offered,
    );
    assert.equal(
      offeredReplies({ type: "done", ok: true, text: "" }, offered),
      offered,
    );
    for (const entry of [
      { type: "user", prompt: "Hi", chips: [] },
      { type: "steered", id: "s", prompt: "Hi", chips: [] },
      { type: "error", message: "Gone" },
      { type: "done", ok: false, text: "" },
    ] as const) {
      assert.deepEqual(offeredReplies(entry, offered), []);
    }
  });

  it("shows the Markdown of the agent as paragraphs, lists, bold and code, and no markup of its own", () => {
    assert.equal(
      markdownHtml(
        "I added it:\n\n- **Rectangle:** 80 × 30 mm\n* Star: `#fd7e14`\n\n1. one\n2) two\n\nLine\n<b>x</b>\n",
      ),
      "<p>I added it:</p>" +
        "<ul><li><strong>Rectangle:</strong> 80 × 30 mm</li><li>Star: <code>#fd7e14</code></li></ul>" +
        "<ol><li>one</li><li>two</li></ol>" +
        "<p>Line<br>&lt;b&gt;x&lt;/b&gt;</p>",
    );
  });

  it("shows italic words, also within bold ones, and leaves every other asterisk", () => {
    const shown = (words: string) =>
      markdownHtml(words).replace(/^<p>(.*)<\/p>$/, "$1");
    for (const [words, html] of [
      ["Press *Open in xTool Studio*.", "Press <em>Open in xTool Studio</em>."],
      [
        "*Fertig* (*ganz*), „*so*“",
        "<em>Fertig</em> (<em>ganz</em>), „<em>so</em>“",
      ],
      ["***Both***", "<em><strong>Both</strong></em>"],
      ["**bold *and* so on**", "<strong>bold <em>and</em> so on</strong>"],
      ["*so **bold** it is*", "<em>so <strong>bold</strong> it is</em>"],
      ["*<b>*", "<em>&lt;b&gt;</em>"],
    ] as const) {
      assert.equal(shown(words), html);
    }
    for (const words of [
      "2 * 3 * 4 = 24",
      "20*30*4 mm and 5*3 of 7*2",
      "All *.svg and *.dxf of it",
      "(*.svg|*.png)",
      "src/* and test/*",
      "5 mm* and 3 mm*, * as cut",
      "Größe*Zahl*mm",
      "\\*as it is\\*",
      "lid_top_left.svg, place_parts and _this_",
      "Open *to the end",
    ]) {
      assert.equal(shown(words), words);
    }
    // Code keeps its own, which the page shows as asterisks.
    assert.equal(
      shown("`a*b*c` and `**x**` *too*"),
      "<code>a&#42;b&#42;c</code> and <code>&#42;&#42;x&#42;&#42;</code> <em>too</em>",
    );
    // An asterisk with a space after it still starts an item of a list.
    assert.equal(
      markdownHtml("* *Oak*, 3 mm\n* 2 * 3"),
      "<ul><li><em>Oak</em>, 3 mm</li><li>2 * 3</li></ul>",
    );
  });

  it("goes on with the number of the agent where a blank line parts a list", () => {
    // Each block is a list of its own, whose number says which answer it is.
    assert.equal(
      markdownHtml("1. Plywood\n\n2. Acrylic\n\n3) Card\n4) Cork"),
      "<ol><li>Plywood</li></ol>" +
        '<ol start="2"><li>Acrylic</li></ol>' +
        '<ol start="3"><li>Card</li><li>Cork</li></ol>',
    );
  });

  it("shows a list right below its line, with more lines and lists in its items", () => {
    assert.equal(
      markdownHtml("Done:\n- the box\n- its lid\nDoes it fit?"),
      "<p>Done:</p><ul><li>the box</li><li>its lid</li></ul><p>Does it fit?</p>",
    );
    assert.equal(
      markdownHtml(
        "1. **Slim**\n   80 mm wide\n   - oak\n   - ash\n2. **Wide**\n- red\n3. None",
      ),
      "<ol><li><strong>Slim</strong><br>   80 mm wide<ul><li>oak</li><li>ash</li></ul></li>" +
        "<li><strong>Wide</strong></li></ol><ul><li>red</li></ul>" +
        '<ol start="3"><li>None</li></ol>',
    );
    // A line of a paragraph that begins with a date is no list, a 1 below it is.
    assert.equal(
      markdownHtml("Ready by\n24. December.\n1. cut\n2. glue"),
      "<p>Ready by<br>24. December.</p><ol><li>cut</li><li>glue</li></ol>",
    );
    // The words of an item are no list, whatever they begin with.
    assert.equal(
      markdownHtml("- 24. December\n- - 5 mm"),
      "<ul><li>24. December</li><li>- 5 mm</li></ul>",
    );
  });

  it("shows lines of code as they are, and a fence left open as a line", () => {
    assert.equal(
      markdownHtml("Paste:\n```svg\n<g>\n  **a**\n```\nThen save."),
      "<p>Paste:</p><pre>&lt;g&gt;\n  **a**</pre><p>Then save.</p>",
    );
    assert.equal(markdownHtml("```\nab"), "<p>```<br>ab</p>");
    // Blank lines part no lines of code, and those after them are words again.
    assert.equal(
      markdownHtml("```\na *b* c\n\n- d\n```\n\nThen *e*.\n\n```\nf"),
      "<pre>a *b* c\n\n- d</pre><p>Then <em>e</em>.</p><p>```<br>f</p>",
    );
  });

  /** A link as the chat shows it, with the site that it leads to where its words don't say it. */
  const linked = (href: string, words: string, site?: string) =>
    `<a class="web-link" href="${href}" title="${href}" target="_blank" rel="noopener noreferrer">${words}</a>${site ? ` <span class="link-site">(${site})</span>` : ""}`;

  it("links the pages that the agent names, and says which site its words lead to", () => {
    assert.equal(
      markdownHtml(
        "It is 28 mm ([**NABU**, 2024](https://www.nabu.de/kasten?a=1&b=2)).",
      ),
      `<p>It is 28 mm (${linked("https://www.nabu.de/kasten?a=1&amp;b=2", "<strong>NABU</strong>, 2024", "nabu.de")}).</p>`,
    );
    // An address as it stands, without the mark of its sentence.
    assert.equal(
      markdownHtml("See https://nabu.de/kasten, or **https://nabu.de/**."),
      `<p>See ${linked("https://nabu.de/kasten", "https://nabu.de/kasten")}, or <strong>${linked("https://nabu.de/", "https://nabu.de/")}</strong>.</p>`,
    );
    assert.equal(
      markdownHtml("[nabu.de](https://nabu.de/a_(b))"),
      `<p>${linked("https://nabu.de/a_(b)", "nabu.de")}</p>`,
    );
    // Words that name another site don't hide where they lead.
    assert.equal(
      markdownHtml("[https://bank.com](https://evil.example/)"),
      `<p>${linked("https://evil.example/", "https://bank.com", "evil.example")}</p>`,
    );
    // The asterisks and the brackets of an address are its own.
    assert.equal(
      markdownHtml("*see* [a](https://a.de/*x*?q=[1]) *so*"),
      `<p><em>see</em> ${linked("https://a.de/&#42;x&#42;?q=[1]", "a", "a.de")} <em>so</em></p>`,
    );
  });

  it("leaves code, devices of the home network and markup within an address as they are written", () => {
    assert.equal(
      markdownHtml("`[a](https://a.de)` and `https://a.de`"),
      "<p><code>&#91;a&#93;(https&#58;//a.de)</code> and <code>https&#58;//a.de</code></p>",
    );
    for (const words of [
      "[go](https://192.168.1.20/move)",
      "[go](http://xtool-x1.local/move)",
      "[go](javascript:alert)",
      "https://xtool-x1/move",
    ]) {
      assert.equal(markdownHtml(words), `<p>${words}</p>`);
    }
    // What would end the attribute ends the address.
    const html = markdownHtml('[x](https://a.de/"onclick="y) https://a.de/"b');
    assert.doesNotMatch(html, /onclick="y/);
    assert.match(
      html,
      /^<p>\[x\]\(<a class="web-link" href="https:\/\/a\.de\/"/,
    );
  });

  it("shows tables and headings of the agent", () => {
    assert.equal(
      markdownHtml(
        "### Price\nFor 10 pieces:\n| Item | Amount | Note |\n|---|---:|:---:|\n| **Material** | 0,21 € | a \\| b |\n| Laser | 1,01 € |\n\n| only a row |\n\n| A |\n|---|",
      ),
      '<p class="heading"><strong>Price</strong></p>' +
        "<p>For 10 pieces:</p>" +
        '<div class="table"><table><thead><tr><th>Item</th><th class="right">Amount</th><th class="center">Note</th></tr></thead>' +
        '<tbody><tr><td><strong>Material</strong></td><td class="right">0,21 €</td><td class="center">a | b</td></tr>' +
        '<tr><td>Laser</td><td class="right">1,01 €</td></tr></tbody></table></div>' +
        "<p>| only a row |</p>" +
        '<div class="table"><table><thead><tr><th>A</th></tr></thead><tbody></tbody></table></div>',
    );
  });
});

describe("the material preview", () => {
  const view = { scale: 2, offsetX: 0, offsetY: 0 };
  const wood = LOOKS["plywood-3"];
  const acrylic = LOOKS["acrylic-3"];

  /** The welcome drawing with a picture to engrave on a layer of its own. */
  function withPhoto() {
    return applyAll(welcomeDocument(), [
      // A helper, which the preview leaves out.
      { type: "update-object", id: "star", patch: { helper: true } },
      {
        type: "add-layer",
        layer: {
          id: "photos",
          name: "Photos",
          visible: true,
          locked: false,
          process: "engrave-raster",
          objects: [],
        },
        index: 0,
      },
      {
        type: "add-object",
        layer: "photos",
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 10,
          height: 5,
          src: "data:image/png;base64,AAAAAA==",
        },
      },
    ]).document;
  }

  it("draws the sheet in the colour of its material, with the grain of wood", () => {
    assert.ok(wood && acrylic);
    const fake = fakeKit();
    drawDocument(
      fake.kit,
      fake.canvas,
      withPhoto(),
      view,
      LIGHT,
      null,
      true,
      wood,
    );
    assert.ok(
      fake.calls.some(
        (call) =>
          call.startsWith(`rect `) && call.includes(`fill:${wood.sheet}`),
      ),
    );
    assert.ok(
      fake.calls.some((call) =>
        call.includes(`stroke:${wood.grain}@0.55:0.35`),
      ),
    );
    // The cut frame in the colour of a burnt edge, the outline view left aside.
    assert.ok(
      fake.calls.some((call) => call.includes(`stroke:${wood.cut}:0.3`)),
    );
    // The picture burnt in.
    assert.ok(fake.calls.some((call) => call.startsWith("image ")));
    const clear = fakeKit();
    drawDocument(
      clear.kit,
      clear.canvas,
      withPhoto(),
      view,
      LIGHT,
      null,
      false,
      acrylic,
    );
    assert.equal(
      clear.calls.some((call) => call.includes("@0.55")),
      false,
    );
    // Each sheet beside the artboard has it too, such as those of two more drafts.
    const drafts = fakeKit();
    drawDocument(
      drafts.kit,
      drafts.canvas,
      applyAll(
        withPhoto(),
        (
          startVariantsEdit(withPhoto(), [], 3) as {
            operations: readonly Operation[];
          }
        ).operations,
      ).document,
      view,
      LIGHT,
      null,
      false,
      wood,
    );
    assert.equal(
      drafts.calls.filter((call) => call.includes(`stroke:${wood.grain}@0.55`))
        .length,
      3,
    );
    // Without a path of the grain, the sheet alone.
    const plain = fakeKit(false);
    drawDocument(
      plain.kit,
      plain.canvas,
      withPhoto(),
      view,
      LIGHT,
      null,
      false,
      wood,
    );
    assert.equal(
      plain.calls.some((call) => call.includes("@0.55")),
      false,
    );
  });

  it("burns a picture in the colour of the material's burn, and prints it in its own on the O1, on the C1 by its ink, and where a layer prints and cuts", () => {
    const slate = LOOKS.slate as Look;
    const burnt = `image in &burn ${rgbOf(slate.engrave).join(",")}`;
    /** How the picture and a red square show made of slate. */
    const shown = (
      changes: Partial<Document>,
      patch: Record<string, unknown> = {},
      layer: Record<string, unknown> = {},
    ) => {
      const document = applyAll({ ...withPhoto(), ...changes }, [
        { type: "update-object", id: "photo", patch },
        { type: "update-layer", id: "photos", patch: layer },
        {
          type: "add-object",
          layer: "photos",
          index: 1,
          object: {
            id: "square",
            name: "Square",
            kind: "rect",
            transform: (patch.transform as Matrix) ?? IDENTITY,
            process: null,
            style: { fill: "#ff0000", stroke: null, strokeWidth: 0 },
            width: 7,
            height: 7,
            cornerRadius: 0,
          },
        },
      ]).document;
      const fake = fakeKit();
      drawDocument(
        fake.kit,
        fake.canvas,
        document,
        view,
        LIGHT,
        null,
        false,
        slate,
      );
      assert.ok(fake.calls.some((call) => call.startsWith("image [")));
      const square = fake.calls.find((call) =>
        call.startsWith("rect [0,0,7,7]"),
      );
      return {
        burnt: fake.calls.includes(burnt),
        red: square?.includes("#ff0000") ?? false,
      };
    };
    const laser = { burnt: true, red: false };
    const ink = { burnt: false, red: true };
    const board = (machine: string) => ({
      artboard: { width: 300, height: 300, machine },
    });
    assert.deepEqual(shown({}), laser);
    assert.deepEqual(shown(board("x1")), laser);
    assert.deepEqual(shown(board("o1")), ink);
    // What prints and is cut keeps its colours on every machine.
    assert.deepEqual(shown({}, {}, { process: "print-and-cut" }), ink);
    // On the C1 by the tool of the layer.
    const engraves = { process: "engrave-vector" };
    assert.deepEqual(shown(board("c1"), {}, engraves), ink);
    assert.deepEqual(
      shown(board("c1"), {}, { ...engraves, c1: { tool: "pen-fill" } }),
      laser,
    );
    // Each object as the machine of its plate makes it.
    const plates = {
      ...board("x1"),
      plates: 2,
      plateMachines: ["", "o1"],
    };
    assert.deepEqual(shown(plates), laser);
    const [x, y] = plateCornerOf({ ...withPhoto(), ...plates }, 1);
    assert.deepEqual(shown(plates, { transform: [1, 0, 0, 1, x, y] }), ink);
  });

  it("knows the plate of a path and of an ellipse by their middle", () => {
    const base = withPhoto();
    const document: Document = {
      ...base,
      artboard: { width: 100, height: 100, machine: "x1" },
      plates: 2,
      plateMachines: ["", "o1"],
    };
    const [x, y] = plateCornerOf(document, 1);
    const style = { fill: "#ff0000", stroke: null, strokeWidth: 0 };
    const common = { process: null, style, name: "red" };
    const shapes: DrawObject[] = [
      {
        ...common,
        id: "star-2",
        kind: "path",
        d: "M1 2 L3 4",
        transform: [1, 0, 0, 1, x, y],
      },
      {
        ...common,
        id: "circle-2",
        kind: "ellipse",
        radiusX: 5,
        radiusY: 5,
        transform: [1, 0, 0, 1, x + 20, y + 20],
      },
      {
        ...common,
        id: "words-2",
        kind: "text",
        text: "Words",
        fontFamily: "Inter",
        fontSize: 5,
        transform: [1, 0, 0, 1, x + 20, y + 20],
      },
    ];
    const reds = (pathParses: boolean) => {
      const fake = fakeKit(pathParses);
      drawDocument(
        fake.kit,
        fake.canvas,
        applyAll(
          document,
          shapes.map((object, index) => ({
            type: "add-object",
            layer: "photos",
            index,
            object,
          })),
        ).document,
        view,
        LIGHT,
        null,
        false,
        LOOKS.slate ?? null,
      );
      return fake.calls
        .filter((call) => call.includes("fill:#ff0000"))
        .map((call) => call.split(" ")[0]);
    };
    assert.deepEqual(reds(true), ["path", "oval"]);
    // One whose path doesn't read draws nothing, wherever it lies.
    assert.deepEqual(reds(false), ["oval"]);
  });

  it("draws a picture of the material, as a customer sees it", () => {
    const fake = fakeKit();
    Object.assign(fake.kit, {
      MakeSurface: () => ({
        getCanvas: () => fake.canvas,
        makeImageSnapshot: () => ({
          encodeToBytes: () => new Uint8Array([1]),
          delete: () => {},
        }),
        delete: () => {},
      }),
    });
    assert.deepEqual(
      rasterize(fake.kit, withPhoto(), 25.4, wood ?? null),
      new Uint8Array([1]),
    );
    assert.ok(fake.calls.some((call) => call.includes(`fill:${wood?.sheet}`)));
  });
});

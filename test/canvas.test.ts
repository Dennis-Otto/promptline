import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  ARTBOARD,
  BACKGROUND,
  drawDocument,
} from "../src/renderer/canvas/draw.ts";
import type { Canvas, Kit } from "../src/renderer/canvas/kit.ts";
import {
  fit,
  MARGIN,
  MAX_SCALE,
  MIN_SCALE,
  multiply,
  pan,
  toDocument,
  viewMatrix,
  zoom,
} from "../src/renderer/canvas/view.ts";
import { mount } from "../src/renderer/page.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  IDENTITY,
} from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

describe("the view", () => {
  it("fits the artboard into the middle of the canvas, with its margin", () => {
    const view = fit({ width: 300, height: 200 }, 1000, 600);
    assert.equal(view.scale, (600 - 2 * MARGIN) / 200);
    assert.equal(view.offsetY, MARGIN);
    assert.equal(view.offsetX, (1000 - 300 * view.scale) / 2);
    assert.equal(fit({ width: 1, height: 1 }, 1e6, 1e6).scale, MAX_SCALE);
    assert.equal(fit({ width: 1e6, height: 1e6 }, 10, 10).scale, MIN_SCALE);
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

  it("multiplies transforms as SVG does, b first", () => {
    fc.assert(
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
  });
});

/** A fake of CanvasKit and of its canvas, which records the calls of drawing. */
function fakeKit(pathParses = true) {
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
    delete() {
      deleted += 1;
    }
  }
  const kit = {
    Paint,
    PaintStyle: { Fill: "fill", Stroke: "stroke" },
    parseColorString: (color: string) => color,
    Color4f: () => [0, 0, 0, 0],
    XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
    RRectXY: (rect: number[], rx: number) => [...rect, rx],
    Path: {
      MakeFromSVGString: (d: string) =>
        pathParses ? { d, delete: () => calls.push("path.delete") } : null,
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
  } as unknown as Canvas;
  return { kit, canvas, calls, deleted: () => deleted };
}

describe("drawDocument", () => {
  const view = { scale: 2, offsetX: 10, offsetY: 5 };

  it("draws the artboard, then each object of the visible layers, and says what it drew", () => {
    const fake = fakeKit();
    const drawn = drawDocument(fake.kit, fake.canvas, welcomeDocument(), view);
    assert.deepEqual(drawn, { objects: 3, skipped: 1 });
    assert.equal(fake.calls[0], `clear ${JSON.stringify(BACKGROUND)}`);
    assert.ok(fake.calls.includes(`rect [0,0,300,200] fill:${ARTBOARD}:0`));
    assert.ok(fake.calls.includes("rect [0,0,300,200] stroke:#b4b9c4:0.5"));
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
      { objects: 2, skipped: 2 },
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

describe("mount", () => {
  it("draws the document of the app and marks the canvas with what it drew", async () => {
    const canvas = { dataset: {} as Record<string, string> };
    const root = {
      querySelector: () => canvas,
    } as unknown as globalThis.Document;
    const document = welcomeDocument();
    let painted: Document | undefined;
    await mount(root, { document: async () => document }, (shown) => {
      painted = shown;
      return { objects: 3, skipped: 1 };
    });
    assert.equal(painted, document);
    assert.deepEqual(canvas.dataset, { objects: "3", skipped: "1" });
  });

  it("says when the page lacks its canvas", async () => {
    const root = {
      querySelector: () => null,
    } as unknown as globalThis.Document;
    await assert.rejects(
      mount(root, { document: async () => createDocument() }, () => ({
        objects: 0,
        skipped: 0,
      })),
      /lacks the canvas #canvas/,
    );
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

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import {
  type Drag,
  dragBox,
  generatedEdit,
  MIN_SIZE,
  shapeEdit,
  shapeOfTool,
} from "../src/renderer/tools/shapes.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type Ellipse,
  type Rect,
  topOpenLayer,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const drag = (
  from: [number, number],
  to: [number, number],
  more: Partial<Drag> = {},
): Drag => ({ from, to, square: false, centred: false, ...more });

describe("a drag", () => {
  it("spans a box from a corner, in any direction, snapped to a tenth of a mm", () => {
    assert.deepEqual(dragBox(drag([10, 20], [40.04, 35])), {
      x: 10,
      y: 20,
      width: 30,
      height: 15,
    });
    assert.deepEqual(dragBox(drag([40, 35], [10, 20])), {
      x: 10,
      y: 20,
      width: 30,
      height: 15,
    });
    assert.deepEqual(dragBox(drag([1.26, 0], [11.3, 5])), {
      x: 1.3,
      y: 0,
      width: 10,
      height: 5,
    });
  });

  it("spans a square with Shift and starts at the centre with Alt", () => {
    assert.deepEqual(dragBox(drag([10, 10], [40, 20], { square: true })), {
      x: 10,
      y: 10,
      width: 30,
      height: 30,
    });
    assert.deepEqual(dragBox(drag([40, 40], [30, 35], { square: true })), {
      x: 30,
      y: 30,
      width: 10,
      height: 10,
    });
    assert.deepEqual(dragBox(drag([50, 50], [60, 45], { centred: true })), {
      x: 40,
      y: 45,
      width: 20,
      height: 10,
    });
    assert.deepEqual(
      dragBox(drag([50, 50], [50, 45], { centred: true, square: true })),
      { x: 45, y: 45, width: 10, height: 10 },
    );
  });

  it("is a click, which draws nothing, when it spans less than half a mm", () => {
    assert.equal(dragBox(drag([10, 10], [10.2, 30])), null);
    assert.equal(dragBox(drag([10, 10], [30, 10.4])), null);
    assert.equal(dragBox(drag([10, 10], [10, 10], { square: true })), null);
  });

  it("always spans a box at least MIN_SIZE wide and high, without -0", async () => {
    const point = fc.tuple(
      fc.double({ min: -500, max: 500, noNaN: true }),
      fc.double({ min: -500, max: 500, noNaN: true }),
    );
    await fc.assert(
      fc.property(point, point, fc.boolean(), fc.boolean(), (a, b, s, c) => {
        const box = dragBox(drag(a, b, { square: s, centred: c }));
        if (box) {
          assert.ok(box.width >= MIN_SIZE && box.height >= MIN_SIZE);
          assert.ok(!Object.is(box.x, -0) && !Object.is(box.y, -0));
          if (s) {
            assert.equal(box.width, box.height);
          }
        }
      }),
    );
  });
});

describe("a shape by hand", () => {
  const box = { x: 10, y: 20, width: 30, height: 16 };

  it("adds a rectangle with the hairline of a cut on top of the top layer that isn't locked", () => {
    const document = welcomeDocument();
    const edit = shapeEdit(document, "rect", box);
    assert.ok(edit);
    assert.equal(edit.label, "Draw a rectangle");
    const after = applyAll(document, edit.operations).document;
    const top = after.layers.at(-1);
    const id = top?.objects.at(-1) as string;
    const rect = after.objects[id] as Rect;
    assert.equal(rect.kind, "rect");
    assert.deepEqual(rect.transform, [1, 0, 0, 1, 10, 20]);
    assert.deepEqual([rect.width, rect.height, rect.cornerRadius], [30, 16, 0]);
    assert.deepEqual(rect.style, DEFAULT_STYLE);
    assert.equal(document.objects[id], undefined);
  });

  it("adds an ellipse around the centre of the box", () => {
    const document = createDocument();
    const edit = shapeEdit(document, "ellipse", box);
    const after = applyAll(document, edit?.operations ?? []).document;
    const ellipse = after.objects["ellipse-1"] as Ellipse;
    assert.equal(edit?.label, "Draw an ellipse");
    assert.deepEqual(ellipse.transform, [1, 0, 0, 1, 25, 28]);
    assert.deepEqual([ellipse.radiusX, ellipse.radiusY], [15, 8]);
  });

  it("goes below a locked layer, and draws nothing when every layer is locked", () => {
    const welcome = welcomeDocument();
    const lockTop: Document = {
      ...welcome,
      layers: welcome.layers.map((layer, index) =>
        index === welcome.layers.length - 1
          ? { ...layer, locked: true }
          : layer,
      ),
    };
    assert.equal(topOpenLayer(lockTop)?.id, welcome.layers[0]?.id);
    // Nor onto a hidden one, on which nobody would see it, as on the guides of the sample,
    // unless all that are open are hidden.
    const hidden = (...at: number[]) => ({
      ...welcome,
      layers: welcome.layers.map((layer, index) => ({
        ...layer,
        visible: !at.includes(index),
      })),
    });
    assert.equal(topOpenLayer(hidden(1))?.id, welcome.layers[0]?.id);
    assert.equal(topOpenLayer(hidden(0, 1))?.id, welcome.layers[1]?.id);
    const edit = shapeEdit(lockTop, "rect", box);
    assert.deepEqual(
      edit?.operations.map((operation) =>
        operation.type === "add-object" ? operation.layer : null,
      ),
      [welcome.layers[0]?.id],
    );
    const locked: Document = {
      ...welcome,
      layers: welcome.layers.map((layer) => ({ ...layer, locked: true })),
    };
    assert.equal(shapeEdit(locked, "rect", box), null);
  });

  it("belongs to the rectangle and the ellipse of the toolbar", () => {
    assert.equal(shapeOfTool("rectangle"), "rect");
    assert.equal(shapeOfTool("ellipse"), "ellipse");
    assert.equal(shapeOfTool("hand"), null);
    assert.equal(shapeOfTool(undefined), null);
  });

  it("puts what is cut onto the layer that cuts, and a star where any shape goes", () => {
    const start = startDocument("en");
    const layerOf = (document: Document, type: "coaster" | "star") => {
      const [operation] =
        generatedEdit(document, type, [9, 9])?.operations ?? [];
      return operation?.type === "add-object" ? operation.layer : null;
    };
    const cut = start.layers.find((layer) => layer.process === "cut")?.id;
    const top = topOpenLayer(start)?.id;
    assert.notEqual(cut, top);
    assert.equal(layerOf(start, "coaster"), cut);
    assert.equal(layerOf(start, "star"), top);
    // Locked or hidden, it takes nothing new.
    for (const patch of [{ locked: true }, { visible: false }]) {
      const { document } = applyAll(start, [
        { type: "update-layer", id: cut as string, patch },
      ]);
      assert.equal(layerOf(document, "coaster"), top);
    }
  });
});

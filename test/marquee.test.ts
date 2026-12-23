import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  marqueeRect,
  marqueeSelection,
} from "../src/renderer/tools/marquee.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

describe("the selection rectangle", () => {
  it("spans the corners, whichever way the drag went", () => {
    assert.deepEqual(marqueeRect([10, 20], [4, 2]), {
      x: 4,
      y: 2,
      width: 6,
      height: 18,
    });
  });

  it("selects what it touches on the layers that show, each group whole", () => {
    const document = welcomeDocument();
    // The whole artboard touches every object.
    const all = marqueeSelection(
      document,
      { x: 0, y: 0, width: 300, height: 200 },
      boxOf,
      [],
      false,
    );
    assert.deepEqual(new Set(all), new Set(Object.keys(document.objects)));
    // Nothing out in the space beside the artboard.
    assert.deepEqual(
      marqueeSelection(
        document,
        { x: 400, y: 400, width: 5, height: 5 },
        boxOf,
        ["frame"],
        false,
      ),
      [],
    );
    // With Shift, what it touches comes to what was selected.
    assert.deepEqual(
      marqueeSelection(
        document,
        { x: 400, y: 400, width: 5, height: 5 },
        boxOf,
        ["frame"],
        true,
      ),
      ["frame"],
    );
    // A hidden or locked layer gives nothing; a member brings its group.
    const hidden = applyAll(document, [
      { type: "update-layer", id: "engrave", patch: { visible: false } },
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
    ]).document;
    assert.deepEqual(
      marqueeSelection(
        hidden,
        { x: 0, y: 0, width: 300, height: 200 },
        boxOf,
        [],
        false,
      ),
      [],
    );
    const grouped = applyAll(document, [
      { type: "add-group", group: { id: "g", name: "Pair" } },
      { type: "update-object", id: "frame", patch: { group: "g" } },
      { type: "update-object", id: "star", patch: { group: "g" } },
    ]).document;
    const frameBox = boxOf(grouped.objects.frame as never);
    assert.ok(frameBox);
    const edge = marqueeSelection(
      grouped,
      // On the middle of its top edge, as its corners are round.
      {
        x: frameBox.x + frameBox.width / 2,
        y: frameBox.y,
        width: 1,
        height: 1,
      },
      boxOf,
      [],
      false,
    );
    assert.ok(edge.includes("frame") && edge.includes("star"));
    // Objects without a box, such as a text without its outline, aren't touched.
    assert.deepEqual(
      marqueeSelection(
        document,
        { x: 0, y: 0, width: 300, height: 200 },
        () => null,
        [],
        false,
      ),
      [],
    );
  });

  it("touches a shape by its line, or by its area where it is filled, not by its box", () => {
    const shape = (id: string, more: object) =>
      ({
        id,
        name: id,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        ...more,
      }) as unknown as DrawObject;
    const filled = { fill: "#000000", stroke: null, strokeWidth: 0 };
    const objects = [
      shape("frame", { kind: "rect", width: 100, height: 80, cornerRadius: 0 }),
      shape("slant", { kind: "path", d: "M0 0 L100 80" }),
      // A ring, its hole clear, and a disc of a gradient.
      shape("ring", {
        kind: "path",
        d: "M100 0 H200 V100 H100 Z M120 20 H180 V80 H120 Z",
        style: filled,
      }),
      shape("disc", {
        kind: "ellipse",
        radiusX: 40,
        radiusY: 40,
        transform: [1, 0, 0, 1, 250, 40],
        style: {
          ...filled,
          fill: null,
          gradient: { kind: "linear", angle: 0, stops: [] },
        },
      }),
      shape("word", {
        kind: "text",
        text: "O",
        d: "M10 40 H30 V60 H10 Z",
        style: filled,
      }),
      shape("level", { kind: "path", d: "M60 10 H90 M60 70 V75" }),
    ];
    const base = createDocument({ width: 300, height: 200 });
    const document = {
      ...base,
      layers: [
        { ...base.layers[0], objects: objects.map((object) => object.id) },
      ],
      objects: Object.fromEntries(objects.map((object) => [object.id, object])),
    } as unknown as Document;
    const taken = (x: number, y: number, width: number, height: number) =>
      marqueeSelection(
        document,
        { x, y, width, height },
        boxOf,
        [],
        false,
      ).join(" ");
    // Inside the frame, beside the slanted line: neither; over the line: the line alone.
    assert.equal(taken(40, 5, 10, 10), "");
    assert.equal(taken(45, 30, 10, 10), "slant");
    // A text by its box, as a click takes it.
    assert.equal(taken(14, 44, 2, 2), "word");
    // The band of the ring and its hole, and the disc between its middle and its line.
    assert.equal(taken(105, 5, 5, 5), "ring");
    assert.equal(taken(140, 40, 10, 10), "");
    assert.equal(taken(140, 40, 45, 10), "ring");
    assert.equal(taken(240, 30, 10, 10), "disc");
    assert.equal(taken(211, 1, 4, 4), "");
    // Level and upright lines that it crosses, passes and holds.
    assert.equal(taken(70, 5, 5, 10), "level");
    assert.equal(taken(70, 11, 5, 5), "");
    assert.equal(taken(58, 72, 5, 1), "level");
    assert.equal(taken(-1, -1, 102, 82), "frame slant ring word level");
    // A locked object stays out, as out of a click.
    const locked = applyAll(document, [
      { type: "update-object", id: "slant", patch: { locked: true } },
    ]).document;
    const line = { x: 45, y: 30, width: 10, height: 10 };
    assert.deepEqual(marqueeSelection(locked, line, boxOf, [], false), []);
  });
});

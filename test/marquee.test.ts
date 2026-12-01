import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  marqueeRect,
  marqueeSelection,
} from "../src/renderer/tools/marquee.ts";
import { boxOf } from "../src/shared/document/check.ts";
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
    const corner = marqueeSelection(
      grouped,
      { x: frameBox.x, y: frameBox.y, width: 1, height: 1 },
      boxOf,
      [],
      false,
    );
    assert.ok(corner.includes("frame") && corner.includes("star"));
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
});

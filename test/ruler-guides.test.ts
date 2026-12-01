import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contextMenu } from "../src/renderer/menu.ts";
import {
  draggedGuides,
  guideEdit,
  rulerBoxes,
  rulerGuideAt,
  rulerLines,
} from "../src/renderer/tools/guides.ts";
import { packProject, unpackProject } from "../src/shared/document/file.ts";
import {
  DocumentError,
  guidesProblem,
  MAX_GUIDES,
  type RulerGuide,
} from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const guides: RulerGuide[] = [
  { axis: "x", at: 10 },
  { axis: "y", at: 20 },
];
const withGuides = apply(welcomeDocument(), {
  type: "set-guides",
  guides,
}).document;

describe("the guides of the rulers", () => {
  it("are kept by the document, as a step that undo takes back, and by its file", () => {
    const added = apply(welcomeDocument(), { type: "set-guides", guides });
    assert.deepEqual(added.document.guides, guides);
    assert.deepEqual(added.inverse, { type: "set-guides", guides: [] });
    assert.deepEqual(
      apply(withGuides, { type: "set-guides", guides: [] }).inverse,
      { type: "set-guides", guides },
    );
    assert.throws(
      () =>
        apply(welcomeDocument(), {
          type: "set-guides",
          guides: [{ axis: "z", at: 1 }] as never,
        }),
      DocumentError,
    );
    assert.deepEqual(
      unpackProject(packProject(withGuides, "0.1.0")).guides,
      guides,
    );
    assert.equal(
      unpackProject(packProject(welcomeDocument(), "0.1.0")).guides,
      undefined,
    );
  });

  it("are each an axis and a place, at most 200", () => {
    assert.equal(guidesProblem(guides), null);
    assert.equal(guidesProblem([]), null);
    for (const wrong of [
      null,
      "x",
      Array.from({ length: MAX_GUIDES + 1 }, () => guides[0]),
      [null],
      [{ axis: "x" }],
      [{ axis: "x", at: Number.NaN }],
      [{ axis: "y", at: "1" }],
    ]) {
      assert.match(String(guidesProblem(wrong)), /list|axis/);
    }
  });

  it("are added, moved and taken away by a drag, each as a step", () => {
    assert.deepEqual(draggedGuides(guides, { axis: "x", index: null, at: 5 }), [
      ...guides,
      { axis: "x", at: 5 },
    ]);
    assert.deepEqual(
      draggedGuides(guides, { axis: "x", index: null, at: null }),
      guides,
    );
    assert.deepEqual(draggedGuides(guides, { axis: "y", index: 1, at: 30 }), [
      guides[0],
      { axis: "y", at: 30 },
    ]);
    assert.deepEqual(draggedGuides(guides, { axis: "x", index: 0, at: null }), [
      guides[1],
    ]);
    const label = (drag: Parameters<typeof guideEdit>[1]) =>
      guideEdit(withGuides, drag)?.label;
    assert.equal(label({ axis: "x", index: null, at: 5 }), "Add a guide");
    assert.equal(label({ axis: "y", index: 1, at: 30 }), "Move a guide");
    assert.equal(label({ axis: "x", index: 0, at: null }), "Remove a guide");
    // Dropped where it was, or a new one back on its ruler: no step.
    assert.equal(guideEdit(withGuides, { axis: "x", index: 0, at: 10 }), null);
    assert.equal(
      guideEdit(welcomeDocument(), { axis: "x", index: null, at: null }),
      null,
    );
  });

  it("are found under the pointer, the nearest within reach", () => {
    const near: RulerGuide[] = [...guides, { axis: "x", at: 11 }];
    assert.equal(rulerGuideAt(near, [10.8, 99], 1), 2);
    assert.equal(rulerGuideAt(near, [50, 20.5], 1), 1);
    assert.equal(rulerGuideAt(near, [50, 50], 1), null);
  });

  it("are drawn across the canvas, and snapped to as lines across the artboard", () => {
    const view = { scale: 2, offsetX: 20, offsetY: 40 };
    assert.deepEqual(rulerLines(guides, view, 200, 100), [
      { axis: "x", at: 10, from: -20, to: 30 },
      { axis: "y", at: 20, from: -10, to: 90 },
    ]);
    assert.deepEqual(rulerBoxes(guides, { width: 300, height: 200 }), [
      { x: 10, y: 0, width: 0, height: 200 },
      { x: 0, y: 20, width: 300, height: 0 },
    ]);
  });

  it("are cleared from the menu of the canvas, where there are some", () => {
    const labels = (has: boolean) =>
      contextMenu({
        selected: 0,
        canPaste: false,
        gridShown: true,
        snapping: true,
        guides: has,
      }).map((item) => ("separator" in item ? "—" : item.label));
    assert.ok(labels(true).includes("Clear the Guides"));
    assert.equal(labels(false).includes("Clear the Guides"), false);
  });
});

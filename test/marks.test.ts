import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { constraintMarks } from "../src/renderer/marks.ts";
import { type Draft, parsePath } from "../src/shared/document/path-data.ts";

const PLATE = parsePath("M0 0 L40 0 L40 30 L0 30 Z") as Draft[];

describe("the marks of the constraints on the canvas", () => {
  it("stand at the middle of each kept side, with what its constraints say", () => {
    assert.deepEqual(
      constraintMarks(
        PLATE,
        [
          { kind: "horizontal", from: 0 },
          { kind: "length", from: 0, length: 40.256 },
          { kind: "vertical", from: 1 },
          { kind: "parallel", from: 2, other: 0 },
          { kind: "perpendicular", from: 3, other: 0 },
        ],
        "de",
      ),
      [
        { at: [20, 0], text: "↔ · 40,26 mm" },
        { at: [40, 15], text: "↕" },
        { at: [20, 30], text: "∥ S1" },
        { at: [0, 15], text: "⊥ S1" },
      ],
    );
    assert.deepEqual(
      constraintMarks(PLATE, [
        { kind: "equal", from: 2, other: 0 },
        { kind: "angle", from: 1, other: 0, angle: -60 },
      ]),
      [
        { at: [20, 30], text: "= S1" },
        { at: [40, 15], text: "60° S1" },
      ],
    );
  });

  it("pin a pinned point, and leave out what the path no longer has", () => {
    const open = parsePath("M0 0 L10 0") as Draft[];
    assert.deepEqual(
      constraintMarks(open, [
        { kind: "pin", from: 1, at: [10, 0] },
        { kind: "pin", from: 7, at: [0, 0] },
        { kind: "vertical", from: 1 },
      ]),
      [{ at: [10, 0], text: "", pin: true }],
    );
    assert.deepEqual(constraintMarks(PLATE, []), []);
  });
});

describe("the marks of objects that follow a side", () => {
  it("stand where each selected one keeps its centre, with the side and the share", async () => {
    const { applyAll } = await import("../src/shared/document/operations.ts");
    const { createDocument, DEFAULT_STYLE } = await import(
      "../src/shared/document/model.ts"
    );
    const { followMarks, pickMark } = await import("../src/renderer/marks.ts");
    const base = { style: DEFAULT_STYLE, process: null };
    const document = applyAll(createDocument(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "panel",
          kind: "path",
          name: "Panel",
          transform: [1, 0, 0, 1, 10, 20],
          d: "M0 0 L100 0 L100 60 L0 60 Z",
          ...base,
        } as never,
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: {
          id: "hole",
          kind: "ellipse",
          name: "Hole",
          transform: [1, 0, 0, 1, 0, 0],
          radiusX: 5,
          radiusY: 5,
          follows: { id: "panel", side: 1, at: 0.25 },
          ...base,
        } as never,
      },
    ]).document;
    assert.deepEqual(followMarks(document, ["hole", "panel", "gone"], "de"), [
      { at: [110, 35], text: "S2 · 25 %" },
    ]);
    // While a side is chosen: the place on the side nearest to the pointer.
    assert.deepEqual(pickMark(document, "hole", "panel", [35, 18], "de"), {
      at: [35, 20],
      text: "S1 · 25 %",
    });
    // Over nothing or over the object itself: none; over a circle, its way round.
    assert.equal(pickMark(document, "hole", null, [35, 18]), null);
    assert.equal(pickMark(document, "panel", "panel", [35, 18]), null);
    assert.deepEqual(pickMark(document, "panel", "hole", [0, 0]), {
      at: [5, 0],
      text: "S1 · 0 %",
    });
  });
});

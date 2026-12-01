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

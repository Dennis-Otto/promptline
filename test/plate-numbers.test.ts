import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cutterOf } from "../src/shared/document/device-route.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Id,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  insertPlateEdit,
  oneSideEdit,
} from "../src/shared/document/plate-sides.ts";
import { platesOf, removePlateEdit } from "../src/shared/document/plates.ts";
import { projectSteps } from "../src/shared/document/steps.ts";

/** A drawing of plates of the O1, each with the operations given after them. */
function drawing(plates: number, more: readonly Operation[] = []): Document {
  return applyAll(createDocument(), [
    {
      type: "set-artboard",
      artboard: { width: 330, height: 420, machine: "o1" },
    },
    { type: "set-plates", plates },
    ...more,
  ]).document;
}

/** The step that adds a square of 20 mm onto a plate, counted from 0. */
function on(document: Document, plate: number, id: Id): Operation {
  const [left, top] = plateCornerOf(document, plate);
  return {
    type: "add-object",
    layer: document.layers[0]?.id as Id,
    index: 0,
    object: {
      id,
      kind: "rect",
      name: id,
      transform: [1, 0, 0, 1, left + 10, top + 10],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      width: 20,
      height: 20,
      cornerRadius: 0,
    } as DrawObject,
  };
}

/** The drawing after an edit. */
function after(
  document: Document,
  edit: { operations: readonly Operation[] } | null,
): Document {
  assert.ok(edit);
  return applyAll(document, edit.operations).document;
}

describe("the numbers of the plates", () => {
  it("take the device that cuts a plate and its finished steps along", () => {
    const empty = drawing(3);
    const made = applyAll(empty, [
      on(empty, 2, "print"),
      {
        type: "update-layer",
        id: empty.layers[0]?.id as Id,
        patch: { process: "cut" },
      },
      {
        type: "set-workflow",
        workflow: {
          cutters: ["", "", "c1"],
          states: { "0:o1": "opened", "1:x1": "done", "2:c1": "done" },
        },
      },
    ]).document;
    const steps = (document: Document) =>
      projectSteps(document).map(({ key, state }) => `${key} ${state}`);
    assert.deepEqual(steps(made), ["2:c1 done"]);
    // The empty plate before it goes: it is cut on the C1 still, and done.
    const removed = after(made, removePlateEdit(made, 1));
    assert.deepEqual(steps(removed), ["1:c1 done"]);
    assert.deepEqual(removed.workflow, {
      cutters: ["", "c1"],
      states: { "0:o1": "opened", "1:c1": "done" },
    });
    // A plate comes between: it is cut on the X1 itself.
    const inserted = after(made, insertPlateEdit(made, 1, "Insert"));
    assert.deepEqual(steps(inserted), ["3:c1 done"]);
    assert.equal(cutterOf(inserted, 2), "x1");
    // One undo takes the plate and its cutter back.
    const { inverses } = applyAll(
      made,
      removePlateEdit(made, 1)?.operations as Operation[],
    );
    assert.deepEqual(applyAll(removed, inverses).document, made);
    // A plate without a step of its own that goes leaves nothing behind, and a workflow
    // that names no plate stays as it is.
    const mat = applyAll(drawing(2), [
      { type: "set-workflow", workflow: { mat: "electrostatic" } },
    ]).document;
    const operations = removePlateEdit(mat, 1)?.operations as Operation[];
    assert.deepEqual(
      operations.map((operation) => operation.type),
      ["set-plates"],
    );
  });

  it("take the engravings of the backs of the assembly along, and drop those of a plate that goes", () => {
    const placed = { at: [0, 0, 0] as const, facing: "up" as const, turn: 0 };
    const back = (plate: number) => ({
      ...placed,
      back: { plate, at: [0, 0] as const, flip: "sideways" as const },
    });
    const empty = drawing(4);
    const made = applyAll(empty, [
      on(empty, 0, "a"),
      on(empty, 0, "b"),
      on(empty, 0, "c"),
      on(empty, 0, "d"),
      {
        type: "set-assembly",
        assembly: { parts: { a: back(3), b: back(1), c: back(0), d: placed } },
      } as Operation,
    ]).document;
    const plates = (document: Document) =>
      ["a", "b", "c", "d"].map(
        (id) => document.assembly?.parts[id]?.back?.plate,
      );
    const removed = after(made, removePlateEdit(made, 1));
    assert.equal(platesOf(removed), 3);
    assert.deepEqual(plates(removed), [2, undefined, 0, undefined]);
    // The empty back of a plate goes the same way.
    const sided = applyAll(made, [
      {
        type: "set-plates",
        plates: 4,
        backs: [{ plate: 1, flip: "sideways", align: "jig" }],
      },
    ]).document;
    assert.deepEqual(plates(after(sided, oneSideEdit(sided, 0))), [
      2,
      undefined,
      0,
      undefined,
    ]);
  });
});

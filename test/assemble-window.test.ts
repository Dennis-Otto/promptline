import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assembleHere } from "../src/main/assemble.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { boxEdit } from "../src/shared/document/box.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { assembleParts, withAssembled } from "../src/shared/solid/assemble.ts";
import { solidParts } from "../src/shared/solid/parts.ts";

/** A layer that cuts, with a box of plywood of 4 mm or a plate alone on it. */
function drawing(boxed: boolean, more: readonly Operation[] = []): Document {
  const empty = applyAll(createDocument({ width: 600, height: 400 }), [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    ...more,
  ]).document;
  return applyAll(
    empty,
    boxed
      ? boxEdit(
          empty,
          { width: 90, depth: 70, height: 50, thickness: 4, lid: true },
          { x: 10, y: 10, layer: "layer-1" },
        ).operations
      : [
          {
            type: "add-object",
            layer: "layer-1",
            index: 0,
            object: {
              id: "plate",
              kind: "rect",
              name: "Plate",
              transform: [1, 0, 0, 1, 10, 10],
              style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
              process: null,
              width: 60,
              height: 40,
              cornerRadius: 0,
            },
          },
        ],
  ).document;
}

/** The button pressed on a drawing: what came of it, the jobs that it gave, and the steps. */
async function pressed(
  document: Document,
  during: (history: History) => void = () => {},
) {
  const history = new History(document);
  const jobs: [string, number][] = [];
  const work: Work = {
    run: async (job, input, progress) => {
      jobs.push([job, (input as { thickness: number }).thickness]);
      during(history);
      return inlineWork.run(job, input, progress);
    },
  };
  const drawn: Document[] = [];
  const outcome = await assembleHere(
    history,
    [{ id: "birch", thickness: 5 }],
    work,
    (each) => drawn.push(each),
  );
  return { outcome, history, jobs, drawn };
}

describe("Assemble in 3D of the window", () => {
  it("puts the parts together in the thread of the work, as one step of the user", async () => {
    const document = drawing(true);
    const { outcome, history, jobs, drawn } = await pressed(document);
    assert.equal(outcome, "assembled");
    // As thick as the box says, which the assembly keeps, as the material says none.
    assert.deepEqual(jobs, [["assemble", 4]]);
    const done = assembleParts(document, solidParts(document), 4, {});
    assert.ok(Object.keys(done.parts).length >= 6);
    assert.deepEqual(
      history.document.assembly,
      withAssembled(undefined, done, 4),
    );
    assert.equal(history.document.assembly?.thickness, 4);
    assert.deepEqual(drawn, [history.document]);
    assert.equal(history.steps.at(-1)?.author.kind, "user");
    assert.equal(history.steps.at(-1)?.label, "Assemble the parts in 3D");
    history.undo();
    assert.equal(history.document.assembly, undefined);
  });

  it("takes the thickness of the material, which the assembly then follows", async () => {
    const { outcome, history, jobs } = await pressed(
      drawing(true, [
        { type: "set-material", material: { id: "birch", name: "Birch" } },
      ]),
    );
    assert.equal(outcome, "assembled");
    assert.deepEqual(jobs, [["assemble", 5]]);
    assert.equal(history.document.assembly?.thickness, undefined);
  });

  it("says where nothing joins the parts, and changes nothing", async () => {
    const document = drawing(false);
    const { outcome, history, jobs, drawn } = await pressed(document);
    assert.equal(outcome, "none");
    // Of a thickness that nothing says, that of the 3D view.
    assert.deepEqual(jobs, [["assemble", 3]]);
    assert.equal(history.document, document);
    assert.deepEqual(drawn, []);
  });

  it("leaves a drawing alone that changed while its parts were put together", async () => {
    const { outcome, history, drawn } = await pressed(drawing(true), (each) => {
      each.commit({
        label: "Name",
        author: { kind: "user" },
        operations: [
          { type: "update-layer", id: "layer-1", patch: { name: "Walls" } },
        ],
      });
    });
    assert.equal(outcome, "changed");
    assert.equal(history.document.assembly, undefined);
    assert.equal(history.steps.length, 1);
    assert.deepEqual(drawn, []);
  });
});

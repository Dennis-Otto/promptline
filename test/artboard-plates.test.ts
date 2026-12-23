import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { boardScanOperations } from "../src/main/o1/ipc.ts";
import {
  actionEdit,
  crystalActEdit,
  cupEdit,
  fieldEdit,
  fitEdit,
} from "../src/renderer/inspector.ts";
import { boardEdit, deviceEdit } from "../src/renderer/laser-sheet.ts";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  plateMachineEdit,
  plateObjects,
} from "../src/shared/document/plates.ts";
import {
  pickVariantEdit,
  startVariantsEdit,
} from "../src/shared/document/variants.ts";

const bounds = () => null;

/** A part of a size, at a place in mm. */
const part = (
  id: string,
  [x, y]: readonly [number, number],
  size: readonly [number, number] = [40, 30],
  extra: Partial<DrawObject> = {},
): Operation => ({
  type: "add-object",
  layer: "layer-1",
  index: 0,
  object: {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: DEFAULT_STYLE,
    process: null,
    width: size[0],
    height: size[1],
    cornerRadius: 0,
    ...extra,
  } as DrawObject,
});

/** Four plates of the X1, the fourth in the second row, each with a part 20, 30 mm from its corner. */
function plates(): Document {
  const empty = applyAll(createDocument(), [
    {
      type: "set-artboard",
      artboard: { width: 615, height: 320, machine: "x1" },
    },
    { type: "set-plates", plates: 4 },
  ]).document;
  return applyAll(
    empty,
    [0, 1, 2, 3].map((at) => {
      const [left, top] = plateCornerOf(empty, at);
      return part(`part-${at + 1}`, [left + 20, top + 30]);
    }),
  ).document;
}

const after = (document: Document, edit: Edit | string | null): Document => {
  assert.ok(edit && typeof edit !== "string", `No step: ${edit}`);
  return applyAll(document, edit.operations).document;
};

/** What lies on each plate, and where on it. */
const laid = (document: Document) =>
  [0, 1, 2, 3].map((at) => {
    const [left, top] = plateCornerOf(document, at);
    return plateObjects(document, at).map((id) => {
      const [, , , , x, y] = (document.objects[id] as DrawObject).transform;
      return [
        id,
        Math.round((x - left) * 1000) / 1000,
        Math.round((y - top) * 1000) / 1000,
      ];
    });
  });
const KEPT = [1, 2, 3, 4].map((at) => [[`part-${at}`, 20, 30]]);

describe("the artboard of a drawing on several plates", () => {
  it("keeps each part on its plate, whatever changes its size or its machine", () => {
    const document = plates();
    assert.deepEqual(laid(document), KEPT);
    const steps: Record<string, Edit | string | null> = {
      machine: actionEdit(document, "machine:c1", bounds),
      turned: actionEdit(document, "swap", bounds),
      width: fieldEdit(document, [], "artboardWidth", "700", bounds),
      height: fieldEdit(document, [], "artboardHeight", "500", bounds),
      cup: cupEdit(document, { top: 80, bottom: 80, handle: 0 }, 120),
      crystal: actionEdit(document, "machine:x1-crystal", bounds),
      device: deviceEdit(document, "o1"),
      board: boardEdit(document, "o1-small"),
      scan: {
        label: "Scan",
        operations: boardScanOperations(
          document,
          {
            board: "o1-small",
            zone: [],
            photo: {
              src: "data:image/jpeg;base64,AAAA",
              x: 0,
              y: 0,
              width: 330,
              height: 122,
              taken: "2026-12-05T10:00:00.000Z",
              camera: "board",
              thickness: 0,
            },
          } as unknown as Parameters<typeof boardScanOperations>[1],
          1,
        ),
      },
    };
    for (const [name, edit] of Object.entries(steps)) {
      assert.deepEqual(laid(after(document, edit)), KEPT, name);
    }
    // A crystal of another block, and undo, which puts all back.
    const crystal = after(document, steps.crystal as Edit);
    const block = crystalActEdit(crystal, [], "crystal-block:rectangle-70x100");
    assert.deepEqual(laid(after(crystal, block)), KEPT);
    const { document: made, inverses } = applyAll(
      document,
      (steps.machine as Edit).operations,
    );
    assert.deepEqual(applyAll(made, inverses).document, document);
  });

  it("does the same for the chat", async () => {
    for (const [name, input] of [
      ["set_artboard", { machine: "c1" }],
      ["set_artboard", { width: 400, height: 300 }],
      ["set_cup", { top: 80, length: 120 }],
      ["set_crystal", { width: 50, height: 80, depth: 50 }],
    ] as const) {
      const space: Workspace = {
        history: new History(plates()),
        client: "Test agent",
        changed: () => {},
      };
      const tool = TOOLS.find((each) => each.name === name);
      await tool?.run(space, input as never);
      assert.notEqual(space.history.document.artboard.width, 615, name);
      assert.deepEqual(laid(space.history.document), KEPT, name);
    }
  });

  it("fits to the largest plate, each with what lies on it at its margin", () => {
    const document = applyAll(plates(), [
      {
        type: "update-object",
        id: "part-3",
        patch: { width: 200, height: 90 },
      },
    ]).document;
    const fitted = after(document, fitEdit(document, bounds));
    assert.deepEqual(fitted.artboard, {
      width: 210,
      height: 100,
      machine: "x1",
    });
    assert.deepEqual(
      laid(fitted),
      [1, 2, 3, 4].map((at) => [[`part-${at}`, 5, 5]]),
    );
    assert.equal(fitEdit(fitted, bounds), null);
    // A plate on a machine of its own keeps its size and what lies on it where it is.
    const o1 = after(document, plateMachineEdit(document, 3, "o1-small"));
    const mixed = after(o1, fitEdit(o1, bounds));
    assert.deepEqual(laid(mixed)[3], KEPT[3]);
    assert.deepEqual(laid(mixed)[2], [["part-3", 5, 5]]);
    assert.equal(mixed.artboard.width, 210);
    // No part on a plate of the artboard's: nothing to fit it to.
    const alone = applyAll(
      o1,
      ["part-1", "part-2", "part-3"].map((id) => ({
        type: "remove-object" as const,
        id,
      })),
    ).document;
    assert.equal(fitEdit(alone, bounds), null);
  });

  it("fits a locked outline together with the hole in it", () => {
    const document = applyAll(createDocument(), [
      part("plate", [50, 40], [90, 90], { locked: true }),
      part("hole", [90, 80], [10, 10]),
    ]).document;
    const fitted = after(document, fitEdit(document, bounds));
    const at = (id: string) =>
      (fitted.objects[id] as DrawObject).transform.slice(4);
    assert.deepEqual(
      [at("plate"), at("hole")],
      [
        [5, 5],
        [45, 45],
      ],
    );
    assert.deepEqual(fitted.artboard, { width: 100, height: 100 });
  });

  it("keeps the drafts of variants beside it, so that the one taken lies on it", () => {
    const one = applyAll(createDocument(), [
      {
        type: "set-artboard",
        artboard: { width: 615, height: 320, machine: "x1" },
      },
      part("part", [20, 30]),
    ]).document;
    const started = startVariantsEdit(one, [], 3);
    assert.ok(typeof started !== "string");
    const drafts = applyAll(one, started.operations).document;
    for (const [edit, place] of [
      [actionEdit(drafts, "machine:c1", bounds), [20, 30]],
      [fitEdit(drafts, bounds), [5, 5]],
    ] as const) {
      const smaller = after(drafts, edit as Edit);
      const taken = pickVariantEdit(smaller, "C");
      assert.ok(taken && typeof taken !== "string");
      const picked = applyAll(smaller, taken.operations).document;
      assert.deepEqual(
        Object.values(picked.objects).map(({ transform }) =>
          transform.slice(4),
        ),
        [place],
      );
    }
  });

  it("leaves the formulas of the first plate, which stays where it is", () => {
    const document = applyAll(plates(), [
      { type: "set-artboard", artboard: { width: 100, height: 100 } },
      {
        type: "update-object",
        id: "part-1",
        patch: { formulas: { x: "10 + 10" } },
      },
    ]).document;
    const wider = after(document, plateMachineEdit(document, 1, "o1"));
    assert.deepEqual(wider.objects["part-1"]?.formulas, { x: "10 + 10" });
  });
});

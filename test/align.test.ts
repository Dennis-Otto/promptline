import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { type Alignment, alignEdit } from "../src/shared/document/align.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  plateLeft,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";

/** Three rectangles: a at 10, 10 (20 × 10), b at 50, 30 (10 × 10), c at 100, 5 (30 × 20). */
function three(): Document {
  const rect = (
    id: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ): DrawObject => ({
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: DEFAULT_STYLE,
    process: null,
    width,
    height,
    cornerRadius: 0,
  });
  return applyAll(
    createDocument({ width: 300, height: 200 }),
    [
      rect("a", 10, 10, 20, 10),
      rect("b", 50, 30, 10, 10),
      rect("c", 100, 5, 30, 20),
    ].map((object, index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object,
    })),
  ).document;
}

/** Where the left top corner of each object is after the step. */
function corners(document: Document, how: Alignment, ids = ["a", "b", "c"]) {
  const made = alignEdit(document, ids, how, boxOf);
  const after = made ? applyAll(document, made.operations).document : document;
  return Object.fromEntries(
    ["a", "b", "c"].map((id) => {
      const transform = (after.objects[id] as DrawObject).transform;
      return [id, [transform[4], transform[5]]];
    }),
  );
}

describe("align and distribute", () => {
  it("line objects up on an edge or a middle of the box around them all", () => {
    const document = three();
    const left = alignEdit(document, ["a", "b", "c"], "left", boxOf);
    assert.equal(left?.label, "Align left");
    // a is there already: only b and c move.
    assert.equal(left?.operations.length, 2);
    assert.deepEqual(corners(document, "left"), {
      a: [10, 10],
      b: [10, 30],
      c: [10, 5],
    });
    assert.deepEqual(corners(document, "center").a, [60, 10]);
    assert.deepEqual(corners(document, "right").b, [120, 30]);
    assert.deepEqual(corners(document, "top").b, [50, 5]);
    assert.deepEqual(corners(document, "middle").c, [100, 12.5]);
    assert.deepEqual(corners(document, "bottom").a, [10, 30]);
  });

  it("line one alone up on the artboard", () => {
    const document = three();
    assert.deepEqual(corners(document, "center", ["c"]).c, [135, 5]);
    assert.deepEqual(corners(document, "bottom", ["c"]).c, [100, 180]);
  });

  it("line one alone up on the plate that it lies on, by the plate's own machine", () => {
    const document = applyAll(three(), [
      { type: "set-plates", plates: 2 },
      {
        type: "update-object",
        id: "b",
        patch: { transform: [1, 0, 0, 1, plateLeft(three(), 1) + 90, 30] },
      },
    ]).document;
    const left = plateLeft(document, 1);
    // In the middle of the second plate, 300 × 200 mm as the artboard is.
    assert.deepEqual(corners(document, "center", ["b"]).b, [left + 145, 30]);
    assert.deepEqual(corners(document, "bottom", ["b"]).b, [left + 90, 190]);
    // Made on the C1, whose mat is 304.8 mm wide and high.
    const own = { ...document, plateMachines: ["", "c1"] };
    const there = plateLeft(own, 1);
    assert.deepEqual(corners(own, "right", ["b"]).b, [there + 294.8, 30]);
  });

  it("leave a locked object where it is, and line the others up on it", () => {
    const document = applyAll(three(), [
      { type: "update-object", id: "c", patch: { locked: true } },
    ]).document;
    // c reaches from 100 to 130 and from 5 to 25.
    assert.deepEqual(corners(document, "left"), {
      a: [100, 10],
      b: [100, 30],
      c: [100, 5],
    });
    assert.deepEqual(corners(document, "middle", ["a", "c"]).a, [10, 10]);
    assert.deepEqual(corners(document, "center", ["b", "c"]).b, [110, 30]);
    // Nothing of locked objects alone, and only two are left to distribute.
    assert.equal(alignEdit(document, ["c"], "left", boxOf), null);
    assert.equal(
      alignEdit(document, ["a", "b", "c"], "horizontal", boxOf),
      null,
    );
    assert.deepEqual(
      alignEdit(
        document,
        ["a", "b", "c"],
        "horizontal",
        boxOf,
        5,
      )?.operations.map((operation) => (operation as { id: string }).id),
      ["b"],
    );
  });

  it("space three or more evenly between the outer two", () => {
    const document = three();
    const spread = alignEdit(document, ["a", "b", "c"], "horizontal", boxOf);
    assert.equal(spread?.label, "Distribute horizontally");
    // From 10 to 130 with 60 mm of objects: gaps of 30 mm.
    assert.deepEqual(corners(document, "horizontal"), {
      a: [10, 10],
      b: [60, 30],
      c: [100, 5],
    });
    // By their middles a (15), c (15) and b (35): a and b stay, from 10 to 40 with
    // 40 mm of objects, so that each overlaps the next by 5 mm.
    assert.deepEqual(corners(document, "vertical"), {
      a: [10, 10],
      b: [50, 30],
      c: [100, 15],
    });
    assert.equal(
      alignEdit(document, ["a", "b"], "vertical", boxOf),
      null,
      "two can't be distributed",
    );
  });

  it("space two or more by a gap, the first staying where it is", () => {
    const document = three();
    const spaced = alignEdit(document, ["a", "b"], "horizontal", boxOf, 5);
    assert.equal(spaced?.label, "Space horizontally by 5 mm");
    const after = applyAll(document, spaced?.operations ?? []).document;
    // a reaches from 10 to 30: b starts 5 mm after it.
    assert.equal(after.objects.b?.transform[4], 35);
    // One under another by their middles: a stays (10 to 20), c (20 mm high) comes
    // 2 mm below it, then b.
    const made = alignEdit(document, ["a", "b", "c"], "vertical", boxOf, 2);
    const stacked = applyAll(document, made?.operations ?? []).document;
    assert.deepEqual(
      ["a", "b", "c"].map((id) => stacked.objects[id]?.transform[5]),
      [10, 44, 22],
    );
    assert.equal(alignEdit(document, ["a"], "horizontal", boxOf, 5), null);
  });

  it("move a group as one, and skip what has no box or isn't there", () => {
    const grouped = applyAll(three(), [
      { type: "add-group", group: { id: "g", name: "Pair" } },
      { type: "update-object", id: "a", patch: { group: "g" } },
      { type: "update-object", id: "b", patch: { group: "g" } },
    ]).document;
    // The pair reaches from 10 to 60: it stays, and c comes to its left edge.
    assert.deepEqual(corners(grouped, "left"), {
      a: [10, 10],
      b: [50, 30],
      c: [10, 5],
    });
    const none = () => null;
    assert.equal(alignEdit(grouped, ["a", "c"], "left", none), null);
    assert.equal(alignEdit(grouped, ["gone"], "left", boxOf), null);
    // Lined up already, nothing moves.
    const document = three();
    const once = alignEdit(document, ["a", "b", "c"], "top", boxOf);
    assert.ok(once);
    const aligned = applyAll(document, once.operations).document;
    assert.equal(alignEdit(aligned, ["a", "b", "c"], "top", boxOf), null);
  });

  it("come from the chat, which says what moved", () => {
    const space: Workspace = {
      history: new History(three()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "align_objects");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as { moved: string[]; locked?: string[] };
    assert.deepEqual(call({ ids: ["a", "b", "c"], how: "top" }).moved, [
      "a",
      "b",
    ]);
    assert.equal(space.history.document.objects.b?.transform[5], 5);
    assert.deepEqual(call({ ids: ["a", "b", "c"], how: "top" }).moved, []);
    assert.deepEqual(
      call({ ids: ["a", "b"], how: "horizontal", gap: 0 }).moved,
      ["b"],
    );
    assert.equal(space.history.document.objects.b?.transform[4], 30);
    // A locked one is named, whether another moves or not.
    space.history.commit({
      label: "Lock a",
      author: { kind: "user" },
      operations: [{ type: "update-object", id: "a", patch: { locked: true } }],
    });
    const left = { ids: ["a", "b"], how: "left" };
    assert.deepEqual(
      [call(left), call(left)].map(({ moved, locked }) => [moved, locked]),
      [
        [["b"], ["a"]],
        [[], ["a"]],
      ],
    );
  });

  it("are buttons of the inspector, distributing from three on", () => {
    const document = three();
    const bounds = () => [0, 0, 10, 10] as const;
    assert.equal(inspect(document, [], bounds).align, undefined);
    assert.equal(inspect(document, ["a"], bounds).align?.length, 6);
    assert.equal(inspect(document, ["a", "b"], bounds).align?.length, 6);
    const all = inspect(document, ["a", "b", "c"], bounds, "de");
    assert.deepEqual(all.align?.slice(-2), ["horizontal", "vertical"]);
    const html = inspectorHtml(all, "de");
    assert.match(
      html,
      /<div class="align"><button type="button" data-act="align:left" aria-label="Linksbündig ausrichten" title="Linksbündig ausrichten"><svg class="lucide"/,
    );
    assert.match(html, /data-act="align:vertical"/);
    // From two on, a gap and its two buttons.
    assert.equal(inspect(document, ["a"], bounds).spacing, undefined);
    const two = inspect(
      document,
      ["a", "b"],
      bounds,
      "de",
      "2",
      undefined,
      "7,5",
    );
    assert.match(
      inspectorHtml(two, "de"),
      /<div class="spacing"><label class="field field-mm"><span class="label"[^>]*>Abstand<\/span><input name="spacing" value="7,5"[^>]*><span class="unit">mm<\/span><\/label><button type="button" data-act="space:horizontal" aria-label="Nebeneinander, mit dem Abstand"/,
    );
  });
});

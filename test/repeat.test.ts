import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  DEFAULT_REPEAT,
  inspect,
  inspectorHtml,
  readRepeat,
} from "../src/renderer/inspector.ts";
import { selectedBox } from "../src/shared/document/box.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  MAX_COPIES,
  repeatEdit,
  repeatProblem,
} from "../src/shared/document/repeat.ts";

/** Two rectangles: a at 10, 10 (20 × 10) and b at 50, 30 (10 × 10). */
function two(): Document {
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
    [rect("a", 10, 10, 20, 10), rect("b", 50, 30, 10, 10)].map(
      (object, index) => ({
        type: "add-object" as const,
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ).document;
}

function copiesOf(document: Document, ids: string[]) {
  return ids.map((id) => document.objects[id] as DrawObject);
}

describe("repeat", () => {
  it("refuses numbers that make no copy, or too many", () => {
    const grid = { kind: "grid", columns: 3, rows: 2, gap: 5 } as const;
    assert.equal(repeatProblem(grid, 1), null);
    assert.match(
      String(repeatProblem({ ...grid, columns: 1.5 }, 1)),
      /whole numbers/,
    );
    assert.match(
      String(repeatProblem({ ...grid, columns: 1, rows: 1 }, 1)),
      /at least one copy/,
    );
    assert.match(
      String(repeatProblem({ ...grid, columns: MAX_COPIES }, 2)),
      new RegExp(`at most ${MAX_COPIES}`),
    );
    assert.match(
      String(repeatProblem({ ...grid, gap: Number.NaN }, 1)),
      /radius more than 0/,
    );
    assert.match(
      String(repeatProblem({ kind: "circle", count: 6, radius: 0 }, 1)),
      /radius more than 0/,
    );
    // A negative gap overlaps the copies, which a joint may want.
    assert.equal(repeatProblem({ ...grid, gap: -2 }, 1), null);
  });

  it("copies the selection in a grid, the gap between the copies", () => {
    const document = two();
    const made = repeatEdit(
      document,
      ["a"],
      { kind: "grid", columns: 3, rows: 2, gap: 5 },
      boxOf,
    );
    assert.ok(typeof made !== "string");
    assert.equal(made.label, "Repeat a");
    const after = applyAll(document, made.operations).document;
    const copies = copiesOf(after, made.ids);
    assert.deepEqual(
      copies.map((copy) => [copy.name, copy.transform[4], copy.transform[5]]),
      [
        ["a 2", 35, 10],
        ["a 3", 60, 10],
        ["a 4", 10, 25],
        ["a 5", 35, 25],
        ["a 6", 60, 25],
      ],
    );
    // Several are spaced by the box around them all.
    const both = repeatEdit(
      document,
      ["a", "b"],
      { kind: "grid", columns: 2, rows: 1, gap: 0 },
      boxOf,
    );
    assert.ok(typeof both !== "string");
    assert.equal(both.label, "Repeat 2 objects");
    assert.deepEqual(
      copiesOf(applyAll(document, both.operations).document, both.ids).map(
        (copy) => copy.transform[4],
      ),
      [60, 100],
    );
  });

  it("turns copies around a centre the radius below the middle", () => {
    const document = two();
    const made = repeatEdit(
      document,
      ["b"],
      { kind: "circle", count: 4, radius: 30 },
      boxOf,
    );
    assert.ok(typeof made !== "string");
    const copies = copiesOf(
      applyAll(document, made.operations).document,
      made.ids,
    );
    // The middle of b at 55, 35 turns about 55, 65: a quarter on, to 85, 65.
    assert.deepEqual(copies[0]?.transform, [0, 1, -1, 0, 90, 60]);
    assert.deepEqual(copies[1]?.transform, [-1, 0, 0, -1, 60, 100]);
    assert.equal(copies.length, 3);
  });

  it("copies a group as a group of its own, a box with its numbers", () => {
    const grouped = applyAll(two(), [
      { type: "add-group", group: { id: "g", name: "Pair" } },
      { type: "update-object", id: "a", patch: { group: "g" } },
      { type: "update-object", id: "b", patch: { group: "g" } },
    ]).document;
    const made = repeatEdit(
      grouped,
      ["a", "b"],
      { kind: "grid", columns: 2, rows: 1, gap: 5 },
      boxOf,
    );
    assert.ok(typeof made !== "string");
    const after = applyAll(grouped, made.operations).document;
    const copies = copiesOf(after, made.ids);
    const group = copies[0]?.group as string;
    assert.notEqual(group, "g");
    assert.equal(copies[1]?.group, group);
    assert.equal(after.groups?.[group]?.name, "Pair 2");
    // A box stays a box, with its numbers.
    const space: Workspace = {
      history: new History(two()),
      client: "Test agent",
      changed: () => {},
    };
    const call = (name: string, args: Record<string, unknown>) =>
      TOOLS.find((each) => each.name === name)?.run(space, args as never);
    const box = call("add_finger_box", {
      width: 50,
      depth: 40,
      height: 30,
      thickness: 3,
      x: 0,
      y: 60,
    }) as { group: string; panels: string[] };
    const repeated = call("repeat_objects", {
      ids: box.panels,
      rows: 2,
      gap: 10,
    }) as { copies: string[] };
    const document = space.history.document;
    const copied = document.objects[repeated.copies[0] as string]?.group;
    assert.equal(selectedBox(document, repeated.copies), copied);
    assert.deepEqual(
      document.groups?.[copied as string]?.box,
      document.groups?.[box.group]?.box,
    );
  });

  it("keeps the formulas of a size, not those of a place", () => {
    const document = applyAll(two(), [
      {
        type: "set-parameter",
        name: "W",
        parameter: { name: "W", expression: "20" },
      },
      {
        type: "update-object",
        id: "a",
        patch: { formulas: { x: "10", width: "W" } },
      },
    ]).document;
    const made = repeatEdit(
      document,
      ["a"],
      { kind: "grid", columns: 2, rows: 1, gap: 5 },
      boxOf,
    );
    assert.ok(typeof made !== "string");
    const copy = applyAll(document, made.operations).document.objects[
      made.ids[0] as string
    ];
    assert.deepEqual(copy?.formulas, { width: "W" });
    const plain = repeatEdit(
      document,
      ["b"],
      { kind: "grid", columns: 2, rows: 1, gap: 5 },
      boxOf,
    );
    assert.ok(typeof plain !== "string");
    const plainCopy = (plain.operations[0] as { object: DrawObject }).object;
    assert.equal("formulas" in plainCopy, false);
    assert.equal("group" in plainCopy, false);
  });

  it("says why it makes nothing", () => {
    const document = two();
    const grid = { kind: "grid", columns: 2, rows: 1, gap: 5 } as const;
    assert.match(
      String(repeatEdit(document, [], grid, boxOf)),
      /Select the objects/,
    );
    assert.match(
      String(repeatEdit(document, ["a"], grid, () => null)),
      /Select the objects/,
    );
    assert.match(
      String(repeatEdit(document, ["a"], { ...grid, columns: 0 }, boxOf)),
      /whole numbers/,
    );
  });

  it("reads its fields in the inspector, and comes from the chat", () => {
    assert.deepEqual(readRepeat(DEFAULT_REPEAT, "grid"), {
      kind: "grid",
      columns: 3,
      rows: 1,
      gap: 5,
    });
    assert.deepEqual(
      readRepeat({ ...DEFAULT_REPEAT, radius: "25,5" }, "circle"),
      {
        kind: "circle",
        count: 6,
        radius: 25.5,
      },
    );
    assert.match(
      String(readRepeat({ ...DEFAULT_REPEAT, count: "x" }, "circle", "de")),
      /ganze Zahlen ab 1/,
    );
    const document = two();
    const bounds = () => [0, 0, 10, 10] as const;
    assert.equal(inspect(document, [], bounds).repeat, undefined);
    const inspection = inspect(document, ["a"], bounds, "de", "2", {
      ...DEFAULT_REPEAT,
      count: "8",
    });
    assert.equal(inspection.repeat?.count, "8");
    const html = inspectorHtml(inspection, "de");
    assert.match(html, /<span class="title">Wiederholen<\/span>/);
    assert.match(html, /name="repeat-columns" value="3"/);
    assert.match(
      html,
      /data-act="repeat:grid" title="Die Auswahl in Zeilen und Spalten wiederholen">Als Gitter</,
    );
    assert.match(
      html,
      /data-act="repeat:circle" title="Die Auswahl im Kreis um einen Mittelpunkt wiederholen">Im Kreis</,
    );
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "repeat_objects");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as { copies: string[] };
    assert.equal(call({ ids: ["a"], columns: 2 }).copies.length, 1);
    assert.equal(call({ ids: ["b"], count: 3 }).copies.length, 2);
    assert.throws(() => call({ ids: ["a"] }), /at least one copy/);
  });
});

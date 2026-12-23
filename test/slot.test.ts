import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { addMenuHtml } from "../src/renderer/add-menu.ts";
import { fieldEdit, inspect } from "../src/renderer/inspector.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { generatedEdit } from "../src/renderer/tools/shapes.ts";
import {
  generatorPath,
  generatorProblem,
  PART_DEFAULTS,
  scaledGenerator,
} from "../src/shared/document/generator.ts";
import { History } from "../src/shared/document/history.ts";
import type { Path } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { type Draft, parsePath } from "../src/shared/document/path-data.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const bounds = () => [0, 0, 1, 1] as const;

describe("a slot with round ends", () => {
  it("is two half circles joined by straight sides, as true arcs, centred along x", () => {
    assert.equal(
      generatorPath(PART_DEFAULTS.slot),
      "M-7 -3 L7 -3 A3 3 0 0 1 7 3 L-7 3 A3 3 0 0 1 -7 -3 Z",
    );
    const parts = parsePath(generatorPath(PART_DEFAULTS.slot)) as Draft[];
    // The arcs are curves, through the ends of the slot.
    const xs = parts[0]?.anchors.flatMap((anchor) => [
      anchor.at[0],
      ...(anchor.in ? [anchor.in[0]] : []),
    ]);
    assert.ok(Math.max(...(xs ?? [])) > 9);
    // As wide as long, it is a circle.
    assert.equal(
      generatorPath({ type: "slot", slotLength: 8, slotWidth: 8 }),
      "M0 -4 L0 -4 A4 4 0 0 1 0 4 L0 4 A4 4 0 0 1 0 -4 Z",
    );
  });

  it("is no slot wider than long, nor without a size", () => {
    assert.equal(generatorProblem(PART_DEFAULTS.slot), null);
    assert.equal(
      generatorProblem({ type: "slot", slotLength: 5, slotWidth: 6 }),
      "its width is at most its length",
    );
    assert.equal(
      generatorProblem({ type: "slot", slotLength: 0, slotWidth: 6 }),
      "its lengths are more than 0 mm",
    );
    assert.deepEqual(scaledGenerator(PART_DEFAULTS.slot, 1.5), {
      type: "slot",
      slotLength: 30,
      slotWidth: 9,
    });
  });

  it("comes from the + menu, cut, and the inspector changes its numbers", () => {
    assert.match(
      addMenuHtml("de"),
      /data-add="slot"><strong>Langloch<\/strong>/,
    );
    const welcome = welcomeDocument();
    const edit = generatedEdit(welcome, "slot", [40, 30]);
    assert.equal(edit?.label, "Draw a slot");
    assert.equal(stepLabel("Draw a slot", "de"), "Langloch zeichnen");
    const document = applyAll(welcome, edit?.operations ?? []).document;
    const slot = document.objects["path-1"] as Path;
    assert.equal(slot.process, "cut");
    const inspection = inspect(document, ["path-1"], bounds, "de");
    assert.equal(inspection.detail, "Langloch");
    assert.deepEqual(
      inspection.fields.slice(0, 2).map((field) => [field.key, field.value]),
      [
        ["slotLength", "20"],
        ["slotWidth", "6"],
      ],
    );
    const wider = fieldEdit(document, ["path-1"], "slotWidth", "10", bounds);
    assert.ok(wider && typeof wider !== "string");
    const after = applyAll(document, wider.operations).document.objects[
      "path-1"
    ] as Path;
    assert.match(after.d, /^M-5 -5 L5 -5 A5 5/);
  });

  it("comes from the chat, and changes there", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "add_part");
    assert.ok(tool);
    const call = (args: object) =>
      tool.run(space, args as never) as { id: string };
    const { id } = call({ type: "slot", numbers: { slotLength: 40 } });
    assert.deepEqual((space.history.document.objects[id] as Path).generator, {
      type: "slot",
      slotLength: 40,
      slotWidth: 6,
    });
    assert.equal(stepLabel("Add a slot", "de"), "Langloch hinzufügen");
    assert.throws(
      () => call({ type: "slot", id, numbers: { slotWidth: 50 } }),
      /its width is at most its length/,
    );
    assert.deepEqual((space.history.document.objects[id] as Path).generator, {
      type: "slot",
      slotLength: 40,
      slotWidth: 6,
    });
  });
});

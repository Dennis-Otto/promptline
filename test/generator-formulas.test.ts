import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  fieldEdit,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import { generatedEdit } from "../src/renderer/tools/shapes.ts";
import {
  generatorPath,
  generatorWith,
  PART_DEFAULTS,
} from "../src/shared/document/generator.ts";
import { History } from "../src/shared/document/history.ts";
import type {
  Document,
  DrawObject,
  Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  formulaEdit,
  formulaPatch,
  parameterEdit,
} from "../src/shared/document/parametric.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const bounds = () => [0, 0, 1, 1] as const;
const step = (
  document: Document,
  edit: ReturnType<typeof parameterEdit> | ReturnType<typeof formulaEdit>,
) => {
  assert.ok(edit && typeof edit !== "string", String(edit));
  return applyAll(document, edit.operations).document;
};

/** The welcome document with a shape of the + menu, and a parameter. */
function withShape(type: "polygon" | "slot"): Document {
  const welcome = welcomeDocument();
  const added = applyAll(
    welcome,
    generatedEdit(welcome, type, [50, 50])?.operations ?? [],
  ).document;
  return step(added, parameterEdit(added, "travel", "14"));
}

describe("formulas on the numbers of a shape or a part", () => {
  it("set a number, a count rounded, and refuse one that makes no shape", () => {
    assert.deepEqual(generatorWith(PART_DEFAULTS.gear, "teeth", 23.6), {
      ...PART_DEFAULTS.gear,
      teeth: 24,
    });
    assert.deepEqual(
      generatorWith(PART_DEFAULTS.slot, "slotLength", 12.345678),
      { type: "slot", slotLength: 12.3457, slotWidth: 6 },
    );
    assert.equal(generatorWith(PART_DEFAULTS.slot, "teeth", 3), null);
    assert.equal(generatorWith(PART_DEFAULTS.slot, "slotLength", 2), null);
  });

  it("draw the outline again, and leave alone what has no such number", () => {
    const document = withShape("slot");
    const slot = document.objects["path-1"] as DrawObject;
    assert.deepEqual(formulaPatch(slot, "slotLength", 30), {
      generator: { type: "slot", slotLength: 30, slotWidth: 6 },
      d: generatorPath({ type: "slot", slotLength: 30, slotWidth: 6 }),
    });
    assert.equal(formulaPatch(slot, "slotLength", 20), null);
    assert.equal(formulaPatch(slot, "sides", 6), null);
    const frame = document.objects.frame as DrawObject;
    assert.equal(formulaPatch(frame, "slotLength", 30), null);
    const plain = { ...slot, generator: undefined } as unknown as DrawObject;
    assert.equal(formulaPatch(plain, "slotLength", 30), null);
  });

  it("follow a parameter, in the same step", () => {
    const document = withShape("slot");
    const set = step(
      document,
      formulaEdit(document, ["path-1"], "slotLength", "travel + 6"),
    );
    const slot = () => set.objects["path-1"] as Path;
    assert.equal((slot().generator as { slotLength: number }).slotLength, 20);
    assert.deepEqual(slot().formulas, { slotLength: "travel + 6" });
    const longer = step(set, parameterEdit(set, "travel", "24"));
    const after = longer.objects["path-1"] as Path;
    assert.equal((after.generator as { slotLength: number }).slotLength, 30);
    assert.match(after.d, /^M-12 -3 L12 -3/);
    // A value that makes no slot: refused, the formula not kept.
    assert.equal(
      formulaEdit(document, ["path-1"], "slotWidth", "travel * 2"),
      "The shape takes no slotWidth of 28.",
    );
    assert.equal(
      formulaEdit(document, ["frame"], "sides", "travel"),
      "The shape takes no sides of 14.",
    );
  });

  it("come from the field of the inspector, which says it takes one", () => {
    const document = withShape("polygon");
    const inspection = inspect(document, ["polygon-1"], bounds);
    assert.match(
      inspectorHtml(inspection),
      /name="sides"[^>]*data-formula="field"/,
    );
    const made = fieldEdit(
      document,
      ["polygon-1"],
      "sides",
      "=travel / 2",
      bounds,
    );
    const after = step(document, made as never).objects["polygon-1"] as Path;
    assert.deepEqual(after.generator, {
      type: "polygon",
      sides: 7,
      radius: 20,
    });
    assert.equal(
      inspect(step(document, made as never), ["polygon-1"], bounds).fields.find(
        (field) => field.key === "sides",
      )?.formula,
      "travel / 2",
    );
  });

  it("come from the chat", () => {
    const space: Workspace = {
      history: new History(withShape("slot")),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "update_object");
    assert.ok(tool);
    tool.run(space, {
      id: "path-1",
      formulas: { slotLength: "travel + 6", slotWidth: "4" },
    } as never);
    assert.deepEqual(
      (space.history.document.objects["path-1"] as Path).generator,
      { type: "slot", slotLength: 20, slotWidth: 4 },
    );
  });
});

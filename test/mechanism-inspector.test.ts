import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect } from "../src/renderer/inspector.ts";
import {
  MECHANISM_DEFAULTS,
  mechanismEdit,
} from "../src/shared/document/mechanism.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";

const bounds = () => [0, 0, 10, 10] as const;

describe("a hinge or a lock in the inspector", () => {
  it("says its kind and where it is, and changes its numbers in its sheet", () => {
    const empty = createDocument();
    const edit = mechanismEdit(empty, MECHANISM_DEFAULTS.latch, {
      x: 10,
      y: 20,
      layer: "layer-1",
    });
    const document = applyAll(empty, edit.operations).document;
    const all = Object.values(document.objects)
      .filter((object) => object.group === edit.group)
      .map((object) => object.id);
    const inspection = inspect(document, all, bounds, "de");
    assert.equal(inspection.title, "Latch 1");
    assert.equal(inspection.detail, "Schieberiegel");
    assert.deepEqual(
      inspection.fields.map((each) => each.key),
      ["x", "y"],
    );
    assert.deepEqual(
      inspection.actions?.map((each) => each.act),
      ["mechanism:edit", "nest", "nest:turn"],
    );
    // One part of it alone is a part, not the kit.
    assert.notEqual(
      inspect(document, all.slice(0, 1), bounds).title,
      "Latch 1",
    );
  });
});

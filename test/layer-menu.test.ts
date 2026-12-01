import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  duplicateLayerEdit,
  layerObjects,
  mergeDownEdit,
} from "../src/renderer/layers.ts";
import { layerMenu } from "../src/renderer/menu.ts";
import { groupEdit } from "../src/renderer/tools/groups.ts";
import { processOf } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";

// The welcome: the layer "cut" with the frame below, "engrave" with the star, the
// circle and the text on top.
const welcome = welcomeDocument();
const text = textOf("en");

describe("the menu of a layer", () => {
  it("selects the objects of a layer that a click could", () => {
    assert.deepEqual(layerObjects(welcome, "engrave"), [
      "star",
      "circle",
      "title",
    ]);
    const locked = applyAll(welcome, [
      { type: "update-object", id: "star", patch: { locked: true } },
    ]).document;
    assert.deepEqual(layerObjects(locked, "engrave"), ["circle", "title"]);
    const hidden = applyAll(welcome, [
      { type: "update-layer", id: "engrave", patch: { visible: false } },
    ]).document;
    assert.deepEqual(layerObjects(hidden, "engrave"), []);
    assert.deepEqual(layerObjects(welcome, "gone"), []);
  });

  it("duplicates a layer right above it, with copies of its objects and groups", () => {
    const grouping = groupEdit(welcome, ["star", "circle"], "Shapes");
    assert.ok(grouping && typeof grouping !== "string");
    const grouped = applyAll(welcome, grouping.operations).document;
    const made = duplicateLayerEdit(grouped, "engrave", text);
    assert.ok(made);
    assert.equal(made.edit.label, "Duplicate Engrave");
    const after = applyAll(grouped, made.edit.operations).document;
    const copy = after.layers.find((layer) => layer.id === made.layer);
    assert.ok(copy);
    assert.equal(after.layers.indexOf(copy), after.layers.length - 1);
    assert.equal(copy.name, "Engrave copy");
    assert.equal(copy.objects.length, 3);
    // The copies of the star and the circle make a group of their own.
    const groups = new Set(
      copy.objects.map((id) => after.objects[id]?.group).filter(Boolean),
    );
    assert.equal(groups.size, 1);
    assert.equal(groups.has(after.objects.star?.group), false);
    assert.equal(duplicateLayerEdit(welcome, "gone", text), null);
    // An empty layer copies as an empty layer.
    const empty = applyAll(welcome, [
      { type: "remove-object", id: "frame" },
    ]).document;
    const emptyCopy = duplicateLayerEdit(
      empty,
      welcome.layers[0]?.id as string,
      text,
    );
    assert.equal(emptyCopy?.edit.operations.length, 1);
  });

  it("merges a layer down, its objects keeping the process of their layer", () => {
    const [bottom, top] = welcome.layers;
    assert.ok(bottom && top);
    const edit = mergeDownEdit(welcome, top.id);
    assert.ok(edit);
    assert.equal(edit.label, `Merge ${top.name} into ${bottom.name}`);
    const merged = applyAll(welcome, edit.operations).document;
    assert.equal(merged.layers.length, 1);
    assert.deepEqual(merged.layers[0]?.objects, [
      ...bottom.objects,
      ...top.objects,
    ]);
    for (const id of top.objects) {
      assert.equal(processOf(merged, id), top.process);
    }
    // An object with a process of its own keeps it as it is.
    const own = applyAll(welcome, [
      { type: "update-object", id: "star", patch: { process: "score" } },
      { type: "update-layer", id: bottom.id, patch: { process: top.process } },
    ]).document;
    const keeps = mergeDownEdit(own, top.id);
    assert.ok(
      !keeps?.operations.some(
        (operation) => operation.type === "update-object",
      ),
    );
    assert.equal(mergeDownEdit(welcome, bottom.id), null);
    assert.equal(mergeDownEdit(welcome, "gone"), null);
  });

  it("offers merging only where a layer lies below", () => {
    const items = layerMenu(false, "de");
    assert.deepEqual(
      items.map((item) => ("separator" in item ? "—" : item.label)),
      [
        "Ihre Objekte auswählen",
        "Ebene duplizieren",
        "Mit der Ebene darunter zusammenführen",
      ],
    );
    assert.equal((items[2] as { enabled: boolean }).enabled, false);
    assert.equal((layerMenu(true)[2] as { enabled: boolean }).enabled, true);
  });
});

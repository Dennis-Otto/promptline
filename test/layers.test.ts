import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Trash2 } from "lucide";
import {
  addLayerEdit,
  iconSvg,
  layerPatchEdit,
  layerRows,
  moveLayerEdit,
  removeLayerEdit,
  wholeGroups,
} from "../src/renderer/layers.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";

const en = textOf("en");
const de = textOf("de");

describe("the panel of the layers", () => {
  it("marks a group once every object of it is selected", () => {
    const loose = welcomeDocument();
    const [first, second, third, ...rest] = Object.values(loose.objects);
    assert.ok(first && second && third);
    const document = {
      ...loose,
      objects: Object.fromEntries(
        [
          { ...first, group: "group-1" },
          { ...second, group: "group-1" },
          { ...third, group: "group-2" },
          ...rest,
        ].map((object) => [object.id, object]),
      ),
    };
    const whole = (...ids: string[]) => [
      ...wholeGroups(document, new Set(ids)),
    ];
    assert.deepEqual(whole(), []);
    assert.deepEqual(whole(first.id), []);
    assert.deepEqual(whole(second.id), []);
    assert.deepEqual(whole(first.id, second.id), ["group-1"]);
    assert.deepEqual(whole(...Object.keys(document.objects)), [
      "group-1",
      "group-2",
    ]);
  });

  it("draws an icon of Lucide as inline SVG", () => {
    const svg = iconSvg(Trash2);
    assert.match(svg, /^<svg class="lucide"/);
    assert.match(svg, /<path d="M3 6h18"\/>/);
    assert.match(svg, /aria-hidden="true">/);
  });

  it("shows the eye, the lock and the delete button of each layer as they are", () => {
    let document = welcomeDocument();
    document = applyAll(document, [
      { type: "update-layer", id: "engrave", patch: { locked: true } },
    ]).document;
    const rows = layerRows(document, en);
    assert.match(rows, /aria-label="Unlock Engrave"/);
    assert.match(rows, /aria-label="Lock Cut"/);
    assert.match(rows, /aria-label="Hide Cut"/);
    assert.match(rows, /class="layer locked" data-layer="engrave"/);
    assert.match(rows, /aria-label="Delete Engrave with its objects"/);
    // The last layer of a document can't be deleted.
    assert.match(layerRows(createDocument(), de), /data-act="remove" disabled/);
    assert.match(layerRows(createDocument(), de), /Layer 1 ausblenden/);
  });

  it("shows the kerf and the values of the laser with the decimal sign of the language", () => {
    const document = applyAll(welcomeDocument(), [
      {
        type: "update-layer",
        id: "layer-1",
        patch: { kerf: 0.15, laser: { power: 60, speed: 12.5, passes: 1 } },
      },
    ]).document;
    const shown = (text: typeof en) =>
      ["kerf", "laser-power", "laser-speed"].map(
        (name) =>
          new RegExp(`name="${name}" value="([^"]+)"`).exec(
            layerRows(document, text),
          )?.[1],
      );
    assert.deepEqual(shown(en), ["0.15", "60", "12.5"]);
    assert.deepEqual(shown(de), ["0,15", "60", "12,5"]);
  });

  it("changes a layer in one step, with a label, and nothing where it stays", () => {
    const document = welcomeDocument();
    const cases = [
      [{ visible: false }, "Hide Cut"],
      [{ visible: true, locked: true }, "Lock Cut"],
      [{ locked: false, name: "Outline" }, "Rename Cut"],
      [{ process: "score" }, "Set the process of Cut to score"],
    ] as const;
    for (const [patch, label] of cases) {
      const edit = layerPatchEdit(document, "layer-1", patch);
      assert.deepEqual(edit, {
        label,
        operations: [{ type: "update-layer", id: "layer-1", patch }],
      });
    }
    const hidden = applyAll(document, [
      { type: "update-layer", id: "layer-1", patch: { visible: false } },
    ]).document;
    assert.equal(
      layerPatchEdit(hidden, "layer-1", { visible: true })?.label,
      "Show Cut",
    );
    const locked = applyAll(document, [
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
    ]).document;
    assert.equal(
      layerPatchEdit(locked, "layer-1", { locked: false })?.label,
      "Unlock Cut",
    );
    assert.equal(layerPatchEdit(document, "layer-1", { visible: true }), null);
    assert.equal(layerPatchEdit(document, "nowhere", { visible: false }), null);
  });

  it("moves a layer to a place counted from the top, as the panel shows it", () => {
    const document = welcomeDocument();
    // Cut is the bottom layer, the second from the top.
    assert.deepEqual(moveLayerEdit(document, "layer-1", 0), {
      label: "Move Cut",
      operations: [{ type: "move-layer", id: "layer-1", index: 1 }],
    });
    const moved = applyAll(
      document,
      moveLayerEdit(document, "layer-1", 0)?.operations ?? [],
    ).document;
    assert.deepEqual(
      moved.layers.map((layer) => layer.id),
      ["engrave", "layer-1"],
    );
    // Beyond the ends it goes to the end; where it is it stays.
    assert.deepEqual(moveLayerEdit(document, "engrave", 9)?.operations, [
      { type: "move-layer", id: "engrave", index: 0 },
    ]);
    assert.equal(moveLayerEdit(document, "layer-1", 1), null);
    assert.equal(moveLayerEdit(document, "engrave", -3), null);
    assert.equal(moveLayerEdit(document, "nowhere", 0), null);
  });

  it("adds an empty layer on top, with a name no other layer has", () => {
    const document = createDocument();
    const edit = addLayerEdit(document, en);
    assert.equal(edit.label, "Add Layer 2");
    assert.deepEqual(edit.operations, [
      {
        type: "add-layer",
        layer: {
          id: "layer-2",
          name: "Layer 2",
          visible: true,
          locked: false,
          process: "none",
          objects: [],
        },
        index: 1,
      },
    ]);
    // "Layer 1" and "Layer 2" are taken, the first by the layer itself.
    const two = applyAll(document, [
      { type: "update-layer", id: "layer-1", patch: { name: "Layer 2" } },
    ]).document;
    assert.equal(addLayerEdit(two, en).label, "Add Layer 3");
    const added = applyAll(document, edit.operations).document;
    assert.equal(added.layers.at(-1)?.id, "layer-2");
    assert.equal(addLayerEdit(added, de).label, "Add Ebene 3");
  });

  it("deletes a layer with its objects, which undo brings back; the last one stays", () => {
    const document = welcomeDocument();
    const edit = removeLayerEdit(document, "engrave");
    assert.ok(edit);
    assert.equal(edit.label, "Delete Engrave");
    assert.deepEqual(edit.operations.at(-1), {
      type: "remove-layer",
      id: "engrave",
    });
    const { document: removed, inverses } = applyAll(document, edit.operations);
    assert.deepEqual(
      removed.layers.map((layer) => layer.id),
      ["layer-1"],
    );
    for (const id of document.layers[1]?.objects ?? []) {
      assert.equal(removed.objects[id], undefined);
    }
    assert.deepEqual(applyAll(removed, inverses).document, document);
    assert.equal(removeLayerEdit(removed, "layer-1"), null);
    assert.equal(removeLayerEdit(document, "nowhere"), null);
  });
});

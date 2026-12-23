import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { layerRows } from "../src/renderer/layers.ts";
import { commandForKey, contextMenu } from "../src/renderer/menu.ts";
import {
  dropEdit,
  freeName,
  groupEdit,
  membersOf,
  namedUnits,
  nameTaken,
  renameEdit,
  selectOnCanvas,
  tabbedUnits,
  ungroupEdit,
  withGroups,
} from "../src/renderer/tools/groups.ts";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import {
  documentFrom,
  packProject,
  unpackProject,
} from "../src/shared/document/file.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  newId,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { documentSvg } from "../src/shared/document/svg.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";
import { cpuClock } from "./cpu-time.ts";

const welcome = welcomeDocument();
const after = (edit: Edit | string | null, document: Document = welcome) => {
  assert.ok(edit && typeof edit !== "string", `No step: ${edit}`);
  return applyAll(document, edit.operations).document;
};
/** The welcome with its star and circle in a group, and the frame apart. */
const grouped = after(groupEdit(welcome, ["circle", "star"], "Shapes"));

describe("groups in the document", () => {
  it("are added, renamed and removed by operations that undo themselves", () => {
    const added = apply(welcome, {
      type: "add-group",
      group: { id: "group-1", name: "Set" },
    });
    assert.deepEqual(added.document.groups, {
      "group-1": { id: "group-1", name: "Set" },
    });
    assert.deepEqual(added.inverse, { type: "remove-group", id: "group-1" });
    const renamed = apply(added.document, {
      type: "update-group",
      id: "group-1",
      patch: { name: "Parts" },
    });
    assert.equal(renamed.document.groups?.["group-1"]?.name, "Parts");
    assert.deepEqual(renamed.inverse, {
      type: "update-group",
      id: "group-1",
      patch: { name: "Set" },
    });
    const removed = apply(added.document, {
      type: "remove-group",
      id: "group-1",
    });
    assert.deepEqual(removed.document.groups, {});
    assert.deepEqual(removed.inverse, {
      type: "add-group",
      group: { id: "group-1", name: "Set" },
    });
    assert.equal(newId(added.document, "group"), "group-2");
  });

  it("go into a document of an older Promptline, which knows none", () => {
    const { groups: _groups, ...older } = welcome;
    const { document, inverse } = apply(older, {
      type: "add-group",
      group: { id: "group-1", name: "Set" },
    });
    assert.deepEqual(document.groups, {
      "group-1": { id: "group-1", name: "Set" },
    });
    assert.deepEqual(inverse, { type: "remove-group", id: "group-1" });
  });

  it("refuse a group without a name, twice, gone, or still holding objects", () => {
    const refusals = [
      () => apply(welcome, { type: "add-group", group: { id: "", name: "x" } }),
      () =>
        apply(welcome, { type: "add-group", group: { id: "g", name: " " } }),
      () =>
        apply(welcome, {
          type: "add-group",
          group: { id: "frame", name: "x" },
        }),
      () =>
        apply(grouped, {
          type: "add-group",
          group: { id: "group-1", name: "x" },
        }),
      () => apply(welcome, { type: "remove-group", id: "nope" }),
      () => apply(grouped, { type: "remove-group", id: "group-1" }),
      () =>
        apply(grouped, {
          type: "update-group",
          id: "group-1",
          patch: { name: "" },
        }),
      () =>
        apply(welcome, {
          type: "update-object",
          id: "frame",
          patch: { group: "nope" },
        }),
      () =>
        apply(welcome, {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            ...(welcome.objects.frame as DrawObject),
            id: "x",
            group: "nope",
          },
        }),
    ];
    for (const refusal of refusals) {
      assert.throws(refusal, DocumentError);
    }
  });

  it("go into the project file and come back, and an old file has none", () => {
    const back = unpackProject(packProject(grouped, "0.1.0"));
    assert.deepEqual(back, grouped);
    assert.throws(
      () => documentFrom({ ...welcome, groups: "x" }),
      /groups are no object/,
    );
    const { groups: _none, ...old } = welcome;
    assert.deepEqual(documentFrom(old).groups, undefined);
  });

  it("go into the export as groups of SVG around their objects", () => {
    const { svg } = documentSvg(grouped);
    assert.match(
      svg,
      /<g id="group-1" data-name="Shapes">\n {6}<path id="star"[^\n]*\n {6}<ellipse id="circle"[^\n]*\n {4}<\/g>\n {4}<path id="title"/,
    );
  });
});

describe("grouping", () => {
  it("keeps each object on its layer, and brings them together there below the top one", () => {
    const edit = groupEdit(welcome, ["title", "frame", "star"], "Sign");
    assert.equal(edit?.label, "Group 3 objects");
    const sign = after(edit);
    // The frame keeps its layer, and with it its process; the star goes right below
    // the title, the top one of the group on its layer, past the circle.
    assert.deepEqual(sign.layers[0]?.objects, ["frame"]);
    assert.deepEqual(sign.layers[1]?.objects, ["circle", "star", "title"]);
    assert.deepEqual(membersOf(sign, "group-1"), ["frame", "star", "title"]);
    assert.equal(sign.groups?.["group-1"]?.name, "Sign");
    // Undo brings back each place.
    const undone = applyAll(
      sign,
      applyAll(welcome, edit?.operations ?? []).inverses,
    ).document;
    assert.deepEqual(undone.layers, welcome.layers);
    // Objects that lie together already stay where they are.
    const pair = groupEdit(welcome, ["circle", "frame"], "Pair");
    assert.deepEqual(after(pair).layers, welcome.layers);
    assert.equal(
      pair?.operations.some((operation) => operation.type === "move-object"),
      false,
    );
  });

  it("does nothing for one object, or a group that is whole already", () => {
    assert.equal(groupEdit(welcome, ["star"], "x"), null);
    assert.equal(groupEdit(grouped, ["star", "circle"], "x"), null);
  });

  it("takes objects out of their old group, which goes when it is empty", () => {
    const regrouped = after(
      groupEdit(grouped, ["star", "circle", "frame"], "All"),
      grouped,
    );
    assert.deepEqual(Object.keys(regrouped.groups ?? {}), ["group-2"]);
    const partly = after(
      groupEdit(grouped, ["circle", "frame"], "Two"),
      grouped,
    );
    assert.deepEqual(Object.keys(partly.groups ?? {}).sort(), [
      "group-1",
      "group-2",
    ]);
  });

  it("ungroups every group of the selection, its objects staying in place", () => {
    const edit = ungroupEdit(grouped, ["star"]);
    assert.equal(edit?.label, "Ungroup 1 group(s)");
    const apart = after(edit, grouped);
    assert.deepEqual(apart.groups, {});
    assert.equal(apart.objects.circle?.group, null);
    assert.deepEqual(apart.layers, grouped.layers);
    assert.equal(ungroupEdit(welcome, ["star"]), null);
  });
});

describe("selecting and naming", () => {
  it("selects a group whole on the canvas, and adds or takes it away with Shift", () => {
    assert.deepEqual(withGroups(grouped, ["circle"]), ["star", "circle"]);
    assert.deepEqual(withGroups(grouped, ["gone", "frame"]), ["frame"]);
    assert.deepEqual(selectOnCanvas(grouped, [], "circle", false), [
      "star",
      "circle",
    ]);
    assert.deepEqual(
      selectOnCanvas(grouped, ["star", "circle"], "star", false),
      ["star", "circle"],
    );
    assert.deepEqual(selectOnCanvas(grouped, ["frame"], "star", true), [
      "frame",
      "star",
      "circle",
    ]);
    assert.deepEqual(
      selectOnCanvas(grouped, ["frame", "star", "circle"], "circle", true),
      ["frame"],
    );
    assert.deepEqual(
      selectOnCanvas(grouped, ["frame", "star"], "circle", true),
      ["frame", "star", "circle"],
    );
    assert.deepEqual(selectOnCanvas(grouped, ["frame"], null, true), ["frame"]);
    assert.deepEqual(selectOnCanvas(grouped, ["frame"], null, false), []);
  });

  it("renames an object or a group by a name that no other has", () => {
    const taken = (name: string) => `taken ${name}`;
    assert.deepEqual(renameEdit(grouped, "star", " Big star ", taken), {
      label: "Rename Star",
      operations: [
        { type: "update-object", id: "star", patch: { name: "Big star" } },
      ],
    });
    assert.deepEqual(renameEdit(grouped, "group-1", "Set", taken)?.valueOf(), {
      label: "Rename Shapes",
      operations: [
        { type: "update-group", id: "group-1", patch: { name: "Set" } },
      ],
    });
    assert.equal(renameEdit(grouped, "star", "Circle", taken), "taken Circle");
    assert.equal(renameEdit(grouped, "star", "Shapes", taken), "taken Shapes");
    assert.equal(renameEdit(grouped, "star", "Star", taken), null);
    assert.equal(renameEdit(grouped, "star", "  ", taken), null);
    assert.equal(renameEdit(grouped, "nope", "x", taken), null);
    assert.equal(nameTaken(grouped, "Star", "star"), false);
    assert.equal(nameTaken(welcome, "Shapes", ""), false);
    assert.equal(freeName(grouped, "Shapes"), "Shapes 1");
    assert.equal(
      freeName(
        after(renameEdit(grouped, "star", "Group 1", taken), grouped),
        "Group",
      ),
      "Group 2",
    );
  });

  it("drops an object above another, into its group, or onto a layer out of it", () => {
    // The frame above the circle: onto its layer and into its group.
    const into = after(
      dropEdit(grouped, ["frame"], { object: "circle" }),
      grouped,
    );
    assert.deepEqual(into.layers[1]?.objects, [
      "star",
      "circle",
      "frame",
      "title",
    ]);
    assert.equal(into.objects.frame?.group, "group-1");
    // The star onto the bottom layer: on top of it, and out of its group.
    const out = after(
      dropEdit(grouped, ["star"], { layer: "layer-1" }),
      grouped,
    );
    assert.deepEqual(out.layers[0]?.objects, ["frame", "star"]);
    assert.equal(out.objects.star?.group, null);
    // The last of a group out: the group goes.
    const alone = after(ungroupEdit(grouped, ["star"]), grouped);
    const single = after(groupEdit(alone, ["star", "circle"], "Again"), alone);
    const first = after(
      dropEdit(single, ["star"], { layer: "layer-1" }),
      single,
    );
    const empty = after(
      dropEdit(first, ["circle"], { layer: "layer-1" }),
      first,
    );
    assert.deepEqual(empty.groups, {});
    // Onto itself, where it is, or nowhere: nothing.
    assert.equal(dropEdit(grouped, ["star"], { object: "star" }), null);
    assert.equal(dropEdit(welcome, ["circle"], { object: "star" }), null);
    assert.equal(dropEdit(welcome, ["nope"], { layer: "layer-1" }), null);
    assert.equal(dropEdit(welcome, ["star"], { layer: "nope" }), null);
    assert.equal(dropEdit(welcome, ["star"], { object: "nope" }), null);
    // Within its layer, only its place changes.
    const moved = dropEdit(welcome, ["star"], { object: "circle" });
    assert.deepEqual(moved?.operations, [
      { type: "move-object", id: "star", layer: "engrave", index: 1 },
    ]);
  });

  it("drops several objects together, in the order in which they lie", () => {
    // The title and the frame above the star: the frame first, as it lies below.
    const both = dropEdit(welcome, ["title", "frame"], { object: "star" });
    assert.equal(both?.label, "Move 2 objects");
    assert.deepEqual(after(both, welcome).layers[1]?.objects, [
      "star",
      "frame",
      "title",
      "circle",
    ]);
    // Above one of them there is no place for the others.
    assert.equal(
      dropEdit(welcome, ["title", "frame"], { object: "title" }),
      null,
    );
    // A whole group among them stays one on another layer; one of its members alone, or
    // some of them, leave it.
    const onto = { layer: "layer-1" };
    const whole = after(dropEdit(grouped, ["star", "circle"], onto), grouped);
    assert.deepEqual(whole.layers[0]?.objects, ["frame", "star", "circle"]);
    assert.equal(whole.objects.star?.group, "group-1");
    const part = after(dropEdit(grouped, ["star", "title"], onto), grouped);
    assert.equal(part.objects.star?.group ?? null, null);
    assert.equal(part.objects.circle?.group, "group-1");
    // Where they lie already, nothing changes.
    assert.equal(dropEdit(whole, ["star", "circle"], onto), null);
    // Onto a layer without another object, they lie from its bottom on.
    const bare = applyAll(welcome, [
      { type: "remove-object", id: "frame" },
    ]).document;
    assert.deepEqual(
      after(dropEdit(bare, ["star", "circle"], onto), bare).layers[0]?.objects,
      ["star", "circle"],
    );
  });
});

describe("the tree of the objects and the commands of groups", () => {
  it("lists each object below its layer, the top first, and each group as a folder", () => {
    const text = textOf("de");
    const rows = layerRows(grouped, text, {
      selection: ["star", "circle"],
      collapsed: new Set(),
    });
    assert.match(rows, /<ul class="tree" data-layer="engrave">/);
    const order = [...rows.matchAll(/data-(?:object|group)="([^"]+)"/g)].map(
      (match) => match[1],
    );
    assert.deepEqual(order, ["title", "group-1", "circle", "star", "frame"]);
    assert.match(
      rows,
      /<li class="node group" data-group="group-1" aria-selected="true" aria-expanded="true">/,
    );
    assert.match(rows, /aria-label="Gruppe einklappen"/);
    assert.match(rows, /<span class="count">2<\/span>/);
    // A group points to itself in the chat, as an object does.
    assert.match(
      rows,
      /data-group="group-1"[\s\S]*?data-act="refer-group" aria-label="Shapes als Verweis zum Chat hinzufügen"/,
    );
    assert.match(
      rows,
      /data-object="frame" draggable="true" aria-selected="false"/,
    );
    const folded = layerRows(grouped, text, {
      selection: [],
      collapsed: new Set(["group-1"]),
    });
    assert.ok(!folded.includes('data-object="circle"'));
    assert.match(folded, /aria-label="Gruppe ausklappen"/);
    // An empty layer has no tree.
    const empty = applyAll(welcome, [
      {
        type: "add-layer",
        layer: {
          id: "x",
          name: "X",
          visible: true,
          locked: false,
          process: "none",
          objects: [],
        },
        index: 2,
      },
    ]).document;
    assert.ok(!layerRows(empty).includes('data-layer="x">'));
  });

  it("lists the layers without their objects for a panel that doesn't show", () => {
    const state = { selection: [], collapsed: new Set<string>() };
    const shown = layerRows(grouped, textOf("en"), state);
    const hidden = layerRows(grouped, textOf("en"), state, undefined, false);
    assert.ok(!hidden.includes('class="tree"'));
    assert.ok(!hidden.includes("data-object="));
    // The rows of the layers are those of the panel that shows.
    const layers = (rows: string) =>
      [...rows.matchAll(/<li class="layer[^"]*" data-layer="([^"]+)"/g)].map(
        (match) => match[1],
      );
    assert.deepEqual(layers(hidden), layers(shown));
    assert.ok(layers(shown).length > 0);
  });

  it("group with Ctrl+G, ungroup with Shift, and offer both in the context menu", () => {
    const key = (shiftKey: boolean) =>
      commandForKey(
        {
          key: "g",
          ctrlKey: true,
          metaKey: false,
          shiftKey,
          altKey: false,
          inField: false,
        },
        "win32",
      );
    assert.equal(key(false), "group");
    assert.equal(key(true), "ungroup");
    const labels = (selected: number, grouped: boolean) =>
      contextMenu({
        selected,
        canPaste: false,
        gridShown: true,
        snapping: true,
        grouped,
      }).map((item) => ("separator" in item ? "—" : item.label));
    assert.ok(labels(1, true).includes("Ungroup"));
    assert.ok(!labels(1, true).includes("Group"));
    assert.ok(!labels(1, false).includes("Ungroup"));
  });
});

/** A drawing of many small paths on two layers, all or none of them in one group. */
function drawingOf(count: number, group = false): Document {
  const star = welcome.objects.star as DrawObject;
  const ids = Array.from({ length: count }, (_, at) => `path-${at + 1}`);
  return {
    ...welcome,
    layers: welcome.layers.map((layer, on) => ({
      ...layer,
      objects: ids.filter((_, at) => at % welcome.layers.length === on),
    })),
    objects: Object.fromEntries(
      ids.map((id) => [
        id,
        { ...star, id, name: id, ...(group ? { group: "all" } : {}) },
      ]),
    ),
    ...(group ? { groups: { all: { id: "all", name: "All" } } } : {}),
  };
}

describe("a selection that a message points to", () => {
  it("goes as its whole groups, and the rest one by one", () => {
    const ids = Object.keys(grouped.objects);
    assert.deepEqual(namedUnits(grouped, ["circle", "frame", "star"]), [
      "group-1",
      "frame",
    ]);
    // A part of a group doesn't stand for it.
    assert.deepEqual(namedUnits(grouped, ["star", "frame"]), ["star", "frame"]);
    assert.deepEqual(namedUnits(welcome, ids), ids);
    assert.deepEqual(namedUnits(welcome, []), []);
  });
});

describe("the groups of a large drawing", () => {
  it("are made, named and gone through in one pass over the objects", () => {
    const many = drawingOf(8_000);
    const ids = Object.keys(many.objects);
    const spent = cpuClock();
    const edit = groupEdit(many, ids, "All");
    assert.equal(edit?.operations.length, ids.length + 1);
    // Each object of its own is a unit that Tab goes to.
    assert.equal(tabbedUnits(many).length, ids.length);
    const whole = drawingOf(8_000, true);
    assert.deepEqual(namedUnits(whole, Object.keys(whole.objects)), ["all"]);
    // Before, each took a pass, or a drawing of its own, per object: half a minute.
    assert.ok(spent() < 5_000);
  });

  it("drop thousands of objects at once, from below and from above their new place", () => {
    const many = drawingOf(8_000);
    const [bottom, top] = many.layers.map((layer) => layer.objects);
    const onto = (bottom as readonly string[])[2_000] as string;
    const chosen = [
      ...(bottom as readonly string[]).slice(0, 1_000),
      ...(top as readonly string[]),
    ];
    const made = after(dropEdit(many, chosen, { object: onto }), many);
    assert.deepEqual(made.layers[0]?.objects, [
      ...(bottom as readonly string[]).slice(1_000, 2_001),
      ...chosen,
      ...(bottom as readonly string[]).slice(2_001),
    ]);
    assert.deepEqual(made.layers[1]?.objects, []);
  });

  it("gather on their layer below the top one, in their order", () => {
    const many = drawingOf(60);
    const [layer] = many.layers;
    const objects = layer?.objects ?? [];
    const chosen = objects.filter((_, at) => at % 3 !== 1);
    const made = after(groupEdit(many, chosen, "Some"), many);
    const now = made.layers[0]?.objects ?? [];
    const top = now.indexOf(chosen.at(-1) as string);
    assert.deepEqual(now.slice(top - chosen.length + 1, top + 1), chosen);
    assert.deepEqual(
      now.filter((id) => !chosen.includes(id)),
      objects.filter((id) => !chosen.includes(id)),
    );
  });
});

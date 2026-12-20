import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Folder } from "lucide";
import {
  iconSvg,
  itemRows,
  layerRows,
  TREE_PART,
  treeItems,
  treeOf,
  treePartHtml,
  treePartsOf,
} from "../src/renderer/layers.ts";
import {
  groupEdit,
  membersOf,
  withGroups,
} from "../src/renderer/tools/groups.ts";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import {
  type Document,
  type DrawObject,
  stacked,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";

const text = textOf("en");
const none = { selection: [], collapsed: new Set<string>() };

/** A rectangle of its own, as many as a large drawing has. */
const part = (id: string, group?: string): DrawObject =>
  ({
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, 0, 0],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: 2,
    height: 2,
    cornerRadius: 0,
    ...(group ? { group } : {}),
  }) as DrawObject;

/**
 * A drawing of one layer of `count` objects from the bottom up, every tenth from the
 * top in a group of three with the two below it.
 */
function large(count: number): Document {
  const base = welcomeDocument();
  const objects = Array.from({ length: count }, (_, at) => {
    const fromTop = count - 1 - at;
    const group = Math.floor(fromTop / 10);
    return part(`p${at}`, fromTop % 10 < 3 ? `g${group}` : undefined);
  });
  const groups = Object.fromEntries(
    objects.flatMap((object) =>
      object.group
        ? [[object.group, { id: object.group, name: `Group ${object.group}` }]]
        : [],
    ),
  );
  return {
    ...base,
    layers: [
      {
        id: "big",
        name: "Big",
        visible: true,
        locked: false,
        process: "cut",
        objects: objects.map((object) => object.id),
      },
    ],
    objects: Object.fromEntries(objects.map((object) => [object.id, object])),
    groups,
  } as Document;
}

describe("the tree of a large layer", () => {
  it("lists each group once, where its top member is, with its members of the layer", () => {
    const drawing = large(25);
    const layer = drawing.layers[0] as Document["layers"][number];
    const items = treeItems(drawing, layer);
    // From the top: a group of three, seven objects, and so on; 25 objects in 19 items.
    assert.equal(items.length, 19);
    const first = items[0];
    assert.ok(first && "group" in first);
    assert.equal(first.group.id, "g0");
    assert.deepEqual(
      first.members.map((member) => member.id),
      ["p24", "p23", "p22"],
    );
    assert.deepEqual(items[1], { object: drawing.objects.p21 });
    // Kept by the document: the same items again.
    assert.equal(treeItems(drawing, layer), items);
    assert.equal(itemRows(first, new Set()), 4);
    assert.equal(itemRows(first, new Set(["g0"])), 1);
    assert.equal(itemRows(items[1] as (typeof items)[number], new Set()), 1);
  });

  it("shows a small tree whole, as it always did", () => {
    const drawing = large(25);
    const layer = drawing.layers[0] as Document["layers"][number];
    const whole = treeOf(drawing, layer, none, text);
    assert.equal(
      treeOf(drawing, layer, none, text, () => false),
      whole,
    );
    assert.ok(!whole.includes("tree-rest"));
    assert.ok(!whole.includes("data-part"));
    assert.equal((whole.match(/data-object=/g) ?? []).length, 25);
  });

  it("shows the parts of a large tree that are asked, each other one a placeholder with its rows", () => {
    const count = TREE_PART * 4;
    const drawing = large(count);
    const layer = drawing.layers[0] as Document["layers"][number];
    const items = treeItems(drawing, layer);
    const folded = new Set(["g1"]);
    const { starts, rows } = treePartsOf(items, folded);
    const parts = starts.length;
    assert.ok(parts > 1);
    // Each part holds whole items and at least TREE_PART rows, the last one the rest.
    assert.equal(starts[0], 0);
    assert.equal(
      rows.reduce((sum, each) => sum + each, 0),
      items.reduce((sum, item) => sum + itemRows(item, folded), 0),
    );
    for (const [at, each] of rows.entries()) {
      const shows = items
        .slice(starts[at], starts[at + 1])
        .reduce((sum, item) => sum + itemRows(item, folded), 0);
      assert.equal(each, shows);
      assert.ok(at === rows.length - 1 || each >= TREE_PART);
      assert.ok(
        each -
          itemRows(
            items[
              (starts[at + 1] ?? items.length) - 1
            ] as (typeof items)[number],
            folded,
          ) <
          TREE_PART,
      );
    }
    const asked: number[] = [];
    const html = treeOf(
      drawing,
      layer,
      { selection: [], collapsed: folded },
      text,
      (id, at) => {
        assert.equal(id, "big");
        asked.push(at);
        return at === 0;
      },
    );
    assert.deepEqual(
      asked,
      Array.from({ length: parts }, (_, at) => at),
    );
    // The first part in full, its first row marked; the others as placeholders.
    assert.match(
      html,
      /^<li class="tree-holder"><ul class="tree" data-layer="big"><li data-part="0" class="node group" data-group="g0"/,
    );
    const rests = [
      ...html.matchAll(
        /<li class="tree-rest" data-part="(\d+)" data-rows="(\d+)" aria-hidden="true"><\/li>/g,
      ),
    ];
    assert.deepEqual(
      rests.map((rest) => Number(rest[1])),
      Array.from({ length: parts - 1 }, (_, at) => at + 1),
    );
    assert.deepEqual(
      rests.map((rest) => Number(rest[2])),
      rests.map((rest) => rows[Number(rest[1])]),
    );
    // A part shown alone is what the whole tree shows of it.
    const whole = treeOf(drawing, layer, none, text);
    const second = treePartHtml(drawing, layer, 1, none, text);
    assert.match(second, /^<li data-part="1" /);
    assert.ok(whole.includes(second.replace('<li data-part="1" ', "<li ")));
    // The rows of the layers name which parts show.
    const listed = layerRows(drawing, text, none, undefined, (_, at) => at < 2);
    assert.ok(listed.includes('data-part="1" class="node'));
    assert.ok(listed.includes('<li class="tree-rest" data-part="2"'));
  });

  it("marks the selected objects, and a group whose members are all selected", () => {
    const drawing = large(25);
    const layer = drawing.layers[0] as Document["layers"][number];
    const html = treeOf(
      drawing,
      layer,
      { selection: ["p24", "p23", "p22", "p0"], collapsed: new Set() },
      text,
    );
    assert.match(html, /data-group="g0" aria-selected="true"/);
    assert.match(html, /data-group="g1" aria-selected="false"/);
    assert.match(
      html,
      /data-object="p0" draggable="true" aria-selected="true"/,
    );
    assert.match(
      html,
      /data-object="p1" draggable="true" aria-selected="false"/,
    );
  });

  it("makes the markup of an icon once", () => {
    const svg = iconSvg(Folder);
    assert.equal(iconSvg(Folder), svg);
    assert.match(svg, /^<svg class="lucide"/);
  });
});

describe("groups and the order of a large selection", () => {
  it("finds the members of each group from one pass, kept by the document", () => {
    const drawing = large(TREE_PART * 4);
    assert.deepEqual(membersOf(drawing, "g0"), [
      `p${TREE_PART * 4 - 3}`,
      `p${TREE_PART * 4 - 2}`,
      `p${TREE_PART * 4 - 1}`,
    ]);
    // A copy each time, which the caller may change.
    const members = membersOf(drawing, "g1");
    members.pop();
    assert.equal(membersOf(drawing, "g1").length, 3);
    assert.deepEqual(membersOf(drawing, "nope"), []);
    // Another document finds its own.
    const welcome = welcomeDocument();
    const grouped = applyAll(
      welcome,
      (groupEdit(welcome, ["circle", "star"], "Shapes") as Edit).operations,
    ).document;
    assert.deepEqual(membersOf(welcome, "group-1"), []);
    // From the bottom up, as the layer stacks them.
    assert.deepEqual(membersOf(grouped, "group-1"), ["star", "circle"]);
    assert.deepEqual(withGroups(grouped, ["circle"]), ["star", "circle"]);
  });

  it("orders a selection of thousands from the bottom up in one pass", () => {
    const drawing = large(20_000);
    const ids = Object.keys(drawing.objects).reverse();
    const started = performance.now();
    const order = stacked(drawing, ids);
    const took = performance.now() - started;
    assert.deepEqual(order, drawing.layers[0]?.objects);
    // A pass, not a search of the selection per object: 20,000 squared took 3 s.
    assert.ok(took < 1000, `stacked took ${took} ms`);
    assert.deepEqual(stacked(drawing, ["p5", "p2"]), ["p2", "p5"]);
  });
});

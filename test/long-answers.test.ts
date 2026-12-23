import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LISTED_PLACED } from "../src/main/mcp/assembly-tools.ts";
import {
  ANSWER_CHARS,
  LISTED_IDS,
  LISTED_SELECTED,
  selectedObjects,
} from "../src/main/mcp/reading.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Id,
  type Layer,
} from "../src/shared/document/model.ts";
import type { WindowAsk, WindowView } from "../src/shared/window-view.ts";

/** A drawing of squares to cut, by the number on each layer, those of a group by the group. */
function squares(
  layers: Readonly<Record<string, readonly [number, string?][]>>,
): Document {
  const base = createDocument({ width: 615, height: 320 });
  const objects: Record<Id, DrawObject> = {};
  const groups: Record<Id, { id: Id; name: string }> = {};
  let made = 0;
  const all = Object.entries(layers).map(([name, runs]): Layer => {
    const ids = runs.flatMap(([count, group]) =>
      Array.from({ length: count }, () => {
        made += 1;
        const id = `path-${made}`;
        if (group) {
          groups[group] = { id: group, name: group };
        }
        objects[id] = {
          id,
          kind: "path",
          name: `Path ${made}`,
          transform: [1, 0, 0, 1, (made % 100) * 6, Math.floor(made / 100) * 6],
          style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
          process: null,
          d: "M0 0 L5 0 L5 5 L0 5 Z",
          ...(group ? { group } : {}),
        };
        return id;
      }),
    );
    return {
      ...(base.layers[0] as Layer),
      id: name,
      name,
      process: "cut",
      objects: ids,
    };
  });
  return { ...base, layers: all, objects, groups };
}

/** The tools over a drawing, with a window that selects what it is asked to. */
function workspace(document: Document) {
  let selection: readonly Id[] = [];
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    view: async (ask: WindowAsk) => {
      selection = ask.select ?? selection;
      return { selection } as unknown as WindowView;
    },
  };
  return async (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return (await tool.run(space, args as never)) as Record<string, unknown>;
  };
}

describe("the answers of a drawing of thousands of objects", () => {
  it("stay as short as those of get_document, whatever a tool changed or selected", async () => {
    const many = () => workspace(squares({ Cut: [[2000]], Other: [] }));
    const all = Array.from({ length: 2000 }, (_, at) => `path-${at + 1}`);
    for (const [name, args] of [
      ["select_objects", { all: true }],
      ["move_objects", { ids: ["Cut"], layer: "Other" }],
      ["group_objects", { ids: all, name: "All" }],
      ["update_object", { ids: ["Cut"], stroke: "#00ff00" }],
      ["stack_objects", { ids: ["path-5"], to: "front" }],
      ["duplicate_objects", { ids: all.slice(0, 400) }],
    ] as const) {
      const answer = JSON.stringify(await many()(name, args));
      assert.ok(answer.length < ANSWER_CHARS, `${name}: ${answer.length}`);
    }
    const grouped = workspace(squares({ Cut: [[2000, "Flowers"]] }));
    const { ungrouped, more } = await grouped("ungroup", { group: "Flowers" });
    assert.equal((ungrouped as string[]).length, LISTED_IDS);
    assert.equal(more, 2000 - LISTED_IDS);
  });

  it("say where the objects named lie now in a layer of many", async () => {
    const call = workspace(squares({ Cut: [[300]] }));
    assert.deepEqual(
      await call("stack_objects", { ids: ["path-5"], to: "front" }),
      {
        layers: [
          { id: "Cut", name: "Cut", count: 300, places: { "path-5": 300 } },
        ],
      },
    );
  });

  it("name a large selection by the layers and groups selected whole, and the rest by id", () => {
    const document = squares({
      Frame: [[1]],
      Cut: [[60]],
      Score: [[5, "Star"], [3, "Half"], [2]],
    });
    const ids = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, at) => `path-${from + at}`);
    // The frame, the layer Cut, the star, one of the half and one of no group.
    const chosen = [...ids(1, 67), "path-70", "gone"];
    const answer = selectedObjects(document, chosen);
    assert.equal(answer.selected.length, LISTED_SELECTED);
    assert.deepEqual(answer.selected[0], {
      id: "path-1",
      name: "Path 1",
      kind: "path",
      layer: "Frame",
    });
    assert.deepEqual(
      { ...answer, selected: [] },
      {
        selected: [],
        selectedCount: 68,
        selectedWhole: {
          layers: [{ id: "Cut", name: "Cut" }],
          groups: [{ id: "Star", name: "Star" }],
        },
        selectedOthers: { ids: ["path-1", "path-67", "path-70"] },
      },
    );
    const { groups: _groups, ...loose } = squares({ Cut: [[60]] });
    const whole = selectedObjects(loose, ids(1, 60));
    assert.deepEqual("selectedWhole" in whole && whole.selectedWhole, {
      layers: [{ id: "Cut", name: "Cut" }],
      groups: [],
    });
    // A few come each with its name alone, and all of a drawing leave no others.
    assert.deepEqual(Object.keys(selectedObjects(document, ids(1, 3))), [
      "selected",
    ]);
    assert.ok(!("selectedOthers" in selectedObjects(document, ids(2, 61))));
  });

  it("list of a kit of many parts those that place_parts placed in the call, with their places", async () => {
    const call = workspace(squares({ Cut: [[LISTED_PLACED + 5]] }));
    const { parts } = (await call("list_parts")) as { parts: { id: Id }[] };
    const placed = (from: number, to: number) =>
      call("place_parts", {
        thickness: 3,
        parts: parts
          .slice(from, to)
          .map(({ id }, at) => ({ id, at: [at * 10, from, 0], facing: "up" })),
      });
    const few = await placed(0, LISTED_PLACED);
    assert.equal((few.placed as unknown[]).length, LISTED_PLACED);
    assert.equal("total" in few, false);
    const more = await placed(LISTED_PLACED, LISTED_PLACED + 2);
    assert.equal(more.total, LISTED_PLACED + 2);
    assert.deepEqual(
      (more.placed as { id: Id; place: number }[]).map(({ id, place }) => [
        id,
        place,
      ]),
      [
        [parts[LISTED_PLACED]?.id, LISTED_PLACED + 1],
        [parts[LISTED_PLACED + 1]?.id, LISTED_PLACED + 2],
      ],
    );
  });
});

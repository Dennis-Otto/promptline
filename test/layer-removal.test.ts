import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  agentLayers,
  deleteLayerEdit,
  emptiedLayers,
  mergeLayerEdit,
  stillEmpty,
} from "../src/shared/document/layer-removal.ts";
import {
  createDocument,
  type Document,
  DocumentError,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

function workspace(document: Document = welcomeDocument()) {
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as Record<string, unknown>;
  };
  return { space, call };
}

const layerNames = (document: Document) =>
  document.layers.map((layer) => layer.name);

describe("a layer that goes", () => {
  it("goes with its objects, unless it is the last or gone", () => {
    const welcome = welcomeDocument();
    const edit = deleteLayerEdit(welcome, "engrave");
    assert.equal(edit?.label, "Delete Engrave");
    const after = applyAll(welcome, edit?.operations ?? []).document;
    assert.deepEqual(layerNames(after), ["Cut"]);
    assert.deepEqual(Object.keys(after.objects), ["frame"]);
    assert.equal(deleteLayerEdit(after, "layer-1"), null);
    assert.equal(deleteLayerEdit(welcome, "gone"), null);
  });

  it("gives its objects to another layer, in their order, with its process", () => {
    const welcome = welcomeDocument();
    const edit = mergeLayerEdit(welcome, "engrave", "layer-1");
    assert.equal(edit?.label, "Merge Engrave into Cut");
    const after = applyAll(welcome, edit?.operations ?? []).document;
    assert.deepEqual(layerNames(after), ["Cut"]);
    assert.deepEqual(after.layers[0]?.objects, [
      "frame",
      "star",
      "circle",
      "title",
    ]);
    // Each object without a process of its own is still engraved.
    assert.equal(after.objects.star?.process, "engrave-vector");
    assert.equal(mergeLayerEdit(welcome, "engrave", "engrave"), null);
    assert.equal(mergeLayerEdit(welcome, "engrave", "gone"), null);
    assert.equal(mergeLayerEdit(welcome, "gone", "layer-1"), null);
    // Onto a layer of the same process, nothing about the process changes.
    const same = mergeLayerEdit(
      applyAll(welcome, [
        {
          type: "update-layer",
          id: "layer-1",
          patch: { process: "engrave-vector" },
        },
      ]).document,
      "engrave",
      "layer-1",
    );
    assert.ok(same?.operations.every((each) => each.type !== "update-object"));
  });

  it("goes with the groups that then hold nothing, whose names are free again", () => {
    const welcome = applyAll(welcomeDocument(), [
      { type: "add-group", group: { id: "shapes", name: "Shapes" } },
      { type: "update-object", id: "star", patch: { group: "shapes" } },
      { type: "update-object", id: "circle", patch: { group: "shapes" } },
      { type: "add-group", group: { id: "sign", name: "Sign" } },
      { type: "update-object", id: "frame", patch: { group: "sign" } },
      { type: "update-object", id: "title", patch: { group: "sign" } },
    ]).document;
    const edit = deleteLayerEdit(welcome, "engrave");
    const history = new History(welcome);
    history.commit({
      label: "Delete",
      author: { kind: "user" },
      operations: edit?.operations ?? [],
    });
    // The sign still has its frame on the other layer.
    assert.deepEqual(Object.keys(history.document.groups ?? {}), ["sign"]);
    history.undo();
    assert.deepEqual(history.document, welcome);
  });

  it("leaves no name taken for the agent, nor one of an older file", () => {
    const { space, call } = workspace();
    call("add_layer", { name: "Parts", process: "cut" });
    const draw = () =>
      call("group_objects", {
        ids: [0, 10].map(
          (x) =>
            (
              call("add_shape", {
                kind: "rect",
                x,
                y: 0,
                width: 5,
                height: 5,
                layer: "Parts",
              }) as { id: string }
            ).id,
        ),
        name: "Box",
      });
    draw();
    call("remove_layer", { id: "Parts", objects: "delete" });
    call("add_layer", { name: "Parts", process: "cut" });
    draw();
    // A group that held nothing already goes where it is named.
    space.history.commit({
      label: "Older",
      author: { kind: "user" },
      operations: [{ type: "add-group", group: { id: "old", name: "Old" } }],
    });
    assert.deepEqual(call("remove_objects", { ids: ["Old"] }), { removed: [] });
    assert.deepEqual(
      Object.values(space.history.document.groups ?? {}).map(
        (group) => group.name,
      ),
      ["Box"],
    );
  });

  it("is known as made by an agent, and goes once a step empties it, but never the last", () => {
    const made = agentLayers([
      {
        label: "Add",
        author: { kind: "agent", client: "Test agent" },
        operations: [
          {
            type: "add-layer",
            layer: {
              id: "made",
              name: "Made",
              visible: true,
              locked: false,
              process: "cut",
              objects: [],
            },
            index: 0,
          },
          { type: "set-guides", guides: [] },
        ],
      },
      {
        label: "Mine",
        author: { kind: "user" },
        operations: [
          {
            type: "add-layer",
            layer: {
              id: "mine",
              name: "Mine",
              visible: true,
              locked: false,
              process: "cut",
              objects: [],
            },
            index: 0,
          },
        ],
      },
    ]);
    assert.deepEqual([...made], ["made"]);
    const welcome = welcomeDocument();
    const emptied = applyAll(welcome, [
      { type: "remove-object", id: "frame" },
      { type: "remove-object", id: "star" },
      { type: "remove-object", id: "circle" },
      { type: "remove-object", id: "title" },
    ]).document;
    assert.deepEqual(
      emptiedLayers(welcome, emptied, new Set(["engrave", "layer-1"])),
      ["engrave"],
    );
    assert.deepEqual(emptiedLayers(welcome, emptied, new Set(["engrave"])), [
      "engrave",
    ]);
    // A layer empty before, or not made by an agent, stays.
    assert.deepEqual(emptiedLayers(emptied, emptied, new Set(["engrave"])), []);
    assert.deepEqual(emptiedLayers(welcome, emptied, new Set()), []);
    // At the end of run_tools, the layers left empty go, never every layer.
    assert.deepEqual(stillEmpty(emptied, new Set(["engrave", "layer-1"])), [
      "engrave",
    ]);
    assert.deepEqual(stillEmpty(emptied, new Set(["engrave"])), ["engrave"]);
    assert.deepEqual(stillEmpty(welcome, new Set(["engrave"])), []);
    // A layer that the step adds empty, as add_layer does, stays.
    const added = applyAll(welcome, [
      {
        type: "add-layer",
        layer: {
          id: "made",
          name: "Made",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
        index: 2,
      },
    ]).document;
    assert.deepEqual(emptiedLayers(welcome, added, new Set(["made"])), []);
    assert.deepEqual(
      emptiedLayers(createDocument(), createDocument(), new Set(["layer-1"])),
      [],
    );
  });
});

describe("the layers from the chat", () => {
  it("removes an empty layer, and one with its objects deleted or moved", () => {
    const { space, call } = workspace();
    call("add_layer", { name: "Spare", process: "score" });
    assert.deepEqual(call("remove_layer", { id: "Spare" }), {
      removed: "layer-2",
      deleted: 0,
    });
    assert.throws(
      () => call("remove_layer", { id: "Engrave" }),
      /Engrave holds 3 object\(s\): say whether they go with it/,
    );
    assert.deepEqual(call("remove_layer", { id: "engrave", objects: "move" }), {
      removed: "engrave",
      moved: 3,
      to: "layer-1",
    });
    assert.deepEqual(layerNames(space.history.document), ["Cut"]);
    assert.equal(space.history.steps.at(-1)?.label, "Merge Engrave into Cut");
    assert.throws(
      () => call("remove_layer", { id: "Cut", objects: "delete" }),
      /the only layer/,
    );
    space.history.undo();
    assert.deepEqual(call("remove_layer", { id: "Cut", objects: "delete" }), {
      removed: "layer-1",
      deleted: 1,
    });
    assert.deepEqual(layerNames(space.history.document), ["Engrave"]);
  });

  it("moves the objects of the bottom layer up, or onto the layer named", () => {
    const { space, call } = workspace();
    call("add_layer", { name: "Top", process: "cut" });
    assert.deepEqual(call("remove_layer", { id: "Cut", objects: "move" }), {
      removed: "layer-1",
      moved: 1,
      to: "engrave",
    });
    space.history.undo();
    assert.deepEqual(call("remove_layer", { id: "Cut", to: "Top" }), {
      removed: "layer-1",
      moved: 1,
      to: "layer-2",
    });
    space.history.undo();
    assert.throws(
      () => call("remove_layer", { id: "Cut", to: "Cut" }),
      /the layer that goes/,
    );
    assert.throws(
      () => call("remove_layer", { id: "Nowhere" }),
      /has no layer Nowhere\. Its layers: /,
    );
    call("add_layer", { name: "Top", process: "cut" });
    assert.throws(
      () => call("remove_layer", { id: "Top" }),
      /2 layers have the name Top: layer-2 \(cut\), layer-3 \(cut\)/,
    );
  });

  it("takes away a layer that an agent made once its objects go, which undo brings back", () => {
    const { space, call } = workspace();
    const { id: layer } = call("add_layer", {
      name: "Traced",
      process: "engrave-vector",
    }) as { id: string };
    const { id: rect } = call("add_shape", {
      kind: "rect",
      x: 0,
      y: 0,
      width: 5,
      height: 5,
      layer,
    }) as { id: string };
    // The answer names it, so that the agent draws nothing onto it afterwards.
    assert.deepEqual(call("remove_objects", { ids: [rect] }), {
      removed: [rect],
      layersGone: [layer],
    });
    assert.deepEqual(layerNames(space.history.document), ["Cut", "Engrave"]);
    space.history.undo();
    assert.deepEqual(space.history.document.layers.at(-1)?.objects, [rect]);
    // Moved onto another layer, its objects leave it empty too.
    call("move_objects", { ids: [rect], layer: "layer-1" });
    assert.deepEqual(layerNames(space.history.document), ["Cut", "Engrave"]);
    // A layer of the user stays, even empty.
    call("remove_objects", { ids: ["frame"] });
    assert.deepEqual(space.history.document.layers[0]?.objects, [rect]);
    call("remove_objects", { ids: [rect] });
    assert.deepEqual(layerNames(space.history.document), ["Cut", "Engrave"]);
  });

  it("leaves a step that doesn't apply to the history, which says why", async () => {
    const { space, call } = workspace();
    call("add_layer", { name: "Traced", process: "engrave-vector" });
    // A window whose answer removes the same shape twice, which no document takes.
    const twice: Workspace = {
      ...space,
      geometry: async () => ({
        label: "Unite",
        operations: [
          { type: "remove-object", id: "frame" },
          { type: "remove-object", id: "frame" },
        ],
      }),
    };
    const combine = TOOLS.find((each) => each.name === "combine_shapes");
    await assert.rejects(
      async () =>
        combine?.run(twice, { ids: ["frame", "star"], op: "union" } as never),
      DocumentError,
    );
  });
});

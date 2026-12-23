import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { treeOf } from "../src/renderer/layers.ts";
import { selectAll } from "../src/renderer/tools/edit.ts";
import { marqueeSelection } from "../src/renderer/tools/marquee.ts";
import { moveEdit, objectAt } from "../src/renderer/tools/select.ts";
import { transformEdit } from "../src/renderer/tools/transform.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";

const locked = apply(welcomeDocument(), {
  type: "update-object",
  id: "frame",
  patch: { locked: true },
}).document;
const bounds = () => [0, 0, 260, 160] as const;

describe("a locked object", () => {
  it("is left alone by a click, by Select All, by a move and by a transform", () => {
    const frame = locked.objects.frame;
    assert.equal(frame?.locked, true);
    // A click on the corner of the frame finds nothing there now.
    const [, , , , x, y] = frame?.transform ?? [];
    assert.equal(
      objectAt(welcomeDocument(), [x as number, y as number], 1, bounds),
      "frame",
    );
    assert.notEqual(
      objectAt(locked, [x as number, y as number], 1, bounds),
      "frame",
    );
    assert.equal(selectAll(locked).includes("frame"), false);
    assert.equal(
      marqueeSelection(
        locked,
        { x: 0, y: 0, width: 300, height: 200 },
        boxOf,
        [],
        false,
      ).includes("frame"),
      false,
    );
    assert.equal(moveEdit(locked, ["frame"], 5, 5), null);
    assert.deepEqual(
      moveEdit(locked, ["frame", "star"], 5, 5)?.operations.map(
        (operation) => (operation as { id: string }).id,
      ),
      ["star"],
    );
    assert.equal(
      transformEdit(locked, ["frame"], [2, 0, 0, 2, 0, 0], "Scale", () => null),
      null,
    );
  });

  it("is true or false, and its row in the tree has its lock", () => {
    assert.throws(
      () =>
        apply(welcomeDocument(), {
          type: "update-object",
          id: "frame",
          patch: { locked: "yes" as never },
        }),
      DocumentError,
    );
    const layer = locked.layers.find((each) => each.objects.includes("frame"));
    assert.ok(layer);
    const html = treeOf(
      locked,
      layer,
      { selection: [], collapsed: new Set() },
      textOf("de"),
    );
    assert.match(
      html,
      /data-act="lock-object" aria-pressed="true" aria-label="Frame entsperren"/,
    );
    const other = locked.layers.find((each) => each.objects.includes("star"));
    assert.ok(other);
    assert.match(
      treeOf(
        locked,
        other,
        { selection: [], collapsed: new Set() },
        textOf("en"),
      ),
      /data-act="lock-object" aria-pressed="false" aria-label="Lock Star"/,
    );
    // Beside the lock, the button that points to the object in the chat.
    assert.match(
      html,
      /data-act="refer-object" aria-label="Frame als Verweis zum Chat hinzufügen"/,
    );
  });

  it("comes from the chat", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    TOOLS.find((each) => each.name === "update_object")?.run(space, {
      id: "frame",
      locked: true,
    } as never);
    assert.equal(space.history.document.objects.frame?.locked, true);
  });
});

describe("the tools of the chat with a locked object", () => {
  /** A sheet of 150 × 100 mm locked as the outline of the material, and a part beside it. */
  function drawing(): Document {
    const rect = (id: string, x: number, width: number, more = {}) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index: 0,
      object: {
        id,
        kind: "rect" as const,
        name: id,
        transform: [1, 0, 0, 1, x, 100] as const,
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width,
        height: 20,
        cornerRadius: 0,
        ...more,
      },
    });
    return applyAll(createDocument(), [
      {
        type: "add-layer",
        layer: {
          id: "other",
          name: "Other",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
        index: 0,
      },
      rect("sheet", 40, 100, { locked: true }),
      rect("part", 10, 20),
    ]).document;
  }
  function tools(document: Document = drawing()) {
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
    };
    const call = (name: string, args: object) =>
      (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]).run(
        space,
        args as never,
      );
    return { space, call };
  }

  it("change, move and remove none, and say what to do", () => {
    const { space, call } = tools();
    for (const [name, args] of [
      ["update_object", { id: "sheet", left: 0 }],
      ["update_object", { id: "sheet", locked: true, stroke: "#e03131" }],
      ["remove_objects", { ids: ["sheet"] }],
      ["remove_objects", { ids: ["layer-1"] }],
      ["remove_layer", { id: "layer-1", objects: "delete" }],
    ] as const) {
      assert.throws(
        () => call(name, args),
        /sheet is locked, so nothing changed: .*update_object and locked false/,
        name,
      );
    }
    assert.equal(space.history.steps.length, 0);
    // Its lock alone changes, and with it whatever the call asks besides.
    call("update_object", { id: "sheet", locked: true });
    call("update_object", { id: "sheet", locked: false, left: 5 });
    const sheet = space.history.document.objects.sheet as DrawObject;
    assert.deepEqual([sheet.locked, sheet.transform[4]], [false, 5]);
  });

  it("change no part or puzzle that is locked", () => {
    const { call } = tools();
    const names: string[] = [];
    for (const [name, args] of [
      ["add_part", { type: "gear" }],
      ["add_puzzle", { width: 60, height: 40 }],
    ] as const) {
      const { id } = call(name, args) as { id: string };
      names.push(id);
      call("update_object", { id, locked: true });
      assert.throws(
        () => call(name, { ...args, id }),
        /is locked, so nothing changed/,
      );
    }
    assert.throws(
      () => call("remove_objects", { ids: names }),
      /are locked, so nothing changed/,
    );
  });

  it("nest around one, which stays where it is", async () => {
    const { space, call } = tools();
    const nested = (await call("nest_objects", { ids: ["layer-1"] })) as {
      moved: string[];
      locked: string[];
    };
    assert.deepEqual(nested.moved, ["part"]);
    assert.deepEqual(nested.locked, ["sheet"]);
    assert.deepEqual(
      space.history.document.objects.sheet?.transform,
      [1, 0, 0, 1, 40, 100],
    );
    await assert.rejects(
      async () => call("nest_objects", { ids: ["sheet"] }),
      /sheet is locked, so nothing changed/,
    );
  });
});

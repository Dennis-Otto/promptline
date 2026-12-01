import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { treeOf } from "../src/renderer/layers.ts";
import { selectAll } from "../src/renderer/tools/edit.ts";
import { marqueeSelection } from "../src/renderer/tools/marquee.ts";
import { moveEdit, objectAt } from "../src/renderer/tools/select.ts";
import { transformEdit } from "../src/renderer/tools/transform.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import { DocumentError } from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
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

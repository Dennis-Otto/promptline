import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { MAX_ALONG, spreadEdit } from "../src/shared/document/spread.ts";

const base = { style: DEFAULT_STYLE, process: null };

/** A panel of 100 × 60 mm at 10, 20, and a square slot of 4 mm on its top side. */
function plate(follows: unknown = { id: "panel", side: 0, at: 0.5 }): Document {
  return applyAll(createDocument(), [
    {
      type: "set-parameter",
      name: "W",
      parameter: { name: "W", expression: "4" },
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "panel",
        kind: "path",
        name: "Panel",
        transform: [1, 0, 0, 1, 10, 20],
        d: "M0 0 L100 0 L100 60 L0 60 Z",
        ...base,
      } as never,
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "slot",
        kind: "rect",
        name: "Slot",
        transform: [1, 0, 0, 1, 58, 18],
        width: 4,
        height: 4,
        cornerRadius: 0,
        formulas: { x: "58", width: "W" },
        ...(follows ? { follows } : {}),
        ...base,
      } as never,
    },
  ]).document;
}

const centre = (document: Document, id: string) => {
  const box = boxOf(document.objects[id] as DrawObject);
  assert.ok(box);
  return [box.x + box.width / 2, box.y + box.height / 2];
};

describe("spreading an object along its side", () => {
  it("puts it and its copies evenly along the side, each following it", () => {
    const history = new History(plate());
    const made = spreadEdit(history.document, "slot", 4);
    assert.ok(typeof made !== "string");
    assert.equal(made.ids.length, 4);
    assert.equal(made.ids[0], "slot");
    history.commit({ ...made, author: { kind: "user" } });
    const document = history.document;
    assert.deepEqual(
      made.ids.map((id) => centre(document, id)),
      [
        [22.5, 20],
        [47.5, 20],
        [72.5, 20],
        [97.5, 20],
      ],
    );
    const copy = document.objects[made.ids[1] as string];
    assert.equal(copy?.name, "Slot 2");
    // A copy keeps the formulas of its size, not those of its place.
    assert.deepEqual(copy?.formulas, { width: "W" });
    // The panel gets wider, and the row keeps its spacing along it; one undo each.
    history.commit({
      label: "Wider",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "panel",
          patch: { d: "M0 0 L200 0 L200 60 L0 60 Z" },
        },
      ],
    });
    assert.deepEqual(
      centre(history.document, made.ids[3] as string),
      [185, 20],
    );
    history.undo();
    history.undo();
    assert.equal(Object.keys(history.document.objects).length, 2);
  });

  it("keeps an object without formulas without them", () => {
    const document = applyAll(plate(), [
      { type: "update-object", id: "slot", patch: { formulas: { x: "58" } } },
    ]).document;
    const made = spreadEdit(document, "slot", 2);
    assert.ok(typeof made !== "string");
    const added = made.operations[1];
    assert.ok(added?.type === "add-object");
    assert.equal("formulas" in added.object, false);
    // Nor one that has none at all.
    const plain = applyAll(plate(), [
      {
        type: "update-object",
        id: "slot",
        patch: { formulas: undefined } as never,
      },
    ]).document;
    const bare = spreadEdit(plain, "slot", 2);
    assert.ok(typeof bare !== "string");
    const copied = bare.operations[1];
    assert.ok(copied?.type === "add-object");
    assert.equal("formulas" in copied.object, false);
  });

  it("puts them as far apart from each other along a side of any length", () => {
    for (const count of [7, 30, 100]) {
      const made = spreadEdit(plate(), "slot", count);
      assert.ok(typeof made !== "string");
      const after = applyAll(plate(), made.operations).document;
      const places = made.ids.map(
        (id) => (after.objects[id]?.follows?.at as number) * 600,
      );
      for (const [at, place] of places.slice(1).entries()) {
        const apart = place - (places[at] as number);
        assert.ok(Math.abs(apart - 600 / count) < 1e-3, `${apart} mm`);
      }
    }
  });

  it("asks for an object that follows a side, and 2 to the most", () => {
    assert.match(
      spreadEdit(plate(null), "slot", 3) as string,
      /follows a side/,
    );
    assert.match(spreadEdit(plate(), "gone", 3) as string, /follows a side/);
    for (const count of [1, MAX_ALONG + 1, 2.5]) {
      assert.match(spreadEdit(plate(), "slot", count) as string, /2 to 100/);
    }
  });

  it("is a tool of the chat, and a button of the inspector, with formulas too", () => {
    const space: Workspace = {
      history: new History(plate()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "spread_along_side");
    assert.ok(tool);
    const result = tool.run(space, { id: "Slot", count: 3 } as never) as {
      ids: string[];
    };
    assert.equal(result.ids.length, 3);
    assert.throws(
      () => tool.run(space, { id: "panel", count: 3 } as never),
      /follows a side/,
    );
    const html = inspectorHtml(
      inspect(plate(), ["slot"], () => null, "de"),
      "de",
    );
    assert.match(
      html,
      /<div class="follow-spread">.*<input name="spread-count" value="3"[^>]*>.*data-act="follow:spread"[^>]*>Entlang der Seite verteilen<\/button><\/div>/,
    );
    // The number typed last, which the button takes, shows for the next object too.
    assert.match(
      inspectorHtml({
        ...inspect(plate(), ["slot"], () => null, "de"),
        spread: "5",
      }),
      /<input name="spread-count" value="5"/,
    );
  });
});

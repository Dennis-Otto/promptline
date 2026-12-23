import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { followMarks } from "../src/renderer/marks.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  centrePoint,
  followOperations,
  slideOperations,
} from "../src/shared/document/follow.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";

const base = { style: DEFAULT_STYLE, process: null };

/** A plaque of 100 × 60 mm at 10, 20, a panel next to it, and a dot of 10 mm far off. */
function plaque(): Document {
  return applyAll(createDocument(), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "plaque",
        kind: "rect",
        name: "Plaque",
        transform: [1, 0, 0, 1, 10, 20],
        width: 100,
        height: 60,
        cornerRadius: 0,
        ...base,
      } as never,
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "panel",
        kind: "path",
        name: "Panel",
        transform: [1, 0, 0, 1, 200, 20],
        d: "M0 0 L100 0 L100 60 L0 60 Z",
        ...base,
      } as never,
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 2,
      object: {
        id: "dot",
        kind: "ellipse",
        name: "Dot",
        transform: [1, 0, 0, 1, 400, 400],
        radiusX: 5,
        radiusY: 5,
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

function chat(document: Document) {
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
  };
  const run = (name: string, args: Record<string, unknown>) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool);
    return tool.run(space, args as never);
  };
  return { space, run };
}

const move = (history: History, id: string, patch: Record<string, unknown>) =>
  history.commit({
    label: "Move",
    author: { kind: "user" },
    operations: [{ type: "update-object", id, patch: patch as never }],
  });

describe("an object that keeps its centre on another", () => {
  it("goes there at once, and with the other whenever it moves or changes size", () => {
    const { space, run } = chat(plaque());
    assert.deepEqual(run("centre_on", { id: "Dot", on: "Plaque" }), {
      id: "dot",
      at: [60, 50],
    });
    assert.deepEqual(centre(space.history.document, "dot"), [60, 50]);
    move(space.history, "plaque", { transform: [1, 0, 0, 1, 30, 40] });
    assert.deepEqual(centre(space.history.document, "dot"), [80, 70]);
    move(space.history, "plaque", { width: 140 });
    assert.deepEqual(centre(space.history.document, "dot"), [100, 70]);
    // Dragged, it keeps its new distance; one undo takes the drag back.
    move(space.history, "dot", { transform: [1, 0, 0, 1, 110, 75] });
    assert.deepEqual(space.history.document.objects.dot?.centres, {
      id: "plaque",
      dx: 10,
      dy: 5,
    });
    space.history.undo();
    assert.deepEqual(space.history.document.objects.dot?.centres, {
      id: "plaque",
    });
    // A distance given to the tool, then letting go: it stays where it is.
    run("centre_on", { id: "dot", on: "plaque", dx: -20, dy: 0 });
    assert.deepEqual(centre(space.history.document, "dot"), [80, 70]);
    assert.deepEqual(run("centre_on", { id: "dot" }), { id: "dot", at: null });
    move(space.history, "plaque", { transform: [1, 0, 0, 1, 0, 0] });
    assert.deepEqual(centre(space.history.document, "dot"), [80, 70]);
  });

  it("keeps its distance when both move, and takes a new one by parts", () => {
    const { space, run } = chat(plaque());
    run("centre_on", { id: "dot", on: "plaque", dx: 5, dy: 3 });
    assert.deepEqual(centre(space.history.document, "dot"), [65, 53]);
    const centres = () => space.history.document.objects.dot?.centres;
    // Both move by the same: the distance stays, and nothing else changes.
    space.history.commit({
      label: "Move both",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "plaque",
          patch: { transform: [1, 0, 0, 1, 20, 20] },
        },
        {
          type: "update-object",
          id: "dot",
          patch: { transform: [1, 0, 0, 1, 75, 53] },
        },
      ],
    });
    assert.deepEqual(centres(), { id: "plaque", dx: 5, dy: 3 });
    assert.equal(space.history.steps.at(-1)?.operations.length, 2);
    // Down only: a new distance down, the same across.
    move(space.history, "dot", { transform: [1, 0, 0, 1, 75, 60] });
    assert.deepEqual(centres(), { id: "plaque", dx: 5, dy: 10 });
    // Onto the centre: no distance at all.
    move(space.history, "dot", { transform: [1, 0, 0, 1, 70, 50] });
    assert.deepEqual(centres(), { id: "plaque" });
    // Both move again: still no distance.
    space.history.commit({
      label: "Move both again",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "plaque",
          patch: { transform: [1, 0, 0, 1, 30, 20] },
        },
        {
          type: "update-object",
          id: "dot",
          patch: { transform: [1, 0, 0, 1, 80, 50] },
        },
      ],
    });
    assert.deepEqual(centres(), { id: "plaque" });
  });

  it("takes the place of a side it follows, and a side takes its place", () => {
    const { space, run } = chat(plaque());
    run("follow_side", { id: "dot", path: "panel", side: 0 });
    run("centre_on", { id: "dot", on: "plaque" });
    const dot = () => space.history.document.objects.dot;
    assert.equal(dot()?.follows, undefined);
    run("follow_side", { id: "dot", path: "panel", side: 0 });
    assert.equal(dot()?.centres, undefined);
    assert.deepEqual(centre(space.history.document, "dot"), [250, 20]);
  });

  it("names another object, not too far, and never with a side as well", () => {
    const { run } = chat(plaque());
    assert.throws(
      () => run("centre_on", { id: "dot", on: "dot" }),
      /no other object with a centre/,
    );
    for (const [centres, message] of [
      [{ id: "dot" }, /keeps its centre on is wrong/],
      [{ id: "plaque", dx: 20_000 }, /at most 10000 mm/],
      [{ id: "plaque", dy: "5" }, /at most 10000 mm/],
      [null, /keeps its centre on is wrong/],
    ] as const) {
      assert.throws(
        () =>
          applyAll(plaque(), [
            { type: "update-object", id: "dot", patch: { centres } as never },
          ]),
        message,
      );
    }
    assert.throws(
      () =>
        applyAll(plaque(), [
          {
            type: "update-object",
            id: "dot",
            patch: {
              centres: { id: "plaque" },
              follows: { id: "panel", side: 0, at: 0.5 },
            },
          },
        ]),
      /The object dot keeps its centre on a side or on another object, not both/,
    );
  });

  it("stays where the other is gone or has no box", () => {
    const gone = { ...plaque() };
    const document = {
      ...gone,
      objects: {
        ...gone.objects,
        dot: { ...gone.objects.dot, centres: { id: "gone" } },
      },
    } as Document;
    assert.equal(centrePoint(document, { id: "gone" }), null);
    assert.deepEqual(followOperations(document), []);
    const moved = [
      {
        type: "update-object" as const,
        id: "dot",
        patch: { transform: [1, 0, 0, 1, 0, 0] as const },
      },
    ];
    assert.deepEqual(slideOperations(document, moved as never), []);
    // One without a box of its own, such as a text before its outline, stays too.
    const boxless = {
      ...gone,
      objects: {
        ...gone.objects,
        dot: {
          ...gone.objects.dot,
          kind: "text",
          centres: { id: "plaque" },
        },
      },
    } as unknown as Document;
    assert.deepEqual(slideOperations(boxless, moved as never), []);
  });

  it("says so in the inspector, with a button to let go, and marks the centre", () => {
    const document = applyAll(plaque(), [
      {
        type: "update-object",
        id: "dot",
        patch: { centres: { id: "plaque", dx: 10, dy: -2.5 } },
      },
    ]).document;
    const held = inspect(document, ["dot"], () => null, "de");
    assert.match(
      inspectorHtml(held, "de"),
      /<div class="follow-row"><span>Mittig auf Plaque, 10 mm rechts, -2,5 mm tiefer<\/span><button type="button" class="remove-constraint" data-act="centre:release" aria-label="Von der Mitte lösen"/,
    );
    const plain = applyAll(plaque(), [
      {
        type: "update-object",
        id: "dot",
        patch: { centres: { id: "plaque" } },
      },
    ]).document;
    assert.equal(
      inspect(plain, ["dot"], () => null).follow?.centre,
      "Centred on Plaque",
    );
    assert.deepEqual(followMarks(document, ["dot"], "de"), [
      { at: [70, 47.5], text: "Mitte" },
    ]);
  });
});

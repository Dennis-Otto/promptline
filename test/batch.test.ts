import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";

/** A rectangle at a place. */
function rect(
  id: string,
  x: number,
  extra: Partial<DrawObject> = {},
): DrawObject {
  return {
    id,
    name: id,
    kind: "rect",
    transform: [1, 0, 0, 1, x, 10],
    style: DEFAULT_STYLE,
    process: null,
    width: 20,
    height: 10,
    cornerRadius: 0,
    ...extra,
  } as DrawObject;
}

/** A path, an ellipse, a picture and a text whose outline the window hasn't made yet. */
const path = {
  id: "path",
  name: "Path",
  kind: "path",
  transform: [1, 0, 0, 1, 0, 0],
  style: DEFAULT_STYLE,
  process: null,
  d: "M60 10 L80 10 L80 20 Z",
} as DrawObject;
const ellipse = {
  id: "ellipse",
  name: "Ellipse",
  kind: "ellipse",
  transform: [1, 0, 0, 1, 100, 15],
  style: DEFAULT_STYLE,
  process: null,
  radiusX: 10,
  radiusY: 5,
} as DrawObject;
const picture = {
  id: "picture",
  name: "Picture",
  kind: "image",
  transform: [1, 0, 0, 1, 120, 10],
  style: DEFAULT_STYLE,
  process: null,
  width: 10,
  height: 10,
  src: "data:image/png;base64,AAAA",
} as DrawObject;
const words = {
  id: "words",
  name: "Words",
  kind: "text",
  transform: [1, 0, 0, 1, 10, 10],
  style: DEFAULT_STYLE,
  process: null,
  text: "Probe",
  fontFamily: "Inter",
  fontSize: 10,
} as DrawObject;

/**
 * A drawing of a layer Parts with two rectangles grouped as Pair, a path, an ellipse,
 * a picture and a locked rectangle, a layer Notes with a text, and an empty group.
 */
function drawing(): Document {
  const parts: DrawObject[] = [
    rect("a", 0),
    rect("b", 30),
    path,
    ellipse,
    picture,
    rect("held", 140, { locked: true }),
  ];
  return applyAll(createDocument({ width: 300, height: 200 }), [
    { type: "update-layer", id: "layer-1", patch: { name: "Parts" } },
    {
      type: "add-layer",
      layer: {
        id: "notes",
        name: "Notes",
        visible: true,
        locked: false,
        process: "none",
        objects: [],
      },
      index: 1,
    },
    ...parts.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
    { type: "add-object", layer: "notes", index: 0, object: words },
    { type: "add-group", group: { id: "group-1", name: "Pair" } },
    { type: "update-object", id: "a", patch: { group: "group-1" } },
    { type: "update-object", id: "b", patch: { group: "group-1" } },
    { type: "add-group", group: { id: "group-2", name: "Nothing" } },
  ]).document;
}

function workspace() {
  const space: Workspace = {
    history: new History(drawing()),
    client: "Test agent",
    changed: () => {},
  };
  const call = (args: Record<string, unknown>) => {
    const tool = TOOLS.find((each) => each.name === "update_object");
    assert.ok(tool);
    return tool.run(space, args as never) as Record<string, unknown>;
  };
  return { space, call };
}

describe("a change of several objects", () => {
  it("restyles every object of a layer as one step, which one undo takes back, and leaves a locked one", () => {
    const { space, call } = workspace();
    const steps = space.history.steps.length;
    const changed = call({
      ids: ["Parts"],
      stroke: "#ff0000",
      strokeWidth: 0.2,
      process: "score",
    });
    assert.deepEqual(changed, {
      ids: ["a", "b", "path", "ellipse", "picture", "held"],
      changed: ["stroke", "strokeWidth", "process"],
      locked: ["held"],
      box: { x: 0, y: 10, width: 160, height: 10 },
    } as never);
    const document = space.history.document;
    assert.equal(space.history.steps.length, steps + 1);
    assert.equal(space.history.steps.at(-1)?.label, "Change Parts");
    for (const id of ["a", "b", "path", "ellipse", "picture"]) {
      const object = document.objects[id] as DrawObject;
      assert.deepEqual(
        [object.style.stroke, object.style.strokeWidth, object.process],
        ["#ff0000", 0.2, "score"],
      );
    }
    assert.equal(document.objects.held?.style.stroke, DEFAULT_STYLE.stroke);
    space.history.undo();
    assert.equal(
      space.history.document.objects.a?.style.stroke,
      DEFAULT_STYLE.stroke,
    );
  });

  it("gives what only some kinds have to those, and names the others as skipped", () => {
    const { space, call } = workspace();
    const changed = call({
      ids: ["Parts"],
      cornerRadius: 2,
      radiusX: 4,
      tabs: { count: 2, width: 0.5 },
    });
    assert.deepEqual(changed.skipped, {
      cornerRadius: ["path", "ellipse", "picture"],
      radiusX: ["a", "b", "path", "picture"],
      tabs: ["picture"],
    });
    const document = space.history.document;
    assert.equal(
      (document.objects.a as { cornerRadius: number }).cornerRadius,
      2,
    );
    assert.equal((document.objects.ellipse as { radiusX: number }).radiusX, 4);
    assert.deepEqual(document.objects.path?.tabs, { count: 2, width: 0.5 });
    // Tabs of null are none.
    call({ ids: ["path"], tabs: null });
    assert.equal(space.history.document.objects.path?.tabs, undefined);
  });

  it("scales and places the box of a group as one", () => {
    const { space, call } = workspace();
    const changed = call({ id: "Pair", width: 100, left: 5, top: 50 });
    assert.deepEqual(changed.box, { x: 5, y: 50, width: 100, height: 20 });
    const document = space.history.document;
    const a = document.objects.a as unknown as {
      width: number;
      transform: number[];
    };
    assert.deepEqual([a.width, a.transform[4], a.transform[5]], [40, 5, 50]);
    assert.deepEqual(changed.changed, ["width", "left", "top"]);
    // A group of the same objects named twice, by its id and by a member, counts each once.
    const again = call({ ids: ["group-1", "a"], height: 10 });
    assert.deepEqual(again.ids, ["a", "b"]);
    assert.equal(space.history.steps.at(-1)?.label, "Change 2 objects");
  });

  it("renames a group, and unlocks, locks and restyles in one call", () => {
    const { space, call } = workspace();
    call({ id: "group-1", name: "Twins", helper: true });
    const document = space.history.document;
    assert.equal(document.groups?.["group-1"]?.name, "Twins");
    assert.equal(document.objects.a?.helper, true);
    assert.throws(
      () => call({ id: "Twins", name: "Path" }),
      /The name Path belongs to another object or group/,
    );
    const unlocked = call({ ids: ["held"], locked: false, fill: "#00ff00" });
    assert.equal("locked" in unlocked, false);
    assert.equal(space.history.document.objects.held?.style.fill, "#00ff00");
    call({ ids: ["a", "held"], locked: true, fill: "#0000ff" });
    const locked = space.history.document;
    assert.deepEqual(
      [locked.objects.a?.locked, locked.objects.held?.locked],
      [true, true],
    );
    assert.equal(locked.objects.a?.style.fill, "#0000ff");
    assert.throws(
      () => call({ ids: ["a", "held"], width: 5 }),
      /Each of them is locked, so they keep their size and their place; unlock them first\./,
    );
  });

  it("says nothing of a box where nothing draws yet", () => {
    const { call } = workspace();
    assert.deepEqual(call({ ids: ["Notes"], fill: "#123456" }), {
      ids: ["words"],
      changed: ["fill"],
    });
  });

  it("refuses what changes one object at a time, a name of several, nothing to change, and an id with ids", () => {
    const { call } = workspace();
    assert.throws(
      () => call({ ids: ["Parts"], x: 5, text: "Muster" }),
      /x, text change one object at a time: give the id of each in a call of its own\./,
    );
    assert.throws(
      () => call({ ids: ["a", "b"], name: "Sample A" }),
      /A name belongs to one object or one group/,
    );
    assert.throws(
      () => call({ id: "Parts", name: "Sample A" }),
      /update_layer renames a layer/,
    );
    assert.throws(
      () => call({ id: "Nothing", fill: "#000000" }),
      /Nothing has no objects\./,
    );
    assert.throws(
      () => call({ ids: ["Notes"], cornerRadius: 1 }),
      /Nothing would change: the fields given fit none of the objects that aren't locked\./,
    );
    assert.throws(
      () => call({ id: "a", ids: ["b"], fill: "#000000" }),
      /Give id for one object, or ids for several\./,
    );
    assert.throws(
      () => call({ fill: "#000000" }),
      /Give id for one object, or ids for several\./,
    );
  });
});

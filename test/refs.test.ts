import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  emptiedGroups,
  LISTED,
  memberIds,
  membersOf,
  namedOf,
  objectRef,
  partsOf,
  unknownName,
} from "../src/shared/document/refs.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** The welcome document with its star and circle grouped as Shapes. */
function grouped(): Document {
  return applyAll(welcomeDocument(), [
    { type: "add-group", group: { id: "group-1", name: "Shapes" } },
    { type: "update-object", id: "star", patch: { group: "group-1" } },
    { type: "update-object", id: "circle", patch: { group: "group-1" } },
  ]).document;
}

function workspace(document: Document = grouped()) {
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

describe("the names that a call gives", () => {
  it("stand for an object, the members of a group or the objects of a layer", () => {
    const document = grouped();
    assert.deepEqual(namedOf(document, "frame"), {
      kind: "object",
      id: "frame",
      name: "Frame",
      ids: ["frame"],
    });
    assert.deepEqual(namedOf(document, "Frame").ids, ["frame"]);
    assert.deepEqual(namedOf(document, "group-1"), {
      kind: "group",
      id: "group-1",
      name: "Shapes",
      ids: ["star", "circle"],
    });
    assert.deepEqual(namedOf(document, "Shapes").ids, ["star", "circle"]);
    // A layer only where the call takes one, by its id or its name.
    assert.deepEqual(namedOf(document, "engrave", { layers: true }).ids, [
      "star",
      "circle",
      "title",
    ]);
    assert.deepEqual(namedOf(document, "Cut", { layers: true }), {
      kind: "layer",
      id: "layer-1",
      name: "Cut",
      ids: ["frame"],
    });
    assert.throws(() => namedOf(document, "Cut"), /no object or group/);
    assert.throws(
      () => namedOf(document, "Shapes", { groups: false }),
      /no object with the id or the name Shapes/,
    );
    assert.throws(
      () =>
        namedOf(document, "Nowhere", {
          groups: false,
          layers: true,
        }),
      /no object or layer with the id or the name Nowhere\. It has: layer Engrave \(engrave\), layer Cut \(layer-1\), object Frame \(frame\)/,
    );
    assert.deepEqual(
      memberIds(document, ["Shapes", "star", "Frame"], { layers: false }),
      ["star", "circle", "frame"],
    );
    assert.deepEqual(membersOf(document, "group-1"), ["star", "circle"]);
  });

  it("say what the document has where a name is unknown, at most so many", () => {
    const document = grouped();
    assert.match(
      unknownName(document, "Ball").message,
      /^The document has no object or group with the id or the name Ball\. It has: group Shapes \(group-1\), object Frame \(frame\), object Star \(star\), object Circle \(circle\), object Title \(title\)\.$/,
    );
    assert.match(
      unknownName(createDocument(), "Ball", { layers: true }).message,
      /no object, group or layer .* It has: layer Layer 1 \(layer-1\)\./,
    );
    assert.match(
      unknownName(createDocument(), "Ball").message,
      /no object or group with the id or the name Ball\. It is empty\./,
    );
    const many = applyAll(
      createDocument(),
      Array.from(
        { length: LISTED + 5 },
        (_, at): Operation => ({
          type: "add-object",
          layer: "layer-1",
          index: at,
          object: {
            id: `dot-${at}`,
            kind: "ellipse",
            name: `dot-${at}`,
            transform: [1, 0, 0, 1, at, 0],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            radiusX: 1,
            radiusY: 1,
          } as DrawObject,
        }),
      ),
    ).document;
    const said = unknownName(many, "Ball").message;
    assert.match(said, /object dot-0, object dot-1,/);
    assert.match(said, /and 5 more, which get_document lists\.$/);
    assert.doesNotMatch(said, /dot-30/);
  });

  it("refuse a name that several objects have, and find one by its id", () => {
    const document = applyAll(grouped(), [
      { type: "update-object", id: "title", patch: { name: "Frame" } },
    ]).document;
    assert.throws(
      () => objectRef(document, "Frame"),
      /2 objects have the name Frame: frame, title; name one by its id/,
    );
    assert.throws(() => namedOf(document, "Frame"), /2 objects/);
    assert.equal(objectRef(document, "title"), "title");
    assert.equal(objectRef(document, "Star"), "star");
    assert.throws(
      () => objectRef(document, "Shapes"),
      /no object with the id or the name Shapes/,
    );
  });

  it("make parts of a group as one and of an object alone, and find the groups that empty", () => {
    const document = grouped();
    assert.deepEqual(partsOf(document, ["frame", "star", "title", "circle"]), [
      ["frame"],
      ["star", "circle"],
      ["title"],
    ]);
    assert.deepEqual(emptiedGroups(document, ["star"]), []);
    assert.deepEqual(emptiedGroups(document, ["star", "circle", "frame"]), [
      "group-1",
    ]);
    assert.deepEqual(emptiedGroups(welcomeDocument(), ["star"]), []);
  });
});

describe("the tools with groups", () => {
  it("remove a group with its objects, and the group goes too", () => {
    const { space, call } = workspace();
    assert.deepEqual(call("remove_objects", { ids: ["Shapes"] }), {
      removed: ["star", "circle"],
    });
    assert.equal(space.history.document.groups?.["group-1"], undefined);
    assert.ok(space.history.document.objects.frame);
  });

  it("move, align, repeat and measure a group by its name", () => {
    const { space, call } = workspace();
    const layer = space.history.document.layers.find(
      (each) => each.id === "layer-1",
    );
    call("move_objects", { ids: ["Shapes"], layer: layer?.id });
    assert.deepEqual(space.history.document.layers[0]?.objects, [
      "frame",
      "star",
      "circle",
    ]);
    const aligned = call("align_objects", { ids: ["Shapes"], how: "left" });
    assert.ok((aligned.moved as string[]).length > 0);
    const copies = call("repeat_objects", {
      ids: ["Shapes"],
      columns: 2,
    }) as { copies: string[] };
    assert.equal(copies.copies.length, 2);
    const dimensions = call("add_dimensions", { ids: ["Shapes"] });
    assert.ok(dimensions.group);
  });

  it("take a group of one object where a tool takes one, and name the members of a larger one", () => {
    const { call } = workspace(
      applyAll(grouped(), [
        { type: "add-group", group: { id: "group-2", name: "Alone" } },
        { type: "update-object", id: "frame", patch: { group: "group-2" } },
      ]).document,
    );
    assert.deepEqual(call("centre_on", { id: "Alone" }), {
      id: "frame",
      at: null,
    });
    assert.throws(
      () => call("centre_on", { id: "Shapes" }),
      /Shapes is a group of 2 objects, and this takes one: name one of star, circle/,
    );
  });
});

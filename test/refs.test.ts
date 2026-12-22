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
import { cpuTime } from "./cpu-time.ts";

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

/** A drawing of so many dots on one layer, each in the next of the groups. */
function many(count: number, groups: readonly string[]): Document {
  return applyAll(createDocument(), [
    ...groups.map(
      (id): Operation => ({ type: "add-group", group: { id, name: id } }),
    ),
    ...Array.from(
      { length: count },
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
          group: groups[at % groups.length] as string,
        },
      }),
    ),
  ]).document;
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

  it("find the members of every group in one pass over the drawing", () => {
    const groups = Array.from({ length: 50 }, (_, at) => `g-${at}`);
    const document = many(200, groups);
    let passes = 0;
    const counted: Document = {
      ...document,
      objects: new Proxy(document.objects, {
        ownKeys(target) {
          passes += 1;
          return Reflect.ownKeys(target);
        },
      }),
    };
    assert.deepEqual(emptiedGroups(counted, membersOf(counted, "g-7")), [
      "g-7",
    ]);
    // A pass over all the objects for each group took 2 s of a large drawing.
    assert.ok(passes <= 1, `${passes} passes`);
    // From the bottom up, and a list of its own for each caller.
    const members = membersOf(counted, "g-3");
    assert.deepEqual(members, ["dot-3", "dot-53", "dot-103", "dot-153"]);
    members.pop();
    assert.equal(membersOf(counted, "g-3").length, 4);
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

  it("change and move thousands of objects at once in a moment", () => {
    // A drawing of its own for each of the runs that it measures, as each changes it.
    let made = workspace(createDocument());
    const took = cpuTime(() => {
      made = workspace(many(6_000, ["a", "b"]));
      const { call } = made;
      call("update_object", {
        id: "layer-1",
        stroke: "#e03131",
        left: 5,
        width: 300,
      });
      call("add_layer", { name: "Other", process: "score" });
      call("move_objects", { ids: ["a"], layer: "Other" });
      call("move_objects", { ids: ["dot-0", "dot-1"], layer: "Other" });
    });
    // A document after each of them took ten seconds and more.
    assert.ok(took < 5_000, `${took} ms`);
    const { layers, objects } = made.space.history.document;
    assert.equal(layers[0]?.objects.length, 2_999);
    // One that lies there already goes up to the top, then the next upon it.
    assert.deepEqual(layers[1]?.objects.slice(-2), ["dot-0", "dot-1"]);
    assert.equal(objects["dot-7"]?.style.stroke, "#e03131");
  });

  it("answer about thousands of objects with the first of them and how many more", async () => {
    const document = many(600, ["a", "b", "c"]);
    const cases: [string, object, string, number][] = [
      ["remove_objects", { ids: ["layer-1"] }, "removed", 600],
      ["reserve_area", { ids: ["layer-1"] }, "ids", 600],
      ["add_layer", { from: "layer-1" }, "objects", 600],
      ["repeat_objects", { ids: ["dot-0"], columns: 300 }, "copies", 299],
    ];
    for (const [name, args, key, count] of cases) {
      const answer = workspace(document).call(name, { ...args });
      assert.equal((answer[key] as string[]).length, 200, name);
      assert.equal(answer.more, count - 200, name);
      assert.ok(JSON.stringify(answer).length < 3_500, name);
    }
    // The groups of thousands of parts lie where parts says, the first of them.
    const single = many(
      450,
      Array.from({ length: 225 }, (_, at) => `g-${at}`),
    );
    const { call } = workspace(
      applyAll(single, [
        { type: "set-artboard", artboard: { width: 600, height: 300 } },
      ]).document,
    );
    const nested = (await call("nest_objects", {
      ids: ["layer-1"],
    })) as { parts: unknown[]; moreParts: number };
    assert.equal(nested.parts.length, 200);
    assert.equal(nested.moreParts, 25);
  });

  it("refuse a layer or a group that holds nothing, rather than crash or take all", async () => {
    const { space, call } = workspace();
    call("add_layer", { name: "Empty", process: "cut" });
    space.history.commit({
      label: "Older file",
      author: { kind: "user" },
      operations: [
        { type: "add-group", group: { id: "hollow", name: "Hollow" } },
      ],
    });
    const before = space.history.document;
    for (const [name, args] of [
      ["transform_objects", { scale: 2 }],
      ["scale_keeping_slots", { scale: 2, thickness: 3 }],
      ["start_variants", { count: 2 }],
      ["reserve_area", {}],
      ["repeat_objects", { columns: 2 }],
    ] as const) {
      assert.throws(
        () => call(name, { ...args, ids: ["Empty"] }),
        /^DocumentError: Empty has no objects\.$/,
        name,
      );
    }
    assert.throws(
      () => call("transform_objects", { scale: 2, ids: ["Empty", "Hollow"] }),
      /^DocumentError: Empty, Hollow have no objects\.$/,
    );
    // It opened plate "undefined", and the photo of the bed went to "plate NaN".
    let opened = 0;
    Object.assign(space, {
      openInXtool: async () => {
        opened += 1;
        return { tab: "Tab" };
      },
    });
    await assert.rejects(
      async () => call("open_in_xtool", { ids: ["Empty"] }),
      /Empty has no objects/,
    );
    assert.equal(opened, 0);
    assert.equal(space.history.document, before);
    // Reading what holds nothing is no mistake, nor is taking it away.
    assert.equal(call("get_document", { ids: ["Empty"] }).total, 0);
    assert.deepEqual(call("remove_objects", { ids: ["Empty"] }), {
      removed: [],
    });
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

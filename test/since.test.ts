import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  changesOf,
  KEPT_OTHERS,
  KEPT_VERSIONS,
  LISTED_REMOVED,
  Versions,
} from "../src/main/mcp/reading.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";

const style = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

function rect(id: string, x: number, extra: Partial<DrawObject> = {}) {
  return {
    id,
    kind: "rect",
    name: `Sample ${id}`,
    transform: [1, 0, 0, 1, x, 0],
    style,
    process: null,
    width: 10,
    height: 5,
    cornerRadius: 0,
    ...extra,
  } as DrawObject;
}

/**
 * A drawing of two layers: four rectangles on the bottom one, two of them in a group,
 * and one on a layer that cuts above it.
 */
function drawing(): Document {
  return applyAll(createDocument(), [
    {
      type: "add-layer",
      layer: {
        id: "cut",
        name: "Cut",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
      index: 1,
    },
    { type: "add-group", group: { id: "g1", name: "Pair" } },
    { type: "add-group", group: { id: "g2", name: "Spare" } },
    ...["a", "b", "c", "d"].map(
      (id, at): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index: at,
        object: rect(id, at * 20, at < 2 ? { group: "g1" } : {}),
      }),
    ),
    {
      type: "add-object",
      layer: "cut",
      index: 0,
      object: rect("e", 100),
    },
  ]).document;
}

function workspace(document: Document = drawing()) {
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
  /** A change by the user in the window, which takes the same history. */
  const byHand = (operations: Operation[]) =>
    space.history.commit({
      label: "By hand",
      author: { kind: "user" },
      operations,
    });
  return { space, call, byHand };
}

describe("the versions of the drawing that the read tools give", () => {
  it("marks each drawing once, by the start of the app, and keeps the newest", () => {
    const versions = new Versions("test");
    const documents = Array.from({ length: KEPT_VERSIONS + 2 }, () =>
      createDocument(),
    );
    const first = documents[0] as Document;
    assert.equal(versions.mark(first), "test.1");
    // The same drawing keeps its mark, and comes back by it.
    assert.equal(versions.mark(first), "test.1");
    assert.equal(versions.document("test.1"), first);
    for (const document of documents.slice(1)) {
      versions.mark(document);
    }
    // The oldest went; a mark of another start is unknown.
    assert.equal(versions.document("test.1"), undefined);
    assert.equal(versions.document("test.2"), undefined);
    assert.equal(versions.document("test.3"), documents[2]);
    assert.equal(
      versions.document(`test.${KEPT_VERSIONS + 2}`),
      documents.at(-1),
    );
    assert.equal(versions.document("other.3"), undefined);
    // A drawing marked again is the newest once more, under its own mark.
    assert.equal(versions.mark(first), "test.1");
    assert.equal(versions.document("test.1"), first);
    // Each start of the app has its own.
    assert.notEqual(
      new Versions().mark(first).split(".")[0],
      new Versions().mark(first).split(".")[0],
    );
  });

  it("keeps few of other drawings, whose pictures would fill the memory after they closed", () => {
    const versions = new Versions("test");
    const own = drawing();
    versions.mark(own);
    const moved = applyAll(own, [{ type: "remove-object", id: "d" }]).document;
    // Ten projects opened after it, each with objects of its own.
    const others = Array.from({ length: KEPT_OTHERS + 2 }, () => drawing());
    for (const other of others) {
      versions.mark(other);
    }
    // Of others than the last, the newest are left, and the first drawing is none.
    assert.equal(versions.document("test.1"), undefined);
    assert.equal(versions.document("test.3"), others[1]);
    // Back at the first drawing, the versions of it stay beside the newest others.
    versions.mark(own);
    versions.mark(moved);
    assert.equal(versions.document("test.1"), own);
    assert.equal(versions.document("test.4"), others[2]);
    assert.equal(versions.document("test.3"), undefined);
  });

  it("finds what changed by what each drawing holds, a move onto another layer too", () => {
    const before = drawing();
    assert.deepEqual(changesOf(before, before), {
      changed: new Set(),
      removed: [],
      fields: [],
    });
    const after = applyAll(before, [
      { type: "move-object", id: "c", layer: "cut", index: 0 },
      { type: "remove-object", id: "d" },
      { type: "move-layer", id: "cut", index: 0 },
    ]).document;
    const changes = changesOf(before, after);
    assert.deepEqual([...changes.changed], ["c"]);
    assert.deepEqual(changes.removed, ["d"]);
    assert.deepEqual(changes.fields, ["layers"]);
    // A field that went is a change too.
    const { groups: _groups, ...without } = before;
    assert.deepEqual(changesOf(before, without as Document).fields, ["groups"]);
  });
});

describe("get_document since a version", () => {
  it("carries the version, the same while the drawing stays, and says when nothing changed", () => {
    const { call, byHand } = workspace();
    const first = call("get_document");
    assert.match(String(first.version), /^\w+\.\d+$/);
    assert.equal(call("get_document", { ids: ["a"] }).version, first.version);
    assert.deepEqual(call("get_document", { since: first.version }), {
      version: first.version,
      since: first.version,
      unchanged: "Nothing changed since that version.",
    });
    byHand([{ type: "update-object", id: "a", patch: { name: "Moved" } }]);
    assert.notEqual(call("get_document").version, first.version);
  });

  it("gives only what changed in the whole drawing, by the agent and by the user", () => {
    const { call, byHand } = workspace();
    const { version } = call("get_document", { summary: true });
    // The agent changes one object and takes one away; the user, in the window, adds
    // a layer, moves another object onto it, puts the layers in another order, takes
    // a group away, adds one, changes the artboard and lets a finding stand.
    call("update_object", { id: "a", name: "Changed" });
    call("remove_objects", { ids: ["b"] });
    byHand([
      {
        type: "add-layer",
        layer: {
          id: "new",
          name: "New",
          visible: true,
          locked: false,
          process: "score",
          objects: [],
        },
        index: 0,
      },
      { type: "move-object", id: "c", layer: "new", index: 0 },
      { type: "move-layer", id: "cut", index: 0 },
      { type: "remove-group", id: "g2" },
      { type: "add-group", group: { id: "g3", name: "Third" } },
      { type: "set-artboard", artboard: { width: 300, height: 200 } },
      { type: "set-check", check: { accepted: ["outside:e"] } },
    ]);
    const changes = call("get_document", { since: version });
    assert.equal(changes.since, version);
    assert.notEqual(changes.version, version);
    assert.deepEqual(changes.artboard, { width: 300, height: 200 });
    assert.equal("units" in changes, false);
    assert.equal("plates" in changes, false);
    // The layers that changed, from the top, with how many objects each holds now;
    // the one that only went elsewhere in the order is in the order alone.
    assert.deepEqual(changes.layers, [
      {
        id: "layer-1",
        name: "Layer 1",
        process: "none",
        visible: true,
        locked: false,
        objects: 2,
      },
      {
        id: "new",
        name: "New",
        process: "score",
        visible: true,
        locked: false,
        objects: 1,
      },
    ]);
    assert.deepEqual(changes.layerOrder, ["layer-1", "new", "cut"]);
    assert.equal("removedLayers" in changes, false);
    assert.deepEqual(changes.groups, [{ id: "g3", name: "Third" }]);
    assert.deepEqual(changes.removedGroups, ["g2"]);
    // The objects that changed, as a page lists them, and those that went.
    assert.deepEqual(
      (changes.objects as { id: string; layer: string; name: string }[]).map(
        (object) => [object.id, object.layer, object.name],
      ),
      [
        ["a", "layer-1", "Changed"],
        ["c", "new", "Sample c"],
      ],
    );
    assert.equal(changes.total, 2);
    assert.deepEqual(changes.removed, ["b"]);
    assert.deepEqual(changes.also, ["check"]);
    // Every property of them with detail and summary false.
    const detail = call("get_document", {
      since: version,
      detail: true,
      summary: false,
    }) as { objects: Record<string, unknown>[] };
    assert.deepEqual(detail.objects[0]?.transform, [1, 0, 0, 1, 0, 0]);
    // A layer that went, in a drawing without groups.
    const plain = workspace(
      applyAll(createDocument(), [
        {
          type: "add-layer",
          layer: {
            id: "gone",
            name: "Gone",
            visible: true,
            locked: false,
            process: "cut",
            objects: [],
          },
          index: 1,
        },
      ]).document,
    );
    const start = plain.call("get_document").version;
    plain.byHand([{ type: "remove-layer", id: "gone" }]);
    const went = plain.call("get_document", { since: start });
    assert.deepEqual(went.removedLayers, ["gone"]);
    assert.equal("layerOrder" in went, false);
    assert.equal("layers" in went, false);
    assert.equal("groups" in went, false);
    assert.equal("removed" in went, false);
    assert.equal(went.total, 0);
  });

  it("gives only what changed of the objects that a call names, those taken away too", () => {
    const { call, byHand } = workspace();
    const { version } = call("get_document");
    byHand([
      { type: "update-object", id: "a", patch: { width: 12 } },
      { type: "remove-object", id: "b" },
      { type: "remove-object", id: "e" },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: rect("f", 60, { group: "g1" }),
      },
    ]);
    // Of ids: those that changed and are there, and those that went, without error.
    const named = call("get_document", {
      ids: ["a", "b", "c", "f"],
      fields: ["width"],
      since: version,
    });
    assert.deepEqual(named.objects, [
      { id: "f", width: 10 },
      { id: "a", width: 12 },
    ]);
    assert.deepEqual(named.removed, ["b"]);
    // An id of neither drawing is refused, as without since.
    assert.throws(
      () => call("get_document", { ids: ["nothing"], since: version }),
      /nothing/,
    );
    // Of a layer: its objects that changed, and those that went from it.
    const layer = call("get_document", { layer: "Layer 1", since: version });
    assert.deepEqual(
      (layer.objects as { id: string }[]).map((object) => object.id),
      ["f", "a"],
    );
    assert.deepEqual(layer.removed, ["b"]);
    const cut = call("get_document", { layer: "cut", since: version });
    assert.deepEqual([cut.total, cut.removed], [0, ["e"]]);
    // Of a group: its objects that changed, and those of it that went.
    const group = call("get_document", { group: "Pair", since: version });
    assert.deepEqual(
      (group.objects as { id: string }[]).map((object) => object.id),
      ["f", "a"],
    );
    assert.deepEqual(group.removed, ["b"]);
    // Of a page of all: all that changed, and all that went.
    const page = call("get_document", { offset: 1, since: version });
    assert.deepEqual(
      [
        (page.objects as { id: string }[]).map((object) => object.id),
        page.total,
      ],
      [["a"], 2],
    );
    assert.deepEqual(page.removed, ["b", "e"]);
    // A layer that is new since: what it holds, nothing taken away from it.
    byHand([
      {
        type: "add-layer",
        layer: {
          id: "later",
          name: "Later",
          visible: true,
          locked: false,
          process: "score",
          objects: [],
        },
        index: 0,
      },
      {
        type: "add-object",
        layer: "later",
        index: 0,
        object: rect("g", 80),
      },
    ]);
    const later = call("get_document", { layer: "later", since: version });
    assert.deepEqual(
      [
        (later.objects as { id: string }[]).map((object) => object.id),
        "removed" in later,
      ],
      [["g"], false],
    );
  });

  it("lists the first of many objects taken away, and counts the rest", () => {
    const many = LISTED_REMOVED + 5;
    const { call, byHand } = workspace(
      applyAll(
        createDocument(),
        Array.from(
          { length: many },
          (_, at): Operation => ({
            type: "add-object",
            layer: "layer-1",
            index: at,
            object: rect(`r${at}`, at),
          }),
        ),
      ).document,
    );
    const { version } = call("get_document");
    byHand(
      Array.from(
        { length: many },
        (_, at): Operation => ({ type: "remove-object", id: `r${at}` }),
      ),
    );
    const changes = call("get_document", { since: version });
    assert.equal((changes.removed as string[]).length, LISTED_REMOVED);
    assert.equal(changes.moreRemoved, 5);
  });

  it("gives the whole answer, and says why, for a version too old or unknown", () => {
    const { call, byHand } = workspace();
    const { version } = call("get_document");
    const whole = call("get_document", { since: "elsewhere.1" });
    assert.match(
      String(whole.sinceUnknown),
      /Version elsewhere\.1 isn't known.*whole/,
    );
    assert.equal("since" in whole, false);
    assert.equal((whole.layers as unknown[]).length, 2);
    // Too old: after more versions than are kept, read by the tools.
    for (let at = 0; at < KEPT_VERSIONS; at += 1) {
      byHand([{ type: "update-object", id: "a", patch: { width: 11 + at } }]);
      call("get_document", { ids: ["a"] });
    }
    const old = call("get_document", { ids: ["a"], since: version });
    assert.match(String(old.sinceUnknown), /isn't known/);
    assert.deepEqual(
      (old.objects as { id: string }[]).map((object) => object.id),
      ["a"],
    );
  });
});

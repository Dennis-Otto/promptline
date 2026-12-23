import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  newId,
} from "../src/shared/document/model.ts";
import { goneIds, namersOf } from "../src/shared/document/named-ids.ts";
import { newIds } from "../src/shared/document/new-ids.ts";
import {
  applyAll,
  type ObjectPatch,
  type Operation,
} from "../src/shared/document/operations.ts";
import { running } from "../src/shared/document/running.ts";

const PIXEL = "data:image/png;base64,iVBORw0KGgo=";

/** An object of a kind at a place, with what a test says of it. */
function object(id: string, x: number, more: object = {}): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, 0],
    style: DEFAULT_STYLE,
    process: null,
    width: 100,
    height: 50,
    cornerRadius: 0,
    ...more,
  } as DrawObject;
}

/** The steps that add objects on top of the first layer. */
const added = (document: Document, ...objects: DrawObject[]): Operation[] =>
  objects.map((each, at) => ({
    type: "add-object",
    layer: "layer-1",
    index: (document.layers[0]?.objects.length ?? 0) + at,
    object: each,
  }));

function drawing(...objects: DrawObject[]): Document {
  const empty = createDocument();
  return applyAll(empty, added(empty, ...objects)).document;
}

const middle = (document: Document, id: string) => {
  const box = boxOf(document.objects[id] as DrawObject);
  assert.ok(box);
  return [box.x + box.width / 2, box.y + box.height / 2];
};

describe("the id of an object that is gone", () => {
  it("goes to no new object while a hole or a label still names it, so that neither jumps", () => {
    const start = drawing(object("rect-1", 0), object("rect-2", 200));
    const history = new History(start);
    const step = (...operations: Operation[]) =>
      history.commit({ label: "Step", author: { kind: "user" }, operations });
    step(
      ...added(
        start,
        object("hole", 0, {
          width: 4,
          height: 4,
          follows: { id: "rect-1", side: 0, at: 0.5, offset: 10 },
        }),
        object("label", 0, { width: 20, height: 6, centres: { id: "rect-2" } }),
      ),
    );
    assert.deepEqual(middle(history.document, "hole"), [50, 10]);
    assert.deepEqual(middle(history.document, "label"), [250, 25]);
    // The panel and the plaque go, and what lay on them stays where it is.
    step(
      { type: "remove-object", id: "rect-1" },
      { type: "remove-object", id: "rect-2" },
    );
    const id = newId(history.document, "rect");
    assert.equal(id, "rect-3");
    step(...added(history.document, object(id, 500)));
    assert.deepEqual(middle(history.document, "hole"), [50, 10]);
    assert.deepEqual(middle(history.document, "label"), [250, 25]);
    // Undone, each keeps to its own again.
    history.undo();
    history.undo();
    step({
      type: "update-object",
      id: "rect-1",
      patch: { transform: [1, 0, 0, 1, 30, 0] },
    });
    assert.deepEqual(middle(history.document, "hole"), [80, 10]);
  });

  it("is known by every relation, group, part of the assembly and finding that names it", () => {
    const path = { kind: "path", d: "M0 0 L10 0" };
    const text = { kind: "text", text: "Hi", fontFamily: "Inter", fontSize: 5 };
    const image = { kind: "image", src: PIXEL };
    const naming: [object, string][] = [
      [{ follows: { id: "gone-1", side: 0, at: 0 } }, "gone-1"],
      [{ centres: { id: "gone-1" } }, "gone-1"],
      [
        {
          ...path,
          constraints: [
            { kind: "fixed", side: 0 },
            { kind: "coincident", side: 0, on: { id: "gone-1", point: 0 } },
          ],
        },
        "gone-1",
      ],
      [{ ...text, along: { id: "gone-1" } }, "gone-1"],
      [{ ...text, arcFrom: { id: "gone-1" } }, "gone-1"],
      [{ ...image, depth: { from: "gone-1", method: "local" } }, "gone-1"],
      // A part of an object that gives several, by the place of its outline.
      [{ ...image, clip: "gone-1:2" }, "gone-1"],
    ];
    const base = drawing(object("rect-1", 0));
    for (const [more, id] of naming) {
      const document = {
        ...base,
        objects: { ...base.objects, "rect-1": object("rect-1", 0, more) },
      };
      assert.deepEqual([...goneIds(document)], [id], JSON.stringify(more));
      assert.equal(newId(document, "gone"), "gone-2");
      assert.equal(newIds(document).next("gone"), "gone-2");
      assert.equal(running(document).newId("gone"), "gone-2");
    }
    const place = { x: 0, y: 0, z: 0 };
    const named = {
      ...base,
      groups: {
        g: { id: "g", name: "G", measures: ["gone-1", "rect-1"] },
        m: { id: "m", name: "M", marks: { frames: ["gone-2"] } },
      },
      assembly: {
        parts: { "gone-3": place, "rect-1": place },
        left: { "gone-4": "a spare" },
        joints: {
          lid: { part: "gone-5", base: "gone-6" },
          door: { part: "g", base: null },
        },
      },
      check: {
        accepted: ["overlap:gone-7+rect-1", "tiny:layer-1"],
        source: ["thin-web:gone-8:1"],
      },
    } as unknown as Document;
    assert.deepEqual(
      [...goneIds(named)],
      [1, 2, 3, 4, 5, 6, 7, 8].map((at) => `gone-${at}`),
    );
    // Asked again for the same document, the very same answer.
    assert.equal(goneIds(named), goneIds(named));
    assert.deepEqual([...goneIds(base)], []);
  });

  it("is free again for the step that takes the object away, which then goes on as the new one", () => {
    const start = drawing(
      object("path-1", 0),
      object("hole", 0, { follows: { id: "path-1", side: 0, at: 0.5 } }),
    );
    const steps = running(start);
    steps.run({ type: "remove-object", id: "path-1" });
    assert.equal(steps.newId("path"), "path-1");
    const ids = newIds(start);
    ids.free("path-1");
    assert.equal(ids.next("path"), "path-1");
  });

  it("is given once where a step tells twice that it is free", () => {
    const ids = newIds(drawing(object("path-1", 0), object("path-2", 0)));
    assert.equal(ids.next("path"), "path-3");
    for (const id of ["path-2", "path-1", "path-2", "path-1"]) {
      ids.free(id);
    }
    assert.deepEqual(
      [ids.next("path"), ids.next("path"), ids.next("path")],
      ["path-1", "path-2", "path-4"],
    );
  });
});

describe("two objects that keep to each other", () => {
  it("stay where they were put, whatever the next steps change", () => {
    const small = { width: 10, height: 10 };
    const history = new History(
      drawing(
        object("a", 0, small),
        object("b", 50, small),
        object("c", 90, small),
        object("on-a", 0, { ...small, centres: { id: "a", dy: 20 } }),
      ),
    );
    const step = (id: string, patch: ObjectPatch) =>
      history.commit({
        label: "Step",
        author: { kind: "user" },
        operations: [{ type: "update-object", id, patch }],
      });
    step("a", { centres: { id: "b" } });
    assert.deepEqual(middle(history.document, "a"), [55, 5]);
    step("b", { centres: { id: "a" } });
    step("a", { transform: [1, 0, 0, 1, 60, 0] });
    const places = () =>
      ["a", "b", "on-a"].map((id) => middle(history.document, id));
    const put = places();
    // The one that keeps to one of the two, but isn't kept to, still goes with it.
    assert.deepEqual(put, [
      [65, 5],
      [55, 5],
      [65, 25],
    ]);
    for (const name of ["one", "two", "three"]) {
      step("c", { name });
      assert.deepEqual(places(), put);
    }
  });
});

describe("the objects that keep to another", () => {
  it("are named as it goes, those that go with it left out", () => {
    const document = drawing(
      object("rect-1", 0),
      object("hole", 0, { follows: { id: "rect-1", side: 0, at: 0.5 } }),
      object("label", 0, { centres: { id: "rect-1" } }),
      object("other", 200),
    );
    assert.deepEqual(namersOf(document, ["rect-1"]), ["hole", "label"]);
    assert.deepEqual(namersOf(document, ["rect-1", "hole"]), ["label"]);
    assert.deepEqual(namersOf(document, ["other"]), []);
    const history = new History(document);
    const remove = TOOLS.find((each) => each.name === "remove_objects");
    const answer = (ids: string[]) =>
      remove?.run({ history, changed: () => {} } as unknown as Workspace, {
        ids,
      });
    assert.deepEqual(answer(["other"]), { removed: ["other"] });
    assert.deepEqual(answer(["rect-1"]), {
      removed: ["rect-1"],
      letGo: ["hole", "label"],
    });
  });
});

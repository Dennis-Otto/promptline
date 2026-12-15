import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  aheadInOrder,
  changedSince,
  objectIndex,
} from "../src/shared/document/lineage.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";

function rect(id: string, name = id): DrawObject {
  return {
    id,
    kind: "rect",
    name,
    transform: [1, 0, 0, 1, 0, 0],
    style: DEFAULT_STYLE,
    process: null,
    width: 10,
    height: 5,
    cornerRadius: 0,
  } as DrawObject;
}

/** A document with the objects on its one layer, in their order. */
function withObjects(...objects: DrawObject[]): Document {
  const document = createDocument();
  const layer = document.layers[0]?.id as string;
  return applyAll(
    document,
    objects.map(
      (object, index) =>
        ({ type: "add-object", object, layer, index }) as Operation,
    ),
  ).document;
}

const renamed = (id: string, name: string): Operation => ({
  type: "update-object",
  id,
  patch: { name },
});

describe("the lineage of the records of the objects", () => {
  it("tells the ids that runs of operations changed since an earlier record", () => {
    const first = withObjects(rect("a"), rect("b"), rect("c"));
    const layer = first.layers[0]?.id as string;
    const second = applyAll(first, [
      renamed("b", "B"),
      { type: "remove-object", id: "c" },
    ]).document;
    const third = applyAll(second, [
      { type: "add-object", object: rect("d"), layer, index: 0 },
      renamed("b", "Bee"),
    ]).document;
    assert.deepEqual(changedSince(first.objects, third.objects), [
      "b",
      "c",
      "d",
    ]);
    assert.deepEqual(changedSince(third.objects, third.objects), []);
    // A step that changes no object hands on the same record.
    const moved = applyAll(third, [
      { type: "set-artboard", artboard: { width: 50, height: 50 } },
    ]).document;
    assert.equal(moved.objects, third.objects);
    // Not made from it: unknown.
    assert.equal(changedSince(third.objects, first.objects), null);
    assert.equal(changedSince(first.objects, { ...third.objects }), null);
  });

  it("knows nothing where the order of the record changed on the way", () => {
    const first = withObjects(rect("a"), rect("b"));
    const layer = first.layers[0]?.id as string;
    const a = first.objects.a as DrawObject;
    // Taken away and put back in one run.
    const once = applyAll(first, [
      { type: "remove-object", id: "a" },
      { type: "add-object", object: a, layer, index: 0 },
    ]).document;
    assert.deepEqual(Object.keys(once.objects), ["b", "a"]);
    assert.equal(changedSince(first.objects, once.objects), null);
    // Taken away in one run and put back in the next.
    const away = applyAll(first, [{ type: "remove-object", id: "a" }]).document;
    const back = applyAll(away, [
      { type: "add-object", object: a, layer, index: 0 },
    ]).document;
    assert.deepEqual(changedSince(first.objects, away.objects), ["a"]);
    assert.deepEqual(changedSince(away.objects, back.objects), ["a"]);
    assert.equal(changedSince(first.objects, back.objects), null);
    // An id of a number, which a record keeps first.
    const numbered = applyAll(first, [
      { type: "add-object", object: rect("7"), layer, index: 0 },
    ]).document;
    assert.deepEqual(Object.keys(numbered.objects), ["7", "a", "b"]);
    assert.equal(changedSince(first.objects, numbered.objects), null);
    assert.equal(aheadInOrder("7"), true);
    assert.equal(aheadInOrder("0"), true);
    assert.equal(aheadInOrder("07"), false);
    assert.equal(aheadInOrder("a7"), false);
    assert.equal(aheadInOrder("12345678901"), false);
  });

  it("looks only so many runs back", () => {
    const first = withObjects(rect("a"));
    let document = first;
    for (let run = 0; run < 20; run += 1) {
      document = applyAll(document, [renamed("a", `a${run}`)]).document;
    }
    assert.equal(changedSince(first.objects, document.objects), null);
  });
});

describe("an index of the objects that pass a test", () => {
  it("gives the ids in the order of the record, after each run as a look at all of them would", () => {
    let tested = 0;
    const named = objectIndex((object) => {
      tested += 1;
      return object.name.startsWith("x");
    });
    const first = withObjects(
      rect("a", "x1"),
      rect("b"),
      rect("c", "x2"),
      rect("d"),
    );
    const layer = first.layers[0]?.id as string;
    const all = (document: Document) =>
      Object.values(document.objects)
        .filter((object) => object.name.startsWith("x"))
        .map((object) => object.id);
    assert.deepEqual(named(first.objects), ["a", "c"]);
    assert.equal(tested, 4);
    // Known: no test again.
    assert.equal(named(first.objects), named(first.objects));
    assert.equal(tested, 4);
    // A run that changes one object tests that one.
    const second = applyAll(first, [renamed("c", "plain")]).document;
    assert.deepEqual(named(second.objects), ["a"]);
    assert.equal(tested, 5);
    // Objects added that pass come last, as in the record; one taken away goes.
    const third = applyAll(second, [
      { type: "add-object", object: rect("e", "x3"), layer, index: 0 },
      { type: "add-object", object: rect("f"), layer, index: 0 },
      { type: "remove-object", id: "a" },
    ]).document;
    assert.deepEqual(named(third.objects), all(third));
    assert.deepEqual(named(third.objects), ["e"]);
    // Several runs on, from the last one known.
    const fourth = applyAll(third, [renamed("e", "x4")]).document;
    const fifth = applyAll(fourth, [
      { type: "add-object", object: rect("g", "x5"), layer, index: 0 },
    ]).document;
    tested = 0;
    assert.deepEqual(named(fifth.objects), all(fifth));
    assert.deepEqual(named(fifth.objects), ["e", "g"]);
    assert.equal(tested, 2);
    // An object that was there before and passes now stands where only the whole
    // record tells: all are looked at.
    const sixth = applyAll(fifth, [renamed("b", "x6")]).document;
    tested = 0;
    assert.deepEqual(named(sixth.objects), all(sixth));
    assert.deepEqual(named(sixth.objects), ["b", "e", "g"]);
    // The one changed, then all six.
    assert.equal(tested, 7);
    // So for a record whose order changed, or that no run made.
    const b = sixth.objects.b as DrawObject;
    const seventh = applyAll(sixth, [
      { type: "remove-object", id: "b" },
      { type: "add-object", object: b, layer, index: 0 },
    ]).document;
    assert.deepEqual(named(seventh.objects), all(seventh));
    assert.deepEqual(named(seventh.objects), ["e", "g", "b"]);
    assert.deepEqual(named({ ...seventh.objects }), ["e", "g", "b"]);
  });

  it("looks at all of them where the last one known is too many runs back", () => {
    let tested = 0;
    const named = objectIndex((object) => {
      tested += 1;
      return object.name === "x";
    });
    const first = withObjects(rect("a", "x"), rect("b"));
    named(first.objects);
    let document = first;
    for (let run = 0; run < 20; run += 1) {
      document = applyAll(document, [renamed("b", `b${run}`)]).document;
    }
    tested = 0;
    assert.deepEqual(named(document.objects), ["a"]);
    assert.equal(tested, 2);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contentKey, kept, keptBy, objectKey } from "../src/shared/kept.ts";

describe("what a function gives, kept for its string", () => {
  it("computes each string once, null too, up to so many, then lets the one asked longest ago go", () => {
    const asked: string[] = [];
    const lengthOf = kept((key) => {
      asked.push(key);
      return key === "none" ? null : key.length;
    }, 2);
    assert.equal(lengthOf("abc"), 3);
    assert.equal(lengthOf("abc"), 3);
    assert.equal(lengthOf("none"), null);
    assert.equal(lengthOf("none"), null);
    assert.deepEqual(asked, ["abc", "none"]);
    // "abc" asked again is the newest: a third string lets "none" go, not "abc".
    assert.equal(lengthOf("abc"), 3);
    assert.equal(lengthOf("de"), 2);
    assert.equal(lengthOf("abc"), 3);
    assert.deepEqual(asked, ["abc", "none", "de"]);
    assert.equal(lengthOf("none"), null);
    assert.deepEqual(asked, ["abc", "none", "de", "none"]);
  });
});

describe("what a function gives, kept for what a thing is made of", () => {
  it("computes for a copy of a thing what it gave for the thing, and anew for a changed one", () => {
    const asked: string[] = [];
    const areaOf = keptBy(
      (box: { width: number; height: number }) => contentKey(box),
      (box) => {
        asked.push(`${box.width}x${box.height}`);
        return { area: box.width * box.height };
      },
      2,
    );
    const box = { width: 2, height: 3 };
    const first = areaOf(box);
    assert.deepEqual(first, { area: 6 });
    // A copy, as a worker gets it, is the same thing: the same answer, not worked out again.
    assert.equal(areaOf(structuredClone(box)), first);
    // A changed copy is worked out anew.
    assert.deepEqual(areaOf({ ...box, height: 4 }), { area: 8 });
    assert.deepEqual(asked, ["2x3", "2x4"]);
    // Beyond the most it keeps, the one asked for longest ago goes.
    areaOf({ width: 1, height: 1 });
    assert.notEqual(areaOf(box), first);
    assert.deepEqual(asked, ["2x3", "2x4", "1x1", "2x3"]);
  });

  it("keys a value by what it is made of, -0 apart from 0", () => {
    assert.equal(
      contentKey({ at: [1, 2], name: "a" }),
      contentKey(structuredClone({ at: [1, 2], name: "a" })),
    );
    assert.notEqual(contentKey({ at: [1, 2] }), contentKey({ at: [1, 3] }));
    assert.notEqual(contentKey([0, 1]), contentKey([-0, 1]));
    assert.equal(contentKey(-0), '"-0"');
    assert.equal(contentKey(3), "3");
  });

  it("keeps the key of an object with it, and gives a changed copy its own", () => {
    const object = { id: "a", transform: [1, 0, 0, 1, 0, 0] };
    const key = objectKey(object);
    assert.equal(key, contentKey(object));
    assert.equal(objectKey(object), key);
    assert.equal(objectKey(structuredClone(object)), key);
    assert.notEqual(
      objectKey({ ...object, transform: [1, 0, 0, 1, 5, 0] }),
      key,
    );
  });
});

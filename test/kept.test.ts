import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { kept } from "../src/shared/kept.ts";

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

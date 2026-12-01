import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  MAX_RECENT,
  readRecent,
  recentLabels,
  withoutRecent,
  withRecent,
  writeRecent,
} from "../src/main/recent.ts";

describe("the projects opened last", () => {
  it("put a file at the top once, the newest ten, without regard to case but on Linux", () => {
    assert.deepEqual(withRecent(["a", "b"], "b", "linux"), ["b", "a"]);
    assert.deepEqual(withRecent(["A", "b"], "a", "win32"), ["a", "b"]);
    assert.deepEqual(withRecent(["A", "b"], "a", "linux"), ["a", "A", "b"]);
    const many = Array.from({ length: MAX_RECENT }, (_, at) => `f${at}`);
    assert.deepEqual(withRecent(many, "new", "darwin"), [
      "new",
      ...many.slice(0, MAX_RECENT - 1),
    ]);
    assert.deepEqual(withoutRecent(["a", "b"], "a"), ["b"]);
  });

  it("are kept in a file, which a broken or odd one leaves empty", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-recent-"));
    const file = path.join(folder, "recent.json");
    assert.deepEqual(readRecent(file), []);
    writeRecent(file, ["x.promptline"]);
    assert.equal(readFileSync(file, "utf8"), '[\n  "x.promptline"\n]\n');
    assert.deepEqual(readRecent(file), ["x.promptline"]);
    writeFileSync(file, '{"a": 1}');
    assert.deepEqual(readRecent(file), []);
    writeFileSync(file, '["a", 2, "", "b"]');
    assert.deepEqual(readRecent(file), ["a", "b"]);
  });

  it("are named by their files, with the folder where two share a name", () => {
    const one = path.join("work", "box.promptline");
    const two = path.join("home", "box.promptline");
    assert.deepEqual(
      recentLabels([one, two, path.join("work", "sign.promptline")]),
      [`box.promptline — work`, `box.promptline — home`, "sign.promptline"],
    );
  });
});

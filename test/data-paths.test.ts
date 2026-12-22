import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { dataPaths } from "../src/main/data-paths.ts";

describe("the files of the app's data", () => {
  it("lie in its folder, each under a name of its own, the spending on pictures too", () => {
    const paths = dataPaths(path.resolve("data"));
    assert.equal(
      paths.pictureSpend,
      path.resolve("data", "picture-spend.json"),
    );
    const files = Object.values(paths);
    for (const file of files) {
      assert.equal(path.dirname(file), path.resolve("data"));
    }
    assert.equal(new Set(files).size, files.length);
  });
});

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  digestOf,
  MAX_WRITTEN,
  memoryWritten,
  writtenFiles,
} from "../src/main/written-files.ts";

describe("the files written for xTool Studio", () => {
  it("knows each file by the digest of its design, the same bytes the same digest", () => {
    const bytes = new TextEncoder().encode("project");
    assert.equal(
      digestOf(bytes),
      digestOf(new TextEncoder().encode("project")),
    );
    assert.notEqual(
      digestOf(bytes),
      digestOf(new TextEncoder().encode("other")),
    );
    assert.match(digestOf(bytes), /^[0-9a-f]{64}$/);
  });

  it("holds them in memory alone, the newest last", () => {
    const written = memoryWritten();
    assert.deepEqual(written.entries(), []);
    written.set("/a.xs", "1");
    written.set("/b.xs", "b");
    written.set("/a.xs", "2");
    assert.deepEqual(written.entries(), [
      ["/b.xs", "b"],
      ["/a.xs", "2"],
    ]);
  });

  it("keeps them in a file for the next start, the newest of them", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-written-"));
    const file = path.join(folder, "xtool-files.json");
    const written = writtenFiles(file);
    assert.deepEqual(written.entries(), []);
    written.set("/a.xs", "1");
    assert.deepEqual(writtenFiles(file).entries(), [["/a.xs", "1"]]);
    // Past the most, the oldest go.
    for (let at = 0; at <= MAX_WRITTEN; at += 1) {
      written.set(`/${at}.xs`, String(at));
    }
    const kept = JSON.parse(readFileSync(file, "utf8")) as Record<
      string,
      string
    >;
    assert.equal(Object.keys(kept).length, MAX_WRITTEN);
    assert.equal(kept["/a.xs"], undefined);
    assert.equal(kept[`/${MAX_WRITTEN}.xs`], String(MAX_WRITTEN));
  });

  it("takes a file that is no list, or holds no digests, as an empty list", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-written-"));
    const broken = path.join(folder, "broken.json");
    writeFileSync(broken, "not json");
    assert.deepEqual(writtenFiles(broken).entries(), []);
    const none = path.join(folder, "none.json");
    writeFileSync(none, "null");
    assert.deepEqual(writtenFiles(none).entries(), []);
    const mixed = path.join(folder, "mixed.json");
    writeFileSync(mixed, JSON.stringify({ "/a.xs": 1, "/b.xs": "b" }));
    assert.deepEqual(writtenFiles(mixed).entries(), [["/b.xs", "b"]]);
  });

  it("keeps the list in memory where its file can't be written", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-written-"));
    const written = writtenFiles(path.join(folder, "missing", "list.json"));
    written.set("/a.xs", "1");
    assert.deepEqual(written.entries(), [["/a.xs", "1"]]);
  });
});

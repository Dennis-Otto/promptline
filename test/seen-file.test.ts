import assert from "node:assert/strict";
import { mkdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { SeenFile } from "../src/main/seen-file.ts";
import { tempFolder } from "./temp.ts";

const bytes = (...values: number[]) => new Uint8Array(values);

describe("the file of a project as it was seen last", () => {
  it("is changed once someone else wrote it, not by what was written here", async () => {
    const file = path.join(tempFolder("promptline-seen-"), "Box.promptline");
    writeFileSync(file, bytes(1));
    const seen = new SeenFile();
    // Never seen: nothing is known of it.
    assert.equal(await seen.changed(file), false);
    await seen.read(file);
    assert.equal(await seen.changed(file), false);
    // Only read, it has no checksum: another time counts as a change.
    utimesSync(file, new Date(1), new Date(1));
    assert.equal(await seen.changed(file), true);
    // While it is written here, and once it is.
    let during: boolean | undefined;
    await seen.written(file, bytes(1, 2), async (target, content) => {
      await writeFile(target, content);
      during = await seen.changed(file);
    });
    assert.deepEqual([during, await seen.changed(file)], [false, false]);
    // Another time alone is no change of what was written; other bytes are.
    utimesSync(file, new Date(2), new Date(2));
    assert.equal(await seen.changed(file), false);
    writeFileSync(file, bytes(2, 1));
    assert.equal(await seen.changed(file), true);
  });

  it("has nothing to lose where it is gone, and counts as changed where it can't be read", async () => {
    const file = path.join(tempFolder("promptline-seen-"), "Box.promptline");
    const seen = new SeenFile();
    await seen.written(file, bytes(1), writeFile);
    rmSync(file);
    assert.equal(await seen.changed(file), false);
    // A folder of its name, which no program reads as a file.
    mkdirSync(file);
    assert.equal(await seen.changed(file), true);
  });

  it("stays as it was seen where a save breaks off", async () => {
    const file = path.join(tempFolder("promptline-seen-"), "Box.promptline");
    const seen = new SeenFile();
    await seen.written(file, bytes(1), writeFile);
    await assert.rejects(
      seen.written(file, bytes(2), async () => {
        throw new Error("ENOSPC: no space left on device, write");
      }),
      /ENOSPC/,
    );
    assert.equal(await seen.changed(file), false);
    writeFileSync(file, bytes(3));
    assert.equal(await seen.changed(file), true);
  });
});

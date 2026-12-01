import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { keepRecovery, recoveryFile } from "../src/main/recovery.ts";

describe("the copy for after a crash", () => {
  it("is kept in a file, read back, and dropped", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-recovery-"));
    const file = path.join(folder, "recovery.promptline");
    const store = recoveryFile(file);
    assert.equal(store.load(), null);
    store.save(new Uint8Array([1, 2, 3]));
    assert.deepEqual([...(store.load() ?? [])], [1, 2, 3]);
    store.clear();
    assert.throws(() => readFileSync(file), /ENOENT/);
    store.clear();
    // A folder that is gone keeps no copy, and nothing breaks.
    const lost = recoveryFile(path.join(folder, "gone", "recovery.promptline"));
    lost.save(new Uint8Array([1]));
    assert.equal(lost.load(), null);
  });

  it("is kept while there are changes, and dropped once there are none", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-recovery-"));
    const file = path.join(folder, "recovery.promptline");
    const store = recoveryFile(file);
    keepRecovery({ dirty: true, packed: () => new Uint8Array([9]) }, store);
    assert.deepEqual([...readFileSync(file)], [9]);
    keepRecovery(
      {
        dirty: false,
        packed: () => {
          throw new Error("A project without changes isn't packed.");
        },
      },
      store,
    );
    assert.throws(() => readFileSync(file), /ENOENT/);
  });
});

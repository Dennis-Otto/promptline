import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { recoveryFile, recoveryKeeper } from "../src/main/recovery.ts";
import { tempFolder } from "./temp.ts";

const made = (bytes: number[]) => async () => new Uint8Array(bytes);

describe("the copy for after a crash", () => {
  it("is kept in a file, read back, and dropped", async () => {
    const folder = tempFolder("promptline-recovery-");
    const file = path.join(folder, "recovery.promptline");
    const store = recoveryFile(file);
    assert.equal(store.load(), null);
    await store.save(made([1, 2, 3]));
    assert.deepEqual([...(store.load() ?? [])], [1, 2, 3]);
    // Written beside it first, and nothing of that is left.
    assert.equal(existsSync(`${file}.part`), false);
    store.clear();
    assert.throws(() => readFileSync(file), /ENOENT/);
    store.clear();
    // One that the system doesn't let go, here a folder of its name, breaks nothing.
    const held = path.join(folder, "held.promptline");
    mkdirSync(held);
    recoveryFile(held).clear();
    assert.equal(existsSync(held), true);
    // A folder that is gone keeps no copy, and nothing breaks.
    const lost = recoveryFile(path.join(folder, "gone", "recovery.promptline"));
    await lost.save(made([1]));
    assert.equal(lost.load(), null);
    // Nor does a copy that couldn't be packed.
    await lost.save(async () => {
      throw new Error("The project couldn't be packed.");
    });
    assert.equal(lost.load(), null);
  });

  it("is kept under another name where the user doesn't want it back, or it can't be read whole", async () => {
    const folder = tempFolder("promptline-recovery-");
    const file = path.join(folder, "recovery.promptline");
    const old = path.join(folder, "recovery-old.promptline");
    const store = recoveryFile(file);
    await store.save(made([1]));
    assert.equal(store.setAside(true), old);
    assert.deepEqual([...readFileSync(old), ...readFileSync(file)], [1, 1]);
    await store.save(made([2]));
    assert.equal(store.setAside(), old);
    assert.deepEqual([...readFileSync(old)], [2]);
    assert.equal(store.load(), null);
    // One that can't be moved stays where it is.
    assert.equal(store.setAside(), file);
  });

  it("isn't written once the window dropped it, while it was packed or written", async () => {
    const folder = tempFolder("promptline-recovery-");
    const file = path.join(folder, "recovery.promptline");
    const store = recoveryFile(file);
    // Dropped while it was packed: nothing is written.
    await store.save(async () => {
      store.clear();
      return new Uint8Array([4]);
    });
    assert.equal(existsSync(file), false);
    // Dropped while it was written, which takes the disk longer than a few turns of
    // the promises: what was written goes again.
    await store.save(async () => {
      void (async () => {
        for (let turn = 0; turn < 10; turn += 1) {
          await null;
        }
        store.clear();
      })();
      return new Uint8Array([5]);
    });
    assert.equal(existsSync(file), false);
    assert.equal(existsSync(`${file}.part`), false);
  });

  it("is kept while there are changes, and dropped once there are none", async () => {
    const folder = tempFolder("promptline-recovery-");
    const file = path.join(folder, "recovery.promptline");
    const keep = recoveryKeeper(recoveryFile(file));
    await keep({ dirty: true, packed: made([9]) });
    assert.deepEqual([...readFileSync(file)], [9]);
    await keep({
      dirty: false,
      packed: () => {
        throw new Error("A project without changes isn't packed.");
      },
    });
    assert.throws(() => readFileSync(file), /ENOENT/);
  });

  it("packs no copy again of what the copy on the disk holds", async () => {
    const folder = tempFolder("promptline-recovery-");
    const file = path.join(folder, "recovery.promptline");
    const store = recoveryFile(file);
    const keep = recoveryKeeper(store);
    const document = { name: "the drawing" };
    const chat = { name: "its chat" };
    let packs = 0;
    const project = (parts?: readonly unknown[]) => ({
      dirty: true,
      ...(parts ? { parts } : {}),
      packed: async () => {
        packs += 1;
        return new Uint8Array([packs]);
      },
    });
    await keep(project([document, chat]));
    assert.equal(packs, 1);
    // The same document and chat: the copy stays as it is.
    await keep(project([document, chat]));
    assert.equal(packs, 1);
    // A step made another document, the chat grew, or a tab came with changes.
    await keep(project([{ ...document }, chat]));
    await keep(project([document, { ...chat }]));
    await keep(project([document, chat, document, chat]));
    assert.equal(packs, 4);
    // Without parts, each copy is made.
    await keep(project());
    await keep(project());
    assert.equal(packs, 6);
    // A copy dropped is made again, the same parts or not.
    await keep(project([document, chat]));
    store.clear();
    await keep(project([document, chat]));
    assert.equal(packs, 8);
    assert.deepEqual([...readFileSync(file)], [8]);
    // A copy that couldn't be written is tried again.
    const lost = recoveryKeeper(
      recoveryFile(path.join(folder, "gone", "recovery.promptline")),
    );
    await lost(project([document, chat]));
    await lost(project([document, chat]));
    assert.equal(packs, 10);
    // Once there are no changes, the copy goes, and the next changes make one again.
    await keep({ dirty: false, packed: made([]) });
    assert.equal(existsSync(file), false);
    await keep(project([document, chat]));
    assert.equal(packs, 11);
  });

  it("lets a copy go that is due while the one before is still being kept", async () => {
    const folder = tempFolder("promptline-recovery-");
    const file = path.join(folder, "recovery.promptline");
    const keep = recoveryKeeper(recoveryFile(file));
    let packs = 0;
    let finish: (bytes: Uint8Array) => void = () => {};
    const slow = {
      dirty: true,
      packed: () => {
        packs += 1;
        return new Promise<Uint8Array>((resolve) => {
          finish = resolve;
        });
      },
    };
    const first = keep(slow);
    await keep(slow);
    assert.equal(packs, 1);
    finish(new Uint8Array([7]));
    await first;
    assert.deepEqual([...readFileSync(file)], [7]);
    // Once it is kept, the next one is kept again.
    const second = keep(slow);
    assert.equal(packs, 2);
    finish(new Uint8Array([8]));
    await second;
    assert.deepEqual([...readFileSync(file)], [8]);
  });
});

// The files of the user written whole, or not at all: a project, and the small files of
// the app's data, whose broken ones are put aside.
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { rename } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import {
  filesPutAside,
  PLACE_WAITS,
  READ_TRIES,
  readKept,
  writeNew,
  writeWhole,
  writeWholeSync,
} from "../src/main/write-whole.ts";
import { tempFolder } from "./temp.ts";

const bytes = (text: string) => new TextEncoder().encode(text);
const read = (file: string) => readFileSync(file, "utf8");
const failing = (code: string) =>
  Object.assign(new Error(`${code}: refused`), { code });

describe("a file written whole", () => {
  it("takes the place of the one before in one step, and leaves nothing beside it", async () => {
    const folder = tempFolder("promptline-whole-");
    const file = path.join(folder, "Box.promptline");
    await writeWhole(file, bytes("one"));
    assert.equal(read(file), "one");
    let before = "";
    let beside = "";
    await writeWhole(file, bytes("two"), {
      rename: (from, to) => {
        // The file before is whole until the new one, whole as well, takes its place.
        before = read(to);
        beside = read(from);
        return rename(from, to);
      },
      wait: async () => {},
    });
    assert.deepEqual([before, beside, read(file)], ["one", "two", "two"]);
    assert.deepEqual(readdirSync(folder), ["Box.promptline"]);
  });

  it("keeps the file before where the new one can't be written", async () => {
    const folder = tempFolder("promptline-whole-");
    const file = path.join(folder, "Box.promptline");
    writeFileSync(file, "one");
    await assert.rejects(
      writeWhole(file, bytes("two"), {
        rename: async () => {
          throw failing("ENOSPC");
        },
        wait: async () => {},
      }),
      /ENOSPC/,
    );
    assert.equal(read(file), "one");
    assert.deepEqual(readdirSync(folder), ["Box.promptline"]);
    // A folder that isn't there says so.
    await assert.rejects(
      writeWhole(path.join(folder, "gone", "Box.promptline"), bytes("x")),
      /ENOENT/,
    );
  });

  it("tries again where the system refuses for a moment, and writes in place where it goes on refusing", async () => {
    const folder = tempFolder("promptline-whole-");
    const file = path.join(folder, "Box.promptline");
    writeFileSync(file, "a longer one before");
    let tries = 0;
    const waits: number[] = [];
    const wait = async (ms: number) => {
      waits.push(ms);
    };
    await writeWhole(file, bytes("two"), {
      rename: async (from, to) => {
        tries += 1;
        if (tries < 3) {
          throw failing("EPERM");
        }
        await rename(from, to);
      },
      wait,
    });
    assert.equal(read(file), "two");
    assert.deepEqual(waits, PLACE_WAITS.slice(0, 2));
    writeFileSync(file, "a longer one before");
    waits.length = 0;
    const never = {
      rename: async () => {
        throw failing("EBUSY");
      },
      wait,
    };
    await writeWhole(file, bytes("three"), never);
    assert.equal(read(file), "three");
    assert.deepEqual(waits, PLACE_WAITS);
    assert.deepEqual(readdirSync(folder), ["Box.promptline"]);
    // A new file that can't take its place isn't there to be written in place either.
    await assert.rejects(
      writeWhole(path.join(folder, "New.promptline"), bytes("x"), never),
      /EBUSY/,
    );
    assert.deepEqual(readdirSync(folder), ["Box.promptline"]);
  });

  it("writes the same file one after the other, in the order that it was asked", async () => {
    const file = path.join(tempFolder("promptline-whole-"), "Box.promptline");
    const order: string[] = [];
    const slow = {
      rename: async (from: string, to: string) => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        order.push("one");
        await rename(from, to);
      },
      wait: async () => {},
    };
    const quick = {
      rename: (from: string, to: string) => {
        order.push("two");
        return rename(from, to);
      },
      wait: async () => {},
    };
    await Promise.all([
      writeWhole(file, bytes("one"), slow),
      writeWhole(file, bytes("two"), quick),
    ]);
    assert.deepEqual(order, ["one", "two"]);
    assert.equal(read(file), "two");
    // One that failed holds up none after it.
    const failed = writeWhole(file, bytes("three"), {
      rename: async () => {
        throw failing("EIO");
      },
      wait: async () => {},
    });
    const after = writeWhole(file, bytes("four"));
    await assert.rejects(failed, /EIO/);
    await after;
    assert.equal(read(file), "four");
  });

  it("writes the file that a link names, not the link", async (test) => {
    const folder = tempFolder("promptline-whole-");
    mkdirSync(path.join(folder, "real"));
    const real = path.join(folder, "real", "Box.promptline");
    const link = path.join(folder, "Box.promptline");
    writeFileSync(real, "one");
    try {
      symlinkSync(real, link);
    } catch {
      test.skip("this system lets the user make no link");
      return;
    }
    await writeWhole(link, bytes("two"));
    assert.equal(read(real), "two");
  });
});

describe("a new file", () => {
  it("is written whole or not at all, and never over one that is there", async () => {
    const file = path.join(tempFolder("promptline-new-"), "Box.xs");
    await writeNew(file, new Uint8Array([1, 2]));
    assert.deepEqual([...readFileSync(file)], [1, 2]);
    await assert.rejects(writeNew(file, new Uint8Array([3])), {
      code: "EEXIST",
    });
    assert.deepEqual([...readFileSync(file)], [1, 2]);
    // Broken off once it is there, as on a full disk: here by what can't be written.
    const broken = path.join(path.dirname(file), "Broken.xs");
    await assert.rejects(writeNew(broken, 42 as unknown as Uint8Array));
    assert.equal(existsSync(broken), false);
  });
});

describe("a small file of the app's data", () => {
  it("is written whole, and in place where nothing may take its place", () => {
    const folder = tempFolder("promptline-whole-");
    const file = path.join(folder, "settings.json");
    writeWholeSync(file, "one");
    writeWholeSync(file, "two");
    assert.equal(read(file), "two");
    let tries = 0;
    writeWholeSync(file, "three", () => {
      tries += 1;
      throw failing("EPERM");
    });
    assert.equal(tries, 4);
    assert.equal(read(file), "three");
    assert.throws(
      () =>
        writeWholeSync(file, "four", () => {
          throw failing("ENOSPC");
        }),
      /ENOSPC/,
    );
    assert.equal(read(file), "three");
    assert.deepEqual(readdirSync(folder), ["settings.json"]);
  });

  it("is put aside where it is broken, so that the next change doesn't write over it", () => {
    const folder = tempFolder("promptline-whole-");
    const file = path.join(folder, "materials.json");
    const parse = (text: string) => JSON.parse(text) as unknown;
    filesPutAside();
    assert.deepEqual(readKept(file, parse, []), []);
    writeFileSync(file, "[1]");
    assert.deepEqual(readKept(file, parse, []), [1]);
    assert.deepEqual(filesPutAside(), []);
    // Cut off as a power cut leaves it.
    writeFileSync(file, '["my own mater');
    const at = () => new Date("2026-12-22T09:15:30.000Z");
    assert.deepEqual(readKept(file, parse, [], at), []);
    writeWholeSync(file, "[]");
    const aside = "materials.json.broken-2026-12-22T09-15-30";
    assert.equal(read(path.join(folder, aside)), '["my own mater');
    // The window hears of it once.
    assert.deepEqual(filesPutAside(), [aside]);
    assert.deepEqual(filesPutAside(), []);
  });

  it("is read once whoever holds it for a moment lets go, rather than taken as empty", () => {
    const folder = tempFolder("promptline-whole-");
    const file = path.join(folder, "materials.json");
    writeFileSync(file, '["my own material"]');
    let tries = 0;
    const held = (until: number) => (name: string) => {
      tries += 1;
      if (tries < until) {
        throw failing("EBUSY");
      }
      return read(name);
    };
    const parse = (text: string) => JSON.parse(text) as unknown;
    assert.deepEqual(readKept(file, parse, [], undefined, held(4)), [
      "my own material",
    ]);
    assert.equal(tries, 4);
    assert.deepEqual(filesPutAside(), []);
    // One that stays held is put aside where it lets itself be moved, as a broken one.
    tries = 0;
    assert.deepEqual(
      readKept(file, parse, [], undefined, held(READ_TRIES + 1)),
      [],
    );
    assert.equal(tries, READ_TRIES);
    assert.match(filesPutAside().join(), /^materials\.json\.broken-20/);
    // A file that isn't there is no reason to wait.
    tries = 0;
    const none = (): string => {
      tries += 1;
      throw failing("ENOENT");
    };
    assert.deepEqual(readKept(file, parse, [], undefined, none), []);
    assert.equal(tries, 1);
  });

  it("goes on without a broken one that can't be moved", () => {
    const folder = tempFolder("promptline-whole-");
    const file = path.join(folder, "recipes.json");
    writeFileSync(file, "{");
    assert.equal(
      readKept(file, (text) => JSON.parse(text), "none"),
      "none",
    );
    assert.match(filesPutAside().join(), /^recipes\.json\.broken-20/);
    writeFileSync(file, "{");
    const at = () => new Date("2026-12-22T09:15:30.000Z");
    // A folder that holds something already has the name.
    const taken = path.join(folder, "recipes.json.broken-2026-12-22T09-15-30");
    mkdirSync(path.join(taken, "full"), { recursive: true });
    assert.equal(
      readKept(file, (text) => JSON.parse(text), "none", at),
      "none",
    );
    assert.deepEqual(filesPutAside(), []);
    assert.ok(existsSync(file));
  });
});

import assert from "node:assert/strict";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { DrawnNameStore, MAX_FAMILIES } from "../src/main/drawn-names.ts";
import {
  type LetteredOutline,
  outlineOfName,
  withDrafts,
} from "../src/shared/document/drawn-names.ts";
import { transformedPath } from "../src/shared/document/path-data.ts";
import { MARKED, SIGN } from "./lettering-fixtures.ts";
import { tempFolder } from "./temp.ts";

const ANNA = SIGN.replaceAll("55", "54");
const design: LetteredOutline = { d: SIGN, lettering: MARKED };

/** A sign of its own for each number, all built alike. */
const signOf = (at: number): LetteredOutline => ({
  d: SIGN.replaceAll("35", `${20 + at / 10}`),
  lettering: MARKED,
});

const anna = { drafts: [{ d: ANNA, pieces: 1 }], text: "Anna" };

/** A store in a folder, with ids and a clock that count on. */
function storeIn(folder: string | null, from = 0) {
  let clock = from;
  let count = from;
  return new DrawnNameStore(
    folder,
    () => {
      clock += 1;
      return clock * 1000;
    },
    () => {
      count += 1;
      return `design-${count}`;
    },
  );
}

describe("the names drawn into designs", () => {
  it("are there again after a start of the app, for the design in any size", () => {
    const folder = path.join(tempFolder("names"), "drawn-names");
    const store = storeIn(folder);
    assert.equal(store.find(design), null);
    const family = store.of(design);
    assert.equal(store.get(family.id), undefined);
    store.put(withDrafts(family, anna.text, anna.drafts));
    assert.deepEqual(readdirSync(folder), ["design-1.json"]);
    const later = storeIn(folder, 10);
    const larger = transformedPath(SIGN, [2, 0, 0, 2, 5, 5]) as string;
    const found = later.find({ d: larger, lettering: MARKED });
    assert.equal(found?.id, "design-1");
    assert.equal(outlineOfName(later.of(design), "Anna")?.d, ANNA);
    // Also for one of the pieces that were made of it.
    const piece = { d: ANNA, lettering: { ...MARKED, text: "Anna" } };
    assert.equal(storeIn(folder, 20).find(piece)?.id, "design-1");
    assert.equal(later.get("design-1")?.names.length, 1);
    // Another design with an outline that is built alike has none.
    assert.equal(later.find(signOf(3)), null);
  });

  it("take a name that was drawn by itself", () => {
    const store = storeIn(null);
    store.keep(design, { ...anna, before: 1, seconds: 9 });
    assert.equal(outlineOfName(store.of(design), "Anna")?.d, ANNA);
    assert.equal(store.of(design).base.pieces, 1);
  });

  it("go without files that are broken or none of theirs", () => {
    const folder = tempFolder("names");
    writeFileSync(path.join(folder, "broken.json"), "{");
    writeFileSync(path.join(folder, "empty.json"), "{}");
    writeFileSync(path.join(folder, "note.txt"), "x");
    const store = storeIn(folder);
    assert.equal(store.find(design), null);
    store.put(store.of(design));
    // A file that went meanwhile holds no names either.
    const later = storeIn(folder, 10);
    assert.equal(later.find(signOf(2)), null);
    writeFileSync(path.join(folder, "design-1.json"), "gone");
    assert.equal(later.find(design), null);
  });

  it("stay in memory where they can't be written", () => {
    const folder = path.join(tempFolder("names"), "drawn-names");
    writeFileSync(folder, "a file where the folder should be");
    const store = storeIn(folder);
    store.put(withDrafts(store.of(design), anna.text, anna.drafts));
    assert.equal(outlineOfName(store.of(design), "Anna")?.d, ANNA);
    assert.equal(
      readFileSync(folder, "utf8"),
      "a file where the folder should be",
    );
  });

  it("go for the design that no list used for longest, once there are too many", () => {
    const folder = tempFolder("names");
    mkdirSync(folder, { recursive: true });
    const first = storeIn(folder);
    for (let at = 0; at < MAX_FAMILIES; at += 1) {
      first.put(first.of(signOf(at)));
      const file = path.join(folder, `design-${at + 1}.json`);
      utimesSync(file, at + 1, at + 1);
    }
    const store = storeIn(folder, 1000);
    // The oldest is used again, so the next one goes.
    store.put(store.of(signOf(0)));
    store.put(store.of(signOf(MAX_FAMILIES)));
    assert.equal(readdirSync(folder).length, MAX_FAMILIES);
    assert.equal(store.find(signOf(1)), null);
    assert.equal(store.find(signOf(0))?.id, "design-1");
    assert.equal(readdirSync(folder).includes("design-2.json"), false);
    const memory = storeIn(null);
    for (let at = 0; at <= MAX_FAMILIES; at += 1) {
      memory.put(memory.of(signOf(at)));
    }
    assert.equal(memory.find(signOf(0)), null);
  });
});

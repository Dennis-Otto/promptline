import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { RecordStore, Shelves } from "../src/main/library/record-store.ts";
import {
  BROKEN_FOR,
  entryName,
  LibrarySync,
  MARKER,
  MAX_ASIDE,
} from "../src/main/library/sync.ts";
import {
  apart,
  distinctNames,
  type Entry,
  entryFrom,
  entryText,
  isEntryId,
  isKnownTime,
  isNewerEntry,
  MAX_PAST,
  nextVersion,
  unknownTime,
} from "../src/shared/library/entries.ts";
import type { SharedLibraryState } from "../src/shared/library/shared-library.ts";
import { tempFolder } from "./temp.ts";

interface Cup {
  readonly id: string;
  readonly name: string;
  readonly size: number;
}

/** A record of the tests: a cup with a name and a size. */
const cupFrom = (raw: unknown): Cup | null => {
  const { id, name, size } = (raw ?? {}) as Record<string, unknown>;
  return typeof id === "string" &&
    typeof name === "string" &&
    typeof size === "number"
    ? { id, name, size }
    : null;
};

/** One clock for all computers of a test, each look at it a moment later. */
function clock() {
  let time = 1_000_000;
  return () => {
    time += 10;
    return time;
  };
}

/** A computer of the user: its shelf of cups and its sharing, with its own data. */
function computer(
  now: () => number,
  data = tempFolder("promptline-pc-"),
  { from = cupFrom, app = "1.0.0" } = {},
) {
  const cups = new RecordStore<Cup>("blanks", path.join(data, "cups"), from);
  const heard: SharedLibraryState[] = [];
  const sync = new LibrarySync({
    file: path.join(data, "sharing.json"),
    aside: path.join(data, "aside"),
    sources: () => [cups],
    now,
    app,
    heard: (state) => heard.push(state),
  });
  cups.onChange(() => sync.note());
  const names = () =>
    cups
      .list()
      .map((cup) => `${cup.name} ${cup.size}`)
      .sort();
  return { data, cups, sync, heard, names };
}

const mug = { id: "mug", name: "Mug", size: 80 };
const glass = { id: "glass", name: "Glass", size: 65 };

test("what two computers have goes together, whichever begins", async () => {
  const now = clock();
  const folder = path.join(tempFolder("promptline-cloud-"), "library");
  const one = computer(now);
  const two = computer(now);
  one.cups.save(mug);
  two.cups.save(glass);
  await one.sync.join(folder);
  assert.equal(one.sync.view().state, "ready");
  assert.deepEqual(readdirSync(path.join(folder, "blanks")), ["mug.json"]);
  await two.sync.join(folder);
  await one.sync.sync();
  assert.deepEqual(one.names(), ["Glass 65", "Mug 80"]);
  assert.deepEqual(two.names(), ["Glass 65", "Mug 80"]);
  assert.deepEqual(one.sync.view().counts, { blanks: 2 });
  assert.deepEqual(one.sync.view().aside, []);
  assert.equal(one.sync.folder, folder);
  // Both are the same: nothing moves, and no one hears of it again.
  const before = one.heard.length;
  await one.sync.sync();
  assert.equal(one.heard.length, before);
});

test("a change and a deletion reach the other computer, and nothing comes back", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  const two = computer(now);
  one.cups.save(mug);
  one.cups.save(glass);
  await one.sync.join(folder);
  await two.sync.join(folder);
  two.cups.save({ ...mug, size: 82 });
  two.cups.remove("glass");
  await two.sync.sync();
  await one.sync.sync();
  assert.deepEqual(one.names(), ["Mug 82"]);
  await one.sync.sync();
  await two.sync.sync();
  assert.deepEqual(two.names(), ["Mug 82"]);
  // One who saw the other's version replaces it without a word.
  assert.deepEqual(one.sync.view().aside, []);
  // What was deleted can come again, under the same id.
  one.cups.save({ ...glass, size: 66 });
  await one.sync.sync();
  await two.sync.sync();
  assert.deepEqual(two.names(), ["Glass 66", "Mug 82"]);
});

test("of two changes made apart the later one holds, and the other is kept aside", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  const two = computer(now);
  one.cups.save(mug);
  await one.sync.join(folder);
  await two.sync.join(folder);
  // Both change it on the way, without the folder.
  one.cups.save({ ...mug, size: 90 });
  two.cups.save({ ...mug, size: 95 });
  await two.sync.sync();
  await one.sync.sync();
  assert.deepEqual(one.names(), ["Mug 95"]);
  const [aside] = one.sync.view().aside;
  assert.deepEqual(aside?.name, { en: "Mug", de: "Mug" });
  assert.equal(aside?.shelf, "blanks");
  await two.sync.sync();
  assert.deepEqual(two.sync.view().aside, []);
  // Taken back, it holds on both.
  assert.equal(await one.sync.takeBack(aside?.file ?? ""), true);
  assert.deepEqual(one.names(), ["Mug 90"]);
  assert.deepEqual(one.sync.view().aside, []);
  await two.sync.sync();
  assert.deepEqual(two.names(), ["Mug 90"]);
  assert.equal(await one.sync.takeBack(aside?.file ?? ""), false);
  assert.equal(await one.sync.takeBack("../sharing.json"), false);
});

test("a later change here puts the other's aside, where neither knew of it", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  const two = computer(now);
  one.cups.save(mug);
  await one.sync.join(folder);
  await two.sync.join(folder);
  two.cups.save({ ...mug, size: 95 });
  one.cups.save({ ...mug, size: 90 });
  await two.sync.sync();
  await one.sync.sync();
  assert.deepEqual(one.names(), ["Mug 90"]);
  const [aside] = one.sync.view().aside;
  assert.ok(aside);
  one.sync.forget(aside.file);
  one.sync.forget("no-such-file");
  assert.deepEqual(one.sync.view().aside, []);
  await two.sync.sync();
  assert.deepEqual(two.names(), ["Mug 90"]);
});

test("the same change on both is no clash", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  const two = computer(now);
  one.cups.save(mug);
  two.cups.save(mug);
  await one.sync.join(folder);
  await two.sync.join(folder);
  one.cups.save({ ...mug, size: 90 });
  two.cups.save({ ...mug, size: 90 });
  await one.sync.sync();
  await two.sync.sync();
  await one.sync.sync();
  assert.deepEqual(one.sync.view().aside, []);
  assert.deepEqual(two.sync.view().aside, []);
  // Deleted on both alike.
  one.cups.remove("mug");
  two.cups.remove("mug");
  await two.sync.sync();
  await one.sync.sync();
  await two.sync.sync();
  assert.deepEqual([...one.names(), ...two.names()], []);
});

test("as both meet, the folder's version comes first, and this computer's is kept aside", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  const two = computer(now);
  one.cups.save(mug);
  one.cups.save(glass);
  await one.sync.join(folder);
  one.cups.remove("glass");
  await one.sync.sync();
  two.cups.save({ ...mug, size: 70 });
  two.cups.save(glass);
  await two.sync.join(folder);
  // The glass that the first one deleted was another one: it stays.
  assert.deepEqual(two.names(), ["Glass 65", "Mug 80"]);
  assert.equal(two.sync.view().aside.length, 1);
  await one.sync.sync();
  assert.deepEqual(one.names(), ["Glass 65", "Mug 80"]);
});

test("a deletion that didn't know of a change keeps the change aside", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  const two = computer(now);
  one.cups.save(mug);
  await one.sync.join(folder);
  await two.sync.join(folder);
  two.cups.save({ ...mug, size: 95 });
  one.cups.remove("mug");
  await one.sync.sync();
  await two.sync.sync();
  assert.deepEqual(two.names(), []);
  assert.equal(two.sync.view().aside.length, 1);
  // And where the change comes into the folder first, the deletion keeps it too.
  const [aside] = two.sync.view().aside;
  await two.sync.takeBack(aside?.file ?? "");
  await one.sync.sync();
  assert.deepEqual(one.names(), ["Mug 95"]);
  two.cups.save({ ...mug, size: 96 });
  one.cups.remove("mug");
  await two.sync.sync();
  await one.sync.sync();
  assert.deepEqual(one.names(), []);
  assert.equal(one.sync.view().aside.length, 1);
});

test("without the folder everything goes on, and is brought together once it is back", async () => {
  const now = clock();
  const cloud = tempFolder("promptline-cloud-");
  const folder = path.join(cloud, "library");
  const one = computer(now);
  one.cups.save(mug);
  await one.sync.join(folder);
  renameSync(folder, path.join(cloud, "away"));
  one.cups.save(glass);
  one.cups.remove("mug");
  await one.sync.sync();
  assert.equal(one.sync.view().state, "missing");
  assert.deepEqual(one.names(), ["Glass 65"]);
  renameSync(path.join(cloud, "away"), folder);
  await one.sync.sync();
  assert.equal(one.sync.view().state, "ready");
  const two = computer(now);
  await two.sync.join(folder);
  assert.deepEqual(two.names(), ["Glass 65"]);
});

test("files that are only missing delete nothing, neither in the folder nor here", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  one.cups.save(mug);
  one.cups.save(glass);
  await one.sync.join(folder);
  // The service hasn't brought the files yet.
  rmSync(path.join(folder, "blanks"), { recursive: true });
  await one.sync.sync();
  assert.deepEqual(one.names(), ["Glass 65", "Mug 80"]);
  assert.equal(readdirSync(path.join(folder, "blanks")).length, 2);
  // The data of this computer is lost while Promptline doesn't run.
  rmSync(path.join(one.data, "cups"), { recursive: true });
  const again = computer(now, one.data);
  assert.equal(again.sync.view().state, "waiting");
  await again.sync.sync();
  assert.deepEqual(again.names(), ["Glass 65", "Mug 80"]);
});

test("what was deleted without the folder stays deleted after a new start", async () => {
  const now = clock();
  const cloud = tempFolder("promptline-cloud-");
  const folder = path.join(cloud, "library");
  const one = computer(now);
  one.cups.save(mug);
  await one.sync.join(folder);
  renameSync(folder, path.join(cloud, "away"));
  await one.sync.sync();
  one.cups.remove("mug");
  renameSync(path.join(cloud, "away"), folder);
  const again = computer(now, one.data);
  await again.sync.sync();
  assert.deepEqual(again.names(), []);
  assert.match(
    readFileSync(path.join(folder, "blanks", "mug.json"), "utf8"),
    /"deleted":true/,
  );
});

test("a copy that the service made of a file written twice is one more version", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  one.cups.save(mug);
  await one.sync.join(folder);
  one.cups.save(glass);
  await one.sync.sync();
  const cups = path.join(folder, "blanks");
  const entry = (id: string, size: number, changed: number): Entry => ({
    shelf: "blanks",
    id,
    changed,
    past: [],
    deleted: false,
    value: { id, name: id, size },
  });
  // A later one of the mug, an earlier one of the glass, and one that is gone.
  writeFileSync(
    path.join(cups, "mug (conflicted copy 2026-12-27 053800).json"),
    entryText(entry("mug", 85, now() + 1000)),
  );
  writeFileSync(
    path.join(cups, "glass (conflicted copy 2026-12-27 053801).json"),
    entryText(entry("glass", 60, 5)),
  );
  writeFileSync(
    path.join(cups, "glass (conflicted copy 2026-12-27 053802).json"),
    entryText({ ...entry("glass", 0, 4), deleted: true }),
  );
  await one.sync.sync();
  assert.deepEqual(one.names(), ["Glass 65", "mug 85"]);
  assert.deepEqual(readdirSync(cups).sort(), ["glass.json", "mug.json"]);
  assert.match(readFileSync(path.join(cups, "mug.json"), "utf8"), /85/);
  // The glass that lost, and the mug that this computer had.
  assert.equal(one.sync.view().aside.length, 2);
});

test("a copy that says the same, or that this computer's change is newer than, goes without a word", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  one.cups.save(mug);
  await one.sync.join(folder);
  const cups = path.join(folder, "blanks");
  const text = readFileSync(path.join(cups, "mug.json"), "utf8");
  writeFileSync(path.join(cups, "mug (Konfliktkopie).json"), text);
  one.cups.save({ ...mug, size: 81 });
  await one.sync.sync();
  assert.deepEqual(readdirSync(cups), ["mug.json"]);
  assert.match(readFileSync(path.join(cups, "mug.json"), "utf8"), /81/);
  assert.deepEqual(one.sync.view().aside, []);
});

test("files of another kind and broken ones are left alone", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  one.cups.save(mug);
  await one.sync.join(folder);
  const cups = path.join(folder, "blanks");
  writeFileSync(path.join(cups, "half.json"), '{"format":"promptline-en');
  writeFileSync(path.join(cups, "notes.txt"), "Muster");
  writeFileSync(path.join(cups, "other.json"), '{"format":"other"}');
  mkdirSync(path.join(cups, "folder.json"));
  // A link to nothing stands for a file that goes between the list and the look.
  symlinkSync(
    path.join(cups, "none"),
    path.join(cups, "gone.json"),
    "junction",
  );
  await one.sync.sync();
  assert.equal(one.sync.view().state, "ready");
  assert.deepEqual(one.names(), ["Mug 80"]);
  assert.equal(readdirSync(cups).length, 6);
});

test("an entry of a newer Promptline waits, and an update takes it", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  await one.sync.join(folder);
  mkdirSync(path.join(folder, "blanks"));
  const file = path.join(folder, "blanks", "new.json");
  const text = entryText({
    shelf: "blanks",
    id: "new",
    changed: now(),
    past: [],
    deleted: false,
    value: { id: "new", label: "Muster", width: 3 },
  });
  writeFileSync(file, text);
  await one.sync.sync();
  await one.sync.sync();
  assert.deepEqual(one.names(), []);
  // What it can't read, it doesn't write over.
  assert.equal(readFileSync(file, "utf8"), text);
  const updated = new RecordStore(
    "blanks",
    path.join(one.data, "cups"),
    (raw) => {
      const { id, label } = raw as { id: string; label: string };
      return { id, label };
    },
  );
  const sync = new LibrarySync({
    file: path.join(one.data, "sharing.json"),
    aside: null,
    sources: () => [updated],
    now,
  });
  await sync.sync();
  assert.deepEqual(updated.list(), [{ id: "new", label: "Muster" }]);
  // It leaves a part of it out, which is no change of the user.
  await sync.sync();
  assert.equal(readFileSync(file, "utf8"), text);
});

test("a folder of a newer Promptline and one without a readable mark change nothing", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  one.cups.save(mug);
  await one.sync.join(folder);
  writeFileSync(path.join(folder, MARKER), '{"version":2}');
  one.cups.save(glass);
  await one.sync.sync();
  assert.equal(one.sync.view().state, "newer");
  assert.equal(existsSync(path.join(folder, "blanks", "glass.json")), false);
  writeFileSync(path.join(folder, MARKER), "{");
  await one.sync.sync();
  assert.equal(one.sync.view().state, "refused");
});

test("sharing ends without a loss, and nothing is noted without it", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  assert.equal(one.sync.view().state, "off");
  one.cups.save(mug);
  await one.sync.sync();
  assert.deepEqual(one.heard, []);
  await one.sync.join(folder);
  await one.sync.leave();
  assert.deepEqual(one.sync.view(), {
    state: "off",
    folder: null,
    at: null,
    counts: {},
    aside: [],
  });
  assert.deepEqual(one.names(), ["Mug 80"]);
  assert.ok(existsSync(path.join(folder, "blanks", "mug.json")));
  one.cups.remove("mug");
  await one.sync.sync();
  assert.ok(existsSync(path.join(folder, "blanks", "mug.json")));
});

test("one that is asked for while it runs comes right after", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  await one.sync.join(folder);
  const first = one.sync.sync();
  one.cups.save(mug);
  await Promise.all([first, one.sync.sync()]);
  assert.ok(existsSync(path.join(folder, "blanks", "mug.json")));
});

test("only so many versions are kept aside, the newest of them", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  const two = computer(now);
  for (let at = 0; at < MAX_ASIDE + 3; at += 1) {
    one.cups.save({ id: `cup-${at}`, name: `Cup ${at}`, size: 1 });
    two.cups.save({ id: `cup-${at}`, name: `Cup ${at}`, size: 2 });
  }
  await one.sync.join(folder);
  await two.sync.join(folder);
  assert.equal(two.sync.view().aside.length, MAX_ASIDE);
  // A file that broke, or went, is no version; nor is one of another shelf's name.
  const aside = path.join(two.data, "aside");
  const [first, second] = two.sync.view().aside;
  const third = computer(now, two.data);
  writeFileSync(path.join(aside, first?.file ?? ""), "{");
  writeFileSync(path.join(aside, "nothing.cup.12.json"), "{}");
  mkdirSync(path.join(aside, "blanks.folder.12.json"));
  assert.equal(third.sync.view().aside.length, MAX_ASIDE - 1);
  assert.equal(await third.sync.takeBack(first?.file ?? ""), false);
  assert.ok(second);
});

test("a shelf that isn't open is left alone, and no place for the versions keeps none", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  const cups = new RecordStore<Cup>("blanks", null, cupFrom);
  const sync = new LibrarySync({
    file: null,
    aside: null,
    sources: () => [cups],
    now,
  });
  one.cups.save(mug);
  await one.sync.join(folder);
  cups.save({ ...mug, size: 70 });
  mkdirSync(path.join(folder, "orders"));
  writeFileSync(path.join(folder, "orders", "a.json"), "{}");
  await sync.join(folder);
  assert.deepEqual(cups.list(), [mug]);
  assert.deepEqual(sync.view().aside, []);
  assert.equal(await sync.takeBack("blanks.mug.1.json"), false);
});

test("what Promptline only starts with is no entry until the user changes it", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  /** A computer with a rate that starts at 40. */
  const priced = () => {
    let rate = 40;
    const sync: LibrarySync = new LibrarySync({
      file: null,
      aside: null,
      sources: () => [
        {
          shelf: "settings",
          marks: () => new Map([["rate", String(rate)]]),
          value: () => ({ is: rate }),
          take: (changes) => {
            rate = (changes.get("rate") as { is: number }).is;
          },
          untouched: () => rate === 40,
        },
      ],
      now,
    });
    return {
      sync,
      rate: () => rate,
      set: (value: number) => {
        rate = value;
      },
    };
  };
  const one = priced();
  const two = priced();
  await one.sync.join(folder);
  assert.equal(existsSync(path.join(folder, "settings")), false);
  assert.deepEqual(one.sync.view().counts, { settings: 0 });
  one.set(55);
  await one.sync.sync();
  await two.sync.join(folder);
  assert.equal(two.rate(), 55);
  assert.deepEqual(two.sync.view().counts, { settings: 1 });
  // Set back to what it starts with, it is a change as any other.
  two.set(40);
  await two.sync.sync();
  await one.sync.sync();
  assert.equal(one.rate(), 40);
});

test("a file of the memory that is broken, or holds no folder, shares nothing", () => {
  const data = tempFolder("promptline-pc-");
  for (const text of ["null", '{"folder":""}', '{"folder":7}']) {
    writeFileSync(path.join(data, "sharing.json"), text);
    assert.equal(computer(clock(), data).sync.folder, null);
  }
  writeFileSync(path.join(data, "sharing.json"), '{"folder":"X:/none"}');
  assert.equal(computer(clock(), data).sync.folder, "X:/none");
});

test("the clock of the app itself says when both were brought together", async () => {
  const cups = new RecordStore<Cup>("blanks", null, cupFrom);
  const sync = new LibrarySync({
    file: null,
    aside: null,
    sources: () => [cups],
  });
  const before = Date.now();
  await sync.join(tempFolder("promptline-cloud-"));
  assert.ok((sync.view().at as number) >= before);
});

test("a record that goes while both are brought together, and one that can't be read here", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const values = new Map<string, unknown>([["broken", undefined]]);
  const sync = new LibrarySync({
    file: null,
    aside: null,
    sources: () => [
      {
        shelf: "templates",
        marks: () => new Map([...values.keys()].map((id) => [id, "x"])),
        value: (id) => values.get(id),
        take: () => {},
      },
    ],
    now,
  });
  await sync.join(folder);
  assert.equal(existsSync(path.join(folder, "templates")), false);
  // Known by then, and broken after.
  values.set("later", { name: "Muster" });
  await sync.sync();
  assert.deepEqual(readdirSync(path.join(folder, "templates")), ["later.json"]);
  values.set("later", undefined);
  rmSync(path.join(folder, "templates", "later.json"));
  await sync.sync();
  assert.deepEqual(readdirSync(path.join(folder, "templates")), []);
});

test("the shelf of records keeps each in a file of its own and puts a broken one aside", () => {
  const folder = path.join(tempFolder("promptline-shelf-"), "cups");
  const cups = new RecordStore<Cup>("blanks", folder, cupFrom);
  assert.deepEqual(cups.list(), []);
  assert.equal(cups.remove("mug"), false);
  cups.save(mug);
  cups.save(glass);
  assert.deepEqual(cups.find("mug"), mug);
  assert.throws(() => cups.save({ id: "mug" }), /wrong or missing value/);
  assert.throws(() => cups.save({ ...mug, id: "../x" }), /wrong or missing/);
  writeFileSync(path.join(folder, "broken.json"), "{");
  writeFileSync(path.join(folder, "none.json"), "{}");
  writeFileSync(path.join(folder, "other.json"), JSON.stringify(mug));
  writeFileSync(path.join(folder, "a b.json"), JSON.stringify(mug));
  const again = new RecordStore<Cup>("blanks", folder, cupFrom);
  assert.deepEqual(
    again.list().map((cup) => cup.id),
    ["glass", "mug"],
  );
  assert.ok(
    readdirSync(folder).some((name) => name.startsWith("broken.json.broken-")),
  );
  assert.equal(again.remove("mug"), true);
  assert.equal(existsSync(path.join(folder, "mug.json")), false);
});

test("everyone gets the same shelf, and hears of a change of any", () => {
  const folder = tempFolder("promptline-shelves-");
  const shelves = new Shelves(folder);
  let heard = 0;
  shelves.onChange(() => {
    heard += 1;
  });
  const cups = shelves.open("blanks", cupFrom);
  assert.equal(shelves.open("blanks", cupFrom), cups);
  cups.save(mug);
  assert.equal(heard, 1);
  assert.deepEqual(shelves.sources(), [cups]);
  assert.ok(existsSync(path.join(folder, "blanks", "mug.json")));
  const memory = new Shelves(null).open("orders", cupFrom);
  memory.save(mug);
  assert.equal(memory.remove("mug"), true);
});

test("an entry goes through its file whole, and a wrong one is none", () => {
  const entry: Entry = {
    shelf: "orders",
    id: "a-1",
    changed: 12.5,
    past: [3, 4],
    deleted: false,
    value: { name: "Muster" },
  };
  assert.deepEqual(entryFrom("orders", entryText(entry)), entry);
  const gone = { ...entry, deleted: true, value: undefined };
  assert.deepEqual(entryFrom("orders", entryText(gone)), gone);
  assert.equal(entryFrom("blanks", entryText(entry)), null);
  const raw = JSON.parse(entryText(entry)) as Record<string, unknown>;
  for (const wrong of [
    null,
    { ...raw, format: "x" },
    { ...raw, version: 2 },
    { ...raw, id: "../a" },
    { ...raw, changed: 0 },
    { ...raw, changed: "1" },
    { ...raw, value: undefined },
    { ...raw, value: null },
  ]) {
    assert.equal(entryFrom("orders", JSON.stringify(wrong)), null);
  }
  assert.deepEqual(
    entryFrom("orders", JSON.stringify({ ...raw, past: "x" }))?.past,
    [],
  );
  assert.equal(isEntryId("a".repeat(81)), false);
  assert.equal(isEntryId(7), false);
});

test("a version is later than the one before it, whatever the clock says", () => {
  assert.deepEqual(nextVersion(undefined, 5), { changed: 5, past: [] });
  assert.deepEqual(nextVersion({ changed: 9, past: [2] }, 5), {
    changed: 10,
    past: [2, 9],
  });
  // Two computers whose clocks are both behind go on from the same version: each with
  // the part of a ms of its own clock, so that they never come to the same time.
  assert.equal(nextVersion({ changed: 9, past: [] }, 5.25).changed, 10.25);
  assert.equal(nextVersion({ changed: 9, past: [] }, 6.5).changed, 10.5);
  let version = nextVersion(undefined, 1);
  for (let at = 0; at < MAX_PAST + 5; at += 1) {
    version = nextVersion(version, 0);
  }
  assert.equal(version.past.length, MAX_PAST);
  assert.equal(apart(version, { changed: version.changed, past: [] }), false);
  assert.equal(
    apart(version, { changed: version.changed - 1, past: [] }),
    false,
  );
  assert.equal(apart(version, { changed: 1, past: [] }), true);
});

test("two of one name get names of their own, the same on every computer", () => {
  const one = [
    { id: "b", name: "Sign" },
    { id: "a", name: "sign" },
    { id: "c", name: "Sign (2)" },
    { id: "d", name: "SIGN" },
    { id: "e", name: "Tag" },
  ];
  const renamed = [
    ["b", "Sign (3)"],
    ["d", "SIGN (4)"],
  ];
  assert.deepEqual([...distinctNames(one, 60)], renamed);
  assert.deepEqual([...distinctNames([...one].reverse(), 60)], renamed);
  assert.deepEqual(
    [
      ...distinctNames(
        [
          { id: "a", name: "Long name" },
          { id: "b", name: "Long name" },
        ],
        9,
      ),
    ],
    [["b", "Long (2)"]],
  );
});

test("an entry is named as its shelf names it", () => {
  assert.deepEqual(entryName("x", { name: "Muster" }), {
    en: "Muster",
    de: "Muster",
  });
  assert.deepEqual(entryName("x", { name: { en: "Birch", de: "Birke" } }), {
    en: "Birch",
    de: "Birke",
  });
  for (const none of [undefined, {}, { name: "" }, { name: { en: "Birch" } }]) {
    assert.deepEqual(entryName("x", none), { en: "x", de: "x" });
  }
});

test("a file whose time alone changed is read again, and says the same", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  one.cups.save(mug);
  await one.sync.join(folder);
  await one.sync.sync();
  const file = path.join(folder, "blanks", "mug.json");
  utimesSync(file, new Date(5000), new Date(5000));
  await one.sync.sync();
  assert.deepEqual(one.names(), ["Mug 80"]);
});

/** The file of a cup in the shared folder, and what it says. */
const cupFile = (folder: string, id = "mug") =>
  path.join(folder, "blanks", `${id}.json`);
const sizeIn = (folder: string, id = "mug") =>
  entryFrom("blanks", readFileSync(cupFile(folder, id), "utf8"))?.value as
    | Cup
    | undefined;

/** Two computers that share a mug, of which the first changed it last. */
async function twoWithMug(now = clock()) {
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  const two = computer(now);
  one.cups.save(mug);
  await one.sync.join(folder);
  await two.sync.join(folder);
  one.cups.save({ ...mug, size: 90 });
  await one.sync.sync();
  return { now, folder, one, two };
}

test("a file that another program holds is waited for, and nothing is written over it", async () => {
  const { folder, two } = await twoWithMug();
  two.cups.save(glass);
  // A folder in its place stands for a file that can't be read right now.
  const file = cupFile(folder);
  const text = readFileSync(file, "utf8");
  rmSync(file);
  mkdirSync(file);
  await two.sync.sync();
  await two.sync.sync();
  assert.equal(two.sync.view().state, "ready");
  assert.deepEqual(two.names(), ["Glass 65", "Mug 80"]);
  assert.equal(sizeIn(folder, "glass")?.size, 65);
  assert.deepEqual(readdirSync(file), []);
  rmSync(file, { recursive: true });
  writeFileSync(file, text);
  await two.sync.sync();
  assert.deepEqual(two.names(), ["Glass 65", "Mug 90"]);
  assert.deepEqual(two.sync.view().aside, []);
});

test("a file that came only in part is waited for, and one that stays broken is written again", async () => {
  let time = 1_000_000;
  const now = () => {
    time += 10;
    return time;
  };
  const { folder, one, two } = await twoWithMug(now);
  const file = cupFile(folder);
  const text = readFileSync(file, "utf8");
  writeFileSync(file, text.slice(0, 40));
  // A copy of it that the service made waits with it.
  const copy = path.join(folder, "blanks", "mug (conflicted copy).json");
  writeFileSync(copy, text);
  await two.sync.sync();
  assert.equal(readFileSync(file, "utf8"), text.slice(0, 40));
  assert.deepEqual(two.names(), ["Mug 80"]);
  assert.ok(existsSync(copy));
  rmSync(copy);
  time += BROKEN_FOR;
  await two.sync.sync();
  assert.equal(sizeIn(folder)?.size, 80);
  // The one that has the later version puts it back.
  await one.sync.sync();
  await two.sync.sync();
  assert.equal(sizeIn(folder)?.size, 90);
  assert.deepEqual([...one.names(), ...two.names()], ["Mug 90", "Mug 90"]);
});

test("an entry that a newer Promptline wrote is left as it is, for good", async () => {
  let time = 1_000_000;
  const now = () => {
    time += 10;
    return time;
  };
  const { folder, two } = await twoWithMug(now);
  const newer = readFileSync(cupFile(folder), "utf8").replace(
    '"version":1',
    '"version":2',
  );
  writeFileSync(cupFile(folder), newer);
  two.cups.save({ ...mug, size: 70 });
  await two.sync.sync();
  time += 2 * BROKEN_FOR;
  await two.sync.sync();
  assert.equal(readFileSync(cupFile(folder), "utf8"), newer);
  assert.deepEqual(two.names(), ["Mug 70"]);
  assert.equal(isNewerEntry(newer), true);
  for (const none of [
    "{",
    "null",
    '{"version":2}',
    '{"format":"promptline-entry","version":1}',
  ]) {
    assert.equal(isNewerEntry(none), false);
  }
});

test("a folder of a shelf that can't be listed stops the round, as it doesn't hold nothing", async () => {
  const { folder, two } = await twoWithMug();
  const inside = path.join(folder, "blanks");
  renameSync(inside, path.join(folder, "away"));
  writeFileSync(inside, "");
  await two.sync.sync();
  assert.equal(two.sync.view().state, "refused");
  rmSync(inside);
  renameSync(path.join(folder, "away"), inside);
  await two.sync.sync();
  assert.equal(two.sync.view().state, "ready");
  assert.deepEqual(two.names(), ["Mug 90"]);
});

test("a version that the shelf can't take is never counted as taken", async () => {
  const { now, folder, one, two } = await twoWithMug();
  await two.sync.sync();
  // The first computer has a Promptline whose cups may have no size.
  const later = entryFrom("blanks", readFileSync(cupFile(folder), "utf8"));
  assert.ok(later);
  const entry: Entry = {
    ...later,
    ...nextVersion(later, now()),
    value: { id: "mug", name: "Mug", size: "large" },
  };
  writeFileSync(cupFile(folder), entryText(entry));
  await two.sync.sync();
  const heard = two.heard.length;
  await two.sync.sync();
  assert.equal(two.heard.length, heard);
  assert.deepEqual(two.names(), ["Mug 90"]);
  assert.deepEqual(
    entryFrom("blanks", readFileSync(cupFile(folder), "utf8")),
    entry,
  );
  // An update reads it.
  const updated = computer(now, two.data, {
    app: "1.1.0",
    from: (raw) => {
      const cup = raw as Cup;
      return { ...cup, size: Number(cup.size) || 500 };
    },
  });
  await updated.sync.sync();
  assert.deepEqual(updated.names(), ["Mug 500"]);
  // A change made here after it is later, and keeps the other version aside.
  two.cups.save({ ...mug, size: 91 });
  await two.sync.sync();
  assert.equal(sizeIn(folder)?.size, 91);
  assert.equal(two.sync.view().aside.length, 1);
  assert.deepEqual(one.names(), ["Mug 90"]);
});

test("two that changed the same on clocks that are behind still end the same", async () => {
  let ahead = 1_000_000;
  let part = 0;
  const now = () => {
    part = (part + 0.125) % 1;
    return 5000 + ahead + part;
  };
  const folder = tempFolder("promptline-cloud-");
  const one = computer(now);
  const two = computer(now);
  await one.sync.join(folder);
  await two.sync.join(folder);
  one.cups.save(mug);
  await one.sync.sync();
  await two.sync.sync();
  // The clock is put right, so that both are behind what they have.
  ahead = 0;
  one.cups.save({ ...mug, size: 70 });
  two.cups.save({ ...mug, size: 40 });
  for (let round = 0; round < 2; round += 1) {
    await one.sync.sync();
    await two.sync.sync();
  }
  assert.deepEqual(one.names(), two.names());
  // The version that didn't hold is kept aside.
  assert.ok(one.sync.view().aside.length > 0);
});

test("one that joins before the service brought the files takes what they say", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  const late = path.join(tempFolder("promptline-late-"), "blanks");
  const one = computer(now);
  one.cups.save(mug);
  one.cups.save(glass);
  await one.sync.join(folder);
  one.cups.remove("glass");
  await one.sync.sync();
  renameSync(path.join(folder, "blanks"), late);
  const two = computer(now);
  two.cups.save({ ...mug, size: 20 });
  two.cups.save({ ...glass, size: 30 });
  await two.sync.join(folder);
  // The service brings the files, and keeps what this computer wrote as copies.
  for (const id of ["mug", "glass"]) {
    renameSync(
      cupFile(folder, id),
      path.join(folder, "blanks", `${id} (conflicted copy).json`),
    );
    renameSync(path.join(late, `${id}.json`), cupFile(folder, id));
  }
  await two.sync.sync();
  await one.sync.sync();
  assert.deepEqual(one.names(), ["Glass 30", "Mug 80"]);
  assert.deepEqual(two.names(), ["Glass 30", "Mug 80"]);
  const [aside] = two.sync.view().aside;
  assert.ok(aside && isKnownTime(aside.changed));
  // What came first of two that nobody knows the time of holds, and any real change.
  assert.ok(unknownTime(1000) > unknownTime(2000));
  assert.equal(isKnownTime(unknownTime(Date.now())), false);
});

test("what an update reads in another way is no change of the user", async () => {
  const { now, folder, one, two } = await twoWithMug();
  await two.sync.sync();
  one.cups.save({ ...mug, size: 95 });
  await one.sync.sync();
  const wider = (raw: unknown) => {
    const cup = cupFrom(raw);
    return cup && { ...cup, name: cup.name.toUpperCase() };
  };
  const updated = computer(now, two.data, { app: "1.1.0", from: wider });
  await updated.sync.sync();
  assert.deepEqual(updated.names(), ["MUG 95"]);
  assert.equal(sizeIn(folder)?.size, 95);
  assert.deepEqual(updated.sync.view().aside, []);
  // From then on, a change counts again, also one made while it didn't run.
  writeFileSync(
    path.join(two.data, "cups", "mug.json"),
    JSON.stringify({ ...mug, size: 33 }),
  );
  await computer(now, two.data, { app: "1.1.0", from: wider }).sync.sync();
  assert.equal(sizeIn(folder)?.size, 33);
});

test("a record is kept as the next start reads it, so that a start changes nothing", async () => {
  const now = clock();
  const folder = tempFolder("promptline-cloud-");
  // Rounds a size, and then reckons the name from it: a second reading says another.
  const rounded = (raw: unknown) => {
    const cup = cupFrom(raw);
    return (
      cup && {
        ...cup,
        name: `Mug of ${cup.size}`,
        size: Math.round(cup.size),
      }
    );
  };
  const one = computer(now, tempFolder("promptline-pc-"), { from: rounded });
  one.cups.save({ ...mug, size: 80.4 });
  assert.deepEqual(one.names(), ["Mug of 80 80"]);
  await one.sync.join(folder);
  const before = readFileSync(cupFile(folder), "utf8");
  await computer(now, one.data, { from: rounded }).sync.sync();
  assert.equal(readFileSync(cupFile(folder), "utf8"), before);
});

/** The sizes of the cups kept aside in a folder; none where nothing ever was. */
const asideSizes = (folder: string): number[] =>
  existsSync(folder)
    ? readdirSync(folder).map((name) => {
        const text = readFileSync(path.join(folder, name), "utf8");
        return (JSON.parse(text) as { value: Cup }).value.size;
      })
    : [];

test("whatever three computers do, in any order, they end the same and lose nothing without a word", async () => {
  for (let seed = 1; seed <= 4; seed += 1) {
    let state = seed * 7919;
    const random = (below: number) => {
      state = (state * 48_271) % 2_147_483_647;
      return state % below;
    };
    const now = clock();
    const cloud = tempFolder("promptline-cloud-");
    const folder = path.join(cloud, "library");
    const away = path.join(cloud, "away");
    const all = [computer(now), computer(now), computer(now)];
    for (const each of all) {
      await each.sync.join(folder);
    }
    // Which sizes the user saw on a computer before replacing them there.
    const replaced = new Set<number>();
    const made = new Set<number>();
    let size = 0;
    for (let step = 0; step < 60; step += 1) {
      const one = all[random(3)] as (typeof all)[number];
      const id = `cup-${random(4)}`;
      const act = random(10);
      const was = one.cups.find(id)?.size;
      if (act < 5) {
        size += 1;
        made.add(size);
        one.cups.save({ id, name: id, size });
      } else if (act < 6) {
        one.cups.remove(id);
      } else if (act < 9) {
        await one.sync.sync();
        continue;
      } else if (existsSync(folder)) {
        renameSync(folder, away);
        continue;
      } else {
        renameSync(away, folder);
        continue;
      }
      if (was !== undefined) {
        replaced.add(was);
      }
    }
    if (existsSync(away)) {
      renameSync(away, folder);
    }
    for (let round = 0; round < 3; round += 1) {
      for (const each of all) {
        await each.sync.sync();
      }
    }
    const [first, ...others] = all.map((each) => each.names());
    for (const other of others) {
      assert.deepEqual(other, first, `seed ${seed}`);
    }
    const kept = new Set(
      all.flatMap((each) => [
        ...each.cups.list().map((cup) => cup.size),
        ...asideSizes(path.join(each.data, "aside")),
      ]),
    );
    for (const each of made) {
      assert.ok(
        kept.has(each) || replaced.has(each),
        `seed ${seed}: size ${each} is gone`,
      );
    }
  }
});

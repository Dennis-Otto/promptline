/** The earlier versions of the projects, which each save adds to. */
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  LAST_SAVES,
  LONGEST_KEPT,
  NO_VERSIONS,
  stay,
  versionsIn,
} from "../src/main/versions.ts";
import { tempFolder } from "./temp.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Noon of a day, in UTC. */
const NOON = Date.UTC(2026, 11, 22, 12);

const at = (...ages: number[]) =>
  ages.map((age) => ({ file: `${age}`, saved: NOON - age }));

describe("which versions of a project stay", () => {
  it("are the last saves all, then the last of each hour and of each day, and one older than a month", () => {
    const last = Array.from({ length: LAST_SAVES }, (_, each) => each * MINUTE);
    const versions = at(
      ...last,
      // Of the hour from 11 to 12, the last one before the five; of 9 to 10 the last.
      10 * MINUTE,
      20 * MINUTE,
      2 * HOUR + MINUTE,
      2 * HOUR + 30 * MINUTE,
      // Of a day before, the last.
      3 * DAY,
      3 * DAY + HOUR,
      // What the project was before someone went on with it, and one still older.
      400 * DAY,
      500 * DAY,
    );
    assert.deepEqual(
      stay(versions, NOON).map(({ file }) => Number(file)),
      // The hour of 11 to 12 has its last save among the five already.
      [...last, 2 * HOUR + MINUTE, 3 * DAY, 400 * DAY],
    );
    // They stay where they stay: what was thinned once isn't thinned again an hour later.
    const once = stay(versions, NOON);
    assert.deepEqual(stay(once, NOON + 10 * MINUTE), once);
  });

  it("are none once nobody saved the project for a month", () => {
    assert.deepEqual(stay([], NOON), []);
    assert.equal(stay(at(LONGEST_KEPT - 1, 90 * DAY), NOON).length, 2);
    assert.deepEqual(stay(at(LONGEST_KEPT, 90 * DAY), NOON), []);
  });
});

describe("the earlier versions of the projects", () => {
  /** Versions in a folder of their own, by a clock that the test sets, and a project beside them. */
  function kept(platform: NodeJS.Platform = "linux", most?: number) {
    const folder = tempFolder("promptline-versions-");
    const root = path.join(folder, "versions");
    const clock = { now: NOON };
    const versions = versionsIn(root, platform, () => clock.now, most);
    const project = path.join(folder, "Box & Lid.promptline");
    /** Saves the project as Promptline does: the file, dated by the clock, and its version. */
    const save = async (text: string, file = project) => {
      await versions.before(file);
      writeFileSync(file, text);
      utimesSync(file, new Date(clock.now), new Date(clock.now));
      await versions.saved(file, new TextEncoder().encode(text));
    };
    const texts = (file = project) =>
      versions.of(file).map((each) => readFileSync(each.file, "utf8"));
    return { folder, root, clock, versions, project, save, texts };
  }

  it("are what each save wrote, the newest first, in a folder named after the project", async () => {
    const { root, clock, versions, project, save, texts } = kept();
    assert.deepEqual(versions.of(project), []);
    await save("one");
    clock.now += 1234;
    await save("two");
    assert.deepEqual(texts(), ["two", "one"]);
    assert.deepEqual(
      versions.of(project).map(({ saved }) => saved),
      [NOON + 1234, NOON],
    );
    const [folder] = readdirSync(root);
    assert.match(folder ?? "", /^Box _ Lid-[0-9a-f]{16}$/);
    assert.deepEqual(readdirSync(path.join(root, folder as string)), [
      "2026-12-22T12.00.00.000Z.promptline",
      "2026-12-22T12.00.01.234Z.promptline",
    ]);
    // A file of another name in it is no version.
    writeFileSync(path.join(root, folder as string, "Note.promptline"), "");
    assert.equal(versions.of(project).length, 2);
    // The project of another folder has its own.
    assert.deepEqual(versions.of(path.join(root, "Box & Lid.promptline")), []);
  });

  it("keep what someone else wrote into the file before a save goes over it, once", async () => {
    const { clock, project, save, texts } = kept();
    // An old project from before Promptline kept versions, or from another computer.
    const old = new Date(NOON - 400 * DAY);
    writeFileSync(project, "theirs");
    utimesSync(project, old, old);
    await save("one");
    assert.deepEqual(texts(), ["one", "theirs"]);
    clock.now += MINUTE;
    await save("two");
    assert.deepEqual(texts(), ["two", "one", "theirs"]);
    // Another computer writes it: as large, but at another time, or at the same, but larger.
    for (const [later, text] of [
      [5 * MINUTE, "six"],
      [0, "seven"],
    ] as const) {
      const time = new Date(clock.now + later);
      writeFileSync(project, text);
      utimesSync(project, time, time);
      clock.now += 10 * MINUTE;
      await save("mine");
      assert.deepEqual(texts().slice(0, 2), ["mine", text]);
      assert.equal(texts().at(-1), "theirs");
    }
  });

  it("are the same for a name in capitals on Windows and macOS, and not on Linux", async () => {
    for (const [platform, found] of [
      ["win32", 1],
      ["darwin", 1],
      ["linux", 0],
    ] as const) {
      const { versions, project, save } = kept(platform);
      await save("one");
      const loud = path.join(
        path.dirname(project),
        path.basename(project).toUpperCase(),
      );
      assert.equal(versions.of(loud).length, found, platform);
    }
  });

  it("go where no one needs them: those between, those of a project left alone, and the oldest past the most", async () => {
    const { folder, root, clock, versions, project, save, texts } = kept(
      "linux",
      10,
    );
    const other = path.join(folder, "Other.promptline");
    await save("abcd", other);
    clock.now += 1000;
    await save("1234");
    clock.now += 1000;
    await save("56");
    assert.deepEqual(texts(other), ["abcd"]);
    // Twelve bytes: the oldest of all goes, and the folder of it once nothing is left.
    clock.now += 1000;
    await save("78");
    assert.deepEqual(texts(other), []);
    assert.deepEqual(texts(), ["78", "56", "1234"]);
    // The newest stays however large it is.
    clock.now += 1000;
    await save("larger than the most");
    assert.deepEqual(texts(), ["larger than the most"]);
    // A month without a save of the one while the other is saved.
    clock.now += LONGEST_KEPT;
    writeFileSync(path.join(root, "a file"), "of someone else");
    await save("back", other);
    assert.deepEqual(texts(), []);
    assert.equal(readdirSync(root).length, 2);
    assert.equal(existsSync(path.join(root, "a file")), true);
    assert.equal(versions.of(project).length, 0);
  });

  it("stop no save where they can't be kept", async () => {
    const { root, versions, project } = kept();
    writeFileSync(root, "a file in the place of the folder");
    writeFileSync(project, "one");
    await versions.before(project);
    await versions.saved(project, new Uint8Array(3));
    assert.deepEqual(versions.of(project), []);
    assert.equal(statSync(root).isFile(), true);
    // A folder that holds something else stays once it has no version.
    const more = kept();
    await more.save("one");
    const [folder] = readdirSync(more.root);
    mkdirSync(path.join(more.root, folder as string, "mine"));
    more.clock.now += LONGEST_KEPT;
    await more.save("two", path.join(more.folder, "Other.promptline"));
    assert.equal(readdirSync(more.root).length, 2);
    // Without a folder of data there are none.
    await NO_VERSIONS.before(project);
    await NO_VERSIONS.saved(project, new Uint8Array(1));
    assert.deepEqual(NO_VERSIONS.of(project), []);
  });
});

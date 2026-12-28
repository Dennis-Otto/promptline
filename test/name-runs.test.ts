import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DrawnNameStore } from "../src/main/drawn-names.ts";
import { MOST_MISSES, NameRuns, NO_SHAPE } from "../src/main/name-runs.ts";
import { CANCELLED, type Made, PictureJobs } from "../src/main/picture-jobs.ts";
import {
  type NameFamily,
  newFamily,
  outlineKey,
  outlineOfName,
  sameOutline,
} from "../src/shared/document/drawn-names.ts";
import { letteringLaid } from "../src/shared/document/lettering-picture.ts";
import { JOINED, MARKED, painter, SIGN } from "./lettering-fixtures.ts";
import {
  type Draws,
  FALLS,
  HOLDS,
  type NamesChatOptions,
  namesChat,
} from "./names-fixtures.ts";

const LIMIT = "You've hit your usage limit. Try again in 3 hours.";

/** The runs of a list for the sign, whose family is given to each of them. */
function runsOf(options: NamesChatOptions = {}) {
  const chat = namesChat(options);
  const start = newFamily("one", { d: SIGN, lettering: MARKED });
  const family = () => chat.store.get("one") as NameFamily;
  const draw = (names: readonly string[], count = 2, of = start) =>
    chat.runs.draw(of, names, count);
  const drawnNames = () => family().names.map((name) => name.text);
  return { ...chat, start, family, draw, drawnNames };
}

describe("names drawn one after the other", () => {
  it("keeps each name as soon as it is drawn, in one job that says itself how it ended", async () => {
    const seen: string[][] = [];
    const list = runsOf({
      draws: (name) => {
        seen.push([name, ...list.drawnNames()]);
        const run = list.runs.run("one");
        assert.equal(run?.drawing, name);
        assert.equal(run?.waiting.length, 3 - seen.length);
        return HOLDS;
      },
    });
    assert.equal(list.runs.end("one"), null);
    const job = list.draw(["Anna", "Ben", "Clara"]);
    assert.equal(list.runs.run("one")?.job, job);
    assert.deepEqual(list.runs.run("one")?.waiting, ["Anna", "Ben", "Clara"]);
    await list.done();
    assert.deepEqual(seen, [
      ["Anna"],
      ["Ben", "Anna"],
      ["Clara", "Anna", "Ben"],
    ]);
    assert.equal(list.runs.run("one"), null);
    assert.deepEqual(list.runs.end("one"), {
      failed: new Map(),
      stopped: null,
    });
    assert.deepEqual(list.ended, [
      {
        family: "one",
        job,
        drawn: ["Anna", "Ben", "Clara"],
        loose: [],
        failed: [],
        left: 0,
        stopped: null,
        cancelled: false,
      },
    ]);
    const [anna] = list.family().names;
    assert.equal(anna?.drafts.length, 2);
    assert.equal(anna?.seconds, 40);
    assert.equal(outlineOfName(list.family(), "Anna")?.pieces, 1);
    assert.equal(list.family().base.pieces, 1);
    // The picture of the design is the same for each name, and the chat shows none.
    assert.equal(list.asked.length, 3);
    assert.equal(
      list.asked[0]?.options.region?.original,
      list.asked[2]?.options.region?.original,
    );
    assert.equal(
      list.asked.every((each) => each.options.quiet),
      true,
    );
    assert.equal(list.asked[0]?.count, 2);
    assert.equal(list.told.at(-1)?.state, "done");
    assert.ok(list.changed.length >= 7);
  });

  it("traces what the picture model draws into the room of the name", async () => {
    const store = new DrawnNameStore(null);
    const files = new Map<string, Uint8Array>();
    const { generate, asked } = painter([[JOINED]], files, (edit, made) =>
      letteringLaid(edit.original, edit.region, made),
    );
    const jobs = new PictureJobs(() => {}, 60_000);
    const runs = new NameRuns({
      store,
      generate,
      read: (file) => files.get(file) as Uint8Array,
      start: (count, make, hooks) => jobs.start(count, make, hooks),
      more: () => {},
      blocked: () => null,
      changed: () => {},
      ended: () => {},
      now: () => 0,
    });
    const family = newFamily("one", { d: SIGN, lettering: MARKED });
    await jobs.wait(runs.draw(family, ["Anna"], 1));
    assert.match(asked[0]?.prompt ?? "", /"Anna" in place of "Muster"/);
    const drawn = store.get("one") as NameFamily;
    const anna = outlineOfName(drawn, "Anna");
    assert.equal(anna?.pieces, 1);
    // The upper opening stays, and the strip parts the lower one.
    assert.equal(outlineKey(anna?.d as string).split(":")[0], "4");
    assert.equal(sameOutline(anna?.d as string, SIGN), false);
  });

  it("goes on after a name that fails, and tries it again when it is asked for once more", async () => {
    let fails = true;
    const list = runsOf({
      cost: 0.05,
      draws: (name): Draws =>
        name !== "Ben"
          ? HOLDS
          : fails
            ? { why: "The Gemini API sent no picture." }
            : FALLS,
    });
    list.draw(["Anna", "Ben", "Clara"]);
    await list.done();
    assert.deepEqual(list.drawnNames(), ["Anna", "Clara"]);
    assert.deepEqual(
      [...(list.runs.end("one")?.failed ?? [])],
      [["Ben", "The Gemini API sent no picture."]],
    );
    assert.deepEqual(list.ended[0]?.failed, ["Ben"]);
    assert.equal(Math.round((list.ended[0]?.cost ?? 0) * 100), 15);
    fails = false;
    list.draw(["Ben"], 1, list.family());
    assert.equal(list.runs.end("one")?.failed.size, 0);
    await list.done();
    assert.deepEqual(list.drawnNames(), ["Anna", "Clara", "Ben"]);
    // The design falls into more pieces with it.
    assert.deepEqual(list.ended[1]?.loose, ["Ben"]);
    assert.equal(outlineOfName(list.family(), "Ben")?.pieces, 2);
  });

  it("says that a picture shows no shape, as another failure of the name", async () => {
    const list = runsOf({ draws: () => [null, null] });
    list.draw(["Anna"]);
    await list.done();
    assert.equal(list.runs.end("one")?.failed.get("Anna"), NO_SHAPE);
    assert.deepEqual(list.ended[0]?.drawn, []);
  });

  it("stops where the next name would fail too, and leaves the rest for later", async () => {
    let limit = true;
    const list = runsOf({
      draws: (name): Draws =>
        name === "Ben" && limit ? { why: LIMIT } : HOLDS,
    });
    const job = list.draw(["Anna", "Ben", "Clara"]);
    await list.done();
    const { stopped } = list.runs.end("one") ?? {};
    assert.equal(stopped?.why, LIMIT);
    assert.ok((stopped?.resets ?? 0) > 1_000_000);
    assert.equal(list.ended[0]?.left, 2);
    assert.deepEqual(list.ended[0]?.failed, []);
    assert.deepEqual(list.drawnNames(), ["Anna"]);
    assert.ok("files" in ((await list.jobs.wait(job)) as Made));
    limit = false;
    list.draw(["Ben", "Clara"], 2, list.family());
    assert.equal(list.runs.end("one")?.stopped, null);
    await list.done();
    assert.deepEqual(list.drawnNames(), ["Anna", "Ben", "Clara"]);
  });

  it("stops after several failures in a row", async () => {
    const list = runsOf({ draws: () => ({ why: "Codex made none." }) });
    const job = list.draw(["Anna", "Ben", "Clara", "Emil"]);
    await list.done();
    assert.equal(list.asked.length, MOST_MISSES);
    assert.deepEqual(list.ended[0]?.failed, ["Anna", "Ben", "Clara"]);
    assert.equal(list.ended[0]?.left, 1);
    assert.equal(list.runs.end("one")?.stopped?.why, "Codex made none.");
    assert.equal(list.runs.end("one")?.stopped?.resets, null);
    assert.deepEqual(await list.jobs.wait(job), { why: "Codex made none." });
  });

  it("asks before each name whether pictures can be made", async () => {
    const list = runsOf({
      blocked: () => (list.asked.length > 0 ? "The budget is reached." : null),
    });
    list.draw(["Anna", "Ben"]);
    await list.done();
    assert.equal(list.asked.length, 1);
    assert.equal(list.ended[0]?.stopped?.why, "The budget is reached.");
    assert.equal(list.ended[0]?.left, 1);
  });

  it("takes more names while it draws, none of them twice", async () => {
    let first = true;
    const list = runsOf({
      draws: () => {
        if (first) {
          first = false;
          const job = list.runs.run("one")?.job;
          assert.equal(list.draw(["Ben", "Clara"], 2, list.family()), job);
          assert.equal(list.draw(["Ben"], 2, list.family()), job);
        }
        return HOLDS;
      },
    });
    list.draw(["Anna", "Ben"]);
    await list.done();
    assert.deepEqual(
      list.asked.map((each) => each.name),
      ["Anna", "Ben", "Clara"],
    );
    const counts = list.told.flatMap((each) =>
      each.state === "running" ? [each.count] : [],
    );
    assert.deepEqual([...new Set(counts)], [4, 6]);
    assert.equal(list.ended.length, 1);
  });

  it("stops where the user cancels it, and keeps what is drawn", async () => {
    const list = runsOf({
      draws: (name): Draws => {
        if (name === "Ben") {
          list.jobs.cancel(list.runs.run("one")?.job as string);
          return { why: CANCELLED };
        }
        return HOLDS;
      },
    });
    list.draw(["Anna", "Ben", "Clara"]);
    await list.done();
    assert.deepEqual(list.drawnNames(), ["Anna"]);
    assert.equal(list.ended[0]?.cancelled, true);
    assert.equal(list.ended[0]?.left, 2);
    assert.equal(list.runs.end("one")?.failed.size, 0);
    assert.equal(list.runs.end("one")?.stopped, null);
  });

  it("stops where something breaks, with why", async () => {
    const list = runsOf({
      draws: () => {
        throw new Error("The disk is full.");
      },
    });
    const job = list.draw(["Anna", "Ben"]);
    await list.done();
    assert.equal(list.runs.run("one"), null);
    assert.equal(list.ended[0]?.stopped?.why, "The disk is full.");
    assert.equal(list.ended[0]?.left, 2);
    assert.deepEqual(await list.jobs.wait(job), { why: "The disk is full." });
  });

  it("ends without a word of a failure where it was cancelled before the first name", async () => {
    const list = runsOf();
    const job = list.draw(["Anna"]);
    list.jobs.cancel(job);
    await list.done();
    assert.equal(list.asked.length, 0);
    assert.equal(list.ended[0]?.cancelled, true);
    assert.deepEqual(await list.jobs.wait(job), {
      why: CANCELLED,
      cancelled: true,
    });
  });
});

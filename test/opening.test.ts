/** A project that opens in the window: its drawing in parts, then what follows it, then the panels. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AHEAD,
  AHEAD_LONGEST,
  Opening,
  type OpeningWork,
  PART_MOST,
  PART_MS,
  pagePace,
  REST_MS,
} from "../src/renderer/opening.ts";

/** An opening on a clock and frames of its own, which notes what it does. */
function opening(
  parts: number,
  follows: (typeof AHEAD | undefined)[] = [],
  each = 1,
  rests = 0,
) {
  let time = 0;
  const waiting: [string, () => void][] = [];
  const shown = new Opening({
    now: () => time,
    frame: (run) => waiting.push(["frame", run]),
    soon: (run) => waiting.push(["soon", run]),
  });
  const did: string[] = [];
  let left = parts;
  const work: OpeningWork = {
    draw() {
      left -= 1;
      did.push("part");
      if (left === 0) {
        shown.drew();
      }
    },
    *follow() {
      for (const [at, step] of follows.entries()) {
        time += each;
        did.push(`bit ${at}`);
        yield step;
      }
    },
    settle() {
      did.push("settled");
    },
    *rest() {
      for (let at = 0; at < rests; at += 1) {
        time += each;
        did.push(`rest ${at}`);
        yield;
      }
    },
  };
  return {
    shown,
    work,
    did,
    wait: (ms: number) => {
      time += ms;
    },
    /** The next that waits; what it was. */
    next() {
      const [kind, run] = waiting.shift() ?? ["nothing", () => {}];
      run();
      return kind;
    },
  };
}

describe("a project that opens", () => {
  it("draws a part for each frame, once the frame before is on the screen, then follows, then settles", () => {
    const { shown, work, did, next } = opening(3, [undefined, undefined]);
    assert.deepEqual([shown.drawing, shown.settling], [false, false]);
    shown.begin(work);
    assert.deepEqual([shown.drawing, shown.settling], [true, true]);
    // The caller draws the first part itself; the next waits for its frame and beyond.
    assert.deepEqual(did, []);
    assert.deepEqual([next(), next()], ["frame", "soon"]);
    assert.deepEqual(did, ["part"]);
    assert.deepEqual(
      [next(), next(), next(), next()],
      ["frame", "soon", "frame", "soon"],
    );
    assert.deepEqual(did, ["part", "part", "part"]);
    assert.deepEqual([shown.drawing, shown.settling], [false, true]);
    // What follows takes little: all of it at once, then the panels.
    assert.deepEqual([next(), next()], ["frame", "soon"]);
    assert.deepEqual(did.slice(3), ["bit 0", "bit 1", "settled"]);
    assert.deepEqual([shown.drawing, shown.settling], [false, false]);
    assert.deepEqual([next(), next()], ["frame", "nothing"]);
  });

  it("does the rest once the panels show it, a little at a time, until another drawing comes", () => {
    const { shown, work, did, next } = opening(1, [], REST_MS / 2, 5);
    const begin = () => {
      shown.begin(work);
      shown.drew();
      next();
      next();
    };
    begin();
    assert.deepEqual(did, ["settled"]);
    assert.equal(next(), "frame");
    assert.deepEqual(did, ["settled", "rest 0", "rest 1"]);
    assert.deepEqual([next(), next(), next()], ["soon", "soon", "nothing"]);
    assert.equal(did.at(-1), "rest 4");
    // Another project opened, or another tab chosen meanwhile, ends it.
    did.length = 0;
    begin();
    next();
    shown.end();
    assert.deepEqual([next(), next()], ["soon", "nothing"]);
    assert.deepEqual(did, ["settled", "rest 0", "rest 1"]);
    did.length = 0;
    begin();
    next();
    shown.begin(work);
    next();
    assert.deepEqual(did, ["settled", "rest 0", "rest 1"]);
  });

  it("lets the page go on between bits that take long", () => {
    const { shown, work, did, next } = opening(
      1,
      [undefined, undefined, undefined, undefined],
      PART_MS / 2,
    );
    shown.begin(work);
    shown.drew();
    next();
    next();
    assert.deepEqual(did, ["bit 0", "bit 1"]);
    assert.equal(next(), "soon");
    assert.deepEqual(did, ["bit 0", "bit 1", "bit 2", "bit 3"]);
    next();
    assert.equal(did.at(-1), "settled");
  });

  it("waits for what the thread worked out, but not for ever", () => {
    const came = opening(1, [AHEAD, undefined]);
    came.shown.begin(came.work);
    came.shown.drew();
    came.next();
    came.next();
    assert.deepEqual(came.did, ["bit 0"]);
    assert.equal(came.next(), "frame");
    assert.deepEqual(came.did, ["bit 0"]);
    came.shown.aheadCame();
    assert.equal(came.next(), "frame");
    assert.deepEqual(came.did, ["bit 0", "bit 1", "settled"]);
    // It came before anything waited for it.
    const early = opening(1, [AHEAD]);
    early.shown.begin(early.work);
    early.shown.aheadCame();
    early.shown.drew();
    early.next();
    early.next();
    assert.deepEqual(early.did, ["bit 0", "settled"]);
    // It never came.
    const never = opening(1, [AHEAD]);
    never.shown.begin(never.work);
    never.shown.drew();
    never.next();
    never.next();
    never.wait(AHEAD_LONGEST - 1);
    never.next();
    assert.deepEqual(never.did, ["bit 0"]);
    never.wait(1);
    never.next();
    assert.deepEqual(never.did, ["bit 0", "settled"]);
  });

  it("ends where another drawing takes its place, whatever it waits for", () => {
    const { shown, work, did, next } = opening(2, [undefined, AHEAD]);
    shown.begin(work);
    shown.end();
    assert.deepEqual([shown.drawing, shown.settling], [false, false]);
    next();
    next();
    assert.deepEqual(did, []);
    // Another project opened meanwhile goes on alone.
    shown.begin(work);
    const other = opening(1).work;
    shown.begin(other);
    next();
    next();
    next();
    next();
    assert.deepEqual(did, []);
    // While it follows, and while it waits for the thread.
    const following = opening(1, [undefined, undefined], PART_MS);
    following.shown.begin(following.work);
    following.shown.drew();
    following.next();
    following.next();
    following.shown.end();
    following.next();
    assert.deepEqual(following.did, ["bit 0"]);
    const waits = opening(1, [AHEAD, undefined]);
    waits.shown.begin(waits.work);
    waits.shown.drew();
    waits.next();
    waits.next();
    waits.shown.end();
    waits.shown.aheadCame();
    waits.next();
    assert.deepEqual(waits.did, ["bit 0"]);
  });

  it("says when a part has taken long enough", () => {
    const { shown, wait } = opening(1);
    const enough = shown.part();
    assert.equal(enough(), false);
    wait(PART_MS - 1);
    assert.equal(enough(), false);
    wait(1);
    assert.equal(enough(), true);
  });

  it("takes longer parts where the frame around each takes long, up to a tenth of a second", () => {
    let time = 0;
    const waiting: (() => void)[] = [];
    const shown = new Opening({
      now: () => time,
      frame: (run) => waiting.push(run),
      soon: (run) => waiting.push(run),
    });
    // Each part draws until it is enough, in a frame that takes so long besides.
    const parts: number[] = [];
    let around = 0;
    shown.begin({
      draw() {
        const enough = shown.part();
        const started = time;
        do {
          time += 1;
        } while (!enough());
        parts.push(time - started);
        time += around;
      },
      *follow() {
        const enough = shown.part();
        time += PART_MS;
        parts.push(enough() ? -1 : 0);
        yield undefined;
      },
      settle() {},
      *rest() {},
    });
    for (around of [5, 30, 80, 0, 0]) {
      waiting.shift()?.();
      waiting.shift()?.();
    }
    // By what the frame before took: 40 ms, then twice 30, a tenth of a second, and 40 again.
    assert.deepEqual(parts, [PART_MS, PART_MS, 60, PART_MOST, PART_MS]);
    // What follows takes no longer parts for it.
    around = 90;
    waiting.shift()?.();
    waiting.shift()?.();
    shown.drew();
    waiting.shift()?.();
    waiting.shift()?.();
    assert.equal(parts.at(-1), -1);
  });

  it("goes by the frames and the clock of the page", async () => {
    const frames: (() => void)[] = [];
    const pace = pagePace((run) => frames.push(run));
    const before = performance.now();
    assert.ok(pace.now() >= before);
    pace.frame(() => {});
    assert.equal(frames.length, 1);
    await new Promise<void>((resolve) => pace.soon(resolve));
    assert.equal(
      pagePace(
        () => {},
        () => 7,
      ).now(),
      7,
    );
  });
});

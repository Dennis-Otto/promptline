import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Engraved,
  MOVED_TRIES,
  sliderSteps,
} from "../src/renderer/slider-steps.ts";

/** An engraving that the test ends by hand, step by step, with what came of it. */
function engraving() {
  const started: number[] = [];
  const ends: ((engraved: Engraved) => void)[] = [];
  const engrave = (value: number) =>
    new Promise<Engraved>((end) => {
      started.push(value);
      ends.push(end);
    });
  /** Ends the oldest engraving still running, and lets the steps go on. */
  const end = async (engraved: Engraved) => {
    ends.shift()?.(engraved);
    await new Promise((settled) => setImmediate(settled));
  };
  return { started, engrave, end };
}

describe("sliderSteps", () => {
  it("engraves the step after the one being engraved, the last value only", async () => {
    const { started, engrave, end } = engraving();
    let nothing = 0;
    const commit = sliderSteps(engrave, () => {
      nothing += 1;
    });
    const first = commit(40);
    void commit(42);
    void commit(45);
    await end("made");
    await end("made");
    await first;
    assert.deepEqual(started, [40, 45]);
    assert.equal(nothing, 0);
  });

  it("engraves a step again where its picture changed meanwhile, as when the document of the step before came late", async () => {
    // The flake of check (node) in promptline#460: the slider let go at 40, then at
    // 45; the document of 40 reached the page while 45 was being engraved, and 45 was
    // lost, the raster staying at 40.
    const { started, engrave, end } = engraving();
    let nothing = 0;
    const commit = sliderSteps(engrave, () => {
      nothing += 1;
    });
    const first = commit(40);
    void commit(45);
    await end("made");
    await end("moved");
    await end("made");
    await first;
    assert.deepEqual(started, [40, 45, 45]);
    assert.equal(nothing, 0);
  });

  it("gives up a step whose picture changes every time, and shows the picture as it is", async () => {
    const { started, engrave, end } = engraving();
    let nothing = 0;
    const commit = sliderSteps(engrave, () => {
      nothing += 1;
    });
    const done = commit(45);
    for (let tries = 0; tries < MOVED_TRIES; tries += 1) {
      await end("moved");
    }
    await done;
    assert.deepEqual(started, Array(MOVED_TRIES).fill(45));
    assert.equal(nothing, 1);
  });

  it("takes a newer step instead of trying the moved one again, with tries of its own", async () => {
    const { started, engrave, end } = engraving();
    let nothing = 0;
    const commit = sliderSteps(engrave, () => {
      nothing += 1;
    });
    const done = commit(40);
    await end("moved");
    await end("moved");
    void commit(50);
    await end("moved");
    await end("moved");
    await end("made");
    await done;
    assert.deepEqual(started, [40, 40, 40, 50, 50]);
    assert.equal(nothing, 0);
  });

  it("engraves the steps after one that failed, and says why it did", async () => {
    let nothing = 0;
    const engraved: number[] = [];
    const commit = sliderSteps(
      async (step: number) => {
        if (step === 40) {
          throw new Error("no memory");
        }
        engraved.push(step);
        return "made" as const;
      },
      () => {
        nothing += 1;
      },
    );
    await assert.rejects(commit(40), /no memory/);
    assert.equal(nothing, 1);
    await commit(45);
    // One that waits while another fails is engraved too.
    const both = commit(40);
    void commit(50);
    await assert.rejects(both, /no memory/);
    assert.deepEqual(engraved, [45, 50]);
    assert.equal(nothing, 1);
  });

  it("shows the picture as it is where nothing came of the last step", async () => {
    const { started, engrave, end } = engraving();
    let nothing = 0;
    const commit = sliderSteps(engrave, () => {
      nothing += 1;
    });
    const done = commit(45);
    await end("nothing");
    await done;
    assert.deepEqual(started, [45]);
    assert.equal(nothing, 1);
  });
});

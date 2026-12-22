/**
 * The blanks on a scan traced in shares, side by side: as findBlanks finds them in one
 * go, its stages told in their order, whichever share is done first.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LEAST_SHARE, sharesOf, tracedApart } from "../src/main/blank-work.ts";
import {
  inlineWork,
  type JobInput,
  type JobName,
  type JobProgress,
  type Work,
} from "../src/main/work/jobs.ts";
import {
  type BlankStage,
  findBlanks,
  type RoughTrace,
} from "../src/shared/camera/blank.ts";
import { boardColour } from "../src/shared/camera/board.ts";
import { circle, renderScene, roundedRect, SCALE } from "./blank-scenes.ts";

/** Blanks found roughly, each a square of a side in mm. */
const squares = (...sides: readonly number[]): RoughTrace[] =>
  sides.map((side) => ({
    loops: [
      [
        [0, 0],
        [side, 0],
        [side, side],
        [0, side],
      ],
    ],
    way: { along: [1, 0, 0], board: [84, 84, 84], colourful: false },
    grey: 100,
    clear: false,
  }));

describe("the shares of the blanks on a scan", () => {
  it("give each thread as much rim, and few blanks to one alone", () => {
    assert.deepEqual(sharesOf([], 4), []);
    assert.deepEqual(sharesOf(squares(50), 4), [[0]]);
    // Three tags are less than a second's work.
    assert.deepEqual(sharesOf(squares(40, 30, 50), 4), [[2, 0, 1]]);
    // A blank alone is one share, however long its rim.
    assert.deepEqual(sharesOf(squares(LEAST_SHARE), 4), [[0]]);
    const shares = sharesOf(squares(100, 100, 300, 200, 100), 3);
    assert.deepEqual(shares, [[2], [3, 4], [0, 1]]);
  });
});

describe("the blanks on a scan traced in shares", () => {
  const photo = renderScene({
    width: 110,
    height: 76,
    seed: 5,
    blanks: [
      {
        shape: { outline: roundedRect(12, 14, 30, 24, 3), holes: [] },
        material: "wood",
      },
      {
        shape: {
          outline: roundedRect(52, 14, 40, 34, 5),
          holes: [circle(60, 24, 2.5)],
        },
        material: "red-card",
      },
      {
        shape: { outline: circle(24, 56, 9), holes: [] },
        material: "slate",
      },
    ],
  });
  const search = { photo, scale: SCALE, board: boardColour(photo, SCALE) };

  it("come out as in one go, each rim told as it is followed", async () => {
    const jobs: JobName[] = [];
    // The later a share starts, the sooner it is done.
    const work: Work = {
      run: async <Name extends JobName>(
        name: Name,
        input: JobInput<Name>,
        progress?: (value: JobProgress<Name>) => void,
      ) => {
        jobs.push(name);
        await new Promise((resolve) =>
          setTimeout(resolve, name === "tracedBlanks" ? 20 : 0),
        );
        return inlineWork.run(name, input, progress);
      },
    };
    const stages: BlankStage[] = [];
    const { blanks, times } = await tracedApart(
      work,
      search,
      (stage) => stages.push(stage),
      2,
      50,
    );
    const { blanks: atOnce } = findBlanks(photo, SCALE, search);
    assert.equal(blanks.length, 3);
    assert.deepEqual(blanks, atOnce);
    assert.deepEqual(jobs, ["roughBlanks", "tracedBlanks", "tracedShare"]);
    assert.deepEqual(
      stages.map(({ stage, done, of }) => [stage, done, of]),
      [
        ["rough", 0, 3],
        ["rim", 1, 3],
        ["rim", 2, 3],
        ["rim", 3, 3],
        ["fitted", 3, 3],
      ],
    );
    // Each stage keeps what it showed, also once the next blank is followed.
    const [rough, first] = stages as [BlankStage, BlankStage];
    assert.equal(
      rough.loops.filter((loops, at) => loops !== first.loops[at]).length,
      1,
    );
    const { rough: found, rim, fit, total } = times;
    assert.ok(Math.abs(found + rim + fit - total) < 1e-6);
  });

  it("are the one under a point alone, or none", async () => {
    const one = await tracedApart(inlineWork, { ...search, point: [24, 56] });
    assert.equal(one.blanks.length, 1);
    assert.ok(Math.abs((one.blanks[0]?.box.x ?? 0) - 15) < 0.2);
    const none = await tracedApart(inlineWork, { ...search, point: [-5, 1] });
    assert.deepEqual(none.blanks, []);
  });
});

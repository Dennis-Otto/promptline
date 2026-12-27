import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Pixels } from "../src/shared/png.ts";
import { bestCut, laidIn } from "../src/shared/wrap/blend.ts";
import {
  beside,
  columnsOf,
  narrowedTo,
  round,
  rowsOf,
  widened,
  widenedTo,
} from "../src/shared/wrap/pixels.ts";
import { seamAt } from "../src/shared/wrap/seam.ts";
import { drawn, hills } from "./wrap-pixels.ts";

/** The red of each pixel of a row. */
const reds = ({ width, rgba }: Pixels, row = 0) =>
  Array.from({ length: width }, (_, x) => rgba[(row * width + x) * 4]);

describe("the pixels of a picture that goes round", () => {
  it("counts its places round and round", () => {
    assert.deepEqual(
      [-5, -1, 0, 3, 4, 9].map((at) => round(at, 4)),
      [3, 3, 0, 3, 0, 1],
    );
  });

  it("takes columns past its ends, rolls it, and sets parts side by side", () => {
    const row = drawn(4, 2, (x, y) => [x + 10 * y, 0, 0]);
    assert.deepEqual(reds(columnsOf(row, -1, 7)), [3, 0, 1, 2, 3, 0, 1]);
    assert.deepEqual(reds(columnsOf(row, 2, 4), 1), [12, 13, 10, 11]);
    assert.deepEqual(reds(rowsOf(row, 1, 1)), [10, 11, 12, 13]);
    const both = beside([columnsOf(row, 3, 1), row]);
    assert.deepEqual([both.width, both.height], [5, 2]);
    assert.deepEqual(reds(both, 1), [13, 10, 11, 12, 13]);
  });

  it("widens it past its ends and gives it back as wide as it becomes", () => {
    const row = drawn(100, 1, (x) => [x, 0, 0]);
    const wide = widened(row);
    assert.deepEqual([wide.width, reds(wide)[0], reds(wide)[32]], [164, 68, 0]);
    assert.deepEqual(reds(narrowedTo(wide, 100)), reds(row));
    assert.equal(widenedTo(100, 250), 250 + 2 * 80);
  });
});

describe("the cut between two pictures", () => {
  it("runs where they are alike, a column farther at most from row to row", () => {
    // Alike only along a line that runs from the left at the top to the right.
    const a = drawn(9, 6, () => [0, 0, 0]);
    const b = drawn(9, 6, (x, y) =>
      Math.abs(x - y - 2) <= 1 ? [0, 0, 0] : [200, 0, 0],
    );
    const cut = bestCut(a, b);
    cut.forEach((column, y) => {
      assert.ok(Math.abs(column - y - 2) <= 1, `row ${y} is cut at ${column}`);
    });
    // And back to the left.
    const back = bestCut(
      drawn(9, 6, () => [0, 0, 0]),
      drawn(9, 6, (x, y) =>
        Math.abs(x + y - 7) <= 1 ? [0, 0, 0] : [200, 0, 0],
      ),
    );
    assert.ok((back[0] as number) > (back[5] as number));
  });

  it("goes straight where both are the same", () => {
    const same = drawn(5, 4, () => [9, 9, 9]);
    assert.deepEqual([...bestCut(same, same)], [1, 1, 1, 1]);
  });
});

describe("a picture laid into another one", () => {
  /** What is kept: all but some columns. */
  const but = (width: number, height: number, from: number, to: number) => {
    const kept = new Uint8Array(width * height).fill(1);
    for (let y = 0; y < height; y += 1) {
      kept.fill(0, y * width + from, y * width + to);
    }
    return kept;
  };

  it("takes the colours of what lies beside it, less and less farther in", () => {
    const old = drawn(40, 20, (x) =>
      x < 20 ? [100, 100, 100] : [140, 100, 100],
    );
    const fresh = drawn(40, 20, () => [120, 100, 100]);
    const out = laidIn(old, fresh, but(40, 20, 10, 30));
    const row = reds(out, 10) as number[];
    // What is kept stays, and what is new runs from the one colour to the other.
    assert.deepEqual([row[9], row[30]], [100, 140]);
    for (let x = 10; x < 30; x += 1) {
      const step = (row[x] as number) - (row[x - 1] as number);
      assert.ok(step >= 0 && step <= 4, `a step of ${step} at ${x}`);
    }
  });

  it("colours the sky by the sky alone, not the hills before it", () => {
    // The sky differs by 60 on the left, the hills not at all.
    const paint = (light: number) => (_x: number, y: number) =>
      y < 32 ? [120 + light, 200, 240] : [40, 90, 60];
    const old = drawn(64, 64, paint(60));
    const fresh = drawn(64, 64, paint(0));
    const kept = but(64, 64, 4, 64);
    const out = laidIn(old, fresh, kept);
    assert.ok((reds(out, 8)[30] as number) > 170, "the sky keeps its light");
    assert.ok(
      Math.abs((reds(out, 40)[30] as number) - 40) <= 4,
      `the hills become ${reds(out, 40)[30]}`,
    );
  });

  it("reaches the edge of the picture where nothing is kept beside it", () => {
    const old = drawn(12, 8, () => [140, 100, 100]);
    const fresh = drawn(12, 8, () => [120, 100, 100]);
    const out = laidIn(old, fresh, but(12, 8, 0, 6));
    // All of it takes the only colour that is kept.
    assert.ok(reds(out).every((red) => Math.abs((red as number) - 140) <= 1));
  });

  it("stays within what a pixel can show", () => {
    const old = drawn(6, 2, () => [255, 0, 0]);
    const fresh = drawn(6, 2, (x) => (x === 3 ? [250, 4, 0] : [200, 60, 0]));
    const out = laidIn(old, fresh, but(6, 2, 2, 4));
    assert.ok(out.rgba.every((value) => value >= 0 && value <= 255));
    assert.equal(reds(out)[3], 255);
  });
});

describe("how well the ends of a picture join", () => {
  it("sees none where the picture runs on, whatever it shows", () => {
    const seam = seamAt(hills(420, 160));
    assert.equal(seam.visible, false);
    assert.ok(seam.tone < 1.25 && seam.line < 1.25);
  });

  it("sees a horizon that jumps, and a light that differs", () => {
    const jumps = seamAt(hills(420, 160, { slope: 0.1 }));
    assert.ok(jumps.visible && jumps.line > 1.25, JSON.stringify(jumps));
    const lighter = seamAt(hills(420, 160, { light: 60 }));
    assert.ok(lighter.visible && lighter.tone > 1.25, JSON.stringify(lighter));
  });

  it("measures at any column and along a cut, and a large picture by the mean of its pixels", () => {
    const picture = hills(420, 160, { slope: 0.1 });
    const rolled = columnsOf(picture, 100, 420);
    // The join lies 320 columns farther once the picture is rolled by 100.
    assert.equal(seamAt(rolled, 320).visible, true);
    assert.equal(seamAt(rolled, 40).visible, false);
    // Along a line that leaves the join, nothing breaks.
    assert.equal(
      seamAt(rolled, 320, new Int32Array(160).fill(-120)).visible,
      false,
    );
    const large = hills(1400, 1100, { slope: 0.1 });
    assert.equal(seamAt(large).visible, true);
    assert.equal(
      seamAt(large, 0, new Int32Array(1100).fill(-300)).visible,
      false,
    );
  });

  it("sees the clear parts of a picture as white, and that they end", () => {
    const clear = drawn(300, 120, (x) =>
      x < 150 ? [255, 255, 255, 0] : [255, 255, 255, 255],
    );
    assert.equal(seamAt(clear).visible, true);
  });
});

// The fingers on the canvas of the phone, as src/renderer/phone/canvas-fingers.ts takes
// them: one moves it, two zoom it, a tap points, a double tap fits.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CanvasFingers } from "../src/renderer/phone/canvas-fingers.ts";
import type { Spot, View } from "../src/renderer/phone/view.ts";

const FITTED: View = { scale: 1, x: 10, y: 20 };

/** A canvas in a view, its clock and its timers in the hands of the test. */
function canvas(view: View | null = { scale: 2, x: 0, y: 0 }) {
  const seen = { view, rests: 0, fits: 0, taps: [] as Spot[], time: 1000 };
  const timers = new Set<{ run: () => void; at: number }>();
  const fingers = new CanvasFingers({
    view: () => seen.view,
    move: (next) => {
      seen.view = next;
    },
    rest: () => {
      seen.rests += 1;
    },
    fit: () => {
      seen.fits += 1;
      seen.view = FITTED;
    },
    tap: (at) => seen.taps.push(at),
    now: () => seen.time,
    later: (run, ms) => {
      const timer = { run, at: seen.time + ms };
      timers.add(timer);
      return () => timers.delete(timer);
    },
  });
  return {
    fingers,
    seen,
    wait(ms: number) {
      seen.time += ms;
      for (const timer of [...timers]) {
        if (timer.at <= seen.time) {
          timers.delete(timer);
          timer.run();
        }
      }
    },
    tap(at: Spot) {
      fingers.down(1, at);
      fingers.up(1, at);
    },
  };
}

describe("the fingers on the canvas of the phone", () => {
  it("moves the canvas as far as one finger goes, then draws it once", () => {
    const { fingers, seen, wait } = canvas();
    fingers.down(1, [100, 100]);
    fingers.move(1, [105, 100]);
    assert.deepEqual(seen.view, { scale: 2, x: 0, y: 0 });
    for (let x = 120; x <= 260; x += 20) {
      fingers.move(1, [x, 90]);
      assert.deepEqual(seen.view, { scale: 2, x: x - 100, y: -10 });
    }
    assert.equal(seen.rests, 0);
    fingers.up(1, [260, 90]);
    assert.equal(seen.rests, 1);
    wait(1000);
    assert.deepEqual(seen.taps, []);
  });

  it("zooms by two fingers about their middle, and goes on with the one that stays", () => {
    const { fingers, seen } = canvas();
    fingers.down(1, [100, 100]);
    fingers.down(2, [200, 100]);
    fingers.move(2, [300, 100]);
    fingers.move(1, [100, 100]);
    // Twice as far apart: twice as large, the point between them under their middle.
    assert.deepEqual(seen.view, { scale: 4, x: -100, y: -100 });
    // A third finger changes nothing of it.
    fingers.down(3, [500, 500]);
    fingers.move(3, [600, 600]);
    assert.deepEqual(seen.view, { scale: 4, x: -100, y: -100 });
    fingers.up(3, [600, 600]);
    fingers.up(2, [300, 100]);
    assert.equal(seen.rests, 0);
    fingers.move(1, [103, 100]);
    assert.deepEqual(seen.view, { scale: 4, x: -97, y: -100 });
    fingers.cancel(1);
    assert.equal(seen.rests, 1);
  });

  it("points at what one tap hits, once no second one follows", () => {
    const { seen, tap, wait } = canvas();
    tap([50, 60]);
    wait(200);
    assert.deepEqual(seen.taps, []);
    wait(200);
    assert.deepEqual(seen.taps, [[50, 60]]);
    // Two taps in two places are two taps.
    tap([50, 60]);
    wait(100);
    tap([150, 60]);
    wait(500);
    assert.deepEqual(seen.taps, [
      [50, 60],
      [50, 60],
      [150, 60],
    ]);
    assert.equal(seen.fits, 0);
    // The third of a double tap is a tap of its own.
    tap([50, 60]);
    tap([50, 60]);
    tap([50, 60]);
    assert.equal(seen.fits, 1);
    wait(500);
    assert.equal(seen.taps.length, 4);
  });

  it("fits by a double tap that points at nothing, though the second touch slips", () => {
    for (const slip of [0, 1, 20]) {
      const { fingers, seen, tap, wait } = canvas();
      tap([50, 60]);
      wait(100);
      fingers.down(1, [52, 60]);
      fingers.move(1, [52 + slip, 60]);
      fingers.up(1, [52 + slip, 60]);
      wait(1000);
      assert.equal(seen.fits, 1);
      assert.deepEqual(seen.taps, []);
      // One that goes further moves the canvas on from there.
      assert.deepEqual(seen.view, slip === 20 ? { ...FITTED, x: 30 } : FITTED);
    }
  });

  it("takes two quick moves, a long press and a finger that the system took for no tap", () => {
    const { fingers, seen, wait } = canvas();
    for (const from of [100, 150]) {
      fingers.down(1, [from, 100]);
      fingers.move(1, [from + 50, 100]);
      fingers.up(1, [from + 50, 100]);
      wait(50);
    }
    assert.deepEqual(seen.view, { scale: 2, x: 100, y: 0 });
    fingers.down(1, [10, 10]);
    wait(500);
    fingers.up(1, [10, 10]);
    fingers.down(1, [10, 10]);
    fingers.cancel(1);
    fingers.up(1, [10, 10]);
    fingers.move(1, [90, 10]);
    wait(1000);
    assert.deepEqual(seen.taps, []);
    assert.equal(seen.fits, 0);
    assert.equal(seen.rests, 2);
  });

  it("leaves a canvas that has no view yet as it is", () => {
    const { fingers, seen } = canvas(null);
    fingers.down(1, [100, 100]);
    fingers.move(1, [200, 100]);
    fingers.up(1, [200, 100]);
    assert.equal(seen.view, null);
    assert.equal(seen.rests, 0);
  });
});

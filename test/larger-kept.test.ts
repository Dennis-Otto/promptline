import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LARGER_IDLE,
  LARGER_MOST,
  LargerPictures,
} from "../src/renderer/larger-kept.ts";
import type { Pixels } from "../src/shared/png.ts";
import { browserTimer } from "./browser-timer.ts";

/** Pixels that say they take so many bytes, without taking them. */
const pixels = (byteLength: number): Pixels =>
  ({ width: 1, height: 1, rgba: { byteLength } }) as unknown as Pixels;

describe("the pictures that the model made larger", () => {
  it("come back once each, for the next size of their picture", () => {
    const kept = new LargerPictures(
      () => 1,
      () => {},
    );
    const one = pixels(4);
    kept.keep("one", one);
    assert.equal(kept.take("two"), undefined);
    assert.equal(kept.take("one"), one);
    // It went to the worker with its pixels.
    assert.equal(kept.take("one"), undefined);
  });

  it("stay within their bytes, the last one whatever it takes", () => {
    const kept = new LargerPictures(
      () => 1,
      () => {},
    );
    const third = Math.floor(LARGER_MOST / 3);
    for (const name of ["a", "b", "c"]) {
      kept.keep(name, pixels(third));
    }
    kept.keep("b", pixels(third));
    // One more: the oldest goes, which is a, as b came again.
    kept.keep("d", pixels(third));
    assert.deepEqual(
      ["a", "b", "c", "d"].filter((name) => kept.take(name)),
      ["b", "c", "d"],
    );
    kept.keep("small", pixels(4));
    kept.keep("huge", pixels(3 * LARGER_MOST));
    assert.equal(kept.take("small"), undefined);
    assert.ok(kept.take("huge"));
  });

  it("go once none was asked for in a while", () => {
    const waits: { run: () => void; ms: number }[] = [];
    const givenUp: unknown[] = [];
    const kept = new LargerPictures(
      (run, ms) => waits.push({ run, ms }),
      (timer) => givenUp.push(timer),
    );
    kept.keep("one", pixels(4));
    kept.keep("two", pixels(4));
    // Each use begins the wait anew.
    assert.deepEqual(givenUp, [null, 1]);
    assert.equal(waits.at(-1)?.ms, LARGER_IDLE);
    waits.at(-1)?.run();
    assert.equal(kept.take("one"), undefined);
    assert.equal(kept.take("two"), undefined);
    // Without any, nothing waits.
    assert.equal(waits.length, 2);
  });

  it("wait by the timer of the page as a browser wants it called", (context) => {
    context.mock.method(globalThis, "setTimeout", browserTimer);
    const kept = new LargerPictures();
    const one = pixels(4);
    kept.keep("one", one);
    assert.equal(kept.take("one"), one);
  });

  it("wait by the clock of the page", (context) => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    const kept = new LargerPictures();
    kept.keep("one", pixels(4));
    context.mock.timers.tick(LARGER_IDLE - 1);
    const one = kept.take("one");
    assert.ok(one);
    kept.keep("one", one);
    context.mock.timers.tick(LARGER_IDLE);
    assert.equal(kept.take("one"), undefined);
  });
});

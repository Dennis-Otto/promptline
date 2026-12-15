import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AGAIN_WITHIN, MOST_AGAIN, pageAgain } from "../src/main/page-again.ts";

describe("a page that broke down", () => {
  it("loads again after a crash or running out of memory, a few times within a while only", () => {
    let now = 0;
    const again = pageAgain(MOST_AGAIN, AGAIN_WITHIN, () => now);
    // Not where it ended as it should, or never started.
    assert.equal(again("clean-exit"), false);
    assert.equal(again("launch-failed"), false);
    assert.deepEqual(["crashed", "oom", "abnormal-exit", "killed"].map(again), [
      true,
      true,
      true,
      false,
    ]);
    // Once the while passed, as often again.
    now = AGAIN_WITHIN - 1;
    assert.equal(again("crashed"), false);
    now = AGAIN_WITHIN;
    assert.deepEqual(["crashed", "crashed", "crashed", "crashed"].map(again), [
      true,
      true,
      true,
      false,
    ]);
    // As Electron's clock says by default.
    assert.equal(pageAgain()("oom"), true);
  });
});

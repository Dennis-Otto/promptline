import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { KeptLast } from "../src/renderer/kept-last.ts";

describe("what was worked out last", () => {
  it("is kept while the same is asked, and made anew for anything else", () => {
    const kept = new KeptLast<number>();
    let made = 0;
    const make = () => {
      made += 1;
      return made;
    };
    const drawing = {};
    assert.equal(kept.of([drawing, "a", Number.NaN], make), 1);
    // A field without a number says the same as before too.
    assert.equal(kept.of([drawing, "a", Number.NaN], make), 1);
    assert.equal(kept.of([{}, "a", Number.NaN], make), 2);
    assert.equal(kept.of([{}, "a"], make), 3);
    const asked = [drawing];
    assert.equal(kept.of(asked, make), 4);
    // The list that asked may change after.
    asked.push({});
    assert.equal(kept.of([drawing], make), 4);
    kept.forget();
    assert.equal(kept.of([drawing], make), 5);
  });

  it("keeps nothing of what failed", () => {
    const kept = new KeptLast<string>();
    assert.throws(() =>
      kept.of([1], () => {
        throw new Error("No plate");
      }),
    );
    assert.equal(
      kept.of([1], () => "made"),
      "made",
    );
  });
});

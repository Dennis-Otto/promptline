import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CUP_RANGES,
  cupArtboard,
  cupOf,
  cupProblem,
  narrower,
  unrolledWidth,
} from "../src/shared/document/cup.ts";
import { createDocument, DocumentError } from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";

describe("a cup on the O1's rotary attachment", () => {
  it("unrolls round its widest end, less its handle, and says how much narrower it prints at its narrow end", () => {
    // The cup that xTool Studio measured: 86.9 mm and 67.1 mm across, 135.66 mm long.
    const cup = { top: 86.89, bottom: 67.1, handle: 0 };
    assert.equal(unrolledWidth(cup), 272.97);
    assert.equal(narrower(cup), 23);
    assert.equal(narrower({ top: 80, bottom: 80, handle: 0 }), 0);
    // A mug whose handle takes a quarter.
    assert.equal(unrolledWidth({ top: 80, bottom: 80, handle: 90 }), 188.5);
    assert.deepEqual(cupArtboard(cup, 135.656), {
      width: 272.97,
      height: 135.66,
      machine: "o1-rotary",
      cup,
    });
  });

  it("takes the cup of an artboard, or a straight one as round as it is wide", () => {
    const cup = { top: 70, bottom: 60, handle: 30 };
    assert.equal(cupOf({ width: 200, height: 90, cup }), cup);
    assert.deepEqual(cupOf({ width: 314.16, height: 150 }), {
      top: 100,
      bottom: 100,
      handle: 0,
    });
  });

  it("says why a cup is wrong, and a document refuses it", () => {
    assert.equal(cupProblem({ top: 80, bottom: 70, handle: 0 }), null);
    const [low, high] = CUP_RANGES.diameter;
    assert.equal(
      cupProblem({ top: low - 1, bottom: 70, handle: 0 }),
      `its top diameter is ${low} to ${high} mm`,
    );
    assert.equal(
      cupProblem({ top: 80, bottom: "70", handle: 0 }),
      `its bottom diameter is ${low} to ${high} mm`,
    );
    assert.equal(
      cupProblem({ top: 80, bottom: 70, handle: 200 }),
      "its handle takes 0 to 180 degrees",
    );
    assert.equal(cupProblem(null), `its top diameter is ${low} to ${high} mm`);
    assert.throws(
      () =>
        apply(createDocument(), {
          type: "set-artboard",
          artboard: {
            width: 100,
            height: 50,
            machine: "o1-rotary",
            cup: { top: 80, bottom: 70, handle: -5 },
          },
        }),
      (error: unknown) =>
        error instanceof DocumentError &&
        /The cup of the artboard is wrong: its handle takes/.test(
          error.message,
        ),
    );
  });
});

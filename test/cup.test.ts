import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bedAway,
  CUP_RANGES,
  cupArtboard,
  cupOf,
  cupProblem,
  isRotary,
  movedCup,
  narrower,
  unrolledWidth,
} from "../src/shared/document/cup.ts";
import { createDocument, DocumentError } from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";

describe("a cup on a rotary attachment", () => {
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

  it("is held on the X1 from outside with its top at the motor until told, and as it says from then on", () => {
    const mug = { top: 80, bottom: 80, handle: 0 };
    const held = { ...mug, grip: "outside", motorEnd: "top" } as const;
    assert.deepEqual(
      cupOf({ width: 251.33, height: 90, machine: "x1-rotary" }),
      held,
    );
    assert.deepEqual(cupArtboard(mug, 90, "x1-rotary").cup, held);
    const rolled = { ...mug, grip: "rollers", motorEnd: "bottom" } as const;
    const artboard = cupArtboard(rolled, 90, "x1-rotary");
    assert.deepEqual(artboard.cup, rolled);
    assert.deepEqual(cupOf(artboard), rolled);
    // The O1 holds a cup its own way, which it doesn't say.
    assert.deepEqual(cupArtboard(rolled, 90).cup, mug);
    assert.deepEqual(
      ["o1-rotary", "x1-rotary", "x1", undefined].map(isRotary),
      [true, true, false, false],
    );
  });

  it("is on the X1 5 to 200 mm across, and held as one of its ways", () => {
    const pen = { top: 8, bottom: 8, handle: 0 };
    assert.match(cupProblem(pen) ?? "", /10 to 300 mm/);
    assert.equal(cupProblem({ ...pen, grip: "inside" }), null);
    assert.equal(
      cupProblem({ ...pen, top: 201, grip: "inside" }),
      "its top diameter is 5 to 200 mm",
    );
    assert.equal(
      cupProblem({ ...pen, grip: "glue" }),
      "its grip is outside or inside or rollers",
    );
    assert.equal(
      cupProblem({ ...pen, grip: "inside", motorEnd: "left" }),
      "its motorEnd is top or bottom",
    );
  });

  it("goes from one rotary attachment to the other as it is, where that takes it", () => {
    const cup = { top: 86.9, bottom: 67.1, handle: 30 };
    const printed = cupArtboard(cup, 140);
    const engraved = cupArtboard(cup, 140, "x1-rotary");
    assert.deepEqual(movedCup(printed, "x1-rotary"), engraved);
    assert.deepEqual(movedCup(engraved, "o1-rotary"), printed);
    assert.equal(movedCup(engraved, "x1-rotary"), null);
    assert.equal(movedCup(engraved, "x1"), null);
    assert.equal(
      movedCup({ width: 615, height: 320, machine: "x1" }, "x1-rotary"),
      null,
    );
    // A pot of 250 mm is more than xTool Studio's canvas of the X1 has room for.
    assert.equal(
      movedCup(
        cupArtboard({ top: 250, bottom: 250, handle: 0 }, 90),
        "x1-rotary",
      ),
      null,
    );
  });

  it("takes the picture of a flat bed from under it, where there is one", () => {
    const document = createDocument();
    assert.deepEqual(bedAway(document), []);
    assert.deepEqual(
      bedAway({ ...document, bed: { shown: true, kept: false } }),
      [{ type: "set-bed", bed: null }],
    );
  });
});

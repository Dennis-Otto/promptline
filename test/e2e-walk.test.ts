import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chosenSteps, stepTimes } from "./e2e-walk.ts";

const WALK = [
  ["start", 1],
  ["project", 2, ["start"]],
  ["plates", 3],
  ["quote", 4],
  ["pictures", 5, ["project"]],
] as const;
const chosen = (environment: Record<string, string>) =>
  chosenSteps(WALK, "quote", environment).map(([name]) => name);

describe("the steps of the walk", () => {
  it("are all of them, unless the environment asks for some", () => {
    const all = ["start", "project", "plates", "quote", "pictures"];
    assert.deepEqual(chosen({}), all);
    assert.deepEqual(chosen({ PROMPTLINE_E2E_ONLY: "" }), all);
    assert.deepEqual(chosen({ PROMPTLINE_E2E_HALF: "" }), all);
  });

  it("are those named, in the order of the walk", () => {
    assert.deepEqual(chosen({ PROMPTLINE_E2E_ONLY: "quote, start," }), [
      "start",
      "quote",
    ]);
    assert.throws(
      () => chosen({ PROMPTLINE_E2E_ONLY: "plates,sheet" }),
      /no step sheet\. Its steps: start, project, plates, quote, pictures\./,
    );
  });

  it("come with those that they go on with", () => {
    assert.deepEqual(chosen({ PROMPTLINE_E2E_ONLY: "pictures" }), [
      "start",
      "project",
      "pictures",
    ]);
  });

  it("share the walk in two halves that leave none out", () => {
    assert.deepEqual(chosen({ PROMPTLINE_E2E_HALF: "1" }), [
      "start",
      "project",
      "plates",
    ]);
    assert.deepEqual(chosen({ PROMPTLINE_E2E_HALF: "2" }), [
      "start",
      "project",
      "quote",
      "pictures",
    ]);
    assert.throws(() => chosen({ PROMPTLINE_E2E_HALF: "3" }), /1 or 2, not 3/);
    assert.throws(
      () => chosenSteps(WALK, "gone", { PROMPTLINE_E2E_HALF: "1" }),
      /not at gone/,
    );
  });

  it("say how long they took, the longest first", () => {
    const took = [
      ["start", 1200],
      ["pictures", 7050],
      ["plates", 300],
    ] as const;
    assert.equal(
      stepTimes(took, 2),
      "The walk: 3 steps in 8.6 s; the longest: pictures 7.0 s, start 1.2 s.",
    );
  });
});

import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import {
  constrainedParts,
  constraintsProblem,
  movedParts,
  nextPoint,
  pointsOf,
  type Solver,
} from "../src/shared/document/constraints.ts";
import { type Draft, parsePath } from "../src/shared/document/path-data.ts";
import { makeSolver } from "../src/shared/document/solver.ts";

const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);

describe("constraints on the sides of a path", () => {
  let solve: Solver;
  before(async () => {
    solve = await makeSolver();
  });

  it("are each a kind on a side from a point, a length above 0 for length", () => {
    assert.equal(
      constraintsProblem([
        { kind: "horizontal", from: 0 },
        { kind: "length", from: 2, length: 10 },
      ]),
      null,
    );
    for (const wrong of [
      null,
      Array.from({ length: 501 }, () => ({ kind: "vertical", from: 0 })),
      [null],
      [{ kind: "round", from: 0 }],
      [{ kind: "vertical", from: -1 }],
      [{ kind: "vertical", from: 0.5 }],
      [{ kind: "length", from: 0 }],
      [{ kind: "length", from: 0, length: 0 }],
      [{ kind: "vertical", from: 0, length: 3 }],
    ]) {
      assert.match(String(constraintsProblem(wrong)), /list|horizontal/);
    }
  });

  it("name the point after a point, round a closed part and not past an open one", () => {
    const parts = parsePath("M0 0 L1 0 L1 1 Z M5 5 L6 5") as Draft[];
    assert.equal(nextPoint(parts, 0), 1);
    assert.equal(nextPoint(parts, 2), 0);
    assert.equal(nextPoint(parts, 3), 4);
    assert.equal(nextPoint(parts, 4), null);
    assert.equal(nextPoint(parts, 9), null);
    assert.equal(nextPoint(parsePath("M0 0 Z") as Draft[], 0), null);
    assert.deepEqual(pointsOf(parts).length, 5);
  });

  it("move each point with its handles to where the solver put it", () => {
    const parts = parsePath("M0 0 C1 1 2 1 3 0") as Draft[];
    const moved = movedParts(parts, [[10, 0]]);
    assert.deepEqual(moved[0]?.anchors[0], { at: [10, 0], out: [11, 1] });
    assert.deepEqual(moved[0]?.anchors[1]?.at, [3, 0]);
  });

  it("make a side horizontal and of a length, the fixed point staying", () => {
    const parts = parsePath("M0 0 L30 7 L30 40") as Draft[];
    const kept = constrainedParts(
      parts,
      [
        { kind: "horizontal", from: 0 },
        { kind: "length", from: 0, length: 50 },
        { kind: "vertical", from: 1 },
      ],
      [0],
      solve,
    );
    assert.ok(kept);
    const [a, b, c] = pointsOf(kept);
    assert.deepEqual(a, [0, 0]);
    near(b?.[1] ?? Number.NaN, 0);
    near(Math.abs(b?.[0] ?? Number.NaN), 50);
    near(c?.[0] ?? Number.NaN, b?.[0] ?? Number.NaN);
    // Without constraints, or one past the end of an open part, nothing moves.
    assert.deepEqual(constrainedParts(parts, [], [0], solve), parts);
    assert.deepEqual(
      constrainedParts(parts, [{ kind: "vertical", from: 2 }], [0], solve),
      parts,
    );
  });

  it("find no way for constraints that contradict each other", () => {
    const parts = parsePath("M0 0 L10 0") as Draft[];
    assert.equal(
      constrainedParts(
        parts,
        [
          { kind: "horizontal", from: 0 },
          { kind: "vertical", from: 0 },
          { kind: "length", from: 0, length: 10 },
        ],
        [0],
        solve,
      ),
      null,
    );
  });
});

import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import {
  constrainedParts,
  constraintsProblem,
  linkOperations,
  movedParts,
  nextPoint,
  pinsAfterInsert,
  pinsAfterRemove,
  pointsOf,
  type Solver,
  withPins,
} from "../src/shared/document/constraints.ts";
import type { Document, Id, Path } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { type Draft, parsePath } from "../src/shared/document/path-data.ts";
import { makeSolver } from "../src/shared/document/solver.ts";
import { design, layer, path } from "./solid-geometry-fixtures.ts";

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

  it("keep a point pinned on its point of another path as points come and go there", () => {
    const pin = (from: number, point: number) => ({
      kind: "pin" as const,
      from,
      at: [0, 0] as const,
      on: { id: "rail", point },
      offset: [1, 2] as const,
    });
    const document = design([
      [
        layer("cut", "cut"),
        [
          path("rail", "M0 0 L10 0 L20 0 L30 0"),
          path("arm", "M1 2 L21 2 L40 40", {
            constraints: [
              pin(0, 0),
              pin(1, 2),
              { kind: "vertical", from: 1 },
              { kind: "pin", from: 2, at: [40, 40] },
            ],
          }),
          path("free", "M0 0 L1 1", {
            constraints: [{ kind: "horizontal", from: 0 }],
          }),
        ],
      ],
    ]);
    /** The points of the rail that the arm is pinned on, after a step. */
    const pinnedOn = (operations: readonly Operation[]) => {
      const after = applyAll(document, [...operations]).document;
      return (after.objects.arm as Path).constraints?.map(
        (each) => each.on?.point,
      );
    };
    assert.deepEqual(pinnedOn(pinsAfterInsert(document, "rail", 1)), [
      0,
      3,
      undefined,
      undefined,
    ]);
    assert.deepEqual(pinnedOn(pinsAfterRemove(document, "rail", 1)), [
      0,
      1,
      undefined,
      undefined,
    ]);
    // Pinned on the point that went, it is held where it lies.
    const held = applyAll(document, pinsAfterRemove(document, "rail", 2))
      .document.objects.arm as Path;
    assert.deepEqual(held.constraints?.[1], {
      kind: "pin",
      from: 1,
      at: [0, 0],
    });
    // After the last of them, and on a path that none is pinned on, nothing changes.
    assert.deepEqual(pinsAfterInsert(document, "rail", 3), []);
    assert.deepEqual(pinsAfterRemove(document, "free", 0), []);
    // With the step of the points, the arm stays where it is on the rail.
    const step = withPins(
      {
        label: "Add a point",
        operations: [
          {
            type: "update-object" as const,
            id: "rail" as Id,
            patch: { d: "M0 0 L5 0 L10 0 L20 0 L30 0" },
          },
        ],
      },
      pinsAfterInsert(document, "rail", 1),
    );
    const settled = (from: Document) => {
      const linked = applyAll(from, linkOperations(from, solve)).document;
      return pointsOf(parsePath((linked.objects.arm as Path).d) as Draft[])[1];
    };
    assert.deepEqual(settled(document), [21, 2]);
    assert.deepEqual(
      settled(applyAll(document, step?.operations ?? []).document),
      [21, 2],
    );
    assert.equal(withPins(null, []), null);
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

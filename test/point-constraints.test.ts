import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  constraintLabel,
  inspect,
  pointHtml,
} from "../src/renderer/inspector.ts";
import { constraintMarks } from "../src/renderer/marks.ts";
import {
  constrainEdit,
  constrainedParts,
  constraintsAfterInsert,
  constraintsAfterRemove,
  constraintsProblem,
  holds,
  keepsSide,
  linkedPlace,
  linkOperations,
  nearestObjectPoint,
  objectPoints,
  pairs,
  previousPoint,
  relinker,
  type SideConstraint,
  type Solver,
  smoothed,
  solverSides,
} from "../src/shared/document/constraints.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  type Draft,
  type Point,
  parsePath,
} from "../src/shared/document/path-data.ts";
import { makeSolver, sharedSolver } from "../src/shared/document/solver.ts";

const near = (actual: number | undefined, expected: number) =>
  assert.ok(
    actual !== undefined && Math.abs(actual - expected) < 1e-3,
    `${actual} is not ${expected}`,
  );

function withObjects(...objects: Partial<DrawObject>[]): Document {
  return applyAll(
    createDocument(),
    objects.map((object, index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object: {
        transform: [1, 0, 0, 1, 0, 0],
        style: DEFAULT_STYLE,
        process: "cut",
        name: object.id,
        ...object,
      } as never,
    })),
  ).document;
}

const path = (d: string, extra: Partial<Path> = {}): Partial<DrawObject> =>
  ({ id: "p", kind: "path", d, ...extra }) as Partial<DrawObject>;

/** The points of the path after a step, in its own coordinates. */
function pointsAfter(
  document: Document,
  made: ReturnType<typeof constrainEdit>,
): Point[] {
  assert.ok(typeof made !== "string", String(made));
  const after = applyAll(document, made.operations).document.objects.p as Path;
  return (parsePath(after.d) as Draft[]).flatMap((part) =>
    part.anchors.map((anchor) => anchor.at),
  );
}

describe("constraints between points of a path", () => {
  let solve: Solver;
  before(async () => {
    solve = await makeSolver();
  });

  it("are checked as the document reads them", () => {
    assert.equal(
      constraintsProblem([
        { kind: "coincident", from: 0, other: 2 },
        { kind: "distance", from: 0, other: 1, length: 5 },
        { kind: "symmetric", from: 0, other: 1, axis: 2 },
        { kind: "tangent", from: 1 },
        { kind: "pin", from: 0, at: [1, 2], on: { id: "r", point: 1 } },
        {
          kind: "pin",
          from: 1,
          at: [1, 2],
          on: { id: "r", point: 0 },
          offset: [2, -3],
        },
      ]),
      null,
    );
    for (const wrong of [
      { kind: "coincident", from: 0 },
      { kind: "coincident", from: 0, other: 0 },
      { kind: "distance", from: 0, other: 1 },
      { kind: "symmetric", from: 0, other: 1 },
      { kind: "tangent", from: 0, axis: 1 },
      { kind: "tangent", from: 0, other: 1 },
      { kind: "pin", from: 0, at: [0, 0], on: { id: "", point: 0 } },
      { kind: "pin", from: 0, at: [0, 0], on: { id: "r", point: -1 } },
      { kind: "pin", from: 0, at: [0, 0], on: null },
      {
        kind: "pin",
        from: 0,
        at: [0, 0],
        on: { id: "r", point: 0 },
        offset: [1],
      },
      { kind: "pin", from: 0, at: [0, 0], offset: [1, 1] },
      { kind: "horizontal", from: 0, on: { id: "r", point: 0 } },
    ]) {
      assert.match(
        constraintsProblem([wrong]) as string,
        /coincident, distance, symmetric or tangent/,
        JSON.stringify(wrong),
      );
    }
    assert.equal(pairs("distance"), true);
    assert.equal(pairs("length"), false);
    assert.equal(keepsSide({ kind: "tangent", from: 0 }), false);
    assert.equal(keepsSide({ kind: "symmetric", from: 0 }), false);
    assert.equal(keepsSide({ kind: "vertical", from: 0 }), true);
  });

  it("puts a point on another, the point from staying", () => {
    const document = withObjects(path("M0 0 L30 0 L30 20 L5 20"));
    const made = constrainEdit(
      document,
      "p",
      { kind: "coincident", from: 0, other: 3 },
      solve,
    );
    assert.ok(typeof made !== "string");
    assert.equal(made.label, "Keep a point on another");
    const points = pointsAfter(document, made);
    near(points[3]?.[0], 0);
    near(points[3]?.[1], 0);
    near(points[0]?.[0], 0);
  });

  it("keeps two points a distance apart, along the way they lie, in place of the pair that was", () => {
    const document = withObjects(
      path("M0 0 L30 0 L30 40", {
        constraints: [{ kind: "coincident", from: 2, other: 0 }],
      }),
    );
    // The new pair of the same two points takes the place of the old one, whichever way round.
    const made = constrainEdit(
      document,
      "p",
      { kind: "distance", from: 0, other: 2, length: 25 },
      solve,
    );
    assert.ok(typeof made !== "string");
    assert.equal(made.label, "Keep two points 25 mm apart");
    const points = pointsAfter(document, made);
    near(Math.hypot(points[2]?.[0] ?? 0, points[2]?.[1] ?? 0), 25);
    near(points[2]?.[1], 20);
    const kept = (
      applyAll(document, made.operations).document.objects.p as Path
    ).constraints;
    assert.deepEqual(kept, [
      { kind: "distance", from: 0, other: 2, length: 25 },
    ]);
  });

  it("keeps two points as they are about a side of no length, which mirrors nothing", () => {
    const points: Point[] = [
      [5, 5],
      [5, 5],
      [0, 0],
      [3, 4],
    ];
    assert.ok(
      holds(points, { kind: "symmetric", from: 2, to: 3, with: [0, 1] }),
    );
    // About a side of a length it doesn't hold: neither lies across it.
    points[1] = [5, 15];
    assert.ok(
      !holds(points, { kind: "symmetric", from: 2, to: 3, with: [0, 1] }),
    );
  });

  it("mirrors a point about a side, and keeps it so as the points move", () => {
    const document = withObjects(path("M0 0 L0 40 L-10 20 L13 25"));
    const made = constrainEdit(
      document,
      "p",
      { kind: "symmetric", from: 2, other: 3, axis: 0 },
      solve,
    );
    assert.ok(typeof made !== "string");
    assert.equal(made.label, "Keep two points symmetric about a side");
    const points = pointsAfter(document, made);
    near(points[3]?.[0], 10);
    near(points[3]?.[1], 20);
    // Moved, the point takes the other along, mirrored.
    const parts = parsePath(
      (applyAll(document, made.operations).document.objects.p as Path).d,
    ) as Draft[];
    const moved = parts.map((part) => ({
      ...part,
      anchors: part.anchors.map((anchor, index) =>
        index === 2 ? { ...anchor, at: [-4, 30] as Point } : anchor,
      ),
    }));
    const solved = constrainedParts(
      moved,
      [{ kind: "symmetric", from: 2, other: 3, axis: 0 }],
      [0, 1, 2],
      solve,
    );
    const at = solved?.[0]?.anchors[3]?.at;
    near(at?.[0], 4);
    near(at?.[1], 30);
  });

  it("holds the pinned path in place while it keeps a pair", () => {
    const document = withObjects(
      path("M0 0 L30 0 L30 20", {
        constraints: [{ kind: "pin", from: 0, at: [0, 0] }],
      }),
    );
    const made = constrainEdit(
      document,
      "p",
      { kind: "coincident", from: 2, other: 1 },
      solve,
    );
    const points = pointsAfter(document, made);
    near(points[1]?.[0], 30);
    near(points[1]?.[1], 20);
  });

  it("says why a pair can't be kept", () => {
    const document = withObjects(path("M0 0 L30 0 L30 20"));
    const ask = (constraint: SideConstraint) =>
      constrainEdit(document, "p", constraint, solve);
    assert.equal(
      ask({ kind: "coincident", from: 0, other: 0 }),
      "The other point is no other point of the path.",
    );
    assert.equal(
      ask({ kind: "coincident", from: 0, other: 9 }),
      "The other point is no other point of the path.",
    );
    assert.equal(
      ask({ kind: "symmetric", from: 0, other: 1, axis: 2 }),
      "The axis starts no side of the path.",
    );
    assert.equal(
      ask({ kind: "distance", from: 0, other: 1, length: 0 }),
      "Two points are a distance above 0 mm apart.",
    );
    assert.equal(
      ask({ kind: "distance", from: 0, other: 1 }),
      "Two points are a distance above 0 mm apart.",
    );
    // Two pins and a pair between them that can't hold.
    const pinned = withObjects(
      path("M0 0 L30 0 L30 20", {
        constraints: [
          { kind: "pin", from: 0, at: [0, 0] },
          { kind: "pin", from: 1, at: [30, 0] },
        ],
      }),
    );
    assert.equal(
      constrainEdit(
        pinned,
        "p",
        { kind: "coincident", from: 0, other: 1 },
        solve,
      ),
      "The constraints of the path contradict each other.",
    );
  });

  it("start from what lies there: two points on each other, an axis of no length, a tangent among others", () => {
    const document = withObjects(
      path("M0 0 L0 0 L20 0 C25 5 30 5 40 0", {
        constraints: [
          { kind: "tangent", from: 2 },
          { kind: "pin", from: 0, at: [0, 0] },
        ],
      }),
    );
    const apart = pointsAfter(
      document,
      constrainEdit(
        document,
        "p",
        { kind: "distance", from: 0, other: 1, length: 5 },
        solve,
      ),
    );
    near(apart[1]?.[0], 5);
    near(apart[1]?.[1], 0);
    assert.notEqual(
      constrainEdit(
        document,
        "p",
        { kind: "symmetric", from: 2, other: 3, axis: 0 },
        solve,
      ),
      "The axis starts no side of the path.",
    );
    const made = constrainEdit(
      document,
      "p",
      { kind: "tangent", from: 2 },
      solve,
    );
    assert.ok(typeof made !== "string");
    assert.deepEqual(
      (applyAll(document, made.operations).document.objects.p as Path)
        .constraints,
      [
        { kind: "pin", from: 0, at: [0, 0] },
        { kind: "tangent", from: 2 },
      ],
    );
  });

  it("checks that each pair holds", () => {
    const points: Point[] = [
      [0, 0],
      [0, 0],
      [3, 4],
      [0, 10],
      [-2, 5],
      [2, 5],
    ];
    assert.equal(holds(points, { kind: "coincident", from: 0, to: 1 }), true);
    assert.equal(holds(points, { kind: "coincident", from: 0, to: 2 }), false);
    assert.equal(
      holds(points, { kind: "distance", from: 0, to: 2, length: 5 }),
      true,
    );
    assert.equal(
      holds(points, { kind: "symmetric", from: 4, to: 5, with: [0, 3] }),
      true,
    );
    assert.equal(
      holds(points, { kind: "symmetric", from: 4, to: 2, with: [0, 3] }),
      false,
    );
    // About a slanted axis that starts elsewhere: across it, their middle on it.
    const slanted: Point[] = [
      [10, 20],
      [40, 60],
      [22 + 8, 36 - 6],
      [22 - 8, 36 + 6],
      [22 - 5, 36 + 6],
      [22 - 8 - 4, 36 + 6 + 3],
    ];
    for (const [to, mirrored] of [
      [3, true],
      [4, false],
      [5, false],
    ] as const) {
      assert.equal(
        holds(slanted, { kind: "symmetric", from: 2, to, with: [0, 1] }),
        mirrored,
        `${to}`,
      );
    }
  });

  it("gives the solver the pairs, leaving out those past the points and an axis without a side", () => {
    const parts = parsePath("M0 0 L10 0 L10 10") as Draft[];
    assert.deepEqual(
      solverSides(parts, [
        { kind: "coincident", from: 0, other: 2 },
        { kind: "distance", from: 0, other: 1, length: 4 },
        { kind: "symmetric", from: 0, other: 2, axis: 1 },
        { kind: "symmetric", from: 0, other: 2, axis: 2 },
        { kind: "coincident", from: 0, other: 7 },
        { kind: "coincident", from: 7, other: 0 },
        { kind: "tangent", from: 1 },
      ]),
      [
        { kind: "coincident", from: 0, to: 2 },
        { kind: "distance", from: 0, to: 1, length: 4 },
        { kind: "symmetric", from: 0, to: 2, with: [1, 2] },
      ],
    );
  });

  it("renumbers the points and the axis of a pair as points come and go", () => {
    const parts = parsePath("M0 0 L10 0 L10 10 L0 10 Z") as Draft[];
    const kept: SideConstraint[] = [
      { kind: "symmetric", from: 0, other: 3, axis: 1 },
      { kind: "distance", from: 2, other: 3, length: 5 },
      { kind: "tangent", from: 3 },
    ];
    assert.deepEqual(constraintsAfterInsert(kept, 3), [
      { kind: "symmetric", from: 0, other: 4, axis: 1 },
      { kind: "distance", from: 2, other: 4, length: 5 },
      { kind: "tangent", from: 4 },
    ]);
    // A point inside the side of the axis splits it: the symmetry goes.
    assert.deepEqual(constraintsAfterInsert(kept, 2), [
      { kind: "distance", from: 3, other: 4, length: 5 },
      { kind: "tangent", from: 4 },
    ]);
    // The point of a pair gone, the pair goes; the axis is a side that stays.
    assert.deepEqual(constraintsAfterRemove(parts, kept, 3), []);
    assert.deepEqual(constraintsAfterRemove(parts, kept, 0), [
      { kind: "distance", from: 1, other: 2, length: 5 },
      { kind: "tangent", from: 2 },
    ]);
  });
});

describe("tangent curves at a point", () => {
  let solve: Solver;
  before(async () => {
    solve = await makeSolver();
  });

  const CURVE = "M0 0 C0 10 10 20 20 20 C30 30 40 20 50 0";

  it("turn the handle in to the line of the handle out, keeping its length", () => {
    const document = withObjects(path(CURVE));
    const made = constrainEdit(
      document,
      "p",
      { kind: "tangent", from: 1 },
      solve,
    );
    assert.ok(typeof made !== "string");
    assert.equal(made.label, "Keep the curves at a point tangent");
    const after = applyAll(document, made.operations).document.objects
      .p as Path;
    const anchor = (parsePath(after.d) as Draft[])[0]?.anchors[1];
    const length = Math.hypot(10, 0);
    // Out goes to (30, 30): along (1, 1); in turns to come along it.
    near(anchor?.in?.[0], 20 - length / Math.SQRT2);
    near(anchor?.in?.[1], 20 - length / Math.SQRT2);
    assert.deepEqual(after.constraints, [{ kind: "tangent", from: 1 }]);
  });

  it("only at a point between two sides with a handle", () => {
    const document = withObjects(path("M0 0 L10 0 L20 5 C25 5 30 0 40 0"));
    for (const from of [0, 1, 3]) {
      assert.equal(
        constrainEdit(document, "p", { kind: "tangent", from }, solve),
        "Only a point between two sides, at least one of them a curve, keeps them tangent.",
      );
    }
    assert.ok(
      typeof constrainEdit(
        document,
        "p",
        { kind: "tangent", from: 2 },
        solve,
      ) !== "string",
    );
  });

  it("keep the handle that the user moved, else the one out", () => {
    const parts = parsePath(CURVE) as Draft[];
    const constraints: SideConstraint[] = [{ kind: "tangent", from: 1 }];
    const kept = smoothed(parts, constraints, { point: 1, handle: "in" });
    const anchor = kept[0]?.anchors[1];
    // In stays at (10, 20), out turns to go on along (1, 0), its length kept.
    assert.deepEqual(anchor?.in, [10, 20]);
    near(anchor?.out?.[0], 20 + Math.hypot(10, 10));
    near(anchor?.out?.[1], 20);
    // The out of another point moved: the point keeps its out.
    const other = smoothed(parts, constraints, { point: 0, handle: "out" });
    near(other[0]?.anchors[1]?.out?.[0], 30);
    // Without tangents, the parts as they are.
    assert.deepEqual(smoothed(parts, []), parts);
  });

  it("go on along the straight side where a point has one handle", () => {
    // Only out: the side in is straight, from (0, 0) to (10, 0).
    const out = parsePath("M0 0 L10 0 C10 10 20 10 20 0") as Draft[];
    const turned = smoothed(out, [{ kind: "tangent", from: 1 }]);
    near(turned[0]?.anchors[1]?.out?.[0], 20);
    near(turned[0]?.anchors[1]?.out?.[1], 0);
    // A side that slants and starts elsewhere: 10 mm on along (8, 6).
    const slant = parsePath("M2 1 L10 7 C10 17 20 10 20 0") as Draft[];
    const on = smoothed(slant, [{ kind: "tangent", from: 1 }]);
    near(on[0]?.anchors[1]?.out?.[0], 18);
    near(on[0]?.anchors[1]?.out?.[1], 13);
    const back = parsePath("M0 0 C0 10 10 -3 10 7 L18 13") as Draft[];
    const comes = smoothed(back, [{ kind: "tangent", from: 1 }]);
    near(comes[0]?.anchors[1]?.in?.[0], 2);
    near(comes[0]?.anchors[1]?.in?.[1], 1);
    // Only in: the side out is straight, on to (20, 10).
    const into = parsePath("M0 0 C0 10 10 0 10 10 L20 10") as Draft[];
    const along = smoothed(into, [{ kind: "tangent", from: 1 }]);
    near(along[0]?.anchors[1]?.in?.[0], 0);
    near(along[0]?.anchors[1]?.in?.[1], 10);
    // No handle, or a handle on the point itself: as it is.
    const plain = parsePath("M0 0 L10 0 L20 0") as Draft[];
    assert.deepEqual(smoothed(plain, [{ kind: "tangent", from: 1 }]), plain);
    const flat = parsePath("M0 0 C0 0 10 0 10 0 L20 0") as Draft[];
    const zero = smoothed(flat, [{ kind: "tangent", from: 0 }]);
    assert.deepEqual(zero[0]?.anchors[0], flat[0]?.anchors[0]);
  });

  it("are kept by constrainedParts with nothing else to solve, a pin moving its point first", () => {
    const parts = parsePath(CURVE) as Draft[];
    const solved = constrainedParts(
      parts,
      [
        { kind: "tangent", from: 1 },
        { kind: "pin", from: 0, at: [1, 1] },
      ],
      [],
      solve,
    );
    assert.deepEqual(solved?.[0]?.anchors[0]?.at, [1, 1]);
    const free = constrainedParts(
      parts,
      [{ kind: "tangent", from: 1 }],
      [],
      solve,
    );
    near(free?.[0]?.anchors[1]?.in?.[0], 20 - 10 / Math.SQRT2);
  });

  it("know the point before each point", () => {
    const parts = parsePath("M0 0 L1 0 L1 1 Z M5 5 L6 5") as Draft[];
    assert.equal(previousPoint(parts, 1), 0);
    assert.equal(previousPoint(parts, 0), 2);
    assert.equal(previousPoint(parts, 3), null);
    assert.equal(previousPoint(parts, 4), 3);
    assert.equal(previousPoint(parts, 9), null);
    assert.equal(previousPoint(parsePath("M0 0 Z") as Draft[], 0), null);
  });
});

describe("a point pinned on another object", () => {
  let solve: Solver;
  before(async () => {
    solve = await makeSolver();
  });

  const RECT = {
    id: "r",
    kind: "rect",
    width: 40,
    height: 20,
    cornerRadius: 0,
    transform: [1, 0, 0, 1, 100, 50],
  } as Partial<DrawObject>;

  it("takes the points of each kind of object on the artboard", () => {
    assert.deepEqual(objectPoints(RECT as DrawObject), [
      [100, 50],
      [140, 50],
      [140, 70],
      [100, 70],
    ]);
    assert.deepEqual(
      objectPoints({
        kind: "ellipse",
        radiusX: 3,
        radiusY: 4,
        transform: [1, 0, 0, 1, 7, 8],
      } as unknown as DrawObject),
      [[7, 8]],
    );
    assert.deepEqual(
      objectPoints({
        kind: "path",
        d: "M0 0 L2 0",
        transform: [2, 0, 0, 2, 1, 1],
      } as unknown as DrawObject),
      [
        [1, 1],
        [5, 1],
      ],
    );
    assert.deepEqual(
      objectPoints({
        kind: "path",
        d: "x",
        transform: [1, 0, 0, 1, 0, 0],
      } as unknown as DrawObject),
      [],
    );
    assert.deepEqual(
      objectPoints({
        kind: "text",
        transform: [1, 0, 0, 1, 0, 0],
      } as unknown as DrawObject),
      [],
    );
  });

  it("goes there, offset, in the coordinates of its path, and follows it in the history", () => {
    const document = withObjects(
      RECT,
      path("M0 0 L30 0 L30 20", { transform: [1, 0, 0, 1, 10, 10] }),
    );
    const made = constrainEdit(
      document,
      "p",
      { kind: "pin", from: 0, on: { id: "r", point: 2 }, offset: [5, -5] },
      solve,
    );
    assert.ok(typeof made !== "string");
    assert.equal(made.label, "Pin a point on another object");
    const pinned = applyAll(document, made.operations).document;
    const constraint = (pinned.objects.p as Path).constraints?.[0];
    assert.deepEqual(constraint?.at, [135, 55]);
    assert.deepEqual(constraint?.offset, [5, -5]);
    near(pointsAfter(document, made)[0]?.[0], 135);
    // The rectangle moves: in the same step, the point goes along.
    const history = new History(pinned);
    history.relink = (each) => linkOperations(each, solve);
    const moved = history.commit({
      label: "Move",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "r",
          patch: { transform: [1, 0, 0, 1, 0, 0] },
        },
      ],
    });
    const after = moved.objects.p as Path;
    assert.deepEqual(after.constraints?.[0]?.at, [35, 5]);
    assert.match(after.d, /^M 35 5 L 30 0/);
    // Where all is where it belongs, nothing moves.
    assert.deepEqual(linkOperations(moved, solve), []);
    // Moved only across, and then only down, the point goes along as well.
    for (const [x, y] of [
      [20, 0],
      [20, 30],
    ] as const) {
      const next = history.commit({
        label: "Move",
        author: { kind: "user" },
        operations: [
          {
            type: "update-object",
            id: "r",
            patch: { transform: [1, 0, 0, 1, x, y] },
          },
        ],
      });
      assert.deepEqual((next.objects.p as Path).constraints?.[0]?.at, [
        35 + x,
        5 + y,
      ]);
    }
  });

  it("lands on the other's point however the path is turned, scaled and leant", () => {
    const transform = [2, 1, -0.5, 3, 40, -7] as const;
    const document = withObjects(RECT, path("M0 0 L30 0", { transform }));
    const [x, y] = linkedPlace(
      document,
      document.objects.p as DrawObject,
      { id: "r", point: 2 },
      [5, -5],
    ) as [number, number];
    const [a, b, c, d, e, f] = transform;
    near(a * x + c * y + e, 140 + 5);
    near(b * x + d * y + f, 70 - 5);
  });

  it("refuses its own path, an object gone, or a point that it hasn't", () => {
    const document = withObjects(RECT, path("M0 0 L30 0"));
    for (const on of [
      { id: "p", point: 0 },
      { id: "gone", point: 0 },
      { id: "r", point: 9 },
    ]) {
      assert.equal(
        constrainEdit(document, "p", { kind: "pin", from: 0, on }, solve),
        "The other object has no such point.",
      );
    }
    const flat = withObjects(
      RECT,
      path("M0 0 L30 0", { transform: [0, 0, 0, 0, 0, 0] }),
    );
    assert.equal(
      linkedPlace(flat, flat.objects.p as DrawObject, { id: "r", point: 0 }),
      null,
    );
  });

  it("moves nothing where the other object is gone or the constraints find no way", () => {
    const pin = (from: number): SideConstraint => ({
      kind: "pin",
      from,
      at: [0, 0],
      on: { id: "r", point: 0 },
    });
    const gone = withObjects(path("M0 0 L30 0", { constraints: [pin(0)] }));
    assert.deepEqual(linkOperations(gone, solve), []);
    // Both ends on the same corner, a side 30 mm long between them: no way.
    const stuck = withObjects(
      RECT,
      path("M0 0 L30 0", {
        constraints: [
          { kind: "length", from: 0, length: 30 },
          { ...pin(0), at: [1, 1] },
          { ...pin(1), at: [2, 2] },
        ],
      }),
    );
    assert.deepEqual(linkOperations(stuck, solve), []);
  });

  it("list a pin on another object by its name in the inspector", () => {
    const document = withObjects(
      RECT,
      path("M0 0 L30 0", {
        constraints: [
          { kind: "pin", from: 0, at: [100, 50], on: { id: "r", point: 0 } },
          { kind: "pin", from: 1, at: [1, 1], on: { id: "gone", point: 0 } },
        ],
      }),
    );
    const bounds = () => null;
    assert.deepEqual(
      inspect(document, ["p"], bounds).constraints?.map((each) => each.label),
      ["Point 1: pinned on r", "Point 2: pinned"],
    );
  });

  it("is found as the point of another object nearest to a click", () => {
    const document = withObjects(RECT, path("M139 51 L0 0"));
    assert.deepEqual(nearestObjectPoint(document, [139, 51], 3, "p"), {
      id: "r",
      point: 1,
    });
    assert.deepEqual(nearestObjectPoint(document, [139, 51], 3, "r"), {
      id: "p",
      point: 0,
    });
    assert.equal(nearestObjectPoint(document, [120, 60], 3, "p"), null);
  });

  it("is brought along by the history once the solver has loaded, which loads once", async () => {
    let loads = 0;
    let fail = true;
    const relink = relinker(async () => {
      loads += 1;
      if (fail) {
        throw new Error("no WASM");
      }
      return solve;
    });
    const plain = withObjects(RECT);
    assert.deepEqual(relink(plain), []);
    assert.equal(loads, 0);
    const linked = withObjects(
      { ...RECT, transform: [1, 0, 0, 1, 0, 0] },
      path("M0 0 L30 0", {
        constraints: [
          { kind: "pin", from: 0, at: [100, 50], on: { id: "r", point: 0 } },
        ],
      }),
    );
    assert.deepEqual(relink(linked), []);
    await new Promise((done) => setTimeout(done, 0));
    // A failed load tries again at the next step.
    fail = false;
    assert.deepEqual(relink(linked), []);
    assert.deepEqual(relink(linked), []);
    await new Promise((done) => setTimeout(done, 0));
    assert.equal(loads, 2);
    const [moved] = relink(linked);
    assert.equal(moved?.type, "update-object");
    assert.equal(await sharedSolver(), await sharedSolver());
  });

  it("comes from the chat, with the other object by its name", async () => {
    const space: Workspace = {
      history: new History(
        withObjects(RECT, path("M0 0 L30 0 L30 20 C40 20 50 30 50 40"), {
          id: "q",
          kind: "path",
          d: "M0 0 L0 40 L-10 20 L13 25",
        }),
      ),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "constrain_side");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, { id: "p", ...args } as never) as Promise<{
        constraints: number;
      }>;
    assert.equal(
      (
        await call({
          from: 0,
          kind: "pin",
          on: { id: "r", point: 0 },
          offset: [1, 2],
        })
      ).constraints,
      1,
    );
    assert.deepEqual(
      (space.history.document.objects.p as Path).constraints?.[0]?.on,
      { id: "r", point: 0 },
    );
    await call({ from: 1, kind: "distance", other: 2, length: 15 });
    await call({ from: 1, kind: "coincident", other: 3 });
    await call({ from: 2, kind: "tangent" });
    await call({ id: "q", from: 2, kind: "symmetric", other: 3, axis: 0 });
    await assert.rejects(
      call({ from: 1, kind: "distance", other: 2 }),
      /needs its length/,
    );
    await assert.rejects(
      call({ from: 1, kind: "coincident" }),
      /needs the other/,
    );
    await assert.rejects(
      call({ from: 1, kind: "symmetric", other: 2 }),
      /side of their axis/,
    );
    await assert.rejects(
      call({ from: 1, kind: "vertical", on: { id: "r", point: 0 } }),
      /Only a pin/,
    );
    await assert.rejects(
      call({ from: 1, kind: "vertical", offset: [1, 1] }),
      /Only a pin/,
    );
    await assert.rejects(call({ from: 0, kind: "tangent" }), DocumentError);
  });
});

describe("the point constraints in the window", () => {
  it("say on the canvas what keeps each point, beside it", () => {
    const parts = parsePath("M0 0 L40 0 L40 30 L0 30 Z") as Draft[];
    assert.deepEqual(
      constraintMarks(
        parts,
        [
          { kind: "coincident", from: 0, other: 2 },
          { kind: "distance", from: 0, other: 1, length: 12.5 },
          { kind: "symmetric", from: 1, other: 3, axis: 0 },
          { kind: "tangent", from: 2 },
          { kind: "tangent", from: 9 },
        ],
        "de",
      ),
      [
        { at: [0, 0], text: "◎ P3 · ⟷ P2 12,5 mm", point: true },
        { at: [40, 0], text: "⇋ P4 S1", point: true },
        { at: [40, 30], text: "⌒", point: true },
      ],
    );
  });

  it("list each in the inspector, a pin by the name of its object", () => {
    assert.equal(
      constraintLabel({ kind: "coincident", from: 0, other: 2 }),
      "Point 1: on point 3",
    );
    assert.equal(
      constraintLabel(
        { kind: "distance", from: 0, other: 2, length: 7.5 },
        "de",
      ),
      "Punkt 1: 7,5 mm von Punkt 3",
    );
    assert.equal(
      constraintLabel({ kind: "symmetric", from: 1, other: 2, axis: 4 }),
      "Point 2: mirrored to point 3 about side 5",
    );
    assert.equal(
      constraintLabel({ kind: "tangent", from: 1 }, "de"),
      "Punkt 2: Kurven tangential",
    );
    const on: SideConstraint = {
      kind: "pin",
      from: 0,
      at: [0, 0],
      on: { id: "r", point: 0 },
    };
    assert.equal(
      constraintLabel(on, "en", "Plate"),
      "Point 1: pinned on Plate",
    );
    assert.equal(constraintLabel(on, "en"), "Point 1: pinned");
  });

  it("are buttons of the point, which ask for the click that they wait for", () => {
    const html = pointHtml([1, 2], "Bracket", "en", {
      kinds: ["pin-on", "tangent"],
      length: "10",
      distance: "7,5",
      curve: true,
      relating: "symmetric-axis",
    });
    assert.match(html, /data-act="constrain:pin-on" aria-pressed="true"/);
    assert.match(html, /data-act="constrain:tangent" aria-pressed="true"/);
    assert.match(html, /data-act="constrain:symmetric" aria-pressed="true"/);
    assert.match(html, /name="constrain-distance" value="7,5"/);
    assert.match(
      html,
      /Click the point that starts the side to mirror about\./,
    );
    const waiting = (relating: string) =>
      pointHtml([1, 2], "Bracket", "de", { kinds: [], length: "", relating });
    assert.match(waiting("pin-on"), /Klicke einen Punkt eines anderen Objekts/);
    assert.match(waiting("distance"), /Klicke den anderen Punkt des Pfads\./);
    assert.match(
      waiting("parallel"),
      /Klicke den Punkt, mit dem die andere Seite beginnt\./,
    );
    const plain = pointHtml([1, 2], "Bracket", "en", { kinds: [], length: "" });
    assert.equal(plain.includes("constrain:tangent"), false);
    assert.match(plain, /name="constrain-distance" value="10"/);
  });
});

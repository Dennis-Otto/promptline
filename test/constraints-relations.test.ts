import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { pointHtml } from "../src/renderer/inspector.ts";
import {
  constrainEdit,
  constrainedParts,
  constraintsAfterInsert,
  constraintsAfterRemove,
  constraintsProblem,
  pathConstraints,
  pointsOf,
  type SideConstraint,
  type Solver,
} from "../src/shared/document/constraints.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { type Draft, parsePath } from "../src/shared/document/path-data.ts";
import { makeSolver } from "../src/shared/document/solver.ts";

function withPath(d: string): Document {
  return apply(createDocument(), {
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object: {
      id: "p",
      kind: "path",
      name: "Plate",
      transform: [1, 0, 0, 1, 0, 0],
      style: DEFAULT_STYLE,
      process: "cut",
      d,
    } as never,
  }).document;
}

const QUAD = "M0 0 L40 3 L35 30 L-2 25 Z";
// The path data keeps a thousandth of a mm.
const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-3, `${actual} is not ${expected}`);
/** The sine and the cosine of the angle between two sides. */
function angle(
  [ax, ay]: [number, number],
  [bx, by]: [number, number],
): { sin: number; cos: number } {
  const size = Math.hypot(ax, ay) * Math.hypot(bx, by);
  return { sin: (ax * by - ay * bx) / size, cos: (ax * bx + ay * by) / size };
}
/** The direction of the side from a point to the next of the four. */
function side(document: Document, from: number): [number, number] {
  const path = document.objects.p;
  assert.ok(path?.kind === "path");
  const points = pointsOf(parsePath(path.d) as Draft[]);
  const [a, b] = [points[from], points[(from + 1) % points.length]];
  assert.ok(a && b);
  return [b[0] - a[0], b[1] - a[1]];
}

describe("constraints between two sides of a path", () => {
  let solve: Solver;
  before(async () => {
    solve = await makeSolver();
  });
  const step = (document: Document, constraint: SideConstraint) => {
    const made = constrainEdit(document, "p", constraint, solve);
    assert.ok(typeof made !== "string", String(made));
    return { made, document: applyAll(document, made.operations).document };
  };

  it("name another point, which differs from the first, and only for a relation", () => {
    assert.equal(
      constraintsProblem([
        { kind: "parallel", from: 0, other: 2 },
        { kind: "equal", from: 1, other: 3 },
      ]),
      null,
    );
    for (const wrong of [
      [{ kind: "parallel", from: 0 }],
      [{ kind: "perpendicular", from: 0, other: 0 }],
      [{ kind: "equal", from: 0, other: -1 }],
      [{ kind: "horizontal", from: 0, other: 1 }],
    ]) {
      assert.match(String(constraintsProblem(wrong)), /another point/);
    }
  });

  it("keep a side parallel, perpendicular and as long as another", () => {
    let document = withPath(QUAD);
    const parallel = step(document, { kind: "parallel", from: 2, other: 0 });
    assert.equal(parallel.made.label, "Keep a side parallel to another");
    document = parallel.document;
    const perpendicular = step(document, {
      kind: "perpendicular",
      from: 1,
      other: 0,
    });
    assert.equal(
      perpendicular.made.label,
      "Keep a side perpendicular to another",
    );
    document = perpendicular.document;
    const equal = step(document, { kind: "equal", from: 3, other: 1 });
    assert.equal(equal.made.label, "Keep a side as long as another");
    document = equal.document;
    const [a, b, c, d] = [0, 1, 2, 3].map((from) => side(document, from)) as [
      [number, number],
      [number, number],
      [number, number],
      [number, number],
    ];
    near(angle(a, c).sin, 0);
    near(angle(a, b).cos, 0);
    near(Math.hypot(...d) / Math.hypot(...b), 1);
    assert.equal(pathConstraints(document.objects.p).length, 3);
  });

  it("take the place of the same relation the other way round, and of a direction", () => {
    let document = withPath(QUAD);
    document = step(document, { kind: "parallel", from: 2, other: 0 }).document;
    document = step(document, { kind: "parallel", from: 0, other: 2 }).document;
    assert.deepEqual(pathConstraints(document.objects.p), [
      { kind: "parallel", from: 0, other: 2 },
    ]);
    document = step(document, { kind: "horizontal", from: 0 }).document;
    document = step(document, { kind: "equal", from: 0, other: 2 }).document;
    assert.deepEqual(pathConstraints(document.objects.p), [
      { kind: "horizontal", from: 0 },
      { kind: "equal", from: 0, other: 2 },
    ]);
    // A side of no length gets one, and turns as the other one does.
    const flat = step(withPath("M0 0 L0 0 L0 10 L5 10 Z"), {
      kind: "perpendicular",
      from: 0,
      other: 1,
    }).document;
    near(angle(side(flat, 0), side(flat, 1)).cos, 0);
  });

  it("leave out a relation to a side that the path no longer has", () => {
    const parts = parsePath("M0 0 L10 0 L10 10") as Draft[];
    assert.deepEqual(
      constrainedParts(
        parts,
        [{ kind: "parallel", from: 0, other: 2 }],
        [0],
        solve,
      ),
      parts,
    );
  });

  it("say why where the other point starts no other side", () => {
    const document = withPath("M0 0 L10 0 L10 10");
    for (const other of [undefined, 0, 2, 9]) {
      assert.equal(
        constrainEdit(
          document,
          "p",
          {
            kind: "parallel",
            from: 0,
            ...(other === undefined ? {} : { other }),
          },
          solve,
        ),
        "The other point starts no other side of the path.",
      );
    }
  });

  it("move with their sides as points come and go, and go with them", () => {
    const kept: SideConstraint[] = [
      { kind: "parallel", from: 0, other: 2 },
      { kind: "equal", from: 3, other: 1 },
    ];
    assert.deepEqual(constraintsAfterInsert(kept, 2), [
      { kind: "parallel", from: 0, other: 3 },
    ]);
    assert.deepEqual(constraintsAfterInsert(kept, 3), [
      { kind: "equal", from: 4, other: 1 },
    ]);
    const parts = parsePath(QUAD) as Draft[];
    assert.deepEqual(constraintsAfterRemove(parts, kept, 1), []);
    assert.deepEqual(
      constraintsAfterRemove(
        parsePath("M0 0 L1 0 L2 0 L3 0 L4 0 L5 0 L6 0") as Draft[],
        kept,
        6,
      ),
      kept,
    );
  });

  it("come from the chat, which names the other side", async () => {
    const space: Workspace = {
      history: new History(withPath(QUAD)),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "constrain_side");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as Promise<unknown>;
    assert.deepEqual(
      await call({ id: "p", from: 2, kind: "parallel", other: 0 }),
      { id: "p", constraints: 1 },
    );
    await assert.rejects(
      call({ id: "p", from: 1, kind: "equal" }),
      /needs the other/,
    );
  });

  it("wait in the inspector for the other side, and tell why one failed", () => {
    const html = pointHtml([0, 0], "Plate", "de", {
      kinds: ["parallel"],
      length: "1",
      relating: "equal",
    });
    assert.match(
      html,
      /data-act="constrain:parallel" aria-pressed="true">Parallel<\/button><button type="button" data-act="constrain:perpendicular" aria-pressed="false">Rechtwinklig<\/button><button type="button" data-act="constrain:equal" aria-pressed="true">Gleich lang<\/button><p class="hint" role="status">Klicke den Punkt/,
    );
    assert.match(
      pointHtml([0, 0], "Plate", "en", {
        kinds: [],
        length: "1",
        problem: "No <way>",
      }),
      /<p class="hint" role="alert">No &lt;way&gt;<\/p>/,
    );
  });
});

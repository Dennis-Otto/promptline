import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { pointHtml } from "../src/renderer/inspector.ts";
import {
  constrainEdit,
  constrainedParts,
  constraintsAfterInsert,
  constraintsAfterRemove,
  constraintsProblem,
  holds,
  keptSides,
  pathConstraints,
  pathFreedom,
  pinned,
  pins,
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

const QUAD = "M0 0 L40 3 L35 30 L-2 25 Z";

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

describe("a pin of a point of a path", () => {
  let solve: Solver;
  before(async () => {
    solve = await makeSolver();
  });
  const step = (document: Document, constraint: SideConstraint) => {
    const made = constrainEdit(document, "p", constraint, solve);
    assert.ok(typeof made !== "string", String(made));
    return { made, document: applyAll(document, made.operations).document };
  };
  const points = (document: Document) =>
    (parsePath((document.objects.p as { d: string }).d) as Draft[]).flatMap(
      (part) => part.anchors.map((anchor) => anchor.at),
    );

  it("holds its point where it is, even an end of an open part, the others moving around it", () => {
    const { made, document } = step(withPath("M0 0 L10 0 L10 10"), {
      kind: "pin",
      from: 2,
    });
    assert.equal(made.label, "Pin a point");
    assert.deepEqual(pathConstraints(document.objects.p), [
      { kind: "pin", from: 2, at: [10, 10] },
    ]);
    // A pin again takes the place of the first, where it says.
    const moved = step(document, { kind: "pin", from: 2, at: [12, 10] });
    assert.deepEqual(pathConstraints(moved.document.objects.p), [
      { kind: "pin", from: 2, at: [12, 10] },
    ]);
    assert.deepEqual(points(moved.document)[2], [12, 10]);
    assert.equal(
      constrainEdit(document, "p", { kind: "pin", from: 7 }, solve),
      "The path has no such point to pin.",
    );
    // Two pins farther apart than the side between them may be long contradict it.
    const sized = step(withPath("M0 0 L10 0 L10 10"), {
      kind: "length",
      from: 0,
      length: 10,
    }).document;
    const one = step(sized, { kind: "pin", from: 0 }).document;
    assert.equal(
      constrainEdit(one, "p", { kind: "pin", from: 1, at: [20, 0] }, solve),
      "The constraints of the path contradict each other.",
    );
    assert.equal(
      constrainEdit(document, "gone", { kind: "pin", from: 0 }, solve),
      "That point starts no side of a path.",
    );
  });

  it("holds the place of the path, so that the sides keep their sizes around it", () => {
    let document = step(withPath(QUAD), { kind: "pin", from: 2 }).document;
    for (const constraint of [
      { kind: "horizontal", from: 0 },
      { kind: "vertical", from: 1 },
      { kind: "horizontal", from: 2 },
      { kind: "vertical", from: 3 },
      { kind: "length", from: 0, length: 40 },
      { kind: "length", from: 1, length: 30 },
    ] as SideConstraint[]) {
      document = step(document, constraint).document;
    }
    assert.deepEqual(points(document), [
      [-5, 0],
      [35, 0],
      [35, 30],
      [-5, 30],
    ]);
    const parts = parsePath((document.objects.p as { d: string }).d) as Draft[];
    assert.equal(
      pathFreedom(parts, pathConstraints(document.objects.p), solve),
      0,
    );
    // A drag of the pinned point leaves it where its pin holds it.
    const dragged = parts.map((part) => ({
      ...part,
      anchors: part.anchors.map((anchor, at) =>
        at === 2 ? { at: [50, 50] as [number, number] } : anchor,
      ),
    }));
    const kept = constrainedParts(
      dragged,
      pathConstraints(document.objects.p),
      [2],
      solve,
    );
    assert.deepEqual(kept?.[0]?.anchors[2]?.at, [35, 30]);
  });

  it("moves pinned points alone where no side is kept, and leaves the rest", () => {
    const parts = parsePath("M0 0 L10 0 L10 10") as Draft[];
    const kept = constrainedParts(
      parts,
      [{ kind: "pin", from: 1, at: [11, 1] }],
      [],
      solve,
    );
    assert.deepEqual(
      kept?.[0]?.anchors.map((anchor) => anchor.at),
      [
        [0, 0],
        [11, 1],
        [10, 10],
      ],
    );
    assert.deepEqual(
      pinned(parts, [
        { kind: "pin", from: 9, at: [1, 1] },
        { kind: "horizontal", from: 0 },
      ]),
      {
        points: [
          [0, 0],
          [10, 0],
          [10, 10],
        ],
        held: [],
      },
    );
    assert.equal(pins({ kind: "horizontal", from: 0 }), false);
  });

  it("is a point and where it stays, and stays with its point as others come and go", () => {
    assert.equal(
      constraintsProblem([{ kind: "pin", from: 0, at: [1, 2] }]),
      null,
    );
    for (const wrong of [
      [{ kind: "pin", from: 0 }],
      [{ kind: "pin", from: 0, at: [1] }],
      [{ kind: "pin", from: 0, at: [1, Number.NaN] }],
      [{ kind: "horizontal", from: 0, at: [1, 2] }],
    ]) {
      assert.match(String(constraintsProblem(wrong)), /pin/);
    }
    const kept: SideConstraint[] = [
      { kind: "pin", from: 1, at: [1, 1] },
      { kind: "horizontal", from: 1 },
    ];
    // A point added after the pinned one splits its side, not the pin.
    assert.deepEqual(constraintsAfterInsert(kept, 2), [
      { kind: "pin", from: 1, at: [1, 1] },
    ]);
    const parts = parsePath("M0 0 L10 0 L10 10 L0 10") as Draft[];
    // Its side ends at the point taken away; the pin goes with its own point only.
    assert.deepEqual(constraintsAfterRemove(parts, kept, 2), [
      { kind: "pin", from: 1, at: [1, 1] },
    ]);
    assert.deepEqual(constraintsAfterRemove(parts, kept, 1), []);
    // The canvas draws kept sides, which a pin is none of.
    assert.deepEqual(keptSides(parts, [kept[0] as SideConstraint]), []);
  });

  it("checks that each kind holds, so that a constraint the solver left counts as none", () => {
    const at = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 20],
    ] as [number, number][];
    const side = (kind: SideConstraint["kind"], extra = {}) => ({
      kind,
      from: 0,
      to: 1,
      ...extra,
    });
    assert.equal(holds(at, side("horizontal")), true);
    assert.equal(holds(at, side("vertical")), false);
    assert.equal(holds(at, side("length", { length: 10 })), true);
    assert.equal(holds(at, side("length", { length: 9 })), false);
    const other = { with: [1, 2] as const };
    assert.equal(holds(at, side("perpendicular", other)), true);
    assert.equal(holds(at, side("parallel", other)), false);
    assert.equal(holds(at, side("equal", other)), true);
    assert.equal(holds(at, side("angle", { ...other, angle: -90 })), true);
    assert.equal(holds(at, side("angle", { ...other, angle: 90 })), false);
    assert.equal(
      holds(at, { kind: "equal", from: 1, to: 2, with: [2, 3] }),
      false,
    );
    // A side of no length is parallel to nothing in particular.
    const point = [
      [5, 5],
      [5, 5],
    ] as [number, number][];
    assert.equal(
      holds(point, { kind: "parallel", from: 0, to: 1, with: [0, 1] }),
      true,
    );
  });

  it("shows in the inspector of a point, at an end too, and says when the path is fixed", () => {
    const end = pointHtml([0, 0], "Plate", "de", {
      kinds: ["pin"],
      length: "1",
      hasSide: false,
      placed: true,
      freedom: 0,
    });
    assert.match(
      end,
      /<span class="title">Dieser Punkt<\/span><button type="button" data-act="constrain:pin" aria-pressed="true" title="Hält den Punkt[^"]*">Festhalten<\/button>[\s\S]*Abstand halten<\/button><p class="hint freedom" data-freedom="0">Vollständig bestimmt<\/p>/,
    );
    assert.equal(end.includes("constrain:horizontal"), false);
    assert.match(
      pointHtml([0, 0], "Plate", "en", {
        kinds: [],
        length: "1",
        placed: true,
        freedom: 2,
      }),
      /data-act="constrain:horizontal"[\s\S]*Degrees of freedom left: 2</,
    );
  });

  it("comes from the chat as a kind of constrain_side", async () => {
    const space: Workspace = {
      history: new History(withPath(QUAD)),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "constrain_side");
    assert.ok(tool);
    assert.deepEqual(
      await (tool.run(space, {
        id: "p",
        from: 0,
        kind: "pin",
      } as never) as Promise<unknown>),
      { id: "p", constraints: 1, freedom: 6 },
    );
  });
});

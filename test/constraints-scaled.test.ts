import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  constrainEdit,
  objectPoints,
  relinker,
  type SideConstraint,
} from "../src/shared/document/constraints.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type Id,
  type Matrix,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { makeSolver } from "../src/shared/document/solver.ts";
import { transformEdit, turnAbout } from "../src/shared/document/transform.ts";

const solve = await makeSolver();

/** A path of its data and its constraints. */
function path(id: Id, d: string, constraints?: SideConstraint[]): Path {
  return {
    id,
    kind: "path",
    name: id,
    transform: [1, 0, 0, 1, 0, 0],
    style: DEFAULT_STYLE,
    process: null,
    d,
    ...(constraints ? { constraints } : {}),
  };
}

/** A drawing of the paths on its one layer. */
const drawing = (...paths: Path[]): Document =>
  applyAll(
    createDocument(),
    paths.map((object, index) => ({
      type: "add-object",
      layer: "layer-1",
      index,
      object,
    })),
  ).document;

/** The path of an id once a matrix on the artboard transformed objects. */
function transformed(document: Document, ids: Id[], matrix: Matrix): Path {
  const step = transformEdit(document, ids, matrix, "Scale");
  assert.ok(step);
  return applyAll(document, step.operations).document.objects[
    ids[0] as Id
  ] as Path;
}

const PLATE = "M0 0 L40 0 L40 20 L0 20 Z";

describe("the constraints of a scaled path", () => {
  it("go with its points, so that the next change leaves it as it is", () => {
    const plate = path("plate", PLATE, [
      { kind: "length", from: 0, length: 40 },
      { kind: "distance", from: 0, other: 2, length: Math.hypot(40, 20) },
      { kind: "pin", from: 2, at: [40, 20] },
    ]);
    const twice = transformed(drawing(plate), ["plate"], [2, 0, 0, 2, 0, 0]);
    assert.deepEqual(twice.constraints, [
      { kind: "length", from: 0, length: 80 },
      { kind: "distance", from: 0, other: 2, length: 89.4427 },
      { kind: "pin", from: 2, at: [80, 40] },
    ]);
    const next = constrainEdit(
      drawing(twice),
      "plate",
      { kind: "horizontal", from: 0 },
      solve,
    );
    assert.ok(typeof next !== "string", String(next));
    const after = applyAll(drawing(twice), next.operations).document;
    assert.equal(
      (after.objects.plate as Path).d,
      "M 0 0 L 80 0 L 80 40 L 0 40 Z",
    );
  });

  it("keep what still holds of a path scaled more one way than the other", () => {
    // A square of diagonals beside a level side: its sides are alike and at right angles.
    const diamond = path(
      "diamond",
      "M10 0 L20 10 L10 20 L0 10 Z M0 30 L10 30",
      [
        { kind: "perpendicular", from: 1, other: 0 },
        { kind: "equal", from: 2, other: 0 },
        { kind: "equal", from: 3, other: 0 },
        { kind: "parallel", from: 2, other: 0 },
        { kind: "length", from: 0, length: Math.hypot(10, 10) },
        { kind: "horizontal", from: 4 },
        { kind: "length", from: 4, length: 10 },
        { kind: "angle", from: 0, other: 4, angle: 45 },
        { kind: "symmetric", from: 1, other: 3, axis: 0 },
      ],
    );
    const wide = transformed(drawing(diamond), ["diamond"], [3, 0, 0, 1, 0, 0]);
    assert.deepEqual(wide.constraints, [
      { kind: "equal", from: 2, other: 0 },
      { kind: "equal", from: 3, other: 0 },
      { kind: "parallel", from: 2, other: 0 },
      { kind: "length", from: 0, length: 31.6228 },
      { kind: "horizontal", from: 4 },
      { kind: "length", from: 4, length: 30 },
    ]);
    // Where none holds any more, the path keeps none.
    const angled = path("bend", "M0 0 L10 10 L20 0", [
      { kind: "perpendicular", from: 1, other: 0 },
    ]);
    const flat = transformed(drawing(angled), ["bend"], [1, 0, 0, 0.5, 0, 0]);
    assert.equal(flat.constraints, undefined);
  });

  it("grow by the scale where the points of a side lie on each other", () => {
    const dot = path("dot", "M5 5 L5 5 L9 9", [
      { kind: "length", from: 0, length: 4 },
    ]);
    const twice = transformed(drawing(dot), ["dot"], [2, 0, 0, 2, 0, 0]);
    assert.deepEqual(twice.constraints, [
      { kind: "length", from: 0, length: 8 },
    ]);
  });

  it("stay as they are on data that no path is read from", () => {
    const kept: SideConstraint[] = [{ kind: "length", from: 0, length: 4 }];
    const broken = drawing(path("broken", "M0 0 X", kept));
    const turned = transformed(broken, ["broken"], turnAbout(90, [0, 0]));
    assert.deepEqual(turned.constraints, kept);
  });

  it("keep a pin as far from the point of an object that is turned with the path", async () => {
    const post = path("post", "M60 60 L70 60");
    const line = path("line", "M0 0 L50 50", [
      {
        kind: "pin",
        from: 1,
        at: [50, 50],
        on: { id: "post", point: 0 },
        offset: [-10, -10],
      },
    ]);
    const document = drawing(line, post);
    const turn = turnAbout(90, [0, 0]);
    const both = transformed(document, ["line", "post"], turn);
    assert.deepEqual(both.constraints?.[0]?.offset, [10, -10]);
    const alone = transformed(document, ["line"], turn);
    assert.deepEqual(alone.constraints?.[0]?.offset, [-10, -10]);
    // The history leaves the end where the turn put it.
    const history = new History(document);
    const relink = relinker(async () => solve);
    relink(document);
    await new Promise((done) => setImmediate(done));
    history.relink = relink;
    const step = transformEdit(document, ["line", "post"], turn, "Turn");
    assert.ok(step);
    history.commit({ ...step, author: { kind: "user" } });
    const end = objectPoints(history.document.objects.line as Path)[1];
    assert.ok(
      end && Math.hypot(end[0] + 50, end[1] - 50) < 1e-3,
      JSON.stringify(end),
    );
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pointsEdit } from "../src/renderer/tools/points.ts";
import {
  constraintsAfterInsert,
  constraintsAfterRemove,
  keptSides,
  pathConstraints,
  type SideConstraint,
} from "../src/shared/document/constraints.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
} from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { type Draft, parsePath } from "../src/shared/document/path-data.ts";

const kept: SideConstraint[] = [
  { kind: "horizontal", from: 0 },
  { kind: "length", from: 1, length: 10 },
  { kind: "vertical", from: 2 },
  { kind: "vertical", from: 4 },
];

function withPath(constraints?: SideConstraint[]): Document {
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
      d: "M0 0 L10 0 L10 10 Z",
      ...(constraints ? { constraints } : {}),
    } as never,
  }).document;
}

describe("the constraints of a path as its points come and go", () => {
  it("lose the side a new point splits and move the later ones up", () => {
    assert.deepEqual(constraintsAfterInsert(kept, 2), [
      { kind: "horizontal", from: 0 },
      { kind: "vertical", from: 3 },
      { kind: "vertical", from: 5 },
    ]);
  });

  it("lose the sides at a point taken away and move the later ones down", () => {
    // Two parts: a closed triangle of points 0 to 2, an open line of points 3 to 5.
    const parts = parsePath("M0 0 L10 0 L10 10 Z M20 0 L30 0 L40 0") as Draft[];
    assert.deepEqual(constraintsAfterRemove(parts, kept, 2), [
      { kind: "horizontal", from: 0 },
      { kind: "vertical", from: 3 },
    ]);
    // The first point of a closed part ends its last side, which goes too.
    assert.deepEqual(constraintsAfterRemove(parts, kept, 0), [
      { kind: "length", from: 0, length: 10 },
      { kind: "vertical", from: 3 },
    ]);
  });

  it("show the sides they keep, each once, and none past the end of a part", () => {
    const parts = parsePath("M0 0 L10 0 L10 10") as Draft[];
    assert.deepEqual(
      keptSides(parts, [
        { kind: "horizontal", from: 0 },
        { kind: "length", from: 0, length: 10 },
        { kind: "vertical", from: 2 },
      ]),
      [
        [
          [0, 0],
          [10, 0],
        ],
      ],
    );
  });

  it("are those of a path, and none of any other object", () => {
    const document = withPath(kept);
    assert.deepEqual(pathConstraints(document.objects.p), kept);
    assert.deepEqual(pathConstraints(withPath().objects.p), []);
    assert.deepEqual(pathConstraints(undefined), []);
  });

  it("go with the edited points, and away where none are left", () => {
    const parts = parsePath("M0 0 L10 0 L20 10 Z") as Draft[];
    const patch = (edit: ReturnType<typeof pointsEdit>) =>
      (
        edit?.operations[0] as unknown as
          | { patch: Record<string, unknown> }
          | undefined
      )?.patch ?? {};
    const document = withPath(kept.slice(0, 2));
    assert.deepEqual(
      patch(pointsEdit(document, "p", parts, "Move", [kept[0] as never]))
        .constraints,
      [kept[0]],
    );
    const none = patch(pointsEdit(document, "p", parts, "Move", []));
    assert.ok("constraints" in none && none.constraints === undefined);
    // A path without constraints gets none, and without a list they stay as they are.
    assert.ok(
      !("constraints" in patch(pointsEdit(withPath(), "p", parts, "Move", []))),
    );
    assert.ok(
      !("constraints" in patch(pointsEdit(document, "p", parts, "Move"))),
    );
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { serialize } from "node:v8";
import { applyAll } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { solidModel } from "../src/shared/solid/model.ts";
import {
  packedLines,
  packedModel,
  packedPart,
  packShape,
  SAME_WITHIN,
  sameShape,
  shapeForm,
  shapeLines,
} from "../src/shared/solid/packed.ts";
import {
  assembledDesign,
  largeAssembly,
  stackedPlacement,
  wheelId,
} from "./model3d-large.ts";

const SQUARE: Point[] = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];
const HOLE: Point[] = [
  [4, 4],
  [4, 6],
  [6, 6],
];

describe("the model packed for the 3D view of the window", () => {
  it("packs the outline and then each hole into one array, and gives them back as lines", () => {
    const shape = packShape(SQUARE, [HOLE]);
    assert.deepEqual(
      [...shape.points],
      [0, 0, 10, 0, 10, 10, 0, 10, 4, 4, 4, 6, 6, 6],
    );
    assert.deepEqual(shape.sizes, [4, 3]);
    assert.deepEqual(shapeLines(shape), [SQUARE, HOLE]);
    assert.deepEqual(shapeLines(packShape([], [])), [[]]);
  });

  it("packs the same lines once, and lines that changed anew", () => {
    const holes = [HOLE];
    const once = packedLines(SQUARE, holes);
    assert.equal(packedLines(SQUARE, holes), once);
    const other = packedLines(SQUARE, [HOLE]);
    assert.notEqual(other, once);
    assert.deepEqual(other, once);
  });

  it("knows the copies of a shape by the size of its box and its points, within thousandths of a mm", () => {
    const shape = packShape(SQUARE, [HOLE]);
    const moved = packShape(
      SQUARE.map(([x, y]) => [x + 0.002, y - 0.002] as Point),
      [HOLE],
    );
    assert.equal(shapeForm(shape, 10, 10), "1000x1000:4,3");
    assert.equal(shapeForm(moved, 10.002, 9.9999), "1000x1000:4,3");
    assert.ok(sameShape(shape, moved));
    assert.ok(
      !sameShape(
        shape,
        packShape(
          SQUARE.map(([x, y]) => [x + SAME_WITHIN * 1.1, y] as Point),
          [HOLE],
        ),
      ),
    );
    assert.ok(!sameShape(shape, packShape(SQUARE, [])));
    assert.ok(!sameShape(shape, packShape(SQUARE, [HOLE, HOLE])));
    assert.ok(!sameShape(shape, packShape(HOLE, [SQUARE])));
    // One point of all moved, the first or the last, is another shape; so are the same
    // points shared out among the holes otherwise.
    const [first, ...others] = SQUARE as [Point, ...Point[]];
    assert.ok(!sameShape(shape, packShape([[1, first[1]], ...others], [HOLE])));
    assert.ok(
      !sameShape(shape, packShape(SQUARE, [[...HOLE.slice(0, 2), [6, 7]]])),
    );
    assert.ok(
      !sameShape(
        packShape(SQUARE, [HOLE, SQUARE]),
        packShape(SQUARE, [[...HOLE, first], others]),
      ),
    );
    assert.ok(
      !sameShape(shape, packShape([...SQUARE, [0, 5]], [HOLE.slice(1)])),
    );
  });

  it("keeps each part packed while the model keeps it, and the points of one that only moved", () => {
    const design = assembledDesign(30);
    const model = solidModel(design, []);
    const packed = packedModel(model);
    assert.equal(packed.parts.length, 30);
    const [first] = packed.parts;
    assert.ok(first);
    assert.equal("outline" in first, false);
    assert.equal("holes" in first, false);
    assert.equal(first.shape.sizes.length, 2);
    assert.equal(packedPart(model.parts[0] as never), first);
    assert.deepEqual(shapeLines(first.shape), [
      model.parts[0]?.outline,
      ...(model.parts[0]?.holes ?? []),
    ]);
    // Every wheel is a copy of the first, elsewhere on its plate.
    assert.equal(new Set(model.parts.map((part) => part.form)).size, 1);
    // One wheel placed elsewhere: its part is made again, its packed points stay.
    const assembly = largeAssembly(30);
    const id = wheelId(4);
    const moved = applyAll(design, [
      {
        type: "set-assembly",
        assembly: {
          ...assembly,
          parts: {
            ...assembly.parts,
            [id]: { ...stackedPlacement(4), at: [500, 0, 3] },
          },
        },
      },
    ]).document;
    const again = packedModel(solidModel(moved, []));
    const changed = again.parts.filter((part, at) => part !== packed.parts[at]);
    assert.deepEqual(
      changed.map((part) => part.id),
      [id],
    );
    assert.equal(changed[0]?.shape, packed.parts[4]?.shape);
  });

  it("goes by IPC in a fraction of the bytes and the work of the lines of points", () => {
    const model = solidModel(assembledDesign(12), []);
    const plain = serialize(model).length;
    const packed = serialize(packedModel(model)).length;
    assert.ok(packed < plain * 0.75, `${packed} of ${plain} bytes`);
  });
});

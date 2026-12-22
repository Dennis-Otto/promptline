/**
 * Tests of which parts of a model touch by their material, where their boxes meet
 * also round a hole, in a bay or beside a part at a slant.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Point } from "../src/shared/document/path-data.ts";
import { contactOf } from "../src/shared/solid/contact.ts";
import type { ModelPart, SolidModel } from "../src/shared/solid/model.ts";

const square = (
  x: number,
  y: number,
  width: number,
  height: number,
): Point[] => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
];

/** A plate that lies flat, its face up at a height, its corner at a place. */
function plate(
  id: string,
  at: readonly [number, number, number],
  outline: readonly Point[],
  holes: readonly (readonly Point[])[] = [],
): ModelPart {
  return {
    id,
    name: id,
    width: Math.max(...outline.map((point) => point[0])),
    height: Math.max(...outline.map((point) => point[1])),
    outline,
    holes,
    frame: { origin: at, x: [1, 0, 0], down: [0, -1, 0], normal: [0, 0, 1] },
  } as unknown as ModelPart;
}

const model = (...parts: ModelPart[]): SolidModel =>
  ({ thickness: 3, parts }) as unknown as SolidModel;

describe("the parts of a model that touch", () => {
  it("are those whose edges or faces meet, with the play of a kit, not those whose boxes do", () => {
    const { floor, near, touches } = contactOf(
      model(
        // A ring on the floor with a hole of 20 mm.
        plate("ring", [0, 40, 3], square(0, 0, 40, 40), [
          square(10, 10, 20, 20),
        ]),
        // In the hole: a disc with 0.2 mm of play at a side, and one in the middle of it.
        plate("tight", [10.2, 30, 3], square(0, 0, 8, 8)),
        plate("free", [22, 22, 3], square(0, 0, 4, 4)),
        // On the ring, on nothing over the hole, and far away.
        plate("on", [2, 38, 6], square(0, 0, 6, 6)),
        plate("over", [16, 24, 6], square(0, 0, 6, 6)),
        plate("far", [90, 90, 40], square(0, 0, 5, 5)),
      ),
    );
    assert.equal(touches("ring", "tight"), true);
    assert.equal(touches("tight", "ring"), true);
    assert.equal(touches("ring", "on"), true);
    for (const id of ["free", "over"]) {
      assert.equal(near("ring", id), true, id);
      assert.equal(touches("ring", id), false, id);
    }
    assert.equal(near("ring", "far"), false);
    assert.equal(touches("ring", "far"), false);
    assert.deepEqual(
      [floor("ring"), floor("on"), floor("far")],
      [true, false, false],
    );
  });

  it("are found from the smaller part too, and past a point of an outline given twice", () => {
    // The small plate lies in the middle of the large one, far from every edge of it.
    const doubled = square(0, 0, 4, 4).flatMap((point) => [point, point]);
    const { touches } = contactOf(
      model(
        plate("large", [0, 60, 3], square(0, 0, 60, 60)),
        plate("small", [28, 32, 6], doubled),
      ),
    );
    assert.equal(touches("large", "small"), true);
  });
});

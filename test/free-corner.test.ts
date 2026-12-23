// Where a material test and a kerf test go that are given no place
// (src/shared/document/free-corner.ts): never onto what the drawing has.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { sampleDocument } from "../src/main/sample.ts";
import { inZone } from "../src/shared/document/bed.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { outlinesOfObject } from "../src/shared/document/free-place.ts";
import { History } from "../src/shared/document/history.ts";
import { kerfTestEdit } from "../src/shared/document/kerf-test.ts";
import { boxOfIds } from "../src/shared/document/measure.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  MAX_PLATES,
  plateAt,
  plateCornerOf,
  platesOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { Bounds } from "../src/shared/document/region.ts";
import { testGridEdit } from "../src/shared/document/test-grid.ts";

const words = (text: string, size: number) =>
  `M0 0 h${text.length * size * 0.6} v${size} h-${text.length * size * 0.6} Z`;

const GRID = {
  process: "score",
  powers: [10, 20, 30],
  speeds: [100, 200, 300],
} as const;

/** A drawing on the X1 with a rectangle at each place, by its corner and its size. */
function drawn(
  boxes: readonly (readonly [number, number, number, number])[],
  more: Partial<DrawObject> = {},
  plates = 1,
): Document {
  const base = createDocument({ width: 615, height: 320, machine: "x1" });
  const objects = boxes.map(
    ([x, y, width, height], at) =>
      ({
        id: `box-${at}`,
        kind: "rect",
        name: `Box ${at}`,
        transform: [1, 0, 0, 1, x, y],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width,
        height,
        cornerRadius: 0,
        ...more,
      }) as DrawObject,
  );
  return {
    ...base,
    plates,
    layers: base.layers.map((layer, at) =>
      at === 0 ? { ...layer, objects: objects.map((each) => each.id) } : layer,
    ),
    objects: Object.fromEntries(objects.map((each) => [each.id, each])),
  };
}

/** The box of what a step adds, and the drawing after it. */
function laid(
  document: Document,
  made: { readonly operations: readonly Operation[] },
): { box: Bounds; after: Document } {
  const after = applyAll(document, made.operations).document;
  const added = Object.keys(after.objects).filter(
    (id) => !document.objects[id],
  );
  return { box: boxOfIds(after, added) as Bounds, after };
}

/** Whether two boxes lie on each other. */
const meet = (one: Bounds, two: Bounds) =>
  one.x < two.x + two.width &&
  two.x < one.x + one.width &&
  one.y < two.y + two.height &&
  two.y < one.y + one.height;

describe("the place of a test that is given none", () => {
  it("is 10 mm from the corner of an empty plate, the one shown", () => {
    const empty = drawn([], {}, 2);
    for (const plate of [0, 1]) {
      const made = testGridEdit(empty, GRID, words, plate);
      const { box, after } = laid(empty, made);
      const [left, top] = plateCornerOf(empty, plate);
      assert.deepEqual([box.x, box.y], [left + 10, top + 10]);
      assert.equal(made.plate, plate);
      assert.equal(platesOf(after), 2);
    }
    // A plate that the drawing doesn't have is its last one.
    assert.equal(testGridEdit(empty, GRID, words, 7).plate, 1);
    // One that says a place, or an edge of it, lies there, whatever lies there.
    const full = drawn([[0, 0, 615, 320]]);
    assert.deepEqual(
      [{ x: 30, y: 40 }, { x: 700 }, { y: 60 }].map((place) => {
        const { box } = laid(
          full,
          testGridEdit(full, { ...GRID, ...place }, words),
        );
        return [box.x, box.y];
      }),
      [
        [30, 40],
        [700, 10],
        [10, 60],
      ],
    );
  });

  it("is in the largest free area of a plate with a drawing, else on a new plate", () => {
    // A dial at the left, where the tests lay on it: the free area right of it.
    const dial = drawn([[5, 5, 300, 310]]);
    for (const made of [
      testGridEdit(dial, GRID, words),
      kerfTestEdit(dial, { kerfs: [0.1, 0.2, 0.3], title: "Birch" }, words),
    ]) {
      const { box, after } = laid(dial, made);
      assert.equal(made.plate, 0);
      assert.equal(platesOf(after), 1);
      assert.ok(box.x >= 310 && box.x < 315, `it lies at ${box.x} mm`);
      assert.ok(box.y >= 5 && box.y < 10, `it lies at ${box.y} mm`);
    }
    // The largest area is a strip too low for it; another place has room.
    const strip = drawn([
      [0, 60, 500, 260],
      [600, 60, 15, 260],
    ]);
    const { box } = laid(strip, testGridEdit(strip, GRID, words));
    assert.ok(box.height > 50);
    assert.ok(box.x > 500 && box.x + box.width < 600);
    // A full plate: the test goes to the corner of a new one.
    const full = drawn([[5, 5, 605, 310]]);
    const made = testGridEdit(full, GRID, words);
    const onNew = laid(full, made);
    assert.equal(made.plate, 1);
    assert.equal(platesOf(onNew.after), 2);
    assert.equal(plateAt(onNew.after, onNew.box.x, onNew.box.y), 1);
    // Where no plate can be added, on the plate shown, as without room.
    const most = drawn([[5, 5, 605, 310]], {}, MAX_PLATES);
    assert.equal(testGridEdit(most, GRID, words).plate, 0);
  });

  it("keeps off an area kept free, and off all of the sample project", async () => {
    const kept = drawn([[5, 5, 300, 310]], { helper: true, reserved: true });
    assert.ok(laid(kept, testGridEdit(kept, GRID, words)).box.x > 305);
    const sample = await sampleDocument("en");
    const space: Workspace = {
      history: new History(sample),
      client: "Claude Code",
      changed: () => {},
    };
    const made = (await TOOLS.find(
      (each) => each.name === "make_material_test",
    )?.run(space, { process: "score" } as never)) as { plate: number };
    const kerf = (await TOOLS.find(
      (each) => each.name === "make_kerf_test",
    )?.run(space, {} as never)) as { plate: number };
    const after = space.history.document;
    const boxOf = (ids: readonly string[]) => boxOfIds(after, ids) as Bounds;
    const groups = Object.values(after.groups ?? {}).filter(
      (group) => group.test,
    );
    const boxes = groups.map((group) =>
      boxOf(
        Object.values(after.objects)
          .filter((each) => each.group === group.id)
          .map((each) => each.id),
      ),
    );
    assert.deepEqual(
      boxes.map((box) => plateAt(after, box.x, box.y) + 1),
      [made.plate, kerf.plate],
    );
    assert.equal(meet(boxes[0] as Bounds, boxes[1] as Bounds), false);
    // Neither lies on a line of the sample, nor within an outline of it.
    const lines = Object.values(sample.objects).flatMap(
      (each) => outlinesOfObject(each).loops,
    );
    for (const { x, y, width, height } of boxes) {
      assert.ok(
        lines.every((line) =>
          line.every(
            ([px, py]) => px < x || px > x + width || py < y || py > y + height,
          ),
        ),
      );
      assert.ok(lines.every((line) => !inZone([line], [x, y])));
    }
    assert.deepEqual(checkDocument(after), []);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  boundsOf,
  hitOf,
  hits,
  moveEdit,
  nudgeOf,
  objectAt,
  type PathBounds,
  removeEdit,
  select,
  stillThere,
} from "../src/renderer/tools/select.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Rect,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  boundsOf as boxOfPoints,
  outlinesOfData,
} from "../src/shared/document/region.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const common = {
  name: "",
  style: DEFAULT_STYLE,
  process: null,
} as const;
const rect = (
  id: string,
  x: number,
  y: number,
  fill: string | null = null,
): DrawObject => ({
  ...common,
  id,
  name: id,
  kind: "rect",
  transform: [1, 0, 0, 1, x, y],
  style: { ...DEFAULT_STYLE, fill },
  width: 20,
  height: 10,
  cornerRadius: 0,
});
const ellipse = (fill: string | null): DrawObject => ({
  ...common,
  id: "e",
  kind: "ellipse",
  transform: [1, 0, 0, 1, 50, 50],
  style: { ...DEFAULT_STYLE, fill },
  radiusX: 10,
  radiusY: 5,
});
const path: DrawObject = {
  ...common,
  id: "p",
  kind: "path",
  transform: [1, 0, 0, 1, 100, 0],
  d: "M0 0 L10 10",
};
const text: DrawObject = {
  ...common,
  id: "t",
  kind: "text",
  transform: [1, 0, 0, 1, 0, 0],
  text: "Hi",
  fontFamily: "Inter",
  fontSize: 5,
};
const bounds: PathBounds = (d) => (d === "bad" ? null : [0, 0, 10, 10]);

/** A document with the objects on its one layer, from the bottom up. */
function withObjects(...objects: DrawObject[]): Document {
  return applyAll(
    createDocument(),
    objects.map((object, index) => ({
      type: "add-object",
      object,
      layer: "layer-1",
      index,
    })),
  ).document;
}

describe("the bounds of an object", () => {
  it("are its box on the artboard in mm, through its transform", () => {
    assert.deepEqual(boundsOf(rect("r", 5, 6), bounds), {
      x: 5,
      y: 6,
      width: 20,
      height: 10,
    });
    assert.deepEqual(boundsOf(ellipse(null), bounds), {
      x: 40,
      y: 45,
      width: 20,
      height: 10,
    });
    assert.deepEqual(boundsOf(path, bounds), {
      x: 100,
      y: 0,
      width: 10,
      height: 10,
    });
    // A quarter turn makes the box tall.
    const turned = {
      ...rect("r", 0, 0),
      transform: [0, 1, -1, 0, 0, 0] as const,
    };
    assert.deepEqual(boundsOf(turned as DrawObject, bounds), {
      x: -10,
      y: 0,
      width: 10,
      height: 20,
    });
    assert.equal(boundsOf(text, bounds), null);
    assert.equal(boundsOf({ ...path, d: "bad" } as DrawObject, bounds), null);
  });

  it("are measured once for each object and each way of measuring", () => {
    let measured = 0;
    const counted: PathBounds = (d) => {
      measured += 1;
      return bounds(d);
    };
    const bad = { ...path, d: "bad" } as DrawObject;
    // The same object, a box or none, is measured once; the frame of a selection of
    // thousands asks for each box with each move of the pointer.
    assert.equal(boundsOf(path, counted), boundsOf(path, counted));
    assert.equal(boundsOf(bad, counted), null);
    assert.equal(boundsOf(bad, counted), null);
    assert.equal(measured, 2);
    // Another way of measuring measures again.
    assert.deepEqual(
      boundsOf(path, (d) => bounds(d)),
      boundsOf(path, counted),
    );
    // An object changed is another object.
    boundsOf({ ...path } as DrawObject, counted);
    assert.equal(measured, 3);
  });
});

describe("a click", () => {
  it("hits a filled shape inside, and one without fill only near its outline", () => {
    const filled = rect("r", 0, 0, "#ff0000");
    const open = rect("r", 0, 0);
    assert.ok(hits(filled, [10, 5], 0.5, bounds));
    assert.ok(!hits(open, [10, 5], 0.5, bounds));
    assert.ok(hits(open, [0.3, 5], 0.5, bounds));
    assert.ok(hits(open, [-0.3, 5], 0.5, bounds));
    assert.ok(hits(open, [20.2, 10.2], 0.5, bounds));
    assert.ok(!hits(open, [21, 11], 0.5, bounds));
    assert.ok(hits(ellipse("#00ff00"), [50, 50], 0.5, bounds));
    assert.ok(!hits(ellipse(null), [50, 50], 0.5, bounds));
    assert.ok(hits(ellipse(null), [60.2, 50], 0.5, bounds));
    assert.ok(!hits(ellipse(null), [62, 50], 0.5, bounds));
  });

  it("hits a path within its bounds, and never a text or a flat transform", () => {
    assert.ok(hits(path, [105, 5], 0, bounds));
    assert.ok(hits(path, [99.6, -0.4], 0.5, bounds));
    assert.ok(!hits(path, [99, 5], 0.5, bounds));
    assert.ok(!hits(path, [105, 11], 0.5, bounds));
    assert.ok(!hits({ ...path, d: "bad" } as DrawObject, [105, 5], 1, bounds));
    assert.ok(!hits(text, [0, 0], 1, bounds));
    const flat = {
      ...rect("r", 0, 0, "#000000"),
      transform: [0, 0, 0, 0, 0, 0] as const,
    };
    assert.ok(!hits(flat as DrawObject, [0, 0], 1, bounds));
  });

  it("picks the top object, on a layer that is visible and not locked", () => {
    const document = withObjects(
      rect("below", 0, 0, "#000000"),
      rect("above", 5, 0, "#000000"),
    );
    assert.equal(objectAt(document, [10, 5], 0.5, bounds), "above");
    assert.equal(objectAt(document, [2, 5], 0.5, bounds), "below");
    assert.equal(objectAt(document, [50, 50], 0.5, bounds), null);
    for (const patch of [{ locked: true }, { visible: false }]) {
      const hidden = applyAll(document, [
        { type: "update-layer", id: "layer-1", patch },
      ]).document;
      assert.equal(objectAt(hidden, [10, 5], 0.5, bounds), null);
    }
    const dangling = {
      ...document,
      layers: [{ ...document.layers[0], objects: ["ghost"] }],
    } as Document;
    assert.equal(objectAt(dangling, [10, 5], 0.5, bounds), null);
  });

  /** A path as the canvas has it, with the box of its points as its bounds. */
  const drawn = (id: string, d: string, more: object = {}) =>
    ({
      ...rect(id, 0, 0),
      kind: "path",
      d,
      ...more,
    }) as unknown as DrawObject;
  const pointBounds: PathBounds = (d) => {
    const { x, y, width, height } = boxOfPoints(
      Object.values(outlinesOfData(d)).flat(),
    ) ?? {
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    };
    return [x, y, x + width, y + height];
  };
  const BLACK = { fill: "#000000", stroke: null, strokeWidth: 0 };

  it("takes what lies in a contour by its line, and the contour where nothing else lies", () => {
    const frame = drawn("frame", "M0 0H100V100H0Z");
    const document = withObjects(
      rect("inside", 40, 40),
      { ...rect("spot", 10, 10), style: BLACK } as DrawObject,
      frame,
      drawn("corner", "M0 0L30 0L0 30Z"),
    );
    const at = (x: number, y: number) =>
      objectAt(document, [x, y], 1, pointBounds);
    // The line of the rectangle, and the fill of the other, under both contours.
    assert.equal(at(40, 45), "inside");
    assert.equal(at(25, 15), "spot");
    // The line of a contour above all, and its inside where nothing else lies; the
    // corner of the box of one, where its line encloses nothing, is the other's.
    assert.equal(at(0.5, 80), "frame");
    assert.equal(at(70, 80), "frame");
    assert.equal(at(5, 5), "corner");
    assert.equal(at(28, 28), "frame");
    // The corner of a box alone takes its path, as a small star is hard to meet.
    const star = withObjects(drawn("star", "M0 0L30 0L0 30Z"));
    assert.equal(objectAt(star, [29, 29], 1, pointBounds), "star");
    assert.equal(objectAt(star, [33, 29], 1, pointBounds), null);
  });

  it("takes a path by the area that it fills, the gradient too, and by its line as wide as it draws", () => {
    // A ring whose hole runs the other way round, and an open line.
    const ring = "M0 0H30V30H0ZM10 10V20H20V10Z";
    for (const style of [
      BLACK,
      {
        ...BLACK,
        fill: null,
        gradient: {
          kind: "linear",
          stops: [
            { offset: 0, color: "#000000" },
            { offset: 1, color: "#ffffff" },
          ],
        },
      },
    ]) {
      const object = drawn("ring", ring, { style });
      assert.equal(hitOf(object, [5, 15], 0.5, pointBounds), "shown");
      assert.equal(hitOf(object, [15, 15], 0.5, pointBounds), "box");
    }
    const wide = drawn("line", "M0 0L30 0L30 30M5 5", {
      style: { fill: null, stroke: "#000000", strokeWidth: 6 },
      transform: [2, 0, 0, 2, 0, 0],
    });
    assert.equal(hitOf(wide, [20, 6], 0.5, pointBounds), "shown");
    assert.equal(hitOf(wide, [20, 7], 0.5, pointBounds), "enclosed");
    // The side from the end of an open line back to its start isn't drawn.
    assert.equal(hitOf(wide, [28, 32], 0.5, pointBounds), "box");
    // Points that repeat, and data that CanvasKit alone reads, are no trouble.
    const twice = drawn("twice", "M0 0L0 0L20 0V10");
    assert.equal(hitOf(twice, [0, 0.4], 0.5, pointBounds), "shown");
    assert.equal(hitOf(drawn("odd", "X"), [5, 5], 1, bounds), "box");
  });

  it("measures how far it is from an ellipse and a scaled text on the artboard", () => {
    // A flat ellipse of 200 × 10 mm: its tips lie at 0 and 200.
    const flat = {
      ...rect("e", 100, 50),
      kind: "ellipse",
      radiusX: 100,
      radiusY: 5,
    } as unknown as DrawObject;
    const near = (x: number, y: number) => hits(flat, [x, y], 2.5, bounds);
    assert.ok(near(202, 50) && near(100, 57) && near(195, 50));
    assert.ok(!near(204, 50) && !near(100, 58) && !near(100, 50));
    // A text dragged to six times its size takes a click no farther beside it.
    const text = {
      ...rect("t", 0, 0),
      kind: "text",
      d: "M0 0H10V10H0Z",
      transform: [6, 0, 0, 6, 0, 0],
      style: BLACK,
    } as unknown as DrawObject;
    assert.ok(hits(text, [62, 30], 2.5, bounds));
    assert.ok(!hits(text, [64, 30], 2.5, bounds));
  });

  it("misses a turned picture and a turned text beside them, though within their boxes", () => {
    // Turned by 45°, each stands on a corner in a box with four empty ones.
    const half = Math.SQRT1_2;
    const turned = (more: object) =>
      ({
        ...rect("t", 0, 0),
        transform: [half, half, -half, half, 0, 0],
        ...more,
      }) as unknown as DrawObject;
    for (const object of [
      turned({ kind: "image", src: "", width: 10, height: 10 }),
      turned({ kind: "text", d: "M0 0H10V10H0Z", style: BLACK }),
    ]) {
      assert.ok(hits(object, [0, 7], 0.5, bounds), object.kind);
      for (const corner of [
        [-6, 1],
        [6, 1],
        [-6, 13],
        [6, 13],
      ] as const) {
        assert.ok(
          !hits(object, corner, 0.5, bounds),
          `${object.kind} ${corner}`,
        );
      }
    }
  });

  it("selects what it hits, or nothing; with Shift it adds or takes away", () => {
    assert.deepEqual(select(["a"], "b", false), ["b"]);
    assert.deepEqual(select(["a", "b"], "b", false), ["a", "b"]);
    assert.deepEqual(select(["a"], null, false), []);
    assert.deepEqual(select(["a"], "b", true), ["a", "b"]);
    assert.deepEqual(select(["a", "b"], "a", true), ["b"]);
    assert.deepEqual(select(["a"], null, true), ["a"]);
  });
});

describe("a step on the selection", () => {
  const document = withObjects(rect("a", 0, 0), rect("b", 30, 0));

  it("moves the objects by a distance snapped to 0.1 mm, as one step", () => {
    const one = moveEdit(document, ["a"], 4.04, -2);
    assert.equal(one?.label, "Move a");
    const moved = applyAll(document, one?.operations ?? []).document;
    assert.deepEqual((moved.objects.a as Rect).transform, [1, 0, 0, 1, 4, -2]);
    const both = moveEdit(document, ["a", "b"], 0.06, 0);
    assert.equal(both?.label, "Move 2 objects");
    assert.equal(both?.operations.length, 2);
    assert.equal(moveEdit(document, ["a"], 0.04, -0.04), null);
    assert.equal(moveEdit(document, [], 5, 5), null);
  });

  it("keeps the objects as they lie to each other, whichever way they go", () => {
    // A hole in the middle of a plate of 66.7 × 30.5 mm, neither on a tenth of a mm.
    const plate = withObjects(rect("a", 10.02, 10), rect("b", 43.37, 25.25));
    const apart = (from: Document) => {
      const [a, b] = [from.objects.a, from.objects.b] as [Rect, Rect];
      return [b.transform[4] - a.transform[4], b.transform[5] - a.transform[5]];
    };
    const [wantedX = 0, wantedY = 0] = apart(plate);
    for (const [dx, dy, exact] of [
      [1, 0, true],
      [0.02, 0, true],
      [4.44, -3.21, false],
      [0, 7.77, false],
    ] as const) {
      const made = moveEdit(plate, ["a", "b"], dx, dy, exact);
      const moved = applyAll(plate, made?.operations ?? []).document;
      const [x = 0, y = 0] = apart(moved);
      assert.ok(Math.abs(x - wantedX) < 1e-9 && Math.abs(y - wantedY) < 1e-9);
      const [, , , , e, f] = (moved.objects.a as Rect).transform;
      // Exactly as far as asked, or to where the first lies on a tenth; and not at all
      // the way that it doesn't go.
      assert.deepEqual(
        [e, f],
        exact
          ? [Math.round((10.02 + dx) * 10_000) / 10_000, 10]
          : [dx ? 14.4 : 10.02, dy < 0 ? 6.8 : 17.8],
      );
    }
  });

  it("removes the objects as one step, which undo puts back", () => {
    const edit = removeEdit(document, ["a", "b"]);
    assert.equal(edit?.label, "Delete 2 objects");
    const { document: removed, inverses } = applyAll(
      document,
      edit?.operations ?? [],
    );
    assert.deepEqual(removed.layers[0]?.objects, []);
    assert.deepEqual(stillThere(removed, ["a", "b"]), []);
    assert.deepEqual(applyAll(removed, inverses).document.layers[0]?.objects, [
      "a",
      "b",
    ]);
    assert.equal(removeEdit(document, []), null);
    assert.equal(removeEdit(document, ["a"])?.label, "Delete a");
  });

  it("removes a group that a delete leaves empty, and undo brings it back", () => {
    const grouped = applyAll(document, [
      {
        type: "add-group",
        group: { id: "g", name: "Import" },
      },
      { type: "update-object", id: "a", patch: { group: "g" } },
      { type: "update-object", id: "b", patch: { group: "g" } },
    ]).document;
    // One of two members: the group stays.
    const one = removeEdit(grouped, ["a"]);
    assert.deepEqual(
      one?.operations.map((operation) => operation.type),
      ["remove-object"],
    );
    // Both: the group goes as well, so that a new import takes its name again.
    const both = removeEdit(grouped, ["a", "b"]);
    const { document: removed, inverses } = applyAll(
      grouped,
      both?.operations ?? [],
    );
    assert.equal(removed.groups?.g, undefined);
    const back = applyAll(removed, inverses).document;
    assert.equal(back.groups?.g?.name, "Import");
    assert.equal(back.objects.b?.group, "g");
  });

  it("nudges by 1 mm with an arrow key, and by 10 mm with Shift", () => {
    assert.deepEqual(nudgeOf("ArrowLeft", false), [-1, 0]);
    assert.deepEqual(nudgeOf("ArrowRight", true), [10, 0]);
    assert.deepEqual(nudgeOf("ArrowUp", false), [0, -1]);
    assert.deepEqual(nudgeOf("ArrowDown", true), [0, 10]);
    assert.equal(nudgeOf("a", false), null);
    // The steps of the settings.
    assert.deepEqual(nudgeOf("ArrowLeft", false, 0.5, 20), [-0.5, 0]);
    assert.deepEqual(nudgeOf("ArrowDown", true, 0.5, 20), [0, 20]);
  });

  it("keeps the objects of the selection that the document still has", () => {
    assert.deepEqual(stillThere(welcomeDocument(), ["frame", "nope", "star"]), [
      "frame",
      "star",
    ]);
  });
});

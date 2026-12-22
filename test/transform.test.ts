import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import {
  angleOf,
  cursorOf,
  dragAngle,
  flipEdit,
  HANDLES,
  handleAt,
  handlePoints,
  multiply,
  resizeEdit,
  rotateEdit,
  scaleEdit,
  scaling,
  type TransformPath,
  transformEdit,
} from "../src/renderer/tools/transform.ts";
import {
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { scaleAbout, turnAbout } from "../src/shared/document/transform.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const welcome = welcomeDocument();
const box = { x: 10, y: 20, width: 40, height: 20 };
/** A fake of CanvasKit that writes the matrix into the path, so that the tests see it. */
const moved: string[] = [];
const transformPath: TransformPath = (d, matrix) => {
  moved.push(`${d} * ${matrix.join(",")}`);
  return d === "M 9 9" ? null : `${d} scaled ${matrix[0]} ${matrix[3]}`;
};
const after = (edit: Edit | null, document: Document = welcome) => {
  assert.ok(edit);
  return applyAll(document, edit.operations).document;
};
const object = (document: Document, id: string) =>
  document.objects[id] as DrawObject;

describe("the handles of the selection", () => {
  it("sit at the corners, the middles of the edges, and above the top", () => {
    const points = handlePoints(box, 5);
    assert.deepEqual(points.nw, [10, 20]);
    assert.deepEqual(points.e, [50, 30]);
    assert.deepEqual(points.s, [30, 40]);
    assert.deepEqual(points.rotate, [30, 15]);
    assert.equal(handleAt(box, [50.5, 39.5], 1, 5), "se");
    assert.equal(handleAt(box, [30, 15.4], 1, 5), "rotate");
    assert.equal(handleAt(box, [30, 30], 1, 5), null);
    assert.deepEqual(HANDLES.map(cursorOf), [
      "nwse-resize",
      "ns-resize",
      "nesw-resize",
      "ew-resize",
      "nwse-resize",
      "ns-resize",
      "nesw-resize",
      "ew-resize",
      "grab",
    ]);
  });

  it("scale from the opposite handle, both ways with Shift, from the middle with Alt", () => {
    const plain = { uniform: false, centred: false };
    assert.deepEqual(scaling(box, "se", [90, 60], plain), {
      sx: 2,
      sy: 2,
      anchor: [10, 20],
    });
    assert.deepEqual(scaling(box, "e", [30, 99], plain), {
      sx: 0.5,
      sy: 1,
      anchor: [10, 30],
    });
    assert.deepEqual(scaling(box, "n", [0, 0], plain)?.sy, 2);
    assert.deepEqual(
      scaling(box, "se", [90, 30], { uniform: true, centred: false }),
      { sx: 2, sy: 2, anchor: [10, 20] },
    );
    assert.deepEqual(
      scaling(box, "nw", [0, 10], { uniform: false, centred: true }),
      { sx: 1.5, sy: 2, anchor: [30, 30] },
    );
    // With Shift, a drag onto the line of the fixed point still scales both ways.
    const uniform = { uniform: true, centred: false };
    assert.deepEqual(scaling(box, "se", [10, 60], uniform), {
      sx: 2,
      sy: 2,
      anchor: [10, 20],
    });
    assert.deepEqual(scaling(box, "se", [90, 20], uniform), {
      sx: 2,
      sy: 2,
      anchor: [10, 20],
    });
    // Dragged past the other side, it flips; onto it, nothing.
    assert.equal(scaling(box, "w", [90, 30], plain)?.sx, -1);
    assert.equal(scaling(box, "e", [10, 30], plain), null);
    // A line without a height keeps it.
    const line = { x: 0, y: 5, width: 10, height: 0 };
    assert.deepEqual(scaling(line, "se", [20, 9], plain)?.sy, 1);
    assert.deepEqual(
      scaling(line, "se", [20, 9], { uniform: true, centred: false }),
      { sx: 2, sy: 2, anchor: [0, 5] },
    );
  });
});

describe("scaling the selection", () => {
  it("sizes a rectangle anew, keeping the width of its stroke", () => {
    // The frame spans 20…280 × 20…180: twice as wide from its left edge.
    const frame = { x: 20, y: 20, width: 260, height: 160 };
    const edit = scaleEdit(
      welcome,
      ["frame"],
      frame,
      "e",
      [540, 100],
      { uniform: false, centred: false },
      transformPath,
    );
    assert.equal(edit?.label, "Scale Frame");
    const scaled = object(after(edit), "frame");
    assert.equal(scaled.kind, "rect");
    assert.ok(scaled.kind === "rect");
    assert.equal(scaled.width, 520);
    assert.equal(scaled.height, 160);
    assert.equal(scaled.cornerRadius, 8);
    assert.deepEqual(scaled.transform, [1, 0, 0, 1, 20, 20]);
    assert.equal(scaled.style.strokeWidth, 0.1);
    assert.equal(
      scaleEdit(
        welcome,
        ["frame"],
        frame,
        "e",
        [280, 100],
        { uniform: false, centred: false },
        transformPath,
      ),
      null,
    );
  });

  it("scales the radii of an ellipse, and the points of a path through CanvasKit", () => {
    const edit = resizeEdit(
      welcome,
      ["circle", "star"],
      { x: 0, y: 0, width: 100, height: 100 },
      200,
      50,
      transformPath,
    );
    const scaled = after(edit);
    const circle = object(scaled, "circle");
    assert.ok(circle.kind === "ellipse");
    assert.deepEqual([circle.radiusX, circle.radiusY], [80, 20]);
    assert.deepEqual(circle.transform, [1, 0, 0, 1, 420, 50]);
    const star = object(scaled, "star");
    assert.ok(star.kind === "path");
    assert.match(star.d, / scaled 2 0\.5$/);
    assert.deepEqual(star.transform, [1, 0, 0, 1, 80, 25]);
    assert.equal(
      resizeEdit(welcome, ["circle"], box, 40, 20, transformPath),
      null,
    );
    // A box without a size keeps it that way.
    const flat = { x: 0, y: 0, width: 0, height: 0 };
    assert.equal(
      resizeEdit(welcome, ["circle"], flat, 5, 5, transformPath),
      null,
    );
  });

  it("leaves a path that CanvasKit can't read, and a text without an outline yet, in their transforms", () => {
    const broken = applyAll(welcome, [
      { type: "update-object", id: "star", patch: { d: "M 9 9" } },
      { type: "update-object", id: "title", patch: { d: undefined } },
    ]).document;
    const edit = transformEdit(
      broken,
      ["star", "title"],
      [2, 0, 0, 2, 0, 0],
      "Scale",
      transformPath,
    );
    const scaled = after(edit, broken);
    assert.deepEqual(object(scaled, "star").transform, [2, 0, 0, 2, 80, 100]);
    assert.equal(object(scaled, "title").transform[0], 2);
    assert.equal(
      transformEdit(welcome, [], [2, 0, 0, 2, 0, 0], "x", transformPath),
      null,
    );
  });

  it("makes the font of a text larger, with its spacing and its arc, so that its size is true", () => {
    const outlined = (patch: object) =>
      applyAll(welcome, [
        {
          type: "update-object",
          id: "title",
          patch: { d: "M 0 0 L 10 0", fontSize: 10, ...patch },
        },
      ]).document;
    const scaled = (
      document: Document,
      matrix: readonly [number, number, number, number, number, number],
    ) => {
      const made = object(
        after(
          transformEdit(document, ["title"], matrix, "Scale", transformPath),
          document,
        ),
        "title",
      );
      assert.ok(made.kind === "text");
      return made;
    };
    const larger = scaled(
      outlined({ letterSpacing: 0.5, arc: -40 }),
      [2, 0, 0, 2, 0, 0],
    );
    assert.deepEqual(
      [larger.fontSize, larger.letterSpacing, larger.arc],
      [20, 1, -80],
    );
    assert.deepEqual(larger.transform.slice(0, 4), [1, 0, 0, 1]);
    assert.equal(larger.d, "M 0 0 L 10 0 scaled 2 2");
    // Without either, neither comes; a turn alone leaves the font as it is.
    const plain = scaled(outlined({}), [0.5, 0, 0, 0.5, 0, 0]);
    assert.equal(plain.fontSize, 5);
    assert.ok(!("arc" in plain) && !("letterSpacing" in plain));
    const turned = scaled(outlined({}), [0, 1, -1, 0, 0, 0]);
    assert.deepEqual(
      [turned.fontSize, ...turned.transform.slice(0, 4)],
      [10, 0, 1, -1, 0],
    );
    // Stretched one way, no size of a font says it.
    const wide = scaled(outlined({}), [2, 0, 0, 1, 0, 0]);
    assert.deepEqual([wide.fontSize, wide.transform[0]], [10, 2]);
    // By the radius of another object, the history bends it.
    const bent = scaled(
      outlined({ arc: 40, arcFrom: { id: "circle" } }),
      [2, 0, 0, 2, 0, 0],
    );
    assert.deepEqual([bent.fontSize, bent.transform[0]], [10, 2]);
  });

  it("keeps a shear in the transform, as no width or height holds it", () => {
    const sheared = after(
      transformEdit(
        welcome,
        ["frame"],
        [1, 0, 1, 1, 0, 0],
        "Shear",
        transformPath,
      ),
    );
    assert.deepEqual(object(sheared, "frame").transform, [1, 0, 1, 1, 40, 20]);
  });
});

describe("turning and flipping the selection", () => {
  it("turns by the angle of a drag about the middle, by 15 degrees with Shift", () => {
    assert.equal(dragAngle(box, [50, 30], [30, 50], false), 90);
    assert.equal(dragAngle(box, [50, 30], [50, 40], true), 30);
    assert.equal(dragAngle(box, [50, 30], [10, 29], false), -177.14);
    assert.equal(dragAngle(box, [50, 30], [50, 30], false), 0);
  });

  it("keeps the size of a shape through any number of turns, and takes a scale after them in full", () => {
    const document = applyAll(welcome, [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          ...(welcome.objects.star as DrawObject),
          id: "plate",
          d: "M0 0 H300 V200 H0 Z",
        } as DrawObject,
      },
      {
        type: "update-object",
        id: "frame",
        patch: { width: 300, height: 200 },
      },
    ]).document;
    const ids = ["frame", "circle", "plate"];
    const turned = (degrees: number, times: number) => {
      let made = document;
      for (let time = 0; time < times; time += 1) {
        const edit = transformEdit(
          made,
          ids,
          turnAbout(degrees, [170, 120]),
          "Turn",
        );
        made = applyAll(made, [...(edit?.operations ?? [])]).document;
      }
      return made;
    };
    const sizes = (made: Document) => {
      const { frame, circle, plate } = made.objects;
      assert.ok(
        frame?.kind === "rect" &&
          circle?.kind === "ellipse" &&
          plate?.kind === "path",
      );
      return [frame.width, frame.height, circle.radiusX, plate.d];
    };
    for (const [degrees, times] of [
      [15, 24],
      [1, 50],
      [7.3, 40],
    ] as const) {
      assert.deepEqual(sizes(turned(degrees, times)), sizes(document));
    }
    const larger = transformEdit(
      turned(15, 5),
      ids,
      scaleAbout(1.5, 1.5, [0, 0]),
      "Scale",
    );
    const made = applyAll(turned(15, 5), [...(larger?.operations ?? [])]);
    assert.deepEqual(sizes(made.document), [
      450,
      300,
      60,
      "M 0 0 L 450 0 L 450 300 L 0 300 Z",
    ]);
    // A scale that the transform has, as of an older project, goes into the size.
    const doubled = applyAll(document, [
      {
        type: "update-object",
        id: "frame",
        patch: { transform: [2, 0, 0, 2, 0, 0] },
      },
    ]).document;
    const flat = transformEdit(doubled, ["frame"], turnAbout(90, [0, 0]), "");
    const [operation] = flat?.operations ?? [];
    assert.ok(operation?.type === "update-object");
    assert.deepEqual(operation.patch, {
      transform: [0, 1, -1, 0, 0, 0],
      width: 600,
      height: 400,
      cornerRadius: 16,
    });
  });

  it("turns a rectangle in its transform, about the middle of the box", () => {
    const frame = { x: 20, y: 20, width: 260, height: 160 };
    const edit = rotateEdit(welcome, ["frame"], frame, 90, transformPath);
    assert.equal(edit?.label, "Rotate Frame by 90°");
    const turned = object(after(edit), "frame");
    assert.ok(turned.kind === "rect");
    assert.deepEqual(turned.transform, [0, 1, -1, 0, 230, -30]);
    assert.equal(turned.width, 260);
    assert.equal(angleOf(turned), 90);
    assert.equal(rotateEdit(welcome, ["frame"], frame, 0, transformPath), null);
    assert.equal(rotateEdit(welcome, [], frame, 10, transformPath), null);
  });

  it("flips side to side or upside down, keeping the size, as twice is none", () => {
    const frame = { x: 20, y: 20, width: 260, height: 160 };
    const once = after(
      flipEdit(welcome, ["frame", "star"], frame, "horizontal", transformPath),
    );
    const flipped = object(once, "frame");
    assert.ok(flipped.kind === "rect");
    assert.deepEqual(flipped.transform, [-1, 0, 0, 1, 280, 20]);
    assert.equal(flipped.width, 260);
    const twice = after(
      flipEdit(once, ["frame"], frame, "horizontal", transformPath),
      once,
    );
    assert.deepEqual(object(twice, "frame").transform, [1, 0, 0, 1, 20, 20]);
    const upside = object(
      after(flipEdit(welcome, ["frame"], frame, "vertical", transformPath)),
      "frame",
    );
    assert.deepEqual(upside.transform, [1, 0, 0, -1, 20, 180]);
    assert.equal(
      flipEdit(welcome, ["frame", "star"], frame, "vertical", transformPath)
        ?.label,
      "Flip 2 objects",
    );
  });

  it("multiplies matrices, the right one first", () => {
    assert.deepEqual(
      multiply([2, 0, 0, 2, 1, 1], [1, 0, 0, 1, 3, 4]),
      [2, 0, 0, 2, 7, 9],
    );
    assert.equal(
      angleOf({
        id: "x",
        kind: "rect",
        name: "x",
        transform: [0, -1, 1, 0, 0, 0],
        style: DEFAULT_STYLE,
        process: null,
        width: 1,
        height: 1,
        cornerRadius: 0,
      }),
      -90,
    );
  });
});

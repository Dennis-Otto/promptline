import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Geometry,
  stickerContours,
} from "../src/renderer/tools/boolean.ts";
import type { Document, DrawObject, Id } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { stickerEdit } from "../src/shared/document/print-cut.ts";
import { boundsOf, outlinesOfData } from "../src/shared/document/region.ts";
import { kitGeometry } from "./kit-geometry.ts";
import {
  circle,
  design,
  layer,
  moved,
  path,
  rect,
  text,
} from "./solid-geometry-fixtures.ts";

const box = (x: number, y: number, width: number, height = width) =>
  `M${x} ${y}h${width}v${height}h${-width}z`;

/** CanvasKit, but a contour of square corners: each outer line grown, each hole in it made smaller. */
const geometry: Geometry = {
  ...kitGeometry,
  offset: (d, by) =>
    outlinesOfData(d)
      .loops.map((loop, at) => {
        const { x, y, width, height } = boundsOf([loop]) as {
          x: number;
          y: number;
          width: number;
          height: number;
        };
        const out = at === 0 ? by : -by;
        return box(x - out, y - out, width + 2 * out, height + 2 * out);
      })
      .join(""),
};

/** A drawing of shapes on one layer, some of them in a group named Badge. */
function drawing(shapes: readonly DrawObject[], grouped: readonly Id[] = []) {
  return applyAll(design([[layer("print", "engrave-vector"), shapes]]), [
    { type: "add-group", group: { id: "g", name: "Badge" } },
    ...grouped.map(
      (id) => ({ type: "update-object", id, patch: { group: "g" } }) as const,
    ),
  ]).document;
}

/** The contours of the stickers of objects 2 mm outside them: the name of each, the boxes of its lines, and the step. */
async function contours(document: Document, ids: string[], holes?: boolean) {
  const edit = await stickerContours(
    document,
    ids,
    2,
    geometry,
    geometry,
    (name) => `${name} contour`,
    holes,
  );
  const added = (edit?.operations ?? []).flatMap((operation) =>
    operation.type === "add-object" ? [operation.object] : [],
  ) as (DrawObject & { d: string })[];
  return {
    edit,
    lines: added.map(({ name, d }) => [
      name,
      ...outlinesOfData(d).loops.map((loop) => {
        const { x, y, width, height } = boundsOf([loop]) as {
          x: number;
          y: number;
          width: number;
          height: number;
        };
        return [x, y, width, height].map(Math.round).join(" ");
      }),
    ]),
  };
}

describe("the contours of stickers", () => {
  it("go once round all shapes of a group, not round each", async () => {
    // A picture with a word on it and a star that reaches over its edge.
    const shapes = [
      rect("photo", 10, 10, 40, 30),
      text("word", box(15, 20, 20, 5)),
      rect("star", 45, 30, 15, 15),
    ];
    const badge = drawing(shapes, ["photo", "word", "star"]);
    const { edit, lines } = await contours(badge, ["photo", "word", "star"]);
    assert.deepEqual(lines, [["Badge contour", "8 8 54 39"]]);
    const made = stickerEdit(badge, ["photo", "word", "star"], edit);
    assert.equal(made?.label, "Make a sticker");
    const done = applyAll(badge, made?.operations ?? []).document;
    assert.deepEqual(
      done.layers.map((each) => [each.process, each.objects.length]),
      [
        ["engrave-vector", 3],
        ["cut", 1],
      ],
    );
    // Two shapes of the group that lie apart are one contour of two lines.
    assert.deepEqual((await contours(badge, ["word"])).lines, [
      ["word contour", "13 18 24 9"],
    ]);
    const apart = drawing(
      [rect("a", 10, 10, 10, 10), rect("b", 60, 10, 10, 10)],
      ["a", "b"],
    );
    assert.deepEqual((await contours(apart, ["a", "b"])).lines, [
      ["Badge contour", "8 8 14 14", "58 8 14 14"],
    ]);
  });

  it("go round each shape of its own, and once round those whose contours meet", async () => {
    const shapes = [
      rect("right", 100, 10, 10, 10),
      rect("left", 10, 10, 10, 10),
      // 3 mm beside the left one: its contour would run through that one's.
      rect("near", 23, 12, 10, 10),
      // Above the left one, as far to the right.
      rect("below", 12, 60, 10, 10),
    ];
    const { lines, edit } = await contours(
      drawing(shapes),
      shapes.map(({ id }) => id),
    );
    assert.deepEqual(lines, [
      ["right contour", "98 8 14 14"],
      ["left contour", "8 8 27 16"],
      ["below contour", "10 58 14 14"],
    ]);
    assert.equal(
      stickerEdit(
        drawing(shapes),
        shapes.map(({ id }) => id),
        edit,
      )?.label,
      "Make 3 stickers",
    );
    // A shape beside a group is of its sticker where their contours meet.
    const joined = drawing(shapes, ["right", "left"]);
    assert.deepEqual(
      (await contours(joined, ["right", "left", "near", "below"])).lines,
      [
        ["right contour", "8 8 27 16", "98 8 14 14"],
        ["below contour", "10 58 14 14"],
      ],
    );
  });

  it("keep apart what lies in the bay of another", async () => {
    // The contour of an L as it is drawn, and a square in its corner, clear of it.
    const bay: Geometry = {
      ...geometry,
      offset: (d, by) =>
        d.length > 60 ? d : (geometry.offset(d, by) as string),
    };
    const document = drawing([
      path("ell", "M0 0L10 0L10 90L100 90L100 100L0 100L0 50L0 40L0 30L0 20Z"),
      rect("square", 40, 20, 20, 20),
    ]);
    const edit = await stickerContours(
      document,
      ["ell", "square"],
      2,
      bay,
      bay,
      (name) => name,
    );
    assert.equal(edit?.operations.length, 2);
  });

  it("leave the gaps of several shapes whole unless holes are asked, and the hole of one", async () => {
    // Four bars round a gap of 60 mm, as the leaves of a wreath.
    const bars = [
      rect("top", 10, 10, 80, 10),
      rect("bottom", 10, 80, 80, 10),
      rect("left", 10, 10, 10, 80),
      rect("right", 80, 10, 10, 80),
    ];
    const ids = bars.map(({ id }) => id);
    const wreath = drawing(bars, ids);
    assert.deepEqual((await contours(wreath, ids)).lines, [
      ["Badge contour", "8 8 84 84"],
    ]);
    assert.deepEqual((await contours(wreath, ids, false)).lines, [
      ["Badge contour", "8 8 84 84"],
    ]);
    assert.deepEqual((await contours(wreath, ids, true)).lines, [
      ["Badge contour", "8 8 84 84", "22 22 56 56"],
    ]);
    const ring = drawing([
      path("ring", `${box(0, 0, 50)}M10 10v30h30v-30z`),
      circle("dot", 100, 100, 5),
    ]);
    assert.deepEqual((await contours(ring, ["ring"])).lines, [
      ["ring contour", "-2 -2 54 54", "12 12 26 26"],
    ]);
    assert.deepEqual((await contours(ring, ["ring"], false)).lines, [
      ["ring contour", "-2 -2 54 54"],
    ]);
  });

  it("are none of what has no outline", async () => {
    const document = drawing([
      text("word", undefined, { transform: moved(5, 5) }),
    ]);
    assert.equal((await contours(document, ["word"])).edit, null);
  });
});

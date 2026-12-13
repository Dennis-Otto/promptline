import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { boxOf } from "../src/shared/document/check.ts";
import { polylines } from "../src/shared/document/dxf.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Matrix,
} from "../src/shared/document/model.ts";
import { nestEdit } from "../src/shared/document/nest.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import {
  clearlyBetter,
  FINE_GAIN,
  KEPT_TURNS,
  type NestEdit,
  type NestTry,
  shapeNestEdit,
  shapeNestSteps,
  turnsOf,
} from "../src/shared/document/shape-nest.ts";

/** A five-pointed star of a size, its box from 0, 0. */
function star(size: number): string {
  const r = size / 2;
  const points = Array.from({ length: 10 }, (_, at) => {
    const radius = at % 2 ? r * 0.38 : r;
    const angle = -Math.PI / 2 + (at * Math.PI) / 5;
    return `${(r + radius * Math.cos(angle)).toFixed(3)} ${(r + radius * Math.sin(angle)).toFixed(3)}`;
  });
  return `M${points.join(" L")} Z`;
}

/** A document of an artboard with objects, each far off it at first. */
function sheet(
  width: number,
  height: number,
  objects: readonly Partial<DrawObject>[],
): Document {
  const document = { ...createDocument(), artboard: { width, height } };
  const layer = document.layers[0]?.id as string;
  return applyAll(
    document,
    objects.map(
      (object, at): Operation => ({
        type: "add-object",
        layer,
        index: at,
        object: {
          id: `p${at}`,
          name: `Part ${at}`,
          transform: [1, 0, 0, 1, 1000, 1000] as Matrix,
          style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
          process: null,
          kind: "path",
          d: "M0 0 L10 0 L10 10 L0 10 Z",
          ...object,
        } as DrawObject,
      }),
    ),
  ).document;
}

/** The outline of an object on the artboard, as segments. */
function segments(object: DrawObject): [Point, Point][] {
  const [a, b, c, d, e, f] = object.transform;
  return (polylines(object) ?? []).flatMap((line) => {
    const points = line.points.map(
      ([x, y]): Point => [a * x + c * y + e, b * x + d * y + f],
    );
    const closed = line.closed ? [...points, points[0] as Point] : points;
    return closed
      .slice(1)
      .map((point, at): [Point, Point] => [closed[at] as Point, point]);
  });
}

/** The distance of a point to a segment. */
function toSegment([px, py]: Point, [[x0, y0], [x1, y1]]: [Point, Point]) {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const length = dx * dx + dy * dy;
  const t =
    length > 0
      ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / length))
      : 0;
  return Math.hypot(x0 + t * dx - px, y0 + t * dy - py);
}

/** The least distance between the outlines of two objects, by points along them. */
function distance(one: DrawObject, two: DrawObject): number {
  const others = segments(two);
  let least = Number.POSITIVE_INFINITY;
  for (const [from, to] of segments(one)) {
    for (let step = 0; step <= 20; step += 1) {
      const point: Point = [
        from[0] + ((to[0] - from[0]) * step) / 20,
        from[1] + ((to[1] - from[1]) * step) / 20,
      ];
      for (const segment of others) {
        least = Math.min(least, toSegment(point, segment));
      }
    }
  }
  return least;
}

/** The box that the objects take together, in mm². */
function used(document: Document): number {
  const boxes = Object.values(document.objects).map(
    (object) => boxOf(object) as NonNullable<ReturnType<typeof boxOf>>,
  );
  return (
    Math.max(...boxes.map((box) => box.x + box.width)) *
    Math.max(...boxes.map((box) => box.y + box.height))
  );
}

describe("nesting by shape", () => {
  it("interlocks stars with the gap between them, in less than their boxes take", () => {
    const stars = sheet(
      615,
      320,
      Array.from({ length: 10 }, () => ({ d: star(90) })),
    );
    const ids = Object.keys(stars.objects);
    // Without a margin, to set them against the boxes from the corner.
    const made = shapeNestEdit(stars, ids, boxOf, 2, false, undefined, 0);
    assert.ok(made);
    assert.equal(made.label, "Nest 10 part(s)");
    assert.equal(made.left, 0);
    // Some lie half round, their points into the gaps of their neighbours.
    assert.ok(made.turned > 0);
    const done = applyAll(stars, made.operations).document;
    const boxes = applyAll(
      stars,
      nestEdit(stars, ids, boxOf, 2)?.operations ?? [],
    ).document;
    assert.ok(used(done) < used(boxes) * 0.85);
    // All on the artboard, from its corner, and none nearer the next than the gap.
    for (const object of Object.values(done.objects)) {
      const box = boxOf(object) as NonNullable<ReturnType<typeof boxOf>>;
      assert.ok(box.x >= -1e-6 && box.y >= -1e-6);
      assert.ok(box.x + box.width <= 615 + 1e-6);
      assert.ok(box.y + box.height <= 320 + 1e-6);
    }
    const all = Object.values(done.objects);
    assert.ok(
      Math.min(
        ...all.map((box) => boxOf(box)?.x ?? 0),
        ...all.map((box) => boxOf(box)?.y ?? 0),
      ) < 1e-6,
    );
    for (let one = 0; one < all.length; one += 1) {
      for (let two = one + 1; two < all.length; two += 1) {
        assert.ok(
          distance(all[one] as DrawObject, all[two] as DrawObject) >= 2 - 1e-3,
        );
      }
    }
  });

  it("turns by the degree where asked, where that fits what the grain doesn't", () => {
    assert.deepEqual([...KEPT_TURNS], [0, 180]);
    const tilted: Point[][] = [
      [
        [0, 0],
        [Math.cos(0.4), Math.sin(0.4)],
        [Math.cos(0.4) - 2 * Math.sin(0.4), Math.sin(0.4) + 2 * Math.cos(0.4)],
        [-2 * Math.sin(0.4), 2 * Math.cos(0.4)],
        [0, 0],
      ],
    ];
    // The grain keeps a part as it lies, or half round.
    assert.deepEqual(turnsOf(tilted, false), [0, 180]);
    // Turning, whole degrees, the quarter turns among them, and those that lay the
    // sides of the part, drawn at about 23°, along the edges.
    const turns = turnsOf(tilted, true);
    assert.ok(turns.every((degrees) => Number.isInteger(degrees)));
    assert.ok(turns.every((degrees) => degrees >= 0 && degrees < 360));
    for (const degrees of [0, 90, 180, 270, 337, 67]) {
      assert.ok(turns.includes(degrees), `${degrees} of ${turns}`);
    }
    // A bar too long for the strip fits only upright.
    const bars = sheet(60, 120, [{ d: "M0 0 L100 0 L100 10 L0 10 Z" }]);
    assert.equal(shapeNestEdit(bars, ["p0"], boxOf, 2)?.left, 1);
    const upright = shapeNestEdit(bars, ["p0"], boxOf, 2, true);
    assert.equal(upright?.left, 0);
    assert.equal(upright?.turned, 1);
    const turned = applyAll(bars, upright?.operations ?? []).document;
    const box = boxOf(turned.objects.p0 as DrawObject);
    assert.ok(box && Math.abs(box.width - 10) < 1e-6 && box.height > 99);
    // Where turning gains nothing, it keeps the finer nesting of the grain.
    const squares = sheet(100, 100, [{}, {}]);
    const kept = shapeNestEdit(squares, ["p0", "p1"], boxOf, 2, true);
    assert.equal(kept?.left, 0);
  });

  it("gives each way that it tries as it lays it, and the best last", () => {
    const squares = sheet(100, 100, [{}, {}, {}]);
    const ids = ["p0", "p1", "p2"];
    const tried: NestTry[] = [];
    const made = shapeNestEdit(
      squares,
      ids,
      boxOf,
      2,
      true,
      undefined,
      3,
      false,
      (edit) => tried.push(edit),
    );
    // As many ways as it plans at most, each counted, and the best so far with each.
    const planned = tried[0]?.planned ?? 0;
    assert.ok(
      tried.length > 2 && tried.length <= planned,
      `${tried.length} ways`,
    );
    assert.deepEqual(
      tried.map((edit) => edit.tried),
      tried.map((_, at) => at + 1),
    );
    assert.ok(tried.every((edit) => edit.planned === planned));
    assert.equal(tried.at(-1)?.best, made?.remnant);
    assert.ok(
      made && tried.some((edit) => edit.operations === made.operations),
    );
    // Step by step, the same ways and the same best.
    const steps = shapeNestSteps(squares, ids, boxOf, 2, true, undefined, 3);
    const each: NestEdit[] = [];
    for (;;) {
      const next = steps.next();
      if (next.done) {
        assert.deepEqual(next.value, made);
        break;
      }
      each.push(next.value);
    }
    assert.deepEqual(each, tried);
    // Without parts, none.
    assert.deepEqual(shapeNestSteps(squares, ["gone"], boxOf).next(), {
      done: true,
      value: null,
    });
  });

  it("moves a group as one, nests the parts of the only group, and leaves out what has no size", () => {
    const grouped = applyAll(
      sheet(200, 200, [{}, {}, { d: "M0 0 L30 0 L30 20 L0 20 Z" }]),
      [
        { type: "add-group", group: { id: "g", name: "Pair" } },
        { type: "update-object", id: "p0", patch: { group: "g" } },
        {
          type: "update-object",
          id: "p1",
          patch: { group: "g", transform: [1, 0, 0, 1, 1050, 1000] },
        },
      ],
    ).document;
    const done = applyAll(
      grouped,
      shapeNestEdit(grouped, ["p0", "p1", "p2", "gone"], boxOf)?.operations ??
        [],
    ).document;
    // The pair keeps its 50 mm apart.
    const [one, two] = [
      boxOf(done.objects.p0 as DrawObject),
      boxOf(done.objects.p1 as DrawObject),
    ];
    assert.ok(one && two && Math.abs(two.x - one.x - 50) < 1e-6);
    // The pair alone: each of its parts on its own.
    const apart = applyAll(
      grouped,
      shapeNestEdit(grouped, ["p0", "p1"], boxOf)?.operations ?? [],
    ).document;
    const [three, four] = [
      boxOf(apart.objects.p0 as DrawObject),
      boxOf(apart.objects.p1 as DrawObject),
    ];
    assert.ok(three && four && Math.abs(four.x - three.x) < 20);
    // A picture by its box, a line by itself; nothing with no size at all.
    const mixed = sheet(100, 100, [
      {
        kind: "image",
        width: 20,
        height: 10,
        src: "data:image/png;base64,iVBORw0KGgo=",
        d: undefined,
      } as never,
      { d: "M0 0 L40 0" },
      // A point twice in a row makes a line of no length.
      { d: "M0 0 L0 0 L20 0 L20 5 Z" },
      { kind: "ellipse", radiusX: 5, radiusY: 5, d: undefined } as never,
    ]);
    const nested = shapeNestEdit(mixed, ["p0", "p1", "p2", "p3"], boxOf);
    assert.equal(nested?.left, 0);
    assert.equal(nested?.operations.length, 4);
    assert.equal(
      shapeNestEdit(mixed, ["p0"], () => null),
      null,
    );
    assert.equal(shapeNestEdit(mixed, ["gone"], boxOf), null);
  });

  it("tries other orders where the parts differ", () => {
    const parts = sheet(120, 80, [
      { d: "M0 0 L50 0 L50 20 L0 20 Z" },
      { d: "M0 0 L20 0 L20 50 L0 50 Z" },
      { d: star(30) },
      { d: "M0 0 L30 0 L30 30 L0 30 Z" },
      { d: "M0 0 L60 0 L60 10 L0 10 Z" },
    ]);
    const made = shapeNestEdit(parts, Object.keys(parts.objects), boxOf, 2);
    assert.equal(made?.left, 0);
  });

  it("keeps a margin from the edges, and nests the panels of a box apart in their group", () => {
    const panel = "M0 0 L60 0 L60 40 L0 40 Z";
    const parts = applyAll(
      sheet(200, 150, [
        { d: panel },
        { d: panel },
        { d: panel },
        { d: "M0 0 L30 0 L30 20 L0 20 Z" },
        { d: "M0 0 L10 0 L10 10 L0 10 Z" },
      ]),
      [
        {
          type: "add-group",
          group: {
            id: "box",
            name: "Box",
            box: { width: 60, depth: 40, height: 40, thickness: 3 },
          },
        },
        // The panels in a row too long for the sheet, as a box comes.
        ...[0, 1, 2].map(
          (at): Operation => ({
            type: "update-object",
            id: `p${at}`,
            patch: { group: "box", transform: [1, 0, 0, 1, at * 70, 0] },
          }),
        ),
        { type: "add-group", group: { id: "sign", name: "Sign" } },
        { type: "update-object", id: "p3", patch: { group: "sign" } },
        {
          type: "update-object",
          id: "p4",
          patch: { group: "sign", transform: [1, 0, 0, 1, 1010, 1005] },
        },
      ],
    ).document;
    const ids = ["p0", "p1", "p2", "p3", "p4"];
    const made = shapeNestEdit(parts, ids, boxOf);
    assert.equal(made?.left, 0);
    const done = applyAll(parts, made?.operations ?? []).document;
    const boxes = ids.map(
      (id) =>
        boxOf(done.objects[id] as DrawObject) as NonNullable<
          ReturnType<typeof boxOf>
        >,
    );
    // 3 mm clear of every edge, or a little more.
    for (const box of boxes) {
      assert.ok(box.x >= 3 - 1e-6 && box.y >= 3 - 1e-6);
      assert.ok(box.x + box.width <= 197 + 1e-6);
      assert.ok(box.y + box.height <= 147 + 1e-6);
    }
    // At least the margin, on cells of half a millimetre.
    assert.ok(Math.min(...boxes.map((box) => box.x)) <= 5);
    // The panels moved each on its own, out of their row, still in the group of the
    // box; the sign kept its text.
    assert.ok(
      new Set(
        boxes
          .slice(0, 3)
          .map(
            (box, at) => `${Math.round(box.x - at * 70)} ${Math.round(box.y)}`,
          ),
      ).size > 1,
    );
    assert.ok(
      ["p0", "p1", "p2"].every((id) => done.objects[id]?.group === "box"),
    );
    const sign = boxes[3] as (typeof boxes)[number];
    const text = boxes[4] as (typeof boxes)[number];
    assert.ok(Math.abs(text.x - sign.x - 10) < 1e-6);
    assert.ok(Math.abs(text.y - sign.y - 5) < 1e-6);
    // No margin where it would leave no room.
    const tiny = sheet(5, 5, [{ d: "M0 0 L2 0 L2 2 L0 2 Z" }]);
    const corner = applyAll(
      tiny,
      shapeNestEdit(tiny, ["p0"], boxOf)?.operations ?? [],
    ).document;
    assert.ok((boxOf(corner.objects.p0 as DrawObject)?.x ?? 1) < 1e-6);
  });
});

describe("a nesting with parts a few degrees askew", () => {
  const laid = (left: number, placed: number, remnant: number, area = 100) =>
    ({ edit: { left }, placed, remnant, area }) as never;
  it("wins only by more parts or a clearly larger free rectangle", () => {
    assert.equal(FINE_GAIN, 0.05);
    const straight = laid(0, 10, 2970);
    // A free rectangle 4 % wider, as the user took for a slip, stays straight.
    assert.equal(
      clearlyBetter(laid(0, 10, 3090), straight, 10_000, false),
      false,
    );
    assert.equal(
      clearlyBetter(laid(0, 10, 3500), straight, 10_000, false),
      true,
    );
    assert.equal(
      clearlyBetter(laid(0, 11, 2000), straight, 10_000, true),
      true,
    );
    assert.equal(
      clearlyBetter(laid(0, 10, 2970), laid(1, 9, 2970), 10_000, false),
      true,
    );
    // Worse askew never wins.
    assert.equal(
      clearlyBetter(laid(1, 9, 9000), straight, 10_000, false),
      false,
    );
  });
});

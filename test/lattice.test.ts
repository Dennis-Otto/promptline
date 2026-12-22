import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Box } from "../src/shared/document/align.ts";
import { inZone } from "../src/shared/document/bed.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { polylines } from "../src/shared/document/dxf.ts";
import { countFits } from "../src/shared/document/fits.ts";
import { latticeSpots } from "../src/shared/document/lattice.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Matrix,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import {
  KEPT_TURNS,
  RIGHT_TURNS,
  shapeNestEdit,
  shapeNestSteps,
  sheetOf,
  take,
  takenOf,
  type Way,
  wayOf,
} from "../src/shared/document/shape-nest.ts";

const STYLE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

/** A circle as a path, its middle at cx, cy. */
function circle(cx: number, cy: number, r: number): string {
  return `M${cx + r} ${cy} A${r} ${r} 0 1 1 ${cx - r} ${cy} A${r} ${r} 0 1 1 ${cx + r} ${cy} Z`;
}

/**
 * A Christmas ball of 74 mm with its cap and ring on top, as the series of names of
 * the user had them: 90 mm tall, its box from 0, 0.
 */
const BALL = `${circle(37, 53.28, 37)} M29.6 18.5 L44.4 18.5 L44.4 11.1 L29.6 11.1 Z ${circle(37, 5.55, 5.55)}`;

/** The zone of a board of 300 × 213 mm, 20 mm in from the corner of the artboard. */
const ZONE: Point[][] = [
  [
    [20, 20],
    [320, 20],
    [320, 233],
    [20, 233],
  ],
];

/**
 * Balls on an artboard with the board as its zone, each far off it at first; with
 * names, each ball is a group with a mark of its own inside it, as a name is.
 */
function balls(count: number, named = false): Document {
  const document = {
    ...createDocument(),
    artboard: { width: 340, height: 253 },
  };
  const layer = document.layers[0]?.id as string;
  const add = (object: Partial<DrawObject>, index: number): Operation => ({
    type: "add-object",
    layer,
    index,
    object: {
      name: object.id,
      style: STYLE,
      process: null,
      kind: "path",
      ...object,
    } as DrawObject,
  });
  return applyAll(document, [
    { type: "set-bed", bed: { shown: false, kept: false, zone: ZONE } },
    ...Array.from({ length: count }, (_, at): Operation[] => {
      const transform: Matrix = [1, 0, 0, 1, 1000 + at * 100, 1000];
      if (!named) {
        return [add({ id: `b${at}`, d: BALL, transform }, at)];
      }
      return [
        { type: "add-group", group: { id: `g${at}`, name: `Ball ${at}` } },
        add({ id: `b${at}`, group: `g${at}`, d: BALL, transform }, 2 * at),
        add(
          {
            id: `n${at}`,
            group: `g${at}`,
            // A name of its own length inside the ball.
            d: `M${20 + at} 50 L${50 - at} 50 L${50 - at} 58 L${20 + at} 58 Z`,
            transform,
          },
          2 * at + 1,
        ),
      ];
    }).flat(),
  ]).document;
}

/** Points along the outlines of an object on the artboard, a millimetre or less apart. */
function pointsOf(object: DrawObject): Point[] {
  const [a, b, c, d, e, f] = object.transform;
  return (polylines(object) ?? []).flatMap((line) => {
    const points = line.points.map(
      ([x, y]): Point => [a * x + c * y + e, b * x + d * y + f],
    );
    const closed = line.closed ? [...points, points[0] as Point] : points;
    return closed.slice(1).flatMap((to, at) => {
      const from = closed[at] as Point;
      const steps = Math.max(
        1,
        Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1])),
      );
      return Array.from(
        { length: steps },
        (_, step): Point => [
          from[0] + ((to[0] - from[0]) * step) / steps,
          from[1] + ((to[1] - from[1]) * step) / steps,
        ],
      );
    });
  });
}

/**
 * Whether the parts of a document all lie on the board, at least 2 mm apart, less a
 * little for the points; parts whose points lie further apart than that by their
 * boxes need no closer look.
 */
function laidWell(document: Document, ids: readonly string[]): void {
  const parts = ids.map((id) => {
    const points = pointsOf(document.objects[id] as DrawObject);
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    return {
      id,
      points,
      box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    };
  });
  for (const [at, one] of parts.entries()) {
    for (const point of one.points) {
      assert.ok(inZone(ZONE, point), `${one.id} leaves the board at ${point}`);
    }
    for (const two of parts.slice(at + 1)) {
      const [a, b] = [one.box, two.box] as [number[], number[]];
      if (
        (a[0] as number) > (b[2] as number) + 2 ||
        (b[0] as number) > (a[2] as number) + 2 ||
        (a[1] as number) > (b[3] as number) + 2 ||
        (b[1] as number) > (a[3] as number) + 2
      ) {
        continue;
      }
      let least = Number.POSITIVE_INFINITY;
      for (const [x, y] of one.points) {
        for (const [u, v] of two.points) {
          least = Math.min(least, (x - u) ** 2 + (y - v) ** 2);
        }
      }
      assert.ok(
        Math.sqrt(least) >= 1.9,
        `${one.id} and ${two.id} only ${Math.sqrt(least).toFixed(2)} mm apart`,
      );
    }
  }
}

/** The ids of the balls that a step moved onto the board. */
function onBoard(document: Document, count: number): string[] {
  return Array.from({ length: count }, (_, at) => `b${at}`).filter(
    (id) => (boxOf(document.objects[id] as DrawObject)?.x ?? 1000) < 500,
  );
}

describe("parts of one shape in rows", () => {
  it("lays eight balls a quarter round in rows, where part by part only seven fit", () => {
    const document = balls(9);
    const ids = Object.keys(document.objects);
    // Keeping the grain, seven: a row of four is a little too wide for the board.
    assert.equal(shapeNestEdit(document, ids, boxOf)?.left, 2);
    const made = shapeNestEdit(document, ids, boxOf, 2, true);
    assert.equal(made?.left, 1);
    assert.equal(made?.turned, 8);
    const done = applyAll(document, made?.operations ?? []).document;
    const laid = onBoard(done, 9);
    assert.equal(laid.length, 8);
    laidWell(done, laid);
    // The rows come first, every ball in them the same way: a quarter round, either way.
    const rows = shapeNestSteps(document, ids, boxOf, 2, true).next()
      .value as NonNullable<typeof made>;
    assert.equal(rows.left, 1);
    const inRows = applyAll(document, rows.operations).document;
    const turns = new Set(
      onBoard(inRows, 9).map((id) => {
        const [a, b] = (inRows.objects[id] as DrawObject).transform;
        return Math.round((Math.atan2(b, a) * 180) / Math.PI);
      }),
    );
    assert.equal(turns.size, 1);
    assert.ok([90, -90].includes([...turns][0] as number));
    // Of the ways that lay as many, the nesting keeps the one with the largest rest.
    assert.ok((made?.remnant ?? 0) >= rows.remnant);
  });

  it("knows balls by their outline, whatever name is inside", () => {
    const document = balls(9, true);
    const ids = Object.keys(document.objects);
    const made = shapeNestEdit(document, ids, boxOf, 2, true);
    assert.equal(made?.left, 1);
    const done = applyAll(document, made?.operations ?? []).document;
    const laid = onBoard(done, 9);
    laidWell(done, laid);
    // Each name moved with its ball, as they lay together.
    for (const id of laid) {
      assert.deepEqual(
        done.objects[id.replace("b", "n")]?.transform,
        done.objects[id]?.transform,
      );
    }
  });

  it("counts eight that fit where a ball lies beside the board, and places them", () => {
    const document = applyAll(balls(1), [
      // The ball lies right of the board, as the ninth did.
      {
        type: "update-object",
        id: "b0",
        patch: { transform: [1, 0, 0, 1, 330, 40] },
      },
    ]).document;
    const fits = countFits(document, ["b0"], boxOf, { turn: true });
    assert.equal(fits?.count, 8);
    const done = applyAll(document, fits?.operations ?? []).document;
    const copies = fits?.ids ?? [];
    assert.equal(copies.length, 8);
    laidWell(done, copies);
    // Keeping the grain, as many as part by part.
    assert.equal(countFits(document, ["b0"], boxOf)?.count, 7);
  });

  it("counts the copies in rows where rows lay more than one by one", () => {
    const board = { ...createDocument(), artboard: { width: 80, height: 80 } };
    const document = applyAll(board, [
      {
        type: "add-object",
        layer: board.layers[0]?.id as string,
        index: 0,
        object: {
          id: "p",
          name: "Probe",
          kind: "path",
          // A circle of 20 mm as 36 straight sides, whose box is exact.
          d: `M${Array.from({ length: 36 }, (_, at) => {
            const angle = (at * Math.PI) / 18;
            return `${10 + 10 * Math.cos(angle)} ${10 + 10 * Math.sin(angle)}`;
          }).join(" L")} Z`,
          transform: [1, 0, 0, 1, 130, 0],
          style: STYLE,
          process: null,
        } as DrawObject,
      },
    ]).document;
    // One by one, eight circles of 20 mm; in rows, nine.
    const fits = countFits(document, ["p"], boxOf);
    assert.equal(fits?.count, 9);
    const done = applyAll(document, fits?.operations ?? []).document;
    // Each on the artboard, and apart from the others by at least the gap of 2 mm.
    const boxes = (fits?.ids ?? []).map(
      (id) => boxOf(done.objects[id] as DrawObject) as Box,
    );
    assert.equal(boxes.length, 9);
    for (const box of boxes) {
      assert.ok(box.x >= 0 && box.x + box.width <= 80, `x ${box.x}`);
      assert.ok(box.y >= 0 && box.y + box.height <= 80, `y ${box.y}`);
      for (const other of boxes) {
        const apart = Math.hypot(other.x - box.x, other.y - box.y);
        assert.ok(other === box || apart >= 21.9, `${apart} mm apart`);
      }
    }
  });

  it("lays each kind of shape in its rows, the most alike first, and the rest round them", () => {
    const four = balls(4);
    const layer = four.layers[0]?.id as string;
    const document = applyAll(four, [
      ...[0, 1, 2].map(
        (at): Operation => ({
          type: "add-object",
          layer,
          index: 4 + at,
          object: {
            id: `s${at}`,
            name: `Square ${at}`,
            kind: "path",
            d: "M0 0 L30 0 L30 30 L0 30 Z",
            transform: [1, 0, 0, 1, 2000, 1000 + at * 50],
            style: STYLE,
            process: null,
          } as DrawObject,
        }),
      ),
      {
        type: "add-object",
        layer,
        index: 7,
        object: {
          id: "t",
          name: "Tag",
          kind: "path",
          d: "M0 0 L40 0 L40 15 L0 15 Z",
          transform: [1, 0, 0, 1, 3000, 1000],
          style: STYLE,
          process: null,
        } as DrawObject,
      },
    ]).document;
    const ids = Object.keys(document.objects);
    assert.equal(ids.length, 8);
    for (const quick of [false, true]) {
      const made = shapeNestEdit(
        document,
        ids,
        boxOf,
        2,
        true,
        undefined,
        undefined,
        quick,
      );
      assert.equal(made?.left, 0);
      laidWell(applyAll(document, made?.operations ?? []).document, ids);
    }
  });
});

/** A square of a side in mm, as a way on cells of half a millimetre with a gap of 1 mm. */
function squareWay(side: number): Way {
  const lines: Point[][] = [
    [
      [0, 0],
      [side, 0],
      [side, side],
      [0, side],
      [0, 0],
    ],
  ];
  return wayOf(lines, 0, 0.5, 1, 3);
}

describe("the spots of rows", () => {
  it("fills a sheet with squares in rows, and as many as needed", () => {
    const sheet = sheetOf({ width: 40, height: 40 }, 0.5, 3, null);
    const taken = takenOf(sheet);
    const way = squareWay(8);
    // Squares of 8 mm a millimetre apart: four by four.
    assert.equal(latticeSpots(sheet, taken, [way], 100).length, 16);
    assert.equal(latticeSpots(sheet, taken, [way], 2).length, 2);
    // The taken cells stay as they were.
    assert.ok(taken.bits.every((word) => word === 0));
    // Nothing fits that is larger than the sheet.
    assert.deepEqual(latticeSpots(sheet, taken, [squareWay(60)], 5), []);
  });

  it("keeps clear of what lies there and of the cells outside the zone", () => {
    const zone: Point[][] = [
      [
        [0, 0],
        [22, 0],
        [22, 40],
        [0, 40],
      ],
    ];
    const sheet = sheetOf({ width: 40, height: 40 }, 0.5, 3, zone);
    const taken = takenOf(sheet);
    const way = squareWay(8);
    // Only the left of the sheet: two columns of four.
    const spots = latticeSpots(sheet, taken, [way], 100);
    assert.equal(spots.length, 8);
    // With a square there already, one fewer, and none where it lies.
    const [first] = spots as [(typeof spots)[number]];
    take(sheet, taken, way, first.x, first.y);
    const around = latticeSpots(sheet, taken, [way], 100);
    assert.equal(around.length, 7);
    assert.ok(around.every((spot) => spot.x !== first.x || spot.y !== first.y));
  });

  it("finds rows a quarter round where only those fit", () => {
    // A bar of 20 × 4 mm on a sheet of 14 mm across fits only upright.
    const bar: Point[][] = [
      [
        [0, 0],
        [20, 0],
        [20, 4],
        [0, 4],
        [0, 0],
      ],
    ];
    const sheet = sheetOf({ width: 14, height: 60 }, 0.5, 3, null);
    const free = () => takenOf(sheet);
    const ways = (turns: readonly number[]) =>
      turns.map((degrees) => wayOf(bar, degrees, 0.5, 1, 3));
    const upright = latticeSpots(sheet, free(), ways(RIGHT_TURNS), 100);
    // Three of 4 mm side by side, a millimetre apart, just as wide as the sheet.
    assert.equal(upright.length, 6);
    assert.ok(upright.every((spot) => spot.way === 1));
    assert.deepEqual(latticeSpots(sheet, free(), ways(KEPT_TURNS), 100), []);
  });

  it("comes first, step by step, where parts are alike", () => {
    const document = balls(3);
    const steps = shapeNestSteps(
      document,
      Object.keys(document.objects),
      boxOf,
    );
    const first = steps.next();
    assert.equal(first.done, false);
    assert.equal((first.value as { left: number }).left, 0);
  });
});

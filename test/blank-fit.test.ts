/**
 * The fitting of a blank's rim where it is odd: points that fit no circle, runs that
 * meet across the loop's first point, and a point far from the shape.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  distancesTo,
  distanceToPolyline,
  filletOf,
  fitCircle,
  fitLine,
  fitLoop,
  joint,
  type LineFit,
  merged,
  offRun,
  type Run,
  withoutStrays,
} from "../src/shared/camera/blank-fit.ts";
import type { Point } from "../src/shared/document/bed.ts";

/** Points every 0.1 mm from one point to another, the last left out. */
function line(from: Point, to: Point): Point[] {
  const steps = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.1);
  return Array.from(
    { length: steps },
    (_, at): Point => [
      from[0] + ((to[0] - from[0]) * at) / steps,
      from[1] + ((to[1] - from[1]) * at) / steps,
    ],
  );
}

describe("fitting a blank's rim", () => {
  it("fits no circle through points all in one place, or not numbers", () => {
    assert.equal(
      fitCircle([
        [1, 1],
        [1, 1],
        [1, 1],
      ]),
      null,
    );
    assert.equal(
      fitCircle([
        [0, 0],
        [1, 0],
        [Number.NaN, 1],
      ]),
      null,
    );
  });

  it("makes one line of the runs that meet across the loop's first point", () => {
    // A square, its loop starting in the middle of its top side.
    const points = [
      ...line([5, 0], [10, 0]),
      ...line([10, 0], [10, 10]),
      ...line([10, 10], [0, 10]),
      ...line([0, 10], [0, 0]),
      ...line([0, 0], [5, 0]),
    ];
    const sides = [0, 50, 150, 250, 350, points.length];
    const runs: Run[] = sides.slice(0, -1).map((first, at) => ({
      first,
      last: (sides[at + 1] as number) - 1,
      kind: "line",
    }));
    const joined = merged(points, runs, 0.05);
    assert.equal(joined.length, 4);
    assert.deepEqual([joined[0]?.first, joined[0]?.last], [350, 49]);
  });

  it("makes one arc of two free runs that lie on one circle", () => {
    // A quarter of a circle of 10 mm, left free in two halves of too few points each.
    const points = Array.from({ length: 160 }, (_, at): Point => {
      const turn = (at / 159) * (Math.PI / 2);
      return [10 * Math.cos(turn), 10 * Math.sin(turn)];
    });
    const joined = merged(
      points,
      [
        { first: 0, last: 79, kind: "free" },
        { first: 80, last: 159, kind: "free" },
      ],
      0.05,
    );
    assert.equal(joined.length, 1);
    const [arc] = joined;
    assert.ok(arc?.kind === "arc" && arc.circle);
    assert.deepEqual([arc.first, arc.last], [0, 159]);
    assert.ok(Math.abs(arc.circle.radius - 10) < 0.01);
    assert.ok(Math.hypot(...arc.circle.centre) < 0.01);
  });

  it("measures a point far from the shape against all of it", () => {
    const square: Point[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    const [near, far] = distancesTo(
      [
        [5, 1],
        [5, 200],
      ],
      square,
    );
    assert.ok(Math.abs((near as number) - 1) < 1e-9);
    assert.ok(Math.abs((far as number) - 190) < 1e-9);
  });

  it("keeps a fit where the points left without the strays fit none", () => {
    const points: Point[] = [...line([0, 0], [10, 0]), [5, 1]];
    const fit = fitLine(points);
    assert.equal(
      withoutStrays(
        points,
        fit,
        () => null,
        (point, through) =>
          Math.abs(
            -(point[0] - through.at[0]) * through.way[1] +
              (point[1] - through.at[1]) * through.way[0],
          ),
        0.05,
      ),
      fit,
    );
  });

  it("joins two free runs where the rim's points leave off, and measures none against them", () => {
    const free: Run = { first: 0, last: 9, kind: "free" };
    assert.deepEqual(joint(free, { ...free, first: 10 }, [3, 4]), [3, 4]);
    assert.equal(offRun([0, 0], free), Number.POSITIVE_INFINITY);
  });

  it("rounds no corner whose rounding is longer than the lines beside it reach", () => {
    // Points on a quarter circle of 3 mm, between a line along the top and one down
    // the right, which meet at (3, 0); the line along the top takes only a few of them.
    const points: Point[] = Array.from({ length: 48 }, (_, at): Point => {
      const angle = -Math.PI / 2 + (at / 47) * (Math.PI / 2);
      return [3 * Math.cos(angle), 3 + 3 * Math.sin(angle)];
    });
    const top: LineFit = { at: [0, 0], way: [1, 0], rms: 0, max: 0, worst: 0 };
    const right: LineFit = {
      at: [3, 0],
      way: [0, 1],
      rms: 0,
      max: 0,
      worst: 0,
    };
    const one: Run = { first: 5, last: 8, kind: "line", line: top };
    const two: Run = { first: 40, last: 47, kind: "line", line: right };
    assert.equal(filletOf(points, one, two, [3, 0], 0.05), null);
    // The same corner, the lines reaching far beyond it, is rounded by about 3 mm.
    const long: Point[] = [
      ...line([-10, 0], [0, 0]),
      ...points,
      ...line([3, 3], [3, 13]).slice(1),
    ];
    const rounded = filletOf(
      long,
      { first: 0, last: 99, kind: "line", line: top },
      { first: 148, last: long.length - 1, kind: "line", line: right },
      [3, 0],
      0.05,
    );
    assert.ok(rounded && Math.abs(rounded.radius - 3) < 0.1);
  });

  it("measures a point against a polyline whose points coincide", () => {
    assert.equal(
      distanceToPolyline(
        [3, 4],
        [
          [0, 0],
          [0, 0],
        ],
      ),
      5,
    );
  });

  it("follows a rim by a smooth curve where lines and arcs leave it far, not for a speck", () => {
    // A circle with a narrow bump 2 mm high, which an arc leaves.
    const bumped = Array.from({ length: 600 }, (_, at): Point => {
      const angle = (at / 600) * 2 * Math.PI;
      const along = (angle - Math.PI / 2) * 15;
      const radius = 15 + 2 * Math.exp(-(along * along) / (2 * 0.8 * 0.8));
      return [20 + radius * Math.cos(angle), 20 + radius * Math.sin(angle)];
    });
    const curved = fitLoop(bumped);
    assert.deepEqual(
      curved.parts.map((part) => part.kind),
      ["curve"],
    );
    assert.ok(curved.max < 0.5);
    // A square with a speck 1.5 mm off one side stays four lines.
    const square = [
      ...line([0, 0], [20, 0]),
      ...line([20, 0], [20, 20]),
      ...line([20, 20], [0, 20]),
      ...line([0, 20], [0, 0]),
    ].map((point, at): Point => (at === 100 ? [point[0], -1.5] : point));
    assert.deepEqual(
      fitLoop(square).parts.map((part) => part.kind),
      ["line", "line", "line", "line"],
    );
  });
});

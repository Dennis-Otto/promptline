import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  apply,
  boxesMeet,
  boxOfSubpaths,
  CURVE_STEPS,
  clipPixels,
  clipToConvex,
  convexPolygon,
  flatten,
  insideRegion,
  invert,
  multiply,
  type Point,
  type Subpath,
  within,
} from "../src/shared/document/path-clip.ts";

/** A closed outline of straight lines through points. */
const polygon = (...points: Point[]): Subpath => ({
  start: points[0] as Point,
  segments: points.slice(1).map((to) => ({ kind: "L" as const, to })),
  closed: true,
});

/** An open line through points. */
const line = (...points: Point[]): Subpath => ({
  ...polygon(...points),
  closed: false,
});

const square = (x: number, y: number, side: number) =>
  polygon([x, y], [x + side, y], [x + side, y + side], [x, y + side]);

const round = (subpaths: readonly Subpath[]) =>
  subpaths.map((subpath) => ({
    closed: subpath.closed,
    points: [
      subpath.start,
      ...subpath.segments.map((segment) => segment.to),
    ].map(([x, y]) => [
      Math.round(x * 1000) / 1000,
      Math.round(y * 1000) / 1000,
    ]),
  }));

describe("matrices and boxes of outlines", () => {
  it("apply, multiply and invert matrices, and refuse to invert a flat one", () => {
    const m = multiply([2, 0, 0, 2, 0, 0], [1, 0, 0, 1, 3, 4]);
    assert.deepEqual(m, [2, 0, 0, 2, 6, 8]);
    assert.deepEqual(apply(m, [1, 1]), [8, 10]);
    assert.deepEqual(apply(invert(m) as never, [8, 10]), [1, 1]);
    assert.equal(invert([1, 2, 2, 4, 0, 0]), null);
  });

  it("flatten curves into pieces and box them, and say whether boxes meet", () => {
    const curve: Subpath = {
      start: [0, 0],
      segments: [{ kind: "C", c1: [0, 10], c2: [10, 10], to: [10, 0] }],
      closed: false,
    };
    assert.equal(flatten(curve).length, CURVE_STEPS + 1);
    const box = boxOfSubpaths([curve]);
    assert.deepEqual(
      [box?.x, box?.y, box?.width, Math.round((box?.height ?? 0) * 100)],
      [0, 0, 10, 750],
    );
    assert.equal(boxOfSubpaths([]), null);
    // More points than Math.min takes at once.
    const long: Subpath = {
      start: [0, 0],
      segments: Array.from({ length: 300_000 }, (_, at) => ({
        kind: "L",
        to: [at % 500, -at],
      })),
      closed: false,
    };
    assert.deepEqual(boxOfSubpaths([long, curve]), {
      x: 0,
      y: -299_999,
      width: 499,
      height: 300_006.5,
    });
    const a = { x: 0, y: 0, width: 5, height: 5 };
    assert.equal(boxesMeet(a, { x: 5, y: 5, width: 1, height: 1 }), true);
    assert.equal(boxesMeet(a, { x: 6, y: 0, width: 1, height: 1 }), false);
    assert.equal(boxesMeet(a, { x: 0, y: 6, width: 1, height: 1 }), false);
  });
});

describe("a convex clip", () => {
  it("is one closed outline of straight lines that turns one way, its inside on its left", () => {
    // Turning the other way, with a repeated point and a closing point, comes round.
    assert.deepEqual(
      convexPolygon([
        polygon([0, 0], [0, 10], [0, 10], [10, 10], [10, 0], [0, 0]),
      ]),
      [
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 0],
      ],
    );
    // A point on a straight edge counts for nothing.
    assert.equal(
      convexPolygon([polygon([0, 0], [5, 0], [10, 0], [10, 10], [0, 10])])
        ?.length,
      5,
    );
    assert.equal(convexPolygon([square(0, 0, 1), square(2, 2, 1)]), null);
    assert.equal(convexPolygon([]), null);
    assert.equal(
      convexPolygon([
        {
          start: [0, 0],
          segments: [{ kind: "C", c1: [0, 1], c2: [1, 1], to: [1, 0] }],
          closed: true,
        },
      ]),
      null,
    );
    assert.equal(convexPolygon([polygon([0, 0], [1, 1])]), null);
    assert.equal(convexPolygon([polygon([0, 0], [1, 1], [2, 2])]), null);
    assert.equal(
      convexPolygon([polygon([0, 0], [10, 0], [10, 10], [5, 2], [0, 10])]),
      null,
    );
  });

  it("isn't a star drawn in one line, which turns one way all along but twice round", () => {
    const star = [0, 2, 4, 1, 3].map((at): Point => {
      const angle = (at * 2 * Math.PI) / 5;
      return [50 + 50 * Math.sin(angle), 50 - 50 * Math.cos(angle)];
    });
    assert.equal(convexPolygon([polygon(...star)]), null);
    assert.equal(convexPolygon([polygon(...[...star].reverse())]), null);
    // The five corners one after the other are one, as is one of many sides.
    const round = (corners: number) =>
      polygon(
        ...Array.from({ length: corners }, (_, at): Point => {
          const angle = (at * 2 * Math.PI) / corners;
          return [Math.cos(angle), Math.sin(angle)];
        }),
      );
    assert.equal(convexPolygon([round(5)])?.length, 5);
    assert.equal(convexPolygon([round(360)])?.length, 360);
  });

  it("cuts lines to their runs inside, and fills along its edges", () => {
    const clip = convexPolygon([square(0, 0, 10)]) as Point[];
    assert.deepEqual(
      round(clipToConvex([line([-5, 5], [15, 5])], clip, false)),
      [
        {
          closed: false,
          points: [
            [0, 5],
            [10, 5],
          ],
        },
      ],
    );
    // A closed line stroked keeps its runs, from where it leaves the clip.
    assert.deepEqual(round(clipToConvex([square(5, 5, 10)], clip, false)), [
      {
        closed: false,
        points: [
          [5, 10],
          [5, 5],
          [10, 5],
        ],
      },
    ]);
    // A filled one closes along the edges of the clip.
    assert.deepEqual(round(clipToConvex([square(5, 5, 10)], clip, true)), [
      {
        closed: true,
        points: [
          [5, 5],
          [10, 5],
          [10, 10],
          [5, 10],
          [5, 5],
        ],
      },
    ]);
    // Wholly inside stays as it is, wholly outside goes, and an open line filled closes.
    const inside = square(2, 2, 2);
    assert.equal(clipToConvex([inside], clip, true)[0], inside);
    assert.deepEqual(clipToConvex([square(20, 20, 2)], clip, true), []);
    assert.deepEqual(
      round(clipToConvex([line([5, 5], [15, 5], [15, 8])], clip, true)),
      [
        {
          closed: true,
          points: [
            [5, 5],
            [10, 5],
            [10, 6.5],
            [5, 5],
          ],
        },
      ],
    );
    // A part with no segments is wholly where its start is.
    const point: Subpath = { start: [1, 1], segments: [], closed: false };
    assert.equal(clipToConvex([point], clip, false)[0], point);
  });

  it("leaves out a curve that only touches an edge from outside, as in its middle", () => {
    // Down to y = 0 at its middle and back up, above a square whose top edge is there.
    const arch: Subpath = {
      start: [2, -6],
      segments: [{ kind: "C", c1: [4, 2], c2: [6, 2], to: [8, -6] }],
      closed: false,
    };
    const edges = convexPolygon([square(0, 0, 10)]) as Point[];
    assert.deepEqual(clipToConvex([arch], edges, false), []);
    // Of one that lies inside and touches the edge, all stays.
    const inside: Subpath = {
      start: [2, 6],
      segments: [{ kind: "C", c1: [4, -2], c2: [6, -2], to: [8, 6] }],
      closed: false,
    };
    assert.deepEqual(clipToConvex([inside], edges, false), [inside]);
  });

  it("splits curves where they cross its edges", () => {
    const clip = convexPolygon([square(0, 0, 10)]) as Point[];
    const arch: Subpath = {
      start: [2, 5],
      segments: [{ kind: "C", c1: [2, -5], c2: [8, -5], to: [8, 5] }],
      closed: false,
    };
    const [kept, more] = clipToConvex([arch], clip, false);
    assert.equal(more?.segments[0]?.kind, "C");
    assert.equal(kept?.start[1], 5);
    assert.ok(Math.abs((kept?.segments[0]?.to[1] ?? 1) - 0) < 1e-6);
    // A curve that touches the edge, crosses it on a straight stretch, or turns once.
    const touch: Subpath = {
      start: [2, 5],
      segments: [{ kind: "C", c1: [2, 0], c2: [8, 0], to: [8, 0] }],
      closed: false,
    };
    assert.equal(clipToConvex([touch], clip, false).length, 1);
    const straight: Subpath = {
      start: [-5, 5],
      segments: [{ kind: "C", c1: [0, 5], c2: [5, 5], to: [15, 5] }],
      closed: false,
    };
    assert.ok(
      Math.abs(clipToConvex([straight], clip, false)[0]?.start[0] ?? 1) < 1e-6,
    );
    const turn: Subpath = {
      start: [-5, 5],
      segments: [{ kind: "C", c1: [5, 5], c2: [5, 5], to: [-5, 6] }],
      closed: false,
    };
    assert.equal(clipToConvex([turn], clip, false).length, 1);
    const flat: Subpath = {
      start: [-5, 5],
      segments: [{ kind: "C", c1: [-5, 5], c2: [-5, 5], to: [-5, 6] }],
      closed: false,
    };
    assert.deepEqual(clipToConvex([flat], clip, false), []);
  });
});

describe("a clip of any shape", () => {
  const ell = polygon([0, 0], [20, 0], [20, 5], [5, 5], [5, 20], [0, 20]);
  const region = { polygons: [flatten(ell)], evenOdd: false };

  it("tells inside by the winding or by even and odd", () => {
    const twice = [flatten(square(0, 0, 10)), flatten(square(2, 2, 4))];
    assert.equal(insideRegion([3, 3], twice, false), true);
    assert.equal(insideRegion([3, 3], twice, true), false);
    assert.equal(insideRegion([1, 1], twice, true), true);
    assert.equal(insideRegion([11, 1], twice, false), false);
  });

  it("says whether outlines lie in it wholly, partly or not at all", () => {
    assert.equal(within([line([1, 1], [2, 2])], region, false, false), "all");
    assert.equal(
      within([line([-5, 2], [25, 2])], region, false, false),
      "some",
    );
    assert.equal(
      within([line([1, 1], [10, 10])], region, false, false),
      "some",
    );
    assert.equal(
      within([line([10, 10], [15, 15])], region, false, false),
      "none",
    );
    // A fill round the clip shows it; a closed line round it, stroked, doesn't.
    assert.equal(within([square(-5, -5, 40)], region, true, false), "some");
    assert.equal(within([square(-5, -5, 40)], region, false, false), "none");
    assert.equal(within([square(10, 10, 5)], region, true, true), "none");
  });

  it("shows a fill round a hole of it only in part", () => {
    const holed = (evenOdd: boolean, hole: Subpath) => ({
      polygons: [flatten(square(0, 0, 100)), flatten(hole)],
      evenOdd,
    });
    const hole = square(40, 40, 20);
    const around = [square(10, 10, 80)];
    assert.equal(within(around, holed(true, hole), true, false), "some");
    // Its line alone, a fill beside the hole, or a square of the clip that is no hole.
    assert.equal(within(around, holed(true, hole), false, false), "all");
    assert.equal(
      within([square(10, 10, 20)], holed(true, hole), true, false),
      "all",
    );
    assert.equal(within(around, holed(false, hole), true, false), "all");
    // A first point drawn twice, and a hole that is no more than a point.
    const twice = polygon([40, 40], [40, 40], [60, 40], [60, 60], [40, 60]);
    assert.equal(within(around, holed(true, twice), true, false), "some");
    assert.equal(
      within(around, holed(true, polygon([50, 50], [50, 50])), true, false),
      "all",
    );
  });

  it("makes the pixels outside it see-through, and counts those that stay", () => {
    const pixels = new Uint8Array(4 * 4 * 1).fill(255);
    pixels[3] = 0;
    const kept = clipPixels(pixels, 4, 1, {
      polygons: [flatten(square(0, 0, 2))],
      evenOdd: true,
    });
    assert.equal(kept, 1);
    assert.deepEqual(
      Array.from(pixels).filter((_, at) => at % 4 === 3),
      [0, 255, 0, 0],
    );
    // By the winding, a square inside another stays inside.
    const more = new Uint8Array(4 * 4).fill(255);
    assert.equal(
      clipPixels(more, 4, 1, {
        polygons: [flatten(square(0, 0, 3)), flatten(square(1, 0, 1))],
        evenOdd: false,
      }),
      3,
    );
  });
});

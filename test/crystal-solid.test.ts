import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Box3,
  boxOf,
  fieldOf,
  MOST_SHAPES,
  rotation,
  SOLID_SHAPES,
  type SolidNode,
  shapeCount,
  solidProblem,
  tightBox,
} from "../src/shared/crystal/solid.ts";

type Point = [number, number, number];

/** That a number is another, but for the rounding of a computer. */
function near(actual: number, expected: number, within = 1e-9): void {
  assert.ok(
    Math.abs(actual - expected) <= within,
    `${actual} is ${expected} within ${within}`,
  );
}

/** That the field of a shape is negative at each point inside and positive at each outside. */
function lies(node: SolidNode, inside: Point[], outside: Point[]): void {
  const field = fieldOf(node);
  for (const point of inside) {
    assert.ok(field(...point) < 0, `(${point.join(", ")}) lies inside`);
  }
  for (const point of outside) {
    assert.ok(field(...point) > 0, `(${point.join(", ")}) lies outside`);
  }
}

/** That a box is the one given, but for the rounding of a computer. */
function sameBox(box: Box3, min: Point, max: Point, within = 1e-9): void {
  for (let axis = 0; axis < 3; axis += 1) {
    near(box.min[axis] as number, min[axis] as number, within);
    near(box.max[axis] as number, max[axis] as number, within);
  }
}

const L_SHAPE: [number, number][] = [
  [0, 0],
  [10, 0],
  [10, 4],
  [4, 4],
  [4, 10],
  [0, 10],
];

const VASE: SolidNode = {
  shape: "revolve",
  points: [
    [0, -5],
    [3, -5],
    [3, 5],
    [0, 5],
  ],
};

describe("the field of each shape of a solid", () => {
  it("is a sphere as far from its middle as its radius", () => {
    const field = fieldOf({ shape: "sphere", r: 5 });
    near(field(0, 0, 0), -5);
    near(field(0, 0, 5), 0);
    // 13 mm from its middle, 8 mm beyond its surface.
    near(field(3, 4, 12), 8);
  });

  it("is an ellipsoid as wide, high and deep as its size, its middle as deep as its thinnest half", () => {
    const field = fieldOf({ shape: "ellipsoid", size: [10, 6, 4] });
    near(field(0, 0, 0), -2);
    near(field(5, 0, 0), 0);
    lies(
      { shape: "ellipsoid", size: [10, 6, 4] },
      [
        [4.9, 0, 0],
        [0, 2.9, 0],
        [0, 0, 1.9],
      ],
      [
        [5.1, 0, 0],
        [0, 3.1, 0],
        [0, 0, 2.1],
        [4, 2, 1],
      ],
    );
  });

  it("is a box of its size, its corners rounded by its round as far as its sides allow", () => {
    const sharp = fieldOf({ shape: "box", size: [10, 6, 4] });
    near(sharp(0, 0, 0), -2);
    near(sharp(4, 0, 0), -1);
    near(sharp(6, 0, 0), 1);
    near(sharp(0, 0, 3), 1);
    near(sharp(5, 3, 2), 0);
    const round = fieldOf({ shape: "box", size: [10, 6, 4], round: 1 });
    // Its faces stay where they were; only its corner is rounded off.
    near(round(6, 0, 0), 1);
    near(round(5, 3, 2), Math.sqrt(3) - 1);
    // A round larger than half a side is as round as that side allows.
    const slab = fieldOf({ shape: "box", size: [2, 10, 10], round: 5 });
    near(slab(1, 0, 0), 0);
    near(slab(0, 5, 0), 0);
    near(slab(1, 5, 0), Math.SQRT2 - 1);
  });

  it("is a cylinder standing along y, its rims rounded by its round", () => {
    const field = fieldOf({ shape: "cylinder", r: 3, h: 10 });
    near(field(0, 0, 0), -3);
    near(field(4, 0, 0), 1);
    near(field(0, 0, -4), 1);
    near(field(0, 6, 0), 1);
    near(field(3, 5, 0), 0);
    const round = fieldOf({ shape: "cylinder", r: 3, h: 10, round: 1 });
    near(round(0, 5, 0), 0);
    near(round(3, 0, 0), 0);
    near(round(3, 5, 0), Math.SQRT2 - 1);
  });

  it("is a cone from its radius at the bottom to a point at the top, or to r2", () => {
    lies(
      { shape: "cone", r: 4, h: 10 },
      [
        [3.5, -4.9, 0],
        [0, 4.9, 0],
        [0, 0, 1.9],
        [0, 0, 0],
      ],
      [
        [1, 4, 0],
        [0, 5.1, 0],
        [0, -5.1, 0],
        [0, 0, 2.1],
        [4.1, -4.9, 0],
      ],
    );
    lies(
      { shape: "cone", r: 4, r2: 2, h: 10 },
      [[1.9, 4.9, 0]],
      [[2.1, 4.9, 0]],
    );
  });

  it("is a ring in the plane of the front, its hole towards the eye", () => {
    const field = fieldOf({ shape: "torus", r: 5, tube: 1 });
    near(field(5, 0, 0), -1);
    near(field(0, -5, 0), -1);
    near(field(0, 0, 0), 4);
    near(field(5, 0, 1.5), 0.5);
  });

  it("is a capsule round the line from one point to another, a ball where they are the same", () => {
    const field = fieldOf({
      shape: "capsule",
      from: [0, 0, 0],
      to: [10, 0, 0],
      r: 2,
    });
    near(field(5, 0, 0), -2);
    near(field(5, 3, 0), 1);
    near(field(-3, 0, 0), 1);
    near(field(12, 0, 0), 0);
    near(field(13, 0, 0), 1);
    const ball = fieldOf({
      shape: "capsule",
      from: [1, 2, 3],
      to: [1, 2, 3],
      r: 2,
    });
    near(ball(1, 2, 3), -2);
    near(ball(1, 2, 6), 1);
  });

  it("is a heart with its tip down, as deep as its depth and rounded at its rim unless its round says otherwise", () => {
    const heart: SolidNode = { shape: "heart", size: 10, depth: 4 };
    lies(
      heart,
      [
        [0, 0, 0],
        // In both lobes and just above the tip.
        [2.7, 2.3, 0],
        [-2.7, 2.3, 0],
        [0, -4.5, 0],
        [0, 0, 1.9],
      ],
      [
        // Below the tip, in the dip between the lobes, beside it and behind it.
        [0, -6, 0],
        [0, 4.5, 0],
        [12, 0, 0],
        [0, 0, 2.5],
        // Its rim is rounded, so a point near it close to the front lies outside.
        [0, -4.5, 1.9],
      ],
    );
    lies({ ...heart, round: 0 }, [[0, -4.5, 1.9]], [[0, 0, 2.1]]);
  });

  it("is an outline extruded as deep as its depth, even with a notch and a point twice", () => {
    const field = fieldOf({ shape: "extrude", points: L_SHAPE, depth: 4 });
    near(field(2, 2, 0), -2);
    // 3 mm from the inner corner of the L.
    near(field(7, 7, 0), 3);
    lies(
      { shape: "extrude", points: L_SHAPE, depth: 4 },
      [
        [2, 7, 0],
        [7, 2, 0],
        [2, 2, 1.9],
      ],
      [
        [7, 7, 0],
        [2, 2, 2.1],
        [-1, 2, 0],
      ],
    );
    near(fieldOf({ shape: "extrude", points: L_SHAPE, depth: 4 })(10, 0, 2), 0);
    const round = fieldOf({
      shape: "extrude",
      points: L_SHAPE,
      depth: 4,
      round: 1,
    });
    near(round(10, 0, 2), Math.SQRT2 - 1);
    // A point given twice makes an edge of no length, which changes nothing.
    const square = fieldOf({
      shape: "extrude",
      points: [
        [0, 0],
        [10, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
      depth: 4,
    });
    near(square(5, 5, 0), -2);
    near(square(5, -1, 0), 1);
  });

  it("is a profile of radius and height turned round y", () => {
    const field = fieldOf(VASE);
    near(field(0, 0, 4), 1);
    near(field(0, 6, 0), 1);
    lies(VASE, [[2, 0, 2]], [[3, 0, 3]]);
  });

  it("is solid along the axis that a profile turns round, and hollow there where it is hollow", () => {
    // The edge of the profile along the axis only closes it: no surface lies there.
    const field = fieldOf(VASE);
    near(field(0, 0, 0), -3);
    near(field(0.5, 0, 0), -2.5);
    lies({ ...VASE, hollow: 1 }, [[2.5, 0, 0]], [[0.3, 0, 0]]);
    lies({ shape: "cone", r: 4, h: 10, hollow: 0.5 }, [], [[0, 0, 0]]);
  });
});

describe("shapes joined, cut from each other and overlapped", () => {
  it("joins shapes, and a smooth join fills the crease between them where a hard one doesn't", () => {
    const two = (smooth?: number): SolidNode => ({
      shape: "union",
      of: [
        { shape: "sphere", r: 3, at: [-2, 0, 0] },
        { shape: "sphere", r: 3, at: [2, 0, 0] },
      ],
      ...(smooth === undefined ? {} : { smooth }),
    });
    lies(two(), [[-4, 0, 0]], [[0, 2.4, 0]]);
    lies(two(2), [[0, 2.4, 0]], []);
    // Far from where they meet, the smooth join is as the hard one.
    near(fieldOf(two(2))(5, 0, 0), fieldOf(two())(5, 0, 0));
    near(fieldOf(two(0))(0, 2.4, 0), fieldOf(two())(0, 2.4, 0));
  });

  it("cuts the later shapes out of the first, and a smooth cut rounds its rim off", () => {
    const cut = (smooth?: number): SolidNode => ({
      shape: "subtract",
      of: [
        { shape: "box", size: [10, 10, 10] },
        { shape: "sphere", r: 6 },
      ],
      ...(smooth === undefined ? {} : { smooth }),
    });
    // In the middle of the hole, 6 mm from its wall.
    near(fieldOf(cut())(0, 0, 0), 6);
    lies(cut(), [[4.5, 4.5, 4.5]], [[0, 0, 4]]);
    // Just inside the front beside the hole, where a smooth rim lies outside.
    lies(cut(), [[3.5, 0, 4.9]], []);
    lies(cut(1), [], [[3.5, 0, 4.9]]);
    // A cut of nothing leaves the shape as it was.
    near(
      fieldOf({ shape: "subtract", of: [{ shape: "sphere", r: 2 }] })(0, 0, 0),
      -2,
    );
  });

  it("keeps where shapes overlap, and a smooth overlap rounds the edge where they meet", () => {
    const both = (smooth?: number): SolidNode => ({
      shape: "intersect",
      of: [
        { shape: "sphere", r: 5 },
        { shape: "box", size: [8, 8, 8] },
      ],
      ...(smooth === undefined ? {} : { smooth }),
    });
    near(fieldOf(both())(0, 0, 0), -4);
    lies(
      both(),
      [
        [3.5, 0, 0],
        [3.9, 2.9, 0],
      ],
      [
        [4.5, 0, 0],
        [3.9, 3.9, 0],
      ],
    );
    lies(both(1), [[3.5, 0, 0]], [[3.9, 2.9, 0]]);
  });

  it("counts every shape of every group", () => {
    assert.equal(shapeCount({ shape: "sphere", r: 1 }), 1);
    assert.equal(
      shapeCount({
        shape: "union",
        of: [
          { shape: "sphere", r: 1 },
          {
            shape: "subtract",
            of: [
              { shape: "box", size: [1, 1, 1] },
              { shape: "sphere", r: 1 },
            ],
          },
        ],
      }),
      5,
    );
  });
});

describe("a shape moved, turned, mirrored and hollow", () => {
  it("turns by degrees round x, then y, then z, and back", () => {
    const close = (actual: readonly number[], expected: number[]) => {
      expected.forEach((value, axis) => {
        near(actual[axis] as number, value, 1e-12);
      });
    };
    close(rotation([0, 0, 90]).forward(1, 0, 0), [0, 1, 0]);
    close(rotation([90, 0, 0]).forward(0, 1, 0), [0, 0, 1]);
    close(rotation([0, 90, 0]).forward(0, 0, 1), [1, 0, 0]);
    // Round x first, which brings y to z, then round y, which brings z to x.
    close(rotation([90, 90, 0]).forward(0, 1, 0), [1, 0, 0]);
    const { forward, back } = rotation([31, -47, 112]);
    close(back(...forward(1, 2, 3)), [1, 2, 3]);
    const turned = forward(1, 2, 3);
    near(Math.hypot(...turned), Math.hypot(1, 2, 3), 1e-12);
  });

  it("stands where its middle is at, turned as it says", () => {
    near(
      fieldOf({ shape: "box", size: [2, 2, 2], at: [10, 0, 0] })(10, 0, 0),
      -1,
    );
    lies(
      { shape: "box", size: [20, 2, 2], turn: [0, 0, 90] },
      [[0, 9, 0]],
      [[9, 0, 0]],
    );
    lies(
      { shape: "box", size: [20, 2, 2], turn: [0, 0, 90], at: [5, 0, 0] },
      [[5, 9, 0]],
      [[0, 9, 0]],
    );
  });

  it("adds its mirror image across the plane of an axis", () => {
    const ball = { shape: "sphere", r: 2, at: [5, 1, 4] } as const;
    const x = fieldOf({ ...ball, mirror: "x" });
    near(x(5, 1, 4), -2);
    near(x(-5, 1, 4), -2);
    near(x(0, 1, 4), 3);
    near(fieldOf({ ...ball, mirror: "y" })(5, -1, 4), -2);
    near(fieldOf({ ...ball, mirror: "z" })(5, 1, -4), -2);
    near(fieldOf(ball)(-5, 1, 4), 8);
  });

  it("is a wall as thick as its hollow round an empty middle, and solid where its hollow is 0", () => {
    const hollow = fieldOf({ shape: "sphere", r: 5, hollow: 1 });
    near(hollow(0, 0, 0), 4);
    near(hollow(4.5, 0, 0), -0.5);
    lies(
      { shape: "sphere", r: 5, hollow: 1 },
      [[0, 0, -4.5]],
      [
        [3.9, 0, 0],
        [6, 0, 0],
      ],
    );
    near(fieldOf({ shape: "sphere", r: 5, hollow: 0 })(0, 0, 0), -5);
  });
});

describe("a model joined with the shapes", () => {
  it("is the solid of a model as large as its size, about the solid's middle", () => {
    const brick: SolidNode = { shape: "box", size: [4, 2, 2], at: [5, 5, 5] };
    const large = fieldOf({ shape: "model", size: [20, 10, 10], solid: brick });
    // Five times as large about the brick's middle, so five times as far.
    near(large(0, 0, 0), -5);
    near(large(10.5, 0, 0), 0.5);
    near(large(0, 0, -6), 1);
    // Stretched along x alone: never farther than the least stretch says.
    const long = fieldOf({ shape: "model", size: [20, 2, 2], solid: brick });
    near(long(10.5, 0, 0), 0.1);
    near(long(0, 1.5, 0), 0.5);
    lies(
      { shape: "model", size: [20, 2, 2], solid: brick, at: [0, 0, 10] },
      [[9, 0, 10]],
      [
        [11, 0, 10],
        [0, 0, 0],
      ],
    );
  });

  it("takes the field of its mesh about the mesh's middle, asked for once and only once the field is", () => {
    const asked: number[] = [];
    const ball = {
      field: (x: number, y: number, z: number) => Math.hypot(x - 1, y, z) - 1,
      box: {
        min: [0, -1, -1] as const,
        max: [2, 1, 1] as const,
      },
    };
    const field = fieldOf(
      { shape: "union", of: [{ shape: "model", size: [4, 4, 4], mesh: 1 }] },
      (mesh) => {
        asked.push(mesh);
        return ball;
      },
    );
    assert.deepEqual(asked, []);
    near(field(0, 0, 0), -2);
    near(field(3, 0, 0), 1);
    assert.deepEqual(asked, [1]);
  });

  it("fails where a solid joins a mesh that it was given none of", () => {
    const field = fieldOf({ shape: "model", size: [1, 1, 1], mesh: 0 });
    assert.throws(
      () => field(0, 0, 0),
      /The solid joins mesh 0, which it was given none of\./,
    );
  });

  it("counts the shapes of a model's solid with the model", () => {
    assert.equal(
      shapeCount({
        shape: "model",
        size: [1, 1, 1],
        solid: { shape: "union", of: [{ shape: "sphere", r: 1 }, VASE] },
      }),
      4,
    );
    assert.equal(shapeCount({ shape: "model", size: [1, 1, 1], mesh: 0 }), 1);
  });

  it("stretches the box that it gives of its solid to its size, not the looser one", () => {
    // Two balls of 10 mm in a soft join: 20 mm wide, in a box of 32 mm.
    const pair = {
      shape: "union",
      smooth: 6,
      of: [
        { shape: "sphere", r: 5, at: [-5, 0, 0] },
        { shape: "sphere", r: 5, at: [5, 0, 0] },
      ],
    } as const;
    const box = { min: [-10, -5, -5], max: [10, 5, 5] } as const;
    const size = [40, 20, 20] as const;
    const tight = fieldOf({ shape: "model", size, solid: pair, box });
    near(tight(20, 0, 0), 0);
    assert.ok(tight(19, 0, 0) < 0);
    const loose = fieldOf({ shape: "model", size, solid: pair });
    assert.ok(loose(19, 0, 0) > 0);
  });

  it("has the box of its size about its middle", () => {
    sameBox(
      boxOf({ shape: "model", size: [4, 6, 8], mesh: 0, at: [1, 0, 0] }),
      [-1, -3, -4],
      [3, 3, 4],
    );
  });
});

describe("the box of a solid", () => {
  it("holds each shape where it stands", () => {
    sameBox(boxOf({ shape: "sphere", r: 5 }), [-5, -5, -5], [5, 5, 5]);
    sameBox(
      boxOf({ shape: "ellipsoid", size: [10, 6, 4] }),
      [-5, -3, -2],
      [5, 3, 2],
    );
    sameBox(boxOf({ shape: "box", size: [10, 6, 4] }), [-5, -3, -2], [5, 3, 2]);
    sameBox(boxOf({ shape: "cylinder", r: 3, h: 10 }), [-3, -5, -3], [3, 5, 3]);
    sameBox(boxOf({ shape: "cone", r: 4, h: 6 }), [-4, -3, -4], [4, 3, 4]);
    sameBox(
      boxOf({ shape: "cone", r: 2, r2: 4, h: 6 }),
      [-4, -3, -4],
      [4, 3, 4],
    );
    sameBox(boxOf({ shape: "torus", r: 5, tube: 1 }), [-6, -6, -1], [6, 6, 1]);
    sameBox(
      boxOf({ shape: "capsule", from: [0, 0, 0], to: [10, -2, 1], r: 1 }),
      [-1, -3, -1],
      [11, 1, 2],
    );
    sameBox(
      boxOf({ shape: "heart", size: 10, depth: 4 }),
      [-6, -6, -2],
      [6, 6, 2],
    );
    sameBox(
      boxOf({ shape: "extrude", points: L_SHAPE, depth: 4 }),
      [-10, -10, -2],
      [10, 10, 2],
    );
    sameBox(boxOf(VASE), [-3, -5, -3], [3, 5, 3]);
  });

  it("holds a group: all of a join and its smoothing, the first of a cut, and where an overlap overlaps", () => {
    const left = { shape: "sphere", r: 1, at: [-4, 0, 0] } as const;
    const right = { shape: "sphere", r: 1, at: [4, 0, 0] } as const;
    sameBox(
      boxOf({ shape: "union", of: [left, right] }),
      [-5, -1, -1],
      [5, 1, 1],
    );
    sameBox(
      boxOf({ shape: "union", of: [left, right], smooth: 0.5 }),
      [-5.5, -1.5, -1.5],
      [5.5, 1.5, 1.5],
    );
    sameBox(
      boxOf({
        shape: "subtract",
        of: [
          { shape: "box", size: [10, 10, 10] },
          { shape: "sphere", r: 20 },
        ],
      }),
      [-5, -5, -5],
      [5, 5, 5],
    );
    sameBox(
      boxOf({
        shape: "intersect",
        of: [
          { shape: "sphere", r: 5 },
          { shape: "box", size: [4, 4, 4], at: [3, 0, 0] },
        ],
        smooth: 1,
      }),
      [1, -2, -2],
      [5, 2, 2],
    );
  });

  it("follows where a shape stands, how it is turned and its mirror image", () => {
    sameBox(
      boxOf({ shape: "sphere", r: 1, at: [10, 20, 30] }),
      [9, 19, 29],
      [11, 21, 31],
    );
    sameBox(
      boxOf({ shape: "box", size: [20, 2, 2], turn: [0, 0, 90] }),
      [-1, -10, -1],
      [1, 10, 1],
      1e-9,
    );
    sameBox(
      boxOf({ shape: "sphere", r: 1, at: [5, 0, 0], mirror: "x" }),
      [-6, -1, -1],
      [6, 1, 1],
    );
    sameBox(
      boxOf({ shape: "sphere", r: 1, at: [0, -5, 2], mirror: "y" }),
      [-1, -6, 1],
      [1, 6, 3],
    );
  });

  it("leaves nothing of a shape outside it", () => {
    const shapes: SolidNode[] = [
      { shape: "sphere", r: 5, at: [1, 2, 3] },
      { shape: "ellipsoid", size: [10, 6, 4], turn: [10, 20, 30] },
      { shape: "box", size: [10, 6, 4], round: 1, mirror: "z", at: [0, 0, 4] },
      { shape: "cylinder", r: 3, h: 10, turn: [90, 0, 0] },
      { shape: "cone", r: 4, r2: 1, h: 10 },
      { shape: "torus", r: 5, tube: 1, turn: [0, 45, 0] },
      { shape: "capsule", from: [0, 0, 0], to: [10, -2, 1], r: 1 },
      { shape: "heart", size: 10, depth: 4 },
      { shape: "extrude", points: L_SHAPE, depth: 4, round: 1 },
      VASE,
      {
        shape: "union",
        of: [
          { shape: "sphere", r: 3, at: [-2, 0, 0] },
          { shape: "sphere", r: 3, at: [2, 0, 0] },
        ],
        smooth: 2,
      },
      {
        shape: "model",
        size: [6, 4, 2],
        solid: { shape: "sphere", r: 3, at: [5, 5, 5] },
        at: [1, 0, 0],
      },
    ];
    for (const shape of shapes) {
      const field = fieldOf(shape);
      const { min, max } = boxOf(shape);
      // Points on each face of a box a hair larger.
      for (let axis = 0; axis < 3; axis += 1) {
        for (const side of [min, max]) {
          for (let a = 0; a <= 6; a += 1) {
            for (let b = 0; b <= 6; b += 1) {
              const point = [0, 1, 2].map((each) => {
                const low = (min[each] as number) - 0.01;
                const high = (max[each] as number) + 0.01;
                if (each === axis) {
                  return side === min ? low : high;
                }
                const share = (each === (axis + 1) % 3 ? a : b) / 6;
                return low + (high - low) * share;
              }) as Point;
              assert.ok(
                field(...point) > 0,
                `${shape.shape} lies outside its box at (${point.join(", ")})`,
              );
            }
          }
        }
      }
    }
  });
});

describe("the box of what a solid fills", () => {
  /** How far a solid reaches on a fine grid within its loose box, and how far apart its points lie. */
  function sampled(node: SolidNode): { box: Box3; step: number } {
    const field = fieldOf(node);
    const { min, max } = boxOf(node);
    const sides = 48;
    const at = (axis: 0 | 1 | 2, index: number) =>
      min[axis] + ((max[axis] - min[axis]) * index) / sides;
    const least = [Infinity, Infinity, Infinity] as [number, number, number];
    const most = [-Infinity, -Infinity, -Infinity] as typeof least;
    for (let i = 0; i <= sides; i += 1) {
      for (let j = 0; j <= sides; j += 1) {
        for (let k = 0; k <= sides; k += 1) {
          const point: Point = [at(0, i), at(1, j), at(2, k)];
          if (field(...point) <= 0) {
            for (const axis of [0, 1, 2] as const) {
              least[axis] = Math.min(least[axis], point[axis]);
              most[axis] = Math.max(most[axis], point[axis]);
            }
          }
        }
      }
    }
    return {
      box: { min: least, max: most },
      step:
        Math.max(...([0, 1, 2] as const).map((a) => max[a] - min[a])) / sides,
    };
  }

  const BEAR: SolidNode = {
    shape: "union",
    smooth: 6,
    of: [
      { shape: "ellipsoid", size: [36, 44, 30] },
      { shape: "sphere", r: 14, at: [0, 30, 0] },
      { shape: "sphere", r: 5, at: [10, 42, 0], mirror: "x" },
    ],
  };

  it("is that of its body where an outline, a soft join or a turn leaves its box half empty", () => {
    const plate: [number, number][] = [
      [0, 0],
      [40, 0],
      [40, 20],
      [0, 20],
    ];
    for (const [node, wanted] of [
      [
        { shape: "extrude", points: plate, depth: 10 },
        [
          [0, 0, -5],
          [40, 20, 5],
        ],
      ],
      [
        { shape: "union", of: [{ shape: "sphere", r: 20 }], turn: [45, 45, 0] },
        [
          [-20, -20, -20],
          [20, 20, 20],
        ],
      ],
      [
        { shape: "box", size: [40, 30, 20] },
        [
          [-20, -15, -10],
          [20, 15, 10],
        ],
      ],
    ] as [SolidNode, [Point, Point]][]) {
      const tight = tightBox(fieldOf(node), boxOf(node));
      // A hundredth of its longest side more at most, and never less.
      for (const axis of [0, 1, 2] as const) {
        const [min, max] = wanted;
        assert.ok(tight.min[axis] <= min[axis] && tight.max[axis] >= max[axis]);
        near(tight.min[axis], min[axis], 0.5);
        near(tight.max[axis], max[axis], 0.5);
      }
    }
  });

  it("cuts nothing off, and leaves no more room than the grid of the body tells", () => {
    for (const node of [
      BEAR,
      { shape: "union", of: [BEAR], turn: [20, 30, 0] },
      { shape: "heart", size: 40, depth: 10 },
      { shape: "torus", r: 12, tube: 2, turn: [30, 60, 0] },
      {
        shape: "subtract",
        of: [
          { shape: "box", size: [40, 40, 40] },
          { shape: "box", size: [41, 41, 41], at: [20, 0, 0] },
        ],
      },
    ] as SolidNode[]) {
      const { box, step } = sampled(node);
      const tight = tightBox(fieldOf(node), boxOf(node));
      for (const axis of [0, 1, 2] as const) {
        const below = box.min[axis] - tight.min[axis];
        const above = tight.max[axis] - box.max[axis];
        assert.ok(
          below > -1e-3 && below < 2.5 * step,
          `${node.shape} ${below}`,
        );
        assert.ok(
          above > -1e-3 && above < 2.5 * step,
          `${node.shape} ${above}`,
        );
      }
    }
  });

  it("stays the box of its shapes where nothing of the body is found, or not soon", () => {
    const box: Box3 = { min: [-5, -5, -5], max: [5, 5, 5] };
    sameBox(
      tightBox(() => 50, box),
      box.min as Point,
      box.max as Point,
    );
    // A field that is near a surface everywhere and at none.
    sameBox(
      tightBox(() => 0.09, box),
      box.min as Point,
      box.max as Point,
    );
  });
});

describe("why a solid is wrong", () => {
  const ball = { shape: "sphere", r: 1 };
  const square = [
    [0, 0],
    [1, 0],
    [1, 1],
  ];

  it("takes every kind of shape, moved, turned, mirrored, hollow, rounded and smooth", () => {
    assert.equal(MOST_SHAPES, 200);
    const each: Record<(typeof SOLID_SHAPES)[number], SolidNode> = {
      sphere: { shape: "sphere", r: 1, hollow: 0.2 },
      ellipsoid: { shape: "ellipsoid", size: [1, 2, 3] },
      box: { shape: "box", size: [1, 2, 3], round: 0.1 },
      cylinder: { shape: "cylinder", r: 1, h: 2, round: 0 },
      cone: { shape: "cone", r: 1, h: 2, r2: 0 },
      torus: { shape: "torus", r: 3, tube: 1, turn: [90, 0, 0] },
      capsule: { shape: "capsule", from: [0, 0, 0], to: [1, -1, 2], r: 1 },
      heart: { shape: "heart", size: 10, depth: 3, mirror: "x" },
      extrude: {
        shape: "extrude",
        points: [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
        depth: 1,
      },
      revolve: {
        shape: "revolve",
        points: [
          [0, 0],
          [1, 0],
          [0, 1],
        ],
      },
      union: { shape: "union", of: [{ shape: "sphere", r: 1 }], smooth: 1 },
      subtract: {
        shape: "subtract",
        of: [
          { shape: "box", size: [2, 2, 2] },
          { shape: "sphere", r: 1, at: [1, 1, 1] },
        ],
      },
      intersect: { shape: "intersect", of: [{ shape: "sphere", r: 1 }] },
      model: {
        shape: "model",
        size: [2, 2, 2],
        solid: { shape: "sphere", r: 1 },
        turn: [0, 90, 0],
      },
    };
    assert.deepEqual(Object.keys(each), [...SOLID_SHAPES]);
    for (const shape of Object.values(each)) {
      assert.equal(solidProblem(shape), null, shape.shape);
    }
    assert.equal(
      solidProblem({ shape: "union", of: Object.values(each) }),
      null,
    );
  });

  it("names what each shape lacks", () => {
    const kinds = `each shape is one of ${SOLID_SHAPES.join(", ")}`;
    const refusals: [unknown, string][] = [
      [null, kinds],
      ["sphere", kinds],
      [{ shape: "pyramid", r: 1 }, kinds],
      [{ shape: "sphere", r: 0 }, "a sphere has a radius r"],
      [{ shape: "sphere", r: "5" }, "a sphere has a radius r"],
      [
        { shape: "sphere", r: Number.POSITIVE_INFINITY },
        "a sphere has a radius r",
      ],
      [{ shape: "sphere", r: 20_000 }, "a sphere has a radius r"],
      [
        { shape: "ellipsoid", size: [1, 2] },
        "an ellipsoid has a size of three positive mm",
      ],
      [
        { shape: "box", size: [1, 2, -3] },
        "a box has a size of three positive mm",
      ],
      [
        { shape: "box", size: "large" },
        "a box has a size of three positive mm",
      ],
      [{ shape: "cylinder", r: 1 }, "a cylinder has a radius r and a height h"],
      [{ shape: "cylinder", h: 1 }, "a cylinder has a radius r and a height h"],
      ...[
        { shape: "cone", h: 2 },
        { shape: "cone", r: 1 },
        { shape: "cone", r: 1, h: 2, r2: -1 },
        { shape: "cone", r: 1, h: 2, r2: Number.NaN },
      ].map(
        (cone) =>
          [
            cone,
            "a cone has a radius r at its bottom, r2 at its top and a height h",
          ] as [unknown, string],
      ),
      [{ shape: "torus", r: 5 }, "a torus has a radius r and a tube"],
      [{ shape: "torus", tube: 1 }, "a torus has a radius r and a tube"],
      ...[
        { shape: "capsule", from: [0, 0], to: [1, 0, 0], r: 1 },
        { shape: "capsule", from: [0, 0, 0], to: [1, 0, "0"], r: 1 },
        { shape: "capsule", from: [0, 0, 0], to: [1, 0, 0] },
      ].map(
        (capsule) =>
          [capsule, "a capsule has from, to and a radius r"] as [
            unknown,
            string,
          ],
      ),
      [{ shape: "heart", size: 10 }, "a heart has a size and a depth"],
      [{ shape: "heart", depth: 10 }, "a heart has a size and a depth"],
      ...[
        {
          points: [
            [0, 0],
            [1, 0],
          ],
          depth: 1,
        },
        { points: square, depth: 0 },
        { points: "square", depth: 1 },
        { points: [[0, 0], [1, 0], [1]], depth: 1 },
        { points: [[0, 0], [1, 0], "1, 1"], depth: 1 },
        {
          points: [
            [0, 0],
            [1, 0],
            [1, Number.NaN],
          ],
          depth: 1,
        },
        {
          points: Array.from({ length: 2001 }, (_, at) => [at, at % 2]),
          depth: 1,
        },
      ].map(
        (extrude) =>
          [
            { shape: "extrude", ...extrude },
            "an extrude has points of its outline and a depth",
          ] as [unknown, string],
      ),
      [
        { shape: "revolve", points: [[0, 0]] },
        "a revolve has points of its profile, radius and height",
      ],
      [{ shape: "union" }, "a union has 1 to 200 shapes of"],
      [{ shape: "subtract", of: [] }, "a subtract has 1 to 200 shapes of"],
      [
        { shape: "intersect", of: Array.from({ length: 201 }, () => ball) },
        "an intersect has 1 to 200 shapes of",
      ],
      // A group says what is wrong with the shape in it.
      [
        { shape: "union", of: [ball, { shape: "sphere", r: -1 }] },
        "a sphere has a radius r",
      ],
      [{ shape: "union", of: [ball, null] }, kinds],
      [
        { shape: "box", size: [1, 1, 1], round: -1 },
        "a box has a round of 0 or more mm",
      ],
      [{ ...ball, smooth: "1" }, "a sphere has a smooth of 0 or more mm"],
      [
        { ...ball, hollow: Number.POSITIVE_INFINITY },
        "a sphere has a hollow of 0 or more mm",
      ],
      [{ ...ball, at: [0, 0] }, "a sphere has a place at of three mm"],
      [
        { ...ball, turn: [0, 0, Number.NaN] },
        "a sphere has a turn of three degrees",
      ],
      [{ ...ball, mirror: "w" }, "a sphere has a mirror of x, y or z"],
      [
        { shape: "model", size: [1, 1], solid: ball },
        "a model has a size of three positive mm",
      ],
      [
        { shape: "model", size: [1, 1, 1] },
        "a model has either the number of a mesh or a solid",
      ],
      [
        { shape: "model", size: [1, 1, 1], mesh: 0, solid: ball },
        "a model has either the number of a mesh or a solid",
      ],
      [
        { shape: "model", size: [1, 1, 1], mesh: 0 },
        "a model has the number of one of the 0 meshes that it may join",
      ],
      [
        {
          shape: "model",
          size: [1, 1, 1],
          solid: ball,
          box: { min: [0, 0, 0] },
        },
        "a model has a box of its solid of the least and the most x, y and z",
      ],
      // A model says what is wrong with its solid.
      [
        { shape: "model", size: [1, 1, 1], solid: { shape: "sphere", r: -1 } },
        "a sphere has a radius r",
      ],
    ];
    for (const [raw, problem] of refusals) {
      assert.equal(solidProblem(raw), problem, JSON.stringify(raw));
    }
  });

  it("takes a model of a mesh by the number of one of the meshes that the solid joins", () => {
    const model = (mesh: unknown) => ({
      shape: "model",
      size: [1, 1, 1],
      mesh,
    });
    assert.equal(solidProblem(model(1), 2), null);
    assert.equal(
      solidProblem({ shape: "union", of: [ball, model(0)] }, 2),
      null,
    );
    assert.equal(
      solidProblem({ shape: "model", size: [2, 2, 2], solid: model(1) }, 2),
      null,
    );
    // The box is that of a solid: a mesh has its own.
    assert.equal(
      solidProblem({ ...model(1), box: { min: [0, 0, 0], max: [1, 1, 1] } }, 2),
      "a model has a box of its solid of the least and the most x, y and z",
    );
    for (const wrong of [2, -1, 0.5, "0"]) {
      assert.equal(
        solidProblem(model(wrong), 2),
        "a model has the number of one of the 2 meshes that it may join",
        String(wrong),
      );
    }
  });

  it("refuses groups more than 24 deep", () => {
    const nested = (depth: number) => {
      let node: unknown = ball;
      for (let at = 0; at < depth; at += 1) {
        node = { shape: "union", of: [node] };
      }
      return node;
    };
    assert.equal(solidProblem(nested(24)), null);
    assert.equal(solidProblem(nested(25)), "its groups lie more than 24 deep");
  });

  it("refuses a solid of more shapes than MOST_SHAPES, all its groups counted", () => {
    const of = (count: number) => ({
      shape: "union",
      of: Array.from({ length: count }, () => ball),
    });
    // 1 + 2 × (1 + 98) shapes, and 1 + 2 × (1 + 100).
    assert.equal(solidProblem({ shape: "union", of: [of(98), of(98)] }), null);
    assert.equal(
      solidProblem({ shape: "union", of: [of(100), of(100)] }),
      "a solid has at most 200 shapes",
    );
  });
});

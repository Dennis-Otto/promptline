import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  curve,
  cutBlock,
  panel,
  profile,
  ROUND,
  revolved,
  swept,
  type Triangles,
} from "../src/shared/product/shapes.ts";
import {
  bestTurn,
  moreTurns,
  type Vessel,
  vesselShape,
  wallOf,
} from "../src/shared/product/vessel.ts";

type Vector = readonly [number, number, number];

const at = (from: Float32Array, index: number): Vector => [
  from[index * 3] as number,
  from[index * 3 + 1] as number,
  from[index * 3 + 2] as number,
];
const minus = (a: Vector, b: Vector): Vector => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Asserts that each triangle of a shape faces the way that the normals of its corners
 * say, so that none shows its back, and that each normal is one long.
 */
function facesOut(shape: Triangles) {
  const { positions, normals, indices, uvs } = shape;
  assert.equal(indices.length % 3, 0);
  assert.equal(uvs.length / 2, positions.length / 3);
  for (let index = 0; index < normals.length / 3; index += 1) {
    assert.ok(Math.abs(Math.hypot(...at(normals, index)) - 1) < 1e-3);
  }
  for (let one = 0; one < indices.length; one += 3) {
    const ids = [0, 1, 2].map((more) => indices[one + more] as number);
    const [a, b, c] = ids.map((id) => at(positions, id)) as [
      Vector,
      Vector,
      Vector,
    ];
    const way = cross(minus(b, a), minus(c, a));
    if (Math.hypot(...way) > 1e-3) {
      for (const id of ids) {
        assert.ok(
          dot(way, at(normals, id)) > -1e-3,
          `Triangle ${one / 3} shows its back: ${JSON.stringify([a, b, c])}`,
        );
      }
    }
  }
}

/** The box round a shape, as [low, high] for each axis. */
function boxOf(...shapes: readonly Triangles[]) {
  return [0, 1, 2].map((axis) => {
    const values = shapes.flatMap(({ positions }) =>
      [...positions].filter((_, index) => index % 3 === axis),
    );
    // Never a zero below zero.
    return [Math.min(...values), Math.max(...values)].map(
      (value) => Number(value.toFixed(2)) + 0,
    );
  });
}

describe("the shapes of product pictures", () => {
  it("run a curve from one point to another, without the first", () => {
    const points = curve([0, 0], [0, 10], [10, 10], [10, 0], 4);
    assert.equal(points.length, 4);
    assert.deepEqual(points.at(-1), [10, 0]);
    assert.deepEqual(points[1], [5, 7.5]);
    assert.equal(curve([0, 0], [0, 1], [1, 1], [1, 0]).length, 24);
  });

  it("round the corners of a profile and keep an edge sharp", () => {
    const sharp = profile([{ at: [10, 0] }, { at: [10, 5] }, { at: [4, 5] }]);
    // Two points where the edge is, each facing as its own side.
    assert.deepEqual(
      sharp.map(({ at }) => at),
      [
        [10, 0],
        [10, 5],
        [10, 5],
        [4, 5],
      ],
    );
    assert.deepEqual(sharp[0]?.normal, [1, -0]);
    assert.ok(Math.abs((sharp[2]?.normal[1] ?? 0) - 1) < 1e-9);
    const round = profile([
      { at: [10, 0] },
      { at: [10, 5], round: 1 },
      { at: [4, 5] },
      // The same point again makes no side of its own.
      { at: [4, 5] },
    ]);
    assert.ok(round.length > 8);
    assert.ok(round.every(({ at }) => at[0] <= 10 && at[1] <= 5));
    assert.ok(!round.some(({ at }) => at[0] === 10 && at[1] === 5));
    // No rounder than half of the sides beside it.
    const tight = profile([
      { at: [10, 0] },
      { at: [10, 2], round: 50 },
      { at: [4, 2] },
    ]);
    assert.ok(tight.every(({ at }) => at[1] >= 0 && at[0] >= 4));
  });

  it("turn a profile round the axis, its front toward the camera and its picture once round", () => {
    const wall = revolved(profile([{ at: [40, 0] }, { at: [40, 90] }]));
    facesOut(wall);
    assert.deepEqual(boxOf(wall), [
      [-40, 40],
      [-40, 40],
      [0, 90],
    ]);
    // The middle of the picture is in front, and right of it lies more to the right.
    const middle = [...wall.uvs]
      .filter((_, index) => index % 2 === 0)
      .indexOf(0.5);
    assert.deepEqual(at(wall.positions, middle), [0, -40, 0]);
    assert.ok(at(wall.positions, middle + 2)[0] > 0);
    assert.equal(wall.positions.length / 3, (ROUND + 1) * 2);
    const part = revolved(
      profile([{ at: [40, 0] }, { at: [40, 90] }]),
      0,
      Math.PI / 2,
    );
    assert.deepEqual(boxOf(part), [
      [0, 40],
      [-40, 0],
      [0, 90],
    ]);
    // A single point is a ring without a side.
    assert.equal(revolved([{ at: [1, 1], normal: [1, 0] }]).indices.length, 0);
  });

  it("sweep a handle along its curve, wider where it meets the wall", () => {
    const handle = swept(
      [
        [40, 70],
        [60, 70],
        [70, 45],
        [60, 20],
        [40, 20],
      ],
      Math.PI,
      6,
      4,
    );
    facesOut(handle);
    const [across, deep, high] = boxOf(handle);
    // Behind the mug, half as wide again at its ends.
    assert.deepEqual(across, [-9, 9]);
    assert.ok((deep?.[0] ?? 0) > 38 && (deep?.[1] ?? 0) < 76);
    assert.ok((high?.[0] ?? 0) > 10 && (high?.[1] ?? 0) < 80);
  });

  it("make a panel with soft front edges, whose picture goes to its very edge", () => {
    const { front, sides } = panel(200, 100, 18, 2);
    facesOut(front);
    facesOut(sides);
    assert.deepEqual(boxOf(front, sides), [
      [-100, 100],
      [0, 18],
      [0, 100],
    ]);
    const uvs = [...front.uvs];
    assert.deepEqual([Math.min(...uvs), Math.max(...uvs)], [0, 1]);
    // No softer than half of a thin sheet.
    assert.deepEqual(boxOf(panel(50, 50, 1, 5).front)[1], [0, 0.5]);
  });

  it("cut a block of glass with bright bevels, a box as well as a heart", () => {
    const box = cutBlock(
      [
        [-24, 0],
        [24, 0],
        [25, 1],
        [25, 79],
        [24, 80],
        [-24, 80],
        [-25, 79],
        [-25, 1],
      ],
      50,
      1,
      false,
    );
    facesOut(box.faces);
    facesOut(box.bevels);
    assert.deepEqual(boxOf(box.faces, box.bevels), [
      [-25, 25],
      [-25, 25],
      [0, 80],
    ]);
    const ring = Array.from({ length: 40 }, (_, step) => {
      const turn = (step / 40) * 2 * Math.PI;
      return [30 * Math.cos(turn), 30 + 30 * Math.sin(turn)] as const;
    });
    const round = cutBlock(ring, 40, 1, true);
    facesOut(round.faces);
    facesOut(round.bevels);
    // Its rim faces round, the same on both sides of each of its points.
    const { positions, normals } = round.faces;
    const rim = new Map<string, string>();
    for (let index = 0; index < positions.length / 3; index += 1) {
      const normal = at(normals, index);
      if (Math.abs(normal[1]) < 0.5) {
        const place = at(positions, index)
          .map((value) => value.toFixed(2))
          .join();
        const way = normal.map((value) => value.toFixed(3)).join();
        assert.equal(rim.get(place) ?? way, way);
        rim.set(place, way);
      }
    }
    assert.equal(rim.size, 80);
  });
});

describe("the vessels of product pictures", () => {
  const vessel = (more: Partial<Vessel> = {}): Vessel => ({
    kind: "mug",
    body: "ceramic",
    top: 82,
    bottom: 82,
    length: 92,
    handle: 70,
    height: null,
    ...more,
  });

  it("make a mug a little higher than its design, with a handle opposite to it", () => {
    const { height, radius, design, pieces, handle } = vesselShape(vessel());
    assert.ok(height > 95 && height < 105);
    assert.equal(radius, 41);
    const [bottom, top] = design;
    assert.equal(bottom[0], 41);
    assert.ok(Math.abs(top[1] - bottom[1] - 92) < 1e-9);
    assert.deepEqual(
      pieces.map(({ part }) => part),
      ["outside", "inside"],
    );
    assert.ok(handle);
    assert.ok(handle.path.every(([r]) => r > 35));
    assert.ok(handle.wide >= 4 && handle.thick >= 3);
    for (const piece of pieces) {
      facesOut(revolved(piece.profile));
    }
    // A narrow gap for the handle leaves it narrow.
    const narrow = vesselShape(vessel({ handle: 12 })).handle;
    assert.ok(narrow && narrow.wide < 4);
    assert.equal(vesselShape(vessel({ handle: 0 })).handle, null);
  });

  it("give a tumbler its rim and its foot of bare metal, and a glass a heavy bottom", () => {
    const tumbler = vesselShape(
      vessel({
        kind: "tumbler",
        body: "steel",
        top: 88,
        bottom: 70,
        length: 130,
        handle: 0,
      }),
    );
    assert.deepEqual(
      tumbler.pieces.map(({ part }) => part),
      ["metal", "outside", "metal", "metal"],
    );
    // Wider at its top, as its cone goes on beyond the design.
    assert.ok(tumbler.radius > 44);
    const glass = vesselShape(
      vessel({ kind: "glass", body: "glass", top: 76, bottom: 64, handle: 0 }),
    );
    const inside = glass.pieces[1]?.profile ?? [];
    assert.ok(Math.min(...inside.map(({ at }) => at[1])) >= 5);
    for (const { profile } of [...tumbler.pieces, ...glass.pieces]) {
      facesOut(revolved(profile));
    }
  });

  it("put a shoulder and a cap onto a bottle, and a bowl onto a stem and a foot", () => {
    const bottle = vesselShape(
      vessel({
        kind: "bottle",
        body: "steel",
        top: 72,
        bottom: 72,
        length: 150,
        handle: 0,
      }),
    );
    assert.ok(bottle.height > 200);
    assert.equal(bottle.radius, 36);
    assert.equal(bottle.handle, null);
    const wine = vesselShape(
      vessel({
        kind: "wine-glass",
        body: "glass",
        top: 62,
        bottom: 80,
        length: 60,
        handle: 0,
      }),
    );
    const [bottom, top] = wine.design;
    assert.ok(bottom[1] > 80, "The design lies on the bowl, over the stem.");
    assert.ok(bottom[0] === 40 && top[0] === 31);
    assert.deepEqual(
      wine.pieces.map(({ part }) => part),
      ["outside", "inside"],
    );
    for (const { profile } of [...bottle.pieces, ...wine.pieces]) {
      facesOut(revolved(profile));
    }
  });

  it("are as high as the user says, but never lower than the design", () => {
    const high = (more: Partial<Vessel>) =>
      Math.round(vesselShape(vessel(more)).height);
    assert.equal(high({ height: 110 }), 110);
    assert.equal(high({ height: 50 }), 92);
    assert.equal(
      high({ kind: "bottle", body: "steel", handle: 0, height: 260 }),
      260,
    );
    const wine = {
      kind: "wine-glass",
      body: "glass",
      top: 62,
      bottom: 80,
      length: 60,
      handle: 0,
    } as const;
    assert.equal(high({ ...wine, height: 230 }), 230);
    assert.ok(high({ ...wine, height: 50 }) > 100);
  });

  it("have a wall as thick as what they are made of", () => {
    assert.deepEqual(
      [
        wallOf({ kind: "mug", body: "ceramic" }),
        wallOf({ kind: "tumbler", body: "steel" }),
        wallOf({ kind: "glass", body: "glass" }),
        wallOf({ kind: "wine-glass", body: "glass" }),
      ],
      [4, 3, 2.4, 1.2],
    );
  });

  it("turn to the side that shows most of the design, a mug with its handle to the right", () => {
    const middle = [{ from: 0.4, to: 0.6, weight: 10 }];
    assert.equal(bestTurn([], 0), 0);
    assert.equal(bestTurn(middle, 0), 0);
    // A wide mark in the middle leaves the handle hidden, a narrow one lets it show.
    const mug = bestTurn(middle, 70);
    assert.ok(mug >= 0 && mug < 45, String(mug));
    const left = bestTurn([{ from: 0.1, to: 0.2, weight: 10 }], 0);
    assert.ok(left < -90, String(left));
  });

  it("are looked at from further sides until all of the design was seen", () => {
    const front = { from: 0.4, to: 0.6, weight: 10 };
    assert.deepEqual(moreTurns([front], 0, 0), []);
    assert.deepEqual(moreTurns([], 0, 0), []);
    const [back, ...rest] = moreTurns(
      [front, { from: 0, to: 0.1, weight: 5 }],
      0,
      0,
    );
    assert.deepEqual(rest, []);
    assert.ok((back ?? 0) < -120, String(back));
    // Two more at most, of a design all the way round.
    assert.equal(moreTurns([{ from: 0, to: 1, weight: 5 }], 0, 0).length, 2);
  });
});

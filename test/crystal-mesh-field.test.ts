import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Mesh } from "../src/shared/crystal/mesh.ts";
import {
  MESH_STEPS,
  meshField,
  triangleDistance,
} from "../src/shared/crystal/mesh-field.ts";

/** That a number is another within a tolerance. */
function near(actual: number, expected: number, within: number): void {
  assert.ok(
    Math.abs(actual - expected) <= within,
    `${actual} is ${expected} within ${within}`,
  );
}

/** A cuboid of these sides in mm round a middle, its 12 triangles facing out; without its front where open. */
function cuboid(
  x: number,
  y: number,
  z: number,
  middle: readonly [number, number, number] = [0, 0, 0],
  open = false,
): Mesh {
  const triangles = [
    0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0,
    4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5,
  ];
  return {
    positions: Float32Array.from(
      [0, 1, 2, 3, 4, 5, 6, 7].flatMap((corner) => [
        ((corner & 1 ? 1 : -1) * x) / 2 + middle[0],
        ((corner & 2 ? 1 : -1) * y) / 2 + middle[1],
        ((corner & 4 ? 1 : -1) * z) / 2 + middle[2],
      ]),
    ),
    // The front, towards the eye, is the side of the corners 4 to 7.
    triangles: Uint32Array.from(
      open ? triangles.slice(0, 6).concat(triangles.slice(12)) : triangles,
    ),
  };
}

/** A ball of triangles of a radius, its rings and segments as fine as asked. */
function ball(r: number, rings: number, segments: number): Mesh {
  const positions: number[] = [0, r, 0];
  for (let ring = 1; ring < rings; ring += 1) {
    const polar = (Math.PI * ring) / rings;
    for (let segment = 0; segment < segments; segment += 1) {
      const around = (2 * Math.PI * segment) / segments;
      positions.push(
        r * Math.sin(polar) * Math.cos(around),
        r * Math.cos(polar),
        r * Math.sin(polar) * Math.sin(around),
      );
    }
  }
  positions.push(0, -r, 0);
  const last = positions.length / 3 - 1;
  const at = (ring: number, segment: number) =>
    1 + (ring - 1) * segments + (segment % segments);
  const triangles: number[] = [];
  for (let segment = 0; segment < segments; segment += 1) {
    triangles.push(0, at(1, segment + 1), at(1, segment));
    triangles.push(last, at(rings - 1, segment), at(rings - 1, segment + 1));
  }
  for (let ring = 1; ring < rings - 1; ring += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      triangles.push(
        at(ring, segment),
        at(ring, segment + 1),
        at(ring + 1, segment),
      );
      triangles.push(
        at(ring, segment + 1),
        at(ring + 1, segment + 1),
        at(ring + 1, segment),
      );
    }
  }
  return {
    positions: Float32Array.from(positions),
    triangles: Uint32Array.from(triangles),
  };
}

describe("the distance to a triangle", () => {
  it("is to its corner, its edge or its face, whichever is nearest", () => {
    const triangle = Float32Array.from([0, 0, 0, 4, 0, 0, 0, 4, 0]);
    const to = (x: number, y: number, z: number) =>
      triangleDistance(x, y, z, triangle, 0, 3, 6);
    near(to(-1, -1, 0), Math.SQRT2, 1e-6);
    near(to(5, -1, 0), Math.SQRT2, 1e-6);
    near(to(-1, 5, 0), Math.SQRT2, 1e-6);
    near(to(2, -1, 1), Math.SQRT2, 1e-6);
    near(to(-1, 2, 1), Math.SQRT2, 1e-6);
    near(to(3, 3, 0), Math.SQRT2, 1e-6);
    near(to(1, 1, 2), 2, 1e-6);
    near(to(1, 1, -2), 2, 1e-6);
  });
});

describe("the field of a mesh", () => {
  it("is the distance to a cuboid about its middle, negative inside", () => {
    assert.equal(MESH_STEPS, 160);
    const { field, box } = meshField(cuboid(10, 6, 4, [10, 20, 30]), 20);
    assert.deepEqual(box, { min: [-5, -3, -2], max: [5, 3, 2] });
    near(field(0, 0, 0), -2, 1e-6);
    near(field(0, 0, 3), 1, 1e-6);
    near(field(6, 0, 0), 1, 1e-6);
    near(field(-4, -2, 0), -1, 1e-6);
    near(field(5, 3, 2), 0, 1e-6);
    near(field(5.5, 3.5, 0), Math.SQRT1_2, 1e-6);
  });

  it("is never more than the distance outside the grid, and near it", () => {
    const { field } = meshField(cuboid(10, 6, 4), 20);
    // The grid reaches 6 mm along x; beyond it, by its own distance there and the way to it.
    const far = field(20, 0, 0);
    assert.ok(far <= 15 && far >= 14, `${far}`);
    const corner = field(20, 10, 8);
    const truth = Math.hypot(15, 7, 6);
    assert.ok(corner <= truth && corner >= truth - 2, `${corner}`);
  });

  it("is about the distance to a ball, never much more, and of the right sign", () => {
    const { field } = meshField(ball(10, 48, 96), 60);
    const h = 20 / 60;
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let count = 0; count < 4000; count += 1) {
      const point = [0, 1, 2].map(() => (random() - 0.5) * 30) as [
        number,
        number,
        number,
      ];
      const truth = Math.hypot(...point) - 10;
      const value = field(...point);
      // A ball of triangles lies a hair inside the ball, and the grid mixes its points.
      assert.ok(
        Math.abs(value) <= Math.abs(truth) + 0.06,
        `${value} for ${truth}`,
      );
      if (Math.abs(truth) > h) {
        assert.equal(Math.sign(value), Math.sign(truth), `${point}`);
      }
      if (Math.max(...point.map(Math.abs)) < 10) {
        near(value, truth, 0.06);
      }
    }
    near(field(0, 0, 0), -10, 0.06);
  });

  it("leaves out the last crossing of a column of a mesh that isn't closed", () => {
    // Open at the front: a column through the hole crosses its back alone.
    const { field } = meshField(cuboid(10, 6, 4, [0, 0, 0], true), 20);
    assert.ok(field(0, 0, 0) > 0);
    near(field(0, 0, 0), 2, 1e-6);
  });
});

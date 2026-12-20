import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Block, Piece } from "../src/shared/crystal/columns.ts";
import { type Mesh, meshBox } from "../src/shared/crystal/mesh.ts";
import {
  crystalMesh,
  cubeSize,
  MOST_CUBES,
} from "../src/shared/crystal/nets.ts";
import type { Grid } from "../src/shared/crystal/raster.ts";

/** A block of crystal, its points `pitch` mm apart. */
function blockOf(
  width: number,
  height: number,
  depth: number,
  pitch = 1,
): Block {
  return { width, height, depth, margin: 0, pitch, layer: pitch };
}

/** A piece whose every cell of its grid holds the same spans of depth, and the points of a cloud where given. */
function pieceOf(
  grid: Grid,
  spans: readonly (readonly [number, number])[],
  cloud?: readonly number[],
): Piece {
  const cells = grid.columns * grid.rows;
  return {
    id: "piece",
    name: "Piece",
    columns: {
      grid,
      start: Uint32Array.from(
        { length: cells + 1 },
        (_, cell) => cell * spans.length,
      ),
      spans: Float32Array.from(
        Array.from({ length: cells }, () => spans.flat()).flat(),
      ),
      tone: new Float32Array(cells).fill(1),
    },
    fill: "shell",
    dither: false,
    layers: 1,
    gap: 1,
    ...(cloud ? { cloud: Float32Array.from(cloud) } : {}),
  };
}

/** A piece of only the points of a cloud, as a model of 3D without faces makes. */
function cloudOf(points: readonly number[]): Piece {
  return pieceOf({ x: 0, y: 0, columns: 1, rows: 1, pitch: 1 }, [], points);
}

/** The mesh of the pieces, which the test expects to be there. */
function meshOf(block: Block, pieces: readonly Piece[], size?: number): Mesh {
  const mesh = crystalMesh(block, pieces, size);
  assert.ok(mesh);
  return mesh;
}

/**
 * Asserts that a mesh is closed and its faces turn alike: each edge of a triangle is
 * the edge of one other, the other way round.
 */
function assertClosed(mesh: Mesh): void {
  const edges = new Set<string>();
  for (let face = 0; face < mesh.triangles.length; face += 3) {
    for (let side = 0; side < 3; side += 1) {
      const from = mesh.triangles[face + side];
      const to = mesh.triangles[face + ((side + 1) % 3)];
      const edge = `${from}>${to}`;
      assert.ok(!edges.has(edge), `the edge ${edge} is there twice`);
      edges.add(edge);
    }
  }
  for (const edge of edges) {
    const [from, to] = edge.split(">");
    assert.ok(edges.has(`${to}>${from}`), `the edge ${edge} has no twin`);
  }
  assert.ok(mesh.positions.every(Number.isFinite));
}

/** The volume inside a closed mesh, positive where its faces turn outwards. */
function volumeOf(mesh: Mesh): number {
  const p = mesh.positions;
  let volume = 0;
  for (let face = 0; face < mesh.triangles.length; face += 3) {
    const [a, b, c] = [0, 1, 2].map(
      (corner) => (mesh.triangles[face + corner] as number) * 3,
    ) as [number, number, number];
    const at = (vertex: number, axis: number) => p[vertex + axis] as number;
    volume +=
      (at(a, 0) * (at(b, 1) * at(c, 2) - at(b, 2) * at(c, 1)) -
        at(a, 1) * (at(b, 0) * at(c, 2) - at(b, 2) * at(c, 0)) +
        at(a, 2) * (at(b, 0) * at(c, 1) - at(b, 1) * at(c, 0))) /
      6;
  }
  return volume;
}

/** Asserts that the box of a mesh is the one expected, to a hundred-thousandth of a mm. */
function assertBox(
  mesh: Mesh,
  min: readonly [number, number, number],
  max: readonly [number, number, number],
): void {
  const box = meshBox(mesh);
  [0, 1, 2].forEach((axis) => {
    assert.ok(
      Math.abs((box.min[axis] as number) - (min[axis] as number)) < 1e-5,
      `the least of axis ${axis} is ${box.min[axis]}, not ${min[axis]}`,
    );
    assert.ok(
      Math.abs((box.max[axis] as number) - (max[axis] as number)) < 1e-5,
      `the most of axis ${axis} is ${box.max[axis]}, not ${max[axis]}`,
    );
  });
}

/** Asserts that every vertex of a mesh lies inside a box. */
function assertInside(
  mesh: Mesh,
  min: readonly [number, number, number],
  max: readonly [number, number, number],
): void {
  const box = meshBox(mesh);
  [0, 1, 2].forEach((axis) => {
    assert.ok((box.min[axis] as number) >= (min[axis] as number) - 1e-5);
    assert.ok((box.max[axis] as number) <= (max[axis] as number) + 1e-5);
  });
}

describe("the closed mesh of the pieces of a crystal", () => {
  it("draws a box-shaped piece as a closed net, its faces turned outwards, from the front to the back of its spans", () => {
    const block = blockOf(6, 6, 4);
    const mesh = meshOf(block, [
      pieceOf({ x: 1, y: 1, columns: 4, rows: 4, pitch: 1 }, [[1, 3]]),
    ]);
    assertClosed(mesh);
    // Its corners smoothed, a box of 4 × 4 × 2 mm holds less than its cubes, 32 mm³.
    const volume = volumeOf(mesh);
    assert.ok(volume > 0 && volume < 32, `${volume}`);
    // The middles of its front and its back stay flat; its sides round off a little.
    assertInside(mesh, [1, 1, 1], [5, 5, 3]);
    assert.ok(Math.abs((meshBox(mesh).min[2] as number) - 1) < 1e-5);
    assert.ok(Math.abs((meshBox(mesh).max[2] as number) - 3) < 1e-5);
    assertInside(mesh, [0, 0, 0], [block.width, block.height, block.depth]);
  });

  it("turns the mesh front face up as the PLY does: y from the bottom of the block, z from its back", () => {
    // A cube of 2 mm in the top left corner of the block, at its front.
    const mesh = meshOf(blockOf(10, 8, 6), [
      pieceOf({ x: 0, y: 0, columns: 2, rows: 2, pitch: 1 }, [[0, 2]]),
    ]);
    assertClosed(mesh);
    assert.ok(volumeOf(mesh) > 0);
    assertInside(mesh, [0, 6, 4], [2, 8, 6]);
    const { min, max } = meshBox(mesh);
    const middle = [0, 1, 2].map(
      (axis) => ((min[axis] as number) + (max[axis] as number)) / 2,
    );
    middle.forEach((value, axis) => {
      assert.ok(Math.abs(value - ([1, 7, 5][axis] as number)) < 1e-5);
    });
  });

  it("reaches from the front face to the back face, and no further, with a span as deep as the block", () => {
    const mesh = meshOf(blockOf(4, 4, 4), [
      pieceOf({ x: 0, y: 0, columns: 4, rows: 4, pitch: 1 }, [[0, 4]]),
    ]);
    assertClosed(mesh);
    assertInside(mesh, [0, 0, 0], [4, 4, 4]);
    assert.ok(Math.abs((meshBox(mesh).min[2] as number) - 0) < 1e-5);
    assert.ok(Math.abs((meshBox(mesh).max[2] as number) - 4) < 1e-5);
  });

  it("makes a sheet of no depth one cube thick, behind its depth", () => {
    const mesh = meshOf(blockOf(4, 4, 4), [
      pieceOf({ x: 0, y: 0, columns: 4, rows: 4, pitch: 1 }, [[2, 2]]),
    ]);
    assertClosed(mesh);
    assert.ok(volumeOf(mesh) > 0);
    assertInside(mesh, [0, 0, 1], [4, 4, 2]);
    assert.ok(Math.abs((meshBox(mesh).min[2] as number) - 1) < 1e-5);
    assert.ok(Math.abs((meshBox(mesh).max[2] as number) - 2) < 1e-5);
  });

  it("draws each span of a column, as of a model that crosses it twice", () => {
    const mesh = meshOf(blockOf(4, 4, 4), [
      pieceOf({ x: 0, y: 0, columns: 4, rows: 4, pitch: 1 }, [
        [0, 1],
        [3, 4],
      ]),
    ]);
    assertClosed(mesh);
    assert.ok(volumeOf(mesh) > 0);
    // Two slabs, each a cube thick, and nothing between them.
    for (let at = 2; at < mesh.positions.length; at += 3) {
      const z = mesh.positions[at] as number;
      assert.ok(z <= 1 + 1e-5 || z >= 3 - 1e-5, `${z}`);
    }
    assertBox(mesh, [0.5, 0.5, 0], [3.5, 3.5, 4]);
  });

  it("puts each piece where its own grid lies, apart from the others", () => {
    const mesh = meshOf(blockOf(10, 10, 3), [
      pieceOf({ x: 0, y: 0, columns: 2, rows: 2, pitch: 1 }, [[1, 2]]),
      pieceOf({ x: 5, y: 6, columns: 2, rows: 2, pitch: 1 }, [[1, 2]]),
    ]);
    assertClosed(mesh);
    assert.ok(volumeOf(mesh) > 0);
    for (let at = 0; at < mesh.positions.length; at += 3) {
      const x = mesh.positions[at] as number;
      const y = 10 - (mesh.positions[at + 1] as number);
      const first = x <= 2 + 1e-5 && y <= 2 + 1e-5;
      const second = x >= 5 - 1e-5 && y >= 6 - 1e-5;
      assert.ok(first !== second, `${x}, ${y}`);
    }
    assertInside(mesh, [0, 2, 1], [7, 10, 2]);
  });

  it("fills the cube of each point of a cloud, but none of a point in front of the block or behind it", () => {
    // Eight points, one in each cube of a block of 2 × 2 × 2 cubes.
    const points = [0, 1].flatMap((k) =>
      [0, 1].flatMap((j) => [0, 1].flatMap((i) => [i + 0.5, j + 0.5, k + 0.5])),
    );
    const block = blockOf(4, 4, 4);
    const mesh = meshOf(block, [cloudOf(points)], 1);
    assertClosed(mesh);
    assert.ok(volumeOf(mesh) > 0);
    // The cubes start at the least of the points, 0.5 mm, and reach 2 mm behind the front.
    assertInside(mesh, [0.5, 1.5, 2], [2.5, 3.5, 4]);
    const astray = meshOf(block, [cloudOf([...points, 1, 1, -1, 1, 1, 10])], 1);
    assert.deepEqual(astray, mesh);
  });

  it("joins the cloud of a piece with its columns", () => {
    const block = blockOf(8, 4, 4);
    const both = pieceOf(
      { x: 0, y: 0, columns: 2, rows: 2, pitch: 1 },
      [[1, 2]],
      [5.5, 1.5, 1.5],
    );
    const mesh = meshOf(block, [both], 1);
    assertClosed(mesh);
    const xs = [...mesh.positions].filter((_, at) => at % 3 === 0);
    assert.ok(xs.some((x) => x < 2.5) && xs.some((x) => x > 4.5));
  });

  it("is null where nothing lies in the crystal", () => {
    const block = blockOf(4, 4, 4);
    assert.equal(crystalMesh(block, []), null);
    assert.equal(
      crystalMesh(block, [
        pieceOf({ x: 0, y: 0, columns: 2, rows: 2, pitch: 1 }, []),
      ]),
      null,
    );
    // A cloud of one point, or of points along one line across, covers no area of the front.
    assert.equal(crystalMesh(block, [cloudOf([1, 1, 1])]), null);
    assert.equal(crystalMesh(block, [cloudOf([1, 1, 1, 3, 1, 2])]), null);
    assert.equal(crystalMesh(block, [cloudOf([1, 1, 1, 1, 3, 2])]), null);
  });
});

describe("the size of the cubes of the mesh", () => {
  it("is the pitch of the block, or larger where the grid would have more than MOST_CUBES on a side", () => {
    assert.equal(MOST_CUBES, 300);
    const small = pieceOf({ x: 0, y: 0, columns: 100, rows: 50, pitch: 0.1 }, [
      [0, 1],
    ]);
    assert.equal(cubeSize(blockOf(50, 50, 2, 0.1), [small]), 0.1);
    const wide = pieceOf({ x: 0, y: 0, columns: 600, rows: 10, pitch: 0.1 }, [
      [0, 1],
    ]);
    assert.equal(cubeSize(blockOf(80, 80, 2, 0.1), [wide]), 60 / MOST_CUBES);
    const tall = pieceOf({ x: 0, y: 0, columns: 10, rows: 900, pitch: 0.1 }, [
      [0, 1],
    ]);
    assert.equal(cubeSize(blockOf(80, 100, 2, 0.1), [tall]), 90 / MOST_CUBES);
    assert.equal(
      cubeSize(blockOf(50, 50, 120, 0.1), [small]),
      120 / MOST_CUBES,
    );
    // The cloud of a model takes the box of its points.
    assert.equal(
      cubeSize(blockOf(200, 200, 2, 0.1), [cloudOf([0, 0, 0, 150, 30, 1])]),
      150 / MOST_CUBES,
    );
    // Without anything in it, the depth of the block alone.
    assert.equal(cubeSize(blockOf(50, 50, 15, 0.1), []), 0.1);
    assert.equal(cubeSize(blockOf(50, 50, 60, 0.1), []), 60 / MOST_CUBES);
  });

  it("is the one that the mesh takes where it is given none", () => {
    const block = blockOf(40, 10, 1, 0.05);
    const piece = pieceOf({ x: 2, y: 1, columns: 600, rows: 60, pitch: 0.05 }, [
      [0.25, 0.55],
    ]);
    const size = cubeSize(block, [piece]);
    assert.equal(size, 30 / MOST_CUBES);
    const mesh = meshOf(block, [piece]);
    assert.deepEqual(mesh, meshOf(block, [piece], size));
    assertClosed(mesh);
    // Cubes of 0.1 mm, so that the span fills those from 0.2 to 0.6 mm behind the front.
    assertInside(mesh, [2, 6, 0.4], [32, 9, 0.8]);
  });
});

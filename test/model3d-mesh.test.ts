import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import { Matrix4, Vector3 } from "three";
import {
  BACK,
  FRONT,
  LOCAL,
  type PartMesh,
  partMesh,
  placedMatrix,
  shapeMesh,
  WALL,
  worldBounds,
} from "../src/renderer/model3d/mesh.ts";
import {
  FACINGS,
  type Facing,
  FLIPS,
  type Flip,
  frameOf,
} from "../src/shared/document/assembly.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import type { ModelPart } from "../src/shared/solid/model.ts";
import { packShape } from "../src/shared/solid/packed.ts";
import { referenceMesh } from "./model3d-mesh-reference.ts";

/** A wheel of teeth round a middle, its points as the plate has them from the corner of its box. */
function wheel(teeth: number, radius: number): Point[] {
  const points: Point[] = [];
  for (let at = 0; at < teeth * 4; at += 1) {
    const angle = (at / (teeth * 4)) * Math.PI * 2;
    const r = radius - (at % 4 < 2 ? 0 : 1.2);
    points.push([radius + Math.cos(angle) * r, radius + Math.sin(angle) * r]);
  }
  return points;
}

/** A circle as a hole, the other way round. */
function hole(cx: number, cy: number, r: number, count = 24): Point[] {
  return Array.from({ length: count }, (_, at) => {
    const angle = -(at / count) * Math.PI * 2;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)] as Point;
  });
}

/** A part of an outline and holes, where it lies, its back turned over a way. */
function part(
  outline: Point[],
  holes: Point[][],
  place: { facing: Facing; turn: number; at?: [number, number, number] },
  flip: Flip | null = null,
): ModelPart {
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  return {
    id: "wheel",
    key: "1",
    form: "wheel",
    name: "Wheel",
    width: Math.max(...xs),
    height: Math.max(...ys),
    outline,
    holes,
    frame: frameOf({
      at: place.at ?? [12.5, -7.25, 30],
      facing: place.facing,
      turn: place.turn,
    }),
    facing: place.facing,
    front: null,
    back: flip ? { layers: [{ kind: "svg", svg: "<svg/>" }], flip } : null,
    on: null,
  };
}

/** The numbers of a mesh, each array as a plain list. */
function numbersOf(mesh: Omit<PartMesh, "colours">) {
  return {
    positions: [...mesh.positions],
    normals: [...mesh.normals],
    uvs: [...mesh.uvs],
    indices: [...mesh.indices],
    groups: mesh.groups,
    min: [...mesh.min],
    max: [...mesh.max],
  };
}

/** The packed lines of a part, its size and how its back was turned over, as the view takes them. */
function inputOf(made: ModelPart) {
  return {
    shape: packShape(made.outline, made.holes),
    width: made.width,
    height: made.height,
    flip: made.back?.flip ?? ("sideways" as const),
  };
}

describe("the triangles of a part, made straight into arrays", () => {
  it("are the very numbers of the builder of points before, however the part lies", () => {
    const shapes: [Point[], Point[][]][] = [
      [wheel(30, 20), [hole(20, 20, 3), hole(10, 20, 1.5)]],
      // A point that repeats, the last as the first, and a hole too small to cut.
      [
        [
          [0, 0],
          [0, 0],
          [30, 0],
          [30, 10],
          [0, 10],
          [0, 0],
        ],
        [[[5, 5]]],
      ],
    ];
    for (const [outline, holes] of shapes) {
      for (const facing of FACINGS) {
        for (const turn of [0, 90, 33]) {
          for (const flip of [null, ...FLIPS]) {
            const made = part(outline, holes, { facing, turn }, flip);
            const { colours, ...mesh } = partMesh(made, 3);
            assert.equal(colours, null);
            assert.deepEqual(
              numbersOf(mesh),
              numbersOf(referenceMesh(made, 3)),
              `${facing} turned ${turn}, its back ${flip}`,
            );
          }
        }
      }
    }
  });

  it("are the same as before for random outlines with holes", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 3, max: 40 }),
        fc.double({ min: 5, max: 60, noNaN: true }),
        fc.constantFrom(...FACINGS),
        fc.double({ min: -180, max: 180, noNaN: true }),
        fc.tuple(
          fc.double({ min: -500, max: 500, noNaN: true }),
          fc.double({ min: -500, max: 500, noNaN: true }),
          fc.double({ min: -500, max: 500, noNaN: true }),
        ),
        fc.double({ min: 0.5, max: 12, noNaN: true }),
        (teeth, radius, facing, turn, at, thickness) => {
          const made = part(
            wheel(teeth, radius),
            [hole(radius, radius, radius / 4)],
            { facing, turn, at },
          );
          const { colours: _, ...mesh } = partMesh(made, thickness);
          assert.deepEqual(
            numbersOf(mesh),
            numbersOf(referenceMesh(made, thickness)),
          );
        },
      ),
      { numRuns: 60 },
    );
  });
});

describe("the triangles of a shape in its own frame, which a matrix puts where the part lies", () => {
  it("lie where the triangles of the part lie, once moved by its matrix, facing the same ways", () => {
    for (const facing of FACINGS) {
      for (const turn of [0, 90, 180, 33, -71]) {
        const made = part(
          wheel(24, 15),
          [hole(15, 15, 4)],
          { facing, turn },
          "upside-down",
        );
        const world = partMesh(made, 4);
        const local = shapeMesh(inputOf(made), 4, null);
        const matrix = new Matrix4().fromArray(placedMatrix(made.frame));
        // Never mirrored: a face that faces out from the part does so where it lies.
        assert.ok(Math.abs(matrix.determinant() - 1) < 1e-9);
        assert.equal(local.positions.length, world.positions.length);
        for (let at = 0; at < local.positions.length; at += 3) {
          const moved = new Vector3(
            local.positions[at],
            local.positions[at + 1],
            local.positions[at + 2],
          ).applyMatrix4(matrix);
          const there = new Vector3(
            world.positions[at],
            world.positions[at + 1],
            world.positions[at + 2],
          );
          assert.ok(moved.distanceTo(there) < 1e-4);
          const normal = new Vector3(
            local.normals[at],
            local.normals[at + 1],
            local.normals[at + 2],
          ).transformDirection(matrix);
          assert.ok(
            normal.distanceTo(
              new Vector3(
                world.normals[at],
                world.normals[at + 1],
                world.normals[at + 2],
              ),
            ) < 1e-5,
          );
        }
        assert.deepEqual([...local.uvs], [...world.uvs]);
        assert.deepEqual(local.groups, world.groups);
        assert.deepEqual([...local.indices], [...world.indices]);
        // Its box where it lies, from its outline, as that of the triangles there.
        const box = worldBounds(inputOf(made).shape, made.frame, 4);
        assert.deepEqual([...box.min], [...world.min]);
        assert.deepEqual([...box.max], [...world.max]);
      }
    }
  });

  it("lie in LOCAL with the laser side up, the plate's y along -y", () => {
    const made = part(wheel(12, 10), [], { facing: "up", turn: 0 });
    const local = shapeMesh(inputOf(made), 3, null);
    assert.deepEqual([...local.min], [0, -20, -3]);
    assert.deepEqual(
      [...local.max].map((value) => Math.round(value * 1e9) / 1e9),
      [20, 0, 0],
    );
    assert.deepEqual(LOCAL.normal, [0, 0, 1]);
  });

  it("take the colours of the wood and the edge for the batch, without places on a picture", () => {
    const made = part(
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
      [],
      { facing: "up", turn: 0 },
    );
    const colours = {
      wood: [0.9, 0.6, 0.3] as [number, number, number],
      edge: [0.2, 0.1, 0.05] as [number, number, number],
    };
    const mesh = shapeMesh(inputOf(made), 3, colours);
    const painted = mesh.colours as Float32Array;
    assert.equal(mesh.uvs.length, 0);
    assert.equal(painted.length, mesh.positions.length);
    const colourOf = (vertex: number) =>
      [...painted.slice(vertex * 3, vertex * 3 + 3)].map(
        (value) => Math.round(value * 100) / 100,
      );
    for (const group of mesh.groups) {
      for (let at = group.start; at < group.start + group.count; at += 1) {
        assert.deepEqual(
          colourOf(mesh.indices[at] as number),
          group.material === WALL ? [0.2, 0.1, 0.05] : [0.9, 0.6, 0.3],
        );
      }
    }
    assert.deepEqual(
      mesh.groups.map((group) => group.material),
      [FRONT, BACK, WALL],
    );
  });

  it("make nothing of a shape without points, and give it no box", () => {
    const empty = { points: new Float64Array(0), sizes: [] };
    const mesh = shapeMesh(
      { shape: empty, width: 1, height: 1, flip: "sideways" },
      3,
      null,
    );
    assert.equal(mesh.indices.length, 0);
    assert.equal(mesh.positions.length, 0);
    const box = worldBounds(empty, LOCAL, 3);
    assert.deepEqual(box.min, [Infinity, Infinity, Infinity]);
    assert.deepEqual(box.max, [-Infinity, -Infinity, -Infinity]);
  });
});

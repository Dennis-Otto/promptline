/**
 * A solid of shapes as a mesh, for what works on triangles, as taking a model apart into
 * layers of a sheet does: its field of distance on a grid, and the surface net where it
 * crosses 0. Edges of a shape come a bit blunt, by half a cell. Plain functions, for the
 * thread of the work.
 */
import { fieldSurface, RADIUS } from "./image3d.ts";
import type { Mesh } from "./mesh.ts";
import type { Box3, Field } from "./solid.ts";

/** How many points the grid has on each side: a figure of 200 mm in cells of 1.4 mm, whose corners lie much finer. */
const SIDE = 145;

/** How much larger than the solid the grid is, so that its outermost points lie outside. */
const ROOM = 1.04;

/** The surface of a field within a box that holds all of its body, in mm as it lies. */
export function fieldMesh(field: Field, box: Box3): Mesh {
  const [x, y, z] = [0, 1, 2].map(
    (axis) => ((box.min[axis] as number) + (box.max[axis] as number)) / 2,
  ) as [number, number, number];
  const half =
    (Math.max(
      ...[0, 1, 2].map(
        (axis) => (box.max[axis] as number) - (box.min[axis] as number),
      ),
    ) /
      2) *
    ROOM;
  const step = (2 * half) / (SIDE - 1);
  const level = new Float32Array(SIDE ** 3);
  let at = 0;
  for (let k = 0; k < SIDE; k += 1) {
    for (let j = 0; j < SIDE; j += 1) {
      for (let i = 0; i < SIDE; i += 1) {
        level[at] = -field(
          x - half + i * step,
          y - half + j * step,
          z - half + k * step,
        );
        at += 1;
      }
    }
  }
  const { positions, triangles } = fieldSurface({ side: SIDE, level });
  const middle = [x, y, z];
  return {
    positions: positions.map(
      (value, each) => (value / RADIUS) * half + (middle[each % 3] as number),
    ),
    triangles,
  };
}

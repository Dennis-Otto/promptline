/**
 * The solver of the constraints: planegcs, the solver of FreeCAD's sketches, as
 * WebAssembly, loaded once; each solve clears it and gives it the points and the
 * constraints anew. Its status 0 means that every constraint holds.
 */
import {
  Algorithm,
  type GcsWrapper,
  make_gcs_wrapper,
  type SketchPrimitive,
} from "@salusoft89/planegcs";
import type { Solver } from "./constraints.ts";
import type { Point } from "./path-data.ts";

/** The solver, with the WebAssembly of planegcs from its path where the page serves it. */
export async function makeSolver(wasmPath?: string): Promise<Solver> {
  const gcs: GcsWrapper = await make_gcs_wrapper(wasmPath);
  return (points, sides, fixed) => {
    gcs.clear_data();
    const primitives: SketchPrimitive[] = [
      ...points.map(
        ([x, y], index): SketchPrimitive => ({
          id: `p${index}`,
          type: "point",
          x,
          y,
          fixed: fixed.includes(index),
        }),
      ),
      // The sides that a relation names, as lines between their points.
      ...[
        ...new Map(
          sides.flatMap((side) =>
            side.with
              ? [
                  [side.from, side.to],
                  [side.with[0], side.with[1]],
                ]
              : [],
          ),
        ),
      ].map(
        ([from, to]): SketchPrimitive => ({
          id: `l${from}`,
          type: "line",
          p1_id: `p${from}`,
          p2_id: `p${to}`,
        }),
      ),
      ...sides.map((side, index): SketchPrimitive => {
        const id = `c${index}`;
        const ends = { id, p1_id: `p${side.from}`, p2_id: `p${side.to}` };
        if (side.with) {
          // From the other side to this one, as an angle turns.
          const lines = {
            id,
            l1_id: `l${side.with[0]}`,
            l2_id: `l${side.from}`,
          };
          return side.kind === "angle"
            ? {
                ...lines,
                type: "l2l_angle_ll",
                angle: ((side.angle as number) * Math.PI) / 180,
              }
            : {
                ...lines,
                type:
                  side.kind === "parallel"
                    ? "parallel"
                    : side.kind === "perpendicular"
                      ? "perpendicular_ll"
                      : "equal_length",
              };
        }
        return side.kind === "length"
          ? { ...ends, type: "p2p_distance", distance: side.length as number }
          : {
              ...ends,
              type:
                side.kind === "horizontal" ? "horizontal_pp" : "vertical_pp",
            };
      }),
    ];
    gcs.push_primitives_and_params(primitives);
    if (gcs.solve(Algorithm.DogLeg) !== 0) {
      return null;
    }
    gcs.apply_solution();
    // Every point went to the solver, which gives each back.
    return points.map((_, index): Point => {
      const solved = gcs.sketch_index.get_primitive(`p${index}`) as {
        x: number;
        y: number;
      };
      return [solved.x, solved.y];
    });
  };
}

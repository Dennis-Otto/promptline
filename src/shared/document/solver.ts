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
  /** The points, the lines that relations name, and the constraints, into the solver anew. */
  const load = (
    points: Parameters<Solver>[0],
    sides: Parameters<Solver>[1],
    fixed: Parameters<Solver>[2],
  ) => {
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
      // The sides that a relation names, and the axes of symmetric points, as lines
      // between their points, each by the point that starts it.
      ...[
        ...new Map(
          sides.flatMap((side) =>
            side.with
              ? side.kind === "symmetric"
                ? [[side.with[0], side.with[1]]]
                : [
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
        if (side.kind === "symmetric") {
          return {
            ...ends,
            type: "p2p_symmetric_ppl",
            l_id: `l${(side.with as readonly [number, number])[0]}`,
          };
        }
        if (side.kind === "coincident") {
          return { ...ends, type: "p2p_coincident" };
        }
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
        return side.kind === "length" || side.kind === "distance"
          ? { ...ends, type: "p2p_distance", distance: side.length as number }
          : {
              ...ends,
              type:
                side.kind === "horizontal" ? "horizontal_pp" : "vertical_pp",
            };
      }),
    ];
    gcs.push_primitives_and_params(primitives);
  };
  const solve: Solver = (points, sides, fixed) => {
    load(points, sides, fixed);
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
  // The degrees of freedom that the constraints leave, the points named fixed staying,
  // as the solver of FreeCAD counts them once it has solved; none where they contradict.
  const freedom: NonNullable<Solver["freedom"]> = (points, sides, fixed) => {
    load(points, sides, fixed);
    const status = gcs.solve(Algorithm.DogLeg);
    const system = gcs.gcs as unknown as {
      dof(): number;
      has_conflicting(): boolean;
    };
    return status === 0 || !system.has_conflicting() ? system.dof() : null;
  };
  return Object.assign(solve, { freedom });
}

let shared: Promise<Solver> | null = null;
/** The solver of the main process, loaded once, the first time that something asks for it. */
export function sharedSolver(): Promise<Solver> {
  shared ??= makeSolver();
  return shared;
}

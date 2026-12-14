/**
 * The fit of the assembled parts, from their outlines and where they lie, without
 * SolidCraft, as decision 0000 says: along each edge of each part, the slots that the
 * fingers of another part fill and the fingers that go into the slots of another. A slot
 * with nothing in it, a finger inside another part, a part below the floor or one that
 * touches nothing shows a part that lies wrong: turned, mirrored, the wrong way up or in
 * the wrong place, before the user sees it. Only a part whose outline runs mostly along
 * the sides of its box has slots: a wheel or a disc has none.
 *
 * Plain functions, so that the check and the tests take the same fit.
 */
import {
  type Frame,
  frameOf,
  type Vector,
  worldBox,
  worldPoint,
} from "../document/assembly.ts";
import { inZone } from "../document/bed.ts";
import type { Point } from "../document/path-data.ts";
import type { ChosenPart } from "./build.ts";

/** How far apart the points along an edge lie, in mm. */
export const FIT_STEP = 1;

/** How long the slots or fingers of a part that don't fit must be together to count, in mm. */
export const FIT_LENGTH = 3;

/**
 * How far a finger may reach into another part before it counts as inside it, in mm:
 * the kerf of a press fit widens the fingers of both parts, so that they overlap at the
 * sides of each finger by as much as the kerf, as a box of the sheet with its 0.1 mm; less than half a step of the edge.
 */
export const FIT_PRESS = 0.4;

/** The share of a part's slots that may stay empty, as the ends of a slot round off. */
export const FIT_SHARE = 0.1;

/**
 * The share of a part's outline that runs along the sides of its box, from which on
 * its edges have fingers and slots: a round part, as a wheel or a disc, has none, and
 * the corners of its box, empty with material behind them, are no slots.
 */
export const SQUARE_SHARE = 0.8;

/** The share of an outline that runs along the sides of its box, across or down the plate. */
export function squareShare(outline: readonly Point[]): number {
  let all = 0;
  let square = 0;
  outline.forEach((point, at) => {
    const next = outline[(at + 1) % outline.length] as Point;
    const across = Math.abs(next[0] - point[0]);
    const down = Math.abs(next[1] - point[1]);
    const length = Math.hypot(across, down);
    all += length;
    square += Math.min(across, down) <= length / 100 ? length : 0;
  });
  return square / all;
}

/** How a part fits among the others. */
export interface PartFit {
  readonly name: string;
  /** How long its slots are, along its edges, in mm. */
  readonly slots: number;
  /** How much of them stays empty, in mm. */
  readonly empty: number;
  /** How long its fingers and edges inside other parts are, in mm. */
  readonly inside: number;
  /** How far it reaches below the floor, z = 0, in mm; 0 for none. */
  readonly below: number;
  /** Whether it touches another part. */
  readonly touches: boolean;
}

/** Whether a point of the plate is material of a part: inside its outline and in none of its holes. */
function material(chosen: ChosenPart, point: Point): boolean {
  return inZone([chosen.part.outline, ...chosen.part.holeLines], point);
}

/** Where a point of the world lies on a placed part's plate, and how deep in it. */
function onPlate(
  chosen: ChosenPart,
  frame: Frame,
  point: Vector,
): { at: Point; depth: number } {
  const offset: Vector = [
    point[0] - frame.origin[0],
    point[1] - frame.origin[1],
    point[2] - frame.origin[2],
  ];
  const along = (direction: Vector) =>
    offset[0] * direction[0] +
    offset[1] * direction[1] +
    offset[2] * direction[2];
  return {
    at: [
      along(frame.x) + chosen.part.box.x,
      along(frame.down) + chosen.part.box.y,
    ],
    depth: -along(frame.normal),
  };
}

/** Whether a point of the world lies in the material of a placed part. */
export function within(
  chosen: ChosenPart,
  frame: Frame,
  thickness: number,
  point: Vector,
): boolean {
  const { at, depth } = onPlate(chosen, frame, point);
  return depth > 0.01 && depth < thickness - 0.01 && material(chosen, at);
}

/**
 * The points along the edges of a part's box, a step apart, each inset from its edge
 * by an amount, as the plate holds them.
 */
function edgePoints(chosen: ChosenPart, inset: number): Point[][] {
  const { x, y, width, height } = chosen.part.box;
  const along = (length: number) =>
    Array.from(
      { length: Math.max(1, Math.floor(length / FIT_STEP)) },
      (_, at) =>
        (at + 0.5) * (length / Math.max(1, Math.floor(length / FIT_STEP))),
    );
  return [
    along(width).map((step): Point => [x + step, y + inset]),
    along(width).map((step): Point => [x + step, y + height - inset]),
    along(height).map((step): Point => [x + inset, y + step]),
    along(height).map((step): Point => [x + width - inset, y + step]),
  ];
}

/**
 * Which gaps along an edge are slots: a run of gaps with a straight wall on each side,
 * a finger, or open toward a corner. A rounded corner leaves gaps too, which the
 * material comes back to slowly, not at a wall: four builds of a base with rounded
 * corners were wrongly said to leave 8 mm of its slots empty.
 */
export function slotsOf(
  gap: readonly boolean[],
  solid: readonly boolean[],
  nearEdge: (at: number) => boolean,
): boolean[] {
  const slot = gap.map(() => false);
  const last = gap.length - 1;
  let start = 0;
  while (start <= last) {
    if (!gap[start]) {
      start += 1;
      continue;
    }
    let end = start;
    while (end < last && gap[end + 1]) {
      end += 1;
    }
    // Each side of the run: a wall where a finger stands beside it, straight up to the
    // very edge; open where no material comes before the end of the edge, as at a
    // corner; else material that comes back slowly, as round a rounded corner.
    const side = (from: number, step: number): "wall" | "open" | "slow" => {
      if (from + step >= 0 && from + step <= last) {
        if (solid[from + step] === true && nearEdge(from + step)) {
          return "wall";
        }
      }
      for (let at = from + step; at >= 0 && at <= last; at += step) {
        if (solid[at]) {
          return "slow";
        }
      }
      return "open";
    };
    if (side(start, -1) !== "slow" && side(end, 1) !== "slow") {
      for (let at = start; at <= end; at += 1) {
        slot[at] = true;
      }
    }
    start = end + 1;
  }
  return slot;
}

/** How the placed parts fit: each with its slots, the empty ones, the fingers inside others. */
export function partFits(
  placed: readonly ChosenPart[],
  thickness: number,
): PartFit[] {
  const frames = placed.map((each) => frameOf(each.placement));
  const boxes = placed.map((each) =>
    worldBox(each.placement, each.part.box, thickness),
  );
  return placed.map((chosen, index) => {
    const frame = frames[index] as Frame;
    const box = boxes[index] as { min: Vector; max: Vector };
    const others = placed.flatMap((other, at) =>
      at === index ? [] : [{ other, frame: frames[at] as Frame }],
    );
    const filled = (point: Point) => {
      const world = worldPoint(
        frame,
        [point[0] - chosen.part.box.x, point[1] - chosen.part.box.y],
        thickness / 2,
      );
      return others.some((each) =>
        within(each.other, each.frame, thickness, world),
      );
    };
    let slots = 0;
    let empty = 0;
    let inside = 0;
    const jointed = squareShare(chosen.part.outline) >= SQUARE_SHARE;
    const deep = edgePoints(chosen, thickness * 1.5);
    const near = edgePoints(chosen, thickness * 0.15);
    edgePoints(chosen, thickness / 2).forEach((edge, side) => {
      const solid = edge.map((point) => material(chosen, point));
      // A gap: no material where the fingers of another part go in, but material
      // behind it, as a finger is as long as the material is thick.
      const gap = edge.map(
        (_, at) =>
          jointed &&
          !solid[at] &&
          material(chosen, (deep[side] as Point[])[at] as Point),
      );
      const slot = slotsOf(gap, solid, (at) =>
        material(chosen, (near[side] as Point[])[at] as Point),
      );
      edge.forEach((point, at) => {
        if (slot[at]) {
          slots += FIT_STEP;
          empty += filled(point) ? 0 : FIT_STEP;
        } else if (
          solid[at] &&
          filled(point) &&
          // Beside it along the edge too, past the overlap of a press fit.
          [-FIT_PRESS, FIT_PRESS].every((by) =>
            filled(
              side < 2 ? [point[0] + by, point[1]] : [point[0], point[1] + by],
            ),
          )
        ) {
          inside += FIT_STEP;
        }
      });
    });
    const touches = boxes.some(
      (other, at) =>
        at !== index &&
        [0, 1, 2].every(
          (axis) =>
            (other.min[axis] as number) <= (box.max[axis] as number) + 0.2 &&
            (box.min[axis] as number) <= (other.max[axis] as number) + 0.2,
        ),
    );
    return {
      name: chosen.name,
      slots,
      empty,
      inside,
      below: Math.max(0, -box.min[2]),
      touches,
    };
  });
}

/** Whether a part's fit shows that it lies wrong. */
export function fitsWrong(fit: PartFit): boolean {
  return (
    (fit.empty >= FIT_LENGTH && fit.empty > fit.slots * FIT_SHARE) ||
    fit.inside >= FIT_LENGTH ||
    fit.below > 0.2 ||
    !fit.touches
  );
}

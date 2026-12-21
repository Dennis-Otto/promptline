/**
 * The fit of the placed parts and the parts that move in holes as fit.ts and moves.ts
 * worked them out before they looked only at the parts near each part and kept the fit
 * of each part that didn't change: every part against all the others, each time. The
 * tests ask that fit.ts and moves.ts give the very same results.
 */
import {
  type Frame,
  frameOf,
  type Joint,
  type Vector,
  worldBox,
  worldPoint,
} from "../src/shared/document/assembly.ts";
import { zoneTest } from "../src/shared/document/bed.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import type { ChosenPart } from "../src/shared/solid/build.ts";
import type { BuildProblem } from "../src/shared/solid/check.ts";
import {
  boxesHolding,
  FIT_LENGTH,
  FIT_PRESS,
  FIT_STEP,
  outlinePoints,
  type PartFit,
  SQUARE_SHARE,
  slotsOf,
  squareShare,
  within,
} from "../src/shared/solid/fit.ts";
import {
  type FreeMove,
  glueGroups,
  holeShape,
} from "../src/shared/solid/moves.ts";
import type { SolidPart } from "../src/shared/solid/parts.ts";

/** The share of a slot that a part leaves free at least to slide in it. */
const SLOT_FREE = 0.25;

/** How far apart the points along a slot lie, in mm. */
const SLOT_STEP = 0.5;

/** How nearly the line of a joint runs along a hole's axis or a slot, as a cosine. */
const PARALLEL = 0.99;

function minus(a: Vector, b: Vector): Vector {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

const materials = new WeakMap<SolidPart, (point: Point) => boolean>();

/** Whether a point of the plate is material of a part: inside its outline and in none of its holes. */
function material(chosen: ChosenPart, point: Point): boolean {
  let test = materials.get(chosen.part);
  if (!test) {
    test = zoneTest([chosen.part.outline, ...chosen.part.holeLines]);
    materials.set(chosen.part, test);
  }
  return test(point);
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
 * How the placed parts fit: each with its slots, the empty ones, the fingers inside
 * others; with `only`, the part at that place alone, among the others, as the search
 * of assemble_parts asks of each way that it tries.
 */
export function partFitsBefore(
  placed: readonly ChosenPart[],
  thickness: number,
  only?: number,
): PartFit[] {
  const frames = placed.map((each) => frameOf(each.placement));
  const boxes = placed.map((each) =>
    worldBox(each.placement, each.part.box, thickness),
  );
  const holding = boxesHolding(boxes);
  const indices = only === undefined ? placed.map((_, index) => index) : [only];
  return indices.map((index) => {
    const chosen = placed[index] as ChosenPart;
    const frame = frames[index] as Frame;
    const box = boxes[index] as { min: Vector; max: Vector };
    // Whether another part's material holds a point: of those whose box holds it.
    const filled = (point: Point) => {
      const world = worldPoint(
        frame,
        [point[0] - chosen.part.box.x, point[1] - chosen.part.box.y],
        thickness / 2,
      );
      return holding(world).some(
        (at) =>
          at !== index &&
          within(
            placed[at] as ChosenPart,
            frames[at] as Frame,
            thickness,
            world,
          ),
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
    // Along the outline away from the edges of its box, as fit.ts takes it.
    for (const { at, along } of outlinePoints(
      chosen,
      thickness / 2,
      thickness,
    )) {
      if (
        filled(at) &&
        [-FIT_PRESS, FIT_PRESS].every((by) =>
          filled([at[0] + along[0] * by, at[1] + along[1] * by]),
        )
      ) {
        inside += FIT_STEP;
      }
    }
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

/** Whether a part's outline is round, as a wheel, a disc or a hub. */
function roundPart(chosen: ChosenPart): boolean {
  return holeShape(chosen.part.outline)?.kind === "round";
}

/** Each part that sits in a round hole or a slot of another without glue between them. */
export function freeMovesBefore(
  placed: readonly ChosenPart[],
  thickness: number,
): FreeMove[] {
  const frames = placed.map((each) => frameOf(each.placement));
  const group = glueGroups(placed);
  return placed.flatMap((base, index) => {
    const frame = frames[index] as Frame;
    const world = (point: Point): Vector =>
      worldPoint(
        frame,
        [point[0] - base.part.box.x, point[1] - base.part.box.y],
        thickness / 2,
      );
    return base.part.holeLines.flatMap((line): FreeMove[] => {
      const shape = holeShape(line);
      if (!shape) {
        return [];
      }
      const samples: Point[] =
        shape.kind === "round"
          ? [
              shape.centre,
              ...Array.from(
                { length: 8 },
                (_, at): Point => [
                  shape.centre[0] +
                    0.75 * shape.radius * Math.cos((at * Math.PI) / 4),
                  shape.centre[1] +
                    0.75 * shape.radius * Math.sin((at * Math.PI) / 4),
                ],
              ),
            ]
          : Array.from(
              { length: Math.floor(shape.length / SLOT_STEP) + 1 },
              (_, at): Point => {
                const step = at * SLOT_STEP - shape.length / 2;
                return [
                  shape.centre[0] + shape.along[0] * step,
                  shape.centre[1] + shape.along[1] * step,
                ];
              },
            );
      // The parts in the hole, by their groups: where along it each lies, and whether
      // one of them is round.
      const found = new Map<
        string,
        { part: ChosenPart; hits: number[]; round: boolean }
      >();
      samples.forEach((sample, at) => {
        const point = world(sample);
        placed.forEach((other, place) => {
          const key = group(other.part.id);
          if (
            key === group(base.part.id) ||
            !within(other, frames[place] as Frame, thickness, point)
          ) {
            return;
          }
          const entry = found.get(key) ?? {
            part: other,
            hits: [],
            round: false,
          };
          if (!entry.round && roundPart(other)) {
            entry.part = other;
            entry.round = true;
          }
          entry.hits.push(at);
          found.set(key, entry);
        });
      });
      return [...found.values()].flatMap(
        ({ part, hits, round }): FreeMove[] => {
          if (shape.kind === "round") {
            return [
              {
                motion: "turn" as const,
                part,
                base,
                at: world(shape.centre),
                along: frame.normal,
                reach: round ? 360 : 0,
                slack: shape.radius,
              },
            ];
          }
          const span = (Math.max(...hits) - Math.min(...hits) + 1) * SLOT_STEP;
          const room = shape.length - span;
          const origin = world([0, 0]);
          const ahead = world(shape.along);
          return room >= Math.max(FIT_LENGTH, SLOT_FREE * shape.length)
            ? [
                {
                  motion: "slide" as const,
                  part,
                  base,
                  at: world(shape.centre),
                  along: minus(ahead, origin),
                  reach: Math.round(room * 10) / 10,
                  slack: shape.width / 2,
                },
              ]
            : [];
        },
      );
    });
  });
}

/** The joint that moves a free part in its hole, by its name: of its kind, along the hole. */
function jointOf(
  move: FreeMove,
  joints: Readonly<Record<string, Joint>>,
  group: (id: string) => string,
): readonly [string, Joint] | undefined {
  const mine = group(move.part.part.id);
  const theirs = group(move.base.part.id);
  return Object.entries(joints).find(([, joint]) => {
    const moving = group(joint.part);
    const base = joint.base === null ? null : group(joint.base);
    const line = minus(joint.to, joint.from);
    const size = Math.hypot(...line);
    const unit: Vector = [line[0] / size, line[1] / size, line[2] / size];
    const off = minus(move.at, joint.from);
    const across = Math.sqrt(Math.max(0, dot(off, off) - dot(off, unit) ** 2));
    return (
      joint.kind === (move.motion === "turn" ? "hinge" : "slide") &&
      ((moving === mine && (base === null || base === theirs)) ||
        (moving === theirs && (base === null || base === mine))) &&
      Math.abs(dot(unit, move.along)) >= PARALLEL &&
      (move.motion === "slide" || across <= move.slack + 0.5)
    );
  });
}

/**
 * The problems of the parts that move: each without a joint that moves it, and each whose
 * joint moves it only part of the way.
 */
export function moveProblemsBefore(
  placed: readonly ChosenPart[],
  thickness: number,
  joints: Readonly<Record<string, Joint>>,
): BuildProblem[] {
  const group = glueGroups(placed);
  const problems = freeMovesBefore(placed, thickness).flatMap(
    (move): BuildProblem[] => {
      const names = { part: move.part.name, base: move.base.name };
      const joint = jointOf(move, joints, group);
      if (!joint) {
        return [
          move.motion === "turn"
            ? { kind: "turns-free", ...names }
            : { kind: "slides-free", ...names, length: move.reach },
        ];
      }
      const [name, { min, max }] = joint;
      const range = max - min;
      const unit = move.motion === "turn" ? "°" : " mm";
      return range < move.reach - (move.motion === "turn" ? 1 : 0.5)
        ? [
            {
              kind: "joint-short",
              joint: name,
              ...names,
              range: `${Math.round(range * 10) / 10}${unit}`,
              length: `${move.reach}${unit}`,
            },
          ]
        : [];
    },
  );
  const seen = new Set<string>();
  return problems.filter((problem) => {
    const key = JSON.stringify(problem);
    const fresh = !seen.has(key);
    seen.add(key);
    return fresh;
  });
}

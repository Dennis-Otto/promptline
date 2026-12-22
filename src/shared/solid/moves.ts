/**
 * The parts that move, from their outlines and where they lie, without SolidCraft, as
 * decision 0384 says: a part that sits in a round hole of another turns in it, and one
 * that sits in a slot with room to spare slides along it, unless glue holds the two
 * together. Each takes a joint that moves it all the way: a round part, as a wheel or a
 * hub, all round, and a part in a slot as far as the slot goes. The agent gave a box with
 * a combination lock a hinge for its lid alone, and its wheels, its lock discs and the
 * slide that frees the hook didn't move.
 *
 * Plain functions, so that the check and the tools take the same moves.
 */
import {
  type Frame,
  frameOf,
  type Joint,
  thickOf,
  type Vector,
  worldBox,
  worldPoint,
} from "../document/assembly.ts";
import type { Point } from "../document/path-data.ts";
import { contentKey } from "../kept.ts";
import type { ChosenPart } from "./build.ts";
import type { BuildProblem } from "./check.ts";
import { boxesHolding, FIT_LENGTH, within } from "./fit.ts";

/** How far the area of a round outline may differ from that of the circle in its box. */
const ROUND = 0.06;

/** How much longer than wide a slot is at least. */
const SLOT_RATIO = 1.5;

/** The share of a slot that a part leaves free at least to slide in it. */
const SLOT_FREE = 0.25;

/** How far apart the points along a slot lie, in mm. */
const SLOT_STEP = 0.5;

/** How nearly the line of a joint runs along a hole's axis or a slot, as a cosine. */
const PARALLEL = 0.99;

/** The shape of a hole on the plate: round, or a slot, or neither, as a mortise for a finger. */
export type HoleShape =
  | { readonly kind: "round"; readonly centre: Point; readonly radius: number }
  | {
      readonly kind: "slot";
      readonly centre: Point;
      /** The way along it, a unit vector on the plate. */
      readonly along: Point;
      readonly length: number;
      readonly width: number;
    };

/** The area inside a closed outline. */
function area(points: readonly Point[]): number {
  let twice = 0;
  points.forEach((point, at) => {
    const next = points[(at + 1) % points.length] as Point;
    twice += point[0] * next[1] - next[0] * point[1];
  });
  return Math.abs(twice) / 2;
}

/**
 * The shape of each outline, kept by the outline, which a part keeps while its drawing
 * doesn't change: the search of the parts that move asks it of the same wheel at every
 * point of every hole, and going over 2,000 points each time held the app for seconds.
 */
const shapes = new WeakMap<readonly Point[], HoleShape | null>();

/**
 * Whether an outline is round or a slot, or null for neither: round where its box is
 * nearly square and its area that of the circle in it; a slot where it runs at least half
 * as long again as it is wide, mostly filled, along the way that its points spread most.
 */
export function holeShape(points: readonly Point[]): HoleShape | null {
  let shape = shapes.get(points);
  if (shape === undefined) {
    shape = readShape(points);
    shapes.set(points, shape);
  }
  return shape;
}

/** The shape of an outline, worked out from its points. */
function readShape(points: readonly Point[]): HoleShape | null {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const [width, height] = [right - left, bottom - top];
  const surface = area(points);
  if (
    Math.abs(width - height) <= 0.1 * Math.max(width, height) &&
    Math.abs(surface / ((Math.PI * width * height) / 4) - 1) <= ROUND
  ) {
    return {
      kind: "round",
      centre: [(left + right) / 2, (top + bottom) / 2],
      radius: (width + height) / 4,
    };
  }
  const mean = (values: readonly number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  const [mx, my] = [mean(xs), mean(ys)];
  const spread = (a: (point: Point) => number, b: (point: Point) => number) =>
    mean(points.map((point) => a(point) * b(point)));
  const dx = (point: Point) => point[0] - mx;
  const dy = (point: Point) => point[1] - my;
  const angle =
    Math.atan2(2 * spread(dx, dy), spread(dx, dx) - spread(dy, dy)) / 2;
  const along: Point = [Math.cos(angle), Math.sin(angle)];
  const across: Point = [-along[1], along[0]];
  const extent = (direction: Point) => {
    const values = points.map(
      (point) => point[0] * direction[0] + point[1] * direction[1],
    );
    return [Math.min(...values), Math.max(...values)] as const;
  };
  const [start, end] = extent(along);
  const [near, far] = extent(across);
  const [length, wide] = [end - start, far - near];
  if (
    length < SLOT_RATIO * wide ||
    wide < 1 ||
    surface < 0.75 * length * wide
  ) {
    return null;
  }
  const [middle, side] = [(start + end) / 2, (near + far) / 2];
  return {
    kind: "slot",
    centre: [
      along[0] * middle + across[0] * side,
      along[1] * middle + across[1] * side,
    ],
    along,
    length,
    width: wide,
  };
}

/** A part that moves in a hole of another: how, about or along which line, and how far. */
export interface FreeMove {
  readonly motion: "turn" | "slide";
  /** The part in the hole, and the part with the hole. */
  readonly part: ChosenPart;
  readonly base: ChosenPart;
  /** The middle of the hole, half through the part with it, in the world. */
  readonly at: Vector;
  /** The axis of a round hole, or the way along a slot, a unit vector in the world. */
  readonly along: Vector;
  /**
   * How far it moves all the way: for a turn 360 degrees where the part is round, as a
   * wheel, else 0, as something else may stop it; for a slide the room in the slot, in mm.
   */
  readonly reach: number;
  /** How far the line of a hinge may pass the middle of the hole, in mm. */
  readonly slack: number;
}

/** Each placed part's group of parts glued together, by the id of one of them. */
export function glueGroups(
  placed: readonly ChosenPart[],
): (id: string) => string {
  const parent = new Map<string, string>();
  const root = (id: string): string => {
    const up = parent.get(id) ?? id;
    return up === id ? id : root(up);
  };
  for (const each of placed) {
    if (each.placement.on !== undefined) {
      parent.set(root(each.part.id), root(each.placement.on));
    }
  }
  return root;
}

/** Whether a part's outline is round, as a wheel, a disc or a hub. */
function roundPart(chosen: ChosenPart): boolean {
  return holeShape(chosen.part.outline)?.kind === "round";
}

/** Each part that sits in a round hole or a slot of another without glue between them. */
export function freeMoves(
  placed: readonly ChosenPart[],
  thickness: number,
): FreeMove[] {
  const frames = placed.map((each) => frameOf(each.placement));
  const group = glueGroups(placed);
  // A point in the material of a part lies in its box: only the few parts whose boxes
  // hold a point of a hole may lie in it, not every part of a large assembly.
  const holding = boxesHolding(
    placed.map((each) => worldBox(each.placement, each.part.box, thickness)),
  );
  return placed.flatMap((base, index) => {
    const frame = frames[index] as Frame;
    const world = (point: Point): Vector =>
      worldPoint(
        frame,
        [point[0] - base.part.box.x, point[1] - base.part.box.y],
        thickOf(base.placement, thickness) / 2,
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
        for (const place of holding(point)) {
          const other = placed[place] as ChosenPart;
          const key = group(other.part.id);
          if (
            key === group(base.part.id) ||
            !within(other, frames[place] as Frame, thickness, point)
          ) {
            continue;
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
        }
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

/** The difference of two points, or the way from one to the other. */
function minus(a: Vector, b: Vector): Vector {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** Whether the line of a joint runs along a way of the world, within a few degrees. */
function runsAlong(joint: Joint, way: Vector): boolean {
  return Math.abs(dot(wayOf(joint), way)) >= PARALLEL;
}

/** The way of the line of a joint, a unit vector. */
function wayOf(joint: Joint): Vector {
  const line = minus(joint.to, joint.from);
  const size = Math.hypot(...line);
  return [line[0] / size, line[1] / size, line[2] / size];
}

/**
 * Whether the line of a joint is that of a hole: along its axis, a unit vector of the
 * world, and past its middle by no more than a slack, in mm.
 */
export function throughHole(
  joint: Joint,
  middle: Vector,
  axis: Vector,
  slack: number,
): boolean {
  const off = minus(middle, joint.from);
  const across = Math.sqrt(
    Math.max(0, dot(off, off) - dot(off, wayOf(joint)) ** 2),
  );
  return runsAlong(joint, axis) && across <= slack + 0.5;
}

/** The groups of placed parts that no joint moves, which stand still to each other. */
export function stillGroups(
  placed: readonly ChosenPart[],
  joints: readonly Joint[],
  group: (id: string) => string,
): ReadonlySet<string> {
  const still = new Set(placed.map((each) => group(each.part.id)));
  for (const joint of joints) {
    still.delete(group(joint.part));
  }
  return still;
}

/**
 * Whether a joint moves one group of parts to another: on a part of the other, on the
 * world, or on a part that stands still to the other, as an axle through two walls turns
 * in both by its one hinge on either.
 */
export function movesTo(
  joint: Joint,
  one: string,
  other: string,
  group: (id: string) => string,
  still: ReadonlySet<string>,
): boolean {
  if (group(joint.part) !== one) {
    return false;
  }
  if (joint.base === null) {
    return true;
  }
  const base = group(joint.base);
  return base === other || (still.has(base) && still.has(other));
}

/** The joint that moves a free part in its hole, by its name: of its kind, along the hole. */
function jointOf(
  move: FreeMove,
  joints: Readonly<Record<string, Joint>>,
  group: (id: string) => string,
  still: ReadonlySet<string>,
): readonly [string, Joint] | undefined {
  const mine = group(move.part.part.id);
  const theirs = group(move.base.part.id);
  return Object.entries(joints).find(
    ([, joint]) =>
      joint.kind === (move.motion === "turn" ? "hinge" : "slide") &&
      (movesTo(joint, mine, theirs, group, still) ||
        movesTo(joint, theirs, mine, group, still)) &&
      (move.motion === "turn"
        ? throughHole(joint, move.at, move.along, move.slack)
        : runsAlong(joint, move.along)),
  );
}

/** What the problems of the parts that move were last worked out from, and the problems. */
let last: {
  readonly placed: readonly ChosenPart[];
  readonly key: string;
  readonly problems: readonly BuildProblem[];
} | null = null;

/** Whether two lists have the very same parts, where they lie and by the same names. */
function sameParts(
  one: readonly ChosenPart[],
  other: readonly ChosenPart[],
): boolean {
  return (
    one.length === other.length &&
    one.every((each, at) => {
      const { part, placement, name } = other[at] as ChosenPart;
      return (
        each.part === part && each.placement === placement && each.name === name
      );
    })
  );
}

/**
 * The problems of the parts that move: each without a joint that moves it, and each whose
 * joint moves it only part of the way. Kept for the design asked last, as a guide asks
 * them several times over: once for each reason that it may wait for.
 */
export function moveProblems(
  placed: readonly ChosenPart[],
  thickness: number,
  joints: Readonly<Record<string, Joint>>,
): BuildProblem[] {
  const key = contentKey([thickness, joints]);
  if (!last || last.key !== key || !sameParts(last.placed, placed)) {
    last = { placed, key, problems: findProblems(placed, thickness, joints) };
  }
  return [...last.problems];
}

/** The problems of the parts that move, worked out from where they lie. */
function findProblems(
  placed: readonly ChosenPart[],
  thickness: number,
  joints: Readonly<Record<string, Joint>>,
): BuildProblem[] {
  const group = glueGroups(placed);
  const still = stillGroups(placed, Object.values(joints), group);
  const problems = freeMoves(placed, thickness).flatMap(
    (move): BuildProblem[] => {
      const names = { part: move.part.name, base: move.base.name };
      const joint = jointOf(move, joints, group, still);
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

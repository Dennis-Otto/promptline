/**
 * The joints of an assembly in SolidCraft, as decision 0384 says: the parts that stay
 * are grounded, and each joint holds its part where it is placed, as built, so that it
 * turns or slides from there; then the check of the mechanism, from how far each joint
 * moves before its part runs into another.
 *
 * Plain functions, so that the build and the tests take the same steps.
 */
import type { Joint, Vector } from "../document/assembly.ts";
import type { ChosenPart, SolidStep } from "./build.ts";

/** How much less a joint may move than it should, in degrees or mm, before the check says so. */
export const JOINT_TOLERANCE = 0.5;

/** The name of the placement of a part in SolidCraft, which a joint names. */
export function occurrenceOf(name: string): string {
  return `${name}:1`;
}

/** A joint as the build makes it: its name, the joint, the names of its parts. */
export interface BuiltJoint {
  readonly name: string;
  readonly joint: Joint;
  /** The name of the part that moves, as the build names it. */
  readonly part: string;
  /** The name of the part that it moves on; that of a part that stays, for the world. */
  readonly base: string;
  /** The names of the parts glued on its part, or on those in turn, which move with it. */
  readonly glued: readonly string[];
}

/** A part glued on another, as the build makes it: the names of both, and of the joint that holds it. */
export interface BuiltGlue {
  readonly name: string;
  readonly part: string;
  readonly base: string;
}

/** The name of the joint that holds a part glued on another. */
export function glueName(part: string): string {
  return `Glued ${part}`;
}

/**
 * The parts glued on others that the build makes, by the names of both, and those that
 * it leaves out, as the part that they are glued on isn't built.
 */
export function buildGlues(chosen: readonly ChosenPart[]): {
  readonly built: BuiltGlue[];
  readonly left: LeftJoint[];
} {
  const names = new Map(chosen.map((each) => [each.part.id, each.name]));
  const built: BuiltGlue[] = [];
  const left: LeftJoint[] = [];
  for (const each of chosen) {
    const on = each.placement.on;
    if (on === undefined) {
      continue;
    }
    const base = names.get(on);
    const name = glueName(each.name);
    if (base === undefined || on === each.part.id) {
      left.push({ name });
    } else {
      built.push({ name, part: each.name, base });
    }
  }
  return { built, left };
}

/** The names of the parts glued on a part, or on those in turn, whatever rings they make. */
function gluedOn(part: string, glues: readonly BuiltGlue[]): string[] {
  const found = new Set<string>([part]);
  for (let grown = true; grown; ) {
    grown = false;
    for (const glue of glues) {
      if (found.has(glue.base) && !found.has(glue.part)) {
        found.add(glue.part);
        grown = true;
      }
    }
  }
  found.delete(part);
  return [...found];
}

/** A joint that the build leaves out, by its name, as its parts aren't built. */
export interface LeftJoint {
  readonly name: string;
}

/**
 * The joints that the build makes, each with the names of its parts, and those that it
 * leaves out, as their parts aren't placed. A joint on the world moves on a part that
 * stays, which holds as the world does.
 */
export function buildJoints(
  joints: Readonly<Record<string, Joint>>,
  chosen: readonly ChosenPart[],
  glues: readonly BuiltGlue[] = [],
): { readonly built: BuiltJoint[]; readonly left: LeftJoint[] } {
  const names = new Map(chosen.map((each) => [each.part.id, each.name]));
  const moving = new Set(
    Object.values(joints)
      .map((joint) => joint.part)
      .filter((id) => names.has(id)),
  );
  const glued = new Set(glues.map((glue) => glue.part));
  const staying = chosen.find(
    (each) => !moving.has(each.part.id) && !glued.has(each.name),
  );
  const built: BuiltJoint[] = [];
  const left: LeftJoint[] = [];
  for (const [name, joint] of Object.entries(joints)) {
    const part = names.get(joint.part);
    const base = joint.base === null ? staying?.name : names.get(joint.base);
    if (part === undefined || base === undefined) {
      left.push({ name });
    } else {
      built.push({ name, joint, part, base, glued: gluedOn(part, glues) });
    }
  }
  return { built, left };
}

/** The direction from one point to another, of length 1. */
function direction(from: Vector, to: Vector): Vector {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  return [
    (to[0] - from[0]) / length,
    (to[1] - from[1]) / length,
    (to[2] - from[2]) / length,
  ];
}

/**
 * The steps that ground the parts that stay and free those that move or are glued on
 * another, the first part of a design being grounded as SolidCraft makes it.
 */
export function groundSteps(
  chosen: readonly ChosenPart[],
  joints: readonly BuiltJoint[],
  glues: readonly BuiltGlue[] = [],
): SolidStep[] {
  const moving = new Set([
    ...joints.map((each) => each.part),
    ...glues.map((each) => each.part),
  ]);
  return chosen.map((each) => ({
    command: "occurrence.ground",
    params: {
      occurrence: occurrenceOf(each.name),
      grounded: !moving.has(each.name),
    },
  }));
}

/** The step that makes a joint, its part held where it is placed. */
export function jointStep(joint: BuiltJoint): SolidStep {
  const { kind, from, to, min, max } = joint.joint;
  return {
    command: "joint.as_built",
    params: {
      type: kind === "hinge" ? "revolute" : "slider",
      a: occurrenceOf(joint.base),
      b: occurrenceOf(joint.part),
      at: {
        occurrence: occurrenceOf(joint.base),
        point: from,
        z: direction(from, to),
      },
      name: joint.name,
      limits: [[min, max]],
      quiet: true,
    },
  };
}

/** The step that holds a part glued on another as it is placed, so that it moves with it. */
export function glueStep(glue: BuiltGlue): SolidStep {
  return {
    command: "joint.as_built",
    params: {
      type: "rigid",
      a: occurrenceOf(glue.base),
      b: occurrenceOf(glue.part),
      name: glue.name,
      quiet: true,
    },
  };
}

/** How finely a sweep steps: degrees for a hinge, mm for a slide. */
export const SWEEP_STEP = { hinge: 0.5, slide: 1 } as const;
/** How long SolidCraft may sweep a joint one way, in seconds. */
export const SWEEP_BUDGET = 20;

/**
 * The sweeps that find how far a joint moves each way before its part runs into another:
 * from where it was built toward each limit that isn't 0, its part and the parts glued
 * on it against the other parts only, the others not against each other.
 */
export function sweepSteps(
  built: BuiltJoint,
  others: readonly string[],
): { readonly side: "min" | "max"; readonly step: SolidStep }[] {
  const group = new Set([built.part, ...built.glued]);
  return (["min", "max"] as const)
    .filter((side) => built.joint[side] !== 0)
    .map((side) => ({
      side,
      step: {
        command: "joint.sweep",
        params: {
          joint: built.name,
          from: 0,
          to: built.joint[side],
          occurrences: [...group].map(occurrenceOf),
          against: others
            .filter((other) => !group.has(other))
            .map(occurrenceOf),
          step: SWEEP_STEP[built.joint.kind],
          refine: 0.05,
          budget_s: SWEEP_BUDGET,
        },
      },
    }));
}

/** Where a sweep stopped, as SolidCraft says it: null where it reached its end. */
export interface Swept {
  readonly stopped_at?: number | null;
  readonly stopped_by?: unknown;
}

/** Where a joint stops, as the check says it: how far it got, and what it ran into; null where it ran out of time. */
export interface JointStop {
  readonly side: "min" | "max";
  readonly reached: number;
  readonly by: string | null;
}

/** The part of a placement, as SolidCraft names it: its name without the number of the placement. */
function partOf(occurrence: unknown): string | null {
  return typeof occurrence === "string"
    ? occurrence.replace(/:\d+$/, "")
    : null;
}

/**
 * Where a joint stops before it reaches a limit: where its part runs into another part
 * sooner, by more than the tolerance, or where SolidCraft ran out of time before; null
 * where it moves as far as it should.
 */
export function jointStop(
  built: BuiltJoint,
  side: "min" | "max",
  swept: Swept,
): JointStop | null {
  const at = swept.stopped_at;
  if (
    typeof at !== "number" ||
    Math.abs(built.joint[side] - at) <= JOINT_TOLERANCE
  ) {
    return null;
  }
  const touch = swept.stopped_by as { a?: unknown; b?: unknown } | null;
  const [a, b] =
    typeof touch === "object" && touch !== null
      ? [partOf(touch.a), partOf(touch.b)]
      : [null, null];
  const moving = a === built.part || built.glued.includes(a as string);
  return {
    side,
    reached: Math.round(at * 10) / 10,
    by: moving ? b : a,
  };
}

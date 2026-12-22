/**
 * How the parts of a design go together in 3D: where each part that the laser cuts
 * out lies in the world, as the chat and the user agree on it, so that SolidCraft
 * builds the design assembled, as decision 0384 says. The world is in mm, x to the
 * right, y to the back and z up.
 *
 * A part lies by the face that the laser worked on, its laser side: which way that
 * side faces, how far it turns about that direction, and where the top left corner of
 * its box, as the plate shows it, lies on that side. A part that lies at an angle, as a
 * windscreen leaning on its pillars, turns besides about an axis through that corner,
 * its tilt. Its material lies behind that side, as thick as the material, or as the
 * sheet of its own that it is cut from. Plain functions, so that the window, the chat
 * and the tests place the parts alike.
 */
import type { Point } from "./path-data.ts";
import type { Bounds } from "./region.ts";

/** A point or a direction in the world, in mm: x to the right, y to the back, z up. */
export type Vector = readonly [number, number, number];

/** Which way the laser side of a part faces. */
export const FACINGS = [
  "up",
  "down",
  "front",
  "back",
  "left",
  "right",
] as const;
export type Facing = (typeof FACINGS)[number];

/** How a part was turned over to engrave its back: about its up and down, or about its left and right. */
export const FLIPS = ["sideways", "upside-down"] as const;
export type Flip = (typeof FLIPS)[number];

/**
 * Where the engravings of the back of a part are drawn: on another plate, the part
 * turned over on it, as for a lid engraved on both faces.
 */
export interface BackSide {
  /** The plate, counted from 0. */
  readonly plate: number;
  /** Where the top left corner of the part's box lies on that plate, turned over, in mm from the plate's corner. */
  readonly at: Point;
  /** How the part was turned over. */
  readonly flip: Flip;
}

/**
 * How a part that lies at an angle turns, after its facing and its turn, about an axis
 * through the corner of its box, which stays where it is: as a hinge turns, set once, so
 * that a windscreen leans back on its pillars or a roof slopes.
 */
export interface Tilt {
  /** The direction of the axis, which needn't be of length 1, though not of length 0. */
  readonly axis: Vector;
  /** How far it turns, in degrees, anticlockwise as one looks from the tip of the axis back along it. */
  readonly degrees: number;
}

/** Where a part lies in the world. */
export interface Placement {
  /** Where the top left corner of its box, as the plate shows it, lies on its laser side. */
  readonly at: Vector;
  /** Which way its laser side faces. */
  readonly facing: Facing;
  /** How far it turns about that direction, in degrees, anticlockwise as one looks at its laser side. */
  readonly turn: number;
  /** How it turns besides about an axis through its corner, to lie at an angle; none for a part that faces one of the six ways. */
  readonly tilt?: Tilt;
  /** Where the engravings of its back are drawn; none for a part engraved on one face. */
  readonly back?: BackSide;
  /**
   * The part that it is glued or fixed on, by its id, so that it moves with that part,
   * as a hook glued on a lid turns with the lid; none for a part that stays or moves by
   * a joint of its own.
   */
  readonly on?: string;
  /**
   * How thick it is, in mm, where it is cut from another sheet than the rest, as a base
   * of 5 mm under walls of 3 mm; none for a part as thick as the material.
   */
  readonly thickness?: number;
}

/** How thick a part is, in mm: as it says itself, else as the material. */
export function thickOf(
  part: { readonly thickness?: number },
  material: number,
): number {
  return part.thickness ?? material;
}

/** How the parts of a design go together. */
export interface Assembly {
  /** Where each part lies, by its id; a part without a place stays out of the assembly. */
  readonly parts: Readonly<Record<string, Placement>>;
  /** The thickness of the material in mm, where the material of the drawing doesn't say it: that of each part without one of its own. */
  readonly thickness?: number;
  /** How parts move, as hinges and slides, by their names. */
  readonly joints?: Readonly<Record<string, Joint>>;
  /**
   * The parts that stay out of the assembly on purpose, such as spares or a jig, each by
   * its id with why, so that the check of a build doesn't miss them; the parts of a test
   * stay out by the names of their plates without this.
   */
  readonly left?: Readonly<Record<string, string>>;
}

/**
 * The placed parts that some objects outline, by the ids of the parts, in the order of the
 * assembly: a part has the id of its object, with the place of its outline after a colon
 * where the object gives several.
 */
export function placedOf(
  assembly: Assembly | undefined,
  objects: ReadonlySet<string>,
): string[] {
  return Object.keys(assembly?.parts ?? {}).filter(
    (id) => objects.has(id) || objects.has(id.replace(/:\d+$/, "")),
  );
}

/** The assembly with some of its parts so thick, in mm; undefined for as thick as the material. */
export function withThickness(
  assembly: Assembly,
  ids: readonly string[],
  thickness: number | undefined,
): Assembly {
  const parts = { ...assembly.parts };
  for (const id of ids) {
    const { thickness: _, ...placement } = parts[id] as Placement;
    parts[id] =
      thickness === undefined ? placement : { ...placement, thickness };
  }
  return { ...assembly, parts };
}

/** The most parts that an assembly places. */
export const MAX_ASSEMBLY_PARTS = 2000;

/** How far from the origin a part may lie, in mm. */
export const MAX_REACH = 100_000;

/** The thickest material that an assembly takes, in mm. */
export const MAX_ASSEMBLY_THICKNESS = 500;

/** The longest id of a part. */
export const MAX_PART_ID = 200;

/** The longest reason why a part stays out of the assembly. */
export const MAX_LEFT_REASON = 200;

/**
 * The directions of a part that faces a way: that of its x to the right on the plate,
 * that of its y down on the plate, and the normal of its laser side. Each normal is x
 * crossed with the opposite of y, so that the laser side reads as on the plate.
 */
const BASES: Readonly<Record<Facing, readonly [Vector, Vector, Vector]>> = {
  up: [
    [1, 0, 0],
    [0, -1, 0],
    [0, 0, 1],
  ],
  down: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, -1],
  ],
  front: [
    [1, 0, 0],
    [0, 0, -1],
    [0, -1, 0],
  ],
  back: [
    [-1, 0, 0],
    [0, 0, -1],
    [0, 1, 0],
  ],
  right: [
    [0, 1, 0],
    [0, 0, -1],
    [1, 0, 0],
  ],
  left: [
    [0, -1, 0],
    [0, 0, -1],
    [-1, 0, 0],
  ],
};

/** The frame of a placed part: its corner and the directions of its plate in the world. */
export interface Frame {
  /** The top left corner of its box on its laser side. */
  readonly origin: Vector;
  /** The direction of its x, to the right on the plate. */
  readonly x: Vector;
  /** The direction of its y, down on the plate. */
  readonly down: Vector;
  /** The normal of its laser side, out of the material. */
  readonly normal: Vector;
}

/**
 * A number without the dust of sines, such as 6e-17 for 0; worldPoint gives each of its
 * numbers so, and the 3D view's meshes, which work them out without it, as well.
 */
export function clean(value: number): number {
  const rounded = Math.round(value * 1e12) / 1e12;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function cross([a, b, c]: Vector, [d, e, f]: Vector): Vector {
  return [b * f - c * e, c * d - a * f, a * e - b * d];
}

function plus(...vectors: Vector[]): Vector {
  return vectors.reduce<Vector>(
    ([x, y, z], [a, b, c]) => [x + a, y + b, z + c],
    [0, 0, 0],
  );
}

function times([x, y, z]: Vector, factor: number): Vector {
  return [x * factor, y * factor, z * factor];
}

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** A vector turned by an angle about a unit axis, anticlockwise as one looks from its tip. */
function turned(vector: Vector, axis: Vector, degrees: number): Vector {
  // In plain numbers: the search of assemble_parts turns many thousands of vectors.
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const [a, b, c] = cross(axis, vector);
  const along = dot(axis, vector) * (1 - cos);
  return [
    clean(vector[0] * cos + a * sin + axis[0] * along),
    clean(vector[1] * cos + b * sin + axis[1] * along),
    clean(vector[2] * cos + c * sin + axis[2] * along),
  ];
}

/** A direction of length 1. */
function unit(vector: Vector): Vector {
  return times(vector, 1 / Math.hypot(...vector));
}

/** The shortest axis that a tilt may have, so that its direction is clear. */
export const MIN_TILT_AXIS = 1e-6;

/** The axis of a tilt as a placement keeps it: of length 1, without the dust of sines. */
export function unitAxis(axis: Vector): Vector {
  const [x, y, z] = unit(axis);
  return [clean(x), clean(y), clean(z)];
}

/**
 * Where a point lies after a tilt about an axis through another point: for a part that
 * leans about an edge, its corner, which the tilt of a placement keeps where it is.
 */
export function tiltedPoint(
  point: Vector,
  through: Vector,
  tilt: Tilt,
): Vector {
  const [x, y, z] = plus(
    through,
    turned(
      [point[0] - through[0], point[1] - through[1], point[2] - through[2]],
      unit(tilt.axis),
      tilt.degrees,
    ),
  );
  return [clean(x), clean(y), clean(z)];
}

/**
 * How far up or down a face may look and still count as one that looks up or down, for
 * the way that SolidCraft lays an image on it, as the z of its normal.
 */
export const FACE_LEVEL = 0.9;

/**
 * The directions of an image that SolidCraft lays on a face, as it reads from outside:
 * its right and its up. On a face that faces a way of the six, as the plate of a part
 * that faces that way without a turn. On a face that looks up or down more than
 * FACE_LEVEL, its right runs along x, as on the floor, else level, crosswise to the
 * face's normal from z: so SolidCraft laid the images on tilted faces in a test.
 */
export function faceFrame(normal: Vector): { right: Vector; up: Vector } {
  const facing = FACINGS.find((each) =>
    BASES[each][2].every(
      (value, at) => Math.abs(value - (normal[at] as number)) < 1e-9,
    ),
  );
  if (facing) {
    const [right, [a, b, c]] = BASES[facing];
    return { right, up: [clean(-a), clean(-b), clean(-c)] };
  }
  const n = unit(normal);
  const level = Math.abs(n[2]) > FACE_LEVEL;
  const right = unit(
    level ? plus([1, 0, 0], times(n, -n[0])) : cross([0, 0, 1], n),
  );
  const [a, b, c] = cross(n, right);
  return {
    right: [clean(right[0]), clean(right[1]), clean(right[2])],
    up: [clean(a), clean(b), clean(c)],
  };
}

/**
 * How far an image on a face turns from SolidCraft's way, in degrees anticlockwise as
 * one looks at the face: that of its right from the right of the face.
 */
export function decalAngle(right: Vector, normal: Vector): number {
  const frame = faceFrame(normal);
  return clean(
    (Math.atan2(dot(right, frame.up), dot(right, frame.right)) * 180) / Math.PI,
  );
}

/** The frame of a placement: its facing, turned, and tilted about its corner. */
export function frameOf(placement: Placement): Frame {
  let frame = frames.get(placement);
  if (!frame) {
    frame = frameFrom(placement);
    frames.set(placement, frame);
  }
  return frame;
}

/**
 * The frames of placements, made once for each: a placement is never changed, and the
 * checks and the search of assemble_parts ask for the frame of one many times.
 */
const frames = new WeakMap<Placement, Frame>();

function frameFrom(placement: Placement): Frame {
  const [x, down, normal] = BASES[placement.facing];
  const frame: Frame = {
    origin: placement.at,
    x: turned(x, normal, placement.turn),
    down: turned(down, normal, placement.turn),
    normal,
  };
  const tilt = placement.tilt;
  if (!tilt) {
    return frame;
  }
  const axis = unit(tilt.axis);
  return {
    origin: placement.at,
    x: turned(frame.x, axis, tilt.degrees),
    down: turned(frame.down, axis, tilt.degrees),
    normal: turned(frame.normal, axis, tilt.degrees),
  };
}

/**
 * Where a point of a part lies in the world: the point on the plate, from the top left
 * corner of the part's box, and how deep in the material, from its laser side.
 */
export function worldPoint(frame: Frame, [x, y]: Point, depth = 0): Vector {
  // In plain numbers: the checks ask this of many thousands of points.
  const { origin: o, x: a, down: d, normal: n } = frame;
  return [
    clean(o[0] + a[0] * x + d[0] * y - n[0] * depth),
    clean(o[1] + a[1] * x + d[1] * y - n[1] * depth),
    clean(o[2] + a[2] * x + d[2] * y - n[2] * depth),
  ];
}

/** The box in the world of a part of a size, as thick as it says itself or as the material, where it lies. */
export function worldBox(
  placement: Placement,
  size: { readonly width: number; readonly height: number },
  material: number,
): { readonly min: Vector; readonly max: Vector } {
  const { origin: o, x, down, normal: n } = frameOf(placement);
  const thickness = thickOf(placement, material);
  // Each corner is the sum of a way along x, one down and one into the material: the
  // least of the sums is that of the least of each, as worldPoint adds them.
  const least = (at: 0 | 1 | 2) =>
    clean(
      o[at] +
        Math.min(0, x[at] * size.width) +
        Math.min(0, down[at] * size.height) -
        Math.max(0, n[at] * thickness),
    );
  const most = (at: 0 | 1 | 2) =>
    clean(
      o[at] +
        Math.max(0, x[at] * size.width) +
        Math.max(0, down[at] * size.height) -
        Math.min(0, n[at] * thickness),
    );
  return {
    min: [least(0), least(1), least(2)],
    max: [most(0), most(1), most(2)],
  };
}

/**
 * The box in the world of the points of a part where it lies, each from the top left
 * corner of its box, as thick as worldBox takes it: the box of its outline, which is that
 * of its box only while it faces one of the six ways, unturned or turned by right angles.
 */
export function pointsBox(
  placement: Placement,
  points: readonly Point[],
  material: number,
): { readonly min: Vector; readonly max: Vector } {
  const frame = frameOf(placement);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const depth of [0, thickOf(placement, material)]) {
    for (const point of points) {
      worldPoint(frame, point, depth).forEach((value, axis) => {
        min[axis] = Math.min(min[axis] as number, value);
        max[axis] = Math.max(max[axis] as number, value);
      });
    }
  }
  return { min: min as unknown as Vector, max: max as unknown as Vector };
}

/**
 * Where a part lies before the chat places it: flat on the floor, its laser side up,
 * where it lies on its plate, so that the plates lie side by side as the window shows
 * them.
 */
export function laidFlat(box: Bounds, thickness: number): Placement {
  return {
    at: [clean(box.x), clean(-box.y), thickness],
    facing: "up",
    turn: 0,
  };
}

function isNumber(value: unknown, limit: number): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= limit
  );
}

/** Whether a value is how thick a part or the material may be. */
function isThickness(value: unknown): value is number {
  return isNumber(value, MAX_ASSEMBLY_THICKNESS) && value > 0;
}

const THICKNESS_PROBLEM = `its thickness is more than 0 and at most ${MAX_ASSEMBLY_THICKNESS} mm`;

/** Why a placement is wrong, or null for one that is right. */
export function placementProblem(raw: unknown): string | null {
  const placement = (raw ?? {}) as Record<string, unknown>;
  const at = placement.at;
  if (
    !(
      Array.isArray(at) &&
      at.length === 3 &&
      at.every((value) => isNumber(value, MAX_REACH))
    )
  ) {
    return `its corner is three numbers of mm, x, y and z, each within ${MAX_REACH}`;
  }
  if (!FACINGS.includes(placement.facing as Facing)) {
    return `it faces ${FACINGS.join(", ")}`;
  }
  if (!isNumber(placement.turn, 360)) {
    return "it turns by a number of degrees from -360 to 360";
  }
  if (placement.tilt !== undefined) {
    const problem = tiltProblem(placement.tilt);
    if (problem) {
      return problem;
    }
  }
  if (
    placement.on !== undefined &&
    !(
      typeof placement.on === "string" &&
      placement.on.length > 0 &&
      placement.on.length <= MAX_PART_ID
    )
  ) {
    return `the part that it is glued on is an id of 1 to ${MAX_PART_ID} characters`;
  }
  if (placement.thickness !== undefined && !isThickness(placement.thickness)) {
    return THICKNESS_PROBLEM;
  }
  return placement.back === undefined ? null : backProblem(placement.back);
}

/**
 * The part that a part is glued on at last, through the parts that it is glued on in
 * turn: itself where it is glued on none; null where the parts are glued on each other
 * round in a ring, which holds nothing.
 */
export function gluedRoot(
  parts: Readonly<Record<string, Placement>>,
  id: string,
): string | null {
  const seen = new Set<string>();
  let at = id;
  for (;;) {
    const on = parts[at]?.on;
    if (on === undefined || parts[on] === undefined) {
      return at;
    }
    if (seen.has(at)) {
      return null;
    }
    seen.add(at);
    at = on;
  }
}

/** Why the tilt of a part is wrong, or null for one that is right. */
function tiltProblem(raw: unknown): string | null {
  const tilt = (raw ?? {}) as Record<string, unknown>;
  const axis = tilt.axis;
  if (
    !(
      Array.isArray(axis) &&
      axis.length === 3 &&
      axis.every((value) => isNumber(value, MAX_REACH)) &&
      Math.hypot(...(axis as number[])) >= MIN_TILT_AXIS
    )
  ) {
    return "the axis of its tilt is three numbers, x, y and z, not all 0";
  }
  return isNumber(tilt.degrees, 360)
    ? null
    : "it tilts by a number of degrees from -360 to 360";
}

/** Why the back of a part is wrong, or null for one that is right. */
function backProblem(raw: unknown): string | null {
  const back = (raw ?? {}) as Record<string, unknown>;
  const at = back.at;
  if (
    !(
      Number.isInteger(back.plate) &&
      (back.plate as number) >= 0 &&
      (back.plate as number) < 1000
    )
  ) {
    return "the plate of its back is a whole number from 0";
  }
  if (
    !(
      Array.isArray(at) &&
      at.length === 2 &&
      at.every((value) => isNumber(value, MAX_REACH))
    )
  ) {
    return "the corner of its back is two numbers of mm, x and y";
  }
  return FLIPS.includes(back.flip as Flip)
    ? null
    : `its back is turned over ${FLIPS.join(" or ")}`;
}

/** What a joint does: a hinge turns about its axis, a slide moves along it. */
export const JOINT_KINDS = ["hinge", "slide"] as const;
export type JointKind = (typeof JOINT_KINDS)[number];

/** The most joints of an assembly. */
export const MAX_JOINTS = 100;

/** The longest name of a joint. */
export const MAX_JOINT_NAME = 60;

/**
 * A joint of the assembly, by its name: a part that moves on another, or on the world,
 * from where it is placed, which is 0. A hinge turns about the line from `from` to
 * `to`, anticlockwise as one looks from `to` toward `from`, by degrees; a slide moves
 * along it, toward `to`, by mm. It moves from `min` to `max`, as far as it may.
 */
export interface Joint {
  readonly kind: JointKind;
  /** The part that moves, by its id. */
  readonly part: string;
  /** The part that it moves on, by its id; null for the world, as the parts that stay. */
  readonly base: string | null;
  readonly from: Vector;
  readonly to: Vector;
  readonly min: number;
  readonly max: number;
}

/** What is wrong with a joint, in words; null for a right one. */
export function jointProblem(raw: unknown): string | null {
  const joint = (raw ?? {}) as Record<string, unknown>;
  if (!JOINT_KINDS.includes(joint.kind as JointKind)) {
    return `its kind is one of ${JOINT_KINDS.join(", ")}`;
  }
  if (
    typeof joint.part !== "string" ||
    joint.part === "" ||
    !(joint.base === null || (typeof joint.base === "string" && joint.base))
  ) {
    return "it names the part that moves and the part that it moves on, or null";
  }
  if (joint.part === joint.base) {
    return "a part moves on another";
  }
  const vector = (value: unknown) =>
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((each) => isNumber(each, MAX_REACH));
  if (!vector(joint.from) || !vector(joint.to)) {
    return `from and to are points x, y and z within ${MAX_REACH} mm`;
  }
  const [from, to] = [joint.from as Vector, joint.to as Vector];
  if (Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) < 0.1) {
    return "from and to lie at least 0.1 mm apart";
  }
  const reach = joint.kind === "hinge" ? 360 : MAX_REACH;
  return isNumber(joint.min, reach) &&
    isNumber(joint.max, reach) &&
    joint.min <= 0 &&
    joint.max >= 0
    ? null
    : `min is at most 0 and max at least 0, within ${reach} ${joint.kind === "hinge" ? "degrees" : "mm"}`;
}

/** What is wrong with the joints of an assembly, in words; null for right ones. */
function jointsProblem(raw: unknown): string | null {
  if (raw === undefined) {
    return null;
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return "its joints are named";
  }
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > MAX_JOINTS) {
    return `it has at most ${MAX_JOINTS} joints`;
  }
  for (const [name, joint] of entries) {
    if (name.trim() === "" || name.length > MAX_JOINT_NAME) {
      return `the name of each joint is 1 to ${MAX_JOINT_NAME} characters`;
    }
    const problem = jointProblem(joint);
    if (problem) {
      return `the joint ${name} is wrong: ${problem}`;
    }
  }
  return null;
}

/** Why an assembly is wrong, or null for one that is right. */
export function assemblyProblem(raw: unknown): string | null {
  const assembly = (raw ?? {}) as Record<string, unknown>;
  const parts = assembly.parts;
  if (
    raw === null ||
    typeof raw !== "object" ||
    !parts ||
    typeof parts !== "object" ||
    Array.isArray(parts)
  ) {
    return "it places its parts by their ids";
  }
  const entries = Object.entries(parts as Record<string, unknown>);
  if (entries.length > MAX_ASSEMBLY_PARTS) {
    return `it places at most ${MAX_ASSEMBLY_PARTS} parts`;
  }
  for (const [id, placement] of entries) {
    if (id === "" || id.length > MAX_PART_ID) {
      return `the id of each part is 1 to ${MAX_PART_ID} characters`;
    }
    const problem = placementProblem(placement);
    if (problem) {
      return `the part ${id} is wrong: ${problem}`;
    }
  }
  if (assembly.thickness !== undefined && !isThickness(assembly.thickness)) {
    return THICKNESS_PROBLEM;
  }
  return jointsProblem(assembly.joints) ?? leftProblem(assembly.left);
}

/** What is wrong with the parts left out of an assembly; null for none or where all is right. */
function leftProblem(raw: unknown): string | null {
  if (raw === undefined) {
    return null;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return "it leaves parts out by their ids";
  }
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > MAX_ASSEMBLY_PARTS) {
    return `it leaves out at most ${MAX_ASSEMBLY_PARTS} parts`;
  }
  for (const [id, why] of entries) {
    if (id === "" || id.length > MAX_PART_ID) {
      return `the id of each part is 1 to ${MAX_PART_ID} characters`;
    }
    if (
      typeof why !== "string" ||
      why.trim() === "" ||
      why.length > MAX_LEFT_REASON
    ) {
      return `the part ${id} stays out with why, in 1 to ${MAX_LEFT_REASON} characters`;
    }
  }
  return null;
}

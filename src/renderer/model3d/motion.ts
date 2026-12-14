/**
 * How the parts of the 3D view move: each joint by its slider, a hinge turning its part
 * and the parts glued on it about its axis, a slide moving them along it, on a base that
 * may move by a joint of its own; and the parts pulled apart from the middle of the
 * model, as an exploded view. Plain functions of three.js's math, which the tests take
 * without a page.
 */
import { Matrix4, Vector3 } from "three";
import type { Vector } from "../../shared/document/assembly.ts";
import type { ModelJoint, SolidModel } from "../../shared/solid/model.ts";

/** Where the joints stand by their names: degrees for a hinge, mm for a slide. */
export type Pose = Readonly<Record<string, number>>;

/** How far the parts go apart at the end of the slider, as a share of their way from the middle. */
export const APART = 1.2;

/** How long the parts take to come together once they were assembled, in ms. */
export const FLY_IN_MS = 1200;

/**
 * How far apart the parts stand while they come together once assembled, as the share
 * of the slider: 1 at first, 0 once together, slowing as they meet.
 */
export function flyInApart(elapsed: number, ms = FLY_IN_MS): number {
  const left = 1 - clamp(elapsed / ms, 0, 1);
  return left * left * left;
}

/** How deep the parts glued on each other may chain before the view gives up, as a ring would. */
const DEPTH = 64;

/** A value kept between the least and the most. */
export function clamp(value: number, least: number, most: number): number {
  return Math.min(most, Math.max(least, value));
}

/** The matrix that a joint makes at a value, about or along its axis in the world. */
export function jointMatrix(joint: ModelJoint, value: number): Matrix4 {
  const from = new Vector3(...joint.from);
  const axis = new Vector3(...joint.to).sub(from).normalize();
  const at = clamp(value, joint.min, joint.max);
  if (joint.kind === "slide") {
    return new Matrix4().makeTranslation(axis.multiplyScalar(at));
  }
  return new Matrix4()
    .makeTranslation(from)
    .multiply(new Matrix4().makeRotationAxis(axis, (at * Math.PI) / 180))
    .multiply(new Matrix4().makeTranslation(from.clone().negate()));
}

/**
 * Where each part lies in a pose, by its id: the matrix of its joint after that of its
 * base, or that of the part that it is glued on; none for a part that stays.
 */
export function poseMatrices(
  model: SolidModel,
  pose: Pose,
): Map<string, Matrix4> {
  const byPart = new Map(model.joints.map((joint) => [joint.part, joint]));
  const glued = new Map(model.parts.map((part) => [part.id, part.on]));
  const found = new Map<string, Matrix4>();
  const matrixOf = (id: string, depth: number): Matrix4 => {
    const known = found.get(id);
    if (known) {
      return known;
    }
    const joint = byPart.get(id);
    const on = glued.get(id) ?? null;
    let matrix = new Matrix4();
    if (depth < DEPTH) {
      if (joint) {
        const base =
          joint.base === null ? new Matrix4() : matrixOf(joint.base, depth + 1);
        matrix = base
          .clone()
          .multiply(jointMatrix(joint, pose[joint.name] ?? 0));
      } else if (on !== null) {
        matrix = matrixOf(on, depth + 1).clone();
      }
    }
    found.set(id, matrix);
    return matrix;
  };
  for (const part of model.parts) {
    matrixOf(part.id, 0);
  }
  return found;
}

/** The middle of a box in the world. */
function middle(min: Vector, max: Vector): Vector3 {
  return new Vector3(...min).add(new Vector3(...max)).multiplyScalar(0.5);
}

/**
 * How far each part moves to show the model apart, by its id, at a share from 0, as
 * assembled, to 1: away from the middle of the model, along its way from there, each
 * part from the middle of its own box.
 */
export function apartOffsets(
  model: SolidModel,
  boxes: ReadonlyMap<string, { readonly min: Vector; readonly max: Vector }>,
  share: number,
): Map<string, Vector3> {
  const centre = middle(model.min, model.max);
  const offsets = new Map<string, Vector3>();
  for (const [id, box] of boxes) {
    offsets.set(
      id,
      middle(box.min, box.max)
        .sub(centre)
        .multiplyScalar(APART * clamp(share, 0, 1)),
    );
  }
  return offsets;
}

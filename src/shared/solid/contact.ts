/**
 * Which parts of a model touch where they lie, by their outlines, their holes and their
 * faces: a box holds the air round a part that lies at a slant, as a windscreen, and the
 * boxes of two parts then meet where the parts don't. Points just off the edges and the
 * faces of one part that lie in the material of the other tell it, so that a tab in its
 * slot touches it, with the play that a kit has, and a door in its opening does.
 *
 * Plain functions, which make_assembly_guide and the tests take.
 */
import { thickOf, type Vector, worldPoint } from "../document/assembly.ts";
import type { Point } from "../document/path-data.ts";
import type { WorldBox } from "./aim.ts";
import type { ModelPart, SolidModel } from "./model.ts";
import { inPlate, partBox } from "./plates.ts";

/** How near two parts lie to touch, in mm: the play of a tab in its slot, and what the kerf adds. */
const NEAR = 0.35;

/** How far apart the points along the lines of a part lie, in mm. */
const POINT_STEP = 1;

/** Where through the thickness of a part the points off its edges lie. */
const DEPTHS = [0.25, 0.5, 0.75] as const;

/** How far from the lines of a part the points off its faces lie, in mm. */
const FACE_INSET = 0.6;

/** How parts of a model lie to each other, by their ids. */
export interface Contact {
  /** Whether a part lies on the floor. */
  readonly floor: (id: string) => boolean;
  /** Whether two parts touch, by their material. */
  readonly touches: (one: string, other: string) => boolean;
  /** Whether the boxes of two parts meet, as those of parts that touch do. */
  readonly near: (one: string, other: string) => boolean;
}

/** Whether two boxes touch or overlap. */
function boxesMeet(one: WorldBox, other: WorldBox): boolean {
  return ([0, 1, 2] as const).every(
    (axis) =>
      other.min[axis] <= one.max[axis] + NEAR &&
      one.min[axis] <= other.max[axis] + NEAR,
  );
}

/** The points just off the edges and the faces of a part, along its outline and its holes. */
function pointsOff(part: ModelPart, thickness: number): Vector[] {
  return [part.outline, ...part.holes].flatMap((ring) =>
    ring.flatMap((start, index) => {
      const end = ring[(index + 1) % ring.length] as Point;
      const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
      if (length === 0) {
        return [];
      }
      const across: Point = [
        (end[1] - start[1]) / length,
        (start[0] - end[0]) / length,
      ];
      const count = Math.ceil(length / POINT_STEP);
      return Array.from({ length: count }, (_, at) => {
        const share = (at + 0.5) / count;
        const off = (by: number): Point => [
          start[0] + (end[0] - start[0]) * share + across[0] * by,
          start[1] + (end[1] - start[1]) * share + across[1] * by,
        ];
        return [1, -1].flatMap((side) => [
          ...DEPTHS.map((deep) =>
            worldPoint(part.frame, off(side * NEAR), deep * thickness),
          ),
          ...[-NEAR, thickness + NEAR].map((deep) =>
            worldPoint(part.frame, off(side * FACE_INSET), deep),
          ),
        ]);
      }).flat();
    }),
  );
}

/** How the parts of a model lie to each other, each pair looked at once and only when asked. */
export function contactOf(model: SolidModel): Contact {
  const { thickness } = model;
  const parts = new Map(model.parts.map((part) => [part.id, part]));
  const part = (id: string) => parts.get(id) as ModelPart;
  const box = (id: string) => partBox(part(id), thickness);
  const points = new Map<string, Vector[]>();
  const pointsOf = (id: string) => {
    const known =
      points.get(id) ?? pointsOff(part(id), thickOf(part(id), thickness));
    points.set(id, known);
    return known;
  };
  const near = (one: string, other: string) => boxesMeet(box(one), box(other));
  const known = new Map<string, boolean>();
  return {
    floor: (id) => box(id).min[2] <= NEAR,
    near,
    touches: (one, other) => {
      const key = JSON.stringify([one, other].sort());
      const before = known.get(key);
      if (before !== undefined) {
        return before;
      }
      const found =
        near(one, other) &&
        (pointsOf(one).some((at) => inPlate(part(other), thickness, at)) ||
          pointsOf(other).some((at) => inPlate(part(one), thickness, at)));
      known.set(key, found);
      return found;
    },
  };
}

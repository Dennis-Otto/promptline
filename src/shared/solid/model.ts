/**
 * The design as a 3D model that the user turns in Promptline itself, in the window and
 * on the phone, without SolidCraft, as decision 0449 says: each part that the laser cuts
 * out, where place_parts placed it, or flat as on its plates while none is placed, its
 * outline and holes pressed into the material as thick as the material, what is marked
 * on its faces as one SVG of each face, and the joints that move the parts.
 *
 * The same parts, placements and marks as the build in SolidCraft, from the same plain
 * functions, so that both show the design alike. Plain data, which the window takes by
 * IPC and the phone as JSON, and the 3D view lays out with three.js.
 */
import {
  type Facing,
  type Flip,
  type Frame,
  frameOf,
  type Joint,
  type Vector,
  worldBox,
} from "../document/assembly.ts";
import type { Document } from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import { buildParts } from "./build.ts";
import { backArea, faceSvg, frontArea } from "./marks.ts";
import { materialThickness, solidParts } from "./parts.ts";

/** The thickness that the model shows where neither the assembly nor the material says one, in mm. */
export const SHOWN_THICKNESS = 3;

/** A part of the model: its outline and where it lies, and the marks on its faces. */
export interface ModelPart {
  readonly id: string;
  readonly name: string;
  /** The size of its box on the plate, in mm. */
  readonly width: number;
  readonly height: number;
  /** Its outline, in mm from the top left corner of its box, as its plate shows it. */
  readonly outline: readonly Point[];
  /** Its holes, the same way. */
  readonly holes: readonly (readonly Point[])[];
  /** Where it lies: the corner of its box on its laser side, and the directions of its plate. */
  readonly frame: Frame;
  /** Which way its laser side faces. */
  readonly facing: Facing;
  /** The marks on its laser side, as SVG of its box; null without. */
  readonly front: string | null;
  /** The marks on its back, as SVG of its box turned over, and how it was turned; null without. */
  readonly back: { readonly svg: string; readonly flip: Flip } | null;
  /** The part that it is glued on, which it moves with; null for none. */
  readonly on: string | null;
}

/** A joint of the model, by its name. */
export interface ModelJoint extends Joint {
  readonly name: string;
}

/** The design as a 3D model. */
export interface SolidModel {
  readonly parts: readonly ModelPart[];
  /** The joints whose parts the model has. */
  readonly joints: readonly ModelJoint[];
  /** The thickness of the material, in mm. */
  readonly thickness: number;
  /** Whether the assembly or the material says the thickness; else SHOWN_THICKNESS stands in. */
  readonly thicknessKnown: boolean;
  /** Whether place_parts placed the parts; else they lie flat, as on their plates. */
  readonly assembled: boolean;
  /** The box of the model in the world, in mm. */
  readonly min: Vector;
  readonly max: Vector;
}

/** The way that faces opposite. */
const OPPOSITE: Readonly<Record<Facing, Facing>> = {
  up: "down",
  down: "up",
  front: "back",
  back: "front",
  left: "right",
  right: "left",
};

/** A point of a part from the top left corner of its box. */
function local(points: readonly Point[], corner: Point): Point[] {
  return points.map(([x, y]) => [x - corner[0], y - corner[1]]);
}

/** The model of a design, by the library of materials that says the thickness of its material. */
export function solidModel(
  document: Document,
  library: readonly { readonly id: string; readonly thickness: number }[],
): SolidModel {
  const said =
    document.assembly?.thickness ?? materialThickness(document, library);
  const thickness = said ?? SHOWN_THICKNESS;
  const chosen = buildParts(solidParts(document), document.assembly, thickness);
  const ids = new Set(chosen.map((each) => each.part.id));
  const parts = chosen.map(({ part, placement }): ModelPart => {
    const corner: Point = [part.box.x, part.box.y];
    const back = placement.back;
    const backSvg = back
      ? faceSvg(document, backArea(document, part, back))
      : null;
    return {
      id: part.id,
      name: part.name,
      width: part.box.width,
      height: part.box.height,
      outline: local(part.outline, corner),
      holes: part.holeLines.map((hole) => local(hole, corner)),
      frame: frameOf(placement),
      facing: placement.facing,
      front: faceSvg(document, frontArea(part)),
      back: back && backSvg ? { svg: backSvg, flip: back.flip } : null,
      on:
        placement.on !== undefined &&
        placement.on !== part.id &&
        ids.has(placement.on)
          ? placement.on
          : null,
    };
  });
  const joints = Object.entries(document.assembly?.joints ?? {})
    .filter(
      ([, joint]) =>
        ids.has(joint.part) && (joint.base === null || ids.has(joint.base)),
    )
    .map(([name, joint]) => ({ name, ...joint }));
  const boxes = chosen.map(({ part, placement }) =>
    worldBox(placement, part.box, thickness),
  );
  const edge = (pick: (...values: number[]) => number, side: "min" | "max") =>
    [0, 1, 2].map((axis) =>
      boxes.length > 0
        ? pick(...boxes.map((box) => box[side][axis] as number))
        : 0,
    ) as unknown as Vector;
  return {
    parts,
    joints,
    thickness,
    thicknessKnown: said !== null,
    assembled: Object.keys(document.assembly?.parts ?? {}).length > 0,
    min: edge(Math.min, "min"),
    max: edge(Math.max, "max"),
  };
}

/** A number of mm to a tenth. */
function tenth(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * What the user sees of the model, for the agent: how many parts, how large, whether
 * they are assembled, each face with marks and which way it faces, and the joints that
 * the user can move, each with the parts that it moves.
 */
export function modelReport(model: SolidModel) {
  const names = new Map(model.parts.map((part) => [part.id, part.name]));
  const moved = (id: string): string[] => {
    const found = [id];
    for (let grown = true; grown; ) {
      grown = false;
      for (const part of model.parts) {
        if (
          part.on !== null &&
          found.includes(part.on) &&
          !found.includes(part.id)
        ) {
          found.push(part.id);
          grown = true;
        }
      }
    }
    return found.map((each) => names.get(each) as string);
  };
  return {
    parts: model.parts.length,
    assembled: model.assembled,
    size: model.max.map((value, axis) =>
      tenth(value - (model.min[axis] as number)),
    ),
    thickness: model.thickness,
    thicknessKnown: model.thicknessKnown,
    marked: model.parts.flatMap((part) => [
      ...(part.front
        ? [{ part: part.name, face: "laser side", facing: part.facing }]
        : []),
      ...(part.back
        ? [{ part: part.name, face: "back", facing: OPPOSITE[part.facing] }]
        : []),
    ]),
    joints: model.joints.map((joint) => ({
      name: joint.name,
      kind: joint.kind,
      min: joint.min,
      max: joint.max,
      moves: moved(joint.part),
    })),
  };
}

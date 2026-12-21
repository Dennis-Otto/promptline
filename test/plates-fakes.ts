import type { Frame, Vector } from "../src/shared/document/assembly.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import type { ModelPart, SolidModel } from "../src/shared/solid/model.ts";

/** The outline of a rectangle from its top left corner, round the way a plate draws it. */
export function square(width: number, height: number, x = 0, y = 0): Point[] {
  return [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ];
}

/** A part of the model: a plate of a size where its frame lies, with its holes, or another outline. */
export function plate(
  id: string,
  frame: Frame,
  width: number,
  height: number,
  holes: Point[][] = [],
  outline: Point[] = square(width, height),
): ModelPart {
  return {
    id,
    key: id,
    form: id,
    name: id,
    width,
    height,
    outline,
    holes,
    frame,
    facing: "up",
    front: null,
    back: null,
    on: null,
  };
}

/** The frame of a plate 3 mm thick lying flat, its laser side up, its box from a corner on. */
export function flat([x, y, z]: Vector, height: number): Frame {
  return {
    origin: [x, y + height, z + 3],
    x: [1, 0, 0],
    down: [0, -1, 0],
    normal: [0, 0, 1],
  };
}

/** The frame of a plate 3 mm thick standing, its laser side to the front, its box from a corner on. */
export function standing([x, y, z]: Vector, height: number): Frame {
  return {
    origin: [x, y, z + height],
    x: [1, 0, 0],
    down: [0, 0, -1],
    normal: [0, -1, 0],
  };
}

/** A model of plates 3 mm thick, placed, its box round them all. */
export function plateModel(parts: readonly ModelPart[]): SolidModel {
  return {
    parts,
    joints: [],
    thickness: 3,
    thicknessKnown: true,
    assembled: true,
    min: [-100, -100, -100],
    max: [100, 100, 100],
  };
}

/**
 * Small synthetic designs for the tests of the 3D assembly: a base with a slot and a wall
 * with a finger that fills it, a plate with a hole, a thin frame, texts, pictures and
 * marks on layers of each process, on two plates. No file and no personal data.
 */
import type { Placement } from "../src/shared/document/assembly.ts";
import type { Gradient } from "../src/shared/document/gradient.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
  type Matrix,
  type Process,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { ChosenPart } from "../src/shared/solid/build.ts";
import { type SolidPart, solidParts } from "../src/shared/solid/parts.ts";

const STYLE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

/** The smallest data URLs of a PNG and a JPEG that the model takes. */
export const PNG = "data:image/png;base64,iVBORw0KGgo=";
export const JPEG = "data:image/jpeg;base64,/9j/4AAQ";

/** A gradient from black to white, left to right. */
export const GRADIENT: Gradient = {
  kind: "linear",
  angle: 0,
  stops: [
    { offset: 0, color: "#000000" },
    { offset: 1, color: "#ffffff" },
  ],
};

/** The matrix that moves by x and y. */
export function moved(x: number, y: number): Matrix {
  return [1, 0, 0, 1, x, y];
}

/** A rectangle at x, y, its name its id. */
export function rect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  more: Partial<DrawObject> = {},
): DrawObject {
  return {
    id,
    name: id,
    kind: "rect",
    width,
    height,
    cornerRadius: 0,
    transform: moved(x, y),
    style: STYLE,
    process: null,
    ...more,
  } as DrawObject;
}

/** A path of data in mm on the artboard. */
export function path(
  id: string,
  d: string,
  more: Partial<DrawObject> = {},
): DrawObject {
  return {
    id,
    name: id,
    kind: "path",
    d,
    transform: moved(0, 0),
    style: STYLE,
    process: null,
    ...more,
  } as DrawObject;
}

/** A text whose letters are the outline d; one without, as before its font drew it. */
export function text(
  id: string,
  d: string | undefined,
  more: Partial<DrawObject> = {},
): DrawObject {
  return {
    id,
    name: id,
    kind: "text",
    text: id,
    fontFamily: "Arial",
    fontSize: 5,
    ...(d ? { d } : {}),
    transform: moved(0, 0),
    style: STYLE,
    process: null,
    ...more,
  } as DrawObject;
}

/** A circle round x, y. */
export function circle(
  id: string,
  x: number,
  y: number,
  radius: number,
): DrawObject {
  return {
    id,
    name: id,
    kind: "ellipse",
    radiusX: radius,
    radiusY: radius,
    transform: moved(x, y),
    style: STYLE,
    process: null,
  };
}

/** A picture of 20 × 10 mm, placed by a matrix. */
export function picture(
  id: string,
  src: string,
  transform: Matrix,
): DrawObject {
  return {
    id,
    name: id,
    kind: "image",
    width: 20,
    height: 10,
    src,
    transform,
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
  };
}

/** A layer of a process, shown unless said. */
export function layer(id: string, process: Process, visible = true): Layer {
  return { id, name: id, visible, locked: false, process, objects: [] };
}

/**
 * A document on an artboard of 300 × 200 mm with layers and their objects, built by
 * operations as the window builds it, on a number of plates.
 */
export function design(
  layers: readonly (readonly [Layer, readonly DrawObject[]])[],
  plates = 1,
): Document {
  const empty = { ...createDocument({ width: 300, height: 200 }), layers: [] };
  return applyAll(empty, [
    ...(plates > 1 ? [{ type: "set-plates", plates } as const] : []),
    ...layers.flatMap(([each, objects], index): Operation[] => [
      { type: "add-layer", layer: each, index },
      ...objects.map(
        (object, at): Operation => ({
          type: "add-object",
          layer: each.id,
          index: at,
          object,
        }),
      ),
    ]),
  ]).document;
}

/** A base of 50 × 50 mm with a slot of 10 × 3 mm in the middle of its bottom edge. */
export const BASE_D = "M0 0 H50 V50 H30 V47 H20 V50 H0 Z";
/** A wall of 50 × 40 mm with a finger of 10 × 3 mm below the middle of its bottom edge. */
export const WALL_D = "M0 0 H50 V40 H30 V43 H20 V40 H0 Z";

/** The base at the top left of the plate and the wall beside it, both to cut. */
export function boxDesign(): Document {
  return design([
    [
      layer("cut", "cut"),
      [
        path("base", BASE_D, { name: "Base" }),
        path("wall", WALL_D, { name: "Wall", transform: moved(60, 0) }),
      ],
    ],
  ]);
}

/** The parts of a document by their ids. */
export function partsById(document: Document): Record<string, SolidPart> {
  return Object.fromEntries(
    solidParts(document).map((part) => [part.id, part]),
  );
}

/** A part where it lies, named as the build names it. */
export function chosen(
  part: SolidPart,
  placement: Placement,
  name = part.name,
): ChosenPart {
  return { part, placement, name };
}

/** The base flat on the floor, its slot at the front, at y = 0. */
export const BASE_PLACED: Placement = { at: [0, 50, 3], facing: "up", turn: 0 };
/** The wall standing on the base's front edge, its finger down in the slot. */
export const WALL_PLACED: Placement = {
  at: [0, 0, 43],
  facing: "front",
  turn: 0,
};

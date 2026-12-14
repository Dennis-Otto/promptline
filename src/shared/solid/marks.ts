/**
 * What is engraved, scored or printed on the faces of a part, as SolidCraft lays it on
 * them, as decision 0000 says: exactly as the plates show it, on the face that the
 * laser worked on, and on the back where another plate holds the part turned over.
 *
 * The marks of a face go from the bottom up, as the canvas draws its layers: the
 * drawings between two pictures as one SVG of the face's box, and each picture as its
 * own file, which SolidCraft takes as it is. A picture inside SVG it doesn't draw.
 * Plain functions, so that the build, the check and the tests take the same marks.
 */
import type { BackSide } from "../document/assembly.ts";
import { inZone } from "../document/bed.ts";
import { boxOf } from "../document/check.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Picture,
  type Process,
  plateCornerOf,
  platesOf,
} from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import { plateObjects } from "../document/plate-objects.ts";
import type { Bounds } from "../document/region.ts";
import { elementOf, gradientElement, svgNumber } from "../document/svg.ts";
import type { SolidPart } from "./parts.ts";

/** The processes that leave a mark on a part: engraved, scored or printed. */
export const MARKING: readonly Process[] = [
  "engrave-vector",
  "engrave-raster",
  "score",
  "print-and-cut",
];

/** A face of a part as a plate shows it: the plate, the face's box there and its outline. */
export interface FaceArea {
  /** The plate, counted from 0. */
  readonly plate: number;
  /** The box of the part's outline on the canvas, as the face reads from outside. */
  readonly box: Bounds;
  /** The part's outline on the canvas, as the face reads from outside. */
  readonly outline: readonly Point[];
}

/** A picture on a face, which SolidCraft takes as its own file. */
export interface MarkPicture {
  readonly id: Id;
  readonly name: string;
  /** Its data, as a data URL. */
  readonly src: string;
  /** The kind of its file, which SolidCraft takes; null for one that it doesn't. */
  readonly type: "png" | "jpeg" | null;
  /** Its middle, in mm from the top left corner of the face's box, as the face reads. */
  readonly centre: Point;
  /** Its size in mm. */
  readonly width: number;
  readonly height: number;
  /** How far it turns, in degrees anticlockwise as the face reads. */
  readonly turn: number;
  /** Whether it is mirrored: its left and right swapped before it turns. */
  readonly mirrored: boolean;
}

/** What lies on a face: drawings as SVG of the face's box, or a picture of its own. */
export type MarkRun =
  | {
      readonly kind: "svg";
      readonly svg: string;
      readonly ids: readonly Id[];
    }
  | { readonly kind: "picture"; readonly picture: MarkPicture };

/** Whether an object is made by a process: its own, or that of its layer. */
export function madeBy(
  object: DrawObject,
  layer: Process,
  processes: readonly Process[],
): boolean {
  return !object.helper && processes.includes(object.process ?? layer);
}

/** The face that the laser worked on, as the part's plate shows it. */
export function frontArea(part: SolidPart): FaceArea {
  return { plate: part.plate, box: part.box, outline: part.outline };
}

/**
 * A point of a part, from the top left corner of its box, where the back shows it: from
 * the top left corner of its box turned over.
 */
export function backPoint(
  part: SolidPart,
  flip: BackSide["flip"],
  [x, y]: Point,
): Point {
  return flip === "sideways"
    ? [part.box.width - x, y]
    : [x, part.box.height - y];
}

/** The back of a part as another plate shows it, the part turned over on it. */
export function backArea(
  document: Document,
  part: SolidPart,
  back: BackSide,
): FaceArea {
  const [left, top] = plateCornerOf(document, back.plate).map(
    (edge, axis) => edge + (back.at[axis] as number),
  ) as [number, number];
  return {
    plate: back.plate,
    box: { x: left, y: top, width: part.box.width, height: part.box.height },
    outline: part.outline.map(([x, y]) => {
      const [u, v] = backPoint(part, back.flip, [
        x - part.box.x,
        y - part.box.y,
      ]);
      return [left + u, top + v] as Point;
    }),
  };
}

/** The marks of a plate in the order that the canvas draws them, each with its layer's process. */
function plateMarks(
  document: Document,
  plate: number,
): { object: DrawObject; process: Process }[] {
  const on = new Set(plateObjects(document, plate));
  return document.layers
    .filter((layer) => layer.visible)
    .flatMap((layer) =>
      layer.objects.flatMap((id) => {
        const object = document.objects[id] as DrawObject;
        return on.has(id) && madeBy(object, layer.process, MARKING)
          ? [{ object, process: layer.process }]
          : [];
      }),
    );
}

/** Whether the middle of an object's box lies inside an outline. */
function lies(object: DrawObject, outline: readonly Point[]): boolean {
  const box = boxOf(object);
  return (
    box !== null &&
    inZone([outline], [box.x + box.width / 2, box.y + box.height / 2])
  );
}

/** The objects that mark a face: those of its plate whose middle lies inside its outline. */
export function faceObjects(document: Document, face: FaceArea): Id[] {
  return plateMarks(document, face.plate)
    .filter(({ object }) => lies(object, face.outline))
    .map(({ object }) => object.id);
}

/** The kind of a picture's file by its data URL, as SolidCraft takes it. */
function typeOf(src: string): MarkPicture["type"] {
  return /^data:image\/png[;,]/i.test(src)
    ? "png"
    : /^data:image\/jpe?g[;,]/i.test(src)
      ? "jpeg"
      : null;
}

/** No dust of sines, such as 6e-15 for 0. */
function clean(value: number): number {
  const rounded = Math.round(value * 1e9) / 1e9;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** A picture on a face whose box has a corner. */
function pictureOf(image: Picture, corner: Point): MarkPicture {
  const [a, b, c, d, e, f] = image.transform;
  const { width, height } = image;
  const mirrored = a * d - b * c < 0;
  // The direction of its right on the canvas, clockwise from the canvas's right, as y
  // points down; mirrored, its right is the other way.
  const clockwise = mirrored ? Math.atan2(-b, -a) : Math.atan2(b, a);
  return {
    id: image.id,
    name: image.name,
    src: image.src,
    type: typeOf(image.src),
    centre: [
      clean(a * (width / 2) + c * (height / 2) + e - corner[0]),
      clean(b * (width / 2) + d * (height / 2) + f - corner[1]),
    ],
    width: clean(width * Math.hypot(a, b)),
    height: clean(height * Math.hypot(c, d)),
    turn: clean((-clockwise * 180) / Math.PI),
    mirrored,
  };
}

/** SVG in mm whose top left corner is that of a box, as large as the box. */
function boxSvg(box: Bounds, defs: readonly string[], inner: string): string {
  const { x, y, width, height } = box;
  const kept = defs.length > 0 ? `<defs>${defs.join("")}</defs>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${svgNumber(width)}mm" height="${svgNumber(height)}mm" viewBox="0 0 ${svgNumber(width)} ${svgNumber(height)}">${kept}<g transform="translate(${svgNumber(-x)} ${svgNumber(-y)})">${inner}</g></svg>`;
}

/** What lies on a face, from the bottom up, as the canvas draws it. */
export function faceMarks(document: Document, face: FaceArea): MarkRun[] {
  const runs: MarkRun[] = [];
  let elements: string[] = [];
  let defs: string[] = [];
  let ids: Id[] = [];
  const flush = () => {
    if (elements.length > 0) {
      runs.push({
        kind: "svg",
        svg: boxSvg(face.box, defs, elements.join("")),
        ids,
      });
    }
    elements = [];
    defs = [];
    ids = [];
  };
  for (const { object, process } of plateMarks(document, face.plate)) {
    if (!lies(object, face.outline)) {
      continue;
    }
    if (object.kind === "image") {
      flush();
      runs.push({
        kind: "picture",
        picture: pictureOf(object, [face.box.x, face.box.y]),
      });
      continue;
    }
    const gradientId = `gradient-${runs.length + 1}-${defs.length + 1}`;
    const gradient = gradientElement(object, gradientId);
    const element = elementOf(object, process, gradient ? gradientId : null);
    if (element) {
      if (gradient) {
        defs.push(gradient);
      }
      elements.push(element);
      ids.push(object.id);
    }
  }
  flush();
  return runs;
}

/**
 * What lies on a face as one SVG of its box, from the bottom up as the canvas draws it,
 * its pictures inside it: a browser draws them there, as Promptline's own 3D view lays
 * the marks on the face, which SolidCraft doesn't. Null for a face without marks.
 */
export function faceSvg(document: Document, face: FaceArea): string | null {
  const elements: string[] = [];
  const defs: string[] = [];
  for (const { object, process } of plateMarks(document, face.plate)) {
    if (!lies(object, face.outline)) {
      continue;
    }
    const gradientId = `gradient-${defs.length + 1}`;
    const gradient = gradientElement(object, gradientId);
    const element = elementOf(object, process, gradient ? gradientId : null);
    if (element) {
      if (gradient) {
        defs.push(gradient);
      }
      elements.push(element);
    }
  }
  return elements.length > 0 ? boxSvg(face.box, defs, elements.join("")) : null;
}

/**
 * The marks that lie on no part: on no face that the laser worked on, and on no back
 * that a placed part takes from another plate. Each with its plate, counted from 0. A
 * print that lies on no part is a print of its own, as the O1 prints a sheet or the C1
 * cuts round a sticker, not a mark gone astray.
 */
export function looseMarks(
  document: Document,
  parts: readonly SolidPart[],
  backs: ReadonlyMap<string, BackSide>,
): { plate: number; ids: Id[] }[] {
  const taken = new Set<Id>();
  for (const part of parts) {
    for (const id of faceObjects(document, frontArea(part))) {
      taken.add(id);
    }
    const back = backs.get(part.id);
    if (back) {
      for (const id of faceObjects(document, backArea(document, part, back))) {
        taken.add(id);
      }
    }
  }
  return Array.from({ length: platesOf(document) }, (_, plate) => ({
    plate,
    ids: plateMarks(document, plate)
      .filter(
        ({ object, process }) =>
          (object.process ?? process) !== "print-and-cut",
      )
      .map(({ object }) => object.id)
      .filter((id) => !taken.has(id)),
  })).filter((each) => each.ids.length > 0);
}

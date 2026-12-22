/**
 * What is engraved, scored or printed on the faces of a part, as SolidCraft lays it on
 * them, as decision 0384 says: exactly as the plates show it, on the face that the
 * laser worked on, and on the back where another plate holds the part turned over.
 *
 * The marks of a face go from the bottom up, as the canvas draws its layers: the
 * drawings between two pictures as one SVG of the face's box, and each picture as its
 * own file, which SolidCraft takes as it is. A picture inside SVG it doesn't draw.
 * Plain functions, so that the build, the check and the tests take the same marks.
 */
import type { BackSide } from "../document/assembly.ts";
import { zoneTest } from "../document/bed.ts";
import { boxOf } from "../document/check.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  type Picture,
  type Process,
  plateCornerOf,
  platesOf,
} from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import { plateObjects } from "../document/plate-objects.ts";
import { type Bounds, boundsOf } from "../document/region.ts";
import { elementOf, gradientElement, svgNumber } from "../document/svg.ts";
import type { SolidPart } from "./parts.ts";

/** The processes that leave a mark on a part: engraved, scored or printed. */
export const MARKING: readonly Process[] = [
  "engrave-vector",
  "engrave-raster",
  "score",
  "print-and-cut",
];

/** The name of a letter's object, by which a letter is known, on any layer. */
const LETTER_NAME = /^part letter\b/i;

/** The name of a layer of letters. */
const LETTERS_LAYER = /^part letters$/i;

/** Whether an object is a letter of label_parts: a text of capitals named so, or on a layer of letters. */
export function isLetter(object: DrawObject, layer: Layer): boolean {
  return (
    object.kind === "text" &&
    /^[A-Z]{1,3}$/.test(object.text) &&
    (LETTER_NAME.test(object.name) || LETTERS_LAYER.test(layer.name))
  );
}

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

/** A mark of a plate: its object, its layer's process, and the middle of its box, null without one. */
export interface PlateMark {
  readonly object: DrawObject;
  readonly process: Process;
  readonly middle: Point | null;
}

/** The middle of the box of each object, kept by the object, which an edit elsewhere leaves as it is. */
const middles = new WeakMap<DrawObject, Point | null>();

function middleOf(object: DrawObject): Point | null {
  let middle = middles.get(object);
  if (middle === undefined) {
    const box = boxOf(object);
    middle = box ? [box.x + box.width / 2, box.y + box.height / 2] : null;
    middles.set(object, middle);
  }
  return middle;
}

/** The layer of each object of a document, as worked out once for it. */
const layersOf = new WeakMap<Document, ReadonlyMap<Id, Layer>>();

/** The layer of each object, by its id, for a document. */
export function layerOfObjects(document: Document): ReadonlyMap<Id, Layer> {
  let found = layersOf.get(document);
  if (!found) {
    const layers = new Map<Id, Layer>();
    for (const layer of document.layers) {
      for (const id of layer.objects) {
        layers.set(id, layer);
      }
    }
    found = layers;
    layersOf.set(document, found);
  }
  return found;
}

/** The marks of each plate of a document, as worked out once for it. */
const kept = new WeakMap<Document, Map<number, readonly PlateMark[]>>();

/**
 * The marks of each plate as last worked out: a plate whose marks are the same objects
 * of the same processes as then gets the very same list, so that what was made of its
 * marks, such as the pictures of the faces of the 3D view, is known to be the same.
 */
const lastMarks = new Map<number, readonly PlateMark[]>();

/**
 * The marks of a plate in the order that the canvas draws them, each with its layer's
 * process; kept for the document, as each face of each part of a plate looks at them.
 */
export function plateMarks(
  document: Document,
  plate: number,
): readonly PlateMark[] {
  let plates = kept.get(document);
  if (!plates) {
    plates = new Map();
    kept.set(document, plates);
  }
  let marks = plates.get(plate);
  if (!marks) {
    // The objects of the plate in the order of the layers, as the canvas draws them.
    const layers = layerOfObjects(document);
    const found = plateObjects(document, plate).flatMap((id) => {
      const layer = layers.get(id) as Layer;
      const object = document.objects[id] as DrawObject;
      return layer.visible && madeBy(object, layer.process, MARKING)
        ? [{ object, process: layer.process }]
        : [];
    });
    const last = lastMarks.get(plate);
    marks =
      last &&
      last.length === found.length &&
      last.every((mark, at) => {
        const now = found[at] as { object: DrawObject; process: Process };
        return mark.object === now.object && mark.process === now.process;
      })
        ? last
        : found.map((each) => ({ ...each, middle: middleOf(each.object) }));
    lastMarks.set(plate, marks);
    plates.set(plate, marks);
  }
  return marks;
}

/** The marks of a plate whose middles lie inside the outline of a face. */
function onFace(document: Document, face: FaceArea): PlateMark[] {
  // A point outside the box of the outline lies outside it: only those inside, with a
  // hair round it, are tested against the outline itself.
  const box = boundsOf([face.outline]);
  if (!box) {
    return [];
  }
  const hair =
    1e-9 * (1 + Math.abs(box.x) + Math.abs(box.y) + box.width + box.height);
  return plateMarks(document, face.plate).filter(({ middle }) => {
    if (!middle) {
      return false;
    }
    const [x, y] = middle;
    return (
      x >= box.x - hair &&
      x <= box.x + box.width + hair &&
      y >= box.y - hair &&
      y <= box.y + box.height + hair &&
      outlineTest(face.outline)(middle)
    );
  });
}

/**
 * The zoneTest of each outline of a face, made once for it: the outline of a part's
 * front is that of the part, which stays the same object while its drawing does, and
 * each part of an assembly asks it about each mark of its plate.
 */
const outlineTests = new WeakMap<readonly Point[], (point: Point) => boolean>();

function outlineTest(outline: readonly Point[]): (point: Point) => boolean {
  let test = outlineTests.get(outline);
  if (!test) {
    test = zoneTest([outline]);
    outlineTests.set(outline, test);
  }
  return test;
}

/** The objects that mark a face: those of its plate whose middle lies inside its outline. */
export function faceObjects(document: Document, face: FaceArea): Id[] {
  return onFace(document, face).map(({ object }) => object.id);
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
  return faceRuns(document, face, pictureOf);
}

/**
 * What lies on a face, from the bottom up as the canvas draws it: the drawings between
 * two pictures as one SVG of the face's box, and each picture as the caller takes it,
 * from the picture and the top left corner of the face's box.
 */
export function faceRuns<P>(
  document: Document,
  face: FaceArea,
  picture: (image: Picture, corner: Point) => P,
): (
  | { readonly kind: "svg"; readonly svg: string; readonly ids: readonly Id[] }
  | { readonly kind: "picture"; readonly picture: P }
)[] {
  const runs: (
    | { kind: "svg"; svg: string; ids: Id[] }
    | { kind: "picture"; picture: P }
  )[] = [];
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
  for (const { object, process } of onFace(document, face)) {
    if (object.kind === "image") {
      flush();
      runs.push({
        kind: "picture",
        picture: picture(object, [face.box.x, face.box.y]),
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

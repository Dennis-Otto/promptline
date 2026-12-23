/**
 * The design as a 3D model that the user turns in Promptline itself, in the window and
 * on the phone, without SolidCraft, as decision 0449 says: each part that the laser cuts
 * out, where place_parts placed it, or flat as on its plates while none is placed, its
 * outline and holes pressed into the material as thick as the material or its own sheet,
 * what is marked on its faces from the bottom up, the drawings as SVG and each picture by
 * its key, and the joints that move the parts.
 *
 * The same parts, placements and marks as the build in SolidCraft, from the same plain
 * functions, so that both show the design alike. Plain data, which the window takes by
 * IPC and the phone as JSON, and the 3D view lays out with three.js. The pictures stay
 * out of it: the window draws them from its own drawing and the phone loads each by its
 * key, so that a design of forty photos is a model of a megabyte, not of seventy. Each
 * part is made again only where it or the marks of its plates changed, and the view
 * keeps the shape and the pictures of each part whose key and marks are the same.
 */
import {
  type Facing,
  type Flip,
  type Frame,
  frameOf,
  type Joint,
  thickOf,
  type Vector,
} from "../document/assembly.ts";
import { documentMaterial } from "../document/look.ts";
import {
  type Document,
  type Id,
  type Matrix,
  type Picture,
  plateCornerOf,
} from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import { canvasPictureKey } from "../phone.ts";
import { buildParts, type ChosenPart } from "./build.ts";
import {
  backArea,
  type FaceArea,
  faceRuns,
  frontArea,
  type PlateMark,
  plateMarks,
} from "./marks.ts";
import { packedLines, shapeForm } from "./packed.ts";
import {
  materialThickness,
  placedBox,
  type SolidPart,
  solidParts,
} from "./parts.ts";
import { burnOf, productDocument, productLook } from "./product.ts";

/** The thickness that the model shows where neither the assembly nor the material says one, in mm. */
export const SHOWN_THICKNESS = 3;

/**
 * What lies on a face of a part, from the bottom up as the canvas draws it: drawings
 * as SVG of the face's box, and each picture by its key, its size in mm and where it
 * lies, as its transform from the top left corner of the face's box.
 */
export type FaceLayer =
  | { readonly kind: "svg"; readonly svg: string }
  | {
      readonly kind: "picture";
      readonly id: Id;
      /** The key of its data, as canvasPictureKey gives it. */
      readonly key: string;
      readonly width: number;
      readonly height: number;
      readonly transform: Matrix;
      /** The colour that the laser burns it into the material with; none for a printed one. */
      readonly burn?: string;
    };

/** A part of the model: its outline and where it lies, and the marks on its faces. */
export interface ModelPart {
  readonly id: string;
  /**
   * What says its shape where it lies: the same as before for a part that didn't
   * change, so that the view keeps what it drew of it.
   */
  readonly key: string;
  /**
   * What says the shape of its outline and holes, wherever it lies: the same for the
   * copies of a wheel, so that the view makes the mesh of each shape once and only
   * moves it where the part moves (shapeForm of packed.ts).
   */
  readonly form: string;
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
  /** How thick it is, in mm, where it is cut from another sheet than the rest; else as thick as the model says. */
  readonly thickness?: number;
  /** The marks on its laser side, on its box; null without. */
  readonly front: readonly FaceLayer[] | null;
  /** The marks on its back, on its box turned over, and how it was turned; null without. */
  readonly back: {
    readonly layers: readonly FaceLayer[];
    readonly flip: Flip;
  } | null;
  /** The part that it is glued on, which it moves with; null for none. */
  readonly on: string | null;
}

/** A joint of the model, by its name. */
export interface ModelJoint extends Joint {
  readonly name: string;
}

/** The colours of the sheet and of its cut edge, and whether one sees through it. */
export interface ModelLook {
  readonly sheet: string;
  readonly edge: string;
  readonly clear: boolean;
}

/** The design as a 3D model. */
export interface SolidModel {
  readonly parts: readonly ModelPart[];
  /** The joints whose parts the model has. */
  readonly joints: readonly ModelJoint[];
  /** The thickness of the material, in mm: that of each part without one of its own. */
  readonly thickness: number;
  /** Whether the assembly or the material says the thickness; else SHOWN_THICKNESS stands in. */
  readonly thicknessKnown: boolean;
  /** Whether place_parts placed the parts; else they lie flat, as on their plates. */
  readonly assembled: boolean;
  /** How its material looks, where the user chose one; else as plywood. */
  readonly look?: ModelLook;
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

/** The outline and holes of a part from the top left corner of its box, and the key of their points. */
interface LocalLines {
  readonly outline: readonly Point[];
  readonly holes: readonly (readonly Point[])[];
  readonly form: string;
}

/**
 * The lines of each part from the corner of its box, by the part, which the parts of the
 * laser keep while its outline doesn't change: the same arrays however often the part is
 * made again, as where it moves, so that they are packed for the view once.
 */
const localLines = new WeakMap<SolidPart, LocalLines>();

/** The outline and holes of a part from the top left corner of its box. */
function linesOf(part: SolidPart): LocalLines {
  let lines = localLines.get(part);
  if (!lines) {
    const corner: Point = [part.box.x, part.box.y];
    const outline = local(part.outline, corner);
    const holes = part.holeLines.map((hole) => local(hole, corner));
    lines = {
      outline,
      holes,
      form: shapeForm(
        packedLines(outline, holes),
        part.box.width,
        part.box.height,
      ),
    };
    localLines.set(part, lines);
  }
  return lines;
}

/** The keys of pictures by their data, which an edit elsewhere leaves as they are. */
const pictureKeys = new WeakMap<Picture, string>();

/** A picture on a face by its key, where it lies from the top left corner of the face's box, burnt in where the laser engraves it. */
function pictureLayer(
  document: Document,
  image: Picture,
  [x, y]: Point,
): FaceLayer {
  let key = pictureKeys.get(image);
  if (key === undefined) {
    key = canvasPictureKey(image.src);
    pictureKeys.set(image, key);
  }
  const [a, b, c, d, e, f] = image.transform;
  const burn = burnOf(document, image.id);
  return {
    kind: "picture",
    id: image.id,
    key,
    width: image.width,
    height: image.height,
    transform: [a, b, c, d, e - x, f - y],
    ...(burn === undefined ? {} : { burn }),
  };
}

/** What lies on a face, from the bottom up; null for a face without marks. */
export function faceLayers(
  document: Document,
  face: FaceArea,
): FaceLayer[] | null {
  const layers = faceRuns(document, face, (image, corner) =>
    pictureLayer(document, image, corner),
  ).map(
    (run): FaceLayer =>
      run.kind === "svg" ? { kind: "svg", svg: run.svg } : run.picture,
  );
  return layers.length > 0 ? layers : null;
}

/** A number for each part that the parts of the laser give, the same while it doesn't change. */
const partNumbers = new WeakMap<SolidPart, number>();
let lastNumber = 0;

/** The key of a part's shape where it lies, as thick as the material or as its placement says. */
function partKey(
  part: SolidPart,
  placement: unknown,
  thickness: number,
): string {
  let number = partNumbers.get(part);
  if (number === undefined) {
    lastNumber += 1;
    number = lastNumber;
    partNumbers.set(part, number);
  }
  return `${number}|${thickness}|${JSON.stringify(placement)}`;
}

/** What went into the model of a part, and the model and the box in the world made of it. */
interface MadePart {
  readonly key: string;
  readonly front: readonly PlateMark[];
  readonly back: readonly PlateMark[] | null;
  readonly made: ModelPart;
  readonly box: { readonly min: Vector; readonly max: Vector };
}

/**
 * The model of each part as last made, by the part, which the parts of the laser keep
 * while its outline doesn't change: made again only where its place, the thickness or
 * the marks of its plates changed, so that an edit of a large design costs the parts
 * that it changed.
 */
const madeParts = new WeakMap<SolidPart, MadePart>();

/** The model of a part where it lies, and its box in the world. */
function madePart(
  document: Document,
  chosen: ChosenPart,
  thickness: number,
  on: string | null,
): MadePart {
  const { part, placement } = chosen;
  const back = placement.back;
  const shape = partKey(part, placement, thickness);
  const key = `${shape}|${on}|${back ? plateCornerOf(document, back.plate) : ""}`;
  const front = plateMarks(document, part.plate);
  const backMarks = back ? plateMarks(document, back.plate) : null;
  const last = madeParts.get(part);
  if (
    last &&
    last.key === key &&
    last.front === front &&
    last.back === backMarks
  ) {
    return last;
  }
  const lines = linesOf(part);
  const backLayers = back
    ? faceLayers(document, backArea(document, part, back))
    : null;
  const made: MadePart = {
    key,
    front,
    back: backMarks,
    made: {
      id: part.id,
      key: shape,
      form: lines.form,
      name: part.name,
      width: part.box.width,
      height: part.box.height,
      outline: lines.outline,
      holes: lines.holes,
      frame: frameOf(placement),
      facing: placement.facing,
      ...(placement.thickness === undefined
        ? {}
        : { thickness: placement.thickness }),
      front: faceLayers(document, frontArea(part)),
      back: back && backLayers ? { layers: backLayers, flip: back.flip } : null,
      on,
    },
    box: placedBox(part, placement, thickness),
  };
  madeParts.set(part, made);
  return made;
}

/** How the model looks made of the material of the design. */
function modelLook(document: Document): ModelLook {
  const { wood: sheet, edge, clear } = productLook(document);
  return { sheet, edge, clear };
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
  // Made of its material, its engravings are in the colours of the burn.
  const own = documentMaterial(document) !== null;
  const shown = own ? productDocument(document) : document;
  const made = chosen.map((each) => {
    const on = each.placement.on;
    return madePart(
      shown,
      each,
      thickness,
      on !== undefined && on !== each.part.id && ids.has(on) ? on : null,
    );
  });
  const joints = Object.entries(document.assembly?.joints ?? {})
    .filter(
      ([, joint]) =>
        ids.has(joint.part) && (joint.base === null || ids.has(joint.base)),
    )
    .map(([name, joint]) => ({ name, ...joint }));
  const min = [0, 0, 0];
  const max = [0, 0, 0];
  made.forEach(({ box }, at) => {
    for (const axis of [0, 1, 2]) {
      const [low, high] = [box.min[axis] as number, box.max[axis] as number];
      min[axis] = at === 0 ? low : Math.min(min[axis] as number, low);
      max[axis] = at === 0 ? high : Math.max(max[axis] as number, high);
    }
  });
  return {
    parts: made.map((each) => each.made),
    joints,
    thickness,
    thicknessKnown: said !== null,
    assembled: Object.keys(document.assembly?.parts ?? {}).length > 0,
    ...(own ? { look: modelLook(document) } : {}),
    min: min as unknown as Vector,
    max: max as unknown as Vector,
  };
}

/** How many parts of the model are how thick, where not all are as thick as the material. */
function sheetCounts(model: SolidModel): { mm: number; parts: number }[] {
  const counts = new Map<number, number>();
  for (const part of model.parts) {
    const mm = thickOf(part, model.thickness);
    counts.set(mm, (counts.get(mm) ?? 0) + 1);
  }
  return [...counts]
    .sort(([a], [b]) => a - b)
    .map(([mm, parts]) => ({ mm, parts }));
}

/** A number of mm to a tenth. */
function tenth(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * What the user sees of the model, for the agent: how many parts, how large, whether
 * they are assembled, how many are how thick where they aren't all alike, each face with
 * marks and which way it faces, and the joints that the user can move, each with the parts that it moves, those of the joints on it too.
 */
export function modelReport(model: SolidModel) {
  const names = new Map(model.parts.map((part) => [part.id, part.name]));
  // What each part goes along with, as the view moves it: the part that its own joint
  // moves it on, as the discs of a lock on the side plate that stands on the lid, else
  // the part that it is glued on.
  const joined = new Map(model.joints.map(({ part, base }) => [part, base]));
  const moved = (id: string): string[] => {
    const found = new Set([id]);
    for (let size = 0; size < found.size; ) {
      size = found.size;
      for (const part of model.parts) {
        const base = joined.has(part.id) ? joined.get(part.id) : part.on;
        if (base && found.has(base)) {
          found.add(part.id);
        }
      }
    }
    return [...found].map((each) => names.get(each) as string);
  };
  return {
    parts: model.parts.length,
    assembled: model.assembled,
    size: model.max.map((value, axis) =>
      tenth(value - (model.min[axis] as number)),
    ),
    thickness: model.thickness,
    thicknessKnown: model.thicknessKnown,
    ...(model.parts.some((part) => part.thickness !== undefined)
      ? { sheets: sheetCounts(model) }
      : {}),
    marked: model.parts.flatMap((part) => {
      // A tilted part faces its way no longer straight: the normal says where it looks.
      const normal = part.frame.normal;
      const tilted = normal.some((value) => ![-1, 0, 1].includes(value));
      const look = (sign: number) =>
        tilted
          ? {
              normal: normal.map(
                (value) => Math.round(sign * value * 1000) / 1000 + 0,
              ),
            }
          : {};
      return [
        ...(part.front
          ? [
              {
                part: part.name,
                face: "laser side",
                facing: part.facing,
                ...look(1),
              },
            ]
          : []),
        ...(part.back
          ? [
              {
                part: part.name,
                face: "back",
                facing: OPPOSITE[part.facing],
                ...look(-1),
              },
            ]
          : []),
      ];
    }),
    joints: model.joints.map((joint) => ({
      name: joint.name,
      kind: joint.kind,
      min: joint.min,
      max: joint.max,
      moves: moved(joint.part),
    })),
  };
}

/**
 * The print passes of the pictures of a document: which picture lies on the O1, the
 * prints of a plate one after the other, and the document of each print, as the export
 * opens each in xTool Studio of its own (print-passes.ts has the passes themselves).
 */
import { isO1 } from "./machines.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Picture,
  plateArtboard,
  plateAt,
} from "./model.ts";
import type { Point } from "./path-data.ts";
import type { PrintPass, PrintPasses } from "./print-passes.ts";

/** The passes of a picture, or none. */
export function passesOf(
  object: DrawObject | undefined,
): PrintPasses | undefined {
  return object?.kind === "image" ? object.passes : undefined;
}

/** The middle of an object's box on the canvas, by its transform. */
function middleOf(picture: Picture): Point {
  const [a, b, c, d, e, f] = picture.transform;
  const [x, y] = [picture.width / 2, picture.height / 2];
  return [a * x + c * y + e, b * x + d * y + f];
}

/** The machine of the plate that a picture lies on, by its middle; undefined where the plate names none. */
export function pictureMachine(
  document: Document,
  picture: Picture,
): string | undefined {
  const [x, y] = middleOf(picture);
  return plateArtboard(document, plateAt(document, x, y)).machine;
}

/** Whether a picture lies on a plate of the O1, by its middle. */
export function onO1Plate(document: Document, picture: Picture): boolean {
  return isO1(pictureMachine(document, picture));
}

/**
 * The picture of a call or of the selection: a picture itself, or a group that holds
 * exactly one picture; a DocumentError that says why for anything else.
 */
export function passPicture(document: Document, id: Id): Picture {
  const object = document.objects[id];
  if (object?.kind === "image") {
    return object;
  }
  const grouped = Object.values(document.objects).filter(
    (each): each is Picture => each.kind === "image" && each.group === id,
  );
  if (grouped.length === 1) {
    return grouped[0] as Picture;
  }
  throw new DocumentError(
    object
      ? `${object.name} is no picture; only a picture, or a group around one, has print passes.`
      : `The group ${id} holds ${grouped.length} pictures; name the one that has the print passes.`,
  );
}

/** The depth map of a picture that its relief prints from: the newest made of it, or none. */
export function depthMapOf(
  document: Document,
  picture: Picture,
): Picture | undefined {
  return Object.values(document.objects)
    .filter(
      (each): each is Picture =>
        each.kind === "image" && each.depth?.from === picture.id,
    )
    .at(-1);
}

/** One print of a plate: which pass it is, counted from 0, and the passes it prints. */
export interface PlatePass {
  readonly at: number;
  /** Each picture that prints in it, with its pass. */
  readonly pictures: readonly { readonly id: Id; readonly pass: PrintPass }[];
}

/**
 * The prints of a document, such as of a plate, in the order they go: the first with
 * everything that has no passes, each after it with the passes of that number of the
 * pictures that have them; a pass that is hidden prints in none. A document without
 * passes has one print, as before.
 */
export function platePasses(document: Document): PlatePass[] {
  const pictures = document.layers
    .filter((layer) => layer.visible)
    .flatMap((layer) => layer.objects)
    .map((id) => document.objects[id] as DrawObject)
    .filter((object): object is Picture => object.kind === "image")
    .filter((picture) => picture.passes !== undefined);
  const count = Math.max(
    1,
    ...pictures.map((picture) => (picture.passes as PrintPasses).passes.length),
  );
  return Array.from({ length: count }, (_, at) => ({
    at,
    pictures: pictures.flatMap((picture) => {
      const pass = (picture.passes as PrintPasses).passes[at];
      return pass && !pass.hidden ? [{ id: picture.id, pass }] : [];
    }),
  })).filter((each) => each.at === 0 || each.pictures.length > 0);
}

/** Whether a document has print passes at all. */
export function hasPasses(document: Document): boolean {
  return Object.values(document.objects).some(
    (object) => object.kind === "image" && object.passes !== undefined,
  );
}

/**
 * The document of one print of a plate: the pictures of its passes made by `made`, such
 * as with their masks, the others of the plate in the first print alone; the depth maps
 * that a relief prints from print in none, as the relief takes them.
 */
export function passDocument(
  document: Document,
  print: PlatePass,
  made: ReadonlyMap<Id, string>,
): Document {
  const printing = new Map(print.pictures.map((each) => [each.id, each.pass]));
  const depths = new Set(
    Object.values(document.objects).flatMap((object) =>
      object.kind === "image" &&
      object.passes?.passes.some((pass) => pass.ink === "relief")
        ? [depthMapOf(document, object)?.id ?? ""]
        : [],
    ),
  );
  const kept = (object: DrawObject) =>
    !depths.has(object.id) &&
    (printing.has(object.id) ||
      (print.at === 0 && (object.kind !== "image" || !object.passes)));
  const objects = Object.fromEntries(
    Object.entries(document.objects).flatMap(([id, object]) => {
      if (!kept(object)) {
        return [];
      }
      if (object.kind !== "image" || !printing.has(id)) {
        return [[id, object]];
      }
      const {
        passes: _passes,
        original: _original,
        unscaled: _unscaled,
        ...rest
      } = object;
      return [[id, { ...rest, src: made.get(id) ?? object.src }]];
    }),
  );
  return {
    ...document,
    layers: document.layers.map((layer) => ({
      ...layer,
      objects: layer.objects.filter((id) => id in objects),
    })),
    objects,
  };
}

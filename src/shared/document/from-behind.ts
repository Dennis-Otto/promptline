/**
 * What is engraved on the back of a clear sheet and read through it has to be mirrored,
 * which one easily sees only on the finished piece. Whether a sheet is clear, and which
 * side is engraved, no drawing says, so this only finds where the question is worth a
 * word; nothing is mirrored by itself. A drawing that was mirrored for it shows its
 * front in the pictures of the product, as the customer sees it.
 */
import { mayBeClear } from "./clear-material.ts";
import { isRotary } from "./cup.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Process,
  plateArtboard,
  plateLeft,
} from "./model.ts";
import { plateOf } from "./plate-objects.ts";

/** The work that writes letters onto a sheet rather than cutting them out. */
const WRITES: ReadonlySet<Process> = new Set<Process>([
  "engrave-vector",
  "engrave-raster",
  "score",
]);

/**
 * Which way round each text lies that is written onto a flat sheet that may be clear:
 * whether it reads from the front as it is drawn. Not round a cup, whose outside is
 * engraved, nor inside a crystal.
 */
function readsRight(document: Document, chosen: ReadonlySet<Id>): boolean[] {
  const { artboard, material, layers, objects } = document;
  if (
    !mayBeClear(material?.name) ||
    artboard.cup ||
    artboard.crystal ||
    isRotary(artboard.machine)
  ) {
    return [];
  }
  return layers.flatMap((layer) =>
    layer.visible
      ? layer.objects.flatMap((id) => {
          const object = objects[id];
          if (
            object?.kind !== "text" ||
            object.helper ||
            (chosen.size > 0 && !chosen.has(id)) ||
            !WRITES.has(object.process ?? layer.process)
          ) {
            return [];
          }
          const [a, b, c, d] = object.transform;
          return [a * d - b * c > 0];
        })
      : [],
  );
}

/**
 * Whether the texts of a drawing, or those of a selection, may have to be mirrored: some
 * are engraved the right way round on a flat sheet that may be clear.
 */
export function mayNeedMirror(
  document: Document,
  selection: readonly Id[] = [],
): boolean {
  return readsRight(document, new Set(selection)).includes(true);
}

/** Each drawing turned over, by the drawing, so that what is worked out for it is kept. */
const turned = new WeakMap<Document, Document>();

/** A drawing with what lies on each plate turned over side to side about the middle of the plate. */
function turnedOver(document: Document): Document {
  const known = turned.get(document);
  if (known) {
    return known;
  }
  const over = (object: DrawObject): DrawObject => {
    const plate = plateOf(document, object.id);
    const across =
      2 * plateLeft(document, plate) + plateArtboard(document, plate).width;
    const [a, b, c, d, e, f] = object.transform;
    // Minus nought turns into nought, which reads alike.
    return { ...object, transform: [0 - a, b, 0 - c, d, across - e, f] };
  };
  const made: Document = {
    ...document,
    objects: Object.fromEntries(
      Object.entries(document.objects).map(([id, object]) => [
        id,
        over(object),
      ]),
    ),
  };
  turned.set(document, made);
  return made;
}

/**
 * A drawing as one sees what is made of it from the front: turned over where it is
 * mirrored for an engraving from behind, as the user says, else as all of its texts on
 * a clear sheet say, which read backward then; the drawing itself where not.
 */
export function fromTheFront(document: Document, behind?: boolean): Document {
  const reads = behind === undefined ? readsRight(document, new Set()) : [];
  return (behind ?? (reads.length > 0 && !reads.includes(true)))
    ? turnedOver(document)
    : document;
}

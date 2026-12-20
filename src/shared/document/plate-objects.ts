/**
 * Where the objects of a drawing lie among its plates, as plain functions that need
 * only the model and the boxes of the objects, so that the plates, their sides and the
 * check take them without importing each other.
 */
import { boxSeen } from "./check.ts";
import { type Document, type Id, plateAt } from "./model.ts";

/**
 * The plate, counted from 0, that an object lies on, by the middle of its box; by its
 * origin where it has no box yet, as a text before its letters are drawn.
 */
export function plateOf(document: Document, id: Id): number {
  const object = document.objects[id];
  if (!object) {
    return 0;
  }
  const box = boxSeen(object);
  return box
    ? plateAt(document, box.x + box.width / 2, box.y + box.height / 2)
    : plateAt(
        document,
        object.transform[4] as number,
        object.transform[5] as number,
      );
}

/** Where the objects of a document lie among its plates. */
interface PlateIndex {
  /** The objects of each plate, from the bottom layer to the top. */
  readonly lists: ReadonlyMap<number, readonly Id[]>;
  /** The objects of each plate on each layer, by the place of the layer: none for a layer that holds none of them. */
  readonly layers: ReadonlyMap<number, readonly (readonly Id[] | undefined)[]>;
  /** The objects of each plate in the order of the keys of the document's objects, each once. */
  readonly keyed: ReadonlyMap<number, readonly Id[]>;
}

/**
 * The objects of each plate of a document, by the document: the plates, the price and
 * the count of the plates ask for every plate of the same document, each of which
 * would else look at every object of the drawing.
 */
const plateIndexes = new WeakMap<Document, PlateIndex>();

/**
 * Where the objects of a document lie among its plates, in one pass over its layers.
 * The drafts B and C of variants beside the artboard lie on none: they are choices, not
 * parts to make.
 */
export function plateIndex(document: Document): PlateIndex {
  const known = plateIndexes.get(document);
  if (known) {
    return known;
  }
  const lists = new Map<number, Id[]>();
  const layers = new Map<number, Id[][]>();
  // The plate of each object on a layer, which the keys of the objects are read by.
  const plates = new Map<Id, number>();
  document.layers.forEach((layer, place) => {
    for (const id of layer.objects) {
      const variant = document.objects[id]?.variant;
      if (!variant || variant === "A") {
        const plate = plateOf(document, id);
        plates.set(id, plate);
        const list = lists.get(plate);
        if (list) {
          list.push(id);
        } else {
          lists.set(plate, [id]);
        }
        const onLayers = layers.get(plate) ?? [];
        layers.set(plate, onLayers);
        const mine = onLayers[place] ?? [];
        onLayers[place] = mine;
        mine.push(id);
      }
    }
  });
  const keyed = new Map<number, Id[]>();
  for (const id of Object.keys(document.objects)) {
    const plate = plates.get(id);
    if (plate !== undefined) {
      const list = keyed.get(plate);
      if (list) {
        list.push(id);
      } else {
        keyed.set(plate, [id]);
      }
    }
  }
  const index = { lists, layers, keyed };
  plateIndexes.set(document, index);
  return index;
}

/**
 * The objects that lie on a plate, from the bottom layer to the top. The drafts B and C
 * of variants beside the artboard lie on none: they are choices, not parts to make.
 */
export function plateObjects(document: Document, at: number): Id[] {
  // A copy, as a caller may change the list it gets.
  return [...(plateIndex(document).lists.get(at) ?? [])];
}

/** How many objects lie on a plate, as plateObjects counts them. */
export function plateCount(document: Document, at: number): number {
  return plateIndex(document).lists.get(at)?.length ?? 0;
}

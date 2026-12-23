/**
 * A step made one operation after the other, each for the document as the ones before
 * leave it, such as an object with the next free id on top of its layer. One draft takes
 * them all, so that the time of a step of thousands of objects grows with their number:
 * applied each on its own, every one of them copied the record of all objects, and each
 * id was looked for from 1.
 */
import type { Document, Id, Layer } from "./model.ts";
import { goneIds } from "./named-ids.ts";
import { Draft, type Operation } from "./operations.ts";

/** A document that grows by operations, and the operations that it took. */
export interface Running {
  readonly operations: Operation[];
  /** Applies an operation and keeps it, or throws a DocumentError and changes nothing. */
  readonly run: (operation: Operation) => void;
  /**
   * The document so far, which stays as it is. The operation after it copies the record
   * of all objects again, so what a loop looks at for each object is below instead.
   */
  readonly document: () => Document;
  /** The layers so far, for a look at them alone: the next operation may change them. */
  readonly layers: () => readonly Layer[];
  /** How many objects a layer holds so far, which is the place of the next on top of it. */
  readonly end: (layer: Id) => number;
  /** The next free id of a kind, as newId finds it in the document so far. */
  readonly newId: (prefix: string) => Id;
}

/** A document to grow by operations. */
export function running(start: Document): Running {
  const draft = new Draft(start);
  const operations: Operation[] = [];
  const layers = () => draft.now.layers;
  const gone = goneIds(start);
  const taken = (id: Id) =>
    gone.has(id) ||
    Boolean(draft.now.objects[id] || draft.now.groups?.[id]) ||
    layers().some((layer) => layer.id === id);
  // The number to look on from for each kind of id: every one below it is taken, but
  // for those of the objects, the groups and the layers taken away since.
  const numbers = new Map<string, number>();
  const freed = new Map<string, Set<number>>();
  return {
    operations,
    run(operation) {
      draft.apply(operation);
      operations.push(operation);
      if (
        operation.type === "remove-object" ||
        operation.type === "remove-group" ||
        operation.type === "remove-layer"
      ) {
        const [, prefix = "", digits] =
          /^(.+)-([1-9]\d*)$/.exec(operation.id) ?? [];
        const number = Number(digits);
        if (number < (numbers.get(prefix) ?? 1)) {
          freed.set(prefix, (freed.get(prefix) ?? new Set()).add(number));
        }
      }
    },
    document: () => draft.done(),
    layers,
    end: (id) =>
      (layers().find((layer) => layer.id === id) as Layer).objects.length,
    newId(prefix) {
      let number = numbers.get(prefix) ?? 1;
      while (taken(`${prefix}-${number}`)) {
        number += 1;
      }
      numbers.set(prefix, number);
      const again = freed.get(prefix) ?? new Set<number>();
      for (const each of again) {
        if (taken(`${prefix}-${each}`)) {
          again.delete(each);
        } else {
          number = Math.min(number, each);
        }
      }
      return `${prefix}-${number}`;
    },
  };
}

/**
 * The ids of a step that adds many objects: each as newId gives it once the ones before
 * it are in the document, without putting them there. A search from 1 for each of
 * thousands of copies, on a document that each copy made anew, took the window seconds.
 */
import type { Document, Id } from "./model.ts";
import { goneIds } from "./named-ids.ts";

/** Gives the ids of a step, and takes note of the objects that the step takes away. */
export interface NewIds {
  /**
   * The next id for an object, a group or a layer of a kind, as newId would give it. A
   * step that only adds takes this alone: `const { next } = newIds(document)`.
   */
  readonly next: (prefix: string) => Id;
  /** Tells that the step took an object or a group of the document away, whose id is free again. */
  readonly free: (id: Id) => void;
}

/** The new ids of a step on a document. */
export function newIds(document: Document): NewIds {
  // The layers, and what something still names though it is gone: never free here.
  const others = new Set(goneIds(document));
  for (const { id } of document.layers) {
    others.add(id);
  }
  const gone = new Set<Id>();
  const taken = (id: Id) =>
    others.has(id) ||
    (!gone.has(id) && Boolean(document.objects[id] || document.groups?.[id]));
  // The number to look on from for each kind: every one below it is taken, but for
  // those that the step freed since.
  const numbers = new Map<string, number>();
  const freed = new Map<string, number[]>();
  return {
    next(prefix) {
      const again = freed.get(prefix)?.shift();
      if (again !== undefined) {
        return `${prefix}-${again}`;
      }
      let number = numbers.get(prefix) ?? 1;
      while (taken(`${prefix}-${number}`)) {
        number += 1;
      }
      numbers.set(prefix, number + 1);
      return `${prefix}-${number}`;
    },
    free(id) {
      gone.add(id);
      const [, prefix = "", digits] = /^(.+)-([1-9]\d*)$/.exec(id) ?? [];
      const number = Number(digits);
      if (number < (numbers.get(prefix) ?? 1)) {
        const list = freed.get(prefix) ?? [];
        freed.set(prefix, list);
        // The smallest first, as newId finds it, and each once, however often it is told.
        const at = list.findIndex((each) => each >= number);
        if (at < 0) {
          list.push(number);
        } else if (list[at] !== number) {
          list.splice(at, 0, number);
        }
      }
    },
  };
}

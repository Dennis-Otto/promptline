/**
 * Where a record of the objects came from: a run of operations copies the record of
 * the document it changes once and tells here which ids it changed, so that what each
 * step asks of a drawing of ten thousand objects, as which of them follow a side, which
 * texts run along a curve or what to send a window, looks at those few ids rather than
 * at all of them again.
 */
import type { DrawObject, Id } from "./model.ts";

/** A record of the objects of a document, by their ids. */
export type Objects = Readonly<Record<Id, DrawObject>>;

/** How a record was made from another. */
export interface Lineage {
  /** The record it was copied from. */
  readonly from: Objects;
  /** The ids that were put or taken away since, in the order of their first change. */
  readonly changed: ReadonlySet<Id>;
  /**
   * Whether an id took another place in the order of the record than the one an object
   * added takes at the end, as one taken away and added again, or a number as an id,
   * which a record keeps before all others.
   */
  readonly reordered: boolean;
}

const lineages = new WeakMap<Objects, Lineage>();

/** How many copies back a record is looked for, beyond which it counts as unknown. */
const MOST_LINKS = 16;

/**
 * Tells how a record was made from another, which neither is changed again. A record
 * keeps the records it was made from so many copies back, no more: the oldest of them
 * lets go of the one before it, which goes once nothing else keeps it.
 */
export function derived(
  objects: Objects,
  from: Objects,
  changed: ReadonlySet<Id>,
  reordered: boolean,
): void {
  lineages.set(objects, { from, changed, reordered });
  let record = objects;
  for (let link = 0; link < MOST_LINKS; link += 1) {
    const lineage = lineages.get(record);
    if (!lineage) {
      return;
    }
    record = lineage.from;
  }
  lineages.delete(record);
}

/** Whether a record keeps an id ahead of the others, as a number. */
export function aheadInOrder(id: Id): boolean {
  return /^(0|[1-9]\d{0,8})$/.test(id);
}

/**
 * The links from a record back to an earlier one, the oldest first, or null where the
 * earlier one isn't among the records it was made from or the order changed on the way.
 */
function linksTo(
  objects: Objects,
  found: (record: Objects) => boolean,
): { start: Objects; links: [Objects, Lineage][] } | null {
  const links: [Objects, Lineage][] = [];
  let record = objects;
  while (!found(record)) {
    const lineage = lineages.get(record);
    if (!lineage || lineage.reordered) {
      return null;
    }
    links.push([record, lineage]);
    record = lineage.from;
  }
  links.reverse();
  return { start: record, links };
}

/**
 * The ids changed from one record to a later one made from it, in the order of their
 * first change; null where the later one wasn't made from it by runs of operations
 * that keep the order of the objects, which a caller then compares whole.
 */
export function changedSince(before: Objects, after: Objects): Id[] | null {
  const way = linksTo(after, (record) => record === before);
  if (!way) {
    return null;
  }
  const ids = new Set<Id>();
  for (const [record, lineage] of way.links) {
    const from = lineage.from;
    for (const id of lineage.changed) {
      // One added again that a copy before took away stands at the end now, and the
      // order of the record changed.
      if (
        ids.has(id) &&
        !Object.hasOwn(from, id) &&
        Object.hasOwn(record, id)
      ) {
        return null;
      }
      ids.add(id);
    }
  }
  return [...ids];
}

/**
 * The ids of the objects that pass a test, in the order of the record, kept for each
 * record: a record made from one whose ids are known looks only at the ids changed
 * since, and the test passes an object by what it holds, the same for the same object.
 */
export function objectIndex(
  test: (object: DrawObject) => boolean,
): (objects: Objects) => readonly Id[] {
  const known = new WeakMap<Objects, readonly Id[]>();
  const whole = (objects: Objects): readonly Id[] => {
    const ids: Id[] = [];
    for (const id of Object.keys(objects)) {
      if (test(objects[id] as DrawObject)) {
        ids.push(id);
      }
    }
    return ids;
  };
  return (objects) => {
    const kept = known.get(objects);
    if (kept) {
      return kept;
    }
    const way = linksTo(objects, (record) => known.has(record));
    let ids: readonly Id[] | null = way
      ? (known.get(way.start) as readonly Id[])
      : null;
    for (const [record, lineage] of way?.links ?? []) {
      ids = ids && step(ids, record, lineage, test);
    }
    const found = ids ?? whole(objects);
    known.set(objects, found);
    return found;
  };
}

/**
 * The ids that pass in a record from those of the record it was made from; null where
 * an object that was there before passes now, whose place among them only the whole
 * record tells.
 */
function step(
  ids: readonly Id[],
  objects: Objects,
  lineage: Lineage,
  test: (object: DrawObject) => boolean,
): Id[] | null {
  const passes = (id: Id) =>
    Object.hasOwn(objects, id) && test(objects[id] as DrawObject);
  const next = ids.filter((id) => !lineage.changed.has(id) || passes(id));
  const was = new Set(ids);
  const from = lineage.from;
  for (const id of lineage.changed) {
    if (was.has(id) || !passes(id)) {
      continue;
    }
    if (Object.hasOwn(from, id)) {
      return null;
    }
    next.push(id);
  }
  return next;
}

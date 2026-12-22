/**
 * What the views of the steps of a guide say about the steps themselves, as someone
 * who builds the piece would check them: which parts each step puts on and how many of
 * each, the parts that no step puts on and those that a picture shows in place before
 * the step that puts them on, and the new parts that nothing holds yet, with the part
 * placed later that holds them, as the outer ring of a wheel holds only once its tyre
 * goes on. By the parts that touch, as contact.ts finds them.
 *
 * Plain functions, which make_assembly_guide and the tests take.
 */
import type { Contact } from "./contact.ts";

/**
 * A view of a step by the places of its parts in the order, counted from 1: the new
 * ones, how many show, and whether they come lifted out of their places; a view that
 * shows them in place may show parts put on before, as one that looks at them again.
 */
export interface StepView {
  readonly focus: readonly number[];
  readonly shown: number;
  readonly lifted?: boolean;
}

/** The ids of the new parts of a view, in the order of its focus, those that the order has. */
export function newParts(
  order: readonly string[],
  view: StepView,
): readonly string[] {
  return [
    ...new Set(
      view.focus.flatMap((place) => {
        const id = order[place - 1];
        return id === undefined ? [] : [id];
      }),
    ),
  ];
}

/** The letters of parts with how many of each, in the order that they first come; parts without a letter left out. */
export function stepLetters(
  ids: readonly string[],
  letterOf: ReadonlyMap<string, string>,
): { readonly letter: string; readonly count: number }[] {
  const counts = new Map<string, number>();
  for (const id of ids) {
    const letter = letterOf.get(id);
    if (letter !== undefined) {
      counts.set(letter, (counts.get(letter) ?? 0) + 1);
    }
  }
  return [...counts].map(([letter, count]) => ({ letter, count }));
}

/**
 * Where the views of the steps disagree with the order of the parts: the parts that no
 * view puts on, in their order, and for each view that lifts its new parts those that a
 * view before it shows already, with the first such view, both counted from 0. A step
 * without a view is null.
 */
export function orderGaps(
  order: readonly string[],
  views: readonly (StepView | null)[],
): {
  readonly unput: readonly string[];
  readonly again: readonly {
    readonly step: number;
    readonly ids: readonly string[];
    readonly before: number;
  }[];
} {
  const put = new Set<string>();
  const shownBy = new Map<string, number>();
  const again: { step: number; ids: string[]; before: number }[] = [];
  views.forEach((view, step) => {
    if (!view) {
      return;
    }
    const ids = newParts(order, view);
    const shown =
      view.lifted === false ? [] : ids.filter((id) => shownBy.has(id));
    if (shown.length > 0) {
      again.push({
        step,
        ids: shown,
        before: Math.min(...shown.map((id) => shownBy.get(id) as number)),
      });
    }
    for (const id of ids) {
      put.add(id);
    }
    for (const id of order.slice(0, view.shown)) {
      if (!shownBy.has(id)) {
        shownBy.set(id, step);
      }
    }
  });
  return { unput: order.filter((id) => !put.has(id)), again };
}

/**
 * Parts that come one after another, and which of them hold: one of the first parts of
 * the piece, which lie where one lays them, one on the floor, and one that touches a
 * part that holds, which makes those hold that wait on it.
 */
function growing(
  first: ReadonlySet<string>,
  floor: (id: string) => boolean,
  touch: (one: string, other: string) => boolean,
): { readonly add: (id: string) => void; readonly held: ReadonlySet<string> } {
  const held = new Set<string>();
  const loose = new Set<string>();
  return {
    held,
    add: (id) => {
      if (
        !(
          first.has(id) ||
          floor(id) ||
          [...held].some((other) => touch(id, other))
        )
      ) {
        loose.add(id);
        return;
      }
      const reached = [id];
      for (const next of reached) {
        held.add(next);
        for (const each of loose) {
          if (touch(next, each)) {
            loose.delete(each);
            reached.push(each);
          }
        }
      }
    },
  };
}

/**
 * The new parts of a view that nothing holds yet, as the hinges of a door before the
 * wall that takes them: that no row of parts that touch joins to the floor or to the
 * parts that the first step puts on, `first` of the order. They come in groups, each
 * with the first part placed after those shown that makes them hold, or null where
 * none does and not even a box meets theirs, also once all the parts are on. A part
 * that only its box joins to the others, as one with more play than parts that touch
 * have, is left out: nobody knows what holds it.
 */
export function unheldParts(
  order: readonly string[],
  view: StepView,
  first: number,
  contact: Contact,
): { readonly ids: readonly string[]; readonly by: string | null }[] {
  const base = new Set(order.slice(0, first));
  const sure = growing(base, contact.floor, contact.touches);
  for (const id of order.slice(0, view.shown)) {
    sure.add(id);
  }
  const loose = newParts(order, view).filter((id) => !sure.held.has(id));
  if (loose.length === 0) {
    return [];
  }
  const groups = new Map<string | null, string[]>();
  const waiting = new Set(loose);
  for (const id of order.slice(view.shown)) {
    sure.add(id);
    const now = [...waiting].filter((each) => sure.held.has(each));
    if (now.length > 0) {
      groups.set(id, now);
      for (const each of now) {
        waiting.delete(each);
      }
    }
  }
  const boxed = growing(base, contact.floor, contact.near);
  for (const id of order) {
    boxed.add(id);
  }
  const apart = [...waiting].filter((id) => !boxed.held.has(id));
  return [...groups, ...(apart.length > 0 ? [[null, apart] as const] : [])].map(
    ([by, ids]) => ({ ids, by }),
  );
}

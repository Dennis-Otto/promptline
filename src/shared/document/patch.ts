/**
 * What changed between two documents of a history, which the main process sends the
 * window after a step in place of the whole document: the objects that the step added
 * or changed, the ids of those it removed, and the other fields that it changed. A
 * step of one object among thousands sends one object, and the window keeps every
 * object that the step left alone as the same object, with all that it worked out
 * about it, such as its length and its outline.
 */
import type { AsJson } from "../as-json.ts";
import { changedSince } from "./lineage.ts";
import type { Document, DrawObject, Id, Layer } from "./model.ts";
import type { OpenedAhead } from "./plates.ts";

/**
 * A list of ids by what it shares with the one before: an id stands for itself, and
 * [start, count] for that many ids of the list before from start on.
 */
export type IdRuns = readonly (Id | readonly [number, number])[];

/**
 * A layer of the document after a step, as a patch sends it: the index of the very
 * layer before that it still is; the layer whose objects are runs of those of the layer
 * before at `from`, its own id, as where the step added or took away a few of them; or
 * the layer whole.
 */
export type SentLayer =
  | number
  | {
      readonly from: number;
      readonly layer: Omit<Layer, "objects"> & { readonly objects: IdRuns };
    }
  | { readonly layer: Layer };

export interface DocumentPatch {
  /** The keys of the document after the step, in their order. */
  readonly keys: readonly string[];
  /**
   * The fields other than the objects that the step changed, by their key; the layers
   * among them only where they aren't in `layers`.
   */
  readonly fields: Readonly<Record<string, unknown>>;
  /**
   * The layers after a step that changed their list, each as SentLayer has it, in place
   * of the field: a step that added one object to a layer of 10,000 sent all the ids of
   * every layer, 111 KB at L.
   */
  readonly layers?: readonly SentLayer[];
  /** The objects that the step added or changed, each with its id. */
  readonly objects: readonly (readonly [Id, DrawObject])[];
  /** The ids of the objects that the step removed. */
  readonly removed: readonly Id[];
  /**
   * The ids of all the objects in their order, only where it isn't the order before
   * without those removed and with those added at the end.
   */
  readonly order?: readonly Id[];
  /**
   * The fields of objects of the patch that hold the very same long text as the object
   * before, as the data URL of a picture that a step moved: the patch holds them
   * empty, and the window takes them from the object it has.
   */
  readonly same?: readonly (readonly [Id, readonly string[]])[];
}

/** The fewest characters of a text that a patch sends no second time. */
export const SAME_LEAST = 4096;

/**
 * An object for a patch, its long texts that the object before holds already empty,
 * which the list of the same takes: a move of a picture of 500 PPI sent its megabytes
 * again, and a move of all pictures of a large drawing 67 MB.
 */
function sent(
  id: Id,
  object: DrawObject,
  was: DrawObject,
  same: [Id, string[]][],
): DrawObject {
  const own = object as unknown as Record<string, unknown>;
  const before = was as unknown as Record<string, unknown>;
  let fields: string[] | null = null;
  for (const key of Object.keys(own)) {
    const value = own[key];
    if (
      typeof value === "string" &&
      value.length >= SAME_LEAST &&
      before[key] === value
    ) {
      fields ??= [];
      fields.push(key);
    }
  }
  if (!fields) {
    return object;
  }
  const lean: Record<string, unknown> = { ...own };
  for (const field of fields) {
    lean[field] = "";
  }
  same.push([id, fields]);
  return lean as unknown as DrawObject;
}

/** A patch with the list of the same where it has any. */
function withSame(
  patch: DocumentPatch,
  same: readonly (readonly [Id, readonly string[]])[],
): DocumentPatch {
  return same.length > 0 ? { ...patch, same } : patch;
}

/**
 * The ids of a list as runs of the list before, where that is shorter than the list:
 * what both start and end with, and between them each id that the list before has in
 * a run of those that follow each other there. One pass over each list.
 */
export function idRuns(before: readonly Id[], after: readonly Id[]): IdRuns {
  const runs: (Id | [number, number])[] = [];
  const copy = (start: number, count: number) => {
    const last = runs.at(-1);
    if (typeof last === "object" && last[0] + last[1] === start) {
      last[1] += count;
    } else {
      runs.push([start, count]);
    }
  };
  const most = Math.min(before.length, after.length);
  let start = 0;
  while (start < most && before[start] === after[start]) {
    start += 1;
  }
  let end = 0;
  while (
    end < most - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) {
    end += 1;
  }
  if (start > 0) {
    copy(0, start);
  }
  if (start < after.length - end) {
    // Where each id between lies in the list before, also between.
    const places = new Map<Id, number>();
    for (let at = start; at < before.length - end; at += 1) {
      places.set(before[at] as Id, at);
    }
    for (let at = start; at < after.length - end; at += 1) {
      const id = after[at] as Id;
      const place = places.get(id);
      if (place === undefined) {
        runs.push(id);
      } else {
        copy(place, 1);
      }
    }
  }
  if (end > 0) {
    copy(before.length - end, end);
  }
  return runs;
}

/** The ids of a list from its runs on the list before. */
export function runIds(runs: IdRuns, before: readonly Id[]): Id[] {
  const ids: Id[] = [];
  for (const run of runs) {
    if (typeof run === "string") {
      ids.push(run);
    } else {
      for (let at = run[0]; at < run[0] + run[1]; at += 1) {
        ids.push(before[at] as Id);
      }
    }
  }
  return ids;
}

/**
 * The layers after a step as a patch sends them, where that saves any: each that is
 * still the very layer before by its index, each with the same id as one before by
 * runs of that one's ids where they are fewer than its ids, else whole; null where
 * every layer would go whole.
 */
function sentLayers(
  before: readonly Layer[],
  after: readonly Layer[],
): SentLayer[] | null {
  const places = new Map(before.map((layer, at) => [layer.id, at]));
  let saves = false;
  const sent = after.map((layer): SentLayer => {
    const from = places.get(layer.id);
    if (from === undefined) {
      return { layer };
    }
    saves = true;
    const was = before[from] as Layer;
    if (was === layer) {
      return from;
    }
    const runs = idRuns(was.objects, layer.objects);
    return runs.length < layer.objects.length
      ? { from, layer: { ...layer, objects: runs } }
      : { layer };
  });
  return saves ? sent : null;
}

/** The layers after a step from those before and the layers of its patch. */
function layersPatched(
  before: readonly Layer[],
  sent: readonly SentLayer[],
): Layer[] {
  return sent.map((each) => {
    if (typeof each === "number") {
      return before[each] as Layer;
    }
    if ("from" in each) {
      const was = before[each.from] as Layer;
      return {
        ...each.layer,
        objects: runIds(each.layer.objects, was.objects),
      };
    }
    return each.layer;
  });
}

/**
 * The keys of the fields of a document other than its objects that a patch changes,
 * in their order: its fields, and the layers where it sends them by themselves.
 */
export function changedFields(patch: DocumentPatch): string[] {
  return patch.keys.filter(
    (key) =>
      Object.hasOwn(patch.fields, key) ||
      (key === "layers" && patch.layers !== undefined),
  );
}

/**
 * What changed from one document to another, by what each holds: an object or a field
 * that is still the same value, as a history keeps all that a step leaves alone, is
 * left out.
 */
export function documentPatch(
  before: Document,
  after: Document,
): DocumentPatch {
  const keys = Object.keys(after);
  const was = before as unknown as Record<string, unknown>;
  const now = after as unknown as Record<string, unknown>;
  // The layers of a step that changed their list, by what they share with those before.
  const layers =
    after.layers !== before.layers &&
    Array.isArray(after.layers) &&
    Array.isArray(before.layers)
      ? sentLayers(before.layers, after.layers)
      : null;
  const fields = Object.fromEntries(
    keys.flatMap((key) =>
      key !== "objects" &&
      now[key] !== was[key] &&
      !(key === "layers" && layers !== null)
        ? [[key, now[key]]]
        : [],
    ),
  );
  const sentAs = layers ? { layers } : {};
  if (after.objects === before.objects) {
    return { keys, fields, ...sentAs, objects: [], removed: [] };
  }
  const old = before.objects;
  // Where steps made the record from the one before, only the ids they changed, which
  // keep the order: the time of a step of one object among ten thousand is that of one.
  const changed = changedSince(old, after.objects);
  const same: [Id, string[]][] = [];
  if (changed) {
    const objects: [Id, DrawObject][] = [];
    const removed: Id[] = [];
    for (const id of changed) {
      const object = after.objects[id] as DrawObject;
      if (!Object.hasOwn(after.objects, id)) {
        if (Object.hasOwn(old, id)) {
          removed.push(id);
        }
      } else if (!Object.hasOwn(old, id)) {
        objects.push([id, object]);
      } else if (old[id] !== object) {
        objects.push([id, sent(id, object, old[id] as DrawObject, same)]);
      }
    }
    return withSame({ keys, fields, ...sentAs, objects, removed }, same);
  }
  // Else loops of their own over the records, without the lists that entries and
  // filters make: each object is compared once.
  const order = Object.keys(after.objects);
  const objects: [Id, DrawObject][] = [];
  for (const id of order) {
    const object = after.objects[id] as DrawObject;
    if (!Object.hasOwn(old, id)) {
      objects.push([id, object]);
    } else if (old[id] !== object) {
      objects.push([id, sent(id, object, old[id] as DrawObject, same)]);
    }
  }
  // The order that the window makes of its own, which most steps keep: those that
  // stay in their order, then those added. Where those that stay come first in their
  // order, the rest of the order is those added, in theirs.
  const removed: Id[] = [];
  let at = 0;
  let kept = true;
  for (const id of Object.keys(old)) {
    if (!Object.hasOwn(after.objects, id)) {
      removed.push(id);
    } else if (kept && order[at++] !== id) {
      kept = false;
    }
  }
  return withSame(
    kept
      ? { keys, fields, ...sentAs, objects, removed }
      : { keys, fields, ...sentAs, objects, removed, order },
    same,
  );
}

/**
 * The document after a patch, from the document that it was made from: that same
 * document where the patch changes nothing.
 */
export function patched(before: Document, patch: DocumentPatch): Document {
  if (
    patch.objects.length === 0 &&
    patch.removed.length === 0 &&
    !patch.order &&
    !patch.layers &&
    Object.keys(patch.fields).length === 0 &&
    sameKeys(Object.keys(before), patch.keys)
  ) {
    return before;
  }
  const changed = new Map(patch.objects);
  // The long texts that the patch left empty, from the objects before.
  for (const [id, fields] of patch.same ?? []) {
    const whole = { ...changed.get(id) } as Record<string, unknown>;
    const own = before.objects[id] as unknown as Record<string, unknown>;
    for (const field of fields) {
      whole[field] = own[field];
    }
    changed.set(id, whole as unknown as DrawObject);
  }
  let objects = before.objects;
  if (patch.order) {
    objects = Object.fromEntries(
      patch.order.map((id) => [
        id,
        (changed.get(id) ?? before.objects[id]) as DrawObject,
      ]),
    );
  } else if (changed.size > 0 || patch.removed.length > 0) {
    const record: Record<Id, DrawObject> = { ...before.objects };
    for (const id of patch.removed) {
      delete record[id];
    }
    for (const [id, object] of changed) {
      // An id such as "__proto__" is put as an object, never as the prototype.
      Object.defineProperty(record, id, {
        value: object,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }
    objects = record;
  }
  const was = before as unknown as Record<string, unknown>;
  return Object.fromEntries(
    patch.keys.map((key) => [
      key,
      key === "objects"
        ? objects
        : key === "layers" && patch.layers
          ? layersPatched(before.layers, patch.layers)
          : Object.hasOwn(patch.fields, key)
            ? patch.fields[key]
            : was[key],
    ]),
  ) as unknown as Document;
}

/** How many tabs each end keeps the last document of, the tabs shown last. */
export const KEPT_TABS = 8;

/**
 * The last document of each of the tabs shown last, with its number, which the main
 * process keeps of what it sent a window and the window of what it got, alike: a step
 * patches the document of its tab, and a tab chosen again patches its document from
 * before, mostly with nothing, so that the window keeps it as the same document.
 */
export class KeptDocuments {
  readonly #kept = new Map<number, { document: Document; number: number }>();

  /** The document kept of a tab, with its number; a document of no tab is one of its own. */
  of(
    tab: number | undefined,
  ): { document: Document; number: number } | undefined {
    return this.#kept.get(tab ?? -1);
  }

  /** Forgets the document of a tab that closed. */
  forget(tab: number): void {
    this.#kept.delete(tab);
  }

  /** Keeps the document of a tab as its last, and forgets the tab shown longest ago. */
  keep(tab: number | undefined, document: Document, number: number): void {
    const key = tab ?? -1;
    this.#kept.delete(key);
    this.#kept.set(key, { document, number });
    for (const old of this.#kept.keys()) {
      if (this.#kept.size <= KEPT_TABS) {
        break;
      }
      this.#kept.delete(old);
    }
  }
}

/**
 * What the main process sends a window after each step: the document whole, the first
 * time and after the window asked for it, else what changed since the last one sent,
 * which the window applies to the one it has; a project that was just opened, whole as
 * its JSON, with the number of its opening. Each has a number, one more than the last,
 * and a patch names the number of the document that it changes.
 */
export type DocumentMessage = {
  readonly number: number;
  /** The tab worked on, whose document this is. */
  readonly tab?: number | undefined;
  /** The revision of its history, which changes with every step. */
  readonly revision?: number | undefined;
} & (
  | { readonly document: Document }
  | { readonly opened: OpenedJson }
  | { readonly base: number; readonly patch: DocumentPatch }
);

/**
 * What the thread that read a project just opened worked out ahead of it, by the number
 * of its opening: the boxes of its objects, then the rest, null where it couldn't.
 */
export type AheadMessage = { readonly opening: number } & (
  | { readonly boxes: Float64Array }
  | { readonly ahead: OpenedAhead | null }
);

/** A project that was just opened, as the thread that read it gave it, by the number of its opening. */
export interface OpenedJson extends AsJson {
  readonly opening: number;
}

function sameKeys(one: readonly string[], other: readonly string[]): boolean {
  return (
    one.length === other.length && one.every((key, at) => key === other[at])
  );
}

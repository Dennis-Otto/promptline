/**
 * A series on the O1's board from one round to the next: the design goes onto the blanks
 * on the board, they are printed, the next blanks are laid down and scanned, and the same
 * button is pressed again. The drawing keeps which objects are the design and which are
 * its copies, so that the next round takes the design and not every print on the board,
 * takes the copies of the round before away, which would print once more, and lays the
 * design onto its new blank as it lay on the one before: at its hole, not in the middle.
 * A copy that the user changed, such as another name on it, stays, and the answer counts
 * it. Plain functions, so that the window and the chat go on alike.
 */
import type { BedShape } from "./bed.ts";
import {
  type BoardSeries,
  type Document,
  type DrawObject,
  type Id,
  layerHolding,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { emptiedGroups } from "./refs.ts";
import { running } from "./running.ts";

/** What of an object says where it lies, what it is called and what it goes by, not what it shows. */
const APART: ReadonlySet<string> = new Set([
  "id",
  "name",
  "group",
  "transform",
  "follows",
  "centres",
  "constraints",
]);

/** The longest text of a value that goes into the look whole: a picture goes by its length and its ends. */
const LONG = 4000;

/**
 * What an object shows, as a short key, the same while nobody changes it: moved, turned
 * or scaled, it stays the same. The outline of a text comes later than the text, from its
 * font, so its words and its size stand for it.
 */
export function lookKey(object: DrawObject): string {
  const shown = JSON.stringify(object, (key, value: unknown) =>
    APART.has(key) || (key === "d" && object.kind === "text")
      ? undefined
      : typeof value === "string" && value.length > LONG
        ? `${value.length} ${value.slice(0, 200)} ${value.slice(-200)}`
        : value,
  );
  // FNV-1a over the characters, in two halves of 32 bits.
  let [one, two] = [0x811c9dc5, 0x1000193];
  for (let at = 0; at < shown.length; at += 1) {
    const code = shown.charCodeAt(at);
    one = Math.imul(one ^ code, 0x01000193);
    two = Math.imul(two ^ (code + at), 0x01000193);
  }
  return [one, two]
    .map((half) => (half >>> 0).toString(16).padStart(8, "0"))
    .join("");
}

/** What a new round takes from the one before: the design, and the drawing without its prints. */
export interface NextRound {
  /** The objects of the design to lay; those given where this is no second round. */
  readonly ids: Id[];
  /** The steps that take the prints of the round before away, and the drawing after them. */
  readonly operations: Operation[];
  readonly document: Document;
  /** How many objects of the round before went, and how many stay as somebody changed them. */
  readonly removed: number;
  readonly stayed: number;
  /** The outline of the blank on which the design itself lay, where it still lies as it did there. */
  readonly blank?: BedShape;
}

/**
 * What a run with these objects as its design is, once the drawing keeps a series: with a
 * print of the round before among them, or with the design alone, the next round of it,
 * which takes the design and takes the prints of the round before away; with none of
 * them, a series of its own, which leaves them. `anything` says that nothing was chosen,
 * so that a design that lies on another plate counts as well.
 */
export function nextRound(
  document: Document,
  ids: readonly Id[],
  anything: boolean,
): NextRound {
  const alone: NextRound = {
    ids: [...ids],
    operations: [],
    document,
    removed: 0,
    stayed: 0,
  };
  const { series } = document;
  if (!series) {
    return alone;
  }
  const design = series.design.filter((id) => document.objects[id]);
  const copies = Object.entries(series.copies).flatMap(([id, look]) => {
    const object = document.objects[id];
    return object
      ? [{ id, same: lookKey(object) === look && !lockedIn(document, object) }]
      : [];
  });
  const same = new Set(copies.filter((copy) => copy.same).map(({ id }) => id));
  const drawn = ids.filter((id) => !same.has(id));
  const own = new Set(design);
  const again =
    design.length > 0 &&
    ids.length > 0 &&
    (drawn.length === 0 ||
      drawn.some((id) => own.has(id)) ||
      (anything && drawn.length < ids.length));
  if (!again) {
    return alone;
  }
  const steps = running(document);
  for (const id of same) {
    steps.run({ type: "remove-object", id });
  }
  for (const id of emptiedGroups(document, [...same])) {
    steps.run({ type: "remove-group", id });
  }
  // The design, with what was drawn beside it since; a print that somebody changed is
  // one of a kind, which goes onto no other blank.
  const changed = new Set(
    copies.filter((copy) => !copy.same).map(({ id }) => id),
  );
  const kept = drawn.filter((id) => !changed.has(id));
  return {
    ids: kept.length > 0 ? kept : design,
    operations: [...steps.operations],
    document: steps.document(),
    removed: same.size,
    stayed: changed.size,
    ...(series.blank ? { blank: series.blank } : {}),
  };
}

/** Whether an object is locked, itself or its layer. */
function lockedIn(document: Document, object: DrawObject): boolean {
  return object.locked === true || layerHolding(document, object.id).locked;
}

/** The step that keeps a round for the next one: its design, its copies, and the blank that the design itself lies on. */
export function seriesKept(
  after: Document,
  design: readonly Id[],
  copies: readonly (readonly Id[])[],
  blank?: BedShape,
): Operation {
  const own = new Set(design);
  const series: BoardSeries = {
    design: [...design],
    copies: Object.fromEntries(
      copies
        .flat()
        .filter((id) => !own.has(id))
        .map((id) => [id, lookKey(after.objects[id] as DrawObject)]),
    ),
    ...(blank ? { blank } : {}),
  };
  return { type: "set-series", series };
}

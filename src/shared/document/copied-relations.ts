/**
 * What a copy of an object keeps of the relations of its original: a label that stays in
 * the middle of its plaque stays in the middle of the plaque's copy where both are
 * copied, and alignment marks frame the copy of the print that they lie round. The
 * history brings each object to where its relation says after every step, so a copy that
 * kept the original's relation went back onto the original; and a link left as it was
 * names an object of the original, or whatever object of another drawing has its id. One
 * place for every step that copies: duplicate and paste, repeat, the copies laid onto
 * blanks and into a jig, a series, a sticker sheet, a template and variants.
 */
import { boxSeen } from "./check.ts";
import type { SideConstraint } from "./constraints.ts";
import {
  type Centre,
  type DrawObject,
  type Follow,
  type Group,
  IDENTITY,
  type Id,
  type Matrix,
  type Text as TextObject,
} from "./model.ts";
import type { ObjectPatch } from "./operations.ts";
import { movedPath } from "./text.ts";
import { multiply } from "./transform.ts";

/** How a step copies objects, or lays a design that moves as a whole. */
export interface Copying {
  /** The copy of an object that is copied along; the object itself where a design moves; none for any other. */
  readonly copyOf: (id: Id) => Id | undefined;
  /** What lays the copies, from where their originals lie. */
  readonly matrix: Matrix;
  /**
   * Whether the copies lie where their originals do, so that a relation to an object
   * that isn't copied along holds them there. Any other lets go of it, as it would take
   * the copy back onto the original.
   */
  readonly stays: boolean;
  /**
   * Whether an object that isn't copied along is there beside the copies, so that what
   * only names it, and moves nothing, goes on naming it; every one is unless this says
   * otherwise. None is in another drawing, nor one that the step takes away.
   */
  readonly there?: (id: Id) => boolean;
}

/** The picture of a depth map whose own stayed behind; no object gets this id. */
export const LEFT_OUT: Id = "left-out";

/** The objects that relations name, by their ids, as a document keeps them. */
type Originals = Readonly<Record<Id, DrawObject>>;

/** A length to a ten-thousandth of a mm, as the transforms keep theirs. */
const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** Whether a matrix only moves, neither turning nor scaling. */
const moves = ([a, b, c, d]: Matrix) =>
  a === 1 && b === 0 && c === 0 && d === 1;

/** The middle of the box of an object where a matrix lays it; null for one without a box. */
function middleOf(object: DrawObject, matrix: Matrix) {
  const box = boxSeen({
    ...object,
    transform: multiply(matrix, object.transform),
  } as DrawObject);
  return box
    ? ([box.x + box.width / 2, box.y + box.height / 2] as const)
    : null;
}

/**
 * The relation of a copy to the centre of another copy: at the distance that the two
 * have once the matrix laid them, so that a turn or a scale takes the pair as it is.
 */
function centredOn(
  originals: Originals,
  object: DrawObject,
  centres: Centre,
  id: Id,
  matrix: Matrix,
): Centre {
  const other = moves(matrix) ? undefined : originals[centres.id];
  const there = other ? middleOf(other, matrix) : null;
  const here = there ? middleOf(object, matrix) : null;
  if (!(there && here)) {
    // Moved only, they lie to each other as they did.
    return { ...centres, id };
  }
  const [dx, dy] = [tidy(here[0] - there[0]), tidy(here[1] - there[1])];
  return { id, ...(dx ? { dx } : {}), ...(dy ? { dy } : {}) };
}

/** The relation of a copy to a side of another copy; turned over with it, its angle to the side is the other way round. */
function following(follows: Follow, id: Id, [a, b, c, d]: Matrix): Follow {
  return follows.turn !== undefined && a * d - b * c < 0
    ? { ...follows, id, turn: -follows.turn + 0 }
    : { ...follows, id };
}

/**
 * The constraints of a copy: a pin on a point of an object that is copied along holds it
 * on that one's copy; one on any other object holds its point where it lies.
 */
function repinned(
  constraints: readonly SideConstraint[],
  { copyOf, matrix: [a, b, c, d], stays }: Copying,
): SideConstraint[] {
  return constraints.map((constraint) => {
    const { on, offset, ...pin } = constraint;
    const id = on && copyOf(on.id);
    if (!on || (!id && stays)) {
      return constraint;
    }
    if (!id) {
      return pin;
    }
    return {
      ...pin,
      on: { ...on, id },
      ...(offset
        ? {
            offset: [
              a * offset[0] + c * offset[1],
              b * offset[0] + d * offset[1],
            ] as const,
          }
        : {}),
    };
  });
}

/**
 * A text without its curve. The outline of a text on a curve lies on the artboard; that
 * of any other lies at the corner of its transform, where new words are drawn too.
 */
function letGo(text: TextObject): TextObject {
  const box = boxSeen({ ...text, transform: IDENTITY });
  return box && text.d
    ? {
        ...text,
        d: movedPath(text.d, (x, y) => [x - box.x, y - box.y]),
        transform: multiply(text.transform, [1, 0, 0, 1, box.x, box.y]),
      }
    : text;
}

/**
 * An object laid by a matrix, with its relations to other objects as its copy keeps
 * them: to the copies of those copied along, and to no other, unless the copy lies where
 * its original does. The radius that a text takes from another object and the picture
 * that a depth map was made from stay as long as that one is there, as they move nothing;
 * a depth map stays one without its picture too. Its id, its name and its group are the
 * caller's.
 */
export function relatedCopy(
  originals: Originals,
  object: DrawObject,
  copying: Copying,
): DrawObject {
  const { copyOf, matrix, stays, there = () => true } = copying;
  const { follows, centres, ...plain } = object;
  const other = (id: Id) => copyOf(id) ?? (stays ? id : undefined);
  const named = (id: Id) => copyOf(id) ?? (there(id) ? id : undefined);
  const side = follows && other(follows.id);
  const centre = centres && other(centres.id);
  const copy = {
    ...plain,
    transform: multiply(matrix, object.transform),
    ...(follows && side ? { follows: following(follows, side, matrix) } : {}),
    ...(centres && centre
      ? { centres: centredOn(originals, object, centres, centre, matrix) }
      : {}),
  } as DrawObject;
  if (copy.kind === "path" && copy.constraints?.some((each) => each.on)) {
    return { ...copy, constraints: repinned(copy.constraints, copying) };
  }
  if (copy.kind === "image" && copy.depth) {
    const from = named(copy.depth.from) ?? LEFT_OUT;
    return { ...copy, depth: { ...copy.depth, from } };
  }
  if (copy.kind !== "text") {
    return copy;
  }
  const { along, arcFrom, ...loose } = copy;
  const round = arcFrom && named(arcFrom.id);
  const text: TextObject = round
    ? { ...loose, arcFrom: { ...arcFrom, id: round } }
    : loose;
  const curve = along && other(along.id);
  if (curve) {
    return { ...text, along: { ...along, id: curve } };
  }
  return along ? letGo(text) : text;
}

/**
 * An object as its copy keeps it, laid and related as relatedCopy says; without the
 * formulas of its place, which would put the copy back where the original lies, unless
 * it lies there. Its id, its name and its group are the caller's.
 */
export function copiedObject(
  originals: Originals,
  object: DrawObject,
  copying: Copying,
): DrawObject {
  const { formulas, ...copy } = relatedCopy(originals, object, copying);
  const { x: _x, y: _y, ...sized } = formulas ?? {};
  const kept = copying.stays ? (formulas ?? {}) : sized;
  return Object.keys(kept).length > 0 ? { ...copy, formulas: kept } : copy;
}

/** What relatedCopy changes of an object beside its transform. */
const RELATED = [
  "follows",
  "centres",
  "along",
  "arcFrom",
  "constraints",
  "d",
  "depth",
] as const;

/**
 * The change that lays an object itself by a matrix, related as relatedCopy says, for a
 * step that moves a design or takes a part of it away. It says each relation that the
 * object keeps too, as an object that a step only moves slides along what it follows.
 */
export function relatedPatch(
  originals: Originals,
  object: DrawObject,
  copying: Copying,
): ObjectPatch {
  const laid = relatedCopy(originals, object, copying);
  const [before, after] = [object, laid] as unknown as [
    Record<string, unknown>,
    Record<string, unknown>,
  ];
  return {
    transform: laid.transform,
    ...Object.fromEntries(
      RELATED.filter((key) => before[key] !== after[key]).map((key) => [
        key,
        after[key],
      ]),
    ),
  };
}

/**
 * A group as its copy keeps it: its dimension lines measure the copies of what they
 * measured, and its alignment marks frame the copies of what they framed. Marks whose
 * design has no copy become plain shapes, as they would align nothing. Its id and its
 * name are the caller's.
 */
export function copiedGroup(group: Group, copyOf: Copying["copyOf"]): Group {
  const { marks, measures, ...rest } = group;
  const copied = (ids: readonly Id[]) => ids.flatMap((id) => copyOf(id) ?? []);
  const frames = copied(marks?.frames ?? []);
  return {
    ...rest,
    ...(measures ? { measures: copied(measures) } : {}),
    ...(frames.length > 0 ? { marks: { frames } } : {}),
  };
}

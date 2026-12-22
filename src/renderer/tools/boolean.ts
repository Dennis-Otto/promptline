/**
 * Shapes made of shapes: the union, the difference, the intersection and the
 * exclusion of the selection, which replace it by one path, and the contour at a
 * distance around each selected shape, as a sticker needs it for its cut, which
 * comes beside it. Each is one step of the history. As plain functions, so that the
 * tests run them without a canvas; CanvasKit does the geometry.
 */
import {
  type Document,
  type DrawObject,
  IDENTITY,
  type Id,
  newId,
  stacked,
} from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import { emptiedGroups } from "../../shared/document/refs.ts";
import {
  type Bounds,
  boundsOf,
  outlinesOfData,
} from "../../shared/document/region.ts";
import { running } from "../../shared/document/running.ts";
import { withoutHoles, withoutSpecks } from "../../shared/document/subpaths.ts";
import { MIN_HOLE_AREA } from "../../shared/document/trace.ts";
import type { Edit } from "./shapes.ts";

export const BOOLEAN_OPS = [
  "union",
  "subtract",
  "intersect",
  "exclude",
] as const;
export type BooleanOp = (typeof BOOLEAN_OPS)[number];

/** The geometry that CanvasKit does, as path data in mm on the artboard. */
export interface Geometry {
  /**
   * The outline of an object on the artboard; null for one without, such as text. A
   * picture's is what it shows, its outer outline alone, or with its holes where asked.
   */
  outline(object: DrawObject, holes?: boolean): string | null;
  /** Two outlines combined; null where nothing is left. */
  combine(a: string, b: string, op: BooleanOp): string | null;
  /** The outline at a distance: outside where positive, inside where negative; null where nothing is left. */
  offset(d: string, distance: number): string | null;
  /**
   * The area that a stroke of a width along an outline covers, as a filled outline:
   * with sharp corners and flat ends as the canvas draws a stroke, or round ones.
   */
  stroke(d: string, width: number, round?: boolean): string | null;
}

/** The labels of the steps, which stay English as those of the history. */
const LABELS: Record<BooleanOp, string> = {
  union: "Unite",
  subtract: "Subtract",
  intersect: "Intersect",
  exclude: "Exclude",
};

export { stacked };

/**
 * Outlines combined by an operation, from the bottom one up; null where nothing is
 * left. Subtract takes the others, united, from the bottom one. The others combine in
 * pairs, then the pairs in pairs, which gives the shape that one after the other gives,
 * as each operation but subtract takes its shapes in any order, and is much faster for
 * many detailed shapes: each step then combines two shapes of about the same size
 * instead of one that grows with every shape.
 */
export function combined(
  outlines: readonly string[],
  op: BooleanOp,
  geometry: Geometry,
): string | null {
  if (op === "subtract") {
    const [bottom = null, ...rest] = outlines;
    const cut = combined(rest, "union", geometry);
    return bottom === null || cut === null
      ? bottom
      : geometry.combine(bottom, cut, "subtract");
  }
  // Where nothing is left of a pair, an intersection is empty; a union or an
  // exclusion is what the other pair gives.
  const pair = (a: string | null, b: string | null) =>
    a === null || b === null
      ? op === "intersect"
        ? null
        : (a ?? b)
      : geometry.combine(a, b, op);
  let level: (string | null)[] = [...outlines];
  while (level.length > 1) {
    const next: (string | null)[] = [];
    for (let at = 0; at < level.length; at += 2) {
      next.push(
        at + 1 < level.length
          ? pair(level[at] as string | null, level[at + 1] as string | null)
          : (level[at] as string | null),
      );
    }
    level = next;
  }
  return level[0] ?? null;
}

/**
 * The geometry that a combination needs, which may answer later, as the workers off
 * the page do (src/renderer/combiner.ts), or at once, as Geometry does.
 */
export interface Combining {
  outline(object: DrawObject): string | null | Promise<string | null>;
  combine(
    a: string,
    b: string,
    op: BooleanOp,
  ): string | null | Promise<string | null>;
}

/**
 * How far a combination has come: the pairs combined of all that it combines, and
 * the shapes that it has so far, from the bottom up, each of the outlines that it took
 * in, or of several where they are combined already.
 */
export interface Combined {
  readonly done: number;
  readonly total: number;
  readonly shapes: readonly string[];
}

/**
 * Outlines combined as combined() combines them, in the same pairs and so to the same
 * path, but with geometry that may answer later: each pair starts as soon as both of
 * its shapes are there, so that the workers combine the pairs of a level side by side,
 * and the pairs of the next level while the last of the level before still run. Tells
 * how far it has come at the start and after each pair.
 */
export async function combinedLive(
  outlines: readonly string[],
  op: BooleanOp,
  geometry: Pick<Combining, "combine">,
  progress: (made: Combined) => void = () => {},
): Promise<string | null> {
  // The shapes so far, by the first outline that each took in: the map keeps the
  // order in which the outlines came, as each shape keeps the key of its first.
  const shapes = new Map<number, string | null>(
    outlines.map((outline, at) => [at, outline]),
  );
  const total = Math.max(0, outlines.length - 1);
  let done = 0;
  const report = () =>
    progress({
      done,
      total,
      shapes: [...shapes.values()].filter((shape) => shape !== null),
    });
  /** A pair combined; where nothing is left of one of the two, as combined() goes on. */
  const pair = async (
    a: string | null,
    b: string | null,
    how: BooleanOp,
  ): Promise<string | null> =>
    a === null || b === null
      ? how === "intersect"
        ? null
        : (a ?? b)
      : geometry.combine(a, b, how);
  /** The outlines from the first given on, combined level by level, as combined() pairs them. */
  const reduce = (
    first: number,
    items: readonly string[],
    how: BooleanOp,
  ): Promise<string | null> => {
    type Node = { readonly at: number; readonly shape: Promise<string | null> };
    let level: Node[] = items.map((item, index) => ({
      at: first + index,
      shape: Promise.resolve(item),
    }));
    while (level.length > 1) {
      const next: Node[] = [];
      for (let index = 0; index < level.length; index += 2) {
        const left = level[index] as Node;
        const right = level[index + 1];
        next.push(
          right
            ? {
                at: left.at,
                shape: Promise.all([left.shape, right.shape]).then(
                  async ([a, b]) => {
                    const made = await pair(a, b, how);
                    done += 1;
                    shapes.set(left.at, made);
                    shapes.delete(right.at);
                    report();
                    return made;
                  },
                ),
              }
            : left,
        );
      }
      level = next;
    }
    return level[0]?.shape ?? Promise.resolve(null);
  };
  // The outlines as they come, before the first pair.
  report();
  if (op !== "subtract") {
    return reduce(0, outlines, op);
  }
  // Subtract takes the others, united, from the bottom one.
  const [bottom = null, ...rest] = outlines;
  const cut = await reduce(1, rest, "union");
  if (bottom === null || cut === null) {
    return bottom;
  }
  const made = await geometry.combine(bottom, cut, "subtract");
  done += 1;
  shapes.clear();
  shapes.set(0, made);
  report();
  return made;
}

/**
 * What a path keeps of the shape whose place it takes, beside its name, its style and
 * its process: which variant it is a draft of, its holding tabs, how it lies in a
 * crystal, and whether it is locked or only helps to draw. A path that lost its variant
 * lay beside the artboard for good, and one made of helpers was cut.
 */
export function keptOf(object: DrawObject): Partial<DrawObject> {
  return {
    ...(object.locked ? { locked: true } : {}),
    ...(object.helper ? { helper: true } : {}),
    ...(object.reserved ? { reserved: true } : {}),
    ...(object.tabs ? { tabs: object.tabs } : {}),
    ...(object.crystal ? { crystal: object.crystal } : {}),
    ...(object.variant ? { variant: object.variant } : {}),
  } as Partial<DrawObject>;
}

/**
 * What the path of a combination keeps of the bottom one of its shapes: it only helps to
 * draw, or keeps its area free, where all of them do.
 */
function keptOfAll(
  document: Document,
  order: readonly Id[],
): Partial<DrawObject> {
  const objects = order.map((id) => document.objects[id] as DrawObject);
  return keptOf({
    ...(objects[0] as DrawObject),
    helper: objects.every((object) => object.helper === true),
    reserved: objects.every((object) => object.reserved === true),
  });
}

/**
 * The step that puts the path of a combination in the place of the shapes that it
 * took in, from the bottom one up: the bottom object gives the path its layer, its
 * place in it, its name, its style and its process, and what keptOf says.
 */
export function combineStep(
  document: Document,
  order: readonly Id[],
  op: BooleanOp,
  d: string,
): Edit {
  const bottomId = order[0] as Id;
  const bottom = document.objects[bottomId] as DrawObject;
  const layer = document.layers.find((each) =>
    each.objects.includes(bottomId),
  ) as Document["layers"][number];
  // The path is the bottom shape changed: its id, name and group stay, so that what
  // names it, the chat and a group that moves as one, still finds it. A group that
  // only the other shapes were in goes with them.
  const group =
    bottom.group && document.groups?.[bottom.group] ? bottom.group : null;
  return {
    label: `${LABELS[op]} ${order.length} objects`,
    operations: [
      ...order.map((each): Operation => ({ type: "remove-object", id: each })),
      ...emptiedGroups(document, order)
        .filter((each) => each !== group)
        .map((each): Operation => ({ type: "remove-group", id: each })),
      // Last, as the window and the chat take the path from the end of the step.
      {
        type: "add-object",
        layer: layer.id,
        index: layer.objects.indexOf(bottomId),
        object: {
          id: bottomId,
          kind: "path",
          name: bottom.name,
          transform: IDENTITY,
          style: bottom.style,
          process: bottom.process,
          ...(group ? { group } : {}),
          ...keptOfAll(document, order),
          d,
        } as DrawObject,
      },
    ],
  };
}

/** How far a combination of the selection has come, with the shapes that it takes in. */
export interface CombineProgress extends Combined {
  readonly order: readonly Id[];
}

/**
 * The step that combines the selection into one path: the bottom object takes the
 * others in, or loses what they cover with subtract, and gives the path its layer,
 * its place in it, its name, its style and its process. Null for fewer than two
 * shapes, or where nothing is left. Tells how far it has come at the start and after
 * each pair.
 */
export async function booleanEdit(
  document: Document,
  ids: readonly Id[],
  op: BooleanOp,
  geometry: Combining,
  progress: (made: CombineProgress) => void = () => {},
): Promise<Edit | null> {
  // Each outline once, all asked at once, so that the workers outline side by side.
  const outlined = await Promise.all(
    stacked(document, ids).map(async (id) => ({
      id,
      d: await geometry.outline(document.objects[id] as DrawObject),
    })),
  );
  const taken = outlined.filter((each) => each.d !== null);
  if (taken.length < 2) {
    return null;
  }
  const order = taken.map((each) => each.id);
  const result = await combinedLive(
    taken.map((each) => each.d as string),
    op,
    geometry,
    (made) => progress({ ...made, order }),
  );
  return result === null ? null : combineStep(document, order, op, result);
}

/**
 * The step of a combination made again on the drawing as it is now, which changed
 * while the combination ran, such as by a move of another object: where each shape
 * that it took in is still the same, its path goes where the bottom one lies now;
 * null where one of them changed or is gone, as its path no longer fits them.
 */
export function rebasedCombine(
  edit: Edit,
  op: BooleanOp,
  before: Document,
  now: Document,
): Edit | null {
  if (now === before) {
    return edit;
  }
  // The step as combineStep makes it: the shapes removed, then the path added.
  const order = edit.operations.flatMap((operation) =>
    operation.type === "remove-object" ? [operation.id] : [],
  );
  const added = edit.operations.at(-1) as Extract<
    Operation,
    { type: "add-object" }
  >;
  const path = added.object as Extract<DrawObject, { kind: "path" }>;
  return order.every(
    (id) =>
      now.objects[id] !== undefined && now.objects[id] === before.objects[id],
  )
    ? combineStep(now, order, op, path.d)
    : null;
}

/**
 * The drawing as a combination has it so far, which the canvas shows while it runs:
 * the shapes that it took in replaced by the shapes that it has so far, in the place
 * and the style of the bottom one.
 */
export function combineLook(
  document: Document,
  order: readonly Id[],
  shapes: readonly string[],
): Document {
  const bottomId = order[0] as Id;
  const bottom = document.objects[bottomId] as DrawObject;
  const layer = document.layers.find((each) =>
    each.objects.includes(bottomId),
  ) as Document["layers"][number];
  // Nothing that the combination takes in lies below the bottom one, so the shapes
  // go where it lay.
  const index = layer.objects.indexOf(bottomId);
  const kept = keptOfAll(document, order);
  const prefix = newId(document, "combining");
  return applyAll(document, [
    ...order.map((id): Operation => ({ type: "remove-object", id })),
    ...shapes.map(
      (d, at): Operation => ({
        type: "add-object",
        layer: layer.id,
        index: index + at,
        object: {
          id: `${prefix}-${at}`,
          kind: "path",
          name: bottom.name,
          transform: IDENTITY,
          style: bottom.style,
          process: bottom.process,
          ...kept,
          d,
        } as DrawObject,
      }),
    ),
  ]).document;
}

/**
 * The area in mm² under which a closed part of a contour is a sliver that the
 * operations of paths leave, a tenth of a mm square, not a shape or a hole to cut.
 */
export const SLIVER_AREA = 0.01;

/**
 * The contour of a shape at a distance, as path data; null for one without. Its holes go
 * as offsetEdit says.
 */
function contourData(
  object: DrawObject,
  distance: number,
  geometry: Geometry,
  holes: boolean | undefined,
): string | null {
  const outline = geometry.outline(
    holes === false ? withoutHoles(object) : object,
    holes === true,
  );
  return outline === null ? null : geometry.offset(outline, distance);
}

/**
 * The object of a contour round a shape: an outline without a fill, in the colour of the
 * shape's stroke. What a laser would only burn a dot of goes: the slivers that the union
 * leaves where the outline has a notch, and with holes, as the trace of a picture leaves
 * specks out, what a hole a little wider than twice the distance leaves.
 */
function contourObject(
  object: DrawObject,
  id: Id,
  name: string,
  d: string,
  holes: boolean | undefined,
): DrawObject {
  return withoutSpecks(
    {
      id,
      kind: "path",
      name,
      transform: IDENTITY,
      style: {
        fill: null,
        stroke: object.style.stroke ?? "#000000",
        strokeWidth: object.style.stroke ? object.style.strokeWidth : 0.1,
      },
      process: object.process,
      // A contour round a draft of a variant is of that variant.
      ...(object.variant ? { variant: object.variant } : {}),
      d,
    },
    holes === true ? MIN_HOLE_AREA : SLIVER_AREA,
  );
}

/**
 * The step that adds the contour at a distance around each selected shape, right
 * above it on its layer: an outline without a fill, in the colour of its stroke.
 * Null where no shape has one. Its holes, such as the inside of an "a": with holes
 * true, those of a picture too, which go otherwise; with holes false, a shape's
 * are filled first, which it keeps otherwise, where they are wider than twice the
 * distance.
 */
export function offsetEdit(
  document: Document,
  ids: readonly Id[],
  distance: number,
  geometry: Geometry,
  name: (original: string) => string,
  holes?: boolean,
): Edit | null {
  if (distance === 0) {
    return null;
  }
  const steps = running(document);
  for (const id of stacked(document, ids)) {
    const object = document.objects[id] as DrawObject;
    const d = contourData(object, distance, geometry, holes);
    if (d === null) {
      continue;
    }
    const layer = steps
      .layers()
      .find((each) => each.objects.includes(id)) as Document["layers"][number];
    steps.run({
      type: "add-object",
      layer: layer.id,
      index: layer.objects.indexOf(id) + 1,
      object: contourObject(
        object,
        steps.newId("path"),
        name(object.name),
        d,
        holes,
      ),
    });
  }
  const { operations } = steps;
  if (operations.length === 0) {
    return null;
  }
  return {
    label: `Offset ${operations.length} object(s) by ${distance} mm`,
    operations,
  };
}

/** A shape of a sticker: its object, its contour as path data and the box of that. */
interface Contoured {
  readonly object: DrawObject;
  readonly d: string;
  readonly box: Bounds;
}

/**
 * The shapes that make one sticker each, from the bottom up: those of a group, and those
 * whose contours meet, whose cuts would run through each other's print.
 */
async function stickersOf(
  shapes: readonly Contoured[],
  geometry: Pick<Combining, "combine">,
): Promise<Contoured[][]> {
  // The first shape of the sticker of each, itself or one that says it.
  const firsts = shapes.map((_, at) => at);
  const firstOf = (at: number): number => {
    let first = at;
    while (firsts[first] !== first) {
      // Each on the way says one nearer to the first, so that the way stays short.
      firsts[first] = firsts[firsts[first] as number] as number;
      first = firsts[first] as number;
    }
    return first;
  };
  const join = (one: number, other: number) => {
    const [a, b] = [firstOf(one), firstOf(other)];
    firsts[Math.max(a, b)] = Math.min(a, b);
  };
  const groups = new Map<Id, number>();
  shapes.forEach(({ object }, at) => {
    if (object.group) {
      join(at, groups.get(object.group) ?? at);
      groups.set(object.group, at);
    }
  });
  // From left to right, so that each asks only those that begin before it ends.
  const across = shapes
    .map(({ d, box }, at) => ({ at, d, box }))
    .sort((a, b) => a.box.x - b.box.x);
  for (const [index, { at, d, box }] of across.entries()) {
    for (const other of across.slice(index + 1)) {
      if (other.box.x > box.x + box.width) {
        break;
      }
      if (
        firstOf(at) !== firstOf(other.at) &&
        other.box.y <= box.y + box.height &&
        other.box.y + other.box.height >= box.y &&
        (await geometry.combine(d, other.d, "intersect")) !== null
      ) {
        join(at, other.at);
      }
    }
  }
  const stickers = new Map<number, Contoured[]>();
  shapes.forEach((shape, at) => {
    const first = firstOf(at);
    stickers.set(first, [...(stickers.get(first) ?? []), shape]);
  });
  return [...stickers.values()];
}

/**
 * The step that adds the contours to cut stickers along, at a distance outside them, above
 * the shapes: one round each sticker, which the shapes of a group make together, and so do
 * shapes that lie so near each other that their contours meet. A shape of its own is a
 * sticker of its own. Of several shapes, the contour goes around them alone, as round a
 * picture, unless holes is true; of one, as offsetEdit takes its holes. Null where no
 * shape has a contour.
 */
export async function stickerContours(
  document: Document,
  ids: readonly Id[],
  distance: number,
  geometry: Geometry,
  uniting: Pick<Combining, "combine">,
  name: (original: string) => string,
  holes?: boolean,
): Promise<Edit | null> {
  const shapes = stacked(document, ids).flatMap((id): Contoured[] => {
    const object = document.objects[id] as DrawObject;
    const d = contourData(object, distance, geometry, holes);
    // A contour closes and goes round something.
    return d === null
      ? []
      : [{ object, d, box: boundsOf(outlinesOfData(d).loops) as Bounds }];
  });
  const steps = running(document);
  for (const sticker of await stickersOf(shapes, uniting)) {
    const [{ object }] = sticker as [Contoured];
    const top = (sticker.at(-1) as Contoured).object.id;
    const layer = steps
      .layers()
      .find((each) => each.objects.includes(top)) as Document["layers"][number];
    const group = sticker.every((each) => each.object.group === object.group)
      ? document.groups?.[object.group ?? ""]
      : undefined;
    const contour = contourObject(
      object,
      steps.newId("path"),
      name(sticker.length > 1 && group ? group.name : object.name),
      // A union of contours leaves something.
      (await combinedLive(
        sticker.map(({ d }) => d),
        "union",
        uniting,
      )) as string,
      holes,
    );
    steps.run({
      type: "add-object",
      layer: layer.id,
      index: layer.objects.indexOf(top) + 1,
      object:
        sticker.length > 1 && holes !== true ? withoutHoles(contour) : contour,
    });
  }
  const { operations } = steps;
  return operations.length === 0
    ? null
    : {
        label: `Offset ${operations.length} object(s) by ${distance} mm`,
        operations,
      };
}

/**
 * The step that turns the stroke of each selected shape into the area that it covers,
 * filled in the colour of the stroke and without one, in the place of the shape: as a
 * laser cuts or engraves a line of a width. Null where no shape has a stroke.
 */
export function strokeEdit(
  document: Document,
  ids: readonly Id[],
  geometry: Geometry,
): Edit | null {
  const steps = running(document);
  for (const id of stacked(document, ids)) {
    const object = document.objects[id] as DrawObject;
    const { stroke, strokeWidth } = object.style;
    // The width on the artboard: as the transform scales it.
    const [a, b, c, d] = object.transform;
    const width = strokeWidth * Math.sqrt(Math.abs(a * d - b * c));
    const outline =
      stroke && strokeWidth > 0 && object.kind !== "image"
        ? geometry.outline(object)
        : null;
    const area = outline === null ? null : geometry.stroke(outline, width);
    if (area === null) {
      continue;
    }
    const layer = steps
      .layers()
      .find((each) => each.objects.includes(id)) as Document["layers"][number];
    const index = layer.objects.indexOf(id);
    steps.run({ type: "remove-object", id });
    steps.run({
      type: "add-object",
      layer: layer.id,
      index,
      object: {
        id: steps.newId("path"),
        kind: "path",
        name: object.name,
        transform: IDENTITY,
        style: { fill: stroke, stroke: null, strokeWidth: 0 },
        process: object.process,
        ...(object.group ? { group: object.group } : {}),
        ...keptOf(object),
        // The tabs are gaps in the line, which its area has no more.
        tabs: undefined,
        d: area,
      } as DrawObject,
    });
  }
  const { operations } = steps;
  if (operations.length === 0) {
    return null;
  }
  return {
    label: `Outline the stroke of ${operations.length / 2} object(s)`,
    operations,
  };
}

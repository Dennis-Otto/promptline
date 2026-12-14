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
import { apply, type Operation } from "../../shared/document/operations.ts";
import { emptiedGroups } from "../../shared/document/refs.ts";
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
 * The step that combines the selection into one path: the bottom object takes the
 * others in, or loses what they cover with subtract, and gives the path its layer,
 * its place in it, its name, its style and its process. Null for fewer than two
 * shapes, or where nothing is left.
 */
export function booleanEdit(
  document: Document,
  ids: readonly Id[],
  op: BooleanOp,
  geometry: Geometry,
): Edit | null {
  const order = stacked(document, ids).filter(
    (id) => geometry.outline(document.objects[id] as DrawObject) !== null,
  );
  if (order.length < 2) {
    return null;
  }
  const bottomId = order[0] as Id;
  const bottom = document.objects[bottomId] as DrawObject;
  const result = combined(
    order.map(
      (id) => geometry.outline(document.objects[id] as DrawObject) as string,
    ),
    op,
    geometry,
  );
  if (result === null) {
    return null;
  }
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
          d: result,
        },
      },
    ],
  };
}

/**
 * The area in mm² under which a closed part of a contour is a sliver that the
 * operations of paths leave, a tenth of a mm square, not a shape or a hole to cut.
 */
export const SLIVER_AREA = 0.01;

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
  let running = document;
  const operations: Operation[] = [];
  for (const id of stacked(document, ids)) {
    const object = document.objects[id] as DrawObject;
    const outline = geometry.outline(
      holes === false ? withoutHoles(object) : object,
      holes === true,
    );
    const d = outline === null ? null : geometry.offset(outline, distance);
    if (d === null) {
      continue;
    }
    const layer = running.layers.find((each) =>
      each.objects.includes(id),
    ) as Document["layers"][number];
    const contour: DrawObject = {
      id: newId(running, "path"),
      kind: "path",
      name: name(object.name),
      transform: IDENTITY,
      style: {
        fill: null,
        stroke: object.style.stroke ?? "#000000",
        strokeWidth: object.style.stroke ? object.style.strokeWidth : 0.1,
      },
      process: object.process,
      d,
    };
    const operation: Operation = {
      type: "add-object",
      layer: layer.id,
      index: layer.objects.indexOf(id) + 1,
      // What a laser would only burn a dot of goes: the slivers that the union leaves
      // where the outline has a notch, and with holes, as the trace of a picture
      // leaves specks out, what a hole a little wider than twice the distance leaves.
      object: withoutSpecks(
        contour,
        holes === true ? MIN_HOLE_AREA : SLIVER_AREA,
      ),
    };
    running = apply(running, operation).document;
    operations.push(operation);
  }
  if (operations.length === 0) {
    return null;
  }
  return {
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
  let running = document;
  const operations: Operation[] = [];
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
    const layer = running.layers.find((each) =>
      each.objects.includes(id),
    ) as Document["layers"][number];
    const index = layer.objects.indexOf(id);
    const removal: Operation = { type: "remove-object", id };
    running = apply(running, removal).document;
    const addition: Operation = {
      type: "add-object",
      layer: layer.id,
      index,
      object: {
        id: newId(running, "path"),
        kind: "path",
        name: object.name,
        transform: IDENTITY,
        style: { fill: stroke, stroke: null, strokeWidth: 0 },
        process: object.process,
        ...(object.group ? { group: object.group } : {}),
        d: area,
      },
    };
    running = apply(running, addition).document;
    operations.push(removal, addition);
  }
  if (operations.length === 0) {
    return null;
  }
  return {
    label: `Outline the stroke of ${operations.length / 2} object(s)`,
    operations,
  };
}

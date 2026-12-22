/**
 * Alignment marks, as xTool Studio's multi-device mode prints them: three marks next
 * to a design that the O1 prints with it, which the X1's cameras or the C1's scan then
 * find, so that the lines that the laser or the blade cuts after the print are laid
 * onto it, turned and moved as the print lies. The marks are objects of the document,
 * in a group on a layer of their own that prints, and the group knows the design that
 * they frame: the print and its cut lines, which move with them. A job of the O1 prints
 * the marks and leaves the cut lines out; a job of the X1 or the C1 leaves the marks
 * and the print out, which lie there printed, and cuts the lines. Plain functions, so
 * that the window, the chat and the tests place the marks alike.
 */
import { FAR_TOLERANCE, MARK } from "../camera/marks.ts";
import type { Box } from "./align.ts";
import { boxOf } from "./check.ts";
import { isO1 } from "./machines.ts";
import {
  type Document,
  type DrawObject,
  type Group,
  type Id,
  type Layer,
  type Matrix,
  type Process,
  plateArtboard,
  plateLeft,
  plateTop,
} from "./model.ts";
import { newIds } from "./new-ids.ts";
import type { ObjectPatch, Operation } from "./operations.ts";
import { plateObjects, plateOf } from "./plate-objects.ts";
import { multiply } from "./transform.ts";

/** A point in mm on the canvas. */
export type MarkPoint = readonly [number, number];

/** The space in mm between the bounds of the design and a mark, as xTool Studio keeps it. */
export const MARK_GAP = 1;

/**
 * How far the top mark moves to the left at a time, in mm, until the triangle of the
 * marks is lopsided enough; xTool Studio moves it 5 mm once where it is nearly even.
 */
export const MARK_SHIFT = 1;

/** The names that the layer of the marks has, in each language. */
export const MARK_LAYERS = ["Alignment marks", "Ausrichtmarken"];

/** The names of what the step adds, in the language of the window; English unless given. */
export interface MarkNames {
  /** The layer of the marks, where the document has none. */
  readonly layer: string;
  /** Each mark, numbered: Alignment mark 1, 2, 3. */
  readonly mark: string;
}

export const MARK_NAMES: MarkNames = {
  layer: MARK_LAYERS[0] as string,
  mark: "Alignment mark",
};

/** The label of the step that places the marks, and of the one that takes them away. */
export const PLACE_LABEL = "Place the alignment marks";
export const REMOVE_LABEL = "Remove the alignment marks";
/** The label of the step that lays the cut onto the print that the marks were found on. */
export const ALIGN_LABEL = "Align to the marks";

/** The processes whose lines a laser or a blade cuts after the print. */
const CUTS: readonly Process[] = ["cut", "score"];

/** The processes that the O1 prints. */
const PRINTS: readonly Process[] = [
  "engrave-vector",
  "engrave-raster",
  "print-and-cut",
];

/** The path of a circle about the origin, clockwise on the screen or the other way. */
function circle(radius: number, clockwise: boolean): string {
  const sweep = clockwise ? 1 : 0;
  return `M${radius} 0 A${radius} ${radius} 0 0 ${sweep} ${-radius} 0 A${radius} ${radius} 0 0 ${sweep} ${radius} 0 Z`;
}

/**
 * The black of a mark about the origin: its ring and its dot, the circles turning in
 * turn, so that the white between them stays clear by either rule of filling.
 */
export const MARK_PATH = [
  circle(MARK.outer, true),
  circle(MARK.ring, false),
  circle(MARK.dot, true),
].join(" ");

/** The bounds of a design, in mm on the canvas. */
function boundsOf(boxes: readonly Box[]): Box {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** A length to a thousandth of a mm, without the noise of adding. */
const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;

/**
 * How lopsided a triangle of marks is, in mm: how much its two most alike sides differ,
 * less twice what the search of a photo allows a side, which is the error that it
 * allows each mark and 1.5 % of the size. Above 0, a photo tells each mark from the
 * others however the print lies, and a print turned over, which is mirrored, from one
 * that is not, as their sides wouldn't match.
 */
export function lopsided(marks: readonly MarkPoint[]): number {
  const [a, b, c] = marks as [MarkPoint, MarkPoint, MarkPoint];
  const side = (p: MarkPoint, q: MarkPoint) =>
    Math.hypot(p[0] - q[0], p[1] - q[1]);
  const [ab, bc, ca] = [side(a, b), side(b, c), side(c, a)];
  const slack = FAR_TOLERANCE + 0.015 * Math.max(ab, bc, ca);
  return (
    Math.min(Math.abs(ab - bc), Math.abs(bc - ca), Math.abs(ca - ab)) -
    2 * slack
  );
}

/**
 * The centres of the three marks around the bounds of a design, as xTool Studio places
 * them: one above its middle, two below at its left and right edges, inside them where
 * the design is wide enough, else outside, each a gap from the bounds. As two even
 * sides would let a photo mistake a print turned over for one that isn't, the top
 * mark moves to the left, a mm at a time, until the triangle is lopsided enough, at
 * most above the mark on the left; where it never is, as on a tiny design, to where it
 * is the most.
 */
export function markPlaces(bounds: Box): [MarkPoint, MarkPoint, MarkPoint] {
  const half = MARK.size / 2;
  const right = bounds.x + bounds.width;
  const below = bounds.y + bounds.height + MARK_GAP + half;
  const middle = bounds.x + bounds.width / 2;
  const [left, other] =
    bounds.width < 2 * MARK.size - 0.01
      ? [bounds.x - MARK_GAP - half, right + MARK_GAP + half]
      : [bounds.x + half, right - half];
  const top = bounds.y - MARK_GAP - half;
  const marks = (shift: number): [MarkPoint, MarkPoint, MarkPoint] => [
    [tidy(middle - shift), tidy(top)],
    [tidy(left), tidy(below)],
    [tidy(other), tidy(below)],
  ];
  let best = 0;
  for (let shift = 0; shift <= middle - left; shift += MARK_SHIFT) {
    const how = lopsided(marks(shift));
    if (how > 0) {
      return marks(shift);
    }
    if (how > lopsided(marks(best))) {
      best = shift;
    }
  }
  return marks(best);
}

/** The objects that alignment marks of a group are made of, and the marks' centres. */
export interface MarkGroup {
  readonly id: Id;
  readonly group: Group;
  /** The objects of the marks, from the bottom up. */
  readonly objects: readonly Id[];
  /** The centre of each mark in mm on the canvas, in the order of the marks. */
  readonly centres: readonly MarkPoint[];
  /** The objects that the marks frame and that the document still has. */
  readonly frames: readonly Id[];
  /** The plate, counted from 0, that the first mark lies on. */
  readonly plate: number;
}

/**
 * The groups of alignment marks of each document: the bar of the steps asks for them
 * after each step, and a look through every object of the drawing for each group took
 * a drawing of 10,000 objects milliseconds for each.
 */
const groupsOfMarks = new WeakMap<Document, readonly MarkGroup[]>();

/** The groups of alignment marks of the document, each with its marks and what they frame. */
export function markGroups(document: Document): MarkGroup[] {
  let known = groupsOfMarks.get(document);
  if (!known) {
    known = marksOf(document);
    groupsOfMarks.set(document, known);
  }
  // A copy, as a caller may change the list it gets.
  return [...known];
}

function marksOf(document: Document): MarkGroup[] {
  const marked = Object.values(document.groups ?? {}).filter(
    (group) => group.marks,
  );
  // The objects of each group of marks from the bottom layer up, in one pass.
  const members = new Map<Id | null | undefined, Id[]>(
    marked.map((group) => [group.id, []]),
  );
  if (marked.length > 0) {
    for (const layer of document.layers) {
      for (const id of layer.objects) {
        members.get((document.objects[id] as DrawObject).group)?.push(id);
      }
    }
  }
  return marked.flatMap((group) => {
    const marks = group.marks as NonNullable<Group["marks"]>;
    const objects = members.get(group.id) as Id[];
    // Each mark's centre is where the black of its rings stands.
    const rings = objects.filter(
      (id) => (document.objects[id] as DrawObject).kind === "path",
    );
    // Three marks, else the group is no longer whole and finds nothing.
    if (rings.length !== 3) {
      return [];
    }
    const centres = rings.map((id): MarkPoint => {
      const [, , , , e, f] = (document.objects[id] as DrawObject).transform;
      return [e, f];
    });
    return [
      {
        id: group.id,
        group,
        objects,
        centres,
        frames: marks.frames.filter((id) => document.objects[id]),
        plate: plateOf(document, rings[0] as Id),
      },
    ];
  });
}

/** The ids of the objects of every group of alignment marks. */
function markObjects(document: Document): Set<Id> {
  return new Set(markGroups(document).flatMap((marks) => marks.objects));
}

/**
 * The layer that holds each object, as layerHolding finds it, found once for all of
 * them rather than by a search of every layer for each; a layer holds every object of a
 * document that checkDocument let in.
 */
function layersOf(document: Document): (id: Id) => Layer {
  const holding = new Map<Id, Layer>();
  for (const layer of document.layers) {
    for (const id of layer.objects) {
      if (!holding.has(id)) {
        holding.set(id, layer);
      }
    }
  }
  return (id) => holding.get(id) as Layer;
}

/**
 * What alignment marks on a plate would frame: what the plate prints and the lines cut
 * after the print, on layers that show, neither helpers nor marks, with their bounds;
 * null where it has no lines to cut, or nothing printed.
 */
export function framedOn(
  document: Document,
  plate: number,
): { readonly frames: Id[]; readonly bounds: Box } | null {
  const marks = markObjects(document);
  const printed: Id[] = [];
  const cut: Id[] = [];
  const holding = layersOf(document);
  for (const id of plateObjects(document, plate)) {
    const object = document.objects[id] as DrawObject;
    const layer = holding(id);
    const process = object.process ?? layer.process;
    if (!layer.visible || object.helper || marks.has(id)) {
      continue;
    }
    if (CUTS.includes(process)) {
      cut.push(id);
    } else if (PRINTS.includes(process)) {
      printed.push(id);
    }
  }
  const frames = [...printed, ...cut];
  const boxes = frames.flatMap((id) => {
    const box = boxOf(document.objects[id] as DrawObject);
    return box ? [box] : [];
  });
  return printed.length > 0 && cut.length > 0 && boxes.length > 0
    ? { frames, bounds: boundsOf(boxes) }
    : null;
}

/**
 * Whether a plate wants alignment marks of itself: one that the O1 prints flat, on its
 * large or its small board, by the machine of xTool that its artboard is for, that has
 * lines cut after the print, which the O1 leaves out.
 */
export function wantsMarks(
  document: Document,
  plate: number,
  machine: string | undefined,
): boolean {
  return (
    isO1(machine) &&
    machine !== "o1-rotary" &&
    framedOn(document, plate) !== null
  );
}

/** What placing the marks came to. */
export type MarksPlaced =
  /** The marks were placed, or placed again where the design changed. */
  | {
      readonly result: "placed";
      readonly label: string;
      readonly operations: Operation[];
      readonly group: Id;
      /** Whether marks were there before, which these take the place of. */
      readonly again: boolean;
    }
  /** The marks lie where they belong already. */
  | { readonly result: "kept"; readonly group: Id }
  /** The plate has nothing printed or no lines cut after the print. */
  | { readonly result: "nothing" }
  /** A mark would lie off the plate: the design is to move this far in, in mm. */
  | { readonly result: "no-room"; readonly by: number };

/** The marks of a plate: the group whose first mark lies on it, if any. */
export function marksOn(
  document: Document,
  plate: number,
): MarkGroup | undefined {
  return markGroups(document).find((marks) => marks.plate === plate);
}

/** The operations that take a group of marks away with its objects. */
function removed(marks: MarkGroup): Operation[] {
  return [
    ...marks.objects.map((id): Operation => ({ type: "remove-object", id })),
    { type: "remove-group", id: marks.id },
  ];
}

/**
 * The step that places alignment marks around the design of a plate: three marks on a
 * layer of their own that prints, the first one there is or a new one on top, in a
 * group that knows what they frame. Marks there already stay where they lie on the
 * design that they frame, else they go and the new ones take their place; so do those
 * of several designs, such as of a design and its copy, as a photo wouldn't tell the
 * marks of the one from those of the other.
 */
export function marksEdit(
  document: Document,
  plate: number,
  names: MarkNames = MARK_NAMES,
): MarksPlaced {
  const framed = framedOn(document, plate);
  if (!framed) {
    return { result: "nothing" };
  }
  const places = markPlaces(framed.bounds);
  const there = markGroups(document).filter((marks) => marks.plate === plate);
  const [before] = there;
  if (
    before &&
    there.length === 1 &&
    before.centres.every(
      ([x, y], at) =>
        Math.hypot(
          x - (places[at] as MarkPoint)[0],
          y - (places[at] as MarkPoint)[1],
        ) < 0.01,
    ) &&
    before.frames.length === framed.frames.length &&
    before.frames.every((id) => framed.frames.includes(id))
  ) {
    return { result: "kept", group: before.id };
  }
  // Each mark whole on the plate, as the O1 prints nothing beyond it.
  const artboard = plateArtboard(document, plate);
  const [left, top] = [plateLeft(document, plate), plateTop(document, plate)];
  const half = MARK.size / 2;
  const off = Math.max(
    0,
    ...places.flatMap(([x, y]) => [
      left - (x - half),
      x + half - (left + artboard.width),
      top - (y - half),
      y + half - (top + artboard.height),
    ]),
  );
  if (off > 1e-6) {
    return { result: "no-room", by: Math.ceil(off * 10) / 10 };
  }
  // The marks there go first, so that the new ones may take their ids.
  const operations = there.flatMap(removed);
  const fresh = newIds(document);
  const gone = new Set<Id>(there.flatMap((marks) => marks.objects));
  for (const id of [...gone, ...there.map((marks) => marks.id)]) {
    fresh.free(id);
  }
  // The layer of marks of before, unless it is hidden or no longer prints, which would
  // leave the marks off the print, or have the laser cut them.
  const known = document.layers.find(
    (each) =>
      MARK_LAYERS.includes(each.name) &&
      each.visible &&
      PRINTS.includes(each.process),
  );
  const layer = known?.id ?? fresh.next("layer");
  if (!known) {
    operations.push({
      type: "add-layer",
      layer: {
        id: layer,
        name: names.layer,
        visible: true,
        locked: false,
        process: "print-and-cut",
        objects: [],
      },
      index: document.layers.length,
    });
  }
  const group = fresh.next("group");
  operations.push({
    type: "add-group",
    group: { id: group, name: names.layer, marks: { frames: framed.frames } },
  });
  // On top of what the layer holds once the old marks are gone.
  const height = known ? known.objects.filter((id) => !gone.has(id)).length : 0;
  places.forEach(([x, y], at) => {
    const name = `${names.mark} ${at + 1}`;
    operations.push(
      {
        type: "add-object",
        layer,
        index: height + 2 * at,
        object: {
          id: fresh.next("ellipse"),
          kind: "ellipse",
          name: `${name} white`,
          transform: [1, 0, 0, 1, x, y],
          style: { fill: "#ffffff", stroke: null, strokeWidth: 0 },
          process: null,
          group,
          radiusX: MARK.outer,
          radiusY: MARK.outer,
        },
      },
      {
        type: "add-object",
        layer,
        index: height + 2 * at + 1,
        object: {
          id: fresh.next("path"),
          kind: "path",
          name,
          transform: [1, 0, 0, 1, x, y],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          group,
          d: MARK_PATH,
        },
      },
    );
  });
  return {
    result: "placed",
    label: PLACE_LABEL,
    operations,
    group,
    again: before !== undefined,
  };
}

/**
 * The step that takes alignment marks away: those of the groups named, else all of
 * them. Null where there are none.
 */
export function removeMarksEdit(
  document: Document,
  groups?: readonly Id[],
): { label: string; operations: Operation[]; removed: number } | null {
  const all = markGroups(document).filter(
    (marks) => !groups || groups.includes(marks.id),
  );
  return all.length > 0
    ? {
        label: REMOVE_LABEL,
        operations: all.flatMap(removed),
        removed: all.length,
      }
    : null;
}

/** The keys of formulas that put an object back where it was, which a move drops. */
const PLACED = ["x", "y", "rotation", "pointX", "pointY"];

/**
 * The step that lays the marks of a group and the design that they frame by a rigid
 * matrix on the canvas, as the marks were found on the print: locked objects too, as
 * the cut belongs on the print; without the formulas that would put them back.
 */
export function alignedEdit(
  document: Document,
  marks: MarkGroup,
  matrix: Matrix,
): { label: string; operations: Operation[]; moved: Id[] } {
  const moved = [...marks.objects, ...marks.frames];
  return {
    label: ALIGN_LABEL,
    moved,
    operations: moved.map((id) => {
      const object = document.objects[id] as DrawObject;
      const kept = Object.fromEntries(
        Object.entries(object.formulas ?? {}).filter(
          ([key]) => !PLACED.includes(key),
        ),
      );
      const patch: ObjectPatch = {
        transform: multiply(matrix, object.transform).map(
          (value) => Math.round(value * 10_000) / 10_000 + 0,
        ) as unknown as Matrix,
        ...(object.formulas ? { formulas: kept } : {}),
      };
      return { type: "update-object", id, patch };
    }),
  };
}

/**
 * The objects that a job of a laser or a blade after the O1 leaves out: the marks, and
 * what their design prints, which lies on the material printed already.
 */
export function printedAlready(document: Document): Set<Id> {
  const left = new Set<Id>();
  const holding = layersOf(document);
  for (const marks of markGroups(document)) {
    for (const id of marks.objects) {
      left.add(id);
    }
    for (const id of marks.frames) {
      const process =
        (document.objects[id] as DrawObject).process ?? holding(id).process;
      if (PRINTS.includes(process)) {
        left.add(id);
      }
    }
  }
  return left;
}

/** The middle of the marks' design on the canvas, in mm, which the window shows. */
export function framedMiddle(marks: MarkGroup): MarkPoint {
  const xs = marks.centres.map(([x]) => x);
  const ys = marks.centres.map(([, y]) => y);
  return [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
  ];
}

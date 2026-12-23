/**
 * A part that is larger than the machine, split into pieces that join: which part it is
 * and what lies on it, the largest piece that the bed takes, the seams that cut it into
 * as few of those as possible, and what each piece is made of. Its outline and its holes
 * are cut along the seams, each edge half a kerf beyond them, and so is what is engraved,
 * scored and printed on it, a picture by the area of it that shows. A plan alone, which
 * the sheet of the window draws and split-edit.ts makes a step of. Plain functions, so
 * that the window, the chat and the tests split alike.
 */
import type { MessageKey } from "../i18n.ts";
import { textOf } from "../i18n.ts";
import type { Refusal } from "../refusal.ts";
import { refusalIn } from "../refusal.ts";
import { solidParts } from "../solid/parts.ts";
import { type Box, inZone, readingOrder } from "./bed.ts";
import { boxOf } from "./check.ts";
import { type CutPart, closes, cutPart } from "./clip-part.ts";
import { madeBy } from "./device-route.ts";
import { outlinesOfObject } from "./free-place.ts";
import { MACHINES, type Machine, machineOf } from "./machines.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  layerHolding,
  type Matrix,
  plateArtboard,
  plateAt,
  platesOf,
  processOf,
} from "./model.ts";
import { NEST_MARGIN } from "./nest.ts";
import { type Draft, type Point, parsePath } from "./path-data.ts";
import { plateObjects, plateOf } from "./plate-objects.ts";
import { namedOf } from "./refs.ts";
import { type Bounds, boundsOf, leastBox, pieceLoops } from "./region.ts";
import { placedAnchors, type Seam, type SeamJoint } from "./seam.ts";
import { areaOf, type CutAs, cutAlong, pointsOf } from "./seam-cut.ts";
import {
  type Drawn,
  type Ground,
  type PlacedSeam,
  placeSeams,
  type SeamRules,
} from "./seam-place.ts";
import { shapePath } from "./shape-path.ts";
import { isTwoSided } from "./sides.ts";
import { isSingleLine } from "./single-line.ts";
import { turnAbout } from "./transform.ts";

/** The most pieces that a part is split into. */
export const MOST_PIECES = 40;

/** The smallest bed that a part is split for, in mm each way. */
export const LEAST_PIECE = 40;

/** From which thickness on in mm a comb of fingers holds: thinner ones bend and break. */
export const LEAST_FINGERS = 3;

/** Below which thickness in mm nothing but a straight seam makes sense: tabs of paper and foil bend. */
export const LEAST_TABS = 1;

/** The joint that a split starts with: round knobs, which hold without glue, and in paper or foil none. */
export function usualJoint(thickness: number): SeamJoint {
  return thickness < LEAST_TABS ? "straight" : "puzzle";
}

/** What the split of a part goes by. */
export interface SplitAsk {
  readonly joint: SeamJoint;
  /** How thick the material is, in mm. */
  readonly thickness: number;
  /** The kerf of the material on the module that cuts a layer, which the seams make up for where the layer doesn't. */
  readonly kerf: (layer: Layer) => number;
  /** The largest piece, in mm; what the bed of the machine takes less its margin unless given. */
  readonly width?: number;
  readonly height?: number;
  /** The space kept free to the edges of the bed, in mm. */
  readonly margin?: number;
  /** Where the user wants seams, by their ids, in mm from the left or the top edge of the part. */
  readonly moved?: Readonly<Record<string, number>>;
  /** The machines of the user's own, and the one that an artboard without a machine is for. */
  readonly own?: readonly Machine[];
  readonly machine?: Machine;
}

/** A seam of the plan. */
export interface PlannedSeam extends PlacedSeam {
  /** Its number, from "1", which moves it. */
  readonly id: string;
  /** Where it starts and ends along the part, in mm. */
  readonly start: number;
  readonly end: number;
  /** The numbers of the pieces before it and after it. */
  readonly before: readonly number[];
  readonly after: readonly number[];
}

/** What lies on the part: an object, or its fill and its stroke apart, which are cut each in its way. */
interface Item {
  readonly id: Id;
  readonly as: CutAs;
  /** Which of its look a piece of it keeps, where it has a fill and a stroke. */
  readonly look: "all" | "fill" | "stroke";
  /** A picture by the area of it that shows, a line that is cut, such as a slit, or anything else drawn. */
  readonly kind: "picture" | "slit" | "mark";
  readonly drafts: readonly Draft[];
}

/** What of an item lies on a piece. */
export interface PieceItem {
  readonly item: Item;
  readonly drafts: readonly Draft[];
}

/** A piece: its outline and its holes, and what lies on it, where they lie in the part. */
export interface SplitPiece {
  /** Its number, from 1, as one reads the part. */
  readonly number: number;
  readonly loops: readonly Draft[];
  readonly items: readonly PieceItem[];
  readonly box: Bounds;
  /** Whether it lies on the bed turned by a quarter. */
  readonly turned: boolean;
}

/** The plan of a split. */
export interface SplitPlan {
  /** The part, as list_parts names it, and the plate that it lies on, counted from 0. */
  readonly part: CutPart;
  readonly plate: number;
  /** Its box, turned upright where it lay at an angle, which `matrix` turns it by. */
  readonly box: Bounds;
  readonly matrix: Matrix;
  /** The outline and the holes of the part, and what lies on it, so turned. */
  readonly loops: readonly Draft[];
  readonly items: readonly Item[];
  /** The holes that are objects of their own, by the outline of each. */
  readonly holes: ReadonlyMap<Draft, Id>;
  /**
   * What of each object of its outline and its holes the split takes, by its places in the
   * data of the path: what else that holds are other parts, which stay as they are.
   */
  readonly taken: ReadonlyMap<Id, ReadonlySet<number>>;
  /** The machine whose bed it is split for, if any, the bed and the largest piece on it. */
  readonly machine: Machine | null;
  readonly bed: { readonly width: number; readonly height: number };
  readonly most: { readonly width: number; readonly height: number };
  /** The kerf that the seams make up for, in mm; 0 where something else does. */
  readonly kerf: number;
  /**
   * What makes up for the kerf: the seams, the export, where the layer has a kerf of its
   * own, or nothing, as a blade takes none away.
   */
  readonly kerfBy: "seams" | "export" | "blade";
  readonly joint: SeamJoint;
  readonly seams: readonly PlannedSeam[];
  readonly pieces: readonly SplitPiece[];
}

/** An error with the words of the texts, in English for the chat and in the user's language in the window. */
export function refused(
  key: MessageKey,
  values: NonNullable<Refusal["values"]> = {},
): DocumentError {
  const refusal = { key, values };
  return new DocumentError(refusalIn(refusal, textOf("en")), refusal);
}

const tenth = (value: number) => Math.round(value * 10) / 10 + 0;

/**
 * The drawing on one plate without end: a part that reaches beyond its plate lies with
 * its middle, and some of its holes and letters, on the next one, or on none.
 */
export function onOnePlate(document: Document): Document {
  const {
    plates: _plates,
    plateNames: _names,
    plateMachines: _machines,
    plateBacks: _backs,
    ...rest
  } = document;
  return { ...rest, artboard: { width: 1e6, height: 1e6 } };
}

/** The part that a call names, by the id or the name of the part, of an object or of a group: its largest. */
function namedPart(whole: Document, ref: string): CutPart {
  const direct = cutPart(whole, ref);
  if (direct) {
    return direct;
  }
  const { ids, name } = namedOf(whole, ref);
  const parts = solidParts(whole)
    .filter((part) => ids.includes(part.sources[0]?.object as Id))
    .sort((one, other) => other.area - one.area);
  const [largest] = parts;
  if (!largest) {
    throw refused(
      ids.some((id) => processOf(whole, id) === "cut")
        ? "split.refused.open"
        : "split.refused.uncut",
      { name },
    );
  }
  return cutPart(whole, largest.id) as CutPart;
}

/** The parts of an object's outline in its own coordinates; a picture's frame. */
export function partsOf(object: DrawObject): readonly Draft[] {
  if (object.kind === "image") {
    const { width: w, height: h } = object;
    return [
      {
        closed: true,
        anchors: [[0, 0] as const, [w, 0], [w, h], [0, h]].map((at) => ({
          at: at as Point,
        })),
      },
    ];
  }
  // The drawing took no path that doesn't read.
  const outlined = object.kind === "path" || object.kind === "text";
  return parsePath(
    (outlined ? object.d : shapePath(object)) as string,
  ) as Draft[];
}

const apply = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [
  a * x + c * y + e,
  b * x + d * y + f,
];

/** Parts of an outline put elsewhere by a matrix. */
export function placedDrafts(
  drafts: readonly Draft[],
  matrix: Matrix,
): Draft[] {
  return drafts.map(({ closed, anchors }) => ({
    closed,
    anchors: placedAnchors(anchors, (point) => apply(matrix, point)),
  }));
}

/** How many places across and down a box are looked at for how much of it lies on the part. */
const PLACES = 7;

/** The most points of an outline that are looked at for the same. */
const LOOKED = 64;

/** Whether something drawn lies on the material of a part: half of its box, or half of its lines, or it covers the part. */
function liesOn(
  object: DrawObject,
  box: Box,
  zone: readonly (readonly Point[])[],
  around: Box,
): boolean {
  const { loops, lines } = outlinesOfObject(object);
  const points = [...loops, ...lines].flat();
  const every = Math.ceil(points.length / LOOKED);
  const spots = (of: Box) =>
    Array.from(
      { length: PLACES ** 2 },
      (_, at): Point => [
        of.x + (((at % PLACES) + 0.5) / PLACES) * of.width,
        of.y + ((Math.floor(at / PLACES) + 0.5) / PLACES) * of.height,
      ],
    );
  const half = (own: readonly Point[], on: (point: Point) => boolean) =>
    own.length > 0 && own.filter(on).length * 2 >= own.length;
  const onPart = (point: Point) => inZone(zone, point);
  return (
    half(spots(box), onPart) ||
    half(
      points.filter((_, at) => at % every === 0),
      onPart,
    ) ||
    // A background that reaches over the edge all round, but not over other parts as well.
    (box.width * box.height < 1.5 * around.width * around.height &&
      half(
        spots(around).filter(onPart),
        ([x, y]) =>
          x > box.x &&
          y > box.y &&
          x < box.x + box.width &&
          y < box.y + box.height,
      ))
  );
}

/** What an object on the part is cut as: its area where it is filled, its lines where not. */
function itemsOf(document: Document, object: DrawObject): Item[] {
  const own = placedDrafts(partsOf(object), object.transform);
  const { fill, stroke, gradient } = object.style;
  // The outlines of letters close by themselves, but for the strokes of a font to engrave.
  const letters = object.kind === "text" && !isSingleLine(object.fontFamily);
  const drafts = letters ? own.map((part) => ({ ...part, closed: true })) : own;
  const { id } = object;
  if (object.kind === "image") {
    return [{ id, as: "fill", look: "all", kind: "picture", drafts }];
  }
  const process = processOf(document, id);
  const kind = process === "cut" ? "slit" : "mark";
  if (kind === "slit" || process === "score" || !(fill || gradient)) {
    return [{ id, as: "lines", look: "all", kind, drafts }];
  }
  return stroke
    ? [
        { id, as: "fill", look: "fill", kind, drafts },
        { id, as: "lines", look: "stroke", kind, drafts },
      ]
    : [{ id, as: "fill", look: "all", kind, drafts }];
}

/** The part, its outline as curves, and what lies on it. */
interface Gathered {
  readonly part: CutPart;
  readonly loops: readonly Draft[];
  readonly items: readonly Item[];
  readonly holes: ReadonlyMap<Draft, Id>;
  readonly taken: ReadonlyMap<Id, ReadonlySet<number>>;
}

/** Whether an open line lies in a part, by the middles of its stretches, as a slit begins on the edge. */
function slitIn(
  zone: readonly (readonly Point[])[],
  { anchors }: Draft,
): boolean {
  const middles = anchors.slice(1).map(({ at }, index): Point => {
    const [x, y] = (anchors[index] as Draft["anchors"][number]).at;
    return [(x + at[0]) / 2, (y + at[1]) / 2];
  });
  return (
    middles.filter((each) => inZone(zone, each)).length * 2 > middles.length
  );
}

function gathered(whole: Document, ref: string): Gathered {
  const part = namedPart(whole, ref);
  const zone = [part.outline, ...part.holes];
  const around = boundsOf([part.outline]) as Bounds;
  const holes = new Map<Draft, Id>();
  const slits = new Map<Id, Item>();
  const taken = new Map<Id, Set<number>>();
  const loops = part.objects.map((id, at): Draft => {
    const object = whole.objects[id] as DrawObject;
    const own = partsOf(object);
    const placed = placedDrafts(own, object.transform);
    // The place of the outline among those that close, and so among all of them.
    const closing = own.flatMap((each, index) => (closes(each) ? [index] : []));
    const place = closing[part.places[at] ?? 0] as number;
    const loop = { ...(placed[place] as Draft), closed: true };
    if (id !== part.objects[0]) {
      holes.set(loop, id);
    }
    const places = taken.get(id);
    if (places) {
      places.add(place);
      return loop;
    }
    // The lines of the same path in this part that don't close, such as the slits in a panel.
    const lines = placed.flatMap((each, index) =>
      !closes(each) && slitIn(zone, each) ? [index] : [],
    );
    taken.set(id, new Set([place, ...lines]));
    if (lines.length > 0) {
      slits.set(id, {
        id,
        as: "lines",
        look: "all",
        kind: "slit",
        drafts: lines.map((index) => placed[index] as Draft),
      });
    }
    return loop;
  });
  const own = new Set(part.objects);
  const items = whole.layers.flatMap((layer) =>
    layer.objects.flatMap((id): Item[] => {
      const object = whole.objects[id] as DrawObject;
      const [, , , , x, y] = object.transform;
      // A text without its outline has no box, only the place where it starts.
      if (object.kind === "text" && !object.d && inZone(zone, [x, y])) {
        throw refused("split.refused.text", { name: object.name });
      }
      const box = own.has(id) ? null : boxOf(object);
      return box && liesOn(object, box, zone, around)
        ? itemsOf(whole, object)
        : [];
    }),
  );
  return { part, loops, holes, taken, items: [...slits.values(), ...items] };
}

/** What a seam through a letter or another small area costs, and through a large one, a line or a picture. */
const DRAWN = { small: 8, large: 3 } as const;

/** How much of the part a thing drawn takes, across or down, that no seam can keep away from, as a frame does. */
const LARGE = 0.5;

/** The boxes of what is drawn, each part of it by itself, with what a seam through it costs. */
function drawnOf(items: readonly PieceItem[], box: Bounds): Drawn[] {
  return items.flatMap(({ item, drafts }) =>
    drafts.map((draft): Drawn => {
      const own = boundsOf([pointsOf(draft)]) as Bounds;
      const large =
        own.width > LARGE * box.width || own.height > LARGE * box.height;
      return {
        ...own,
        cost:
          item.as === "lines" || large || item.kind === "picture"
            ? DRAWN.large
            : DRAWN.small,
      };
    }),
  );
}

/** A part of the split on its way to pieces. */
interface Node {
  readonly loops: readonly Draft[];
  readonly items: readonly PieceItem[];
}

/** A way to cut the part apart: which direction first, and whether the pieces lie on the bed turned. */
interface Way {
  readonly first: Seam["axis"];
  readonly turned: boolean;
}

/** A seam with the pieces on both of its sides, as the split goes. */
interface Cut extends PlacedSeam {
  readonly id: string;
  readonly start: number;
  readonly end: number;
  readonly before: Node[];
  readonly after: Node[];
}

const sizeOf = (box: Box, axis: Seam["axis"]) =>
  axis === "x" ? box.width : box.height;

/** What is cut out of a node, as the seams see it. */
function groundOf({ loops, items }: Node, box: Bounds): Ground {
  return {
    cuts: [
      ...loops.map((loop, at) => ({
        kind: at === 0 ? ("outline" as const) : ("hole" as const),
        points: pointsOf(loop),
      })),
      ...items
        .filter(({ item }) => item.kind === "slit")
        .flatMap(({ drafts }) =>
          drafts.map((draft) => ({
            kind: "slit" as const,
            points: pointsOf(draft),
          })),
        ),
    ],
    drawn: drawnOf(
      items.filter(
        ({ item }) => item.kind !== "slit" && item.look !== "stroke",
      ),
      box,
    ),
  };
}

/**
 * The pieces that a side of a seam falls into, each with what lies on it: a picture that
 * lies on several is cut to the outline of each, anything else goes with the one that it
 * lies in, or nearest to.
 */
function fallenApart({ loops, items }: Node): Node[] {
  const lines = loops.map(pointsOf);
  const pieces = pieceLoops(lines);
  if (pieces.length === 1) {
    const [{ outline, holes }] = pieces as [(typeof pieces)[number]];
    return [
      {
        loops: [outline, ...holes].map((at) => loops[at] as Draft),
        items,
      },
    ];
  }
  const boxes = pieces.map(
    ({ outline }) => boundsOf([lines[outline] as Point[]]) as Bounds,
  );
  /** The piece that a part of a drawing lies in, by its first point, else the nearest by its box. */
  const owner = (draft: Draft) => {
    const [[x, y]] = pointsOf(draft) as [Point];
    const within = pieces.findIndex(({ outline }) =>
      inZone([lines[outline] as Point[]], [x, y]),
    );
    const far = boxes.map((box) =>
      Math.hypot(
        Math.max(box.x - x, 0, x - box.x - box.width),
        Math.max(box.y - y, 0, y - box.y - box.height),
      ),
    );
    return within < 0 ? far.indexOf(Math.min(...far)) : within;
  };
  const owned = items.map(({ item, drafts }) =>
    item.kind === "picture" ? null : drafts.map(owner),
  );
  return pieces.map(({ outline, holes }, index) => {
    const own = [outline, ...holes].map((at) => loops[at] as Draft);
    return {
      loops: own,
      items: items.flatMap(({ item, drafts }, at): PieceItem[] => {
        const owners = owned[at];
        const kept = owners
          ? drafts.filter((_, each) => owners[each] === index)
          : own;
        return kept.length > 0 ? [{ item, drafts: kept }] : [];
      }),
    };
  });
}

/** The seams that a way of cutting takes, and the pieces that they leave. */
function divided(
  start: Node,
  way: Way,
  most: SplitPlan["most"],
  rules: SeamRules,
  box: Bounds,
  moved: Readonly<Record<string, number>>,
): { cuts: Cut[]; leaves: Node[] } {
  const limit = {
    x: way.turned ? most.height : most.width,
    y: way.turned ? most.width : most.height,
  };
  const cuts: Cut[] = [];
  const divide = (node: Node): Node[] => {
    const own = boundsOf([pointsOf(node.loops[0] as Draft)]) as Bounds;
    const axis = ([way.first, way.first === "x" ? "y" : "x"] as const).find(
      (each) => sizeOf(own, each) > limit[each] + 1e-6,
    );
    if (!axis) {
      return [node];
    }
    const low = axis === "x" ? box.x : box.y;
    // The numbers of the seams go on from those before; how many come is known once they lie.
    const first = cuts.length;
    const asked = Array.from({ length: MOST_PIECES }, (_, at) => {
      const at0 = moved[String(first + at + 1)];
      return at0 === undefined ? undefined : low + at0;
    });
    const seams = placeSeams(
      groundOf(node, box),
      axis,
      limit[axis],
      rules,
      asked,
    );
    if ("why" in seams) {
      throw seams.why === "range"
        ? refused("split.refused.range", {
            seam: first + seams.seam + 1,
            from: Math.ceil((seams.from - low) * 10) / 10,
            to: Math.floor((seams.to - low) * 10) / 10,
          })
        : refused("split.refused.narrow", { width: tenth(seams.width) });
    }
    if (cuts.length + seams.length >= MOST_PIECES) {
      throw refused("split.refused.pieces", { most: MOST_PIECES });
    }
    const along = axis === "x" ? own.y : own.x;
    const made = seams.map(
      (seam, at): Cut => ({
        ...seam,
        id: String(first + at + 1),
        start: along,
        end: along + sizeOf(own, axis === "x" ? "y" : "x"),
        before: [],
        after: [],
      }),
    );
    cuts.push(...made);
    const parts: { node: Node; at: number }[] = [];
    let rest: Node = node;
    for (const [at, seam] of made.entries()) {
      const { before, after } = cutNode(rest, seam, rules.kerf);
      parts.push(...fallenApart(before).map((each) => ({ node: each, at })));
      rest = after;
    }
    parts.push(
      ...fallenApart(rest).map((each) => ({ node: each, at: made.length })),
    );
    return parts.flatMap(({ node: each, at }) => {
      const leaves = divide(each);
      made[at]?.before.push(...leaves);
      made[at - 1]?.after.push(...leaves);
      return leaves;
    });
  };
  return { leaves: divide(start), cuts };
}

/** A node cut along a seam: the edge of each side half a kerf beyond it. */
function cutNode(
  { loops, items }: Node,
  seam: Seam,
  kerf: number,
): { before: Node; after: Node } {
  const half = (side: "before" | "after"): Node => {
    const grown = side === "before" ? kerf / 2 : -kerf / 2;
    const sideOf = (drafts: readonly Draft[], as: CutAs) => {
      const sides = cutAlong(drafts, seam, as, grown);
      if (!sides) {
        throw refused("split.refused.crossed");
      }
      return sides[side];
    };
    return {
      loops: sideOf(loops, "outline"),
      items: items.flatMap(({ item, drafts }) => {
        const own = sideOf(drafts, item.as);
        return own.length > 0 ? [{ item, drafts: own }] : [];
      }),
    };
  };
  return { before: half("before"), after: half("after") };
}

/** How much the pieces may have more or less area than the part and its seams, as a share and in mm². */
const SAME_AREA = [1e-6, 0.1] as const;

/** The bed of the machine that cuts the part, and the machine; a DocumentError where nothing cuts it. */
function bedFor(
  document: Document,
  plate: number,
  processes: ReadonlySet<ReturnType<typeof processOf>>,
  box: Bounds,
  { own = [], machine: fallback }: SplitAsk,
): { machine: Machine | null; bed: SplitPlan["bed"] } {
  const artboard = plateArtboard(document, plate);
  const named = machineOf(artboard, own);
  // The devices that the part goes through, as the O1 prints what the X1 cuts.
  const through = [...processes].flatMap((process) =>
    madeBy(document, plate, process).flatMap(
      ({ device }) => MACHINES.find((each) => each.id === device) ?? [],
    ),
  );
  const cutter =
    MACHINES.find(
      (each) => each.id === madeBy(document, plate, "cut").at(-1)?.device,
    ) ?? named;
  if (cutter && !cutter.processes.includes("cut")) {
    throw refused("split.refused.machine", { machine: cutter.name });
  }
  const within =
    box.width <= artboard.width + 1e-6 && box.height <= artboard.height + 1e-6;
  // An artboard of no machine that holds the part is a sheet, which some machine has to cut.
  const machine = cutter ?? (within ? (fallback ?? null) : null);
  const beds = [artboard, ...through, ...(machine ? [machine] : [])];
  return {
    machine,
    bed: {
      width: Math.min(...beds.map(({ width }) => width)),
      height: Math.min(...beds.map(({ height }) => height)),
    },
  };
}

/** What keeps the part from being changed; nothing where it may be. */
function held(document: Document, { part, items }: Gathered): void {
  const ids = new Set([...part.objects, ...items.map(({ id }) => id)]);
  for (const layer of document.layers) {
    for (const id of layer.objects) {
      const object = document.objects[id] as DrawObject;
      if (ids.has(id) && (layer.locked || object.locked)) {
        throw refused("split.refused.locked", { name: object.name });
      }
    }
  }
}

/**
 * Makes sure that no part of another plate goes as a hole or a drawing of this one, which
 * reaches over that plate: where some of what lies there lies under it and some beside it,
 * nothing tells whose it is, but for what shares its path or its group.
 */
function notOver(document: Document, { part, items }: Gathered): void {
  const [outline] = part.objects as [Id];
  const { group } = document.objects[outline] as DrawObject;
  const { x, y } = boundsOf([part.outline]) as Bounds;
  const start = plateAt(document, x, y);
  const lying = new Set([...part.objects, ...items.map(({ id }) => id)]);
  for (let plate = 0; plate < platesOf(document); plate += 1) {
    const there = plateObjects(document, plate).filter((id) => {
      const object = document.objects[id] as DrawObject;
      return (
        id !== outline && !object.helper && !(group && object.group === group)
      );
    });
    const under = there.filter((id) => lying.has(id)).length;
    if (plate !== start && under > 0 && under < there.length) {
      throw refused("split.refused.over", {
        name: part.name,
        plate: plate + 1,
      });
    }
  }
}

/** Whether a piece fits onto the bed as it lies, or turned by a quarter. */
const fitsOn = (box: Box, most: SplitPlan["most"]) =>
  box.width <= most.width + 1e-6 && box.height <= most.height + 1e-6;

const quarter = ({ width, height }: Box) => ({
  x: 0,
  y: 0,
  width: height,
  height: width,
});

/**
 * The best way to cut a part apart, before anybody moved a seam: of all of them the one
 * with the fewest pieces, as the part lies or turned upright where it lies at an angle, and
 * what it is cut for.
 */
function bestWay(document: Document, ref: string, ask: SplitAsk) {
  const whole = onOnePlate(document);
  const found = gathered(whole, ref);
  const { part } = found;
  held(document, found);
  if (Object.values(document.objects).some(({ variant }) => variant)) {
    throw refused("split.refused.variants");
  }
  const outline = part.objects[0] as Id;
  const plate = plateOf(document, outline);
  notOver(document, found);
  if (isTwoSided(document, plate)) {
    throw refused("split.refused.sides", { name: part.name });
  }
  if (ask.joint === "fingers" && ask.thickness < LEAST_FINGERS) {
    throw refused("split.refused.thin", { least: LEAST_FINGERS });
  }
  const upright = boundsOf([part.outline]) as Bounds;
  const { machine, bed } = bedFor(
    document,
    plate,
    new Set(
      [outline, ...found.items.map(({ id }) => id)].map((id) =>
        processOf(document, id),
      ),
    ),
    upright,
    ask,
  );
  const margin = ask.margin ?? NEST_MARGIN;
  const most = {
    width: Math.min(ask.width ?? bed.width - 2 * margin, bed.width),
    height: Math.min(ask.height ?? bed.height - 2 * margin, bed.height),
  };
  if (Math.min(most.width, most.height) < LEAST_PIECE) {
    throw refused("split.refused.small", { least: LEAST_PIECE });
  }
  if (fitsOn(upright, most) || fitsOn(quarter(upright), most)) {
    throw refused("split.refused.fits", {
      name: part.name,
      width: tenth(upright.width),
      height: tenth(upright.height),
      across: tenth(most.width),
      down: tenth(most.height),
    });
  }
  const layer = layerHolding(document, outline);
  const kerfBy =
    machine?.id === "c1"
      ? ("blade" as const)
      : (layer.kerf ?? 0) > 0
        ? ("export" as const)
        : ("seams" as const);
  const rules: SeamRules = {
    joint: ask.joint,
    thickness: ask.thickness,
    kerf: kerfBy === "seams" ? ask.kerf(layer) : 0,
  };
  const least = leastBox(part.outline);
  const middle: Point = [
    upright.x + upright.width / 2,
    upright.y + upright.height / 2,
  ];
  const turns = [0, ...(Math.abs(least.angle) > 0.5 ? [-least.angle] : [])];
  // Of all the ways the one with the fewest pieces, the first of those: as it lies.
  const tries = turns.flatMap((degrees) => {
    const matrix = turnAbout(degrees, middle);
    // As it lies, to the last digit.
    const place = (drafts: readonly Draft[]) =>
      degrees === 0 ? [...drafts] : placedDrafts(drafts, matrix);
    const loops = place(found.loops);
    const box = boundsOf([pointsOf(loops[0] as Draft)]) as Bounds;
    const items = found.items.map((item) => ({
      ...item,
      drafts: place(item.drafts),
    }));
    const start: Node = {
      loops,
      items: items.map((item) => ({ item, drafts: item.drafts })),
    };
    const flat = fitsOn(box, most);
    if (degrees !== 0 && (flat || fitsOn(quarter(box), most))) {
      const angle = Math.abs(degrees);
      throw refused("split.refused.turn", {
        name: part.name,
        angle: tenth(flat ? angle : 90 - angle),
      });
    }
    return (["x", "y"] as const).flatMap((first) =>
      [false, true].map((turned) => ({
        way: { first, turned },
        matrix,
        start,
        box,
        items,
        ...worthOf(start, { first, turned }, most, rules, box),
      })),
    );
  });
  const best = tries.reduce((one, other) =>
    other.pieces < one.pieces ||
    (other.pieces === one.pieces && other.cost < one.cost - BETTER)
      ? other
      : one,
  );
  const holes = new Map(
    [...found.holes].map(([draft, id]) => [
      best.start.loops[found.loops.indexOf(draft)] as Draft,
      id,
    ]),
  );
  const { taken } = found;
  return { part, plate, holes, taken, machine, bed, most, rules, kerfBy, best };
}

/** The best way of the last part that was asked for, as each move of a seam asks for the same again. */
let known:
  | {
      readonly document: Document;
      readonly key: string;
      readonly way: ReturnType<typeof bestWay>;
    }
  | undefined;

/**
 * The plan of the pieces of a part, by its id or its name, or the largest part of a group,
 * its seams where they hurt least or where they were moved to. A DocumentError where it
 * can't be split sensibly, with why.
 */
export function splitPlan(
  document: Document,
  ref: string,
  ask: SplitAsk,
): SplitPlan {
  const { moved = {}, ...rest } = ask;
  const key = JSON.stringify([ref, rest, document.layers.map(ask.kerf)]);
  if (known?.document !== document || known.key !== key) {
    known = { document, key, way: bestWay(document, ref, ask) };
  }
  const { rules, best, ...found } = known.way;
  const { most } = found;
  const { cuts, leaves } = divided(
    best.start,
    best.way,
    most,
    rules,
    best.box,
    moved,
  );
  checkArea(best.start, leaves, cuts, rules.kerf);
  const boxes = new Map(
    leaves.map((leaf) => [
      leaf,
      boundsOf([pointsOf(leaf.loops[0] as Draft)]) as Bounds,
    ]),
  );
  const order = readingOrder(leaves, (leaf) => boxes.get(leaf) as Bounds);
  const numbers = (nodes: readonly Node[]) =>
    nodes.map((node) => order.indexOf(node) + 1).sort((a, b) => a - b);
  return {
    ...found,
    box: best.box,
    matrix: best.matrix,
    loops: best.start.loops,
    items: best.items,
    kerf: rules.kerf,
    joint: ask.joint,
    seams: cuts.map((cut) => ({
      ...cut,
      before: numbers(cut.before),
      after: numbers(cut.after),
    })),
    pieces: order.map((leaf, at) => ({
      number: at + 1,
      ...leaf,
      box: boxes.get(leaf) as Bounds,
      turned: !fitsOn(boxes.get(leaf) as Bounds, most),
    })),
  };
}

/** How much less the seams of another way of cutting cost, for it to be taken before the first with as few pieces. */
const BETTER = 1;

/**
 * The seams that need glue though their joint holds without: those with no tab at all, as
 * nowhere is there room for one, and those that pass a place too narrow for one.
 */
export function seamsToGlue({ joint, seams }: SplitPlan): {
  readonly plain: readonly string[];
  readonly gaps: readonly string[];
} {
  const tabbed = joint === "straight" ? [] : seams;
  return {
    plain: tabbed.flatMap(({ id, tabs }) => (tabs.length === 0 ? [id] : [])),
    gaps: tabbed.flatMap(({ id, tabs, contacts }) =>
      tabs.length > 0 &&
      contacts.some(
        ([from, to]) => !tabs.some(({ at }) => at > from && at < to),
      )
        ? [id]
        : [],
    ),
  };
}

/** How many pieces a way of cutting leaves, and what its seams cost; more than any other where it can't be cut so. */
function worthOf(
  start: Node,
  way: Way,
  most: SplitPlan["most"],
  rules: SeamRules,
  box: Bounds,
): { pieces: number; cost: number } {
  try {
    const { cuts, leaves } = divided(start, way, most, rules, box, {});
    return {
      pieces: leaves.length,
      cost: cuts.reduce((sum, cut) => sum + cut.cost, 0),
    };
  } catch {
    return { pieces: Number.POSITIVE_INFINITY, cost: 0 };
  }
}

/** The area of an outline less that of its holes, the outline first, in mm². */
export function materialOf([outline, ...holes]: readonly Draft[]): number {
  return holes.reduce(
    (area, hole) => area - areaOf(hole),
    areaOf(outline as Draft),
  );
}

/** Makes sure that the pieces are the part, no more and no less, before anything is cut of them. */
function checkArea(
  { loops }: Node,
  leaves: readonly Node[],
  cuts: readonly Cut[],
  kerf: number,
): void {
  const whole = materialOf(loops);
  const pieces = leaves.reduce((sum, leaf) => sum + materialOf(leaf.loops), 0);
  // Each seam gives both of its edges half a kerf, along no more than its tabs make it long.
  const seams = cuts.reduce(
    (sum, { start, end, tabs }) =>
      sum + end - start + tabs.reduce((all, { size }) => all + 4 * size, 0),
    0,
  );
  const [share, more] = SAME_AREA;
  const off = pieces - whole;
  if (
    !(off > -whole * share - more && off < whole * share + more + kerf * seams)
  ) {
    throw refused("split.refused.crossed");
  }
}

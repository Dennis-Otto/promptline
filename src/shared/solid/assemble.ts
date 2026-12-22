/**
 * The parts put together in 3D by themselves, as decision 0481 says: from the joints of
 * their outlines, without the agent placing each part by hand. The agent thought for
 * 221 s over the parts of a puzzle box and for 376 s over a plane of slotted plates
 * before it placed them. A box of the box generator goes together by its numbers, its
 * lid on top; a hinge, a latch or a number lock of the kits goes on the box it belongs
 * to, with its joints; the other parts by their slots and tabs: a tab into a mortise of
 * the same length, two open slots crossed into each other, and a part through a
 * mortise as long as it is wide, as the wing of a plane through its fuselage. Each
 * placement is tried both ways round and kept where the fit of the parts says it fits.
 * A part that nothing joins lies flat beside the others, named, so that the agent or
 * the user places it.
 *
 * Plain functions, so that the window, the chat and the tests assemble alike.
 */
import {
  type Assembly,
  FACINGS,
  type Frame,
  frameOf,
  type Joint,
  type Placement,
  thickOf,
  unitAxis,
  type Vector,
  worldBox,
  worldPoint,
} from "../document/assembly.ts";
import { zoneTest } from "../document/bed.ts";
import { type BoxSize, boxPanels, panelsOf } from "../document/box.ts";
import {
  type BoxContext,
  kitMembers,
  type Mechanism,
  mechanismAssembly,
} from "../document/mechanism.ts";
import type {
  Document,
  DrawObject,
  Group,
  Id,
  Matrix,
} from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import { KeyQueue } from "../key-queue.ts";
import type { ChosenPart } from "./build.ts";
import { outOfBuild } from "./check.ts";
import {
  FIT_PRESS,
  fitsWrong,
  type PartFit,
  partFits,
  SQUARE_SHARE,
  squareShare,
} from "./fit.ts";
import { holeShape } from "./moves.ts";
import { placedBox, type SolidPart } from "./parts.ts";
import { ownThicknesses, type SheetAsked } from "./sheets.ts";

/** How far apart the things that are assembled each on their own lie along x, in mm. */
export const ASSEMBLY_GAP = 20;

/** How far a slot may be wider or narrower than the material and still take it, in mm, at least. */
const SLOT_PLAY = 0.6;

/** How much longer than a tab or a part a mortise may be and still hold it, in mm, at least. */
const LENGTH_PLAY = 1;

/** How nearly two directions run the same way, as a cosine, or stand upright on each other. */
const ALIGNED = 0.999;

/**
 * How far the sides of a slot or a tab may lean from a right angle and still count, as
 * the sine of the angle, 8°: an outline traced or imported from another app is seldom
 * quite square, and a model car of 141 parts had none of its slots square to 0.06°.
 */
const SQUARE = Math.sin((8 * Math.PI) / 180);

/** How nearly the directions of two features that meet agree, as a cosine, 5°. */
const AGREE = Math.cos((5 * Math.PI) / 180);

/** How nearly two directions stand upright on each other, as the cosine between them, 5° off. */
const ASKEW = Math.sin((5 * Math.PI) / 180);

/** How far apart the points of a part lie that tell whether it runs into another, in mm, at least. */
const SAMPLE_STEP = 1.5;

/** The most points of a part that tell it, for a large part, which takes them further apart. */
const MOST_SAMPLES = 4000;

/** How many of those points in the material of another part show that it runs into it. */
const COLLIDE = 2;

/** How far apart the depths of two open slots of a part may be and still be alike, in mm. */
const TWIN_DEPTH = 0.1;

/** The steps along which the material past the bottom of an open slot is measured, in mm. */
const REST_STEP = 0.1;

/** The test of the material of each part, made once for it: the search asks it about many points. */
const materials = new WeakMap<SolidPart, (point: Point) => boolean>();

/** Whether a point of a part's plate is its material: inside its outline and in none of its holes. */
function materialOf(part: SolidPart): (point: Point) => boolean {
  let test = materials.get(part);
  if (!test) {
    test = zoneTest([part.outline, ...part.holeLines]);
    materials.set(part, test);
  }
  return test;
}

/** Which box each kit goes on, by the ids of their groups: null for none, the kit on its own. */
export interface AssembleRequest {
  readonly on?: Readonly<Record<Id, Id | null>>;
  /** How thick the parts are that aren't as thick as the material, besides those that say so already. */
  readonly sheets?: readonly SheetAsked[] | undefined;
}

/** How thick each part is that isn't as thick as the material, by its id. */
type Own = ReadonlyMap<string, number>;

/** A placement of a part, which says how thick the part is where that isn't the material. */
function asThickAs(placement: Placement, own: number | undefined): Placement {
  return own === undefined ? placement : { ...placement, thickness: own };
}

/** How a group of parts went together. */
export interface AssembledGroup {
  /** The name of the box or kit, or of the first part of parts joined by their slots. */
  readonly name: string;
  readonly by: "box" | "kit" | "slots";
  /** The names of its parts. */
  readonly parts: readonly string[];
  /** The name of the box that a kit went on. */
  readonly on?: string;
  /** Why a kit stayed on its own, though a box was there. */
  readonly alone?: string;
}

/** The parts assembled, and what went how. */
export interface Assembled {
  /** Where the parts lie and how they move, as place_parts and set_joints keep them. */
  readonly parts: Readonly<Record<string, Placement>>;
  readonly joints: Readonly<Record<string, Joint>>;
  readonly groups: readonly AssembledGroup[];
  /** The parts that nothing joins, each by its name, which lie flat beside the others. */
  readonly loose: readonly string[];
  /** The parts that stay out as a test, a sample, a spare or a jig, by their names. */
  readonly tests: readonly string[];
  /** The parts whose fit shows that they lie wrong, by their names. */
  readonly wrong: readonly string[];
}

const tidy = (value: number) => {
  const rounded = Math.round(value * 1e6) / 1e6;
  return Object.is(rounded, -0) ? 0 : rounded;
};
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = ([a, b, c]: Vector, [d, e, f]: Vector): Vector => [
  b * f - c * e,
  c * d - a * f,
  a * e - b * d,
];
const plus = (a: Vector, b: Vector): Vector => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
const times = (a: Vector, factor: number): Vector => [
  a[0] * factor,
  a[1] * factor,
  a[2] * factor,
];
const neg = (a: Vector) => times(a, -1);
const tidied = (a: Vector): Vector => [tidy(a[0]), tidy(a[1]), tidy(a[2])];
const near = (a: Vector, b: Vector) => dot(a, b) >= ALIGNED;
/** A direction on the plate as it runs in the world, by the frame's x and down. */
const along = (x: Vector, down: Vector, [u, v]: Point): Vector =>
  plus(times(x, u), times(down, v));

/** The frame of a part facing each way of the six at the origin, unturned. */
const UNTURNED = Object.fromEntries(
  FACINGS.map((facing) => [
    facing,
    frameOf({ at: [0, 0, 0], facing, turn: 0 }),
  ]),
) as Record<(typeof FACINGS)[number], Frame>;

/**
 * The placement whose plate's x and down run along two directions of the world, with a
 * point of the plate, from the top left corner of the part's box, at a point of the world
 * at a depth in the material: facing the way of the six nearest to its laser side, and
 * tilted from there where it faces none of them.
 */
export function placementFrom(
  x: Vector,
  down: Vector,
  point: Point,
  world: Vector,
  depth = 0,
): Placement {
  const normal = cross(x, neg(down));
  const facing = FACINGS.reduce((best, each) =>
    dot(UNTURNED[each].normal, normal) > dot(UNTURNED[best].normal, normal)
      ? each
      : best,
  );
  const straight = UNTURNED[facing].normal;
  const axis = cross(straight, normal);
  const tilt = near(straight, normal)
    ? undefined
    : {
        axis: unitAxis(axis),
        degrees: tidy(
          (Math.atan2(Math.hypot(...axis), dot(straight, normal)) * 180) /
            Math.PI,
        ),
      };
  const base = tilt
    ? frameOf({ at: [0, 0, 0], facing, turn: 0, tilt })
    : UNTURNED[facing];
  const angle =
    (Math.atan2(dot(cross(base.x, x), base.normal), dot(base.x, x)) * 180) /
    Math.PI;
  const at = plus(
    plus(world, neg(along(x, down, point))),
    times(normal, depth),
  );
  return {
    at: tidied(at),
    facing,
    turn: tidy(angle),
    ...(tilt ? { tilt } : {}),
  };
}

/**
 * A placement of a part as drawn, by its own coordinates, made one of the part as the
 * plate shows it: turned or mirrored by the transform of its object, as nesting turns
 * parts. `own` is the point of its own coordinates that the placement's corner means. A
 * part mirrored on the plate has its laser side on the other face, its material behind
 * it where it was. It stays as thick as the placement says.
 */
export function asCut(
  placement: Placement,
  own: Point,
  transform: Matrix,
  box: { readonly x: number; readonly y: number },
  thickness: number,
): Placement | null {
  const frame = frameOf(placement);
  const [a, b, c, d, e, f] = transform;
  const det = a * d - b * c;
  if (Math.abs(Math.abs(det) - 1) > 1e-6) {
    // A part scaled on the plate is no longer as its numbers say.
    return null;
  }
  // The inverse of the transform's turn: from the plate back to the part's own coordinates.
  const back = (u: number, v: number): Point => [
    (d * u - c * v) / det,
    (-b * u + a * v) / det,
  ];
  const x = along(frame.x, frame.down, back(1, 0));
  const down = along(frame.x, frame.down, back(0, 1));
  const corner = back(box.x - e, box.y - f);
  const world = worldPoint(
    frame,
    [corner[0] - own[0], corner[1] - own[1]],
    det < 0 ? thickOf(placement, thickness) : 0,
  );
  return asThickAs(placementFrom(x, down, [0, 0], world), placement.thickness);
}

/** The world box of placed parts together, by their outlines. */
function boundsOf(
  placed: readonly ChosenPart[],
  thickness: number,
): { min: Vector; max: Vector } {
  const boxes = placed.map((each) =>
    placedBox(each.part, each.placement, thickness),
  );
  const pick = (end: "min" | "max", choose: (...values: number[]) => number) =>
    [0, 1, 2].map((axis) =>
      choose(...boxes.map((box) => box[end][axis] as number)),
    ) as unknown as Vector;
  return { min: pick("min", Math.min), max: pick("max", Math.max) };
}

/** A placement moved by a vector. */
function moved(placement: Placement, by: Vector): Placement {
  return { ...placement, at: tidied(plus(placement.at, by)) };
}

/** A joint moved by a vector. */
function movedJoint(joint: Joint, by: Vector): Joint {
  return {
    ...joint,
    from: tidied(plus(joint.from, by)),
    to: tidied(plus(joint.to, by)),
  };
}

/** The part of an object, where it gives one. */
function partOfObject(
  parts: readonly SolidPart[],
  id: Id,
): SolidPart | undefined {
  return parts.find((part) => part.sources[0]?.object === id);
}

/**
 * Where the panels of a box lie by its numbers: its front along x at y = 0, from x = 0,
 * on the floor. Each lies by its face outside, so that a panel of another sheet, as a
 * thin front of acrylic, ends flush with the others there; `lid` is how thick the lid is.
 */
function boxPlacements(size: BoxSize, lid: number): Record<string, Placement> {
  const panels = boxPanels({ ...size, kerf: 0 });
  const [bottom, front] = panels as [(typeof panels)[0], (typeof panels)[0]];
  const [W, D, H] = [bottom.width, bottom.height, front.height];
  return {
    bottom: { at: [0, 0, 0], facing: "down", turn: 0 },
    front: { at: [0, 0, H], facing: "front", turn: 0 },
    back: { at: [W, D, H], facing: "back", turn: 0 },
    left: { at: [0, D, H], facing: "left", turn: 0 },
    right: { at: [W, 0, H], facing: "right", turn: 0 },
    lid: { at: [0, D, size.hinged ? H + lid : H], facing: "up", turn: 0 },
  };
}

/** The own coordinates of a part's outline: back through the transform of its object. */
function ownCorner(part: SolidPart, transform: Matrix): Point {
  const [a, b, c, d, e, f] = transform;
  const det = a * d - b * c;
  const own = part.outline.map(
    ([u, v]): Point => [
      (d * (u - e) - c * (v - f)) / det,
      (-b * (u - e) + a * (v - f)) / det,
    ],
  );
  return [
    Math.min(...own.map((point) => point[0])),
    Math.min(...own.map((point) => point[1])),
  ];
}

/** A box of the generator put together: its panels by their names, and its context for kits. */
interface BoxBuilt {
  readonly group: Group & { readonly box: BoxSize };
  readonly placed: ChosenPart[];
  readonly context: BoxContext | null;
}

function buildBox(
  document: Document,
  parts: readonly SolidPart[],
  group: Group & { readonly box: BoxSize },
  own: Own,
): BoxBuilt | null {
  const size = group.box;
  const panels = boxPanels({ ...size, kerf: 0 });
  const members = panelsOf(document, group.id).map(({ id }) => id);
  const ownOf = (name: string) => {
    const at = panels.findIndex((panel) => panel.name === name);
    const part = partOfObject(parts, members[at] ?? "");
    return part && own.get(part.id);
  };
  const lid = ownOf("lid") ?? size.thickness;
  const wanted = boxPlacements(size, lid);
  if (members.length !== panels.length) {
    return null;
  }
  const placed: ChosenPart[] = [];
  const ids: Record<string, string> = {};
  for (const [at, member] of members.entries()) {
    const part = partOfObject(parts, member);
    const panel = panels[at] as (typeof panels)[0];
    const object = document.objects[member] as DrawObject;
    const placement = part
      ? asCut(
          asThickAs(wanted[panel.name] as Placement, ownOf(panel.name)),
          [0, 0],
          object.transform,
          part.box,
          size.thickness,
        )
      : null;
    if (!(part && placement)) {
      return null;
    }
    placed.push({ part, placement, name: part.name });
    ids[panel.name] = part.id;
  }
  const [bottom, front] = panels as [(typeof panels)[0], (typeof panels)[0]];
  return {
    group,
    placed,
    context: ids.lid
      ? {
          width: bottom.width,
          depth: bottom.height,
          walls: front.height,
          top: size.hinged ? front.height + lid : front.height,
          lid: ids.lid,
          back: ids.back as string,
          front: ids.front as string,
        }
      : null,
  };
}

/** A kit of the mechanisms put together, on a box or on its own. */
interface KitBuilt {
  readonly group: Group;
  readonly placed: ChosenPart[];
  readonly joints: Record<string, Joint>;
  readonly on: BoxBuilt | null;
  readonly alone?: string;
}

function buildKit(
  document: Document,
  parts: readonly SolidPart[],
  group: Group,
  m: Mechanism,
  box: BoxBuilt | null,
  material: number,
  own: Own,
): KitBuilt | null {
  const members = kitMembers(document, group.id).flatMap(({ id }) => {
    const part = partOfObject(parts, id);
    return part ? [{ id, part }] : [];
  });
  const ids = members.map((each) => each.part.id);
  const sizes = members.map((each) => each.part.box);
  // A kit is cut from one sheet: that of its first part.
  const thickness = own.get(ids[0] as string) ?? material;
  const make = (context: BoxContext | undefined) =>
    mechanismAssembly(m, ids, sizes, thickness, context);
  let laid: ReturnType<typeof make>;
  let alone: string | undefined;
  let on = box?.context ? box : null;
  if (box && !box.context) {
    alone = `${box.group.name} has no lid.`;
  }
  try {
    laid = make(on?.context ?? undefined);
  } catch (error) {
    if (!on) {
      return null;
    }
    // The kit doesn't fit the box: it goes together on its own, and says why.
    alone = (error as Error).message;
    on = null;
    try {
      laid = make(undefined);
    } catch {
      return null;
    }
  }
  const placed: ChosenPart[] = [];
  for (const { id, part } of members) {
    const object = document.objects[id] as DrawObject;
    const placement = asCut(
      asThickAs(laid.parts[part.id] as Placement, own.get(part.id)),
      ownCorner(part, object.transform),
      object.transform,
      part.box,
      thickness,
    );
    if (!placement) {
      return null;
    }
    const glued = (laid.parts[part.id] as Placement).on;
    placed.push({
      part,
      placement: glued === undefined ? placement : { ...placement, on: glued },
      name: part.name,
    });
  }
  // The joints of a kit take the name of the kit, so that two kits keep theirs apart:
  // "Hinge 1 lid", "Lock 1 disc 2", and "Latch 1" for the latch of Latch 1.
  const joints = Object.fromEntries(
    Object.entries(laid.joints).map(([name, joint]) => [
      group.name.toLowerCase().startsWith(name.toLowerCase())
        ? group.name
        : `${group.name} ${name.toLowerCase()}`,
      joint,
    ]),
  );
  return {
    group,
    placed,
    joints,
    on,
    ...(alone === undefined ? {} : { alone }),
  };
}

/** A slot-like feature of a part's outline or holes, on its plate. */
type Feature = {
  /** How thick the part is that it takes, in mm, by its own width or depth: a slot as wide as the wall in it, a tab as long as its board is thick. */
  readonly takes: number;
} & (
  | {
      /** A hole as long as a tab or a part across it, as wide as the material. */
      readonly kind: "mortise";
      readonly centre: Point;
      readonly along: Point;
      readonly length: number;
    }
  | {
      /**
       * A slot open at the edge, as wide as the material: its mouth, the way into the
       * part, how deep and how wide, and how far the material goes on past its bottom.
       */
      readonly kind: "notch";
      readonly mouth: Point;
      readonly into: Point;
      readonly depth: number;
      readonly width: number;
      readonly rest: number;
    }
  | {
      /**
       * A gap in an edge as deep as the material, between two fingers or at the end of
       * an edge: its middle, the way along it, how long; a tab of another part goes in,
       * the two at a right angle, as at the corner of a box.
       */
      readonly kind: "socket";
      readonly centre: Point;
      readonly along: Point;
      readonly length: number;
    }
  | {
      /** A tab standing out as far as the material is thick: the middle of its base, the way out, the way along it, how long. */
      readonly kind: "tab";
      readonly base: Point;
      readonly out: Point;
      readonly along: Point;
      readonly length: number;
    }
);

const minus2 = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const length2 = (a: Point) => Math.hypot(a[0], a[1]);
const unit2 = (a: Point): Point => [a[0] / length2(a), a[1] / length2(a)];
const dot2 = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const cross2 = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
const step2 = (a: Point, way: Point, by: number): Point => [
  a[0] + way[0] * by,
  a[1] + way[1] * by,
];

/** The corners of an outline: its points without those on a straight line between two others. */
function corners(points: readonly Point[]): Point[] {
  const kept = points.filter((point, at) => {
    const before = points[(at + points.length - 1) % points.length] as Point;
    return length2(minus2(point, before)) > 1e-6;
  });
  return kept.filter((point, at) => {
    const before = kept[(at + kept.length - 1) % kept.length] as Point;
    const after = kept[(at + 1) % kept.length] as Point;
    const [a, b] = [minus2(point, before), minus2(after, point)];
    return Math.abs(cross2(a, b)) > 1e-3 * length2(a) * length2(b);
  });
}

/** How far a slot may be wider or narrower than the material, or a tab longer or shorter, and still take it, in mm. */
function playOf(thickness: number): number {
  return Math.max(SLOT_PLAY, thickness / 4);
}

/** Whether a width is that of the material, a slot that takes it. */
function asThick(width: number, thickness: number): boolean {
  return Math.abs(width - thickness) <= playOf(thickness);
}

/** Whether the features of two parts take each other: each made for a part as thick as the other. */
function takeEachOther(
  one: Feature,
  thickOne: number,
  other: Feature,
  thickOther: number,
): boolean {
  return asThick(one.takes, thickOther) && asThick(other.takes, thickOne);
}

/** The points of an open line that the straight line between those kept around each misses by more than a tolerance, its ends kept. */
function keptPoints(points: readonly Point[], tolerance: number): Point[] {
  const first = points[0] as Point;
  const last = points[points.length - 1] as Point;
  const chord = minus2(last, first);
  const span = length2(chord);
  let worst = 0;
  let at = 0;
  for (let index = 1; index < points.length - 1; index += 1) {
    const offset = minus2(points[index] as Point, first);
    const off = Math.abs(cross2(chord, offset)) / span;
    if (off > worst) {
      worst = off;
      at = index;
    }
  }
  return worst <= tolerance
    ? [first, last]
    : [
        ...keptPoints(points.slice(0, at + 1), tolerance).slice(0, -1),
        ...keptPoints(points.slice(at), tolerance),
      ];
}

/**
 * A closed outline without what stands out of its straight edges by no more than a
 * tolerance: the ribs of a press fit in its slots, the wobble of an outline imported or
 * traced, the many points of a rounded corner. From the point furthest left, a corner of
 * the outline, and the point furthest from it.
 */
export function straightened(
  outline: readonly Point[],
  tolerance: number,
): Point[] {
  const points = outline.filter(
    (point, at) =>
      length2(
        minus2(
          point,
          outline[(at + outline.length - 1) % outline.length] as Point,
        ),
      ) > 1e-6,
  );
  if (points.length < 4) {
    return points;
  }
  const left = points.reduce(
    (best, point, at) => (point[0] < (points[best] as Point)[0] ? at : best),
    0,
  );
  const ring = [...points.slice(left), ...points.slice(0, left)];
  const far = ring.reduce(
    (best, point, at) =>
      length2(minus2(point, ring[0] as Point)) >
      length2(minus2(ring[best] as Point, ring[0] as Point))
        ? at
        : best,
    0,
  );
  return [
    ...keptPoints(ring.slice(0, far + 1), tolerance).slice(0, -1),
    ...keptPoints([...ring.slice(far), ring[0] as Point], tolerance).slice(
      0,
      -1,
    ),
  ];
}

/**
 * The mortises, open slots, gaps in its edges and tabs of a part that take a part of any
 * of the thicknesses given, those of the parts that it may meet: from its outline
 * straightened, so that ribs, rounded corners and corners a little off square leave them
 * as they are meant.
 */
export function featuresOf(
  part: SolidPart,
  ...sheets: readonly number[]
): Feature[] {
  const material = materialOf(part);
  const features: Feature[] = [];
  for (const hole of part.holeLines) {
    const shape = holeShape(hole);
    if (
      shape?.kind === "slot" &&
      sheets.some((sheet) => asThick(shape.width, sheet))
    ) {
      features.push({
        kind: "mortise",
        centre: shape.centre,
        along: shape.along,
        length: shape.length,
        takes: shape.width,
      });
    }
  }
  const points = corners(
    straightened(part.outline, playOf(Math.min(...sheets))),
  );
  points.forEach((start, at) => {
    const p1 = points[(at + 1) % points.length] as Point;
    const p2 = points[(at + 2) % points.length] as Point;
    const p3 = points[(at + 3) % points.length] as Point;
    const [a, b, c] = [minus2(p1, start), minus2(p2, p1), minus2(p3, p2)];
    const along = unit2(b);
    if (
      !(
        Math.abs(dot2(unit2(a), along)) <= SQUARE &&
        Math.abs(dot2(unit2(c), along)) <= SQUARE &&
        dot2(a, c) < 0
      )
    ) {
      return;
    }
    // The way of its first side, square to its middle side, so that the ways of a
    // feature stand upright on each other where its corners are a little off square.
    const side: Point = [0 - along[1], along[0] + 0];
    const way: Point = dot2(side, a) > 0 ? side : [along[1] + 0, 0 - along[0]];
    const [la, lc] = [dot2(a, way), -dot2(c, way)];
    const lb = length2(b);
    const short = Math.min(la, lc);
    const middle: Point = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
    if (!material(step2(middle, way, -short / 2))) {
      // A gap open at the edge: a slot as wide as the material, or a gap as deep.
      if (sheets.some((sheet) => asThick(lb, sheet) && short >= sheet / 2)) {
        // How far the material goes on past its bottom, as a halving joint of two parts
        // ends flush where it goes as far as the slot of the other is deep.
        let rest = 0;
        while (material(step2(middle, way, rest + REST_STEP))) {
          rest += REST_STEP;
        }
        // The edge lies within the last step: halved down to a hundredth of a mm.
        let beyond = rest + REST_STEP;
        while (beyond - rest > 0.005) {
          const half = (rest + beyond) / 2;
          if (material(step2(middle, way, half))) {
            rest = half;
          } else {
            beyond = half;
          }
        }
        rest = beyond;
        features.push({
          kind: "notch",
          mouth: step2(middle, way, -short),
          into: way,
          depth: short,
          width: lb,
          rest: Math.round(rest * 100) / 100,
          takes: lb,
        });
      }
      if (sheets.some((sheet) => asThick(short, sheet)) && lb >= 1) {
        features.push({
          kind: "socket",
          centre: step2(middle, way, -short / 2),
          along,
          length: lb,
          takes: short,
        });
      }
    } else if (
      sheets.some((sheet) => asThick(la, sheet) && asThick(lc, sheet)) &&
      lb >= 1 &&
      // Material beside its base, as a tab stands out of an edge: not the end of a
      // strip. A finger at the end of an edge has it on one side.
      [
        step2(step2(start, along, -0.5), way, -0.5),
        step2(step2(p3, along, 0.5), way, -0.5),
      ].some(material)
    ) {
      features.push({
        kind: "tab",
        base: step2(middle, way, -(la + lc) / 2),
        out: way,
        along,
        length: lb,
        takes: (la + lc) / 2,
      });
    }
  });
  return features;
}

/** A part placed, with its frame, for the features of its plate in the world. */
function worldOf(chosen: ChosenPart, point: Point, depth = 0): Vector {
  return worldPoint(
    frameOf(chosen.placement),
    [point[0] - chosen.part.box.x, point[1] - chosen.part.box.y],
    depth,
  );
}

function wayOf(chosen: ChosenPart, way: Point): Vector {
  const frame = frameOf(chosen.placement);
  return along(frame.x, frame.down, way);
}

/** The plate's x and down of a part whose two plate directions run along two of the world. */
function axesFrom(
  first: Point,
  firstWorld: Vector,
  second: Point,
  secondWorld: Vector,
): [Vector, Vector] {
  return [
    plus(times(firstWorld, first[0]), times(secondWorld, second[0])),
    plus(times(firstWorld, first[1]), times(secondWorld, second[1])),
  ];
}

type Mortise = Extract<Feature, { kind: "mortise" }>;
type Notch = Extract<Feature, { kind: "notch" }>;
type Socket = Extract<Feature, { kind: "socket" }>;
type Tab = Extract<Feature, { kind: "tab" }>;

/** A point of a part's plate from the top left corner of its box. */
function fromCorner(part: SolidPart, point: Point): Point {
  return [point[0] - part.box.x, point[1] - part.box.y];
}

/** A placement whose laser side stands a way, its material behind: the point of its middle plane at a point of the world. */
function middleAt(
  x: Vector,
  down: Vector,
  point: Point,
  world: Vector,
  thickness: number,
): Placement {
  return placementFrom(
    x,
    down,
    point,
    plus(world, times(cross(x, neg(down)), thickness / 2)),
  );
}

/**
 * A tab of a part in a mortise or a gap in the edge of a placed one: down into it from
 * the laser side, or up from the back, each way along it; the part stands square on the
 * placed one, its middle plane through the middle of the mortise or the gap.
 */
function tabIn(
  base: ChosenPart,
  hole: Mortise | Socket,
  part: SolidPart,
  tab: Tab,
  thick: Thick,
): Placement[] {
  const normal = frameOf(base.placement).normal;
  const centre = worldOf(base, hole.centre, 0);
  const way = wayOf(base, hole.along);
  return [1, -1].flatMap((side) =>
    [1, -1].map((turn) => {
      const [x, down] = axesFrom(
        tab.out,
        times(normal, -side),
        tab.along,
        times(way, turn),
      );
      const surface =
        side === 1 ? centre : plus(centre, times(normal, -thick.base));
      return middleAt(x, down, fromCorner(part, tab.base), surface, thick.part);
    }),
  );
}

/**
 * A mortise or a gap in the edge of a part on a tab of a placed one, the tab through
 * it: its laser side or its back on the base of the tab, each way along it.
 */
function holeOn(
  base: ChosenPart,
  tab: Tab,
  part: SolidPart,
  hole: Mortise | Socket,
  thick: Thick,
): Placement[] {
  const foot = worldOf(base, tab.base, thick.base / 2);
  const out = wayOf(base, tab.out);
  const way = wayOf(base, tab.along);
  const across: Point = [-hole.along[1], hole.along[0]];
  return [1, -1].flatMap((side) =>
    [1, -1].map((turn) => {
      // The material goes out along the tab, behind the laser side or before the back.
      const normal = times(out, -side);
      const length = times(way, turn);
      const [x, down] = axesFrom(
        hole.along,
        length,
        across,
        cross(length, normal),
      );
      return placementFrom(
        x,
        down,
        fromCorner(part, hole.centre),
        foot,
        side === 1 ? 0 : thick.part,
      );
    }),
  );
}

/** Two open slots crossed: the part's runs the other way along the base's, the bottoms of the two together, its walls about the base. */
function crossed(
  base: ChosenPart,
  notch: Notch,
  part: SolidPart,
  mine: Notch,
  thick: Thick,
): Placement[] {
  const normal = frameOf(base.placement).normal;
  const mouth = worldOf(base, notch.mouth, thick.base / 2);
  const into = wayOf(base, notch.into);
  const across: Point = [-mine.into[1], mine.into[0]];
  return [1, -1].map((turn) => {
    const [x, down] = axesFrom(
      mine.into,
      neg(into),
      across,
      times(normal, turn),
    );
    return middleAt(
      x,
      down,
      fromCorner(part, mine.mouth),
      plus(mouth, times(into, notch.depth + mine.depth)),
      thick.part,
    );
  });
}

/**
 * A part through a mortise of a placed one: its side as long as the mortise along it,
 * its middle in the middle of the mortise, half on each side of the base, as a wing
 * through a fuselage.
 */
function through(
  base: ChosenPart,
  mortise: Mortise,
  part: SolidPart,
  thick: Thick,
): Placement[] {
  const normal = frameOf(base.placement).normal;
  const centre = worldOf(base, mortise.centre, thick.base / 2);
  const way = wayOf(base, mortise.along);
  const { width, height } = part.box;
  const middle: Point = [width / 2, height / 2];
  return (
    [
      [[1, 0], width],
      [[0, 1], height],
    ] as const
  ).flatMap(([chord, long]) => {
    if (!fitsThrough(long, mortise.length)) {
      return [];
    }
    const span: Point = [chord[1], chord[0]];
    return [1, -1].flatMap((a) =>
      [1, -1].map((b) => {
        const [x, down] = axesFrom(
          chord,
          times(way, a),
          span,
          times(normal, b),
        );
        return middleAt(x, down, middle, centre, thick.part);
      }),
    );
  });
}

/** How thick the placed part and the part that goes on it are, in mm. */
interface Thick {
  readonly base: number;
  readonly part: number;
}

/**
 * The ways that a part goes on a feature of a placed part, each with the feature of the
 * part that it takes, -1 for a part through a mortise. Only a part without features of
 * its own goes through one, as a wing: a part with slots or tabs goes on by them. Each
 * feature takes only a part as thick as it is made for.
 */
function waysOn(
  base: ChosenPart,
  baseFeature: Feature,
  part: SolidPart,
  theirs: readonly Feature[],
  thick: Thick,
): { placement: Placement; mine: number }[] {
  const each = (
    make: (feature: Feature) => Placement[] | null,
  ): { placement: Placement; mine: number }[] =>
    theirs.flatMap((feature, mine) =>
      (takeEachOther(baseFeature, thick.base, feature, thick.part)
        ? (make(feature) ?? [])
        : []
      ).map((placement) => ({ placement, mine })),
    );
  if (baseFeature.kind === "notch") {
    return each((feature) =>
      feature.kind === "notch"
        ? crossed(base, baseFeature, part, feature, thick)
        : null,
    );
  }
  if (baseFeature.kind === "tab") {
    return each((feature) =>
      feature.kind !== "tab" &&
      feature.kind !== "notch" &&
      fitsThrough(baseFeature.length, feature.length)
        ? holeOn(base, baseFeature, part, feature, thick)
        : null,
    );
  }
  return [
    ...each((feature) =>
      feature.kind === "tab" && fitsThrough(feature.length, baseFeature.length)
        ? tabIn(base, baseFeature, part, feature, thick)
        : null,
    ),
    ...(baseFeature.kind === "mortise" &&
    theirs.length === 0 &&
    asThick(baseFeature.takes, thick.part)
      ? through(base, baseFeature, part, thick)
      : []
    ).map((placement) => ({ placement, mine: -1 })),
  ];
}

/** Whether a length goes into a mortise of a length: as long, or a little shorter. */
function fitsThrough(length: number, mortise: number): boolean {
  return (
    length <= mortise + 0.5 &&
    mortise - length <= Math.max(LENGTH_PLAY, mortise / 10)
  );
}

/** How many features of a part take another part: mortises and open slots. */
function receiving(features: readonly Feature[]): number {
  return features.filter((feature) => feature.kind !== "tab").length;
}

/**
 * Where a feature of a placed part meets that of another, in the world: the foot of a
 * tab, the middle of a mortise or a gap on each face of its part, the bottom of an open
 * slot.
 */
interface Port {
  /** The part, by its place among those placed, and the feature, by its place in its features. */
  readonly owner: number;
  readonly feature: number;
  readonly kind: "tab" | "hole" | "notch";
  readonly at: Vector;
  /** Along a tab or a hole; into the part for a slot. */
  readonly way: Vector;
  /** Out of a tab, the way a tab in a hole points; the normal of the part of a slot. */
  readonly out: Vector;
  /** How long a tab or a hole is. */
  readonly length: number;
  /** How thick the part is, and how thick the part is that the feature takes. */
  readonly thick: number;
  readonly takes: number;
}

/** A place of a feature where another part meets it: from the top left corner of its part's box, and how deep in the part. */
interface Spot {
  /** The feature, by its place in the features of its part. */
  readonly feature: number;
  readonly point: Point;
  readonly depth: number;
}

/** The places where other parts meet the features of a part, by how thick it is: those of a hole on each face of the part. */
function spotsOf(
  part: SolidPart,
  features: readonly Feature[],
  thickness: number,
): Spot[] {
  return features.flatMap((feature, at): Spot[] => {
    const spot = (point: Point, depth: number): Spot => ({
      feature: at,
      point: fromCorner(part, point),
      depth,
    });
    return feature.kind === "tab"
      ? [spot(feature.base, thickness / 2)]
      : feature.kind === "notch"
        ? [
            spot(
              step2(feature.mouth, feature.into, feature.depth),
              thickness / 2,
            ),
          ]
        : [spot(feature.centre, 0), spot(feature.centre, thickness)];
  });
}

/** The port of a feature of a placed part at one of its places, which lies at a point of the world. */
function portOf(
  owner: number,
  frame: Frame,
  features: readonly Feature[],
  spot: Spot,
  at: Vector,
  thick: number,
): Port {
  const feature = features[spot.feature] as Feature;
  const way = (direction: Point) => along(frame.x, frame.down, direction);
  const port = {
    owner,
    feature: spot.feature,
    at,
    thick,
    takes: feature.takes,
  };
  return feature.kind === "tab"
    ? {
        ...port,
        kind: "tab",
        way: way(feature.along),
        out: way(feature.out),
        length: feature.length,
      }
    : feature.kind === "notch"
      ? {
          ...port,
          kind: "notch",
          way: way(feature.into),
          out: frame.normal,
          length: feature.depth,
        }
      : {
          ...port,
          kind: "hole",
          way: way(feature.along),
          out: spot.depth === 0 ? neg(frame.normal) : frame.normal,
          length: feature.length,
        };
}

/** Whether two ports meet: a tab in a hole, or two slots crossed into each other, each made for the part of the other. */
function meets(a: Port, b: Port): boolean {
  const reach = playOf(Math.max(a.thick, b.thick));
  if (
    Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]) >
      reach ||
    !(asThick(a.takes, b.thick) && asThick(b.takes, a.thick))
  ) {
    return false;
  }
  if (a.kind === "notch" || b.kind === "notch") {
    return (
      a.kind === b.kind &&
      dot(a.way, b.way) <= -AGREE &&
      Math.abs(dot(a.out, b.out)) <= ASKEW
    );
  }
  const [tab, hole] = a.kind === "tab" ? [a, b] : [b, a];
  return (
    hole.kind === "hole" &&
    tab.kind === "tab" &&
    Math.abs(dot(tab.way, hole.way)) >= AGREE &&
    dot(tab.out, hole.out) >= AGREE &&
    fitsThrough(tab.length, hole.length)
  );
}

/** The cells of a port grid, in mm: far wider than the reach of a port. */
const PORT_CELL = 4;

/** The ports of placed parts by where they lie, to find those near a point quickly. */
function portGrid(reach: number) {
  // A number for each cell, not a string: the search asks for thousands of them. Two
  // cells that share one only give the ports of both, which meets() tells apart.
  const cells = new Map<number, Port[]>();
  const cellOf = (value: number) => Math.floor(value / PORT_CELL);
  const keyOf = (i: number, j: number, k: number) =>
    (i * 73856093) ^ (j * 19349663) ^ (k * 83492791);
  return {
    /** A port in each cell that its reach touches. */
    add(port: Port) {
      const [x, y, z] = port.at;
      for (let i = cellOf(x - reach); i <= cellOf(x + reach); i += 1) {
        for (let j = cellOf(y - reach); j <= cellOf(y + reach); j += 1) {
          for (let k = cellOf(z - reach); k <= cellOf(z + reach); k += 1) {
            const key = keyOf(i, j, k);
            cells.set(key, [...(cells.get(key) ?? []), port]);
          }
        }
      }
    },
    near([x, y, z]: Vector): readonly Port[] {
      return cells.get(keyOf(cellOf(x), cellOf(y), cellOf(z))) ?? [];
    },
  };
}

type PortGrid = ReturnType<typeof portGrid>;

/** A feature of a placed part by the place of the part and its own, as the sets of those taken keep it. */
const portKey = (owner: number, feature: number) => `${owner}:${feature}`;

/** The features of a part, and the places where other parts meet them. */
interface Joints {
  readonly features: readonly Feature[];
  readonly spots: readonly Spot[];
}

/**
 * The features of a part placed somewhere that meet free ones of the parts placed: its
 * own by their places, each with the part and the feature that it meets, each once.
 */
function engaged(
  placement: Placement,
  { features, spots }: Joints,
  grid: PortGrid,
  taken: ReadonlySet<string>,
  thickness: number,
): [number, number, number][] {
  const pairs: [number, number, number][] = [];
  const met = new Set<string>();
  const mine = new Set<number>();
  const frame = frameOf(placement);
  const thick = thickOf(placement, thickness);
  for (const spot of spots) {
    if (mine.has(spot.feature)) {
      continue;
    }
    // Most places of a way that is tried lie near no port: only those near one ask which
    // way they run.
    const at = worldPoint(frame, spot.point, spot.depth);
    const nearby = grid.near(at);
    if (nearby.length === 0) {
      continue;
    }
    const port = portOf(-1, frame, features, spot, at, thick);
    const other = nearby.find(
      (each) =>
        !taken.has(portKey(each.owner, each.feature)) &&
        !met.has(portKey(each.owner, each.feature)) &&
        meets(port, each),
    );
    if (other) {
      pairs.push([port.feature, other.owner, other.feature]);
      met.add(portKey(other.owner, other.feature));
      mine.add(port.feature);
    }
  }
  return pairs;
}

/** The parts that are the same but for where they lie on their plates: copies of one part. */
interface Shape {
  /** Its place among the shapes, by its first part in the order of the parts. */
  readonly order: number;
  readonly parts: readonly SolidPart[];
  /** How thick they are, where that isn't the material; copies of another sheet are another shape. */
  readonly own: number | undefined;
  /** The features of its first part. */
  readonly joints: Joints;
  /** How far each of them lies from the middle of its box, in mm. */
  readonly off: readonly number[];
  /** The points of its material, from the top left corner of its box, that tell whether it runs into another part. */
  readonly samples: Samples;
  /** Whether its outline is mostly square, a panel whose fit tells whether its slots are filled. */
  readonly jointed: boolean;
  /**
   * Its area and its features, which copies of the part share however they lie on the
   * plate, turned or not: the treads of a wheel nested every way.
   */
  readonly kin: string;
}

/**
 * The outline and the holes of a part from the top left corner of its box, a tenth of a
 * mm apart: copies of a part imported from another app differ by hundredths.
 */
function shapeKey(part: SolidPart): string {
  return [part.outline, ...part.holeLines]
    .map((points) =>
      points
        .map(
          ([u, v]) =>
            `${(u - part.box.x).toFixed(1)} ${(v - part.box.y).toFixed(1)}`,
        )
        .join(","),
    )
    .join("|");
}

/**
 * What copies of a part share and most other parts don't: how thick they are where that
 * isn't the material, the size of its box and how many points each of its lines has, so that only parts alike in it are held against
 * each other point by point.
 */
function shapeSize(
  { box, outline, holeLines }: SolidPart,
  own: number | undefined,
): string {
  return [
    own ?? "",
    box.width.toFixed(1),
    box.height.toFixed(1),
    ...[outline, ...holeLines].map((points) => points.length),
  ].join(" ");
}

/** The points of a part's material a step apart, each further than the overlap of a press fit from its edges. */
function samplesOf(part: SolidPart): Samples {
  const material = materialOf(part);
  const { x, y, width, height } = part.box;
  const step = Math.max(
    SAMPLE_STEP,
    Math.sqrt((width * height) / MOST_SAMPLES),
  );
  const columns = Math.max(1, Math.floor(width / step));
  const rows = Math.max(1, Math.floor(height / step));
  const inside = new Uint8Array(columns * rows);
  for (let i = 0; i < columns; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      inside[i * rows + j] = deepIn(
        material,
        x + (i + 0.5) * step,
        y + (j + 0.5) * step,
      )
        ? 1
        : 0;
    }
  }
  return { step, columns, rows, inside };
}

/**
 * The points of a part's material on a grid, from the top left corner of its box: the
 * point of column i and row j at ((i + 0.5) step, (j + 0.5) step), 1 where it is one.
 */
interface Samples {
  readonly step: number;
  readonly columns: number;
  readonly rows: number;
  readonly inside: Uint8Array;
}

/** Whether a point of a plate lies in its material, and the points round it as far as the overlap of a press fit. */
function deepIn(
  material: (point: Point) => boolean,
  u: number,
  v: number,
): boolean {
  return (
    material([u, v]) &&
    material([u + FIT_PRESS, v]) &&
    material([u - FIT_PRESS, v]) &&
    material([u, v + FIT_PRESS]) &&
    material([u, v - FIT_PRESS])
  );
}

/** A part placed in a group, with what the tests of the others ask of it. */
interface Laid {
  readonly chosen: ChosenPart;
  readonly frame: ReturnType<typeof frameOf>;
  readonly box: { readonly min: Vector; readonly max: Vector };
  readonly material: (point: Point) => boolean;
}

function laidOf(chosen: ChosenPart, thickness: number): Laid {
  return {
    chosen,
    frame: frameOf(chosen.placement),
    box: worldBox(chosen.placement, chosen.part.box, thickness),
    material: materialOf(chosen.part),
  };
}

/** Whether two boxes of the world overlap. */
function overlap(
  a: { readonly min: Vector; readonly max: Vector },
  b: { readonly min: Vector; readonly max: Vector },
): boolean {
  return (
    a.min[0] <= b.max[0] &&
    b.min[0] <= a.max[0] &&
    a.min[1] <= b.max[1] &&
    b.min[1] <= a.max[1] &&
    a.min[2] <= b.max[2] &&
    b.min[2] <= a.max[2]
  );
}

/**
 * Whether a part placed somewhere runs into the parts placed: points of its middle plane
 * deep in the material of another, past the overlap of a press fit, as a tab in its
 * mortise or a slot round the other part never has them.
 */
function runsInto(
  chosen: ChosenPart,
  samples: Samples,
  laid: readonly Laid[],
  thickness: number,
): boolean {
  const box = worldBox(chosen.placement, chosen.part.box, thickness);
  const { origin, x, down, normal } = frameOf(chosen.placement);
  const { step, columns, rows, inside } = samples;
  const half = thickOf(chosen.placement, thickness) / 2;
  let hits = 0;
  for (const each of laid) {
    if (!overlap(each.box, box)) {
      continue;
    }
    // Only the points of its plate under the box that both share: a part that stands
    // on another meets it in a strip as wide as the material.
    let [u0, u1, v0, v1] = [0, 0, 0, 0];
    for (const axis of [0, 1, 2] as const) {
      const lo = Math.max(box.min[axis], each.box.min[axis]) - origin[axis];
      const hi = Math.min(box.max[axis], each.box.max[axis]) - origin[axis];
      u0 += Math.min(lo * x[axis], hi * x[axis]);
      u1 += Math.max(lo * x[axis], hi * x[axis]);
      v0 += Math.min(lo * down[axis], hi * down[axis]);
      v1 += Math.max(lo * down[axis], hi * down[axis]);
    }
    const { box: other, frame, material } = each;
    const [bx, by] = [each.chosen.part.box.x, each.chosen.part.box.y];
    const thick = thickOf(each.chosen.placement, thickness);
    const first = Math.max(0, Math.floor(u0 / step - 0.5));
    const last = Math.min(columns - 1, Math.ceil(u1 / step - 0.5));
    const top = Math.max(0, Math.floor(v0 / step - 0.5));
    const bottom = Math.min(rows - 1, Math.ceil(v1 / step - 0.5));
    for (let i = first; i <= last; i += 1) {
      for (let j = top; j <= bottom; j += 1) {
        if (inside[i * rows + j] === 0) {
          continue;
        }
        // In plain numbers, not vectors: the point of its middle plane in the world,
        // and where it lies on the plate of the other part, how deep in it.
        const [u, v] = [(i + 0.5) * step, (j + 0.5) * step];
        const px = origin[0] + x[0] * u + down[0] * v - normal[0] * half;
        const py = origin[1] + x[1] * u + down[1] * v - normal[1] * half;
        const pz = origin[2] + x[2] * u + down[2] * v - normal[2] * half;
        if (
          px < other.min[0] ||
          px > other.max[0] ||
          py < other.min[1] ||
          py > other.max[1] ||
          pz < other.min[2] ||
          pz > other.max[2]
        ) {
          continue;
        }
        const [dx, dy, dz] = [
          px - frame.origin[0],
          py - frame.origin[1],
          pz - frame.origin[2],
        ];
        const depth = -(
          dx * frame.normal[0] +
          dy * frame.normal[1] +
          dz * frame.normal[2]
        );
        if (
          depth > FIT_PRESS &&
          depth < thick - FIT_PRESS &&
          deepIn(
            material,
            dx * frame.x[0] + dy * frame.x[1] + dz * frame.x[2] + bx,
            dx * frame.down[0] + dy * frame.down[1] + dz * frame.down[2] + by,
          )
        ) {
          hits += 1;
          if (hits >= COLLIDE) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

/** A way that a part of a shape goes on a free feature of a placed part, in the order of its key. */
interface Candidate {
  readonly owner: number;
  readonly feature: number;
  readonly shape: Shape;
  readonly placement: Placement;
  /** The feature of the part that goes on, by its place in its features; -1 for a part through a mortise. */
  readonly mine: number;
  /** How many features meet, how well, which the ways of a part are tried in. */
  readonly engaged: number;
  readonly quality: number;
  readonly way: number;
  readonly key: readonly number[];
}

/**
 * How well a part goes on by one feature alone, the less the better, 2 and more for a
 * feature that tells nothing alone: a tab as long as its mortise, slots crossed whose
 * parts end flush on both sides, or a ring of slots alike that copies of one part fill,
 * as the treads of a wheel; a finger in a gap of an edge only with others.
 */
function qualityOf(
  baseFeature: Feature,
  mine: Feature | undefined,
  twins: number,
  copies: number,
  thickness: number,
): number {
  if (mine === undefined) {
    return 0;
  }
  if (baseFeature.kind === "notch" && mine.kind === "notch") {
    // The more of the ring the copies fill, the better: the treads of a wheel fill all
    // of its slots, the other wheels of the kit only some.
    if (twins >= 2 && copies >= 2) {
      return 1 - Math.min(copies, twins) / twins;
    }
    // Two parts crossed whose edges end flush on both sides, as two cards of a crate.
    const play = playOf(thickness);
    return Math.abs(mine.rest - baseFeature.depth) <= play &&
      Math.abs(baseFeature.rest - mine.depth) <= play
      ? 1
      : 2;
  }
  // One finger in one gap of an edge tells little: the panels of a box have many alike.
  const finger = baseFeature.kind === "socket" || mine.kind === "socket";
  return (finger ? 2 : 0) + Math.abs(lengthOf(baseFeature) - lengthOf(mine));
}

/** How long a tab, a mortise or a gap is; how wide an open slot. */
function lengthOf(feature: Feature): number {
  return feature.kind === "notch" ? feature.width : feature.length;
}

/**
 * How much of a part's slots may stay empty where it goes on, in mm: its gaps and slots
 * that are shallow beside the thickest part, which meet nothing yet and a part placed
 * later may fill.
 */
function waiting(
  features: readonly Feature[],
  met: ReadonlySet<number>,
  thickest: number,
): number {
  return features.reduce(
    (sum, feature, at) =>
      met.has(at)
        ? sum
        : feature.kind === "socket"
          ? sum + feature.length
          : feature.kind === "notch" && feature.depth <= 1.5 * thickest
            ? sum + feature.width
            : sum,
    0,
  );
}

/**
 * Parts joined by their slots, mortises and tabs, from the first, which lies or stands.
 * The way that meets the most features of the parts placed goes on first, such as a
 * wall whose two tabs both go into mortises, or a tread across three wheels at once;
 * of ways alike, that on the feature placed first. Copies of a part are tried once.
 */
function joinBySlots(
  loose: readonly SolidPart[],
  thickness: number,
  own: Own,
): { placed: ChosenPart[] }[] {
  const thickBy = (id: string) => own.get(id) ?? thickness;
  // The slots of a part take the parts beside it, however thick it is itself.
  const sheets = [...new Set(loose.map((part) => thickBy(part.id)))];
  const thickest = Math.max(thickness, ...sheets);
  const jointsOf = new Map(
    loose.map((part): [string, Joints] => {
      const features = featuresOf(part, ...sheets);
      return [
        part.id,
        { features, spots: spotsOf(part, features, thickBy(part.id)) },
      ];
    }),
  );
  const featuresBy = (id: string) => (jointsOf.get(id) as Joints).features;
  const shapes: Shape[] = [];
  const byKey = new Map<string, SolidPart[]>();
  const alike = new Map<string, number>();
  for (const part of loose) {
    const size = shapeSize(part, own.get(part.id));
    alike.set(size, (alike.get(size) ?? 0) + 1);
  }
  /** How many parts of each kin are left, and the kin of each part. */
  const kins = new Map<string, number>();
  const kinOf = new Map<string, string>();
  for (const part of loose) {
    const mine = featuresBy(part.id);
    const kin = [
      own.get(part.id) ?? "",
      Math.round(part.area),
      ...mine
        .map((feature) => `${feature.kind} ${lengthOf(feature).toFixed(0)}`)
        .sort(),
    ].join(",");
    kinOf.set(part.id, kin);
    kins.set(kin, (kins.get(kin) ?? 0) + 1);
    const size = shapeSize(part, own.get(part.id));
    const key =
      alike.get(size) === 1 ? size : `${own.get(part.id)}|${shapeKey(part)}`;
    const parts = byKey.get(key);
    if (parts) {
      parts.push(part);
      continue;
    }
    const copies = [part];
    byKey.set(key, copies);
    shapes.push({
      order: shapes.length,
      parts: copies,
      own: own.get(part.id),
      joints: jointsOf.get(part.id) as Joints,
      off: mine.map((feature) =>
        length2(
          minus2(pointOf(feature), [
            part.box.x + part.box.width / 2,
            part.box.y + part.box.height / 2,
          ]),
        ),
      ),
      samples: samplesOf(part),
      jointed: squareShare(part.outline) >= SQUARE_SHARE,
      kin,
    });
  }
  const left = new Set(loose.map((part) => part.id));
  const take = (id: string) => {
    left.delete(id);
    const kin = kinOf.get(id) as string;
    kins.set(kin, (kins.get(kin) as number) - 1);
  };
  const give = (id: string) => {
    left.add(id);
    const kin = kinOf.get(id) as string;
    kins.set(kin, (kins.get(kin) as number) + 1);
  };
  /** The first of the copies of a part that no group has yet. */
  const copyLeft = (shape: Shape) =>
    shape.parts.find((part) => left.has(part.id));
  const groups: { placed: ChosenPart[] }[] = [];
  // The part with the most slots and mortises first, the largest of them.
  const order = [...loose].sort(
    (a, b) =>
      receiving(featuresBy(b.id)) - receiving(featuresBy(a.id)) ||
      b.area - a.area,
  );
  for (const root of order) {
    if (!left.has(root.id)) {
      continue;
    }
    const mine = featuresBy(root.id);
    if (receiving(mine) === 0) {
      continue;
    }
    take(root.id);
    // A base with mortises for tabs lies; a fuselage that parts go through stands.
    const lies = loose.some(
      (other) =>
        left.has(other.id) &&
        mine.some(
          (feature) =>
            feature.kind === "mortise" &&
            featuresBy(other.id).some(
              (theirs) =>
                theirs.kind === "tab" &&
                fitsThrough(theirs.length, feature.length),
            ),
        ),
    );
    const placed: ChosenPart[] = [];
    const laid: Laid[] = [];
    /** The part that each went on, by its place; -1 for the first. */
    const parents: number[] = [];
    const taken = new Set<string>();
    const tried = new Set<string>();
    const grid = portGrid(playOf(thickest));
    const queue = new KeyQueue<Candidate>();
    /** How many free slots of a part placed are alike with one of its features, a slot, that one among them. */
    const twinsOf = (owner: number, feature: number): number => {
      const base = featuresBy((placed[owner] as ChosenPart).part.id);
      const own = base[feature] as Feature;
      return own.kind === "notch"
        ? base.filter(
            (each, at) =>
              each.kind === "notch" &&
              !taken.has(portKey(owner, at)) &&
              Math.abs(each.depth - own.depth) <= TWIN_DEPTH,
          ).length
        : 0;
    };
    const judged = (
      owner: number,
      feature: number,
      twins: number,
      shape: Shape,
      placement: Placement,
      mine: number,
      way: number,
    ): Candidate => {
      const base = featuresBy((placed[owner] as ChosenPart).part.id);
      const count =
        engaged(placement, shape.joints, grid, taken, thickness).length +
        (mine === -1 ? 1 : 0);
      const quality = qualityOf(
        base[feature] as Feature,
        shape.joints.features[mine],
        twins,
        kins.get(shape.kin) as number,
        thickness,
      );
      return {
        owner,
        feature,
        shape,
        placement,
        mine,
        engaged: count,
        quality,
        way,
        key: [
          -count,
          owner,
          feature,
          mine === -1 ? 1 : 0,
          quality,
          shape.order,
          way,
        ],
      };
    };
    const lay = (
      part: SolidPart,
      placement: Placement,
      on: { readonly owner: number; readonly feature: number } | null,
    ) => {
      const owner = placed.length;
      const chosen: ChosenPart = { part, placement, name: part.name };
      const joints = jointsOf.get(part.id) as Joints;
      if (on) {
        taken.add(portKey(on.owner, on.feature));
      }
      parents.push(on ? on.owner : -1);
      for (const [at, other, feature] of engaged(
        placement,
        joints,
        grid,
        taken,
        thickness,
      )) {
        taken.add(portKey(owner, at));
        taken.add(portKey(other, feature));
      }
      take(part.id);
      placed.push(chosen);
      laid.push(laidOf(chosen, thickness));
      const frame = frameOf(placement);
      const thick = thickOf(placement, thickness);
      const open = shapes.filter(copyLeft);
      joints.features.forEach((feature, at) => {
        if (taken.has(portKey(owner, at))) {
          return;
        }
        for (const spot of joints.spots) {
          if (spot.feature === at) {
            const point = worldPoint(frame, spot.point, spot.depth);
            grid.add(portOf(owner, frame, joints.features, spot, point, thick));
          }
        }
        const twins = twinsOf(owner, at);
        for (const shape of open) {
          const first = shape.parts[0] as SolidPart;
          // The feature of a part nearest its middle first, so that copies of a part
          // go on alike, as the treads of a wheel by their middle slots.
          const off = (index: number) => shape.off[index] ?? 0;
          waysOn(chosen, feature, first, shape.joints.features, {
            base: thick,
            part: shape.own ?? thickness,
          })
            .map(({ placement, mine }, index) => ({
              placement: asThickAs(placement, shape.own),
              mine,
              index,
            }))
            .sort((a, b) => off(a.mine) - off(b.mine) || a.index - b.index)
            .forEach(({ placement: tried, mine }, index) => {
              queue.push(judged(owner, at, twins, shape, tried, mine, index));
            });
        }
      });
    };
    lay(
      root,
      asThickAs(
        lies
          ? { at: [0, 0, 0], facing: "up", turn: 0 }
          : { at: [0, 0, 0], facing: "front", turn: 0 },
        own.get(root.id),
      ),
      null,
    );
    while (queue.size > 0) {
      const candidate = queue.pop();
      const copy = copyLeft(candidate.shape);
      if (!copy || taken.has(portKey(candidate.owner, candidate.feature))) {
        continue;
      }
      const now = judged(
        candidate.owner,
        candidate.feature,
        twinsOf(candidate.owner, candidate.feature),
        candidate.shape,
        candidate.placement,
        candidate.mine,
        candidate.way,
      );
      if (
        now.engaged !== candidate.engaged ||
        now.quality !== candidate.quality
      ) {
        queue.push(now);
        continue;
      }
      // The same way again, by another pair of the features that it meets; not where a
      // part placed since gives it one more to hold on to, which one alone didn't.
      const frame = frameOf(now.placement);
      const pose = [
        now.shape.order,
        now.engaged,
        ...[frame.origin, frame.x, frame.down].flatMap((vector) =>
          vector.map((value) => Math.round(value * 100)),
        ),
      ].join(" ");
      if (tried.has(pose)) {
        continue;
      }
      tried.add(pose);
      const met = () =>
        new Set(
          engaged(
            candidate.placement,
            candidate.shape.joints,
            grid,
            taken,
            thickness,
          ).map(([at]) => at),
        );
      if (fits(now, met, laid, thickness, thickest)) {
        lay(copy, now.placement, now);
      }
    }
    const kept = withoutEmpty(placed, parents, thickness);
    // The first alone is no group: it waits for another as the parts that it lost.
    const group = kept.length > 1 ? kept : [];
    for (const each of placed) {
      if (!group.includes(each)) {
        give(each.part.id);
      }
    }
    if (group.length > 0) {
      groups.push({ placed: group });
    }
  }
  return groups;
}

/**
 * The parts of a group without those that went on waiting for parts that never came,
 * their slots empty, and without the parts that hang on them: by their fits, again
 * until none lies wrong. None where the first part lies wrong itself, as everything
 * hangs on it: a group that it starts takes the same parts that it would lose.
 */
function withoutEmpty(
  placed: readonly ChosenPart[],
  parents: readonly number[],
  thickness: number,
): ChosenPart[] {
  let kept = placed.map((_, at) => at);
  for (;;) {
    const fits = partFits(
      kept.map((at) => placed[at] as ChosenPart),
      thickness,
    );
    const off = new Set(
      kept.filter((_, index) =>
        fitsWrong({ ...(fits[index] as PartFit), below: 0 }),
      ),
    );
    if (off.has(0)) {
      return [];
    }
    if (off.size === 0) {
      return kept.map((at) => placed[at] as ChosenPart);
    }
    kept = kept.filter((at) => {
      for (let up = at; up !== -1; up = parents[up] as number) {
        if (off.has(up)) {
          return false;
        }
      }
      return true;
    });
  }
}

/** The point of a feature on its plate: the mouth of a slot, the foot of a tab, the middle of a hole. */
function pointOf(feature: Feature): Point {
  return feature.kind === "notch"
    ? feature.mouth
    : feature.kind === "tab"
      ? feature.base
      : feature.centre;
}

/**
 * Whether a way of a part fits among the parts placed: one feature alone that tells
 * nothing does not hold it, it runs into none of them, and a panel of slots has those
 * filled that no part placed later may fill.
 */
function fits(
  candidate: Candidate,
  met: () => ReadonlySet<number>,
  laid: readonly Laid[],
  thickness: number,
  thickest: number,
): boolean {
  const { shape, placement } = candidate;
  if (candidate.engaged <= 1 && candidate.quality >= 2) {
    return false;
  }
  const chosen: ChosenPart = {
    part: shape.parts[0] as SolidPart,
    placement,
    name: "",
  };
  if (runsInto(chosen, shape.samples, laid, thickness)) {
    return false;
  }
  if (!shape.jointed || candidate.engaged > 1) {
    return true;
  }
  const nearby = besides(laid, chosen, thickness);
  const fit = partFits(
    [...nearby, chosen],
    thickness,
    nearby.length,
  )[0] as PartFit;
  // A part through a mortise has no slot that another part fills later.
  const empty =
    candidate.mine === -1
      ? fit.empty
      : Math.max(
          0,
          fit.empty - waiting(shape.joints.features, met(), thickest),
        );
  // The floor comes after: the parts go onto it together.
  return !fitsWrong({ ...fit, empty, below: 0 });
}

/** The placed parts whose boxes in the world meet that of a part: those that its fit concerns. */
function besides(
  laid: readonly Laid[],
  chosen: ChosenPart,
  thickness: number,
): ChosenPart[] {
  const box = worldBox(chosen.placement, chosen.part.box, thickness);
  return laid
    .filter(({ box: other }) =>
      [0, 1, 2].every(
        (axis) =>
          (other.min[axis] as number) <= (box.max[axis] as number) + 1 &&
          (box.min[axis] as number) <= (other.max[axis] as number) + 1,
      ),
    )
    .map((each) => each.chosen);
}

/** How long a row of the things that are assembled each on their own is at least, in mm. */
const ROW_LENGTH = 2000;

/**
 * Things assembled each on their own, side by side along x from 0, on the floor: a few
 * in one row, many in several, one behind the other, about as deep as they are long, so
 * that the hundreds of single parts of a design stay in view and within MAX_REACH.
 */
function sideBySide(
  things: readonly { placed: ChosenPart[]; joints: Record<string, Joint> }[],
  thickness: number,
): { parts: Record<string, Placement>; joints: Record<string, Joint> } {
  const parts: Record<string, Placement> = {};
  const joints: Record<string, Joint> = {};
  const boxes = things.map((thing) => {
    const { min, max } = boundsOf(thing.placed, thickness);
    return { min, wide: max[0] - min[0], deep: max[1] - min[1] };
  });
  const row = Math.max(
    ROW_LENGTH,
    Math.sqrt(
      boxes.reduce(
        (sum, { wide, deep }) =>
          sum + (wide + ASSEMBLY_GAP) * (deep + ASSEMBLY_GAP),
        0,
      ),
    ),
  );
  let [x, y, depth] = [0, 0, 0];
  for (const [index, thing] of things.entries()) {
    const { min, wide, deep } = boxes[index] as (typeof boxes)[number];
    if (x > 0 && x + wide > row) {
      y += depth + ASSEMBLY_GAP;
      [x, depth] = [0, 0];
    }
    const by: Vector = [x - min[0], y - min[1], -min[2]];
    for (const each of thing.placed) {
      parts[each.part.id] = moved(each.placement, by);
    }
    for (const [name, joint] of Object.entries(thing.joints)) {
      joints[name] = movedJoint(joint, by);
    }
    x += wide + ASSEMBLY_GAP;
    depth = Math.max(depth, deep);
  }
  return { parts, joints };
}

/**
 * The parts of a document put together in 3D: the boxes of the generator by their
 * numbers, the kits on their boxes, the other parts by their slots and tabs, and those
 * that nothing joins flat beside them; the parts of a test stay out. Each box, kit on
 * its own and set of joined parts lies beside the others along x, on the floor, and in
 * rows behind each other where they are many. Each part is as thick as the material, or
 * as the sheet that it says or that the request gives it.
 */
export function assembleParts(
  document: Document,
  parts: readonly SolidPart[],
  thickness: number,
  request: AssembleRequest = {},
): Assembled {
  const tests = parts.filter(
    (part) =>
      outOfBuild(document.plateNames?.[part.plate] ?? "") ||
      outOfBuild(part.name),
  );
  // The parts that place_parts left out on purpose stay out, as the tests.
  const left = document.assembly?.left ?? {};
  const building = parts.filter(
    (part) => !(tests.includes(part) || left[part.id] !== undefined),
  );
  const own = ownThicknesses(document, parts, thickness, request.sheets);
  const groups = Object.values(document.groups ?? {});
  const boxes = groups.flatMap((group) => {
    const built = group.box
      ? buildBox(document, building, group as Group & { box: BoxSize }, own)
      : null;
    return built ? [built] : [];
  });
  const taken = new Set<string>();
  const boxById = new Map(boxes.map((box) => [box.group.id, box]));
  const kits = groups.flatMap((group) => {
    if (!group.mechanism) {
      return [];
    }
    const asked = request.on?.[group.id];
    const box =
      asked === null
        ? null
        : asked !== undefined
          ? (boxById.get(asked) ?? null)
          : (boxes.find(
              (each) =>
                each.context !== null &&
                (group.mechanism?.kind !== "pin-hinge" ||
                  each.group.box.hinged === true),
            ) ?? null);
    const built = buildKit(
      document,
      building,
      group,
      group.mechanism,
      box,
      thickness,
      own,
    );
    return built ? [built] : [];
  });
  for (const thing of [...boxes, ...kits]) {
    for (const each of thing.placed) {
      taken.add(each.part.id);
    }
  }
  const joined = joinBySlots(
    building.filter((part) => !taken.has(part.id)),
    thickness,
    own,
  );
  for (const thing of joined) {
    for (const each of thing.placed) {
      taken.add(each.part.id);
    }
  }
  const loose = building.filter((part) => !taken.has(part.id));
  const things = [
    ...boxes.map((box) => ({
      placed: [
        ...box.placed,
        ...kits.filter((kit) => kit.on === box).flatMap((kit) => kit.placed),
      ],
      joints: Object.assign(
        {},
        ...kits.filter((kit) => kit.on === box).map((kit) => kit.joints),
      ) as Record<string, Joint>,
    })),
    ...kits
      .filter((kit) => kit.on === null)
      .map((kit) => ({ placed: kit.placed, joints: kit.joints })),
    ...joined.map((thing) => ({ placed: thing.placed, joints: {} })),
    ...loose.map((part) => ({
      placed: [
        {
          part,
          placement: asThickAs(
            {
              at: [0, 0, own.get(part.id) ?? thickness],
              facing: "up",
              turn: 0,
            },
            own.get(part.id),
          ),
          name: part.name,
        } as ChosenPart,
      ],
      joints: {},
    })),
  ];
  const laid = sideBySide(things, thickness);
  const chosen = building.map((part) => ({
    part,
    placement: laid.parts[part.id] as Placement,
    name: part.name,
  }));
  const fits = partFits(chosen, thickness);
  const names = (placed: readonly ChosenPart[]) =>
    placed.map((each) => each.name);
  return {
    parts: laid.parts,
    joints: laid.joints,
    groups: [
      ...boxes.map((box) => ({
        name: box.group.name,
        by: "box" as const,
        parts: names(box.placed),
      })),
      ...kits.map((kit) => ({
        name: kit.group.name,
        by: "kit" as const,
        parts: names(kit.placed),
        ...(kit.on ? { on: kit.on.group.name } : {}),
        ...(kit.alone === undefined ? {} : { alone: kit.alone }),
      })),
      ...joined.map((thing) => ({
        name: (thing.placed[0] as ChosenPart).name,
        by: "slots" as const,
        parts: names(thing.placed),
      })),
    ],
    loose: loose.map((part) => part.name),
    tests: tests.map((part) => part.name),
    wrong: chosen.flatMap((each, at) =>
      loose.includes(each.part) || !fitsWrong(fits[at] as PartFit)
        ? []
        : [each.name],
    ),
  };
}

/**
 * The assembly of a document with its parts assembled anew: their places and joints
 * instead of those before, the parts left out on purpose still out.
 */
export function withAssembled(
  assembly: Assembly | undefined,
  done: Assembled,
  thickness?: number,
): Assembly {
  const left = assembly?.left ?? {};
  const thick = thickness ?? assembly?.thickness;
  return {
    parts: done.parts,
    ...(thick === undefined ? {} : { thickness: thick }),
    ...(Object.keys(done.joints).length > 0 ? { joints: done.joints } : {}),
    ...(Object.keys(left).length > 0 ? { left } : {}),
  };
}

/** The thickness of the material of the first box or kit of a document, for an assembly whose material says none. */
export function groupThickness(document: Document): number | undefined {
  for (const group of Object.values(document.groups ?? {})) {
    const thickness = group.box?.thickness ?? group.mechanism?.thickness;
    if (thickness !== undefined) {
      return thickness;
    }
  }
  return undefined;
}

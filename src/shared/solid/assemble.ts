/**
 * The parts put together in 3D by themselves, as decision 0458 says: from the joints of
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
  frameOf,
  type Joint,
  type Placement,
  type Vector,
  worldBox,
  worldPoint,
} from "../document/assembly.ts";
import { inZone } from "../document/bed.ts";
import { type BoxSize, boxPanels } from "../document/box.ts";
import {
  type BoxContext,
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
import type { ChosenPart } from "./build.ts";
import { outOfBuild } from "./check.ts";
import { FIT_LENGTH, fitsWrong, type PartFit, partFits } from "./fit.ts";
import { holeShape } from "./moves.ts";
import type { SolidPart } from "./parts.ts";

/** How far apart the things that are assembled each on their own lie along x, in mm. */
export const ASSEMBLY_GAP = 20;

/** How far a slot may be wider or narrower than the material and still take it, in mm, at least. */
const SLOT_PLAY = 0.6;

/** How much longer than a tab or a part a mortise may be and still hold it, in mm, at least. */
const LENGTH_PLAY = 1;

/** How nearly two directions run the same way, as a cosine, or stand upright on each other. */
const ALIGNED = 0.999;

/** Which box each kit goes on, by the ids of their groups: null for none, the kit on its own. */
export interface AssembleRequest {
  readonly on?: Readonly<Record<Id, Id | null>>;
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

/**
 * The placement whose plate's x and down run along two directions of the world, with a
 * point of the plate, from the top left corner of the part's box, at a point of the world
 * at a depth in the material; null where its laser side faces no way of the six.
 */
export function placementFrom(
  x: Vector,
  down: Vector,
  point: Point,
  world: Vector,
  depth = 0,
): Placement | null {
  const normal = cross(x, neg(down));
  const facing = FACINGS.find((each) =>
    near(frameOf({ at: [0, 0, 0], facing: each, turn: 0 }).normal, normal),
  );
  if (!facing) {
    return null;
  }
  const base = frameOf({ at: [0, 0, 0], facing, turn: 0 });
  const angle =
    (Math.atan2(dot(cross(base.x, x), normal), dot(base.x, x)) * 180) / Math.PI;
  const at = plus(
    plus(world, neg(along(x, down, point))),
    times(normal, depth),
  );
  return { at: tidied(at), facing, turn: tidy(angle) };
}

/**
 * A placement of a part as drawn, by its own coordinates, made one of the part as the
 * plate shows it: turned or mirrored by the transform of its object, as nesting turns
 * parts. `own` is the point of its own coordinates that the placement's corner means. A
 * part mirrored on the plate has its laser side on the other face, its material behind
 * it where it was.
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
    det < 0 ? thickness : 0,
  );
  return placementFrom(x, down, [0, 0], world);
}

/** The world box of placed parts together. */
function boundsOf(
  placed: readonly ChosenPart[],
  thickness: number,
): { min: Vector; max: Vector } {
  const boxes = placed.map((each) =>
    worldBox(each.placement, each.part.box, thickness),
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

/** The paths of a group in the order of the layers, which is the order they were added in. */
function membersOf(document: Document, group: Id): Id[] {
  return document.layers.flatMap((layer) =>
    layer.objects.filter((id) => {
      const object = document.objects[id] as DrawObject;
      return object.group === group && object.kind === "path";
    }),
  );
}

/** The part of an object, where it gives one. */
function partOfObject(
  parts: readonly SolidPart[],
  id: Id,
): SolidPart | undefined {
  return parts.find((part) => part.sources[0]?.object === id);
}

/** Where the panels of a box lie by its numbers: its front along x at y = 0, from x = 0, on the floor. */
function boxPlacements(size: BoxSize): Record<string, Placement> {
  const panels = boxPanels({ ...size, kerf: 0 });
  const [bottom, front] = panels as [(typeof panels)[0], (typeof panels)[0]];
  const [W, D, H] = [bottom.width, bottom.height, front.height];
  const t = size.thickness;
  return {
    bottom: { at: [0, 0, 0], facing: "down", turn: 0 },
    front: { at: [0, 0, H], facing: "front", turn: 0 },
    back: { at: [W, D, H], facing: "back", turn: 0 },
    left: { at: [0, D, H], facing: "left", turn: 0 },
    right: { at: [W, 0, H], facing: "right", turn: 0 },
    lid: { at: [0, D, size.hinged ? H + t : H], facing: "up", turn: 0 },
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
): BoxBuilt | null {
  const size = group.box;
  const panels = boxPanels({ ...size, kerf: 0 });
  const members = membersOf(document, group.id);
  const wanted = boxPlacements(size);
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
          wanted[panel.name] as Placement,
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
  const t = size.thickness;
  const [bottom, front] = panels as [(typeof panels)[0], (typeof panels)[0]];
  return {
    group,
    placed,
    context: ids.lid
      ? {
          width: bottom.width,
          depth: bottom.height,
          walls: front.height,
          top: size.hinged ? front.height + t : front.height,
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
  thickness: number,
): KitBuilt | null {
  const members = membersOf(document, group.id).flatMap((id) => {
    const part = partOfObject(parts, id);
    return part ? [{ id, part }] : [];
  });
  const ids = members.map((each) => each.part.id);
  const sizes = members.map((each) => each.part.box);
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
      laid.parts[part.id] as Placement,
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
type Feature =
  | {
      /** A hole as long as a tab or a part across it, as wide as the material. */
      readonly kind: "mortise";
      readonly centre: Point;
      readonly along: Point;
      readonly length: number;
    }
  | {
      /** A slot open at the edge, as wide as the material: its mouth, the way into the part, how deep. */
      readonly kind: "notch";
      readonly mouth: Point;
      readonly into: Point;
      readonly depth: number;
    }
  | {
      /** A tab standing out as far as the material is thick: the middle of its base, the way out, the way along it, how long. */
      readonly kind: "tab";
      readonly base: Point;
      readonly out: Point;
      readonly along: Point;
      readonly length: number;
    };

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

/** Whether a width is that of the material, a slot that takes it. */
function asThick(width: number, thickness: number): boolean {
  return Math.abs(width - thickness) <= Math.max(SLOT_PLAY, thickness / 4);
}

/** The mortises, open slots and tabs of a part, for a thickness of the material. */
export function featuresOf(part: SolidPart, thickness: number): Feature[] {
  const material = (point: Point) =>
    inZone([part.outline, ...part.holeLines], point);
  const features: Feature[] = [];
  for (const hole of part.holeLines) {
    const shape = holeShape(hole);
    if (shape?.kind === "slot" && asThick(shape.width, thickness)) {
      features.push({
        kind: "mortise",
        centre: shape.centre,
        along: shape.along,
        length: shape.length,
      });
    }
  }
  const points = corners(part.outline);
  points.forEach((start, at) => {
    const p1 = points[(at + 1) % points.length] as Point;
    const p2 = points[(at + 2) % points.length] as Point;
    const p3 = points[(at + 3) % points.length] as Point;
    const [a, b, c] = [minus2(p1, start), minus2(p2, p1), minus2(p3, p2)];
    const [la, lb, lc] = [length2(a), length2(b), length2(c)];
    const [ua, ub, uc] = [unit2(a), unit2(b), unit2(c)];
    if (
      !(
        Math.abs(dot2(ua, ub)) < 1 - ALIGNED &&
        Math.abs(dot2(uc, ub)) < 1 - ALIGNED &&
        dot2(ua, uc) < -ALIGNED
      )
    ) {
      return;
    }
    const short = Math.min(la, lc);
    const middle: Point = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
    const inside = material(step2(middle, ua, -short / 2));
    if (!inside && asThick(lb, thickness) && short >= thickness / 2) {
      features.push({
        kind: "notch",
        mouth: step2(middle, ua, -short),
        into: ua,
        depth: short,
      });
    } else if (
      inside &&
      asThick(la, thickness) &&
      asThick(lc, thickness) &&
      lb >= 1 &&
      // Material beside its base, as a tab stands out of an edge: not the end of a strip.
      material(step2(step2(start, ub, -0.5), ua, -0.5))
    ) {
      features.push({
        kind: "tab",
        base: step2(middle, ua, -(la + lc) / 2),
        out: ua,
        along: ub,
        length: lb,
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

/** A way that a part goes on a placed one, by a feature of each. */
interface Candidate {
  readonly placement: Placement;
  /** The feature of the part that went on, by its place in its features; -1 for none. */
  readonly mine: number;
}

type Mortise = Extract<Feature, { kind: "mortise" }>;
type Notch = Extract<Feature, { kind: "notch" }>;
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
): Placement | null {
  return placementFrom(
    x,
    down,
    point,
    plus(world, times(cross(x, neg(down)), thickness / 2)),
  );
}

/** A tab of a part in a mortise of a placed one: down into it from the laser side, or up from the back, each way along it. */
function tabInMortise(
  base: ChosenPart,
  mortise: Mortise,
  part: SolidPart,
  tab: Tab,
  thickness: number,
): (Placement | null)[] {
  const normal = frameOf(base.placement).normal;
  const centre = worldOf(base, mortise.centre, 0);
  const way = wayOf(base, mortise.along);
  return [1, -1].flatMap((side) =>
    [1, -1].map((turn) => {
      const [x, down] = axesFrom(
        tab.out,
        times(normal, -side),
        tab.along,
        times(way, turn),
      );
      const surface =
        side === 1 ? centre : plus(centre, times(normal, -thickness));
      return middleAt(x, down, fromCorner(part, tab.base), surface, thickness);
    }),
  );
}

/** Two open slots crossed: the part's runs the other way along the base's, the bottoms of the two together, its walls about the base. */
function crossed(
  base: ChosenPart,
  notch: Notch,
  part: SolidPart,
  mine: Notch,
  thickness: number,
): (Placement | null)[] {
  const normal = frameOf(base.placement).normal;
  const mouth = worldOf(base, notch.mouth, thickness / 2);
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
      thickness,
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
  thickness: number,
): (Placement | null)[] {
  const normal = frameOf(base.placement).normal;
  const centre = worldOf(base, mortise.centre, thickness / 2);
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
        return middleAt(x, down, middle, centre, thickness);
      }),
    );
  });
}

/** The ways that a part goes on a feature of a placed part, each with the feature of the part that it takes. */
function waysOn(
  base: ChosenPart,
  baseFeature: Feature,
  part: SolidPart,
  theirs: readonly Feature[],
  thickness: number,
): { placement: Placement | null; mine: number }[] {
  if (baseFeature.kind === "mortise") {
    return [
      ...theirs.flatMap((feature, mine) =>
        feature.kind === "tab" &&
        fitsThrough(feature.length, baseFeature.length)
          ? tabInMortise(base, baseFeature, part, feature, thickness).map(
              (placement) => ({ placement, mine }),
            )
          : [],
      ),
      ...through(base, baseFeature, part, thickness).map((placement) => ({
        placement,
        mine: -1,
      })),
    ];
  }
  if (baseFeature.kind === "notch") {
    return theirs.flatMap((feature, mine) =>
      feature.kind === "notch"
        ? crossed(base, baseFeature, part, feature, thickness).map(
            (placement) => ({ placement, mine }),
          )
        : [],
    );
  }
  return [];
}

/** Whether a length goes into a mortise of a length: as long, or a little shorter. */
function fitsThrough(length: number, mortise: number): boolean {
  return (
    length <= mortise + 0.5 &&
    mortise - length <= Math.max(LENGTH_PLAY, mortise / 10)
  );
}

/** How badly a part that touches others lies by its fit, 0 for well: what runs into them, and its slots left empty. */
function badness(fit: PartFit): number {
  return fit.inside * 10 + fit.empty;
}

/** Parts joined by their slots, mortises and tabs, from the first, which lies or stands. */
function joinBySlots(
  loose: readonly SolidPart[],
  thickness: number,
): { placed: ChosenPart[] }[] {
  const features = new Map(
    loose.map((part) => [part.id, featuresOf(part, thickness)]),
  );
  const left = new Set(loose.map((part) => part.id));
  const byId = new Map(loose.map((part) => [part.id, part]));
  const groups: { placed: ChosenPart[] }[] = [];
  // The part with the most slots and mortises first, the largest of them.
  const order = [...loose].sort(
    (a, b) =>
      receiving(features.get(b.id) as Feature[]) -
        receiving(features.get(a.id) as Feature[]) || b.area - a.area,
  );
  for (const root of order) {
    if (!left.has(root.id)) {
      continue;
    }
    const mine = features.get(root.id) as Feature[];
    if (receiving(mine) === 0) {
      continue;
    }
    left.delete(root.id);
    // A base with mortises for tabs lies; a fuselage that parts go through stands.
    const lies = loose.some(
      (other) =>
        left.has(other.id) &&
        mine.some(
          (feature) =>
            feature.kind === "mortise" &&
            (features.get(other.id) as Feature[]).some(
              (theirs) =>
                theirs.kind === "tab" &&
                fitsThrough(theirs.length, feature.length),
            ),
        ),
    );
    const first: Placement = lies
      ? { at: [0, 0, 0], facing: "up", turn: 0 }
      : { at: [0, 0, 0], facing: "front", turn: 0 };
    const placed: ChosenPart[] = [
      { part: root, placement: first, name: root.name },
    ];
    const used = new Map<string, Set<number>>([[root.id, new Set()]]);
    for (let next = 0; next < placed.length; next += 1) {
      const base = placed[next] as ChosenPart;
      const baseFeatures = features.get(base.part.id) as Feature[];
      baseFeatures.forEach((baseFeature, index) => {
        if ((used.get(base.part.id) as Set<number>).has(index)) {
          return;
        }
        const best = bestFit(
          base,
          baseFeature,
          [...left].map((id) => byId.get(id) as SolidPart),
          features,
          placed,
          thickness,
        );
        if (best) {
          (used.get(base.part.id) as Set<number>).add(index);
          left.delete(best.part.id);
          used.set(best.part.id, new Set(best.mine === -1 ? [] : [best.mine]));
          placed.push({
            part: best.part,
            placement: best.placement,
            name: best.part.name,
          });
        }
      });
    }
    if (placed.length > 1) {
      groups.push({ placed });
    } else {
      left.add(root.id);
    }
  }
  return groups;
}

/** How many features of a part take another part: mortises and open slots. */
function receiving(features: readonly Feature[]): number {
  return features.filter((feature) => feature.kind !== "tab").length;
}

/** The part that goes best on a feature of a placed part, and where, or null for none that fits. */
function bestFit(
  base: ChosenPart,
  baseFeature: Feature,
  parts: readonly SolidPart[],
  features: ReadonlyMap<string, Feature[]>,
  placed: readonly ChosenPart[],
  thickness: number,
): (Candidate & { part: SolidPart }) | null {
  let best: (Candidate & { part: SolidPart; score: number }) | null = null;
  // The fits of the placed parts near a place, by their ids, as many places share them.
  const fitsBefore = new Map<string, PartFit[]>();
  for (const part of parts) {
    const ways = waysOn(
      base,
      baseFeature,
      part,
      features.get(part.id) as Feature[],
      thickness,
    );
    for (const { placement, mine: index } of ways) {
      if (!placement) {
        continue;
      }
      const chosen: ChosenPart = { part, placement, name: part.name };
      const nearby = besides(placed, chosen, thickness);
      const fits = partFits([...nearby, chosen], thickness);
      const mine = fits[fits.length - 1] as PartFit;
      const key = nearby.map((each) => each.part.id).join(" ");
      const before =
        fitsBefore.get(key) ??
        (fitsBefore
          .set(key, partFits(nearby, thickness))
          .get(key) as PartFit[]);
      const worse = fits
        .slice(0, -1)
        .some(
          (fit, at) =>
            fit.inside - (before[at] as PartFit).inside >= FIT_LENGTH,
        );
      // The floor comes after: the parts go onto it together.
      if (worse || fitsWrong({ ...mine, below: 0 })) {
        continue;
      }
      // A tab in its mortise holds better than a part through it.
      const score = badness(mine) + (index === -1 ? 0.5 : 0);
      if (!best || score < best.score) {
        best = { placement, mine: index, part, score };
        if (score === 0) {
          // Nothing fits better than a tab or a slot filled all the way.
          return best;
        }
      }
    }
  }
  return best;
}

/** The placed parts whose boxes in the world meet that of a part: those that its fit concerns. */
function besides(
  placed: readonly ChosenPart[],
  chosen: ChosenPart,
  thickness: number,
): ChosenPart[] {
  const box = worldBox(chosen.placement, chosen.part.box, thickness);
  return placed.filter((each) => {
    const other = worldBox(each.placement, each.part.box, thickness);
    return [0, 1, 2].every(
      (axis) =>
        (other.min[axis] as number) <= (box.max[axis] as number) + 1 &&
        (box.min[axis] as number) <= (other.max[axis] as number) + 1,
    );
  });
}

/** Things assembled each on their own, side by side along x from 0, on the floor. */
function sideBySide(
  things: readonly { placed: ChosenPart[]; joints: Record<string, Joint> }[],
  thickness: number,
): { parts: Record<string, Placement>; joints: Record<string, Joint> } {
  const parts: Record<string, Placement> = {};
  const joints: Record<string, Joint> = {};
  let x = 0;
  for (const thing of things) {
    const { min, max } = boundsOf(thing.placed, thickness);
    const by: Vector = [x - min[0], -min[1], -min[2]];
    for (const each of thing.placed) {
      parts[each.part.id] = moved(each.placement, by);
    }
    for (const [name, joint] of Object.entries(thing.joints)) {
      joints[name] = movedJoint(joint, by);
    }
    x += max[0] - min[0] + ASSEMBLY_GAP;
  }
  return { parts, joints };
}

/**
 * The parts of a document put together in 3D: the boxes of the generator by their
 * numbers, the kits on their boxes, the other parts by their slots and tabs, and those
 * that nothing joins flat beside them; the parts of a test stay out. Each box, kit on
 * its own and set of joined parts lies beside the others along x, on the floor.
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
  const groups = Object.values(document.groups ?? {});
  const boxes = groups.flatMap((group) => {
    const built = group.box
      ? buildBox(document, building, group as Group & { box: BoxSize })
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
          placement: { at: [0, 0, thickness], facing: "up", turn: 0 },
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

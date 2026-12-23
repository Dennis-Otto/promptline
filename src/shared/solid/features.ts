/**
 * The slots and tabs by which the parts of a kit go into each other, found in their
 * outlines and holes as they were drawn: mortises, slots open at an edge, gaps between
 * fingers, and tabs. Which of them take each other tells how the parts go together
 * (assemble.ts), and whether each slot is as wide as the part in it is thick (fit.ts).
 *
 * Plain functions, so that the search, the check and the tests find the same.
 */
import { zoneTest } from "../document/bed.ts";
import type { Point } from "../document/path-data.ts";
import { holeShape } from "./moves.ts";
import type { SolidPart } from "./parts.ts";

/** How far a slot may be wider or narrower than the material and still take it, in mm, at least. */
const SLOT_PLAY = 0.6;

/**
 * How far the sides of a slot or a tab may lean from a right angle and still count, as
 * the sine of the angle, 8°: an outline traced or imported from another app is seldom
 * quite square, and a model car of 141 parts had none of its slots square to 0.06°.
 */
const SQUARE = Math.sin((8 * Math.PI) / 180);

/** The steps along which the material past the bottom of an open slot is measured, in mm. */
const REST_STEP = 0.1;

/** The test of the material of each part, made once for it: the search asks it about many points. */
const materials = new WeakMap<SolidPart, (point: Point) => boolean>();

/** Whether a point of a part's plate is its material: inside its outline and in none of its holes. */
export function materialOf(part: SolidPart): (point: Point) => boolean {
  let test = materials.get(part);
  if (!test) {
    test = zoneTest([part.outline, ...part.holeLines]);
    materials.set(part, test);
  }
  return test;
}

/** A slot-like feature of a part's outline or holes, on its plate. */
export type Feature = {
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

export const minus2 = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
export const length2 = (a: Point) => Math.hypot(a[0], a[1]);
const unit2 = (a: Point): Point => [a[0] / length2(a), a[1] / length2(a)];
const dot2 = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const cross2 = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
export const step2 = (a: Point, way: Point, by: number): Point => [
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
export function playOf(thickness: number): number {
  return Math.max(SLOT_PLAY, thickness / 4);
}

/** Whether a width is that of the material, a slot that takes it. */
export function asThick(width: number, thickness: number): boolean {
  return Math.abs(width - thickness) <= playOf(thickness);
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
function straightened(outline: readonly Point[], tolerance: number): Point[] {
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

/** The open slots of each part, made once for it and for the thicknesses of the parts round it. */
const openSlots = new WeakMap<SolidPart, Map<string, Point[][]>>();

/**
 * The slots of a part that open at its edge and take a part of any of the thicknesses
 * given, each as the four corners of its rectangle on the plate, its mouth between the
 * last and the first.
 */
export function openSlotsOf(
  part: SolidPart,
  sheets: readonly number[],
): readonly (readonly Point[])[] {
  const known = openSlots.get(part) ?? new Map<string, Point[][]>();
  openSlots.set(part, known);
  const key = sheets.join(" ");
  let slots = known.get(key);
  if (!slots) {
    slots = featuresOf(part, ...sheets).flatMap((feature) => {
      if (feature.kind !== "notch") {
        return [];
      }
      const { mouth, into, depth, width } = feature;
      const across: Point = [-into[1], into[0]];
      const [one, other] = [width / 2, -width / 2].map((aside) =>
        step2(mouth, across, aside),
      ) as [Point, Point];
      return [[one, step2(one, into, depth), step2(other, into, depth), other]];
    });
    known.set(key, slots);
  }
  return slots;
}

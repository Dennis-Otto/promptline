/**
 * Scaling that keeps the slots of a kit of plates as wide as the material: a plane of
 * plywood with its wing through a slot of the fuselage scaled to half its size still
 * takes plywood of 3 mm, so its slots stay 3 mm wide and its tabs stand out 3 mm, while
 * everything else scales. A slot is a pair of straight edges that face each other
 * across empty space about as far apart as the material is thick, the notch of an
 * outline or a hole; a tab is a protrusion whose two sides are about as long as the
 * material is thick, joined by its tip, both corners outward. Each scales about its
 * middle line, or its base, and keeps its width; with a new width, a new fit, it takes
 * that. A kit drawn for another material takes the one on the bed the same way: its
 * slots as wide as they were drawn become as wide as the board, its tabs as long, and
 * nothing else changes. Plain functions, so that the window and the chat scale alike.
 */
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Matrix,
  type Path,
} from "./model.ts";
import {
  type Anchor,
  type Draft,
  type Point,
  parsePath,
  toPathData,
} from "./path-data.ts";
import { type Reshape, type Reshaped, reshapeEdit } from "./scale.ts";
import type { TransformPath } from "./transform.ts";

/** A slot, two walls apart, or a tab, standing out of its base. */
export type SlotKind = "slot" | "tab";

/** A slot or a tab of a path, in the coordinates of the path. */
export interface SlotFeature {
  readonly kind: SlotKind;
  /** How wide a slot is, or how far a tab stands out, in mm. */
  readonly width: number;
  /** Its middle. */
  readonly at: Point;
  /** The way across it, of length 1: from one wall of a slot to the other, out of the base of a tab. */
  readonly across: Point;
}

/** How a scale that keeps the slots changes them: to a width of the slots and a length of the tabs, each as it is unless given. */
export interface SlotWidths {
  /** The width that the slots have before it and the tabs stand out by, in mm, where that isn't about the thickness: only those of it change. */
  readonly from?: number | undefined;
  /** The width of the slots after it, in mm. */
  readonly width?: number | undefined;
  /** How far the tabs stand out after it, in mm. */
  readonly depth?: number | undefined;
}

/** How close two coordinates lie to count as one line, in mm. */
const LEVEL = 1e-3;
/** How far from parallel two edges may turn and still count as parallel, as a sine. */
const PARALLEL = 1e-3;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const along = (point: Point, by: number, way: Point): Point => [
  point[0] + by * way[0],
  point[1] + by * way[1],
];
const mean = (points: readonly Point[]): Point => [
  tidy(points.reduce((sum, point) => sum + point[0], 0) / points.length),
  tidy(points.reduce((sum, point) => sum + point[1], 0) / points.length),
];

/** Whether a width lies within the tolerance of a slot or a tab of the thickness. */
function fits(width: number, thickness: number): boolean {
  return width >= 0.8 * thickness - 0.1 && width <= 1.2 * thickness + 0.5;
}

/** How far a slot or a tab may be from the width that the others have and still count as one of it, in mm: a traced one is never quite as wide. */
export const SAME_WIDTH = 0.2;

/** Whether a slot or a tab counts by its width. */
type Counts = (width: number) => boolean;

/** Which slots and tabs count: those about as wide as the material is thick, or those of a width that they were drawn with. */
const counting = (thickness: number, from?: number): Counts =>
  from === undefined
    ? (width) => fits(width, thickness)
    : (width) => Math.abs(width - from) <= SAME_WIDTH + LEVEL;

/** A way along a line as one of its two directions: x more than 0, or y where x is 0. */
function canonical(way: Point): Point {
  return way[0] > 1e-9 || (Math.abs(way[0]) <= 1e-9 && way[1] > 0)
    ? way
    : [-way[0], -way[1]];
}

/** The outlines of the closed parts as polygons, their curves in short lines. */
function polygonsOf(parts: readonly Draft[]): Point[][] {
  return parts
    .filter((part) => part.closed)
    .map((part) =>
      part.anchors.flatMap((anchor, at) => {
        const next = part.anchors[(at + 1) % part.anchors.length] as Anchor;
        if (!(anchor.out || next.in)) {
          return [anchor.at];
        }
        // A curve of parsePath has both of its handles.
        const [p0, p1, p2, p3] = [
          anchor.at,
          anchor.out as Point,
          next.in as Point,
          next.at,
        ];
        return Array.from({ length: 16 }, (_, step): Point => {
          const t = step / 16;
          const u = 1 - t;
          return [
            u * u * u * p0[0] +
              3 * u * u * t * p1[0] +
              3 * u * t * t * p2[0] +
              t * t * t * p3[0],
            u * u * u * p0[1] +
              3 * u * u * t * p1[1] +
              3 * u * t * t * p2[1] +
              t * t * t * p3[1],
          ];
        });
      }),
    );
}

/** Whether a point lies in the material of the polygons, as even-odd fills them. */
function inside(polygons: readonly Point[][], [x, y]: Point): boolean {
  let within = false;
  for (const polygon of polygons) {
    polygon.forEach((a, at) => {
      const b = polygon[(at + 1) % polygon.length] as Point;
      if (a[1] > y !== b[1] > y) {
        const crossing = a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
        if (crossing > x) {
          within = !within;
        }
      }
    });
  }
  return within;
}

/** A straight edge of a closed part: its anchors, its way, its length, and the side its material lies on. */
interface Edge {
  readonly from: number;
  readonly to: number;
  readonly start: Point;
  readonly end: Point;
  readonly way: Point;
  readonly length: number;
  readonly material: Point;
}

/** The segments of a closed part, each a straight edge or null for a curve, a point or an open part. */
function edgesOf(part: Draft, polygons: readonly Point[][]): (Edge | null)[] {
  const { anchors } = part;
  if (!part.closed) {
    return [];
  }
  return anchors.map((anchor, from) => {
    const to = (from + 1) % anchors.length;
    const next = anchors[to] as Anchor;
    const length = Math.hypot(
      next.at[0] - anchor.at[0],
      next.at[1] - anchor.at[1],
    );
    if (anchor.out || next.in || length < 1e-9) {
      return null;
    }
    const way: Point = [
      (next.at[0] - anchor.at[0]) / length,
      (next.at[1] - anchor.at[1]) / length,
    ];
    const left: Point = [-way[1], way[0]];
    const middle = along(anchor.at, length / 2, way);
    const material = inside(polygons, along(middle, LEVEL, left))
      ? left
      : ([-left[0], -left[1]] as Point);
    return { from, to, start: anchor.at, end: next.at, way, length, material };
  });
}

/** Whether the corner from one edge into the next turns toward the material, as the corner of a tab does. */
function convex(into: Edge, out: Edge): boolean {
  const turn = cross(into.way, out.way);
  const left = dot(into.material, [-into.way[1], into.way[0]]) > 0;
  return left ? turn > PARALLEL : turn < -PARALLEL;
}

/** A slot or a tab found in a part: what the chat reads, and the lines that a scale corrects. */
interface Found extends SlotFeature {
  readonly part: number;
  /** A slot: the anchors of either wall; a tab: the anchors of its base and its tip, either side. */
  readonly lines: readonly (readonly [readonly number[], readonly number[]])[];
}

/** The slots and the tabs of the parts, the slots first. */
function found(parts: readonly Draft[], counts: Counts): Found[] {
  const polygons = polygonsOf(parts);
  const slots: Found[] = [];
  const tabs: Found[] = [];
  parts.forEach((part, index) => {
    const segments = edgesOf(part, polygons);
    const edges = segments.filter((edge): edge is Edge => edge !== null);
    edges.forEach((one, at) => {
      for (const other of edges.slice(at + 1)) {
        // Antiparallel walls whose material lies on their far sides.
        if (
          dot(one.way, other.way) > 0 ||
          Math.abs(cross(one.way, other.way)) > PARALLEL ||
          dot(one.material, other.material) > 0
        ) {
          continue;
        }
        const across: Point = [-one.material[0], -one.material[1]];
        const width = dot(minus(other.start, one.start), across);
        const ends = [other.start, other.end].map((point) =>
          dot(minus(point, one.start), one.way),
        );
        const from = Math.max(0, Math.min(...ends));
        const to = Math.min(one.length, Math.max(...ends));
        const middle = along(
          along(one.start, (from + to) / 2, one.way),
          width / 2,
          across,
        );
        if (!counts(width) || to - from <= LEVEL || inside(polygons, middle)) {
          continue;
        }
        slots.push({
          kind: "slot",
          width: tidy(width),
          at: [tidy(middle[0]), tidy(middle[1])],
          across: [tidy(across[0]), tidy(across[1])],
          part: index,
          lines: [
            [
              [one.from, one.to],
              [other.from, other.to],
            ],
          ],
        });
      }
    });
    segments.forEach((tip, at) => {
      const count = segments.length;
      const side = segments[(at + count - 1) % count];
      const back = segments[(at + 1) % count];
      if (
        !(tip && side && back) ||
        dot(side.way, back.way) > 0 ||
        Math.abs(cross(side.way, back.way)) > PARALLEL ||
        !counts(side.length) ||
        !counts(back.length) ||
        !convex(side, tip) ||
        !convex(tip, back)
      ) {
        return;
      }
      tabs.push({
        kind: "tab",
        width: tidy((side.length + back.length) / 2),
        at: mean([side.start, tip.start, tip.end, back.end]),
        across: [tidy(side.way[0]), tidy(side.way[1])],
        part: index,
        lines: [
          [[side.from], [tip.from]],
          [[back.to], [tip.to]],
        ],
      });
    });
  });
  return [...slots, ...tabs];
}

/** The slots and the tabs of path data for a thickness of the material, in the coordinates of the path; none where the data isn't a path. */
export function slotFeatures(d: string, thickness: number): SlotFeature[] {
  return featuresWhere(d, counting(thickness));
}

/** The slots and the tabs of path data of a width that they were drawn with, or whose widths count. */
export function slotFeaturesOf(
  d: string,
  drawn: number | Counts,
): SlotFeature[] {
  return featuresWhere(
    d,
    typeof drawn === "number" ? counting(drawn, drawn) : drawn,
  );
}

function featuresWhere(d: string, counts: Counts): SlotFeature[] {
  const parts = parsePath(d);
  return parts
    ? found(parts, counts).map(({ kind, width, at, across }) => ({
        kind,
        width,
        at,
        across,
      }))
    : [];
}

/** A line of a part that a scale moves across a way: where it lies along the way, and by how much more than the scale moves it. */
interface Line {
  readonly part: number;
  readonly way: number;
  readonly at: number;
  readonly shift: number;
  readonly anchors: readonly number[];
}

/**
 * How far each anchor of the parts moves beyond a scale: the lines of the slots kept
 * apart and the tips of the tabs kept from their bases, each line with every anchor on
 * it that a straight edge across the way ends in. A line moves once per way, by the
 * first slot or tab that moves it.
 */
function shiftsOf(
  parts: readonly Draft[],
  thickness: number,
  scale: number,
  widths: SlotWidths,
): Point[][] {
  const polygons = polygonsOf(parts);
  const ways: Point[] = [];
  const lines: Line[] = [];
  const wayOf = (across: Point) => {
    const way = canonical(across);
    const known = ways.findIndex(
      (each) => Math.abs(cross(each, way)) <= PARALLEL,
    );
    return known >= 0 ? known : ways.push(way) - 1;
  };
  const lineAt = (part: number, way: number, at: number) =>
    lines.find(
      (line) =>
        line.part === part &&
        line.way === way &&
        Math.abs(line.at - at) <= LEVEL,
    );
  for (const feature of found(parts, counting(thickness, widths.from))) {
    const way = wayOf(feature.across);
    const { part } = feature;
    const levelOf = (anchors: readonly number[]) =>
      dot(
        ((parts[part] as Draft).anchors[anchors[0] as number] as Anchor).at,
        ways[way] as Point,
      );
    for (const pair of feature.lines) {
      // A line that another slot or tab moved already comes first, the other follows it.
      const [[near, from, moved], [far, to, both]] = pair
        .map((anchors) => {
          const at = levelOf(anchors);
          return [anchors, at, lineAt(part, way, at)] as const;
        })
        .sort(
          (one, other) =>
            Number(feature.kind === "slot" && !one[2]) -
            Number(feature.kind === "slot" && !other[2]),
        ) as [
        readonly [readonly number[], number, Line | undefined],
        readonly [readonly number[], number, Line | undefined],
      ];
      if (both) {
        continue;
      }
      const sign = Math.sign(to - from);
      const slot = feature.kind === "slot";
      const span =
        sign * ((slot ? widths.width : widths.depth) ?? Math.abs(to - from));
      // A slot about its middle line, a tab from its base where the scale takes it.
      const start = moved
        ? scale * from + moved.shift
        : slot
          ? (scale * (from + to)) / 2 - span / 2
          : scale * from;
      if (!moved) {
        lines.push({
          part,
          way,
          at: from,
          shift: start - scale * from,
          anchors: near,
        });
      }
      lines.push({
        part,
        way,
        at: to,
        shift: start + span - scale * to,
        anchors: far,
      });
    }
  }
  return parts.map((part, index) => {
    const segments = edgesOf(part, polygons);
    return part.anchors.map((anchor, at): Point => {
      const shift: [number, number] = [0, 0];
      for (const [way, unit] of ways.entries()) {
        const line = lines.find(
          (each) =>
            each.part === index &&
            each.way === way &&
            Math.abs(each.at - dot(anchor.at, unit)) <= LEVEL &&
            (each.anchors.includes(at) ||
              segments.some(
                (edge) =>
                  edge !== null &&
                  (edge.from === at || edge.to === at) &&
                  Math.abs(dot(edge.way, unit)) <= PARALLEL,
              )),
        );
        if (line) {
          shift[0] += line.shift * unit[0];
          shift[1] += line.shift * unit[1];
        }
      }
      return shift;
    });
  });
}

/**
 * The change of path data that a uniform scale makes while it keeps the slots and
 * the tabs for a thickness of the material as wide as they are, or as wide as given:
 * a scale for transformEdit and reshapeEdit. A DocumentError where it scales one way
 * more than the other, and null where the data isn't a path.
 */
export function keepingSlots(
  thickness: number,
  widths: SlotWidths = {},
): TransformPath {
  return (d: string, [a, b, c, dd, e, f]: Matrix) => {
    if (
      !(a > 0) ||
      Math.abs(b) > 1e-12 ||
      Math.abs(c) > 1e-12 ||
      Math.abs(a - dd) > 1e-9 * a
    ) {
      throw new DocumentError(
        "Promptline keeps slots only when it scales the same both ways: give a scale, a width or a height.",
      );
    }
    const parts = parsePath(d);
    if (!parts) {
      return null;
    }
    const shifts = shiftsOf(parts, thickness, a, widths);
    return toPathData(
      parts.map((part, index) => ({
        closed: part.closed,
        anchors: part.anchors.map((anchor, at): Anchor => {
          const shift = (shifts[index] as Point[])[at] as Point;
          // The handles move with their anchor, so that a curve keeps its way.
          const move = (point: Point): Point => [
            a * point[0] + shift[0] + e,
            a * point[1] + shift[1] + f,
          ];
          return {
            at: move(anchor.at),
            ...(anchor.in ? { in: move(anchor.in) } : {}),
            ...(anchor.out ? { out: move(anchor.out) } : {}),
          };
        }),
      })),
    );
  };
}

/** A change of size that keeps the slots: the thickness of the material they take, and the fit that makes them wider than it. */
export interface KeepSlots extends Reshape {
  readonly thickness: number;
  /** Where given, every slot becomes thickness + fit wide and every tab stands out by the thickness; else each keeps its own. */
  readonly fit?: number | undefined;
}

/** What a change of size that keeps the slots did: as a reshape, with how many slots and tabs it kept. */
export interface SlotsKept extends Reshaped {
  readonly slots: number;
  readonly tabs: number;
}

/**
 * The step that changes the size of objects as reshapeEdit does while the slots and
 * the tabs of the paths keep the thickness of the material, or become as wide as it
 * and the fit; other objects scale as they would. A DocumentError for a thickness of 0
 * or less, a fit that closes the slots, a change without a size, and a width with a
 * height, which would scale one way more than the other.
 */
export function keepSlotsEdit(
  document: Document,
  ids: readonly Id[],
  reshape: KeepSlots,
): SlotsKept {
  const { thickness, fit } = reshape;
  if (!(Number.isFinite(thickness) && thickness > 0)) {
    throw new DocumentError(
      "The thickness of the material that the slots take is more than 0 mm.",
    );
  }
  if (fit !== undefined && !(Number.isFinite(fit) && thickness + fit > 0)) {
    throw new DocumentError(
      "The fit is added to the thickness, so it leaves the slots wider than 0 mm.",
    );
  }
  if (
    reshape.scale === undefined &&
    reshape.width === undefined &&
    reshape.height === undefined &&
    reshape.diameter === undefined
  ) {
    throw new DocumentError(
      "Keeping the slots goes with a size: give a scale, a width or a height.",
    );
  }
  if (reshape.width !== undefined && reshape.height !== undefined) {
    throw new DocumentError(
      "Promptline keeps slots only when it scales the same both ways: give a scale, a width or a height, not both.",
    );
  }
  const widths: SlotWidths =
    fit === undefined ? {} : { width: thickness + fit, depth: thickness };
  const transformPath = keepingSlots(thickness, widths);
  const done = reshapeEdit(document, ids, reshape, transformPath);
  const paths = ids
    .map((id) => document.objects[id] as DrawObject)
    .filter(
      (object): object is Path =>
        object.kind === "path" && object.locked !== true,
    );
  const features = paths.flatMap((path) => slotFeatures(path.d, thickness));
  // At a scale of 1 the paths keep their data; a new fit still changes their slots.
  const operations = done.operations.map((operation) => {
    const path = paths.find(
      (each) => operation.type === "update-object" && each.id === operation.id,
    );
    if (
      !path ||
      operation.type !== "update-object" ||
      "d" in operation.patch ||
      fit === undefined
    ) {
      return operation;
    }
    return {
      ...operation,
      patch: {
        ...operation.patch,
        d: transformPath(path.d, [1, 0, 0, 1, 0, 0]) as string,
      },
    };
  });
  return {
    ...done,
    operations,
    slots: features.filter((feature) => feature.kind === "slot").length,
    tabs: features.filter((feature) => feature.kind === "tab").length,
  };
}

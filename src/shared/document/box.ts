/**
 * A box with finger joints, as the concept wants it for the laser: the bottom, the
 * four walls and, where wanted, a lid, each a closed outline whose fingers fit the
 * slots of its neighbour. Each edge has an odd number of segments of about the width
 * of a finger; one panel of a joint keeps the even segments, the other the odd ones,
 * so that every corner cube of the material belongs to exactly one panel: the
 * vertical corners to the front and the back, the corners along the bottom and the
 * lid to them. The kerf of the laser widens every outline by half of it, so that the
 * joints sit tight. Plain functions, so that the window and the chat make the same.
 */

import { drawnMembers, type Member } from "./drawn-order.ts";
import {
  type Document,
  type DrawObject,
  IDENTITY,
  type Id,
  layerOf,
  type Matrix,
  newId,
  type Path,
} from "./model.ts";
import { newIds } from "./new-ids.ts";
import type { Operation } from "./operations.ts";

export interface BoxSize {
  /** The width, the depth and the height in mm, inside unless `outer`. */
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  /** The thickness of the material in mm. */
  readonly thickness: number;
  /** About how wide a finger is, in mm; three times the thickness unless given. */
  readonly finger?: number | undefined;
  /** The width of the cut of the laser in mm, which the outlines make up for. */
  readonly kerf?: number | undefined;
  /** Whether the box has a lid. */
  readonly lid?: boolean | undefined;
  /**
   * Whether its lid lies on top without fingers, so that a hinge turns it, the walls
   * flat along their top; a lid with fingers is glued on.
   */
  readonly hinged?: boolean | undefined;
  /** Whether the sizes are those outside the material. */
  readonly outer?: boolean | undefined;
}

export interface Panel {
  readonly name: "bottom" | "lid" | "front" | "back" | "left" | "right";
  /** The size of the panel with its fingers, in mm. */
  readonly width: number;
  readonly height: number;
  /** Its outline as path data, from its top left corner. */
  readonly d: string;
}

type Point = readonly [number, number];

/** The pattern of an edge: whether a panel keeps the even segments, or the odd ones, or the whole edge. */
type Pattern = "even" | "odd" | "flat";

/**
 * The number of segments of an edge: odd, three at least, each about a finger wide and
 * never narrower than the material is thick, as the corner of the joint takes that much
 * of the last ones. An edge too short for three, as that of a wall lower than three
 * thicknesses, is one segment: the two walls meet there edge to edge, without fingers.
 */
export function segmentsOf(
  length: number,
  finger: number,
  thickness: number,
): number {
  const wanted = Math.max(3, Math.round(length / finger));
  // A hair more, as three thicknesses of 0.1 mm come to a little less than 0.3 mm.
  const most = Math.max(1, Math.floor(length / thickness + 1e-9));
  return Math.min(
    wanted % 2 === 1 ? wanted : wanted + 1,
    most % 2 === 1 ? most : most - 1,
  );
}

/** The inset of each segment of an edge: 0 where the panel keeps it, the thickness where it is cut away. */
function insets(
  length: number,
  finger: number,
  pattern: Pattern,
  thickness: number,
): number[] {
  if (pattern === "flat") {
    return [0];
  }
  const count = segmentsOf(length, finger, thickness);
  return Array.from({ length: count }, (_, index) =>
    (index % 2 === 0) === (pattern === "even") ? 0 : thickness,
  );
}

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/**
 * The outline of a panel of a width and a height whose edges, clockwise from the top,
 * follow the patterns: each edge walks its segments at their insets, and meets the
 * next at the insets of both, so that a corner that either edge cuts away is gone.
 */
export function panelOutline(
  width: number,
  height: number,
  patterns: readonly [Pattern, Pattern, Pattern, Pattern],
  finger: number,
  thickness: number,
): Point[] {
  const lengths = [width, height, width, height];
  const edges = patterns.map((pattern, at) =>
    insets(lengths[at] as number, finger, pattern, thickness),
  );
  // From edge coordinates, along it and inward, to the panel's.
  const place = [
    (u: number, v: number): Point => [u, v],
    (u: number, v: number): Point => [width - v, u],
    (u: number, v: number): Point => [width - u, height - v],
    (u: number, v: number): Point => [v, height - u],
  ];
  const points: Point[] = [];
  edges.forEach((segments, at) => {
    const length = lengths[at] as number;
    const before = edges[(at + 3) % 4] as number[];
    const after = edges[(at + 1) % 4] as number[];
    const start = before.at(-1) as number;
    const end = length - (after[0] as number);
    const step = length / segments.length;
    const toPanel = place[at] as (u: number, v: number) => Point;
    segments.forEach((inset, index) => {
      const from = index === 0 ? start : index * step;
      const to = index === segments.length - 1 ? end : (index + 1) * step;
      points.push(toPanel(from, inset), toPanel(to, inset));
    });
  });
  // Without a point twice in a row, as the corners and the steps meet, and without
  // one on a straight line between its neighbours.
  const distinct = points.filter(
    (point, at) =>
      at === 0 ||
      Math.abs(point[0] - (points[at - 1] as Point)[0]) > 1e-9 ||
      Math.abs(point[1] - (points[at - 1] as Point)[1]) > 1e-9,
  );
  // The last point is the first where the outline closes on its corner.
  const last = distinct.at(-1) as Point;
  const first = distinct[0] as Point;
  if (
    Math.abs(last[0] - first[0]) <= 1e-9 &&
    Math.abs(last[1] - first[1]) <= 1e-9
  ) {
    distinct.pop();
  }
  const count = distinct.length;
  return distinct.filter((point, at) => {
    const [px, py] = distinct[(at + count - 1) % count] as Point;
    const [nx, ny] = distinct[(at + 1) % count] as Point;
    return (
      Math.abs((point[0] - px) * (ny - py) - (point[1] - py) * (nx - px)) > 1e-9
    );
  });
}

/** The outline moved outward by a distance: each corner along both of its edges, as right angles take it. */
export function widened(points: readonly Point[], distance: number): Point[] {
  if (distance === 0) {
    return [...points];
  }
  const count = points.length;
  // The outline runs clockwise on the screen, where y grows down: outward is to the left of each edge.
  const normal = (from: Point, to: Point): Point => {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    // No edge has no length: the outline has no point twice in a row.
    const length = Math.hypot(dx, dy);
    return [dy / length, -dx / length];
  };
  return points.map((point, at) => {
    const previous = points[(at + count - 1) % count] as Point;
    const next = points[(at + 1) % count] as Point;
    const [ax, ay] = normal(previous, point);
    const [bx, by] = normal(point, next);
    return [point[0] + distance * (ax + bx), point[1] + distance * (ay + by)];
  });
}

function pathOf(points: readonly Point[]): string {
  const [first, ...rest] = points.map(([x, y]) => `${tidy(x)} ${tidy(y)}`);
  return `M${first} L${rest.join(" L")} Z`;
}

/**
 * The panels of a box: their sizes and their outlines with fingers and slots, the
 * outlines widened by half the kerf; throws a RangeError for sizes that can't make one.
 */
export function boxPanels(size: BoxSize): Panel[] {
  const t = size.thickness;
  const finger = size.finger ?? 3 * t;
  const kerf = size.kerf ?? 0;
  const lid = size.lid ?? false;
  // A lid with fingers, which the walls hold; a hinged lid lies on them.
  const fingered = lid && !size.hinged;
  if (!(t > 0 && finger > 0 && kerf >= 0)) {
    throw new RangeError(
      "The thickness and the finger take more than 0 mm, the kerf 0 mm or more.",
    );
  }
  // Inside sizes, from the outside ones where given.
  const inner = size.outer
    ? {
        width: size.width - 2 * t,
        depth: size.depth - 2 * t,
        height: size.height - (lid ? 2 : 1) * t,
      }
    : { width: size.width, depth: size.depth, height: size.height };
  if (!(inner.width > t && inner.depth > t && inner.height > t)) {
    throw new RangeError(
      `The box is too small for the thickness of its material: its inside takes more than ${t} mm each way.`,
    );
  }
  const width = inner.width + 2 * t;
  const depth = inner.depth + 2 * t;
  const height = inner.height + (fingered ? 2 : 1) * t;
  const top: Pattern = fingered ? "odd" : "flat";
  const lidEdge: Pattern = fingered ? "even" : "flat";
  const panel = (
    name: Panel["name"],
    w: number,
    h: number,
    patterns: [Pattern, Pattern, Pattern, Pattern],
  ): Panel => ({
    name,
    width: tidy(w + kerf),
    height: tidy(h + kerf),
    d: pathOf(widened(panelOutline(w, h, patterns, finger, t), kerf / 2)),
  });
  const panels = [
    panel("bottom", width, depth, ["even", "even", "even", "even"]),
    panel("front", width, height, [top, "even", "odd", "even"]),
    panel("back", width, height, [top, "even", "odd", "even"]),
    panel("left", depth, height, [top, "odd", "odd", "odd"]),
    panel("right", depth, height, [top, "odd", "odd", "odd"]),
  ];
  return lid
    ? [
        ...panels,
        panel("lid", width, depth, [lidEdge, lidEdge, lidEdge, lidEdge]),
      ]
    : panels;
}

const LENGTHS = ["width", "depth", "height", "thickness"] as const;

/** Why numbers make no box, or null for numbers that do. */
export function boxProblem(size: unknown): string | null {
  const raw = (size ?? {}) as Record<string, unknown>;
  const finite = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value);
  if (
    typeof size !== "object" ||
    !LENGTHS.every((key) => finite(raw[key])) ||
    !(["finger", "kerf"] as const).every(
      (key) => raw[key] === undefined || finite(raw[key]),
    ) ||
    !(["lid", "outer", "hinged"] as const).every(
      (key) => raw[key] === undefined || typeof raw[key] === "boolean",
    )
  ) {
    return "A box takes its width, depth, height and thickness in mm.";
  }
  const box = raw as unknown as BoxSize;
  if (box.hinged && !box.lid) {
    return "A box takes a hinged lid only with a lid.";
  }
  // So many fingers that a typo can't make a million points.
  const finger = box.finger ?? 3 * box.thickness;
  if (Math.max(box.width, box.depth, box.height) / finger > MAX_FINGERS) {
    return `A box takes at most ${MAX_FINGERS} fingers along an edge.`;
  }
  try {
    boxPanels(box);
    return null;
  } catch (error) {
    return (error as Error).message;
  }
}

/** How wide the narrowest finger or slot of a box is, in mm. */
function narrowestSlot(size: BoxSize): number {
  const { thickness, finger = 3 * thickness, kerf = 0 } = size;
  return Math.min(
    ...boxPanels(size)
      .flatMap(({ width, height }) => [width - kerf, height - kerf])
      .map((side) => side / segmentsOf(side, finger, thickness)),
  );
}

/**
 * Why no box is made of numbers, or null for numbers that make one: those that a drawing
 * can't hold, fingers narrower than the material is thick, which a corner can't have, and
 * a kerf as wide as a slot, which the outline would close and turn inside out. A drawing
 * of an older Promptline may hold them, and still opens.
 */
export function boxRefusal(size: BoxSize): string | null {
  const problem = boxProblem(size);
  if (problem) {
    return problem;
  }
  if ((size.finger ?? size.thickness) < size.thickness) {
    return `The fingers are at least as wide as the material is thick: ${size.thickness} mm or more.`;
  }
  const slot = narrowestSlot(size);
  return (size.kerf ?? 0) >= slot
    ? `The kerf of ${size.kerf} mm is as wide as the slots of ${tidy(slot)} mm between the fingers: give the width of the cut, such as 0.15 mm.`
    : null;
}

/** The most fingers along an edge. */
export const MAX_FINGERS = 500;

/** The numbers of a box as its group keeps them, without those not given. */
export function keptBox(size: BoxSize): BoxSize {
  return Object.fromEntries(
    Object.entries(size).filter(([, value]) => value !== undefined),
  ) as unknown as BoxSize;
}

/** The space between the panels of a row, in mm. */
const GAP = 5;

/** A panel as the path that the laser cuts, in the group of its box. */
function panelPath(id: Id, name: string, d: string, group: Id): Path {
  return {
    id,
    kind: "path",
    name,
    transform: IDENTITY,
    style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
    process: "cut",
    group,
    d,
  };
}

/**
 * The step that adds the panels of a box in a row from a corner, to cut, as a group
 * under a name that no other group has (Box 1, Box 2, …), on a layer; throws a
 * RangeError for sizes that make no box.
 */
export function boxEdit(
  document: Document,
  size: BoxSize,
  place: {
    readonly x: number;
    readonly y: number;
    readonly layer: Id;
    readonly name?: string;
    /** What the panels are called; without, by their English words, as the chat has them. */
    readonly words?: BoxWords;
  },
): { label: string; operations: Operation[]; group: Id; panels: Id[] } {
  // First, as numbers of a typo make a million fingers.
  const refusal = boxRefusal(size);
  if (refusal) {
    throw new RangeError(refusal);
  }
  const panels = boxPanels(size);
  let number = 1;
  while (
    Object.values(document.groups ?? {}).some(
      (group) => group.name === `Box ${number}`,
    )
  ) {
    number += 1;
  }
  const title = place.name ?? `Box ${number}`;
  const group = newId(document, "group");
  const operations: Operation[] = [
    {
      type: "add-group",
      group: { id: group, name: title, box: keptBox(size) },
    },
  ];
  const { objects } = layerOf(document, place.layer);
  const fresh = newIds(document);
  let left = place.x;
  const ids: Id[] = [];
  for (const panel of panels) {
    const id = fresh.next("path");
    operations.push({
      type: "add-object",
      layer: place.layer,
      index: objects.length + ids.length,
      object: {
        ...panelPath(
          id,
          `${title} ${place.words?.[panel.name] ?? panel.name}`,
          panel.d,
          group,
        ),
        transform: [1, 0, 0, 1, left, place.y],
      },
    });
    ids.push(id);
    left += panel.width + GAP;
  }
  return { label: `Add ${title}`, operations, group, panels: ids };
}

/** The panels of the box of a group, in the order in which its numbers draw them. */
export function panelsOf(document: Document, group: Id): Member[] {
  const size = document.groups?.[group]?.box;
  return drawnMembers(document, group, size ? boxPanels(size) : []);
}

/** What the panels of a box are called in the language of the window, for their names. */
export type BoxWords = Readonly<Record<Panel["name"], string>>;

/**
 * The step that draws the panels of a box again from new numbers, kept by its group:
 * the panels in a row from where the first one is, a panel added for a lid and taken
 * away without one. Throws a RangeError for a group without a box or a box without
 * panels, and for numbers that make no box.
 */
export function boxRebuild(
  document: Document,
  group: Id,
  size: BoxSize,
  words?: BoxWords,
): { label: string; operations: Operation[] } {
  const kept = document.groups?.[group];
  const members = panelsOf(document, group);
  const first = members[0];
  if (!(kept?.box && first)) {
    throw new RangeError("The group holds no box with its panels.");
  }
  const refusal = boxRefusal(size);
  if (refusal) {
    throw new RangeError(refusal);
  }
  const panels = boxPanels(size);
  const start = (document.objects[first.id] as DrawObject).transform;
  const operations: Operation[] = [
    { type: "update-group", id: group, patch: { box: keptBox(size) } },
  ];
  const { objects } = layerOf(document, first.layer);
  const fresh = newIds(document);
  let left = start[4];
  panels.forEach((panel, at) => {
    const transform: Matrix = [1, 0, 0, 1, left, start[5]];
    const member = members[at];
    operations.push(
      member
        ? {
            type: "update-object",
            id: member.id,
            patch: { d: panel.d, transform },
          }
        : {
            type: "add-object",
            layer: first.layer,
            // After those of the layer, and the panels added before it.
            index: objects.length + at - members.length,
            object: {
              ...panelPath(
                fresh.next("path"),
                `${kept.name} ${words?.[panel.name] ?? panel.name}`,
                panel.d,
                group,
              ),
              transform,
            },
          },
    );
    left += panel.width + GAP;
  });
  for (const member of members.slice(panels.length)) {
    operations.push({ type: "remove-object", id: member.id });
  }
  return { label: `Change ${kept.name}`, operations };
}

/** The group of a box whose every panel, and nothing else, the selection holds. */
export function selectedBox(
  document: Document,
  selection: readonly Id[],
): Id | null {
  const groups = new Set(
    selection.map((id) => document.objects[id]?.group ?? null),
  );
  const [group] = [...groups];
  if (groups.size !== 1 || !group || !document.groups?.[group]?.box) {
    return null;
  }
  const members = Object.values(document.objects).filter(
    (object) => object.group === group,
  );
  return members.length === selection.length ? group : null;
}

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

import { type Document, type Id, newId } from "./model.ts";
import { apply, type Operation } from "./operations.ts";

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

/** The number of segments of an edge: odd, three at least, each about a finger wide. */
export function segmentsOf(length: number, finger: number): number {
  const count = Math.max(3, Math.round(length / finger));
  return count % 2 === 1 ? count : count + 1;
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
  const count = segmentsOf(length, finger);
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
      "The box is too small for the thickness of its material.",
    );
  }
  const width = inner.width + 2 * t;
  const depth = inner.depth + 2 * t;
  const height = inner.height + (lid ? 2 : 1) * t;
  const top: Pattern = lid ? "odd" : "flat";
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
    ? [...panels, panel("lid", width, depth, ["even", "even", "even", "even"])]
    : panels;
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
  },
): { label: string; operations: Operation[]; group: Id; panels: Id[] } {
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
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  run({ type: "add-group", group: { id: group, name: title } });
  let left = place.x;
  const ids: Id[] = [];
  for (const panel of panels) {
    const id = newId(running, "path");
    const target = running.layers.find((each) => each.id === place.layer);
    run({
      type: "add-object",
      layer: place.layer,
      index: target?.objects.length ?? 0,
      object: {
        id,
        kind: "path",
        name: `${title} ${panel.name}`,
        transform: [1, 0, 0, 1, left, place.y],
        style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
        process: "cut",
        group,
        d: panel.d,
      },
    });
    ids.push(id);
    left += panel.width + 5;
  }
  return { label: `Add ${title}`, operations, group, panels: ids };
}

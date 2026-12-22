/**
 * Holding tabs: short gaps in the cut of a closed outline, so that the part stays in
 * the material until it is broken out, as a laser user leaves them for small parts or
 * for a second job on them. The shape keeps its form and its numbers; the canvas, the
 * export and the check take its outline with the gaps, spread evenly along each closed
 * outline that has room for them, each gap centred on its place. Plain functions, as the
 * export needs them.
 */
import { polylines } from "./dxf.ts";
import type { DrawObject } from "./model.ts";

type Point = readonly [number, number];

/** How many gaps a closed outline has, and how wide each is, in mm. */
export interface Tabs {
  readonly count: number;
  readonly width: number;
}

/** The most tabs on an outline. */
export const MAX_TABS = 100;

/** Why tabs are wrong, or null for tabs that are right. */
export function tabsProblem(tabs: unknown): string | null {
  const raw = (tabs ?? {}) as Record<string, unknown>;
  if (
    !Number.isInteger(raw.count) ||
    (raw.count as number) < 1 ||
    (raw.count as number) > MAX_TABS
  ) {
    return `they are 1 to ${MAX_TABS}`;
  }
  if (
    typeof raw.width !== "number" ||
    !(raw.width > 0) ||
    !Number.isFinite(raw.width)
  ) {
    return "their width is more than 0 mm";
  }
  return null;
}

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** The point at a distance along a line of points, at its end where it reaches beyond. */
function along(points: readonly Point[], distance: number): Point {
  const lengthOf = (at: number) => {
    const [x0, y0] = points[at] as Point;
    const [x1, y1] = points[at + 1] as Point;
    return Math.hypot(x1 - x0, y1 - y0);
  };
  let left = distance;
  let at = 0;
  // Past each segment but the last that the distance reaches beyond.
  while (at + 2 < points.length && left > lengthOf(at)) {
    left -= lengthOf(at);
    at += 1;
  }
  const [x0, y0] = points[at] as Point;
  const [x1, y1] = points[at + 1] as Point;
  const length = lengthOf(at);
  const t = length === 0 ? 0 : Math.min(1, left / length);
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
}

/** The part of a line of points from one distance to another, as a line of points. */
function between(points: readonly Point[], from: number, to: number): Point[] {
  const part: Point[] = [along(points, from)];
  let walked = 0;
  for (let at = 0; at + 1 < points.length; at += 1) {
    const [x0, y0] = points[at] as Point;
    const [x1, y1] = points[at + 1] as Point;
    walked += Math.hypot(x1 - x0, y1 - y0);
    if (walked > from && walked < to) {
      part.push(points[at + 1] as Point);
    }
  }
  part.push(along(points, to));
  return part;
}

/**
 * The outlines of a shape with its tabs, in its own coordinates: a closed outline as
 * lines of points between its gaps, which don't close; an open one, and a closed one
 * too short for its gaps, such as a small hole for a screw in a panel, as it is, so
 * that no outline of a part goes missing for one that has no room. Null for a shape
 * without outlines.
 */
export function tabbedPolylines(
  object: DrawObject,
  tabs: Tabs,
): { points: Point[]; closed: boolean }[] | null {
  return tabbed(object, tabs)?.lines ?? null;
}

/** The outlines of a shape with its tabs, and whether any of them has gaps. */
function tabbed(
  object: DrawObject,
  tabs: Tabs,
): {
  lines: { points: Point[]; closed: boolean }[];
  gaps: boolean;
} | null {
  const outlines = polylines(object);
  if (!outlines) {
    return null;
  }
  const lines: { points: Point[]; closed: boolean }[] = [];
  let gaps = false;
  for (const outline of outlines) {
    // Closed: the start once more at the end, so that the outline is walked round.
    const ring = [...outline.points, outline.points[0] as Point];
    let length = 0;
    for (let at = 0; at + 1 < ring.length; at += 1) {
      const [x0, y0] = ring[at] as Point;
      const [x1, y1] = ring[at + 1] as Point;
      length += Math.hypot(x1 - x0, y1 - y0);
    }
    const step = length / tabs.count;
    if (!outline.closed || tabs.width >= step) {
      lines.push(outline);
      continue;
    }
    gaps = true;
    // Between the gaps, each centred half a step on from the one before.
    for (let at = 0; at < tabs.count; at += 1) {
      const from = (at + 0.5) * step + tabs.width / 2;
      const to = (at + 1.5) * step - tabs.width / 2;
      const piece =
        to <= length
          ? between(ring, from, to)
          : [
              ...between(ring, from, length),
              ...between(ring, 0, to - length).slice(1),
            ];
      lines.push({ points: piece, closed: false });
    }
  }
  return { lines, gaps };
}

/**
 * The outline of a shape with its tabs as path data in its own coordinates; null for a
 * shape without gaps, which is then drawn as it is, with its curves.
 */
export function tabbedPath(object: DrawObject, tabs: Tabs): string | null {
  const made = tabbed(object, tabs);
  return made?.gaps
    ? made.lines
        .map(
          ({ points, closed }) =>
            `M${points.map(([x, y]) => `${tidy(x)} ${tidy(y)}`).join(" L")}${closed ? " Z" : ""}`,
        )
        .join(" ")
    : null;
}

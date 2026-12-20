/**
 * Join paths: open parts whose ends meet, such as the single lines and arcs that a
 * drawing from DXF brings, become one part, and a part whose end meets its start is
 * closed, so that the laser cuts it as one outline and a fill or a contour takes it.
 * Ends meet within a tolerance, as the numbers of a drawing are seldom exact. As plain
 * functions, so that the tests run them without a page.
 */
import { kept } from "../kept.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Matrix,
  newId,
  stacked,
} from "./model.ts";
import { apply, type Operation } from "./operations.ts";

/** A step of the history, as the window and the chat commit it. */
interface Edit {
  readonly label: string;
  readonly operations: Operation[];
}

import {
  type Anchor,
  type Draft,
  type Point,
  parsePath,
  toPathData,
} from "./path-data.ts";

/** How near two ends lie, in mm, that they count as one point. */
export const JOIN_TOLERANCE = 0.05;

/** How many path data the open parts are kept of: more than a large drawing has. */
const KEPT_PATHS = 20_000;

function near(a: Point, b: Point, tolerance: number): boolean {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) <= tolerance;
}

/** A part run the other way round, each handle on its other side. */
function reversed(anchors: readonly Anchor[]): Anchor[] {
  return [...anchors].reverse().map((anchor) => ({
    at: anchor.at,
    ...(anchor.out ? { in: anchor.out } : {}),
    ...(anchor.in ? { out: anchor.in } : {}),
  }));
}

/** The point where one part ends and the next starts: the handle into it and the one out. */
function merged(end: Anchor, start: Anchor, at = end.at): Anchor {
  return {
    at,
    ...(end.in ? { in: end.in } : {}),
    ...(start.out ? { out: start.out } : {}),
  };
}

/**
 * The parts with each chain of open parts whose ends meet joined into one, and closed
 * where its end meets its start; how many joins and closings that took.
 */
export function joinParts(
  parts: readonly Draft[],
  tolerance = JOIN_TOLERANCE,
): { parts: Draft[]; joins: number } {
  const open = parts
    .filter((part) => !part.closed && part.anchors.length > 1)
    .map((part) => [...part.anchors]);
  const result: Draft[] = parts.filter(
    (part) => part.closed || part.anchors.length < 2,
  );
  let joins = 0;
  while (open.length > 0) {
    let chain = open.shift() as Anchor[];
    let grown = true;
    while (grown) {
      grown = false;
      const last = (chain.at(-1) as Anchor).at;
      const first = (chain[0] as Anchor).at;
      for (const [index, part] of open.entries()) {
        const start = (part[0] as Anchor).at;
        const end = (part.at(-1) as Anchor).at;
        // The part follows the chain, either way round, or comes before it.
        const after = near(last, start, tolerance)
          ? part
          : near(last, end, tolerance)
            ? reversed(part)
            : null;
        const before = near(first, end, tolerance)
          ? part
          : near(first, start, tolerance)
            ? reversed(part)
            : null;
        if (after) {
          chain = [
            ...chain.slice(0, -1),
            merged(chain.at(-1) as Anchor, after[0] as Anchor),
            ...after.slice(1),
          ];
        } else if (before) {
          chain = [
            ...before.slice(0, -1),
            merged(before.at(-1) as Anchor, chain[0] as Anchor),
            ...chain.slice(1),
          ];
        } else {
          continue;
        }
        open.splice(index, 1);
        joins += 1;
        grown = true;
        break;
      }
    }
    // A chain whose end meets its start goes round, from its start as it was.
    const closes =
      chain.length > 2 &&
      near((chain.at(-1) as Anchor).at, (chain[0] as Anchor).at, tolerance);
    if (closes) {
      chain = [
        merged(
          chain.at(-1) as Anchor,
          chain[0] as Anchor,
          (chain[0] as Anchor).at,
        ),
        ...chain.slice(1, -1),
      ];
      joins += 1;
    }
    result.push({ anchors: chain, closed: closes });
  }
  return { parts: result, joins };
}

/** The parts of a path on the artboard, its transform applied to each point and handle. */
export function worldParts(object: DrawObject & { kind: "path" }): Draft[] {
  return placedParts(object.transform, parsePath(object.d) ?? []);
}

/** Parts in the coordinates of a path, placed on the artboard by its transform. */
function placedParts(transform: Matrix, parts: readonly Draft[]): Draft[] {
  const [a, b, c, d, e, f] = transform;
  const place = ([x, y]: Point): Point => [
    a * x + c * y + e,
    b * x + d * y + f,
  ];
  return parts.map((part) => ({
    closed: part.closed,
    anchors: part.anchors.map((anchor) => ({
      at: place(anchor.at),
      ...(anchor.in ? { in: place(anchor.in) } : {}),
      ...(anchor.out ? { out: place(anchor.out) } : {}),
    })),
  }));
}

/** The selected paths, from the bottom up. */
function pathsOf(document: Document, ids: readonly Id[]) {
  return stacked(document, ids)
    .map((id) => document.objects[id] as DrawObject)
    .filter(
      (object): object is DrawObject & { kind: "path" } =>
        object.kind === "path",
    );
}

/**
 * Whether path data is closed in each of its parts, as its letters tell without reading
 * its numbers: each part begins with its only move and ends with a close.
 */
function closedThroughout(d: string): boolean {
  const parts = d.split(/[Zz]/);
  return (
    parts.length > 1 &&
    (parts.at(-1) as string).trim() === "" &&
    parts.slice(0, -1).every((part) => /^\s*[Mm][^Mm]*$/.test(part))
  );
}

/**
 * The open parts of path data, in the path's own coordinates, read once for each path
 * data: a move leaves it as it was, and the closed parts never join, so that a large
 * selection of outlines asks for nothing more; path data closed throughout isn't read.
 */
const openPartsOf = kept(
  (d) =>
    closedThroughout(d)
      ? []
      : (parsePath(d) ?? []).filter(
          (part) => !part.closed && part.anchors.length > 1,
        ),
  KEPT_PATHS,
);

/** Whether joining the selected paths changes something: two ends meet, or the end of one its start. */
export function joinable(document: Document, ids: readonly Id[]): boolean {
  const open = pathsOf(document, ids).flatMap((path) => {
    const parts = openPartsOf(path.d);
    return parts.length > 0 ? placedParts(path.transform, parts) : [];
  });
  return open.length > 0 && joinParts(open).joins > 0;
}

/**
 * The step that joins the selected paths into one path, in the place of the lowest,
 * with its look and its process; null where no ends meet. It also gives the id of the
 * path, which becomes the selection.
 */
export function joinEdit(
  document: Document,
  ids: readonly Id[],
  tolerance = JOIN_TOLERANCE,
): { edit: Edit; id: Id } | null {
  const paths = pathsOf(document, ids);
  const { parts, joins } = joinParts(paths.flatMap(worldParts), tolerance);
  const lowest = paths[0];
  if (joins === 0 || !lowest) {
    return null;
  }
  const layer = document.layers.find((each) =>
    each.objects.includes(lowest.id),
  ) as Document["layers"][number];
  const index = layer.objects.indexOf(lowest.id);
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  // The others lie above the lowest, or in other layers, so its place stays free.
  for (const path of paths) {
    run({ type: "remove-object", id: path.id });
  }
  const id = newId(running, "path");
  run({
    type: "add-object",
    layer: layer.id,
    index,
    object: {
      id,
      kind: "path",
      name: lowest.name,
      transform: [1, 0, 0, 1, 0, 0],
      style: lowest.style,
      process: lowest.process,
      ...(lowest.group ? { group: lowest.group } : {}),
      d: toPathData(parts),
    },
  });
  return {
    edit: { label: `Join ${paths.length} path(s)`, operations },
    id,
  };
}

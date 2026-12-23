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
  stacked,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { JOIN_TOLERANCE } from "./rings.ts";
import { running } from "./running.ts";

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

/** How many cells across the numbers of the cells of Ends tell apart. */
const CELLS_ACROSS = 2 ** 26;

/**
 * The ends of open parts by the cell where they lie, each cell as wide as the tolerance,
 * so that the parts that end near a point are found without a look at all of them: a
 * living hinge has some 10,000 slits, of which no two meet, and the inspector asks at
 * each redraw.
 */
class Ends {
  /** The numbers of the parts that end in each cell, and where. */
  readonly #cells = new Map<number, { part: number; at: Point }[]>();
  readonly #tolerance: number;
  readonly #size: number;

  constructor(tolerance: number) {
    this.#tolerance = tolerance;
    // Without a tolerance the ends lie on one point, and so in one cell of any size.
    this.#size = tolerance || 1;
  }

  /** Puts both ends of a part under its number. */
  add(part: number, anchors: readonly Anchor[]): void {
    for (const { at } of [anchors[0] as Anchor, anchors.at(-1) as Anchor]) {
      const key = this.#key(...this.#cell(at));
      const cell = this.#cells.get(key);
      if (cell) {
        cell.push({ part, at });
      } else {
        this.#cells.set(key, [{ part, at }]);
      }
    }
  }

  /** The lowest number of a part that ends within the tolerance of a point, of those that `among` lets be; -1 for none. */
  first(point: Point, among: (part: number) => boolean = () => true): number {
    const [column, row] = this.#cell(point);
    let found = -1;
    for (let cx = column - 1; cx <= column + 1; cx += 1) {
      for (let cy = row - 1; cy <= row + 1; cy += 1) {
        for (const { part, at } of this.#cells.get(this.#key(cx, cy)) ?? []) {
          if (
            (found < 0 || part < found) &&
            near(point, at, this.#tolerance) &&
            among(part)
          ) {
            found = part;
          }
        }
      }
    }
    return found;
  }

  #cell([x, y]: Point): [number, number] {
    return [Math.floor(x / this.#size), Math.floor(y / this.#size)];
  }

  /** The number of a cell; two cells of one number, kilometres apart, are told by their points. */
  #key(column: number, row: number): number {
    return column * CELLS_ACROSS + row;
  }
}

/** Whether a part of more than a line ends where it starts, so that it closes. */
function closes(anchors: readonly Anchor[], tolerance: number): boolean {
  return (
    anchors.length > 2 &&
    near((anchors.at(-1) as Anchor).at, (anchors[0] as Anchor).at, tolerance)
  );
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
    .map((part) => part.anchors);
  const result: Draft[] = parts.filter(
    (part) => part.closed || part.anchors.length < 2,
  );
  const ends = new Ends(tolerance);
  open.forEach((part, number) => {
    ends.add(number, part);
  });
  // The parts that a chain took already.
  const taken = new Set<number>();
  const free = (part: number) => !taken.has(part);
  let joins = 0;
  for (const [number, begun] of open.entries()) {
    if (taken.has(number)) {
      continue;
    }
    taken.add(number);
    // The chain in two lists, each of which grows at its end: what comes before the part
    // that it began with, the other way round, and the rest from that part on.
    const front: Anchor[] = [];
    const back = [...begun];
    for (;;) {
      const last = (back.at(-1) as Anchor).at;
      const start = front.at(-1) ?? (back[0] as Anchor);
      const first = start.at;
      // A chain that has come round is closed, though another part begins there too, as the
      // stem of a leaf does: taking it in would leave the leaf open.
      if (front.length + back.length > 2 && near(last, first, tolerance)) {
        break;
      }
      // The first of the parts left that meets an end of the chain.
      const [behind, ahead] = [ends.first(last, free), ends.first(first, free)];
      const next =
        behind < 0 || (ahead >= 0 && ahead < behind) ? ahead : behind;
      if (next < 0) {
        break;
      }
      taken.add(next);
      joins += 1;
      const part = open[next] as readonly Anchor[];
      // The part follows the chain, either way round, or else comes before it.
      if (next === behind) {
        const after = near(last, (part[0] as Anchor).at, tolerance)
          ? part
          : reversed(part);
        back.push(merged(back.pop() as Anchor, after[0] as Anchor));
        for (const anchor of after.slice(1)) {
          back.push(anchor);
        }
      } else {
        const before = near(first, (part.at(-1) as Anchor).at, tolerance)
          ? part
          : reversed(part);
        const joint = merged(before.at(-1) as Anchor, start);
        if (front.length > 0) {
          front[front.length - 1] = joint;
        } else {
          back[0] = joint;
        }
        for (let at = before.length - 2; at >= 0; at -= 1) {
          front.push(before[at] as Anchor);
        }
      }
    }
    let chain = front.reverse().concat(back);
    // A chain whose end meets its start goes round, from its start as it was.
    const closed = closes(chain, tolerance);
    if (closed) {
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
    result.push({ anchors: chain, closed });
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
 * The style of a path whose points take its transform in (worldParts): its stroke as wide
 * as the transform drew it, which an imported path that is scaled or sheared lost, so
 * that a printed line came out a third as wide. Nothing to change where it stays.
 */
export function worldStyle({ style, transform }: DrawObject): {
  readonly style?: DrawObject["style"];
} {
  const [a, b, c, d] = transform;
  const scale = Math.sqrt(Math.abs(a * d - b * c));
  return Math.abs(scale - 1) < 1e-6
    ? {}
    : {
        style: {
          ...style,
          strokeWidth: Math.round(style.strokeWidth * scale * 1e4) / 1e4,
        },
      };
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
  const ends = new Ends(JOIN_TOLERANCE);
  let number = 0;
  // The first two ends that meet answer: each part against those before it.
  return pathsOf(document, ids).some((path) => {
    const parts = openPartsOf(path.d);
    return (
      parts.length > 0 &&
      placedParts(path.transform, parts).some(({ anchors }) => {
        const meets =
          closes(anchors, JOIN_TOLERANCE) ||
          ends.first((anchors[0] as Anchor).at) >= 0 ||
          ends.first((anchors.at(-1) as Anchor).at) >= 0;
        ends.add(number, anchors);
        number += 1;
        return meets;
      })
    );
  });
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
  const steps = running(document);
  // The others lie above the lowest, or in other layers, so its place stays free.
  for (const path of paths) {
    steps.run({ type: "remove-object", id: path.id });
  }
  const id = steps.newId("path");
  steps.run({
    type: "add-object",
    layer: layer.id,
    index,
    object: {
      id,
      kind: "path",
      name: lowest.name,
      transform: [1, 0, 0, 1, 0, 0],
      style: lowest.style,
      ...worldStyle(lowest),
      process: lowest.process,
      ...(lowest.group ? { group: lowest.group } : {}),
      // Lines that only help to draw stay helpers, which no laser follows, and those of
      // a variant stay in it.
      ...(paths.every((path) => path.helper) ? { helper: true } : {}),
      ...(lowest.variant &&
      paths.every((path) => path.variant === lowest.variant)
        ? { variant: lowest.variant }
        : {}),
      d: toPathData(parts),
    },
  });
  return {
    edit: {
      label: `Join ${paths.length} path(s)`,
      operations: steps.operations,
    },
    id,
  };
}

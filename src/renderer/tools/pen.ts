/**
 * The pen tool, as in the programs of drawing: a click sets a corner, a drag sets a
 * smooth point and pulls its handles, a click on the first point closes the path, and
 * Enter or Escape ends an open one. The path goes to the top layer that isn't locked
 * as one step of the history. As plain functions, so that the tests run them without a
 * canvas.
 */
import {
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  newId,
  topOpenLayer,
} from "../../shared/document/model.ts";
import type { Edit } from "./shapes.ts";

export type Point = readonly [number, number];

/** A point of the path, with the handles of a smooth one; in mm on the artboard. */
export interface Anchor {
  readonly at: Point;
  /** The handle towards the segment before the point. */
  readonly in?: Point;
  /** The handle towards the segment after it. */
  readonly out?: Point;
}

/** A path being drawn. */
export interface Draft {
  readonly anchors: readonly Anchor[];
  readonly closed: boolean;
}

/** A drag shorter than this, in mm, sets a corner rather than a smooth point. */
export const MIN_HANDLE = 0.2;

/** The draft with a new point, a corner. */
export function addAnchor(draft: Draft | null, at: Point): Draft {
  return { anchors: [...(draft?.anchors ?? []), { at }], closed: false };
}

/**
 * The draft whose last point pulls its handles towards the pointer, mirrored on the
 * other side, which makes it smooth; a drag too short leaves it a corner.
 */
export function pullHandles(draft: Draft, to: Point): Draft {
  const last = draft.anchors.at(-1) as Anchor;
  const [x, y] = last.at;
  if (Math.hypot(to[0] - x, to[1] - y) < MIN_HANDLE) {
    return {
      ...draft,
      anchors: [...draft.anchors.slice(0, -1), { at: last.at }],
    };
  }
  const smooth: Anchor = {
    at: last.at,
    out: to,
    in: [2 * x - to[0], 2 * y - to[1]],
  };
  return { ...draft, anchors: [...draft.anchors.slice(0, -1), smooth] };
}

/** The draft without its last point; null once none is left. */
export function removeLast(draft: Draft): Draft | null {
  const anchors = draft.anchors.slice(0, -1);
  return anchors.length > 0 ? { anchors, closed: false } : null;
}

/** Whether a point is on the first point of the draft, so that a click there closes it. */
export function closesAt(draft: Draft, at: Point, tolerance: number): boolean {
  const first = draft.anchors[0] as Anchor;
  return (
    draft.anchors.length >= 2 &&
    Math.hypot(at[0] - first.at[0], at[1] - first.at[1]) <= tolerance
  );
}

/**
 * A point that Shift keeps on a line of 0, 45 or 90 degrees from the point before it,
 * at its distance along that line.
 */
export function constrained(from: Point, to: Point): Point {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  const length = Math.hypot(dx, dy);
  const round = (value: number) => Math.round(value * 1000) / 1000 + 0;
  return [
    round(from[0] + Math.cos(angle) * length),
    round(from[1] + Math.sin(angle) * length),
  ];
}

/** A number of mm as path data writes it: at most three decimals. */
function number(value: number): string {
  return String(Math.round(value * 1000) / 1000 + 0);
}

function pair(point: Point, origin: Point): string {
  return `${number(point[0] - origin[0])} ${number(point[1] - origin[1])}`;
}

/** The segment from one point to the next: a line, or a cubic curve where either has a handle. */
function segment(from: Anchor, to: Anchor, origin: Point): string {
  if (!(from.out || to.in)) {
    return `L ${pair(to.at, origin)}`;
  }
  return `C ${pair(from.out ?? from.at, origin)} ${pair(to.in ?? to.at, origin)} ${pair(to.at, origin)}`;
}

/** The path data of the draft as SVG writes it, in mm, from an origin. */
export function pathData(draft: Draft, origin: Point = [0, 0]): string {
  const [first, ...rest] = draft.anchors as [Anchor, ...Anchor[]];
  const parts = [`M ${pair(first.at, origin)}`];
  let previous = first;
  for (const anchor of rest) {
    parts.push(segment(previous, anchor, origin));
    previous = anchor;
  }
  if (draft.closed) {
    if (previous.out || first.in) {
      parts.push(segment(previous, first, origin));
    }
    parts.push("Z");
  }
  return parts.join(" ");
}

/** The corner of the box of all points and handles, the origin of the path. */
function originOf(draft: Draft): Point {
  const points = draft.anchors.flatMap((anchor) =>
    [anchor.at, anchor.in, anchor.out].filter(
      (point): point is Point => point !== undefined,
    ),
  );
  return [
    Math.min(...points.map(([x]) => x)),
    Math.min(...points.map(([, y]) => y)),
  ];
}

/**
 * The step that adds the drawn path to the top layer that isn't locked, its origin at
 * the corner of its points, with the hairline of the default style; null for a path of
 * fewer than two points, or when every layer is locked.
 */
export function pathEdit(document: Document, draft: Draft): Edit | null {
  const layer = topOpenLayer(document);
  if (!layer || draft.anchors.length < 2) {
    return null;
  }
  const origin = originOf(draft);
  const id = newId(document, "path");
  const object: DrawObject = {
    id,
    name: id,
    kind: "path",
    transform: [1, 0, 0, 1, origin[0], origin[1]],
    style: DEFAULT_STYLE,
    process: null,
    d: pathData(draft, origin),
  };
  return {
    label: "Draw a path",
    operations: [
      {
        type: "add-object",
        object,
        layer: layer.id,
        index: layer.objects.length,
      },
    ],
  };
}

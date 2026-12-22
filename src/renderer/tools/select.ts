/**
 * The select tool: a click picks the top object under the pointer, a drag moves the
 * selection, the arrow keys nudge it and Delete removes it, each as one step of the
 * history. As plain functions, so that the tests run them without a canvas.
 */

import { stillThere } from "../../shared/document/copies.ts";
import { polylines } from "../../shared/document/dxf.ts";
import type {
  Document,
  DrawObject,
  Id,
  Matrix,
} from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import { emptiedGroups } from "../../shared/document/refs.ts";
import { materialTestOf } from "../../shared/document/test-grid.ts";
import type { Box, Edit } from "./shapes.ts";

export { stillThere };

/** Left, top, right and bottom, in mm. */
type Bounds = readonly [number, number, number, number];

/** The bounds of SVG path data in mm, left, top, right and bottom, as CanvasKit measures them. */
export type PathBounds = (d: string) => Bounds | null;

/** The bounds of an object in its own coordinates; null for one that the canvas doesn't draw yet. */
function localBounds(
  object: DrawObject,
  pathBounds: PathBounds,
): readonly [number, number, number, number] | null {
  switch (object.kind) {
    case "rect":
    case "image":
      return [0, 0, object.width, object.height];
    case "ellipse":
      return [-object.radiusX, -object.radiusY, object.radiusX, object.radiusY];
    case "path":
      return pathBounds(object.d);
    case "text":
      return object.d ? pathBounds(object.d) : null;
  }
}

function transformed(matrix: Matrix, x: number, y: number): [number, number] {
  return [
    matrix[0] * x + matrix[2] * y + matrix[4],
    matrix[1] * x + matrix[3] * y + matrix[5],
  ];
}

/**
 * The boxes of the objects, by the way they are measured and by the object, which
 * never changes: the frame of a large selection, its handles under the pointer and the
 * selection drawn ask for the boxes of thousands of objects in each frame.
 */
const boxes = new WeakMap<PathBounds, WeakMap<DrawObject, Box | null>>();

/** The box around an object on the artboard, in mm; null for one that the canvas doesn't draw. */
export function boundsOf(
  object: DrawObject,
  pathBounds: PathBounds,
): Box | null {
  let kept = boxes.get(pathBounds);
  if (!kept) {
    kept = new WeakMap();
    boxes.set(pathBounds, kept);
  }
  let box = kept.get(object);
  if (box === undefined) {
    box = measuredBounds(object, pathBounds);
    kept.set(object, box);
  }
  return box;
}

/** The box of an object as boundsOf gives it, where it is measured already; undefined where it isn't. */
export function boundsKnown(
  object: DrawObject,
  pathBounds: PathBounds,
): Box | null | undefined {
  return boxes.get(pathBounds)?.get(object);
}

/** How far beyond a box that isn't measured a click still looks at its object, in mm: more than the rounding of its numbers. */
const UNMEASURED = 0.01;

/**
 * Whether a point surely lies beyond the reach of an object, by a box of it that is
 * known though the canvas hasn't measured it yet, as of a project that is still opening:
 * the first click measured every path of it, half a second for 10,000 of them. Only for
 * an object that isn't turned, whose measured box is the same.
 */
function surelyBeyond(
  object: DrawObject,
  [x, y]: readonly [number, number],
  tolerance: number,
  known: (object: DrawObject) => Readonly<Box> | null | undefined,
): boolean {
  const [, b, c] = object.transform;
  const box = b === 0 && c === 0 ? known(object) : null;
  if (!box) {
    return false;
  }
  const wide =
    tolerance +
    UNMEASURED +
    (object.style.stroke
      ? (object.style.strokeWidth / 2) * scaleOf(object.transform)
      : 0);
  return (
    x < box.x - wide ||
    y < box.y - wide ||
    x > box.x + box.width + wide ||
    y > box.y + box.height + wide
  );
}

function measuredBounds(
  object: DrawObject,
  pathBounds: PathBounds,
): Box | null {
  const local = localBounds(object, pathBounds);
  if (!local) {
    return null;
  }
  const [left, top, right, bottom] = local;
  const corners = [
    transformed(object.transform, left, top),
    transformed(object.transform, right, top),
    transformed(object.transform, left, bottom),
    transformed(object.transform, right, bottom),
  ];
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** The point of the screen in the object's own coordinates, or null where its transform has no inverse. */
function toLocal(
  matrix: Matrix,
  x: number,
  y: number,
): [number, number] | null {
  const [a, b, c, d, e, f] = matrix;
  const determinant = a * d - b * c;
  if (determinant === 0) {
    return null;
  }
  const dx = x - e;
  const dy = y - f;
  return [(d * dx - c * dy) / determinant, (a * dy - b * dx) / determinant];
}

/** How much larger a transform makes lengths, on average both ways. */
const scaleOf = ([a, b, c, d]: Matrix) => Math.sqrt(Math.abs(a * d - b * c));

/** Whether an object shows an area: its fill or its gradient. */
const filled = ({ style }: DrawObject) =>
  style.fill !== null || Boolean(style.gradient);

/** The distance of a point to the line of an ellipse round the origin, near enough close to it. */
function toEllipse(x: number, y: number, rx: number, ry: number): number {
  const [across, down] = [Math.abs(x / rx), Math.abs(y / ry)];
  const radius = Math.hypot(across, down);
  // Straight across and straight down to the line where it lies so, and along the way
  // that the distance grows the fastest, as beyond the tip of a flat ellipse.
  return Math.min(
    across < 1
      ? Math.abs(ry * Math.sqrt(1 - across * across) - Math.abs(y))
      : Infinity,
    down < 1
      ? Math.abs(rx * Math.sqrt(1 - down * down) - Math.abs(x))
      : Infinity,
    radius > 0
      ? (Math.abs(radius - 1) * radius) / Math.hypot(across / rx, down / ry)
      : Infinity,
  );
}

/**
 * How a point on the artboard lies to the line of a path: how far it is from it, and
 * whether the path fills it, by the winding number as the canvas does.
 */
function toLines(
  object: DrawObject,
  [px, py]: readonly [number, number],
): { distance: number; inside: boolean } {
  const [a, b, c, d, e, f] = object.transform;
  let nearest = Infinity;
  let winding = 0;
  for (const { points, closed } of polylines(object) ?? []) {
    // From each point to the next, and from the last to the first, whose side counts for
    // the area alone where the line is open.
    const [lx, ly] = points.at(-1) as readonly [number, number];
    let x0 = a * lx + c * ly + e - px;
    let y0 = b * lx + d * ly + f - py;
    for (let at = 0; at < points.length; at += 1) {
      const [x, y] = points[at] as readonly [number, number];
      const x1 = a * x + c * y + e - px;
      const y1 = b * x + d * y + f - py;
      const [dx, dy] = [x1 - x0, y1 - y0];
      if (y0 > 0 !== y1 > 0 && x0 - (y0 * dx) / dy > 0) {
        winding += y1 > y0 ? 1 : -1;
      }
      if (at > 0 || closed) {
        const length = dx * dx + dy * dy;
        const t =
          length > 0
            ? Math.max(0, Math.min(1, -(x0 * dx + y0 * dy) / length))
            : 0;
        const away = (x0 + t * dx) ** 2 + (y0 + t * dy) ** 2;
        nearest = Math.min(nearest, away);
      }
      x0 = x1;
      y0 = y1;
    }
  }
  return { distance: Math.sqrt(nearest), inside: winding !== 0 };
}

/**
 * What a click at a point takes of an object: what it shows there, its line within the
 * tolerance or its area where it is filled; or, of a path that shows nothing there, the
 * area that its line encloses, or the box round it. Null where it lies elsewhere.
 */
export type Hit = "shown" | "enclosed" | "box" | null;

/** What a click at a point, in mm, takes of an object, within a tolerance in mm of its line. */
export function hitOf(
  object: DrawObject,
  point: readonly [number, number],
  tolerance: number,
  pathBounds: PathBounds,
): Hit {
  const scale = scaleOf(object.transform);
  const wide =
    tolerance +
    (object.style.stroke ? (object.style.strokeWidth / 2) * scale : 0);
  // Its box first, kept for the object, as most of thousands lie elsewhere.
  const box = boundsOf(object, pathBounds);
  if (
    box === null ||
    point[0] < box.x - wide ||
    point[1] < box.y - wide ||
    point[0] > box.x + box.width + wide ||
    point[1] > box.y + box.height + wide
  ) {
    return null;
  }
  const local = toLocal(object.transform, point[0], point[1]);
  if (!local) {
    return null;
  }
  const [x, y] = local;
  // How far a click reaches in the object's own mm: a line is as wide as it draws.
  const reach = wide / scale;
  switch (object.kind) {
    case "rect": {
      const inside =
        x >= 0 && y >= 0 && x <= object.width && y <= object.height;
      // The distance to the outline: to the nearest edge inside, to the box outside.
      const outline = inside
        ? Math.min(x, y, object.width - x, object.height - y)
        : Math.hypot(
            Math.max(-x, 0, x - object.width),
            Math.max(-y, 0, y - object.height),
          );
      return (filled(object) && inside) || outline <= reach ? "shown" : null;
    }
    case "ellipse": {
      const { radiusX, radiusY } = object;
      const inside = Math.hypot(x / radiusX, y / radiusY) <= 1;
      return (filled(object) && inside) ||
        toEllipse(x, y, radiusX, radiusY) <= reach
        ? "shown"
        : null;
    }
    case "path": {
      const { distance, inside } = toLines(object, point);
      return (filled(object) && inside) || distance <= wide
        ? "shown"
        : inside
          ? "enclosed"
          : "box";
    }
    case "text": {
      // Between its letters, a text is taken all the same.
      const [left, top, right, bottom] = pathBounds(
        object.d as string,
      ) as Bounds;
      return x >= left - reach &&
        y >= top - reach &&
        x <= right + reach &&
        y <= bottom + reach
        ? "shown"
        : null;
    }
    case "image":
      return x >= 0 && y >= 0 && x <= object.width && y <= object.height
        ? "shown"
        : null;
  }
}

/** Whether a click at a point, in mm, takes the object where nothing else lies there. */
export function hits(
  object: DrawObject,
  point: readonly [number, number],
  tolerance: number,
  pathBounds: PathBounds,
): boolean {
  return hitOf(object, point, tolerance, pathBounds) !== null;
}

/**
 * Whether an object is a cell of a material test, a square or a circle of a grid's
 * group, which a click picks inside its outline too, as the user picks the best one.
 */
function solidCell(document: Document, object: DrawObject): boolean {
  return (
    (object.kind === "rect" || object.kind === "ellipse") &&
    materialTestOf(document, object.group)?.kind === "grid"
  );
}

/**
 * The top object under the point, in mm, on a layer that is visible and not locked:
 * the first that shows something there, its line or its area; else the top path whose
 * line encloses the point, else the one whose box holds it, so that what lies in a
 * contour is picked by a click on it, and the contour by one beside. Null where there
 * is none. A cell of a material test is hit inside as though filled. `known` gives the
 * box of an object that the canvas needn't measure to tell that the point lies elsewhere.
 */
export function objectAt(
  document: Document,
  point: readonly [number, number],
  tolerance: number,
  pathBounds: PathBounds,
  known: (object: DrawObject) => Readonly<Box> | null | undefined = () =>
    undefined,
): Id | null {
  let enclosed: Id | null = null;
  let boxed: Id | null = null;
  for (const layer of [...document.layers].reverse()) {
    if (!layer.visible || layer.locked) {
      continue;
    }
    for (const id of [...layer.objects].reverse()) {
      const object = document.objects[id];
      if (
        !object ||
        object.locked ||
        surelyBeyond(object, point, tolerance, known)
      ) {
        continue;
      }
      const shown =
        object.style.fill === null && solidCell(document, object)
          ? { ...object, style: { ...object.style, fill: "#000000" } }
          : object;
      const hit = hitOf(shown, point, tolerance, pathBounds);
      if (hit === "shown") {
        return id;
      }
      if (hit === "enclosed") {
        enclosed ??= id;
      } else if (hit === "box") {
        boxed ??= id;
      }
    }
  }
  return enclosed ?? boxed;
}

/** The selection after a click on an object, or on nothing; Shift adds or takes away. */
export function select(
  selection: readonly Id[],
  hit: Id | null,
  extend: boolean,
): Id[] {
  if (!extend) {
    return hit === null ? [] : selection.includes(hit) ? [...selection] : [hit];
  }
  if (hit === null) {
    return [...selection];
  }
  return selection.includes(hit)
    ? selection.filter((id) => id !== hit)
    : [...selection, hit];
}

function named(document: Document, ids: readonly Id[]): string {
  return ids.length === 1
    ? (document.objects[ids[0] as Id] as DrawObject).name
    : `${ids.length} objects`;
}

/** Lengths as they are, to the ten-thousandth of a mm that the document keeps. */
function exactly(value: number): number {
  return Math.round(value * 10_000) / 10_000 + 0;
}

/** Lengths snap to a tenth of a mm, as those of the shape tools. */
function snap(value: number): number {
  return Math.round(value * 10) / 10 + 0;
}

/**
 * The step that moves the objects by dx, dy mm: to where the first of them lies on a
 * tenth of a mm, or, exact, as far as asked, as an arrow key, a place typed, or where
 * they line up with others. All go the same way, so that they stay as they lie to each
 * other: a hole in the middle of its part stays there. Null when it moves nothing.
 */
export function moveEdit(
  document: Document,
  ids: readonly Id[],
  dx: number,
  dy: number,
  exact = false,
): Edit | null {
  const round = exact ? exactly : snap;
  const [x, y] = [round(dx), round(dy)];
  // A locked object stays where it is.
  ids = ids.filter((id) => !document.objects[id]?.locked);
  const first = document.objects[ids[0] as Id];
  if (!first || (x === 0 && y === 0)) {
    return null;
  }
  const way = (by: number, from: number) =>
    exact || by === 0 ? by : snap(from + by) - from;
  const [across, down] = [
    way(x, first.transform[4]),
    way(y, first.transform[5]),
  ];
  return {
    label: `Move ${named(document, ids)}`,
    operations: ids.map((id) => {
      const [a, b, c, d, e, f] = (document.objects[id] as DrawObject).transform;
      return {
        type: "update-object",
        id,
        patch: {
          transform: [a, b, c, d, exactly(e + across), exactly(f + down)],
        },
      };
    }),
  };
}

/**
 * The step that removes the objects, and each group that holds nothing then, as
 * remove_objects of the chat does: a group left empty would keep its name, and the
 * next import of that name would come as "… 2". Null without any.
 */
export function removeEdit(
  document: Document,
  ids: readonly Id[],
): Edit | null {
  return ids.length === 0
    ? null
    : {
        label: `Delete ${named(document, ids)}`,
        operations: [
          ...ids.map((id): Operation => ({ type: "remove-object", id })),
          ...emptiedGroups(document, ids).map(
            (id): Operation => ({ type: "remove-group", id }),
          ),
        ],
      };
}

/** How long a pause may be between nudges that undo takes back as one step, in ms. */
export const NUDGE_PAUSE = 1000;

/** The nudges in a row: the key that joins them, when the last came, and of which selection. */
export interface NudgeRun {
  readonly key: string;
  readonly at: number;
  readonly ids: string;
}

/**
 * The run of nudges that a nudge at a time belongs to: the one before, where it moved
 * the same selection a moment ago at most, otherwise a new one.
 */
export function nudgeRun(
  last: NudgeRun | null,
  ids: readonly string[],
  now: number,
): NudgeRun {
  const selected = ids.join();
  return last && last.ids === selected && now - last.at <= NUDGE_PAUSE
    ? { ...last, at: now }
    : { key: `nudge-${now}`, at: now, ids: selected };
}

/**
 * How far an arrow key nudges, in mm: by the step of the settings, 1 unless the user
 * changed it, or the big one with Shift, 10; null for another key.
 */
export function nudgeOf(
  key: string,
  shift: boolean,
  small = 1,
  big = 10,
): readonly [number, number] | null {
  const step = shift ? big : small;
  const directions: Record<string, readonly [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  return directions[key] ?? null;
}

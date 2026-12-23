/**
 * Scaling, turning and flipping the selection: the handles around its box, which a
 * drag scales by, the handle above it, which turns it about its middle, and the
 * flips of the context menu. Each is one step of the history, which the shared
 * transform puts into the shapes themselves; CanvasKit moves the points of paths.
 */
import type { Document, DrawObject, Id } from "../../shared/document/model.ts";
import {
  scaleAbout,
  type TransformPath,
  transformEdit,
  turnAbout,
} from "../../shared/document/transform.ts";
import type { Box, Edit } from "./shapes.ts";

export {
  multiply,
  type TransformPath,
  transformEdit,
} from "../../shared/document/transform.ts";

/** A handle of the box of the selection, by the point of the compass, or the one that turns it. */
export type Handle =
  "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "rotate";

export const HANDLES: readonly Handle[] = [
  "nw",
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
  "rotate",
];

/**
 * Where each handle of the box sits, in mm; the turning one the gap above the middle
 * of its top edge.
 */
export function handlePoints(
  box: Box,
  gap: number,
): Record<Handle, readonly [number, number]> {
  const { x, y, width, height } = box;
  const middle = x + width / 2;
  const centre = y + height / 2;
  return {
    nw: [x, y],
    n: [middle, y],
    ne: [x + width, y],
    e: [x + width, centre],
    se: [x + width, y + height],
    s: [middle, y + height],
    sw: [x, y + height],
    w: [x, centre],
    rotate: [middle, y - gap],
  };
}

/** How long a side is, in pixels of the screen, that has a handle in its middle too. */
export const SIDE_WITH_HANDLE = 36;

/**
 * The handles that a box of a size has. A side has one in its middle where it is long
 * enough for it, and where the box is at least half as deep: on a line of small text, a
 * handle in the middle would only cover the words. `shortest` is the least length of such
 * a side, in the unit of the sizes.
 */
export function handlesOf(
  width: number,
  height: number,
  shortest: number,
): readonly Handle[] {
  const across = width >= shortest && height >= shortest / 2;
  const down = height >= shortest && width >= shortest / 2;
  return HANDLES.filter((handle) =>
    handle === "n" || handle === "s"
      ? across
      : handle === "e" || handle === "w"
        ? down
        : true,
  );
}

/** The handle within the tolerance of the point, in mm, or null where there is none. */
export function handleAt(
  box: Box,
  point: readonly [number, number],
  tolerance: number,
  gap: number,
  shortest = 0,
): Handle | null {
  const points = handlePoints(box, gap);
  for (const handle of handlesOf(box.width, box.height, shortest)) {
    const [x, y] = points[handle];
    if (
      Math.abs(point[0] - x) <= tolerance &&
      Math.abs(point[1] - y) <= tolerance
    ) {
      return handle;
    }
  }
  return null;
}

/** The cursor of CSS over a handle. */
export function cursorOf(handle: Handle): string {
  switch (handle) {
    case "nw":
    case "se":
      return "nwse-resize";
    case "ne":
    case "sw":
      return "nesw-resize";
    case "n":
    case "s":
      return "ns-resize";
    case "e":
    case "w":
      return "ew-resize";
    case "rotate":
      return "grab";
  }
}

function named(document: Document, ids: readonly Id[]): string {
  return ids.length === 1
    ? (document.objects[ids[0] as Id] as DrawObject).name
    : `${ids.length} objects`;
}

export interface ScaleOptions {
  /** Shift: the same factor both ways, at a corner. */
  readonly uniform: boolean;
  /** Alt: about the middle of the box instead of the opposite handle. */
  readonly centred: boolean;
}

/**
 * The factors and the fixed point of a drag of a handle to a point, in mm; null
 * where the box has no size that way, or the drag would flatten it.
 */
export function scaling(
  box: Box,
  handle: Exclude<Handle, "rotate">,
  to: readonly [number, number],
  options: ScaleOptions,
): { sx: number; sy: number; anchor: [number, number] } | null {
  const points = handlePoints(box, 0);
  const [hx, hy] = points[handle];
  const centre: [number, number] = [
    box.x + box.width / 2,
    box.y + box.height / 2,
  ];
  const opposite: Record<typeof handle, Exclude<Handle, "rotate">> = {
    nw: "se",
    n: "s",
    ne: "sw",
    e: "w",
    se: "nw",
    s: "n",
    sw: "ne",
    w: "e",
  };
  const anchor: [number, number] = options.centred
    ? centre
    : [...points[opposite[handle]]];
  const horizontal = handle !== "n" && handle !== "s";
  const vertical = handle !== "e" && handle !== "w";
  let sx =
    horizontal && hx !== anchor[0] ? (to[0] - anchor[0]) / (hx - anchor[0]) : 1;
  let sy =
    vertical && hy !== anchor[1] ? (to[1] - anchor[1]) / (hy - anchor[1]) : 1;
  if (options.uniform && horizontal && vertical) {
    const larger = Math.max(Math.abs(sx), Math.abs(sy));
    sx = Math.sign(sx || 1) * larger;
    sy = Math.sign(sy || 1) * larger;
  }
  if (sx === 0 || sy === 0) {
    return null;
  }
  return { sx, sy, anchor };
}

/** The step of a drag of a handle of the box of the selection; null where nothing changes. */
export function scaleEdit(
  document: Document,
  ids: readonly Id[],
  box: Box,
  handle: Exclude<Handle, "rotate">,
  to: readonly [number, number],
  options: ScaleOptions,
  transformPath: TransformPath,
): Edit | null {
  const scaled = scaling(box, handle, to, options);
  if (!scaled || (scaled.sx === 1 && scaled.sy === 1)) {
    return null;
  }
  return transformEdit(
    document,
    ids,
    scaleAbout(scaled.sx, scaled.sy, scaled.anchor),
    `Scale ${named(document, ids)}`,
    transformPath,
  );
}

/** The step that sets the size of the box of the selection, its top left corner kept. */
export function resizeEdit(
  document: Document,
  ids: readonly Id[],
  box: Box,
  width: number,
  height: number,
  transformPath: TransformPath,
): Edit | null {
  const sx = box.width > 0 ? width / box.width : 1;
  const sy = box.height > 0 ? height / box.height : 1;
  if (sx === 1 && sy === 1) {
    return null;
  }
  return transformEdit(
    document,
    ids,
    scaleAbout(sx, sy, [box.x, box.y]),
    `Scale ${named(document, ids)}`,
    transformPath,
  );
}

/** The angle of a drag about the middle of the box, in degrees; with Shift by 15 degrees. */
export function dragAngle(
  box: Box,
  from: readonly [number, number],
  to: readonly [number, number],
  snap: boolean,
): number {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const turned =
    ((Math.atan2(to[1] - cy, to[0] - cx) -
      Math.atan2(from[1] - cy, from[0] - cx)) *
      180) /
    Math.PI;
  const angle = snap ? Math.round(turned / 15) * 15 : turned;
  // Within -180 and 180, to a hundredth of a degree.
  const wrapped = ((((angle + 180) % 360) + 360) % 360) - 180;
  return Math.round(wrapped * 100) / 100 + 0;
}

/** The step that turns the objects by degrees, clockwise on the screen, about the middle of the box. */
export function rotateEdit(
  document: Document,
  ids: readonly Id[],
  box: Box,
  degrees: number,
  transformPath: TransformPath,
): Edit | null {
  if (degrees === 0 || ids.length === 0) {
    return null;
  }
  return transformEdit(
    document,
    ids,
    turnAbout(degrees, [box.x + box.width / 2, box.y + box.height / 2]),
    `Rotate ${named(document, ids)} by ${degrees}°`,
    transformPath,
  );
}

/** The step that flips the objects about the middle of the box, side to side or upside down. */
export function flipEdit(
  document: Document,
  ids: readonly Id[],
  box: Box,
  axis: "horizontal" | "vertical",
  transformPath: TransformPath,
): Edit | null {
  const centre: [number, number] = [
    box.x + box.width / 2,
    box.y + box.height / 2,
  ];
  return transformEdit(
    document,
    ids,
    axis === "horizontal"
      ? scaleAbout(-1, 1, centre)
      : scaleAbout(1, -1, centre),
    `Flip ${named(document, ids)}`,
    transformPath,
  );
}

/** The turn of an object on the artboard, in degrees, to a hundredth. */
export function angleOf(object: DrawObject): number {
  const [a, b] = object.transform;
  return Math.round((Math.atan2(b, a) * 180 * 100) / Math.PI) / 100 + 0;
}

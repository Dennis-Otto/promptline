/**
 * Why shapes combined or a contour at a distance would change nothing, in words that
 * tell the agent what to do instead: the shapes don't overlap, a line has no area to
 * combine, a picture or a text has no outline, or a contour inside leaves nothing of
 * thin shapes. The window computes the geometry and only says that nothing is left;
 * the reason comes from the document, without a page.
 */
import { polylines } from "./dxf.ts";
import { type Document, type DrawObject, stacked } from "./model.ts";
import type { Point } from "./path-data.ts";

/** A box on the artboard, in mm. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The box of an object on the artboard, from its outline; null for one whose data doesn't read. */
function boxOn(object: DrawObject): Box | null {
  const lines = polylines(object);
  if (!lines) {
    return null;
  }
  const [a, b, c, d, e, f] = object.transform;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const line of lines) {
    for (const [x, y] of line.points) {
      const [px, py] = [a * x + c * y + e, b * x + d * y + f];
      left = Math.min(left, px);
      top = Math.min(top, py);
      right = Math.max(right, px);
      bottom = Math.max(bottom, py);
    }
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Whether an object has an outline that CanvasKit takes: a picture and a text not yet drawn have none. */
function outlined(object: DrawObject): boolean {
  return (
    object.kind === "rect" ||
    object.kind === "ellipse" ||
    object.kind === "path" ||
    (object.kind === "text" && Boolean(object.d))
  );
}

/** Whether a path's lines enclose nothing even when closed, as straight lines don't. */
function arealess(object: DrawObject): boolean {
  if (object.kind !== "path" && object.kind !== "text") {
    return false;
  }
  return (polylines(object) ?? []).every((line) => {
    let twice = 0;
    line.points.forEach(([x0, y0], at) => {
      const [x1, y1] = line.points[(at + 1) % line.points.length] as Point;
      twice += x0 * y1 - x1 * y0;
    });
    return Math.abs(twice) < 1e-9;
  });
}

/** Names in quotes, at most three, then how many more. */
function named(objects: readonly DrawObject[]): string {
  const shown = objects.slice(0, 3).map((object) => `"${object.name}"`);
  const more = objects.length - shown.length;
  return more > 0
    ? `${shown.join(", ")} and ${more} more`
    : shown.length > 1
      ? `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`
      : (shown[0] as string);
}

const round = (value: number) => Math.round(value * 10) / 10;

/** What a shape is, for one without an outline. */
function without(object: DrawObject): string {
  return object.kind === "image"
    ? `"${object.name}" is a picture`
    : `"${object.name}" is a text not drawn yet`;
}

/** Why combining the shapes by an operation leaves nothing. */
function combineWhy(
  objects: readonly DrawObject[],
  op: "union" | "subtract" | "intersect" | "exclude",
): string {
  const shapes = objects.filter(outlined);
  const lines = shapes.filter(arealess);
  if (shapes.length < 2) {
    const others = objects.filter((object) => !outlined(object));
    return `${others.map(without).join("; ")}: only rectangles, ellipses, paths and texts with their outline combine, so ${shapes.length === 1 ? "one shape is" : "no shapes are"} left to combine. Trace or vectorize a picture first.`;
  }
  if (lines.length > 0) {
    return `${named(lines)} ${lines.length === 1 ? "is an open line" : "are open lines"} without an area, which combine with nothing: close ${lines.length === 1 ? "it" : "them"} with join_paths, or give the stroke an area with outline_stroke first.`;
  }
  if (op === "intersect") {
    // Each has its lines, as it has an area.
    const boxes = shapes.map((shape) => boxOn(shape) as Box);
    const apart = boxes.some((one, at) =>
      boxes.some(
        (two, other) =>
          other > at &&
          (one.x > two.x + two.width ||
            two.x > one.x + one.width ||
            one.y > two.y + two.height ||
            two.y > one.y + one.height),
      ),
    );
    return apart
      ? `${named(shapes)} don't overlap, so nothing lies inside all of them. Move them over each other first, or use union.`
      : `${named(shapes)} have no area that all of them cover, so nothing is left of their intersection.`;
  }
  if (op === "subtract") {
    return `the shapes above cover all of "${(shapes[0] as DrawObject).name}", the bottom one, so nothing is left of it. The bottom one is the one that keeps what is left; arrange the shapes so that it lies below the others.`;
  }
  return `${named(shapes)} cover each other exactly, so nothing is left where only some of them are.`;
}

/** Why a contour at a distance around the shapes leaves nothing. */
function contourWhy(objects: readonly DrawObject[], distance: number): string {
  if (distance === 0) {
    return "a contour 0 mm away lies on the shape itself: give a distance, positive outside or negative inside.";
  }
  const pictures = objects.filter((object) => object.kind === "image");
  const shapes = objects.filter(outlined);
  if (shapes.length === 0) {
    return pictures.length > 0
      ? `${named(pictures)} ${pictures.length === 1 ? "shows" : "show"} nothing dark to follow, only white or transparent pixels.`
      : `${objects.map(without).join("; ")}: it has no outline to follow.`;
  }
  const across = 2 * Math.abs(distance);
  const sizes = shapes
    .map((object) => ({ object, box: boxOn(object) }))
    .filter(
      ({ box }) => box !== null && Math.min(box.width, box.height) < across,
    )
    .map(
      ({ object, box }) =>
        `"${object.name}" is ${round((box as Box).width)} × ${round((box as Box).height)} mm`,
    );
  const lines = shapes.filter(arealess);
  return `a contour ${round(Math.abs(distance))} mm inside leaves nothing of ${named(shapes)}: no part of ${shapes.length === 1 ? "it" : "them"} is wider than ${round(across)} mm${sizes.length > 0 ? ` (${sizes.join(", ")})` : ""}${lines.length > 0 ? `, and an open line has no inside at all` : ""}. Take a smaller distance, or a positive one for a contour outside.`;
}

/**
 * Why a combination or a contour would change nothing, as the agent reads it after
 * "Nothing would change:"; the objects are named by their ids, all in the document.
 */
export function whyNothing(
  document: Document,
  request:
    | {
        readonly kind: "combine";
        readonly ids: readonly string[];
        readonly op: "union" | "subtract" | "intersect" | "exclude";
      }
    | {
        readonly kind: "contour";
        readonly ids: readonly string[];
        readonly distance: number;
      },
): string {
  // From the bottom up, as the window combines them.
  const objects = stacked(document, request.ids).map(
    (id) => document.objects[id] as DrawObject,
  );
  const why =
    request.kind === "combine"
      ? combineWhy(objects, request.op)
      : contourWhy(objects, request.distance);
  return `Nothing would change: ${why}`;
}

/**
 * The look of prints gliding onto what a scan of the O1's board found: first the
 * outlines found, drawn over the scan, those that took a print in blue and the others
 * in orange, then each print from where its design lies to where it lands, turning
 * and turning over on the way, a frame at a time. The frames are drawings that the
 * window shows and never keeps: the step that follows them is the drawing's own.
 */
import type { BedShape } from "./bed.ts";
import { type Document, type Id, type Matrix, newId } from "./model.ts";
import { applyAll, type Operation } from "./operations.ts";
import { times } from "./pieces.ts";
import type { Point } from "./region.ts";

/** How many frames a glide takes, after the one of the outlines alone. */
export const GLIDE_FRAMES = 10;

/** The colour of an outline found that took a print, and of one that didn't. */
export const TAKEN_STROKE = "#1c7ed6";
export const LEFT_STROKE = "#f08c00";

/** Objects of a step that glide: where the matrix took them from their design, about a point. */
export interface Glided {
  /** The objects as the step leaves them. */
  readonly ids: readonly Id[];
  /** The matrix that laid them where the step leaves them. */
  readonly placing: Matrix;
  /** The point that glides along a straight line, such as the middle of the design. */
  readonly middle: Point;
}

/** The matrix that undoes another. */
export function inverse([a, b, c, d, e, f]: Matrix): Matrix {
  const det = a * d - b * c;
  return [
    d / det,
    -b / det,
    -c / det,
    a / det,
    (c * f - d * e) / det,
    (b * e - a * f) / det,
  ];
}

/**
 * The share of a matrix that lays a point a share of the way: its turn, its scale
 * across and down, and the move of the point given, each that share of the whole; a
 * matrix that turns over scales across through 0, as a card turns over.
 */
export function partOf(
  [a, b, c, d, e, f]: Matrix,
  share: number,
  [x, y]: Point,
): Matrix {
  const turn = Math.atan2(-c, d);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const down = Math.hypot(c, d);
  const across = a * cos + b * sin;
  const [turned, sx, sy] = [
    turn * share,
    1 + (across - 1) * share,
    1 + (down - 1) * share,
  ];
  const [tc, ts] = [Math.cos(turned), Math.sin(turned)];
  const linear = [tc * sx, ts * sx, -ts * sy, tc * sy] as const;
  const [tx, ty] = [a * x + c * y + e, b * x + d * y + f];
  const [gx, gy] = [x + (tx - x) * share, y + (ty - y) * share];
  return [
    linear[0],
    linear[1],
    linear[2],
    linear[3],
    gx - (linear[0] * x + linear[2] * y),
    gy - (linear[1] * x + linear[3] * y),
  ];
}

/** A closed outline as the data of a path, each of its loops. */
export function loopsData(loops: readonly (readonly Point[])[]): string {
  const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
  return loops
    .filter((loop) => loop.length >= 2)
    .map(
      (loop) =>
        `M${loop.map(([x, y]) => `${tidy(x)} ${tidy(y)}`).join(" L")} Z`,
    )
    .join(" ");
}

/**
 * The drawing with the outlines found drawn over it, on a layer of their own on top,
 * as helpers that nothing exports: blue where `taken` says so, else orange.
 */
export function withOutlines(
  document: Document,
  shapes: readonly BedShape[],
  taken: readonly boolean[],
): Document {
  if (shapes.length === 0) {
    return document;
  }
  const layer = newId(document, "layer");
  const operations: Operation[] = [
    {
      type: "add-layer",
      layer: {
        id: layer,
        name: "Found",
        visible: true,
        locked: true,
        process: "none",
        objects: [],
      },
      index: document.layers.length,
    },
  ];
  const working = applyAll(document, operations).document;
  // One copy of the record of the objects for all of the outlines, of which a scan of
  // many blanks finds hundreds.
  const outlined = { ...working, objects: { ...working.objects } };
  const ids = shapes.map((shape, at): Id => {
    const id = newId(outlined, "found");
    outlined.objects[id] = {
      id,
      kind: "path",
      name: `Found ${at + 1}`,
      transform: [1, 0, 0, 1, 0, 0],
      style: {
        fill: null,
        stroke: taken[at] ? TAKEN_STROKE : LEFT_STROKE,
        strokeWidth: 0.8,
      },
      process: null,
      helper: true,
      d: loopsData(shape),
    };
    return id;
  });
  return {
    ...outlined,
    layers: working.layers.map((each) =>
      each.id === layer ? { ...each, objects: ids } : each,
    ),
  };
}

/**
 * The frames of a glide: the drawing as the step leaves it, the outlines found drawn
 * over it, with each object that glides a share of its way from its design, from none
 * to all of it.
 */
export function glideFrames(
  after: Document,
  glided: readonly Glided[],
  shapes: readonly BedShape[],
  taken: readonly boolean[],
  frames = GLIDE_FRAMES,
): Document[] {
  const outlined = withOutlines(after, shapes, taken);
  return Array.from({ length: frames + 1 }, (_, frame) => {
    const share = frame / frames;
    const objects = { ...outlined.objects };
    for (const { ids, placing, middle } of glided) {
      // Where the design lies: the matrix undone from where the step leaves it.
      const back = inverse(placing);
      const part = partOf(placing, share, middle);
      for (const id of ids) {
        const object = objects[id];
        if (object) {
          objects[id] = {
            ...object,
            transform: times(part, times(back, object.transform)),
          };
        }
      }
    }
    return { ...outlined, objects };
  });
}

/**
 * The outline of what a picture shows, for a sticker: the pixels that aren't clear
 * (or, in a picture without clear pixels, that aren't white) as a mask, the edges
 * between them and the rest chained into closed loops, the steps of the pixels made
 * straight by Douglas and Peucker, and only the outer loops kept, as a sticker is cut
 * around its holes. Plain functions on pixels in RGBA, so that the tests run them
 * without a page.
 */

import { type Document, type Id, type Matrix, newId } from "./model.ts";
import type { Operation } from "./operations.ts";

type Point = readonly [number, number];

/** The mask of what shows: opaque where a picture has clear pixels, else not white. */
export function maskOf(
  rgba: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const mask = new Uint8Array(width * height);
  let clear = false;
  for (let at = 0; at < width * height; at += 1) {
    if ((rgba[at * 4 + 3] as number) < 128) {
      clear = true;
      break;
    }
  }
  for (let at = 0; at < width * height; at += 1) {
    const [r, g, b, a] = [
      rgba[at * 4] as number,
      rgba[at * 4 + 1] as number,
      rgba[at * 4 + 2] as number,
      rgba[at * 4 + 3] as number,
    ];
    mask[at] = clear ? (a >= 128 ? 1 : 0) : r + g + b < 3 * 240 ? 1 : 0;
  }
  return mask;
}

/**
 * The loops around the shapes of a mask, along the edges of its pixels, each walked
 * with the shape on its right on the screen (y down), so that outer loops turn
 * clockwise there and holes the other way.
 */
export function loopsOf(
  mask: Uint8Array,
  width: number,
  height: number,
): Point[][] {
  const filled = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] === 1;
  // Each edge from a corner to the next, the shape on its right.
  const next = new Map<string, Point[]>();
  const add = (from: Point, to: Point) => {
    const key = `${from[0]},${from[1]}`;
    next.set(key, [...(next.get(key) ?? []), to]);
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!filled(x, y)) {
        continue;
      }
      if (!filled(x, y - 1)) {
        add([x, y], [x + 1, y]);
      }
      if (!filled(x + 1, y)) {
        add([x + 1, y], [x + 1, y + 1]);
      }
      if (!filled(x, y + 1)) {
        add([x + 1, y + 1], [x, y + 1]);
      }
      if (!filled(x - 1, y)) {
        add([x, y + 1], [x, y]);
      }
    }
  }
  const loops: Point[][] = [];
  for (const [key, ends] of next) {
    while (ends.length > 0) {
      const start = key.split(",").map(Number) as [number, number];
      const loop: Point[] = [start];
      let at: Point = ends.shift() as Point;
      while (at[0] !== start[0] || at[1] !== start[1]) {
        loop.push(at);
        const onward = next.get(`${at[0]},${at[1]}`) as Point[];
        at = onward.shift() as Point;
      }
      loops.push(loop);
    }
  }
  return loops;
}

/** Twice the area of a loop, more than 0 where it turns clockwise on the screen. */
export function turning(loop: readonly Point[]): number {
  let sum = 0;
  loop.forEach(([x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length] as Point;
    sum += x * ny - nx * y;
  });
  return sum;
}

function distanceToLine(point: Point, from: Point, to: Point): number {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return Math.hypot(point[0] - from[0], point[1] - from[1]);
  }
  return (
    Math.abs(
      dy * point[0] - dx * point[1] + to[0] * from[1] - to[1] * from[0],
    ) / length
  );
}

/** A line of points made straight by Douglas and Peucker within a tolerance. */
export function simplified(
  points: readonly Point[],
  tolerance: number,
): Point[] {
  if (points.length < 3) {
    return [...points];
  }
  const first = points[0] as Point;
  const last = points.at(-1) as Point;
  let farthest = 0;
  let index = 0;
  for (let at = 1; at < points.length - 1; at += 1) {
    const distance = distanceToLine(points[at] as Point, first, last);
    if (distance > farthest) {
      farthest = distance;
      index = at;
    }
  }
  if (farthest <= tolerance) {
    return [first, last];
  }
  return [
    ...simplified(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplified(points.slice(index), tolerance),
  ];
}

/** The turn at a point, in degrees, below which a traced outline goes on smoothly rather than at a corner. */
export const SMOOTH_TURN = 50;

/**
 * A closed loop of points as path data: a cubic curve through each point where the
 * outline turns gently, its handles along the line from the point before to the point
 * after, a third of each side long; a corner where it turns by SMOOTH_TURN or more.
 */
export function smoothLoop(
  points: readonly Point[],
  tidy: (value: number) => number = (value) => value,
): string {
  const count = points.length;
  const at = (index: number) => points[(index + count) % count] as Point;
  const handles = points.map((point, index) => {
    const [before, after] = [at(index - 1), at(index + 1)];
    const into = [point[0] - before[0], point[1] - before[1]];
    const out = [after[0] - point[0], after[1] - point[1]];
    const lengthIn = Math.hypot(into[0] as number, into[1] as number);
    const lengthOut = Math.hypot(out[0] as number, out[1] as number);
    const cosine =
      ((into[0] as number) * (out[0] as number) +
        (into[1] as number) * (out[1] as number)) /
      (lengthIn * lengthOut || 1);
    const turn = (Math.acos(Math.max(-1, Math.min(1, cosine))) * 180) / Math.PI;
    // Straight on, at a corner, or where a side has no length: no handles.
    if (
      count < 3 ||
      turn < 1 ||
      turn >= SMOOTH_TURN ||
      lengthIn === 0 ||
      lengthOut === 0
    ) {
      return null;
    }
    const chord = [after[0] - before[0], after[1] - before[1]];
    const span = Math.hypot(chord[0] as number, chord[1] as number);
    const [ux, uy] = [(chord[0] as number) / span, (chord[1] as number) / span];
    return {
      in: [
        point[0] - (ux * lengthIn) / 3,
        point[1] - (uy * lengthIn) / 3,
      ] as Point,
      out: [
        point[0] + (ux * lengthOut) / 3,
        point[1] + (uy * lengthOut) / 3,
      ] as Point,
    };
  });
  const pair = ([x, y]: Point) => `${tidy(x)} ${tidy(y)}`;
  const segments = points.map((point, index) => {
    const next = (index + 1) % count;
    const [from, to] = [handles[index], handles[next]];
    return from || to
      ? `C${pair(from?.out ?? point)} ${pair(to?.in ?? at(next))} ${pair(at(next))}`
      : `L${pair(at(next))}`;
  });
  // The last segment goes back to the start, which Z closes when it is a line.
  const last = segments.at(-1) as string;
  return `M${pair(points[0] as Point)} ${[
    ...segments.slice(0, -1),
    ...(last.startsWith("C") ? [last] : []),
  ].join(" ")} Z`;
}

/** The loops as path data in mm on the artboard, for a picture of a width and a height in mm. */
function pathOfLoops(
  loops: readonly (readonly Point[])[],
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  transform: Matrix,
): string {
  const sx = widthMm / width;
  const sy = heightMm / height;
  const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
  const [a, b, c, d, e, f] = transform;
  return loops
    .map((loop) => {
      // Closed: the start once more at the end, so that the first corner is kept.
      const straight = simplified([...loop, loop[0] as Point], 0.7).slice(
        0,
        -1,
      );
      // Each corner in mm, then where the transform of the picture puts it.
      const placed = straight.map(([px, py]): Point => {
        const [x, y] = [px * sx, py * sy];
        return [a * x + c * y + e, b * x + d * y + f];
      });
      return smoothLoop(placed, tidy);
    })
    .join(" ");
}

/**
 * The outer outlines of what a picture of pixels shows, as path data in mm for a
 * picture of a width and a height in mm; null where it shows nothing.
 */
export function traceOutline(
  rgba: Uint8Array,
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  transform: Matrix = [1, 0, 0, 1, 0, 0],
): string | null {
  const loops = loopsOf(maskOf(rgba, width, height), width, height).filter(
    (loop) => turning(loop) > 0,
  );
  return loops.length === 0
    ? null
    : pathOfLoops(loops, width, height, widthMm, heightMm, transform);
}

/** The mask of the dark pixels: those whose grey is below a threshold from 0 to 255. */
export function darkMask(
  rgba: Uint8Array,
  width: number,
  height: number,
  threshold: number,
): Uint8Array {
  const mask = new Uint8Array(width * height);
  for (let at = 0; at < width * height; at += 1) {
    const grey =
      0.299 * (rgba[at * 4] as number) +
      0.587 * (rgba[at * 4 + 1] as number) +
      0.114 * (rgba[at * 4 + 2] as number);
    mask[at] = grey < threshold ? 1 : 0;
  }
  return mask;
}

/** The fewest pixels that a shape or a hole of a tracing has, below which it is a speck and goes. */
export const MIN_TRACE_PIXELS = 4;

/**
 * A picture traced into a drawing: the dark pixels, below a threshold of grey, as the
 * outlines of their shapes with their holes, each hole turning the other way, so that
 * a fill leaves it open; specks of fewer than four pixels go. Path data in mm on the
 * artboard; null where nothing is dark.
 */
export function traceDrawing(
  rgba: Uint8Array,
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  transform: Matrix = [1, 0, 0, 1, 0, 0],
  threshold = 128,
): string | null {
  const loops = loopsOf(
    darkMask(rgba, width, height, threshold),
    width,
    height,
  ).filter((loop) => Math.abs(turning(loop)) >= 2 * MIN_TRACE_PIXELS);
  return loops.length === 0
    ? null
    : pathOfLoops(loops, width, height, widthMm, heightMm, transform);
}

/**
 * The step that puts the drawing traced from a picture right above it, filled black
 * without a stroke, in the process of its layer; null where the picture is gone. It
 * also gives the id of the drawing, which becomes the selection.
 */
export function tracedEdit(
  document: Document,
  pictureId: Id,
  d: string,
  name: string,
): { label: string; operations: Operation[]; id: Id } | null {
  const picture = document.objects[pictureId];
  const layer = document.layers.find((each) =>
    each.objects.includes(pictureId),
  );
  if (picture?.kind !== "image" || !layer) {
    return null;
  }
  const id = newId(document, "path");
  return {
    label: `Trace ${picture.name}`,
    operations: [
      {
        type: "add-object",
        layer: layer.id,
        index: layer.objects.indexOf(pictureId) + 1,
        object: {
          id,
          kind: "path",
          name,
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          ...(picture.group ? { group: picture.group } : {}),
          d,
        },
      },
    ],
    id,
  };
}

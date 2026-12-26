/**
 * The outline of what a picture shows, for a sticker: the pixels that aren't clear
 * (or, in a picture without clear pixels, that aren't white) as a mask, the edges
 * between them and the rest chained into closed loops, the steps of the pixels made
 * straight by Douglas and Peucker, and only the outer loops kept, as a sticker is cut
 * around its holes, or its holes too where asked; an outline that is a circle becomes
 * a true one. Plain functions on pixels in RGBA, so that the tests run them without a
 * page.
 */

import { circleSegments, roundOf } from "./arcs.ts";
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
  // The mask with a border of a pixel all round, which nothing fills: 1 where filled.
  const across = width + 2;
  const filled = new Uint8Array(across * (height + 2));
  for (let y = 0; y < height; y += 1) {
    for (
      let from = y * width, at = (y + 1) * across + 1, end = from + width;
      from < end;
      from += 1, at += 1
    ) {
      filled[at] = Number(mask[from] === 1);
    }
  }
  // Each edge from a corner to the next, the shape on its right, the corners by
  // their number, x + y * (width + 1). At most two edges leave a corner, where two
  // pixels touch at it: where they lead, plus 1 so that 0 is none, the first to come in
  // front; and the corners in the order that their first edge comes. In arrays of
  // numbers, as a map of lists took a noisy photo half a gigabyte.
  const corners = width + 1;
  const first = new Int32Array(corners * (height + 1));
  const second = new Int32Array(first.length);
  const starts = new Int32Array(first.length);
  let started = 0;
  const add = (from: number, to: number) => {
    if (first[from] === 0) {
      first[from] = to + 1;
      starts[started] = from;
      started += 1;
    } else {
      second[from] = to + 1;
    }
  };
  const leave = (from: number): number => {
    const to = first[from] as number;
    first[from] = second[from] as number;
    second[from] = 0;
    return to - 1;
  };
  for (let y = 0; y < height; y += 1) {
    for (
      let x = 0, at = (y + 1) * across + 1, corner = y * corners;
      x < width;
      x += 1, at += 1, corner += 1
    ) {
      if (!filled[at]) {
        continue;
      }
      if (!filled[at - across]) {
        add(corner, corner + 1);
      }
      if (!filled[at + 1]) {
        add(corner + 1, corner + 1 + corners);
      }
      if (!filled[at + across]) {
        add(corner + 1 + corners, corner + corners);
      }
      if (!filled[at - 1]) {
        add(corner + corners, corner);
      }
    }
  }
  const pointOf = (corner: number): Point => [
    corner % corners,
    Math.floor(corner / corners),
  ];
  const loops: Point[][] = [];
  for (const start of starts.subarray(0, started)) {
    while (first[start] !== 0) {
      const loop: Point[] = [pointOf(start)];
      for (let at = leave(start); at !== start; at = leave(at)) {
        loop.push(pointOf(at));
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

/** Where a point of the pixels lies on the artboard, in mm. */
export type Place = (point: Point) => Point;

/** The pixels of a picture: how many across and down, and how large the picture is in mm. */
export interface PixelSize {
  readonly width: number;
  readonly height: number;
  readonly widthMm: number;
  readonly heightMm: number;
}

/** Where the pixels of a picture lie on the artboard, as its transform puts them. */
export function placeOf(
  { width, height, widthMm, heightMm }: PixelSize,
  [a, b, c, d, e, f]: Matrix,
): Place {
  const [sx, sy] = [widthMm / width, heightMm / height];
  return ([px, py]) => {
    const [x, y] = [px * sx, py * sy];
    return [a * x + c * y + e, b * x + d * y + f];
  };
}

/**
 * A loop as path data: one that is a circle, as roundOf finds it, as that circle; any
 * other made straight within 0.7 of a pixel and smooth where it turns gently. A picture
 * made a whole number of times larger says so as its pixel.
 */
export function pathOfLoop(
  loop: readonly Point[],
  place: Place,
  pixel = 1,
): string {
  const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
  const pair = (point: Point) => place(point).map(tidy).join(" ");
  // The middles of the edges, which lose the steps of the pixels.
  const middles = loop.map((point, index): Point => {
    const next = loop[(index + 1) % loop.length] as Point;
    return [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2];
  });
  const round = roundOf(middles, pixel);
  if (round) {
    const { start, segments } = circleSegments(
      round,
      middles[0] as Point,
      turning(loop) > 0,
    );
    return `M${pair(start)} ${segments
      .map((each) => `C${pair(each.c1)} ${pair(each.c2)} ${pair(each.to)}`)
      .join(" ")} Z`;
  }
  // Closed: the start once more at the end, so that the first corner is kept.
  const straight = simplified([...loop, loop[0] as Point], 0.7 * pixel).slice(
    0,
    -1,
  );
  return smoothLoop(straight.map(place), tidy);
}

/** The loops as path data in mm on the artboard, each as pathOfLoop draws it. */
export function pathOfLoops(
  loops: readonly (readonly Point[])[],
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  transform: Matrix,
): string {
  const place = placeOf({ width, height, widthMm, heightMm }, transform);
  return loops.map((loop) => pathOfLoop(loop, place)).join(" ");
}

/** The least area in mm² on the artboard of a hole or a shape of an outline with holes; a smaller one is a speck and goes. */
export const MIN_HOLE_AREA = 1;

/**
 * The holes of what a picture shows: the pixels that are clear or white, where the
 * edge of the picture can't reach them through more such pixels, side by side, such
 * as the inside of an "a" that is clear, or that stayed white as the background was
 * made clear from the edges inwards.
 */
export function holeMask(
  rgba: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const open = (at: number) =>
    (rgba[at * 4 + 3] as number) < 128 ||
    (rgba[at * 4] as number) +
      (rgba[at * 4 + 1] as number) +
      (rgba[at * 4 + 2] as number) >=
      3 * 240;
  // From each open pixel of the edge on to its open neighbours: what they reach is outside.
  const outside = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let queued = 0;
  const reach = (at: number) => {
    if (outside[at] === 0 && open(at)) {
      outside[at] = 1;
      queue[queued] = at;
      queued += 1;
    }
  };
  for (let x = 0; x < width; x += 1) {
    reach(x);
    reach((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    reach(y * width);
    reach(y * width + width - 1);
  }
  for (let next = 0; next < queued; next += 1) {
    const at = queue[next] as number;
    const x = at % width;
    if (x > 0) {
      reach(at - 1);
    }
    if (x < width - 1) {
      reach(at + 1);
    }
    if (at >= width) {
      reach(at - width);
    }
    if (at < (height - 1) * width) {
      reach(at + width);
    }
  }
  const holes = new Uint8Array(width * height);
  for (let at = 0; at < width * height; at += 1) {
    holes[at] = outside[at] === 0 && open(at) ? 1 : 0;
  }
  return holes;
}

/**
 * The outlines of what a picture of pixels shows, as path data in mm for a picture of
 * a width and a height in mm; null where it shows nothing. The outer ones alone, as a
 * sticker is cut around its holes; with holes, its holes too, as holeMask finds them,
 * each turning the other way. Specks of less than MIN_HOLE_AREA are left out, holes
 * and shapes alike, where a larger outline stays: a cut around one would only burn a
 * dot, and the smoothed edge of a picture can leave such specks beside it.
 */
export function traceOutline(
  rgba: Uint8Array,
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  transform: Matrix = [1, 0, 0, 1, 0, 0],
  holes = false,
): string | null {
  const shows = maskOf(rgba, width, height);
  if (holes) {
    const inside = holeMask(rgba, width, height);
    for (let at = 0; at < width * height; at += 1) {
      shows[at] = inside[at] === 1 ? 0 : (shows[at] as number);
    }
  }
  const traced = loopsOf(shows, width, height).filter(
    (loop) => holes || turning(loop) > 0,
  );
  // The area of a pixel on the artboard, in mm²; turning counts twice the area.
  const [a, b, c, d] = transform;
  const pixel =
    (widthMm / width) * (heightMm / height) * Math.abs(a * d - b * c);
  const large = traced.filter(
    (loop) => (Math.abs(turning(loop)) / 2) * pixel >= MIN_HOLE_AREA,
  );
  const loops = large.length > 0 ? large : traced;
  return loops.length === 0
    ? null
    : pathOfLoops(loops, width, height, widthMm, heightMm, transform);
}

/** The grey under which a pixel is dark where the edges of a picture don't say. */
export const PLAIN_THRESHOLD = 128;

/** How far the greys on both sides of the strongest edge lie apart at least, for the edges to say what is dark. */
const LEAST_CONTRAST = 40;

/** The share of the strongest edge from which another counts, so that the grain of the paper doesn't. */
const EDGE_SHARE = 1 / 4;

/**
 * The grey under which the pixels of a picture are dark, from the picture itself: on
 * each edge the grey halfway between its two sides, and the mean of these, each as much
 * as the edge is strong. So it lies between the ink and the paper of a faint pencil
 * drawing and of a sheet photographed in the light of a room as well, however little ink
 * there is. PLAIN_THRESHOLD for a picture without an edge, such as empty paper.
 */
export function darkThreshold(
  rgba: Uint8Array,
  width: number,
  height: number,
): number {
  const greys = new Uint8Array(width * height);
  for (let at = 0; at < greys.length; at += 1) {
    greys[at] = Math.round(greyAt(rgba, at));
  }
  // Of the edges of each strength, how many there are, and twice the greys halfway
  // between their sides, added up.
  const counts = new Float64Array(256);
  const sums = new Float64Array(256);
  for (let at = 0; at < greys.length; at += 1) {
    const x = at % width;
    const own = greys[at] as number;
    const left = x > 0 ? (greys[at - 1] as number) : own;
    const right = x < width - 1 ? (greys[at + 1] as number) : own;
    const above = at >= width ? (greys[at - width] as number) : own;
    const below =
      at + width < greys.length ? (greys[at + width] as number) : own;
    const [across, down] = [Math.abs(right - left), Math.abs(below - above)];
    const edge = Math.max(across, down);
    counts[edge] = (counts[edge] as number) + 1;
    sums[edge] =
      (sums[edge] as number) + (across > down ? left + right : above + below);
  }
  const strongest = counts.findLastIndex((count) => count > 0);
  if (strongest < LEAST_CONTRAST) {
    return PLAIN_THRESHOLD;
  }
  let [sum, weight] = [0, 0];
  for (
    let edge = Math.ceil(strongest * EDGE_SHARE);
    edge <= strongest;
    edge += 1
  ) {
    sum += (edge * edge * (sums[edge] as number)) / 2;
    weight += edge * edge * (counts[edge] as number);
  }
  return Math.min(254, Math.max(1, Math.round(sum / weight)));
}

/** The grey of a pixel, from 0 for black to 255 for white. */
export function greyAt(rgba: Uint8Array, at: number): number {
  return (
    0.299 * (rgba[at * 4] as number) +
    0.587 * (rgba[at * 4 + 1] as number) +
    0.114 * (rgba[at * 4 + 2] as number)
  );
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
    mask[at] = greyAt(rgba, at) < threshold ? 1 : 0;
  }
  return mask;
}

/** The fewest pixels that a shape or a hole of a tracing has, below which it is a speck and goes. */
export const MIN_TRACE_PIXELS = 4;

/** The largest area in mm² below which the shapes and the holes of a tracing may be left out. */
export const MAX_SPECK = 100;

/**
 * Twice the least area of a shape or a hole of a tracing, in pixels, as turning measures
 * them: of an area in mm² on the artboard, and of MIN_TRACE_PIXELS at least.
 */
export function leastTurning(
  { width, height, widthMm, heightMm }: PixelSize,
  [a, b, c, d]: Matrix,
  speck: number,
): number {
  const pixel =
    (widthMm / width) * (heightMm / height) * Math.abs(a * d - b * c);
  return 2 * Math.max(MIN_TRACE_PIXELS, pixel > 0 ? speck / pixel : 0);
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

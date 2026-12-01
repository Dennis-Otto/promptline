/**
 * The outline of what a picture shows, for a sticker: the pixels that aren't clear
 * (or, in a picture without clear pixels, that aren't white) as a mask, the edges
 * between them and the rest chained into closed loops, the steps of the pixels made
 * straight by Douglas and Peucker, and only the outer loops kept, as a sticker is cut
 * around its holes. Plain functions on pixels in RGBA, so that the tests run them
 * without a page.
 */

import type { Matrix } from "./model.ts";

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
  if (loops.length === 0) {
    return null;
  }
  const sx = widthMm / width;
  const sy = heightMm / height;
  const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
  return loops
    .map((loop) => {
      // Closed: the start once more at the end, so that the first corner is kept.
      const straight = simplified([...loop, loop[0] as Point], 0.7).slice(
        0,
        -1,
      );
      // Each corner in mm, then where the transform of the picture puts it.
      const [a, b, c, d, e, f] = transform;
      const [start, ...rest] = straight.map(([px, py]) => {
        const [x, y] = [px * sx, py * sy];
        return `${tidy(a * x + c * y + e)} ${tidy(b * x + d * y + f)}`;
      });
      // A loop keeps its farthest corner from its start, so two at least.
      return `M${start} L${rest.join(" L")} Z`;
    })
    .join(" ");
}

/**
 * The middle lines of the dark strokes of a picture, for a laser to score a drawing as
 * single lines: the strokes thinned to lines of one pixel (Zhang and Suen, 1984), walked
 * from crossing to crossing, the hairs of a rough edge left out. A dot leaves no line and
 * becomes a small circle. Plain functions on the pixels of a mask, 1 where dark.
 */

import type { Circle } from "./arcs.ts";
import { MIN_TRACE_PIXELS } from "./trace.ts";

type Point = readonly [number, number];

/**
 * The thin lines of a mask, one pixel wide, by thinning it in two passes until
 * nothing changes, keeping each line connected and its ends (Zhang and Suen). Only a
 * pixel at the edge of its shape can go, and one asked before only once a pixel beside
 * it went, so that each pass asks those alone: asking every pixel of a photo again for
 * each of the hundreds of layers of a dark area took it a minute.
 */
export function thinned(
  mask: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  // The mask with a border of a pixel all round, so that each has eight neighbours.
  const across = width + 2;
  const on = new Uint8Array(across * (height + 2));
  for (let y = 0; y < height; y += 1) {
    on.set(mask.subarray(y * width, (y + 1) * width), (y + 1) * across + 1);
  }
  // The neighbours clockwise from above.
  const around = [
    -across,
    1 - across,
    1,
    across + 1,
    across,
    across - 1,
    -1,
    -across - 1,
  ];
  // The pixels that each of the two passes asks next, each once, by a bit for each pass.
  const waiting: [number[], number[]] = [[], []];
  const asked = new Uint8Array(on.length);
  const ask = (at: number) => {
    for (const pass of [0, 1] as const) {
      if (((asked[at] as number) & (1 << pass)) === 0) {
        asked[at] = (asked[at] as number) | (1 << pass);
        waiting[pass].push(at);
      }
    }
  };
  for (let at = 0; at < on.length; at += 1) {
    if (on[at] && around.some((step) => !on[at + step])) {
      ask(at);
    }
  }
  while (waiting[0].length + waiting[1].length > 0) {
    for (const pass of [0, 1] as const) {
      const gone: number[] = [];
      const asking = waiting[pass];
      waiting[pass] = [];
      for (const at of asking) {
        asked[at] = (asked[at] as number) & ~(1 << pass);
        if (on[at] && goesFrom(on, at, across, pass)) {
          gone.push(at);
        }
      }
      // All at once, as each was asked with the others still there.
      for (const at of gone) {
        on[at] = 0;
      }
      for (const at of gone) {
        for (const step of around) {
          if (on[at + step]) {
            ask(at + step);
          }
        }
      }
    }
  }
  const lines = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const from = (y + 1) * across + 1;
    lines.set(on.subarray(from, from + width), y * width);
  }
  return lines;
}

/**
 * Whether a pixel goes in a pass of the thinning: it has two to six neighbours, in one
 * run round it, and stands at the edge that the pass takes away, the lower right in the
 * first and the upper left in the second.
 */
function goesFrom(
  on: Uint8Array,
  at: number,
  across: number,
  pass: 0 | 1,
): boolean {
  const p2 = on[at - across] as number;
  const p3 = on[at - across + 1] as number;
  const p4 = on[at + 1] as number;
  const p5 = on[at + across + 1] as number;
  const p6 = on[at + across] as number;
  const p7 = on[at + across - 1] as number;
  const p8 = on[at - 1] as number;
  const p9 = on[at - across - 1] as number;
  const count = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
  // How often a neighbour that is there follows one that isn't, clockwise.
  const runs =
    (1 - p2) * p3 +
    (1 - p3) * p4 +
    (1 - p4) * p5 +
    (1 - p5) * p6 +
    (1 - p6) * p7 +
    (1 - p7) * p8 +
    (1 - p8) * p9 +
    (1 - p9) * p2;
  return (
    count >= 2 &&
    count <= 6 &&
    runs === 1 &&
    (pass === 0
      ? p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0
      : p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0)
  );
}

/**
 * The ways from a pixel to the eight around it, row by row, so that each and the one
 * back lie as far from the two ends of the list.
 */
const AROUND: readonly Point[] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

/**
 * The lines of a thin mask as runs of pixel centres: from each end or crossing to the
 * next, and each ring once; spurs shorter than a few pixels from a crossing go.
 */
export function strokesOf(
  lines: Uint8Array,
  width: number,
  height: number,
  spur = 4,
): { points: Point[]; closed: boolean }[] {
  const on = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && lines[y * width + x] === 1;
  // The ways from a pixel to those beside it, and to those at a corner of it that no
  // pixel beside it joins to it, so that a step of a line is no crossing: a bit for each
  // of the eight, in the order of AROUND.
  const waysOf = (at: number): number => {
    const x = at % width;
    const y = Math.floor(at / width);
    let ways = 0;
    for (let way = 0; way < AROUND.length; way += 1) {
      const [dx, dy] = AROUND[way] as Point;
      if (
        on(x + dx, y + dy) &&
        !(dx !== 0 && dy !== 0 && (on(x + dx, y) || on(x, y + dy)))
      ) {
        ways |= 1 << way;
      }
    }
    return ways;
  };
  const centre = (at: number): Point => [
    (at % width) + 0.5,
    Math.floor(at / width) + 0.5,
  ];
  // How many ways each pixel has, and which of them aren't walked yet; in arrays of
  // numbers, as sets of the names of the steps took a photo 12,000 lines four seconds.
  const degree = new Uint8Array(lines.length);
  const open = new Uint8Array(lines.length);
  for (let at = 0; at < lines.length; at += 1) {
    if (lines[at]) {
      const ways = waysOf(at);
      open[at] = ways;
      for (let rest = ways; rest > 0; rest &= rest - 1) {
        degree[at] = (degree[at] as number) + 1;
      }
    }
  }
  const runs: { points: Point[]; closed: boolean; ends: number[] }[] = [];
  // One step on, along the first way that isn't walked yet, which is then, both ways.
  const step = (at: number): number => {
    const ways = open[at] as number;
    const way = Math.log2(ways & -ways);
    const [dx, dy] = AROUND[way] as Point;
    const next = at + dy * width + dx;
    open[at] = ways & ~(1 << way);
    open[next] = (open[next] as number) & ~(1 << (AROUND.length - 1 - way));
    return next;
  };
  // A pixel in the middle of a line has one way on that isn't walked yet: a walk ends
  // only at an end, a crossing, or back where it started.
  const walk = (from: number) => {
    const path = [from];
    let at = from;
    do {
      at = step(at);
      path.push(at);
    } while (degree[at] === 2 && at !== from);
    return path;
  };
  // From every end and crossing first, then the rings that have neither.
  for (let at = 0; at < lines.length; at += 1) {
    while (degree[at] !== 2 && open[at] !== 0) {
      const path = walk(at);
      runs.push({
        points: path.map(centre),
        closed: false,
        ends: [at, path.at(-1) as number],
      });
    }
  }
  for (let at = 0; at < lines.length; at += 1) {
    if (open[at] !== 0) {
      runs.push({ points: walk(at).map(centre), closed: true, ends: [] });
    }
  }
  // A short piece with a loose end is a crumb of the thinning or a speck; a piece
  // between two crossings stays, however short, so that the lines meet.
  return runs
    .filter(
      ({ points, ends }) =>
        !(points.length < spur && ends.some((end) => degree[end] === 1)),
    )
    .map(({ points, closed }) => ({
      points: closed ? points.slice(0, -1) : points,
      closed,
    }));
}

/**
 * The dots of a mask that its middle lines leave out, such as those of an ä or an i and
 * the full stops, as a round dot thins to a pixel or two, which is no line: each dark
 * area that no line runs through, as a circle round its middle half as wide as one of
 * its area. A dot is at least half as wide as the pen that drew the lines, and of
 * MIN_TRACE_PIXELS of the picture and an area in pixels; a smaller one is a speck.
 */
export function dotsOf(
  mask: Uint8Array,
  strokes: readonly { readonly points: readonly Point[] }[],
  width: number,
  height: number,
  pixel: number,
  speck: number,
): Circle[] {
  const onLine = new Uint8Array(mask.length);
  for (const { points } of strokes) {
    for (const [x, y] of points) {
      onLine[Math.floor(y) * width + Math.floor(x)] = 1;
    }
  }
  // Each dark area by its pixels, side by side or corner to corner, as the lines join them.
  const left = Uint8Array.from(mask);
  const queue = new Int32Array(mask.length);
  const areas: { size: number; x: number; y: number; line: number }[] = [];
  for (let first = 0; first < left.length; first += 1) {
    if (!left[first]) {
      continue;
    }
    left[first] = 0;
    queue[0] = first;
    let queued = 1;
    const area = { size: 0, x: 0, y: 0, line: 0 };
    for (let next = 0; next < queued; next += 1) {
      const at = queue[next] as number;
      const [x, y] = [at % width, Math.floor(at / width)];
      area.size += 1;
      area.x += x + 0.5;
      area.y += y + 0.5;
      area.line += onLine[at] as number;
      for (
        let dy = Math.max(0, y - 1);
        dy <= Math.min(height - 1, y + 1);
        dy += 1
      ) {
        for (
          let dx = Math.max(0, x - 1);
          dx <= Math.min(width - 1, x + 1);
          dx += 1
        ) {
          const beside = dy * width + dx;
          if (left[beside]) {
            left[beside] = 0;
            queue[queued] = beside;
            queued += 1;
          }
        }
      }
    }
    areas.push(area);
  }
  // The width of the pen: the area of what has lines, by the pixels of the lines.
  const drawn = areas.filter((area) => area.line > 0);
  const sum = (of: (area: (typeof areas)[number]) => number) =>
    drawn.reduce((total, area) => total + of(area), 0);
  const pen =
    drawn.length > 0 ? sum((area) => area.size) / sum((area) => area.line) : 0;
  const least = Math.max(
    MIN_TRACE_PIXELS * pixel * pixel,
    (pen * pen) / 4,
    speck,
  );
  return areas
    .filter((area) => area.line === 0 && area.size >= least)
    .map(({ size, x, y }) => ({
      cx: x / size,
      cy: y / size,
      r: Math.sqrt(size / Math.PI) / 2,
    }));
}

/**
 * How far each pixel of a mask lies from the edge of its shape, in pixels, by steps
 * beside each other and to a corner, which come within a tenth of the true distance.
 */
function depthsOf(
  mask: Uint8Array,
  width: number,
  height: number,
): Float32Array {
  const across = width + 2;
  const depths = new Float32Array(across * (height + 2));
  const least = (at: number, back: 1 | -1) => {
    const near = Math.min(
      (depths[at - back] as number) + 1,
      (depths[at - back * across] as number) + 1,
      (depths[at - back * across - 1] as number) + Math.SQRT2,
      (depths[at - back * across + 1] as number) + Math.SQRT2,
    );
    depths[at] = Math.min(depths[at] as number, near);
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (mask[y * width + x]) {
        const at = (y + 1) * across + x + 1;
        depths[at] = Number.POSITIVE_INFINITY;
        least(at, 1);
      }
    }
  }
  const made = new Float32Array(mask.length);
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      if (mask[y * width + x]) {
        const at = (y + 1) * across + x + 1;
        least(at, -1);
        made[y * width + x] = depths[at] as number;
      }
    }
  }
  return made;
}

/** How many open lines end at each pixel that one ends at. */
function meetingAt(
  strokes: readonly {
    readonly points: readonly Point[];
    readonly closed: boolean;
  }[],
  pixelOf: (point: Point) => number,
): Map<number, number> {
  const meets = new Map<number, number>();
  for (const { points, closed } of strokes) {
    for (const end of closed ? [] : [points[0], points.at(-1)]) {
      const at = pixelOf(end as Point);
      meets.set(at, (meets.get(at) ?? 0) + 1);
    }
  }
  return meets;
}

/** How far a hair of a middle line reaches beyond the edge of its stroke at most, as a share of half its width. */
const HAIR = 0.5;

/**
 * The thin lines of a mask without their hairs: a line from a crossing to a loose end
 * that hardly leaves the stroke of the crossing, half its width and half of that again,
 * comes from a bump of the edge of the stroke, as a scan or a felt pen has them all
 * along, and would be scored as a comb of short lines.
 */
function withoutHairs(
  lines: Uint8Array,
  depths: Float32Array,
  width: number,
  height: number,
  spur: number,
): Uint8Array {
  const left = Uint8Array.from(lines);
  const at = ([x, y]: Point) => Math.floor(y) * width + Math.floor(x);
  const strokes = strokesOf(left, width, height, 1).filter(
    ({ closed }) => !closed,
  );
  const meets = meetingAt(strokes, at);
  for (const { points } of strokes) {
    const ends = [points[0], points.at(-1)].map((end) => at(end as Point));
    const loose = ends.filter((end) => meets.get(end) === 1);
    const [crossing] = ends.filter((end) => (meets.get(end) as number) > 1);
    if (
      loose.length === 1 &&
      crossing !== undefined &&
      points.length - 1 <=
        Math.max(spur, (1 + HAIR) * (depths[crossing] as number))
    ) {
      for (const point of points) {
        left[at(point)] = at(point) === crossing ? 1 : 0;
      }
    }
  }
  return left;
}

/** The fewest pixels of a hole that a line goes round; a smaller one is grain of the scan. */
const HOLE_PIXELS = 9;

/**
 * A mask with its pinholes filled, those of fewer pixels than given: the thinning keeps
 * a line round each, and one to it.
 */
function withoutPinholes(
  mask: Uint8Array,
  width: number,
  least: number,
): Uint8Array {
  const filled = Uint8Array.from(mask);
  const seen = Uint8Array.from(mask);
  const queue = new Int32Array(mask.length);
  for (let first = 0; first < mask.length; first += 1) {
    if (seen[first]) {
      continue;
    }
    seen[first] = 1;
    queue[0] = first;
    let queued = 1;
    const reach = (at: number, there: boolean) => {
      if (there && !seen[at]) {
        seen[at] = 1;
        queue[queued] = at;
        queued += 1;
      }
    };
    for (let next = 0; next < queued; next += 1) {
      const at = queue[next] as number;
      reach(at - 1, at % width > 0);
      reach(at + 1, at % width < width - 1);
      reach(at - width, at >= width);
      reach(at + width, at + width < mask.length);
    }
    if (queued < least) {
      for (const at of queue.subarray(0, queued)) {
        filled[at] = 1;
      }
    }
  }
  return filled;
}

/** A middle line of a mask by the centres of its pixels. */
export interface MiddleLine {
  readonly points: readonly Point[];
  /** Whether it is a ring. */
  readonly closed: boolean;
  /** Whether another line meets it at its start, and at its end. */
  readonly joined: readonly [boolean, boolean];
  /** Half the width of its stroke, in pixels. */
  readonly half: number;
}

/**
 * The middle lines of the strokes of a mask, the hairs of their edges and their pinholes
 * left out, each with the width of its stroke; a loose piece of fewer than four pixels
 * is a speck and goes. A picture made a whole number of times larger says so as its
 * pixel.
 */
export function middleLines(
  dark: Uint8Array,
  width: number,
  height: number,
  pixel: number,
): MiddleLine[] {
  const spur = 4 * pixel;
  const mask = withoutPinholes(dark, width, HOLE_PIXELS * pixel ** 2);
  const depths = depthsOf(mask, width, height);
  const lines = withoutHairs(
    thinned(mask, width, height),
    depths,
    width,
    height,
    spur,
  );
  const pixelOf = ([x, y]: Point) => Math.floor(y) * width + Math.floor(x);
  const strokes = strokesOf(lines, width, height, spur);
  const meets = meetingAt(strokes, pixelOf);
  return strokes.map(({ points, closed }) => {
    const deep = points
      .map((point) => depths[pixelOf(point)] as number)
      .sort((a, b) => a - b);
    const joined = (point: Point | undefined) =>
      (meets.get(pixelOf(point as Point)) as number) > 1;
    return {
      points,
      closed,
      joined: closed
        ? [false, false]
        : [joined(points[0]), joined(points.at(-1))],
      half: deep[Math.floor(deep.length / 2)] as number,
    };
  });
}

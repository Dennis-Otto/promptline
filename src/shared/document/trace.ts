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
import {
  type Document,
  type DrawObject,
  type Id,
  type Matrix,
  newId,
} from "./model.ts";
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
  // their number, x + y * (width + 1); the corners in the order that their first
  // edge comes, and each corner's edges in the order that they come.
  const corners = width + 1;
  const next = new Map<number, number[]>();
  const add = (from: number, to: number) => {
    const ends = next.get(from);
    if (ends) {
      ends.push(to);
    } else {
      next.set(from, [to]);
    }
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
  for (const [start, ends] of next) {
    while (ends.length > 0) {
      const loop: Point[] = [pointOf(start)];
      let at = ends.shift() as number;
      while (at !== start) {
        loop.push(pointOf(at));
        at = (next.get(at) as number[]).shift() as number;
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

/**
 * The loops as path data in mm on the artboard, for a picture of a width and a height
 * in mm: a loop that is a circle, as roundOf finds it, as that circle; any other
 * made straight within 0.7 of a pixel and smooth where it turns gently. A picture
 * made a whole number of times larger says so as its pixel.
 */
export function pathOfLoops(
  loops: readonly (readonly Point[])[],
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  transform: Matrix,
  pixel = 1,
): string {
  const sx = widthMm / width;
  const sy = heightMm / height;
  const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
  const [a, b, c, d, e, f] = transform;
  // A point in mm, then where the transform of the picture puts it.
  const place = ([px, py]: Point): Point => {
    const [x, y] = [px * sx, py * sy];
    return [a * x + c * y + e, b * x + d * y + f];
  };
  const pair = (point: Point) => {
    const [x, y] = place(point);
    return `${tidy(x)} ${tidy(y)}`;
  };
  return loops
    .map((loop) => {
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
      const straight = simplified(
        [...loop, loop[0] as Point],
        0.7 * pixel,
      ).slice(0, -1);
      return smoothLoop(straight.map(place), tidy);
    })
    .join(" ");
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
  pixel = 1,
): string | null {
  const loops = loopsOf(
    darkMask(rgba, width, height, threshold),
    width,
    height,
  ).filter((loop) => Math.abs(turning(loop)) >= 2 * MIN_TRACE_PIXELS);
  return loops.length === 0
    ? null
    : pathOfLoops(loops, width, height, widthMm, heightMm, transform, pixel);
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

/** The fewest and the most colours that a picture is traced in. */
export const MIN_TRACE_COLORS = 2;
export const MAX_TRACE_COLORS = 16;

/** The grey from which a colour of a tracing is the paper, which stays untraced. */
export const PAPER_GREY = 235;

/**
 * The colours of a picture, at most a count of them, found by the median cut of its
 * histogram of 15 bits a pixel: the box of colours with the most pixels and some range
 * is split at its median along the channel of the widest range, until there are as
 * many boxes as colours; each colour is the mean of its box. Then each pixel takes the
 * colour nearest to it, -1 for a clear one. The same picture gives the same colours.
 */
export function quantized(
  rgba: Uint8Array,
  width: number,
  height: number,
  count: number,
): { palette: [number, number, number][]; labels: Int16Array } {
  const bins = new Float64Array(32_768);
  const sums = new Float64Array(32_768 * 3);
  const bin = (at: number) =>
    (((rgba[at * 4] as number) >> 3) << 10) |
    (((rgba[at * 4 + 1] as number) >> 3) << 5) |
    ((rgba[at * 4 + 2] as number) >> 3);
  const pixels = width * height;
  for (let at = 0; at < pixels; at += 1) {
    if ((rgba[at * 4 + 3] as number) >= 128) {
      const index = bin(at);
      bins[index] = (bins[index] as number) + 1;
      for (let channel = 0; channel < 3; channel += 1) {
        sums[index * 3 + channel] =
          (sums[index * 3 + channel] as number) +
          (rgba[at * 4 + channel] as number);
      }
    }
  }
  const used: number[] = [];
  bins.forEach((pixelCount, index) => {
    if (pixelCount > 0) {
      used.push(index);
    }
  });
  const channel = (index: number, which: number) =>
    (index >> (10 - 5 * which)) & 31;
  const weight = (box: readonly number[]) =>
    box.reduce((sum, index) => sum + (bins[index] as number), 0);
  const widest = (box: readonly number[]) =>
    [0, 1, 2]
      .map((which) => {
        const values = box.map((index) => channel(index, which));
        return { which, range: Math.max(...values) - Math.min(...values) };
      })
      .reduce((best, each) => (each.range > best.range ? each : best));
  const boxes: number[][] = used.length > 0 ? [used] : [];
  while (boxes.length < count) {
    // The box of the most pixels that can still be split.
    let splittable: { box: number[]; at: number; weight: number } | null = null;
    for (const [at, box] of boxes.entries()) {
      const each = { box, at, weight: weight(box) };
      if (
        widest(box).range > 0 &&
        (!splittable || each.weight > splittable.weight)
      ) {
        splittable = each;
      }
    }
    if (!splittable) {
      break;
    }
    const { which } = widest(splittable.box);
    const sorted = [...splittable.box].sort(
      (a, b) => channel(a, which) - channel(b, which),
    );
    // The median by pixels, so that each half holds about as many.
    let seen = 0;
    let cut = 1;
    for (let at = 0; at < sorted.length - 1; at += 1) {
      seen += bins[sorted[at] as number] as number;
      cut = at + 1;
      if (seen >= splittable.weight / 2) {
        break;
      }
    }
    boxes.splice(splittable.at, 1, sorted.slice(0, cut), sorted.slice(cut));
  }
  const palette = boxes.map((box): [number, number, number] => {
    const total = weight(box);
    return [0, 1, 2].map((which) =>
      Math.round(
        box.reduce(
          (sum, index) => sum + (sums[index * 3 + which] as number),
          0,
        ) / total,
      ),
    ) as [number, number, number];
  });
  // Each bin of the histogram once to its nearest colour, then each pixel by its bin.
  const nearest = new Int16Array(32_768).fill(-1);
  for (const index of used) {
    let best = 0;
    let distance = Number.POSITIVE_INFINITY;
    palette.forEach(([r, g, b], at) => {
      const [dr, dg, db] = [
        (sums[index * 3] as number) / (bins[index] as number) - r,
        (sums[index * 3 + 1] as number) / (bins[index] as number) - g,
        (sums[index * 3 + 2] as number) / (bins[index] as number) - b,
      ];
      const each = dr * dr + dg * dg + db * db;
      if (each < distance) {
        distance = each;
        best = at;
      }
    });
    nearest[index] = best;
  }
  const labels = new Int16Array(pixels);
  for (let at = 0; at < pixels; at += 1) {
    labels[at] =
      (rgba[at * 4 + 3] as number) >= 128 ? (nearest[bin(at)] as number) : -1;
  }
  return { palette, labels };
}

/** A colour as #rrggbb. */
function hex([r, g, b]: readonly [number, number, number]): string {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * A picture traced in colours: its pixels in at most a count of colours, each colour
 * but the paper, a grey of 235 or more, as the outlines of its shapes with their holes,
 * specks left out; the colour of the most pixels first, so that the drawings lie as
 * the picture does. Path data in mm on the artboard, with the colour of each.
 */
export function traceColors(
  rgba: Uint8Array,
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  transform: Matrix = [1, 0, 0, 1, 0, 0],
  count = 6,
  pixel = 1,
): { color: string; d: string }[] {
  const { palette, labels } = quantized(rgba, width, height, count);
  const pixels = palette.map(() => 0);
  for (const label of labels) {
    if (label >= 0) {
      pixels[label] = (pixels[label] as number) + 1;
    }
  }
  return palette
    .map((color, label) => ({ color, label, pixels: pixels[label] as number }))
    .filter(
      ({ color: [r, g, b] }) => 0.299 * r + 0.587 * g + 0.114 * b < PAPER_GREY,
    )
    .sort((a, b) => b.pixels - a.pixels)
    .flatMap(({ color, label }) => {
      const mask = new Uint8Array(width * height);
      labels.forEach((each, at) => {
        mask[at] = each === label ? 1 : 0;
      });
      const loops = loopsOf(mask, width, height).filter(
        (loop) => Math.abs(turning(loop)) >= 2 * MIN_TRACE_PIXELS,
      );
      return loops.length === 0
        ? []
        : [
            {
              color: hex(color),
              d: pathOfLoops(
                loops,
                width,
                height,
                widthMm,
                heightMm,
                transform,
                pixel,
              ),
            },
          ];
    });
}

/**
 * The step that puts the drawings traced in colours from a picture right above it,
 * each filled in its colour without a stroke, in the process of its layer; null where
 * the picture is gone or nothing was traced. It also gives the ids of the drawings,
 * which become the selection.
 */
export function colorTracedEdit(
  document: Document,
  pictureId: Id,
  drawings: readonly { color: string; d: string }[],
  name: string,
): { label: string; operations: Operation[]; ids: Id[] } | null {
  const picture = document.objects[pictureId];
  const layer = document.layers.find((each) =>
    each.objects.includes(pictureId),
  );
  if (picture?.kind !== "image" || !layer || drawings.length === 0) {
    return null;
  }
  const ids: Id[] = [];
  // The ids taken: those of the document, by the record itself rather than a copy of
  // its 10,000 objects for each colour, and those of the step so far.
  const taken = Object.create(document.objects) as Record<Id, DrawObject>;
  const named = { ...document, objects: taken };
  const operations = drawings.map(({ color, d }, at): Operation => {
    // Each id new beside those taken before it in the same step.
    const id = newId(named, "path");
    taken[id] = picture;
    ids.push(id);
    return {
      type: "add-object",
      layer: layer.id,
      index: layer.objects.indexOf(pictureId) + 1 + at,
      object: {
        id,
        kind: "path",
        name: `${name} ${color}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: color, stroke: null, strokeWidth: 0 },
        process: null,
        ...(picture.group ? { group: picture.group } : {}),
        d,
      },
    };
  });
  return { label: `Trace ${picture.name} in colours`, operations, ids };
}

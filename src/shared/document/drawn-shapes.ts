/**
 * Shapes drawn as pictures, for what a machine makes only of a picture: the shades of a
 * layer that engraves in raster, which burn as deep as each colour is dark, and a
 * gradient that a printer prints. xTool Studio gives a path one colour and one depth, so
 * that such shapes go to it as pictures that look as the canvas shows them: filled by the
 * winding number, gradients and lines among them, each over those below it, and clear
 * where nothing is drawn. Shapes whose boxes overlap share a picture, so that a light one
 * still hides the dark one below it; those apart get one each, so that the laser doesn't
 * run over the space between them. Plain functions on pixels, without a window, so that
 * the thread of the work and the tests draw alike.
 */
import { encodePng } from "../png.ts";
import { engravingSize } from "./dither.ts";
import { polylines } from "./dxf.ts";
import { inverse } from "./glide.ts";
import {
  colorAt,
  type Gradient,
  type GradientGeometry,
  gradientGeometry,
} from "./gradient.ts";
import { dataUrlOf } from "./image.ts";
import type { DrawObject, Matrix, Picture } from "./model.ts";
import type { Point } from "./path-data.ts";
import { type Bounds, boundsOf, moved } from "./region.ts";
import { turningOf } from "./winding.ts";

/**
 * The pixels per mm of such a picture, 508 per inch, and the least of a large one, 305 per
 * inch, where the lasers engrave 10 to 14 lines per mm.
 */
export const DRAWN_PER_MM = 20;
export const LEAST_PER_MM = 12;

/** The pixels up to which a picture has the finest: beyond them it takes seconds to pack. */
const QUICK = 9_000_000;

/** The thinnest line that is drawn, in mm, about as wide as the beam, as a hairline has no width. */
export const THINNEST_LINE = 0.15;

/** How far the corner of a line reaches at most, in its widths, as the canvas draws it; a sharper one is cut off. */
const MITER = 4;

/** How many lines of points each row of pixels is measured by, across which its cover is exact. */
const ROWS = 4;

/** How many colours a gradient is drawn in. */
const SHADES = 256;

/** The colours of an area, and which of them lies at a point on the artboard. */
interface Paint {
  /** Red, green and blue of each colour, one after the other. */
  readonly colors: Uint8Array;
  readonly at: (x: number, y: number) => number;
}

/** An area to paint: its closed outlines in mm, filled by the winding number. */
interface Area {
  readonly loops: readonly (readonly Point[])[];
  readonly paint: Paint;
}

/** A shape as the areas that it covers, its fill below its line, and the box around them. */
interface Drawn {
  readonly shape: DrawObject;
  readonly areas: readonly Area[];
  readonly box: Bounds;
}

const channels = (color: string) =>
  [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));

const plain = (color: string): Paint => ({
  colors: new Uint8Array(channels(color)),
  at: () => 0,
});

/** The paint of a gradient, which runs in the coordinates of its shape. */
function gradientPaint(
  gradient: Gradient,
  geometry: GradientGeometry,
  transform: Matrix,
): Paint {
  const colors = new Uint8Array(
    Array.from({ length: SHADES }, (_, at) =>
      channels(colorAt(gradient, at / (SHADES - 1))),
    ).flat(),
  );
  // Back into the coordinates of the shape, for each pixel: in plain numbers, as a point
  // made for each of ten million of them takes a second.
  const [a, b, c, d, e, f] = inverse(transform);
  const along = (() => {
    if (geometry.kind === "radial") {
      const [cx, cy] = geometry.centre;
      return (x: number, y: number) =>
        Math.hypot(a * x + c * y + e - cx, b * x + d * y + f - cy) /
        geometry.radius;
    }
    const [x0, y0] = geometry.start;
    const [dx, dy] = [geometry.end[0] - x0, geometry.end[1] - y0];
    const whole = dx * dx + dy * dy;
    return (x: number, y: number) =>
      ((a * x + c * y + e - x0) * dx + (b * x + d * y + f - y0) * dy) / whole;
  })();
  return {
    colors,
    at: (x, y) =>
      Math.round(Math.min(1, Math.max(0, along(x, y))) * (SHADES - 1)),
  };
}

/** The outlines that together cover a line of a width through points, its corners sharp and its ends flat, each turned alike. */
function lineLoops(
  points: readonly Point[],
  closed: boolean,
  width: number,
): Point[][] {
  const half = width / 2;
  const corners = points.filter(([x, y], at) => {
    const [bx, by] = points[at - 1] ?? (closed ? (points.at(-1) as Point) : []);
    return x !== bx || y !== by;
  });
  // Points that all lie on one make no line.
  const count = corners.length < 2 ? 0 : corners.length - (closed ? 0 : 1);
  const corner = (at: number) => corners[at % corners.length] as Point;
  // How far each side reaches to its left, square to it.
  const aside = Array.from({ length: count }, (_, at): Point => {
    const [[x0, y0], [x1, y1]] = [corner(at), corner(at + 1)];
    const length = Math.hypot(x1 - x0, y1 - y0);
    return [(-(y1 - y0) / length) * half, ((x1 - x0) / length) * half];
  });
  const loops = aside.map(([nx, ny], at): Point[] => {
    const [[x0, y0], [x1, y1]] = [corner(at), corner(at + 1)];
    return [
      [x0 + nx, y0 + ny],
      [x1 + nx, y1 + ny],
      [x1 - nx, y1 - ny],
      [x0 - nx, y0 - ny],
    ];
  });
  // Each corner between two sides, on the side that they turn away from.
  for (let at = closed ? 0 : 1; at < count; at += 1) {
    const [ax, ay] = aside[(at + count - 1) % count] as Point;
    const [bx, by] = aside[at] as Point;
    const out = ax * by - ay * bx > 0 ? -1 : 1;
    const [x, y] = corner(at);
    // 1 for a side that goes straight on, 0 for one that turns back.
    const open = (1 + (ax * bx + ay * by) / (half * half)) / 2;
    loops.push([
      [x, y],
      [x + out * ax, y + out * ay],
      ...(open >= 1 / (MITER * MITER)
        ? [
            [
              x + (out * (ax + bx)) / (2 * open),
              y + (out * (ay + by)) / (2 * open),
            ] as Point,
          ]
        : []),
      [x + out * bx, y + out * by],
    ]);
  }
  return loops.map((loop) => (turningOf(loop) < 0 ? loop.reverse() : loop));
}

/** A shape as the areas that the canvas paints of it; null where it covers nothing. */
function drawn(shape: DrawObject): Drawn | null {
  const { transform, style } = shape;
  const lines = (polylines(shape) ?? []).map(({ points, closed }) => ({
    points: points.map((point): Point => moved(transform, point)),
    closed,
  }));
  const gradient = style.gradient ?? null;
  const geometry = gradient && gradientGeometry(shape, gradient);
  const areas: Area[] = [];
  if (style.fill !== null || geometry) {
    areas.push({
      loops: lines.map(({ points }) => points),
      paint:
        gradient && geometry
          ? gradientPaint(gradient, geometry, transform)
          : plain(style.fill as string),
    });
  }
  // A shape without a fill and a line is a black line, as every machine makes it.
  const line = style.stroke ?? (areas.length === 0 ? "#000000" : null);
  if (line) {
    const [a, b, c, d] = transform;
    const width = style.strokeWidth * Math.sqrt(Math.abs(a * d - b * c));
    areas.push({
      loops: lines.flatMap(({ points, closed }) =>
        lineLoops(points, closed, Math.max(width, THINNEST_LINE)),
      ),
      paint: plain(line),
    });
  }
  const box = boundsOf(areas.flatMap(({ loops }) => loops));
  return box && box.width > 0 && box.height > 0 ? { shape, areas, box } : null;
}

/** The pixels of a picture while it is painted, and the box in mm that they fill. */
interface Sheet {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
  readonly box: Bounds;
}

/** Paints an area over what the sheet holds, each pixel as far as the area covers it. */
function painted(sheet: Sheet, { loops, paint }: Area): void {
  const { width, height, rgba, box } = sheet;
  const [across, down] = [width / box.width, height / box.height];
  // The sides of the outlines in pixels, by where they begin from the top.
  const sides = loops
    .flatMap((loop) =>
      loop.map(([x, y], at) => {
        const [nx, ny] = loop[(at + 1) % loop.length] as Point;
        const from = [(x - box.x) * across, (y - box.y) * down] as const;
        const to = [(nx - box.x) * across, (ny - box.y) * down] as const;
        const [high, low] = from[1] < to[1] ? [from, to] : [to, from];
        return {
          top: high[1],
          bottom: low[1],
          x: high[0],
          slope: (low[0] - high[0]) / (low[1] - high[1]),
          way: from[1] < to[1] ? 1 : -1,
        };
      }),
    )
    .filter(({ top, bottom }) => top < bottom)
    .sort((one, two) => one.top - two.top);
  // How much of each pixel of a row is covered: at the ends of a run, and between them.
  const ends = new Float64Array(width + 1);
  const runs = new Float64Array(width + 2);
  // The pixels of the row that the area reaches, the only ones to look at.
  let [left, right] = [width, 0];
  const cover = (from: number, to: number) => {
    const [low, high] = [from, to].map((x) =>
      Math.min(width, Math.max(0, x)),
    ) as [number, number];
    const [first, last] = [Math.floor(low), Math.floor(high)];
    left = Math.min(left, first);
    right = Math.max(right, Math.min(width, last + 1));
    if (first === last) {
      ends[first] = (ends[first] as number) + high - low;
      return;
    }
    ends[first] = (ends[first] as number) + first + 1 - low;
    ends[last] = (ends[last] as number) + high - last;
    runs[first + 1] = (runs[first + 1] as number) + 1;
    runs[last] = (runs[last] as number) - 1;
  };
  let next = 0;
  let active: typeof sides = [];
  let row = Math.floor(sides[0]?.top ?? height);
  for (; row < height && active.length + sides.length > next; row += 1) {
    for (let part = 0; part < ROWS; part += 1) {
      const y = row + (part + 0.5) / ROWS;
      active = active.filter(({ bottom }) => bottom > y);
      for (; next < sides.length; next += 1) {
        const side = sides[next] as (typeof sides)[number];
        if (side.top > y) {
          break;
        }
        if (side.bottom > y) {
          active.push(side);
        }
      }
      const crossed = active
        .map(({ x, slope, top, way }) => ({ x: x + slope * (y - top), way }))
        .sort((one, two) => one.x - two.x);
      let winding = 0;
      let from = 0;
      for (const { x, way } of crossed) {
        if (winding === 0) {
          from = x;
        }
        winding += way;
        if (winding === 0) {
          cover(from, x);
        }
      }
    }
    let run = 0;
    for (let column = left; column < right; column += 1) {
      run += runs[column] as number;
      const share = Math.min(1, (run + (ends[column] as number)) / ROWS);
      if (share > 0) {
        const color =
          3 *
          paint.at(box.x + (column + 0.5) / across, box.y + (row + 0.5) / down);
        const at = (row * width + column) * 4;
        // Over what lies there, as far as the area leaves it open.
        const under =
          share < 1 ? ((rgba[at + 3] as number) / 255) * (1 - share) : 0;
        const whole = share + under;
        for (let channel = 0; channel < 3; channel += 1) {
          rgba[at + channel] = Math.round(
            ((paint.colors[color + channel] as number) * share +
              (rgba[at + channel] as number) * under) /
              whole,
          );
        }
        rgba[at + 3] = Math.round(whole * 255);
      }
    }
    ends.fill(0, left, right + 1);
    runs.fill(0, left, right + 1);
    [left, right] = [width, 0];
  }
}

/** Whether two boxes overlap. */
const overlap = (one: Bounds, two: Bounds) =>
  one.x < two.x + two.width &&
  two.x < one.x + one.width &&
  one.y < two.y + two.height &&
  two.y < one.y + one.height;

/** The box around two. */
function around(one: Bounds, two: Bounds): Bounds {
  const [x, y] = [Math.min(one.x, two.x), Math.min(one.y, two.y)];
  return {
    x,
    y,
    width: Math.max(one.x + one.width, two.x + two.width) - x,
    height: Math.max(one.y + one.height, two.y + two.height) - y,
  };
}

/** The shapes in groups whose boxes don't overlap, each from the bottom up, the groups by their lowest shape. */
function together(
  shapes: readonly Drawn[],
): { readonly box: Bounds; readonly shapes: readonly Drawn[] }[] {
  let groups: { box: Bounds; shapes: readonly Drawn[] }[] = [];
  for (const shape of shapes) {
    let joined = { box: shape.box, shapes: [shape] as readonly Drawn[] };
    // A group that grows may reach the next one.
    for (;;) {
      const hit = groups.filter(({ box }) => overlap(box, joined.box));
      if (hit.length === 0) {
        break;
      }
      groups = groups.filter((group) => !hit.includes(group));
      joined = {
        box: hit.map(({ box }) => box).reduce(around, joined.box),
        shapes: [...hit.flatMap((group) => group.shapes), ...joined.shapes],
      };
    }
    groups.push(joined);
  }
  const place = new Map(shapes.map((shape, at) => [shape, at]));
  const at = (shape: Drawn) => place.get(shape) as number;
  return groups
    .map(({ box, shapes: inside }) => ({
      box,
      shapes: [...inside].sort((one, two) => at(one) - at(two)),
    }))
    .sort(
      (one, two) => at(one.shapes[0] as Drawn) - at(two.shapes[0] as Drawn),
    );
}

/**
 * Shapes of a layer, from the bottom up, as pictures where the shapes lie: those that
 * overlap in one, under the id and the name of the lowest with how many more it holds;
 * and the shapes that cover nothing, such as a text without its outline.
 */
export function drawnPictures(shapes: readonly DrawObject[]): {
  readonly pictures: Picture[];
  readonly empty: DrawObject[];
} {
  const areas = shapes.map(drawn);
  const pictures = together(areas.filter((each) => each !== null)).map(
    ({ box, shapes: inside }): Picture => {
      const quick = Math.sqrt(QUICK / (box.width * box.height));
      const size = engravingSize(
        box.width,
        box.height,
        Math.max(LEAST_PER_MM, Math.min(DRAWN_PER_MM, quick)),
      );
      const rgba = new Uint8Array(size.width * size.height * 4);
      for (const area of inside.flatMap((each) => each.areas)) {
        painted({ ...size, rgba, box }, area);
      }
      const { shape } = inside[0] as Drawn;
      return {
        id: shape.id,
        kind: "image",
        name: `${shape.name}${inside.length > 1 ? ` +${inside.length - 1}` : ""}`,
        transform: [1, 0, 0, 1, box.x, box.y],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: shape.process,
        width: box.width,
        height: box.height,
        src: dataUrlOf(encodePng({ ...size, rgba }), "image/png"),
      };
    },
  );
  return { pictures, empty: shapes.filter((_, at) => areas[at] === null) };
}

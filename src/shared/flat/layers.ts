/**
 * A body that is no board, such as a vase or an animal, as layers of the sheet that lie on
 * each other: a cut through the middle of each, along the way that leaves the least steps
 * on its faces. A cut can give several parts, as the legs of an animal. Plain functions,
 * for the thread of the work and the tests alike.
 */
import { inZone } from "../document/bed.ts";
import { fewerLines } from "../document/fewer-lines.ts";
import type { Point } from "../document/path-data.ts";
import {
  type Bounds,
  boundsOf,
  type Piece,
  piecesOf,
} from "../document/region.ts";
import { dot, type Vec3 } from "../papercraft/mesh.ts";
import type { Body } from "./bodies.ts";
import { areaWithin, planeAlong, waysOf } from "./plates.ts";
import { areaOf, type Plane, sectionOf } from "./section.ts";

/** A layer of a body. */
export interface Slice {
  /** Which one it is from the bottom up, counted from 0. */
  readonly at: number;
  /** Its parts, x to the right and y up on the plane. */
  readonly pieces: readonly Piece[];
}

/** A body in layers. */
export interface Sliced {
  /** The plane of each layer, its normal the way up through them. */
  readonly plane: Plane;
  /** How high the lowest face of the body lies along the normal, in mm. */
  readonly low: number;
  /** How high the body is along the normal, in mm. */
  readonly height: number;
  readonly slices: readonly Slice[];
  /** How many layers it takes, those without a part that holds counted too. */
  readonly count: number;
  /** How many parts were too small to cut. */
  readonly small: number;
}

/** The most layers that a body is cut into. */
export const MOST_LAYERS = 400;

/** The least part of a layer that is cut, in mm². */
export const LEAST_PIECE = 9;

/** How far a point of a layer may lie off the fewer lines that take its place, in mm: far finer than a laser cuts. */
const FEWER = 0.01;

/** The ways that a body may be cut into layers besides those of its own faces: the axes, the way up first. */
const AXES: readonly Vec3[] = [
  [0, 0, 1],
  [1, 0, 0],
  [0, 1, 0],
];

/** The area of the steps that layers across a way leave on the faces of a body, in mm². */
function stepsAlong(body: Body, way: Vec3): number {
  return body.normals.reduce((sum, normal, at) => {
    const lean = Math.abs(dot(normal, way));
    // A face that lies flat on a layer, or upright on its edge, leaves none.
    return lean > 0.999 || lean < 0.001
      ? sum
      : sum + lean * (body.areas[at] as number);
  }, 0);
}

/** How far a body reaches along a way: its least and its most, in mm. */
export function reachOf(body: Body, way: Vec3): readonly [number, number] {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const point of body.points) {
    const at = dot(point, way);
    low = Math.min(low, at);
    high = Math.max(high, at);
  }
  return [low, high];
}

/** How much less than the best so far another way costs to take its place. */
const CLEARLY = 0.7;

/** What each layer costs besides its steps: this share of the surface of the body. */
const LAYER_COST = 0.02;

/**
 * The way across the layers of a body that leaves the least steps on it with few layers
 * of few parts, as a ring lies flat; the way up unless another is clearly better.
 */
export function layerWay(body: Body): Vec3 {
  const whole = body.areas.reduce((sum, area) => sum + area, 0);
  return [...AXES, ...waysOf(body)].reduce(
    (best, way) => {
      const [low, high] = reachOf(body, way);
      const plane = planeAlong(way);
      // How many parts a layer gives, by a few of them.
      const parts = [0.25, 0.5, 0.75].reduce(
        (sum, part) =>
          sum +
          sectionOf(body, plane, low + (high - low) * part).filter(
            (loop) => areaOf(loop) > 0,
          ).length,
        0,
      );
      const cost =
        (stepsAlong(body, way) + whole * LAYER_COST) *
        Math.sqrt((high - low) * Math.max(1, parts / 3));
      return cost < best.cost * CLEARLY ? { way, cost } : best;
    },
    { way: AXES[0] as Vec3, cost: Number.POSITIVE_INFINITY },
  ).way;
}

/** A closed line with fewer points, none of them farther off it than a laser sees. */
export function fewerPoints(loop: readonly Point[]): Point[] {
  return fewerLines(
    { anchors: loop.map((at) => ({ at })), closed: true },
    FEWER,
  ).anchors.map(({ at }) => at);
}

/** How many layers of a thickness a body takes along a way. */
export function layersAlong(body: Body, way: Vec3, thickness: number): number {
  const [low, high] = reachOf(body, way);
  return Math.max(1, Math.round((high - low) / thickness));
}

/** A body cut into layers of a thickness across a way. */
export function slicedAlong(body: Body, way: Vec3, thickness: number): Sliced {
  const [low, high] = reachOf(body, way);
  const count = layersAlong(body, way, thickness);
  const plane = planeAlong(way);
  const slices: Slice[] = [];
  let small = 0;
  for (let at = 0; at < count; at += 1) {
    const cut = sectionOf(
      body,
      plane,
      low + ((at + 0.5) * (high - low)) / count,
    ).map(fewerPoints);
    // A hole too small to fall out stays shut as well.
    const loops = cut.filter((loop) => {
      const area = areaOf(loop);
      small += area > 0 && area < LEAST_PIECE ? 1 : 0;
      return Math.abs(area) >= (area > 0 ? LEAST_PIECE : 1);
    });
    const pieces = piecesOf(loops);
    if (pieces.length > 0) {
      slices.push({ at, pieces });
    }
  }
  return { plane, low, height: high - low, slices, count, small };
}

/** How far a line keeps from the edge of its layer, in mm: nearer it would only blur the cut. */
const CLEAR = 0.3;

/** The parts of closed lines that run inside an area, as open lines: where the next layer stands on this one. */
export function linesWithin(
  lines: readonly (readonly Point[])[],
  area: readonly (readonly Point[])[],
): Point[][] {
  const edges = area.flatMap((loop) =>
    loop.map(
      (from, at) => [from, loop[(at + 1) % loop.length] as Point] as const,
    ),
  );
  const within: Point[][] = [];
  for (const loop of lines) {
    let run: Point[] = [];
    const runs: Point[][] = [];
    const end = () => {
      if (run.length > 1) {
        runs.push(run);
      }
      run = [];
    };
    loop.forEach((from, at) => {
      const to = loop[(at + 1) % loop.length] as Point;
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      // Where the edges of the area cross the line, by how far along it they do.
      const stops = [0, 1];
      for (const [a, b] of edges) {
        const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
        const over = dx * ey - dy * ex;
        if (over !== 0) {
          const [ax, ay] = [a[0] - from[0], a[1] - from[1]];
          const along = (ax * ey - ay * ex) / over;
          const across = (ax * dy - ay * dx) / over;
          if (along > 0 && along < 1 && across >= 0 && across <= 1) {
            stops.push(along);
          }
        }
      }
      stops.sort((a, b) => a - b);
      const point = (along: number): Point => [
        from[0] + dx * along,
        from[1] + dy * along,
      ];
      for (let stop = 0; stop + 1 < stops.length; stop += 1) {
        const [a, b] = [stops[stop] as number, stops[stop + 1] as number];
        const middle = point((a + b) / 2);
        if (
          inZone(area, middle) &&
          edges.every(([c, d]) => fromLine(middle, c, d) >= CLEAR)
        ) {
          run.push(...(run.length === 0 ? [point(a)] : []), point(b));
        } else {
          end();
        }
      }
    });
    // A line that runs inside from end to end is closed; one cut at its start is one line.
    const first = runs[0];
    const [start] = loop as [Point];
    if (
      run.length > 1 &&
      first?.[0]?.[0] === start[0] &&
      first[0][1] === start[1]
    ) {
      runs[0] = [...run, ...first.slice(1)];
    } else {
      end();
    }
    within.push(...runs);
  }
  return within;
}

/** Holes for pins that run through the layers of a body, where each of them has room. */
export interface Pins {
  /** The middle of each hole, on the plane. */
  readonly at: readonly Point[];
  readonly diameter: number;
}

/** How many places along the longer side of a layer are tried for a pin. */
const PIN_PLACES = 48;

/**
 * Two places, as far apart as may be, where a pin of a diameter runs through every one of
 * a few layers with as much wood round it as it is thick; one where there is room for no
 * second, none where there is no room.
 */
export function pinPlaces(
  layers: readonly (readonly (readonly Point[])[])[],
  diameter: number,
): Point[] {
  const box = boundsOf(layers[0] as readonly (readonly Point[])[]) as Bounds;
  const step = Math.max(box.width, box.height) / PIN_PLACES;
  const free = diameter * 1.5;
  const room = (point: Point) =>
    layers.every(
      (loops) =>
        inZone(loops, point) &&
        loops.every((loop) =>
          loop.every((from, at) => {
            const to = loop[(at + 1) % loop.length] as Point;
            return fromLine(point, from, to) >= free;
          }),
        ),
    );
  const places: Point[] = [];
  for (let y = box.y + step / 2; y < box.y + box.height; y += step) {
    for (let x = box.x + step / 2; x < box.x + box.width; x += step) {
      if (room([x, y])) {
        places.push([x, y]);
      }
    }
  }
  const [any] = places;
  if (!any) {
    return [];
  }
  const farthest = (from: Point) =>
    places.reduce((best, place) =>
      Math.hypot(place[0] - from[0], place[1] - from[1]) >
      Math.hypot(best[0] - from[0], best[1] - from[1])
        ? place
        : best,
    );
  const first = farthest(any);
  const second = farthest(first);
  return Math.hypot(first[0] - second[0], first[1] - second[1]) >= diameter * 3
    ? [first, second]
    : [places[Math.floor(places.length / 2)] as Point];
}

/** How far a point lies from a stretch of a line, in mm. */
function fromLine([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const [dx, dy] = [bx - ax, by - ay];
  const long = dx * dx + dy * dy;
  const along = Math.max(
    0,
    Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long),
  );
  return Math.hypot(x - ax - dx * along, y - ay - dy * along);
}

/** The most that a rod is across, in mm². */
const ROD_AREA = 400;

/** How many times as long as it is across a rod is at least. */
const ROD_LONG = 4;

/**
 * A body that is a rod, such as an axle or a leg, which one buys rather than cuts: how
 * long it is and how wide, in mm; null for any other.
 */
export function rodOf(
  body: Body,
): { readonly long: number; readonly wide: number } | null {
  const candidates = [layerWay(body), ...AXES, ...waysOf(body)];
  for (const way of candidates) {
    const [low, high] = reachOf(body, way);
    const long = high - low;
    // One much thicker than a rod is told by its volume alone, without a cut.
    if (body.volume > ROD_AREA * long * 1.1) {
      continue;
    }
    const cut = sectionOf(body, planeAlong(way), (low + high) / 2);
    const area = areaWithin(cut);
    const box = boundsOf(cut);
    if (
      box &&
      area > 0 &&
      area <= ROD_AREA &&
      long >= ROD_LONG * Math.max(box.width, box.height) &&
      Math.abs((area * long) / body.volume - 1) < 0.1
    ) {
      return { long, wide: Math.max(box.width, box.height) };
    }
  }
  return null;
}

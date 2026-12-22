/**
 * The boards of a model of 3D: which of its bodies a laser cuts out of a sheet as they
 * are, how thick each is, and its outline with its holes. A body is a board where its
 * cut halfway through its thickness, as thick as it is, holds as much material as the
 * body itself; what differs, such as a pocket or raised letters, is told apart as areas
 * of its two faces. Plain functions, for the thread of the work and the tests alike.
 */
import type { Point } from "../document/path-data.ts";
import {
  cross,
  dot,
  FLAT,
  times,
  unit,
  type Vec3,
} from "../papercraft/mesh.ts";
import type { Body } from "./bodies.ts";
import {
  areaOf,
  onPlane,
  type Plane,
  sectionOf,
  straightened,
} from "./section.ts";

/** An area of a face of a board that lies deeper than the face, or higher. */
export interface Relief {
  /** How deep it lies in the material, in mm; less than 0 where it stands out. */
  readonly depth: number;
  /** Its closed lines, x to the right and y up on the plane of the board. */
  readonly loops: readonly (readonly Point[])[];
}

/** A body as a board: what a plane along it cuts, and how thick it is. */
export interface Board {
  /** The plane along the board, its normal the way that the laser side faces. */
  readonly plane: Plane;
  /** How high its laser side lies along the normal, in mm. */
  readonly high: number;
  readonly thickness: number;
  /** Its outline and its holes, x to the right and y up on the plane. */
  readonly loops: readonly (readonly Point[])[];
  /** What lies deeper or higher on its laser side. */
  readonly front: readonly Relief[];
  /** What lies deeper or higher on its back, as the plane shows it, seen through the board. */
  readonly back: readonly Relief[];
  /**
   * The closed lines of its laser side and of its back, where it is one of several in one
   * body: only where both lie is it the board's own, the rest being what its plane cuts of
   * the others.
   */
  readonly faces?: readonly [
    readonly (readonly Point[])[],
    readonly (readonly Point[])[],
  ];
  /**
   * Of a board that takes another sheet, which of what its plane holds is its own, and the
   * lines where that changes (resheet.ts).
   */
  readonly own?: {
    readonly at: (point: Point) => boolean;
    readonly lines: readonly (readonly Point[])[];
  };
  /** Whether its edges lean or are rounded in the model, where the laser cuts them upright. */
  readonly slanted: boolean;
}

/** How far the volume of a body may stray from that of a board of its outline. */
const FIT = 0.15;

/** How far a face may lean off upright and still be the edge of a board, as the sine of the angle. */
const UPRIGHT = 0.02;

/** How much of its faces lean where the edges of a board count as slanted, of its area. */
const LEANING = 0.01;

/** How thick a body may be at most to be a board without others as thick, of the root of its area. */
export const THIN = 0.35;

/** How far something on a face may stand out for the body to be a board that carries it, of its thickness. */
const RAISED = 0.75;

/** The thickest board that is one for its shape alone, in mm: a thicker one is a block. */
export const MOST_BOARD = 25;

/** How far two boards may differ in thickness and still be of one sheet, in mm. */
export const SAME_THICKNESS = 0.05;

/** Whether a board is as thick as another. */
export function isAsThick(one: number, other: number): boolean {
  return Math.abs(one - other) <= SAME_THICKNESS;
}

/** How many directions of a body its faces are tried along, the largest first. */
const MOST_WAYS = 6;

/** How far apart two faces may lie along a direction and still be one level, in mm. */
const LEVEL = 0.005;

/** The directions of each body, which several questions about it ask for. */
const ways = new WeakMap<Body, Vec3[]>();

/** The directions of the faces of a body, those that hold most of its surface first. */
export function waysOf(body: Body): Vec3[] {
  let known = ways.get(body);
  if (!known) {
    known = findWays(body);
    ways.set(body, known);
  }
  return known;
}

function findWays(body: Body): Vec3[] {
  const found = new Map<
    number,
    { x: number; y: number; z: number; area: number }
  >();
  for (let at = 0; at < body.normals.length; at += 1) {
    const [a, b, c] = body.normals[at] as Vec3;
    // Both sides of a board count for one direction, whose first number of any size is positive.
    const lead = Math.abs(a) > 1e-3 ? a : Math.abs(b) > 1e-3 ? b : c;
    const area = (body.areas[at] as number) * (lead < 0 ? -1 : 1);
    const step = (value: number) =>
      Math.round((lead < 0 ? -value : value) * 500) + 500;
    const key = (step(a) * 1001 + step(b)) * 1001 + step(c);
    const way = found.get(key) ?? { x: 0, y: 0, z: 0, area: 0 };
    way.x += a * area;
    way.y += b * area;
    way.z += c * area;
    way.area += Math.abs(area);
    found.set(key, way);
  }
  const kept: Vec3[] = [];
  for (const { x, y, z } of [...found.values()].sort(
    (one, other) => other.area - one.area,
  )) {
    const way = unit([x, y, z]);
    // Two sides of one board can fall into two steps beside each other.
    if (!kept.some((each) => Math.abs(dot(each, way)) > FLAT)) {
      kept.push(way);
    }
    if (kept.length === MOST_WAYS) {
      break;
    }
  }
  return kept;
}

/** The flat faces of a body that look one way, by how high they lie along it. */
export interface Level {
  readonly height: number;
  readonly area: number;
  readonly triangles: readonly number[];
}

export function levelsOf(body: Body, way: Vec3, facing: 1 | -1): Level[] {
  const flat: { at: number; height: number; area: number }[] = [];
  for (let at = 0; at < body.triangles.length; at += 1) {
    if (dot(body.normals[at] as Vec3, way) * facing > FLAT) {
      const [corner] = body.triangles[at] as readonly [number, number, number];
      flat.push({
        at,
        height: dot(body.points[corner] as Vec3, way),
        area: body.areas[at] as number,
      });
    }
  }
  flat.sort((a, b) => a.height - b.height);
  const levels: { height: number; area: number; triangles: number[] }[] = [];
  for (const { at, height, area } of flat) {
    const last = levels.at(-1);
    if (last && height - last.height <= LEVEL) {
      last.area += area;
      last.triangles.push(at);
    } else {
      levels.push({ height, area, triangles: [at] });
    }
  }
  return levels;
}

/** The closed lines round a few triangles of a body that lie in one plane. */
export function rimOf(
  body: Body,
  triangles: readonly number[],
  plane: Plane,
): Point[][] {
  const sides = new Map<string, readonly [number, number]>();
  for (const at of triangles) {
    const triangle = body.triangles[at] as readonly [number, number, number];
    triangle.forEach((a, side) => {
      const b = triangle[(side + 1) % 3] as number;
      if (!sides.delete(`${b} ${a}`)) {
        sides.set(`${a} ${b}`, [a, b]);
      }
    });
  }
  const next = new Map<number, number[]>();
  for (const [a, b] of sides.values()) {
    next.set(a, [...(next.get(a) ?? []), b]);
  }
  const loops: Point[][] = [];
  for (const start of [...next.keys()]) {
    const loop: Point[] = [];
    let at = start;
    for (
      let to = next.get(at)?.pop();
      to !== undefined;
      to = next.get(at)?.pop()
    ) {
      loop.push(onPlane(plane, body.points[at] as Vec3));
      at = to;
    }
    const line = straightened(loop);
    if (line.length > 2) {
      loops.push(line);
    }
  }
  return loops;
}

/** The level with the most area. */
function largest(levels: readonly Level[]): Level | undefined {
  return levels.reduce<Level | undefined>(
    (best, level) => (best && best.area >= level.area ? best : level),
    undefined,
  );
}

/** Any two directions of a plane, by its normal alone. */
export function planeAlong(normal: Vec3): Plane {
  const up: Vec3 = Math.abs(normal[2]) > 0.7 ? [0, 1, 0] : [0, 0, 1];
  const x = unit(cross(up, normal));
  return { x, y: cross(normal, x), normal };
}

/** The area within an outline and its holes, in mm². */
export function areaWithin(loops: readonly (readonly Point[])[]): number {
  return loops.reduce((sum, loop) => sum + areaOf(loop), 0);
}

/** A body as a board that lies along a direction; null where it is none that way. */
export function boardAlong(body: Body, way: Vec3): Board | null {
  const tops = levelsOf(body, way, 1);
  const bottoms = levelsOf(body, way, -1);
  const [top, bottom] = [largest(tops), largest(bottoms)];
  if (!(top && bottom)) {
    return null;
  }
  const thickness = top.height - bottom.height;
  if (thickness <= LEVEL) {
    return null;
  }
  const plane = planeAlong(way);
  const reliefs = (levels: readonly Level[], face: number, facing: 1 | -1) =>
    levels.flatMap((level): Relief[] => {
      const depth = (face - level.height) * facing;
      return Math.abs(depth) <= LEVEL
        ? []
        : [{ depth, loops: rimOf(body, level.triangles, plane) }];
    });
  const front = reliefs(tops, top.height, 1);
  const back = reliefs(bottoms, bottom.height, -1);
  if ([...front, ...back].some(({ depth }) => depth < -thickness * RAISED)) {
    return null;
  }
  // A pocket that reaches past the middle is a hole there: the fullest of three cuts is
  // the board that the pockets are cut into.
  const cuts = (front.length + back.length > 0 ? [0.5, 0.25, 0.75] : [0.5]).map(
    (part) => sectionOf(body, plane, bottom.height + thickness * part),
  );
  const loops = cuts.reduce((best, cut) =>
    areaWithin(cut) > areaWithin(best) * (1 + 1e-9) ? cut : best,
  );
  const inside = (list: readonly Relief[]) =>
    list.reduce(
      (sum, { depth, loops: rim }) => sum + depth * Math.abs(areaWithin(rim)),
      0,
    );
  const volume = areaWithin(loops) * thickness - inside(front) - inside(back);
  if (Math.abs(volume / body.volume - 1) > FIT) {
    return null;
  }
  // How much of its surface neither lies along the board nor stands upright on it.
  const leaning = body.normals.reduce((sum, normal, at) => {
    const lean = Math.abs(dot(normal, way));
    return lean > UPRIGHT && lean < FLAT
      ? sum + (body.areas[at] as number)
      : sum;
  }, 0);
  return {
    plane,
    high: top.height,
    thickness,
    loops,
    front,
    back,
    slanted: leaning > LEANING * areaWithin(loops),
  };
}

/** The ways that a body is a board, the thinnest first. */
export function boardsOf(body: Body): Board[] {
  return waysOf(body)
    .flatMap((way) => {
      const board = boardAlong(body, way);
      return board ? [board] : [];
    })
    .sort((a, b) => a.thickness - b.thickness);
}

/** Whether a board is one for its shape alone, much wider than it is thick. */
export function thin(board: Board): boolean {
  return (
    board.thickness <= MOST_BOARD &&
    board.thickness <= THIN * Math.sqrt(areaWithin(board.loops))
  );
}

/**
 * The thickness of the sheet that most of a model is cut from, in mm, by the area of the
 * boards of each thickness; null where none of its bodies is a board.
 */
export function sheetOf(boards: readonly (readonly Board[])[]): number | null {
  const areas = new Map<number, number>();
  for (const ways of boards) {
    const board = ways.find(thin);
    if (board) {
      const key =
        [...areas.keys()].find(
          (each) => Math.abs(each - board.thickness) <= SAME_THICKNESS,
        ) ?? board.thickness;
      areas.set(key, (areas.get(key) ?? 0) + areaWithin(board.loops));
    }
  }
  const [best] = [...areas].sort((a, b) => b[1] - a[1]);
  return best ? Math.round(best[0] * 1000) / 1000 : null;
}

/**
 * The way that a body is cut out of a sheet: the one as thick as the sheet that most of
 * the model is of, as a small peg can be a board three ways, else the thinnest that is
 * a board for its shape; null for a block.
 */
export function boardOf(
  boards: readonly Board[],
  sheet: number | null,
): Board | null {
  return (
    boards.find(
      (board) =>
        sheet !== null && Math.abs(board.thickness - sheet) <= SAME_THICKNESS,
    ) ??
    boards.find(thin) ??
    null
  );
}

/** The board so many times as large. */
export function enlarged(board: Board, factor: number): Board {
  const grown = (loops: readonly (readonly Point[])[]) =>
    loops.map((loop) => loop.map(([x, y]): Point => [x * factor, y * factor]));
  const reliefs = (list: readonly Relief[]) =>
    list.map(({ depth, loops }) => ({
      depth: depth * factor,
      loops: grown(loops),
    }));
  return {
    ...board,
    high: board.high * factor,
    thickness: board.thickness * factor,
    loops: grown(board.loops),
    front: reliefs(board.front),
    back: reliefs(board.back),
    ...(board.faces
      ? { faces: [grown(board.faces[0]), grown(board.faces[1])] as const }
      : {}),
  };
}

/** The board with its laser side on the other face. */
export function turnedOver(board: Board): Board {
  const { x, y, normal } = board.plane;
  // Turned about its y, so that what was up stays up.
  const mirror = (loops: readonly (readonly Point[])[]) =>
    loops.map((loop) => [...loop].reverse().map(([a, b]): Point => [-a, b]));
  const mirrored = (list: readonly Relief[]) =>
    list.map(({ depth, loops }) => ({ depth, loops: mirror(loops) }));
  return {
    ...board,
    plane: { x: times(x, -1), y, normal: times(normal, -1) },
    high: board.thickness - board.high,
    loops: mirror(board.loops),
    front: mirrored(board.back),
    back: mirrored(board.front),
  };
}

/**
 * A piece of boards as the chat describes it: each board by its outline as one sees it
 * from the top, the front or the side and where it lies, or by its corners in space where
 * it leans. They become a model of 3D, a closed body for each, as a file of a CAD app has
 * them, which kit.ts takes apart into parts with fingers, tabs and slots where the boards
 * run into each other. So whoever describes a birdhouse says where its boards are and
 * never draws a joint. Plain functions, for the main process and the tests alike.
 */
import { Earcut } from "three/src/extras/Earcut.js";
import type { Mesh, MeshObject } from "../crystal/mesh.ts";
import { inZone } from "../document/bed.ts";
import { DocumentError } from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import { outlinesOfData } from "../document/region.ts";
import {
  cross,
  dot,
  minus,
  plus,
  times,
  unit,
  type Vec3,
} from "../papercraft/mesh.ts";
import { areaOf, straightened } from "./section.ts";

/** How one looks at a board as one draws it. */
export const VIEWS = ["top", "front", "side"] as const;
export type View = (typeof VIEWS)[number];

/** A board of a piece, in mm: x to the right, y to the back, z up. */
export interface DescribedBoard {
  readonly name: string;
  /** How one looks at it: from the top across x and up y, from the front across x and up z, from the side across y and up z. */
  readonly seen?: View | undefined;
  /** A rectangle in that view: its lowest corner across and up, then its highest. */
  readonly rect?: readonly [number, number, number, number] | undefined;
  /** Any outline in that view as the data of an SVG path that goes up with its second numbers, holes in it as further lines. */
  readonly path?: string | undefined;
  /** Round holes in that view: across, up and how wide. */
  readonly holes?: readonly (readonly [number, number, number])[] | undefined;
  /** Where its near face lies: the lower one in z, the front one in y, the left one in x; a board for each. */
  readonly at?: readonly number[] | undefined;
  /** The corners of its lower face in space, in their order, for a board that leans. */
  readonly corners?: readonly Vec3[] | undefined;
  /** How thick it is; as the sheet unless given. */
  readonly thickness?: number | undefined;
}

/** The most boards that a piece is described by, copies counted. */
export const MOST_BOARDS = 200;

/** The least area of a board, in mm². */
const LEAST_AREA = 4;

/** How far a corner of a board that leans may lie off its face, in mm. */
const FLAT = 0.1;

/** How long the short lines of a round hole are at most, as an angle, in radians. */
const ROUND = Math.PI / 36;

/** Where a board lies: a point of its near face, the directions across and up on it, and the way that it is thick. */
interface Frame {
  readonly origin: Vec3;
  readonly across: Vec3;
  readonly up: Vec3;
  readonly deep: Vec3;
}

const SEEN: Readonly<Record<View, Omit<Frame, "origin">>> = {
  top: { across: [1, 0, 0], up: [0, 1, 0], deep: [0, 0, 1] },
  front: { across: [1, 0, 0], up: [0, 0, 1], deep: [0, 1, 0] },
  side: { across: [0, 1, 0], up: [0, 0, 1], deep: [1, 0, 0] },
};

/** A closed line that runs anticlockwise or clockwise as asked. */
function turning(loop: readonly Point[], anticlockwise: boolean): Point[] {
  return areaOf(loop) > 0 === anticlockwise ? [...loop] : loop.toReversed();
}

/** The outline of a board in its view, then its holes; a DocumentError where it is none. */
function loopsOf({ name, rect, path, holes }: DescribedBoard): Point[][] {
  if ((rect === undefined) === (path === undefined)) {
    throw new DocumentError(
      `${name} takes either rect or path for its outline, or corners alone.`,
    );
  }
  const drawn = rect
    ? [
        [
          [rect[0], rect[1]],
          [rect[2], rect[1]],
          [rect[2], rect[3]],
          [rect[0], rect[3]],
        ] satisfies Point[],
      ]
    : outlinesOfData(path as string, undefined, true).loops;
  const loops = drawn
    .map(straightened)
    .sort((a, b) => Math.abs(areaOf(b)) - Math.abs(areaOf(a)));
  const [outline, ...inner] = loops;
  if (!outline || Math.abs(areaOf(outline)) < LEAST_AREA) {
    throw new DocumentError(
      `The outline of ${name} holds nothing: rect gives its lowest corner, then its highest, and a path closes round it.`,
    );
  }
  const round = (holes ?? []).map(([x, y, wide]): Point[] =>
    Array.from({ length: Math.ceil((2 * Math.PI) / ROUND) }, (_, at) => [
      x + (Math.cos(at * ROUND) * wide) / 2,
      y + (Math.sin(at * ROUND) * wide) / 2,
    ]),
  );
  for (const hole of [...inner, ...round]) {
    if (!hole.every((point) => inZone([outline], point))) {
      throw new DocumentError(
        `A hole of ${name} reaches beyond its outline, or the path has two outlines: give each board by itself.`,
      );
    }
  }
  return [
    turning(outline, true),
    ...[...inner, ...round].map((hole) => turning(hole, false)),
  ];
}

/** Where a board that leans lies by the corners of its lower face, and its outline there. */
function leaning(
  name: string,
  corners: readonly Vec3[],
): { frame: Frame; loops: Point[][] } {
  const origin = corners[0] as Vec3;
  // The normal of the whole polygon, whichever of its corners lie on one line.
  const sum = corners.reduce<Vec3>(
    (all, corner, at) =>
      plus(
        all,
        cross(
          minus(corner, origin),
          minus(corners[(at + 1) % corners.length] as Vec3, origin),
        ),
      ),
    [0, 0, 0],
  );
  if (Math.hypot(...sum) / 2 < LEAST_AREA) {
    throw new DocumentError(
      `The corners of ${name} hold nothing: give those of its lower face in their order round it.`,
    );
  }
  const normal = unit(sum);
  // It is thick upward; one that stands upright to the back, or else to the right.
  const lead = normal.toReversed().find((value) => Math.abs(value) > 1e-6);
  const deep = (lead as number) < 0 ? times(normal, -1) : normal;
  const off = Math.max(
    ...corners.map((corner) => Math.abs(dot(minus(corner, origin), deep))),
  );
  if (off > FLAT) {
    throw new DocumentError(
      `The corners of ${name} don't lie in one plane: one lies ${off.toFixed(1)} mm off it.`,
    );
  }
  const across = unit(
    minus(
      corners.find(
        (corner) => Math.hypot(...minus(corner, origin)) > FLAT,
      ) as Vec3,
      origin,
    ),
  );
  const up = cross(deep, across);
  const outline = corners.map((corner): Point => {
    const from = minus(corner, origin);
    return [dot(from, across), dot(from, up)];
  });
  return {
    frame: { origin, across, up, deep },
    loops: [turning(straightened(outline), true)],
  };
}

/** The triangles of a board as a closed body, each corner anew, as the readers of files give a model. */
function bodyOf(
  { origin, across, up, deep }: Frame,
  loops: readonly (readonly Point[])[],
  thickness: number,
): number[] {
  const flat = loops.flat();
  const holes: number[] = [];
  let count = 0;
  for (const loop of loops) {
    if (count > 0) {
      holes.push(count);
    }
    count += loop.length;
  }
  const inSpace = ([x, y]: Point, high: number) =>
    plus(plus(origin, plus(times(across, x), times(up, y))), times(deep, high));
  // Seen from where a board is thick to, across and up turn the other way in the view from the front.
  const mirrored = dot(cross(across, up), deep) < 0;
  const positions: number[] = [];
  const face = (a: Vec3, b: Vec3, c: Vec3) => {
    positions.push(...a, ...(mirrored ? [...c, ...b] : [...b, ...c]));
  };
  const ends = Earcut.triangulate(flat.flat(), holes, 2);
  for (let at = 0; at < ends.length; at += 3) {
    const [a, b, c] = [0, 1, 2].map(
      (next) => flat[ends[at + next] as number] as Point,
    ) as [Point, Point, Point];
    face(inSpace(a, thickness), inSpace(b, thickness), inSpace(c, thickness));
    face(inSpace(c, 0), inSpace(b, 0), inSpace(a, 0));
  }
  for (const loop of loops) {
    loop.forEach((from, at) => {
      const to = loop[(at + 1) % loop.length] as Point;
      const [a, b] = [inSpace(from, 0), inSpace(to, 0)];
      const [c, d] = [inSpace(to, thickness), inSpace(from, thickness)];
      face(a, b, c);
      face(a, c, d);
    });
  }
  return positions;
}

/** How near two boards come to touch, in mm. */
const NEAR = 0.2;

/** The boards of a piece that come near no other, by the boxes round them, each once by its name: nothing would hold them. */
export function looseBoards({ positions, objects = [] }: Mesh): string[] {
  const boxes = objects.map(({ from }, at) => {
    const box = {
      low: [Infinity, Infinity, Infinity],
      high: [-Infinity, -Infinity, -Infinity],
    };
    const end = (objects[at + 1]?.from ?? positions.length / 9) * 9;
    for (let each = from * 9; each < end; each += 1) {
      const axis = each % 3;
      const value = positions[each] as number;
      box.low[axis] = Math.min(box.low[axis] as number, value);
      box.high[axis] = Math.max(box.high[axis] as number, value);
    }
    return box;
  });
  const near = (a: number, b: number) =>
    [0, 1, 2].every(
      (axis) =>
        (boxes[a]?.low[axis] as number) <=
          (boxes[b]?.high[axis] as number) + NEAR &&
        (boxes[b]?.low[axis] as number) <=
          (boxes[a]?.high[axis] as number) + NEAR,
    );
  const loose = objects.filter(
    (_, at) =>
      !objects.some((_other, other) => other !== at && near(at, other)),
  );
  return objects.length > 1 ? [...new Set(loose.map(({ name }) => name))] : [];
}

/** The model of a piece of boards, each an object with its name; a DocumentError says which board is none. */
export function meshOfBoards(
  boards: readonly DescribedBoard[],
  sheet: number,
): Mesh {
  const positions: number[] = [];
  const objects: MeshObject[] = [];
  const add = (name: string, body: readonly number[]) => {
    if (objects.length === MOST_BOARDS) {
      throw new DocumentError(
        `A piece takes ${MOST_BOARDS} boards at most, copies counted.`,
      );
    }
    objects.push({ name, from: positions.length / 9 });
    for (const value of body) {
      positions.push(value);
    }
  };
  for (const board of boards) {
    const { name, corners, seen, at } = board;
    const thickness = board.thickness ?? sheet;
    if (corners) {
      if (seen ?? board.rect ?? board.path ?? board.holes ?? at) {
        throw new DocumentError(
          `${name} takes corners alone, or how it is seen with its outline and at.`,
        );
      }
      const { frame, loops } = leaning(name, corners);
      add(name, bodyOf(frame, loops, thickness));
      continue;
    }
    if (!seen || !at) {
      throw new DocumentError(
        `${name} needs how it is seen (top, front or side), its outline and at, where its near face lies; or its corners in space.`,
      );
    }
    const loops = loopsOf(board);
    const view = SEEN[seen];
    for (const near of at) {
      add(
        name,
        bodyOf({ ...view, origin: times(view.deep, near) }, loops, thickness),
      );
    }
  }
  return {
    positions: Float32Array.from(positions),
    triangles: Uint32Array.from(
      { length: positions.length / 3 },
      (_, each) => each,
    ),
    objects,
  };
}

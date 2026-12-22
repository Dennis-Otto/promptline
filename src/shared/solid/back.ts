/**
 * The way back from SolidCraft into the plates, as decision 0384 says: the outline of each
 * placed part as SolidCraft has it now, read from the face of its laser side, against its
 * outline on its plate; and the parts that the user made in SolidCraft, read from their
 * largest flat face. A sketch on the face takes its edges, which SolidCraft gives as SVG,
 * all in a dry run, so that the design in SolidCraft stays as it is.
 */
import {
  FACINGS,
  type Frame,
  frameOf,
  type Vector,
} from "../document/assembly.ts";
import type { Point } from "../document/bed.ts";
import {
  type Bounds,
  boundsOf,
  outlinesOfData,
  piecesOf,
  toSegment,
} from "../document/region.ts";
import { svgNumber } from "../document/svg.ts";
import type { SolidStep } from "./build.ts";
import type { MeasuredBody } from "./check.ts";
import type { SolidPart } from "./parts.ts";

/** How far an outline in SolidCraft may lie from its plate's before it counts as changed, in mm. */
export const OUTLINE_TOLERANCE = 0.2;

/** The name of the sketch that reads a face, which the dry run takes back. */
export const READ_SKETCH = "Promptline read";

/** A face of a body as SolidCraft lists it. */
export interface BodyFace {
  readonly surface_type?: string;
  readonly area?: number;
  readonly plane_normal?: Vector;
  /** A point on the face, which picks it. */
  readonly point?: Vector;
}

/** A flat face with what it takes to read it. */
export interface FlatFace {
  readonly area: number;
  readonly normal: Vector;
  readonly point: Vector;
}

/** The flat faces of a body, the largest first. */
export function flatFaces(faces: readonly BodyFace[]): FlatFace[] {
  return faces
    .flatMap((face) =>
      face.surface_type === "plane" && face.plane_normal && face.point
        ? [
            {
              area: face.area ?? 0,
              normal: face.plane_normal,
              point: face.point,
            },
          ]
        : [],
    )
    .sort((a, b) => b.area - a.area);
}

/** The dot product of two directions. */
function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** The face of a placed part's laser side: its largest flat face that faces as it does; null without one. */
export function laserFace(
  faces: readonly BodyFace[],
  normal: Vector,
): FlatFace | null {
  return (
    flatFaces(faces).find((face) => dot(face.normal, normal) > 0.999) ?? null
  );
}

/**
 * A frame on the largest flat face of a body that the plates don't have, so that the part
 * lies on its plate as one sees that face: of a face that faces a way of the world, as a
 * part placed facing that way without a turn; of another, its x along the world's x, or
 * along y where the face is square to x.
 */
export function newFrame(face: FlatFace): Frame {
  const facing = FACINGS.find(
    (each) =>
      dot(
        frameOf({ at: [0, 0, 0], facing: each, turn: 0 }).normal,
        face.normal,
      ) > 0.999,
  );
  if (facing) {
    const { x, down } = frameOf({ at: [0, 0, 0], facing, turn: 0 });
    return { origin: face.point, x, down, normal: face.normal };
  }
  const [a, b, c] = face.normal;
  const along: Vector = Math.abs(a) > 0.9 ? [0, a > 0 ? 1 : -1, 0] : [1, 0, 0];
  // The x in the face: along that direction, square to the normal.
  const share = dot(along, face.normal);
  const raw: Vector = [
    along[0] - share * a,
    along[1] - share * b,
    along[2] - share * c,
  ];
  const length = Math.hypot(...raw);
  const x: Vector = [raw[0] / length, raw[1] / length, raw[2] / length];
  // Down on the plate: x crossed with the normal, as a plate seen from its laser side.
  const down: Vector = [
    x[1] * c - x[2] * b,
    x[2] * a - x[0] * c,
    x[0] * b - x[1] * a,
  ];
  return { origin: face.point, x, down, normal: face.normal };
}

/** The steps that read the outline of a face of a body, as SVG, in a dry run of a batch. */
export function readSteps(
  frame: Frame,
  body: string,
  point: Vector,
): SolidStep[] {
  return [
    {
      command: "sketch.create",
      params: {
        plane: {
          origin: frame.origin,
          x_dir: frame.x,
          y_dir: frame.down.map((value) => -value),
        },
        name: READ_SKETCH,
      },
    },
    { command: "sketch.project", params: { refs: [{ face: point, body }] } },
    { command: "sketch.export_svg", params: { sketch: READ_SKETCH } },
  ];
}

/**
 * Where a body starts in a frame: the least x and down of the corners of its box from the
 * frame's origin, which is where the box of its outline starts.
 */
export function startIn(frame: Frame, body: MeasuredBody): Point {
  const { min, max } = body.bbox;
  const corners: Vector[] = [];
  for (const x of [min[0], max[0]]) {
    for (const y of [min[1], max[1]]) {
      for (const z of [min[2], max[2]]) {
        corners.push([
          x - frame.origin[0],
          y - frame.origin[1],
          z - frame.origin[2],
        ]);
      }
    }
  }
  return [
    Math.min(...corners.map((corner) => dot(corner, frame.x))),
    Math.min(...corners.map((corner) => dot(corner, frame.down))),
  ];
}

/**
 * The closed outlines of SolidCraft's SVG of a sketch, in mm, moved so that their box
 * starts at a point: SolidCraft's SVG starts at the box of the sketch's curves.
 */
export function readLoops(svg: string, start: Point): Point[][] {
  const loops = [...svg.matchAll(/\sd="([^"]*)"/g)].flatMap(
    (match) => outlinesOfData(match[1] as string, undefined, true).loops,
  );
  const box = boundsOf(loops);
  if (!box) {
    return [];
  }
  return loops.map((loop) =>
    loop.map(([x, y]): Point => [x - box.x + start[0], y - box.y + start[1]]),
  );
}

/** The area inside a loop, in mm², whichever way it runs. */
function loopArea(loop: readonly Point[]): number {
  let twice = 0;
  for (let at = 0; at < loop.length; at += 1) {
    const [x0, y0] = loop[at] as Point;
    const [x1, y1] = loop[(at + 1) % loop.length] as Point;
    twice += x0 * y1 - x1 * y0;
  }
  return Math.abs(twice) / 2;
}

/** The segments of loops, each closing on its start. */
function segments(loops: readonly (readonly Point[])[]): [Point, Point][] {
  return loops.flatMap((loop) =>
    loop.map((point, at): [Point, Point] => [
      point,
      loop[(at + 1) % loop.length] as Point,
    ]),
  );
}

/** How far the points of some loops lie from the lines of others, the most. */
function farthest(
  from: readonly (readonly Point[])[],
  to: readonly [Point, Point][],
): number {
  let most = 0;
  for (const loop of from) {
    for (const point of loop) {
      let near = Number.POSITIVE_INFINITY;
      for (const [a, b] of to) {
        near = Math.min(near, toSegment(point, a, b));
        if (near <= most) {
          break;
        }
      }
      most = Math.max(most, near);
    }
  }
  return most;
}

/** How far two outlines lie apart, the most, each from the other, in mm. */
export function outlineDeviation(
  a: readonly (readonly Point[])[],
  b: readonly (readonly Point[])[],
): number {
  return Math.max(farthest(a, segments(b)), farthest(b, segments(a)));
}

/** A shape's size: its area without its holes, its holes, its box, how many pieces. */
export interface ShapeSize {
  readonly area: number;
  readonly holes: number;
  readonly box: Bounds;
  readonly pieces: number;
}

/** The size of a shape of loops, its outlines and its holes. */
export function shapeSize(loops: readonly (readonly Point[])[]): ShapeSize {
  const pieces = piecesOf(loops);
  const area = pieces.reduce(
    (sum, piece) =>
      sum +
      loopArea(piece.outline) -
      piece.holes.reduce((holes, hole) => holes + loopArea(hole), 0),
    0,
  );
  return {
    area: Math.round(area * 10) / 10,
    holes: pieces.reduce((sum, piece) => sum + piece.holes.length, 0),
    box: boundsOf(loops) ?? { x: 0, y: 0, width: 0, height: 0 },
    pieces: pieces.length,
  };
}

/** A placed part as SolidCraft has it now, against its plate. */
export interface PartRead {
  readonly id: string;
  readonly name: string;
  /** same: as on its plate; changed: its outline differs; gone: no body of its name; unread: SolidCraft gave no outline. */
  readonly change: "same" | "changed" | "gone" | "unread";
  /** How far its outline lies from its plate's, the most, in mm. */
  readonly deviation?: number;
  readonly before?: ShapeSize;
  readonly after?: ShapeSize;
  /** Its outline and holes as SolidCraft has them, on its plate, where it changed. */
  readonly loops?: readonly (readonly Point[])[];
}

/** A part's loops on its plate, from the top left corner of its box. */
export function partLoops(part: SolidPart): Point[][] {
  return [part.outline, ...part.holeLines].map((loop) =>
    loop.map(([x, y]): Point => [x - part.box.x, y - part.box.y]),
  );
}

/** A placed part against what SolidCraft read of it, in the mm of its box on its plate. */
export function partRead(
  part: SolidPart,
  loops: readonly (readonly Point[])[],
): PartRead {
  const { id, name } = part;
  if (loops.length === 0) {
    return { id, name, change: "unread" };
  }
  const plate = partLoops(part);
  const deviation = Math.round(outlineDeviation(plate, loops) * 1000) / 1000;
  const before = shapeSize(plate);
  const after = shapeSize(loops);
  return deviation <= OUTLINE_TOLERANCE
    ? { id, name, change: "same", deviation, before, after }
    : { id, name, change: "changed", deviation, before, after, loops };
}

/** The loops of a shape as path data, moved by an offset, in mm. */
export function loopsData(
  loops: readonly (readonly Point[])[],
  [dx, dy]: Point = [0, 0],
): string {
  return loops
    .map(
      (loop) =>
        `M ${loop
          .map(([x, y]) => `${svgNumber(x + dx)} ${svgNumber(y + dy)}`)
          .join(" L ")} Z`,
    )
    .join(" ");
}

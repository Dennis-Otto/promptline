/**
 * The check of the marks of the assembled piece on Promptline's own 3D model, without
 * SolidCraft: what is engraved, scored or printed on the faces of the parts where
 * place_parts placed them, as the user sees it once the piece is put together. A mark
 * that another part covers, in part or whole; a mark on the side of a part that faces
 * into the piece while the other side shows; a text or a picture on a wall that stands
 * on its head or on its side; one on a lying face that reads from a side from which the
 * parts around hide it; and one that reads across the texts of the other lying faces.
 * Each names its mark, its part and how far to turn it, or the part in front of it.
 *
 * The parts are flat slabs, their outline and holes as thick as the material, so rays
 * from a mark tell whether a part lies in front of it and whether it shows from outside
 * the piece. Marks meant to hide stay out: those to glue or to place parts by, outlines
 * that a part lying on them covers whole, and patterns that fill their face. Plain
 * functions, so that the check of the drawing, the tools of the chat and the tests take
 * the same.
 */
import {
  type Frame,
  frameOf,
  thickOf,
  type Vector,
  worldBox,
  worldPoint,
} from "../document/assembly.ts";
import { zoneTest } from "../document/bed.ts";
import { boxOf } from "../document/check.ts";
import { polylines } from "../document/dxf.ts";
import type { Document, DrawObject, Id } from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import type { Bounds } from "../document/region.ts";
import type { ChosenPart } from "./build.ts";
import {
  backArea,
  backPoint,
  type FaceArea,
  faceObjects,
  frontArea,
} from "./marks.ts";
import type { SolidPart } from "./parts.ts";
import {
  clockwise,
  dialMarks,
  helpsToBuild,
  markTop,
  namedSide,
  WALL_LEAN,
  wallMarks,
} from "./upright.ts";

/** The kinds of what the check finds of the marks of the assembled piece. */
export const MARK_KINDS = [
  "mark-covered",
  "mark-facing-in",
  "mark-upside-down",
  "mark-sideways",
  "mark-unreadable",
  "mark-across",
] as const;
export type MarkKind = (typeof MARK_KINDS)[number];

/** The sides of the world around the piece, by the way that a part faces them in place_parts. */
export type Side = "front" | "back" | "left" | "right";

/** What the check found of a mark of the assembled piece. */
export interface MarkProblem {
  readonly kind: MarkKind;
  /** The mark, by the id of its object. */
  readonly mark: Id;
  /** The part that it lies on, by the id of its outline's object and by its name. */
  readonly part: Id;
  readonly partName: string;
  /** The middle of the mark on the artboard, in mm. */
  readonly at: Point;
  /** The part in front of it, by the id of its outline's object and by its name: of mark-covered. */
  readonly by?: Id;
  readonly byName?: string;
  /** How much of the mark that part covers, in %: of mark-covered. */
  readonly share?: number;
  /**
   * How far to turn the mark on its plate, in degrees, clockwise on the screen, as
   * transform_objects turns: of a mark that stands or reads the wrong way.
   */
  readonly turn?: number;
  /** The side that it reads from, and the side to read it from: of mark-unreadable and mark-across. */
  readonly reads?: Side;
  readonly toward?: Side;
}

/** How far in front of a mark a part covers it, in mm, at the least. */
export const COVER_REACH = 8;

/** How far in front of a mark a part covers it, in material thicknesses, where that is more. */
export const COVER_THICKNESSES = 2;

/** The least share of a mark that a part covers that counts, as a fraction. */
export const COVER_SHARE = 0.08;

/**
 * The share of a face's box that a mark's box fills, as a fraction, from which it is a
 * pattern or a background of the face, which the parts on it cover by design.
 */
export const PATTERN_SHARE = 0.8;

/**
 * The share of a drawing other than a text or a picture that a part lying on it covers,
 * as a fraction, from which it is drawn to place that part by.
 */
export const GUIDE_SHARE = 0.85;

/** How near a part lies on a face to lie on it, in mm. */
export const TOUCH = 0.3;

/** How much of the light around a face reaches its marks, as a fraction, below which they face into the piece. */
export const HIDDEN_FACE = 0.15;

/**
 * How much more of the light reaches the other side of the part, as a fraction, for a
 * mark on the hidden one to face in; less where its plate's name says that it faces out.
 */
export const SHOWN_FACE = 0.35;

/** How much of the light from the side that a lying mark reads from reaches it, below which that side hides it. */
export const UNSEEN_SIDE = 0.15;

/** How much more of the light from another side must reach it, as a fraction, for it to read from there. */
export const SEEN_MORE = 0.15;

/**
 * How many more of the lying faces read along one axis than along the other, as a
 * factor, for one that reads along the other to read across them.
 */
export const ACROSS_MAJORITY = 2;

/** The most points of a mark that the check follows. */
const MOST_POINTS = 32;

/** The most points of the marks of a face that look for the outside. */
const LOOKING_POINTS = 12;

/** How far off a face a ray starts, in mm, so that the face itself doesn't stop it. */
const OFF = 0.05;

/** How far into a part a ray must reach to meet it, in mm. */
const INTO = 0.01;

/** How much room a text needs beyond its length, in mm, to stand turned on a face. */
const ROOM = 2;

/** A part as the rays meet it: a slab of its outline and holes, as thick as it is. */
interface Slab {
  readonly id: Id;
  readonly name: string;
  readonly frame: Frame;
  /** Its outline and holes, in mm from the top left corner of its box, each with its box. */
  readonly loops: readonly Loop[];
  /** Its width, its height and how thick it is. */
  readonly width: number;
  readonly height: number;
  readonly thickness: number;
  readonly min: Vector;
  readonly max: Vector;
}

/** A loop of a part's outline or holes, with its box, which most rays pass beside. */
interface Loop {
  readonly points: readonly Point[];
  readonly low: Point;
  readonly high: Point;
  /**
   * The lines of each row of its box, by the index of their first point, so that a point
   * meets only those of its row.
   */
  readonly rows: readonly (readonly number[])[];
  /** Whether a point lies inside it, as inZone tells it, by a zoneTest made once for it. */
  readonly inside: (point: Point) => boolean;
}

/** How many rows the lines of a loop are sorted into. */
const ROWS = 32;

/** The loops of each part, as the plates give them, worked out once a part. */
const loopsOfPart = new WeakMap<SolidPart, readonly Loop[]>();

/** A loop of points, its lines sorted into the rows of its box. */
function loopOf(points: readonly Point[]): Loop {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const low: Point = [Math.min(...xs), Math.min(...ys)];
  const high: Point = [Math.max(...xs), Math.max(...ys)];
  const rows: number[][] = Array.from({ length: ROWS }, () => []);
  const loop = { points, low, high, rows, inside: zoneTest([points]) };
  points.forEach((point, at) => {
    const next = points[(at + 1) % points.length] as Point;
    const last = rowOf(loop, Math.max(point[1], next[1]));
    for (
      let row = rowOf(loop, Math.min(point[1], next[1]));
      row <= last;
      row++
    ) {
      (rows[row] as number[]).push(at);
    }
  });
  return loop;
}

/** The row of a loop that a height lies in, the nearest for one beyond its box. */
function rowOf(loop: Pick<Loop, "low" | "high">, y: number): number {
  const height = Math.max(loop.high[1] - loop.low[1], 1e-9);
  return Math.min(
    ROWS - 1,
    Math.max(0, Math.floor(((y - loop.low[1]) / height) * ROWS)),
  );
}

/**
 * Whether a point lies inside a loop, by the rule of even and odd, as inZone of bed.ts
 * has it: the rays of the check ask it of each part they pass.
 */
function inLoop(loop: Loop, point: Point): boolean {
  return loop.inside(point);
}

/** Whether a segment crosses a line of a loop. */
function acrossLoop(loop: Loop, from: Point, to: Point): boolean {
  const last = rowOf(loop, Math.max(from[1], to[1]));
  for (let row = rowOf(loop, Math.min(from[1], to[1])); row <= last; row++) {
    for (const at of loop.rows[row] as number[]) {
      const next = loop.points[(at + 1) % loop.points.length] as Point;
      if (crosses(from, to, loop.points[at] as Point, next)) {
        return true;
      }
    }
  }
  return false;
}

/** A mark of a face that the check follows. */
interface Mark {
  readonly object: DrawObject;
  /** Its box on the artboard. */
  readonly box: { x: number; y: number; width: number; height: number };
  /** Points along its lines on the artboard. */
  readonly points: readonly Point[];
}

/** What the parts just in front of a mark cover of it. */
interface Cover {
  /** The points of the mark that no part covers. */
  readonly free: readonly Point[];
  /** The part that covers most of it, or null where none does. */
  readonly by: Slab | null;
  /** How many of its points that part covers as it lies on the face. */
  readonly touch: number;
}

/** A face of a placed part with marks: where it lies and how its plate maps onto it. */
interface MarkedFace {
  readonly slab: Slab;
  /** Whether it is the laser side; else it is the back that place_parts gave. */
  readonly laser: boolean;
  readonly area: FaceArea;
  readonly marks: readonly Mark[];
  /** The normal of the face, out of the material. */
  readonly normal: Vector;
  /** A point of the face's plate in the world, on the face. */
  readonly world: (point: Point) => Vector;
  /** A direction of the face's plate in the world, x to the right and y down. */
  readonly direction: (x: number, y: number) => Vector;
}

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function plus(a: Vector, b: Vector, by = 1): Vector {
  return [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];
}

function scaled(a: Vector, by: number): Vector {
  return [a[0] * by, a[1] * by, a[2] * by];
}

/** A point of the world in the frame of a part: along its x, its down, and how deep into its material. */
function inFrame(frame: Frame, point: Vector): Vector {
  const from = plus(point, frame.origin, -1);
  return [dot(from, frame.x), dot(from, frame.down), -dot(from, frame.normal)];
}

/** Whether two segments of the plane cross. */
function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/**
 * Whether a segment of the plane runs through the material of loops: its middle inside
 * them, or across one of their lines, as one that ends inside does. One that only
 * touches a line at an end, as a segment cut at the box of a part may, stays outside.
 */
function throughMaterial(
  loops: readonly Loop[],
  from: Point,
  to: Point,
): boolean {
  const met = loops.filter(
    ({ low, high }) =>
      Math.max(from[0], to[0]) >= low[0] &&
      Math.min(from[0], to[0]) <= high[0] &&
      Math.max(from[1], to[1]) >= low[1] &&
      Math.min(from[1], to[1]) <= high[1],
  );
  const middle: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  return (
    met.reduce((inside, loop) => inside !== inLoop(loop, middle), false) ||
    met.some((loop) => acrossLoop(loop, from, to))
  );
}

/** Whether a segment of the world runs through the material of a part. */
function hitsSlab(slab: Slab, from: Vector, to: Vector): boolean {
  const a = inFrame(slab.frame, from);
  const b = inFrame(slab.frame, to);
  // The stretch of the segment within the box of the part, as deep as its material.
  let start = 0;
  let end = 1;
  const sizes = [slab.width, slab.height, slab.thickness - INTO];
  for (const axis of [0, 1, 2]) {
    const low = axis === 2 ? INTO : 0;
    const high = sizes[axis] as number;
    const from = a[axis] as number;
    const step = (b[axis] as number) - from;
    if (Math.abs(step) < 1e-9) {
      if (from <= low || from >= high) {
        return false;
      }
      continue;
    }
    const one = (low - from) / step;
    const two = (high - from) / step;
    start = Math.max(start, Math.min(one, two));
    end = Math.min(end, Math.max(one, two));
    if (start > end) {
      return false;
    }
  }
  const at = (share: number): Point => [
    a[0] + (b[0] - a[0]) * share,
    a[1] + (b[1] - a[1]) * share,
  ];
  return throughMaterial(slab.loops, at(start), at(end));
}

/** The most cells of the grid of the slabs along each axis. */
const GRID_MOST = 24;

/**
 * The slabs sorted into the cells of a grid over the piece, so that a ray meets only
 * those of the cells it passes through, and each of them once.
 */
interface Grid {
  readonly low: Vector;
  /** The size of a cell along each axis. */
  readonly size: Vector;
  /** How many cells along each axis. */
  readonly count: number;
  readonly cells: readonly (readonly Slab[])[];
  /** For each slab the ray that met it last, so that a ray tests it once. */
  readonly met: Map<Slab, number>;
  /** The rays sent through it so far. */
  rays: number;
}

/** The grid of the slabs: about two cells along each axis for the cube root of their number. */
function gridOf(slabs: readonly Slab[]): Grid {
  const count = Math.max(
    1,
    Math.min(GRID_MOST, Math.round(Math.cbrt(slabs.length) * 2)),
  );
  const low = axes((axis) => Math.min(...slabs.map((slab) => slab.min[axis])));
  const size = axes((axis) => {
    const high = Math.max(
      ...slabs.map((slab) => slab.max[axis]),
      low[axis] + 1e-6,
    );
    return (high - low[axis]) / count;
  });
  const grid: Grid = {
    low,
    size,
    count,
    cells: Array.from({ length: count ** 3 }, () => []),
    met: new Map(),
    rays: 0,
  };
  for (const slab of slabs) {
    const [x0, y0, z0] = cellOf(grid, slab.min);
    const [x1, y1, z1] = cellOf(grid, slab.max);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          (grid.cells[(x * count + y) * count + z] as Slab[]).push(slab);
        }
      }
    }
  }
  return grid;
}

/** The cell of the grid that a point lies in, the nearest for one beyond it. */
function cellOf(grid: Grid, point: Vector): [number, number, number] {
  return axes((axis) =>
    Math.min(
      grid.count - 1,
      Math.max(0, Math.floor((point[axis] - grid.low[axis]) / grid.size[axis])),
    ),
  );
}

/** A value for each axis of the world. */
function axes(of: (axis: 0 | 1 | 2) => number): [number, number, number] {
  return [of(0), of(1), of(2)];
}

/**
 * Whether a segment of the world runs through the material of a part other than one,
 * by the cells of the grid that it passes through, one after the other, as Amanatides
 * and Woo walk a grid.
 */
function blocked(grid: Grid, own: Slab, from: Vector, to: Vector): boolean {
  grid.rays += 1;
  const ray = grid.rays;
  const cell = cellOf(grid, from);
  const way = [0, 1, 2].map(
    (axis) => (to[axis] as number) - (from[axis] as number),
  );
  const step = way.map(Math.sign);
  // How far along the segment, as a share, the next border of a cell lies on each
  // axis, and how far apart the borders lie.
  const apart = way.map((along, axis) =>
    Math.abs((grid.size[axis] as number) / along),
  );
  const next = way.map((along, axis) => {
    const border =
      (grid.low[axis] as number) +
      ((cell[axis] as number) + (along > 0 ? 1 : 0)) *
        (grid.size[axis] as number);
    return along === 0
      ? Number.POSITIVE_INFINITY
      : (border - (from[axis] as number)) / along;
  });
  for (;;) {
    const [x, y, z] = cell;
    for (const slab of grid.cells[
      (x * grid.count + y) * grid.count + z
    ] as Slab[]) {
      if (slab !== own && grid.met.get(slab) !== ray) {
        grid.met.set(slab, ray);
        if (hitsSlab(slab, from, to)) {
          return true;
        }
      }
    }
    // On to the next cell, until the ray leaves the grid, as one longer than the piece
    // does: those beyond its end hold nothing that it meets.
    const axis = next.indexOf(Math.min(...next));
    cell[axis] = (cell[axis] as number) + (step[axis] as number);
    if ((cell[axis] as number) < 0 || (cell[axis] as number) >= grid.count) {
      return false;
    }
    next[axis] = (next[axis] as number) + (apart[axis] as number);
  }
}

/** The slabs of the placed parts. */
function slabsOf(chosen: readonly ChosenPart[], thickness: number): Slab[] {
  return chosen.map(({ part, placement, name }) => {
    let loops = loopsOfPart.get(part);
    if (!loops) {
      const local = (points: readonly Point[]): Loop =>
        loopOf(points.map(([x, y]): Point => [x - part.box.x, y - part.box.y]));
      loops = [local(part.outline), ...part.holeLines.map(local)];
      loopsOfPart.set(part, loops);
    }
    const box = worldBox(placement, part.box, thickness);
    return {
      id: (part.sources[0] as { object: Id }).object,
      name,
      frame: frameOf(placement),
      loops,
      width: part.box.width,
      height: part.box.height,
      thickness: thickOf(placement, thickness),
      min: box.min,
      max: box.max,
    };
  });
}

/** The points of each mark, worked out once an object, as an edit keeps the objects that it leaves alone. */
const pointsOfMarks = new WeakMap<DrawObject, readonly Point[]>();

/** The points of a mark, as markPoints gives them, worked out once. */
function pointsOfMark(object: DrawObject): readonly Point[] {
  let points = pointsOfMarks.get(object);
  if (!points) {
    points = markPoints(object);
    pointsOfMarks.set(object, points);
  }
  return points;
}

/** The lines of a mark on the artboard, a closed one back to where it starts; the box of a picture. */
export function markLines(object: DrawObject): Point[][] {
  const [a, b, c, d, e, f] = object.transform;
  const lines =
    object.kind === "image"
      ? [
          {
            points: [
              [0, 0],
              [object.width, 0],
              [object.width, object.height],
              [0, object.height],
            ] as Point[],
            closed: true,
          },
        ]
      : (polylines(object) ?? []);
  return lines.map(({ points, closed }) => {
    const placed = points.map(
      ([x, y]): Point => [a * x + c * y + e, b * x + d * y + f],
    );
    return closed ? [...placed, placed[0] as Point] : placed;
  });
}

/** So many points along the lines of a mark on the artboard, evenly apart. */
export function markPoints(object: DrawObject, most = MOST_POINTS): Point[] {
  const pieces = markLines(object).flatMap((run) =>
    run.slice(1).map((to, at) => {
      const from = run[at] as Point;
      return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]) };
    }),
  );
  const length = pieces.reduce((sum, piece) => sum + piece.length, 0);
  if (length <= 0) {
    return [];
  }
  const spacing = length / most;
  const points: Point[] = [];
  let along = spacing / 2;
  for (const { from, to, length: piece } of pieces) {
    for (; along <= piece; along += spacing) {
      points.push([
        from[0] + ((to[0] - from[0]) * along) / piece,
        from[1] + ((to[1] - from[1]) * along) / piece,
      ]);
    }
    along -= piece;
  }
  return points;
}

/**
 * The marks of a face that the check follows: those with lines on the part's material,
 * most not in one of its holes, as on a door cut out of a wall, which is a part of its
 * own, none that helps to build, and none of a mechanism that Promptline draws, such as
 * the digits of a lock's discs, which show between the discs only at a slant.
 */
function marksOf(
  document: Document,
  ids: readonly Id[],
  slab: Slab,
  local: (point: Point) => Point,
): Mark[] {
  const holes = slab.loops.slice(1);
  return ids.flatMap((id) => {
    const object = document.objects[id] as DrawObject;
    const box = boxOf(object);
    const points = pointsOfMark(object);
    const inHoles = points.filter((point) => {
      const at = local(point);
      return holes.reduce((inside, loop) => inside !== inLoop(loop, at), false);
    });
    return box &&
      points.length > 0 &&
      inHoles.length * 2 < points.length &&
      !document.groups?.[object.group ?? ""]?.mechanism &&
      !helpsToBuild(document, object)
      ? [{ object, box, points }]
      : [];
  });
}

/**
 * A face of a placed part: where it lies and how its plate maps onto it, its points and
 * directions as the plate that draws it has them, x to the right and y down.
 */
export interface PartFace {
  /** Whether it is the laser side; else the back. */
  readonly laser: boolean;
  /**
   * Whether a plate draws it: the laser side, and a back that place_parts gave; a back
   * without takes the points of the laser side's plate, as seen through the part.
   */
  readonly drawn: boolean;
  /** Its outline and its box on the plate that draws it, as the face reads from outside. */
  readonly area: FaceArea;
  /** Its holes on that plate, as the face reads. */
  readonly holes: readonly (readonly Point[])[];
  /** The normal of the face, out of the material. */
  readonly normal: Vector;
  /** A point of the face's plate in the world, on the face. */
  readonly world: (point: Point) => Vector;
  /** A direction of the face's plate in the world, x to the right and y down. */
  readonly direction: (x: number, y: number) => Vector;
  /** A point of the face's plate on the part, from the top left corner of its box as the laser side has it. */
  readonly local: (point: Point) => Point;
  /** Where a point of the world lies on the face's plate, and how far behind the face, in mm. */
  readonly onPlate: (point: Vector) => { at: Point; depth: number };
}

/** The laser side and the back of a placed part. */
export function partFaces(
  document: Document,
  { part, placement }: Pick<ChosenPart, "part" | "placement">,
  material: number,
): readonly [PartFace, PartFace] {
  const thickness = thickOf(placement, material);
  const frame = frameOf(placement);
  const local = ([x, y]: Point): Point => [x - part.box.x, y - part.box.y];
  const front: PartFace = {
    laser: true,
    drawn: true,
    area: frontArea(part),
    holes: part.holeLines,
    normal: frame.normal,
    world: (point) => worldPoint(frame, local(point), 0),
    direction: (x, y) => plus(scaled(frame.x, x), frame.down, y),
    local,
    onPlate: (point) => {
      const [x, y, depth] = inFrame(frame, point);
      return { at: [x + part.box.x, y + part.box.y], depth };
    },
  };
  const { back } = placement;
  if (!back) {
    return [
      front,
      {
        ...front,
        laser: false,
        drawn: false,
        normal: scaled(frame.normal, -1),
        world: (point) => worldPoint(frame, local(point), thickness),
        onPlate: (point) => {
          const { at, depth } = front.onPlate(point);
          return { at, depth: thickness - depth };
        },
      },
    ];
  }
  const area = backArea(document, part, back);
  const onPart = ([x, y]: Point): Point =>
    backPoint(part, back.flip, [x - area.box.x, y - area.box.y]);
  // From the part back onto the back's plate: turning over is its own inverse.
  const onBack = (point: Point): Point => {
    const [x, y] = backPoint(part, back.flip, point);
    return [x + area.box.x, y + area.box.y];
  };
  const [sx, sy] = back.flip === "sideways" ? [-1, 1] : [1, -1];
  return [
    front,
    {
      laser: false,
      drawn: true,
      area,
      holes: part.holeLines.map((line) =>
        line.map((point) => onBack(local(point))),
      ),
      normal: scaled(frame.normal, -1),
      world: (point) => worldPoint(frame, onPart(point), thickness),
      direction: (x, y) => plus(scaled(frame.x, x * sx), frame.down, y * sy),
      local: onPart,
      onPlate: (point) => {
        const [x, y, depth] = inFrame(frame, point);
        return { at: onBack([x, y]), depth: thickness - depth };
      },
    },
  ];
}

/** The faces of the placed parts that hold marks. */
function markedFaces(
  document: Document,
  chosen: readonly ChosenPart[],
  slabs: readonly Slab[],
  thickness: number,
): MarkedFace[] {
  return chosen.flatMap((each, at): MarkedFace[] => {
    const slab = slabs[at] as Slab;
    const [front, back] = partFaces(document, each, thickness);
    return (back.drawn ? [front, back] : [front]).flatMap((face) => {
      const marks = marksOf(
        document,
        faceObjects(document, face.area),
        slab,
        face.local,
      );
      return marks.length > 0
        ? [
            {
              slab,
              laser: face.laser,
              area: face.area,
              marks,
              normal: face.normal,
              world: face.world,
              direction: face.direction,
            },
          ]
        : [];
    });
  });
}

/** Every so many of a list, so that at most a number of them stay. */
function some<T>(list: readonly T[], most: number): T[] {
  return list.length <= most
    ? [...list]
    : Array.from(
        { length: most },
        (_, at) => list[Math.floor((at * list.length) / most)] as T,
      );
}

/** Two directions across a direction along an axis of the world. */
function across(normal: Vector): [Vector, Vector] {
  const axis = [0, 1, 2].reduce((best, each) =>
    Math.abs(normal[each] as number) > Math.abs(normal[best] as number)
      ? each
      : best,
  );
  return [
    axis === 0 ? [0, 1, 0] : [1, 0, 0],
    axis === 2 ? [0, 1, 0] : [0, 0, 1],
  ];
}

/** A direction tilted from another towards a third by an angle in degrees. */
function tilted(from: Vector, toward: Vector, degrees: number): Vector {
  const radians = (degrees * Math.PI) / 180;
  return plus(scaled(from, Math.cos(radians)), toward, Math.sin(radians));
}

/** The ways in which a face looks out: straight, and tilted every way by 40° and by 70°. */
function lookingOut(normal: Vector): Vector[] {
  const [one, two] = across(normal);
  const ways = [one, two, scaled(one, -1), scaled(two, -1)];
  const diagonals = ways.map((way, at) =>
    scaled(plus(way, ways[(at + 1) % 4] as Vector), Math.SQRT1_2),
  );
  return [
    normal,
    ...[...ways, ...diagonals].flatMap((way) => [
      tilted(normal, way, 40),
      tilted(normal, way, 70),
    ]),
  ];
}

/** The horizontal sides of the world, each with the way towards it. */
const SIDES: readonly { readonly side: Side; readonly way: Vector }[] = [
  { side: "front", way: [0, -1, 0] },
  { side: "back", way: [0, 1, 0] },
  { side: "left", way: [-1, 0, 0] },
  { side: "right", way: [1, 0, 0] },
];

/**
 * The side of the world that a mark of a lying face reads from, by where its top points
 * on the face's plate; null for one that reads slanting, from no side, by design.
 */
export function readsFrom(
  face: Pick<PartFace, "direction">,
  top: readonly [number, number],
): Side | null {
  const up = face.direction(top[0], top[1]);
  const bottom = scaled(up, -1 / Math.hypot(...up));
  const reads = SIDES.reduce((best, each) =>
    dot(each.way, bottom) > dot(best.way, bottom) ? each : best,
  );
  return dot(reads.way, bottom) < Math.cos(Math.PI / 6) ? null : reads.side;
}

/** The ways from which one looks at a lying face from a side: low, half and steep, straight and a little to each hand. */
function fromSide(way: Vector): Vector[] {
  const hand: Vector = [-way[1], way[0], 0];
  return [-25, 0, 25].flatMap((turn) => {
    const level = tilted(way, hand, turn);
    return [20, 40, 60].map((rise) => tilted(level, [0, 0, 1], rise));
  });
}

/** The direction on a face's plate that a direction of the world takes: x to the right and y down. */
function onPlate(face: MarkedFace, world: Vector): [number, number] {
  return [dot(world, face.direction(1, 0)), dot(world, face.direction(0, 1))];
}

/** How long a mark runs across the way that its top points, in mm. */
function lengthOf(mark: Mark, top: readonly [number, number]): number {
  const along = mark.points.map(([x, y]) => x * -top[1] + y * top[0]);
  return (Math.max(...along) - Math.min(...along)) / Math.hypot(top[0], top[1]);
}

/** How far a part reaches along a direction of the world, in mm. */
function reach(slab: Slab, way: Vector): number {
  return [0, 1, 2].reduce(
    (sum, axis) =>
      sum +
      Math.abs(way[axis] as number) *
        ((slab.max[axis] as number) - (slab.min[axis] as number)),
    0,
  );
}

/** A lying text or picture: its face, which way its bottom points, and from where it shows. */
interface Lying {
  readonly face: MarkedFace;
  readonly mark: Mark;
  readonly top: readonly [number, number];
  readonly reads: Side;
  /**
   * How much of the light from a side reaches it, as a fraction, or at least so much
   * where that is enough to know; null for a face that looks down.
   */
  readonly seen: ((side: Side, enough?: number) => number) | null;
}

/** How much of the light along ways reaches points, as a fraction, or at least so much where that is enough to know. */
type Lit = (
  own: Slab,
  points: readonly Vector[],
  ways: readonly Vector[],
  enough?: number,
) => number;

/** How far in front of a mark a part covers it, in mm, for a thickness of the material. */
function coverReach(thickness: number): number {
  return Math.max(COVER_REACH, COVER_THICKNESSES * thickness);
}

/** The slabs of the placed parts, and the light that reaches points among them. */
function sightOf(
  chosen: readonly ChosenPart[],
  thickness: number,
): { slabs: Slab[]; lit: Lit } {
  const slabs = slabsOf(chosen, thickness);
  const extent = [0, 1, 2].map(
    (axis) =>
      Math.max(...slabs.map((slab) => slab.max[axis] as number)) -
      Math.min(...slabs.map((slab) => slab.min[axis] as number)),
  );
  // Long enough for any ray to leave the piece.
  const span = Math.hypot(...extent) + 1;
  const grid = gridOf(slabs);
  const lit: Lit = (own, points, ways, enough = 1) => {
    const rays = points.length * ways.length;
    let out = 0;
    for (const point of points) {
      for (const way of ways) {
        const from = plus(point, way, OFF);
        const to = plus(point, way, span);
        if (!blocked(grid, own, from, to)) {
          out += 1;
          if (out >= rays * enough) {
            return out / rays;
          }
        }
      }
    }
    return out / rays;
  };
  return { slabs, lit };
}

/**
 * What the assembled piece hides of the faces of its parts, as the letters of
 * label_parts look for a place that won't show: the faces of each placed part, how much
 * of the light round a face reaches a point of it, the part that lies on it or close in
 * front of it, and the boxes of the parts there on the face's plate.
 */
export interface PieceSight {
  /** The laser side and the back of a placed part, by its place among the chosen. */
  faces(at: number): readonly [PartFace, PartFace];
  /**
   * How much of the light round a face reaches a point of its plate, as a fraction of
   * the rays from it that leave the piece, or at least so much where that is enough to
   * know.
   */
  light(at: number, face: PartFace, point: Point, enough?: number): number;
  /** The place among the chosen of the part that lies on a point of a face or close in front of it, within the reach of a cover; null for none. */
  coveredBy(at: number, face: PartFace, point: Point): number | null;
  /** The boxes, on a face's plate, of the parts that lie on it or close in front of it, within the reach of a cover. */
  covers(at: number, face: PartFace): { at: number; box: Bounds }[];
}

/** What the assembled piece hides of the faces of its parts, on Promptline's own model of it. */
export function pieceSight(
  document: Document,
  chosen: readonly ChosenPart[],
  thickness: number,
): PieceSight {
  const { slabs, lit } = sightOf(chosen, thickness);
  const cover = coverReach(thickness);
  const faces = new Map<number, readonly [PartFace, PartFace]>();
  const facesAt = (at: number) => {
    let found = faces.get(at);
    if (!found) {
      found = partFaces(document, chosen[at] as ChosenPart, thickness);
      faces.set(at, found);
    }
    return found;
  };
  return {
    faces: facesAt,
    light: (at, face, point, enough) =>
      lit(
        slabs[at] as Slab,
        [face.world(point)],
        lookingOut(face.normal),
        enough,
      ),
    coveredBy: (at, face, point) => {
      const start = face.world(point);
      const from = plus(start, face.normal, OFF);
      const to = plus(start, face.normal, cover);
      const by = slabs.findIndex(
        (each, other) => other !== at && hitsSlab(each, from, to),
      );
      return by < 0 ? null : by;
    },
    covers: (at, face) =>
      slabs.flatMap((each, other) => {
        if (other === at) {
          return [];
        }
        const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((bits) =>
          face.onPlate(
            axes((axis) =>
              (bits >> axis) & 1
                ? (each.max[axis] as number)
                : (each.min[axis] as number),
            ),
          ),
        );
        const depths = corners.map((corner) => corner.depth);
        // In front of the face within the reach of a cover, and not all behind it.
        if (Math.max(...depths) < -cover || Math.min(...depths) > TOUCH) {
          return [];
        }
        const box = face.area.box;
        const xs = corners.map((corner) => corner.at[0]);
        const ys = corners.map((corner) => corner.at[1]);
        const left = Math.max(box.x, Math.min(...xs));
        const top = Math.max(box.y, Math.min(...ys));
        const right = Math.min(box.x + box.width, Math.max(...xs));
        const bottom = Math.min(box.y + box.height, Math.max(...ys));
        return right > left && bottom > top
          ? [
              {
                at: other,
                box: {
                  x: left,
                  y: top,
                  width: right - left,
                  height: bottom - top,
                },
              },
            ]
          : [];
      }),
  };
}

/**
 * The problems of the marks of the assembled piece, on Promptline's own model of it:
 * none while no part is placed, or only one is.
 */
export function markProblems(
  document: Document,
  chosen: readonly ChosenPart[],
  thickness: number,
): MarkProblem[] {
  if (
    Object.keys(document.assembly?.parts ?? {}).length === 0 ||
    chosen.length < 2
  ) {
    return [];
  }
  const { slabs, lit } = sightOf(chosen, thickness);
  const faces = markedFaces(document, chosen, slabs, thickness);
  const cover = coverReach(thickness);
  const problems: MarkProblem[] = [];
  const of = (
    face: MarkedFace,
    mark: Mark,
    kind: MarkKind,
    more: Partial<MarkProblem> = {},
  ): MarkProblem => ({
    kind,
    mark: mark.object.id,
    part: face.slab.id,
    partName: face.slab.name,
    at: [
      Math.round((mark.box.x + mark.box.width / 2) * 10) / 10,
      Math.round((mark.box.y + mark.box.height / 2) * 10) / 10,
    ],
    ...more,
  });
  const walls = new Map(
    chosen.flatMap((each) =>
      wallMarks(document, each).map((wall) => [wall.id, wall] as const),
    ),
  );
  const lying: Lying[] = [];
  // What the parts just in front of each mark cover of it, worked out once a mark.
  const covers = new Map<Mark, Cover>();
  const coverOf = (face: MarkedFace, mark: Mark): Cover => {
    const known = covers.get(mark);
    if (known) {
      return known;
    }
    const reached = mark.points.flatMap((point) => {
      const start = face.world(point);
      return [start, plus(start, face.normal, cover)];
    });
    const low = [0, 1, 2].map((axis) =>
      Math.min(...reached.map((point) => point[axis] as number)),
    );
    const high = [0, 1, 2].map((axis) =>
      Math.max(...reached.map((point) => point[axis] as number)),
    );
    const others = slabs.filter(
      (each) =>
        each !== face.slab &&
        [0, 1, 2].every(
          (axis) =>
            (each.max[axis] as number) >= (low[axis] as number) &&
            (each.min[axis] as number) <= (high[axis] as number),
        ),
    );
    const by = new Map<Slab, { hit: number; touch: number }>();
    const free: Point[] = [];
    for (const point of mark.points) {
      const start = face.world(point);
      const from = plus(start, face.normal, OFF);
      const front = others.find((each) =>
        hitsSlab(each, from, plus(start, face.normal, cover)),
      );
      if (!front) {
        free.push(point);
        continue;
      }
      const counted = by.get(front) ?? { hit: 0, touch: 0 };
      counted.hit += 1;
      if (hitsSlab(front, from, plus(start, face.normal, TOUCH))) {
        counted.touch += 1;
      }
      by.set(front, counted);
    }
    const most = [...by.entries()].reduce<
      readonly [Slab, { hit: number; touch: number }] | null
    >((best, each) => (!best || each[1].hit > best[1].hit ? each : best), null);
    const found: Cover = {
      free,
      by: most?.[0] ?? null,
      touch: most?.[1].touch ?? 0,
    };
    covers.set(mark, found);
    return found;
  };
  // How much of a mark the parts just in front of it cover, and which most.
  const covered = (face: MarkedFace, mark: Mark): MarkProblem | null => {
    const { free, by } = coverOf(face, mark);
    const hit = mark.points.length - free.length;
    return by && hit >= mark.points.length * COVER_SHARE
      ? of(face, mark, "mark-covered", {
          by: by.id,
          byName: by.name,
          share: Math.round((hit / mark.points.length) * 100),
        })
      : null;
  };
  // A drawing that a part lying on it covers almost whole is there to place it by: it
  // counts neither as covered nor for the side that its face shows.
  const shown = faces.flatMap((face) => {
    const marks = face.marks.filter(
      (mark) =>
        markTop(mark.object) !== null ||
        coverOf(face, mark).touch < mark.points.length * GUIDE_SHARE,
    );
    return marks.length > 0 ? [{ ...face, marks }] : [];
  });
  const turned = turnedOver(document, shown, lit);
  for (const face of shown) {
    const { slab } = face;
    // (1) A face that faces into the piece while the other side of its part shows:
    // the part is turned over, and what lies against the face follows from that.
    if (turned.has(face)) {
      problems.push(
        ...face.marks.map((mark) => of(face, mark, "mark-facing-in")),
      );
      continue;
    }
    // (2) What covers each mark, but a pattern that fills its face.
    for (const mark of face.marks) {
      const problem =
        mark.box.width * mark.box.height <
        face.area.box.width * face.area.box.height * PATTERN_SHARE
          ? covered(face, mark)
          : null;
      if (problem) {
        problems.push(problem);
      }
    }
    // (3) Texts and pictures that stand the wrong way.
    const dial = dialMarks(
      document,
      face.marks.map((mark) => mark.object.id),
      face.area.box,
    );
    const level: Vector = [-face.normal[1], face.normal[0], 0];
    for (const mark of face.marks) {
      const top = markTop(mark.object);
      if (!top || dial.has(mark.object.id)) {
        continue;
      }
      const wall = walls.get(mark.object.id);
      if (wall) {
        // On its side where the wall is too narrow for it across, it stands so by design.
        if (
          wall.kind === "mark-upside-down" ||
          reach(slab, level) / Math.hypot(...level) >=
            lengthOf(mark, top) + ROOM
        ) {
          problems.push(of(face, mark, wall.kind, { turn: wall.turn }));
        }
        continue;
      }
      if (Math.abs(face.normal[2]) <= WALL_LEAN) {
        continue;
      }
      const reads = readsFrom(face, top);
      if (!reads) {
        continue;
      }
      // Read from where no part covers it; one that a part covers whole is covered.
      const looking = some(coverOf(face, mark).free, LOOKING_POINTS / 2).map(
        face.world,
      );
      if (looking.length === 0) {
        continue;
      }
      lying.push({
        face,
        mark,
        top,
        reads,
        seen:
          face.normal[2] > 0
            ? (side, enough) =>
                lit(slab, looking, fromSide(wayOf(side)), enough)
            : null,
      });
    }
  }
  problems.push(...readingProblems(lying, of));
  return problems;
}

/**
 * The laser sides with marks that face into the piece while the other side of their part
 * shows, so that the part is likely turned over: where the plate's name says that the
 * face shows outside, or where it says no side and most of the other laser sides with
 * marks of unnamed plates show, as of a car whose engravings show outside. A box whose
 * engravings are inside, a plate named inside, and a back that place_parts gave, which
 * was drawn for that side, stay as they are.
 */
function turnedOver(
  document: Document,
  faces: readonly MarkedFace[],
  lit: (
    own: Slab,
    points: readonly Vector[],
    ways: readonly Vector[],
    enough?: number,
  ) => number,
): Set<MarkedFace> {
  const sides = faces.flatMap((face) => {
    const named = namedSide(document.plateNames?.[face.area.plate] ?? "");
    if (!face.laser || named === "in") {
      return [];
    }
    const points = some(
      face.marks.flatMap((mark) => mark.points),
      LOOKING_POINTS,
    );
    const shown = lit(
      face.slab,
      points.map(face.world),
      lookingOut(face.normal),
      HIDDEN_FACE,
    );
    return [{ face, named, points, shown }];
  });
  const unnamed = sides.filter((side) => side.named === null);
  const showing = unnamed.filter((side) => side.shown >= HIDDEN_FACE).length;
  const usual = showing >= 2 && showing * 2 > unnamed.length;
  return new Set(
    sides
      .filter(
        ({ face, named, points, shown }) =>
          shown < HIDDEN_FACE &&
          (named === "out" || usual) &&
          lit(
            face.slab,
            points.map((point) =>
              plus(face.world(point), face.normal, -face.slab.thickness),
            ),
            lookingOut(scaled(face.normal, -1)),
          ) -
            shown >=
            (named === "out" ? HIDDEN_FACE : SHOWN_FACE),
      )
      .map(({ face }) => face),
  );
}

/** The way towards a side. */
function wayOf(side: Side): Vector {
  return (SIDES.find((each) => each.side === side) as (typeof SIDES)[number])
    .way;
}

/** Whether a side lies along the x of the world, as left and right do. */
function alongX(side: Side): boolean {
  return side === "left" || side === "right";
}

/**
 * The lying texts and pictures that read from a side from which the parts around hide
 * them, and those that read across the other lying faces of the piece: of a car whose
 * texts read from the front or the back, one on the loading bed that reads from the
 * side. Each face counts once among the others, by the way that most of its marks read.
 */
function readingProblems(
  lying: readonly Lying[],
  of: (
    face: MarkedFace,
    mark: Mark,
    kind: MarkKind,
    more?: Partial<MarkProblem>,
  ) => MarkProblem,
): MarkProblem[] {
  const turnTo = (each: Lying, side: Side) =>
    clockwise(each.top, onPlate(each.face, scaled(wayOf(side), -1)));
  const problems: MarkProblem[] = [];
  const hidden = new Set<Lying>();
  for (const each of lying) {
    if (!each.seen || each.seen(each.reads, UNSEEN_SIDE) >= UNSEEN_SIDE) {
      continue;
    }
    const seen = Object.fromEntries(
      SIDES.map(({ side }) => [side, (each.seen as Lying["seen"] & {})(side)]),
    ) as Record<Side, number>;
    const best = SIDES.map(({ side }) => side).reduce((one, two) =>
      seen[two] > seen[one] ? two : one,
    );
    if (seen[best] - seen[each.reads] >= SEEN_MORE) {
      hidden.add(each);
      problems.push(
        of(each.face, each.mark, "mark-unreadable", {
          reads: each.reads,
          toward: best,
          turn: turnTo(each, best),
        }),
      );
    }
  }
  // The axis that each face reads along, by most of its marks.
  const faces = new Map<MarkedFace, { x: number; y: number }>();
  for (const each of lying) {
    const count = faces.get(each.face) ?? { x: 0, y: 0 };
    count[alongX(each.reads) ? "x" : "y"] += 1;
    faces.set(each.face, count);
  }
  const votes = [...faces.values()].filter((count) => count.x !== count.y);
  const x = votes.filter((count) => count.x > count.y).length;
  const y = votes.length - x;
  const usual =
    x >= 2 && x >= y * ACROSS_MAJORITY
      ? "x"
      : y >= 2 && y >= x * ACROSS_MAJORITY
        ? "y"
        : null;
  if (usual === null) {
    return problems;
  }
  // The side to read it from, of the two of the usual axis: where it shows better, or
  // where most of the marks of faces that look the same way read from.
  const [one, two]: [Side, Side] =
    usual === "x" ? ["right", "left"] : ["front", "back"];
  const readers = (side: Side, up: boolean) =>
    lying.filter(
      (other) => other.reads === side && other.face.normal[2] > 0 === up,
    ).length;
  for (const each of lying) {
    if (hidden.has(each) || alongX(each.reads) === (usual === "x")) {
      continue;
    }
    const up = each.face.normal[2] > 0;
    const [first, second] = each.seen
      ? [each.seen(one), each.seen(two)]
      : [0, 0];
    const toward =
      first !== second
        ? first > second
          ? one
          : two
        : readers(one, up) >= readers(two, up)
          ? one
          : two;
    // A text too long for its face across stands so by design.
    const way = wayOf(toward);
    if (
      reach(each.face.slab, [-way[1], way[0], 0]) <
      lengthOf(each.mark, each.top) + ROOM
    ) {
      continue;
    }
    problems.push(
      of(each.face, each.mark, "mark-across", {
        reads: each.reads,
        toward,
        turn: turnTo(each, toward),
      }),
    );
  }
  return problems;
}

/**
 * What the words of a problem of a mark take: a problem, or what a finding of the check
 * of the drawing keeps of it, its ids and its size.
 */
export interface MarkNote {
  readonly kind: MarkKind;
  readonly mark: Id;
  readonly part: Id;
  readonly by?: Id | undefined;
  readonly share?: number | undefined;
  readonly turn?: number | undefined;
  readonly reads?: Side | undefined;
  readonly toward?: Side | undefined;
}

/** The sides of the world in the words of place_parts, with the way along its axes. */
export const SIDE_WORDS: Readonly<Record<Side, string>> = {
  front: "the front (-y)",
  back: "the back (+y)",
  left: "the left (-x)",
  right: "the right (+x)",
};

/** How far to turn, in words: clockwise as transform_objects rotate turns by a positive angle. */
function turnWords(turn: number): string {
  return turn === 180
    ? "half round (transform_objects rotate: 180)"
    : `${Math.abs(turn)}° ${turn > 0 ? "clockwise" : "anticlockwise"} on the screen (transform_objects rotate: ${turn})`;
}

/**
 * A problem of a mark of the assembled piece in words, for the agent: what is wrong
 * with which mark on which part, and what to do. Names each object as `name` gives it.
 */
export function markProblemText(
  problem: MarkNote,
  name: (id: Id) => string,
): string {
  const mark = name(problem.mark);
  const part = name(problem.part);
  const turn = turnWords(problem.turn ?? 180);
  const reads = problem.reads ? SIDE_WORDS[problem.reads] : null;
  const toward = problem.toward ? `from ${SIDE_WORDS[problem.toward]}` : null;
  switch (problem.kind) {
    case "mark-covered":
      return `${mark} on ${part} is ${problem.share} % covered by ${name(problem.by as Id)} once the piece is assembled: move the mark to a free place of its face, or move that part`;
    case "mark-facing-in":
      return `${mark} lies on the side of ${part} that faces into the assembled piece, while the part's other side shows: place the part turned over with place_parts, or move the mark onto its back`;
    case "mark-upside-down":
      return `${mark} stands on its head on ${part}, a wall of the assembled piece: turn it ${turn}, or turn the part with place_parts`;
    case "mark-sideways":
      return `${mark} lies on its side on ${part}, a wall of the assembled piece: turn it ${turn}`;
    case "mark-unreadable":
      return `${mark} on ${part}, a lying face of the assembled piece, reads from ${reads ?? "a side"} where the parts round it hide it: turn it ${turn} to read ${toward ?? "from where it shows"}`;
    case "mark-across":
      return `${mark} on ${part}, a lying face of the assembled piece, reads ${reads ? `from ${reads}, ` : ""}across the texts of the other lying faces: turn it ${turn} to read ${toward ?? "as they do"}`;
  }
}

/**
 * The parts of the model as the plates that they are, not as their boxes: whether a
 * point lies in the material of a part, whether a line of sight passes through it, the
 * pieces of its faces, and which part passes through a hole of another, as an axle
 * through a wheel, a tab through a slot or a door in its opening. The box of a part
 * holds its holes, its cut-outs and the air round a shape that isn't square, which hide
 * nothing and hold nothing: the frame of a car with large cut-outs, seen through them,
 * hides little of what lies behind it.
 *
 * Each part is as thick as the material that these functions are given, or as its own
 * sheet, which the part says. Plain functions, which stills.ts and the tests take.
 */
import { thickOf, type Vector, worldPoint } from "../document/assembly.ts";
import { zoneTest } from "../document/bed.ts";
import type { Point } from "../document/path-data.ts";
import type { Piece, WorldBox } from "./aim.ts";
import type { Peg } from "./apart.ts";
import type { ModelPart } from "./model.ts";
import { nearBoxes } from "./near.ts";

/** How far inside its faces a point must lie to count as in the material of a part, in mm. */
const INSIDE = 0.01;

/** How many pieces each face of a plate takes along each side of its box, where they fall on its material. */
const FACE_PIECES = 5;

/** As many, more finely, for a plate whose material the coarse pieces miss, as a thin ring. */
const FINE_PIECES = 20;

/** How many pieces the edge of a plate takes round its outline, at most one a mm. */
const EDGE_PIECES = 32;

/** How many points of a hole, along each side of its box, look for a part in it. */
const HOLE_POINTS = 6;

/** How many points a line of sight takes at most where it runs through a plate, one a mm. */
const SIGHT_POINTS = 32;

/** How far a line from a part goes before another part counts as in its way or in front of it, in mm, as parts touch each other. */
export const SIGHT_START = 0.5;

/** How near a normal of a plate lies to an axis of the world to count as along it. */
const ALONG = 1e-6;

/** Nothing moved. */
const STILL: Vector = [0, 0, 0];

/** The box of each part, worked out once for a thickness: the pictures ask it of every line of sight. */
const partBoxes = new WeakMap<
  ModelPart,
  { readonly thickness: number; readonly box: WorldBox }
>();

/** The box of a part in the world where it lies, as thick as the material or its own sheet. */
export function partBox(part: ModelPart, material: number): WorldBox {
  const thickness = thickOf(part, material);
  const known = partBoxes.get(part);
  if (known?.thickness === thickness) {
    return known.box;
  }
  const corners = [0, thickness].flatMap((depth) =>
    (
      [
        [0, 0],
        [part.width, 0],
        [0, part.height],
        [part.width, part.height],
      ] as const
    ).map((point) => worldPoint(part.frame, [point[0], point[1]], depth)),
  );
  const side = (pick: (...values: number[]) => number) =>
    [0, 1, 2].map((axis) =>
      pick(...corners.map((corner) => corner[axis] as number)),
    ) as unknown as Vector;
  const box = { min: side(Math.min), max: side(Math.max) };
  partBoxes.set(part, { thickness, box });
  return box;
}

/**
 * The test of the material of each part on its plate, made once for it: the pictures
 * ask it about many thousands of points.
 */
const materials = new WeakMap<ModelPart, (point: Point) => boolean>();

/** Whether a point of the plate of a part, from the top left corner of its box, is its material. */
function material(part: ModelPart, point: Point): boolean {
  let test = materials.get(part);
  if (!test) {
    test = zoneTest([part.outline, ...part.holes]);
    materials.set(part, test);
  }
  return test(point);
}

/** A point of the world on the plate of a part, moved by a vector from where it lies, and how deep in it. */
function onPlate(
  part: ModelPart,
  point: Vector,
  move: Vector,
): { readonly at: Point; readonly depth: number } {
  const { origin, x, down, normal } = part.frame;
  const dx = point[0] - move[0] - origin[0];
  const dy = point[1] - move[1] - origin[1];
  const dz = point[2] - move[2] - origin[2];
  return {
    at: [
      dx * x[0] + dy * x[1] + dz * x[2],
      dx * down[0] + dy * down[1] + dz * down[2],
    ],
    depth: -(dx * normal[0] + dy * normal[1] + dz * normal[2]),
  };
}

/**
 * Whether a point of the world lies in the material of a part, moved by a vector from
 * where it lies: deep enough in it, and on its plate inside its outline and in none of
 * its holes.
 */
export function inPlate(
  part: ModelPart,
  thickness: number,
  point: Vector,
  move: Vector = STILL,
): boolean {
  const { at, depth } = onPlate(part, point, move);
  return (
    depth > INSIDE &&
    depth < thickOf(part, thickness) - INSIDE &&
    material(part, at)
  );
}

/** A box moved by a vector. */
function movedBox(box: WorldBox, by: Vector): WorldBox {
  if (by[0] === 0 && by[1] === 0 && by[2] === 0) {
    return box;
  }
  return {
    min: box.min.map((value, axis) => value + (by[axis] as number)) as never,
    max: box.max.map((value, axis) => value + (by[axis] as number)) as never,
  };
}

/** Where along a line a box begins and ends, from its start on; null where the line misses it. */
function lineThrough(
  from: Vector,
  toward: Vector,
  box: WorldBox,
): readonly [number, number] | null {
  let near = 0;
  let far = Number.POSITIVE_INFINITY;
  for (const axis of [0, 1, 2] as const) {
    const start = from[axis];
    const step = toward[axis];
    if (Math.abs(step) < 1e-12) {
      if (start < box.min[axis] || start > box.max[axis]) {
        return null;
      }
      continue;
    }
    const one = (box.min[axis] - start) / step;
    const two = (box.max[axis] - start) / step;
    near = Math.max(near, Math.min(one, two));
    far = Math.min(far, Math.max(one, two));
  }
  return far > near ? [near, far] : null;
}

/** Whether a point of the plate of a part is its material a length deep, in each direction of the plate. */
function deepMaterial(part: ModelPart, [x, y]: Point, deep: number): boolean {
  return (
    material(part, [x, y]) &&
    (deep === 0 ||
      (material(part, [x - deep, y]) &&
        material(part, [x + deep, y]) &&
        material(part, [x, y - deep]) &&
        material(part, [x, y + deep])))
  );
}

/**
 * How far a line from a point along a direction, a unit vector, runs before it meets
 * the material of a part, moved by a vector from where it lies, beyond a length from
 * its start and short of another: the first of the points where it runs within the
 * plate, one a mm, at least three, that lies on the material of its plate; Infinity
 * where it meets none. The part that the line starts on, or one against it, lies
 * within the first length. `deep` counts only the material that far inside its faces
 * and its edges, as a part that slides past another may press into it by as much.
 */
export function plateDistance(
  part: ModelPart,
  thickness: number,
  move: Vector,
  from: Vector,
  toward: Vector,
  beyond: number,
  upTo = Number.POSITIVE_INFINITY,
  deep = 0,
): number {
  const span = lineThrough(
    from,
    toward,
    movedBox(partBox(part, thickness), move),
  );
  if (!span) {
    return Number.POSITIVE_INFINITY;
  }
  // Within the plate: deeper than its face, less deep than its back.
  const start = onPlate(part, from, move);
  const rate = -(
    toward[0] * part.frame.normal[0] +
    toward[1] * part.frame.normal[1] +
    toward[2] * part.frame.normal[2]
  );
  let [first, last] = [Math.max(span[0], beyond), Math.min(span[1], upTo)];
  const [face, back] = [
    INSIDE + deep,
    thickOf(part, thickness) - INSIDE - deep,
  ];
  if (Math.abs(rate) < 1e-12) {
    if (start.depth <= face || start.depth >= back) {
      return Number.POSITIVE_INFINITY;
    }
  } else {
    const one = (face - start.depth) / rate;
    const two = (back - start.depth) / rate;
    first = Math.max(first, Math.min(one, two));
    last = Math.min(last, Math.max(one, two));
  }
  if (!(last > first)) {
    return Number.POSITIVE_INFINITY;
  }
  const count = Math.min(SIGHT_POINTS, Math.max(3, Math.ceil(last - first)));
  for (let step = 0; step < count; step += 1) {
    const length = first + ((last - first) * (step + 0.5)) / count;
    const { at } = onPlate(
      part,
      [
        from[0] + toward[0] * length,
        from[1] + toward[1] * length,
        from[2] + toward[2] * length,
      ],
      move,
    );
    if (deepMaterial(part, at, deep)) {
      return length;
    }
  }
  return Number.POSITIVE_INFINITY;
}

/**
 * Whether a line of sight from a point along a direction, a unit vector, passes through
 * the material of a part, moved by a vector from where it lies, beyond a length from
 * its start, as plateDistance finds it.
 */
export function plateHit(
  part: ModelPart,
  thickness: number,
  move: Vector,
  from: Vector,
  toward: Vector,
  beyond: number,
): boolean {
  return (
    plateDistance(part, thickness, move, from, toward, beyond) <
    Number.POSITIVE_INFINITY
  );
}

/** A direction of the plate of a part in the world. */
function plateWay(part: ModelPart, [across, down]: Point): Vector {
  const { x, down: d } = part.frame;
  return [
    x[0] * across + d[0] * down,
    x[1] * across + d[1] * down,
    x[2] * across + d[2] * down,
  ];
}

/** The pieces of both faces of a plate on its material, in a grid of a number along each side, a depth into the plate. */
function facePieces(
  part: ModelPart,
  thickness: number,
  move: Vector,
  count: number,
  inset: number,
): Piece[] {
  const [width, height] = [part.width / count, part.height / count];
  const normal = part.frame.normal;
  const back: Vector = [-normal[0], -normal[1], -normal[2]];
  const found: Piece[] = [];
  for (let a = 0; a < count; a += 1) {
    for (let b = 0; b < count; b += 1) {
      const point: Point = [(a + 0.5) * width, (b + 0.5) * height];
      if (!material(part, point)) {
        continue;
      }
      for (const [depth, facing] of [
        [inset, normal],
        [thickOf(part, thickness) - inset, back],
      ] as const) {
        const at = worldPoint(part.frame, point, depth);
        found.push({
          at: [at[0] + move[0], at[1] + move[1], at[2] + move[2]],
          normal: facing,
          area: width * height,
        });
      }
    }
  }
  return found;
}

/** The length round a ring of points, and twice its area, positive where it turns from x toward y. */
function roundOf(ring: readonly Point[]): { round: number; twice: number } {
  let twice = 0;
  let round = 0;
  ring.forEach(([x, y], at) => {
    const [nx, ny] = ring[(at + 1) % ring.length] as Point;
    twice += x * ny - nx * y;
    round += Math.hypot(nx - x, ny - y);
  });
  return { round, twice };
}

/**
 * The pieces of the edge of a plate along a ring of its outline or of a hole, halfway
 * through it and a depth inside its material, each facing out of the material, one
 * about every step.
 */
function ringPieces(
  part: ModelPart,
  ring: readonly Point[],
  hole: boolean,
  thickness: number,
  move: Vector,
  step: number,
  inset: number,
): Piece[] {
  // Out of a line that turns from x toward y lies on its right, the other way on its
  // left; out of the material of a hole, into the hole.
  const turn = (roundOf(ring).twice > 0 ? 1 : -1) * (hole ? -1 : 1);
  const thick = thickOf(part, thickness);
  const pieces: Piece[] = [];
  for (let at = 0; at < ring.length; at += 1) {
    const from = ring[at] as Point;
    const to = ring[(at + 1) % ring.length] as Point;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length === 0) {
      continue;
    }
    const across: Point = [
      (turn * (to[1] - from[1])) / length,
      (-turn * (to[0] - from[0])) / length,
    ];
    const out = plateWay(part, across);
    const count = Math.ceil(length / step);
    const area = (length / count) * thick;
    for (let piece = 0; piece < count; piece += 1) {
      const share = (piece + 0.5) / count;
      const middle = worldPoint(
        part.frame,
        [
          from[0] + (to[0] - from[0]) * share - across[0] * inset,
          from[1] + (to[1] - from[1]) * share - across[1] * inset,
        ],
        thick / 2,
      );
      pieces.push({
        at: [middle[0] + move[0], middle[1] + move[1], middle[2] + move[2]],
        normal: out,
        area,
      });
    }
  }
  return pieces;
}

/**
 * The pieces of the edge of a plate round its outline, as ringPieces, about a number of
 * them, and round its holes as well, as many a mm, where `holes` asks for them.
 */
function edgePieces(
  part: ModelPart,
  thickness: number,
  move: Vector,
  most: number,
  inset: number,
  holes: boolean,
): Piece[] {
  const step = Math.max(1, roundOf(part.outline).round / most);
  return [
    ...ringPieces(part, part.outline, false, thickness, move, step, inset),
    ...(holes
      ? part.holes.flatMap((hole) =>
          ringPieces(part, hole, true, thickness, move, step, inset),
        )
      : []),
  ];
}

/**
 * The pieces of the faces of a part, moved by a vector from where it lies, as a line of
 * sight from each finds what hides it: on both faces of its plate where its material
 * is, finer where the coarse grid misses it, and round its edge. A share below 1 takes
 * fewer, at least a few, as for one of many new parts.
 */
export function platePieces(
  part: ModelPart,
  thickness: number,
  move: Vector = STILL,
  share = 1,
): Piece[] {
  return platePiecesAt(
    part,
    thickness,
    move,
    Math.max(2, Math.round(FACE_PIECES * share)),
    Math.max(4, Math.round(EDGE_PIECES * share)),
    0,
    false,
  );
}

/** The pieces of the faces of a part, as platePieces, a number of them along each side of a face and about a number round its edge, a depth inside it, and round its holes where asked. */
function platePiecesAt(
  part: ModelPart,
  thickness: number,
  move: Vector,
  count: number,
  round: number,
  inset: number,
  holes: boolean,
): Piece[] {
  const coarse = facePieces(part, thickness, move, count, inset);
  return [
    ...(coarse.length > 0
      ? coarse
      : facePieces(part, thickness, move, FINE_PIECES, inset)),
    ...edgePieces(part, thickness, move, round, inset, holes),
  ];
}

/** The points of a hole, on a grid of its box, that lie in it. */
function holePoints(hole: readonly Point[]): Point[] {
  const xs = hole.map((point) => point[0]);
  const ys = hole.map((point) => point[1]);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const inside = zoneTest([hole]);
  return Array.from(
    { length: HOLE_POINTS ** 2 },
    (_, at): Point => [
      left + (((at % HOLE_POINTS) + 0.5) * width) / HOLE_POINTS,
      top + ((Math.floor(at / HOLE_POINTS) + 0.5) * height) / HOLE_POINTS,
    ],
  ).filter(inside);
}

/**
 * The parts that pass through a hole of another, halfway through the plate of the
 * other, whose plate faces along an axis of the world: an axle through a wheel, a tab
 * through a slot, a pin through a hinge or a door in its opening. Either comes off the
 * other only along that axis, as apartMoves takes it. Each pair once.
 */
export function pegsOf(parts: readonly ModelPart[], thickness: number): Peg[] {
  const boxes = parts.map((part) => partBox(part, thickness));
  const near = nearBoxes(boxes);
  return parts.flatMap((part, index) => {
    const axis = part.frame.normal.findIndex(
      (value) => Math.abs(value) > 1 - ALONG,
    );
    if (axis < 0 || part.holes.length === 0) {
      return [];
    }
    const found = new Set<number>();
    for (const hole of part.holes) {
      const points = holePoints(hole).map((point) =>
        worldPoint(part.frame, point, thickOf(part, thickness) / 2),
      );
      if (points.length === 0) {
        continue;
      }
      const min = [0, 1, 2].map((each) =>
        Math.min(...points.map((point) => point[each] as number)),
      );
      const max = [0, 1, 2].map((each) =>
        Math.max(...points.map((point) => point[each] as number)),
      );
      for (const at of near.within(min, max)) {
        const other = parts[at] as ModelPart;
        if (
          at !== index &&
          !found.has(at) &&
          points.some((point) => inPlate(other, thickness, point))
        ) {
          found.add(at);
        }
      }
    }
    return [...found].map(
      (at): Peg => ({
        one: part.id,
        other: (parts[at] as ModelPart).id,
        axis: axis as 0 | 1 | 2,
      }),
    );
  });
}

/** How far apart the points lie that follow the material of a part through a hole, in mm. */
const CLEAR_STEP = 0.5;

/**
 * How far a part must move along the axis of a peg, one way, to come off the other part
 * of the peg: until what passes through the hole has left it. The part with the hole
 * goes past the end of the part through it, a wheel past the end of its axle, a board
 * past the tips of the tabs through its slots; the part through the hole draws its
 * material out of it, the pin of a door out of its hinge. 0 where nothing passes
 * through the hole halfway through its plate.
 */
export function pegClear(
  peg: Peg,
  parts: ReadonlyMap<string, ModelPart>,
  thickness: number,
  moving: string,
  sign: 1 | -1,
): number {
  const one = parts.get(peg.one) as ModelPart;
  const other = parts.get(peg.other) as ModelPart;
  // The material that follows the hole: ahead of the part with the hole, or behind
  // the part through it.
  const step = moving === peg.one ? sign : -sign;
  const box = partBox(other, thickness);
  const far = Math.max(
    ...[0, 1, 2].map(
      (axis) => (box.max[axis] as number) - (box.min[axis] as number),
    ),
  );
  const half = thickOf(one, thickness) / 2;
  let clear = 0;
  for (const hole of one.holes) {
    for (const point of holePoints(hole)) {
      const at = worldPoint(one.frame, point, half);
      if (!inPlate(other, thickness, at)) {
        continue;
      }
      let length = 0;
      const ahead = [...at] as unknown as [number, number, number];
      while (length < far) {
        ahead[peg.axis] =
          (at[peg.axis] as number) + step * (length + CLEAR_STEP);
        if (!inPlate(other, thickness, ahead)) {
          break;
        }
        length += CLEAR_STEP;
      }
      clear = Math.max(clear, length + half);
    }
  }
  return clear;
}

/** How far apart the points of a part lie that look for what lies in its way, in mm. */
const WAY_STEP = 6;

/**
 * How far inside its faces and its edge the points of a part lie that look for what
 * lies in its way, and how deep in the material of another they must come to meet it,
 * in mm: parts that touch overlap by as much, as the kerf leaves them, a press fit or a
 * snap holds them or a rounded corner of a slot meets them, and slide past each other.
 */
export const WAY_INSET = 0.3;

/** The points of a part that look for what lies in its way: its faces on a grid of about WAY_STEP, at most FINE_PIECES along a side, and its edges round its outline and its holes, WAY_INSET inside them. */
const wayPoints = new WeakMap<
  ModelPart,
  { readonly thickness: number; readonly points: readonly Vector[] }
>();

function wayPointsOf(part: ModelPart, thickness: number): readonly Vector[] {
  const known = wayPoints.get(part);
  if (known?.thickness === thickness) {
    return known.points;
  }
  const count = Math.min(
    FINE_PIECES,
    Math.max(
      FACE_PIECES,
      Math.ceil(Math.max(part.width, part.height) / WAY_STEP),
    ),
  );
  const points = platePiecesAt(
    part,
    thickness,
    STILL,
    count,
    EDGE_PIECES,
    WAY_INSET,
    true,
  ).map((piece) => piece.at);
  wayPoints.set(part, { thickness, points });
  return points;
}

/**
 * How far a part can go along a direction, a unit vector, before its material meets that
 * of another, each where it shows, moved by a vector: the shortest of the lines from
 * the points of its faces and its edge, looked for up to a length, which it gives where
 * none meets it short of it, Infinity unless given.
 */
export function freeDistance(
  part: ModelPart,
  others: readonly { readonly part: ModelPart; readonly move: Vector }[],
  thickness: number,
  toward: Vector,
  upTo = Number.POSITIVE_INFINITY,
): number {
  const box = partBox(part, thickness);
  // The room that the part sweeps on its way, as far as it looks: a part beyond it, as
  // most of a large kit in the same row, meets none of its lines.
  const far = toward.map((step) => (step === 0 ? 0 : step * upTo));
  const swept: WorldBox = {
    min: box.min.map(
      (value, axis) => value + Math.min(0, far[axis] as number),
    ) as never,
    max: box.max.map(
      (value, axis) => value + Math.max(0, far[axis] as number),
    ) as never,
  };
  let free = upTo;
  for (const { part: other, move } of others) {
    const them = movedBox(partBox(other, thickness), move);
    const meets = [0, 1, 2].every(
      (axis) =>
        (them.min[axis] as number) < (swept.max[axis] as number) &&
        (swept.min[axis] as number) < (them.max[axis] as number),
    );
    if (!meets) {
      continue;
    }
    // Across a way along an axis, only the points within the box of the other meet it.
    const across = [0, 1, 2].filter((axis) => toward[axis] === 0);
    for (const point of wayPointsOf(part, thickness)) {
      // A point in the material of the other already, as where a press fit overlaps
      // by the kerf, slides along it.
      if (
        across.every(
          (axis) =>
            (point[axis] as number) >= (them.min[axis] as number) &&
            (point[axis] as number) <= (them.max[axis] as number),
        ) &&
        !inPlate(other, thickness, point, move)
      ) {
        free = Math.min(
          free,
          plateDistance(
            other,
            thickness,
            move,
            point,
            toward,
            SIGHT_START,
            free,
            WAY_INSET,
          ),
        );
      }
    }
  }
  return free;
}

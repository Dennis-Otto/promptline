/**
 * Constraints on the sides and the points of a path, the third stage of decision 0040:
 * a side from a point to the next stays horizontal, vertical, or of a length in mm, or
 * parallel, perpendicular, at an angle to or as long as another side of the path; a
 * point stays on another point, at a distance from it, or symmetric to it about a side;
 * the curves that meet at a point stay tangent; and a pin holds a point where it is or
 * on a point of another object. The points of the path move to keep them whenever one
 * of them moves, solved by planegcs, the solver of FreeCAD's sketches. A point is named
 * by its place among all the points of the path, part by part. Plain functions around
 * the solver, which loads its WASM once.
 */
import { objectIndex } from "./lineage.ts";
import type { Document, DrawObject, Id, Matrix, Path } from "./model.ts";
import type { Operation } from "./operations.ts";
import { type Draft, type Point, parsePath, toPathData } from "./path-data.ts";

export const CONSTRAINT_KINDS = [
  "horizontal",
  "vertical",
  "length",
  "parallel",
  "perpendicular",
  "equal",
  "angle",
  "pin",
  "coincident",
  "distance",
  "symmetric",
  "tangent",
] as const;
export type ConstraintKind = (typeof CONSTRAINT_KINDS)[number];

/** The kinds that keep a point as another point of the path is, which `other` names. */
export const POINT_KINDS: readonly ConstraintKind[] = [
  "coincident",
  "distance",
  "symmetric",
];

/** The kinds that keep a side as another side of the path is. */
export const RELATION_KINDS: readonly ConstraintKind[] = [
  "parallel",
  "perpendicular",
  "equal",
  "angle",
];

/** The kinds that keep the size of a side; the others keep its direction. */
const SIZE_KINDS: readonly ConstraintKind[] = ["length", "equal"];

/** The kinds that take a length: of a side, or between two points. */
const LENGTH_KINDS: readonly ConstraintKind[] = ["length", "distance"];

/** A side of a path, from its point `from` to the next point of its part, kept as its kind says. */
export interface SideConstraint {
  readonly kind: ConstraintKind;
  readonly from: number;
  /** The length in mm, for the kind length, and the distance for the kind distance. */
  readonly length?: number;
  /**
   * The point that starts the other side, for parallel, perpendicular, equal and angle;
   * the other point, for coincident, distance and symmetric.
   */
  readonly other?: number;
  /** For the kind symmetric: the point that starts the side that both points are symmetric about. */
  readonly axis?: number;
  /**
   * For the kind angle: the angle in degrees from the other side to this one, above
   * -180 and up to 180, its sign as the axes of the document turn.
   */
  readonly angle?: number;
  /**
   * For the kind pin, which holds the point `from` itself rather than a side: where the
   * point stays, in the coordinates of the path.
   */
  readonly at?: readonly [number, number];
  /**
   * For a pin: the point of another object that holds it, by the id of the object and
   * the place of the point among its points; `at` keeps where that put it last.
   */
  readonly on?: { readonly id: Id; readonly point: number };
  /** For a pin on another object: how far right and down of its point it stays, in mm. */
  readonly offset?: readonly [number, number];
}

/** Whether a constraint pins its point rather than keeping a side. */
export function pins(constraint: SideConstraint): boolean {
  return constraint.kind === "pin";
}

/** Whether a kind keeps a point to another point rather than a side. */
export function pairs(kind: ConstraintKind): boolean {
  return POINT_KINDS.includes(kind);
}

/** Whether a constraint keeps the side from its point to the next. */
export function keepsSide(constraint: SideConstraint): boolean {
  return !(
    pins(constraint) ||
    pairs(constraint.kind) ||
    constraint.kind === "tangent"
  );
}

/** Whether a kind keeps a side as another side is. */
export function relates(kind: ConstraintKind): boolean {
  return RELATION_KINDS.includes(kind);
}

/** The most constraints a path keeps. */
export const MAX_CONSTRAINTS = 500;

/** Why the constraints of a path are wrong, or null for those that are right. */
export function constraintsProblem(constraints: unknown): string | null {
  if (!Array.isArray(constraints) || constraints.length > MAX_CONSTRAINTS) {
    return `they are a list of at most ${MAX_CONSTRAINTS}`;
  }
  const wrong = constraints.some((each: unknown) => {
    const raw = (each ?? {}) as Record<string, unknown>;
    const point = (value: unknown) =>
      Number.isInteger(value) && (value as number) >= 0;
    const kind = raw.kind as ConstraintKind;
    const numbers = (value: unknown) =>
      Array.isArray(value) &&
      value.length === 2 &&
      value.every((number) => Number.isFinite(number));
    const on = (raw.on ?? {}) as Record<string, unknown>;
    return (
      !CONSTRAINT_KINDS.includes(kind) ||
      !point(raw.from) ||
      (LENGTH_KINDS.includes(kind)
        ? !(typeof raw.length === "number" && raw.length > 0)
        : raw.length !== undefined) ||
      (relates(kind) || pairs(kind)
        ? !point(raw.other) || raw.other === raw.from
        : raw.other !== undefined) ||
      (kind === "symmetric" ? !point(raw.axis) : raw.axis !== undefined) ||
      (raw.kind === "pin" && raw.on !== undefined
        ? !(typeof on.id === "string" && on.id !== "" && point(on.point)) ||
          (raw.offset !== undefined && !numbers(raw.offset))
        : raw.on !== undefined || raw.offset !== undefined) ||
      (raw.kind === "angle"
        ? !(
            typeof raw.angle === "number" &&
            raw.angle > -180 &&
            raw.angle <= 180
          )
        : raw.angle !== undefined) ||
      (raw.kind === "pin" ? !numbers(raw.at) : raw.at !== undefined)
    );
  });
  return wrong
    ? "each is horizontal, vertical, length, parallel, perpendicular, equal, angle, pin, coincident, distance, symmetric or tangent, from a point; a length above 0 mm for length and distance; another point for parallel, perpendicular, equal, angle, coincident, distance and symmetric; the point that starts the axis for symmetric; an angle above -180 and up to 180 degrees for angle; and for pin where its point stays, two numbers, with the id of an object and the place of its point for one on another object, and an offset of two numbers"
    : null;
}

/** The point after a point of a path, as its place among all, or null at the end of an open part. */
export function nextPoint(
  parts: readonly Draft[],
  from: number,
): number | null {
  let start = 0;
  for (const part of parts) {
    const count = part.anchors.length;
    if (from < start + count) {
      const index = from - start;
      if (index + 1 < count) {
        return from + 1;
      }
      return part.closed && count > 1 ? start : null;
    }
    start += count;
  }
  return null;
}

/** The place of a point among all the points of the parts, from its part and its place in it. */
export function pointIndex(
  parts: readonly Draft[],
  part: number,
  index: number,
): number {
  return (
    parts.slice(0, part).reduce((sum, each) => sum + each.anchors.length, 0) +
    index
  );
}

/** The constraints that an object keeps: those of a path, none for any other. */
export function pathConstraints(
  object: DrawObject | undefined,
): readonly SideConstraint[] {
  return object?.kind === "path" ? (object.constraints ?? []) : [];
}

/** The points that start the sides that a constraint keeps or names. */
function sideStarts(constraint: SideConstraint): number[] {
  if (constraint.kind === "symmetric") {
    return [constraint.axis as number];
  }
  if (!keepsSide(constraint)) {
    return [];
  }
  return constraint.other === undefined
    ? [constraint.from]
    : [constraint.from, constraint.other];
}

/** The points that a constraint keeps itself, not as the start of a side. */
function ownPoints(constraint: SideConstraint): number[] {
  return keepsSide(constraint)
    ? []
    : [
        constraint.from,
        ...(pairs(constraint.kind) ? [constraint.other as number] : []),
      ];
}

/** A constraint with each of its points moved as a function says. */
function renumbered(
  constraint: SideConstraint,
  moved: (point: number) => number,
): SideConstraint {
  return {
    ...constraint,
    from: moved(constraint.from),
    ...(constraint.other === undefined
      ? {}
      : { other: moved(constraint.other) }),
    ...(constraint.axis === undefined ? {} : { axis: moved(constraint.axis) }),
  };
}

/**
 * The constraints of a path after a point was added at a place among all its points:
 * the side that the point splits keeps none, as it is two sides now, and the points
 * after it move up by one.
 */
export function constraintsAfterInsert(
  constraints: readonly SideConstraint[],
  at: number,
): SideConstraint[] {
  const moved = (point: number) => (point >= at ? point + 1 : point);
  return constraints.flatMap((each) =>
    sideStarts(each).includes(at - 1) ? [] : [renumbered(each, moved)],
  );
}

/**
 * The constraints of a path after a point was taken from the parts: the sides that
 * start or end at it keep none, and the sides after it move down by one.
 */
export function constraintsAfterRemove(
  parts: readonly Draft[],
  constraints: readonly SideConstraint[],
  at: number,
): SideConstraint[] {
  const gone = (point: number) =>
    point === at || nextPoint(parts, point) === at;
  const moved = (point: number) => (point > at ? point - 1 : point);
  return constraints.flatMap((each) =>
    sideStarts(each).some(gone) || ownPoints(each).includes(at)
      ? []
      : [renumbered(each, moved)],
  );
}

/** The paths with a point pinned on another object, each with what a function makes of those pins. */
function repinned(
  document: Document,
  id: Id,
  pin: (
    constraint: SideConstraint,
    on: { readonly id: Id; readonly point: number },
  ) => SideConstraint,
): Operation[] {
  return pinnedPaths(document.objects).flatMap((other): Operation[] => {
    const kept = pathConstraints(document.objects[other]);
    const constraints = kept.map((each) =>
      each.on?.id === id ? pin(each, each.on) : each,
    );
    return constraints.some((each, at) => each !== kept[at])
      ? [{ type: "update-object", id: other, patch: { constraints } }]
      : [];
  });
}

/**
 * The changes of the points of other paths that are pinned on the points of a path, after
 * a point was added to it at a place among all its points: each stays on its own point,
 * whose number is one more now where it comes after the new one.
 */
export function pinsAfterInsert(
  document: Document,
  id: Id,
  at: number,
): Operation[] {
  return repinned(document, id, (each, on) =>
    on.point < at ? each : { ...each, on: { ...on, point: on.point + 1 } },
  );
}

/**
 * The changes of the points of other paths that are pinned on the points of a path, after
 * a point was taken from it: one that was pinned on that point is held where it lies,
 * and each other stays on its own point.
 */
export function pinsAfterRemove(
  document: Document,
  id: Id,
  at: number,
): Operation[] {
  return repinned(document, id, (each, on) => {
    if (on.point === at) {
      const { on: _on, offset: _offset, ...held } = each;
      return held;
    }
    return on.point < at
      ? each
      : { ...each, on: { ...on, point: on.point - 1 } };
  });
}

/**
 * A step that gives paths other points, as where their corners are rounded, with the
 * changes of the other paths that are pinned on those: each point is held where it lies,
 * rather than pinned on whichever point has the number now. The paths of the step itself
 * lose their constraints with it.
 */
export function heldPins(
  document: Document,
  operations: readonly Operation[],
): Operation[] {
  const anew = new Set(
    operations.flatMap((each) =>
      each.type === "update-object" && "constraints" in each.patch
        ? [each.id]
        : [],
    ),
  );
  const pins = pinnedPaths(document.objects).flatMap((id): Operation[] => {
    const kept = pathConstraints(document.objects[id]);
    const constraints = kept.map((each) => {
      const { on, offset: _offset, ...held } = each;
      return on && anew.has(on.id) ? held : each;
    });
    return !anew.has(id) && constraints.some((each, at) => each !== kept[at])
      ? [{ type: "update-object", id, patch: { constraints } }]
      : [];
  });
  return [...operations, ...pins];
}

/** A step of the points of a path with the pins of other paths on them; null for no step. */
export function withPins<
  Edit extends { readonly operations: readonly Operation[] },
>(edit: Edit | null, pins: readonly Operation[]): Edit | null {
  return edit && { ...edit, operations: [...edit.operations, ...pins] };
}

/**
 * The constraints of a path that a matrix on the artboard transforms, its points scaled
 * by sx across and sy down: a length, a distance and the place of a pin go with the
 * points, as the next change of a point would pull the path back to the old numbers
 * otherwise; and where a pin keeps a distance from a point of an object that `along`
 * says the matrix transforms too, that distance goes with both. Scaled more one way than
 * the other, a side keeps no angle, no size of another side and no symmetry that it has
 * lost. The result lies in place of the old ones, undefined where none is left.
 */
export function transformedConstraints(
  d: string,
  constraints: readonly SideConstraint[],
  [sx, sy]: Point,
  world: Matrix,
  along: (id: Id) => boolean,
): SideConstraint[] | undefined {
  const parts = parsePath(d) ?? [];
  const before = pointsOf(parts);
  const scaled = ([x, y]: Point): Point => [x * sx, y * sy];
  const after = before.map(scaled);
  const span = (points: readonly Point[], { from, to }: SolverSide) => {
    const [a, b] = [points[from] as Point, points[to] as Point];
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  };
  const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;
  const kept = constraints.flatMap((each): SideConstraint[] => {
    const [side] = solverSides(parts, [each]);
    const { at, length, on, offset } = each;
    const grown =
      side && span(before, side) > 0
        ? span(after, side) / span(before, side)
        : Math.sqrt(sx * sy);
    const next: SideConstraint = {
      ...each,
      ...(at ? { at: scaled(at) } : {}),
      ...(length === undefined ? {} : { length: tidy(length * grown) }),
      ...(on && offset && along(on.id)
        ? {
            offset: [
              tidy(world[0] * offset[0] + world[2] * offset[1]),
              tidy(world[1] * offset[0] + world[3] * offset[1]),
            ] as const,
          }
        : {}),
    };
    return Math.abs(sx - sy) < 1e-9 ||
      solverSides(parts, [next]).every((one) => holds(after, one))
      ? [next]
      : [];
  });
  return kept.length > 0 ? kept : undefined;
}

/** A direction turned by an angle in radians, as the axes of the document turn. */
function turned([x, y]: Point, angle: number): Point {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [x * cos - y * sin, x * sin + y * cos];
}

/** The ends of each side that a constraint keeps, once each, for the canvas to show them. */
export function keptSides(
  parts: readonly Draft[],
  constraints: readonly SideConstraint[],
): [Point, Point][] {
  const points = pointsOf(parts);
  const starts = new Set(
    constraints.filter(keepsSide).map((each) => each.from),
  );
  return [...starts].flatMap((from): [Point, Point][] => {
    const to = nextPoint(parts, from);
    return to === null ? [] : [[points[from] as Point, points[to] as Point]];
  });
}

/** The points of the parts, all in a row. */
export function pointsOf(parts: readonly Draft[]): Point[] {
  return parts.flatMap((part) => part.anchors.map((anchor) => anchor.at));
}

/**
 * The parts with each point moved to where the solver put it, its handles with it.
 * Points beyond the list stay where they are.
 */
export function movedParts(
  parts: readonly Draft[],
  points: readonly Point[],
): Draft[] {
  let at = 0;
  return parts.map((part) => ({
    closed: part.closed,
    anchors: part.anchors.map((anchor) => {
      const to = points[at] ?? anchor.at;
      at += 1;
      const [dx, dy] = [to[0] - anchor.at[0], to[1] - anchor.at[1]];
      const moved = (point: Point): Point => [point[0] + dx, point[1] + dy];
      return {
        at: to,
        ...(anchor.in ? { in: moved(anchor.in) } : {}),
        ...(anchor.out ? { out: moved(anchor.out) } : {}),
      };
    }),
  }));
}

/** Solves constraints: the points where they hold, the points named fixed staying; null where none hold. */
export type Solver = ((
  points: readonly Point[],
  sides: readonly SolverSide[],
  fixed: readonly number[],
) => Point[] | null) & {
  /**
   * The degrees of freedom that the constraints of the sides leave the points, those
   * named fixed staying; null where the constraints contradict each other.
   */
  readonly freedom?: (
    points: readonly Point[],
    sides: readonly SolverSide[],
    fixed: readonly number[],
  ) => number | null;
};

/**
 * A constraint for the solver: the two points of its side, or the two points that it
 * keeps to each other; the points of the other side for a relation, and of the axis
 * for symmetric.
 */
export interface SolverSide {
  readonly kind: ConstraintKind;
  readonly from: number;
  readonly to: number;
  readonly length?: number;
  /** For the kind angle: in degrees, from the other side to this one. */
  readonly angle?: number;
  readonly with?: readonly [number, number];
}

/** A handle that the user moved, which a point that keeps its curves tangent keeps as it is. */
export interface MovedHandle {
  readonly point: number;
  readonly handle: "in" | "out";
}

/**
 * The parts with their constraints kept, the points named fixed staying, and the curves
 * tangent where a point keeps them so; null where the solver finds no way.
 */
export function constrainedParts(
  parts: readonly Draft[],
  constraints: readonly SideConstraint[],
  fixed: readonly number[],
  solve: Solver,
  moved?: MovedHandle,
): Draft[] | null {
  const sides = solverSides(parts, constraints);
  const { points, held } = pinned(parts, constraints);
  if (sides.length === 0) {
    return smoothed(
      held.length > 0 ? movedParts(parts, points) : [...parts],
      constraints,
      moved,
    );
  }
  const solved = solve(points, sides, [...new Set([...fixed, ...held])]);
  // A constraint between points that are both held, the solver leaves as it is.
  return solved && sides.every((side) => holds(solved, side))
    ? smoothed(movedParts(parts, solved), constraints, moved)
    : null;
}

/** The point before a point of a path, as its place among all, or null at the start of an open part. */
export function previousPoint(
  parts: readonly Draft[],
  at: number,
): number | null {
  let start = 0;
  for (const part of parts) {
    const count = part.anchors.length;
    if (at < start + count) {
      if (at > start) {
        return at - 1;
      }
      return part.closed && count > 1 ? start + count - 1 : null;
    }
    start += count;
  }
  return null;
}

/** A direction of length 1, or null for none. */
function unitOf([x, y]: Point): Point | null {
  const size = Math.hypot(x, y);
  return size < 1e-9 ? null : [x / size, y / size];
}

/**
 * The parts with the curves that meet at each point that keeps them tangent in one
 * line through it: the handle that the user moved stays, else the handle out, and the
 * other turns to it, keeping its length. Where only one handle is there, the side
 * without one is straight, and the handle turns to go on along it.
 */
export function smoothed(
  parts: readonly Draft[],
  constraints: readonly SideConstraint[],
  moved?: MovedHandle,
): Draft[] {
  const tangent = new Set(
    constraints.filter((each) => each.kind === "tangent").map((c) => c.from),
  );
  if (tangent.size === 0) {
    return [...parts];
  }
  const points = pointsOf(parts);
  let index = 0;
  return parts.map((part) => ({
    closed: part.closed,
    anchors: part.anchors.map((anchor) => {
      const at = index;
      index += 1;
      if (!tangent.has(at)) {
        return anchor;
      }
      const p = anchor.at;
      const before = previousPoint(parts, at);
      const after = nextPoint(parts, at);
      const span = (handle: Point) =>
        Math.hypot(handle[0] - p[0], handle[1] - p[1]);
      // The direction of the curve through the point, from what stays.
      const keepIn = moved?.point === at && moved.handle === "in";
      const direction = unitOf(
        anchor.in && anchor.out
          ? keepIn
            ? [p[0] - anchor.in[0], p[1] - anchor.in[1]]
            : [anchor.out[0] - p[0], anchor.out[1] - p[1]]
          : anchor.out && before !== null
            ? [
                p[0] - (points[before] as Point)[0],
                p[1] - (points[before] as Point)[1],
              ]
            : anchor.in && after !== null
              ? [
                  (points[after] as Point)[0] - p[0],
                  (points[after] as Point)[1] - p[1],
                ]
              : [0, 0],
      );
      if (!direction) {
        return anchor;
      }
      const [dx, dy] = direction;
      const turnIn = anchor.in && !(keepIn && anchor.out);
      const turnOut = anchor.out && (keepIn || !anchor.in);
      return {
        ...anchor,
        ...(turnIn && anchor.in
          ? {
              in: [
                p[0] - dx * span(anchor.in),
                p[1] - dy * span(anchor.in),
              ] as Point,
            }
          : {}),
        ...(turnOut && anchor.out
          ? {
              out: [
                p[0] + dx * span(anchor.out),
                p[1] + dy * span(anchor.out),
              ] as Point,
            }
          : {}),
      };
    }),
  }));
}

/** How near a constraint has to hold: a ten-thousandth of a mm, a millionth of a turn. */
const NEAR = 1e-4;

/** Whether the points keep a side as its constraint says. */
export function holds(points: readonly Point[], side: SolverSide): boolean {
  const vector = (from: number, to: number): Point => [
    (points[to] as Point)[0] - (points[from] as Point)[0],
    (points[to] as Point)[1] - (points[from] as Point)[1],
  ];
  const [x, y] = vector(side.from, side.to);
  const [ox, oy] = side.with ? vector(side.with[0], side.with[1]) : [1, 0];
  const [size, others] = [Math.hypot(x, y), Math.hypot(ox, oy)];
  const sine = (x * oy - y * ox) / (size * others || 1);
  const cosine = (x * ox + y * oy) / (size * others || 1);
  switch (side.kind) {
    case "horizontal":
      return Math.abs(y) < NEAR;
    case "vertical":
      return Math.abs(x) < NEAR;
    case "length":
      return Math.abs(size - (side.length as number)) < NEAR;
    case "parallel":
      return Math.abs(sine) < NEAR;
    case "perpendicular":
      return Math.abs(cosine) < NEAR;
    case "equal":
      return Math.abs(size - others) < NEAR;
    case "coincident":
      return size < NEAR;
    case "distance":
      return Math.abs(size - (side.length as number)) < NEAR;
    case "symmetric": {
      // The middle of the two points on the axis, and the line between them across it.
      const [a, b] = [
        points[side.from] as Point,
        points[(side.with as readonly [number, number])[0]] as Point,
      ];
      const middle: Point = [a[0] + x / 2 - b[0], a[1] + y / 2 - b[1]];
      return (
        Math.abs(ox * middle[1] - oy * middle[0]) / (others || 1) < NEAR &&
        Math.abs(x * ox + y * oy) / (others || 1) < NEAR
      );
    }
    default: {
      // An angle from the other side to this one, either way round the half turn.
      const turn =
        Math.atan2(-sine, cosine) - ((side.angle as number) * Math.PI) / 180;
      return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 1e-6;
    }
  }
}

/** The points of the parts with each pinned one where its pin holds it, and which those are. */
export function pinned(
  parts: readonly Draft[],
  constraints: readonly SideConstraint[],
): { points: Point[]; held: number[] } {
  const points = pointsOf(parts);
  const held = constraints.flatMap((each) =>
    pins(each) && each.from < points.length ? [each.from] : [],
  );
  for (const each of constraints) {
    if (pins(each) && each.from < points.length) {
      points[each.from] = [...(each.at as readonly [number, number])];
    }
  }
  return { points, held };
}

/** The constraints as sides for the solver, by the points of the parts; those past the end of a part left out. */
export function solverSides(
  parts: readonly Draft[],
  constraints: readonly SideConstraint[],
): SolverSide[] {
  const count = pointsOf(parts).length;
  return constraints.flatMap((constraint): SolverSide[] => {
    if (pins(constraint) || constraint.kind === "tangent") {
      return [];
    }
    if (pairs(constraint.kind)) {
      // Two points of the path, kept to each other; the axis a side for symmetric.
      const { kind, from, other, length, axis } = constraint;
      if (from >= count || (other as number) >= count) {
        return [];
      }
      const pair = {
        kind,
        from,
        to: other as number,
        ...(length ? { length } : {}),
      };
      if (kind !== "symmetric") {
        return [pair];
      }
      const axisTo = nextPoint(parts, axis as number);
      return axisTo === null
        ? []
        : [{ ...pair, with: [axis as number, axisTo] }];
    }
    const to = nextPoint(parts, constraint.from);
    if (to === null) {
      return [];
    }
    const { kind, from, length, other, angle } = constraint;
    const side = {
      kind,
      from,
      to,
      ...(length ? { length } : {}),
      ...(angle === undefined ? {} : { angle }),
    };
    if (other === undefined) {
      return [side];
    }
    const otherTo = nextPoint(parts, other);
    return otherTo === null ? [] : [{ ...side, with: [other, otherTo] }];
  });
}

/**
 * The degrees of freedom that a path keeps with its constraints, beside its place unless
 * a pin holds it: 0 where they determine it fully; null without points, or where the
 * solver can't say.
 */
export function pathFreedom(
  parts: readonly Draft[],
  constraints: readonly SideConstraint[],
  solve: Solver,
): number | null {
  const { points, held } = pinned(parts, constraints);
  return points.length > 0 && solve.freedom
    ? solve.freedom(
        points,
        solverSides(parts, constraints),
        held.length > 0 ? held : [0],
      )
    : null;
}

/**
 * The step that pins a point of a path where it is, or where the pin says, in place of
 * a pin of the same point; the other points move to keep every constraint.
 */
function pinEdit(
  document: Document,
  path: Path,
  id: Id,
  parts: readonly Draft[],
  asked: SideConstraint,
  solve: Solver,
): { label: string; operations: Operation[] } | string {
  const point = pointsOf(parts)[asked.from];
  if (!point) {
    return "The path has no such point to pin.";
  }
  // On a point of another object: where that point is, in the coordinates of the path.
  const linked = asked.on
    ? linkedPlace(document, path, asked.on, asked.offset)
    : null;
  if (asked.on && (asked.on.id === id || !linked)) {
    return "The other object has no such point.";
  }
  const pin: SideConstraint = {
    kind: "pin",
    from: asked.from,
    at: linked ?? asked.at ?? [point[0], point[1]],
    ...(asked.on ? { on: asked.on } : {}),
    ...(asked.on && asked.offset ? { offset: asked.offset } : {}),
  };
  const constraints = [
    ...(path.constraints ?? []).filter(
      (other) => !(pins(other) && other.from === asked.from),
    ),
    pin,
  ];
  const solved = constrainedParts(parts, constraints, [], solve);
  if (!solved) {
    return "The constraints of the path contradict each other.";
  }
  return {
    label: asked.on ? "Pin a point on another object" : "Pin a point",
    operations: [
      {
        type: "update-object",
        id,
        patch: { d: toPathData(solved), constraints, generator: undefined },
      },
    ],
  };
}

/**
 * The step that keeps a side of a path as a constraint says, in place of one of the
 * same side that says otherwise, and moves the points to keep them all, the point
 * where the side starts staying; why not where the path has no such side or the
 * constraints contradict each other. A polygon or a star becomes a plain path. An
 * angle is taken as its size, turned the way that the side lies now from the other.
 */
export function constrainEdit(
  document: Document,
  id: Id,
  asked: SideConstraint,
  solve: Solver,
): { label: string; operations: Operation[] } | string {
  let constraint = asked;
  const path = document.objects[id];
  const parts = path?.kind === "path" ? parsePath(path.d) : null;
  if (path?.kind !== "path" || !parts) {
    return "That point starts no side of a path.";
  }
  if (pins(constraint)) {
    return pinEdit(document, path, id, parts, constraint, solve);
  }
  if (pairs(constraint.kind)) {
    return pairEdit(path, id, parts, constraint, solve);
  }
  if (constraint.kind === "tangent") {
    return tangentEdit(path, id, parts, constraint, solve);
  }
  if (nextPoint(parts, constraint.from) === null) {
    return "That point starts no side of a path.";
  }
  const otherTo =
    constraint.other === undefined ? null : nextPoint(parts, constraint.other);
  if (
    relates(constraint.kind) &&
    (otherTo === null || constraint.other === constraint.from)
  ) {
    return "The other point starts no other side of the path.";
  }
  const points = pointsOf(parts);
  const to = nextPoint(parts, constraint.from) as number;
  const [start, end] = [points[constraint.from] as Point, points[to] as Point];
  const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
  const own = Math.hypot(dx, dy);
  // The other side, for a relation: its direction and its length.
  const [ox, oy] =
    otherTo === null
      ? [1, 0]
      : [
          (points[otherTo] as Point)[0] -
            (points[constraint.other as number] as Point)[0],
          (points[otherTo] as Point)[1] -
            (points[constraint.other as number] as Point)[1],
        ];
  const size = Math.min(Math.abs(constraint.angle ?? 0), 180);
  if (constraint.kind === "angle") {
    // Turned from the other side the way that the side lies now: the sign of the cross.
    const turns = ox * dy - oy * dx < 0 && size !== 180 ? -1 : 1;
    constraint = { ...constraint, angle: turns * size };
  }
  // A side keeps one direction and one size: a constraint takes the place of the one
  // of the same sort on the side, and of the same relation the other way round.
  const sizes = (kind: ConstraintKind) => SIZE_KINDS.includes(kind);
  const replaces = (other: SideConstraint) =>
    (!pins(other) &&
      other.from === constraint.from &&
      sizes(other.kind) === sizes(constraint.kind)) ||
    (other.kind === constraint.kind &&
      other.from === constraint.other &&
      other.other === constraint.from);
  const constraints = [
    ...(path.constraints ?? []).filter((other) => !replaces(other)),
    constraint,
  ];
  // The side turned or stretched to the new constraint first, its length kept, so that
  // the solver starts near what is meant and a side never shrinks to a point.
  const others = Math.hypot(ox, oy);
  const unit = (x: number, y: number): Point => {
    const size = Math.hypot(x, y);
    return size === 0 ? [1, 0] : [x / size, y / size];
  };
  // The direction that a constraint sets, turned the way that the side points.
  const facing = ([x, y]: Point): Point =>
    x * dx + y * dy < 0 ? [-x, -y] : [x, y];
  const along: Point =
    constraint.kind === "horizontal"
      ? facing([1, 0])
      : constraint.kind === "vertical"
        ? facing([0, 1])
        : constraint.kind === "parallel"
          ? facing(unit(ox, oy))
          : constraint.kind === "perpendicular"
            ? facing(unit(-oy, ox))
            : constraint.kind === "angle"
              ? turned(
                  unit(ox, oy),
                  ((constraint.angle as number) * Math.PI) / 180,
                )
              : unit(dx, dy);
  const length =
    constraint.kind === "length"
      ? (constraint.length as number)
      : constraint.kind === "equal"
        ? others || 1
        : own || 1;
  points[to] = [start[0] + along[0] * length, start[1] + along[1] * length];
  // The point where the side starts stays, unless pins hold the path in its place.
  const solved = constrainedParts(
    movedParts(parts, points),
    constraints,
    constraints.some(pins) ? [] : [constraint.from],
    solve,
  );
  if (!solved) {
    return "The constraints of the path contradict each other.";
  }
  return {
    label:
      constraint.kind === "length"
        ? `Keep a side ${constraint.length} mm long`
        : constraint.kind === "equal"
          ? "Keep a side as long as another"
          : constraint.kind === "angle"
            ? `Keep a side at ${size}° to another`
            : relates(constraint.kind)
              ? `Keep a side ${constraint.kind} to another`
              : `Keep a side ${constraint.kind}`,
    operations: [
      {
        type: "update-object",
        id,
        patch: { d: toPathData(solved), constraints, generator: undefined },
      },
    ],
  };
}

/** The step that gives a path its solved parts and its constraints. */
function solvedEdit(
  id: Id,
  label: string,
  solved: readonly Draft[] | null,
  constraints: readonly SideConstraint[],
): { label: string; operations: Operation[] } | string {
  return solved
    ? {
        label,
        operations: [
          {
            type: "update-object",
            id,
            patch: {
              d: toPathData(solved),
              constraints: [...constraints],
              generator: undefined,
            },
          },
        ],
      }
    : "The constraints of the path contradict each other.";
}

/**
 * The step that keeps two points of a path to each other: on each other, at a
 * distance, or symmetric about a side; the other point goes there first and the point
 * `from` stays. It takes the place of any such constraint of the same two points.
 */
function pairEdit(
  path: Path,
  id: Id,
  parts: readonly Draft[],
  constraint: SideConstraint,
  solve: Solver,
): { label: string; operations: Operation[] } | string {
  const points = pointsOf(parts);
  const { kind, from } = constraint;
  const other = constraint.other as number;
  const [start, end] = [points[from], points[other]];
  if (!(start && end) || other === from) {
    return "The other point is no other point of the path.";
  }
  const axisTo =
    kind === "symmetric" ? nextPoint(parts, constraint.axis as number) : null;
  if (kind === "symmetric" && axisTo === null) {
    return "The axis starts no side of the path.";
  }
  if (kind === "distance" && !((constraint.length ?? 0) > 0)) {
    return "Two points are a distance above 0 mm apart.";
  }
  if (kind === "distance") {
    const [dx, dy] = unitOf([end[0] - start[0], end[1] - start[1]]) ?? [1, 0];
    const length = constraint.length as number;
    points[other] = [start[0] + dx * length, start[1] + dy * length];
  } else if (kind === "coincident") {
    points[other] = [start[0], start[1]];
  } else {
    // Mirrored about the line of the axis.
    const a = points[constraint.axis as number] as Point;
    const b = points[axisTo as number] as Point;
    const [ux, uy] = unitOf([b[0] - a[0], b[1] - a[1]]) ?? [1, 0];
    const [px, py] = [start[0] - a[0], start[1] - a[1]];
    const along = px * ux + py * uy;
    points[other] = [a[0] + 2 * along * ux - px, a[1] + 2 * along * uy - py];
  }
  const same = (each: SideConstraint) =>
    pairs(each.kind) &&
    ((each.from === from && each.other === other) ||
      (each.from === other && each.other === from));
  const constraints = [
    ...(path.constraints ?? []).filter((each) => !same(each)),
    constraint,
  ];
  const solved = constrainedParts(
    movedParts(parts, points),
    constraints,
    constraints.some(pins) ? [] : [from],
    solve,
  );
  return solvedEdit(
    id,
    kind === "coincident"
      ? "Keep a point on another"
      : kind === "distance"
        ? `Keep two points ${constraint.length} mm apart`
        : "Keep two points symmetric about a side",
    solved,
    constraints,
  );
}

/**
 * The step that keeps the curves that meet at a point tangent: only a point between
 * two sides, one of them a curve, which has a handle to turn.
 */
function tangentEdit(
  path: Path,
  id: Id,
  parts: readonly Draft[],
  constraint: SideConstraint,
  solve: Solver,
): { label: string; operations: Operation[] } | string {
  const anchor = parts.flatMap((part) => part.anchors)[constraint.from];
  if (
    !(anchor?.in || anchor?.out) ||
    previousPoint(parts, constraint.from) === null ||
    nextPoint(parts, constraint.from) === null
  ) {
    return "Only a point between two sides, at least one of them a curve, keeps them tangent.";
  }
  const constraints = [
    ...(path.constraints ?? []).filter(
      (each) => !(each.kind === "tangent" && each.from === constraint.from),
    ),
    { kind: "tangent" as const, from: constraint.from },
  ];
  return solvedEdit(
    id,
    "Keep the curves at a point tangent",
    constrainedParts(parts, constraints, [constraint.from], solve),
    constraints,
  );
}

/**
 * The points of an object on the artboard that a point of a path can be pinned on:
 * the points of a path, the corners of a rectangle or a picture from its top left
 * clockwise, and the middle of an ellipse; none of a text.
 */
export function objectPoints(object: DrawObject): Point[] {
  const parts = object.kind === "path" ? parsePath(object.d) : null;
  const local: Point[] =
    object.kind === "rect" || object.kind === "image"
      ? [
          [0, 0],
          [object.width, 0],
          [object.width, object.height],
          [0, object.height],
        ]
      : object.kind === "ellipse"
        ? [[0, 0]]
        : parts
          ? pointsOf(parts)
          : [];
  const [a, b, c, d, e, f] = object.transform;
  return local.map(([x, y]): Point => [a * x + c * y + e, b * x + d * y + f]);
}

/**
 * Where a point of another object is, moved by the offset, in the coordinates of a
 * path; null where the object or its point is gone, or the path can't be turned back.
 */
export function linkedPlace(
  document: Document,
  path: DrawObject,
  on: { readonly id: Id; readonly point: number },
  offset?: readonly [number, number],
): [number, number] | null {
  const object = document.objects[on.id];
  const target = object ? objectPoints(object)[on.point] : undefined;
  const [a, b, c, d, e, f] = path.transform;
  const det = a * d - b * c;
  if (!target || Math.abs(det) < 1e-12) {
    return null;
  }
  const x = target[0] + (offset?.[0] ?? 0) - e;
  const y = target[1] + (offset?.[1] ?? 0) - f;
  return [(d * x - c * y) / det, (a * y - b * x) / det];
}

/**
 * The moves that bring every point pinned on a point of another object to where that
 * point is now, and the rest of its path along as its constraints keep it, as the
 * history does after each step; none for a path whose pins are where they belong, or
 * whose other object is gone, or whose constraints find no way there.
 */
export function linkOperations(document: Document, solve: Solver): Operation[] {
  return Object.values(document.objects).flatMap((object): Operation[] => {
    const kept = pathConstraints(object);
    if (!kept.some((each) => each.on)) {
      return [];
    }
    let changed = false;
    const constraints = kept.map((each) => {
      const place = each.on
        ? linkedPlace(document, object, each.on, each.offset)
        : null;
      const at = each.at as readonly [number, number];
      if (
        !place ||
        (Math.abs(place[0] - at[0]) < 1e-6 && Math.abs(place[1] - at[1]) < 1e-6)
      ) {
        return each;
      }
      changed = true;
      return { ...each, at: place };
    });
    const parts = changed ? parsePath((object as Path).d) : null;
    const solved = parts && constrainedParts(parts, constraints, [], solve);
    return solved
      ? [
          {
            type: "update-object",
            id: object.id,
            patch: { d: toPathData(solved), constraints },
          },
        ]
      : [];
  });
}

/**
 * What the history runs after each step to bring the points pinned on other objects
 * along, with the solver that it loads at the first document with such a pin: none
 * until then, and none for a document without one.
 */
export function relinker(
  load: () => Promise<Solver>,
): (document: Document) => Operation[] {
  let solve: Solver | null = null;
  let loading = false;
  return (document) => {
    if (pinnedPaths(document.objects).length === 0) {
      return [];
    }
    if (!solve) {
      if (!loading) {
        loading = true;
        load().then(
          (loaded) => {
            solve = loaded;
          },
          () => {
            // Another step tries again.
            loading = false;
          },
        );
      }
      return [];
    }
    return linkOperations(document, solve);
  };
}

/** The ids of the paths with a point pinned on another object. */
const pinnedPaths = objectIndex((object) =>
  pathConstraints(object).some((each) => each.on),
);

/**
 * The point of another object nearest to a place on the artboard, within a distance
 * in mm, that a point of a path can be pinned on: by the id of the object and the
 * place of the point among its points; null where none is that near.
 */
export function nearestObjectPoint(
  document: Document,
  at: Point,
  within: number,
  except: Id,
): { id: Id; point: number } | null {
  let best: { id: Id; point: number } | null = null;
  let nearest = within;
  for (const object of Object.values(document.objects)) {
    if (object.id === except) {
      continue;
    }
    objectPoints(object).forEach(([x, y], point) => {
      const distance = Math.hypot(x - at[0], y - at[1]);
      if (distance <= nearest) {
        nearest = distance;
        best = { id: object.id, point };
      }
    });
  }
  return best;
}

/**
 * The step that frees a side of a path of its constraints of a kind, or of all of
 * them; the points stay where they are. Why not where the side keeps none such.
 */
export function unconstrainEdit(
  document: Document,
  id: Id,
  from: number,
  kind?: ConstraintKind,
): { label: string; operations: Operation[] } | string {
  const kept = pathConstraints(document.objects[id]);
  const freed = (each: SideConstraint) =>
    each.from === from && (kind === undefined || each.kind === kind);
  if (!kept.some(freed)) {
    return "That side keeps no such constraint.";
  }
  const left = kept.filter((each) => !freed(each));
  return {
    label: kind ? `Free a side of ${kind}` : "Free a side",
    operations: [
      {
        type: "update-object",
        id,
        patch: { constraints: left.length > 0 ? left : undefined },
      },
    ],
  };
}

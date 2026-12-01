/**
 * Constraints on the sides of a path, the third stage of decision 0040: a side from a
 * point to the next stays horizontal, vertical, or of a length in mm, or parallel,
 * perpendicular, at an angle to or as long as another side of the path, and the points
 * of the path move to keep them whenever one of them moves, solved by planegcs, the
 * solver of FreeCAD's sketches. A point is named by its place among all the points of
 * the path, part by part. Plain functions around the solver, which loads its WASM once.
 */
import type { Document, DrawObject, Id, Path } from "./model.ts";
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
] as const;
export type ConstraintKind = (typeof CONSTRAINT_KINDS)[number];

/** The kinds that keep a side as another side of the path is. */
export const RELATION_KINDS: readonly ConstraintKind[] = [
  "parallel",
  "perpendicular",
  "equal",
  "angle",
];

/** The kinds that keep the size of a side; the others keep its direction. */
const SIZE_KINDS: readonly ConstraintKind[] = ["length", "equal"];

/** A side of a path, from its point `from` to the next point of its part, kept as its kind says. */
export interface SideConstraint {
  readonly kind: ConstraintKind;
  readonly from: number;
  /** The length in mm, for the kind length. */
  readonly length?: number;
  /** The point that starts the other side, for parallel, perpendicular, equal and angle. */
  readonly other?: number;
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
}

/** Whether a constraint pins its point rather than keeping a side. */
export function pins(constraint: SideConstraint): boolean {
  return constraint.kind === "pin";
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
    return (
      !CONSTRAINT_KINDS.includes(raw.kind as ConstraintKind) ||
      !point(raw.from) ||
      (raw.kind === "length"
        ? !(typeof raw.length === "number" && raw.length > 0)
        : raw.length !== undefined) ||
      (relates(raw.kind as ConstraintKind)
        ? !point(raw.other) || raw.other === raw.from
        : raw.other !== undefined) ||
      (raw.kind === "angle"
        ? !(
            typeof raw.angle === "number" &&
            raw.angle > -180 &&
            raw.angle <= 180
          )
        : raw.angle !== undefined) ||
      (raw.kind === "pin"
        ? !(
            Array.isArray(raw.at) &&
            raw.at.length === 2 &&
            raw.at.every((value) => Number.isFinite(value))
          )
        : raw.at !== undefined)
    );
  });
  return wrong
    ? "each is horizontal, vertical, length, parallel, perpendicular, equal, angle or pin, from a point, a length above 0 mm for length, another point for parallel, perpendicular, equal and angle, an angle above -180 and up to 180 degrees for angle, and where its point stays, two numbers, for pin"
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

/**
 * The constraints of a path after a point was added at a place among all its points:
 * the side that the point splits keeps none, as it is two sides now, and the sides
 * after it move up by one.
 */
export function constraintsAfterInsert(
  constraints: readonly SideConstraint[],
  at: number,
): SideConstraint[] {
  const moved = (point: number) => (point >= at ? point + 1 : point);
  return constraints.flatMap((each) =>
    !pins(each) && (each.from === at - 1 || each.other === at - 1)
      ? []
      : [
          {
            ...each,
            from: moved(each.from),
            ...(each.other === undefined ? {} : { other: moved(each.other) }),
          },
        ],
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
    (pins(each) ? each.from === at : gone(each.from)) ||
    (each.other !== undefined && gone(each.other))
      ? []
      : [
          {
            ...each,
            from: moved(each.from),
            ...(each.other === undefined ? {} : { other: moved(each.other) }),
          },
        ],
  );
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
    constraints.filter((each) => !pins(each)).map((each) => each.from),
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

/** A constrained side for the solver: its two points, and those of the other side for a relation. */
export interface SolverSide {
  readonly kind: ConstraintKind;
  readonly from: number;
  readonly to: number;
  readonly length?: number;
  /** For the kind angle: in degrees, from the other side to this one. */
  readonly angle?: number;
  readonly with?: readonly [number, number];
}

/** The parts with their constraints kept, the points named fixed staying; null where the solver finds no way. */
export function constrainedParts(
  parts: readonly Draft[],
  constraints: readonly SideConstraint[],
  fixed: readonly number[],
  solve: Solver,
): Draft[] | null {
  const sides = solverSides(parts, constraints);
  const { points, held } = pinned(parts, constraints);
  if (sides.length === 0) {
    return held.length > 0 ? movedParts(parts, points) : [...parts];
  }
  const solved = solve(points, sides, [...new Set([...fixed, ...held])]);
  // A constraint between points that are both held, the solver leaves as it is.
  return solved && sides.every((side) => holds(solved, side))
    ? movedParts(parts, solved)
    : null;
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
  return constraints.flatMap((constraint): SolverSide[] => {
    if (pins(constraint)) {
      return [];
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
  const pin: SideConstraint = {
    kind: "pin",
    from: asked.from,
    at: asked.at ?? [point[0], point[1]],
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
    label: "Pin a point",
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
    return pinEdit(path, id, parts, constraint, solve);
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

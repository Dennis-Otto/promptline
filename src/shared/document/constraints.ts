/**
 * Constraints on the sides of a path, the third stage of decision 0040: a side from a
 * point to the next stays horizontal, vertical, or of a length in mm, and the points
 * of the path move to keep them whenever one of them moves, solved by planegcs, the
 * solver of FreeCAD's sketches. A point is named by its place among all the points of
 * the path, part by part. Plain functions around the solver, which loads its WASM once.
 */
import type { Document, DrawObject, Id } from "./model.ts";
import type { Operation } from "./operations.ts";
import { type Draft, type Point, parsePath, toPathData } from "./path-data.ts";

export const CONSTRAINT_KINDS = ["horizontal", "vertical", "length"] as const;
export type ConstraintKind = (typeof CONSTRAINT_KINDS)[number];

/** A side of a path, from its point `from` to the next point of its part, kept as its kind says. */
export interface SideConstraint {
  readonly kind: ConstraintKind;
  readonly from: number;
  /** The length in mm, for the kind length. */
  readonly length?: number;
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
    return (
      !CONSTRAINT_KINDS.includes(raw.kind as ConstraintKind) ||
      !Number.isInteger(raw.from) ||
      (raw.from as number) < 0 ||
      (raw.kind === "length"
        ? !(typeof raw.length === "number" && raw.length > 0)
        : raw.length !== undefined)
    );
  });
  return wrong
    ? "each is horizontal, vertical or length, from a point, a length above 0 mm for length"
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
  return constraints.flatMap((each) =>
    each.from === at - 1
      ? []
      : [each.from >= at ? { ...each, from: each.from + 1 } : each],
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
  return constraints.flatMap((each) =>
    each.from === at || nextPoint(parts, each.from) === at
      ? []
      : [each.from > at ? { ...each, from: each.from - 1 } : each],
  );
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
export type Solver = (
  points: readonly Point[],
  sides: readonly {
    kind: ConstraintKind;
    from: number;
    to: number;
    length?: number;
  }[],
  fixed: readonly number[],
) => Point[] | null;

/** The parts with their constraints kept, the points named fixed staying; null where the solver finds no way. */
export function constrainedParts(
  parts: readonly Draft[],
  constraints: readonly SideConstraint[],
  fixed: readonly number[],
  solve: Solver,
): Draft[] | null {
  const sides = constraints.flatMap((constraint) => {
    const to = nextPoint(parts, constraint.from);
    return to === null ? [] : [{ ...constraint, to }];
  });
  if (sides.length === 0) {
    return [...parts];
  }
  const solved = solve(pointsOf(parts), sides, fixed);
  return solved ? movedParts(parts, solved) : null;
}

/**
 * The step that keeps a side of a path as a constraint says, in place of one of the
 * same side that says otherwise, and moves the points to keep them all, the point
 * where the side starts staying; why not where the path has no such side or the
 * constraints contradict each other. A polygon or a star becomes a plain path.
 */
export function constrainEdit(
  document: Document,
  id: Id,
  constraint: SideConstraint,
  solve: Solver,
): { label: string; operations: Operation[] } | string {
  const path = document.objects[id];
  const parts = path?.kind === "path" ? parsePath(path.d) : null;
  if (
    path?.kind !== "path" ||
    !parts ||
    nextPoint(parts, constraint.from) === null
  ) {
    return "That point starts no side of a path.";
  }
  // Horizontal and vertical take each other's place on a side; a length its length.
  const replaces = (other: SideConstraint) =>
    other.from === constraint.from &&
    (other.kind === constraint.kind ||
      (other.kind !== "length" && constraint.kind !== "length"));
  const constraints = [
    ...(path.constraints ?? []).filter((other) => !replaces(other)),
    constraint,
  ];
  // The side turned or stretched to the new constraint first, its length kept, so that
  // the solver starts near what is meant and a side never shrinks to a point.
  const to = nextPoint(parts, constraint.from) as number;
  const points = pointsOf(parts);
  const [start, end] = [points[constraint.from] as Point, points[to] as Point];
  const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
  const length = constraint.length ?? (Math.hypot(dx, dy) || 1);
  const along: Point =
    constraint.kind === "horizontal"
      ? [dx < 0 ? -1 : 1, 0]
      : constraint.kind === "vertical"
        ? [0, dy < 0 ? -1 : 1]
        : Math.hypot(dx, dy) === 0
          ? [1, 0]
          : [dx / Math.hypot(dx, dy), dy / Math.hypot(dx, dy)];
  points[to] = [start[0] + along[0] * length, start[1] + along[1] * length];
  const solved = constrainedParts(
    movedParts(parts, points),
    constraints,
    [constraint.from],
    solve,
  );
  if (!solved) {
    return "The constraints of the path contradict each other.";
  }
  return {
    label:
      constraint.kind === "length"
        ? `Keep a side ${constraint.length} mm long`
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

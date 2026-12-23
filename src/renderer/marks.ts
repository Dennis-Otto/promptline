/**
 * The marks of the constraints on the canvas while the points of a path are edited:
 * at the middle of each side that constraints keep, what they keep, short, as a
 * drawing of CAD marks it: ↔ horizontal, ↕ vertical, a length in mm, ∥ parallel, ⊥
 * perpendicular, = as long as, an angle in degrees, the other side by its number from
 * 1 as the list of the inspector counts it; and a pin at each pinned point. At a point
 * that keeps another: ◎ on it, ⟷ a distance from it, ⇋ symmetric to it about a side,
 * the other point by its number from 1 (P) and the side (S); ⌒ where the curves stay
 * tangent. Plain functions in the coordinates of the path, so that the tests run them.
 */
import {
  nextPoint,
  pairs,
  pins,
  pointsOf,
  type SideConstraint,
} from "../shared/document/constraints.ts";
import {
  centrePoint,
  followPoint,
  nearestSide,
} from "../shared/document/follow.ts";
import type { Document } from "../shared/document/model.ts";
import type { Draft, Point } from "../shared/document/path-data.ts";
import { formatNumber, type Locale, MESSAGES } from "../shared/i18n.ts";

/** A mark: where it stands in the coordinates of the path, and what it says; a pin has no words. */
export interface ConstraintMark {
  readonly at: Point;
  readonly text: string;
  readonly pin?: boolean;
  /** Whether it stands at a point rather than the middle of a side, beside the point. */
  readonly point?: boolean;
}

/** What a constraint of a side says on the canvas. */
function markText(constraint: SideConstraint, locale: Locale): string {
  const number = (value: number) =>
    formatNumber(locale, String(Math.round(value * 100) / 100));
  const other = `S${(constraint.other ?? 0) + 1}`;
  const point = `P${(constraint.other ?? 0) + 1}`;
  switch (constraint.kind) {
    case "coincident":
      return `◎ ${point}`;
    case "distance":
      return `⟷ ${point} ${number(constraint.length as number)} mm`;
    case "symmetric":
      return `⇋ ${point} S${(constraint.axis as number) + 1}`;
    case "tangent":
      return "⌒";
    case "horizontal":
      return "↔";
    case "vertical":
      return "↕";
    case "length":
      return `${number(constraint.length as number)} mm`;
    case "parallel":
      return `∥ ${other}`;
    case "perpendicular":
      return `⊥ ${other}`;
    case "equal":
      return `= ${other}`;
    default:
      return `${number(Math.abs(constraint.angle as number))}° ${other}`;
  }
}

/**
 * The marks of the constraints of a path: one at the middle of each kept side, with
 * what each of its constraints says, and one at each pinned point; none past the end
 * of a part.
 */
export function constraintMarks(
  parts: readonly Draft[],
  constraints: readonly SideConstraint[],
  locale: Locale = "en",
): ConstraintMark[] {
  const points = pointsOf(parts);
  const sides = new Map<number, string[]>();
  const at = new Map<number, string[]>();
  const marks: ConstraintMark[] = [];
  for (const constraint of constraints) {
    if (pins(constraint)) {
      const at = points[constraint.from];
      if (at) {
        marks.push({ at, text: "", pin: true });
      }
      continue;
    }
    // What keeps the point itself stands beside it.
    if (pairs(constraint.kind) || constraint.kind === "tangent") {
      if (points[constraint.from]) {
        at.set(constraint.from, [
          ...(at.get(constraint.from) ?? []),
          markText(constraint, locale),
        ]);
      }
      continue;
    }
    if (nextPoint(parts, constraint.from) !== null) {
      sides.set(constraint.from, [
        ...(sides.get(constraint.from) ?? []),
        markText(constraint, locale),
      ]);
    }
  }
  for (const [from, said] of sides) {
    const [a, b] = [
      points[from] as Point,
      points[nextPoint(parts, from) as number] as Point,
    ];
    marks.push({
      at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      text: said.join(" · "),
    });
  }
  for (const [from, said] of at) {
    marks.push({
      at: points[from] as Point,
      text: said.join(" · "),
      point: true,
    });
  }
  return marks;
}

/**
 * The marks of the selected objects that follow a side of a path: at the point of the
 * side that each keeps its centre on, on the artboard, the side by its number and the
 * share of its length; none for one whose side is gone.
 */
export function followMarks(
  document: Document,
  ids: readonly string[],
  locale: Locale = "en",
): ConstraintMark[] {
  return ids.flatMap((id): ConstraintMark[] => {
    // One that keeps its centre on another: there, as the centre.
    const centres = document.objects[id]?.centres;
    const centre = centres ? centrePoint(document, centres) : null;
    if (centre) {
      return [{ at: centre, text: MESSAGES[locale]["centre.mark"] }];
    }
    const follows = document.objects[id]?.follows;
    const at = follows ? followPoint(document, follows) : null;
    return follows && at
      ? [
          {
            at,
            text: `S${follows.side + 1} · ${formatNumber(locale, String(Math.round(follows.at * 100)))} %`,
          },
        ]
      : [];
  });
}

/**
 * The mark of the place on a side that an object would follow, while its side is being
 * chosen: on the side of the object under the pointer nearest to it, with the side by
 * its number and the share of its length; null over nothing, over the object itself,
 * or over one without sides.
 */
export function pickMark(
  document: Document,
  follower: string,
  hit: string | null,
  point: Point,
  locale: Locale = "en",
): ConstraintMark | null {
  const target = hit && hit !== follower ? document.objects[hit] : undefined;
  const side = target ? nearestSide(target, point) : null;
  const at =
    target && side
      ? followPoint(document, { id: target.id, side: side.side, at: side.at })
      : null;
  return side && at
    ? {
        at,
        text: `S${side.side + 1} · ${formatNumber(locale, String(Math.round(side.at * 100)))} %`,
      }
    : null;
}

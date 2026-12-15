/**
 * The paper of an unfolded model: each piece's outline to cut, with a glue tab on one
 * side of each cut edge, its folds, the mountain folds apart from the valley folds,
 * and a small number on both sides of each cut edge, so that the user sees what glues
 * to what. A tab is a trapezoid that narrows as the face it is glued under does, so
 * that it stays hidden under that face, and keeps clear of the faces and tabs of its
 * piece: on the other side of the edge where it doesn't fit, else smaller. All in mm,
 * y up, as the net is.
 */
import type { Solid } from "./mesh.ts";
import {
  cornerAngle,
  crossing,
  distanceToSegment,
  inside,
  type Point,
  rightOf,
  shapeOf,
  signedArea,
} from "./plane.ts";
import {
  faceFrame,
  Grid,
  hinged,
  type PlacedFace,
  type Side,
  type Unfolded,
} from "./unfold.ts";

/** How the paper is made. */
export interface NetOptions {
  /** Whether each cut edge gets a glue tab. */
  readonly tabs: boolean;
  /** How deep a tab is at most, in mm. */
  readonly tabHeight: number;
  /** Whether matching edges carry their number. */
  readonly numbers: boolean;
  /** How high a number is at most, in mm. */
  readonly numberHeight: number;
}

export const NET_DEFAULTS: NetOptions = {
  tabs: true,
  tabHeight: 6,
  numbers: true,
  numberHeight: 3,
};

/**
 * The angles, in degrees, that the sides of a tab may stand on its edge at: 45°, else
 * flatter, at either end, where a steeper side would reach into a face or a tab beside
 * that corner, as in the narrow gap where a cut ends.
 */
const TAB_ANGLES = [45, 30, 18, 10, 5].map(
  (degrees) => (degrees * Math.PI) / 180,
);

/** How much smaller a tab gets, in turn, where it doesn't fit. */
const TAB_SIZES = [1, 0.6, 0.35] as const;

/** How much of the narrow gap where a cut ends a wedge tab keeps, in turn, where all of it doesn't hide under the face. */
const WEDGE_SHARES = [1, 0.85, 0.7, 0.55, 0.4] as const;

/** The smallest number, in mm, that still reads. */
const SMALLEST_NUMBER = 1.2;

/** How wide a digit is, by its height. */
export const DIGIT_WIDTH = 0.95;

/**
 * A glue tab: the edge it hangs on, from its first point to its last, and its far side
 * between: a trapezoid, or, in the narrow gap where a cut ends, the gap itself, a
 * wedge, which the paper keeps where only a slit is cut.
 */
export interface Tab {
  /** The number of its seam, from 1. */
  readonly seam: number;
  readonly side: Side;
  readonly points: readonly Point[];
}

/** A number on the paper: its middle, the way its top points, and its height in mm. */
export interface Label {
  readonly text: string;
  readonly at: Point;
  readonly up: Point;
  readonly height: number;
}

/** A piece of the paper. */
export interface NetPiece {
  readonly faces: readonly PlacedFace[];
  /** The closed lines to cut, round the piece and its tabs. */
  readonly outline: readonly (readonly Point[])[];
  readonly mountain: readonly (readonly [Point, Point])[];
  readonly valley: readonly (readonly [Point, Point])[];
  readonly tabs: readonly Tab[];
  /** Single lines to cut: where a wedge stays as a tab, along the edge beside it. */
  readonly slits: readonly (readonly [Point, Point])[];
  readonly labels: readonly Label[];
}

/** The paper of a model. */
export interface Net {
  readonly pieces: readonly NetPiece[];
  /** How many cut edges are glued, each once. */
  readonly seams: number;
  /** How many tabs could only go where they touch another part of the piece, made as small as tabs get. */
  readonly crowded: number;
}

/** Whether a polygon lies within another, up to a margin: no side crosses, and no point lies out. */
function within(
  inner: readonly Point[],
  outer: readonly Point[],
  margin: number,
): boolean {
  for (let i = 0; i < inner.length; i += 1) {
    for (let j = 0; j < outer.length; j += 1) {
      if (
        crossing(
          inner[i] as Point,
          inner[(i + 1) % inner.length] as Point,
          outer[j] as Point,
          outer[(j + 1) % outer.length] as Point,
          margin,
        )
      ) {
        return false;
      }
    }
  }
  // Each point of it lies inside, or on the border.
  return shapeOf(inner).samples.every(
    (sample) =>
      inside(sample, outer, 0) ||
      outer.some(
        (corner, at) =>
          distanceToSegment(
            sample,
            corner,
            outer[(at + 1) % outer.length] as Point,
          ) <= margin,
      ),
  );
}

/** The ends of a side of a face in the net, and the way across it, out of the face. */
function edgeOf(
  points: readonly Point[],
  at: number,
): { p: Point; q: Point; d: Point; r: Point; length: number } {
  const p = points[at] as Point;
  const q = points[(at + 1) % points.length] as Point;
  const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d: Point = [(q[0] - p[0]) / length, (q[1] - p[1]) / length];
  return { p, q, d, r: [d[1], -d[0]], length };
}

/**
 * The tab on a side of a face in the net, glued under the face on the other side of
 * the edge: at most `height` deep, its sides standing on the edge at most at the angles
 * given and no steeper than the corners of that face, so that it fits under it; null
 * where it doesn't. Its area too, to try the largest first.
 */
function tabFor(
  under: readonly Point[],
  partner: Side,
  edge: ReturnType<typeof edgeOf>,
  height: number,
  angles: readonly [number, number],
): { points: Point[]; area: number } {
  const { p, q, d, r, length } = edge;
  const count = under.length;
  const steep = (at: number, most: number) =>
    Math.min(most, 0.9 * Math.min(Math.PI / 2, cornerAngle(under, at)));
  const runP = 1 / Math.tan(steep((partner.at + 1) % count, angles[0]));
  const runQ = 1 / Math.tan(steep(partner.at, angles[1]));
  const h = Math.min(height, (0.8 * length) / (runP + runQ));
  return {
    points: [
      p,
      [p[0] + d[0] * h * runP + r[0] * h, p[1] + d[1] * h * runP + r[1] * h],
      [q[0] - d[0] * h * runQ + r[0] * h, q[1] - d[1] * h * runQ + r[1] * h],
      q,
    ],
    area: h * (length - (h * (runP + runQ)) / 2),
  };
}

/** A small union of points by their numbers, which knows the first of each set. */
function unions(size: number): {
  join(a: number, b: number): void;
  root(a: number): number;
} {
  const parent = Array.from({ length: size }, (_, at) => at);
  const root = (a: number): number => {
    let at = a;
    while (parent[at] !== at) {
      at = parent[at] as number;
    }
    return at;
  };
  return {
    join: (a, b) => {
      const x = root(a);
      const y = root(b);
      if (x !== y) {
        parent[Math.max(x, y)] = Math.min(x, y);
      }
    },
    root,
  };
}

/** How wide a number is in mm, by its height. */
export function labelWidth(text: string, height: number): number {
  return text.length * DIGIT_WIDTH * height;
}

/** The corners of the box of a number on the paper. */
export function labelBox(label: Label): Point[] {
  const across: Point = [label.up[1], -label.up[0]];
  const w = labelWidth(label.text, label.height) / 2;
  const h = label.height / 2;
  return [
    [-w, -h],
    [w, -h],
    [w, h],
    [-w, h],
  ].map(([x, y]) => [
    label.at[0] + (x as number) * across[0] + (y as number) * label.up[0],
    label.at[1] + (x as number) * across[1] + (y as number) * label.up[1],
  ]);
}

/**
 * The paper of a net: its outlines with their tabs, its folds and its numbers, piece by
 * piece. The tabs go onto the side of each seam whose face on the other side is larger,
 * where they fit, else onto the other, else smaller.
 */
export function netOf(
  solid: Solid,
  unfolded: Unfolded,
  options: NetOptions,
): Net {
  const margin = 1e-6;
  const placedOf = new Map<
    number,
    { piece: number; points: readonly Point[] }
  >();
  unfolded.pieces.forEach((piece, at) => {
    for (const face of piece.faces) {
      placedOf.set(face.face, { piece: at, points: face.points });
    }
  });
  const pointsOf = (face: number) =>
    (placedOf.get(face) as { points: readonly Point[] }).points;
  const grids = unfolded.pieces.map((piece) => {
    const grid = new Grid(Math.max(1, options.tabHeight * 2));
    for (const face of piece.faces) {
      grid.add(shapeOf(face.points));
    }
    return grid;
  });
  const tabs: Tab[][] = unfolded.pieces.map(() => []);
  let crowded = 0;
  const areaOf = (face: number) =>
    (solid.faces[face] as Solid["faces"][number]).area;
  const near = (a: Point, b: Point) =>
    Math.hypot(a[0] - b[0], a[1] - b[1]) <= margin;
  if (options.tabs) {
    unfolded.seams.forEach((seam, at) => {
      const [one, two] = seam.sides;
      const sides =
        areaOf(two.face) >= areaOf(one.face) ? [one, two] : [two, one];
      const otherOf = (side: Side) => (side === one ? two : one);
      // Every tab it might have, the largest first, on the first side where alike.
      const tries = sides.flatMap((side, rank) => {
        const edge = edgeOf(pointsOf(side.face), side.at);
        const partner = otherOf(side);
        const under = hinged(
          faceFrame(solid, partner.face).points,
          partner.at,
          edge.p,
          edge.q,
        );
        const shapes = TAB_SIZES.flatMap((size) =>
          TAB_ANGLES.flatMap((atP) =>
            TAB_ANGLES.map((atQ) =>
              tabFor(under, partner, edge, options.tabHeight * size, [
                atP,
                atQ,
              ]),
            ),
          ),
        );
        // Where the other side ends beside this one, the gap between them is a tab too,
        // or as much of it as hides under the face: a slit is cut along the other side.
        const other = edgeOf(pointsOf(partner.face), partner.at);
        const ends =
          partner.piece !== side.piece
            ? null
            : near(other.p, edge.q)
              ? { apex: edge.q, far: other.q }
              : near(other.q, edge.p)
                ? { apex: edge.p, far: other.p }
                : null;
        if (ends && rightOf(edge.p, edge.q, ends.far) > margin) {
          for (const share of WEDGE_SHARES) {
            const points = [
              edge.p,
              [
                ends.apex[0] + (ends.far[0] - ends.apex[0]) * share,
                ends.apex[1] + (ends.far[1] - ends.apex[1]) * share,
              ] as Point,
              edge.q,
            ];
            shapes.push({ points, area: Math.abs(signedArea(points)) });
          }
        }
        return shapes.map((shape) => ({ side, under, rank, ...shape }));
      });
      tries.sort(
        (a, b) => b.area * (1 - 0.1 * b.rank) - a.area * (1 - 0.1 * a.rank),
      );
      let chosen: {
        side: (typeof sides)[number];
        points: readonly Point[];
      } | null =
        tries.find(
          (each) =>
            within(each.points, each.under, margin) &&
            !(grids[each.side.piece] as Grid).hits(
              shapeOf(each.points),
              margin,
            ),
        ) ?? null;
      if (!chosen) {
        // No room on either side: the smallest tab on the first, which touches another.
        crowded += 1;
        const side = sides[0] as (typeof sides)[number];
        const { p, q, d, r, length } = edgeOf(pointsOf(side.face), side.at);
        const h = Math.min(
          options.tabHeight * (TAB_SIZES[TAB_SIZES.length - 1] as number),
          length * 0.4,
        );
        chosen = {
          side,
          points: [
            p,
            [p[0] + d[0] * h + r[0] * h, p[1] + d[1] * h + r[1] * h],
            [q[0] - d[0] * h + r[0] * h, q[1] - d[1] * h + r[1] * h],
            q,
          ],
        };
      }
      (tabs[chosen.side.piece] as Tab[]).push({
        seam: at + 1,
        side: { face: chosen.side.face, at: chosen.side.at },
        points: chosen.points,
      });
      (grids[chosen.side.piece] as Grid).add(shapeOf(chosen.points));
    });
  }
  const pieces = unfolded.pieces.map((piece, index): NetPiece => {
    const local = new Map(piece.faces.map((face, at) => [face.face, at]));
    const offsets: number[] = [];
    let total = 0;
    for (const face of piece.faces) {
      offsets.push(total);
      total += face.points.length;
    }
    const corner = (face: number, at: number) => {
      const own = local.get(face) as number;
      const count = (piece.faces[own] as PlacedFace).points.length;
      return (offsets[own] as number) + ((at + count) % count);
    };
    const joined = unions(total);
    const inner = new Set<string>();
    for (const fold of piece.folds) {
      joined.join(
        corner(fold.from.face, fold.from.at),
        corner(fold.to.face, fold.to.at + 1),
      );
      joined.join(
        corner(fold.from.face, fold.from.at + 1),
        corner(fold.to.face, fold.to.at),
      );
      inner.add(`${fold.from.face}:${fold.from.at}`);
      inner.add(`${fold.to.face}:${fold.to.at}`);
    }
    const tabbed = new Map(
      (tabs[index] as Tab[]).map((tab) => [
        `${tab.side.face}:${tab.side.at}`,
        tab,
      ]),
    );
    // The border, side by side, each from one point to another, a tab's far side between.
    const where = new Map<number, Point>();
    const leaving = new Map<number, { to: number; via: readonly Point[] }[]>();
    for (const face of piece.faces) {
      face.points.forEach((point, at) => {
        const from = joined.root(corner(face.face, at));
        if (!where.has(from)) {
          where.set(from, point);
        }
        if (inner.has(`${face.face}:${at}`)) {
          return;
        }
        const tab = tabbed.get(`${face.face}:${at}`);
        const edge = {
          to: joined.root(corner(face.face, at + 1)),
          via: tab ? tab.points.slice(1, -1) : [],
        };
        leaving.set(from, [...(leaving.get(from) ?? []), edge]);
      });
    }
    const outline: Point[][] = [];
    const slits: [Point, Point][] = [];
    for (const [start, list] of leaving) {
      while (list.length > 0) {
        const loop: Point[] = [where.get(start) as Point];
        let at = start;
        for (;;) {
          const next = (
            leaving.get(at) as { to: number; via: readonly Point[] }[]
          ).pop();
          if (!next) {
            break;
          }
          loop.push(...next.via, where.get(next.to) as Point);
          at = next.to;
        }
        // The last point is the first again.
        loop.pop();
        outline.push(withoutSlits(loop, slits, margin));
      }
    }
    const line = (side: Side): [Point, Point] => {
      const points = pointsOf(side.face);
      return [
        points[side.at] as Point,
        points[(side.at + 1) % points.length] as Point,
      ];
    };
    return {
      faces: piece.faces,
      outline,
      mountain: [
        ...piece.folds
          .filter((fold) => fold.kind === "mountain")
          .map((fold) => line(fold.from)),
        ...(tabs[index] as Tab[]).map((tab): [Point, Point] => [
          tab.points[0] as Point,
          tab.points[tab.points.length - 1] as Point,
        ]),
      ],
      valley: piece.folds
        .filter((fold) => fold.kind === "valley")
        .map((fold) => line(fold.from)),
      tabs: tabs[index] as Tab[],
      slits,
      labels: [],
    };
  });
  const labels: Label[][] = pieces.map(() => []);
  if (options.numbers) {
    const onTab = new Map(tabs.flat().map((tab) => [tab.seam, tab]));
    unfolded.seams.forEach((seam, at) => {
      const text = String(at + 1);
      const tab = onTab.get(at + 1);
      for (const side of seam.sides) {
        const points = pointsOf(side.face);
        const { p, q, r, length } = edgeOf(points, side.at);
        const middle: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        const onTab =
          tab && tab.side.face === side.face && tab.side.at === side.at
            ? tabLabel(tab, text, options.numberHeight)
            : null;
        if (onTab) {
          (labels[side.piece] as Label[]).push(onTab);
          continue;
        }
        // On the face, just inside the edge, its top towards it, smaller where it would stick out.
        let label: Label | null = null;
        for (
          let height = Math.min(
            options.numberHeight,
            (0.6 * length) / (text.length * DIGIT_WIDTH),
          );
          label === null;
          height *= 0.8
        ) {
          const gap = Math.max(0.5, height * 0.4) + height / 2;
          const made: Label = {
            text,
            at: [middle[0] - r[0] * gap, middle[1] - r[1] * gap],
            up: r,
            height,
          };
          if (
            height * 0.8 < SMALLEST_NUMBER ||
            labelBox(made).every((corner) => inside(corner, points, 0))
          ) {
            label = made;
          }
        }
        (labels[side.piece] as Label[]).push(label);
      }
    });
  }
  return {
    pieces: pieces.map((piece, at) => ({
      ...piece,
      labels: labels[at] as Label[],
    })),
    seams: unfolded.seams.length,
    crowded,
  };
}

/** The number on a trapezoid tab, in its middle, as large as its depth and width allow; null where it would be too small to read. */
function tabLabel(tab: Tab, text: string, most: number): Label | null {
  if (tab.points.length !== 4) {
    return null;
  }
  const [p, p2, q2, q] = tab.points as [Point, Point, Point, Point];
  const { r, length } = edgeOf([p, q], 0);
  const depth = Math.abs(rightOf(p, q, p2));
  const wide = (length + Math.hypot(q2[0] - p2[0], q2[1] - p2[1])) / 2;
  const height = Math.min(
    most,
    0.55 * depth,
    (0.8 * wide) / (text.length * DIGIT_WIDTH),
  );
  return height < SMALLEST_NUMBER
    ? null
    : {
        text,
        at: [
          (p[0] + q[0]) / 2 + (r[0] * depth) / 2,
          (p[1] + q[1]) / 2 + (r[1] * depth) / 2,
        ],
        up: r,
        height,
      };
}

/**
 * A loop of the outline with the slits taken out: where it runs out to a point and
 * back along the same line, that line is cut once, as a slit, not twice.
 */
export function withoutSlits(
  loop: readonly Point[],
  slits: [Point, Point][],
  margin: number,
): Point[] {
  const points = [...loop];
  for (let at = 0; at < points.length && points.length > 3; ) {
    const before = points[(at + points.length - 1) % points.length] as Point;
    const point = points[at] as Point;
    const after = points[(at + 1) % points.length] as Point;
    const back = [before[0] - point[0], before[1] - point[1]] as const;
    const on = [after[0] - point[0], after[1] - point[1]] as const;
    if (
      Math.abs(back[0] * on[1] - back[1] * on[0]) <=
        margin * Math.max(Math.hypot(...back), Math.hypot(...on)) &&
      back[0] * on[0] + back[1] * on[1] > 0
    ) {
      slits.push([
        Math.hypot(...back) <= Math.hypot(...on) ? before : after,
        point,
      ]);
      points.splice(at, 1);
      // Out and back to the very same point: that point once.
      if (Math.hypot(before[0] - after[0], before[1] - after[1]) <= margin) {
        points.splice(at % points.length, 1);
      }
      at = 0;
    } else {
      at += 1;
    }
  }
  return points;
}

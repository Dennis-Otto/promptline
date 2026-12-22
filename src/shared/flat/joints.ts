/**
 * The boards of a model whose bodies hold more than one, such as a box in one piece, and
 * how boards that take the same place go together: at a corner their edges get fingers,
 * where one ends on another it gets tabs and the other slots, and where two cross each
 * gets half a slot, so that the parts that the laser cuts hold each other and no two of
 * them take one place. Plain functions, for the thread of the work and the tests alike.
 */
import { inZone } from "../document/bed.ts";
import type { Point } from "../document/path-data.ts";
import { type Piece, piecesOf } from "../document/region.ts";
import {
  cross,
  dot,
  minus,
  plus,
  times,
  unit,
  type Vec3,
} from "../papercraft/mesh.ts";
import type { Body } from "./bodies.ts";
import {
  areaWithin,
  type Board,
  type Level,
  levelsOf,
  MOST_BOARD,
  planeAlong,
  SAME_THICKNESS,
  THIN,
  waysOf,
} from "./plates.ts";
import { onPlane, type Plane, sectionOf, straightened } from "./section.ts";

/** How much more than asked a cut takes away, in mm, so that no edge lies on another: far less than a laser sees. */
const HAIR = 1e-4;

/** How far beside a board the material of the other is looked for, in mm. */
const BESIDE = 0.05;

/** How long a finger is about, by the thickness of the sheet. */
const FINGER = 2.5;

/** How long one is at least, where an edge has no room for three of that length. */
const SHORT_FINGER = 1.2;

/** How much of the faces of a board shows at least, of its area: what lies between two walls of a block is none. */
const SHOWN = 0.3;

/** How far the boards of a body may hold more or less than it does and still be all of it. */
const WHOLE = 0.08;

/**
 * A closed area without a rectangle across a direction and along the one a quarter turn
 * from it, from and to so far along each, and a hair more. Several cuts out of one area
 * each take a hair of their own, so that no edge of one lies on that of another.
 */
export function cutOut(
  loops: readonly (readonly Point[])[],
  across: Point,
  [low, high]: readonly [number, number],
  [from, to]: readonly [number, number],
  hair = HAIR,
): Point[][] {
  const along: Point = [-across[1], across[0]];
  const corner = (u: number, v: number): Point => [
    across[0] * u + along[0] * v,
    across[1] * u + along[1] * v,
  ];
  // Anticlockwise, a hair larger than asked.
  const box = [
    corner(low - hair, from - hair),
    corner(high + hair, from - hair),
    corner(high + hair, to + hair),
    corner(low - hair, to + hair),
  ];
  const points: Point[] = [];
  const add = (point: Point) => points.push(point) - 1;
  const edgesOf = (loop: readonly Point[]) => {
    const ids = loop.map(add);
    return ids.map((id, at) => ({
      from: id,
      to: ids[(at + 1) % ids.length] as number,
      stops: [] as { by: number; id: number }[],
    }));
  };
  const own = loops.flatMap(edgesOf);
  const sides = edgesOf(box);
  for (const side of sides) {
    const [a, b] = [points[side.from] as Point, points[side.to] as Point];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    for (const edge of own) {
      const [p, q] = [points[edge.from] as Point, points[edge.to] as Point];
      const [ex, ey] = [q[0] - p[0], q[1] - p[1]];
      const over = dx * ey - dy * ex;
      if (over === 0) {
        continue;
      }
      const by = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / over;
      const on = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / over;
      if (by > 0 && by < 1 && on >= 0 && on < 1) {
        const id = add([a[0] + dx * by, a[1] + dy * by]);
        side.stops.push({ by, id });
        edge.stops.push({ by: on, id });
      }
    }
  }
  const next = new Map<number, number[]>();
  const link = (a: number, b: number) =>
    next.set(a, [...(next.get(a) ?? []), b]);
  const middle = (a: number, b: number): Point => {
    const [p, q] = [points[a] as Point, points[b] as Point];
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  };
  const stretches = (edge: (typeof own)[number]) => {
    const ids = [
      edge.from,
      ...edge.stops.sort((a, b) => a.by - b.by).map(({ id }) => id),
      edge.to,
    ];
    return ids.slice(1).map((id, at) => [ids[at] as number, id] as const);
  };
  for (const edge of own) {
    for (const [a, b] of stretches(edge)) {
      if (!inZone([box], middle(a, b))) {
        link(a, b);
      }
    }
  }
  for (const side of sides) {
    for (const [a, b] of stretches(side)) {
      if (inZone(loops, middle(a, b))) {
        link(b, a);
      }
    }
  }
  const kept: Point[][] = [];
  for (const start of [...next.keys()]) {
    const loop: Point[] = [];
    let at = start;
    for (
      let to = next.get(at)?.pop();
      to !== undefined;
      to = next.get(at)?.pop()
    ) {
      loop.push(points[at] as Point);
      at = to;
    }
    const line = straightened(loop);
    if (line.length > 2) {
      kept.push(line);
    }
  }
  return kept;
}

/** A board that a body in one piece may hold: where it lies and how much of its faces shows. */
interface Slab {
  readonly board: Board;
  readonly shown: number;
}

/** The loops of a piece, its outline first. */
const loopsOf = ({ outline, holes }: Piece) => [outline, ...holes];

/** The middle of a triangle of a body, on a plane. */
function centreOf(body: Body, triangle: number, plane: Plane): Point {
  const corners = body.triangles[triangle] as readonly [number, number, number];
  const [a, b, c] = corners.map((at) => body.points[at] as Vec3) as [
    Vec3,
    Vec3,
    Vec3,
  ];
  return onPlane(plane, times(plus(plus(a, b), c), 1 / 3));
}

/** The most levels of faces along a way that are looked at, those with the most area first. */
const MOST_LEVELS = 40;

/** The least area of a level that may be a face of a board, of all the faces of a body. */
const LEAST_LEVEL = 0.003;

/** Every place of a body between two faces that look away from each other as those of a board do. */
function slabsOf(body: Body): Slab[] {
  const whole = body.areas.reduce((sum, area) => sum + area, 0);
  return waysOf(body).flatMap((way) => {
    const plane = planeAlong(way);
    // A round body has a level for each of its triangles, none of which is a face.
    const [tops, bottoms] = ([1, -1] as const).map((facing) =>
      levelsOf(body, way, facing)
        .filter(({ area }) => area >= whole * LEAST_LEVEL)
        .sort((a, b) => b.area - a.area)
        .slice(0, MOST_LEVELS),
    ) as [Level[], Level[]];
    return tops.flatMap((top) =>
      bottoms.flatMap((bottom): Slab[] => {
        const thickness = top.height - bottom.height;
        if (thickness < 0.3 || thickness > MOST_BOARD) {
          return [];
        }
        const cut = sectionOf(body, plane, bottom.height + thickness / 2);
        return piecesOf(cut).flatMap((piece): Slab[] => {
          const loops = loopsOf(piece);
          const area = areaWithin(loops);
          if (thickness > THIN * Math.sqrt(area)) {
            return [];
          }
          const [above, below] = [top, bottom].map(({ triangles }) =>
            triangles.reduce(
              (sum, at) =>
                inZone(loops, centreOf(body, at, plane))
                  ? sum + (body.areas[at] as number)
                  : sum,
              0,
            ),
          ) as [number, number];
          const shown = Math.min(above, below);
          return shown < area * SHOWN
            ? []
            : [
                {
                  shown,
                  board: {
                    plane,
                    high: top.height,
                    thickness,
                    loops,
                    front: [],
                    back: [],
                    slanted: false,
                  },
                },
              ];
        });
      }),
    );
  });
}

/** A point of the material of a board, just inside the first edge of its outline. */
function insideOf({ loops }: Board): Point {
  const [[ax, ay], [bx, by]] = loops[0] as [Point, Point];
  const long = Math.hypot(bx - ax, by - ay);
  // Its outline runs anticlockwise, so that its material lies to the left.
  return [
    (ax + bx) / 2 - ((by - ay) / long) * BESIDE,
    (ay + by) / 2 + ((bx - ax) / long) * BESIDE,
  ];
}

/** Whether two boards that lie along each other take the same place. */
function sameplace(one: Board, other: Board): boolean {
  return (
    Math.abs(dot(one.plane.normal, other.plane.normal)) > 0.999 &&
    one.high - one.thickness < other.high - HAIR &&
    other.high - other.thickness < one.high - HAIR &&
    (inZone(one.loops, insideOf(other)) || inZone(other.loops, insideOf(one)))
  );
}

/**
 * The boards that a body in one piece is made of, each as far as its plane reaches, over
 * the edges of those that it meets as well; null for a body that is no such piece.
 */
export function boardsWithin(body: Body): Board[] | null {
  const slabs = slabsOf(body);
  // The sheet that most of it is of comes first, as a groove leaves thinner places.
  const areas = new Map<number, number>();
  for (const { board, shown } of slabs) {
    const key =
      [...areas.keys()].find(
        (each) => Math.abs(each - board.thickness) <= SAME_THICKNESS,
      ) ?? board.thickness;
    areas.set(key, (areas.get(key) ?? 0) + shown);
  }
  const [main] = [...areas].reduce(
    (best, each) => (each[1] > best[1] ? each : best),
    [0, 0],
  );
  const isMain = ({ board }: Slab) =>
    Number(Math.abs(board.thickness - main) <= SAME_THICKNESS);
  const boards: Board[] = [];
  for (const { board } of slabs.sort(
    (a, b) => isMain(b) - isMain(a) || b.shown - a.shown,
  )) {
    if (!boards.some((each) => sameplace(each, board))) {
      boards.push(board);
    }
  }
  if (boards.length < 2) {
    return null;
  }
  const held = joined(boards, false).boards.reduce(
    (sum, board) => sum + areaWithin(board.loops) * board.thickness,
    0,
  );
  return Math.abs(held / body.volume - 1) <= WHOLE ? boards : null;
}

/** How the boards of a model go together. */
export interface Joined {
  readonly boards: readonly Board[];
  /** How many of its corners got fingers, how many boards end on another with tabs, and how many cross. */
  readonly corners: number;
  readonly tabs: number;
  readonly crossings: number;
}

/** Where one board stands by another along the line that they share. */
interface Side {
  readonly board: Board;
  readonly at: number;
  /** The line on the plane of the board: a point of it, and its direction. */
  readonly base: Point;
  readonly along: Point;
  /** The direction on the plane away from the other board. */
  readonly across: Point;
  /** How far the other reaches from the line on this plane, halfway through this one, in mm. */
  readonly half: number;
  /** How far it reaches through all the thickness of this one. */
  readonly free: number;
}

/** How high the middle of a board lies along its normal. */
const midOf = (board: Board) => board.high - board.thickness / 2;

/** Boards with a joint wherever two of them take the same place. */
export function joined(boards: readonly Board[], fingers: boolean): Joined {
  const cuts: {
    across: Point;
    u: readonly [number, number];
    v: readonly [number, number];
  }[][] = boards.map(() => []);
  let [corners, tabs, crossings] = [0, 0, 0];
  boards.forEach((a, first) => {
    boards.slice(first + 1).forEach((b, further) => {
      const second = first + 1 + further;
      const [na, nb] = [a.plane.normal, b.plane.normal];
      const way = cross(na, nb);
      const sine = Math.hypot(...way);
      if (sine < 0.1) {
        return;
      }
      const line = unit(way);
      const cosine = Math.abs(dot(na, nb));
      // The point of both middles nearest to the origin.
      const [u, v] = [cross(nb, line), cross(line, na)];
      const base = times(
        plus(times(u, midOf(a)), times(v, midOf(b))),
        1 / dot(na, u),
      );
      const sideOf = (board: Board, other: Board, at: number): Side => {
        const { plane } = board;
        const away = unit(
          minus(
            other.plane.normal,
            times(plane.normal, dot(plane.normal, other.plane.normal)),
          ),
        );
        const half = other.thickness / 2 / sine;
        return {
          board,
          at,
          base: onPlane(plane, base),
          along: onPlane(plane, line),
          across: onPlane(plane, away),
          half,
          free: half + ((board.thickness / 2) * cosine) / sine,
        };
      };
      const sides = [sideOf(a, b, first), sideOf(b, a, second)] as const;
      const pointOf = (
        { base: at, along, across }: Side,
        s: number,
        off: number,
      ): Point => [
        at[0] + along[0] * s + across[0] * off,
        at[1] + along[1] * s + across[1] * off,
      ];
      const offsets = (side: Side) => [
        0,
        side.half + BESIDE,
        -side.half - BESIDE,
      ];
      // The other boards that cross the line, and from where to where.
      const thirds = boards.flatMap((board, at) => {
        const lean = dot(line, board.plane.normal);
        if (at === first || at === second || Math.abs(lean) < 0.1) {
          return [];
        }
        const middle = (midOf(board) - dot(base, board.plane.normal)) / lean;
        const reach = board.thickness / 2 / Math.abs(lean);
        return [{ board, at, from: middle - reach, to: middle + reach }];
      });
      const stops = [
        ...thirds.flatMap(({ from, to }) => [from, to]),
        ...sides.flatMap((side) =>
          offsets(side).flatMap((off) =>
            crossingsOf(side.board.loops, pointOf(side, 0, off), side.along),
          ),
        ),
      ].sort((one, other) => one - other);
      const remove = (side: Side, from: number, to: number) => {
        const { across, base: at, along, free } = side;
        const middle = at[0] * across[0] + at[1] * across[1];
        // cutOut counts along the direction a quarter turn from the one across.
        const quarter: Point = [-across[1], across[0]];
        const start = at[0] * quarter[0] + at[1] * quarter[1];
        const sign = along[0] * quarter[0] + along[1] * quarter[1];
        const [one, other] = [start + sign * from, start + sign * to];
        cuts[side.at]?.push({
          across,
          u: [middle - free, middle + free],
          v: [Math.min(one, other), Math.max(one, other)],
        });
      };
      const [sideA, sideB] = sides;
      const runs: { kind: string; from: number; to: number }[] = [];
      for (let stop = 0; stop + 1 < stops.length; stop += 1) {
        const [from, to] = [stops[stop] as number, stops[stop + 1] as number];
        const s = (from + to) / 2;
        const within = (side: Side, off: number) =>
          inZone(side.board.loops, pointOf(side, s, off));
        if (to - from < HAIR || !sides.every((side) => within(side, 0))) {
          continue;
        }
        const point = plus(base, times(line, s));
        // How far a board itself runs on round the point, not just the material of others on its plane.
        const present = (board: Board, one: Board, other: Board) =>
          [1, -1].flatMap((i) =>
            [1, -1].filter((k) =>
              inZone(
                board.loops,
                onPlane(
                  board.plane,
                  plus(
                    point,
                    plus(
                      times(one.plane.normal, i * (one.thickness / 2 + BESIDE)),
                      times(
                        other.plane.normal,
                        k * (other.thickness / 2 + BESIDE),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ).length;
        const third = thirds.find(
          (each) =>
            each.from < s && s < each.to && present(each.board, a, b) > 0,
        );
        let kind: string;
        if (third) {
          const [one, other] = [
            present(a, b, third.board),
            present(b, a, third.board),
          ];
          const most = present(third.board, a, b);
          // Of three boards that meet in a corner the one that runs on the farthest has it, the
          // first where they are alike, and the others end before it. One that isn't there
          // itself only loses what its plane cuts of the others.
          kind =
            one === 0 || other === 0
              ? one === other
                ? "none"
                : one > 0
                  ? "first"
                  : "second"
              : most > Math.max(one, other) ||
                  (most === Math.max(one, other) &&
                    third.at < (one >= other ? first : second))
                ? "none"
                : one >= other
                  ? "first"
                  : "second";
        } else {
          const [one, other] = sides.map(
            (side) =>
              offsets(side)
                .slice(1)
                .filter((off) => within(side, off)).length,
          ) as [number, number];
          kind =
            other === 0
              ? "first"
              : one === 0
                ? "second"
                : one === 1 && other === 1
                  ? "corner"
                  : one === 2 && other === 2
                    ? "cross"
                    : one === 2
                      ? "second ends"
                      : "first ends";
        }
        const last = runs.at(-1);
        if (last?.kind === kind && from - last.to < HAIR) {
          last.to = to;
        } else {
          runs.push({ kind, from, to });
        }
      }
      for (const { kind, from, to } of runs) {
        const long = to - from;
        const sheet = Math.max(a.thickness, b.thickness);
        const most = Math.floor(long / (FINGER * sheet));
        // An odd number of fingers, so that both ends are of one board, and three where it can.
        const count =
          most >= 3
            ? most - ((most + 1) % 2)
            : long >= 3 * SHORT_FINGER * sheet
              ? 3
              : 0;
        // Boards at an angle meet without fingers, whose sides would lean.
        const toothed = fingers && count >= 3 && cosine < 0.02;
        if (kind === "first" || kind === "second" || kind === "none") {
          if (kind !== "first") {
            remove(sideA, from, to);
          }
          if (kind !== "second") {
            remove(sideB, from, to);
          }
        } else if (kind === "cross") {
          const middle = (from + to) / 2;
          remove(sideA, from, middle);
          remove(sideB, middle, to);
          crossings += 1;
        } else {
          const [through, ending] =
            kind === "first ends" ? [sideB, sideA] : [sideA, sideB];
          if (!toothed) {
            remove(ending, from, to);
            continue;
          }
          for (let at = 0; at < count; at += 1) {
            remove(
              at % 2 === 0 ? ending : through,
              from + (long * at) / count,
              from + (long * (at + 1)) / count,
            );
          }
          if (kind === "corner") {
            corners += 1;
          } else {
            tabs += 1;
          }
        }
      }
    });
  });
  return {
    boards: boards.map((board, at) => {
      const own = cuts[at] as (typeof cuts)[number];
      if (own.length === 0) {
        return board;
      }
      const loops = own.reduce<readonly (readonly Point[])[]>(
        (left, { across, u, v }, cut) =>
          cutOut(left, across, u, v, HAIR * (1 + cut / own.length)),
        board.loops,
      );
      // What the cuts leave of others on its plane, as the end of a wall, falls away.
      const pieces = piecesOf(loops).map(loopsOf);
      const most = Math.max(...pieces.map(areaWithin));
      return {
        ...board,
        loops: pieces.filter((piece) => areaWithin(piece) === most).flat(),
      };
    }),
    corners,
    tabs,
    crossings,
  };
}

/** Where a line crosses the edges of an area, by how far along it they do. */
function crossingsOf(
  loops: readonly (readonly Point[])[],
  [x, y]: Point,
  [dx, dy]: Point,
): number[] {
  const found: number[] = [];
  for (const loop of loops) {
    loop.forEach(([ax, ay], at) => {
      const [bx, by] = loop[(at + 1) % loop.length] as Point;
      const one = (ax - x) * dy - (ay - y) * dx;
      const other = (bx - x) * dy - (by - y) * dx;
      if (one > 0 !== other > 0) {
        const part = one / (one - other);
        found.push(
          (ax + (bx - ax) * part - x) * dx + (ay + (by - ay) * part - y) * dy,
        );
      }
    });
  }
  return found;
}

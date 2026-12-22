/**
 * The boards of a model whose bodies hold more than one, such as a box in one piece, and
 * how boards that take the same place go together: at a corner their edges get fingers,
 * where one ends on another it gets tabs and the other slots, and where two cross each
 * gets half a slot, so that the parts that the laser cuts hold each other and no two of
 * them take one place. Plain functions, for the thread of the work and the tests alike.
 */
import { inZone } from "../document/bed.ts";
import type { Point } from "../document/path-data.ts";
import {
  type Bounds,
  boundsOf,
  type Piece,
  piecesOf,
} from "../document/region.ts";
import {
  cross,
  dot,
  minus,
  plus,
  boundsOf as spaceOf,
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
  rimOf,
  SAME_THICKNESS,
  THIN,
  waysOf,
} from "./plates.ts";
import {
  onPlane,
  STRAIGHT,
  sectionOf,
  spaceAt,
  straightened,
} from "./section.ts";

/** How much more than asked a cut takes away, in mm, so that no edge lies on another: far less than a laser sees. */
export const HAIR = 1e-4;

/** How far beside a board the material of the other is looked for, in mm. */
const BESIDE = 0.05;

/** Where between the faces of a board the other must be for both to take the same place, from its middle to its face. */
const DEEP = [-0.6, 0, 0.6] as const;

/** How far what stands on a board may hide it, by half the thickness of the board: a few boards side by side. */
const STANDING = 8;

/** How long a finger is about, by the thickness of the sheet. */
const FINGER = 2.5;

/** How long one is at least, where an edge has no room for three of that length. */
const SHORT_FINGER = 1.2;

/** How much of a part of a board both of its faces show at least, the rest of it being the edges of others. */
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

/** The loops of a piece, its outline first. */
const loopsOf = ({ outline, holes }: Piece) => [outline, ...holes];

/** A board that a body in one piece may hold: where it lies, and how much of it shows on both faces. */
interface Slab {
  readonly board: Board & { readonly faces: Faces };
  /** The flat faces of the body that it lies between. */
  readonly top: Level;
  readonly bottom: Level;
  /** The area that both of its faces cover, in mm², and a point there. */
  readonly shown: number;
  readonly at: Point;
}

type Faces = NonNullable<Board["faces"]>;

/** The most levels of faces along a way that are looked at, those with the most area first. */
const MOST_LEVELS = 60;

/** The least area of a level that may be a face of a board, of all the faces of a body. */
const LEAST_LEVEL = 0.0005;

/** How many places along each side of a board tell where both of its faces show. */
const PLACES = 48;

/** Whether a point of a board is its own: where both of its faces show, not only what its plane cuts of others. */
export function ownAt({ loops, faces, own }: Board, point: Point): boolean {
  return (
    inZone(loops, point) &&
    (own ? own.at(point) : !faces || faces.every((face) => inZone(face, point)))
  );
}

/**
 * Whether a board goes on from a point along a direction, though something may stand on
 * it there: what its plane holds is its own at once, or after what stands on it.
 */
function goesOn(board: Board, from: Vec3, way: Vec3): boolean {
  for (let step = 0; step <= STANDING; step += 1) {
    const point = onPlane(
      board.plane,
      plus(from, times(way, BESIDE + (step * board.thickness) / 2)),
    );
    if (!inZone(board.loops, point)) {
      return false;
    }
    if (ownAt(board, point)) {
      return true;
    }
  }
  return false;
}

/** The area of a part of a board that is its own, in mm², and a point there; none where nothing is. */
function ownArea(
  board: Board,
  loops: readonly (readonly Point[])[],
): { readonly area: number; readonly at: Point } | null {
  const box = boundsOf(loops) as Bounds;
  const [w, h] = [box.width / PLACES, box.height / PLACES];
  const own = Array.from(
    { length: PLACES ** 2 },
    (_, at): Point => [
      box.x + ((at % PLACES) + 0.5) * w,
      box.y + (Math.floor(at / PLACES) + 0.5) * h,
    ],
  ).filter((point) => inZone(loops, point) && ownAt(board, point));
  const [first] = own;
  return first ? { area: own.length * w * h, at: first } : null;
}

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
        .slice(0, MOST_LEVELS)
        .map((level) => ({
          ...level,
          rim: rimOf(body, level.triangles, plane),
        })),
    ) as [Rimmed[], Rimmed[]];
    return tops.flatMap((top) =>
      bottoms.flatMap((bottom): Slab[] => {
        const thickness = top.height - bottom.height;
        // The least area that a board so thick has.
        const least = (thickness / THIN) ** 2;
        if (
          thickness < 0.3 ||
          thickness > MOST_BOARD ||
          Math.min(top.area, bottom.area) < least
        ) {
          return [];
        }
        const board = {
          plane,
          high: top.height,
          thickness,
          loops: sectionOf(body, plane, bottom.height + thickness / 2),
          front: [],
          back: [],
          slanted: false,
          faces: [top.rim, bottom.rim] as const,
        };
        const own = ownArea(board, top.rim);
        return own && own.area >= least
          ? [{ board, top, bottom, shown: own.area, at: own.at }]
          : [];
      }),
    );
  });
}

/** A level with the closed lines round its faces. */
type Rimmed = Level & { readonly rim: Point[][] };

/**
 * Whether two places along each other are of one board, as a groove is of the board that
 * it is cut into: they share a face that runs from one to the other.
 */
function sameBoard(one: Slab, other: Slab): boolean {
  const [a, b] = [one.board, other.board];
  if (a.plane.normal !== b.plane.normal) {
    return false;
  }
  const shared =
    one.top === other.top
      ? a.faces[0]
      : one.bottom === other.bottom
        ? a.faces[1]
        : null;
  return (
    shared !== null &&
    piecesOf(shared).some((piece) =>
      [one.at, other.at].every((at) => inZone(loopsOf(piece), at)),
    )
  );
}

/**
 * The boards that a body in one piece is made of, each with all that its plane cuts of
 * the body and the faces that tell which of it is its own; null for a body that is no
 * such piece.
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
  const kept: Slab[] = [];
  for (const slab of slabs.sort(
    (a, b) => isMain(b) - isMain(a) || b.shown - a.shown,
  )) {
    const at = kept.findIndex((each) => sameBoard(each, slab));
    const found = kept[at];
    if (!found) {
      kept.push(slab);
      continue;
    }
    // Where it is thinner or thicker, the board goes on.
    const [top, bottom] = found.board.faces;
    kept[at] = {
      ...found,
      board: {
        ...found.board,
        faces: [
          slab.top === found.top ? top : [...top, ...slab.board.faces[0]],
          slab.bottom === found.bottom
            ? bottom
            : [...bottom, ...slab.board.faces[1]],
        ],
      },
    };
  }
  const boards = kept.map(({ board }) => board);
  const parts = joined(boards, false);
  return parts.boards.flat().length > 1 &&
    Math.abs(volumeOf(parts) / body.volume - 1) <= WHOLE
    ? boards
    : null;
}

/** How the boards of a model go together. */
export interface Joined {
  /** Each board as it is cut out, more than one part where others run right through it or its plane holds several. */
  readonly boards: readonly (readonly Board[])[];
  /** How many of its corners got fingers, how many boards end on another with tabs, how many cross, and how many go through a slot of another. */
  readonly corners: number;
  readonly tabs: number;
  readonly crossings: number;
  readonly passes: number;
}

/** Where one board stands by another along the line that they share. */
interface Side {
  readonly board: Board;
  readonly at: number;
  /** The line on the plane of the board: a point of it, and its direction. */
  readonly base: Point;
  readonly along: Point;
  /** The direction on the plane away from the other board, in space and on the plane. */
  readonly away: Vec3;
  readonly across: Point;
  /** How far the other reaches from the line on this plane, halfway through this one, in mm. */
  readonly half: number;
  /** How far it reaches through all the thickness of this one. */
  readonly free: number;
}

/** How much of its thickness a board reaches beyond the end of a joint at most for that to go as well. */
const TIP = 0.25;

/** How high the middle of a board lies along its normal. */
const midOf = (board: Board) => board.high - board.thickness / 2;

/** Whether two boards lie along each other, each partly between the faces of the other. */
function alongside(one: Board, other: Board): boolean {
  const way = dot(one.plane.normal, other.plane.normal);
  return (
    Math.abs(way) > 0.999 &&
    Math.abs(midOf(one) - Math.sign(way) * midOf(other)) <
      (one.thickness + other.thickness) / 2
  );
}

/** The least and the most of a board along each axis of space. */
type Box3 = readonly [Vec3, Vec3];

/** The box in space round a board. */
export function boxAround({ plane, high, thickness, loops }: Board): Box3 {
  const corners = loops
    .flat()
    .flatMap((point) =>
      [high, high - thickness].map((height) => spaceAt(plane, point, height)),
    );
  const { min, max } = spaceOf(corners);
  return [min, max];
}

/** Whether two boxes in space touch or overlap. */
export function touch([low, high]: Box3, [least, most]: Box3): boolean {
  return [0, 1, 2].every(
    (axis) =>
      (low[axis] as number) <= (most[axis] as number) + BESIDE &&
      (least[axis] as number) <= (high[axis] as number) + BESIDE,
  );
}

/** How far the volume of the parts may change by their joints, which only hand it from one to another. */
const HANDED = 0.001;

/** The volume of all the parts, in mm³. */
const volumeOf = ({ boards }: Joined) =>
  boards
    .flat()
    .reduce((sum, board) => sum + areaWithin(board.loops) * board.thickness, 0);

/**
 * Boards with a joint wherever two of them take the same place: with fingers and tabs
 * where asked, unless they would take a place twice or leave one empty, as where many
 * boards meet in a spot, else each ending at the other.
 */
export function joined(boards: readonly Board[], fingers: boolean): Joined {
  const plain = withJoints(boards, false);
  if (!fingers) {
    return plain;
  }
  const toothed = withJoints(boards, true);
  const [whole, held] = [volumeOf(plain), volumeOf(toothed)];
  return Math.abs(held - whole) <= whole * HANDED ? toothed : plain;
}

function withJoints(boards: readonly Board[], fingers: boolean): Joined {
  const cuts: {
    across: Point;
    u: readonly [number, number];
    v: readonly [number, number];
  }[][] = boards.map(() => []);
  // Each by the two boards, which meet along one line only, however often it is broken.
  const met = {
    corners: new Set<string>(),
    tabs: new Set<string>(),
    crossings: new Set<string>(),
    passes: new Set<string>(),
  };
  const boxes = boards.map(boxAround);
  boards.forEach((a, first) => {
    boards.forEach((b, second) => {
      if (
        second <= first ||
        !touch(boxes[first] as Box3, boxes[second] as Box3)
      ) {
        return;
      }
      const pair = `${first} ${second}`;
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
          away,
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
        if (
          at === first ||
          at === second ||
          Math.abs(lean) < 0.1 ||
          ![first, second].every((each) =>
            touch(boxes[each] as Box3, boxes[at] as Box3),
          )
        ) {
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
            [
              side.board.loops,
              ...(side.board.faces ?? []),
              side.board.own?.lines ?? [],
            ].flatMap((loops) =>
              crossingsOf(loops, pointOf(side, 0, off), side.along),
            ),
          ),
        ),
      ]
        .sort((one, other) => one - other)
        // Those that a file has a hair apart as one, so that nothing between them stays.
        .reduce<number[]>((kept, stop) => {
          if (stop - (kept.at(-1) ?? -Infinity) > STRAIGHT) {
            kept.push(stop);
          }
          return kept;
        }, []);
      // How far a board reaches beyond the end of a joint, in mm, where that is next to
      // nothing, as the tip of a wall whose top slopes: it would only break off.
      const beyond = (side: Side, end: number, way: 1 | -1) => {
        const rest = side.board.thickness * TIP;
        const holds = (s: number) =>
          [-0.9, 0, 0.9].some((share) =>
            inZone(
              side.board.loops,
              pointOf(side, end + way * s, share * side.half),
            ),
          );
        return holds(BESIDE) && !holds(rest) ? rest : 0;
      };
      const remove = (
        side: Side,
        from: number,
        to: number,
        [low, high] = [-side.free, side.free],
      ) => {
        const { across, base: at, along } = side;
        const middle = at[0] * across[0] + at[1] * across[1];
        // cutOut counts along the direction a quarter turn from the one across.
        const quarter: Point = [-across[1], across[0]];
        const start = at[0] * quarter[0] + at[1] * quarter[1];
        const sign = along[0] * quarter[0] + along[1] * quarter[1];
        const [one, other] = [
          start + sign * (from - beyond(side, from, -1)),
          start + sign * (to + beyond(side, to, 1)),
        ];
        cuts[side.at]?.push({
          across,
          u: [middle + low, middle + high],
          v: [Math.min(one, other), Math.max(one, other)],
        });
      };
      // What the plane of a board holds of another beyond the joint that it ends in is cut
      // off from its tabs, so that it falls away.
      const cutBehind = (side: Side, from: number, to: number) => {
        const { board, away, half } = side;
        const point = plus(base, times(line, (from + to) / 2));
        for (const way of [1, -1]) {
          const out = times(away, way);
          const face = plus(point, times(out, half));
          if (
            inZone(
              board.loops,
              onPlane(board.plane, plus(face, times(out, BESIDE))),
            ) &&
            !goesOn(board, face, out)
          ) {
            const end = half + BESIDE;
            remove(side, from, to, way > 0 ? [half, end] : [-end, -half]);
          }
        }
      };
      const [sideA, sideB] = sides;
      const runs: { kind: string; from: number; to: number }[] = [];
      for (let stop = 0; stop + 1 < stops.length; stop += 1) {
        const [from, to] = [stops[stop] as number, stops[stop + 1] as number];
        const s = (from + to) / 2;
        const within = (side: Side, off: number) =>
          inZone(side.board.loops, pointOf(side, s, off));
        // Both all through each other, not one that ends in a groove of the other.
        if (
          !sides.every((side) =>
            DEEP.every((part) => within(side, part * side.half)),
          )
        ) {
          continue;
        }
        const point = plus(base, times(line, s));
        // How far a board itself runs on round the point, not just the material of others on its plane.
        const present = (board: Board, one: Board, other: Board) =>
          [1, -1].flatMap((i) =>
            [1, -1].filter((k) => {
              const [n, m] = [
                times(one.plane.normal, i),
                times(other.plane.normal, k),
              ];
              return goesOn(
                board,
                plus(
                  point,
                  plus(
                    times(n, one.thickness / 2),
                    times(m, other.thickness / 2),
                  ),
                ),
                plus(n, m),
              );
            }),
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
            ({ board, away, half }) =>
              [1, -1].filter((way) =>
                goesOn(
                  board,
                  plus(point, times(away, way * half)),
                  times(away, way),
                ),
              ).length,
          ) as [number, number];
          kind =
            one === 0 || other === 0
              ? one === other
                ? "none"
                : one > 0
                  ? "first"
                  : "second"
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
          // Past each end of the place that both take: after a board that both end on
          // there, as the floor below two dividers, whose place is no more of theirs.
          const past = ([-1, 1] as const).map((way) => {
            const end = (way < 0 ? from : to) + way * BESIDE;
            const point = plus(base, times(line, end));
            const floor = boards.find(
              (each) =>
                each !== a &&
                each !== b &&
                Math.abs(dot(line, each.plane.normal)) > 0.1 &&
                Math.abs(dot(point, each.plane.normal) - midOf(each)) <
                  each.thickness / 2 &&
                inZone(each.loops, onPlane(each.plane, point)),
            );
            return floor
              ? end +
                  (way * (floor.thickness + BESIDE)) /
                    Math.abs(dot(line, floor.plane.normal))
              : end;
          });
          // Whether a board goes on there, where a slot of its own would be closed and the
          // other could not slide in.
          const closed = (side: Side) =>
            past.map((end) =>
              [1, -1].some((way) => {
                const out = times(side.away, way);
                return goesOn(
                  side.board,
                  plus(plus(base, times(line, end)), times(out, side.half)),
                  out,
                );
              }),
            ) as [boolean, boolean];
          const [[lowA, highA], [lowB, highB]] = [closed(sideA), closed(sideB)];
          if (lowA && highA && !(lowB && highB)) {
            // One that ends on both sides goes through the other, which gets the whole slot.
            remove(sideA, from, to);
            met.passes.add(pair);
          } else if (lowB && highB) {
            remove(sideB, from, to);
            met.passes.add(pair);
          } else {
            const middle = (from + to) / 2;
            const turned = (lowA || highB) && !(highA || lowB);
            remove(turned ? sideB : sideA, from, middle);
            remove(turned ? sideA : sideB, middle, to);
            met.crossings.add(pair);
          }
        } else {
          const [through, ending] =
            kind === "first ends" ? [sideB, sideA] : [sideA, sideB];
          // One that ends on the other face of the same board has its tabs there already.
          const behind = boards.some(
            (each, at) =>
              at < ending.at &&
              each !== through.board &&
              alongside(each, ending.board) &&
              [1, -1].some((way) => {
                const out = times(through.board.plane.normal, way);
                return goesOn(
                  each,
                  plus(
                    plus(base, times(line, (from + to) / 2)),
                    times(out, through.board.thickness / 2),
                  ),
                  out,
                );
              }),
          );
          if (!toothed || behind) {
            remove(ending, from, to);
            continue;
          }
          for (const side of kind === "corner" ? sides : [ending]) {
            cutBehind(side, from, to);
          }
          for (let at = 0; at < count; at += 1) {
            remove(
              at % 2 === 0 ? ending : through,
              from + (long * at) / count,
              from + (long * (at + 1)) / count,
            );
          }
          met[kind === "corner" ? "corners" : "tabs"].add(pair);
        }
      }
    });
  });
  return {
    boards: boards.map((board, at) => {
      const own = cuts[at] as (typeof cuts)[number];
      const { faces, own: owned, ...rest } = board;
      if (own.length === 0 && !faces && !owned) {
        return [board];
      }
      const loops = own.reduce<readonly (readonly Point[])[]>(
        (left, { across, u, v }, cut) =>
          cutOut(left, across, u, v, HAIR * (1 + cut / own.length)),
        board.loops,
      );
      // What its plane still holds of others, and slivers beyond a joint, fall away.
      return piecesOf(loops)
        .map(loopsOf)
        .filter(
          (piece) =>
            areaWithin(piece) >= board.thickness ** 2 &&
            (ownArea(board, piece)?.area ?? 0) >= areaWithin(piece) * SHOWN,
        )
        .sort((one, other) => areaWithin(other) - areaWithin(one))
        .map((piece) => ({ ...rest, loops: piece }));
    }),
    corners: met.corners.size,
    tabs: met.tabs.size,
    crossings: met.crossings.size,
    passes: met.passes.size,
  };
}

/** Where a line crosses the edges of an area, by how far along it they do. */
export function crossingsOf(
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

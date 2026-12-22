/**
 * The boards of a model cut from another sheet than it was drawn for, as large as before:
 * its joints fit boards as thick as its own alone, so that they are forgotten and made
 * anew. Each board takes back all that lies in its plane, the ends of the others in its
 * slots and at its edges too, and gets as thick as the sheet; then joints.ts gives the
 * boards that take one place fingers, tabs and slots again. Plain functions, for the
 * thread of the work and the tests alike.
 */
import { inZone } from "../document/bed.ts";
import type { Point } from "../document/path-data.ts";
import { cross, dot, plus, times } from "../papercraft/mesh.ts";
import type { Body } from "./bodies.ts";
import {
  boxAround,
  crossingsOf,
  cutOut,
  HAIR,
  ownAt,
  touch,
} from "./joints.ts";
import { areaWithin, type Board, isAsThick, SAME_THICKNESS } from "./plates.ts";
import { onPlane, STRAIGHT, sectionOf, spaceAt } from "./section.ts";
import { united } from "./union.ts";

/** How much less of the others may go on beyond one face of a board than beyond the other for it to be the outer one. */
const OUTER = 0.5;

/** The cosine of the angle within which two boards lie along each other. */
const PARALLEL = 0.995;

/** How far beside a strip it is looked whether the board goes on there, in mm. */
const BESIDE = 0.05;

/** How far the lines run along a strip where what is a board's own may change, in mm: farther than any model. */
const FAR = 1e5;

/** Where another board runs through the plane of a board, before and now: across which direction, and from where to where. */
interface Strip {
  readonly across: Point;
  readonly before: readonly [number, number];
  readonly now: readonly [number, number];
}

/** A board before it took the sheet and after. */
interface Change {
  readonly before: Board;
  readonly now: Board;
}

/** Where the middle of a board lies between its faces, along its normal. */
function middleOf({ high, thickness }: Board): number {
  return high - thickness / 2;
}

/**
 * Where a board runs through the plane of another, halfway through both: across which
 * direction, the way that its laser side looks, and from where to where; null for two
 * that lie along each other.
 */
function stripOf(
  through: Board,
  board: Board,
): { across: Point; reach: readonly [number, number] } | null {
  const { plane } = board;
  const way = through.plane.normal;
  const sine = Math.hypot(...cross(plane.normal, way));
  if (sine < 0.1) {
    return null;
  }
  const [x, y] = onPlane(plane, way);
  const middle =
    (middleOf(through) - middleOf(board) * dot(plane.normal, way)) / sine;
  const half = through.thickness / 2 / sine;
  return {
    across: [x / sine, y / sine],
    reach: [middle - half, middle + half],
  };
}

/** The strips of the others that touch a board, on its plane. */
function stripsOf(board: Board, others: readonly Change[]): Strip[] {
  return others.flatMap(({ before, now }): Strip[] => {
    const [was, is] = [stripOf(before, board), stripOf(now, board)];
    return was && is
      ? [{ across: was.across, before: was.reach, now: is.reach }]
      : [];
  });
}

/** A point of a plane so far across a direction and along the one a quarter turn from it. */
function pointAt([a, b]: Point, off: number, along: number): Point {
  return [a * off - b * along, b * off + a * along];
}

/** The stretches along a line across a direction, from and to, in which every point is alike by the lines that cross it. */
function stretches(
  lines: readonly (readonly Point[])[],
  across: Point,
  off: number,
): [number, number][] {
  const [a, b] = across;
  const stops = crossingsOf(lines, pointAt(across, off, 0), [-b, a]).sort(
    (one, other) => one - other,
  );
  return stops.slice(1).map((to, at) => [stops[at] as number, to]);
}

/** How many places along each side of a board tell what lies before its faces. */
const PLACES = 5;

/** The places of a board that tell what lies before its faces, on its plane. */
function placesOn({ loops }: Board): Point[] {
  const outline = loops[0] as Point[];
  const [xs, ys] = [0, 1].map((axis) => {
    const along = outline.map((point) => point[axis] as number);
    const low = Math.min(...along);
    const long = Math.max(...along) - low;
    return Array.from(
      { length: PLACES },
      (_, at) => low + ((at + 0.5) / PLACES) * long,
    );
  }) as [number[], number[]];
  return xs
    .flatMap((x) => ys.map((y): Point => [x, y]))
    .filter((point) => inZone(loops, point));
}

/**
 * Which face of a board looks out of the model where the other looks at boards, 1 for its
 * laser side and -1 for its back; 0 where both do or neither.
 */
function openFace(board: Board, all: readonly Board[]): 1 | -1 | 0 {
  const { plane } = board;
  const places = placesOn(board);
  const middle = middleOf(board);
  const looksAt = (side: 1 | -1) =>
    places.filter((place) => {
      const from = spaceAt(plane, place, middle);
      return all.some((other) => {
        const slope = dot(plane.normal, other.plane.normal) * side;
        const way = (middleOf(other) - dot(from, other.plane.normal)) / slope;
        return (
          other !== board &&
          Math.abs(slope) > 0.1 &&
          way > 0 &&
          inZone(
            other.loops,
            onPlane(other.plane, plus(from, times(plane.normal, way * side))),
          )
        );
      });
    }).length;
  const [out, back] = [looksAt(1), looksAt(-1)].map(
    (seen) => seen * 2 >= places.length,
  );
  return out === back ? 0 : back ? 1 : -1;
}

/**
 * Which face of a board stays where it is as it gets another thickness, so that a box
 * stays as large outside: 1 for its laser side and -1 for its back. That is the one that
 * looks out of the model where the other looks at boards, as at the wall across the room;
 * else the one beyond which less of the others goes on, as of a back in an open shelf. 0
 * for a board between others, which keeps its middle.
 */
function outerFace(
  board: Board,
  others: readonly Board[],
  all: readonly Board[],
): 1 | -1 | 0 {
  const open = openFace(board, all);
  if (open !== 0) {
    return open;
  }
  const [below, above] = others.reduce<[number, number]>(
    (sums, other) => {
      const strip = stripOf(board, other);
      if (!strip) {
        return sums;
      }
      const { across, reach } = strip;
      const beyond = (off: number) =>
        stretches([...other.loops, ...(other.faces ?? []).flat()], across, off)
          .filter(([from, to]) =>
            ownAt(other, pointAt(across, off, (from + to) / 2)),
          )
          .reduce((sum, [from, to]) => sum + to - from, 0);
      return [
        sums[0] + beyond(reach[0] - BESIDE),
        sums[1] + beyond(reach[1] + BESIDE),
      ];
    },
    [0, 0],
  );
  return above < below * OUTER ? 1 : below < above * OUTER ? -1 : 0;
}

/**
 * How far the middle of a board lies from that of another along its normal, in mm, where
 * the one lies over the other, as a sign on a wall; null where they don't lie along each
 * other or not over each other.
 */
function offFrom(one: Board, other: Board): number | null {
  const { normal } = other.plane;
  if (Math.abs(dot(one.plane.normal, normal)) < PARALLEL) {
    return null;
  }
  const over = placesOn(one)
    .map((place) => spaceAt(one.plane, place, middleOf(one)))
    .find((point) => inZone(other.loops, onPlane(other.plane, point)));
  return over ? dot(over, normal) - middleOf(other) : null;
}

/** How deep two boards lie in each other that lie along each other, in mm; 0 where they don't. */
function depthIn(one: Board, other: Board): number {
  const off = offFrom(one, other);
  return off === null
    ? 0
    : Math.max(0, (one.thickness + other.thickness) / 2 - Math.abs(off));
}

/**
 * The boards that lie on another along it, as a sign glued on a wall, moved to its face as
 * it is now, the smaller to the larger one.
 */
function resting(
  changes: readonly Change[],
  beside: readonly (readonly number[])[],
): Change[] {
  const sizes = changes.map(({ before }) => Math.abs(areaWithin(before.loops)));
  const moved = [...changes];
  const order = changes
    .map((_, at) => at)
    .sort((a, b) => (sizes[b] as number) - (sizes[a] as number));
  order.forEach((at, place) => {
    const { before, now } = moved[at] as Change;
    for (const other of order.slice(0, place)) {
      const wall = moved[other] as Change;
      const off = (beside[at] as readonly number[]).includes(other)
        ? offFrom(before, wall.before)
        : null;
      const thick = (before.thickness + wall.before.thickness) / 2;
      if (off === null || Math.abs(Math.abs(off) - thick) > BESIDE) {
        continue;
      }
      // Along the normal of the wall: where its middle was, and where it comes to lie.
      const from = middleOf(wall.before) + off;
      const to =
        middleOf(wall.now) +
        (Math.sign(off) * (now.thickness + wall.now.thickness)) / 2;
      const along = Math.sign(
        dot(before.plane.normal, wall.before.plane.normal),
      );
      const middle = middleOf(before) + (to - from) * along;
      moved[at] = { before, now: { ...now, high: middle + now.thickness / 2 } };
      return;
    }
  });
  return moved;
}

/**
 * Whether a point of what the plane of a board holds is its own: where it was before,
 * apart from its fingers, tabs and slots. In the strip of another board it is where the
 * board goes on to both sides of it, and beside that one as it is now, where the board
 * goes on to that side.
 */
function ownIn(
  strips: readonly Strip[],
  before: (point: Point) => boolean,
): (point: Point) => boolean {
  return ([x, y]) => {
    const offIn = ({ across: [a, b] }: Strip) => x * a + y * b;
    const at = strips.findIndex((strip) => {
      const off = offIn(strip);
      return off > strip.before[0] && off < strip.before[1];
    });
    const strip = strips[at];
    if (!strip) {
      return before([x, y]);
    }
    const off = offIn(strip);
    const [a, b] = strip.across;
    const [low, high] = strip.before;
    const others = ownIn(strips.toSpliced(at, 1), before);
    const ends = [
      ...(off <= strip.now[1] ? [low - BESIDE] : []),
      ...(off >= strip.now[0] ? [high + BESIDE] : []),
    ];
    return ends.every((end) =>
      others([x + a * (end - off), y + b * (end - off)]),
    );
  };
}

/** The edges of a strip, before and now, as lines long enough to cross every other. */
function edgesOf({ across, before, now }: Strip): Point[][] {
  return [...before, ...now].map((off) => [
    pointAt(across, off, FAR),
    pointAt(across, off, -FAR),
  ]);
}

/**
 * The edges of an area, each a bit longer at both ends: what lies in the strip of another
 * board takes after what lies beside it, so that it changes along the strip where an edge
 * that ends there would run on.
 */
function lengthened(
  loops: readonly (readonly Point[])[],
  strips: readonly Strip[],
): Point[][] {
  const width =
    Math.max(0, ...strips.map(({ before: [low, high] }) => high - low)) * 2;
  return loops.flatMap((loop) =>
    loop.map(([ax, ay], at): Point[] => {
      const [bx, by] = loop[(at + 1) % loop.length] as Point;
      const more = width / Math.hypot(bx - ax, by - ay);
      const [dx, dy] = [(bx - ax) * more, (by - ay) * more];
      return [
        [ax - dx, ay - dy],
        [bx + dx, by + dy],
      ];
    }),
  );
}

/**
 * What the plane of a board holds, with the others as thick as they are now: where one of
 * them became thicker, its strip and what runs into it reach as far as it does.
 */
function widened(
  loops: readonly (readonly Point[])[],
  strips: readonly Strip[],
): Point[][] {
  const wider = strips.filter(
    ({ before, now }) => now[0] < before[0] || now[1] > before[1],
  );
  const more = wider.flatMap(({ across, before, now }) =>
    // Just inside both faces of the strip, where it or another has material.
    [before[0] + BESIDE, before[1] - BESIDE].flatMap((off) =>
      stretches(loops, across, off)
        .filter(([from, to]) =>
          inZone(loops, pointAt(across, off, (from + to) / 2)),
        )
        .map(([from, to]) => [
          pointAt(across, now[0], from),
          pointAt(across, now[1], from),
          pointAt(across, now[1], to),
          pointAt(across, now[0], to),
        ]),
    ),
  );
  return more.length > 0
    ? united([...loops, ...more])
    : ([...loops] as Point[][]);
}

/**
 * Whether what the plane of a board holds goes on at a point that a board now thinner has
 * left: there it is what lies beside the strip of that one, on the side that it left.
 */
function goesOnIn(
  loops: readonly (readonly Point[])[],
  strips: readonly Strip[],
): (point: Point) => boolean {
  return (point) => {
    for (const [at, { across, before, now }] of strips.entries()) {
      const off = point[0] * across[0] + point[1] * across[1];
      if (off <= before[0] || off >= before[1]) {
        continue;
      }
      const side =
        off < now[0]
          ? before[0] - BESIDE
          : off > now[1]
            ? before[1] + BESIDE
            : off;
      if (side !== off) {
        return goesOnIn(
          loops,
          strips.toSpliced(at, 1),
        )([
          point[0] + across[0] * (side - off),
          point[1] + across[1] * (side - off),
        ]);
      }
    }
    return inZone(loops, point);
  };
}

/**
 * What the plane of a board holds without what its fingers and tabs reached beyond the
 * others as they were, where those are thinner now.
 */
function trimmed(
  loops: readonly (readonly Point[])[],
  strips: readonly Strip[],
): Point[][] {
  const lines = [...lengthened(loops, strips), ...strips.flatMap(edgesOf)];
  const goesOn = goesOnIn(loops, strips);
  const cuts = strips.flatMap(({ across, before, now }) =>
    (
      [
        [before[0], now[0]],
        [now[1], before[1]],
      ] as const
    ).flatMap(([low, high]) => {
      const off = (low + high) / 2;
      return high - low <= STRAIGHT
        ? []
        : stretches(lines, across, off)
            .filter(([from, to]) => {
              const point = pointAt(across, off, (from + to) / 2);
              return inZone(loops, point) && !goesOn(point);
            })
            .map(([from, to]) => ({ across, low, high, from, to }));
    }),
  );
  return cuts.reduce<Point[][]>(
    (left, { across, low, high, from, to }, at) =>
      cutOut(
        left,
        across,
        [low, high],
        [from, to],
        HAIR * (1 + at / cuts.length),
      ),
    loops as Point[][],
  );
}

/** Which others the box of each board touches, by their places in the list. */
function besideEach(boards: readonly Board[]): number[][] {
  const boxes = boards.map(boxAround);
  return boxes.map((box, at) =>
    boxes.flatMap((other, index) =>
      index !== at && touch(box, other) ? [index] : [],
    ),
  );
}

/**
 * Whether the model stands together from boards as thick as this: one of them touches
 * another board. Parts that lie apart, as a file made for the laser has them, keep joints
 * that nobody could make anew, and a single thick body is no board to make thinner.
 */
export function standsOf(boards: readonly Board[], thickness: number): boolean {
  return besideEach(boards).some(
    (others, at) =>
      others.length > 0 &&
      isAsThick((boards[at] as Board).thickness, thickness),
  );
}

/**
 * The boards as thick as a sheet, those that were as thick as another, with all that lies
 * in their planes; the others as they are. Null where some would run into each other.
 */
export function resheeted(
  boards: readonly { readonly board: Board; readonly body: Body }[],
  from: number,
  sheet: number,
): Board[] | null {
  const all = boards.map(({ board }) => board);
  const beside = besideEach(all);
  const grown = boards.map(({ board }, at): Change => {
    const { high, thickness } = board;
    if (!isAsThick(thickness, from)) {
      return { before: board, now: board };
    }
    const face = outerFace(
      board,
      (beside[at] as number[]).map((other) => all[other] as Board),
      all,
    );
    return {
      before: board,
      now: {
        ...board,
        thickness: sheet,
        // Its middle moves by half of what it gets thicker, away from the face that stays.
        high: high + ((1 - face) * (sheet - thickness)) / 2,
      },
    };
  });
  const changes = resting(grown, beside);
  // Two that lie along each other a bit apart may have no room to get thicker.
  const crowded = besideEach(changes.map(({ now }) => now)).some((near, at) =>
    near.some((other) => {
      const [one, two] = [changes[at] as Change, changes[other] as Change];
      return (
        depthIn(one.now, two.now) >
        depthIn(one.before, two.before) + SAME_THICKNESS
      );
    }),
  );
  if (crowded) {
    return null;
  }
  return changes.map(({ before, now }, at) => {
    const others = beside[at] as number[];
    const strips = stripsOf(
      before,
      others.map((other) => changes[other] as Change),
    );
    const bodies = new Set(others.map((other) => boards[other]?.body as Body));
    const middle = middleOf(before);
    return {
      ...now,
      loops: trimmed(
        widened(
          united([
            ...before.loops,
            ...[...bodies].flatMap((body) =>
              sectionOf(body, before.plane, middle),
            ),
          ]),
          strips,
        ),
        strips,
      ),
      own: {
        at: ownIn(strips, (point) => ownAt(before, point)),
        lines: [
          ...lengthened(before.loops, strips),
          ...strips.flatMap(edgesOf),
        ],
      },
    };
  });
}

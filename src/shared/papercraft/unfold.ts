/**
 * A model of flat faces unfolded into a paper net: each face laid flat beside the face
 * it folds from, turned about their shared edge, as long as it overlaps no face laid
 * before and the piece still fits onto a sheet; where it would, that edge is cut, and a
 * face that fits nowhere starts a new piece. The longest edges fold first, and of
 * several ways, from several faces and in several orders, the one with the fewest
 * pieces, then the shortest cuts, then the smallest pieces is kept, so that pieces are
 * as large as they can be and as few edges are cut as can be. Every edge that two faces
 * share is either folded, in one piece, or cut, a seam that is glued once.
 *
 * The net is in mm, y up, each face as seen from outside the model, which is the side
 * that is printed.
 */
import {
  cross,
  dot,
  edgesOf,
  length,
  minus,
  type Solid,
  unit,
  type Vec3,
} from "./mesh.ts";
import {
  convexHull,
  cornerAngle,
  fits,
  overlaps,
  type Point,
  type Shape,
  shapeOf,
} from "./plane.ts";

/** A side of a face: the edge from its corner `at` to the next. */
export interface Side {
  readonly face: number;
  readonly at: number;
}

/** A face laid flat in a piece. */
export interface PlacedFace {
  readonly face: number;
  /** Its corners in the net, one for each corner of the face. */
  readonly points: readonly Point[];
}

/** How a fold bends, seen from the printed side: away from it, or towards it. */
export type FoldKind = "mountain" | "valley" | "flat";

/** An edge folded between two faces of a piece. */
export interface Fold {
  /** The side of the face it folds from, laid before. */
  readonly from: Side;
  /** The side of the face that folds, the same edge the other way round. */
  readonly to: Side;
  readonly kind: FoldKind;
  /**
   * How far the face turns, in radians: positive away from the printed side, as at a
   * convex edge, negative towards it.
   */
  readonly angle: number;
}

/** A piece of the net: its faces, the first laid first, and its folds, each in the order laid. */
export interface Piece {
  readonly faces: readonly PlacedFace[];
  readonly folds: readonly Fold[];
}

/** An edge of two faces cut apart, which is glued: its two sides, each in its piece. */
export interface Seam {
  readonly sides: readonly [Side & { piece: number }, Side & { piece: number }];
  readonly length: number;
}

/** The net of a model. */
export interface Unfolded {
  readonly pieces: readonly Piece[];
  readonly seams: readonly Seam[];
  /** The sides of one face only, where the model is open, which are cut and glued to nothing. */
  readonly open: readonly Side[];
}

/** What the unfolding keeps to. */
export interface UnfoldOptions {
  /** The room that one piece may take on a sheet, in mm; none for no limit. */
  readonly room?:
    | { readonly width: number; readonly height: number }
    | undefined;
  /** How many ways it tries at most; the best is kept. */
  readonly tries?: number | undefined;
  /**
   * What else makes a way worse, after more pieces and before longer cuts, such as the
   * tabs that find no room; none unless given.
   */
  readonly worse?: ((unfolded: Unfolded) => number) | undefined;
}

/** The ways it tries: the longest edges first, the nearest faces first, or the farthest. */
const ORDERS = ["long", "near", "deep"] as const;

/** Where a cut ends at a corner where the model curves less than this, in radians, the paper gapes too little for a tab. */
const NARROW = (25 * Math.PI) / 180;

/** A fold smaller than this, in radians, is no crease: two faces all but in one plane, as of two colours. */
export const FLAT_FOLD = (0.5 * Math.PI) / 180;

/** The corners of a face in its own plane: from its first corner, x along its first side, y to its left. */
export function faceFrame(
  solid: Solid,
  face: number,
): { origin: Vec3; u: Vec3; v: Vec3; points: Point[] } {
  const { corners, normal } = solid.faces[face] as Solid["faces"][number];
  const origin = solid.positions[corners[0] as number] as Vec3;
  const u = unit(minus(solid.positions[corners[1] as number] as Vec3, origin));
  const v = cross(normal, u);
  return {
    origin,
    u,
    v,
    points: corners.map((corner) => {
      const offset = minus(solid.positions[corner] as Vec3, origin);
      return [dot(offset, u), dot(offset, v)] as Point;
    }),
  };
}

/**
 * The corners of a face laid beside a side of another face in the net, folded flat
 * about their shared edge: the face's own side `at` is the same edge the other way
 * round. The two corners of the edge lie exactly where the other face has them.
 */
export function hinged(
  own: readonly Point[],
  at: number,
  a: Point,
  b: Point,
): Point[] {
  // The edge runs from b to a in the face, as from a to b in the other.
  const gb = own[at] as Point;
  const ga = own[(at + 1) % own.length] as Point;
  const turn =
    Math.atan2(b[1] - a[1], b[0] - a[0]) -
    Math.atan2(gb[1] - ga[1], gb[0] - ga[0]);
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const moved = own.map(([x, y]): Point => {
    const dx = x - ga[0];
    const dy = y - ga[1];
    return [a[0] + dx * cos - dy * sin, a[1] + dx * sin + dy * cos];
  });
  moved[at] = b;
  moved[(at + 1) % own.length] = a;
  return moved;
}

/** How a face folds from another across their edge, and how far. */
export function foldOf(
  solid: Solid,
  from: Side,
  to: Side,
): { kind: FoldKind; angle: number } {
  const a = solid.faces[from.face] as Solid["faces"][number];
  const b = solid.faces[to.face] as Solid["faces"][number];
  const bend = Math.acos(Math.max(-1, Math.min(1, dot(a.normal, b.normal))));
  // The way into the other face from the edge, in its plane: below this face's plane,
  // the edge is convex and the paper folds away. Not the other face's middle, which
  // lies outside a face of the shape of an L.
  const p = solid.positions[b.corners[to.at] as number] as Vec3;
  const q = solid.positions[
    b.corners[(to.at + 1) % b.corners.length] as number
  ] as Vec3;
  const convex = dot(a.normal, cross(b.normal, minus(q, p))) < 0;
  // A fold of hardly a degree is no crease, but the paper still bends by it.
  return {
    kind: bend < FLAT_FOLD ? "flat" : convex ? "mountain" : "valley",
    angle: convex ? bend : -bend,
  };
}

interface Candidate {
  readonly from: Side;
  readonly to: Side;
  /** The order it is tried in: the smallest first, by each number in turn. */
  readonly key: readonly number[];
}

/** A heap of candidates, the smallest key on top. */
class Queue {
  readonly #items: Candidate[] = [];

  get size(): number {
    return this.#items.length;
  }

  static #less(a: Candidate, b: Candidate): boolean {
    // The first number where they differ decides; keys alike are not less.
    const at = a.key.findIndex((x, index) => x !== b.key[index]);
    return (a.key[at] as number) < (b.key[at] as number);
  }

  push(item: Candidate): void {
    const items = this.#items;
    items.push(item);
    let at = items.length - 1;
    while (at > 0) {
      const up = (at - 1) >> 1;
      if (!Queue.#less(item, items[up] as Candidate)) {
        break;
      }
      items[at] = items[up] as Candidate;
      at = up;
    }
    items[at] = item;
  }

  pop(): Candidate {
    const items = this.#items;
    const top = items[0] as Candidate;
    const last = items.pop() as Candidate;
    if (items.length > 0) {
      let at = 0;
      for (;;) {
        const left = 2 * at + 1;
        if (left >= items.length) {
          break;
        }
        const right = left + 1;
        const child =
          right < items.length &&
          Queue.#less(items[right] as Candidate, items[left] as Candidate)
            ? right
            : left;
        if (!Queue.#less(items[child] as Candidate, last)) {
          break;
        }
        items[at] = items[child] as Candidate;
        at = child;
      }
      items[at] = last;
    }
    return top;
  }
}

/** The shapes of a piece in a grid of cells, to find those near a new one quickly. */
export class Grid {
  readonly #cell: number;
  readonly #cells = new Map<string, number[]>();
  readonly shapes: Shape[] = [];

  constructor(cell: number) {
    this.#cell = cell;
  }

  #keys(shape: Shape): string[] {
    const keys: string[] = [];
    const c = this.#cell;
    for (
      let x = Math.floor(shape.left / c);
      x <= Math.floor(shape.right / c);
      x += 1
    ) {
      for (
        let y = Math.floor(shape.bottom / c);
        y <= Math.floor(shape.top / c);
        y += 1
      ) {
        keys.push(`${x},${y}`);
      }
    }
    return keys;
  }

  add(shape: Shape): void {
    const index = this.shapes.length;
    this.shapes.push(shape);
    for (const key of this.#keys(shape)) {
      const list = this.#cells.get(key);
      if (list) {
        list.push(index);
      } else {
        this.#cells.set(key, [index]);
      }
    }
  }

  /** Whether a shape overlaps any shape of the grid. */
  hits(shape: Shape, margin: number): boolean {
    const seen = new Set<number>();
    for (const key of this.#keys(shape)) {
      for (const index of this.#cells.get(key) ?? []) {
        if (!seen.has(index)) {
          seen.add(index);
          if (overlaps(shape, this.shapes[index] as Shape, margin)) {
            return true;
          }
        }
      }
    }
    return false;
  }
}

/** What a way of unfolding scores: fewer pieces, then shorter cuts, then smaller pieces, is better. */
function scoreOf(unfolded: Unfolded, worse: number): readonly number[] {
  const area = unfolded.pieces.reduce((sum, piece) => {
    const points = piece.faces.flatMap((face) => face.points);
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    return (
      sum +
      (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))
    );
  }, 0);
  return [
    unfolded.pieces.length,
    worse,
    Math.round(
      unfolded.seams.reduce((sum, seam) => sum + seam.length, 0) * 1000,
    ),
    area,
  ];
}

function better(a: readonly number[], b: readonly number[]): boolean {
  for (let at = 0; at < a.length; at += 1) {
    if (a[at] !== b[at]) {
      return (a[at] as number) < (b[at] as number);
    }
  }
  return false;
}

/** The faces to start from: the largest, and others spread over the faces by their size. */
function seedsOf(solid: Solid, count: number): number[] {
  const bySize = solid.faces
    .map((_, at) => at)
    .sort(
      (a, b) =>
        (solid.faces[b] as Solid["faces"][number]).area -
          (solid.faces[a] as Solid["faces"][number]).area || a - b,
    );
  const seeds: number[] = [];
  for (let at = 0; at < count; at += 1) {
    const seed = bySize[Math.floor((at * bySize.length) / count)] as number;
    if (!seeds.includes(seed)) {
      seeds.push(seed);
    }
  }
  return seeds;
}

/**
 * The net of a model: its faces laid flat in pieces without overlap, each piece within
 * the room of a sheet where one is given. A RangeError where a face alone takes more
 * than that room.
 */
export function unfold(solid: Solid, options: UnfoldOptions = {}): Unfolded {
  const faces = solid.faces;
  const frames = faces.map((_, at) => faceFrame(solid, at).points);
  const room = options.room;
  if (room) {
    const wide = frames.findIndex(
      (points) => !fits(points, room.width, room.height),
    );
    if (wide >= 0) {
      throw new RangeError(
        `A face of the model doesn't fit onto the sheet at this size: face ${wide + 1}.`,
      );
    }
  }
  // Each side with the side of the other face along the same edge, the other way round.
  const partner = new Map<string, Side>();
  const open: Side[] = [];
  const faceAt = (at: number) => faces[at] as Solid["faces"][number];
  for (const list of edgesOf(faces.map((face) => face.corners)).values()) {
    const sides = list.map((each) => ({ face: each.polygon, at: each.at }));
    const [one, other] = sides as [Side, Side];
    const corner = (side: Side) => faceAt(side.face).corners[side.at];
    // Two faces along an edge in turn the other way round share it; any other edge is open.
    if (sides.length === 2 && corner(one) !== corner(other)) {
      partner.set(`${one.face}:${one.at}`, other);
      partner.set(`${other.face}:${other.at}`, one);
    } else {
      open.push(...sides);
    }
  }
  const edgeLength = (side: Side) => {
    const corners = faceAt(side.face).corners;
    return length(
      minus(
        solid.positions[corners[side.at] as number] as Vec3,
        solid.positions[
          corners[(side.at + 1) % corners.length] as number
        ] as Vec3,
      ),
    );
  };
  const size = Math.max(
    ...frames.flatMap((points) =>
      points.flatMap(([x, y]) => [Math.abs(x), Math.abs(y)]),
    ),
  );
  const margin = Math.max(1e-9, size * 1e-7);
  // Where a cut ends, the paper gapes by as much as the model curves at that point: a
  // narrow gap, with no room for a tab, where it curves little. How much it curves, and
  // how many edges meet there.
  const deficit = solid.positions.map(() => 2 * Math.PI);
  const degree = solid.positions.map(() => 0);
  faces.forEach((face, index) => {
    const points = frames[index] as Point[];
    face.corners.forEach((corner, at) => {
      deficit[corner] = (deficit[corner] as number) - cornerAngle(points, at);
      degree[corner] = (degree[corner] as number) + 1;
    });
  });
  for (const side of open) {
    // An open edge is cut anyway; nothing gapes there.
    deficit[faceAt(side.face).corners[side.at] as number] = Math.PI;
  }
  const cell = Math.max(
    1e-6,
    Math.sqrt(faces.reduce((sum, face) => sum + face.area, 0) / faces.length) *
      2,
  );
  const attempt = (first: number, order: (typeof ORDERS)[number]): Unfolded => {
    const placed = new Map<
      number,
      { piece: number; points: Point[]; depth: number }
    >();
    const pieces: Piece[] = [];
    const folded = new Set<string>();
    const foldsAt = solid.positions.map(() => 0);
    let sequence = 0;
    /** Whether a fold leaves only one edge at a corner to cut, where the paper would gape too little. */
    const narrow = (from: Side) => {
      const corners = faceAt(from.face).corners;
      return [corners[from.at], corners[(from.at + 1) % corners.length]].some(
        (corner) =>
          (foldsAt[corner as number] as number) + 2 ===
            (degree[corner as number] as number) &&
          (deficit[corner as number] as number) < NARROW,
      );
    };
    const bySize = faces
      .map((_, at) => at)
      .sort((a, b) => faceAt(b).area - faceAt(a).area || a - b);
    let seed: number | undefined = first;
    while (seed !== undefined) {
      const index = pieces.length;
      const own: PlacedFace[] = [];
      const folds: Fold[] = [];
      const grid = new Grid(cell);
      let hull: Point[] = [];
      const queue = new Queue();
      const lay = (face: number, points: Point[], depth: number) => {
        placed.set(face, { piece: index, points, depth });
        own.push({ face, points });
        grid.add(shapeOf(points));
        hull = convexHull([...hull, ...points]);
        faceAt(face).corners.forEach((_, at) => {
          const to = partner.get(`${face}:${at}`);
          if (to && !placed.has(to.face)) {
            const long = -edgeLength({ face, at });
            sequence += 1;
            queue.push({
              from: { face, at },
              to,
              key:
                order === "long"
                  ? [0, long, sequence]
                  : order === "near"
                    ? [0, depth, long, sequence]
                    : [0, -depth, long, sequence],
            });
          }
        });
      };
      lay(seed, frames[seed] as Point[], 0);
      while (queue.size > 0) {
        const candidate = queue.pop();
        const { from, to } = candidate;
        if (placed.has(to.face)) {
          continue;
        }
        if (candidate.key[0] === 0 && narrow(from)) {
          // Tried again last, if the face can't be laid by another edge.
          queue.push({ ...candidate, key: [1, ...candidate.key.slice(1)] });
          continue;
        }
        const base = placed.get(from.face) as {
          points: Point[];
          depth: number;
        };
        const count = base.points.length;
        const points = hinged(
          frames[to.face] as Point[],
          to.at,
          base.points[from.at] as Point,
          base.points[(from.at + 1) % count] as Point,
        );
        if (
          grid.hits(shapeOf(points), margin) ||
          (room !== undefined &&
            !fits([...hull, ...points], room.width, room.height))
        ) {
          continue;
        }
        folds.push({ from, to, ...foldOf(solid, from, to) });
        for (const corner of [
          faceAt(from.face).corners[from.at],
          faceAt(from.face).corners[(from.at + 1) % count],
        ]) {
          foldsAt[corner as number] = (foldsAt[corner as number] as number) + 1;
        }
        folded.add(`${from.face}:${from.at}`);
        folded.add(`${to.face}:${to.at}`);
        lay(to.face, points, base.depth + 1);
      }
      pieces.push({ faces: own, folds });
      seed = bySize.find((face) => !placed.has(face));
    }
    const seams: Seam[] = [];
    // Each cut edge once, from the side of the face with the smaller number.
    const rank = (side: Side) => side.face * solid.positions.length + side.at;
    for (const [key, to] of partner) {
      const [face, at] = key.split(":").map(Number) as [number, number];
      if (!folded.has(key) && rank({ face, at }) < rank(to)) {
        seams.push({
          sides: [
            { face, at, piece: (placed.get(face) as { piece: number }).piece },
            { ...to, piece: (placed.get(to.face) as { piece: number }).piece },
          ],
          length: edgeLength({ face, at }),
        });
      }
    }
    return { pieces, seams, open };
  };
  const tries = Math.max(1, options.tries ?? 12);
  const seeds = seedsOf(solid, Math.max(1, Math.ceil(tries / ORDERS.length)));
  // The best way so far, and its score once a way of as many pieces asks for it: a way
  // of more pieces is worse, and one of fewer better, whatever else it scores, so the
  // rest of the score, which may take as long as laying out the net, is worked out only
  // for ways of as many pieces as the best.
  let best: { made: Unfolded; score: readonly number[] | null } | null = null;
  const scored = (made: Unfolded) => scoreOf(made, options.worse?.(made) ?? 0);
  let tried = 0;
  for (const seed of seeds) {
    for (const order of ORDERS) {
      if (tried >= tries) {
        break;
      }
      tried += 1;
      const made = attempt(seed, order);
      const pieces = made.pieces.length;
      if (best === null || pieces < best.made.pieces.length) {
        best = { made, score: null };
      } else if (pieces === best.made.pieces.length) {
        best.score ??= scored(best.made);
        const score = scored(made);
        if (better(score, best.score)) {
          best = { made, score };
        }
      }
    }
  }
  return (best as { made: Unfolded }).made;
}

/** A turn and a shift in 3D: a point p goes to m p + t. */
interface Motion {
  readonly m: readonly [Vec3, Vec3, Vec3];
  readonly t: Vec3;
}

const STILL: Motion = {
  m: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  t: [0, 0, 0],
};

function apply({ m, t }: Motion, p: Vec3): Vec3 {
  return [dot(m[0], p) + t[0], dot(m[1], p) + t[1], dot(m[2], p) + t[2]];
}

/** First the second motion, then the first. */
function compose(first: Motion, second: Motion): Motion {
  const column = (at: number): Vec3 => [
    second.m[0][at] as number,
    second.m[1][at] as number,
    second.m[2][at] as number,
  ];
  const turned = (row: Vec3): Vec3 => [
    dot(row, column(0)),
    dot(row, column(1)),
    dot(row, column(2)),
  ];
  return {
    m: [turned(first.m[0]), turned(first.m[1]), turned(first.m[2])],
    t: apply(first, second.t),
  };
}

/** The turn by an angle about the line through a point in a direction of length 1. */
function turnAbout(at: Vec3, axis: Vec3, angle: number): Motion {
  const [x, y, z] = axis;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = 1 - c;
  const m: [Vec3, Vec3, Vec3] = [
    [c + x * x * k, x * y * k - z * s, x * z * k + y * s],
    [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
    [z * x * k - y * s, z * y * k + x * s, c + z * z * k],
  ];
  const turned = apply({ m, t: [0, 0, 0] }, at);
  return { m, t: minus(at, turned) };
}

/**
 * A piece of the net folded up again, `amount` of the way, from 0 for flat to 1 for
 * the model: the corners of each face in 3D, the first face lying where it lies in the
 * model, each other turned about its fold from the face it was laid beside. Folded the
 * whole way, the corners lie where the model has them.
 */
export function foldPiece(solid: Solid, piece: Piece, amount = 1): Vec3[][] {
  const first = piece.faces[0] as PlacedFace;
  const frame = faceFrame(solid, first.face);
  const normal = (solid.faces[first.face] as Solid["faces"][number]).normal;
  // From the net, z up out of the printed side, to the model.
  const place: Motion = {
    m: [
      [frame.u[0], frame.v[0], normal[0]],
      [frame.u[1], frame.v[1], normal[1]],
      [frame.u[2], frame.v[2], normal[2]],
    ],
    t: frame.origin,
  };
  const motions = new Map<number, Motion>([[first.face, STILL]]);
  const pointsOf = new Map(piece.faces.map((face) => [face.face, face.points]));
  for (const fold of piece.folds) {
    const points = pointsOf.get(fold.from.face) as readonly Point[];
    const a = points[fold.from.at] as Point;
    const b = points[(fold.from.at + 1) % points.length] as Point;
    const axis = unit([b[0] - a[0], b[1] - a[1], 0]);
    motions.set(
      fold.to.face,
      compose(
        motions.get(fold.from.face) as Motion,
        turnAbout([a[0], a[1], 0], axis, fold.angle * amount),
      ),
    );
  }
  return piece.faces.map((face) => {
    const motion = compose(place, motions.get(face.face) as Motion);
    return face.points.map(([x, y]) => apply(motion, [x, y, 0]));
  });
}

/** How far, in mm, the corners of a net folded up lie at most from where the model has them. */
export function foldError(solid: Solid, unfolded: Unfolded): number {
  let worst = 0;
  for (const piece of unfolded.pieces) {
    const folded = foldPiece(solid, piece);
    piece.faces.forEach((face, at) => {
      const corners = (solid.faces[face.face] as Solid["faces"][number])
        .corners;
      (folded[at] as Vec3[]).forEach((point, corner) => {
        worst = Math.max(
          worst,
          length(
            minus(point, solid.positions[corners[corner] as number] as Vec3),
          ),
        );
      });
    });
  }
  return worst;
}

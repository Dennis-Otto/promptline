/**
 * Letters cut by the laser that hold together. A stencil keeps the islands inside its
 * letters, such as the middle of an O, joined to the sheet by bridges: as few as there
 * are islands, each as short as it goes across the stroke, and not where the island
 * runs out thin. Welded letters become one piece: where they don't touch, short
 * connectors join each to its nearest neighbour just above the line they stand on, or
 * a bar along it. A cake topper is a name welded so, standing on one or two stakes.
 * Here the plan of the bridges, the connectors, the bar and the stakes, as polygons in
 * mm; the window unites and subtracts them with CanvasKit. Plain functions, so that
 * the tests run them without a page.
 */
import { inZone } from "./bed.ts";
import { type Document, type DrawObject, IDENTITY, type Id } from "./model.ts";
import { type Anchor, parsePath, pathData, toPathData } from "./path-data.ts";
import {
  type Bounds,
  boundsOf,
  outlinesOf,
  outlinesOfData,
  type Point,
} from "./region.ts";
import { isSingleLine } from "./single-line.ts";
import {
  CAP_HEIGHT,
  type OutlineFont,
  sizeForCaps,
  textOutline,
} from "./text.ts";

/** A piece of a shape: its outline, and the holes in it. */
export interface Piece {
  readonly outline: readonly Point[];
  readonly holes: readonly (readonly Point[])[];
}

/**
 * The pieces of loops, by the rule of even and odd: each loop inside an even number
 * of others is the outline of a piece, each loop right inside it a hole of it.
 */
export function piecesOf(loops: readonly (readonly Point[])[]): Piece[] {
  const around = loops.map((loop, index) =>
    loops.flatMap((other, at) =>
      at !== index && inZone([other], loop[0] as Point) ? [at] : [],
    ),
  );
  const depth = around.map((list) => list.length);
  // The loop right around a loop: of those around it, the one inside the most.
  const parent = around.map((list) =>
    list.reduce(
      (best, at) =>
        best < 0 || (depth[at] as number) > (depth[best] as number) ? at : best,
      -1,
    ),
  );
  return loops.flatMap((loop, index) =>
    (depth[index] as number) % 2 === 0
      ? [
          {
            outline: loop,
            holes: loops.filter((_, at) => parent[at] === index),
          },
        ]
      : [],
  );
}

/** The area of a loop, positive where it turns clockwise on the screen. */
function signedArea(loop: readonly Point[]): number {
  let twice = 0;
  loop.forEach(([x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length] as Point;
    twice += x * ny - nx * y;
  });
  return twice / 2;
}

/**
 * Path data whose closed parts each turn the way that the rule of the non-zero
 * winding fills as the rule of even and odd does: outlines clockwise, the holes in
 * them the other way, those in holes clockwise again. CanvasKit gives its results
 * for even and odd, but reads path data by the winding, which would fill a hole that
 * turns the wrong way; the canvas draws by the winding too.
 */
export function oriented(d: string): string {
  const parts = (parsePath(d) ?? []).filter((part) => part.anchors.length > 2);
  const loops = parts.map(
    (part) =>
      outlinesOfData(pathData({ ...part, closed: true }), IDENTITY, true)
        .loops[0] as Point[],
  );
  return toPathData(
    parts.map((part, index) => {
      const loop = loops[index] as Point[];
      const depth = loops.filter(
        (other, at) => at !== index && inZone([other], loop[0] as Point),
      ).length;
      const clockwise = signedArea(loop) > 0;
      if (clockwise === (depth % 2 === 0)) {
        return { ...part, closed: true };
      }
      const [first, ...rest] = part.anchors as [Anchor, ...Anchor[]];
      const turn = (anchor: Anchor): Anchor => ({
        at: anchor.at,
        ...(anchor.out ? { in: anchor.out } : {}),
        ...(anchor.in ? { out: anchor.in } : {}),
      });
      return { closed: true, anchors: [first, ...rest.reverse()].map(turn) };
    }),
  );
}

/** Where a ray from a point along a direction first meets a loop: how far, and which loop. */
export function rayHit(
  origin: Point,
  direction: Point,
  loops: readonly (readonly Point[])[],
): { distance: number; loop: number } | null {
  let found: { distance: number; loop: number } | null = null;
  loops.forEach((loop, index) => {
    loop.forEach((a, at) => {
      const b = loop[(at + 1) % loop.length] as Point;
      const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
      const denominator = direction[0] * ey - direction[1] * ex;
      if (Math.abs(denominator) < 1e-12) {
        return;
      }
      const [ox, oy] = [a[0] - origin[0], a[1] - origin[1]];
      const distance = (ox * ey - oy * ex) / denominator;
      const along = (ox * direction[1] - oy * direction[0]) / denominator;
      if (
        distance > 1e-6 &&
        along >= 0 &&
        along <= 1 &&
        (!found || distance < found.distance)
      ) {
        found = { distance, loop: index };
      }
    });
  });
  return found;
}

/** A rectangle of a width along the line from a point to another, as a closed polygon. */
export function band(from: Point, to: Point, width: number): Point[] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [ux, uy] =
    length > 1e-9
      ? [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
      : [1, 0];
  const [nx, ny] = [(-uy * width) / 2, (ux * width) / 2];
  return [
    [from[0] + nx, from[1] + ny],
    [to[0] + nx, to[1] + ny],
    [to[0] - nx, to[1] - ny],
    [from[0] - nx, from[1] - ny],
  ];
}

/** Path data of closed polygons. */
export function polygonData(polygons: readonly (readonly Point[])[]): string {
  const at = (value: number) => Math.round(value * 1000) / 1000 + 0;
  return polygons
    .map(
      (polygon) =>
        `${polygon.map(([x, y], index) => `${index === 0 ? "M" : "L"}${at(x)} ${at(y)}`).join(" ")} Z`,
    )
    .join(" ");
}

/** Points along a loop, a step apart. */
function alongLoop(loop: readonly Point[], step: number): Point[] {
  const points: Point[] = [];
  let left = 0;
  loop.forEach((a, at) => {
    const b = loop[(at + 1) % loop.length] as Point;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let walked = left;
    while (walked < length) {
      const share = walked / length;
      points.push([a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]);
      walked += step;
    }
    left = walked - length;
  });
  return points;
}

/** The directions that a bridge takes: up and down first, as stencils have them. */
const DIRECTIONS: readonly Point[] = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

/** A bridge that may hold an island: its polygon, how long it is, and whether the island runs thin there. */
export interface Bridge {
  readonly polygon: readonly Point[];
  readonly length: number;
  readonly thin: boolean;
}

/**
 * The bridges that may hold the island in a hole of a piece, the best first: each
 * straight up, down, left or right from the edge of the island across the stroke to
 * the outline of the piece, not into another hole; the short ones first, those where
 * the island is thinner than twice the bridge after all others. A bridge reaches a
 * little into the island and out of the piece, so that it cuts the stroke through.
 */
export function bridgesOf(
  piece: Piece,
  hole: readonly Point[],
  inside: readonly (readonly Point[])[],
  width: number,
): Bridge[] {
  const perimeter = hole.reduce((sum, point, at) => {
    const next = hole[(at + 1) % hole.length] as Point;
    return sum + Math.hypot(next[0] - point[0], next[1] - point[1]);
  }, 0);
  const step = Math.max(0.2, Math.min(width / 2, perimeter / 80));
  const across = [piece.outline, ...piece.holes];
  const island = [hole, ...inside];
  const found: Bridge[] = [];
  for (const origin of alongLoop(hole, step)) {
    for (const [dx, dy] of DIRECTIONS) {
      // Only out of the island, into the stroke.
      if (inZone([hole], [origin[0] + dx * 0.01, origin[1] + dy * 0.01])) {
        continue;
      }
      const hit = rayHit(origin, [dx, dy], across);
      if (hit?.loop !== 0) {
        continue;
      }
      const deep = rayHit(origin, [-dx, -dy], island)?.distance ?? 0;
      const into = Math.min(0.5, deep / 2);
      found.push({
        polygon: band(
          [origin[0] - dx * into, origin[1] - dy * into],
          [
            origin[0] + dx * (hit.distance + 0.5),
            origin[1] + dy * (hit.distance + 0.5),
          ],
          width,
        ),
        length: hit.distance,
        thin: deep < 2 * width,
      });
    }
  }
  return found.sort(
    (one, two) =>
      Number(one.thin) - Number(two.thin) || one.length - two.length,
  );
}

/** The share of the height of the capitals that connectors, bars and bridges are wide. */
export const JOIN_SHARE = 0.12;

/** The width of what joins letters of a height of capitals: about an eighth of it, 1 mm at least. */
export function joinWidth(capHeight: number): number {
  return Math.max(1, Math.round(capHeight * JOIN_SHARE * 100) / 100);
}

/**
 * The width of the bridges and the connectors of the letters of a text or a path, as
 * they start: that of letters whose capitals are as high as 0.7 of the size of the
 * font of a text, or of the height of a path as it shows.
 */
export function lettersWidth(object: DrawObject): number {
  if (object.kind === "text") {
    return joinWidth(object.fontSize * CAP_HEIGHT);
  }
  const box = boundsOf(Object.values(outlinesOf(object)).flat());
  return joinWidth((box?.height ?? 0) * CAP_HEIGHT);
}

/**
 * The group of a cake topper that a selection holds whole, such as when its group is
 * selected; null for any other selection.
 */
export function selectedTopper(
  document: Document,
  ids: readonly Id[],
): Id | null {
  const group = ids.length > 0 ? document.objects[ids[0] as Id]?.group : null;
  const members = Object.values(document.objects).filter(
    (object) => group && object.group === group,
  );
  return group &&
    document.groups?.[group]?.topper &&
    members.every((object) => ids.includes(object.id))
    ? group
    : null;
}

/** The most pieces that letters are joined of. */
export const MAX_PIECES = 200;

/**
 * Whether an object is letters that bridges hold and welding joins, and whether they
 * have islands: a text of outlined letters that follows no curve, or a path of two
 * loops or more, such as the letters of a text made a path; null for any other.
 */
export function lettersOf(
  object: DrawObject,
): { readonly islands: boolean } | null {
  const takes =
    object.kind === "text"
      ? object.d !== undefined &&
        object.along === undefined &&
        !isSingleLine(object.fontFamily)
      : object.kind === "path";
  const loops = takes ? outlinesOf(object).loops : [];
  if (!takes || (object.kind === "path" && loops.length < 2)) {
    return null;
  }
  // Very many letters are taken to have islands, rather than sought through.
  return {
    islands:
      loops.length > 2 * MAX_PIECES ||
      piecesOf(loops).some((piece) => piece.holes.length > 0),
  };
}

/** The points of an outline, at most about a number of them. */
function thinned(outline: readonly Point[], most: number): readonly Point[] {
  const every = Math.ceil(outline.length / most);
  return every > 1 ? outline.filter((_, at) => at % every === 0) : outline;
}

/** The two nearest points of two lists, and how far apart they are. */
function nearest(
  one: readonly Point[],
  two: readonly Point[],
): { distance: number; from: Point; to: Point } {
  let best = {
    distance: Number.POSITIVE_INFINITY,
    from: one[0] as Point,
    to: two[0] as Point,
  };
  for (const from of one) {
    for (const to of two) {
      const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
      if (distance < best.distance) {
        best = { distance, from, to };
      }
    }
  }
  return best;
}

/** Where a loop crosses the level of a height: the x of each crossing. */
export function crossings(loop: readonly Point[], y: number): number[] {
  const found: number[] = [];
  loop.forEach(([x0, y0], at) => {
    const [x1, y1] = loop[(at + 1) % loop.length] as Point;
    if (y0 > y !== y1 > y) {
      found.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
    }
  });
  return found;
}

/** A connector of a width from a point to another, reaching half its width into both. */
function connector(from: Point, to: Point, width: number): Point[] {
  const length = Math.max(Math.hypot(to[0] - from[0], to[1] - from[1]), 1e-9);
  const [ux, uy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const reach = width / 2;
  return band(
    [from[0] - ux * reach, from[1] - uy * reach],
    [to[0] + ux * reach, to[1] + uy * reach],
    width,
  );
}

/**
 * The connectors that join pieces into one. The pieces that reach down to the line
 * of the letters join each to the next along it, by a level connector just above the
 * line, at the height where the gap is least; the others, such as the dot of an i or
 * the dots of an ä, join the piece right below them, straight down, or else the
 * nearest one. Without a piece on the line, each joins the next at their nearest points.
 */
export function connectorsOf(
  pieces: readonly Piece[],
  baseline: number,
  width: number,
): Point[][] {
  const heights = [1, 1.5, 0.75, 2, 3].map((share) => baseline - share * width);
  const boxes = pieces.map(
    (piece) =>
      boundsOf([piece.outline]) as NonNullable<ReturnType<typeof boundsOf>>,
  );
  const order = pieces
    .map((_, at) => at)
    .sort(
      (one, two) =>
        (boxes[one] as Bounds).x +
        (boxes[one] as Bounds).width / 2 -
        ((boxes[two] as Bounds).x + (boxes[two] as Bounds).width / 2),
    );
  const standing = order.filter((at) =>
    heights.some((y) => crossings((pieces[at] as Piece).outline, y).length > 0),
  );
  const row = standing.length > 0 ? standing : order;
  const connectors: Point[][] = [];
  for (let next = 1; next < row.length; next += 1) {
    const one = (pieces[row[next - 1] as number] as Piece).outline;
    const two = (pieces[row[next] as number] as Piece).outline;
    // Level, at the height of the least gap where both reach it.
    let best: { y: number; from: number; to: number } | null = null;
    for (const y of standing.length > 0 ? heights : []) {
      const left = crossings(one, y);
      const right = crossings(two, y);
      const from = Math.max(...left);
      const to = Math.min(...right);
      if (
        left.length > 0 &&
        right.length > 0 &&
        to >= from &&
        (!best || to - from < best.to - best.from)
      ) {
        best = { y, from, to };
      }
    }
    if (best) {
      connectors.push(connector([best.from, best.y], [best.to, best.y], width));
    } else {
      const pair = nearest(thinned(one, 150), thinned(two, 150));
      connectors.push(connector(pair.from, pair.to, width));
    }
  }
  const outlines = standing.map((at) => (pieces[at] as Piece).outline);
  for (const at of standing.length > 0 ? order : []) {
    if (standing.includes(at)) {
      continue;
    }
    const box = boxes[at] as Bounds;
    const foot: Point = [box.x + box.width / 2, box.y + box.height];
    const below = rayHit(foot, [0, 1], outlines);
    if (below) {
      connectors.push(
        connector(foot, [foot[0], foot[1] + below.distance], width),
      );
    } else {
      // The nearest piece on the line.
      const own = thinned((pieces[at] as Piece).outline, 150);
      const pair = outlines
        .map((outline) => nearest(own, thinned(outline, 150)))
        .reduce((one, two) => (two.distance < one.distance ? two : one));
      connectors.push(connector(pair.from, pair.to, width));
    }
  }
  return connectors;
}

/** A bar along the line that the letters stand on, as wide as they are, of a width. */
export function barOf(
  pieces: readonly Piece[],
  baseline: number,
  width: number,
): Point[] {
  const box = boundsOf(pieces.map((piece) => piece.outline)) as NonNullable<
    ReturnType<typeof boundsOf>
  >;
  return [
    [box.x, baseline - width / 2],
    [box.x + box.width, baseline - width / 2],
    [box.x + box.width, baseline + width / 2],
    [box.x, baseline + width / 2],
  ];
}

/**
 * The line that letters stand on, where no font says it: the bottom that the most of
 * the tall pieces share, within a tenth of their height, the higher one of equals.
 */
export function baselineOf(pieces: readonly Piece[]): number {
  const boxes = pieces.map(
    (piece) =>
      boundsOf([piece.outline]) as NonNullable<ReturnType<typeof boundsOf>>,
  );
  const tallest = Math.max(...boxes.map((box) => box.height));
  const bottoms = boxes
    .filter((box) => box.height >= tallest / 3)
    .map((box) => box.y + box.height)
    .sort((a, b) => a - b);
  let best = bottoms[0] as number;
  let most = 0;
  for (const bottom of bottoms) {
    const shared = bottoms.filter(
      (other) => Math.abs(other - bottom) <= tallest / 10,
    ).length;
    if (shared > most) {
      most = shared;
      best = bottom;
    }
  }
  return best;
}

/** A cake topper: a name in a font, its capitals as high as given, on stakes. */
export interface Topper {
  readonly text: string;
  readonly fontFamily: string;
  /** The height of the capitals, in mm. */
  readonly height: number;
  /** One stake in the middle, or two. */
  readonly stakes: 1 | 2;
  /** How far the stakes reach below the line of the letters, to their tips, in mm. */
  readonly stakeLength: number;
  readonly stakeWidth: number;
  /** How long the point at the end of each stake is, in mm. */
  readonly point: number;
  /** Whether a bar runs along the line under the letters. */
  readonly bar: boolean;
}

/** A topper as it starts. */
export const TOPPER_DEFAULTS: Omit<Topper, "text" | "fontFamily"> = {
  height: 30,
  stakes: 2,
  stakeLength: 80,
  stakeWidth: 6,
  point: 12,
  bar: true,
};

/** The most letters of the name of a topper. */
export const MAX_TOPPER_TEXT = 40;

const positive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

/** Why a topper is wrong, or null for one that is right. */
export function topperProblem(topper: unknown): string | null {
  const raw = (topper ?? {}) as Record<string, unknown>;
  if (
    typeof raw.text !== "string" ||
    !raw.text.trim() ||
    raw.text.includes("\n") ||
    raw.text.length > MAX_TOPPER_TEXT
  ) {
    return `the name of a topper is one line of 1 to ${MAX_TOPPER_TEXT} characters`;
  }
  if (typeof raw.fontFamily !== "string" || !raw.fontFamily) {
    return "a topper names its font";
  }
  if (
    ![raw.height, raw.stakeLength, raw.stakeWidth].every(positive) ||
    !(
      typeof raw.point === "number" &&
      raw.point >= 0 &&
      raw.point < (raw.stakeLength as number)
    )
  ) {
    return "the height, the stakes and their width are more than 0 mm, the point is 0 mm or more and shorter than the stakes";
  }
  if (raw.stakes !== 1 && raw.stakes !== 2) {
    return "a topper stands on 1 or 2 stakes";
  }
  return typeof raw.bar === "boolean"
    ? null
    : "a topper has a bar along its letters, or none";
}

/** The letters of a topper in its font: their outline from its top left corner, the line they stand on, and their height of capitals. */
export interface TopperText {
  readonly d: string;
  readonly baseline: number;
  readonly capHeight: number;
}

/** The letters of a topper, or null where none of them draws. */
export function topperText(
  font: OutlineFont,
  topper: Topper,
): TopperText | null {
  const size = sizeForCaps(font, topper.height);
  const d = textOutline(font, topper.text, size);
  return d
    ? {
        d,
        baseline: (font.ascender * size) / font.unitsPerEm,
        capHeight: topper.height,
      }
    : null;
}

/**
 * The stakes of a topper under letters of a width from a left edge: one in their
 * middle, or two a quarter in from either end; each from a little above the line
 * down to its tip, its point narrowing to it.
 */
export function stakesOf(
  left: number,
  width: number,
  baseline: number,
  topper: Topper,
  reach: number,
): Point[][] {
  const middles =
    topper.stakes === 1
      ? [left + width / 2]
      : [left + width / 4, left + (3 * width) / 4];
  const half = topper.stakeWidth / 2;
  const tip = baseline + topper.stakeLength;
  return middles.map((x) => [
    [x - half, baseline - reach],
    [x + half, baseline - reach],
    [x + half, tip - topper.point],
    [x, tip],
    [x - half, tip - topper.point],
  ]);
}

/**
 * Nesting by shape: the parts packed onto the artboard by their outlines, not their
 * boxes, so that the points of a star reach into the gaps of the next, an L lies in
 * the corner of another and a small part goes into the hole of a frame. Each part
 * becomes a raster of the cells its silhouette covers and a second one grown by the
 * gap; a hole that a cut outline makes stays open, so that a small part may lie in it
 * with the gap to its edge, unless something is engraved there. The parts, the largest
 * first, each land where the box of all of them grows least, as high and then as far
 * left as their grown raster touches no part laid before. A part keeps its grain: it
 * may lie as it is or turned half round, which leaves the grain of wood as it runs.
 * With turning asked for, it may lie at any whole degree: the quarter turns, and the
 * angles that lay each long side of its hull along the edges of the sheet, as the
 * rectangle of the least area round it does; the best nesting is then laid once more
 * with each part a degree or a few either way. Parts of one shape, as the balls of a
 * series with their names, are also laid in rows as a hand lays them (lattice.ts),
 * every one in the same way, and the rest round them. Of the ways it tries, the one
 * that leaves the fewest parts out wins, then the one that leaves the largest free
 * rectangle for the next job, then the tightest. What moves as one, as a sign with its
 * holes and text does, the caller says (nest-parts.ts), or nestParts where it gives the
 * objects alone. The parts keep a margin from the edges of the artboard, where a sheet
 * seldom ends straight. Where the camera of the laser found material, the parts
 * keep to its zone instead: their cells, not those of the gap, to the cells wholly in
 * it. A plain function, so that the window, the chat and the worker nest the same.
 */
import type { Box, BoxOf } from "./align.ts";
import { type Bed, zoneCells } from "./bed.ts";
import { polylines } from "./dxf.ts";
import { latticeSpots, type Spot } from "./lattice.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Matrix,
  processOf,
} from "./model.ts";
import { NEST_GAP, NEST_MARGIN } from "./nest.ts";
import { nestParts } from "./nest-parts.ts";
import type { Operation } from "./operations.ts";
import type { Point } from "./path-data.ts";
import { hullOf, leastBox } from "./region.ts";

/** The ways a part may lie that keep the grain: as it is, or half round. */
export const KEPT_TURNS: readonly number[] = [0, 180];
/** The ways a part may lie a quarter round from the next. */
export const RIGHT_TURNS: readonly number[] = [0, 90, 180, 270];
/** How many degrees either way the last pass turns each part of the best nesting, to lie closer. */
export const FINE_TURNS: readonly number[] = [-1, 1, -2, 2, -3, 3];
/** A side of the hull that a part may lie along takes at least this share of its round. */
const LONG_SIDE = 0.06;
/** At most so many sides of its hull, the longest first, that a part may lie along. */
const SIDES = 6;
/** The ways of a part that its rows try (lattice.ts): the quarter turns and its longest sides. */
const ROW_WAYS = 8;
/** Free rectangles that differ by less than this share of the room count as alike. */
const ALIKE_REST = 0.005;
/**
 * How much larger a share of the room the free rectangle must be for parts turned a
 * degree or a few: the user takes a part askew for a slip, as with a free rectangle
 * 4 % wider, so that a nesting askew wins only by a clear gain or more parts.
 */
export const FINE_GAIN = 0.05;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;
/** An angle as a whole degree from 0 to 359. */
const whole = (degrees: number) => ((Math.round(degrees) % 360) + 360) % 360;

/** The silhouette of a part as cells of a raster, from its corner at x, y in mm. */
export interface Raster {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly cells: Uint8Array;
}

/** An outline of an object on the artboard, and whether it is closed. */
interface Outline {
  readonly points: Point[];
  readonly closed: boolean;
}

/** The outlines of an object on the artboard, each closed one ending on its start; its box where it has none. */
function outlinesOf(object: DrawObject, boxOf: BoxOf): Outline[] {
  const [a, b, c, d, e, f] = object.transform;
  const apply = ([x, y]: Point): Point => [
    a * x + c * y + e,
    b * x + d * y + f,
  ];
  const lines = (polylines(object) ?? []).filter(
    (line) => line.points.length > 1,
  );
  if (lines.length > 0) {
    return lines.map((line) => {
      const points = line.points.map(apply);
      return {
        points: line.closed ? [...points, points[0] as Point] : points,
        closed: line.closed,
      };
    });
  }
  const box = boxOf(object);
  return box
    ? [
        {
          points: [
            [box.x, box.y],
            [box.x + box.width, box.y],
            [box.x + box.width, box.y + box.height],
            [box.x, box.y + box.height],
            [box.x, box.y],
          ],
          closed: true,
        },
      ]
    : [];
}

/** The outlines of an object on the artboard, each closed one ending on its start; its box where it has none. */
export function linesOf(object: DrawObject, boxOf: BoxOf): Point[][] {
  return outlinesOf(object, boxOf).map((line) => line.points);
}

/** The lines of a part, and for each whether it bounds the material: closed, and cut. */
export interface Shape {
  readonly lines: Point[][];
  readonly bounds: boolean[];
}

/**
 * The shape of the objects of a part: their outlines, and which of them bound its
 * material, so that the holes they make may hold other parts. Only a closed outline
 * that the laser cuts bounds material; one that it engraves or scores lies on it.
 */
export function shapeOf(
  document: Document,
  ids: readonly Id[],
  boxOf: BoxOf,
): Shape {
  const lines: Point[][] = [];
  const bounds: boolean[] = [];
  for (const id of ids) {
    const cut = processOf(document, id) === "cut";
    for (const line of outlinesOf(document.objects[id] as DrawObject, boxOf)) {
      lines.push(line.points);
      bounds.push(cut && line.closed);
    }
  }
  return { lines, bounds };
}

/** Lines turned by an angle in degrees about the origin. */
export function turned(lines: readonly Point[][], degrees: number): Point[][] {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return lines.map((line) =>
    line.map(([x, y]): Point => [cos * x - sin * y, sin * x + cos * y]),
  );
}

/**
 * The whole degrees at which a part of lines may lie. Keeping the grain, as it is or
 * half round. Turning, the quarter turns, and each angle that lays one of the long
 * sides of its hull, or a side of the rectangle of the least area round it, along the
 * edges of the sheet: a rectangle drawn at 37° lies flat so, and an L along its legs.
 */
export function turnsOf(lines: readonly Point[][], turn: boolean): number[] {
  if (!turn) {
    return [...KEPT_TURNS];
  }
  const points = lines.flat();
  const hull = hullOf(points);
  const sides = hull.map((point, at) => {
    const next = hull[(at + 1) % hull.length] as Point;
    return {
      angle:
        (Math.atan2(next[1] - point[1], next[0] - point[0]) * 180) / Math.PI,
      length: Math.hypot(next[0] - point[0], next[1] - point[1]),
    };
  });
  const round = sides.reduce((sum, side) => sum + side.length, 0);
  const long = sides
    .filter((side) => side.length >= LONG_SIDE * round)
    .sort((one, two) => two.length - one.length)
    .slice(0, SIDES);
  const along = [leastBox(points).angle, ...long.map((side) => side.angle)];
  return [
    ...new Set(
      [
        ...RIGHT_TURNS,
        ...along.flatMap((angle) => [
          -angle,
          90 - angle,
          180 - angle,
          270 - angle,
        ]),
      ].map(whole),
    ),
  ];
}

/**
 * Draws a line onto cells: every cell that it goes through, from the one of its start to
 * the one of its end, over the nearer edge each time. Tried every third of a cell, it
 * missed a cell whose corner it only cut, and a part laid there came too near.
 */
function stroke(
  cells: Uint8Array,
  line: readonly Point[],
  left: number,
  top: number,
  width: number,
  cell: number,
): void {
  for (let at = 1; at < line.length; at += 1) {
    const [x0, y0] = line[at - 1] as Point;
    const [x1, y1] = line[at] as Point;
    const [fromX, fromY] = [(x0 - left) / cell, (y0 - top) / cell];
    const [dx, dy] = [(x1 - left) / cell - fromX, (y1 - top) / cell - fromY];
    let [x, y] = [Math.floor(fromX), Math.floor(fromY)];
    const endX = Math.floor((x1 - left) / cell);
    const endY = Math.floor((y1 - top) / cell);
    const [stepX, stepY] = [Math.sign(endX - x), Math.sign(endY - y)];
    // How far along the line, from 0 to 1, it leaves the cell across and down.
    let overX = (x + (stepX > 0 ? 1 : 0) - fromX) / dx;
    let overY = (y + (stepY > 0 ? 1 : 0) - fromY) / dy;
    cells[y * width + x] = 1;
    const steps = Math.abs(endX - x) + Math.abs(endY - y);
    for (let step = 0; step < steps; step += 1) {
      if (y === endY || (x !== endX && overX < overY)) {
        x += stepX;
        overX += Math.abs(1 / dx);
      } else {
        y += stepY;
        overY += Math.abs(1 / dy);
      }
      cells[y * width + x] = 1;
    }
  }
}

/** The cells of a raster that a flood from `from` reaches through cells that `open` allows, marked in `into`. */
function flood(
  into: Uint8Array,
  from: number,
  width: number,
  height: number,
  open: (at: number) => boolean,
): number[] {
  const reached: number[] = [from];
  const queue: number[] = [from];
  into[from] = 1;
  while (queue.length > 0) {
    const at = queue.pop() as number;
    const [x, y] = [at % width, Math.floor(at / width)];
    for (const [nx, ny] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ] as const) {
      const next = ny * width + nx;
      if (
        nx >= 0 &&
        ny >= 0 &&
        nx < width &&
        ny < height &&
        !into[next] &&
        open(next)
      ) {
        into[next] = 1;
        reached.push(next);
        queue.push(next);
      }
    }
  }
  return reached;
}

/**
 * The least and the greatest x and y of the points of lines, counted one by one: a
 * large part, such as a traced picture, has more points than a call takes arguments,
 * the fewer in a worker.
 */
function extentOf(
  lines: readonly (readonly Point[])[],
): [number, number, number, number] {
  let [minX, minY] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  let [maxX, maxY] = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const line of lines) {
    for (const [x, y] of line) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return [minX, minY, maxX, maxY];
}

/**
 * The cells that lines cover, with what they enclose: their silhouette. A hole stays
 * open where `bounds` says which lines bound the material: a region inside an even
 * number of them, two or more, as the middle of a frame, with no other line in it or
 * at its edge, as an engraving there would be. Without `bounds`, every hole is filled.
 */
export function rasterOf(
  lines: readonly Point[][],
  cell: number,
  bounds?: readonly boolean[],
): Raster {
  const [minX, minY, maxX, maxY] = extentOf(lines);
  const left = minX - cell;
  const top = minY - cell;
  // An empty cell on each side, round which the outside goes.
  const width = Math.floor((maxX - left) / cell) + 2;
  const height = Math.floor((maxY - top) / cell) + 2;
  const cells = new Uint8Array(width * height);
  // The lines that lie on the material, as an engraving, apart: no hole holds one.
  const marks = new Uint8Array(width * height);
  lines.forEach((line, at) => {
    stroke(cells, line, left, top, width, cell);
    if (bounds && !bounds[at]) {
      stroke(marks, line, left, top, width, cell);
    }
  });
  // What the outside doesn't reach from the border is inside.
  const outside = new Uint8Array(width * height);
  flood(outside, 0, width, height, (at) => !cells[at]);
  const holes = new Uint8Array(width * height);
  const cut = lines.filter((_, at) => bounds?.[at]);
  if (cut.length > 1) {
    // How many outlines that bound the material each cell lies in.
    const depth = new Uint8Array(width * height);
    for (const line of cut) {
      // On the cells round the outline alone: over all of a panel with 400 holes for
      // each of them, a way of the panel took most of a second.
      const [x0, y0, x1, y1] = extentOf([line]);
      const column = Math.max(0, Math.floor((x0 - left) / cell) - 1);
      const row = Math.max(0, Math.floor((y0 - top) / cell) - 1);
      const across = Math.floor((x1 - left) / cell) + 2 - column;
      const down = Math.floor((y1 - top) / cell) + 2 - row;
      zoneCells(
        [line],
        across,
        down,
        cell,
        left + column * cell,
        top + row * cell,
      ).forEach((on, at) => {
        const own =
          (row + Math.floor(at / across)) * width + column + (at % across);
        depth[own] = (depth[own] as number) + on;
      });
    }
    const open = (at: number) =>
      !outside[at] &&
      !cells[at] &&
      (depth[at] as number) >= 2 &&
      (depth[at] as number) % 2 === 0;
    const seen = new Uint8Array(width * height);
    for (let at = 0; at < cells.length; at += 1) {
      if (seen[at] || !open(at)) {
        continue;
      }
      const region = flood(seen, at, width, height, open);
      const marked = region.some((each) => {
        const [x, y] = [each % width, Math.floor(each / width)];
        return (
          (x > 0 && marks[each - 1]) ||
          (x < width - 1 && marks[each + 1]) ||
          (y > 0 && marks[each - width]) ||
          (y < height - 1 && marks[each + width])
        );
      });
      if (!marked) {
        for (const each of region) {
          holes[each] = 1;
        }
      }
    }
  }
  for (let at = 0; at < cells.length; at += 1) {
    cells[at] = outside[at] || holes[at] ? 0 : 1;
  }
  return { x: left, y: top, width, height, cells };
}

/** How much nearer than the gap a cell may come, in mm: what rounding makes of one just at it. */
const EDGE = 1e-5;

/** How far a point lies from a square about a middle, whose sides are twice `half` long. */
function fromSquare(
  x: number,
  y: number,
  px: number,
  py: number,
  half: number,
) {
  return Math.hypot(
    Math.max(0, Math.abs(x - px) - half),
    Math.max(0, Math.abs(y - py) - half),
  );
}

/** How far a point lies from a line between two others. */
function fromLine(
  x: number,
  y: number,
  [x0, y0]: Point,
  [x1, y1]: Point,
): number {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const length = dx * dx + dy * dy;
  const along =
    length > 0
      ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / length))
      : 0;
  return Math.hypot(x0 + along * dx - x, y0 + along * dy - y);
}

/**
 * The cells that another part may not touch: those of the part, and each whose square
 * comes nearer than the gap to its lines, measured to the lines themselves and not to
 * their cells, so that the gap is kept and nothing more is given away: squares of 10 mm
 * lie 12 mm apart with a gap of 2 mm, not 12.5.
 */
function grown(
  raster: Raster,
  lines: readonly Point[][],
  gap: number,
  by: number,
  cell: number,
): Raster {
  const width = raster.width + 2 * by;
  const height = raster.height + 2 * by;
  const cells = new Uint8Array(width * height);
  for (let y = 0; y < raster.height; y += 1) {
    for (let x = 0; x < raster.width; x += 1) {
      if (raster.cells[y * raster.width + x]) {
        cells[(y + by) * width + x + by] = 1;
      }
    }
  }
  const left = raster.x - by * cell;
  const top = raster.y - by * cell;
  const half = cell / 2;
  // A square may be nearer than the gap where its middle is nearer than the gap and half
  // its diagonal, and is where its middle is nearer than the gap alone.
  const reach = gap + half * Math.SQRT2;
  const near = gap - EDGE;
  for (const line of lines) {
    for (let at = 1; at < line.length; at += 1) {
      const from = line[at - 1] as Point;
      const to = line[at] as Point;
      const [x0, y0] = from;
      const [x1, y1] = to;
      const fromX = Math.max(
        0,
        Math.floor((Math.min(x0, x1) - reach - left) / cell),
      );
      const toX = Math.min(
        width - 1,
        Math.ceil((Math.max(x0, x1) + reach - left) / cell),
      );
      const fromY = Math.max(
        0,
        Math.floor((Math.min(y0, y1) - reach - top) / cell),
      );
      const toY = Math.min(
        height - 1,
        Math.ceil((Math.max(y0, y1) + reach - top) / cell),
      );
      for (let row = fromY; row <= toY; row += 1) {
        const py = top + (row + 0.5) * cell;
        for (let column = fromX; column <= toX; column += 1) {
          if (cells[row * width + column]) {
            continue;
          }
          const px = left + (column + 0.5) * cell;
          const middle = fromLine(px, py, from, to);
          // Between the two, by the corners of the square and the ends of the line: the
          // line goes through none of these squares, which are the part's own.
          if (
            middle < near ||
            (middle < reach &&
              (fromSquare(x0, y0, px, py, half) < near ||
                fromSquare(x1, y1, px, py, half) < near ||
                fromLine(px - half, py - half, from, to) < near ||
                fromLine(px + half, py - half, from, to) < near ||
                fromLine(px - half, py + half, from, to) < near ||
                fromLine(px + half, py + half, from, to) < near))
          ) {
            cells[row * width + column] = 1;
          }
        }
      }
    }
  }
  return { x: left, y: top, width, height, cells };
}

/**
 * The cells of a raster along its rows, so that a test of a spot asks a few runs, not
 * every cell: for row r, the pairs from `start[r]` to `start[r + 1]` of `runs`, each
 * the column where cells begin and how many follow.
 */
export interface Runs {
  readonly start: Int32Array;
  readonly runs: Int32Array;
}

/** The runs of a raster. */
function runsOf(raster: Raster): Runs {
  const start = new Int32Array(raster.height + 1);
  const runs: number[] = [];
  for (let y = 0; y < raster.height; y += 1) {
    start[y] = runs.length;
    let x = 0;
    while (x < raster.width) {
      if (!raster.cells[y * raster.width + x]) {
        x += 1;
        continue;
      }
      const from = x;
      while (x < raster.width && raster.cells[y * raster.width + x]) {
        x += 1;
      }
      runs.push(from, x - from);
    }
  }
  start[raster.height] = runs.length;
  return { start, runs: Int32Array.from(runs) };
}

/** A way a part may lie: its angle, its silhouette and its silhouette grown by the gap, as cells and as runs. */
export interface Way {
  readonly degrees: number;
  readonly part: Raster;
  readonly halo: Raster;
  /** The runs of the halo, which may touch no cell taken. */
  readonly haloRuns: Runs;
  /** The runs of the part, which keep to the zone of the material where there is one. */
  readonly partRuns: Runs;
  /** Rows of the halo with how many free cells in a row each needs, the most first, in pairs. */
  readonly needs: Int32Array;
}

/** How many rows of a halo a row of the sheet is asked for first, whether it has the room at all. */
const NEEDS = 8;

/** The longest run of some rows of a halo, evenly over its height with its longest among them, the longest first. */
function needsOf({ start, runs }: Runs): Int32Array {
  const rows = Array.from({ length: start.length - 1 }, (_, row) => {
    let most = 0;
    for (
      let at = start[row] as number;
      at < (start[row + 1] as number);
      at += 2
    ) {
      most = Math.max(most, runs[at + 1] as number);
    }
    return { row, most };
  });
  const every = Math.max(1, Math.floor(rows.length / NEEDS));
  const widest = rows.reduce((one, two) => (two.most > one.most ? two : one));
  return Int32Array.from(
    [widest, ...rows.filter(({ row }) => row % every === every >> 1)]
      .sort((one, two) => two.most - one.most)
      .flatMap(({ row, most }) => [row, most]),
  );
}

/**
 * How much smaller than it is a part is drawn onto its cells, on each side, in mm: a side
 * that ends just where a cell does takes none of the next, so that a part of 100 mm lies
 * on an artboard of 100 mm.
 */
const HAIR = 1e-4;

/**
 * A way that a part of lines may lie, turned by degrees, on cells of a size, with its
 * gap `by` cells wide at most; `bounds` says which of its lines bound its material, so
 * that its holes stay open.
 */
export function wayOf(
  lines: readonly Point[][],
  degrees: number,
  cell: number,
  gap: number,
  by: number,
  bounds?: readonly boolean[],
): Way {
  // Drawn from the corner of the turned part, to a millionth of a millimetre, so that
  // parts of one shape have the same cells wherever they lie.
  const shape = turned(lines, degrees);
  const [left, top, right, bottom] = extentOf(shape);
  const local = shape.map((line) =>
    line.map(
      ([x, y]): Point => [
        Math.round((x - left) * 1e6) / 1e6,
        Math.round((y - top) * 1e6) / 1e6,
      ],
    ),
  );
  const inner = (size: number) => (at: number) =>
    size > 2 * HAIR ? HAIR + (at * (size - 2 * HAIR)) / size : at;
  const [across, down] = [inner(right - left), inner(bottom - top)];
  const near = rasterOf(
    local.map((line) => line.map(([x, y]): Point => [across(x), down(y)])),
    cell,
    bounds,
  );
  // The corner of the raster lies a cell before that of the part, as it would unshrunk.
  const own = { ...near, x: -cell, y: -cell };
  const around = grown(own, local, gap, by, cell);
  const part = { ...own, x: own.x + left, y: own.y + top };
  const halo = { ...around, x: around.x + left, y: around.y + top };
  const haloRuns = runsOf(halo);
  return {
    degrees,
    part,
    halo,
    haloRuns,
    partRuns: runsOf(part),
    needs: needsOf(haloRuns),
  };
}

/**
 * The sheet that parts are laid on: the artboard on cells of a size, with a margin
 * round it where only the halo of a part may lie, `by + 1` cells wide: the empty cell on
 * each side of a part and its gap. Its cell `by + 1` begins at 0 mm, as the parts land.
 */
export interface Sheet {
  readonly cell: number;
  readonly by: number;
  readonly columns: number;
  readonly rows: number;
  /** The words of a row of bits. */
  readonly stride: number;
  /** The cells outside the zone of the material, as bits, where there is a zone. */
  readonly blocked: Uint32Array | null;
  /** The same as runs along each row (runs below): cells in the zone count up, those outside down. */
  readonly inside: Int32Array | null;
  /** Where the search begins, at the corner of the zone, and how far right it reaches. */
  readonly startX: number;
  readonly startY: number;
  readonly reachX: number;
  /** How many cells a part may take: those of the zone, or of the artboard. */
  readonly room: number;
}

/**
 * Each cell of a row as a run: in a free cell, how many free cells follow it from
 * there to the right, itself among them; in a taken one, how many taken ones, less
 * than 0. A spot that needs n free cells from a column finds at once whether they are,
 * and where not, how far on to look next. And the most free cells side by side before
 * each of some columns, as `most` asks.
 */
function rowRuns(
  bits: Uint32Array,
  stride: number,
  columns: number,
  row: number,
  into: Int32Array,
  most: ReadonlyMap<number, Int32Array> = new Map(),
): void {
  for (const each of most.values()) {
    each[row] = 0;
  }
  const base = row * columns;
  const words = row * stride;
  // Run by run from the right: where the run that ends at a column begins is found a
  // word of 32 cells at a time, then its cells count up from its right end.
  for (let column = columns - 1; column >= 0; ) {
    const word = column >> 5;
    const taken = ((bits[words + word] as number) >>> (column & 31)) & 1;
    // The cells of another kind than this one's, as bits.
    const flip = -taken;
    // Those to the right of this column's word are no part of it.
    let other =
      ((bits[words + word] as number) ^ flip) & ((1 << (column & 31)) - 1);
    let at = word;
    while (other === 0 && at > 0) {
      at -= 1;
      other = (bits[words + at] as number) ^ flip;
    }
    // The run begins after the last cell of another kind, or at the first column.
    const start = other === 0 ? 0 : at * 32 + 32 - Math.clz32(other);
    const step = 1 - 2 * taken;
    for (let cell = column, run = step; cell >= start; cell -= 1, run += step) {
      into[base + cell] = run;
    }
    if (!taken) {
      for (const [reach, each] of most) {
        const wide = Math.min(column + 1, reach) - start;
        each[row] = Math.max(each[row] as number, wide);
      }
    }
    column = start - 1;
  }
}

/** The sheet of an artboard on cells of a size, and where there is a zone, the cells outside it blocked. */
export function sheetOf(
  artboard: { readonly width: number; readonly height: number },
  cell: number,
  by: number,
  zone: Bed["zone"] | null,
): Sheet {
  // As many whole cells as fit, whatever rounding makes of the last.
  const across = Math.floor(artboard.width / cell + 1e-6);
  const down = Math.floor(artboard.height / cell + 1e-6);
  const columns = across + 2 * by + 2;
  const rows = down + 2 * by + 2;
  const stride = (columns >> 5) + 3;
  // Where material lies, the cells wholly in its zone, and the others blocked; the
  // search begins at the corner of the zone and the strips span it.
  if (!zone) {
    return {
      cell,
      by,
      columns,
      rows,
      stride,
      blocked: null,
      inside: null,
      startX: 0,
      startY: 0,
      reachX: columns,
      room: across * down,
    };
  }
  const origin = (-by - 1) * cell;
  const cells = zoneCells(zone, columns, rows, cell, origin, origin);
  const blocked = new Uint32Array(stride * rows);
  let [left, top, right, room] = [columns, rows, 0, 0];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      if (cells[row * columns + column]) {
        left = Math.min(left, column);
        top = Math.min(top, row);
        right = Math.max(right, column + 1);
        room += 1;
      } else {
        const at = row * stride + (column >> 5);
        blocked[at] = (blocked[at] as number) | (1 << (column & 31));
      }
    }
  }
  const inside = new Int32Array(columns * rows);
  for (let row = 0; row < rows; row += 1) {
    rowRuns(blocked, stride, columns, row, inside);
  }
  return {
    cell,
    by,
    columns,
    rows,
    stride,
    blocked,
    inside,
    startX: Math.max(0, left - by - 1),
    startY: Math.max(0, top - by - 1),
    reachX: Math.min(columns, right + by + 1),
    room,
  };
}

/** The cells of a sheet that parts take: as bits, and as runs along each row (rowRuns). */
export interface Taken {
  readonly bits: Uint32Array;
  readonly free: Int32Array;
  /** The most free cells side by side in each row before a column, for the columns that a search reaches to. */
  readonly most: ReadonlyMap<number, Int32Array>;
}

/**
 * The cells taken on a sheet, from their bits, none unless given, for searches that
 * reach to a column, to the whole sheet unless said.
 */
export function takenOf(
  sheet: Sheet,
  bits?: Uint32Array,
  reaches: readonly number[] = [sheet.reachX],
): Taken {
  const taken = {
    bits: bits ?? new Uint32Array(sheet.stride * sheet.rows),
    free: new Int32Array(sheet.columns * sheet.rows),
    most: new Map(reaches.map((reach) => [reach, new Int32Array(sheet.rows)])),
  };
  refreshRows(sheet, taken, 0, sheet.rows - 1);
  return taken;
}

/** A copy of the cells taken, which a try may take more of, as far as it reaches. */
export function copyTaken(taken: Taken): Taken {
  return {
    bits: taken.bits.slice(),
    free: taken.free.slice(),
    most: new Map(
      [...taken.most].map(([reach, each]) => [reach, each.slice()]),
    ),
  };
}

/** The runs of the rows from one to another, after their bits changed. */
export function refreshRows(
  sheet: Sheet,
  taken: Taken,
  from: number,
  to: number,
): void {
  for (
    let row = Math.max(0, from);
    row <= Math.min(sheet.rows - 1, to);
    row += 1
  ) {
    rowRuns(
      taken.bits,
      sheet.stride,
      sheet.columns,
      row,
      taken.free,
      taken.most,
    );
  }
}

/**
 * The row of the halo, and of the part, where the last spot tried didn't fit: the next
 * spot is tried there first, as it most likely fails there too, and soonest so.
 */
const failed = { halo: 0, part: 0 };

/**
 * Whether runs of a raster laid at a cell of the sheet find enough cells in a row of
 * runs of the sheet (rowRuns): -1 where they do, else how far on to try next.
 */
function rowMisses(
  runs: Runs,
  row: number,
  cells: Int32Array,
  base: number,
): number {
  for (
    let at = runs.start[row] as number;
    at < (runs.start[row + 1] as number);
    at += 2
  ) {
    const from = base + (runs.runs[at] as number);
    const run = cells[from] as number;
    if (run < (runs.runs[at + 1] as number)) {
      // Past the free cells and the taken ones after them, or past the taken ones.
      return run > 0 ? run - (cells[from + run] as number) : -run;
    }
  }
  return -1;
}

/**
 * Where a way may lie in row y from column x on: x itself where its halo touches none
 * of the cells taken and its own cells lie in the zone, else the next column worth a
 * try, past the cells that are in the way of the first run that doesn't fit.
 */
export function nextAt(
  sheet: Sheet,
  taken: Taken,
  way: Way,
  x: number,
  y: number,
): number {
  const { columns, by, inside } = sheet;
  const { free } = taken;
  const halo = way.haloRuns;
  const height = way.halo.height;
  // The row that failed last first, then all.
  const hint = failed.halo < height ? failed.halo : 0;
  let skip = rowMisses(halo, hint, free, (y + hint) * columns + x);
  if (skip >= 0) {
    return x + skip;
  }
  for (let row = 0; row < height; row += 1) {
    skip = rowMisses(halo, row, free, (y + row) * columns + x);
    if (skip >= 0) {
      failed.halo = row;
      return x + skip;
    }
  }
  if (inside) {
    const part = way.partRuns;
    const tall = way.part.height;
    const first = failed.part < tall ? failed.part : 0;
    skip = rowMisses(part, first, inside, (y + by + first) * columns + x + by);
    if (skip >= 0) {
      return x + skip;
    }
    for (let row = 0; row < tall; row += 1) {
      skip = rowMisses(part, row, inside, (y + by + row) * columns + x + by);
      if (skip >= 0) {
        failed.part = row;
        return x + skip;
      }
    }
  }
  return x;
}

/** Whether a way, laid at x, y in cells, touches none of the cells taken with its halo and keeps to the zone. */
export function fitsAt(
  sheet: Sheet,
  taken: Taken,
  way: Way,
  x: number,
  y: number,
): boolean {
  return nextAt(sheet, taken, way, x, y) === x;
}

/**
 * Whether a way may fit anywhere with its halo from row y on, by the most free cells
 * side by side in each row: not where a row has nowhere as many as the halo needs there.
 */
function roomAt(
  most: Int32Array | undefined,
  { needs }: Way,
  y: number,
): boolean {
  for (let at = 0; most && at < needs.length; at += 2) {
    if (
      (most[y + (needs[at] as number)] as number) < (needs[at + 1] as number)
    ) {
      return false;
    }
  }
  return true;
}

/** Where a search found a spot, whether it fits there, and where a search for the same way may go on. */
export interface Found {
  readonly x: number;
  readonly y: number;
  readonly fits: boolean;
  readonly resume: { readonly x: number; readonly y: number };
}

/**
 * The first spot from x, y on where a way fits, from the top and then from the left,
 * its halo within the columns before `reach`. `lastAt` says how far along a row a spot
 * can still beat one found already, less the further down the row lies, so that the
 * search looks no further. Where it looked at a row only in part, a search for the
 * same way goes on from there, as the next part of a kind does.
 */
export function firstFit(
  sheet: Sheet,
  taken: Taken,
  way: Way,
  x: number,
  y: number,
  reach: number = sheet.reachX,
  lastAt: (row: number) => number = () => Number.POSITIVE_INFINITY,
): Found {
  const lastX = reach - way.halo.width;
  const lastY = sheet.rows - way.halo.height;
  const most = taken.most.get(reach);
  let resume: { x: number; y: number } | null = null;
  for (let row = y; row <= lastY; row += 1) {
    const first = row === y ? x : sheet.startX;
    const last = Math.min(lastX, lastAt(row));
    if (last < lastX && !resume) {
      resume = { x: first, y: row };
    }
    // No row further down does better.
    if (last < sheet.startX) {
      return {
        x: first,
        y: row,
        fits: false,
        resume: resume ?? { x: first, y: row },
      };
    }
    // Most rows of a sheet that fills have no room anywhere for the part, which the most
    // free cells of each say at once, without a look along it.
    let column = roomAt(most, way, row) ? first : last + 1;
    while (column <= last) {
      const next = nextAt(sheet, taken, way, column, row);
      if (next === column) {
        return {
          x: column,
          y: row,
          fits: true,
          resume: resume ?? { x: column, y: row },
        };
      }
      column = next;
    }
  }
  const end = { x: sheet.startX, y: Math.max(y, lastY + 1) };
  return { ...end, fits: false, resume: resume ?? end };
}

/** The part, not its halo, laid at x, y, takes its cells on the sheet. */
export function take(
  sheet: Sheet,
  taken: Taken,
  way: Way,
  x: number,
  y: number,
): void {
  const { by, stride } = sheet;
  const { start, runs } = way.partRuns;
  for (let row = 0; row < way.part.height; row += 1) {
    for (
      let at = start[row] as number;
      at < (start[row + 1] as number);
      at += 2
    ) {
      const from = x + by + (runs[at] as number);
      for (let bit = from; bit < from + (runs[at + 1] as number); bit += 1) {
        const word = (y + by + row) * stride + (bit >> 5);
        taken.bits[word] = (taken.bits[word] as number) | (1 << (bit & 31));
      }
    }
  }
  refreshRows(sheet, taken, y + by, y + by + way.part.height - 1);
}

/** A rectangle of cells of a sheet: its first column and row, and how many of each. */
export interface CellBox {
  readonly column: number;
  readonly row: number;
  readonly columns: number;
  readonly rows: number;
}

/**
 * The largest rectangle of the sheet that no part takes, where a part could lie, in
 * cells: for each row the height of the free cells above each column, and the largest
 * rectangle under those heights. It is the rest of the material that the next job can
 * use, which the nesting keeps as large as it can.
 */
export function remnantOf(sheet: Sheet, taken: Taken): CellBox {
  const { columns, rows, stride, by, blocked } = sheet;
  // Without a zone, the cells of the artboard; the margin round it is no material.
  const edge = blocked ? 0 : by + 1;
  const [fromX, toX, fromY, toY] = [edge, columns - edge, edge, rows - edge];
  const span = Math.max(0, toX - fromX);
  // The heights of the columns one on: before the first, -1, lower than any column,
  // and after the last, 0, which ends every rectangle still open at the end of a row.
  const heights = new Int32Array(span + 2);
  heights[0] = -1;
  // The columns whose rectangles are still open, by their place in heights, -1 first.
  const stack = new Int32Array(span + 2);
  const bits = taken.bits;
  // The cells outside the zone, or without a zone the taken ones again, which adds none.
  const walls = blocked ?? bits;
  let [bestColumn, bestRow, bestColumns, bestRows, bestArea] = [
    0,
    fromY,
    0,
    0,
    0,
  ];
  for (let row = fromY; row < toY; row += 1) {
    const words = row * stride;
    for (let column = fromX, at = 1; column < toX; column += 1, at += 1) {
      const word = words + (column >> 5);
      const used =
        (((bits[word] as number) | (walls[word] as number)) >>> (column & 31)) &
        1;
      heights[at] = ((heights[at] as number) + 1) * (used ^ 1);
    }
    let depth = 0;
    for (let at = 1; at <= span + 1; at += 1) {
      const height = heights[at] as number;
      while ((heights[stack[depth] as number] as number) >= height) {
        const top = heights[stack[depth] as number] as number;
        depth -= 1;
        // From the column after the one below it on the stack to the one before this.
        const from = stack[depth] as number;
        const columns = at - 1 - from;
        if (top * columns > bestArea) {
          [bestColumn, bestRow, bestColumns, bestRows] = [
            from,
            row - top + 1,
            columns,
            top,
          ];
          bestArea = top * columns;
        }
      }
      depth += 1;
      stack[depth] = at;
    }
  }
  return {
    column: fromX + bestColumn,
    row: bestRow,
    columns: bestColumns,
    rows: bestRows,
  };
}

/**
 * Marks the cells that an object on the artboard covers as taken: each cell of its
 * silhouette takes every cell of the sheet that it overlaps, so that a part keeps its
 * gap from it.
 */
export function cover(sheet: Sheet, taken: Taken, raster: Raster): void {
  const { cell, by, columns, rows, stride } = sheet;
  // The sheet's column `by + 1` begins at 0 mm.
  const column = (mm: number) => Math.floor(mm / cell) + by + 1;
  const bits = taken.bits;
  for (let y = 0; y < raster.height; y += 1) {
    const top = raster.y + y * cell;
    const fromRow = Math.max(0, column(top));
    const toRow = Math.min(rows - 1, column(top + cell * 0.999));
    for (let x = 0; x < raster.width; x += 1) {
      if (!raster.cells[y * raster.width + x]) {
        continue;
      }
      const left = raster.x + x * cell;
      const fromColumn = Math.max(0, column(left));
      const toColumn = Math.min(columns - 1, column(left + cell * 0.999));
      for (let row = fromRow; row <= toRow; row += 1) {
        for (let at = fromColumn; at <= toColumn; at += 1) {
          const word = row * stride + (at >> 5);
          bits[word] = (bits[word] as number) | (1 << (at & 31));
        }
      }
    }
  }
  refreshRows(
    sheet,
    taken,
    column(raster.y),
    column(raster.y + raster.height * cell),
  );
}

/**
 * The transform of an object of a part laid at x, y in a way: turned about the
 * origin, then moved so that its halo lies where it landed, on a sheet whose corner
 * lies at left, top.
 */
export function laidTransform(
  sheet: Sheet,
  way: Way,
  x: number,
  y: number,
  [a, b, c, d, e, f]: Matrix,
  left = 0,
  top = 0,
): Matrix {
  const { by, cell } = sheet;
  const angle = (way.degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // The part begins a cell inside its raster, which the sheet gives back.
  const moveX = left + (x - by - 1) * cell - way.halo.x;
  const moveY = top + (y - by - 1) * cell - way.halo.y;
  return [
    tidy(cos * a - sin * b),
    tidy(sin * a + cos * b),
    tidy(cos * c - sin * d),
    tidy(sin * c + cos * d),
    tidy(cos * e - sin * f + moveX),
    tidy(sin * e + cos * f + moveY),
  ];
}

/** A nesting: the step that moves the parts, how many didn't fit and how many turned. */
export interface NestEdit {
  label: string;
  operations: Operation[];
  left: number;
  turned: number;
  /** The largest free rectangle that it leaves, as a share of the room for parts, from 0 to 1. */
  remnant: number;
  /** That rectangle on the artboard, in mm; null where nothing is left. */
  rest: Box | null;
}

/** A way that the search tried, as it comes: the how-manyth of how many, and the largest rest of the best so far. */
export interface NestTry extends NestEdit {
  readonly tried: number;
  readonly planned: number;
  readonly best: number;
}

/** What a nesting lays: its parts, each the ids that move as one, or ids that nestParts makes parts of. */
export type Laying = readonly Id[] | readonly (readonly Id[])[];

/**
 * The step that nests the objects on the artboard by their shapes, with a gap between
 * them, and how many parts didn't fit, which stay where they are, and how many turned;
 * null without parts. The parts keep to the zone of the material, that of the bed
 * unless another or none (null) is given, and their gap to the objects that lie there
 * already (`around`), by their shapes. Quick, it tries fewer orders and widths, as a search for a size that
 * fits does. Each way that it tries goes to `tried` as soon as it is laid, so that the
 * window can show the search; once `stop` says so, it ends with the best so far.
 */
export function shapeNestEdit(
  document: Document,
  laying: Laying,
  boxOf: BoxOf,
  gap: number = NEST_GAP,
  turn = false,
  zone: Bed["zone"] | null = document.bed?.zone,
  margin: number = NEST_MARGIN,
  quick = false,
  tried?: (edit: NestTry) => void,
  around: readonly Id[] = [],
  stop: () => boolean = () => false,
): NestEdit | null {
  const steps = shapeNestSteps(
    document,
    laying,
    boxOf,
    gap,
    turn,
    zone,
    margin,
    quick,
    around,
    stop,
  );
  for (;;) {
    const next = steps.next();
    if (next.done) {
      return next.value;
    }
    tried?.(next.value);
  }
}

/**
 * The nesting of shapeNestEdit way by way: each way that it lays the parts comes as
 * soon as it is laid, so that the window can show it, and the best is what it returns.
 * Where what doesn't fit goes on onto a plate after this one (`onward`), the way that
 * lays the most of the parts by their area beats one that leaves fewer of them out
 * (better).
 */
export function* shapeNestSteps(
  document: Document,
  laying: Laying,
  boxOf: BoxOf,
  gap: number = NEST_GAP,
  turn = false,
  zone: Bed["zone"] | null = document.bed?.zone,
  margin: number = NEST_MARGIN,
  quick = false,
  around: readonly Id[] = [],
  stop: () => boolean = () => false,
  onward = false,
): Generator<NestTry, NestEdit | null> {
  const { width, height } = document.artboard;
  const side = Math.max(width, height);
  // Without material found, the artboard less its margin is where the parts go.
  const inset = !zone && 2 * margin < Math.min(width, height) ? margin : 0;
  return yield* nested(
    document,
    laying,
    boxOf,
    gap,
    turn,
    Math.max(0.5, side / 1200),
    quick,
    zone,
    inset,
    around,
    stop,
    onward,
  );
}

/** A unit of the nesting: the objects that move as one, the ways they may lie, and their kind. */
interface Unit {
  readonly members: Id[];
  readonly ways: Way[];
  /** Parts of one kind have one silhouette, and their ways are alike. */
  readonly kind: string;
  /** How many cells the part takes, and its halo. */
  readonly area: number;
  readonly halo: number;
}

/** Where a part may go: the way, the spot, the box of all the parts then, and its own box. */
interface Choice {
  readonly way: Way;
  readonly x: number;
  readonly y: number;
  readonly score: number;
  readonly own: number;
}

/** A nesting as it was laid: its step, the cells that its parts take, the rest it leaves and the box. */
interface Laid {
  readonly edit: NestEdit;
  readonly placed: number;
  readonly remnant: number;
  readonly area: number;
  /** The order it laid the parts in, the width of its strip, and the way that each took. */
  readonly order: readonly Unit[];
  readonly width: number;
  readonly degrees: ReadonlyMap<Unit, number>;
}

/** The parts of a nesting that the document has: those given, or those that nestParts makes of the ids. */
function partsOf(document: Document, laying: Laying): Id[][] {
  const named = (part: Laying[number]): part is readonly Id[] =>
    typeof part !== "string";
  const parts = laying.every(named)
    ? laying
    : nestParts(document, laying as readonly Id[]);
  return parts
    .map((part) => part.filter((id) => document.objects[id]))
    .filter((part) => part.length > 0);
}

/** How far the points of two outlines may lie apart, in mm, and the parts still be of one kind. */
const SAME = 0.02;

/** The outlines of a part along the edge of its silhouette or of a hole in it, from its corner in mm. */
function edgesOf(lines: readonly Point[][], part: Raster, cell: number) {
  const { width, cells } = part;
  const open = (at: number) => !cells[at];
  return lines.flatMap((line) => {
    const own = line.map(([x, y]): Point => [x - part.x, y - part.y]);
    const edge = own.some(([x, y]) => {
      const at = Math.floor(y / cell) * width + Math.floor(x / cell);
      return [-1, 0, 1].some(
        (row) =>
          open(at + row * width - 1) ||
          open(at + row * width) ||
          open(at + row * width + 1),
      );
    });
    return edge ? [own] : [];
  });
}

/** Whether two parts have the same outlines along their edges, point by point. */
function sameEdges(
  one: readonly (readonly Point[])[],
  two: readonly (readonly Point[])[],
): boolean {
  return (
    one.length === two.length &&
    one.every((line, at) => {
      const other = two[at] as readonly Point[];
      return (
        line.length === other.length &&
        line.every(([x, y], place) => {
          const [u, v] = other[place] as Point;
          return Math.abs(x - u) <= SAME && Math.abs(y - v) <= SAME;
        })
      );
    })
  );
}

/**
 * The nesting of the parts in the ways they may lie, on cells of a size in mm: each
 * way as it is laid, and the best at the end.
 */
function* nested(
  document: Document,
  laying: Laying,
  boxOf: BoxOf,
  gap: number,
  turn: boolean,
  cell: number,
  quick: boolean,
  zone: Bed["zone"] | null,
  /** How far the sheet lies in from each edge of the artboard, in mm. */
  inset: number,
  around: readonly Id[],
  stop: () => boolean,
  onward: boolean,
): Generator<NestTry, NestEdit | null> {
  // How far the cells that keep the gap reach beyond those of the part.
  const by = Math.ceil(gap / cell + 1);
  // Each part as it lies, and its kind: parts of one silhouette are of one kind, where
  // their edges are too. By the cells alone, a tag of 40.4 mm counted as one of 40.3 mm
  // and came nearer than the gap once it turned.
  const edges = new Map<string, Point[][][]>();
  const parts = partsOf(document, laying).flatMap((members) => {
    const shape = shapeOf(document, members, boxOf);
    if (shape.lines.length === 0) {
      return [];
    }
    const first = wayOf(shape.lines, 0, cell, gap, by, shape.bounds);
    const silhouette = kindOf(first.part);
    const own = edgesOf(shape.lines, first.part, cell);
    const known = edges.get(silhouette) ?? [];
    edges.set(silhouette, known);
    let at = known.findIndex((each) => sameEdges(each, own));
    if (at < 0) {
      at = known.push(own) - 1;
    }
    return [{ members, shape, first, kind: `${silhouette}#${at}` }];
  });
  if (parts.length === 0) {
    return null;
  }
  // The other ways of a kind are made once, from its first part, and moved to each
  // other part of it: the series of a hundred names turns one ball, not a hundred.
  const kinds = new Map<string, { ways: Way[]; shape: Shape }>();
  const units: Unit[] = parts.map(({ members, shape, first, kind }) => {
    let known = kinds.get(kind);
    if (!known) {
      // A way whose silhouette another way has already, as a circle has at every
      // angle and a rectangle half round, is tried once.
      const seen = new Set<string>();
      known = {
        shape,
        ways: turnsOf(shape.lines, turn)
          .map((degrees, at) =>
            at === 0
              ? first
              : wayOf(shape.lines, degrees, cell, gap, by, shape.bounds),
          )
          .filter((way) => {
            const silhouette = kindOf(way.part);
            const fresh = !seen.has(silhouette);
            seen.add(silhouette);
            return fresh;
          }),
      };
      kinds.set(kind, known);
    }
    const [dx, dy] = [
      first.part.x - (known.ways[0] as Way).part.x,
      first.part.y - (known.ways[0] as Way).part.y,
    ];
    return {
      members,
      ways: known.ways.map((way, at) =>
        at === 0 ? first : moved(way, dx, dy),
      ),
      kind,
      area: areaOf(first.part),
      halo: areaOf(first.halo),
    };
  });
  const sheet = sheetOf(
    {
      width: document.artboard.width - 2 * inset,
      height: document.artboard.height - 2 * inset,
    },
    cell,
    by,
    zone,
  );
  const { rows, startX, startY, reachX } = sheet;
  // What lies there already, by its silhouette, which each way of laying the parts
  // begins with: a part keeps its gap from it, and may lie in the holes of what the
  // laser cuts, not in a helper, which keeps all inside its outline free.
  const lying = takenOf(sheet);
  let best: Laid | null = null;
  /** Whether a way was laid already, which a search that stops keeps. */
  const known = () => best !== null;
  for (const id of around) {
    const shape = shapeOf(document, [id], boxOf);
    if (shape.lines.length > 0) {
      const helper = document.objects[id]?.helper === true;
      const lies = rasterOf(
        shape.lines,
        cell,
        helper ? undefined : shape.bounds,
      );
      cover(sheet, lying, { ...lies, x: lies.x - inset, y: lies.y - inset });
    }
  }
  /**
   * The parts laid in an order, each where it leaves the box of all of them
   * smallest, after those that rows of one shape laid already; null where the search
   * is to stop in the middle of them and has a way already.
   */
  const lay = (
    order: readonly Unit[],
    width: number,
    inRows: readonly { unit: Unit; spot: Spot }[] = [],
  ): Laid | null => {
    // Each part in the strip, or where it fits there no more, in the strip widened
    // by a quarter of what is left beside it, by half, or by all of it: what doesn't
    // fit fills the sheet on from the strip, and the rest beside it stays whole.
    const limits = [
      ...new Set(
        [0, 0.25, 0.5, 1].map(
          (share) => width + Math.ceil((reachX - width) * share),
        ),
      ),
    ].map((limit) => ({
      limit,
      memo: new Map<string, { x: number; y: number }[]>(),
    }));
    const taken = takenOf(
      sheet,
      lying.bits.slice(),
      limits.map(({ limit }) => limit),
    );
    const operations: Operation[] = [];
    const degrees = new Map<Unit, number>();
    let left = 0;
    let turnedCount = 0;
    let placed = 0;
    // The box that the parts laid take, in cells: as small as can be is what is left over.
    let usedRight = startX;
    let usedBottom = startY;
    const score = (way: Way, x: number, y: number) =>
      (Math.max(usedRight, x + by + way.part.width) - startX) *
      (Math.max(usedBottom, y + by + way.part.height) - startY);
    /** The part of a unit laid at x, y in a way: it takes its cells, and its objects move there. */
    const place = (unit: Unit, way: Way, x: number, y: number) => {
      usedRight = Math.max(usedRight, x + by + way.part.width);
      usedBottom = Math.max(usedBottom, y + by + way.part.height);
      take(sheet, taken, way, x, y);
      placed += unit.area;
      degrees.set(unit, way.degrees);
      turnedCount += way.degrees === 0 ? 0 : 1;
      for (const id of unit.members) {
        const transform = laidTransform(
          sheet,
          way,
          x,
          y,
          (document.objects[id] as DrawObject).transform,
          inset,
          inset,
        );
        operations.push({ type: "update-object", id, patch: { transform } });
      }
    };
    for (const { unit, spot } of inRows) {
      place(unit, unit.ways[spot.way] as Way, spot.x, spot.y);
    }
    /**
     * Of the ways of a unit, the spot where it leaves the box of all the parts
     * smallest, then where its own box is smallest, as a part lies flat, then the
     * highest; on the columns before `limit`. `memo` keeps where each way of a kind
     * may first fit: as the sheet only fills, the next part of the kind fits nowhere
     * before, and where none fitted, none will.
     */
    const search = (
      unit: Unit,
      limit: number,
      memo: Map<string, { x: number; y: number }[]>,
    ): Choice | null => {
      let best: Choice | null = null;
      const starts =
        memo.get(unit.kind) ?? unit.ways.map(() => ({ x: startX, y: startY }));
      memo.set(unit.kind, starts);
      unit.ways.forEach((way, at) => {
        const start = starts[at] as { x: number; y: number };
        // Where it first fits, from the top and then from the left. Once a spot is
        // found, a spot further right or down than the box of all the parts allows
        // for its score is no better.
        const spot = firstFit(
          sheet,
          taken,
          way,
          start.x,
          start.y,
          limit,
          (y) =>
            best === null
              ? Number.POSITIVE_INFINITY
              : Math.floor(
                  best.score /
                    (Math.max(usedBottom, y + by + way.part.height) - startY) +
                    startX -
                    by -
                    way.part.width,
                ),
        );
        starts[at] = spot.resume;
        if (!spot.fits) {
          return;
        }
        const scored = score(way, spot.x, spot.y);
        const own = way.halo.width * way.halo.height;
        if (
          !best ||
          scored < best.score ||
          (scored === best.score &&
            (own < best.own || (own === best.own && spot.y < best.y)))
        ) {
          best = { way, x: spot.x, y: spot.y, score: scored, own };
        }
      });
      return best;
    };
    for (const unit of order) {
      if (known() && stop()) {
        return null;
      }
      let best: Choice | null = null;
      for (const { limit, memo } of limits) {
        best = search(unit, limit, memo);
        if (best) {
          break;
        }
      }
      if (!best) {
        left += 1;
        continue;
      }
      place(unit, best.way, best.x, best.y);
    }
    const rest = remnantOf(sheet, taken);
    const remnant = rest.columns * rest.rows;
    return {
      edit: {
        label: `Nest ${units.length} part(s)`,
        operations,
        left,
        turned: turnedCount,
        remnant: sheet.room > 0 ? remnant / sheet.room : 0,
        rest:
          remnant > 0
            ? {
                x: tidy((rest.column - by - 1) * cell + inset),
                y: tidy((rest.row - by - 1) * cell + inset),
                width: tidy(rest.columns * cell),
                height: tidy(rest.rows * cell),
              }
            : null,
      },
      placed,
      remnant,
      area: (usedRight - startX) * (usedBottom - startY),
      order: [...inRows.map(({ unit }) => unit), ...order],
      width,
      degrees,
    };
  };
  // Several orders, as which part comes first decides where the others fit: the
  // largest, the tallest, the widest first, and mixed ones; alike parts only once.
  const tall = (unit: Unit) => (unit.ways[0] as Way).part.height;
  const across = (unit: Unit) => (unit.ways[0] as Way).part.width;
  let seed = 7;
  const random = () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
  const mixed = () =>
    [...units]
      .map((unit) => ({ unit, key: unit.area * (0.7 + 0.6 * random()) }))
      .sort((one, two) => two.key - one.key)
      .map(({ unit }) => unit);
  const orders = [
    [...units].sort((one, two) => two.area - one.area),
    [...units].sort((one, two) => tall(two) - tall(one)),
    [...units].sort((one, two) => across(two) - across(one)),
    mixed(),
    mixed(),
  ].slice(0, quick ? 2 : 5);
  const named = (order: readonly Unit[]) =>
    order.map((unit) => `${unit.area}:${tall(unit)}:${across(unit)}`).join(",");
  const distinct = orders.filter(
    (order, at) =>
      orders.findIndex((other) => named(other) === named(order)) === at,
  );
  // And on strips of the sheet narrower than it, which pack the parts into a corner
  // where they would spread along its top; and on a strip about as wide as the parts
  // take when they fill the sheet from its top to its bottom, which leaves the rest
  // of the sheet beside them whole.
  const span = reachX - startX;
  const tallest = Math.max(
    ...units.map((unit) => (unit.ways[0] as Way).halo.height),
  );
  const fill = Math.ceil(
    units.reduce((sum, unit) => sum + unit.halo, 0) /
      Math.max(tallest, (rows - startY) * 0.85),
  );
  const shares = quick ? [1, 0.65] : [1, 0.8, 0.65, 0.5];
  const widths = [
    ...new Set(
      [
        ...shares.map((share) => Math.floor(span * share)),
        ...(quick || fill >= span * 0.8 ? [] : [fill, Math.ceil(fill * 1.15)]),
      ].map((each) => startX + Math.min(span, each)),
    ),
  ];
  // First the parts of one shape in rows, the most alike first, and the rest round them.
  const rowed = rowsOf(units, sheet, lying);
  // Turning, the same orders and widths once more with each part as it lies or half
  // round only: where turning gains nothing, those ways often lie tighter, as two L
  // shapes half round to each other lock into a rectangle.
  // Each part has a way as it lies, the first of its turns, so none is left without one.
  const grain = (order: readonly Unit[]) =>
    order.map(
      (unit): Unit => ({
        ...unit,
        ways: unit.ways.filter((way) => KEPT_TURNS.includes(way.degrees)),
      }),
    );
  const kept = turn && !quick ? distinct.map(grain) : [];
  const planned =
    (rowed.length > 0 ? 1 : 0) +
    (distinct.length + kept.length) * widths.length +
    (turn && !quick ? 1 : 0);
  let tried = 0;
  /** A way laid: the best so far where it beats it, and as it comes. */
  const show = (
    laid: Laid,
    wins = better(laid, best, sheet.room, onward),
  ): NestTry => {
    if (wins) {
      best = laid;
    }
    tried += 1;
    return {
      ...laid.edit,
      tried,
      planned,
      best: (best as Laid).edit.remnant,
    };
  };
  if (rowed.length > 0) {
    const placed = new Set(rowed.map(({ unit }) => unit));
    // Without a way before it, the first is always laid to its end.
    yield show(
      lay(
        (orders[0] as Unit[]).filter((unit) => !placed.has(unit)),
        reachX,
        rowed,
      ) as Laid,
    );
  }
  for (const order of [...distinct, ...kept]) {
    for (const strip of widths) {
      const laid = lay(order, strip);
      if (!laid) {
        return (best as unknown as Laid).edit;
      }
      yield show(laid);
    }
  }
  const found = best as unknown as Laid;
  if (!(turn && !quick) || stop()) {
    return found.edit;
  }
  // The best laid once more, each part also a degree or a few either way, on the same
  // fine cells, where it may lie a little closer to its neighbours.
  const fine = new Map<string, Way[]>();
  const finer = found.order.map((unit): Unit => {
    const degrees = found.degrees.get(unit) ?? 0;
    const key = `${unit.kind}@${degrees}`;
    const kind = kinds.get(unit.kind) as { ways: Way[]; shape: Shape };
    let ways = fine.get(key);
    if (!ways) {
      ways = [degrees, ...FINE_TURNS.map((step) => whole(degrees + step))].map(
        (angle) =>
          kind.ways.find((way) => way.degrees === angle) ??
          wayOf(kind.shape.lines, angle, cell, gap, by, kind.shape.bounds),
      );
      fine.set(key, ways);
    }
    // Moved as the ways of the part are from those of the first of its kind.
    const [own, base] = [
      (unit.ways[0] as Way).part,
      (kind.ways[0] as Way).part,
    ];
    return {
      ...unit,
      ways: ways.map((way) => moved(way, own.x - base.x, own.y - base.y)),
      kind: key,
    };
  });
  const tilted = lay(finer, found.width);
  if (tilted) {
    yield show(tilted, clearlyBetter(tilted, found, sheet.room, onward));
  }
  return (best as unknown as Laid).edit;
}

/**
 * Whether a nesting with parts a few degrees askew beats the best one straight: by
 * fewer parts left out or more laid, or by a free rectangle larger by FINE_GAIN of the
 * room, never by a little more room alone.
 */
export function clearlyBetter(
  tilted: Pick<Laid, "edit" | "placed" | "remnant" | "area">,
  straight: Pick<Laid, "edit" | "placed" | "remnant" | "area">,
  room: number,
  onward: boolean,
): boolean {
  return (
    better(tilted as Laid, straight as Laid, room, onward) &&
    (tilted.edit.left < straight.edit.left ||
      tilted.placed > straight.placed ||
      tilted.remnant - straight.remnant > FINE_GAIN * room)
  );
}

/**
 * Whether one nesting beats another: fewer parts left out, then more of the parts
 * laid, then a larger free rectangle left for the next job, then a smaller box. Where
 * what is left goes on onto a plate after this one (`onward`), one that lays all the
 * parts still comes first, but then more of the parts laid by their area beats fewer
 * left out: the fuller this plate, the less the plates after it take, and the larger
 * the rest of the last, as the small parts that a plate full of large ones leaves out
 * fill the gaps of the next.
 */
function better(
  one: Laid,
  two: Laid | null,
  room: number,
  onward: boolean,
): boolean {
  if (!two) {
    return true;
  }
  if (onward && (one.edit.left === 0) !== (two.edit.left === 0)) {
    return one.edit.left === 0;
  }
  if (onward && one.placed !== two.placed) {
    return one.placed > two.placed;
  }
  if (one.edit.left !== two.edit.left) {
    return one.edit.left < two.edit.left;
  }
  if (one.placed !== two.placed) {
    return one.placed > two.placed;
  }
  if (Math.abs(one.remnant - two.remnant) > ALIKE_REST * room) {
    return one.remnant > two.remnant;
  }
  return one.area < two.area;
}

/** The kind of a silhouette: its size and a hash of its cells, alike for parts of one shape. */
function kindOf(part: Raster): string {
  let hash = 2_166_136_261;
  part.cells.forEach((on, at) => {
    if (on) {
      hash = Math.imul(hash ^ at, 16_777_619);
    }
  });
  return `${part.width}x${part.height}:${hash >>> 0}`;
}

/** How many cells a silhouette covers. */
function areaOf(part: Raster): number {
  return part.cells.reduce((sum, on) => sum + on, 0);
}

/**
 * A way of a part moved by dx, dy in mm, for another part of its kind that lies
 * there: its cells are the same, the place of its rasters, turned with it, is not.
 */
function moved(way: Way, dx: number, dy: number): Way {
  const angle = (way.degrees * Math.PI) / 180;
  const [x, y] = [
    Math.cos(angle) * dx - Math.sin(angle) * dy,
    Math.sin(angle) * dx + Math.cos(angle) * dy,
  ];
  return {
    ...way,
    part: { ...way.part, x: way.part.x + x, y: way.part.y + y },
    halo: { ...way.halo, x: way.halo.x + x, y: way.halo.y + y },
  };
}

/**
 * The parts of one shape laid in rows, each kind of shape of two parts or more, the
 * most alike first, each onto what the rows before left free: the spot of each part.
 * Parts are alike where their silhouettes are, cell for cell, as balls are whose
 * names differ inside them. The rows try the quarter turns and the longest sides.
 */
function rowsOf(
  units: readonly Unit[],
  sheet: Sheet,
  lying: Taken,
): { unit: Unit; spot: Spot }[] {
  const kinds = new Map<string, Unit[]>();
  for (const unit of units) {
    const alike = kinds.get(unit.kind);
    if (alike) {
      alike.push(unit);
    } else {
      kinds.set(unit.kind, [unit]);
    }
  }
  const taken = copyTaken(lying);
  const rowed: { unit: Unit; spot: Spot }[] = [];
  for (const alike of [...kinds.values()]
    .filter((kind) => kind.length > 1)
    .sort((one, two) => two.length - one.length)) {
    const first = alike[0] as Unit;
    const spots = latticeSpots(
      sheet,
      taken,
      first.ways.slice(0, ROW_WAYS),
      alike.length,
    );
    spots.forEach((spot, at) => {
      const unit = alike[at] as Unit;
      take(sheet, taken, unit.ways[spot.way] as Way, spot.x, spot.y);
      rowed.push({ unit, spot });
    });
  }
  return rowed;
}

/**
 * A picture laid onto what the O1 printed of it before, by the O1's scan of the board:
 * the edges of the picture as it prints, turned and moved over the edges of the scan
 * until they lie on each other best, first coarsely and then finely, so that a later
 * pass prints on the earlier one. Its residual is how far parts of the picture still lie
 * from the print once the whole lies best, in mm.
 */
import type { Pixels } from "../png.ts";
import type { Matrix } from "./model.ts";
import { type Box, boardPoint, type Placed, placedSize } from "./pass-look.ts";
import type { Point } from "./path-data.ts";

/** How far the search turns the picture each way, in degrees, and moves it, in mm. */
export const SEARCH_TURN = 3;
export const SEARCH_MOVE = 12;
/** The least likeness of the edges that counts as found, 0 to 1. */
export const LEAST_LIKENESS = 0.2;

/** Where the picture lies best on the print: the move and the turn about its middle. */
export interface Registered {
  readonly dx: number;
  readonly dy: number;
  /** In degrees, clockwise on the canvas. */
  readonly turn: number;
  /** How alike the edges are there, 0 to 1. */
  readonly likeness: number;
  /** How far parts of the picture still lie from the print, as their root mean square, in mm. */
  readonly residual: number;
  /** The picture's transform there. */
  readonly transform: Matrix;
}

/** The grey of a pixel, clear as white. */
function grey(rgba: Uint8Array, i: number): number {
  const a = (rgba[i + 3] as number) / 255;
  const value =
    0.299 * (rgba[i] as number) +
    0.587 * (rgba[i + 1] as number) +
    0.114 * (rgba[i + 2] as number);
  return value * a + 255 * (1 - a);
}

/**
 * The greys of a picture on a grid of cells, each the mean of up to four by four of its
 * pixels spread over the cell, `span` pixels wide and high round its middle.
 */
function greys(
  pixels: Pixels,
  columns: number,
  rows: number,
  span: Point,
  at: (column: number, row: number) => Point,
): Float32Array {
  const out = new Float32Array(columns * rows);
  const nx = Math.min(4, Math.max(1, Math.ceil(span[0])));
  const ny = Math.min(4, Math.max(1, Math.ceil(span[1])));
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const [x, y] = at(column, row);
      let sum = 0;
      for (let j = 0; j < ny; j += 1) {
        for (let i = 0; i < nx; i += 1) {
          const sx = x + ((i + 0.5) / nx - 0.5) * span[0];
          const sy = y + ((j + 0.5) / ny - 0.5) * span[1];
          const px = Math.min(pixels.width - 1, Math.max(0, Math.floor(sx)));
          const py = Math.min(pixels.height - 1, Math.max(0, Math.floor(sy)));
          sum += grey(pixels.rgba, (py * pixels.width + px) * 4);
        }
      }
      out[row * columns + column] = sum / (nx * ny);
    }
  }
  return out;
}

/** How strong the edges of a grid of greys are, by the difference of the cells beside each. */
function edges(
  values: Float32Array,
  columns: number,
  rows: number,
): Float32Array {
  const out = new Float32Array(values.length);
  for (let row = 1; row < rows - 1; row += 1) {
    for (let column = 1; column < columns - 1; column += 1) {
      const at = row * columns + column;
      const gx = (values[at + 1] as number) - (values[at - 1] as number);
      const gy =
        (values[at + columns] as number) - (values[at - columns] as number);
      out[at] = Math.hypot(gx, gy);
    }
  }
  // Blurred twice over three cells, so that an edge a little off still counts.
  return blurred(blurred(out, columns, rows), columns, rows);
}

/** The mean of each cell and those round it. */
function blurred(
  values: Float32Array,
  columns: number,
  rows: number,
): Float32Array {
  const out = new Float32Array(values.length);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      let sum = 0;
      let count = 0;
      for (
        let y = Math.max(0, row - 1);
        y <= Math.min(rows - 1, row + 1);
        y += 1
      ) {
        for (
          let x = Math.max(0, column - 1);
          x <= Math.min(columns - 1, column + 1);
          x += 1
        ) {
          sum += values[y * columns + x] as number;
          count += 1;
        }
      }
      out[row * columns + column] = sum / count;
    }
  }
  return out;
}

/**
 * How many cells from the edge of the picture its template leaves out: as far as an edge
 * reaches by the difference of the cells beside it and by blurring twice. The edge of the
 * print on the board shows on the scan, but the picture can't tell it: a photo that fills
 * its frame was found on no light board, as its cells beside that edge were alike to
 * nothing there.
 */
const RIM = 4;
/** The fewest cells that a template goes by; a smaller picture takes its rim as well. */
const LEAST_CELLS = 200;

/**
 * The cells of strengths in the order of their strength, the strongest first, as whole
 * numbers of its rank and its cell, which the sort of an array of numbers takes at once:
 * a sort that asks which of two cells is stronger took more than a second for the two
 * million cells of a picture as large as the board.
 */
function byStrength(
  cells: readonly number[],
  strength: Float32Array,
): number[] {
  // The bits of a number from 0 on grow with it; the last three tell no edges apart.
  const bits = new Uint32Array(strength.buffer);
  const highest = 2 ** 29;
  const total = strength.length;
  const keys = Float64Array.from(
    { length: cells.length },
    (_, n) =>
      (highest - ((bits[cells[n] as number] as number) >>> 3)) * total +
      (cells[n] as number),
  ).sort();
  return Array.from(keys, (key) => key % total);
}

/** The strongest edges of the picture as it prints, as shares of its own box, with their strengths. */
interface Template {
  readonly points: Float64Array;
  readonly weights: Float32Array;
}

function template(
  source: Pixels,
  picture: Placed,
  mirror: boolean,
  step: number,
  most: number,
): Template {
  // Cells of the size of those of the scan, whatever the transform scales the picture by.
  const size = placedSize(picture);
  const columns = Math.max(3, Math.round(size.width / step));
  const rows = Math.max(3, Math.round(size.height / step));
  const span: Point = [source.width / columns, source.height / rows];
  const values = greys(source, columns, rows, span, (column, row) => [
    ((mirror ? columns - 1 - column : column) + 0.5) * (source.width / columns),
    (row + 0.5) * (source.height / rows),
  ]);
  const strength = edges(values, columns, rows);
  const cells: number[] = [];
  for (let row = RIM; row < rows - RIM; row += 1) {
    for (let column = RIM; column < columns - RIM; column += 1) {
      cells.push(row * columns + column);
    }
  }
  // The strongest edges, and as many of the rest spread over the picture, so that the
  // likeness tells edges on edges from edges on nothing.
  const sorted = byStrength(
    cells.length < LEAST_CELLS ? [...strength.keys()] : cells,
    strength,
  );
  const rest = sorted.slice(most);
  const stride = Math.max(1, Math.ceil(rest.length / most));
  const order = [
    ...sorted.slice(0, most),
    ...rest.filter((_, at) => at % stride === 0),
  ];
  const points = new Float64Array(order.length * 2);
  const weights = new Float32Array(order.length);
  for (const [n, at] of order.entries()) {
    const column = at % columns;
    const row = (at - column) / columns;
    // As shares of the box, on the board's side: boardPoint mirrors no more.
    points[n * 2] = (column + 0.5) / columns;
    points[n * 2 + 1] = (row + 0.5) / rows;
    weights[n] = strength[at] as number;
  }
  return { points, weights };
}

/** The edges of the scan on a grid of cells of `step` mm over an area of the canvas. */
interface Field {
  readonly values: Float32Array;
  readonly x: number;
  readonly y: number;
  readonly step: number;
  readonly columns: number;
  readonly rows: number;
}

function field(scan: Pixels, box: Box, area: Box, step: number): Field {
  const columns = Math.max(3, Math.round(area.width / step));
  const rows = Math.max(3, Math.round(area.height / step));
  const span: Point = [
    (step / box.width) * scan.width,
    (step / box.height) * scan.height,
  ];
  const values = greys(scan, columns, rows, span, (column, row) => [
    ((area.x + (column + 0.5) * step - box.x) / box.width) * scan.width,
    ((area.y + (row + 0.5) * step - box.y) / box.height) * scan.height,
  ]);
  return {
    values: edges(values, columns, rows),
    x: area.x,
    y: area.y,
    step,
    columns,
    rows,
  };
}

/**
 * The value of the field at a place of the canvas, between its cells; at its edge
 * beyond it, which the margin of the field keeps the search from.
 */
function sample(field: Field, x: number, y: number): number {
  const fx = (x - field.x) / field.step - 0.5;
  const fy = (y - field.y) / field.step - 0.5;
  const cx = Math.min(field.columns - 2, Math.max(0, Math.floor(fx)));
  const cy = Math.min(field.rows - 2, Math.max(0, Math.floor(fy)));
  const tx = Math.min(1, Math.max(0, fx - cx));
  const ty = Math.min(1, Math.max(0, fy - cy));
  const at = cy * field.columns + cx;
  const { values, columns } = field;
  return (
    (values[at] as number) * (1 - tx) * (1 - ty) +
    (values[at + 1] as number) * tx * (1 - ty) +
    (values[at + columns] as number) * (1 - tx) * ty +
    (values[at + columns + 1] as number) * tx * ty
  );
}

/** A transform turned by degrees about a point, then moved. */
export function turnedAbout(
  matrix: Matrix,
  [cx, cy]: Point,
  degrees: number,
  dx: number,
  dy: number,
): Matrix {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const [a, b, c, d, e, f] = matrix;
  return [
    cos * a - sin * b,
    sin * a + cos * b,
    cos * c - sin * d,
    sin * c + cos * d,
    cos * (e - cx) - sin * (f - cy) + cx + dx,
    sin * (e - cx) + cos * (f - cy) + cy + dy,
  ];
}

/**
 * How alike the edges of the picture placed so are to those of the scan, as their
 * correlation from -1 to 1, over the points of the template that `of` lists, each a pair
 * of numbers of `points`.
 */
function likeness(
  points: Float64Array,
  weights: Float32Array,
  scanField: Field,
  dx: number,
  dy: number,
  of: Uint32Array,
): number {
  let st = 0;
  let ss = 0;
  let stt = 0;
  let sss = 0;
  let sts = 0;
  const n = of.length;
  for (let i = 0; i < n; i += 1) {
    const at = of[i] as number;
    const t = weights[at] as number;
    const s = sample(
      scanField,
      (points[2 * at] as number) + dx,
      (points[2 * at + 1] as number) + dy,
    );
    st += t;
    ss += s;
    stt += t * t;
    sss += s * s;
    sts += t * s;
  }
  const cov = sts - (st * ss) / n;
  const vt = stt - (st * st) / n;
  const vs = sss - (ss * ss) / n;
  return vt <= 0 || vs <= 0 ? 0 : cov / Math.sqrt(vt * vs);
}

/**
 * The points of the template on the canvas, the picture turned by degrees about its
 * middle, x and y in turn.
 */
function placedPoints(
  shares: Float64Array,
  picture: Placed,
  middle: Point,
  degrees: number,
): Float64Array {
  const turned = {
    ...picture,
    transform: turnedAbout(picture.transform, middle, degrees, 0, 0),
  };
  const out = new Float64Array(shares.length);
  for (let n = 0; n < shares.length; n += 2) {
    // The shares are on the board's side already: placed unmirrored.
    const [x, y] = boardPoint(turned, false, [
      shares[n] as number,
      shares[n + 1] as number,
    ]);
    out[n] = x;
    out[n + 1] = y;
  }
  return out;
}

interface Best {
  turn: number;
  dx: number;
  dy: number;
  likeness: number;
}

/** The best of a search over turns and moves, by the likeness of the edges. */
function search(
  shares: Template,
  picture: Placed,
  middle: Point,
  scanField: Field,
  turns: readonly number[],
  moves: readonly number[],
  around: { turn: number; dx: number; dy: number },
): Best {
  let best: Best = { ...around, likeness: -2 };
  const all = Uint32Array.from(shares.weights.keys());
  for (const turn of turns) {
    const points = placedPoints(
      shares.points,
      picture,
      middle,
      around.turn + turn,
    );
    for (const mx of moves) {
      for (const my of moves) {
        const value = likeness(
          points,
          shares.weights,
          scanField,
          around.dx + mx,
          around.dy + my,
          all,
        );
        if (value > best.likeness) {
          best = {
            turn: around.turn + turn,
            dx: around.dx + mx,
            dy: around.dy + my,
            likeness: value,
          };
        }
      }
    }
  }
  return best;
}

/** The numbers from -reach to reach by a step. */
function range(reach: number, step: number): number[] {
  const count = Math.round(reach / step);
  return Array.from(
    { length: 2 * count + 1 },
    (_, at) => Math.round((at - count) * step * 1000) / 1000,
  );
}

/**
 * Where the picture lies best on what the scan shows of its print: its move and its turn
 * about its middle within SEARCH_MOVE and SEARCH_TURN of where it lies, coarsely at a mm
 * and finely at a quarter, with the residual of parts of it; null where the scan shows
 * nothing like it there.
 */
export function registerOnScan(
  source: Pixels,
  picture: Placed,
  mirror: boolean,
  scan: Pixels,
  box: Box,
): Registered | null {
  const middle = boardPoint(picture, false, [0.5, 0.5]);
  const corners = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ].map(([u, v]) => boardPoint(picture, false, [u as number, v as number]));
  // Room round the picture for the search to move and turn it, and the residual after.
  const reach = Math.max(
    ...corners.map(([x, y]) => Math.hypot(x - middle[0], y - middle[1])),
  );
  const margin =
    SEARCH_MOVE + 4 + reach * Math.sin(((SEARCH_TURN + 1) * Math.PI) / 180);
  const left = Math.min(...corners.map(([x]) => x)) - margin;
  const top = Math.min(...corners.map(([, y]) => y)) - margin;
  const area = {
    x: left,
    y: top,
    width: Math.max(...corners.map(([x]) => x)) + margin - left,
    height: Math.max(...corners.map(([, y]) => y)) + margin - top,
  };
  const coarse = search(
    template(source, picture, mirror, 1, 1500),
    picture,
    middle,
    field(scan, box, area, 1),
    range(SEARCH_TURN, 0.5),
    range(SEARCH_MOVE, 1),
    { turn: 0, dx: 0, dy: 0 },
  );
  const fineTemplate = template(source, picture, mirror, 0.25, 4000);
  const fineField = field(scan, box, area, 0.25);
  const fine = search(
    fineTemplate,
    picture,
    middle,
    fineField,
    range(0.5, 0.1),
    range(1.5, 0.25),
    coarse,
  );
  if (fine.likeness < LEAST_LIKENESS) {
    return null;
  }
  // The residual: each part of the picture, of a grid of three by three, moved on its
  // own to where it lies best near there.
  const points = placedPoints(fineTemplate.points, picture, middle, fine.turn);
  const parts = new Map<number, number[]>();
  for (let n = 0; n < fineTemplate.weights.length; n += 1) {
    const part =
      Math.min(2, Math.floor((fineTemplate.points[n * 2] as number) * 3)) * 3 +
      Math.min(2, Math.floor((fineTemplate.points[n * 2 + 1] as number) * 3));
    const indices = parts.get(part);
    if (indices) {
      indices.push(n);
    } else {
      parts.set(part, [n]);
    }
  }
  const shifts: number[] = [];
  const near = range(1, 0.25);
  for (const part of parts.values()) {
    const indices = Uint32Array.from(part);
    let best = { x: 0, y: 0, value: -2 };
    for (const mx of near) {
      for (const my of near) {
        const value = likeness(
          points,
          fineTemplate.weights,
          fineField,
          fine.dx + mx,
          fine.dy + my,
          indices,
        );
        if (value > best.value) {
          best = { x: mx, y: my, value };
        }
      }
    }
    // A part without edges of its own, such as an empty corner, tells nothing.
    if (best.value >= LEAST_LIKENESS) {
      shifts.push(best.x * best.x + best.y * best.y);
    }
  }
  const residual = Math.sqrt(
    shifts.reduce((sum, each) => sum + each, 0) / Math.max(1, shifts.length),
  );
  return {
    dx: Math.round(fine.dx * 100) / 100,
    dy: Math.round(fine.dy * 100) / 100,
    turn: Math.round(fine.turn * 100) / 100,
    likeness: Math.round(fine.likeness * 1000) / 1000,
    residual: Math.round(residual * 100) / 100,
    transform: turnedAbout(
      picture.transform,
      middle,
      fine.turn,
      fine.dx,
      fine.dy,
    ),
  };
}

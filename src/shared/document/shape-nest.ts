/**
 * Nesting by shape: the parts packed onto the artboard by their outlines, not their
 * boxes, so that the points of a star reach into the gaps of the next and a ring takes
 * no more than itself. Each part becomes a raster of the cells its silhouette covers,
 * its holes filled, and a second one grown by the gap; the parts, the largest first,
 * each land as high and then as far left as their grown raster touches no part laid
 * before. A part keeps its grain: it may lie as it is or turned half round, which
 * leaves the grain of wood as it runs; with turning asked for, in steps of 15°. A
 * group moves as one, as a sign with its holes and text does, unless it is all there
 * is or holds the panels of a box: then its parts are nested each on its own, and stay
 * in their group, so that the box keeps its numbers. The parts keep a margin from the
 * edges of the artboard, where a sheet seldom ends straight. Where the camera of the
 * laser found material, the parts keep to its zone instead: their cells, not those of
 * the gap, to the cells wholly in it. A plain function, so that the window and the
 * chat nest the same.
 */
import type { BoxOf } from "./align.ts";
import { type Bed, zoneCells } from "./bed.ts";
import { polylines } from "./dxf.ts";
import type { Document, DrawObject, Id, Matrix } from "./model.ts";
import { NEST_GAP, NEST_MARGIN } from "./nest.ts";
import type { Operation } from "./operations.ts";
import type { Point } from "./path-data.ts";

/** The ways a part may lie: as it is or half round, which keeps the grain, or in steps of 15°. */
export const KEPT_TURNS: readonly number[] = [0, 180];
export const ALL_TURNS: readonly number[] = [
  0,
  180,
  ...Array.from({ length: 24 }, (_, step) => step * 15).filter(
    (degrees) => degrees !== 0 && degrees !== 180,
  ),
];

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** The silhouette of a part as cells of a raster, from its corner at x, y in mm. */
export interface Raster {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly cells: Uint8Array;
}

/** The outlines of an object on the artboard, each closed one ending on its start; its box where it has none. */
export function linesOf(object: DrawObject, boxOf: BoxOf): Point[][] {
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
      return line.closed ? [...points, points[0] as Point] : points;
    });
  }
  const box = boxOf(object);
  return box
    ? [
        [
          [box.x, box.y],
          [box.x + box.width, box.y],
          [box.x + box.width, box.y + box.height],
          [box.x, box.y + box.height],
          [box.x, box.y],
        ],
      ]
    : [];
}

/** Lines turned by an angle in degrees about the origin. */
export function turned(lines: readonly Point[][], degrees: number): Point[][] {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return lines.map((line) =>
    line.map(([x, y]): Point => [cos * x - sin * y, sin * x + cos * y]),
  );
}

/** The cells that lines cover, with what they enclose: their silhouette, holes filled. */
export function rasterOf(lines: readonly Point[][], cell: number): Raster {
  const all = lines.flat();
  const left = Math.min(...all.map(([x]) => x)) - cell;
  const top = Math.min(...all.map(([, y]) => y)) - cell;
  const width = Math.ceil((Math.max(...all.map(([x]) => x)) - left) / cell) + 2;
  const height =
    Math.ceil((Math.max(...all.map(([, y]) => y)) - top) / cell) + 2;
  const cells = new Uint8Array(width * height);
  // The lines, walked in steps shorter than a cell.
  for (const line of lines) {
    for (let at = 1; at < line.length; at += 1) {
      const [x0, y0] = line[at - 1] as Point;
      const [x1, y1] = line[at] as Point;
      const steps = Math.max(
        1,
        Math.ceil((Math.hypot(x1 - x0, y1 - y0) / cell) * 3),
      );
      for (let step = 0; step <= steps; step += 1) {
        const x = Math.floor((x0 + ((x1 - x0) * step) / steps - left) / cell);
        const y = Math.floor((y0 + ((y1 - y0) * step) / steps - top) / cell);
        cells[y * width + x] = 1;
      }
    }
  }
  // What the outside doesn't reach from the border is inside.
  const outside = new Uint8Array(width * height);
  const queue: number[] = [0];
  outside[0] = 1;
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
        !outside[next] &&
        !cells[next]
      ) {
        outside[next] = 1;
        queue.push(next);
      }
    }
  }
  for (let at = 0; at < cells.length; at += 1) {
    cells[at] = outside[at] ? 0 : 1;
  }
  return { x: left, y: top, width, height, cells };
}

/**
 * The cells that another part may not touch: those of the part, and each whose square
 * comes nearer than the gap to its lines, measured to the lines themselves and not to
 * their cells, so that the gap is kept and little more is given away.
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
  // A square is nearer than the gap where its middle is nearer than the gap and half
  // its diagonal.
  const reach = gap + (cell * Math.SQRT2) / 2;
  for (const line of lines) {
    for (let at = 1; at < line.length; at += 1) {
      const [x0, y0] = line[at - 1] as Point;
      const [x1, y1] = line[at] as Point;
      const [dx, dy] = [x1 - x0, y1 - y0];
      const length = dx * dx + dy * dy;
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
          const along =
            length > 0
              ? Math.max(
                  0,
                  Math.min(1, ((px - x0) * dx + (py - y0) * dy) / length),
                )
              : 0;
          const ax = x0 + along * dx - px;
          const ay = y0 + along * dy - py;
          if (ax * ax + ay * ay < reach * reach) {
            cells[row * width + column] = 1;
          }
        }
      }
    }
  }
  return { x: left, y: top, width, height, cells };
}

/** The rows of a raster as bits, shifted by each of 0 to 31, to test 32 cells at once. */
function packed(raster: Raster): { words: number; shifts: Uint32Array[] } {
  const words = ((raster.width + 31) >> 5) + 1;
  const shifts = Array.from({ length: 32 }, (_, shift) => {
    const rows = new Uint32Array(words * raster.height);
    for (let y = 0; y < raster.height; y += 1) {
      for (let x = 0; x < raster.width; x += 1) {
        if (raster.cells[y * raster.width + x]) {
          const bit = x + shift;
          rows[y * words + (bit >> 5)] =
            (rows[y * words + (bit >> 5)] as number) | (1 << (bit & 31));
        }
      }
    }
    return rows;
  });
  return { words, shifts };
}

/** A way a part may lie: its angle, its silhouette and its silhouette grown by the gap. */
export interface Way {
  readonly degrees: number;
  readonly part: Raster;
  readonly halo: Raster;
  readonly bits: { words: number; shifts: Uint32Array[] };
  /** The silhouette's own bits, which keep to the zone of the material where there is one. */
  readonly solid: { words: number; shifts: Uint32Array[] } | null;
}

/** A way that a part of lines may lie, turned by degrees, on cells of a size, with its gap. */
export function wayOf(
  lines: readonly Point[][],
  degrees: number,
  cell: number,
  gap: number,
  by: number,
  zoned: boolean,
): Way {
  const shape = turned(lines, degrees);
  const part = rasterOf(shape, cell);
  const halo = grown(part, shape, gap, by, cell);
  return {
    degrees,
    part,
    halo,
    bits: packed(halo),
    solid: zoned ? packed(part) : null,
  };
}

/**
 * The sheet that parts are laid on, as rows of bits: the artboard on cells of a size,
 * with a margin round it where only the halo of a part may lie, `by` cells wide. Its
 * cell `by + 1` begins at 0 mm, as the parts land.
 */
export interface Sheet {
  readonly cell: number;
  readonly by: number;
  readonly columns: number;
  readonly rows: number;
  /** The words of a row. */
  readonly stride: number;
  /** The cells outside the zone of the material, where there is one. */
  readonly blocked: Uint32Array | null;
  /** Where the search begins, at the corner of the zone, and how far right it reaches. */
  readonly startX: number;
  readonly startY: number;
  readonly reachX: number;
}

/** The sheet of an artboard on cells of a size, and where there is a zone, the cells outside it blocked. */
export function sheetOf(
  artboard: { readonly width: number; readonly height: number },
  cell: number,
  by: number,
  zone: Bed["zone"] | null,
): Sheet {
  const columns = Math.floor(artboard.width / cell) + 2 * by;
  const rows = Math.floor(artboard.height / cell) + 2 * by;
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
      startX: 0,
      startY: 0,
      reachX: columns,
    };
  }
  const origin = (-by - 1) * cell;
  const inside = zoneCells(zone, columns, rows, cell, origin, origin);
  const blocked = new Uint32Array(stride * rows);
  let [left, top, right] = [columns, rows, 0];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      if (inside[row * columns + column]) {
        left = Math.min(left, column);
        top = Math.min(top, row);
        right = Math.max(right, column + 1);
      } else {
        const at = row * stride + (column >> 5);
        blocked[at] = (blocked[at] as number) | (1 << (column & 31));
      }
    }
  }
  return {
    cell,
    by,
    columns,
    rows,
    stride,
    blocked,
    startX: Math.max(0, left - by),
    startY: Math.max(0, top - by),
    reachX: Math.min(columns, right + by),
  };
}

/** Whether the halo of a way, laid at x, y in cells, touches none of the cells taken. */
export function fitsAt(
  sheet: Sheet,
  taken: Uint32Array,
  way: Way,
  x: number,
  y: number,
): boolean {
  const { words, shifts } = way.bits;
  const bits = shifts[x & 31] as Uint32Array;
  const base = x >> 5;
  for (let row = 0; row < way.halo.height; row += 1) {
    const at = (y + row) * sheet.stride + base;
    for (let word = 0; word < words; word += 1) {
      if ((taken[at + word] as number) & (bits[row * words + word] as number)) {
        return false;
      }
    }
  }
  return true;
}

/** Whether the part's own cells, laid at x, y, lie wholly in the zone, where there is one. */
export function keptAt(sheet: Sheet, way: Way, x: number, y: number): boolean {
  const { blocked, by, stride } = sheet;
  if (!(blocked && way.solid)) {
    return true;
  }
  const { words, shifts } = way.solid;
  const bits = shifts[(x + by) & 31] as Uint32Array;
  const base = (x + by) >> 5;
  for (let row = 0; row < way.part.height; row += 1) {
    const at = (y + by + row) * stride + base;
    for (let word = 0; word < words; word += 1) {
      if (
        (blocked[at + word] as number) & (bits[row * words + word] as number)
      ) {
        return false;
      }
    }
  }
  return true;
}

/** The part, not its halo, laid at x, y, takes its cells on the sheet. */
export function take(
  sheet: Sheet,
  taken: Uint32Array,
  way: Way,
  x: number,
  y: number,
): void {
  const { by, stride } = sheet;
  for (let row = 0; row < way.part.height; row += 1) {
    for (let column = 0; column < way.part.width; column += 1) {
      if (way.part.cells[row * way.part.width + column]) {
        const bit = x + by + column;
        const at = (y + by + row) * stride + (bit >> 5);
        taken[at] = (taken[at] as number) | (1 << (bit & 31));
      }
    }
  }
}

/**
 * The transform of an object of a part laid at x, y in a way: turned about the
 * origin, then moved so that its halo lies where it landed.
 */
export function laidTransform(
  sheet: Sheet,
  way: Way,
  x: number,
  y: number,
  [a, b, c, d, e, f]: Matrix,
): Matrix {
  const { by, cell } = sheet;
  const angle = (way.degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // The part begins a cell inside its raster, which the sheet gives back.
  const moveX = (x - by - 1) * cell - way.halo.x;
  const moveY = (y - by - 1) * cell - way.halo.y;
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
}

/**
 * The step that nests the objects on the artboard by their shapes, with a gap between
 * them, and how many parts didn't fit, which stay where they are, and how many turned;
 * null without parts. The parts keep to the zone of the material, that of the bed
 * unless another or none (null) is given. Quick, it tries fewer orders and widths, as
 * a search for a size that fits does. Each way that it tries goes to `tried` as soon
 * as it is laid, so that the window can show the search.
 */
export function shapeNestEdit(
  document: Document,
  ids: readonly Id[],
  boxOf: BoxOf,
  gap: number = NEST_GAP,
  turn = false,
  zone: Bed["zone"] | null = document.bed?.zone,
  margin: number = NEST_MARGIN,
  quick = false,
  tried?: (edit: NestEdit) => void,
): NestEdit | null {
  const steps = shapeNestSteps(
    document,
    ids,
    boxOf,
    gap,
    turn,
    zone,
    margin,
    quick,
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
 * soon as it is laid, so that the window can show it and stay responsive in between,
 * and the best is what it returns.
 */
export function* shapeNestSteps(
  document: Document,
  ids: readonly Id[],
  boxOf: BoxOf,
  gap: number = NEST_GAP,
  turn = false,
  zone: Bed["zone"] | null = document.bed?.zone,
  margin: number = NEST_MARGIN,
  quick = false,
): Generator<NestEdit, NestEdit | null> {
  const side = Math.max(document.artboard.width, document.artboard.height);
  // Without material found, the artboard less its margin is where the parts go.
  const { width, height } = document.artboard;
  const area =
    zone ??
    (margin > 0 && 2 * margin < Math.min(width, height)
      ? [
          [
            [margin, margin],
            [width - margin, margin],
            [width - margin, height - margin],
            [margin, height - margin],
          ] as Point[],
        ]
      : null);
  const kept = yield* nested(
    document,
    ids,
    boxOf,
    gap,
    KEPT_TURNS,
    Math.max(0.5, side / 1200),
    quick ? { orders: 2, widths: 2 } : { orders: 4, widths: 4 },
    area,
  );
  if (!(turn && kept)) {
    return kept ? kept.edit : null;
  }
  // Every 15°, on a little coarser cells as it tries 24 ways; where that leaves more
  // over than the finer way of the grain, that one.
  const all = (yield* nested(
    document,
    ids,
    boxOf,
    gap,
    ALL_TURNS,
    Math.max(0.75, side / 800),
    { orders: 1, widths: 2 },
    area,
  )) as Nested;
  return (
    all.edit.left < kept.edit.left ||
    (all.edit.left === kept.edit.left && all.area < kept.area)
      ? all
      : kept
  ).edit;
}

/** A nesting, and the area in mm² of the box that its parts take. */
interface Nested {
  readonly edit: NestEdit;
  readonly area: number;
}

/**
 * The nesting of the parts in the ways they may lie, on cells of a size in mm: each
 * way as it is laid, and the best at the end.
 */
function* nested(
  document: Document,
  ids: readonly Id[],
  boxOf: BoxOf,
  gap: number,
  turns: readonly number[],
  cell: number,
  tries: { orders: number; widths: number },
  zone: Bed["zone"] | null,
): Generator<NestEdit, Nested | null> {
  const groups = new Map<Id, Id[]>();
  for (const id of ids) {
    const object = document.objects[id];
    if (object) {
      // The panels of a box are parts of their own; another group is one part.
      const key =
        object.group && !document.groups?.[object.group]?.box
          ? object.group
          : id;
      groups.set(key, [...(groups.get(key) ?? []), id]);
    }
  }
  // A single group nests its parts, as the panels of a box onto the material.
  const only = [...groups.values()];
  const split =
    only.length === 1 && (only[0] as Id[]).length > 1
      ? (only[0] as Id[]).map((id) => [id])
      : only;
  // How far the cells that keep the gap reach beyond those of the part.
  const by = Math.ceil(gap / cell + 1);
  const units = split.flatMap((members) => {
    const lines = members.flatMap((id) =>
      linesOf(document.objects[id] as DrawObject, boxOf),
    );
    if (lines.length === 0) {
      return [];
    }
    const ways = turns.map((degrees) =>
      wayOf(lines, degrees, cell, gap, by, zone !== null),
    );
    const area = (ways[0] as Way).part.cells.reduce((sum, on) => sum + on, 0);
    return [{ members, ways, area }];
  });
  if (units.length === 0) {
    return null;
  }
  const sheet = sheetOf(document.artboard, cell, by, zone);
  const { rows, startX, startY, reachX } = sheet;
  type Unit = (typeof units)[number];
  /** The parts laid in an order, each where it leaves the box of all of them smallest. */
  const lay = (order: readonly Unit[], width: number): Nested => {
    const taken = new Uint32Array(sheet.stride * rows);
    const operations: Operation[] = [];
    let left = 0;
    let turnedCount = 0;
    // The box that the parts laid take, in cells: as small as can be is what is left over.
    let usedRight = startX;
    let usedBottom = startY;
    const score = (way: Way, x: number, y: number) =>
      (Math.max(usedRight, x + by + way.part.width) - startX) *
      (Math.max(usedBottom, y + by + way.part.height) - startY);
    for (const unit of order) {
      let best: { way: Way; x: number; y: number; score: number } | null = null;
      for (const way of unit.ways) {
        const lastX = width - way.halo.width;
        const lastY = rows - way.halo.height;
        // Where it first fits, from the top and then from the left; of the ways the
        // one that leaves the box of all the parts smallest, then the highest.
        let found = false;
        for (let y = startY; y <= lastY && !found; y += 1) {
          if (best && score(way, startX, y) > best.score) {
            break;
          }
          for (let x = startX; x <= lastX; x += 1) {
            if (fitsAt(sheet, taken, way, x, y) && keptAt(sheet, way, x, y)) {
              const scored = score(way, x, y);
              if (
                !best ||
                scored < best.score ||
                (scored === best.score && y < best.y)
              ) {
                best = { way, x, y, score: scored };
              }
              found = true;
              break;
            }
          }
        }
      }
      if (!best) {
        left += 1;
        continue;
      }
      const { way, x, y } = best;
      usedRight = Math.max(usedRight, x + by + way.part.width);
      usedBottom = Math.max(usedBottom, y + by + way.part.height);
      take(sheet, taken, way, x, y);
      turnedCount += way.degrees === 0 ? 0 : 1;
      for (const id of unit.members) {
        const transform = laidTransform(
          sheet,
          way,
          x,
          y,
          (document.objects[id] as DrawObject).transform,
        );
        operations.push({ type: "update-object", id, patch: { transform } });
      }
    }
    return {
      edit: {
        label: `Nest ${units.length} part(s)`,
        operations,
        left,
        turned: turnedCount,
      },
      area: (usedRight - startX) * (usedBottom - startY) * cell * cell,
    };
  };
  // Several orders, as which part comes first decides where the others fit: the
  // largest, the tallest, the widest first, and one mixed; alike parts only once.
  const height = (unit: Unit) => (unit.ways[0] as Way).part.height;
  const across = (unit: Unit) => (unit.ways[0] as Way).part.width;
  let seed = 7;
  const random = () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
  const orders = [
    [...units].sort((one, two) => two.area - one.area),
    [...units].sort((one, two) => height(two) - height(one)),
    [...units].sort((one, two) => across(two) - across(one)),
    [...units]
      .map((unit) => ({ unit, key: unit.area * (0.7 + 0.6 * random()) }))
      .sort((one, two) => two.key - one.key)
      .map(({ unit }) => unit),
  ].slice(0, tries.orders);
  const named = (order: readonly Unit[]) =>
    order
      .map((unit) => `${unit.area}:${height(unit)}:${across(unit)}`)
      .join(",");
  const distinct = orders.filter(
    (order, at) =>
      orders.findIndex((other) => named(other) === named(order)) === at,
  );
  // And on strips of the sheet narrower than it, which pack the parts into a corner
  // where they would spread along its top.
  const widths = [1, 0.8, 0.65, 0.5]
    .slice(0, tries.widths)
    .map((share) => startX + Math.floor((reachX - startX) * share));
  let best: Nested | null = null;
  for (const order of distinct) {
    for (const width of widths) {
      const laid = lay(order, width);
      yield laid.edit;
      if (
        !best ||
        laid.edit.left < best.edit.left ||
        (laid.edit.left === best.edit.left && laid.area < best.area)
      ) {
        best = laid;
      }
    }
  }
  return best;
}

/**
 * Parts of the same shape in rows, as a hand lays them: Christmas balls with their
 * names, coasters, tags. Each way a part may lie gives lattices: rows at the least
 * pitch that keeps the gap, each next row shifted along by some part of the pitch and
 * as near as the shapes let it, so that a ball sinks into the dip between two above
 * it; and the same in columns. Each lattice tries where on the sheet it begins, and
 * of all, the one that lays the most parts, then the one that takes the least room,
 * gives the spots. A greedy nesting, part by part, seldom finds such rows: a part that
 * lies well for itself leaves the next no room for a row of its own.
 */
import {
  copyTaken,
  fitsAt,
  type Raster,
  type Sheet,
  type Taken,
  take,
  type Way,
} from "./shape-nest.ts";

/** A spot of a part: the way it lies, by its place in the ways given, and its corner in cells. */
export interface Spot {
  readonly way: number;
  readonly x: number;
  readonly y: number;
}

/** How many shifts along a pitch each way tries for the next row. */
const SHIFTS = 48;
/** How many starts along and across each lattice tries at first. */
const STARTS = 12;
/** How many of the best lattices are laid for real, on the cells of the parts. */
const LAID = 8;

/** The first and last cell of each row (or column) of a raster, -1 where it has none. */
function spans(
  raster: Raster,
  offset: number,
  size: number,
  across: boolean,
): { first: Int32Array; last: Int32Array } {
  const first = new Int32Array(size).fill(-1);
  const last = new Int32Array(size).fill(-1);
  for (let y = 0; y < raster.height; y += 1) {
    for (let x = 0; x < raster.width; x += 1) {
      if (!raster.cells[y * raster.width + x]) {
        continue;
      }
      // Rows of the raster by y, or its columns by x, in the frame of the halo.
      const [line, at] = across
        ? [x + offset, y + offset]
        : [y + offset, x + offset];
      if (first[line] === -1) {
        first[line] = at;
      }
      last[line] = Math.max(last[line] as number, at);
    }
  }
  return { first, last };
}

/**
 * How far a second part must lie beyond the first, shifted sideways by s lines, so
 * that its halo clears the first part: the most that the part reaches past the start
 * of the halo on any line they share, for each shift from -size to size.
 */
function reaches(
  part: { first: Int32Array; last: Int32Array },
  halo: { first: Int32Array; last: Int32Array },
  size: number,
): Int32Array {
  const table = new Int32Array(2 * size + 1).fill(-(2 ** 30));
  for (let shift = -size; shift <= size; shift += 1) {
    let most = -(2 ** 30);
    for (
      let line = Math.max(0, shift);
      line < Math.min(size, size + shift);
      line += 1
    ) {
      const end = part.last[line] as number;
      const start = halo.first[line - shift] as number;
      if (end >= 0 && start >= 0) {
        most = Math.max(most, end - start + 1);
      }
    }
    table[shift + size] = most;
  }
  return table;
}

/** A lattice of a way: spots at origin + i·a + j·b, in cells. */
interface Lattice {
  readonly way: number;
  readonly a: readonly [number, number];
  readonly b: readonly [number, number];
}

/**
 * The lattices of a way: rows along x at the least pitch, each next row shifted
 * along by a part of it and as near as the shapes let it; and the same in columns.
 */
function latticesOf(way: Way, at: number): Lattice[] {
  const { halo, part } = way;
  const by = (halo.width - part.width) / 2;
  const lattices: Lattice[] = [];
  for (const columns of [false, true]) {
    // Along the rows (or columns), and across them.
    const alongSize = columns ? halo.height : halo.width;
    const acrossSize = columns ? halo.width : halo.height;
    // Neighbours in a row meet on its lines, those across on the lines across.
    const inRow = reaches(
      spans(part, by, acrossSize, columns),
      spans(halo, 0, acrossSize, columns),
      acrossSize,
    );
    const between = reaches(
      spans(part, by, alongSize, !columns),
      spans(halo, 0, alongSize, !columns),
      alongSize,
    );
    const pitch = Math.max(1, inRow[acrossSize] as number);
    const tried = new Set<number>();
    for (let step = 0; step < SHIFTS; step += 1) {
      const shift = Math.floor((pitch * step) / SHIFTS);
      if (tried.has(shift)) {
        continue;
      }
      tried.add(shift);
      // The next rows, as near as each lets them: row j clears row 0 where its
      // parts, shifted by j·shift and any whole pitch, reach no part of it.
      let near = 1;
      for (let row = 1; row <= 3; row += 1) {
        let most = -(2 ** 30);
        const base = (row * shift) % pitch;
        for (
          let side = base - pitch * Math.ceil(alongSize / pitch);
          side <= alongSize;
          side += pitch
        ) {
          if (side >= -alongSize) {
            most = Math.max(most, between[side + alongSize] as number);
          }
        }
        near = Math.max(near, Math.ceil(most / row));
      }
      lattices.push(
        columns
          ? { way: at, a: [0, pitch], b: [near, shift] }
          : { way: at, a: [pitch, 0], b: [shift, near] },
      );
    }
  }
  return lattices;
}

/** The count of cells blocked in each rectangle from the corner, to ask any box at once. */
function sums(sheet: Sheet, bits: Uint32Array | null): Int32Array | null {
  if (!bits) {
    return null;
  }
  const { columns, rows, stride } = sheet;
  const table = new Int32Array((rows + 1) * (columns + 1));
  for (let row = 0; row < rows; row += 1) {
    let line = 0;
    for (let column = 0; column < columns; column += 1) {
      line +=
        ((bits[row * stride + (column >> 5)] as number) >>> (column & 31)) & 1;
      table[(row + 1) * (columns + 1) + column + 1] =
        (table[row * (columns + 1) + column + 1] as number) + line;
    }
  }
  return table;
}

/** Whether a box of cells holds none of those summed. */
function clear(
  table: Int32Array | null,
  columns: number,
  x: number,
  y: number,
  width: number,
  height: number,
): boolean {
  if (!table) {
    return true;
  }
  const at = (row: number, column: number) =>
    table[row * (columns + 1) + column] as number;
  return (
    at(y + height, x + width) -
      at(y, x + width) -
      at(y + height, x) +
      at(y, x) ===
    0
  );
}

/**
 * Walks the spots of a lattice from an origin, row by row from the top, each within
 * the sheet, until `visit` says to stop.
 */
function walk(
  sheet: Sheet,
  way: Way,
  lattice: Lattice,
  originX: number,
  originY: number,
  visit: (x: number, y: number) => boolean,
): void {
  const lastX = sheet.reachX - way.halo.width;
  const lastY = sheet.rows - way.halo.height;
  // Rows along x, a pitch apart, each next one shifted along; or columns along y.
  const columns = lattice.a[0] === 0;
  const pitch = columns ? lattice.a[1] : lattice.a[0];
  const [step, shift] = columns
    ? [lattice.b[0], lattice.b[1]]
    : [lattice.b[1], lattice.b[0]];
  const [start, last, far] = columns
    ? [sheet.startY, lastY, lastX]
    : [sheet.startX, lastX, lastY];
  const [origin, first] = columns ? [originY, originX] : [originX, originY];
  for (let row = 0; first + row * step <= far; row += 1) {
    const across = first + row * step;
    const begin =
      start + ((((origin + row * shift - start) % pitch) + pitch) % pitch);
    for (let along = begin; along <= last; along += pitch) {
      if (!(columns ? visit(across, along) : visit(along, across))) {
        return;
      }
    }
  }
}

/** How a lattice did from an origin: how many of the parts needed it lays, and the room they take. */
interface Laid {
  readonly lattice: Lattice;
  readonly x: number;
  readonly y: number;
  readonly count: number;
  readonly room: number;
}

/** Whether one result beats another: more parts, then less room. */
function better(one: Laid, two: Laid | null): boolean {
  return (
    !two ||
    one.count > two.count ||
    (one.count === two.count && one.room < two.room)
  );
}

/** The box that spots take, which grows by each spot of a halo of a size. */
class Room {
  left = Number.POSITIVE_INFINITY;
  top = Number.POSITIVE_INFINITY;
  right = Number.NEGATIVE_INFINITY;
  bottom = Number.NEGATIVE_INFINITY;
  add(x: number, y: number, width: number, height: number): void {
    this.left = Math.min(this.left, x);
    this.top = Math.min(this.top, y);
    this.right = Math.max(this.right, x + width);
    this.bottom = Math.max(this.bottom, y + height);
  }
  /** Its area in cells, 0 for none. */
  get area(): number {
    return this.right < this.left
      ? 0
      : (this.right - this.left) * (this.bottom - this.top);
  }
}

/**
 * The spots where parts of one shape lie in rows: of the lattices of each of its
 * ways, the one that lays the most of the parts needed onto the free cells of the
 * sheet, clear of those taken and within the zone of the material, then the one
 * that takes the least room. The cells taken stay as they are.
 */
export function latticeSpots(
  sheet: Sheet,
  taken: Taken,
  ways: readonly Way[],
  needed: number,
): Spot[] {
  const blocked = sums(sheet, sheet.blocked);
  const busy = taken.bits.some((word) => word !== 0)
    ? sums(sheet, taken.bits)
    : null;
  const { columns, by } = sheet;
  /** A first guess of how a lattice does from an origin, by the boxes of the parts. */
  const guess = (lattice: Lattice, x: number, y: number): Laid => {
    const way = ways[lattice.way] as Way;
    const { part, halo } = way;
    const room = new Room();
    let count = 0;
    walk(sheet, way, lattice, x, y, (spotX, spotY) => {
      if (
        clear(
          blocked,
          columns,
          spotX + by,
          spotY + by,
          part.width,
          part.height,
        ) &&
        clear(busy, columns, spotX, spotY, halo.width, halo.height)
      ) {
        room.add(spotX, spotY, halo.width, halo.height);
        count += 1;
      }
      return count < needed;
    });
    return { lattice, x, y, count, room: room.area };
  };
  // The best few, from a few origins of every lattice and then a little round each.
  const tops: Laid[] = [];
  const keep = (laid: Laid) => {
    if (
      laid.count === 0 ||
      (tops.length === LAID && !better(laid, tops[LAID - 1] as Laid))
    ) {
      return;
    }
    tops.push(laid);
    tops.sort((one, two) => (better(one, two) ? -1 : better(two, one) ? 1 : 0));
    tops.length = Math.min(tops.length, LAID);
  };
  ways.forEach((way, at) => {
    for (const lattice of latticesOf(way, at)) {
      // Rows of a pitch hold no more spots than fit along, and as many rows as fit across.
      const [along, across] = [
        Math.max(lattice.a[0], lattice.b[0]),
        Math.max(lattice.a[1], lattice.b[1]),
      ];
      const most =
        (Math.floor((sheet.reachX - way.halo.width - sheet.startX) / along) +
          1) *
        (Math.floor((sheet.rows - way.halo.height - sheet.startY) / across) +
          1);
      if (
        tops.length === LAID &&
        Math.min(most, needed) < (tops[LAID - 1] as Laid).count
      ) {
        continue;
      }
      for (let i = 0; i < STARTS; i += 1) {
        for (let j = 0; j < STARTS; j += 1) {
          keep(
            guess(
              lattice,
              sheet.startX + Math.floor((along * i) / STARTS),
              sheet.startY + Math.floor((across * j) / STARTS),
            ),
          );
        }
      }
    }
  });
  for (const top of [...tops]) {
    const nearX = Math.ceil(
      Math.max(top.lattice.a[0], top.lattice.b[0]) / STARTS,
    );
    const nearY = Math.ceil(
      Math.max(top.lattice.a[1], top.lattice.b[1]) / STARTS,
    );
    for (
      let x = Math.max(sheet.startX, top.x - nearX);
      x <= top.x + nearX;
      x += 1
    ) {
      for (
        let y = Math.max(sheet.startY, top.y - nearY);
        y <= top.y + nearY;
        y += 1
      ) {
        keep(guess(top.lattice, x, y));
      }
    }
  }
  // The best laid for real: each spot where the part's own cells lie in the zone and
  // its halo clears what lies there, the spots before among it.
  let best: { laid: Laid; spots: Spot[] } | null = null;
  for (const top of tops) {
    const own = copyTaken(taken);
    const spots: Spot[] = [];
    const way = ways[top.lattice.way] as Way;
    const room = new Room();
    walk(sheet, way, top.lattice, top.x, top.y, (x, y) => {
      if (fitsAt(sheet, own, way, x, y)) {
        take(sheet, own, way, x, y);
        spots.push({ way: top.lattice.way, x, y });
        room.add(x, y, way.halo.width, way.halo.height);
      }
      return spots.length < needed;
    });
    const laid = { ...top, count: spots.length, room: room.area };
    if (better(laid, best?.laid ?? null)) {
      best = { laid, spots };
    }
  }
  return best?.spots ?? [];
}

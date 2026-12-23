/**
 * The lines of an object as the machine follows them: an outline that a drawing program
 * left without its last step, or drew as single lines and arcs that meet end to end, as
 * a DXF often holds one, comes out of the sheet like any other, so it counts as closed.
 * And the open lines that meet at their ends, of whatever objects. Plain functions over
 * the outlines on the artboard.
 */
import type { Point } from "./bed.ts";
import type { Line } from "./fabrication.ts";
import type { Id } from "./model.ts";

/** How near two ends lie, in mm, that they count as one point. */
export const JOIN_TOLERANCE = 0.05;

/** An end of an open line: the line, by its place among them, and whether it is its first point. */
interface End {
  readonly line: number;
  readonly first: boolean;
  readonly at: Point;
}

/** The ends of open lines by the cell where they lie, each as wide as the tolerance. */
class Ends {
  readonly #cells = new Map<string, End[]>();
  readonly #tolerance: number;

  constructor(lines: readonly Line[], tolerance: number) {
    this.#tolerance = tolerance;
    lines.forEach(({ points }, line) => {
      for (const first of [true, false]) {
        const at = points.at(first ? 0 : -1) as Point;
        const [column, row] = this.#cell(at);
        const key = `${column} ${row}`;
        const cell = this.#cells.get(key);
        if (cell) {
          cell.push({ line, first, at });
        } else {
          this.#cells.set(key, [{ line, first, at }]);
        }
      }
    });
  }

  /** The ends that lie on a point. */
  at(point: Point): End[] {
    const [column, row] = this.#cell(point);
    const beside = [-1, 0, 1];
    return beside.flatMap((right) =>
      beside.flatMap((down) =>
        (this.#cells.get(`${column + right} ${row + down}`) ?? []).filter(
          (end) => near(end.at, point, this.#tolerance),
        ),
      ),
    );
  }

  #cell([x, y]: Point): [number, number] {
    return [Math.floor(x / this.#tolerance), Math.floor(y / this.#tolerance)];
  }
}

/** Whether two points lie as one. */
const near = (one: Point, two: Point, tolerance: number) =>
  Math.hypot(one[0] - two[0], one[1] - two[1]) <= tolerance;

/**
 * The outlines of an object with each ring of its open lines, end to end back to where
 * it began, as one closed outline in the place of its first line; the lines that make
 * no ring as they are, such as the slits of a hinge and an outline with a gap.
 */
export function ringed(lines: readonly Line[]): readonly Line[] {
  const open = lines.filter((line) => !line.closed && line.points.length > 1);
  if (open.length === 0) {
    return lines;
  }
  const ends = new Ends(open, JOIN_TOLERANCE);
  const taken = new Set<number>();
  // The ring in the place of its first line, and null for the other lines of it.
  const rings = new Map<Line, Line | null>();
  open.forEach((begun, number) => {
    const chain: Line[] = [];
    const points: Point[] = [];
    let next: End | undefined = taken.has(number)
      ? undefined
      : { line: number, first: true, at: begun.points[0] as Point };
    while (next) {
      taken.add(next.line);
      const line = open[next.line] as Line;
      chain.push(line);
      const on = next.first ? line.points : [...line.points].reverse();
      for (const point of on.slice(points.length > 0 ? 1 : 0)) {
        points.push(point);
      }
      const end = points.at(-1) as Point;
      if (points.length > 3 && near(end, points[0] as Point, JOIN_TOLERANCE)) {
        // Back where it began: the last point is the first again.
        points.pop();
        for (const each of chain) {
          rings.set(each, null);
        }
        rings.set(begun, { ...begun, points, closed: true });
        return;
      }
      next = ends.at(end).find((each) => !taken.has(each.line));
    }
  });
  return rings.size === 0
    ? lines
    : lines.flatMap((line) => {
        const ring = rings.get(line);
        return ring === undefined ? [line] : ring ? [ring] : [];
      });
}

/**
 * The objects whose open lines meet at their ends, within a tolerance in mm, each set of
 * them once, in the order of the lines; one whose lines meet no other's is a set alone.
 */
export function meetingSets(lines: readonly Line[], tolerance: number): Id[][] {
  const ends = new Ends(lines, tolerance);
  const own = Map.groupBy(lines, ({ id }) => id);
  const seen = new Set<Id>();
  return [...own.keys()].flatMap((first) => {
    if (seen.has(first)) {
      return [];
    }
    seen.add(first);
    const set = [first];
    // The set grows while it is gone through.
    for (const id of set) {
      for (const { points } of own.get(id) as Line[]) {
        for (const point of [points[0], points.at(-1)] as [Point, Point]) {
          for (const { line } of ends.at(point)) {
            const other = (lines[line] as Line).id;
            if (!seen.has(other)) {
              seen.add(other);
              set.push(other);
            }
          }
        }
      }
    }
    return [set];
  });
}

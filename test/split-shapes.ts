/**
 * Drawings of parts larger than a machine, and what the pieces of one give once they lie
 * together again, for the tests of the split.
 */
import type { Machine } from "../src/shared/document/machines.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Process,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { Draft, Point } from "../src/shared/document/path-data.ts";
import { boundsOf, toSegment } from "../src/shared/document/region.ts";
import { pointsOf } from "../src/shared/document/seam-cut.ts";
import type { SplitAsk, SplitPlan } from "../src/shared/document/split-part.ts";

/** A laser of the user's own whose bed is smaller than that of the X1. */
export const SMALL_LASER: Machine = {
  id: "own-1",
  name: "Laser 430",
  width: 430,
  height: 390,
  finest: 0.1,
  linesPerMm: 10,
  processes: ["cut", "score", "engrave-vector", "engrave-raster"],
};

const LINE = { fill: null, stroke: "#e03131", strokeWidth: 0.1 };

export const FILLED = { fill: "#4a2c13", stroke: null, strokeWidth: 0 };

type Drawn = { readonly id: string } & Partial<Record<string, unknown>>;

/** A path of the id, or any other kind by what is given with it. */
const objectOf = (drawn: Drawn): DrawObject =>
  ({
    name: drawn.id,
    kind: "path",
    transform: [1, 0, 0, 1, 0, 0],
    style: LINE,
    process: null,
    ...drawn,
  }) as unknown as DrawObject;

/** A drawing for the small laser, a layer for each process, named after it, with its objects from the bottom up. */
export function drawing(
  layers: Partial<Record<Process, readonly Drawn[]>>,
  artboard: Document["artboard"] = {
    width: SMALL_LASER.width,
    height: SMALL_LASER.height,
    machine: SMALL_LASER.id,
  },
): Document {
  const operations = Object.entries(layers).flatMap(
    ([process, objects], at): Operation[] => [
      {
        type: "add-layer",
        index: at + 1,
        layer: {
          id: process,
          name: process,
          visible: true,
          locked: false,
          process: process as Process,
          objects: [],
        },
      },
      ...objects.map(
        (drawn, index): Operation => ({
          type: "add-object",
          layer: process,
          index,
          object: objectOf(drawn),
        }),
      ),
    ],
  );
  return applyAll(createDocument(artboard), [
    { type: "set-artboard", artboard },
    ...operations,
  ]).document;
}

/** A circle as path data, of arcs. */
export const circle = (x: number, y: number, r: number) =>
  `M ${x - r} ${y} A ${r} ${r} 0 1 0 ${x + r} ${y} A ${r} ${r} 0 1 0 ${x - r} ${y} Z`;

/** What a test asks of a split: 3 mm of material without a kerf, knobs, for the small laser. */
export const ask = (
  more: Partial<Omit<SplitAsk, "kerf">> & { readonly kerf?: number } = {},
): SplitAsk => ({
  joint: "puzzle",
  thickness: 3,
  own: [SMALL_LASER],
  ...more,
  kerf: () => more.kerf ?? 0,
});

/** The distance of a point to the nearest of some closed lines. */
function distanceTo(lines: readonly (readonly Point[])[], point: Point) {
  let least = Number.POSITIVE_INFINITY;
  for (const line of lines) {
    line.forEach((from, at) => {
      const to = line[(at + 1) % line.length] as Point;
      least = Math.min(least, toSegment(point, from, to));
    });
  }
  return least;
}

/** The most points of the lines of a part that are measured. */
const MEASURED = 500;

/** Points along closed lines, at each corner and in the middle of each edge, or some of them. */
const along = (lines: readonly (readonly Point[])[]) => {
  const points = lines.flatMap((line) =>
    line.flatMap((from, at): Point[] => {
      const to = line[(at + 1) % line.length] as Point;
      return [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]];
    }),
  );
  const every = Math.ceil(points.length / MEASURED);
  return points.filter((_, at) => at % every === 0);
};

const lined = (drafts: readonly Draft[]) => drafts.map(pointsOf);

/**
 * How far the outline and the holes of a part lie from the edges of its pieces laid
 * together at most, and how far the edges of the pieces lie from the outline or from the
 * edge of another piece, in mm: 0 and 0 where the pieces are the part, no more and no less.
 */
export function apart(plan: SplitPlan): {
  readonly outline: number;
  readonly edges: number;
} {
  const whole = lined(plan.loops);
  const pieces = plan.pieces.map(({ loops }) => lined(loops));
  const most = (values: readonly number[]) =>
    values.reduce((one, other) => Math.max(one, other), 0);
  return {
    outline: most(
      along(whole).map((point) => distanceTo(pieces.flat(), point)),
    ),
    edges: most(
      pieces.flatMap((own, at) => {
        const others = pieces.filter((_, each) => each !== at).flat();
        return along(own).map((point) =>
          distanceTo([...whole, ...others], point),
        );
      }),
    ),
  };
}

/** The box of a piece as wide and as high as it is. */
export const sizeOf = (loops: readonly Draft[]) => {
  const box = boundsOf(lined(loops));
  return [box?.width ?? 0, box?.height ?? 0] as const;
};

/**
 * The blanks found exactly on a scan (blank.ts) as the bed keeps what a scan shows: each
 * blank a piece of material, its outline and holes as points no more than BED_TOLERANCE
 * from its shape, the zone where objects belong the blanks less the margin, all on the
 * artboard in mm, as onBoard gives them for the window, the chat and the document.
 */
import { type Point, readingOrder } from "../document/bed.ts";
import { simplified } from "../document/trace.ts";
import type { Blank, BlanksFound } from "./blank.ts";
import { boundedPieces, boundedZone, type OnBed, summary } from "./found.ts";
import {
  MATERIAL_MARGIN,
  MATERIAL_SCALE,
  type Mask,
  type Piece,
  zoneOf,
} from "./material.ts";

/**
 * What the window and the agent hear of how exactly a blank was found: how far its rim
 * lies from its shape in mm, the root of the mean square and the largest, whether it
 * was sure of it, whether it was found by its rim as clear material is, and of how
 * many lines, arcs and smooth curves its outline is made.
 */
export interface BlankFacts {
  readonly rms: number;
  readonly max: number;
  readonly sure: boolean;
  readonly clear: boolean;
  readonly lines: number;
  readonly arcs: number;
  readonly curves: number;
}

/** The facts of a blank found, its distances to a hundredth of a mm, at least 0.01. */
export function factsOf(blank: Blank): BlankFacts {
  const parts = blank.parts.flat();
  const count = (kind: string) =>
    parts.filter((part) => part.kind === kind).length;
  return {
    rms: Math.max(0.01, round(blank.rms)),
    max: Math.max(0.01, round(blank.max)),
    sure: blank.sure,
    clear: blank.clear,
    lines: count("line"),
    arcs: count("arc"),
    curves: count("curve"),
  };
}

/** What blanks found on a scan show on the bed, and the blanks in the same order as its pieces. */
export interface BlanksOnBed extends OnBed {
  readonly blanks: readonly Blank[];
}

/** How far the points of an outline that the bed keeps lie from its shape at most, in mm. */
export const BED_TOLERANCE = 0.01;

const round = (value: number, places = 2) =>
  Math.round(value * 10 ** places) / 10 ** places;

/** The cells at MATERIAL_SCALE of a size in mm inside some loops in mm, even and odd. */
export function maskOf(
  loops: readonly (readonly Point[])[],
  size: { readonly width: number; readonly height: number },
): Mask {
  const width = Math.max(1, Math.round(size.width * MATERIAL_SCALE));
  const height = Math.max(1, Math.round(size.height * MATERIAL_SCALE));
  const cells = new Uint8Array(width * height);
  for (let row = 0; row < height; row += 1) {
    const y = (row + 0.5) / MATERIAL_SCALE;
    const crossings: number[] = [];
    for (const loop of loops) {
      loop.forEach(([x0, y0], at) => {
        const [x1, y1] = loop[(at + 1) % loop.length] as Point;
        if (y0 <= y !== y1 <= y) {
          crossings.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
        }
      });
    }
    crossings.sort((one, two) => one - two);
    for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
      const from = Math.max(
        0,
        Math.ceil((crossings[pair] as number) * MATERIAL_SCALE - 0.5),
      );
      const to = Math.min(
        width - 1,
        Math.floor((crossings[pair + 1] as number) * MATERIAL_SCALE - 0.5),
      );
      cells.fill(1, row * width + from, row * width + to + 1);
    }
  }
  return { cells, width, height };
}

/** A loop as few points as keep it within BED_TOLERANCE of its shape. */
function fewer(loop: readonly Point[]): Point[] {
  return simplified([...loop, loop[0] as Point], BED_TOLERANCE).slice(0, -1);
}

/**
 * What the blanks found on a scan of a size in mm show on the artboard, the scan's
 * corner at a point of it: the zone, the blanks as pieces and their outlines in the
 * order that a reader goes, and no holders, as onBoard gives them; the blanks in the
 * same order.
 */
export function blanksOnBed(
  found: BlanksFound,
  size: { readonly width: number; readonly height: number },
  corner: Point,
): BlanksOnBed {
  const pieces: Piece[] = found.blanks.map((blank) => ({
    loops: blank.loops.map(fewer),
    area: blank.area,
    box: blank.box,
    grey: blank.grey,
  }));
  const mask = maskOf(
    pieces.flatMap((piece) => piece.loops),
    size,
  );
  const moved = (loop: readonly Point[]) =>
    loop.map(([x, y]): Point => [round(x + corner[0]), round(y + corner[1])]);
  const zone = boundedZone(zoneOf(mask, MATERIAL_MARGIN)).map(moved);
  const kept = readingOrder(boundedPieces(pieces), ({ box }) => box);
  // A piece that the bed keeps keeps its box, which tells its blank.
  const blankOf = new Map(
    pieces.map((piece, at) => [piece.box, found.blanks[at] as Blank]),
  );
  return {
    zone,
    pieces: summary(kept, corner),
    holders: [],
    outlines: {
      pieces: kept.map((piece) => piece.loops.map(moved)),
      holders: [],
    },
    found: { mask, pieces, holders: [] },
    blanks: kept.map((piece) => blankOf.get(piece.box) as Blank),
  };
}

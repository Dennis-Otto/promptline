/**
 * A jigsaw puzzle to cut: pieces across and down over an area, each inner edge with a
 * knob that bulges into the one piece or the other, as a seed decides, and the edge of
 * the whole around them; with a frame, a border of material that holds the puzzle. It
 * is a parametric shape (decision 0040), drawn again from its numbers after each change,
 * so that the inspector and the chat change it afterwards. It fills its area from the
 * origin of its path, the frame inside the area. Over a picture, the pieces cover the
 * picture and the frame lies around it; the picture stays on its own layer to engrave,
 * the lines go onto a layer that cuts. Plain functions, so that the window and the chat
 * make the same.
 */

import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  type Matrix,
  newId,
} from "./model.ts";
import type { Operation } from "./operations.ts";

/** The numbers of a puzzle, all lengths in mm. */
export interface PuzzleNumbers {
  /** The area that the puzzle fills from the origin, its frame inside it. */
  readonly width: number;
  readonly height: number;
  /** The pieces across and down. */
  readonly columns: number;
  readonly rows: number;
  /** How far a knob reaches into the next piece, in % of the shorter side of a piece. */
  readonly knob: number;
  /** The number that the knobs of the puzzle are drawn by: another one, other knobs. */
  readonly seed: number;
  /** How wide the frame around the pieces is; 0 for none. */
  readonly frame: number;
}

/** The fewest and the most pieces across and down, the size of the knobs and the seed. */
export const PUZZLE_LIMITS = {
  pieces: [1, 50],
  knob: [10, 30],
  seed: [1, 99_999],
} as const;

/** The smallest side of a piece that a laser cuts out with knobs and all, in mm. */
export const MIN_PIECE = 5;

/** A puzzle as the menu makes it: 4 × 3 pieces of 25 mm, knobs of a quarter of a piece. */
export const PUZZLE_DEFAULTS: Omit<PuzzleNumbers, "width" | "height"> = {
  columns: 4,
  rows: 3,
  knob: 25,
  seed: 1,
  frame: 0,
};

/** Why the numbers make no puzzle, or null where they make one. */
export function puzzleProblem(raw: Record<string, unknown>): string | null {
  const positive = (value: unknown) =>
    typeof value === "number" && value > 0 && Number.isFinite(value);
  if (!(positive(raw.width) && positive(raw.height))) {
    return "its lengths are more than 0 mm";
  }
  const within = (value: unknown, [low, high]: readonly [number, number]) =>
    typeof value === "number" && value >= low && value <= high;
  const [low, high] = PUZZLE_LIMITS.pieces;
  if (
    !(
      Number.isInteger(raw.columns) &&
      Number.isInteger(raw.rows) &&
      within(raw.columns, PUZZLE_LIMITS.pieces) &&
      within(raw.rows, PUZZLE_LIMITS.pieces) &&
      (raw.columns as number) * (raw.rows as number) >= 2
    )
  ) {
    return `it has ${low} to ${high} pieces across and down, 2 at least`;
  }
  if (!within(raw.knob, PUZZLE_LIMITS.knob)) {
    return `its knobs are ${PUZZLE_LIMITS.knob[0]} to ${PUZZLE_LIMITS.knob[1]} % of a piece`;
  }
  if (!(Number.isInteger(raw.seed) && within(raw.seed, PUZZLE_LIMITS.seed))) {
    return `its seed is a whole number from ${PUZZLE_LIMITS.seed[0]} to ${PUZZLE_LIMITS.seed[1]}`;
  }
  if (!(typeof raw.frame === "number" && raw.frame >= 0)) {
    return "its frame is 0 mm or more";
  }
  const numbers = raw as unknown as PuzzleNumbers;
  const piece = Math.min(
    (numbers.width - 2 * numbers.frame) / numbers.columns,
    (numbers.height - 2 * numbers.frame) / numbers.rows,
  );
  if (!(piece >= MIN_PIECE)) {
    return `its pieces are ${MIN_PIECE} mm or more inside the frame`;
  }
  return null;
}

const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;

/** A small generator of numbers from 0 to 1, the same for the same seed, a whole number from 1. */
function randomOf(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16_807) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}

/** How a knob of an edge lies: to which side, where along it, and how far it reaches. */
interface Knob {
  /** 1 to the left of the edge as it runs, -1 to the right. */
  readonly side: 1 | -1;
  /** Where its middle lies along the edge, from 0 to 1. */
  readonly along: number;
  /** How far it reaches, as a share of the knob size. */
  readonly reach: number;
}

/**
 * The curves of an edge from a to b with its knob, as path data without its start: a
 * straight line to the neck, the knob of two curves out and two back, and a straight
 * line on. The knob is `size` mm tall, its neck narrower than its head, so that the
 * pieces hold together.
 */
function edgeWithKnob(
  [ax, ay]: readonly [number, number],
  [bx, by]: readonly [number, number],
  knob: Knob,
  size: number,
): string {
  const length = Math.hypot(bx - ax, by - ay);
  const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
  // The normal to the left of the edge as it runs, turned to the side of the knob.
  const [nx, ny] = [uy * knob.side, -ux * knob.side];
  const middle = knob.along * length;
  const tall = size * knob.reach;
  const neck = tall * 0.4;
  const head = tall * 0.6;
  // A point of the edge's own frame: u along it from a, v out to the knob's side.
  const at = (u: number, v: number) =>
    `${tidy(ax + ux * u + nx * v)} ${tidy(ay + uy * u + ny * v)}`;
  return [
    `L${at(middle - neck, 0)}`,
    `C${at(middle - neck * 0.6, tall * 0.3)} ${at(middle - head, tall * 0.3)} ${at(middle - head, tall * 0.65)}`,
    `C${at(middle - head, tall * 0.95)} ${at(middle - head * 0.5, tall)} ${at(middle, tall)}`,
    `C${at(middle + head * 0.5, tall)} ${at(middle + head, tall * 0.95)} ${at(middle + head, tall * 0.65)}`,
    `C${at(middle + head, tall * 0.3)} ${at(middle + neck * 0.6, tall * 0.3)} ${at(middle + neck, 0)}`,
    `L${at(length, 0)}`,
  ].join(" ");
}

/**
 * The lines of a puzzle as path data: each line between two columns of pieces from the
 * top down and each line between two rows from the left across, one path each with a
 * knob on every edge, then the edge of the pieces around them and, with a frame, the
 * outer edge of the frame.
 */
export function puzzlePath(numbers: PuzzleNumbers): string {
  const { width, height, columns, rows, frame } = numbers;
  const [left, top] = [frame, frame];
  const pieceWidth = (width - 2 * frame) / columns;
  const pieceHeight = (height - 2 * frame) / rows;
  // A knob reaches by the shorter side of a piece, so that knobs of two edges of a
  // piece never meet.
  const size = (Math.min(pieceWidth, pieceHeight) * numbers.knob) / 100;
  const random = randomOf(numbers.seed);
  const knob = (): Knob => ({
    side: random() < 0.5 ? 1 : -1,
    along: 0.5 + (random() - 0.5) * 0.08,
    reach: 0.92 + random() * 0.16,
  });
  const lines: string[] = [];
  for (let column = 1; column < columns; column += 1) {
    const x = left + column * pieceWidth;
    const parts = [`M${tidy(x)} ${tidy(top)}`];
    for (let row = 0; row < rows; row += 1) {
      parts.push(
        edgeWithKnob(
          [x, top + row * pieceHeight],
          [x, top + (row + 1) * pieceHeight],
          knob(),
          size,
        ),
      );
    }
    lines.push(parts.join(" "));
  }
  for (let row = 1; row < rows; row += 1) {
    const y = top + row * pieceHeight;
    const parts = [`M${tidy(left)} ${tidy(y)}`];
    for (let column = 0; column < columns; column += 1) {
      parts.push(
        edgeWithKnob(
          [left + column * pieceWidth, y],
          [left + (column + 1) * pieceWidth, y],
          knob(),
          size,
        ),
      );
    }
    lines.push(parts.join(" "));
  }
  const rectangle = (x: number, y: number, w: number, h: number) =>
    `M${tidy(x)} ${tidy(y)} L${tidy(x + w)} ${tidy(y)} L${tidy(x + w)} ${tidy(y + h)} L${tidy(x)} ${tidy(y + h)} Z`;
  lines.push(rectangle(left, top, width - 2 * frame, height - 2 * frame));
  if (frame > 0) {
    lines.push(rectangle(0, 0, width, height));
  }
  return lines.join(" ");
}

/** Where a puzzle goes: over an area of the artboard, or over a picture. */
export type PuzzlePlace =
  | {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    }
  | { readonly picture: Id };

/**
 * The step that adds a puzzle over an area or a picture, its lines on the top layer
 * that cuts and isn't locked, or on a new one of that name, cut in the red of cutting:
 * over a picture, its pieces cover the picture, turned with it, and the frame lies
 * around it. Returns the step and the id of the puzzle; a DocumentError where the
 * numbers make none, or the picture is none.
 */
export function puzzleEdit(
  document: Document,
  place: PuzzlePlace,
  numbers: Omit<PuzzleNumbers, "width" | "height">,
  layerName: string,
): { label: string; operations: Operation[]; id: Id } {
  let transform: Matrix;
  let size: { width: number; height: number };
  const { frame } = numbers;
  if ("picture" in place) {
    const picture = document.objects[place.picture];
    if (picture?.kind !== "image") {
      throw new DocumentError(`${place.picture} is no picture.`);
    }
    const [a, b, c, d, e, f] = picture.transform;
    // The frame lies around the picture, its pieces over the picture itself.
    transform = [a, b, c, d, e - (a + c) * frame, f - (b + d) * frame];
    size = {
      width: picture.width + 2 * frame,
      height: picture.height + 2 * frame,
    };
  } else {
    transform = [1, 0, 0, 1, place.x, place.y];
    size = { width: place.width, height: place.height };
  }
  const generator = {
    type: "puzzle" as const,
    ...size,
    ...numbers,
  };
  const problem = puzzleProblem(generator);
  if (problem) {
    throw new DocumentError(`The puzzle is wrong: ${problem}.`);
  }
  const operations: Operation[] = [];
  const cutting = [...document.layers]
    .reverse()
    .find((layer) => layer.process === "cut" && !layer.locked);
  let layer: Layer;
  if (cutting) {
    layer = cutting;
  } else {
    layer = {
      id: newId(document, "layer"),
      name: layerName,
      visible: true,
      locked: false,
      process: "cut",
      objects: [],
    };
    operations.push({
      type: "add-layer",
      layer,
      index: document.layers.length,
    });
  }
  const id = newId(document, "puzzle");
  const object: DrawObject = {
    id,
    kind: "path",
    name: id,
    transform,
    style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
    process: null,
    d: puzzlePath(generator),
    generator,
  };
  operations.push({
    type: "add-object",
    layer: layer.id,
    index: layer.objects.length,
    object,
  });
  return { label: "Add a jigsaw puzzle", operations, id };
}

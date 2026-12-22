/**
 * Pieces of material that the camera of the X1 found on its bed, each one a part to
 * personalise, such as wooden tags or slices of a branch laid out at random: a series
 * of a design whose texts say {Name} lays each name on a piece of its own, in the
 * order that a reader goes, rows from the top and each from the left. Each copy sits
 * in the middle of its piece, turned with it, made smaller where the piece is smaller
 * than the design; never larger. Plain functions, so that the window and the chat lay
 * them the same.
 */
import { inZone, readingOrder, zoneArea } from "./bed.ts";
import { boxOf } from "./check.ts";
import { type Copying, relatedCopy } from "./copied-relations.ts";
import { followOperations } from "./follow.ts";
import {
  canvasZone,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Matrix,
  type Text as TextObject,
} from "./model.ts";
import { laidFormulas } from "./nest.ts";
import { applyAll, type Operation } from "./operations.ts";
import { plateOf } from "./plates.ts";
import {
  type Bounds,
  boundsOf,
  centroidOf,
  gridOf,
  leastBox,
  liesInside,
  moved,
  type Outlines,
  outlinesOf,
  type Point,
  piecesOf,
  type TurnedBox,
} from "./region.ts";
import { rowName, type SeriesMade, seriesCopies } from "./series.ts";

/** The space between a design and the edge of its piece, in mm. */
export const PIECE_MARGIN = 2;

/** The least area of a piece, in mm², below which a loop of the zone is a speck. */
export const MIN_PIECE_AREA = 100;

/** The share of the longer side of a round piece's rectangle that its shorter side is at least. */
const ROUND_SIDES = 0.9;

/** The share of its rectangle that a round piece fills at most; a disc fills π/4 of it. */
const ROUND_FILL = 0.85;

/** How often a design that doesn't lie inside its piece is made smaller, a tenth each time. */
const SHRINKS = 20;

/**
 * How much nearer than its margin, in mm, a design still lies inside its piece: as large
 * as it fits, it lies at the margin exactly, which rounding would tell apart from piece
 * to piece, so that one of two equal pieces took the design a tenth smaller.
 */
const HAIR = 1e-6;

/** A piece of material on the bed: its outline and holes, and the rectangle of the least area round it. */
export interface BedPiece {
  readonly loops: readonly (readonly Point[])[];
  readonly box: TurnedBox;
  readonly bounds: Bounds;
}

/**
 * The pieces of the zone of the bed in the order that a reader goes: rows from the
 * top, each from the left, a piece in the row of the first one whose height its middle
 * lies within. Specks smaller than a square centimetre are left out.
 */
export function bedPieces(
  zone: readonly (readonly Point[])[] | undefined,
): BedPiece[] {
  const pieces = piecesOf(zone ?? [])
    .map((piece) => {
      const loops = [piece.outline, ...piece.holes];
      return {
        loops,
        box: leastBox(piece.outline),
        bounds: boundsOf([piece.outline]) as Bounds,
        area: zoneArea(loops),
      };
    })
    .filter((piece) => piece.area >= MIN_PIECE_AREA);
  return readingOrder(pieces, ({ bounds }) => bounds).map(
    ({ loops, box, bounds }) => ({ loops, box, bounds }),
  );
}

/** The matrix that does what the inner one does, and then what the outer one does. */
export function times(
  [a, b, c, d, e, f]: Matrix,
  [g, h, i, j, k, l]: Matrix,
): Matrix {
  return [
    a * g + c * h,
    b * g + d * h,
    a * i + c * j,
    b * i + d * j,
    a * k + c * l + e,
    b * k + d * l + f,
  ];
}

/** Outlines moved by a matrix. */
function movedOutlines(outlines: Outlines, matrix: Matrix): Outlines {
  const move = (line: readonly Point[]) =>
    line.map((point) => moved(matrix, point));
  return { loops: outlines.loops.map(move), lines: outlines.lines.map(move) };
}

/** The matrix that turns by an angle in degrees and scales about a point, then moves it to another. */
function placing(
  from: Point,
  to: Point,
  degrees: number,
  scale: number,
): Matrix {
  const angle = (degrees * Math.PI) / 180;
  const [a, b] = [scale * Math.cos(angle), scale * Math.sin(angle)];
  return [
    a,
    b,
    -b,
    a,
    to[0] - (a * from[0] - b * from[1]),
    to[1] - (b * from[0] + a * from[1]),
  ];
}

/**
 * Where a design lies on a piece: in the middle of its area, where that lies on it,
 * else of its rectangle; turned as the rectangle is, upright on a round piece, or a
 * quarter more where its long side then runs along that of the piece and so it fits
 * larger; as large as it is, or
 * smaller until it lies wholly inside at the margin. The matrix, and the scale.
 */
export function laidOn(
  piece: BedPiece,
  design: Outlines,
  box: Bounds,
  margin: number,
): { readonly matrix: Matrix; readonly scale: number } {
  const from: Point = [box.x + box.width / 2, box.y + box.height / 2];
  const middle = centroidOf(piece.loops);
  const to = inZone(piece.loops, middle) ? middle : piece.box.centre;
  const fit = (width: number, height: number) =>
    Math.min(
      1,
      (width - 2 * margin) / Math.max(box.width, 1e-9),
      (height - 2 * margin) / Math.max(box.height, 1e-9),
    );
  const { width, height } = piece.box;
  const angle = isRound(piece) ? 0 : piece.box.angle;
  const ways = [
    { degrees: angle, scale: fit(width, height) },
    { degrees: angle > 0 ? angle - 90 : angle + 90, scale: fit(height, width) },
  ];
  const way =
    (ways[1] as (typeof ways)[number]).scale >
    (ways[0] as (typeof ways)[number]).scale + 1e-9
      ? (ways[1] as (typeof ways)[number])
      : (ways[0] as (typeof ways)[number]);
  const grid = gridOf({ loops: piece.loops, lines: [] });
  let scale = Math.max(way.scale, 1e-3);
  let matrix = placing(from, to, way.degrees, scale);
  for (
    let shrink = 0;
    shrink < SHRINKS &&
    !liesInside(
      piece.loops,
      movedOutlines(design, matrix),
      margin - HAIR,
      grid,
    );
    shrink += 1
  ) {
    scale *= 0.9;
    matrix = placing(from, to, way.degrees, scale);
  }
  return { matrix, scale };
}

/** A series laid onto the pieces of the bed: the step, and what found no piece or no name. */
export interface PiecesSeries {
  readonly label: string;
  readonly operations: Operation[];
  /** How many names were laid onto a piece. */
  readonly placed: number;
  /** The lines that found no piece, as their names. */
  readonly unplaced: readonly string[];
  /** How many pieces found no name. */
  readonly empty: number;
  /** How many copies were made smaller to fit their piece. */
  readonly smaller: number;
}

/**
 * The pieces found on the bed, in the order that a reader goes; a DocumentError where
 * the camera found none.
 */
export function piecesOnBed(document: Document): BedPiece[] {
  const pieces = bedPieces(canvasZone(document));
  if (pieces.length === 0) {
    throw new DocumentError(
      "No pieces were found on the bed: a photo of the X1 that finds the material shows them.",
    );
  }
  return pieces;
}

/**
 * The step that personalises the pieces found on the bed: the design takes the first
 * line and the first piece, a copy each other line and the next piece, its texts
 * filled and their outlines drawn anew, as the series does; each laid onto its piece.
 * Lines beyond the pieces are left, and pieces beyond the lines stay empty.
 */
export function piecesSeriesEdit(
  document: Document,
  ids: readonly Id[],
  rows: readonly Readonly<Record<string, string>>[],
  outline: (text: TextObject, words: string) => string | null,
  margin = PIECE_MARGIN,
): PiecesSeries {
  const used = rows.slice(0, piecesOnBed(document).length);
  return laidOnPieces(
    document,
    seriesCopies(document, ids, used, outline),
    rows,
    margin,
  );
}

/**
 * The copies of a series laid onto the pieces of the bed, the copy of each line onto
 * the piece of its turn, as piecesSeriesEdit lays them: the step with the operations
 * that made them, and the lines that found no piece by their names, as `name` gives them.
 */
export function laidOnPieces(
  document: Document,
  made: SeriesMade,
  rows: readonly Readonly<Record<string, string>>[],
  margin = PIECE_MARGIN,
  name: (row: Readonly<Record<string, string>>, at: number) => string = rowName,
): PiecesSeries {
  const pieces = piecesOnBed(document);
  const operations = [...made.operations];
  // A text that keeps to the centre of its tag where the history puts it, with the
  // width of its new words, so that the copy lies on its piece as it will be.
  const settled = applyAll(
    made.working,
    followOperations(made.working),
  ).document;
  let smaller = 0;
  made.copies.forEach((copy, at) => {
    const objects = copy.map((id) => settled.objects[id] as DrawObject);
    const { box, design } = designOf(objects);
    if (!box) {
      throw new DocumentError(
        "The design draws nothing to lay onto the pieces.",
      );
    }
    const laid = laidOn(pieces[at] as BedPiece, design, box, margin);
    if (laid.scale < 1 - 1e-9) {
      smaller += 1;
    }
    operations.push(...onPiece(objects, laid.matrix));
  });
  const placed = made.copies.length;
  return {
    label:
      placed === 1 ? "Personalise 1 piece" : `Personalise ${placed} pieces`,
    operations,
    placed,
    unplaced: rows
      .slice(pieces.length)
      .map((row, at) => name(row, pieces.length + at)),
    empty: Math.max(0, pieces.length - rows.length),
    smaller,
  };
}

/**
 * Whether a piece is round, such as a slice of a branch, which has no angle of its own:
 * as wide as it is high, and filling far less of its rectangle than a square would, a
 * design on it stays upright.
 */
function isRound(piece: BedPiece): boolean {
  const { width, height } = piece.box;
  return (
    Math.min(width, height) > ROUND_SIDES * Math.max(width, height) &&
    zoneArea(piece.loops) < ROUND_FILL * width * height
  );
}

/** The box round the objects of a design, of their own boxes, and their outlines. */
export function designOf(objects: readonly DrawObject[]): {
  readonly box: Bounds | null;
  readonly design: Outlines;
} {
  const box = boundsOf(
    objects.flatMap((object) => {
      const own = boxOf(object);
      return own
        ? [
            [
              [own.x, own.y],
              [own.x + own.width, own.y],
              [own.x + own.width, own.y + own.height],
            ] as Point[],
          ]
        : [];
    }),
  );
  const outlines = objects.map((object) => outlinesOf(object));
  return {
    box,
    design: {
      loops: outlines.flatMap((own) => own.loops),
      lines: outlines.flatMap((own) => own.lines),
    },
  };
}

/** What of an object says where the history puts it, beside its transform. */
const RELATIONS = ["follows", "centres", "along", "constraints", "d"] as const;

/**
 * The operations that put the objects of a design where a matrix lays them, with their
 * relations to each other as they lie there. A relation to an object that stays where it
 * is lets go, as the history would bring the object back to it at the end of the step.
 */
export function laidOperations(
  objects: readonly DrawObject[],
  matrix: Matrix,
): Operation[] {
  const design = Object.fromEntries(
    objects.map((object) => [object.id, object]),
  );
  const laying: Copying = {
    copyOf: (id) => (Object.hasOwn(design, id) ? id : undefined),
    matrix,
    stays: false,
  };
  return objects.map((object) => {
    const laid = relatedCopy(design, object, laying);
    const [before, after] = [object, laid] as unknown as [
      Record<string, unknown>,
      Record<string, unknown>,
    ];
    return {
      type: "update-object",
      id: object.id,
      patch: {
        transform: laid.transform,
        ...Object.fromEntries(
          RELATIONS.filter((key) => before[key] !== after[key]).map((key) => [
            key,
            after[key],
          ]),
        ),
      },
    };
  });
}

/** The operations that lay a design onto a piece, where no formula of a place puts it back. */
function onPiece(objects: readonly DrawObject[], matrix: Matrix): Operation[] {
  return [
    ...laidOperations(objects, matrix),
    ...objects.flatMap((object): Operation[] => {
      const patch = laidFormulas(object);
      return patch.formulas
        ? [{ type: "update-object", id: object.id, patch }]
        : [];
    }),
  ];
}

/** A design laid onto the material of the bed: the step, and whether it lies wholly on it. */
export interface OnMaterial {
  readonly label: string;
  readonly operations: Operation[];
  /** Whether the design lies wholly on the piece, at the margin from its edges. */
  readonly fits: boolean;
  /** The piece that it lies on. */
  readonly piece: BedPiece;
}

/** A piece of material by its outline and holes, as a photo of the bed found it. */
export function pieceOf(loops: readonly (readonly Point[])[]): BedPiece {
  const outline = loops[0] as readonly Point[];
  return {
    loops,
    box: leastBox(outline),
    bounds: boundsOf([outline]) as Bounds,
  };
}

/**
 * The step that lays a design onto the material found on the bed, as it is to be
 * lasered: in the middle of the piece given, else of the largest piece, at its own
 * size, never larger or smaller; turned as the piece lies, or a quarter more, where it
 * then lies wholly on it, else upright. `fits` says whether it lies wholly on the piece
 * at the margin.
 */
export function onMaterialEdit(
  document: Document,
  ids: readonly Id[],
  margin = PIECE_MARGIN,
  chosen?: BedPiece,
): OnMaterial {
  const pieces = chosen ? [chosen] : bedPieces(canvasZone(document));
  if (pieces.length === 0) {
    throw new DocumentError(
      "No pieces were found on the bed: a photo of the X1 that finds the material shows them.",
    );
  }
  const piece = pieces.reduce((best, each) =>
    zoneArea(each.loops) > zoneArea(best.loops) ? each : best,
  );
  const objects = ids.flatMap((id) => {
    const object = document.objects[id];
    return object ? [object] : [];
  });
  const { box, design } = designOf(objects);
  if (!box) {
    throw new DocumentError(
      "The design draws nothing to lay onto the material.",
    );
  }
  const from: Point = [box.x + box.width / 2, box.y + box.height / 2];
  const middle = centroidOf(piece.loops);
  const to = inZone(piece.loops, middle) ? middle : piece.box.centre;
  const grid = gridOf({ loops: piece.loops, lines: [] });
  const angle = piece.box.angle;
  const ways = isRound(piece)
    ? [0]
    : [angle, angle > 0 ? angle - 90 : angle + 90, 0];
  const fitting = ways
    .map((degrees) => placing(from, to, degrees, 1))
    .find((matrix) =>
      liesInside(piece.loops, movedOutlines(design, matrix), margin, grid),
    );
  return {
    label: "Place on the material",
    operations: onPiece(objects, fitting ?? placing(from, to, 0, 1)),
    fits: fitting !== undefined,
    piece,
  };
}

/**
 * What goes onto the material: the selection, else every object that is drawn and may
 * be moved, in visible layers that aren't locked, without helpers or the other variants.
 */
export function materialDesign(
  document: Document,
  selection: readonly Id[],
  // The plate, counted from 0, whose objects go where nothing is selected; all plates' without one.
  plate?: number,
): Id[] {
  if (selection.length > 0) {
    return [...selection];
  }
  return document.layers
    .filter((layer) => layer.visible && !layer.locked)
    .flatMap((layer) => layer.objects)
    .filter((id) => {
      const object = document.objects[id];
      return (
        object !== undefined &&
        (plate === undefined || plateOf(document, id) === plate) &&
        !object.locked &&
        object.helper !== true &&
        object.variant !== "B" &&
        object.variant !== "C"
      );
    });
}

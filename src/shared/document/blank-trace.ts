/**
 * The exact outline of a blank traced on the scan under the drawing, by trace_blank or
 * the window's Trace blank: a helper path of lines, arcs and smooth curves that follows
 * the blank's rim, marked as traced, so that a picture or a series may go onto it; and
 * the blank as a piece of the bed in place of what the scan found there before, so that
 * the series on the O1's board take it too. One step, which an undo takes back.
 */
import type { Blank } from "../camera/blank.ts";
import { BED_TOLERANCE, maskOf } from "../camera/blank-bed.ts";
import { boundedZone } from "../camera/found.ts";
import { MATERIAL_MARGIN, zoneOf } from "../camera/material.ts";
import {
  type Bed,
  type BedPhoto,
  type BedShape,
  inZone,
  type Point,
} from "./bed.ts";
import { added, layerOf } from "./bed-shapes.ts";
import {
  bedPlate,
  type Document,
  DocumentError,
  type Id,
  plateCornerOf,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { simplified } from "./trace.ts";

/** The colour of a traced outline on the canvas. */
export const TRACED_STROKE = "#30a46c";

/** The names of what the step adds, in the language of the window; English unless given. */
export interface TraceNames {
  /** The name of a traced outline, with its number: Blank 2. */
  readonly blank: string;
}

/** The names in English, as the chat gets them. */
export const TRACE_NAMES: TraceNames = { blank: "Blank" };

/** The scan under a drawing that blanks are traced on: the photo of a board or a mat. */
export function tracedScan(document: Document): BedPhoto {
  const photo = document.bed?.photo;
  if (!(photo && (photo.camera === "board" || photo.camera === "scan"))) {
    throw new DocumentError(
      "No scan of the O1's board or the C1's mat lies under the drawing: fetch_o1_scan or fetch_c1_scan puts one under it.",
    );
  }
  return photo;
}

/** Where the corner of the scan under a drawing lies on the canvas, in mm. */
export function scanCorner(document: Document): Point {
  const photo = tracedScan(document);
  const [by, down] = plateCornerOf(document, bedPlate(document));
  return [by + photo.x, down + photo.y];
}

const round = (value: number) => Math.round(value * 100) / 100;

/** A step: its label, its operations, and the ids of the outlines it adds. */
export interface TraceEdit {
  readonly label: string;
  readonly operations: Operation[];
  readonly ids: Id[];
}

/**
 * The step that adds the outlines of blanks found on the scan under the drawing, in mm
 * from the scan's corner, as traced helper paths on a layer, the named one or the top
 * one that isn't locked, and makes them pieces of the bed in place of those whose
 * middle they hold; the zone where objects belong follows, the margin from their edges.
 */
export function tracedEdit(
  document: Document,
  blanks: readonly Blank[],
  names: TraceNames = TRACE_NAMES,
  layer?: Id,
): TraceEdit {
  const photo = tracedScan(document);
  const bed = document.bed as Bed;
  const corner = scanCorner(document);
  const traced = Object.values(document.objects).filter(
    (object) => object.traced === true,
  ).length;
  const { operations, ids } = added(
    document,
    layerOf(document, layer),
    "path",
    blanks.length,
    (id, index) => ({
      id,
      kind: "path",
      name: `${names.blank} ${traced + index + 1}`,
      transform: [1, 0, 0, 1, round(corner[0]), round(corner[1])],
      style: { fill: null, stroke: TRACED_STROKE, strokeWidth: 0.2 },
      process: null,
      helper: true,
      traced: true,
      d: (blanks[index] as Blank).d,
    }),
  );
  // On the bed, in mm from the corner of the plate, as its pieces lie.
  const onBed = (loop: readonly Point[]): Point[] =>
    simplified([...loop, loop[0] as Point], BED_TOLERANCE)
      .slice(0, -1)
      .map(([x, y]): Point => [round(x + photo.x), round(y + photo.y)]);
  const shapes = blanks.map((blank): BedShape => blank.loops.map(onBed));
  const middle = (shape: BedShape): Point => {
    const xs = (shape[0] as Point[]).map(([x]) => x);
    const ys = (shape[0] as Point[]).map(([, y]) => y);
    return [
      (Math.min(...xs) + Math.max(...xs)) / 2,
      (Math.min(...ys) + Math.max(...ys)) / 2,
    ];
  };
  const pieces = [
    ...(bed.pieces ?? []).filter(
      (piece) => !shapes.some((shape) => inZone(shape, middle(piece))),
    ),
    ...shapes,
  ];
  const fromScan = (loop: readonly Point[]): Point[] =>
    loop.map(([x, y]): Point => [x - photo.x, y - photo.y]);
  const mask = maskOf(
    pieces.flatMap((piece) => piece.map(fromScan)),
    photo,
  );
  const zone = boundedZone(zoneOf(mask, MATERIAL_MARGIN)).map((loop) =>
    loop.map(([x, y]): Point => [round(x + photo.x), round(y + photo.y)]),
  );
  const {
    zone: _zone,
    zoneBy: _zoneBy,
    pieces: _pieces,
    unsure: _unsure,
    ...rest
  } = bed;
  return {
    label: blanks.length === 1 ? "Trace a blank" : "Trace the blanks",
    operations: [
      ...operations,
      {
        type: "set-bed",
        bed: {
          ...rest,
          ...(zone.length > 0 ? { zone } : {}),
          ...(pieces.length > 0 ? { pieces } : {}),
        },
      },
    ],
    ids,
  };
}

/**
 * Whether an object is an outline drawn by hand on the scan under a drawing: a helper
 * that trace_blank didn't make, while a scan of the O1's board or the C1's mat lies
 * under it.
 */
export function handDrawnOnScan(document: Document, id: Id): boolean {
  const object = document.objects[id];
  const camera = document.bed?.photo?.camera;
  return Boolean(
    object?.helper === true &&
      object.traced !== true &&
      object.reserved !== true &&
      (camera === "board" || camera === "scan"),
  );
}

/** Why a step refuses an outline drawn by hand on a scan, naming it and trace_blank. */
export function handDrawnRefusal(name: string): DocumentError {
  return new DocumentError(
    `${name} is an outline drawn by hand on the scan under the drawing, which rarely follows the blank's rim exactly: trace_blank traces the blank's outline from the scan itself, with a point on the blank in mm where it found none there or wasn't sure; use the outline that it returns.`,
  );
}

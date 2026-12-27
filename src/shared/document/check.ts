/**
 * The check of a design before it goes to the machine: what xTool Studio would cut or
 * engrave twice, could not cut out, would not get, or would get without a process, a
 * material that no laser may burn, parts that lie on each other, too close together, on
 * an area kept free or over a hole of the sheet, webs of material too thin to hold, and
 * holes that don't fit the pins through them. Each finding
 * names its objects and the places on the artboard where it lies, so that the window
 * zooms to them and the chat fixes them; findings that came with a file are marked so,
 * and those that the user or the agent let stand stay out. Plain functions over the
 * document, without CanvasKit, so that the main process checks for the chat as the
 * window does for the user.
 */

import { contentKey, kept, keptBy, objectKey } from "../kept.ts";
import { buildParts, type ChosenPart } from "../solid/build.ts";
import { ownKerf, PIN_TOLERANCE, pinFits } from "../solid/fit.ts";
import { MARK_KINDS, markProblems } from "../solid/mark-check.ts";
import { layerOfObjects } from "../solid/marks.ts";
import { materialThickness, solidParts } from "../solid/parts.ts";
import { objectSheets } from "../solid/sheets.ts";
import { type SlotBoard, slotBoards, slotPlay } from "../solid/slot-play.ts";
import { helpsToBuild } from "../solid/upright.ts";
import { type Bed, type Box, inZone, type Point, zoneTestOf } from "./bed.ts";
import { blankItems } from "./blank-check.ts";
import { c1Items } from "./c1-check.ts";
import { cutsVinyl } from "./c1-tools.ts";
import { mayBeClear } from "./clear-material.ts";
import { X1_ROTARY } from "./cup.ts";
import { deviceFindings } from "./device-check.ts";
import { type Made, madeBy } from "./device-route.ts";
import { linesBytes, polylines } from "./dxf.ts";
import {
  type Approach,
  doubleLineSpots,
  type Line,
  type MeetLine,
  meetings,
  narrowSpots,
  type PartLine,
  webSpots,
} from "./fabrication.ts";
import { pictureSize } from "./image.ts";
import { light } from "./look.ts";
import {
  isLaserMachine,
  isO1,
  MACHINES,
  type Machine,
  machineOf,
  sizesItself,
} from "./machines.ts";
import { type BurntMark, marksOnCuts } from "./mark-on-cut.ts";
import { MATERIALS } from "./materials.ts";
import { mirrorable } from "./mirror-pixels.ts";
import type {
  AcceptedPlace,
  Document,
  DrawObject,
  Id,
  Layer,
  Picture,
  Process,
} from "./model.ts";
import {
  bedPlate,
  canvasBed,
  isReserved,
  plateArtboard,
  plateAt,
  plateLeft,
  plateTop,
  processOf as processIn,
  withOnly,
  withoutHelpers,
} from "./model.ts";
import { parsePath } from "./path-data.ts";
import { argumentsOf, EXPONENT, NUMBER, pathTokens } from "./path-tokens.ts";
import { ringed } from "./rings.ts";
import { pictureSharpness, sharpnessPixels, srcPixels } from "./sharpness.ts";
import { offBlank } from "./sides.ts";
import { leftOpen } from "./slits.ts";
import { fallingParts } from "./small-parts.ts";
import { deviceName, projectSteps } from "./steps.ts";
import { unsafeForLaser } from "./unsafe-material.ts";
import { WEB_LEAST, WEB_SHARE, webWidth } from "./web.ts";
import { wrapItems } from "./wrap-check.ts";
import { rotaryItems } from "./x1-rotary.ts";

/** The rule of the webs that hold, which the kits that Promptline draws keep as well. */
export { WEB_LEAST, WEB_SHARE, webWidth };

export type Severity = "error" | "warning" | "info";

export const FINDINGS = [
  // What harms the user and the machine comes before what spoils a workpiece.
  "unsafe-material",
  // A part that no place on the bed takes comes before what only lies beyond it.
  "too-large",
  "outside",
  "beyond-machine",
  "not-offered",
  "vinyl-laser",
  "reserved",
  "off-material",
  "overlap",
  "too-close",
  "open-cut",
  "duplicate",
  "double-line",
  "crossing",
  "too-fine",
  "thin-web",
  "mark-on-cut",
  "pin-tight",
  "pin-loose",
  "slot-loose",
  "tiny",
  "falls-through",
  "text",
  "no-process",
  "hidden",
  "coarse",
  // What the machine makes otherwise than the canvas shows it.
  "wide-line",
  "light-area",
  "picture-line",
  "off-blank",
  // Where the blank of the drawing takes print (blank-check.ts).
  "blank-area",
  // The tools of the C1 (c1-check.ts).
  "fill-open",
  "pen-outline",
  "tool-unlisted",
  "iron-on",
  "iron-on-picture",
  "print-height",
  "print-limit",
  "too-thick",
  "step-order",
  // The sheets of the parts (solid/sheets.ts).
  "other-sheet",
  // A cup on the rotary attachment of the X1 (x1-rotary.ts).
  "rotary-co2",
  "rotary-size",
  "rotary-taper",
  "rotary-line",
  // A picture that goes all the way round a cup (wrap-check.ts).
  "wrap-gap",
  "wrap-overlap",
  // The marks of the assembled piece (solid/mark-check.ts).
  ...MARK_KINDS,
] as const;
export type FindingKind = (typeof FINDINGS)[number];

/**
 * An object or a pair of a finding: its key, which lets it stand, its objects, and where
 * it lies on the artboard, in mm to a tenth; no place for an object without one, such
 * as one on a hidden layer.
 */
export interface Place {
  readonly key: string;
  readonly ids: readonly Id[];
  readonly x?: number;
  readonly y?: number;
}

export interface Finding {
  readonly kind: FindingKind;
  readonly severity: Severity;
  /** The objects that it is about, or the layer's objects for a layer. */
  readonly ids: readonly Id[];
  /** The layer that it is about, where it is about one. */
  readonly layer?: Id;
  /** The name of the machine that it is about, where it is about one. */
  readonly machine?: string;
  /** The process that the machine doesn't offer. */
  readonly process?: Process;
  /** The name of the material that it is about, where it is about that of the drawing. */
  readonly material?: string;
  /** The width in mm that a detail is finer than, or the least gap between parts. */
  readonly size?: number;
  /**
   * The slots that it is about where a board stands in them that is thicker or thinner:
   * how wide they are and how thick the board is, in mm, to bring them to it
   * (slots-to-board.ts).
   */
  readonly slots?: { readonly from: number; readonly to: number };
  /** Each object or pair that it names, and where it lies. */
  readonly places: readonly Place[];
  /**
   * Whether all of it came with a file or a template as it was put in, such as a detail
   * of an SVG finer than the kerf: the design of the user's, not a slip of the agent.
   */
  readonly source?: true;
}

const SEVERITY: Record<FindingKind, Severity> = {
  "too-large": "error",
  outside: "error",
  "beyond-machine": "error",
  "not-offered": "error",
  "vinyl-laser": "error",
  "unsafe-material": "error",
  reserved: "error",
  "off-material": "warning",
  overlap: "warning",
  "too-close": "warning",
  "open-cut": "warning",
  duplicate: "warning",
  "double-line": "warning",
  crossing: "warning",
  "too-fine": "warning",
  "thin-web": "warning",
  "mark-on-cut": "warning",
  "pin-tight": "warning",
  "pin-loose": "warning",
  "slot-loose": "warning",
  tiny: "warning",
  "falls-through": "warning",
  text: "warning",
  "no-process": "info",
  hidden: "info",
  coarse: "warning",
  "wide-line": "warning",
  "light-area": "warning",
  "picture-line": "warning",
  "off-blank": "warning",
  "blank-area": "warning",
  "fill-open": "warning",
  "pen-outline": "warning",
  "tool-unlisted": "warning",
  "iron-on": "info",
  "iron-on-picture": "warning",
  "print-height": "warning",
  "print-limit": "error",
  "too-thick": "error",
  "step-order": "warning",
  "other-sheet": "warning",
  "rotary-co2": "error",
  "rotary-size": "warning",
  "rotary-taper": "warning",
  "rotary-line": "warning",
  "wrap-gap": "warning",
  "wrap-overlap": "warning",
  "mark-covered": "warning",
  "mark-facing-in": "warning",
  "mark-upside-down": "warning",
  "mark-sideways": "warning",
  "mark-unreadable": "warning",
  "mark-across": "warning",
};

/**
 * The least gap between two parts to cut, and between anything made and an area kept
 * free, in mm, unless a check asks for another: the space that a laser leaves so that
 * neither part burns or moves the other.
 */
export const MIN_GAP = 1;

/**
 * The kinds of findings that a file or a template brings with it as it is put in: those
 * of its own shapes and of how they lie to each other, such as gears that mesh, not of
 * where they lie on the artboard.
 */
export const SOURCE_KINDS: readonly FindingKind[] = [
  "overlap",
  "too-close",
  "open-cut",
  "duplicate",
  "double-line",
  "crossing",
  "too-fine",
  "thin-web",
  "mark-on-cut",
  "tiny",
];

/**
 * The key of a finding of objects or parts, the same while it stays: its kind and the
 * ids, in order, such as overlap:group-1+group-2.
 */
export function findingKey(kind: FindingKind, ids: readonly Id[]): string {
  return `${kind}:${[...new Set(ids)].sort().join("+")}`;
}

/**
 * The thickness of the material in mm that the check takes where neither the assembly
 * nor the material of the drawing says it: plywood of 3 mm, the most common for a laser.
 */
export const ASSUMED_THICKNESS = 3;

/**
 * The thickness of the material of a design in mm: that of its assembly, else that of
 * the material of the drawing, by its id among the materials Promptline knows or as its
 * name says it, else ASSUMED_THICKNESS.
 */
export function checkThickness(document: Document): number {
  return (
    document.assembly?.thickness ??
    materialThickness(document, MATERIALS) ??
    ASSUMED_THICKNESS
  );
}

/** The smallest size of a part that a laser cuts out cleanly, in mm. */
export const TINY = 0.5;

/** Whether a box is larger than an area either way round, so that no place on it takes the box. */
export function largerThan(
  { width, height }: { readonly width: number; readonly height: number },
  area: { readonly width: number; readonly height: number },
): boolean {
  const fits = (across: number, down: number) =>
    across <= area.width + 1e-6 && down <= area.height + 1e-6;
  return !(fits(width, height) || fits(height, width));
}

/**
 * The processes that follow the lines of a shape, where a shape that isn't closed
 * matters; print and cut on a machine that doesn't print, whose job cuts out what another
 * printed (step-job.ts).
 */
const CUTTING: readonly Process[] = ["cut", "print-and-cut"];

/** The processes whose machine follows the lines once each, so that a shared line runs twice. */
const FOLLOWING: readonly Process[] = ["cut", "score", "print-and-cut"];

/** The processes that a laser burns a mark with. */
const BURNING: readonly Process[] = [
  "engrave-vector",
  "engrave-raster",
  "score",
];

/**
 * From which width on the artboard, in mm, a line to engrave is meant to be as wide as it
 * is drawn, as a frame or a letter of thick lines: the laser runs along it once, as thin
 * as its beam.
 */
export const WIDE_LINE = 1;

/**
 * What the laser makes of an object to engrave otherwise than the canvas shows it: of a
 * wide line without an area a thin one, and of a white or light area, which looks like
 * bare material on the canvas, one as dark as any; null for one as it shows. The O1 and
 * the C1 print in colours, and in a crystal each shape becomes points.
 */
function engravedOtherwise(
  object: DrawObject,
  process: Process,
  device: string | undefined,
): "wide-line" | "light-area" | null {
  if (
    process !== "engrave-vector" ||
    object.kind === "image" ||
    isO1(device) ||
    device === "c1" ||
    device === "x1-crystal"
  ) {
    return null;
  }
  const { fill, gradient, stroke, strokeWidth } = object.style;
  if (fill || gradient) {
    return fill && !gradient && light(fill) ? "light-area" : null;
  }
  const [a, b, c, d] = object.transform;
  const wide = strokeWidth * Math.sqrt(Math.abs(a * d - b * c));
  return stroke && wide >= WIDE_LINE - 1e-6 ? "wide-line" : null;
}

/**
 * The processes of a machine that cut, and those that follow the lines. A layer of print
 * and cut only prints where the machine prints: on the O1, which cuts nothing, and on the
 * C1, whose ink takes it (INK_PRINT) while its blade follows the layer of its own that
 * cuts round it, such as the contour of a sticker or the outline of a paper model. So an
 * open line, faces printed side by side or shapes printed over each other are no cut gone
 * wrong.
 */
function lineProcesses(machine: Machine | undefined): {
  readonly cutting: readonly Process[];
  readonly following: readonly Process[];
} {
  const prints = isO1(machine?.id) || machine?.id === "c1";
  const lined = (process: Process) => !(prints && process === "print-and-cut");
  return {
    cutting: CUTTING.filter(lined),
    following: FOLLOWING.filter(lined),
  };
}

/**
 * The narrowest detail, in mm, that the check holds a design to where neither its layer
 * nor its machine names one: the kerf of a laser of about 0.1 mm.
 */
export const FINEST = 0.1;

/**
 * How many outlines of path data the check keeps for the next check, which meets most
 * of them again: a move or a turn changes an object's place, not its data. As many as
 * a large drawing has paths, whose every outline each check and each count of the
 * plates reads.
 */
const KEPT = 20_000;

/** What the box of path data comes from, kept for the next box of the same data elsewhere. */
const keptHull = kept(hullOf, KEPT, (hull) =>
  hull ? hull.points.byteLength + hull.curves.byteLength : 0,
);

/**
 * The outlines of each object on the artboard by all that they come from, as its
 * objectKey: a check in a worker gets a copy of the document after each change, whose
 * objects are new but for the most part as they were, and each keeps the same lines,
 * so that what the searches of fabrication.ts keep of them holds.
 */
const keptPlaced = keptBy(objectKey, readPlacedLines, KEPT, linesBytes);

/** The outlines of an object on the artboard, as polylines in mm; shared, never to be changed. */
function placedLines(object: DrawObject): readonly Line[] {
  // A picture has no outline of its own, and its pixels may be many.
  return object.kind === "image" ? [] : keptPlaced(object);
}

/** The outlines of an object on the artboard, read from its shape, a ring of its open lines as one. */
function readPlacedLines(object: DrawObject): readonly Line[] {
  const [a, b, c, d, e, f] = object.transform;
  return ringed(
    (polylines(object) ?? []).map(({ points, closed }) => ({
      id: object.id,
      points: points.map(
        ([x, y]): Point => [a * x + c * y + e, b * x + d * y + f],
      ),
      closed,
    })),
  );
}

/** The outlines of an object as lines apart from each other, for the searches among several objects. */
const linesApart = (object: DrawObject): Line[] =>
  placedLines(object).map((line, at) => ({ ...line, id: String(at) }));

/** Where two outlines of one object cross each other first, as the letters of a script do; null for none. */
const keptOwnCrossing = keptBy(
  objectKey,
  (object: DrawObject): Point | null =>
    meetings(
      linesApart(object).map((line) => ({
        ...line,
        part: null,
        crossable: line.closed,
      })),
      0,
    ).crossings[0]?.at ?? null,
  KEPT,
);

/** Where two lines of one object run along each other first, as an outline drawn twice; null for none. */
const keptOwnDouble = keptBy(
  objectKey,
  (object: DrawObject): Point | null =>
    doubleLineSpots(linesApart(object))[0]?.at ?? null,
  KEPT,
);

interface Outline {
  /** The points of the path and its handles, which hold the whole curve between them. */
  readonly points: readonly (readonly [number, number])[];
  /** Whether every part of the path closes. */
  readonly closed: boolean;
}

/**
 * The points of path data, absolute, with the handles of its curves, and whether
 * each part of it closes; null for data that isn't a path of SVG.
 */
export function outlineOf(d: string): Outline | null {
  const { count: length, kinds, values } = pathTokens(d, OUTLINE_READING);
  const points: [number, number][] = [];
  let index = 0;
  // The code of the letter of the command, 0 before the first.
  let command = 0;
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let parts = 0;
  let closedParts = 0;
  let open = false;
  while (index < length) {
    const kind = kinds[index] as number;
    // A number written with an exponent has a letter in it, which a command is told by.
    if (kind === EXPONENT) {
      return null;
    }
    if (kind !== NUMBER) {
      command = kind;
      index += 1;
      if (argumentsOf(command) < 0) {
        return null;
      }
      if ((command | 32) === Z) {
        if (open) {
          closedParts += 1;
          open = false;
        }
        x = startX;
        y = startY;
        continue;
      }
    } else if (command === 0 || (command | 32) === Z) {
      return null;
    }
    const lower = command | 32;
    const relative = command === lower;
    const count = argumentsOf(command);
    if (index + count > length) {
      return null;
    }
    for (let at = index; at < index + count; at += 1) {
      // A letter among the numbers isn't one.
      if ((kinds[at] as number) > EXPONENT) {
        return null;
      }
    }
    // A relative command measures from the current point; an absolute one takes the
    // numbers as they are, -0 too, which an addition of 0 would make 0.
    const first = values[index] as number;
    let end: [number, number];
    switch (lower) {
      case H:
        end = [relative ? x + first : first, y];
        break;
      case V:
        end = [x, relative ? y + first : first];
        break;
      case A: {
        const endX = values[index + 5] as number;
        const endY = values[index + 6] as number;
        end = relative ? [x + endX, y + endY] : [endX, endY];
        // The arc stays within its radii of both its ends.
        const radius = Math.max(
          Math.abs(first),
          Math.abs(values[index + 1] as number),
        );
        points.push(
          [Math.min(x, end[0]) - radius, Math.min(y, end[1]) - radius],
          [Math.max(x, end[0]) + radius, Math.max(y, end[1]) + radius],
        );
        break;
      }
      default: {
        const last = index + count - 2;
        for (let pair = index; pair < last; pair += 2) {
          const px = values[pair] as number;
          const py = values[pair + 1] as number;
          points.push(relative ? [x + px, y + py] : [px, py]);
        }
        const endX = values[last] as number;
        const endY = values[last + 1] as number;
        end = relative ? [x + endX, y + endY] : [endX, endY];
      }
    }
    index += count;
    if (lower === M) {
      // Each move starts a part, which a close ends.
      open = true;
      startX = end[0];
      startY = end[1];
      parts += 1;
      // More pairs after a move are lines.
      command = relative ? L : L & ~32;
    }
    points.push(end);
    [x, y] = end;
  }
  return { points, closed: parts > 0 && closedParts >= parts };
}

/** How outlineOf reads path data: an exponent with an e alone, and no flags of arcs apart. */
const OUTLINE_READING = { anyCase: false, arcFlags: false };

/** The codes of the letters of the commands that outlineOf tells apart, in lower case. */
const [M, L, H, V, A, Z] = [109, 108, 104, 118, 97, 122] as const;

/** A box on the artboard, in mm. */
type ObjectBox = { x: number; y: number; width: number; height: number };

/**
 * The boxes of objects, by the object, which stays the same value as long as it is
 * unchanged: the plates, the price and the check ask for the box of every object of a
 * drawing after each step, which leaves all but a few of them as they were.
 */
const boxes = new WeakMap<DrawObject, ObjectBox | null>();

/**
 * The box of each object by all that it comes from, as placedLines keeps its outlines;
 * a picture, whose pixels may be many, by its own.
 */
const keptBox = keptBy(objectKey, boxAt, KEPT);

/** The box of an object on the artboard, in mm; null for text, which has none yet. */
export function boxOf(object: DrawObject): ObjectBox | null {
  const box = boxSeen(object);
  // A copy, as a caller may change the box it gets.
  return box && { ...box };
}

/**
 * The box of an object as boxOf gives it, kept and never to be changed: for those that
 * only read it, as the plates and the order of the cuts read the box of every object
 * of a drawing after each step, without a copy of each.
 */
export function boxSeen(object: DrawObject): Readonly<ObjectBox> | null {
  let box = boxes.get(object);
  if (box === undefined) {
    box = object.kind === "image" ? boxAt(object) : keptBox(object);
    boxes.set(object, box);
  }
  return box;
}

/** The box of an object as boxSeen gives it, where it is known already; undefined where it would be worked out. */
export function boxKnown(
  object: DrawObject,
): Readonly<ObjectBox> | null | undefined {
  return boxes.get(object);
}

/** How many numbers boxesOf gives for each object: whether it has a box, and the box. */
const BOX_NUMBERS = 5;

/**
 * The boxes of all objects of a document, in the order of its objects: for each, 1
 * where it has a box and 0 where not, then the x, the y, the width and the height of
 * the box. A thread works them out for a document that it opened, and the main process
 * takes them (seedBoxes): the first question about the plates after opening a drawing
 * of 10,000 objects took it a fifth of a second for them.
 */
export function boxesOf(document: Document): Float64Array {
  const ids = Object.keys(document.objects);
  const numbers = new Float64Array(ids.length * BOX_NUMBERS);
  ids.forEach((id, at) => {
    const box = boxSeen(document.objects[id] as DrawObject);
    if (box) {
      numbers.set([1, box.x, box.y, box.width, box.height], at * BOX_NUMBERS);
    }
  });
  return numbers;
}

/**
 * Takes the boxes of the objects of a document as boxesOf gave them for the same one,
 * for each object whose box isn't known yet; none where their number isn't that of the
 * objects.
 */
export function seedBoxes(document: Document, numbers: Float64Array): void {
  const objects = Object.values(document.objects);
  if (numbers.length !== objects.length * BOX_NUMBERS) {
    return;
  }
  objects.forEach((object, at) => {
    if (!boxes.has(object)) {
      const from = at * BOX_NUMBERS;
      boxes.set(
        object,
        numbers[from] === 1
          ? {
              x: numbers[from + 1] as number,
              y: numbers[from + 2] as number,
              width: numbers[from + 3] as number,
              height: numbers[from + 4] as number,
            }
          : null,
      );
    }
  });
}

/**
 * What the box of path data comes from: the points that its lines and its curves join,
 * and of each curve its two ends with its two handles between them, all in a row.
 */
interface Hull {
  readonly points: Float64Array;
  readonly curves: Float64Array;
}

/** The points and the curves of path data; null for data that isn't a path of SVG or draws nothing. */
function hullOf(d: string): Hull | null {
  const parts = parsePath(d) ?? [];
  const points: number[] = [];
  const curves: number[] = [];
  for (const { anchors, closed } of parts) {
    anchors.forEach((from, at) => {
      points.push(...from.at);
      const to = at + 1 < anchors.length ? anchors[at + 1] : anchors[0];
      // The reader gives each curve both of its handles.
      if (to && from.out && to.in && (closed || at + 1 < anchors.length)) {
        curves.push(...from.at, ...from.out, ...to.in, ...to.at);
      }
    });
  }
  return points.length > 0
    ? { points: Float64Array.from(points), curves: Float64Array.from(curves) }
    : null;
}

/**
 * Tells how far a cubic curve reaches on an axis beyond its ends, by its places there:
 * where it turns back. Its handles lie beyond the curve, and the curve goes beyond its
 * ends only where a handle does.
 */
function reaches(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  tell: (place: number) => void,
): void {
  const low = Math.min(p0, p3);
  const high = Math.max(p0, p3);
  if (p1 >= low && p1 <= high && p2 >= low && p2 <= high) {
    return;
  }
  // The roots of its derivative, a t² + 2 b t + c, by the form that keeps its digits;
  // none for a curve that never turns back, whose root of a number below 0 is no number.
  const a = p3 - p0 + 3 * (p1 - p2);
  const b = p0 - 2 * p1 + p2;
  const c = p1 - p0;
  const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(b * b - a * c));
  for (const t of [q / a, c / q]) {
    if (t > 0 && t < 1) {
      const u = 1 - t;
      tell(
        u * u * u * p0 +
          3 * u * u * t * p1 +
          3 * u * t * t * p2 +
          t * t * t * p3,
      );
    }
  }
}

function boxAt(object: DrawObject): ObjectBox | null {
  const [a, b, c, d, e, f] = object.transform;
  if (object.kind === "ellipse") {
    // As far as it reaches however it is turned, not the corners of the box around it.
    const across = Math.hypot(a * object.radiusX, c * object.radiusY);
    const down = Math.hypot(b * object.radiusX, d * object.radiusY);
    return { x: e - across, y: f - down, width: 2 * across, height: 2 * down };
  }
  // The least and the greatest of the points, one by one, which a path of many
  // thousands of points gives without a list of each.
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  const across = (x: number) => {
    left = Math.min(left, x);
    right = Math.max(right, x);
  };
  const down = (y: number) => {
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  };
  const reach = (x: number, y: number) => {
    across(a * x + c * y + e);
    down(b * x + d * y + f);
  };
  if (object.kind === "rect" || object.kind === "image") {
    reach(0, 0);
    reach(object.width, object.height);
    reach(object.width, 0);
    reach(0, object.height);
  } else {
    const hull = object.d ? keptHull(object.d) : null;
    if (!hull) {
      return null;
    }
    const { points, curves } = hull;
    for (let at = 0; at < points.length; at += 2) {
      reach(points[at] as number, points[at + 1] as number);
    }
    // How far each curve reaches as it lies on the artboard.
    const on = (at: number, over: number, under: number, by: number) =>
      over * (curves[at] as number) + under * (curves[at + 1] as number) + by;
    for (let at = 0; at < curves.length; at += 8) {
      reaches(
        on(at, a, c, e),
        on(at + 2, a, c, e),
        on(at + 4, a, c, e),
        on(at + 6, a, c, e),
        across,
      );
      reaches(
        on(at, b, d, f),
        on(at + 2, b, d, f),
        on(at + 4, b, d, f),
        on(at + 6, b, d, f),
        down,
      );
    }
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** How far apart the points are, in mm, at which a line is tested against the zone of the material. */
const ZONE_STEP = 1;

/**
 * Whether an object reaches beyond the zone where material lies: a point of its outline,
 * every mm along it, outside the zone; the corners of a picture.
 */
export function offZone(
  object: DrawObject,
  zone: readonly (readonly Point[])[],
): boolean {
  return offZonePoint(object, zone) !== null;
}

/** The outlines of a picture: its frame, from its top left corner. */
function frameOf(width: number, height: number) {
  return [
    {
      points: [
        [0, 0],
        [width, 0],
        [width, height],
        [0, height],
      ] as Point[],
      closed: true,
    },
  ];
}

/** The first point of the outline of an object, every mm along it, beyond the zone; null for none. */
export function offZonePoint(
  object: DrawObject,
  zone: readonly (readonly Point[])[],
): Point | null {
  const inside = zoneTestOf(zone);
  return outlinePoint(object, (point) => !inside(point));
}

/** The first point of the outline of an object, every mm along it, that a test takes; null for none. */
export function outlinePoint(
  object: DrawObject,
  takes: (point: Point) => boolean,
): Point | null {
  const [a, b, c, d, e, f] = object.transform;
  const apply = ([x, y]: Point): Point => [
    a * x + c * y + e,
    b * x + d * y + f,
  ];
  const outlines =
    object.kind === "image"
      ? frameOf(object.width, object.height)
      : (polylines(object) ?? []);
  for (const { points: own, closed } of outlines) {
    const points = own.map(apply);
    for (const [at, from] of points.entries()) {
      const to = points[(at + 1) % points.length] as Point;
      const last = at === points.length - 1 && !closed;
      const steps = last
        ? 1
        : Math.max(
            1,
            Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / ZONE_STEP),
          );
      for (let step = 0; step < steps; step += 1) {
        const share = step / steps;
        const point: Point = [
          from[0] + (to[0] - from[0]) * share,
          from[1] + (to[1] - from[1]) * share,
        ];
        if (takes(point)) {
          return point;
        }
      }
    }
  }
  return null;
}

/** How far in mm a print that covers a whole piece may reach beyond it, as one without a margin does. */
const BLEED = 5;

/**
 * Whether what lies beyond the zone that a photo of the bed found is right all the same:
 * a part that lies wholly beside the pieces found, of a material that may be clear, lies
 * on the sheet that the photo doesn't see, and a print that covers a whole piece and
 * hardly more is a print without a margin. Neither where the zone was set by hand, which
 * says where the material lies.
 */
function rightOffZone(
  object: DrawObject,
  bed: Bed,
  clear: boolean,
  prints: boolean,
): boolean {
  if (bed.zoneBy === "user") {
    return false;
  }
  const pieces = bed.pieces ?? [];
  if (clear) {
    const tests = [...pieces, bed.zone ?? []].map(zoneTestOf);
    return (
      outlinePoint(object, (point) => tests.some((on) => on(point))) === null
    );
  }
  const own = prints ? boxOf(object) : null;
  return (
    own !== null &&
    pieces.some((piece) => {
      const [x0, y0, x1, y1] = boundsOf(
        piece.map((points) => ({ points })) as unknown as Line[],
      );
      const box = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
      return liesWithin(box, own, 1) && liesWithin(own, box, BLEED);
    })
  );
}

/** A picture as the check reads it, with what tells its pixels from those of another of its size. */
type LeanPicture = Picture & { readonly pixels?: string };

/** What makes two objects the same shape in the same place, whatever else they say. */
function geometryKey(object: DrawObject): string {
  const { kind, transform } = object;
  const shape =
    kind === "rect"
      ? [object.width, object.height, object.cornerRadius]
      : kind === "ellipse"
        ? [object.radiusX, object.radiusY]
        : kind === "image"
          ? [
              object.width,
              object.height,
              (object as LeanPicture).pixels ?? pixelsKey(object.src),
            ]
          : [object.d];
  return JSON.stringify([kind, transform, shape]);
}

/** How many characters of a picture tell it from another as long. */
const PIXEL_SAMPLES = 256;

/**
 * What tells the pixels of a picture from those of another: how long its data is, and a
 * hash of some of its characters evenly along it, as its millions would take the check
 * long. It holds none of them, as it goes to the thread of the work with the document.
 */
function pixelsKey(src: string): string {
  const step = Math.max(1, src.length / PIXEL_SAMPLES);
  let hash = 0x811c9dc5;
  for (let at = 0; at < src.length; at += step) {
    hash = Math.imul(hash ^ src.charCodeAt(at), 0x01000193) >>> 0;
  }
  return `${src.length} ${hash}`;
}

/**
 * What makes a second object work the same place again: the same shape, cut or scored,
 * on whatever layer, or painted alike on the same layer, whose engraving burns twice as
 * deep. A layer above that engraves the shape again is a pass of its own, as one that
 * cleans up the first, and so is one as deep elsewhere in a crystal.
 */
function twiceKey(object: DrawObject, process: Process, layer: Id): string {
  const { fill, gradient, stroke, strokeWidth } = object.style;
  const work =
    process === "cut" || process === "score"
      ? [process]
      : [
          process,
          layer,
          fill,
          gradient ?? null,
          stroke,
          strokeWidth,
          object.crystal ?? null,
        ];
  return `${JSON.stringify(work)} ${geometryKey(object)}`;
}

/** What a check may be asked for beside the document. */
export interface CheckOptions {
  /** The least gap between parts and from areas kept free, in mm; MIN_GAP unless given. */
  readonly gap?: number | undefined;
  /** How wide a cell of the user's bed is, in mm, through which a small part falls; not looked at unless given. */
  readonly cell?: number | null | undefined;
}

/** The findings of a check, and those of them that the user or the agent let stand. */
export interface CheckReport {
  readonly findings: Finding[];
  readonly accepted: Finding[];
}

/** One object or pair of a finding, before the findings of a kind are put together. */
interface Item {
  readonly kind: FindingKind;
  readonly key: string;
  readonly ids: readonly Id[];
  readonly at: Point | null;
  readonly layer?: Id;
  readonly machine?: string;
  readonly process?: Process;
  readonly material?: string;
  readonly size?: number;
  readonly slots?: { readonly from: number; readonly to: number };
}

const tenth = (value: number) => Math.round(value * 10) / 10;
const hundredth = (value: number) => Math.round(value * 100) / 100;

/** The middle of a box. */
const centre = (box: { x: number; y: number; width: number; height: number }) =>
  [box.x + box.width / 2, box.y + box.height / 2] as Point;

/** The outlines of an object on the artboard that take room: a picture by its frame. */
function roomOf(object: DrawObject): readonly Line[] {
  return object.kind === "image" ? keptFrame(object) : placedLines(object);
}

/** The frame of a picture on the artboard, kept by its place and its size, as placedLines keeps outlines. */
const keptFrame = keptBy(
  (picture: Picture) =>
    contentKey([picture.id, picture.width, picture.height, picture.transform]),
  (picture: Picture): readonly Line[] => {
    const [a, b, c, d, e, f] = picture.transform;
    return frameOf(picture.width, picture.height).map(({ points, closed }) => ({
      id: picture.id,
      points: points.map(
        ([x, y]): Point => [a * x + c * y + e, b * x + d * y + f],
      ),
      closed,
    }));
  },
  KEPT,
);

/**
 * A search of fabrication.ts that keeps its answers for the last few lines that it was
 * given, and gives a copy of one for the same lines again: the same outlines, of the
 * same points, which placedLines keeps for each object that stays as it was, and the
 * same width. A check of a drawing whose outlines didn't change, as when a finding is
 * let stand, or of the drawing before an agent's turn that the last turn checked after
 * it, finds them at once.
 */
function keptSearch<L extends Line, W, T>(
  search: (lines: readonly L[], width: W) => T,
  same: (one: L, two: L) => boolean,
  copy: (answer: T) => T,
): (lines: readonly L[], width: W) => T {
  const known: { lines: readonly L[]; width: W; answer: T }[] = [];
  return (lines, width) => {
    const at = known.findIndex(
      (each) =>
        Object.is(each.width, width) &&
        each.lines.length === lines.length &&
        each.lines.every((line, index) => same(line, lines[index] as L)),
    );
    // The lines are kept as a copy, as the caller may add to its own.
    const found = known.splice(at, at < 0 ? 0 : 1)[0] ?? {
      lines: [...lines],
      width,
      answer: search(lines, width),
    };
    known.push(found);
    if (known.length > KEPT_SEARCHES) {
      known.shift();
    }
    return copy(found.answer);
  };
}

/** How many inputs each search keeps its answers for: a few, as a check has some widths. */
const KEPT_SEARCHES = 4;

/** Whether two outlines are the same: of one object, of the same points, closed alike. */
const sameLine = (one: Line, two: Line) =>
  one.points === two.points && one.id === two.id && one.closed === two.closed;

/** A copy of a place that a search found, its point a copy too. */
const copySpot = <S extends { readonly at: Point }>(spot: S): S => ({
  ...spot,
  at: [spot.at[0], spot.at[1]],
});

/** A copy of a place of two objects that a search found. */
const copyPair = <
  S extends { readonly at: Point; readonly ids: readonly [Id, Id] },
>(
  spot: S,
): S => ({ ...copySpot(spot), ids: [spot.ids[0], spot.ids[1]] });

const keptDoubleLines = keptSearch(
  (lines: readonly Line[], _: null) => doubleLineSpots(lines),
  sameLine,
  (spots) => spots.map(copyPair),
);

const keptMeetings = keptSearch(
  meetings,
  (one: MeetLine, two) =>
    sameLine(one, two) &&
    one.part === two.part &&
    one.crossable === two.crossable,
  ({ crossings, approaches }) => ({
    crossings: crossings.map(copyPair),
    approaches: approaches.map(copyPair),
  }),
);

const keptNarrow = keptSearch(narrowSpots, sameLine, (spots) =>
  spots.map(copySpot),
);

const keptWebs = keptSearch(webSpots, sameLine, (spots) => spots.map(copyPair));

/**
 * The outlines of the areas that a document keeps free, on the artboard in mm, each
 * with the id of its object as its id and its part: the inside of each closed one is
 * taken, as the nesting and the check take it.
 */
export function reservedOutlines(document: Document): PartLine[] {
  return Object.values(document.objects)
    .filter(isReserved)
    .flatMap((object) =>
      roomOf(object).map((line) => ({ ...line, part: object.id })),
    );
}

/** Whether a point lies in the material of closed outlines: inside an odd number of them. */
function inMaterial(lines: readonly Line[], point: Point): boolean {
  return inZone(
    lines.filter((line) => line.closed).map((line) => line.points),
    point,
  );
}

/** The box of lines, as its least and its greatest x and y. */
type Bounds = readonly [number, number, number, number];

/** The box of a set of lines. */
function boundsOf(lines: readonly Line[]): Bounds {
  let [x0, y0, x1, y1] = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];
  for (const line of lines) {
    for (const [x, y] of line.points) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  return [x0, y0, x1, y1];
}

/** Whether a box lies within another, but for a print that reaches a little over its edge. */
const liesWithin = (one: Box, other: Box, over = 5) =>
  one.x >= other.x - over &&
  one.y >= other.y - over &&
  one.x + one.width <= other.x + other.width + over &&
  one.y + one.height <= other.y + other.height + over;

/** Whether two boxes meet. */
function boxesMeet(
  [ax0, ay0, ax1, ay1]: Bounds,
  [bx0, by0, bx1, by1]: Bounds,
): boolean {
  return ax0 <= bx1 && bx0 <= ax1 && ay0 <= by1 && by0 <= ay1;
}

/**
 * The pairs of parts whose boxes meet, each pair and all of them in the order of the
 * parts: from the left, each box is tried only against those that start before it ends,
 * as a sheet has a group for each of its stickers, and a try of each against each took
 * the check seconds.
 */
function meetingPairs(
  parts: readonly string[],
  bounds: ReadonlyMap<string, Bounds>,
): [string, string][] {
  const boxes = parts
    .map((part, at) => ({ at, box: bounds.get(part) as Bounds }))
    .sort((one, two) => one.box[0] - two.box[0]);
  const pairs: [number, number][] = [];
  boxes.forEach((one, index) => {
    for (let next = index + 1; next < boxes.length; next += 1) {
      const two = boxes[next] as (typeof boxes)[number];
      if (two.box[0] > one.box[2]) {
        break;
      }
      if (boxesMeet(one.box, two.box)) {
        pairs.push([Math.min(one.at, two.at), Math.max(one.at, two.at)]);
      }
    }
  });
  return pairs
    .sort((one, two) => one[0] - two[0] || one[1] - two[1])
    .map(([one, two]) => [parts[one] as string, parts[two] as string]);
}

/**
 * The findings of the check, the errors first; `own` are the user's own machines,
 * which an artboard may name. Those that the user or the agent let stand stay out.
 */
export function checkDocument(
  drawn: Document,
  own: readonly Machine[] = [],
  options: CheckOptions = {},
): Finding[] {
  return checkReport(drawn, own, options).findings;
}

/**
 * The findings of the check, the errors first, and apart from them those that the user
 * or the agent let stand; each finding of a kind apart from those of its kind that came
 * with a file.
 */
export function checkReport(
  drawn: Document,
  own: readonly Machine[] = [],
  options: CheckOptions = {},
): CheckReport {
  const gap = options.gap ?? MIN_GAP;
  // Helpers aren't made.
  const document = withoutHelpers(drawn);
  const items: Item[] = [];
  const add = (
    kind: FindingKind,
    ids: readonly Id[],
    at: Point | null,
    more: Partial<Item> = {},
    keyed: readonly Id[] = ids,
  ) => {
    items.push({ kind, key: findingKey(kind, keyed), ids, at, ...more });
  };
  // The artboard of each plate, and the machine whose working area it is, which lies
  // as xTool Studio places the design on its bed, unturned: the artboard's, or the
  // machine of the plate's own.
  const plateBoards = new Map<
    number,
    { width: number; height: number; machine: Machine | undefined }
  >();
  const boardOf = (plate: number) => {
    const known = plateBoards.get(plate);
    if (known) {
      return known;
    }
    const artboard = plateArtboard(document, plate);
    const board = {
      width: artboard.width,
      height: artboard.height,
      machine: machineOf(artboard, own),
    };
    plateBoards.set(plate, board);
    return board;
  };
  // The parts that are larger than the bed, by their boxes, and what reaches beyond it.
  const large: Box[] = [];
  const beyond: { box: Box; item: Parameters<typeof add> }[] = [];
  // The outlines that the machine follows, and those that it cuts out, by the width of
  // the finest detail of their layer.
  const following: Line[] = [];
  const cutting = new Map<number, Line[]>();
  // The outlines of what is made, each with its part, and the objects that cut.
  const made: PartLine[] = [];
  // The outlines of parts and those to cut, for the one pass that finds where they meet.
  const meeting: MeetLine[] = [];
  const cut = new Set<Id>();
  // The zone of the material on the plate that the photo of the bed lies under.
  const zonePlate = bedPlate(document);
  const zoneBed = canvasBed(document);
  const zone = zoneBed?.zone;
  const clear = mayBeClear(document.material?.name);
  const seen = new Map<string, Id>();
  const duplicates: Item[] = [];
  const processOf = (layer: Layer, object: DrawObject) =>
    object.process ?? layer.process;
  const boxed = (object: DrawObject) => {
    const box = boxOf(object);
    return box ? centre(box) : null;
  };
  const later: Item[] = [];
  // The objects to cut between whose outlines webs of material stay.
  const webbed = new Map<Id, WebObject>();
  // The closed outlines that cut parts and holes out, and the marks that a laser burns.
  const cutOut: Line[] = [];
  const burnt: BurntMark[] = [];
  // The closed outlines to cut on the plate that the photo of the bed lies under.
  const onZone: Line[] = [];
  // What a laser burns, of whatever material the drawing is.
  const lasered: Id[] = [];
  // The lines to cut of each part, a group or an object alone, that close and that don't.
  const closing = new Map<Id, { open: Line[]; closed: Line[] }>();
  for (const layer of document.layers) {
    const objects = layer.objects.map(
      (id) => document.objects[id] as DrawObject,
    );
    if (!layer.visible) {
      if (objects.length > 0 && layer.process !== "none") {
        for (const object of objects) {
          later.push({
            kind: "hidden",
            key: findingKey("hidden", [object.id]),
            ids: [object.id],
            at: null,
            layer: layer.id,
          });
        }
      }
      continue;
    }
    for (const object of objects) {
      if (layer.process === "none" && object.process === null) {
        later.push({
          kind: "no-process",
          key: findingKey("no-process", [object.id]),
          ids: [object.id],
          at: boxed(object),
          layer: layer.id,
        });
      }
      const process = processOf(layer, object);
      if (process === "none") {
        continue;
      }
      if (object.kind === "text" && !object.d) {
        later.push({
          kind: "text",
          key: findingKey("text", [object.id]),
          ids: [object.id],
          at: [object.transform[4], object.transform[5]],
        });
        continue;
      }
      // A picture with fewer pixels than its size and process need engraves or prints
      // blurred: the inspector brings it to 500 pixels per inch.
      if (object.kind === "image") {
        const sharp = pictureSharpness(
          document,
          object,
          process,
          sharpnessPixels(object),
        );
        if (sharp?.coarse) {
          later.push({
            kind: "coarse",
            key: findingKey("coarse", [object.id]),
            ids: [object.id],
            at: boxed(object),
            size: sharp.dpi,
          });
        }
      }
      // Its outlines on the artboard, read once for every check of it.
      const placed = placedLines(object);
      const box = boxOf(object);
      // Each plate is an artboard of its own, as far away as it lies, made on its
      // machine; the material that the camera found lies on the plate of its photo.
      let plate = 0;
      if (box) {
        plate = plateAt(
          document,
          box.x + box.width / 2,
          box.y + box.height / 2,
        );
      }
      const board = boardOf(plate);
      const { width, height } = board;
      // What another device makes of the plate's material, as the X1 cuts out what the
      // O1 printed, that device's working area and processes hold to: the last device
      // that makes it, as the cutter of a print, by the process that it applies.
      const last = madeBy(document, plate, process).at(-1) as Made;
      const applied = last.process;
      const machine =
        MACHINES.find(
          (each) => each.id === last.device && each.id !== board.machine?.id,
        ) ?? board.machine;
      const otherwise = engravedOtherwise(object, process, last.device);
      if (otherwise) {
        add(
          otherwise,
          [object.id],
          boxed(object),
          otherwise === "wide-line" ? { size: WIDE_LINE } : {},
        );
      }
      // No machine makes anything of a picture along a line.
      if (
        object.kind === "image" &&
        (process === "cut" || process === "score")
      ) {
        add("picture-line", [object.id], boxed(object));
      }
      const named = machine ? { machine: machine.name } : {};
      const lines = lineProcesses(machine);
      // A part is a group, or an object to cut alone; an engraving or a score of no
      // group lies on whatever it lies on, as the lines of a dial do.
      const cuts = lines.cutting.includes(applied);
      if (cuts) {
        cut.add(object.id);
      }
      const part = object.group ?? (cuts ? object.id : null);
      // A picture takes the room of its frame as a part, which crosses nothing.
      const room = object.kind === "image" ? roomOf(object) : null;
      if (part !== null) {
        for (const line of room ?? placed) {
          made.push({ ...line, part });
          meeting.push({
            ...line,
            part,
            crossable: room === null && cuts && line.closed,
          });
        }
      }
      if (box) {
        const x = box.x - plateLeft(document, plate);
        const y = box.y - plateTop(document, plate);
        const outside =
          x < -1e-6 ||
          y < -1e-6 ||
          x + box.width > width + 1e-6 ||
          y + box.height > height + 1e-6;
        // A cup or a crystal gives the artboard its size, whatever the machine starts with.
        const area = machine && !sizesItself(machine) ? machine : board;
        if (
          outside ||
          x + box.width > area.width + 1e-6 ||
          y + box.height > area.height + 1e-6
        ) {
          const bed = {
            width: Math.min(width, area.width),
            height: Math.min(height, area.height),
          };
          // One of its outlines alone, as a path may hold the many parts of a kit; of what
          // the laser cuts out, which alone can be split.
          const parts = (process === "cut" ? placed : [])
            .filter(({ closed }) => closed)
            .map((line): Box => {
              const [x0, y0, x1, y1] = boundsOf([line]);
              return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
            })
            .filter((each) => largerThan(each, bed));
          if (parts.length > 0) {
            add("too-large", [object.id], centre(box), named);
            large.push(...parts);
          } else {
            beyond.push({
              box,
              item: outside
                ? ["outside", [object.id], centre(box)]
                : ["beyond-machine", [object.id], centre(box), named],
            });
          }
        }
      }
      if (machine && !machine.processes.includes(applied)) {
        add("not-offered", [object.id], boxed(object), { ...named, process });
      }
      // PVC gives off chlorine under a laser, on whatever plate it lies.
      if (isLaserMachine(machine?.id)) {
        if (cutsVinyl(layer)) {
          add("vinyl-laser", [object.id], boxed(object), named);
        } else {
          lasered.push(object.id);
        }
      }
      if (lines.following.includes(applied)) {
        following.push(...placed);
        // A letter of a single line may run back over itself.
        const twice =
          object.kind === "path" && placed.length > 1
            ? keptOwnDouble(object)
            : null;
        if (twice) {
          add("double-line", [object.id], twice);
        }
      }
      if (cuts) {
        const crossed = placed.length > 1 ? keptOwnCrossing(object) : null;
        if (crossed) {
          add("crossing", [object.id], crossed);
        }
        if (plate === zonePlate) {
          onZone.push(...placed.filter((line) => line.closed));
        }
        // The kerf is that of a laser: the blade of the C1 is as fine as it is.
        const kerf = machine?.id === "c1" ? undefined : layer.kerf;
        const finest = kerf ?? machine?.finest ?? FINEST;
        const lines = cutting.get(finest);
        if (lines) {
          lines.push(...placed);
        } else {
          cutting.set(finest, [...placed]);
        }
        // A living hinge and a puzzle are narrow by their nature, as vinyl to weed and a
        // kiss cut, which leaves the material whole, are no webs.
        if (
          !(
            object.kind === "path" &&
            (object.generator?.type === "hinge" ||
              object.generator?.type === "puzzle")
          ) &&
          !(object.group && document.groups?.[object.group]?.weeding) &&
          layer.cutMode !== "kiss"
        ) {
          webbed.set(object.id, {
            lines: placed,
            kerf: finest,
            group: object.group ?? null,
          });
          if (applied === "cut") {
            cutOut.push(...placed.filter((line) => line.closed));
          }
        }
      } else if (
        // A group is a part of its own above, which overlaps those that it crosses.
        !object.group &&
        BURNING.includes(applied) &&
        !(isO1(last.device) || last.device === "c1") &&
        (object.kind === "text" ||
          (applied !== "score" &&
            placed.length > 0 &&
            placed.every((line) => line.closed)))
      ) {
        burnt.push({
          id: object.id,
          text: object.kind === "text",
          lines: placed,
        });
      }
      const off =
        zone && plate === zonePlate ? offZonePoint(object, zone) : null;
      if (
        off &&
        !rightOffZone(
          object,
          zoneBed as Bed,
          clear,
          isO1(last.device) && object.kind === "image",
        )
      ) {
        add("off-material", [object.id], off);
      }
      if (cuts) {
        // A living hinge and the lines inside a puzzle are open by their nature, as
        // the lines that weed vinyl are, and a kiss cut, such as the line across the
        // base of a peel tab.
        if (
          object.kind === "path" &&
          object.generator?.type !== "hinge" &&
          object.generator?.type !== "puzzle" &&
          !(object.group && document.groups?.[object.group]?.weeding) &&
          layer.cutMode !== "kiss"
        ) {
          const own = closing.get(part as Id) ?? { open: [], closed: [] };
          closing.set(part as Id, own);
          for (const line of placed) {
            (line.closed ? own.closed : own.open).push(line);
          }
        }
        // A part is what a closed outline cuts out: a straight cut is as thin as a line.
        if (
          box &&
          (box.width < TINY || box.height < TINY) &&
          placed.some((line) => line.closed)
        ) {
          add("tiny", [object.id], centre(box));
        }
      }
      const key = twiceKey(object, process, layer.id);
      const first = seen.get(key);
      if (first) {
        duplicates.push({
          kind: "duplicate",
          key: findingKey("duplicate", [first, object.id]),
          ids: [first, object.id],
          at: boxed(object),
        });
      } else {
        seen.set(key, object.id);
      }
    }
  }
  // What lies on a part that is larger than the bed, such as its engraving and its holes,
  // goes with the part once that is split, so the part alone is named.
  for (const { box, item } of beyond) {
    if (!large.some((part) => liesWithin(box, part))) {
      add(...item);
    }
  }
  // Small parts that fall through the bed, once the user measured its cells.
  if (options.cell) {
    for (const part of fallingParts(document, options.cell)) {
      const { object } = part.sources[0] as { object: Id };
      add("falls-through", [object], part.inside, { size: options.cell });
    }
  }
  // The material of the drawing, once for all that a laser burns of it.
  const material = document.material;
  if (material && lasered.length > 0 && unsafeForLaser(material.name)) {
    add("unsafe-material", lasered, null, { material: material.name }, [
      material.id,
    ]);
  }
  // A hole of the sheet, such as a part cut from it before, or a burn within a part.
  const off = new Set(
    items.flatMap((item) => (item.kind === "off-material" ? item.ids : [])),
  );
  for (const [id, at] of holesUnder(zone ?? [], onZone, document)) {
    if (!off.has(id)) {
      add("off-material", [id], at);
    }
  }
  // Where the first line of an object that stays open ends; a slit in a part is meant so.
  const unclosed = new Map<Id, Line>();
  for (const { open, closed } of closing.values()) {
    for (const line of leftOpen(open, closed)) {
      if (!unclosed.has(line.id)) {
        unclosed.set(line.id, line);
      }
    }
  }
  for (const [id, line] of unclosed) {
    add("open-cut", [id], line.points.at(-1) as Point);
  }
  items.push(...duplicates);
  const duplicated = new Set(duplicates.flatMap((item) => item.ids));
  // Lines that two objects share, other than those of objects that lie on each other.
  for (const spot of keptDoubleLines(following, null)) {
    if (!spot.ids.every((id) => duplicated.has(id))) {
      add("double-line", spot.ids, spot.at);
    }
  }
  // Where the outlines meet, in one pass: those to cut that cross, whatever the layers
  // that they lie on, and the parts that come near each other or an area kept free.
  const areas = reservedOutlines(drawn);
  const met = keptMeetings(
    [...meeting, ...areas.map((line) => ({ ...line, crossable: false }))],
    gap,
  );
  for (const spot of met.crossings) {
    add("crossing", spot.ids, spot.at);
  }
  for (const [finest, lines] of cutting) {
    for (const spot of keptNarrow(lines, finest)) {
      add("too-fine", [spot.id], spot.at, { size: finest });
    }
  }
  // An object that lies on another, whose outlines cross or run along each other, has
  // no webs to measure until that is fixed.
  const onEach = new Set(
    items
      .filter((item) => ON_EACH.includes(item.kind))
      .flatMap((item) => item.ids),
  );
  for (const id of onEach) {
    webbed.delete(id);
  }
  for (const { ids, at } of marksOnCuts(burnt, cutOut)) {
    // One to glue or to place parts by hides once the piece is put together.
    if (!helpsToBuild(document, document.objects[ids[0]] as DrawObject)) {
      add("mark-on-cut", ids, at);
    }
  }
  const thickness = checkThickness(document);
  const sheets = objectSheets(document, thickness);
  const webs = webItems(webbed, thickness, sheets);
  items.push(
    ...webs,
    ...sheetItems(document, thickness, sheets),
    ...assemblyItems(document, thickness),
  );
  // Outlines to cut that cross are parts on each other as well, nearer than any gap.
  const near = [
    ...met.approaches,
    ...met.crossings.map((spot) => ({ ...spot, distance: 0, crossing: true })),
  ];
  // Two holes near each other are a web of their part, not parts too close.
  const thin = new Set(webs.map(({ ids }) => findingKey("too-close", ids)));
  items.push(
    ...partItems(drawn, made, areas, near, cut, gap).filter(
      ({ kind, ids }) =>
        kind !== "too-close" || !thin.has(findingKey(kind, ids)),
    ),
  );
  // What the back of a plate engraves off its blank lands on the sheet round it.
  for (const id of offBlank(document)) {
    add("off-blank", [id], boxed(document.objects[id] as DrawObject));
  }
  // What reaches beyond where the blank of the drawing takes print.
  for (const { id, at } of blankItems(document)) {
    add("blank-area", [id], at);
  }
  // Whether an object lies on a plate that a machine makes.
  const madeOn = (id: string) => (object: DrawObject) => {
    const box = boxOf(object);
    const plate = box
      ? plateAt(document, box.x + box.width / 2, box.y + box.height / 2)
      : 0;
    return boardOf(plate).machine?.id === id;
  };
  // A cup on the X1's attachment: what holds it, and what doesn't work round it.
  for (const { kind, ids, cup, ...more } of rotaryItems(
    document,
    madeOn(X1_ROTARY),
  )) {
    const [first] = ids;
    add(
      kind,
      ids,
      first ? boxed(document.objects[first] as DrawObject) : null,
      more,
      cup ? [cup] : ids,
    );
  }
  for (const { kind, id, size } of wrapItems(document)) {
    add(kind, [id], boxed(document.objects[id] as DrawObject), { size });
  }
  // The tools of the C1, on the plates that it makes.
  for (const item of c1Items(document, madeOn("c1"))) {
    const at = boxed(document.objects[item.ids[0] as Id] as DrawObject);
    add(item.kind, item.ids, item.kind === "iron-on" ? null : at, {
      layer: item.layer,
    });
  }
  // Across the devices of a project made on several, as xTool Studio checks them.
  const known =
    document.assembly?.thickness ?? materialThickness(document, MATERIALS);
  for (const found of deviceFindings(
    document,
    projectSteps(drawn),
    known,
    sheets,
  )) {
    add(
      found.kind,
      found.ids,
      boxed(document.objects[found.ids[0] as Id] as DrawObject),
      {
        machine: deviceName(found.device),
        ...(found.size === undefined ? {} : { size: found.size }),
      },
      [found.step],
    );
  }
  items.push(...later);
  return report(items, drawn);
}

/**
 * How far from the box of a mark the zone keeps off its burn at most, in mm: its margin,
 * and what a photo and a drawing differ by.
 */
const MARK_REACH = 5;

/** How many points of a loop tell whether it goes round a mark of the drawing. */
const LOOP_SAMPLES = 16;

/**
 * Whether a loop of the zone goes round what the drawing itself engraves or prints, shown
 * or not: on a photo taken after that job, black print and an engraving look like burns.
 */
function ownMark(loop: readonly Point[], marks: readonly ObjectBox[]): boolean {
  const every = Math.ceil(loop.length / LOOP_SAMPLES);
  return loop
    .filter((_, at) => at % every === 0)
    .every(([x, y]) =>
      marks.some(
        (mark) =>
          x >= mark.x - MARK_REACH &&
          x <= mark.x + mark.width + MARK_REACH &&
          y >= mark.y - MARK_REACH &&
          y <= mark.y + mark.height + MARK_REACH,
      ),
    );
}

/**
 * The parts to cut that lie over a hole of the zone of the material or over a burn in it,
 * each with a point of the hole's edge: a loop of the zone inside the part, which its own
 * outline never meets. The part is the innermost of the outlines round it; where they
 * are an even number, the loop lies in a hole of the part. What the drawing engraved or
 * printed there before the photo is no hole.
 */
function holesUnder(
  zone: readonly (readonly Point[])[],
  outlines: readonly Line[],
  document: Document,
): Map<Id, Point> {
  const boxes = outlines.map((line) => ({ line, box: boundsOf([line]) }));
  const found = new Map<Id, Point>();
  let marks: ObjectBox[] | undefined;
  for (const loop of zone) {
    const at = loop[0] as Point;
    const around = boxes.filter(
      ({ line, box: [x0, y0, x1, y1] }) =>
        at[0] >= x0 &&
        at[0] <= x1 &&
        at[1] >= y0 &&
        at[1] <= y1 &&
        inZone([line.points], at),
    );
    if (around.length % 2 === 0) {
      continue;
    }
    marks ??= Object.values(document.objects).flatMap((object) => {
      const process = processIn(document, object.id);
      const box =
        process === "cut" || process === "none" ? null : boxOf(object);
      return box ? [box] : [];
    });
    if (ownMark(loop, marks)) {
      continue;
    }
    const size = ([x0, y0, x1, y1]: Bounds) => (x1 - x0) * (y1 - y0);
    const { line } = around.reduce((least, each) =>
      size(each.box) < size(least.box) ? each : least,
    );
    if (!found.has(line.id)) {
      found.set(line.id, at);
    }
  }
  return found;
}

/**
 * The findings of parts over all layers: parts of different groups whose lines cross,
 * parts to cut nearer than the gap that don't lie one in the other, and anything made on,
 * in, around or nearer than the gap to an area kept free.
 */
function partItems(
  drawn: Document,
  made: readonly PartLine[],
  areas: readonly PartLine[],
  near: readonly Approach[],
  cut: ReadonlySet<Id>,
  gap: number,
): Item[] {
  const items: Item[] = [];
  const reserved = new Set(areas.map((line) => line.id));
  const partOf = new Map(made.map((line) => [line.id, line.part]));
  const linesOf = new Map<string, PartLine[]>();
  for (const line of [...made, ...areas]) {
    const lines = linesOf.get(line.part);
    if (lines) {
      lines.push(line);
    } else {
      linesOf.set(line.part, [line]);
    }
  }
  const bounds = new Map(
    [...linesOf].map(([part, lines]) => [part, boundsOf(lines)]),
  );
  const found = new Set<string>();
  // The pairs of parts whose lines cross, which lie on each other in any case.
  const crossed = new Set<string>();
  const once = (item: Item) => {
    if (!found.has(item.key)) {
      found.add(item.key);
      items.push(item);
    }
  };
  const cuts = (id: Id) => cut.has(id);
  // One lies in the material of the other, as a hole or an engraving in a sign does;
  // not where its point lies beyond the box of the other by more than a hair, as it
  // lies in none of its outlines then, which is quicker to tell.
  const within = (one: string, other: string) => {
    const point = (linesOf.get(one) as PartLine[])[0]?.points[0] as Point;
    const [x0, y0, x1, y1] = bounds.get(other) as Bounds;
    const hair = 1e-9 * (1 + Math.abs(x0) + Math.abs(y0) + x1 - x0 + y1 - y0);
    return (
      point[0] >= x0 - hair &&
      point[0] <= x1 + hair &&
      point[1] >= y0 - hair &&
      point[1] <= y1 + hair &&
      inMaterial(linesOf.get(other) as PartLine[], point)
    );
  };
  for (const approach of near) {
    const [a, b] = approach.ids;
    const area = reserved.has(a) ? a : reserved.has(b) ? b : null;
    if (area !== null) {
      const object = area === a ? b : a;
      if (!reserved.has(object)) {
        const part = partOf.get(object) as string;
        once({
          kind: "reserved",
          key: findingKey("reserved", [part, area]),
          ids: [object, area],
          at: approach.at,
          size: gap,
        });
      }
      continue;
    }
    const parts = [partOf.get(a) as string, partOf.get(b) as string];
    if (approach.crossing) {
      crossed.add(findingKey("overlap", parts));
      // Two outlines to cut that cross are a crossing already.
      if (!(cuts(a) && cuts(b))) {
        once({
          kind: "overlap",
          key: findingKey("overlap", parts),
          ids: approach.ids,
          at: approach.at,
        });
      }
    } else if (
      cuts(a) &&
      cuts(b) &&
      approach.distance >= SAME_LINE &&
      !within(parts[0] as string, parts[1] as string) &&
      !within(parts[1] as string, parts[0] as string)
    ) {
      once({
        kind: "too-close",
        key: findingKey("too-close", parts),
        ids: approach.ids,
        at: approach.at,
        size: gap,
      });
    }
  }
  // What lies wholly inside an area kept free, or wholly around one.
  for (const area of reserved) {
    const room = linesOf.get(area) as PartLine[];
    for (const [part, lines] of linesOf) {
      if (
        reserved.has(part) ||
        !boxesMeet(bounds.get(part) as Bounds, bounds.get(area) as Bounds) ||
        found.has(findingKey("reserved", [part, area]))
      ) {
        continue;
      }
      const first = (lines[0] as PartLine).points[0] as Point;
      const inside = inMaterial(room, first);
      if (inside || inMaterial(lines, room[0]?.points[0] as Point)) {
        once({
          kind: "reserved",
          key: findingKey("reserved", [part, area]),
          ids: [(lines[0] as PartLine).id, area],
          at: inside ? first : (room[0]?.points[0] as Point),
          size: gap,
        });
      }
    }
  }
  // A group that lies wholly on another one, as a part laid on a part; a hole or an
  // engraving of no group in a part is the part's own.
  const groups = [...linesOf.keys()].filter(
    (part) => drawn.groups?.[part] !== undefined,
  );
  for (const [one, other] of meetingPairs(groups, bounds)) {
    const key = findingKey("overlap", [one, other]);
    if (crossed.has(key)) {
      continue;
    }
    const inner = within(one, other) ? one : within(other, one) ? other : null;
    if (inner !== null) {
      const line = (linesOf.get(inner) as PartLine[])[0] as PartLine;
      const outer = (
        linesOf.get(inner === one ? other : one) as PartLine[]
      )[0] as PartLine;
      once({
        kind: "overlap",
        key,
        ids: [line.id, outer.id],
        at: line.points[0] as Point,
      });
    }
  }
  return items;
}

/** The outlines to cut of an object between which webs of material stay, the kerf of its layer and its group. */
interface WebObject {
  readonly lines: readonly Line[];
  readonly kerf: number;
  readonly group: Id | null;
}

/** The kinds of findings of objects that lie on each other. */
const ON_EACH: readonly FindingKind[] = [
  "duplicate",
  "double-line",
  "crossing",
];

/**
 * The webs of material between the cuts of a part narrower than webWidth for the
 * thickness of their part and the kerfs of their objects, the narrowest place of each pair of objects:
 * between a hole and the edge of its part, or between two holes. A web narrower than the
 * kerf is too fine already, and the outlines of two groups or two parts share none.
 */
function webItems(
  objects: ReadonlyMap<Id, WebObject>,
  thickness: number,
  sheets: ReadonlyMap<Id, number>,
): Item[] {
  if (objects.size === 0) {
    return [];
  }
  // The search goes as wide as the widest web of any layer, each pair to its own.
  const widest = webWidth(
    [...sheets.values()].reduce(
      (most, sheet) => Math.max(most, sheet),
      thickness,
    ),
    [...objects.values()].reduce((most, each) => Math.max(most, each.kerf), 0),
  );
  return keptWebs(
    [...objects.values()].flatMap((each) => each.lines),
    widest,
  ).flatMap((spot): Item[] => {
    const [one, two] = spot.ids.map((id) => objects.get(id) as WebObject) as [
      WebObject,
      WebObject,
    ];
    const kerf = Math.max(one.kerf, two.kerf);
    const least = webWidth(sheets.get(spot.ids[0]) ?? thickness, kerf);
    return spot.width >= least ||
      spot.width < kerf ||
      (one.group !== null && two.group !== null && one.group !== two.group)
      ? []
      : [
          {
            kind: "thin-web",
            key: findingKey("thin-web", spot.ids),
            ids: [...new Set(spot.ids)],
            at: spot.at,
            size: least,
          },
        ];
  });
}

/**
 * The parts of another sheet than the material that the laser cuts by the same values as
 * parts of another thickness: a base of 5 mm on the layer of its walls of 3 mm, or on
 * one with the same power and speed, as a material sets them for every layer, doesn't
 * come out of its sheet. One on a layer with values of its own is left alone.
 */
function sheetItems(
  document: Document,
  thickness: number,
  sheets: ReadonlyMap<Id, number>,
): Item[] {
  if (sheets.size === 0) {
    return [];
  }
  const layers = layerOfObjects(document);
  const outlines = solidParts(document).map((part) => {
    const id = (part.sources[0] as { object: Id }).object;
    const layer = layers.get(id) as Layer;
    return {
      id,
      layer: layer.id,
      values: JSON.stringify([layer.laser, layer.module, layer.c1]),
      thickness: sheets.get(id) ?? thickness,
      box: part.box,
    };
  });
  const cut = new Map<string, Set<number>>();
  for (const { values, thickness } of outlines) {
    cut.set(values, (cut.get(values) ?? new Set()).add(thickness));
  }
  const items = outlines.flatMap(({ id, layer, values, thickness, box }) =>
    sheets.has(id) && (cut.get(values) as Set<number>).size > 1
      ? [
          {
            kind: "other-sheet" as const,
            key: findingKey("other-sheet", [id]),
            ids: [id],
            at: centre(box),
            layer,
            size: thickness,
          },
        ]
      : [],
  );
  // An object that gives several parts counts once.
  return [...new Map(items.map((item) => [item.key, item])).values()];
}

/**
 * What the assembly that place_parts placed shows, on the parts as it places them; none
 * without an assembly. The holes and the slots open at an edge that don't fit the part
 * in them: where it is larger, how far it reaches into the material, in mm to a tenth; where it
 * is loose in it, how much of the hole it fills, in %. Each names the object of the hole
 * and that of the outline of the part through it. The slots wider than the board in them
 * and the gaps wider than their fingers, by how much, and the fingers wider than their
 * gaps, as solid/slot-play.ts measures them. And the marks that the assembled
 * piece hides or shows the wrong way, as solid/mark-check.ts finds them: each names the
 * mark and the outline of its part, and of the part that covers it, with how much it
 * covers in %, or how far to turn the mark, in degrees clockwise.
 */
function assemblyItems(document: Document, thickness: number): Item[] {
  if (Object.keys(document.assembly?.parts ?? {}).length === 0) {
    return [];
  }
  const placed = buildParts(solidParts(document), document.assembly, thickness);
  const boards = slotBoards(placed, thickness);
  // The outline of the part first, which an open slot (OPEN_SLOT) is in.
  const idsOf = (part: ChosenPart, hole: number, pin: ChosenPart) => [
    (part.part.sources[hole + 1] as { object: Id }).object,
    (pin.part.sources[0] as { object: Id }).object,
  ];
  // The width of a slot and of the board that stands in it, which the fix goes by.
  const slotsOf = (board: SlotBoard) =>
    board.kind === "slot"
      ? { slots: { from: hundredth(board.width), to: board.takes } }
      : {};
  const tightAt = new Set<string>();
  const pins = pinFits(placed, thickness, document).flatMap(
    ({ fit, tight, loose }): Item[] => {
      if (!(tight || loose)) {
        return [];
      }
      const kind = tight ? "pin-tight" : "pin-loose";
      const ids = idsOf(fit.part, fit.hole, fit.pin);
      const board = boards.find(
        (each) =>
          each.part === fit.part &&
          each.hole === fit.hole &&
          each.board === fit.pin &&
          Math.hypot(each.at[0] - fit.at[0], each.at[1] - fit.at[1]) < 0.5,
      );
      if (tight) {
        tightAt.add(findingKey(kind, ids));
      }
      return [
        {
          kind,
          key: findingKey(kind, ids),
          ids: [...new Set(ids)],
          at: fit.at,
          size: tight
            ? Math.round(fit.reach * 10) / 10
            : Math.round(fit.filled * 100),
          ...(board ? slotsOf(board) : {}),
        },
      ];
    },
  );
  const slots = boards.flatMap((board): Item[] => {
    const play = slotPlay(board);
    const kerfs =
      (ownKerf(board.part, document) + ownKerf(board.board, document)) / 2;
    const tight = board.reach > PIN_TOLERANCE + kerfs;
    const kind = tight ? "pin-tight" : "slot-loose";
    const ids = idsOf(board.part, board.hole, board.board);
    // A pair that a hole or a slot told of already counts once.
    return (tight && !tightAt.has(findingKey(kind, ids))) ||
      (!tight && play > 0)
      ? [
          {
            kind,
            key: findingKey(kind, ids),
            ids: [...new Set(ids)],
            at: board.at,
            size: tenth(tight ? board.reach : play),
            ...slotsOf(board),
          },
        ]
      : [];
  });
  const marks = markProblems(document, placed, thickness).map(
    (problem): Item => {
      const ids = [
        problem.mark,
        problem.part,
        ...(problem.by === undefined ? [] : [problem.by]),
      ];
      const size = problem.share ?? problem.turn;
      return {
        kind: problem.kind,
        key: findingKey(problem.kind, ids),
        ids,
        at: problem.at,
        ...(size === undefined ? {} : { size }),
      };
    },
  );
  return [...pins, ...slots, ...marks];
}

/** How near two lines lie, in mm, to count as touching rather than as too close. */
const SAME_LINE = 0.02;

/**
 * How near a finding lies to the place of one of its kind that was let stand, in mm,
 * to stand as well: a path drawn again where it was, or a little off, as a cut line
 * that a tool draws anew around the same print, lies within it.
 */
export const PLACE_TOLERANCE = 2;

/**
 * Tells whether a finding of a kind at a point lies where one of its kind stood, among
 * these places: sorted into cells as wide as the tolerance, so that thousands of
 * findings are held against thousands of places at once.
 */
export function standsAmong(
  places: readonly AcceptedPlace[],
): (kind: string, point: Point) => boolean {
  const cells = new Map<string, AcceptedPlace[]>();
  const cellOf = (value: number) => Math.floor(value / PLACE_TOLERANCE);
  for (const place of places) {
    const key = `${place.kind} ${cellOf(place.x)} ${cellOf(place.y)}`;
    const cell = cells.get(key);
    if (cell) {
      cell.push(place);
    } else {
      cells.set(key, [place]);
    }
  }
  const beside = [-1, 0, 1];
  return (kind, [x, y]) =>
    beside.some((right) =>
      beside.some((down) =>
        cells
          .get(`${kind} ${cellOf(x) + right} ${cellOf(y) + down}`)
          ?.some(
            (place) => Math.hypot(place.x - x, place.y - y) <= PLACE_TOLERANCE,
          ),
      ),
    );
}

/**
 * The items put together into findings, a finding for each kind, layer, process and
 * width, apart for what came with a file, and apart for what the user or the agent let
 * stand; each in the order of the kinds, the errors first.
 */
function report(items: readonly Item[], drawn: Document): CheckReport {
  const accepted = new Set(drawn.check?.accepted ?? []);
  const source = new Set(drawn.check?.source ?? []);
  const stood = standsAmong(drawn.check?.places ?? []);
  // Let stand by its key, or by a finding of its kind that stood where it lies.
  const stands = (item: Item) =>
    accepted.has(item.key) || (item.at !== null && stood(item.kind, item.at));
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const from = source.has(item.key) && SOURCE_KINDS.includes(item.kind);
    const group = [
      stands(item) ? "accepted" : "open",
      item.kind,
      item.layer ?? "",
      item.process ?? "",
      // The slots of one width and one board, which one fix brings together.
      `${item.size ?? ""} ${item.slots?.from ?? ""} ${item.slots?.to ?? ""}`,
      from ? "source" : "",
    ].join("\n");
    const alike = groups.get(group);
    if (alike) {
      alike.push(item);
    } else {
      groups.set(group, [item]);
    }
  }
  const findings: Finding[] = [];
  const kept: Finding[] = [];
  for (const [group, each] of groups) {
    const [state, , , , , from] = group.split("\n");
    const first = each[0] as Item;
    const places = each.map((item): Place => {
      const [x, y] = item.at ?? [];
      return {
        key: item.key,
        ids: item.ids,
        ...(x !== undefined && y !== undefined
          ? { x: tenth(x), y: tenth(y) }
          : {}),
      };
    });
    const finding: Finding = {
      kind: first.kind,
      severity: SEVERITY[first.kind],
      ids: [...new Set(each.flatMap((item) => item.ids))],
      ...(first.layer ? { layer: first.layer } : {}),
      ...(first.machine ? { machine: first.machine } : {}),
      ...(first.process ? { process: first.process } : {}),
      ...(first.material ? { material: first.material } : {}),
      ...(first.size !== undefined ? { size: first.size } : {}),
      ...(first.slots ? { slots: first.slots } : {}),
      places,
      ...(from ? { source: true as const } : {}),
    };
    (state === "accepted" ? kept : findings).push(finding);
  }
  // The notes of layers keep the order of the layers.
  const order = (finding: Finding) =>
    finding.severity === "info"
      ? 200
      : ["error", "warning"].indexOf(finding.severity) * 100 +
        FINDINGS.indexOf(finding.kind);
  const sorted = (list: Finding[]) =>
    list
      .map((finding, at) => ({ finding, at }))
      .sort((a, b) => order(a.finding) - order(b.finding) || a.at - b.at)
      .map(({ finding }) => finding);
  return { findings: sorted(findings), accepted: sorted(kept) };
}

/**
 * The keys of the findings that a file or a template brings with it, as it is put in:
 * those of its own shapes among the objects that it added, as the check finds them in
 * the document after it, without the rest of the drawing. Shapes on a layer without a
 * process are judged as they would be cut, and those on one that scores as well, as the
 * user may choose to cut them: the marks are there then.
 */
export function sourceKeys(
  after: Document,
  added: readonly Id[],
  own: readonly Machine[] = [],
): string[] {
  if (added.length === 0) {
    return [];
  }
  const alone = withOnly(after, added);
  const keysAsCut = (cut: readonly Process[]) =>
    checkReport(
      {
        ...alone,
        layers: alone.layers.map((layer) =>
          cut.includes(layer.process)
            ? { ...layer, process: "cut" as const }
            : layer,
        ),
        check: {},
      },
      own,
    )
      .findings.filter((finding) => SOURCE_KINDS.includes(finding.kind))
      .flatMap((finding) => finding.places.map((place) => place.key));
  const keys = keysAsCut(["none"]);
  return alone.layers.some(
    (layer) => layer.process === "score" && layer.objects.length > 0,
  )
    ? [...new Set([...keys, ...keysAsCut(["none", "score"])])]
    : keys;
}

/**
 * The head of a PNG alone, as many pixels wide and high as a picture, so that the
 * check still knows how sharp it is without its pixels; none where it can't be read.
 */
export function sizeOnly(src: string): string {
  const size = srcPixels(src, pictureSize);
  if (!size) {
    return "";
  }
  const head = new Uint8Array(24);
  head.set([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48,
    0x44, 0x52,
  ]);
  const view = new DataView(head.buffer);
  view.setUint32(16, size.width);
  view.setUint32(20, size.height);
  return `data:image/png;base64,${btoa(String.fromCharCode(...head))}`;
}

/**
 * The pictures as the check reads them, by the picture, which stays the same value as
 * long as it is unchanged: reading the size of each picture from its pixels took a
 * drawing of forty pictures of 500 PPI a second for each check.
 */
const leanPictures = new WeakMap<Picture, LeanPicture>();

/** A picture without its pixels, with a head of a PNG of their size in their place. */
function leanPicture(object: Picture): LeanPicture {
  const known = leanPictures.get(object);
  if (known) {
    return known;
  }
  const { original: _original, ...picture } = object;
  const size = sizeOnly(object.original ?? object.src);
  const lean: LeanPicture = {
    ...picture,
    pixels: pixelsKey(object.src),
    // As a JPEG where its pixels can't be turned for transfer paper, which the check
    // tells of; the head says its size in either.
    src: mirrorable(object.src) ? size : size.replace("/png;", "/jpeg;"),
    // Whether it keeps 500 pixels per inch, without its pixels.
    ...(object.unscaled ? { unscaled: sizeOnly(object.unscaled) } : {}),
  };
  leanPictures.set(object, lean);
  return lean;
}

/**
 * The document as the check reads it: without the pixels of its pictures, its photo
 * of the bed and its fonts, which the check never looks at and which would only be
 * copied to the worker that checks it.
 */
export function leanDocument(document: Document): Document {
  const objects: Record<string, DrawObject> = {};
  for (const id of Object.keys(document.objects)) {
    const object = document.objects[id] as DrawObject;
    objects[id] = object.kind === "image" ? leanPicture(object) : object;
  }
  const { fonts: _fonts, ...rest } = document;
  return {
    ...rest,
    objects,
    ...(document.bed ? { bed: { ...document.bed, photo: undefined } } : {}),
  };
}

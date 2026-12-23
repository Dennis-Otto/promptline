/**
 * How much room the slots of the assembled parts leave the boards that stand in them, and
 * the gaps between the fingers of an edge the fingers of the other part: a kit drawn for
 * plywood of 4 mm and cut of one of 3 mm goes together, but wobbles in every joint. The
 * fit of the holes and the slots that are too narrow is in fit.ts. Each is measured
 * where the parts lie, as the check says it: a slot between its walls, a finger along the
 * edge, from the middle of its gap. Plain functions, so that the check and the tests take
 * the same.
 */
import {
  type Frame,
  frameOf,
  thickOf,
  type Vector,
  worldPoint,
} from "../document/assembly.ts";
import type { Point } from "../document/path-data.ts";
import type { ChosenPart } from "./build.ts";
import { featuresOf, step2 } from "./features.ts";
import { boxesHolding, OPEN_SLOT, sheetsOf, within } from "./fit.ts";
import { holeShape } from "./moves.ts";
import { placedBox } from "./parts.ts";

/**
 * How much wider than the board in it a slot is, or than the finger in it a gap, to count
 * as loose, in mm: more than any play that a fit is drawn with, as the 0.2 mm on each
 * side of what turns or slides in a kit of add_mechanism.
 */
export const SLOT_LOOSE = 0.5;

/** The widest slot that a board still stands in as one of its joints, by how thick it is; a wider opening is a window. */
const WIDEST = 1.6;

/** The share of a gap that a finger fills at least to be the finger of the gap. */
const FINGER_LEAST = 0.6;

/** How nearly parallel the way across a slot and the way through its board are, as the cosine of 8°. */
const SQUARE = Math.cos((8 * Math.PI) / 180);

/** How far apart the points along a finger lie that tell where it ends, in mm. */
const FINGER_STEP = 0.05;

/** A slot with the board that stands in it, or a gap between fingers with the finger in it. */
export interface SlotBoard {
  readonly kind: "slot" | "finger";
  /** The part with the slot or the gap. */
  readonly part: ChosenPart;
  /** The hole that the slot is, by its place among the holes of the part; OPEN_SLOT in its outline. */
  readonly hole: number;
  /** The part in it. */
  readonly board: ChosenPart;
  /** How wide the slot or the gap is, and how thick the board or how wide the finger in it, in mm. */
  readonly width: number;
  readonly takes: number;
  /** How far the finger reaches into the material beside its gap, in mm; 0 for a board, whose reach holeFits measures. */
  readonly reach: number;
  /** The middle of it on its plate, in mm on the artboard. */
  readonly at: Point;
}

/** A slot or a gap of a part on its plate: its middle, the way across it, and how wide it is. */
interface Opening {
  readonly kind: SlotBoard["kind"];
  readonly hole: number;
  readonly at: Point;
  readonly across: Point;
  readonly width: number;
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The slots and the gaps of a part that a board of the thicknesses may stand in, wide ones too. */
function openingsOf(chosen: ChosenPart, sheets: readonly number[]): Opening[] {
  const { part } = chosen;
  const fromHoles = part.holeLines.flatMap((line, hole): Opening[] => {
    const shape = holeShape(line);
    return shape?.kind === "slot"
      ? [
          {
            kind: "slot",
            hole,
            at: shape.centre,
            across: [-shape.along[1], shape.along[0]],
            width: shape.width,
          },
        ]
      : [];
  });
  // As wide slots as count, which the search for the joints leaves out.
  const wide = sheets.map((sheet) => sheet * (1 + (WIDEST - 1) / 2));
  const fromEdges = featuresOf(part, ...sheets, ...wide).flatMap(
    (feature): Opening[] => {
      if (feature.kind === "notch") {
        const { mouth, into, depth, width } = feature;
        return [
          {
            kind: "slot",
            hole: OPEN_SLOT,
            at: step2(mouth, into, depth / 2),
            across: [-into[1], into[0]],
            width,
          },
        ];
      }
      return feature.kind === "socket"
        ? [
            {
              kind: "finger",
              hole: OPEN_SLOT,
              at: feature.centre,
              across: feature.along,
              width: feature.length,
            },
          ]
        : [];
    },
  );
  return [...fromHoles, ...fromEdges];
}

/** Each slot of the placed parts with the board that stands in it, and each gap in an edge with its finger. */
export function slotBoards(
  placed: readonly ChosenPart[],
  thickness: number,
): SlotBoard[] {
  const frames = placed.map((each) => frameOf(each.placement));
  const holding = boxesHolding(
    placed.map((each) => placedBox(each.part, each.placement, thickness)),
  );
  const sheets = sheetsOf(placed, thickness);
  return placed.flatMap((part, index) =>
    openingsOf(part, sheets).flatMap((opening): SlotBoard[] => {
      const frame = frames[index] as Frame;
      const { box } = part.part;
      const world = ([x, y]: Point) =>
        worldPoint(
          frame,
          [x - box.x, y - box.y],
          thickOf(part.placement, thickness) / 2,
        );
      const holds = (at: number, point: Point) =>
        within(
          placed[at] as ChosenPart,
          frames[at] as Frame,
          thickness,
          world(point),
        );
      const middle = world(opening.at);
      const at = holding(middle).find(
        (each) => each !== index && holds(each, opening.at),
      );
      if (at === undefined) {
        return [];
      }
      const board = placed[at] as ChosenPart;
      const { normal } = frames[at] as Frame;
      const beside = world(step2(opening.at, opening.across, 1));
      const way: Vector = [
        beside[0] - middle[0],
        beside[1] - middle[1],
        beside[2] - middle[2],
      ];
      const through = Math.abs(dot(way, normal));
      const found = {
        kind: opening.kind,
        part,
        hole: opening.hole,
        board,
        width: opening.width,
        at: opening.at,
      };
      if (opening.kind === "slot") {
        // The board stands across the slot, so that its thickness fills it.
        const takes = thickOf(board.placement, thickness);
        return through >= SQUARE && opening.width <= WIDEST * takes
          ? [{ ...found, takes, reach: 0 }]
          : [];
      }
      // The finger lies along the edge: how far it goes each way from the middle.
      const [one, other] = [1, -1].map((side) => {
        let length = 0;
        while (
          length < 1.5 * opening.width &&
          holds(
            at,
            step2(opening.at, opening.across, side * (length + FINGER_STEP)),
          )
        ) {
          length += FINGER_STEP;
        }
        return length;
      }) as [number, number];
      const takes = one + other;
      const half = opening.width / 2;
      // A board that runs on past its gap on either side only lies along the edge.
      return through < 1 - SQUARE &&
        takes >= FINGER_LEAST * opening.width &&
        Math.max(one, other) < 1.5 * opening.width
        ? [
            {
              ...found,
              takes: Math.round(takes * 100) / 100,
              reach: Math.max(
                0,
                Math.round((Math.max(one, other) - half) * 100) / 100,
              ),
            },
          ]
        : [];
    }),
  );
}

/** How much wider a slot or a gap is than what stands in it, in mm, where that counts as loose; 0 where it fits. */
export function slotPlay({
  width,
  takes,
}: Pick<SlotBoard, "width" | "takes">): number {
  const play = width - takes;
  return play > SLOT_LOOSE + 1e-6 ? play : 0;
}

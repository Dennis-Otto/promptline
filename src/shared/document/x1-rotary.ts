/**
 * The X1 round a cup, on its rotary attachment RA3: how the design lies on xTool Studio's
 * canvas for it, what a project of xTool Studio says of the cup, on which module the X1
 * engraves there, and what the check finds.
 *
 * The artboard shows the cup upright, as for the O1. The X1's attachment holds it lying,
 * its motor at the left, so that xTool Studio's canvas has the length of the cup from
 * left to right and the way round it from top to bottom: the export turns the design by
 * 90° and the import turns it back. The numbers are those of xTool Studio 1.11 for the
 * X1 (its extension JS001), read from its files; no X1 ran a job of it yet.
 * docs/decisions/0709-a-cup-stands-upright-for-the-x1-too.md
 */
import { type CupEnd, cupOf, X1_DIAMETERS, X1_HOLD, X1_ROTARY } from "./cup.ts";
import type { LaserModule, ProcessModules } from "./materials.ts";
import type {
  Artboard,
  Cup,
  Document,
  DrawObject,
  Id,
  Matrix,
  Process,
} from "./model.ts";

/**
 * The modes of the X1's canvas round a cup, as a project of xTool Studio names them: one
 * for the chuck and one for the rollers, which its window shows as one mode of two kinds.
 */
export const CHUCK_MODE = "LASER_CYLINDER_CATCH";
export const ROLLER_MODE = "LASER_CYLINDER_ROLLER";

/** The mode of both, as an older project of xTool Studio names it, the kind in its data. */
const CYLINDER_MODE = "LASER_CYLINDER";

/**
 * Where the object begins on xTool Studio's canvas, in mm from its left edge, until it
 * has measured it: the marks of the attachment's axis at 73 mm and the jaws or the ends
 * of the rollers 52.5 mm after them; and how far the jaws reach over an object that they
 * grip from outside, where the laser stays off.
 */
const OBJECT_START = 73 + 52.5;
const JAWS_OVER = 15;

/**
 * The diameters that the RA3 holds, in mm, as xTool gives them: the chuck's jaws from
 * outside, from 95 mm with the extensions of the jaws, and the rollers in their three
 * places together.
 */
export const HELD_BY_JAWS = [5, 130] as const;
export const HELD_BY_ROLLERS = [5, 100] as const;

const round = (value: number) => Math.round(value * 100) / 100;

/** How far round the cup is at its widest end, in mm. */
function wayRound(cup: Cup): number {
  return Math.PI * Math.max(cup.top, cup.bottom);
}

/** The mode of xTool Studio's canvas for a cup, by what holds it. */
export function rotaryMode(artboard: Artboard): string {
  return cupOf(artboard).grip === "rollers" ? ROLLER_MODE : CHUCK_MODE;
}

/**
 * What the mode says of a cup: the automatic mode of the RA3, in which xTool Studio
 * measures the cup before anything else; which side the jaws grip; and the diameter and
 * the way round, which its manual mode asks for. xTool Studio fills in all the rest, as it
 * does for a new canvas.
 */
export function rotaryData(artboard: Artboard): Record<string, unknown> {
  const cup = cupOf(artboard);
  const across = Math.max(cup.top, cup.bottom);
  return {
    rotaryAttachmentModel: "ra3",
    ...(cup.grip === "rollers"
      ? {}
      : {
          rotaryAttachmentGripMode:
            cup.grip === "inside" ? "internal" : "external",
        }),
    diameter: round(across),
    // To a tenth, as xTool Studio reckons one from the other.
    perimeter: Math.round(wayRound(cup) * 10) / 10,
  };
}

/** Whether a mode of xTool Studio's canvas is one of the X1 round a cup. */
export function isRotaryMode(mode: unknown): boolean {
  return [CHUCK_MODE, ROLLER_MODE, CYLINDER_MODE].includes(String(mode));
}

/** A number of mm that a cup can be across, or null. */
function acrossOf(value: unknown): number | null {
  const [low, high] = X1_DIAMETERS;
  return typeof value === "number" && value >= low && value <= high
    ? round(value)
    : null;
}

/** How round xTool Studio draws a cup, in mm, that it hasn't measured yet. */
const UNMEASURED = 80;

/**
 * The cup of a project of xTool Studio by the mode of its canvas and its data: as round
 * as xTool Studio measured it or the user typed it, else as it draws one until then;
 * straight, as the project keeps no more, and its top at the motor.
 */
export function readRotary(
  mode: unknown,
  data: Readonly<Record<string, unknown>>,
): Cup {
  const {
    perimeter,
    diameter,
    rotaryAttachmentType,
    rotaryAttachmentGripMode,
  } = data;
  const across =
    acrossOf(diameter) ??
    acrossOf(typeof perimeter === "number" ? perimeter / Math.PI : null) ??
    UNMEASURED;
  // The older mode of both kinds stands for the rollers unless its data says the chuck.
  const rollers =
    mode === ROLLER_MODE ||
    (mode === CYLINDER_MODE && rotaryAttachmentType !== "catch");
  return {
    top: across,
    bottom: across,
    handle: 0,
    grip: rollers
      ? "rollers"
      : rotaryAttachmentGripMode === "internal"
        ? "inside"
        : "outside",
    motorEnd: X1_HOLD.motorEnd,
  };
}

/** Where the design begins on xTool Studio's canvas, by what holds the cup: after the jaws that grip it from outside. */
function startOf(cup: Cup): number {
  return OBJECT_START + (cup.grip === "outside" ? JAWS_OVER : 0);
}

/**
 * The way from the artboard to xTool Studio's canvas: the design turned so that the end
 * of the cup at the motor lies at the left, from where the attachment leaves the cup
 * free; and round the cup so that the middle of the artboard lies on top as the job
 * begins, half the way round, where xTool Studio draws the axis, and its two sides meet
 * below, or on both sides of a handle.
 */
export function rotaryFrame(artboard: Artboard): Matrix {
  const cup = cupOf(artboard);
  const left = startOf(cup);
  const middle = wayRound(cup) / 2;
  const { width, height } = artboard;
  return cup.motorEnd === "bottom"
    ? [0, 1, -1, 0, left + height, middle - width / 2]
    : [0, -1, 1, 0, left, middle + width / 2];
}

/** The way back from xTool Studio's canvas to the artboard, its top at the motor. */
export function rotaryUnframe(cup: Cup): Matrix {
  return [0, 1, -1, 0, wayRound(cup), -startOf(cup)];
}

/** The module of the X1 that engraves on the rollers where nothing says another, as in xTool Studio. */
const ROLLER_MODULE: LaserModule = "20@blue";

/** The module that doesn't reach a cup on the rollers. */
const CO2: LaserModule = "55@co2";

/** Whether the X1 turns the cup on its rollers, which its CO2 module doesn't work with. */
export function onRollers(artboard: Artboard): boolean {
  return artboard.machine === X1_ROTARY && cupOf(artboard).grip === "rollers";
}

/**
 * The modules that run the layers of a drawing where they name none: those of the
 * settings, and on the rollers the diode in place of the CO2, which doesn't work there,
 * as xTool Studio takes it.
 */
export function modulesOn(
  artboard: Artboard | undefined,
  modules: ProcessModules,
): ProcessModules {
  if (!(artboard && onRollers(artboard))) {
    return modules;
  }
  const works = (module: LaserModule) =>
    module === CO2 ? ROLLER_MODULE : module;
  return {
    cut: works(modules.cut),
    score: works(modules.score),
    engrave: works(modules.engrave),
  };
}

/** The kinds of what the check finds about a cup on the X1's attachment. */
export type RotaryFindingKind =
  "rotary-size" | "rotary-taper" | "rotary-co2" | "rotary-line";

/** What the X1 does round a cup: a cut, which it doesn't, the check names as the machine doesn't offer it. */
const ENGRAVES: ReadonlySet<Process> = new Set([
  "score",
  "engrave-vector",
  "engrave-raster",
]);

/**
 * One thing that the check finds: its kind, its objects, the layer or the size that it is
 * about, and of the cup itself, which is no object, the cup by its diameters, so that it
 * stands for that cup alone where the user or the agent lets it stand.
 */
export interface RotaryItem {
  readonly kind: RotaryFindingKind;
  readonly ids: readonly Id[];
  readonly layer?: Id;
  readonly size?: number;
  readonly cup?: string;
}

/** What the key of a finding says of a cup, such as cup-86.9-67.1. */
const CUP_KEY = /^cup-[\d.]+-[\d.]+$/;

/** Whether the part of a key of a finding names the cup that the artboard of the X1 is round. */
export function namesCup(document: Document, part: string): boolean {
  return document.artboard.machine === X1_ROTARY && CUP_KEY.test(part);
}

/**
 * What the check finds about a cup on the X1's attachment, for the objects that `onCup`
 * says it engraves: an end of the cup that the attachment doesn't hold, too thin or too
 * thick; and on the rollers a cup that tapers, a layer of the CO2 module, which doesn't
 * work there, and lines, which xTool Studio advises the chuck for.
 */
export function rotaryItems(
  document: Document,
  onCup: (object: DrawObject) => boolean,
): RotaryItem[] {
  const { artboard } = document;
  if (artboard.machine !== X1_ROTARY) {
    return [];
  }
  const cup = cupOf(artboard);
  const rollers = cup.grip === "rollers";
  const [least, most] = rollers ? HELD_BY_ROLLERS : HELD_BY_JAWS;
  // The rollers carry both ends, the jaws grip the one at the motor; how wide it is
  // inside, where they grip from there, nobody knows.
  const held = rollers
    ? [cup.top, cup.bottom]
    : cup.grip === "outside"
      ? [cup[cup.motorEnd as CupEnd]]
      : [];
  const off = held.find((across) => across < least || across > most);
  const named = `cup-${cup.top}-${cup.bottom}`;
  const items: RotaryItem[] =
    off === undefined
      ? []
      : [{ kind: "rotary-size", ids: [], size: off, cup: named }];
  if (!rollers) {
    return items;
  }
  if (cup.top !== cup.bottom) {
    items.push({ kind: "rotary-taper", ids: [], cup: named });
  }
  for (const layer of document.layers.filter((each) => each.visible)) {
    const processOf = (object: DrawObject) => object.process ?? layer.process;
    const objects = layer.objects
      .map((id) => document.objects[id] as DrawObject)
      .filter((object) => ENGRAVES.has(processOf(object)) && onCup(object));
    const ids = objects.map((object) => object.id);
    if (layer.module === CO2 && ids.length > 0) {
      items.push({ kind: "rotary-co2", ids, layer: layer.id });
    }
    const lines = objects
      .filter((object) => processOf(object) === "score")
      .map((object) => object.id);
    if (lines.length > 0) {
      items.push({ kind: "rotary-line", ids: lines });
    }
  }
  return items;
}

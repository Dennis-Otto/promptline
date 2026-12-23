/**
 * The sheet of the user's xTool devices. On top, the list of the X1 and the C1: each
 * paired or not, its working area and address, a check where the drawing is set up for
 * it, and a button that removes its pairing. A device chosen in the list sets the
 * artboard to its working area, as one step. Pairing a device searches the network for
 * both. Below the list, what the device chosen does, as a calm list of buttons, each
 * with a short tooltip and a small "?" that opens its explanation: for the X1, the
 * camera, the material of the drawing in the same picker as the layers panel, and its
 * thickness; then the photo, the photo with its height, the design onto the material,
 * the height, the detail photo and the alignment of the camera; for the C1, its last
 * scan of the mat. For both, whether the canvas shows the picture and the project
 * keeps it. Plain functions, so that the tests run them without a page; index.ts wires
 * them to the DOM and to the calls of the main process.
 */
import {
  ArrowDownToDot,
  Camera,
  Check,
  CircleQuestionMark,
  Crosshair,
  Focus,
  Grid2x2,
  type IconNode,
  LayoutGrid,
  ListChecks,
  LocateFixed,
  Plus,
  Printer,
  Puzzle,
  RectangleHorizontal,
  ScanLine,
  ScanSearch,
  Scissors,
  SquareDashed,
  Stamp,
  Target,
  Trash2,
  Video,
  ZoomIn,
} from "lucide";
import type { FoundLaser } from "../main/x1/discovery.ts";
import type {
  LaserAnswer,
  MeasuredHeights,
  MeasuredShot,
  MosaicShot,
  Shot,
} from "../main/x1/ipc.ts";
import type { Alignment, LaserStatus } from "../main/x1/laser.ts";
import type { LaserProblem } from "../main/x1/link.ts";
import { type Area, mosaicArea } from "../shared/camera/mosaic.ts";
import type { MaterialGuess } from "../shared/camera/recognise.ts";
import type { ScanProgress } from "../shared/device-scan.ts";
import type { DeviceMark, MarkStates } from "../shared/device-tests.ts";
import {
  BED_CAMERAS,
  BED_SHOWN,
  type Bed,
  type BedCamera,
  type BedSource,
  type BedView,
  bedFound,
  meanHeight,
  type Point,
} from "../shared/document/bed.ts";
import { CRYSTAL_MACHINE, isCrystal } from "../shared/document/crystal.ts";
import { X1_ROTARY } from "../shared/document/cup.ts";
import { isO1, MACHINES, type Machine } from "../shared/document/machines.ts";
import type { ChosenMaterial } from "../shared/document/material-library.ts";
import {
  chooseMaterialEdit,
  DEFAULT_MODULES,
  MATERIALS,
  type Material,
  materialOf,
  type ProcessModules,
} from "../shared/document/materials.ts";
import {
  backAt,
  type Document,
  plateArtboard,
} from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import {
  artboardOperations,
  plateMachineEdit,
} from "../shared/document/plates.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import { markHtml } from "./device-mark.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";
import { iconSvg } from "./layers.ts";
import { livePanelHtml, type SheetLive } from "./live-view.ts";
import { materialPickerHtml } from "./material-picker.ts";
import type { Edit } from "./tools/shapes.ts";

/**
 * The devices of the sheet: the X1 and its cameras, the C1 and its scanner, the O1 and
 * the scans of its board that xTool Studio keeps.
 */
export const SHEET_DEVICES = ["x1", "c1", "o1"] as const;
export type SheetDevice = (typeof SHEET_DEVICES)[number];

/** The name of a device in the texts of the sheet. */
export const DEVICE_NAMES: Record<SheetDevice, string> = {
  x1: "X1",
  c1: "C1",
  o1: "O1",
};

/** The icon of each device in the list: the camera of the X1, the scanner of the C1, the printer O1. */
const DEVICE_ICONS = { x1: Camera, c1: ScanLine, o1: Printer } as const;

/** The kinds that the C1 and the O1 name themselves by in the network; every other found is an X1. */
const DEVICE_CODES: Readonly<Record<string, SheetDevice>> = {
  DQ003: "c1",
  DT002: "o1",
};

/** Which device a device found in the network is. */
export function deviceOf(found: Pick<FoundLaser, "code">): SheetDevice {
  return DEVICE_CODES[found.code] ?? "x1";
}

/** The device of a machine by its id: the O1 on each of its boards, the X1 round a cup and inside a crystal too; none for another. */
export function machineDevice(
  machine: string | undefined,
): SheetDevice | undefined {
  return isO1(machine)
    ? "o1"
    : machine === CRYSTAL_MACHINE || machine === X1_ROTARY
      ? "x1"
      : SHEET_DEVICES.find((each) => each === machine);
}

/** The device whose photo of the bed comes from a source: the C1's scan, the O1's board, else the X1. */
function sourceDevice(source: BedSource): SheetDevice {
  return source === "scan" ? "c1" : source === "board" ? "o1" : "x1";
}

/** The status of each device, as the main process says it. */
export type DeviceStatuses = Readonly<Record<SheetDevice, LaserStatus>>;

/** What the sheet shows. */
export interface LaserSheetState {
  /** The device chosen in the list, whose controls the sheet shows below it. */
  readonly device: SheetDevice;
  readonly statuses: DeviceStatuses;
  /** Whether a call of a device runs, which the buttons wait for. */
  readonly busy: boolean;
  /** Whether the sheet pairs a new device: what the search found, and the address. */
  readonly adding: boolean;
  /** The devices that the last search found, to pair one of them. */
  readonly found: readonly FoundLaser[];
  /** The address that the user typed, for a device that the search doesn't reach. */
  readonly address: string;
  readonly camera: BedCamera;
  /**
   * The material of the drawing, which the picker of the sheet shows as the layers
   * panel does, or "" for none; the thickness of the field is its own.
   */
  readonly material: string;
  readonly thickness: string;
  /** What the last call said, and whether it went wrong. */
  readonly message: string;
  readonly failed: boolean;
  /** The material that the last photo suggests, until the user takes it or another photo comes. */
  readonly suggestion: MaterialGuess | null;
  /** How far the detail photo that runs is: its photos done, of how many. */
  readonly mosaic: { readonly done: number; readonly of: number } | null;
  /** The action whose explanation the sheet shows under its button, by its "?", or null. */
  readonly help: string | null;
  /** How many holders of the bed no area keeps free yet; all of them unless given. */
  readonly openHolders?: number | undefined;
  /** The live picture of a camera, which the "Live video" action opens under it; none while closed. */
  readonly live?: SheetLive | null | undefined;
  /** What the user's tests of their devices said of what never ran on a real one; none tested without it. */
  readonly marks?: MarkStates | undefined;
  /** Whether Cut around print cuts around white print too, and whether it leaves burns, as its boxes say. */
  readonly printLight?: boolean | undefined;
  readonly printBurns?: boolean | undefined;
}

/**
 * The sheet as it opens: on the device chosen, for the material of the document, by
 * the overview camera; pairing a device straight away where none is paired.
 */
export function laserSheetState(
  statuses: DeviceStatuses,
  material: string | null,
  device: SheetDevice = "x1",
  library: readonly Material[] = MATERIALS,
): LaserSheetState {
  const preset = library.find(({ id }) => id === material);
  return {
    device,
    statuses,
    busy: false,
    adding: !SHEET_DEVICES.some((each) => statuses[each].paired),
    found: [],
    address: "",
    camera: "far",
    material: material ?? "",
    thickness: preset ? String(preset.thickness) : "3",
    message: "",
    failed: false,
    suggestion: null,
    mosaic: null,
    help: null,
  };
}

/**
 * The sheet with the material of the drawing, which both pickers show: where the
 * drawing names another material than the sheet showed, as after a choice in the layers
 * panel, an undo or a step of the chat, the sheet takes it, and the thickness of its
 * field becomes the material's; else the sheet stays as it is, a thickness typed too.
 */
export function followedMaterial(
  state: LaserSheetState,
  material: string | null,
  library: readonly Material[] = MATERIALS,
): LaserSheetState {
  const id = material ?? "";
  if (id === state.material) {
    return state;
  }
  return {
    ...state,
    material: id,
    thickness: presetThickness(id, library) ?? state.thickness,
  };
}

/** The sheet with the explanation of an action shown, or hidden where it showed. */
export function helpToggled(
  state: LaserSheetState,
  action: string,
): LaserSheetState {
  return { ...state, help: state.help === action ? null : action };
}

/**
 * The device that the sheet opens on: the one whose working area the artboard is,
 * else the one it showed last, else the first paired, else the X1.
 */
export function openingDevice(
  machine: string | undefined,
  statuses: DeviceStatuses,
  last: SheetDevice | undefined,
): SheetDevice {
  return (
    machineDevice(machine) ??
    last ??
    SHEET_DEVICES.find((each) => statuses[each].paired) ??
    "x1"
  );
}

/** The labels of the steps that set the drawing up for each device. */
const USE_LABELS: Record<SheetDevice, string> = {
  x1: "Use the xTool X1",
  c1: "Use the xTool C1",
  o1: "Use the xTool O1",
};

/**
 * The step that sets the drawing up for a device: the artboard its working area, the
 * O1's the board that it shows already, else its large board, and a picture of the bed
 * of another device taken away, as it shows another bed; null where the drawing is set
 * up for it already.
 */
export function deviceEdit(
  document: Document,
  device: SheetDevice,
): Edit | null {
  const { artboard, bed } = document;
  const id =
    (device === "o1" && isO1(artboard.machine)) ||
    (device === "x1" && artboard.machine === X1_ROTARY)
      ? artboard.machine
      : device;
  const machine = MACHINES.find((each) => each.id === id) as Machine;
  const operations: Operation[] = [];
  // Round a cup, the artboard is the cup's, whatever its size, and inside a crystal,
  // which the X1 engraves, the crystal's.
  const same =
    (device === "x1" && isCrystal(artboard)) ||
    (artboard.machine === machine.id &&
      (machine.rotary === true ||
        (artboard.width === machine.width &&
          artboard.height === machine.height)));
  if (!same) {
    operations.push(
      ...artboardOperations(document, {
        width: machine.width,
        height: machine.height,
        machine: machine.id,
      }),
    );
  }
  if (bed?.photo && sourceDevice(bed.photo.camera) !== device) {
    operations.push({ type: "set-bed", bed: null });
  }
  return operations.length === 0
    ? null
    : { label: USE_LABELS[device], operations };
}

/**
 * The step that sets a plate, counted from 0, up for a device: the first plate the
 * whole drawing, as deviceEdit does; a plate after it, or the back of one, made on the
 * device's machine, as each plate is a job of its own; null where it is already, or
 * where the plate can't be made on it, as a plate of two sides on the O1.
 */
export function plateDeviceEdit(
  document: Document,
  plate: number,
  device: SheetDevice,
): Edit | null {
  const front = backAt(document, plate) ? plate - 1 : plate;
  if (front <= 0) {
    return deviceEdit(document, device);
  }
  const now = plateArtboard(document, front).machine;
  try {
    return plateMachineEdit(
      document,
      front,
      device === "o1" && isO1(now) ? (now as string) : device,
    );
  } catch {
    return null;
  }
}

/** The step that makes the artboard a board of the O1, as the O1 says it lies in it; null where it is already. */
export function boardEdit(document: Document, board: string): Edit | null {
  const machine = MACHINES.find(({ id }) => id === board) as Machine;
  const { artboard } = document;
  return artboard.machine === board &&
    artboard.width === machine.width &&
    artboard.height === machine.height
    ? null
    : {
        label: "Use the board in the xTool O1",
        operations: artboardOperations(document, {
          width: machine.width,
          height: machine.height,
          machine: board,
        }),
      };
}

/**
 * What the searches of both devices found together, or why they found nothing where
 * one of them failed.
 */
export function foundDevices(
  answers: readonly LaserAnswer<FoundLaser[]>[],
): LaserAnswer<FoundLaser[]> {
  const found = answers.flatMap((answer) => (answer.ok ? answer.value : []));
  const failed = answers.find((answer) => !answer.ok);
  return found.length === 0 && failed ? failed : { ok: true, value: found };
}

/**
 * The devices that a search found which aren't paired yet: a paired device is known by
 * its serial number, or by its address where it keeps none.
 */
export function unpaired(
  found: readonly FoundLaser[],
  statuses: DeviceStatuses,
): FoundLaser[] {
  const paired = SHEET_DEVICES.map((each) => statuses[each]).filter(
    (status) => status.paired,
  );
  return found.filter(
    (each) =>
      !paired.some((status) =>
        status.serial ? status.serial === each.serial : status.ip === each.ip,
      ),
  );
}

const CAMERA_KEYS: Record<BedCamera, MessageKey> = {
  far: "laser.cameraFar",
  near: "laser.cameraNear",
};

const PROBLEM_KEYS: Record<LaserProblem, MessageKey> = {
  unreachable: "laser.problemUnreachable",
  pairing: "laser.problemPairing",
  "pairing-timeout": "laser.problemPairingTimeout",
  "pairing-blocked": "laser.problemPairingBlocked",
  timeout: "laser.problemTimeout",
  closed: "laser.problemClosed",
  refused: "laser.problemRefused",
  transfer: "laser.problemTransfer",
  "no-scan": "laser.problemNoScan",
  "out-of-reach": "laser.problemOutOfReach",
  "bed-raised": "laser.problemBedRaised",
  "lid-open": "laser.problemLidOpen",
  busy: "laser.problemBusy",
  "wrong-board": "laser.problemWrongBoard",
  "no-material": "laser.problemNoMaterial",
  "scan-failed": "laser.problemScanFailed",
  "home-failed": "laser.problemHomeFailed",
  "round-cup": "laser.roundCup",
  calibration: "laser.problemCalibration",
  "no-cross": "laser.alignedNone",
  failed: "laser.problemFailed",
};

/** What a scan that the device runs does now, in the language of the window. */
export function scanProgressText(
  progress: ScanProgress,
  locale: Locale = "en",
  device: SheetDevice = "o1",
): string {
  return textOf(locale)(`laser.scanStep.${progress.step}`, {
    device: DEVICE_NAMES[device],
    done: progress.done + 1,
    of: progress.of,
  });
}

/** What went wrong with a call of a device, in the language of the window. */
export function laserProblemText(
  answer: Extract<LaserAnswer<unknown>, { ok: false }>,
  locale: Locale = "en",
  device: SheetDevice = "x1",
): string {
  return answer.problem === "input"
    ? answer.message
    : textOf(locale)(
        device === "o1" && answer.problem === "no-scan"
          ? "laser.problemNoBoardScan"
          : PROBLEM_KEYS[answer.problem],
        {
          message: answer.message,
          device: DEVICE_NAMES[device],
        },
      );
}

/** What the last scan of the C1 put under the drawing, and the material found on it. */
export function scannedText(
  scanned: {
    readonly width: number;
    readonly height: number;
    readonly pieces: readonly unknown[];
    readonly area: number;
  },
  locale: Locale = "en",
): string {
  return textOf(locale)(
    scanned.pieces.length === 0 ? "laser.scannedNone" : "laser.scanned",
    {
      width: formatNumber(locale, scanned.width),
      height: formatNumber(locale, scanned.height),
      count: scanned.pieces.length,
      area: formatNumber(locale, Math.round(scanned.area / 10) / 10),
    },
  );
}

/**
 * The name of a board of the O1 within a sentence, such as "small board": as its
 * subject, or after "of", which German says otherwise.
 */
function boardName(board: string, locale: Locale, of = false): string {
  const small = board === "o1-small";
  return textOf(locale)(
    of
      ? small
        ? "laser.boardSmallOf"
        : "laser.boardLargeOf"
      : small
        ? "laser.boardSmall"
        : "laser.boardLarge",
  );
}

/** What the last scan of the O1's board put under the drawing, and the material found on it. */
export function boardScannedText(
  scanned: Parameters<typeof scannedText>[0] & {
    readonly board: string;
    readonly unsure?: number;
  },
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const said = text(
    scanned.pieces.length === 0
      ? "laser.boardScannedNone"
      : "laser.boardScanned",
    {
      board: boardName(scanned.board, locale, true),
      width: formatNumber(locale, scanned.width),
      height: formatNumber(locale, scanned.height),
      count: scanned.pieces.length,
      area: formatNumber(locale, Math.round(scanned.area / 10) / 10),
    },
  );
  // The blanks that the search wasn't sure of, which a click traces better.
  return scanned.unsure
    ? `${said} ${text("laser.boardUnsure", { count: scanned.unsure })}`
    : said;
}

/** What tracing a blank on the scan did, in a line: its parts and how near its rim lies. */
export function tracedText(
  traced: {
    readonly blanks: readonly {
      readonly lines: number;
      readonly arcs: number;
      readonly curves: number;
      readonly rms: number;
      readonly max: number;
      readonly sure: boolean;
    }[];
  },
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return traced.blanks
    .map((blank) =>
      [
        text("laser.o1TraceDone", {
          lines: blank.lines,
          arcs: blank.arcs,
          curves: blank.curves,
          rms: formatNumber(locale, blank.rms),
          max: formatNumber(locale, blank.max),
        }),
        ...(blank.sure ? [] : [text("laser.o1TraceUnsure")]),
      ].join(" "),
    )
    .join(" ");
}

/** What a series on the O1's board says of the round before: how many of its objects went, and how many stay as somebody changed them. */
interface RoundSaid {
  readonly removed?: number;
  readonly stayed?: number;
}

/** What became of the prints of the round before, where a series ran again for the next blanks. */
function roundText(
  { removed = 0, stayed = 0 }: RoundSaid,
  locale: Locale,
): string[] {
  const text = textOf(locale);
  return [
    ...(removed > 0 ? [text("laser.o1RoundGone")] : []),
    ...(stayed > 0 ? [text("laser.o1RoundStays", { count: stayed })] : []),
  ];
}

/** What placing a design onto the blanks on the O1's board did, in a line. */
export function blanksText(
  placed: {
    readonly plate: number;
    readonly blanks: number;
    readonly smaller: number;
  } & RoundSaid,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return [
    text("laser.o1BlanksDone", {
      count: placed.blanks,
      plate: placed.plate + 1,
    }),
    ...(placed.smaller > 0
      ? [text("laser.o1BlanksSmaller", { count: placed.smaller })]
      : []),
    ...roundText(placed, locale),
  ].join(" ");
}

/**
 * What printing onto the parts that the X1 cut did, in a line: how many took their
 * print, and the parts not found, turned over, and the outlines that are no part.
 */
export function partsText(
  printed: {
    readonly plate: number;
    readonly parts: number;
    readonly printed: number;
    readonly missing: readonly number[];
    readonly turned: readonly number[];
    readonly strangers: number;
  } & RoundSaid,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const list = (parts: readonly number[]) => parts.join(", ");
  return [
    text("laser.o1PartsDone", {
      printed: printed.printed,
      parts: printed.parts,
      plate: printed.plate + 1,
    }),
    ...(printed.missing.length > 0
      ? [text("laser.o1PartsMissing", { list: list(printed.missing) })]
      : []),
    ...(printed.turned.length > 0
      ? [text("laser.o1PartsTurned", { list: list(printed.turned) })]
      : []),
    ...(printed.strangers > 0
      ? [text("laser.o1PartsStrangers", { count: printed.strangers })]
      : []),
    ...roundText(printed, locale),
  ].join(" ");
}

/** What making a jig did, in a line. */
export function jigText(
  made: {
    readonly plate: number;
    readonly pockets: number;
    readonly width: number;
    readonly height: number;
  },
  locale: Locale = "en",
): string {
  return textOf(locale)("laser.o1JigDone", {
    width: formatNumber(locale, made.width),
    height: formatNumber(locale, made.height),
    count: made.pockets,
    plate: made.plate + 1,
  });
}

/** What filling a jig did, in a line: where the jig lies, by its stop or by the scan. */
export function jigFillText(
  filled: {
    readonly plate: number;
    readonly pockets: number;
    readonly by: string;
  } & RoundSaid,
  locale: Locale = "en",
): string {
  return [
    textOf(locale)(
      filled.by === "scan" ? "laser.o1JigFillScan" : "laser.o1JigFillStop",
      { count: filled.pockets, plate: filled.plate + 1 },
    ),
    ...roundText(filled, locale),
  ].join(" ");
}

/** What the O1 said lies in it, in a line: the board, or none that Promptline knows. */
export function boardText(board: string | null, locale: Locale = "en"): string {
  const text = textOf(locale);
  return board === null
    ? text("laser.o1BoardNone")
    : text("laser.o1BoardDone", { board: boardName(board, locale) });
}

/**
 * What cutting around the print drew, in a line: on the last scan of the C1, on the
 * photo of the X1's bed under the drawing, or on the last scan of the O1's board.
 */
export function cutText(
  cut: { readonly shapes: number },
  locale: Locale = "en",
  device: SheetDevice = "c1",
): string {
  const text = textOf(locale);
  if (device === "x1") {
    return cut.shapes === 0
      ? text("laser.cutPrintNone")
      : text("laser.cutPrintDone", { count: cut.shapes });
  }
  return cut.shapes === 0
    ? text("laser.cutNone")
    : text(device === "o1" ? "laser.o1CutDone" : "laser.cutDone", {
        count: cut.shapes,
      });
}

/** What of the sheet on the scan is still free, in a line. */
export function freedText(
  freed: { readonly areas: number; readonly area: number },
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return freed.areas === 0
    ? text("laser.freedNone")
    : text("laser.freed", {
        count: freed.areas,
        area: formatNumber(locale, Math.round(freed.area / 10) / 10),
      });
}

/** What a photo found, in a line. */
export function shotText(shot: Shot, locale: Locale = "en"): string {
  const text = textOf(locale);
  const found =
    shot.pieces.length === 0
      ? text("laser.shotNone")
      : text("laser.shot", {
          count: shot.pieces.length,
          area: formatNumber(locale, Math.round(shot.area / 10) / 10),
        });
  return shot.gleams
    ? `${found} ${text("laser.gleams", { count: shot.gleams })}`
    : found;
}

/** What the test cross found, in a line. */
export function alignedText(aligned: Alignment, locale: Locale = "en"): string {
  const text = textOf(locale);
  const { found, of, off } = aligned;
  // One cross alone has no other to lie off from.
  return found > 1
    ? text("laser.alignedWithin", {
        found,
        of,
        off: formatNumber(locale, off),
      })
    : text("laser.aligned", { found, of });
}

/**
 * What the button of the title bar says: the xTool device that the drawing is set up
 * for, as xTool Studio names the device it uses, else the name of the sheet.
 */
export function deviceButtonText(
  machine: string | undefined,
  locale: Locale = "en",
): string {
  const say = textOf(locale);
  const device = machineDevice(machine);
  return device
    ? say("laser.deviceNamed", { device: DEVICE_NAMES[device] })
    : say("laser.open");
}

/** The plate that the sheet lasers, of a drawing of several: which, of how many, and what lies on it. */
export interface LaserPlate {
  /** Counted from 0. */
  readonly at: number;
  readonly of: number;
  /** What lies on it, in words. */
  readonly what: string;
  /** The name that the user or the agent gave it; none or "" for none. */
  readonly name?: string;
  /** The plate, counted from 0, that the photo of the bed lies under; none without a photo. */
  readonly bed?: number;
}

/**
 * The step of a drawing of several plates, which the laser runs one after the other:
 * the plate shown, with the button that opens it in xTool Studio and the one that
 * opens the next; nothing for a drawing of one plate.
 */
export function laserPlatesHtml(
  plate: LaserPlate | undefined,
  locale: Locale,
  busy = "",
): string {
  if (!plate || plate.of <= 1) {
    return "";
  }
  const text = textOf(locale);
  const say = (key: MessageKey, values = {}) => escapeHtml(text(key, values));
  const last = plate.at + 1 >= plate.of;
  // The photo under another plate, with the button that lays it under this one.
  const elsewhere =
    plate.bed !== undefined && plate.bed !== plate.at
      ? `<p class="hint bed-elsewhere">${say("plates.bedUnder", { at: plate.bed + 1 })} <button type="button" data-laser="bed-here" class="laser-step-button"${busy}>${say("plates.bedHere", { at: plate.at + 1 })}</button></p>`
      : "";
  return (
    `<div class="laser-step laser-plates"><p class="hint"><b>${say("plates.of", { at: plate.at + 1, of: plate.of })}${plate.name ? ` · ${escapeHtml(plate.name)}` : ""}</b> · ${escapeHtml(plate.what)}</p>${elsewhere}` +
    `<div class="laser-step-buttons"><button type="button" data-laser="plate-open" class="laser-step-button"${busy}>${say("plates.openOne", { at: plate.at + 1 })}</button>` +
    `<button type="button" data-laser="plate-next" class="laser-step-button"${last ? " disabled" : busy}>${say("plates.next")}</button></div></div>`
  );
}

/** A button of the sheet's list of actions: what it does, how it looks and what explains it. */
interface LaserAction {
  /** What the button does, as its data-laser says. */
  readonly action: string;
  readonly label: MessageKey;
  readonly icon: IconNode;
  /** The tooltip of the button, a short line. */
  readonly tip: MessageKey;
  /** The explanation that the "?" opens. */
  readonly hint: MessageKey;
  /**
   * What never ran on a real device until the user tested it, whose mark goes with the
   * tests that hang on it, and the explanation that says which device.
   */
  readonly untried?: { readonly mark: DeviceMark; readonly hint: MessageKey };
  /** A smaller button beside it, which does the same another way or prepares it. */
  readonly more?: { readonly action: string; readonly label: MessageKey };
}

/**
 * What the X1 does, in the order a user goes: the photo, the photo with its height, the
 * design onto the material, the height alone, the detail photo, the cut around the
 * print on a photo, and the alignment.
 */
const X1_ACTIONS: readonly LaserAction[] = [
  {
    action: "capture",
    label: "laser.capture",
    icon: Camera,
    tip: "laser.tipCapture",
    hint: "laser.captureHint",
  },
  {
    action: "live",
    label: "laser.live",
    icon: Video,
    tip: "laser.tipLive",
    hint: "laser.liveHelp",
  },
  {
    action: "capture-measured",
    label: "laser.captureMeasured",
    icon: Focus,
    tip: "laser.tipCaptureMeasured",
    hint: "laser.captureMeasuredHint",
    untried: { mark: "x1-photo-height", hint: "laser.experimentalHint" },
  },
  {
    action: "on-material",
    label: "laser.onMaterial",
    icon: Target,
    tip: "laser.tipOnMaterial",
    hint: "laser.onMaterialHint",
    untried: { mark: "x1-on-material", hint: "laser.experimentalHint" },
  },
  {
    action: "measure",
    label: "laser.measure",
    icon: ArrowDownToDot,
    tip: "laser.tipMeasure",
    hint: "laser.measureHint",
    untried: { mark: "x1-height", hint: "laser.experimentalHint" },
    more: { action: "measure-points", label: "laser.measurePoints" },
  },
  {
    action: "capture-mosaic",
    label: "laser.captureMosaic",
    icon: ZoomIn,
    tip: "laser.tipMosaic",
    hint: "laser.mosaicHint",
    untried: { mark: "x1-detail", hint: "laser.experimentalHint" },
  },
  {
    action: "cut-print",
    label: "laser.cutPrint",
    icon: Scissors,
    tip: "laser.tipCutPrint",
    hint: "laser.cutPrintHint",
  },
  {
    action: "align",
    label: "laser.align",
    icon: Crosshair,
    tip: "laser.tipAlign",
    hint: "laser.alignHint",
    more: { action: "cross", label: "laser.addCross" },
  },
];

/**
 * The alignment of the original cut lines onto a print of the O1 by the three marks
 * that it printed beside it, for the X1 and the C1 alike, where the drawing has them.
 */
const marksAction = (device: "x1" | "c1"): LaserAction => ({
  action: "align-marks",
  label: "laser.alignMarks",
  icon: LocateFixed,
  tip: "laser.tipAlignMarks",
  hint: "laser.alignMarksHint",
  untried: { mark: `${device}-marks`, hint: "laser.alignMarksUntried" },
});

/** The actions of a device, the alignment to the marks after the cut around the print. */
function withMarks(
  actions: readonly LaserAction[],
  marks: boolean,
  device: "x1" | "c1",
  after: string,
): readonly LaserAction[] {
  if (!marks) {
    return actions;
  }
  const at = actions.findIndex((each) => each.action === after) + 1;
  return [...actions.slice(0, at), marksAction(device), ...actions.slice(at)];
}

/**
 * What the C1 does: a new scan of its mat, its last scan, the cut around a print, and
 * the free area of a scan under the drawing.
 */
const C1_ACTIONS: readonly LaserAction[] = [
  {
    action: "start-scan",
    label: "laser.startScan",
    icon: ScanLine,
    tip: "laser.tipStartC1",
    hint: "laser.startC1Hint",
    untried: { mark: "c1-scan", hint: "laser.experimentalScanHint" },
  },
  {
    action: "scan",
    label: "laser.scan",
    icon: ScanLine,
    tip: "laser.tipScan",
    hint: "laser.scanHint",
  },
  {
    action: "cut-scan",
    label: "laser.cut",
    icon: Scissors,
    tip: "laser.tipCut",
    hint: "laser.cutHint",
  },
  {
    action: "free",
    label: "laser.free",
    icon: SquareDashed,
    tip: "laser.tipFree",
    hint: "laser.freeHint",
  },
];

/**
 * What the O1 does: a new scan of its board, the only thing that moves it; the last
 * scan of its board, Promptline's own or the one that xTool Studio keeps, alone or with
 * a cut line around each printed shape on it, which need no pairing; and the board
 * that lies in it, which the O1 says.
 */
const O1_ACTIONS: readonly LaserAction[] = [
  {
    action: "board-start-scan",
    label: "laser.startScan",
    icon: ScanLine,
    tip: "laser.tipStartO1",
    hint: "laser.startO1Hint",
    untried: { mark: "o1-scan", hint: "laser.experimentalScanHint" },
  },
  {
    action: "board-scan",
    label: "laser.o1Scan",
    icon: ScanLine,
    tip: "laser.tipO1Scan",
    hint: "laser.o1ScanHint",
  },
  {
    action: "board-trace",
    label: "laser.o1Trace",
    icon: ScanSearch,
    tip: "laser.tipO1Trace",
    hint: "laser.o1TraceHint",
    untried: { mark: "o1-trace", hint: "laser.experimentalO1Hint" },
  },
  {
    action: "board-blanks",
    label: "laser.o1Blanks",
    icon: Stamp,
    tip: "laser.tipO1Blanks",
    hint: "laser.o1BlanksHint",
    untried: { mark: "o1-blanks", hint: "laser.experimentalO1Hint" },
  },
  {
    action: "board-parts",
    label: "laser.o1Parts",
    icon: Puzzle,
    tip: "laser.tipO1Parts",
    hint: "laser.o1PartsHint",
    untried: { mark: "o1-parts", hint: "laser.experimentalO1Hint" },
  },
  {
    action: "board-jig",
    label: "laser.o1Jig",
    icon: Grid2x2,
    tip: "laser.tipO1Jig",
    hint: "laser.o1JigHint",
    untried: { mark: "o1-jig", hint: "laser.experimentalO1Hint" },
  },
  {
    action: "board-jig-fill",
    label: "laser.o1JigFill",
    icon: LayoutGrid,
    tip: "laser.tipO1JigFill",
    hint: "laser.o1JigFillHint",
    untried: { mark: "o1-jig-fill", hint: "laser.experimentalO1Hint" },
  },
  {
    action: "board-cut",
    label: "laser.o1Cut",
    icon: Scissors,
    tip: "laser.tipO1Cut",
    hint: "laser.o1CutHint",
  },
  {
    action: "board",
    label: "laser.o1Board",
    icon: RectangleHorizontal,
    tip: "laser.tipO1Board",
    hint: "laser.o1BoardHint",
  },
  // The offset to the device that cuts the print, measured once.
  {
    action: "device-offset",
    label: "laser.deviceOffset",
    icon: Crosshair,
    tip: "laser.tipDeviceOffset",
    hint: "laser.deviceOffsetHint",
  },
];

/**
 * The list of actions as HTML: a row for each, its button with its icon and its label,
 * the quiet tag of what is untried, a smaller button beside it, and its "?", which
 * shows its explanation under the row. The first is the main one, as a photo or a scan.
 */
function actionsHtml(
  actions: readonly LaserAction[],
  state: LaserSheetState,
  locale: Locale,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey, values = {}) => escapeHtml(text(key, values));
  const busy = state.busy ? " disabled" : "";
  const rows = actions.map((each, index) => {
    const label = say(each.label);
    const open = state.help === each.action;
    // An action untried on a real device says so, until its tests passed on the user's.
    const tag = each.untried
      ? markHtml(
          each.untried.mark,
          state.marks ?? {},
          text(each.untried.hint),
          locale,
        )
      : "";
    const more = each.more
      ? `<button type="button" data-laser="${each.more.action}" class="laser-action-more"${busy}>${say(each.more.label)}</button>`
      : "";
    // The live picture opens under its button, which stays pressed while it shows.
    const live = each.action === "live";
    const pressed = live ? ` aria-pressed="${Boolean(state.live)}"` : "";
    return (
      `<li class="laser-row laser-action${index === 0 ? " main" : ""}">` +
      `<button type="button" data-laser="${each.action}" class="laser-action-button" title="${say(each.tip)}"${pressed}${busy}>` +
      `<span class="laser-action-icon">${iconSvg(each.icon)}</span><span class="laser-action-label">${label}</span>${tag}</button>` +
      more +
      `<button type="button" data-laser="help:${each.action}" class="laser-action-help" aria-expanded="${open}" aria-label="${say("laser.help", { action: text(each.label) })}" title="${say("laser.help", { action: text(each.label) })}">${iconSvg(CircleQuestionMark)}</button>` +
      `</li>` +
      (open
        ? `<li class="laser-row laser-action-hint"><p class="laser-help-text">${say(each.hint)}</p></li>`
        : "") +
      (live && state.live
        ? `<li class="laser-row laser-live-row">${livePanelHtml(state.live, locale)}</li>`
        : "")
    );
  });
  return `<ul class="laser-actions" aria-label="${say("laser.actions")}">${rows.join("")}</ul>`;
}

/**
 * The form of the sheet as HTML, for its state, the bed of the document and the
 * machine whose working area its artboard is; for a drawing of several plates, the
 * plate that the laser runs now. The picker of the material shows the material of the
 * drawing as the layers panel does, the one given, else the sheet's of the library.
 * The boxes of the photo show it and what was found on it as the toggles of the status
 * bar do, beside the button that removes it.
 */
export function laserSheetHtml(
  state: LaserSheetState,
  bed: Bed | undefined,
  locale: Locale = "en",
  machine?: string,
  plate?: LaserPlate,
  library: readonly Material[] = MATERIALS,
  chosen?: ChosenMaterial | null,
  view: BedView = BED_SHOWN,
  // Whether the drawing has alignment marks that the O1 printed, which the X1 and the
  // C1 align to.
  marks = false,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey, values = {}) => escapeHtml(text(key, values));
  const busy = state.busy ? " disabled" : "";
  const plates = laserPlatesHtml(plate, locale, busy);
  const button = (action: string, label: string, kind = "") =>
    `<button type="button" data-laser="${action}"${kind ? ` class="${kind}"` : ""}${busy}>${label}</button>`;
  // While a detail photo runs, how far it is, and its button that cancels it.
  const message =
    state.busy && state.mosaic
      ? `<div class="laser-progress" role="status"><progress max="${state.mosaic.of}" value="${state.mosaic.done}"></progress><span>${escapeHtml(state.message)}</span><button type="button" data-laser="cancel-mosaic" class="laser-step-button">${say("laser.mosaicCancel")}</button></div>`
      : state.message
        ? `<p class="${state.failed ? "refusal" : "hint"}" role="status">${escapeHtml(state.message)}</p>`
        : "";
  const rows = SHEET_DEVICES.map((each) => {
    const status = state.statuses[each];
    // The O1's board that the drawing is set up for, else its large one.
    const area = MACHINES.find(
      ({ id }) => id === (each === "o1" && isO1(machine) ? machine : each),
    ) as Machine;
    const size = say("laser.area", {
      width: formatNumber(locale, area.width),
      height: formatNumber(locale, area.height),
    });
    const named = say("laser.deviceNamed", { device: DEVICE_NAMES[each] });
    const name = status.paired && status.name ? escapeHtml(status.name) : named;
    const where = status.paired
      ? escapeHtml(status.ip ?? "")
      : say("laser.notPaired");
    const used =
      machineDevice(machine) === each
        ? `<span class="device-used" title="${say("laser.inUse")}">${iconSvg(Check)}</span>`
        : "";
    const forget = status.paired
      ? `<button type="button" class="device-forget" data-laser="forget:${each}" title="${say("laser.forgetDevice", { device: DEVICE_NAMES[each] })}" aria-label="${say("laser.forgetDevice", { device: DEVICE_NAMES[each] })}"${busy}>${iconSvg(Trash2)}</button>`
      : "";
    const picked = each === state.device && !state.adding;
    return (
      `<li class="device-row${picked ? " chosen" : ""}${status.paired ? " paired" : ""}">` +
      `<button type="button" class="device-use" data-laser="use:${each}"${picked ? ' aria-current="true"' : ""}${busy}>` +
      `<span class="device-icon">${iconSvg(DEVICE_ICONS[each])}</span>` +
      `<span class="device-text"><span class="device-name">${name}</span><span class="device-detail">${size} · ${where}</span></span>` +
      `${used}</button>${forget}</li>`
    );
  }).join("");
  const list =
    `<ul class="device-list" aria-label="${say("laser.devices")}">${rows}</ul>` +
    (state.adding
      ? ""
      : `<div class="device-more"><button type="button" class="device-add" data-laser="add"${busy}>${iconSvg(Plus)}<span>${say("laser.addDevice")}</span></button>` +
        `<button type="button" class="device-add" data-laser="test"${busy}>${iconSvg(ListChecks)}<span>${say("deviceTest.menu")}</span></button></div>`);
  const check = (name: string, key: MessageKey, on: boolean) =>
    `<label class="setting"><span>${say(key)}</span><input type="checkbox" name="${name}"${on ? " checked" : ""}></label>`;
  const found = bedFound(bed);
  const shown =
    bed?.photo || found
      ? `<div class="settings-group">${bed?.photo ? check("shown", "laser.showPhoto", view.photo) : ""}${found ? check("found", "laser.showFound", view.found) : ""}${bed?.photo ? check("kept", "laser.keepPhoto", bed.kept) : ""}</div><button type="button" class="bed-remove" data-laser="remove-photo"${busy}>${iconSvg(Trash2)}<span>${say("laser.removePhoto")}</span></button>`
      : "";
  const close = `<div class="sheet-buttons">${button("close", say("settings.closeShort"))}</div>`;
  if (state.adding) {
    const found = state.found
      .map((each, index) => {
        // The kind of the device, unless its name says it already.
        const kind = DEVICE_NAMES[deviceOf(each)];
        const name = each.name.includes(kind)
          ? each.name
          : `${each.name} · ${kind}`;
        return `<li><span>${escapeHtml(name)} · ${escapeHtml(each.ip)}</span>${button(`pair:${index}`, say("laser.pair"), "laser-pair")}</li>`;
      })
      .join("");
    return (
      list +
      `<h3 class="device-heading">${say("laser.addDevice")}</h3>` +
      `<p class="hint">${say("laser.addHint")}</p>` +
      (found ? `<ul class="laser-found">${found}</ul>` : "") +
      `<div class="settings-group"><label class="setting"><span title="${say("laser.addressHintAny")}">${say("laser.address")}</span><input name="address" value="${escapeHtml(state.address)}" autocomplete="off" spellcheck="false" placeholder="192.168.1.20"></label></div>` +
      message +
      `<div class="sheet-buttons">${button("back", say("laser.back"))}${button("pair-address", say("laser.pairAddress"))}${button("search", say("laser.search"), "primary")}</div>`
    );
  }
  const paired = state.statuses[state.device].paired;
  if (state.device === "o1") {
    // xTool Studio's scan needs no pairing; the board in the O1 does.
    const actions = paired
      ? O1_ACTIONS
      : O1_ACTIONS.filter((each) => each.action !== "board");
    return (
      list +
      plates +
      (paired ? "" : `<p class="hint">${say("laser.o1Unpaired")}</p>`) +
      actionsHtml(actions, state, locale) +
      shown +
      message +
      (paired
        ? close
        : `<div class="sheet-buttons">${button("close", say("settings.closeShort"))}${button("add", say("laser.pair"))}</div>`)
    );
  }
  if (!paired) {
    return (
      list +
      plates +
      `<p class="hint">${say(state.device === "c1" ? "laser.c1Unpaired" : "laser.unpaired")}</p>` +
      message +
      `<div class="sheet-buttons">${button("close", say("settings.closeShort"))}${button("add", say("laser.pair"), "primary")}</div>`
    );
  }
  if (state.device === "c1") {
    // The free area only of a scan under the drawing, a sheet used before.
    const actions = withMarks(
      C1_ACTIONS.filter(
        (each) => each.action !== "free" || bed?.photo?.camera === "scan",
      ),
      marks,
      "c1",
      "cut-scan",
    );
    return (
      list +
      plates +
      actionsHtml(actions, state, locale) +
      shown +
      message +
      close
    );
  }
  // Round a cup, no picture of the flat bed fits under the drawing: only the live video,
  // which the user watches the cup turn by.
  if (machine === X1_ROTARY) {
    return (
      list +
      plates +
      `<p class="hint">${say("laser.roundCup")}</p>` +
      actionsHtml(
        X1_ACTIONS.filter((each) => each.action === "live"),
        state,
        locale,
      ) +
      message +
      close
    );
  }
  // The material of the drawing, as the layers panel shows it: choosing one here makes
  // it the drawing's, and its thickness that of the field.
  const material =
    chosen === undefined
      ? state.material
        ? {
            id: state.material,
            name: state.material,
            material: materialOf(state.material, library),
          }
        : null
      : chosen;
  const cameras = BED_CAMERAS.map(
    (camera) =>
      `<option value="${camera}"${camera === state.camera ? " selected" : ""}>${say(CAMERA_KEYS[camera])}</option>`,
  ).join("");
  const onPhoto = bed?.photo?.camera === "far" || bed?.photo?.camera === "near";
  return (
    list +
    plates +
    `<div class="settings-group">` +
    `<label class="setting"><span>${say("laser.camera")}</span><select name="camera">${cameras}</select></label>` +
    `<label class="setting"><span>${say("laser.material")}</span>${materialPickerHtml(
      "material",
      library,
      locale,
      {
        chosen: material?.id ?? null,
        ...(material && !material.material ? { missing: material.name } : {}),
        none: text("laser.materialOther"),
      },
    )}</label>` +
    `<label class="setting"><span>${say("laser.thickness")}</span><input name="thickness" value="${escapeHtml(formatNumber(locale, state.thickness))}" inputmode="decimal" autocomplete="off" class="short"></label>` +
    `</div>` +
    suggestionHtml(state, locale) +
    actionsHtml(
      // The cut around the print only on a photo of the X1 under the drawing.
      withMarks(
        X1_ACTIONS.filter((each) => each.action !== "cut-print" || onPhoto),
        marks,
        "x1",
        "capture-mosaic",
      ),
      state,
      locale,
    ) +
    heightHtml(bed, locale, busy) +
    unsureHtml(bed, locale) +
    holdersHtml(bed, state.openHolders, locale, busy) +
    // What the photo cannot tell apart, for the cut around the print.
    (onPhoto
      ? `<div class="settings-group print-kinds">${check("printLight", "laser.printLight", state.printLight === true)}${check("printBurns", "laser.printBurns", state.printBurns === true)}</div>`
      : "") +
    shown +
    message +
    close
  );
}

/**
 * The height that the red dot measured for the document, which the photos of the
 * overview camera lie at, in a line with its button that forgets it; nothing without.
 */
function heightHtml(
  bed: Bed | undefined,
  locale: Locale,
  busy: string,
): string {
  const height = meanHeight(bed?.heights);
  if (height === null) {
    return "";
  }
  const text = textOf(locale);
  return (
    `<div class="laser-height" role="note">` +
    `<span>${escapeHtml(text("laser.heightKept", { height: shownHeight(height, locale) }))}</span>` +
    `<button type="button" data-laser="forget-height" class="laser-step-button"${busy}>${escapeHtml(text("laser.forgetHeight"))}</button></div>`
  );
}

/** That the photo only guesses some of the edges of the material, which the canvas draws dashed; nothing where it is sure. */
function unsureHtml(bed: Bed | undefined, locale: Locale): string {
  const count = bed?.unsure?.length ?? 0;
  return count === 0
    ? ""
    : `<div class="laser-height laser-unsure" role="note"><span>${escapeHtml(textOf(locale)("laser.unsureEdges", { count }))}</span></div>`;
}

/**
 * The holders that the photo found, such as clamps, in a line: with its button that
 * keeps them free while any is open, else that they are kept free; nothing without.
 */
function holdersHtml(
  bed: Bed | undefined,
  given: number | undefined,
  locale: Locale,
  busy: string,
): string {
  const count = bed?.holders?.length ?? 0;
  if (count === 0) {
    return "";
  }
  const open = given ?? count;
  const text = textOf(locale);
  return (
    `<div class="laser-height laser-holders" role="note">` +
    (open > 0
      ? `<span>${escapeHtml(text("laser.holders", { count }))}</span>` +
        `<button type="button" data-laser="keep-holders" class="laser-step-button"${busy}>${escapeHtml(text("laser.keepHolders"))}</button>`
      : `<span>${escapeHtml(text("laser.holdersKept", { count }))}</span>`) +
    `</div>`
  );
}

/** A height in mm as the sheet shows it, to 0.1 mm as xTool Studio does. */
function shownHeight(height: number, locale: Locale): string {
  return formatNumber(locale, Math.round(height * 10) / 10);
}

/** A mark on the canvas where the red dot measured, or is to measure: where, and what it says. */
export interface HeightMark {
  readonly at: Point;
  readonly text: string;
  /** Whether it is a point chosen, not yet measured. */
  readonly pending: boolean;
}

/**
 * The marks of the red dot on the canvas: the points chosen for the next measurement,
 * numbered; and with `measured`, as the step of the measurement chosen in the history
 * asks, where it measured last for the document, each with its height, numbered where
 * there are several, as long as the canvas shows the photo of the bed. Else the
 * heights stay off the canvas, where they would only stand in the way of the drawing.
 */
export function heightMarks(
  bed: Bed | undefined,
  chosen: readonly Point[] | null,
  locale: Locale = "en",
  measured = false,
  photoShown = true,
): HeightMark[] {
  const heights = measured && bed && photoShown ? (bed.heights ?? []) : [];
  const numbered = heights.length > 1;
  return [
    ...heights.map(({ x, y, height }, index) => ({
      at: [x, y] as Point,
      text: `${numbered ? `${index + 1} · ` : ""}${shownHeight(height, locale)} mm`,
      pending: false,
    })),
    ...(chosen ?? []).map((at, index) => ({
      at,
      text: String(index + 1),
      pending: true,
    })),
  ];
}

/** The bed without the heights that the red dot measured, as the step that forgets them. */
export function forgottenHeights(bed: Bed): Bed {
  const { heights: _heights, ...rest } = bed;
  return rest;
}

/** What the photo suggests of the material, in a line: surely or perhaps, by its certainty. */
export function suggestionText(
  guess: MaterialGuess,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  // A material of the user's, known by its example photos, says its own name.
  return text(guess.certainty >= SURE ? "laser.looksLike" : "laser.mayBe", {
    material: guess.name
      ? guess.name[locale]
      : text(`laser.kind.${guess.kind}` as MessageKey),
  });
}

/** From this certainty on, the sheet says that the material looks like the kind, else perhaps. */
const SURE = 0.6;

/**
 * The suggestion of the material under the fields, with its button that takes it; none
 * where there is none, or where the preset chosen is the one suggested already.
 */
function suggestionHtml(state: LaserSheetState, locale: Locale): string {
  const guess = state.suggestion;
  if (!guess || guess.material === state.material) {
    return "";
  }
  const text = textOf(locale);
  const why = text("laser.suggestionWhy", {
    percent: Math.round(guess.certainty * 100),
  });
  return (
    `<div class="laser-suggestion" role="note" title="${escapeHtml(why)}">` +
    `<span>${escapeHtml(suggestionText(guess, locale))}</span>` +
    `<button type="button" data-laser="take" class="laser-step-button"${state.busy ? " disabled" : ""}>${escapeHtml(text("laser.take"))}</button></div>`
  );
}

/**
 * What taking the suggested material changes: the material of the sheet, and the step
 * that makes it the drawing's, with the laser of each layer for it, as the pickers and
 * set_material do; no step where the library lacks it. The thickness stays, as the
 * photo was made straight for it.
 */
export function takenSuggestion(
  state: LaserSheetState,
  document: Document,
  locale: Locale = "en",
  library: readonly Material[] = MATERIALS,
  modules: ProcessModules = DEFAULT_MODULES,
): { changes: Partial<LaserSheetState>; edit: Edit | null } {
  const preset =
    state.suggestion && materialOf(state.suggestion.material, library);
  if (!preset) {
    return { changes: { suggestion: null }, edit: null };
  }
  const edit = chooseMaterialEdit(document, preset, locale, modules);
  return {
    changes: {
      material: preset.id,
      suggestion: null,
      message: chosenText(preset, edit.layers.length, locale),
      failed: false,
    },
    edit,
  };
}

/**
 * What choosing a material for the drawing did, in a line: the layers have its values
 * now, or none has a process that it has values for.
 */
export function chosenText(
  material: Material,
  layers: number,
  locale: Locale = "en",
): string {
  return textOf(locale)(layers > 0 ? "laser.taken" : "laser.takenNoLayer", {
    material: material.name[locale],
  });
}

/** The thickness in mm that the sheet says, or why it can't be. */
export function readThickness(
  value: string,
  locale: Locale = "en",
): number | string {
  const thickness = parseMm(value);
  return thickness !== null && thickness >= 0 && thickness <= 60
    ? thickness
    : textOf(locale)("laser.refusedThickness");
}

/** The thickness of a preset of material, as the field of the sheet shows it. */
export function presetThickness(
  material: string,
  library: readonly Material[] = MATERIALS,
): string | null {
  const preset = library.find(({ id }) => id === material);
  return preset ? String(preset.thickness) : null;
}

/**
 * The bed with the photo kept as the sheet's box says; null where nothing changes.
 * The boxes that show it and what was found on it are the toggles of the status bar.
 */
export function bedToggled(
  bed: Bed | undefined,
  name: string,
  on: boolean,
): Bed | null {
  if (!bed || name !== "kept" || bed.kept === on) {
    return null;
  }
  return { ...bed, kept: on };
}

/**
 * What a measurement by the red dot changes in the sheet: the height that it found at
 * the points clicked, as xTool Studio shows it, and where the photo lies now; nothing
 * where the user didn't let the head move. The thickness of the material stays.
 */
export function measuredChanges(
  measured: MeasuredHeights | null,
  locale: Locale = "en",
): Partial<LaserSheetState> {
  const text = textOf(locale);
  if (measured === null) {
    return { message: text("laser.measureDeclined"), failed: false };
  }
  const values = measured.heights.map(({ height }) => height);
  const first =
    values.length === 1
      ? text("laser.measuredHeight", {
          height: shownHeight(measured.height, locale),
        })
      : text("laser.measuredHeights", {
          points: values.length,
          low: shownHeight(Math.min(...values), locale),
          high: shownHeight(Math.max(...values), locale),
          height: shownHeight(measured.height, locale),
        });
  const photo = text(
    measured.straightened ? "laser.heightPhotoNow" : "laser.heightPhotoNext",
  );
  return { message: `${first} ${photo}`, failed: false };
}

/**
 * What a photo with its height found, in a line: the material on it, and the height
 * that the red dot measured, or why it measured none.
 */
export function measuredShotText(
  shot: MeasuredShot,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const { measured } = shot;
  const measuredLine =
    measured.result === "measured"
      ? `${text("laser.measuredHeight", {
          height: shownHeight(measured.height, locale),
        })} ${text("laser.heightPhotoNow")}`
      : measured.result === "declined"
        ? text("laser.measureDeclined")
        : measured.result === "no-piece"
          ? text("laser.measureNoPiece")
          : text("laser.measureFailed", {
              problem: laserProblemText(
                { ok: false, ...measured },
                locale,
                "x1",
              ),
            });
  return `${shotText(shot, locale)} ${measuredLine}`;
}

/**
 * What a photo with its height changes in the sheet: the overview camera that took
 * it, the material that its largest piece suggests, and a measurement that failed as
 * a problem to see. The thickness of the material stays; the height is the document's.
 */
export function measuredShotChanges(
  shot: MeasuredShot,
): Partial<LaserSheetState> {
  return {
    camera: "far",
    suggestion: shot.material ?? null,
    failed: shot.measured.result === "failed",
  };
}

/**
 * The area of the bed that a detail photo takes, in mm: the selection's box, else the
 * largest piece of the zone, else null, the whole bed; or why it can't be, where the
 * selection lies beyond the bed of the X1.
 */
export function mosaicRequest(
  selected: Area | null,
  zone: readonly (readonly Point[])[] | undefined,
  locale: Locale = "en",
): Area | null | string {
  const bed = MACHINES.find(({ id }) => id === "x1") as Machine;
  const area = mosaicArea(selected, zone);
  const beyond =
    area !== null &&
    (area.x >= bed.width ||
      area.y >= bed.height ||
      area.x + area.width <= 0 ||
      area.y + area.height <= 0);
  return beyond ? textOf(locale)("laser.mosaicOutside") : area;
}

/** What a detail photo did, in a line: what it found and from how many photos, or why none. */
export function mosaicText(shot: MosaicShot, locale: Locale = "en"): string {
  const text = textOf(locale);
  if (shot.result === "declined") {
    return text("laser.mosaicDeclined");
  }
  if (shot.result === "cancelled") {
    return text("laser.mosaicCancelled", { done: shot.done, of: shot.of });
  }
  return `${shotText(shot, locale)} ${text("laser.mosaicTaken", { stops: shot.stops })}`;
}

/** What a detail photo changes in the sheet: it runs no more, and suggests its material. */
export function mosaicChanges(shot: MosaicShot): Partial<LaserSheetState> {
  return {
    mosaic: null,
    ...(shot.result === "taken" ? { suggestion: shot.material ?? null } : {}),
  };
}

/** What the fields of the form say, by their names, for the state of the sheet; the material aside. */
export function sheetFields(
  values: Readonly<Record<string, string>>,
): Partial<LaserSheetState> {
  // The material is the drawing's, which the sheet follows, not what its picker says.
  const { address, camera, thickness } = values;
  return {
    ...(address === undefined ? {} : { address }),
    ...(camera === "far" || camera === "near" ? { camera } : {}),
    ...(thickness === undefined ? {} : { thickness }),
  };
}

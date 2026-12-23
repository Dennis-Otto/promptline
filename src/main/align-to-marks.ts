/**
 * Aligning to marks, for the window's button and the chat's tool alike: the three
 * marks that the O1 printed next to a design, found where the print lies on the X1's
 * bed or on the C1's mat, and the design's original cut lines laid onto the print by
 * the turn and the shift that lay the marks onto those found, as one step. On the X1 the
 * overview photo finds them coarsely, a new one or the one under the drawing, and the
 * close camera then precisely, once the user lets the head move; on the C1 its scan of
 * the mat, which lies in mm on the mat already. It never cuts wrong in silence: a mark
 * missing, a triangle of the wrong size or marks that don't lie as drawn leave the
 * drawing as it was, and the answer says why. The canvas shows each stage as it goes.
 */
import type { Point, Rgba } from "../shared/camera/lens.ts";
import {
  findMarks,
  fitMarks,
  type MarksFit,
  markCentre,
} from "../shared/camera/marks.ts";
import {
  ALIGN_LABEL,
  alignedEdit,
  framedMiddle,
  type MarkGroup,
  type MarkPoint,
  markGroups,
} from "../shared/document/align-marks.ts";
import {
  type BedPhoto,
  meanHeight,
  photographedBed,
} from "../shared/document/bed.ts";
import type { Offset, Offsets } from "../shared/document/device-offset.ts";
import { cutterOf as stepCutterOf } from "../shared/document/device-route.ts";
import type { History } from "../shared/document/history.ts";
import { isO1 } from "../shared/document/machines.ts";
import {
  bedPlate,
  type Document,
  type Id,
  plateArtboard,
  plateLeft,
  plateTop,
} from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import { stepOffset } from "../shared/document/step-job.ts";
import { projectSteps } from "../shared/document/steps.ts";
import { xsMachineOf } from "../shared/document/xs.ts";
import {
  formatNumber,
  type Locale,
  type Text,
  textOf,
} from "../shared/i18n.ts";
import { marksLook, type NestLook } from "../shared/nest-look.ts";
import type { MarksPlacedNote } from "./project.ts";
import { answered, InputError, type LaserIpc, thicknessIn } from "./x1/ipc.ts";
import type { Capture, HeadMove, MarkShots } from "./x1/laser.ts";

/** The devices that cut after the O1 and find the marks that it printed. */
export type MarksDevice = "x1" | "c1";

/** How far the triangle found may be larger or smaller than drawn, as a share: 1 %. */
export const SCALE_LIMIT = 0.01;

/**
 * How far a mark found may lie from where the fit puts it, in mm: by the close camera
 * or the C1's scan, else by the overview photo alone, whose calibration and the height
 * of the material move a point by a mm or so.
 */
export const RESIDUAL_LIMIT = { near: 0.5, scan: 0.5, far: 1.5 } as const;

/**
 * How uncertain a mark found by the close camera may be, in mm, before its centre on
 * the overview photo counts instead: well within the edges of its white ring.
 */
export const MAX_SPREAD = 0.15;

/** How a mark's centre was found: the overview photo, the close camera or the C1's scan. */
export type MarksPrecision = "far" | "near" | "mixed" | "scan";

/** The labels of the steps that a new photo or scan takes before the alignment. */
export const PHOTO_LABEL = "Photograph the bed";
export const SCAN_LABEL = "Fetch the scan of the C1";

/** What aligning to marks came to, each as the window and the chat word it. */
export type MarksAligned =
  /** The design lies on the print: how far it turned and moved, and what is left of the error. */
  | {
      readonly result: "aligned";
      readonly device: MarksDevice;
      readonly group: Id;
      /** The objects moved: the marks and the design they frame. */
      readonly moved: number;
      /** Degrees, clockwise on the screen. */
      readonly angle: number;
      /** How far the middle of the design moved, in mm. */
      readonly shift: MarkPoint;
      /** How far each mark found lies from where the fit puts it, the largest, in mm. */
      readonly error: number;
      readonly residuals: readonly number[];
      /** How large the triangle found came out to the one drawn: 1 the same. */
      readonly scale: number;
      readonly precision: MarksPrecision;
      /** Whether the user didn't let the head move for the close camera. */
      readonly declined: boolean;
      /** Whether a new photo or scan was fetched for it, else the one under the drawing counted. */
      readonly fetched: boolean;
      /**
       * The offset kept for the O1 and the device, in mm, that the design lies short of
       * the print, as the device's step adds it back; none where nothing adds one.
       */
      readonly offset?: MarkPoint;
    }
  /** The drawing has no alignment marks: Cut around print (cut_scan) cuts around the print instead. */
  | { readonly result: "no-marks" }
  /** The plate shown isn't for the X1 or the C1, which cut after the O1. */
  | { readonly result: "not-cutter"; readonly machine: string | null }
  /** The device isn't paired, and no photo or scan of it lies under the drawing. */
  | { readonly result: "no-device"; readonly device: MarksDevice }
  /** No photo of the X1 or scan of the C1 lies under the plate, or it can't be read. */
  | { readonly result: "no-photo"; readonly device: MarksDevice }
  /** Not all three marks were found: how many, and how many places looked like one. */
  | {
      readonly result: "missing";
      readonly device: MarksDevice;
      readonly found: number;
      readonly candidates: number;
    }
  /** The marks of several designs were found: the chat names one, the window selects it. */
  | { readonly result: "several"; readonly groups: readonly Id[] }
  /** The triangle found is larger or smaller than drawn by more than 1 %. */
  | {
      readonly result: "scale";
      readonly device: MarksDevice;
      readonly scale: number;
    }
  /** The marks found don't lie as drawn: the largest error, in mm. */
  | {
      readonly result: "residual";
      readonly device: MarksDevice;
      readonly error: number;
      readonly limit: number;
    };

/** What aligning needs of the window or the chat. */
export interface MarksAligner {
  readonly history: History;
  /** Commits a step, the user's or the agent's: the document after it. */
  readonly commit: (label: string, operations: Operation[]) => Document;
  /** The pixels of a picture that a data URL holds, such as a photo under the drawing. */
  readonly picture: (src: string) => Rgba | null;
  /** The plate that the window shows, whose device cuts. */
  readonly plate: number;
  readonly laser?:
    | {
        status(): { readonly paired: boolean };
        capture(
          camera: "far",
          thickness: number,
          height?: number,
        ): Promise<Capture>;
        /** Close photos of the marks; without it, the overview photo alone counts. */
        captureMarks?(
          points: readonly Point[],
          thickness: number,
          ask: (move: HeadMove) => Promise<boolean>,
          progress?: (done: number, of: number) => void,
          height?: number,
        ): Promise<MarkShots>;
      }
    | undefined;
  readonly cutter?:
    | {
        status(): { readonly paired: boolean };
        lastScan(): Promise<Capture>;
      }
    | undefined;
  /** Whether the user lets the head move; without a window to ask, never. */
  readonly confirm: (move: HeadMove) => Promise<boolean>;
  /** Shows each window the stage; null when it ends. */
  readonly look: (look: NestLook | null) => void;
  /** Whether the window's own button started it, which the chat then doesn't show. */
  readonly window?: boolean;
  /** The offsets kept between the devices, which the steps of the cut add; without it, none. */
  readonly offsets?: () => Offsets;
}

/** The X1 that photographs the bed, and the C1 that scans its mat. */
type Laser = NonNullable<MarksAligner["laser"]>;
type Cutter = NonNullable<MarksAligner["cutter"]>;

/** What the window or the chat asks for. */
export interface AlignAsked {
  /** The group of the marks; else whichever design's marks the photo shows. */
  readonly group?: Id | undefined;
  /** The X1's close camera for each mark, unless false; the C1 has none. */
  readonly near?: boolean | undefined;
  /** The photo or scan under the drawing, never a new one. */
  readonly under?: boolean | undefined;
  /** The thickness of the material on the X1's bed in mm, which its photos are made straight for. */
  readonly thickness: number;
}

/** The device that cuts on a plate, by the machine of xTool that its artboard is for. */
export function cutterOf(
  document: Document,
  plate: number,
): MarksDevice | string | null {
  return xsMachineOf(plateArtboard(document, plate))?.machine ?? null;
}

/**
 * The device that finds the marks on a plate and cuts after the O1: the X1 or the C1 of
 * its own plate, or on a plate of the O1 the device that cuts its print, the X1 unless
 * the workflow names the C1; else the plate's machine, which cuts nothing after it.
 */
export function marksDeviceOf(
  document: Document,
  plate: number,
): MarksDevice | string | null {
  const machine = cutterOf(document, plate);
  return isO1(machine ?? undefined) ? stepCutterOf(document, plate) : machine;
}

/**
 * The offset that the step of the device adds to the cut of a plate, as the print of the
 * O1 came before it: the one kept for the pair; null where the step adds none.
 */
export function cutOffset(
  document: Document,
  plate: number,
  device: MarksDevice,
  offsets: Offsets,
): Offset | null {
  const step = projectSteps(document).find(
    (each) => each.plate === plate && each.device === device,
  );
  const offset = step ? stepOffset(document, step, offsets) : null;
  return offset && (offset.x !== 0 || offset.y !== 0) ? offset : null;
}

/** Whether a photo under the drawing is of the device: the X1's cameras or the C1's scan. */
function photoOf(device: MarksDevice, photo: BedPhoto | undefined): boolean {
  return device === "c1"
    ? photo?.camera === "scan"
    : photo?.camera === "far" || photo?.camera === "near";
}

/** A turn in degrees from −180 to 180, without the noise of adding. */
const turned = (angle: number) =>
  Math.round((((angle % 360) + 540) % 360) * 100) / 100 - 180 + 0;

/** A length to a hundredth of a mm. */
const hundredth = (value: number) => Math.round(value * 100) / 100 + 0;

/**
 * Aligns the design that marks frame onto its print, where the device of the plate
 * shown finds the marks: the X1 on its overview photo, then with its close camera, or
 * the C1 on its scan. Each stage shows on the canvas; the move is one step.
 */
export async function alignToMarks(
  aligner: MarksAligner,
  asked: AlignAsked,
): Promise<MarksAligned> {
  try {
    return await aligning(aligner, asked);
  } finally {
    aligner.look(null);
  }
}

async function aligning(
  aligner: MarksAligner,
  asked: AlignAsked,
): Promise<MarksAligned> {
  const { history, plate } = aligner;
  const groups = markGroups(history.document).filter(
    (marks) => asked.group === undefined || marks.id === asked.group,
  );
  if (groups.length === 0) {
    return { result: "no-marks" };
  }
  const machine = marksDeviceOf(history.document, plate);
  if (machine !== "x1" && machine !== "c1") {
    return { result: "not-cutter", machine };
  }
  const device: MarksDevice = machine;
  const show = (
    stage: "photo" | "finding" | "close",
    found: readonly Point[] = [],
    done = 0,
    of = 0,
  ) =>
    aligner.look(
      marksLook(history.document, found, stage, done, of, aligner.window),
    );
  // The photo or scan: a new one where the device is paired and it may, else the one
  // under the drawing.
  const before = history.document;
  const lying =
    photoOf(device, before.bed?.photo) && bedPlate(before) === plate
      ? (before.bed?.photo as BedPhoto)
      : undefined;
  const paired =
    (device === "x1" ? aligner.laser : aligner.cutter)?.status().paired ===
    true;
  let photo = lying;
  let fetched = false;
  if (!asked.under && paired) {
    show("photo");
    const height = meanHeight(before.bed?.heights) ?? undefined;
    // Paired, so the device is there.
    const capture =
      device === "x1"
        ? await (aligner.laser as Laser).capture("far", asked.thickness, height)
        : await (aligner.cutter as Cutter).lastScan();
    const now = aligner.history.document;
    const { photo: taken, zone, outlines } = capture;
    aligner.commit(device === "x1" ? PHOTO_LABEL : SCAN_LABEL, [
      {
        type: "set-bed",
        bed: photographedBed(
          now.bed,
          taken,
          zone,
          device === "x1" ? now.bed?.heights : undefined,
          outlines,
          plate,
        ),
      },
    ]);
    photo = taken;
    fetched = true;
  }
  if (!photo) {
    return paired || asked.under
      ? { result: "no-photo", device }
      : { result: "no-device", device };
  }
  const image = aligner.picture(photo.src);
  if (!image) {
    return { result: "no-photo", device };
  }
  // The photo in mm on the canvas, where its plate lies.
  const offset: Point = [plateLeft(before, plate), plateTop(before, plate)];
  const corner: Point = [photo.x + offset[0], photo.y + offset[1]];
  const scale = image.width / photo.width;
  show("finding");
  const tries = groups.map((marks) => ({
    marks,
    found: findMarks(image, scale, corner, marks.centres),
  }));
  const whole = tries.filter(({ found }) =>
    found.marks.every((mark) => mark !== null),
  );
  if (whole.length === 0) {
    const best = Math.max(
      ...tries.map(
        ({ found }) => found.marks.filter((mark) => mark !== null).length,
      ),
    );
    return {
      result: "missing",
      device,
      found: best,
      candidates: Math.max(...tries.map(({ found }) => found.candidates)),
    };
  }
  if (whole.length > 1) {
    return { result: "several", groups: whole.map(({ marks }) => marks.id) };
  }
  const { marks, found } = whole[0] as (typeof whole)[number];
  const far = found.marks.map((mark) => (mark as { at: Point }).at);
  show("finding", far);
  const close =
    device === "x1" &&
    asked.near !== false &&
    paired &&
    aligner.laser?.captureMarks
      ? await closeLook(aligner, asked, far, offset, (done, of, so) =>
          show("close", so, done, of),
        )
      : null;
  const centres = close?.centres ?? far;
  const precision: MarksPrecision =
    device === "c1"
      ? "scan"
      : !close?.near
        ? "far"
        : close.near === far.length
          ? "near"
          : "mixed";
  // The marks as they lie now: the user may have moved the design, or taken its marks
  // away, while the camera looked, and where the print lies says nothing of that.
  const now = markGroups(history.document).find((each) => each.id === marks.id);
  if (!now) {
    return { result: "no-marks" };
  }
  const fit = fitMarks(now.centres, centres);
  const checked = checkedFit(device, fit, precision, now.centres);
  if (checked) {
    return checked;
  }
  return aligned(aligner, plate, now, fit, {
    device,
    precision,
    declined: close?.declined === true,
    fetched,
  });
}

/**
 * The marks' centres by the close camera, each where it found one clearly, else the
 * overview photo's; how many it found, and whether the user let the head move.
 */
async function closeLook(
  aligner: MarksAligner,
  asked: AlignAsked,
  far: readonly Point[],
  offset: Point,
  progress: (done: number, of: number, so: readonly Point[]) => void,
): Promise<{ centres: Point[]; near: number; declined: boolean }> {
  const laser = aligner.laser as Required<Laser>;
  const centres = [...far];
  let near = 0;
  // The head moves over the bed, in mm of the plate.
  const onBed = far.map(([x, y]): Point => [x - offset[0], y - offset[1]]);
  const shots = await laser.captureMarks(
    onBed,
    asked.thickness,
    aligner.confirm,
    (done, of) => progress(done, of, centres),
    meanHeight(aligner.history.document.bed?.heights) ?? undefined,
  );
  if (shots.result === "declined") {
    return { centres, near, declined: true };
  }
  shots.shots.forEach((shot, at) => {
    const found =
      shot &&
      markCentre(shot.image, shot.scale, shot.corner, onBed[at] as Point);
    if (found && found.spread <= MAX_SPREAD) {
      centres[at] = [found.at[0] + offset[0], found.at[1] + offset[1]];
      near += 1;
    }
  });
  return { centres, near, declined: false };
}

/** Why a fit may not move the design, or null where it may. */
function checkedFit(
  device: MarksDevice,
  fit: MarksFit,
  precision: MarksPrecision,
  design: readonly MarkPoint[],
): MarksAligned | null {
  // A small triangle measures its size less surely: the error of a mark on its sides.
  const longest = Math.max(
    ...design.map((point, at) => {
      const other = design[(at + 1) % design.length] as MarkPoint;
      return Math.hypot(point[0] - other[0], point[1] - other[1]);
    }),
  );
  const limit = RESIDUAL_LIMIT[precision === "mixed" ? "far" : precision];
  if (Math.abs(fit.scale - 1) > SCALE_LIMIT + limit / longest) {
    return { result: "scale", device, scale: fit.scale };
  }
  return fit.max > limit
    ? { result: "residual", device, error: hundredth(fit.max), limit }
    : null;
}

/** The step that lays the design onto the print, and what it came to. */
function aligned(
  aligner: MarksAligner,
  plate: number,
  /** The marks as the drawing has them now. */
  now: MarkGroup,
  fit: MarksFit,
  how: {
    device: MarksDevice;
    precision: MarksPrecision;
    declined: boolean;
    fetched: boolean;
  },
): MarksAligned {
  const document = aligner.history.document;
  // The step of the device moves the cut by the offset kept after a print of the O1, so
  // the design lies short of the print by it, and the cut lands on it.
  const less = cutOffset(
    document,
    plate,
    how.device,
    aligner.offsets?.() ?? {},
  );
  const [a, b, c, d, e, f] = fit.matrix;
  const matrix: typeof fit.matrix = less
    ? [a, b, c, d, e - less.x, f - less.y]
    : fit.matrix;
  const edit = alignedEdit(document, now, matrix);
  const [x, y] = framedMiddle(now);
  aligner.commit(ALIGN_LABEL, edit.operations);
  return {
    result: "aligned",
    ...how,
    ...(less ? { offset: [hundredth(less.x), hundredth(less.y)] } : {}),
    group: now.id,
    moved: edit.moved.length,
    angle: turned(fit.angle),
    shift: [
      hundredth(a * x + c * y + (matrix[4] as number) - x),
      hundredth(b * x + d * y + (matrix[5] as number) - y),
    ],
    error: hundredth(fit.max),
    residuals: fit.residuals.map(hundredth),
    scale: Math.round(fit.scale * 10_000) / 10_000,
  };
}

/** The group of the marks of objects selected: one of its marks, or of what it frames. */
export function selectedMarks(
  document: Document,
  selected: readonly string[],
): Id | undefined {
  return markGroups(document).find((marks) =>
    [...marks.objects, ...marks.frames].some((id) => selected.includes(id)),
  )?.id;
}

/** The device as the window names it. */
const NAMES: Record<MarksDevice, string> = { x1: "xTool X1", c1: "xTool C1" };

/** What aligning to marks came to, in a line of the window's language. */
export function alignedText(
  outcome: MarksAligned,
  locale: Locale,
  text: Text = textOf(locale),
): string {
  const number = (value: number) => formatNumber(locale, value);
  switch (outcome.result) {
    case "aligned":
      return (
        text("marks.aligned", {
          angle: number(outcome.angle),
          x: number(outcome.shift[0]),
          y: number(outcome.shift[1]),
          error: number(outcome.error),
          how: text(`marks.how.${outcome.precision}`),
        }) +
        (outcome.offset
          ? ` ${text("marks.offset", {
              x: number(outcome.offset[0]),
              y: number(outcome.offset[1]),
              device: NAMES[outcome.device],
            })}`
          : "") +
        (outcome.declined ? ` ${text("marks.declined")}` : "")
      );
    case "no-marks":
      return text("marks.noMarks");
    case "not-cutter":
      return text("marks.notCutter");
    case "no-device":
      return text("marks.noDevice", { device: NAMES[outcome.device] });
    case "no-photo":
      return text("marks.noPhoto", { device: NAMES[outcome.device] });
    case "missing":
      return text("marks.missing", {
        found: outcome.found,
        candidates: outcome.candidates,
      });
    case "several":
      return text("marks.several", { count: outcome.groups.length });
    case "scale":
      return text("marks.scale", {
        percent: number(Math.round(Math.abs(outcome.scale - 1) * 1000) / 10),
      });
    case "residual":
      return text("marks.residual", {
        error: number(outcome.error),
        limit: number(outcome.limit),
      });
  }
}

/** What placing the marks for a file of the O1 came to, in a line of the window's language. */
export function marksNoteText(
  note: MarksPlacedNote,
  locale: Locale,
  text: Text = textOf(locale),
): string {
  return note.result === "no-room"
    ? text("marks.noRoom", { by: formatNumber(locale, note.by) })
    : text(note.again ? "marks.placedAgain" : "marks.placed");
}

/** The ids of objects that the window names: at most as many as a document holds. */
function idsIn(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw
        .filter((id): id is string => typeof id === "string")
        .slice(0, MAX_SELECTED)
    : [];
}

/** The most ids of objects selected that the window's call reads. */
const MAX_SELECTED = 10_000;

/**
 * The window's call that aligns to marks, on the X1 or the C1 of the plate shown, as
 * align_to_marks does for the chat: what it came to in a line of the window's language,
 * and a refusal where nothing moved, which the sheet shows as one.
 */
export function alignMarksHandlers(
  ipcMain: LaserIpc,
  aligner: Omit<MarksAligner, "plate" | "window">,
  shown: () => number,
  locale: () => Locale,
): void {
  ipcMain.handle("laser-align-marks", (_event, thickness, selected) =>
    answered(async () => {
      const given = thicknessIn(thickness);
      const outcome = await alignToMarks(
        { ...aligner, plate: shown(), window: true },
        {
          thickness: given,
          group: selectedMarks(aligner.history.document, idsIn(selected)),
        },
      );
      const message = alignedText(outcome, locale());
      if (outcome.result !== "aligned") {
        throw new InputError(message);
      }
      return { ...outcome, message };
    }),
  );
}

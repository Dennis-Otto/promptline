/**
 * The sheet of the user's xTool devices. On top, the list of the X1 and the C1: each
 * paired or not, its working area and address, a check where the drawing is set up for
 * it, and a button that removes its pairing. A device chosen in the list sets the
 * artboard to its working area, as one step. Pairing a device searches the network for
 * both. Below the list, what the device chosen does: for the X1, its photo of the bed
 * with the material found on it and the test cross that aligns the camera with the
 * laser, and the detail photo of its close camera; for the C1, its last scan of the
 * mat. For both, whether the canvas shows the picture and the project keeps it. Plain functions, so that the tests run them without
 * a page; index.ts wires them to the DOM and to the calls of the main process.
 */
import { Camera, Check, FlaskConical, Plus, ScanLine, Trash2 } from "lucide";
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
import {
  BED_CAMERAS,
  type Bed,
  type BedCamera,
  meanHeight,
  type Point,
} from "../shared/document/bed.ts";
import { MACHINES, type Machine } from "../shared/document/machines.ts";
import {
  MATERIALS,
  type Material,
  materialEdit,
  materialOf,
} from "../shared/document/materials.ts";
import type { Document } from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";
import type { Edit } from "./tools/shapes.ts";

/** The devices of the sheet: the X1 and its cameras, the C1 and its scanner. */
export const SHEET_DEVICES = ["x1", "c1"] as const;
export type SheetDevice = (typeof SHEET_DEVICES)[number];

/** The name of a device in the texts of the sheet. */
export const DEVICE_NAMES: Record<SheetDevice, string> = { x1: "X1", c1: "C1" };

/** The icon of each device in the list: the camera of the X1, the scanner of the C1. */
const DEVICE_ICONS = { x1: Camera, c1: ScanLine } as const;

/** The kind that the C1 names itself by in the network; every other found is an X1. */
const C1_CODE = "DQ003";

/** Which device a device found in the network is. */
export function deviceOf(found: Pick<FoundLaser, "code">): SheetDevice {
  return found.code === C1_CODE ? "c1" : "x1";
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
  /** The preset of the material, or "" for another. */
  readonly material: string;
  readonly thickness: string;
  /** What the last call said, and whether it went wrong. */
  readonly message: string;
  readonly failed: boolean;
  /** The material that the last photo suggests, until the user takes it or another photo comes. */
  readonly suggestion: MaterialGuess | null;
  /** How far the detail photo that runs is: its photos done, of how many. */
  readonly mosaic: { readonly done: number; readonly of: number } | null;
  /** How many holders of the bed no area keeps free yet; all of them unless given. */
  readonly openHolders?: number | undefined;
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
    material: preset?.id ?? "",
    thickness: preset ? String(preset.thickness) : "3",
    message: "",
    failed: false,
    suggestion: null,
    mosaic: null,
  };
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
    SHEET_DEVICES.find((each) => each === machine) ??
    last ??
    SHEET_DEVICES.find((each) => statuses[each].paired) ??
    "x1"
  );
}

/** The labels of the steps that set the drawing up for each device. */
const USE_LABELS: Record<SheetDevice, string> = {
  x1: "Use the xTool X1",
  c1: "Use the xTool C1",
};

/**
 * The step that sets the drawing up for a device: the artboard its working area, and
 * a picture of the bed of the other device taken away, as it shows another bed; null
 * where the drawing is set up for it already.
 */
export function deviceEdit(
  document: Document,
  device: SheetDevice,
): Edit | null {
  const machine = MACHINES.find(({ id }) => id === device) as Machine;
  const { artboard, bed } = document;
  const operations: Operation[] = [];
  if (
    artboard.machine !== machine.id ||
    artboard.width !== machine.width ||
    artboard.height !== machine.height
  ) {
    operations.push({
      type: "set-artboard",
      artboard: {
        width: machine.width,
        height: machine.height,
        machine: machine.id,
      },
    });
  }
  if (bed?.photo && (bed.photo.camera === "scan") !== (device === "c1")) {
    operations.push({ type: "set-bed", bed: null });
  }
  return operations.length === 0
    ? null
    : { label: USE_LABELS[device], operations };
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
  "lid-open": "laser.problemLidOpen",
};

/** What went wrong with a call of a device, in the language of the window. */
export function laserProblemText(
  answer: Extract<LaserAnswer<unknown>, { ok: false }>,
  locale: Locale = "en",
  device: SheetDevice = "x1",
): string {
  return answer.problem === "input"
    ? answer.message
    : textOf(locale)(PROBLEM_KEYS[answer.problem], {
        message: answer.message,
        device: DEVICE_NAMES[device],
      });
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

/** What cutting around the print of the last scan drew, in a line. */
export function cutText(
  cut: { readonly shapes: number },
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return cut.shapes === 0
    ? text("laser.cutNone")
    : text("laser.cutDone", { count: cut.shapes });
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
  return shot.pieces.length === 0
    ? text("laser.shotNone")
    : text("laser.shot", {
        count: shot.pieces.length,
        area: formatNumber(locale, Math.round(shot.area / 10) / 10),
      });
}

/** What the test cross found, in a line. */
export function alignedText(aligned: Alignment, locale: Locale = "en"): string {
  const text = textOf(locale);
  return aligned.found === 0
    ? text("laser.alignedNone")
    : text("laser.aligned", { found: aligned.found, of: aligned.of });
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
  return machine === "x1" || machine === "c1"
    ? say("laser.deviceNamed", { device: machine.toUpperCase() })
    : say("laser.open");
}

/** The plate that the sheet lasers, of a drawing of several: which, of how many, and what lies on it. */
export interface LaserPlate {
  /** Counted from 0. */
  readonly at: number;
  readonly of: number;
  /** What lies on it, in words. */
  readonly what: string;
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
  return (
    `<div class="laser-step laser-plates"><p class="hint"><b>${say("plates.of", { at: plate.at + 1, of: plate.of })}</b> · ${escapeHtml(plate.what)}</p>` +
    `<div class="laser-step-buttons"><button type="button" data-laser="plate-open" class="laser-step-button"${busy}>${say("plates.openOne", { at: plate.at + 1 })}</button>` +
    `<button type="button" data-laser="plate-next" class="laser-step-button"${last ? " disabled" : busy}>${say("plates.next")}</button></div></div>`
  );
}

/**
 * The form of the sheet as HTML, for its state, the bed of the document and the
 * machine whose working area its artboard is; for a drawing of several plates, the
 * plate that the laser runs now.
 */
export function laserSheetHtml(
  state: LaserSheetState,
  bed: Bed | undefined,
  locale: Locale = "en",
  machine?: string,
  plate?: LaserPlate,
  library: readonly Material[] = MATERIALS,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey, values = {}) => escapeHtml(text(key, values));
  const busy = state.busy ? " disabled" : "";
  const plates = laserPlatesHtml(plate, locale, busy);
  const button = (action: string, label: string, kind = "", title = "") =>
    `<button type="button" data-laser="${action}"${kind ? ` class="${kind}"` : ""}${title ? ` title="${title}"` : ""}${busy}>${label}</button>`;
  // A step of the X1 with its own buttons under its hint, which keeps the buttons at
  // the bottom to closing and the photo.
  // What moves the head of the X1 and never ran on a real one is marked, until the
  // user tried it.
  const experimental = `<span class="experimental" title="${say("laser.experimentalHint")}">${say("laser.experimental")}</span>`;
  // In the row at the bottom, where the words would crowd it, a flask on the corner says as much.
  const flask = `<span class="experimental flask" role="img" aria-label="${say("laser.experimental")}">${iconSvg(FlaskConical)}</span>`;
  const step = (hint: MessageKey, buttons: string, untried = false) =>
    `<div class="laser-step"><p class="hint">${untried ? `${experimental} ` : ""}${say(hint)}</p><div class="laser-step-buttons">${buttons}</div></div>`;
  // While a detail photo runs, how far it is, and its button that cancels it.
  const message =
    state.busy && state.mosaic
      ? `<div class="laser-progress" role="status"><progress max="${state.mosaic.of}" value="${state.mosaic.done}"></progress><span>${escapeHtml(state.message)}</span><button type="button" data-laser="cancel-mosaic" class="laser-step-button">${say("laser.mosaicCancel")}</button></div>`
      : state.message
        ? `<p class="${state.failed ? "refusal" : "hint"}" role="status">${escapeHtml(state.message)}</p>`
        : "";
  const rows = SHEET_DEVICES.map((each) => {
    const status = state.statuses[each];
    const area = MACHINES.find(({ id }) => id === each) as Machine;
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
      machine === each
        ? `<span class="device-used" title="${say("laser.inUse")}">${iconSvg(Check)}</span>`
        : "";
    const forget = status.paired
      ? `<button type="button" class="device-forget" data-laser="forget:${each}" title="${say("laser.forgetDevice", { device: DEVICE_NAMES[each] })}" aria-label="${say("laser.forgetDevice", { device: DEVICE_NAMES[each] })}"${busy}>${iconSvg(Trash2)}</button>`
      : "";
    const chosen = each === state.device && !state.adding;
    return (
      `<li class="device-row${chosen ? " chosen" : ""}${status.paired ? " paired" : ""}">` +
      `<button type="button" class="device-use" data-laser="use:${each}"${chosen ? ' aria-current="true"' : ""}${busy}>` +
      `<span class="device-icon">${iconSvg(DEVICE_ICONS[each])}</span>` +
      `<span class="device-text"><span class="device-name">${name}</span><span class="device-detail">${size} · ${where}</span></span>` +
      `${used}</button>${forget}</li>`
    );
  }).join("");
  const list =
    `<ul class="device-list" aria-label="${say("laser.devices")}">${rows}</ul>` +
    (state.adding
      ? ""
      : `<button type="button" class="device-add" data-laser="add"${busy}>${iconSvg(Plus)}<span>${say("laser.addDevice")}</span></button>`);
  const check = (name: string, key: MessageKey, on: boolean) =>
    `<label class="setting"><span>${say(key)}</span><input type="checkbox" name="${name}"${on ? " checked" : ""}></label>`;
  const shown = bed?.photo
    ? `<div class="settings-group">${check("shown", "laser.showPhoto", bed.shown)}${check("kept", "laser.keepPhoto", bed.kept)}</div>`
    : "";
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
      `<div class="settings-group"><label class="setting"><span title="${say("laser.addressHintAny")}">${say("laser.address")}</span><input name="address" value="${escapeHtml(state.address)}" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="192.168.1.20"></label></div>` +
      message +
      `<div class="sheet-buttons">${button("back", say("laser.back"))}${button("pair-address", say("laser.pairAddress"))}${button("search", say("laser.search"), "primary")}</div>`
    );
  }
  if (!state.statuses[state.device].paired) {
    return (
      list +
      plates +
      `<p class="hint">${say(state.device === "c1" ? "laser.c1Unpaired" : "laser.unpaired")}</p>` +
      message +
      `<div class="sheet-buttons">${button("close", say("settings.closeShort"))}${button("add", say("laser.pair"), "primary")}</div>`
    );
  }
  if (state.device === "c1") {
    // Print on paper and scan it: the last scan with cut lines around the print.
    const cut = step(
      "laser.cutHint",
      button("cut-scan", say("laser.cut"), "laser-step-button"),
    );
    // With a scan under the drawing: what of a sheet used before is still free.
    const scanned =
      bed?.photo?.camera === "scan"
        ? step(
            "laser.freeHint",
            button("free", say("laser.free"), "laser-step-button"),
          )
        : "";
    return (
      list +
      plates +
      `<p class="hint">${say("laser.scanHint")}</p>` +
      cut +
      scanned +
      shown +
      message +
      `<div class="sheet-buttons">${button("close", say("settings.closeShort"))}${button("scan", say("laser.scan"), "primary")}</div>`
    );
  }
  const options = library
    .map(
      ({ id, name, thickness }) =>
        `<option value="${id}"${id === state.material ? " selected" : ""}>${escapeHtml(name[locale])} · ${formatNumber(locale, thickness)} mm</option>`,
    )
    .join("");
  const cameras = BED_CAMERAS.map(
    (camera) =>
      `<option value="${camera}"${camera === state.camera ? " selected" : ""}>${say(CAMERA_KEYS[camera])}</option>`,
  ).join("");
  return (
    list +
    plates +
    `<div class="settings-group">` +
    `<label class="setting"><span>${say("laser.camera")}</span><select name="camera">${cameras}</select></label>` +
    `<label class="setting"><span>${say("laser.material")}</span><select name="material"><option value=""${state.material ? "" : " selected"}>${say("laser.materialOther")}</option>${options}</select></label>` +
    `<label class="setting"><span>${say("laser.thickness")}</span><input name="thickness" value="${escapeHtml(state.thickness)}" inputmode="decimal" autocomplete="off" class="short"></label>` +
    `</div>` +
    suggestionHtml(state, locale) +
    step(
      "laser.onMaterialHint",
      button("on-material", say("laser.onMaterial"), "laser-step-button"),
      true,
    ) +
    step(
      "laser.measureHint",
      button("measure", say("laser.measure"), "laser-step-button") +
        button(
          "measure-points",
          say("laser.measurePoints"),
          "laser-step-button",
        ),
      true,
    ) +
    heightHtml(bed, locale, busy) +
    holdersHtml(bed, state.openHolders, locale, busy) +
    step(
      "laser.mosaicHint",
      button("capture-mosaic", say("laser.captureMosaic"), "laser-step-button"),
      true,
    ) +
    shown +
    step(
      "laser.alignHint",
      button("cross", say("laser.addCross"), "laser-step-button") +
        button("align", say("laser.align"), "laser-step-button"),
    ) +
    message +
    `<div class="sheet-buttons">${button("close", say("settings.closeShort"))}${button("capture-measured", `${say("laser.captureMeasured")}${flask}`, "", `${say("laser.experimental")}: ${say("laser.captureMeasuredHint")} ${say("laser.experimentalHint")}`)}${button("capture", say("laser.capture"), "primary")}</div>`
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
 * there are several, as long as the canvas shows the bed. Else the heights stay off
 * the canvas, where they would only stand in the way of the drawing.
 */
export function heightMarks(
  bed: Bed | undefined,
  chosen: readonly Point[] | null,
  locale: Locale = "en",
  measured = false,
): HeightMark[] {
  const heights =
    measured && bed && bed.shown !== false ? (bed.heights ?? []) : [];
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
 * What taking the suggested material changes: the preset chosen in the sheet, and the
 * step that sets the laser of each layer for it, as set_material does; no step where no
 * layer has a process that the material has values for. The thickness stays, as the
 * photo was made straight for it.
 */
export function takenSuggestion(
  state: LaserSheetState,
  document: Document,
  locale: Locale = "en",
  library: readonly Material[] = MATERIALS,
): { changes: Partial<LaserSheetState>; edit: Edit | null } {
  const preset =
    state.suggestion && materialOf(state.suggestion.material, library);
  if (!preset) {
    return { changes: { suggestion: null }, edit: null };
  }
  let edit: Edit | null = null;
  try {
    edit = materialEdit(document, preset, locale);
  } catch {
    edit = null;
  }
  return {
    changes: {
      material: preset.id,
      suggestion: null,
      message: textOf(locale)(edit ? "laser.taken" : "laser.takenNoLayer", {
        material: preset.name[locale],
      }),
      failed: false,
    },
    edit,
  };
}

/** The thickness in mm that the sheet says, or why it can't be. */
export function readThickness(
  value: string,
  locale: Locale = "en",
): number | string {
  const thickness = Number(value.trim().replace(",", "."));
  return value.trim() !== "" &&
    Number.isFinite(thickness) &&
    thickness >= 0 &&
    thickness <= 60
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

/** The bed with the photo shown or kept as the sheet's boxes say; null where nothing changes. */
export function bedToggled(
  bed: Bed | undefined,
  name: string,
  on: boolean,
): Bed | null {
  if (!bed || (name !== "shown" && name !== "kept") || bed[name] === on) {
    return null;
  }
  return { ...bed, [name]: on };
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

/** What the fields of the form say, by their names, for the state of the sheet. */
export function sheetFields(
  values: Readonly<Record<string, string>>,
): Partial<LaserSheetState> {
  const { address, camera, material, thickness } = values;
  return {
    ...(address === undefined ? {} : { address }),
    ...(camera === "far" || camera === "near" ? { camera } : {}),
    ...(material === undefined ? {} : { material }),
    ...(thickness === undefined ? {} : { thickness }),
  };
}

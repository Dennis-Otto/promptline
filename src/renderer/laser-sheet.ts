/**
 * The sheet of the user's X1: finding and pairing it, its photo of the bed with the
 * material found on it, whether the canvas shows the photo and the project keeps it,
 * and the test cross that aligns the camera with the laser. Plain functions, so that
 * the tests run them without a page; index.ts wires them to the DOM and to the calls
 * of the main process.
 */
import type { FoundLaser } from "../main/x1/discovery.ts";
import type { LaserAnswer, Shot } from "../main/x1/ipc.ts";
import type { Alignment, LaserStatus } from "../main/x1/laser.ts";
import type { LaserProblem } from "../main/x1/link.ts";
import {
  BED_CAMERAS,
  type Bed,
  type BedCamera,
} from "../shared/document/bed.ts";
import { MATERIALS } from "../shared/document/materials.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** What the sheet shows. */
export interface LaserSheetState {
  readonly status: LaserStatus;
  /** The lasers that the last search found, to pair one of them. */
  readonly found: readonly FoundLaser[];
  /** The address that the user typed, for a laser that the search doesn't reach. */
  readonly address: string;
  readonly camera: BedCamera;
  /** The preset of the material, or "" for another. */
  readonly material: string;
  readonly thickness: string;
  /** The distance of the empty bed from the red dot, as last measured, or null. */
  readonly bedDistance: number | null;
  /** What the last call said, and whether it went wrong. */
  readonly message: string;
  readonly failed: boolean;
}

/** The sheet as it opens: for the material of the document, by the overview camera. */
export function laserSheetState(
  status: LaserStatus,
  material: string | null,
): LaserSheetState {
  const preset = MATERIALS.find(({ id }) => id === material);
  return {
    status,
    found: [],
    address: status.ip ?? "",
    camera: "far",
    material: preset?.id ?? "",
    thickness: preset ? String(preset.thickness) : "3",
    bedDistance: null,
    message: "",
    failed: false,
  };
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
};

/** What went wrong with a call, in the language of the window. */
export function laserProblemText(
  answer: Extract<LaserAnswer<unknown>, { ok: false }>,
  locale: Locale = "en",
): string {
  return answer.problem === "input"
    ? answer.message
    : textOf(locale)(PROBLEM_KEYS[answer.problem], { message: answer.message });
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

/** The form of the sheet as HTML, for its state and the bed of the document. */
export function laserSheetHtml(
  state: LaserSheetState,
  bed: Bed | undefined,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const say = (key: MessageKey, values = {}) => escapeHtml(text(key, values));
  const button = (action: string, label: string, kind = "") =>
    `<button type="button" data-laser="${action}"${kind ? ` class="${kind}"` : ""}${state.status.busy ? " disabled" : ""}>${label}</button>`;
  const message = state.message
    ? `<p class="${state.failed ? "refusal" : "hint"}" role="status">${escapeHtml(state.message)}</p>`
    : "";
  if (!state.status.paired) {
    const found = state.found
      .map(
        (laser, index) =>
          `<li><span>${escapeHtml(laser.name)} · ${escapeHtml(laser.ip)}</span>${button(`pair:${index}`, say("laser.pair"), "laser-pair")}</li>`,
      )
      .join("");
    return (
      `<p class="hint">${say("laser.unpaired")}</p>` +
      (found ? `<ul class="laser-found">${found}</ul>` : "") +
      `<div class="settings-group"><label class="setting"><span title="${say("laser.addressHint")}">${say("laser.address")}</span><input name="address" value="${escapeHtml(state.address)}" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="192.168.1.20"></label></div>` +
      message +
      `<div class="sheet-buttons">${button("close", say("file.cancel"))}${button("pair-address", say("laser.pairAddress"))}${button("search", say("laser.search"), "primary")}</div>`
    );
  }
  const options = MATERIALS.map(
    ({ id, name, thickness }) =>
      `<option value="${id}"${id === state.material ? " selected" : ""}>${escapeHtml(name[locale])} · ${formatNumber(locale, thickness)} mm</option>`,
  ).join("");
  const cameras = BED_CAMERAS.map(
    (camera) =>
      `<option value="${camera}"${camera === state.camera ? " selected" : ""}>${say(CAMERA_KEYS[camera])}</option>`,
  ).join("");
  const check = (name: string, key: MessageKey, on: boolean) =>
    `<label class="setting"><span>${say(key)}</span><input type="checkbox" name="${name}"${on ? " checked" : ""}></label>`;
  return (
    `<p class="hint">${say("laser.paired", { name: state.status.name ?? "X1", ip: state.status.ip ?? "" })} ${button("forget", say("laser.forget"), "laser-forget")}</p>` +
    `<div class="settings-group">` +
    `<label class="setting"><span>${say("laser.camera")}</span><select name="camera">${cameras}</select></label>` +
    `<label class="setting"><span>${say("laser.material")}</span><select name="material"><option value=""${state.material ? "" : " selected"}>${say("laser.materialOther")}</option>${options}</select></label>` +
    `<label class="setting"><span>${say("laser.thickness")}</span><input name="thickness" value="${escapeHtml(state.thickness)}" inputmode="decimal" autocomplete="off" class="short"></label>` +
    `</div>` +
    `<div class="laser-measures"><p class="hint">${say("laser.measureHint")}</p>` +
    `<div class="laser-measure-buttons">${button("measure-bed", say("laser.measureBed"), "laser-measure")}${button("measure-material", say("laser.measureMaterial"), "laser-measure")}</div></div>` +
    (bed?.photo
      ? `<div class="settings-group">${check("shown", "laser.showPhoto", bed.shown)}${check("kept", "laser.keepPhoto", bed.kept)}</div>`
      : "") +
    `<p class="hint">${say("laser.alignHint")}</p>` +
    message +
    `<div class="sheet-buttons">${button("cross", say("laser.addCross"))}${button("align", say("laser.align"))}${button("capture", say("laser.capture"), "primary")}</div>`
  );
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
export function presetThickness(material: string): string | null {
  const preset = MATERIALS.find(({ id }) => id === material);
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
 * What a measurement by the red dot changes in the sheet: the bed keeps its distance,
 * the material takes its thickness from it, or the sheet says why it can't. A null
 * distance is a measurement that the user didn't confirm.
 */
export function measuredChanges(
  bedDistance: number | null,
  what: "bed" | "material",
  distance: number | null,
  locale: Locale = "en",
): Partial<LaserSheetState> {
  const text = textOf(locale);
  if (distance === null) {
    return { message: text("laser.measureDeclined"), failed: false };
  }
  if (what === "bed") {
    return {
      bedDistance: distance,
      message: text("laser.measuredBed", {
        distance: formatNumber(locale, Math.round(distance * 10) / 10),
      }),
      failed: false,
    };
  }
  if (bedDistance === null) {
    return { message: text("laser.measureBedFirst"), failed: true };
  }
  const thickness = Math.round((bedDistance - distance) * 10) / 10;
  if (!(thickness > 0 && thickness <= 60)) {
    return {
      message: text("laser.measureOdd", {
        thickness: formatNumber(locale, thickness),
      }),
      failed: true,
    };
  }
  return {
    thickness: String(thickness),
    message: text("laser.measuredMaterial", {
      thickness: formatNumber(locale, thickness),
    }),
    failed: false,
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

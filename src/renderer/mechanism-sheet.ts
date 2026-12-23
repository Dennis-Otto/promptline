/**
 * The sheet of a hinge or a lock: which kind, then only its own numbers, each with a
 * value that works for the thickness of the material; and the sheet of a living hinge
 * by its bend. A change of the kind draws the sheet again for that kind. As plain
 * functions, so that the tests run them without a page.
 */
import { plateGrid } from "../shared/document/free-place.ts";
import { boxOfIds } from "../shared/document/measure.ts";
import {
  freeRadius,
  KIT_THICKNESS,
  keptMechanism,
  kitRefusal,
  MECHANISM_KINDS,
  type Mechanism,
  type MechanismKind,
  mechanismDefaults,
  mechanismEdit,
} from "../shared/document/mechanism.ts";
import {
  type Document,
  type Id,
  plateLeft,
  plateTop,
} from "../shared/document/model.ts";
import { applyAll } from "../shared/document/operations.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { formatMm, parseMm } from "./inspector.ts";

/** A field of the sheet: its name, its unit, and whether it may stay empty, with what it then means. */
interface Field {
  readonly name: string;
  readonly unit: "mm" | "°" | "";
  readonly empty?: MessageKey;
  /** Whether 0 is a value, as no kerf or no play. */
  readonly zero?: boolean;
}

const COMMON: readonly Field[] = [
  { name: "thickness", unit: "mm" },
  { name: "clearance", unit: "mm", zero: true },
  { name: "kerf", unit: "mm", zero: true, empty: "mechanism.kerfAuto" },
];

const FIELDS: Record<MechanismKind, readonly Field[]> = {
  "pin-hinge": [
    { name: "knuckles", unit: "" },
    { name: "radius", unit: "mm", empty: "mechanism.radiusAuto" },
    { name: "pin", unit: "mm", empty: "mechanism.pinAuto" },
    { name: "opening", unit: "°" },
  ],
  latch: [
    { name: "width", unit: "mm" },
    { name: "length", unit: "mm" },
    { name: "travel", unit: "mm" },
  ],
  "number-lock": [
    { name: "code", unit: "" },
    { name: "diameter", unit: "mm" },
  ],
};

/**
 * What the sheet starts with: the thickness of the material, and the kerf of its layer
 * if any; or the numbers of a hinge or a lock that it changes; and what the user typed
 * before choosing another kind, of which the thickness, the play and the kerf stay.
 */
export interface MechanismSheetStart {
  readonly thickness: number;
  readonly kerf?: number | undefined;
  readonly mechanism?: Mechanism | undefined;
  readonly typed?: Readonly<Record<string, string>> | undefined;
}

/**
 * A number of a kit or of the material as its field starts with it: to a thousandth of a
 * mm, so that a kit of a sheet of 3.175 mm, or of a kerf of 0.125 mm, that only gets
 * another code keeps its fits.
 */
function startMm(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/** A field as HTML: its label, its input with its value or what empty means, its unit. */
function fieldHtml(
  locale: Locale,
  field: Field,
  value: string,
  label: string,
  hint: string | null,
): string {
  // The code of a lock is digits, no number for arrows to step, which lose its first 0.
  const kind =
    field.name === "code"
      ? ' maxlength="6"'
      : field.unit === ""
        ? ' inputmode="numeric"'
        : ' inputmode="decimal"';
  const placeholder = hint ? ` placeholder="${escapeHtml(hint)}"` : "";
  const input = `<input name="${field.name}" value="${escapeHtml(formatNumber(locale, value))}"${kind} autocomplete="off"${placeholder}>`;
  return (
    `<label class="setting"><span>${escapeHtml(label)}</span>` +
    (field.unit === ""
      ? input
      : `<span class="with-unit">${input}<span class="unit">${field.unit}</span></span>`) +
    "</label>"
  );
}

/**
 * The form of the sheet as HTML, in the language, for a kind: the kind to choose, then
 * the thickness, the play and the kerf, then the numbers of that kind, each with a value
 * that works for the thickness.
 */
export function mechanismSheetHtml(
  locale: Locale = "en",
  kind: MechanismKind = "pin-hinge",
  start: MechanismSheetStart = { thickness: 3 },
): string {
  const text = textOf(locale);
  // The numbers of the kind fit the thickness typed, where it is one that a kit takes.
  const typed = start.typed ?? {};
  const thick = parseMm(typed.thickness ?? "") ?? 0;
  const [thinnest, thickest] = KIT_THICKNESS;
  const defaults = mechanismDefaults(
    kind,
    thick >= thinnest && thick <= thickest ? thick : start.thickness,
  ) as unknown as Record<string, number | string | undefined>;
  const values: Record<string, string> = {
    thickness: startMm(start.thickness),
    clearance: "0.2",
    kerf: start.kerf === undefined ? "" : startMm(start.kerf),
  };
  // The numbers of the kit that the sheet changes, those not given left to their default.
  const own = start.mechanism as
    | Readonly<Record<string, number | string | undefined>>
    | undefined;
  if (own?.kind === kind) {
    for (const field of [...COMMON, ...FIELDS[kind]]) {
      const value = own[field.name];
      if (typeof value === "number") {
        values[field.name] = startMm(value);
      } else if (typeof value === "string") {
        values[field.name] = value;
      } else if (field.empty) {
        values[field.name] = "";
      }
    }
  }
  for (const { name } of COMMON) {
    values[name] = typed[name] ?? (values[name] as string);
  }
  const kinds = MECHANISM_KINDS.map(
    (each) =>
      `<option value="${each}"${each === kind ? " selected" : ""}>${escapeHtml(text(`mechanism.${each}`))}</option>`,
  ).join("");
  const fields = [...COMMON, ...FIELDS[kind]]
    .map((field) =>
      fieldHtml(
        locale,
        field,
        values[field.name] ?? String(defaults[field.name] ?? ""),
        text(`mechanism.${field.name}` as MessageKey),
        field.empty ? text(field.empty) : null,
      ),
    )
    .join("");
  return (
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("mechanism.kind"))}</span><select name="kind" data-mechanism="kind">${kinds}</select></label>` +
    `${fields}</div>` +
    `<p class="hint">${escapeHtml(text(`mechanism.hint.${kind}`))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-mechanism="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("mechanism.make"))}</button></div>`
  );
}

/**
 * The mechanism from the values of the form, or why it isn't one, in the language: a
 * field without a number, or what the numbers leave too thin, as the kit says it.
 */
export function readMechanismSheet(
  values: Readonly<Record<string, string | boolean>>,
  locale: Locale = "en",
): Mechanism | string {
  const text = textOf(locale);
  const kind =
    MECHANISM_KINDS.find((each) => each === values.kind) ?? "pin-hinge";
  const numbers: Record<string, number | string> = { kind };
  for (const field of [...COMMON, ...FIELDS[kind]]) {
    const typed = String(values[field.name] ?? "").trim();
    if (field.name === "code") {
      if (!/^\d{1,6}$/.test(typed)) {
        return text("mechanism.refusedCode");
      }
      numbers.code = typed;
      continue;
    }
    if (typed === "" && (field.empty || field.zero)) {
      continue;
    }
    const value = parseMm(typed);
    const label = text(`mechanism.${field.name}` as MessageKey);
    if (value === null || value < 0 || (value === 0 && !field.zero)) {
      return text(field.zero ? "mechanism.refusedZero" : "mechanism.refused", {
        field: label,
      });
    }
    numbers[field.name] = value;
  }
  const mechanism = numbers as unknown as Mechanism;
  // What the chat refuses, the sheet refuses too: a web too thin, a fit too tight.
  const refusal = kitRefusal(mechanism);
  if (!refusal) {
    return keptMechanism(mechanism);
  }
  return text(
    refusal.key,
    Object.fromEntries(
      Object.entries(refusal.values ?? {}).map(([name, value]) => [
        name,
        formatNumber(locale, formatMm(value)),
      ]),
    ),
  );
}

/** What the sheet of a living hinge starts from: the thickness and the kerf of the material, and how long the part is. */
export interface LivingSheetStart {
  readonly thickness: number;
  readonly kerf?: number | undefined;
  readonly length?: number | undefined;
}

/**
 * The form of the sheet of a living hinge as HTML, in the language: which way its line
 * runs, the radius and the angle of its bend. It starts with a quarter bend of the
 * radius from which on the slits leave room for it, or of as much as the part takes.
 */
export function livingSheetHtml(
  locale: Locale = "en",
  start: LivingSheetStart = { thickness: 3 },
): string {
  const text = textOf(locale);
  const { thickness, kerf, length = Number.POSITIVE_INFINITY } = start;
  const free = freeRadius(thickness, undefined, kerf);
  const most = Math.floor(length / (Math.PI / 2) - thickness / 2);
  const radius = Math.max(10, thickness, Math.min(free, most));
  const field = (name: "radius" | "angle", value: number, unit: string) =>
    `<label class="setting"><span>${escapeHtml(text(`living.${name}`))}</span>` +
    `<span class="with-unit"><input name="${name}" value="${escapeHtml(formatNumber(locale, formatMm(value)))}" inputmode="decimal" autocomplete="off"><span class="unit">${unit}</span></span></label>`;
  const lines = (["down", "across"] as const)
    .map(
      (line) =>
        `<option value="${line}">${escapeHtml(text(`living.${line}`))}</option>`,
    )
    .join("");
  return (
    `<div class="settings-group"><label class="setting"><span>${escapeHtml(text("living.line"))}</span><select name="line">${lines}</select></label>` +
    `${field("radius", radius, "mm")}${field("angle", 90, "°")}` +
    `<input type="hidden" name="thickness" value="${escapeHtml(formatMm(thickness))}"></div>` +
    `<p class="hint">${escapeHtml(text("living.hint", { thickness: formatNumber(locale, formatMm(thickness)), free: formatNumber(locale, formatMm(free)) }))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-living="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("living.make"))}</button></div>`
  );
}

/** The bend of a living hinge from the values of the form, or why it isn't one. */
export function readLivingSheet(
  values: Readonly<Record<string, string | boolean>>,
  locale: Locale = "en",
): { radius: number; angle: number; line: "down" | "across" } | string {
  const text = textOf(locale);
  const radius = parseMm(String(values.radius ?? ""));
  if (radius === null || radius <= 0) {
    return text("living.refused", { field: text("living.radius") });
  }
  const angle = parseMm(String(values.angle ?? ""));
  if (angle === null || angle <= 0 || angle > 360) {
    return text("living.refusedAngle");
  }
  const thickness = parseMm(String(values.thickness ?? ""));
  if (thickness !== null && radius < thickness) {
    return text("living.refusedTight", {
      radius: formatNumber(locale, formatMm(radius)),
      thickness: formatNumber(locale, formatMm(thickness)),
    });
  }
  return { radius, angle, line: values.line === "across" ? "across" : "down" };
}

/** How far a new kit stays from what lies on its plate, in mm. */
export const KIT_MARGIN = 5;

/**
 * Where a new kit goes when the pointer is on no place of the canvas: at the top left of
 * the free room of the plate, KIT_MARGIN from what lies there, rather than on the parts
 * of a box that the sheet of the box put at the same corner. Where the plate has no room
 * for it, at the top left of the plate. Throws as mechanismEdit does for numbers that
 * make no kit.
 */
export function freeKitAt(
  document: Document,
  kit: Mechanism,
  layer: Id,
  plate: number,
): [number, number] {
  const trial = mechanismEdit(document, kit, { x: 0, y: 0, layer });
  const box = boxOfIds(
    applyAll(document, trial.operations).document,
    trial.parts,
  ) as { x: number; y: number; width: number; height: number };
  const spot = plateGrid(document, plate).place(
    box.width,
    box.height,
    "top-left",
    KIT_MARGIN,
  );
  return spot
    ? [Math.ceil(spot.x - box.x), Math.ceil(spot.y - box.y)]
    : [plateLeft(document, plate) + 10, plateTop(document, plate) + 10];
}

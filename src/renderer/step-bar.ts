/**
 * The bar of the steps of a project made on several devices, above the canvas: each step
 * in its order, such as "1 · O1 drucken → 2 · X1 schneiden", with its button that opens
 * only that device's job in xTool Studio, its state (open, opened in xTool Studio, done)
 * and its box that the user ticks once the device made it; the device that cuts the
 * print, the mat of the C1, the device that comes next, and the offset between the
 * devices, measured or to measure. Plain functions, so that the tests run them without
 * a page.
 * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
 */
import {
  ArrowRight,
  Check,
  Crosshair,
  ExternalLink,
  LocateFixed,
} from "lucide";
import { marksOn } from "../shared/document/align-marks.ts";
import {
  type OffsetPair,
  type Offsets,
  offsetFor,
  pairName,
  pairOf,
} from "../shared/document/device-offset.ts";
import { isO1, takesModules } from "../shared/document/machines.ts";
import {
  C1_MATS,
  type Document,
  plateArtboard,
} from "../shared/document/model.ts";
import {
  type DeviceStep,
  deviceName,
  mayTakeSeveralDevices,
  nextStep,
  onSeveralDevices,
  printBefore,
  projectSteps,
  stepDevices,
  stepTitle,
} from "../shared/document/steps.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconOfSize } from "./page.ts";

/** The pairs of devices of the steps whose offset counts: each print and the device that cuts it after, once each. */
export function stepPairs(all: readonly DeviceStep[]): OffsetPair[] {
  const pairs = new Set<OffsetPair>();
  for (const step of all) {
    const before = printBefore(all, step);
    const pair = before ? pairOf(before.device, step.device) : null;
    if (pair) {
      pairs.add(pair);
    }
  }
  return [...pairs];
}

/** A number of mm as the bar shows it, to a hundredth, as "0,25" in German. */
function mm(value: number, locale: Locale): string {
  return formatNumber(locale, String(Math.round(value * 100) / 100));
}

/** One step as HTML: its box, its button, its state, and where it has them, the device that cuts and the mat. */
function stepHtml(
  document: Document,
  all: readonly DeviceStep[],
  step: DeviceStep,
  locale: Locale,
): string {
  const text = textOf(locale);
  const device = deviceName(step.device) || text("steps.noDevice");
  const title = stepTitle(text, step, document);
  const done = step.state === "done";
  const box = `<input type="checkbox" class="device-step-done" data-step-done="${escapeHtml(step.key)}"${done ? " checked" : ""} title="${escapeHtml(text("steps.doneHint", { device }))}" aria-label="${escapeHtml(`${text("steps.done")}: ${title}`)}">`;
  const open = `<button type="button" class="device-step-open" data-step-open="${escapeHtml(step.key)}" title="${escapeHtml(text("steps.open", { device }))}">${escapeHtml(title)}${iconOfSize(ExternalLink, 13)}</button>`;
  const state = `<span class="device-step-state">${escapeHtml(text(`steps.state.${step.state}`))}</span>`;
  // The device that cuts what the O1 printed on its plate, where the plate is the O1's.
  const plateMachine = plateArtboard(document, step.plate).machine;
  const before = printBefore(all, step);
  const cutter =
    before &&
    isO1(plateMachine) &&
    (step.device === "x1" || step.device === "c1")
      ? `<select class="device-step-cutter" data-step-cutter="${step.plate}" aria-label="${escapeHtml(text("steps.cutter"))}" title="${escapeHtml(text("steps.cutter"))}">${[
          "x1",
          "c1",
        ]
          .map(
            (each) =>
              `<option value="${each}"${each === step.device ? " selected" : ""}>${each.toUpperCase()}</option>`,
          )
          .join("")}</select>`
      : "";
  // The cut of a print with alignment marks lays itself onto the print first, where it
  // lies in the device
  // (docs/decisions/0504-alignment-marks-lay-the-cut-of-the-x1-or-the-c1-onto-the-print-of-the-o1.md).
  const align =
    before &&
    (step.device === "x1" || step.device === "c1") &&
    marksOn(document, step.plate)
      ? `<button type="button" class="device-step-align" data-step-align="${escapeHtml(step.key)}" title="${escapeHtml(text("steps.alignMarks", { device }))}">${iconOfSize(LocateFixed, 13)}${escapeHtml(text("laser.alignMarks"))}</button>`
      : "";
  const mat =
    step.device === "c1"
      ? `<select class="device-step-mat" data-step-mat aria-label="${escapeHtml(text("steps.mat"))}" title="${escapeHtml(text("steps.mat"))}">${C1_MATS.map(
          (each) =>
            `<option value="${each}"${each === (document.workflow?.mat ?? "adhesive-12") ? " selected" : ""}>${escapeHtml(text(`steps.mat.${each}`))}</option>`,
        ).join("")}</select>`
      : "";
  return `<span class="device-step-chip state-${step.state}" data-step="${escapeHtml(step.key)}">${box}${open}${state}${align}${cutter}${mat}</span>`;
}

/** What the bar says of the last thing that its buttons did, such as an alignment to marks. */
export interface StepSaid {
  readonly message: string;
  readonly failed: boolean;
}

/**
 * The bar of the steps as HTML; empty where the drawing is made on one device, which
 * needs no steps. The steps come in their order with an arrow between them; then the
 * device that comes next, and a button for each pair of devices whose offset counts,
 * saying the offset kept or asking to measure it; last what its buttons did, said.
 */
export function stepBarHtml(
  document: Document,
  offsets: Offsets,
  locale: Locale = "en",
  said?: StepSaid,
): string {
  // Most drawings take one device, which the window knows cheaply at each change.
  const all = mayTakeSeveralDevices(document) ? projectSteps(document) : [];
  if (!onSeveralDevices(all)) {
    return "";
  }
  const text = textOf(locale);
  const steps = all
    .map((step) => stepHtml(document, all, step, locale))
    .join(
      `<span class="device-step-arrow" aria-hidden="true">${iconOfSize(ArrowRight, 13)}</span>`,
    );
  const next = nextStep(all);
  const lead = next
    ? `<span class="device-step-next">${escapeHtml(text("steps.next", { device: deviceName(next.device) || text("steps.noDevice") }))}</span>`
    : `<span class="device-step-next all-done">${iconOfSize(Check, 13)}${escapeHtml(text("steps.allDone"))}</span>`;
  const pairs = stepPairs(all)
    .map((pair) => {
      const kept = offsetFor(offsets, pair);
      const label = kept
        ? text("steps.offset", {
            pair: pairName(pair),
            x: mm(kept.x, locale),
            y: mm(kept.y, locale),
          })
        : text("steps.measure", { pair: pairName(pair) });
      return `<button type="button" class="device-step-offset${kept ? "" : " unmeasured"}" data-step-offset="${pair}">${iconOfSize(Crosshair, 13)}${escapeHtml(label)}</button>`;
    })
    .join("");
  const status = said
    ? `<span class="device-step-said${said.failed ? " refusal" : ""}" role="status">${escapeHtml(said.message)}</span>`
    : "";
  return `<div class="device-steps">${steps}</div>${lead}${pairs}${status}`;
}

/** The devices of the steps in words, such as "O1 → X1", for the button of the title bar; null for a drawing of one device. */
export function stepsDeviceText(document: Document): string | null {
  const all = mayTakeSeveralDevices(document) ? projectSteps(document) : [];
  return onSeveralDevices(all) ? stepDevices(all).join(" → ") : null;
}

/** The device of the sheet of the devices that makes the next step, such as o1; undefined where none is next or the drawing takes one device. */
export function nextSheetDevice(
  document: Document,
): "x1" | "c1" | "o1" | undefined {
  const all = mayTakeSeveralDevices(document) ? projectSteps(document) : [];
  const next = onSeveralDevices(all) ? nextStep(all) : null;
  const device = next?.device;
  return isO1(device)
    ? "o1"
    : takesModules(device)
      ? "x1"
      : device === "c1"
        ? device
        : undefined;
}

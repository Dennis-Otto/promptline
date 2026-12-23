/**
 * The device in the title bar, and the bar of the steps of a project on several devices.
 */

import { locale } from "../../language.ts";
import { deviceButtonText, type SheetDevice } from "../../laser-sheet.ts";
import {
  type OffsetSheetState,
  offsetSheetHtml,
  offsetSheetState,
} from "../../offset-sheet.ts";
import { type StepSaid, stepBarHtml, stepsDeviceText } from "../../step-bar.ts";
import {
  current,
  documentMachine,
  laserState,
  settings,
} from "../state/index.ts";

/** The calls of a device, by default of the one chosen. */
export function deviceCalls(device: SheetDevice = laserState?.device ?? "x1") {
  return device === "c1"
    ? window.app.cutter
    : device === "o1"
      ? window.app.printer
      : window.app.laser;
}

/**
 * The button of the title bar names the device that the drawing is set up for, or the
 * devices of its steps, as "O1 → X1", whose bar shows above the canvas.
 */
export function showDeviceButton() {
  const name = document.querySelector(".device-button-name");
  if (name) {
    name.textContent =
      (current && stepsDeviceText(current)) ??
      deviceButtonText(documentMachine(), locale);
  }
  showSteps();
}

// A project made on several devices: the bar of its steps above the canvas, each step
// opening only its device's job in xTool Studio, ticked done by the user; and the sheet
// that measures the offset between two devices once.
// docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
/**
 * What the step bar was written of last; none before the first, which the page asks
 * for as it starts, before it comes to this line.
 */
let stepsAsked: readonly unknown[] | undefined;

/** The bar of the steps as the drawing and the offsets kept have it, hidden for a drawing of one device. */
export function showSteps() {
  const bar = document.querySelector<HTMLElement>("#step-bar");
  if (!bar) {
    return;
  }
  // Written anew where the drawing, its offsets, the language or what the bar said
  // changed: every paint asks, and the bar reckons the price of each step.
  const asked = [current, settings.deviceOffsets, locale, stepSaid];
  const html =
    stepsAsked?.length === asked.length &&
    stepsAsked.every((each, at) => each === asked[at])
      ? (bar.dataset.shown ?? "")
      : current
        ? stepBarHtml(current, settings.deviceOffsets, locale, stepSaid)
        : "";
  stepsAsked = asked;
  if (bar.dataset.shown !== html) {
    bar.innerHTML = html;
    bar.dataset.shown = html;
    bar.hidden = html === "";
  }
  if (document.querySelector<HTMLDialogElement>("#offset-sheet")?.open) {
    showOffsetSheet();
  }
}

/** What the bar says of its last alignment to marks, until another of its buttons. */
export let stepSaid: StepSaid | undefined;
export function setStepSaid(value: StepSaid | undefined): void {
  stepSaid = value;
}

export const stepBar = document.querySelector("#step-bar") as HTMLElement;

export const offsetSheet = document.querySelector(
  "#offset-sheet",
) as HTMLDialogElement;

export const offsetForm = document.querySelector(
  "#offset-form",
) as HTMLFormElement;

export let offsetState: OffsetSheetState = offsetSheetState();
export function setOffsetState(value: OffsetSheetState): void {
  offsetState = value;
}

/** The sheet of the offset again, with the numbers typed kept. */
export function showOffsetSheet(changes: Partial<OffsetSheetState> = {}) {
  const typed = Object.fromEntries(new FormData(offsetForm));
  offsetState = {
    ...offsetState,
    ...(typeof typed.x === "string" ? { x: typed.x } : {}),
    ...(typeof typed.y === "string" ? { y: typed.y } : {}),
    ...changes,
  };
  offsetForm.innerHTML = offsetSheetHtml(
    offsetState,
    settings.deviceOffsets,
    locale,
  );
}

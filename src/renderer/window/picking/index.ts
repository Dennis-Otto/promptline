/**
 * A choice that waits for a click on the canvas, with its hint.
 */

import { boxKnown } from "../../../shared/document/check.ts";
import type { MessageKey } from "../../../shared/i18n.ts";
import { text } from "../../language.ts";
import { objectAt, stillThere } from "../../tools/select.ts";
import { announcer, canvas } from "../elements/index.ts";
import { pointIn } from "../marks/index.ts";
import {
  type CanvasPick,
  current,
  measure,
  measurePicking,
  selection,
  setCanvasPick,
  setFollowHover,
  setMeasurePicking,
  setMeasurePoints,
  setPickHover,
  setTracePicking,
  tracePicking,
  view,
} from "../state/index.ts";

/**
 * Shows above the canvas what a click takes now, with the button that gives it up, as
 * Escape does; null hides it.
 */
// What the button of the hint does that ends the choice well, where it has one.
let pickAction: (() => void) | null = null;

export function showPickHint(
  hint: string | null,
  action?: { readonly label: string; readonly run: () => void },
) {
  let bar = document.querySelector<HTMLElement>("#pick-hint");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "pick-hint";
    const words = document.createElement("span");
    const go = document.createElement("button");
    go.type = "button";
    go.className = "pick-go";
    go.addEventListener("click", () => pickAction?.());
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "pick-cancel";
    cancel.addEventListener("click", () => {
      // As the key would come, from within the page, which the handlers of keys expect.
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    bar.append(words, go, cancel);
    canvas.parentElement?.append(bar);
  }
  bar.hidden = hint === null;
  announcer.bar(bar.id, hint);
  pickAction = action?.run ?? null;
  const [words, go, cancel] = bar.children as unknown as HTMLElement[];
  (words as HTMLElement).textContent = hint ?? "";
  (go as HTMLButtonElement).hidden = !action;
  (go as HTMLElement).textContent = action?.label ?? "";
  (cancel as HTMLElement).textContent = text("pick.cancel");
}

/** Its button, and whether it was pressed before, as that of a text that runs along a curve is. */
let pickButton: { button: HTMLElement; pressed: string | null } | null = null;

/** Begins a choice for the selected object, its button pressed until the click or Escape. */
export function pickOnCanvas(
  kind: CanvasPick["kind"],
  button: HTMLElement,
  hint: MessageKey,
) {
  endPick();
  endBedPick();
  const id = current ? stillThere(current, selection)[0] : undefined;
  setCanvasPick(id ? { kind, id } : null);
  pickButton = { button, pressed: button.getAttribute("aria-pressed") };
  button.setAttribute("aria-pressed", "true");
  showPickHint(text(hint));
}

/** Ends the choice for an object, where one waits for its click. */
export function endPick() {
  setCanvasPick(null);
  setFollowHover(null);
  setPickHover(null);
  if (pickButton?.pressed) {
    pickButton.button.setAttribute("aria-pressed", pickButton.pressed);
  } else {
    pickButton?.button.removeAttribute("aria-pressed");
  }
  pickButton = null;
  // The choice of a place on the bed is of the machine, not of the drawing: it stays.
  if (!(tracePicking || measurePicking)) {
    showPickHint(null);
  }
}

/** Gives up the choice of a place on the bed: of a blank to trace, or of where the red dot measures. */
export function endBedPick() {
  setTracePicking(false);
  setMeasurePicking(false);
  setMeasurePoints(null);
  delete canvas.dataset.measuring;
}

/** The object under the pointer for a choice, within 6 pixels of its outline at every zoom. */
export function pickHit(event: PointerEvent): string | null {
  return view && current
    ? objectAt(
        current,
        pointIn(event, view),
        (6 * window.devicePixelRatio) / view.scale,
        measure,
        boxKnown,
      )
    : null;
}

/**
 * Where the keyboard is, and how a panel is drawn anew without taking it away.
 */

import { HeldFocus, type KeyFocus, keyFocus } from "../../keys.ts";
import type { PanelRedraw } from "../../panel-redraw.ts";
import {
  entryOf,
  nextPart,
  TABBABLE,
  WINDOW_PARTS,
} from "../../window-parts.ts";
import { canvas } from "../elements/index.ts";

// Whose the next key is (keys.ts): the canvas's, or that of a control that the keyboard
// brought the focus to, by Tab or by the arrows of its bar.
export const heldFocus = new HeldFocus();

/** The options of the materials, as the layers and the artboard show them last. */
export let shownPicker = "";
export function setShownPicker(value: typeof shownPicker): void {
  shownPicker = value;
}

/** The control that had the focus last in each part of the window, by the part. */
const lastIn = new Map<string, HTMLElement>();

/** What takes the focus in a part of the window that shows; the part itself for the canvas. */
function controlsOf({ part, start }: (typeof WINDOW_PARTS)[number]) {
  const home = document.querySelector<HTMLElement>(part);
  const controls = !home
    ? []
    : start === null
      ? [home]
      : [...home.querySelectorAll<HTMLElement>(TABBABLE)];
  return controls.filter((control) =>
    control.checkVisibility({ visibilityProperty: true }),
  );
}

/**
 * Draws a panel anew with what the user has in hand in it (panel-redraw.ts); a control
 * that the keyboard brought the focus to keeps its keys as it is drawn anew.
 */
export function drawPanel(
  redraw: PanelRedraw,
  panel: HTMLElement,
  same: boolean,
  write: () => void,
) {
  const before = document.activeElement as HTMLElement | null;
  const again = redraw.draw(panel, before, same, write);
  if (before && again) {
    heldFocus.passOn(before, again);
  }
}

/** Where the focus is as a key comes to a part of the page. */
export function keyFocusAt(target: EventTarget | null): KeyFocus {
  const on = target instanceof Element ? target : document.body;
  return keyFocus({
    sheet: document.querySelector("dialog:modal") !== null,
    canvas:
      on === canvas || on === document.body || on === document.documentElement,
    field: on.matches("input, textarea, select"),
    held: heldFocus.has(on) || on.closest("#add-menu") !== null,
  });
}

export function wireFocus(): void {
  addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Tab") {
        heldFocus.tab();
        // The focus goes on once every handler had the key, before the page does more.
        setTimeout(() => heldFocus.tabbed());
      }
    },
    true,
  );
  addEventListener("focusin", (event) =>
    heldFocus.focused(event.target as Element),
  );
  addEventListener("focusin", (event) => {
    const control = event.target as HTMLElement;
    const home = WINDOW_PARTS.find(({ part }) => control.closest(part));
    if (home) {
      lastIn.set(home.part, control);
    }
  });
  // F6 goes to the next part of the window, Shift+F6 to the one before: past the objects of
  // the canvas and the controls of the others, which Tab goes through one by one.
  addEventListener("keydown", (event) => {
    if (
      event.key !== "F6" ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      document.querySelector("dialog[open]")
    ) {
      return;
    }
    event.preventDefault();
    const controls = WINDOW_PARTS.map(controlsOf);
    const to = nextPart(
      controls.map((each) => each.length > 0),
      WINDOW_PARTS.findIndex(({ part }) =>
        document.activeElement?.closest(part),
      ),
      event.shiftKey,
    );
    const { part, start } = WINDOW_PARTS[
      to ?? 0
    ] as (typeof WINDOW_PARTS)[number];
    const control =
      to === null
        ? undefined
        : entryOf(
            controls[to] as HTMLElement[],
            lastIn.get(part),
            (each) => start !== null && each.matches(start),
          );
    if (control) {
      // Its ring shows, and its keys are its own, as after Tab.
      heldFocus.hold(control);
      control.focus();
    }
  });
  addEventListener(
    "pointerdown",
    (event) => {
      const control = (event.target as Element).closest(
        "button, input, select, textarea, a, summary, [tabindex]",
      );
      if (control) {
        heldFocus.clicked(control);
      }
    },
    true,
  );
}

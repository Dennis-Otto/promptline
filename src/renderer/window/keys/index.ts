/**
 * The keyboard of the window: its shortcuts, the arrows in a field of numbers, and the
 * steps of a value.
 */

import { ChevronDown, ChevronUp } from "lucide";
import { tabForKey } from "../../doc-tabs.ts";
import { escapeHtml } from "../../html.ts";
import { steppedNumber } from "../../inspector.ts";
import { canvasTakes, leavesDrawing } from "../../keys.ts";
import { locale, text } from "../../language.ts";
import { iconSvg } from "../../layers.ts";
import { commandForKey } from "../../menu.ts";
import {
  fileForKey,
  historyForKey,
  toolForKey,
  typesText,
  zoomForKey,
  zoomStepForKey,
} from "../../page.ts";
import { typedDistance } from "../../size-tag.ts";
import { tabbedSelection } from "../../tools/groups.ts";
import { removeLast } from "../../tools/pen.ts";
import { draggedTo } from "../../tools/preview.ts";
import { moveEdit, nudgeOf, nudgeRun, removeEdit } from "../../tools/select.ts";
import { textMarked } from "../canvas-menu/index.ts";
import { run } from "../commands/index.ts";
import { nestSearching } from "../documents/index.ts";
import {
  canvas,
  inspector,
  panelPress,
  settingsSheet,
} from "../elements/index.ts";
import { keyFocusAt } from "../focus/index.ts";
import { moveTyped, nudging, setNudging } from "../gestures/index.ts";
import {
  closeVariables,
  completing,
  insertCompletion,
  showVariables,
} from "../inspector-fields/index.ts";
import { appearance } from "../kit/index.ts";
import { cancelGesture, endGuideDrag, sizeTag } from "../marks/index.ts";
import { mosaicGrowing, stopLook } from "../nesting/index.ts";
import { chooseTool, revealInspector } from "../panels/index.ts";
import { endPath, repaintPen } from "../pen/index.ts";
import { setCropping } from "../picture-steps/index.ts";
import { pointer } from "../rulers/index.ts";
import {
  openSettings,
  openShortcuts,
  shortcutsSheet,
} from "../settings/index.ts";
import {
  canvasPick,
  cropping,
  current,
  gesture,
  guideDrag,
  measurePicking,
  nudgesSent,
  pen,
  selection,
  setGesture,
  setSelection,
  setSpaceHeld,
  settings,
  spaceHeld,
  tracePicking,
} from "../state/index.ts";
import { commit, draw, repaint, sayTabbed } from "../view/index.ts";

/**
 * The field that a key goes to: where the key itself drew the inspector anew, as for a
 * step that waited for its frame, the field that took the place of its target.
 */
function fieldOfKey(event: KeyboardEvent): EventTarget | null {
  return event.target instanceof Element && !event.target.isConnected
    ? document.activeElement
    : event.target;
}

// Each field of a number has arrows up and down at its right, which step it as the
// arrow keys do: by 1, by 10 with Shift, by 0.1 with Alt. They come wherever a field of
// a number comes: in a field of the inspector at its right edge, in a sheet over the
// right end of the input. They are no buttons, so that the styles of the buttons around
// them don't reach them, and the keyboard has the arrow keys instead.
const NUMBER_FIELDS =
  'input[inputmode="decimal"]:not([data-stepper]), input[inputmode="numeric"]:not([data-stepper])';

// The field that each pair of arrows steps.
const steppedFields = new WeakMap<Element, HTMLInputElement>();

function addSteppers(root: ParentNode) {
  const inputs = [
    ...(root instanceof Element && root.matches(NUMBER_FIELDS) ? [root] : []),
    ...root.querySelectorAll(NUMBER_FIELDS),
  ] as HTMLInputElement[];
  for (const input of inputs) {
    const field = input.closest(".field");
    const row = input.parentElement;
    const beside = ["with-unit", "range", "setting"].some((kind) =>
      row?.classList.contains(kind),
    );
    if (!(field || beside)) {
      // A field of its own kind, such as of a layer, keeps its look; the arrow keys step it.
      continue;
    }
    input.dataset.stepper = "";
    const stepper = document.createElement("span");
    stepper.className = "stepper";
    stepper.setAttribute("aria-hidden", "true");
    const arrow = (
      way: string,
      icon: typeof ChevronUp,
      label: "field.stepUp" | "field.stepDown",
    ) =>
      `<span class="stepper-button" data-way="${way}" title="${escapeHtml(text(label))}">${iconSvg(icon).replace('class="lucide"', 'class="lucide stepper-icon"')}</span>`;
    stepper.innerHTML =
      arrow("ArrowUp", ChevronUp, "field.stepUp") +
      arrow("ArrowDown", ChevronDown, "field.stepDown");
    steppedFields.set(stepper, input);
    if (field) {
      field.append(stepper);
    } else {
      input.after(stepper);
    }
  }
}

export function wireKeys(): void {
  // Enter in a field of the inspector takes its value and leaves it, as Tab would, so
  // that the next Ctrl+Z undoes in the document.
  inspector.addEventListener("keydown", (event) => {
    const input = fieldOfKey(event);
    if (
      event.key === "Enter" &&
      input instanceof HTMLInputElement &&
      input.type !== "checkbox" &&
      (input !== event.target || !input.closest(".parameters"))
    ) {
      // Leaving the field takes its value, once.
      input.blur();
    }
  });
  // A press on the inspector or the layers finds the button that it began on, whatever
  // step comes meanwhile.
  for (const selector of ["#panel-inspector", "#panel-layers"]) {
    document
      .querySelector(selector)
      ?.addEventListener("pointerdown", () => panelPress.begin(), {
        capture: true,
      });
  }
  for (const type of ["pointerup", "pointercancel"]) {
    // The click comes with the end of the press, before the page does more.
    addEventListener(type, () => setTimeout(() => panelPress.end()));
  }
  // While the parameters are offered under a field, the arrow keys go through them, Enter
  // and Tab take the one marked and Escape closes them, before anything else takes the keys.
  addEventListener(
    "keydown",
    (event) => {
      if (!(completing && event.target === completing.field)) {
        return;
      }
      const { items, active } = completing;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        completing.active =
          (active + (event.key === "ArrowDown" ? 1 : items.length - 1)) %
          items.length;
        showVariables();
      } else if (event.key === "Enter" || event.key === "Tab") {
        insertCompletion(active);
      } else if (event.key === "Escape") {
        closeVariables();
      } else {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
  // In a field of a number, the arrow keys up and down step it, as one change.
  addEventListener(
    "keydown",
    (event) => {
      const input = event.target as HTMLInputElement;
      const mode = input?.getAttribute?.("inputmode");
      if (
        !(mode === "decimal" || mode === "numeric") ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return;
      }
      const stepped = steppedNumber(
        input.value,
        event.key,
        { shift: event.shiftKey, alt: event.altKey },
        locale,
      );
      if (stepped === null) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      input.value = stepped;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    true,
  );
  addSteppers(document);
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof Element && !node.closest("#marks")) {
          addSteppers(node);
        }
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
  // The arrows keep the focus where it is, and step the field that they belong to.
  document.addEventListener(
    "pointerdown",
    (event) => {
      if ((event.target as Element).closest?.(".stepper-button")) {
        event.preventDefault();
      }
    },
    true,
  );
  document.addEventListener(
    "click",
    (event) => {
      const arrow = (event.target as Element).closest?.<HTMLElement>(
        ".stepper-button",
      );
      const input = arrow?.parentElement
        ? steppedFields.get(arrow.parentElement)
        : undefined;
      if (!(arrow && input) || input.disabled || input.readOnly) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const stepped = steppedNumber(
        input.value,
        arrow.dataset.way ?? "",
        { shift: event.shiftKey, alt: event.altKey },
        locale,
      );
      if (stepped === null) {
        return;
      }
      input.value = stepped;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    true,
  );
  addEventListener("keydown", (event) => {
    const keys = {
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      inField:
        event.target instanceof Element &&
        event.target.matches("input, textarea, select"),
    };
    // The sheets of the settings and of the shortcuts keep the keys while they are open,
    // and another part of the page the keys that it took, such as the arrows of a menu.
    if (settingsSheet.open || shortcutsSheet.open || event.defaultPrevented) {
      return;
    }
    const focus = keyFocusAt(event.target);
    const forCanvas = canvasTakes(event, focus);
    // Space held over the canvas makes a drag move the view, whatever the tool, as in
    // every program of drawing, rather than move what lies under the pointer; meanwhile
    // it presses no button that has the focus.
    if (
      event.code === "Space" &&
      pointer &&
      !keys.inField &&
      !(event.ctrlKey || event.metaKey || event.altKey) &&
      forCanvas
    ) {
      event.preventDefault();
      if (!spaceHeld) {
        setSpaceHeld(true);
        canvas.dataset.space = "true";
        canvas.style.cursor = "";
      }
      return;
    }
    // F1, or ? outside a field, shows the shortcuts.
    if (event.key === "F1" || (event.key === "?" && !keys.inField)) {
      event.preventDefault();
      openShortcuts();
      return;
    }
    // Ctrl+, opens the settings where the page runs the shortcuts; macOS has its menu.
    if (
      event.key === "," &&
      event.ctrlKey &&
      !keys.inField &&
      appearance.platform !== "darwin"
    ) {
      event.preventDefault();
      openSettings();
      return;
    }
    // Escape in a field of the inspector puts its value back and leaves it; the words of
    // a text keep what was typed, as in xTool Studio, and leaving takes them.
    const left = event.key === "Escape" ? fieldOfKey(event) : null;
    if (left instanceof HTMLInputElement && inspector.contains(left)) {
      if (left.name !== "text") {
        left.value = left.defaultValue;
      }
      left.blur();
      return;
    }
    if (pen.draft && !keys.inField && forCanvas) {
      if (event.key === "Enter" || event.key === "Escape") {
        event.preventDefault();
        void endPath();
        return;
      }
      if (event.key === "Backspace" || event.key === "Delete") {
        event.preventDefault();
        pen.draft = removeLast(pen.draft);
        repaintPen();
        return;
      }
    }
    const file = fileForKey(keys, appearance.platform);
    const tabCommand = tabForKey(keys, appearance.platform);
    // A sheet works on the drawing behind it, which no key takes away under it.
    if (focus === "sheet" && leavesDrawing(file ?? tabCommand)) {
      event.preventDefault();
      return;
    }
    if (file) {
      event.preventDefault();
      if (file === "new" || file === "open") {
        void endPath();
      }
      void window.app.project(file);
      return;
    }
    if (tabCommand) {
      event.preventDefault();
      void endPath();
      void window.app.project(tabCommand);
      return;
    }
    // Escape ends a nesting that searches, and the parts stay where they were; a detail
    // photo after its photo of the moment.
    if (event.key === "Escape" && (nestSearching || mosaicGrowing)) {
      void stopLook();
      return;
    }
    // The rest acts on the canvas: under a sheet, and with the focus of the keyboard on a
    // button, the drawing behind stays as it is.
    if (!forCanvas) {
      return;
    }
    // Undo and redo undo the drawing unless a field of typed text has the keys: a box
    // to tick, a slider or a list chosen from last has no undo of its own.
    const step = historyForKey(
      { ...keys, inField: typesText(event.target) },
      appearance.platform,
    );
    if (step) {
      event.preventDefault();
      nudgesSent.forget();
      void window.app[step]();
      return;
    }
    // Escape puts back a guide that a drag moves.
    if (event.key === "Escape" && guideDrag) {
      endGuideDrag();
      repaint();
      return;
    }
    // Escape ends cropping before it does anything else.
    if (event.key === "Escape" && cropping) {
      cancelGesture();
      setCropping(null);
      return;
    }
    // While a side, a curve or an object is chosen, Escape gives that up alone.
    const picking = canvasPick || tracePicking || measurePicking;
    if (
      event.key === "Escape" &&
      !picking &&
      (gesture || selection.length > 0)
    ) {
      // Escape cancels a drag first, then empties the selection.
      if (gesture) {
        cancelGesture();
      } else {
        setSelection([]);
      }
      repaint();
      return;
    }
    // On the canvas, Tab selects the objects one by one, Shift+Tab back; past the last
    // the focus goes on out of it, so that the keys never stay caught there.
    if (
      event.key === "Tab" &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      document.activeElement === canvas &&
      current &&
      !gesture
    ) {
      const next = tabbedSelection(current, selection, event.shiftKey);
      setSelection(next ?? []);
      if (next) {
        event.preventDefault();
        revealInspector();
        sayTabbed(current, next);
      }
      repaint();
      return;
    }
    // While a drag moves the selection, digits type how far it goes; Enter puts it there.
    // Both are the drag's alone: no other shortcut sees them, nor the Enter that edits
    // the points of a rectangle.
    if (gesture?.kind === "move" && !keys.inField) {
      const typed = typedDistance(gesture.typed, event.key);
      if (typed !== null) {
        event.preventDefault();
        event.stopImmediatePropagation();
        gesture.typed = typed;
        moveTyped(gesture);
        return;
      }
      if (event.key === "Enter" && gesture.typed !== "") {
        event.preventDefault();
        event.stopImmediatePropagation();
        const done = gesture;
        setGesture(null);
        sizeTag.hidden = true;
        void commit(done.edit);
        repaint();
        return;
      }
    }
    if (current && selection.length > 0 && !keys.inField) {
      const nudge = nudgeOf(
        event.key,
        event.shiftKey,
        settings.nudge,
        settings.bigNudge,
      );
      if (nudge) {
        // The nudges in a row of one selection come back with one undo.
        event.preventDefault();
        const run = nudgeRun(nudging, selection, performance.now());
        setNudging(run);
        // From where the nudges before it put the objects, though they aren't back yet.
        const from = nudgesSent.from(current, selection);
        const moved = moveEdit(from, selection, ...nudge, true);
        // The canvas shows the nudge at once, as a drag does; the step and the panels
        // follow once the history has it, which takes a moment for thousands of objects.
        if (moved) {
          draw(draggedTo(from, moved.operations), "sharp");
          const asked = commit({ ...moved, joins: run.key });
          nudgesSent.sent(selection, moved.operations);
          void asked.then((taken) => nudgesSent.answered(taken));
        }
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        void commit(removeEdit(current, selection));
        return;
      }
    }
    const command = commandForKey(keys, appearance.platform);
    // Text marked in the chat or a panel copies as text, not the selection of the canvas.
    if (command === "copy" && textMarked()) {
      return;
    }
    if (command) {
      event.preventDefault();
      void run(command);
      return;
    }
    const zoomStep = zoomStepForKey(keys, appearance.platform);
    if (zoomStep) {
      event.preventDefault();
      document
        .querySelector<HTMLElement>(`#titlebar [data-command="${zoomStep}"]`)
        ?.click();
      return;
    }
    const zoomTo = zoomForKey({ ...keys, code: event.code });
    if (zoomTo) {
      event.preventDefault();
      void run(zoomTo);
      return;
    }
    const tool = toolForKey(keys);
    if (tool) {
      chooseTool(tool);
    }
  });
}

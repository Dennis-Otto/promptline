/**
 * The fields of the inspector while the user types: colours, the engraving, and the
 * variables of a formula.
 */

import {
  engravingRaster,
  type Raster,
  unadjusted,
} from "../../../shared/document/dither.ts";
import type { Document } from "../../../shared/document/model.ts";
import { gradientEdit, recolored } from "../../gradient-editor.ts";
import {
  fieldEdit,
  matchingVariables,
  typedName,
  type Variable,
  variablesMenuHtml,
  variablesOf,
} from "../../inspector.ts";
import { canvasTakes } from "../../keys.ts";
import { locale } from "../../language.ts";
import { takenOnLeaving } from "../../panel-redraw.ts";
import { stillThere } from "../../tools/select.ts";
import type { Edit } from "../../tools/shapes.ts";
import { inspector } from "../elements/index.ts";
import { keyFocusAt } from "../focus/index.ts";
import {
  GROUPS_KEY,
  inspectorRedraw,
  openGroups,
  shownGradient,
} from "../inspector/index.ts";
import { engraveChosen } from "../paths/index.ts";
import {
  current,
  currentTab,
  measure,
  selectedStop,
  selection,
} from "../state/index.ts";
import { commit } from "../view/index.ts";

// The picker of colours: a click on the swatch of a colour opens it under its field,
// with none, the palette and the picker of the system; a choice is one step, as typing
// the colour is, and Escape or a click elsewhere closes it.
export function closePicker() {
  inspector.querySelector(".color-picker")?.remove();
}

export async function chooseColor(
  field: "fill" | "stroke" | "stop",
  color: string,
) {
  closePicker();
  if (field === "stop") {
    const gradient = shownGradient();
    if (current && gradient && selectedStop !== null) {
      await commit(
        gradientEdit(
          current,
          selection,
          recolored(gradient, selectedStop, color.toLowerCase()),
        ),
      );
    }
    return;
  }
  if (current) {
    const edit = fieldEdit(current, selection, field, color, measure, locale);
    if (edit && typeof edit !== "string") {
      await commit(edit);
    }
  }
}

// A picture engraved by the page, which has CanvasKit, or as it came; a new mode keeps
// the adjustments, Invert swaps light and dark, and Reset takes the adjustments back.
export function engraveMode(shown: Document, mode: string) {
  const id = stillThere(shown, selection)[0] as string;
  const picture = shown.objects[id];
  const before = picture?.kind === "image" ? picture.raster : undefined;
  const raster =
    mode === "reset"
      ? before
        ? unadjusted(before)
        : null
      : mode === "none"
        ? null
        : mode === "optimize"
          ? // What suits a laser, on a dark material where it was inverted, at
            // the lines that it had.
            {
              ...engravingRaster(before?.invert ? "dark" : "light"),
              ...(before?.linesPerMm ? { linesPerMm: before.linesPerMm } : {}),
            }
          : mode === "invert" || mode === "levels"
            ? before
              ? { ...before, [mode]: !before[mode] }
              : null
            : ({ ...before, mode } as Raster);
  void engraveChosen(id, raster);
}

// "More …" opens or closes below the buttons, and stays so for the next selection.
export function toggleMore(button: HTMLElement) {
  const opened = button.getAttribute("aria-expanded") !== "true";
  button.setAttribute("aria-expanded", String(opened));
  const area = inspector.querySelector<HTMLElement>("#more-actions");
  if (area) {
    area.hidden = !opened;
  }
  const open = new Set(openGroups());
  if (opened) {
    open.add("more");
  } else {
    open.delete("more");
  }
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify([...open]));
  } catch {
    // Without the storage, "More …" stays as it is until the next selection.
  }
}

// The parameters under a field that takes a formula, as "=" begins one or a name in it
// is typed: those whose names fit, the first marked, which a click, Enter or Tab puts
// in place of what is typed of it. The field keeps its focus, so that Enter or leaving
// it takes the formula, as typing does.
let variablesMenu: HTMLElement | null = null;

export let completing: {
  field: HTMLInputElement;
  start: number;
  items: Variable[];
  active: number;
} | null = null;

export function closeVariables() {
  variablesMenu?.remove();
  variablesMenu = null;
  completing = null;
}

export function showVariables() {
  if (!completing) {
    return;
  }
  if (!variablesMenu) {
    const menu = document.createElement("div");
    menu.className = "variables-menu glass";
    menu.setAttribute("role", "listbox");
    // A press on the list keeps the cursor in the field.
    menu.addEventListener("mousedown", (event) => event.preventDefault());
    menu.addEventListener("click", (event) => {
      const item = (event.target as Element).closest<HTMLElement>(
        "[data-insert]",
      );
      if (item && completing) {
        insertCompletion(
          completing.items.findIndex(
            (each) => each.name === item.dataset.insert,
          ),
        );
      }
    });
    document.body.append(menu);
    variablesMenu = menu;
  }
  variablesMenu.innerHTML = variablesMenuHtml(
    completing.items,
    locale,
    completing.active,
  );
  const box = completing.field.getBoundingClientRect();
  variablesMenu.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - 328))}px`;
  variablesMenu.style.top = `${box.bottom + 4}px`;
}

/** Offers the parameters whose names fit what is typed before the cursor of a field. */
function offerVariables(field: HTMLInputElement) {
  const caret = field.selectionStart ?? field.value.length;
  const typed = typedName(
    field.value,
    caret,
    field.dataset.formula === "field",
  );
  const own =
    field.name === "parameter-expression"
      ? (field.closest<HTMLElement>("[data-parameter]")?.dataset.parameter ??
        null)
      : null;
  const items =
    typed && current
      ? matchingVariables(variablesOf(current, locale, own), typed.typed)
      : [];
  if (!typed || items.length === 0) {
    closeVariables();
    return;
  }
  const before = completing?.field === field ? completing.active : 0;
  completing = {
    field,
    start: typed.start,
    items,
    active: Math.min(before, items.length - 1),
  };
  showVariables();
}

/** Puts the parameter of the list in place of what is typed of its name. */
export function insertCompletion(index: number) {
  const chosen = completing?.items[index];
  if (!(completing && chosen)) {
    return;
  }
  const { field, start } = completing;
  const caret = field.selectionStart ?? field.value.length;
  field.value = `${field.value.slice(0, start)}${chosen.name}${field.value.slice(caret)}`;
  field.setSelectionRange(
    start + chosen.name.length,
    start + chosen.name.length,
  );
  closeVariables();
  // Set by the page, the value takes leaving the field, or Enter, to commit.
  inspectorRedraw.typed(field);
  takenOnLeaving(field);
}

/** Whether the outlines of letters are being made, which a second press then leaves be. */
let changingLetters = false;

/**
 * The step of a button of the letters for the selection, whose outlines the workers may
 * take a while to make: made again where the drawing changed meanwhile. False where
 * nothing of the selection takes it.
 */
export async function changeLetters(
  button: HTMLElement,
  make: (shown: Document, ids: string[]) => Promise<Edit | string>,
): Promise<boolean> {
  if (changingLetters) {
    return true;
  }
  changingLetters = true;
  button.setAttribute("aria-busy", "true");
  try {
    const chosen = selection;
    const tab = currentTab;
    let shown = current;
    // In the drawing of another tab, the same ids name other objects.
    while (shown && currentTab === tab) {
      const made = await make(shown, stillThere(shown, chosen));
      if (current === shown) {
        if (typeof made === "string") {
          return false;
        }
        void commit(made);
        return true;
      }
      shown = current;
    }
    return true;
  } finally {
    changingLetters = false;
    button.removeAttribute("aria-busy");
  }
}

export function wireInspectorFields(): void {
  inspector.addEventListener("input", (event) => {
    const field = event.target;
    inspectorRedraw.typed(field);
    if (field instanceof HTMLInputElement && field.dataset.formula) {
      offerVariables(field);
    }
  });
  inspector.addEventListener("focusout", (event) => {
    if (completing && event.target === completing.field) {
      closeVariables();
    }
  });
  addEventListener("pointerdown", (event) => {
    const target = event.target as Element;
    if (!target.closest(".color-picker, [data-pick]")) {
      closePicker();
    }
  });
  addEventListener("keydown", (event) => {
    if (
      canvasTakes(event, keyFocusAt(event.target)) &&
      event.key === "Escape" &&
      inspector.querySelector(".color-picker")
    ) {
      closePicker();
    }
  });
}

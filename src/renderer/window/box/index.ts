/**
 * The sheet of a finger box.
 */

import { openCutLayer } from "../../../shared/document/model.ts";
import { locale, text } from "../../language.ts";
import { boxWords } from "../../object-name.ts";
import {
  boxEdit,
  boxSheetHtml,
  generatorsLoaded,
  readBoxSheet,
  sheetsLoaded,
} from "../later/index.ts";
import { pointer } from "../rulers/index.ts";
import { sheetDone, sheetKerf, sheetThickness } from "../sheet-parts/index.ts";
import { current } from "../state/index.ts";
import { previewSheet } from "../view/index.ts";

// The sheet of a box with finger joints: its panels come where the context menu
// opened, as a group to cut, in one step.
const boxSheet = document.querySelector("#box-sheet") as HTMLDialogElement;

const boxForm = document.querySelector("#box-form") as HTMLFormElement;

/** Where the panels start, on the artboard: where the pointer was, or its corner. */
let boxAt: [number, number] = [10, 10];

export async function openBoxSheet() {
  await Promise.all([sheetsLoaded(), generatorsLoaded()]);
  if (!current) {
    return;
  }
  boxAt = pointer ? [Math.round(pointer[0]), Math.round(pointer[1])] : [10, 10];
  boxForm.innerHTML = boxSheetHtml(locale, {
    thickness: sheetThickness(current),
    kerf: sheetKerf(current),
  });
  boxSheet.showModal();
  boxForm.querySelector<HTMLInputElement>('input[name="width"]')?.focus();
  showBoxPreview();
}

boxForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-box="cancel"]')) {
    boxSheet.close();
  }
});

/** The panels of the box that the sheet makes, or why it can't. */
function boxMade(): ReturnType<typeof boxEdit> | string | null {
  if (!current) {
    return null;
  }
  const values: Record<string, string | boolean> = {};
  for (const input of boxForm.querySelectorAll<HTMLInputElement>("input")) {
    values[input.name] =
      input.type === "checkbox" ? input.checked : input.value;
  }
  const size = readBoxSheet(values, locale);
  const layer = openCutLayer(current);
  let made: ReturnType<typeof boxEdit> | string;
  try {
    made =
      typeof size === "string"
        ? size
        : !layer
          ? text("icons.locked")
          : boxEdit(current, size, {
              x: boxAt[0],
              y: boxAt[1],
              layer: layer.id,
              words: boxWords(locale),
            });
  } catch {
    // Only its numbers make no box.
    made = text("refused.box");
  }
  return made;
}

const showBoxPreview = previewSheet(boxSheet, boxForm, boxMade);

boxForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(boxSheet, boxForm, boxMade(), (made) => made.panels);
});

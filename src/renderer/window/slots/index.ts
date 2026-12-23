/**
 * The sheet that scales the selection while its slots keep the thickness of the
 * material.
 */

import { refusalWords } from "../../../shared/refusal.ts";
import { locale } from "../../language.ts";
import { stillThere } from "../../tools/select.ts";
import type { Edit } from "../../tools/shapes.ts";
import { generators, generatorsLoaded } from "../later/index.ts";
import {
  hideRefusal,
  sheetDone,
  sheetThickness,
} from "../sheet-parts/index.ts";
import { current, selection } from "../state/index.ts";
import { formValues } from "../test-grids/index.ts";
import { previewSheet } from "../view/index.ts";

// The sheet that scales the selection while its slots and tabs keep the thickness of
// the material, as a kit of plates such as a plane, in one step.
const slotsSheet = document.querySelector("#slots-sheet") as HTMLDialogElement;

const slotsForm = document.querySelector("#slots-form") as HTMLFormElement;

/** The objects that the sheet scales. */
let slotsObjects: string[] = [];

export async function openSlotsSheet() {
  await generatorsLoaded();
  const objects = current ? stillThere(current, selection) : [];
  if (!current || objects.length === 0) {
    return;
  }
  slotsObjects = objects;
  const thickness = sheetThickness(current);
  slotsForm.innerHTML = generators.slotsSheetHtml(locale, {
    thickness,
    from: generators.slotWidthOf(current, objects, thickness),
  });
  slotsSheet.showModal();
  slotsForm.querySelector<HTMLInputElement>('input[name="scale"]')?.focus();
  showSlotsPreview();
}

slotsForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-slots="cancel"]')) {
    slotsSheet.close();
  }
});

hideRefusal(slotsForm);

/** The selection scaled keeping its slots, or why it can't. */
function slotsMade(): Edit | string | null {
  if (!current || slotsObjects.length === 0) {
    return null;
  }
  const wanted = generators.readSlotsSheet(formValues(slotsForm), locale);
  if (typeof wanted === "string") {
    return wanted;
  }
  try {
    return generators.bringSlotsEdit(current, slotsObjects, wanted);
  } catch (error) {
    return refusalWords(error, locale);
  }
}

const showSlotsPreview = previewSheet(slotsSheet, slotsForm, slotsMade);

slotsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const objects = slotsObjects;
  sheetDone(slotsSheet, slotsForm, slotsMade(), () => objects);
});

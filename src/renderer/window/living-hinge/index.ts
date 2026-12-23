/**
 * The sheet of a living hinge, the cuts that let a part bend.
 */

import { refusalWords } from "../../../shared/refusal.ts";
import { locale } from "../../language.ts";
import { stillThere } from "../../tools/select.ts";
import type { Edit } from "../../tools/shapes.ts";
import { generators, generatorsLoaded } from "../later/index.ts";
import {
  hideRefusal,
  sheetDone,
  sheetKerf,
  sheetThickness,
} from "../sheet-parts/index.ts";
import { current, selection } from "../state/index.ts";
import { formValues } from "../test-grids/index.ts";
import { previewSheet } from "../view/index.ts";

// The sheet of a living hinge for a bend: the cuts across the one part selected, as
// long as the middle of the material round the bend, in one step.
const livingSheet = document.querySelector(
  "#living-sheet",
) as HTMLDialogElement;

const livingForm = document.querySelector("#living-form") as HTMLFormElement;

/** The part that the sheet bends. */
let livingPart: string | null = null;

export async function openLivingSheet() {
  await generatorsLoaded();
  const [part, ...more] = current ? stillThere(current, selection) : [];
  if (!(current && part) || more.length > 0) {
    return;
  }
  livingPart = part;
  livingForm.innerHTML = generators.livingSheetHtml(locale, {
    thickness: sheetThickness(current),
    kerf: sheetKerf(current),
    length: generators.boxOfIds(current, [part])?.width,
  });
  livingSheet.showModal();
  livingForm.querySelector<HTMLInputElement>('input[name="radius"]')?.focus();
  showLivingPreview();
}

livingForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-living="cancel"]')) {
    livingSheet.close();
  }
});

hideRefusal(livingForm);

/** The cuts of the living hinge that the sheet adds, or why it can't. */
function livingMade(): (Edit & { id: string }) | string | null {
  if (!(current && livingPart)) {
    return null;
  }
  const bend = generators.readLivingSheet(formValues(livingForm), locale);
  if (typeof bend === "string") {
    return bend;
  }
  try {
    return generators.livingHingeEdit(current, livingPart, {
      ...bend,
      thickness: sheetThickness(current),
    });
  } catch (error) {
    return refusalWords(error, locale);
  }
}

const showLivingPreview = previewSheet(livingSheet, livingForm, livingMade);

livingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(livingSheet, livingForm, livingMade(), (made) => [made.id]);
});

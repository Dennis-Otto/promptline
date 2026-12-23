/**
 * The sheet that makes a path longer or shorter.
 */

import { refusalWords } from "../../../shared/refusal.ts";
import { locale } from "../../language.ts";
import { stillThere } from "../../tools/select.ts";
import type { Edit } from "../../tools/shapes.ts";
import { generators, generatorsLoaded } from "../later/index.ts";
import { hideRefusal, sheetDone } from "../sheet-parts/index.ts";
import { current, selection } from "../state/index.ts";
import { formValues } from "../test-grids/index.ts";
import { previewSheet } from "../view/index.ts";

// The sheet that stretches the one path selected at a cut, such as the stakes of a
// cake topper, drawn or imported: longer or shorter, in one step.
const stretchSheet = document.querySelector(
  "#stretch-sheet",
) as HTMLDialogElement;

const stretchForm = document.querySelector("#stretch-form") as HTMLFormElement;

/** The path that the sheet stretches. */
let stretchPath: string | null = null;

export async function openStretchSheet() {
  await generatorsLoaded();
  const [path, ...more] = current ? stillThere(current, selection) : [];
  if (!(current && path) || more.length > 0) {
    return;
  }
  stretchPath = path;
  stretchForm.innerHTML = generators.stretchSheetHtml(locale);
  stretchSheet.showModal();
  stretchForm.querySelector<HTMLInputElement>('input[name="by"]')?.focus();
  showStretchPreview();
}

stretchForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-stretch="cancel"]')) {
    stretchSheet.close();
  }
});

hideRefusal(stretchForm);

/** The path stretched as the sheet says, or why it can't; nothing before a length is typed. */
function stretchMade(): Edit | string | null {
  if (!(current && stretchPath)) {
    return null;
  }
  const request = generators.readStretchSheet(formValues(stretchForm), locale);
  if (typeof request === "string") {
    return request;
  }
  try {
    return generators.stretchEdit(current, stretchPath, request);
  } catch (error) {
    return refusalWords(error, locale);
  }
}

const showStretchPreview = previewSheet(stretchSheet, stretchForm, stretchMade);

stretchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const path = stretchPath;
  sheetDone(stretchSheet, stretchForm, stretchMade(), () =>
    path ? [path] : [],
  );
});

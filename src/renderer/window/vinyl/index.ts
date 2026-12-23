/**
 * The sheets for vinyl: weeding lines, a design cut in colours, and the template for
 * ironing on.
 */

import { refusalWords } from "../../../shared/refusal.ts";
import { locale, text } from "../../language.ts";
import { stillThere } from "../../tools/select.ts";
import {
  ironTemplateEdit,
  ironTemplateNamesOf,
  ironTemplateSheetHtml,
  readIronTemplateSheet,
  readVinylSheet,
  readWeedingSheet,
  sheetsLoaded,
  vinylEdit,
  vinylNamesOf,
  vinylSheetHtml,
  weedingEdit,
  weedingSheetHtml,
} from "../later/index.ts";
import { sheetDone } from "../sheet-parts/index.ts";
import { current, library, modulesHere, selection } from "../state/index.ts";
import { previewSheet } from "../view/index.ts";

// The sheet that weeds vinyl: the frame and the lines around the selection come on
// the layer that cuts it, as a group, in one step.
const weedingSheet = document.querySelector(
  "#weeding-sheet",
) as HTMLDialogElement;

const weedingForm = document.querySelector("#weeding-form") as HTMLFormElement;

export async function openWeedingSheet() {
  await sheetsLoaded();
  weedingForm.innerHTML = weedingSheetHtml(locale);
  weedingSheet.showModal();
  weedingForm.querySelector<HTMLInputElement>('input[name="margin"]')?.focus();
  showWeedingPreview();
}

weedingForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-weeding="cancel"]')) {
    weedingSheet.close();
  }
});

/** The frame and the lines of the weeding that the sheet makes, or why it can't. */
function weedingMade(): ReturnType<typeof weedingEdit> | string | null {
  if (!current) {
    return null;
  }
  const values: Record<string, string> = {};
  for (const field of weedingForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] = field.value;
  }
  const weeding = readWeedingSheet(values, locale);
  let made: ReturnType<typeof weedingEdit> | string;
  try {
    made =
      typeof weeding === "string"
        ? weeding
        : weedingEdit(current, stillThere(current, selection), weeding, {
            group: text("weeding.groupName"),
            frame: text("weeding.frameName"),
            lines: text("weeding.linesName"),
            layer: text("sticker.layer"),
          });
  } catch (error) {
    made = refusalWords(error, locale);
  }
  return made;
}

const showWeedingPreview = previewSheet(weedingSheet, weedingForm, weedingMade);

weedingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(weedingSheet, weedingForm, weedingMade(), (made) => made.ids);
});

// The sheet that cuts the selection in vinyl: each colour a layer and a plate of its
// own with the same marks or frame, and its weeding lines, in one step.
const vinylSheet = document.querySelector("#vinyl-sheet") as HTMLDialogElement;

const vinylForm = document.querySelector("#vinyl-form") as HTMLFormElement;

export async function openVinylSheet() {
  await sheetsLoaded();
  vinylForm.innerHTML = vinylSheetHtml(locale);
  vinylSheet.showModal();
  vinylForm.querySelector<HTMLSelectElement>('select[name="align"]')?.focus();
  showVinylPreview();
}

vinylForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-vinyl="cancel"]')) {
    vinylSheet.close();
  }
});

/** The layers and the plates of the colours that the sheet makes, or why it can't. */
function vinylMade(): ReturnType<typeof vinylEdit> | string | null {
  if (!current) {
    return null;
  }
  const values: Record<string, string | boolean> = {};
  for (const field of vinylForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? field.checked
        : field.value;
  }
  const vinyl = readVinylSheet(values, locale);
  try {
    return typeof vinyl === "string"
      ? vinyl
      : vinylEdit(
          current,
          stillThere(current, selection),
          vinyl,
          vinylNamesOf(locale),
        );
  } catch (error) {
    return refusalWords(error, locale);
  }
}

const showVinylPreview = previewSheet(vinylSheet, vinylForm, vinylMade);

vinylForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(vinylSheet, vinylForm, vinylMade(), (made) =>
    made.colors.flatMap((color) => color.ids),
  );
});

// The sheet of the iron-on template: a template for each layer ironed on, each on a
// plate of its own, with a window for each piece, in one step.
const ironTemplateSheet = document.querySelector(
  "#iron-template-sheet",
) as HTMLDialogElement;

const ironTemplateForm = document.querySelector(
  "#iron-template-form",
) as HTMLFormElement;

/** The values of the form by the names of its fields. */
function ironTemplateValues(): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of ironTemplateForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] = field.value;
  }
  return values;
}

export async function openIronTemplateSheet() {
  await sheetsLoaded();
  ironTemplateForm.innerHTML = ironTemplateSheetHtml(locale);
  ironTemplateSheet.showModal();
  ironTemplateForm
    .querySelector<HTMLSelectElement>('select[name="garment"]')
    ?.focus();
  showIronTemplatePreview();
}

ironTemplateForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-iron-template="cancel"]')) {
    ironTemplateSheet.close();
  }
});

// Another garment brings its own sizes, and the places of a T-shirt only for one.
ironTemplateForm.addEventListener("change", (event) => {
  const field = event.target as HTMLSelectElement;
  if (field.name !== "garment") {
    return;
  }
  const kept = readIronTemplateSheet(
    { ...ironTemplateValues(), size: "", distance: "", width: "" },
    locale,
  );
  // A number typed wrong goes with the garment before.
  const chosen =
    typeof kept === "string"
      ? readIronTemplateSheet({ garment: field.value })
      : kept;
  if (typeof chosen !== "string") {
    ironTemplateForm.innerHTML = ironTemplateSheetHtml(locale, chosen);
    ironTemplateForm
      .querySelector<HTMLSelectElement>('select[name="garment"]')
      ?.focus();
  }
});

/** The templates that the sheet makes, or why it can't. */
function ironTemplateMade():
  | ReturnType<typeof ironTemplateEdit>
  | string
  | null {
  if (!current) {
    return null;
  }
  const template = readIronTemplateSheet(ironTemplateValues(), locale);
  try {
    return typeof template === "string"
      ? template
      : ironTemplateEdit(
          current,
          template,
          ironTemplateNamesOf(locale),
          library.materials,
          modulesHere(),
        );
  } catch (error) {
    return refusalWords(error, locale);
  }
}

const showIronTemplatePreview = previewSheet(
  ironTemplateSheet,
  ironTemplateForm,
  ironTemplateMade,
);

ironTemplateForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(ironTemplateSheet, ironTemplateForm, ironTemplateMade(), (made) => {
    const groups = new Set(made.templates.map((each) => each.group));
    return made.operations.flatMap((operation) =>
      operation.type === "add-object" &&
      groups.has(operation.object.group ?? "")
        ? [operation.object.id]
        : [],
    );
  });
});

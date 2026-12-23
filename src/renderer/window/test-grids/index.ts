/**
 * The sheets of the material test and of the kerf test.
 */

import type { Process } from "../../../shared/document/model.ts";
import { testGridEdit } from "../../../shared/document/test-grid.ts";
import { locale } from "../../language.ts";
import { redrawn } from "../../redraw-form.ts";
import type { Edit } from "../../tools/shapes.ts";
import { compareSheet } from "../compare/index.ts";
import {
  kerfTestEdit,
  kerfTestSheetHtml,
  kerfTestSummary,
  readKerfTestSheet,
  readTestGridSheet,
  sheetsLoaded,
  testGridSheetHtml,
  testGridSummary,
} from "../later/index.ts";
import { layeredSheet } from "../layered/index.ts";
import { presetSheet } from "../materials/index.ts";
import { plateShown } from "../plates/index.ts";
import { seriesSheet } from "../series/index.ts";
import {
  addedObjects,
  drawingMaterial,
  sheetDone,
} from "../sheet-parts/index.ts";
import {
  current,
  drawingSheets,
  library,
  modulesHere,
} from "../state/index.ts";
import { outline } from "../text/index.ts";
import { vectorSheet } from "../vectorize/index.ts";
import { previewSheet, setPlateComing } from "../view/index.ts";

// The sheet of a material test: the material and what the laser does, the powers and
// the speeds from one value to another in so many steps, and the cells; how large it
// will be, as typed.
const gridSheet = document.querySelector("#grid-sheet") as HTMLDialogElement;

const gridForm = document.querySelector("#grid-form") as HTMLFormElement;

/** The values of the fields of a sheet, by their names. */
export function formValues(form: HTMLFormElement): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of form.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] = field.value;
  }
  return values;
}

function showGridSummary() {
  (gridForm.querySelector(".grid-summary") as HTMLElement).textContent =
    testGridSummary(
      readTestGridSheet(formValues(gridForm), locale, library.materials),
      locale,
    );
}

// The sheet of a kerf test: the material to cut, the kerfs of the slots, the tab.
const kerfSheet = document.querySelector("#kerf-sheet") as HTMLDialogElement;

const kerfForm = document.querySelector("#kerf-form") as HTMLFormElement;

function showKerfSummary() {
  (kerfForm.querySelector(".grid-summary") as HTMLElement).textContent =
    kerfTestSummary(
      readKerfTestSheet(
        formValues(kerfForm),
        locale,
        library.materials,
        modulesHere(),
      ),
      locale,
    );
}

/** What the sheet of a test makes: the step with its plate, or why it can't. */
type TestMade = (Edit & { readonly plate: number }) | string | null;

/** Shows the plate that a test took anew, as the one shown had no room for it, once its step came. */
function showTestPlate(made: { readonly plate: number } | null) {
  if (made && made.plate !== plateShown) {
    setPlateComing(made.plate);
    void window.app.plate(made.plate);
  }
}

/** Opens the sheet of a material test, of a process and a material, with the ranges they start with. */
export async function openGridSheet(
  process: Process = "engrave-vector",
  material: string | null = drawingMaterial(),
  typed: Readonly<Record<string, string>> = {},
) {
  await sheetsLoaded();
  redrawn(
    gridForm,
    () => {
      gridForm.innerHTML = testGridSheetHtml(
        process,
        locale,
        library.materials,
        material,
        typed,
      );
    },
    document.activeElement,
  );
  showGridSummary();
  if (!gridSheet.open) {
    gridSheet.showModal();
  }
  showGridPreview();
}

gridForm.addEventListener("input", showGridSummary);

// Another process or material starts with the values that fit it.
gridForm.addEventListener("change", (event) => {
  const field = event.target as HTMLSelectElement;
  if (field.name === "process" || field.name === "material") {
    const values = formValues(gridForm);
    openGridSheet(values.process as Process, values.material || null, values);
  }
});

gridForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-grid="cancel"]')) {
    gridSheet.close();
  }
});

/** The grid that the sheet makes, or why it can't. */
function gridMade(): TestMade {
  if (!current) {
    return null;
  }
  const read = readTestGridSheet(
    formValues(gridForm),
    locale,
    library.materials,
  );
  return typeof read === "string"
    ? read
    : testGridEdit(
        current,
        read,
        (words, size) => outline(words, size),
        plateShown,
      );
}

const showGridPreview = previewSheet(gridSheet, gridForm, gridMade);

gridForm.addEventListener("submit", (event) => {
  event.preventDefault();
  showTestPlate(sheetDone(gridSheet, gridForm, gridMade(), addedObjects));
});

/** Opens the sheet of a kerf test, of the drawing's material where the laser cuts it. */
export async function openKerfSheet() {
  await sheetsLoaded();
  kerfForm.innerHTML = kerfTestSheetHtml(
    locale,
    library.materials,
    drawingMaterial(),
    modulesHere(),
  );
  showKerfSummary();
  if (!kerfSheet.open) {
    kerfSheet.showModal();
  }
  showKerfPreview();
}

kerfForm.addEventListener("input", showKerfSummary);

kerfForm.addEventListener("change", showKerfSummary);

kerfForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-kerf="cancel"]')) {
    kerfSheet.close();
  }
});

/** The kerf test that the sheet makes, or why it can't. */
function kerfMade(): TestMade {
  if (!current) {
    return null;
  }
  const read = readKerfTestSheet(
    formValues(kerfForm),
    locale,
    library.materials,
    modulesHere(),
  );
  return typeof read === "string"
    ? read
    : kerfTestEdit(
        current,
        read,
        (words, size) => outline(words, size),
        plateShown,
      );
}

const showKerfPreview = previewSheet(kerfSheet, kerfForm, kerfMade);

kerfForm.addEventListener("submit", (event) => {
  event.preventDefault();
  showTestPlate(sheetDone(kerfSheet, kerfForm, kerfMade(), addedObjects));
});

export function wireTestGrids(): void {
  // These preview nothing on the canvas, and name objects or layers of the drawing too.
  for (const sheet of [
    seriesSheet,
    presetSheet,
    vectorSheet,
    layeredSheet,
    compareSheet,
    document.querySelector("#icon-sheet") as HTMLDialogElement,
  ]) {
    drawingSheets.add(sheet);
  }
}

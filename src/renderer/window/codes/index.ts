/**
 * The sheet of barcodes and QR codes.
 */

import type { Code, CodeType } from "../../../shared/document/code-spec.ts";
import type { CodeDrawing } from "../../../shared/document/codes.ts";
import { topOpenLayer } from "../../../shared/document/model.ts";
import type { MessageKey } from "../../../shared/i18n.ts";
import type { CodeValues } from "../../code-sheet.ts";
import { locale, text } from "../../language.ts";
import type { Edit } from "../../tools/shapes.ts";
import { font } from "../fonts/index.ts";
import {
  codeDrawing,
  codeEdit,
  codeParts,
  codePreviewSvg,
  codeRefusal,
  codeSheetHtml,
  codeValues,
  newCodeValues,
  readCodeSheet,
  sheetsLoaded,
  switchedValues,
  textFieldOf,
} from "../later/index.ts";
import { pointer } from "../rulers/index.ts";
import { sheetDone } from "../sheet-parts/index.ts";
import { current } from "../state/index.ts";
import { previewSheet } from "../view/index.ts";

// The sheet of a code: a new one comes where the context menu opened, as a filled
// path on the top open layer, in one step; a code that is there, opened by a double
// click, is drawn again in its place. The sheet shows the code as it engraves, and the
// canvas shows it where it goes.
const codeSheet = document.querySelector("#code-sheet") as HTMLDialogElement;

const codeForm = document.querySelector("#code-form") as HTMLFormElement;

let codeAt: [number, number] = [10, 10];

/** The code that the sheet changes; null for a new one. */
let codeEditing: string | null = null;

/** Opens the sheet for a new code of a kind, or for the code of an object. */
export async function openCodeSheet(start: CodeType | string) {
  await sheetsLoaded();
  const object = current?.objects[start];
  const code = object?.kind === "path" ? object.code : undefined;
  codeEditing = code ? start : null;
  codeAt = pointer
    ? [Math.round(pointer[0]), Math.round(pointer[1])]
    : [10, 10];
  const values = code
    ? codeValues(code, locale)
    : newCodeValues(start as CodeType, locale);
  codeForm.innerHTML = codeSheetHtml(values, code !== undefined, locale);
  codeSheet.showModal();
  codeForm
    .querySelector<HTMLInputElement>(
      ".setting:not([hidden]) input:not([type='checkbox'])",
    )
    ?.focus();
  showCodePreview();
  showCodeSvg();
}

/** The values of the form, a switch as "on" or nothing. */
function codeFormValues(): CodeValues {
  const values: Record<string, string> = {};
  for (const field of codeForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? field.checked
          ? "on"
          : ""
        : field.value;
  }
  return values;
}

/** The code of the form and what it draws, or why it draws nothing. */
function codeOfForm(): { code: Code; drawing: CodeDrawing } | string {
  const code = readCodeSheet(codeFormValues(), locale);
  if (typeof code === "string") {
    return code;
  }
  const drawing = codeDrawing(code, font);
  return "why" in drawing
    ? codeRefusal(drawing.why, drawing.check, locale)
    : { code, drawing };
}

/** The code that the sheet makes, with its id, or why it can't. */
function codeMade(): (Edit & { ids: string[] }) | string | null {
  if (!current) {
    return null;
  }
  const layer = topOpenLayer(current);
  if (!layer) {
    return text("icons.locked");
  }
  const made = codeOfForm();
  if (typeof made === "string") {
    return made;
  }
  const editing = codeEditing && current.objects[codeEditing];
  return codeEdit(
    current,
    made.code,
    made.drawing,
    editing
      ? { id: editing.id }
      : {
          layer: layer.id,
          x: codeAt[0],
          y: codeAt[1],
          name: text(`code.name.${made.code.type}` as MessageKey),
        },
  );
}

/** The code in the sheet as it engraves, or nothing where the form makes none. */
function showCodeSvg() {
  const made = codeOfForm();
  const preview = codeForm.querySelector<HTMLElement>(".code-preview");
  if (preview) {
    preview.innerHTML =
      typeof made === "string" ? "" : codePreviewSvg(made.code, made.drawing);
  }
}

codeForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-code="cancel"]')) {
    codeSheet.close();
  }
});

// Another kind of code, or another content, shows its fields; every change shows the
// code anew.
codeForm.addEventListener("change", (event) => {
  const field = event.target as HTMLInputElement | HTMLSelectElement;
  if (field.name === "type" || field.name === "kind") {
    const values = switchedValues(codeFormValues(), field.name, locale);
    for (const name of ["quiet", "size", "width", "height"]) {
      const input = codeForm.querySelector<HTMLInputElement>(
        `input[name="${name}"]`,
      );
      if (input) {
        input.value = values[name] ?? input.value;
      }
    }
    const parts = codeParts(values);
    for (const row of codeForm.querySelectorAll<HTMLElement>("[data-part]")) {
      row.hidden = !parts.includes(row.dataset.part as string);
    }
    const textField = textFieldOf(values.type as CodeType, locale);
    const label = codeForm.querySelector("[data-text-label]");
    if (label) {
      label.textContent = textField.label;
    }
    codeForm
      .querySelector<HTMLInputElement>('input[name="text"]')
      ?.setAttribute("placeholder", textField.placeholder);
  }
  showCodeSvg();
});

codeForm.addEventListener("input", showCodeSvg);

const showCodePreview = previewSheet(codeSheet, codeForm, codeMade);

codeForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(codeSheet, codeForm, codeMade(), (made) => made.ids);
});

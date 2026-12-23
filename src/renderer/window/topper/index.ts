/**
 * The sheet of a cake topper.
 */

import { type Topper, topperText } from "../../../shared/document/letters.ts";
import { openCutLayer } from "../../../shared/document/model.ts";
import type { Operation } from "../../../shared/document/operations.ts";
import { locale, text } from "../../language.ts";
import { topperEdit } from "../../tools/letters.ts";
import type { Edit } from "../../tools/shapes.ts";
import { fontFor } from "../fonts/index.ts";
import {
  readTopperSheet,
  sheetsLoaded,
  topperSheetHtml,
} from "../later/index.ts";
import { geometry } from "../paths/index.ts";
import { pointer } from "../rulers/index.ts";
import { sheetDone } from "../sheet-parts/index.ts";
import { current } from "../state/index.ts";
import { closeFonts, fontMenu, showFonts } from "../text/index.ts";
import { previewSheet } from "../view/index.ts";

// The sheet of a cake topper: it comes where the context menu opened, its letters
// welded on its stakes, as a group that keeps its numbers, in one step.
const topperSheet = document.querySelector(
  "#topper-sheet",
) as HTMLDialogElement;

const topperForm = document.querySelector("#topper-form") as HTMLFormElement;

let topperAt: [number, number] = [10, 10];

export async function openTopperSheet() {
  await sheetsLoaded();
  topperAt = pointer
    ? [Math.round(pointer[0]), Math.round(pointer[1])]
    : [10, 10];
  topperFonts.clear();
  topperForm.innerHTML = topperSheetHtml(locale);
  topperSheet.showModal();
  topperForm.querySelector<HTMLInputElement>('input[name="text"]')?.focus();
  showTopperPreview();
}

// The font files loaded for the topper of the sheet, which the document keeps with it.
const topperFonts = new Map<string, Operation[]>();

topperForm.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  if (target.closest('[data-topper="cancel"]')) {
    topperSheet.close();
    return;
  }
  // The font: the list of the inspector, each font with the name typed in it.
  const button = target.closest<HTMLElement>("[data-sheet-font]");
  const field = topperForm.querySelector<HTMLInputElement>(
    'input[name="fontFamily"]',
  );
  if (!(button && field)) {
    return;
  }
  if (fontMenu) {
    closeFonts();
    return;
  }
  const typed =
    topperForm.querySelector<HTMLInputElement>('input[name="text"]')?.value;
  showFonts(button, {
    text: typed?.trim() || text("topper.placeholder"),
    fontFamily: field.value,
    singleLine: false,
    choose: async (family, before = []) => {
      if (before.length > 0) {
        topperFonts.set(family, before);
      }
      field.value = family;
      const shown = button.querySelector(".family");
      if (shown) {
        shown.textContent = family;
      }
      showTopperPreview();
    },
  });
});

// What the sheet refused goes once the user changes what it refused.
topperForm.addEventListener("input", () => {
  const refusal = topperForm.querySelector<HTMLElement>(".refusal");
  if (refusal) {
    refusal.hidden = true;
  }
});

/**
 * The cake topper that the sheet makes once its font is read, with a font file loaded
 * for it, which the document keeps from then on; or why it can't.
 */
async function topperMade(): Promise<
  (Edit & { path: string }) | string | null
> {
  if (!current) {
    return null;
  }
  const layer = openCutLayer(current);
  if (!layer) {
    return text("icons.locked");
  }
  const values: Record<string, string | boolean> = {};
  for (const field of topperForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? field.checked
        : field.value;
  }
  const topper = readTopperSheet(values, locale);
  const document = current;
  const font =
    typeof topper === "string" ? null : await fontFor(topper.fontFamily);
  const letters =
    font && typeof topper !== "string" ? topperText(font, topper) : null;
  const made =
    letters && typeof topper !== "string"
      ? topperEdit(document, topper, letters, geometry, {
          x: topperAt[0],
          y: topperAt[1],
          layer: layer.id,
        })
      : null;
  if (!made || typeof made === "string") {
    return typeof topper === "string" ? topper : text("topper.none");
  }
  const kept = topperFonts.get((topper as Topper).fontFamily) ?? [];
  return {
    label: made.label,
    operations: [...kept, ...made.operations],
    path: made.path,
  };
}

const showTopperPreview = previewSheet(topperSheet, topperForm, topperMade);

topperForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const document = current;
  const made = await topperMade();
  if (current !== document) {
    topperSheet.close();
    return;
  }
  sheetDone(topperSheet, topperForm, made, (topper) => [topper.path]);
});

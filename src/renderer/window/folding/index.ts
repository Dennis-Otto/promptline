/**
 * The sheet of a folding box, a card or an envelope.
 */

import type { FoldingKind } from "../../../shared/document/folding.ts";
import { refusalWords } from "../../../shared/refusal.ts";
import { locale, text } from "../../language.ts";
import {
  foldingSheetHtml,
  foldingTextNamesOf,
  foldingWithTextEdit,
  readFoldingSheet,
  readFoldingText,
  sheetsLoaded,
} from "../later/index.ts";
import { pointer } from "../rulers/index.ts";
import { sheetDone } from "../sheet-parts/index.ts";
import { current } from "../state/index.ts";
import { previewSheet } from "../view/index.ts";

// The sheet of a folding box, a card or an envelope: its outline and its folds come
// where the pointer was, as a group to cut and to score, in one step.
const foldingSheet = document.querySelector(
  "#folding-sheet",
) as HTMLDialogElement;

const foldingForm = document.querySelector("#folding-form") as HTMLFormElement;

let foldingKind: FoldingKind = "box";

let foldingAt: [number, number] = [10, 10];

export async function openFoldingSheet(kind: FoldingKind) {
  await sheetsLoaded();
  foldingKind = kind;
  foldingAt = pointer
    ? [Math.round(pointer[0]), Math.round(pointer[1])]
    : [10, 10];
  (foldingSheet.querySelector("#folding-title") as HTMLElement).textContent =
    text(`folding.${kind}`);
  foldingForm.innerHTML = foldingSheetHtml(kind, locale);
  foldingSheet.showModal();
  foldingForm.querySelector<HTMLInputElement>("input")?.focus();
  showFoldingPreview();
}

foldingForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-folding="cancel"]')) {
    foldingSheet.close();
  }
});

/** The box, card or envelope that the sheet makes, or why it can't. */
function foldingMade(): ReturnType<typeof foldingWithTextEdit> | string | null {
  if (!current) {
    return null;
  }
  const values: Record<string, string> = {};
  for (const field of foldingForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >("input, select, textarea")) {
    values[field.name] = field.value;
  }
  const folding = readFoldingSheet(foldingKind, values, locale);
  if (typeof folding === "string") {
    return folding;
  }
  // The words that the C1 draws on a card or an envelope, in the same step.
  try {
    return foldingWithTextEdit(
      current,
      folding,
      { x: foldingAt[0], y: foldingAt[1] },
      readFoldingText(foldingKind, values),
      {
        title: text(`folding.${foldingKind}`),
        outline: text("folding.outline"),
        folds: text("folding.folds"),
        cutLayer: text("sticker.layer"),
        scoreLayer: text("folding.scoreLayer"),
      },
      foldingTextNamesOf(locale),
    );
  } catch (error) {
    return refusalWords(error, locale);
  }
}

const showFoldingPreview = previewSheet(foldingSheet, foldingForm, foldingMade);

foldingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(foldingSheet, foldingForm, foldingMade(), (made) => made.ids);
});

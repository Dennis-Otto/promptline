/**
 * The sheet of a stamp.
 */

import type { Material } from "../../../shared/document/materials.ts";
import type { PeelNames } from "../../../shared/document/peel.ts";
import {
  DEFAULT_STAMP,
  STAMP_RUBBER,
  type Stamp,
} from "../../../shared/document/stamp.ts";
import { locale, text } from "../../language.ts";
import { stillThere } from "../../tools/select.ts";
import { stampNames } from "../answers/index.ts";
import {
  readStampSheet,
  sheetsLoaded,
  stampEdit,
  stampMaterial,
  stampRubber,
  stampSheetHtml,
} from "../later/index.ts";
import { keepMaterial } from "../materials/index.ts";
import { geometry } from "../paths/index.ts";
import { sheetDone } from "../sheet-parts/index.ts";
import { current, library, modulesHere, selection } from "../state/index.ts";
import { previewSheet } from "../view/index.ts";

// The sheet that makes a rubber stamp of the selection: the canvas shows the stamp as
// the margin and the notch change, and its button makes it in one step, with the
// rubber of the library as the material of the drawing; a library without one gets it.
const stampSheet = document.querySelector("#stamp-sheet") as HTMLDialogElement;

const stampForm = document.querySelector("#stamp-form") as HTMLFormElement;

/** The values of the last stamp, which the sheet starts from the next time. */
let lastStamp: Stamp = DEFAULT_STAMP;

/** The material of the last stamp, which the sheet starts from the next time; the rubber at first. */
let lastStampMaterial: string | null = null;

/** The material that the picker of the stamp sheet chose, else the rubber. */
function stampChosen(): Material {
  return stampMaterial(
    stampForm.querySelector<HTMLSelectElement>('select[name="material"]')
      ?.value,
    library.materials,
  );
}

export async function openStampSheet() {
  await sheetsLoaded();
  if (!current || stillThere(current, selection).length === 0) {
    return;
  }
  stampForm.innerHTML = stampSheetHtml(
    library.materials,
    locale,
    lastStamp,
    lastStampMaterial ?? stampRubber(library.materials).id,
  );
  stampSheet.showModal();
  stampForm.querySelector<HTMLInputElement>('input[name="margin"]')?.focus();
  showStampPreview();
}

stampForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-stamp="cancel"]')) {
    stampSheet.close();
  }
});

/** The values of the sheet, or why they are wrong. */
function stampValues(): Stamp | string {
  const values: Record<string, string> = {};
  for (const field of stampForm.querySelectorAll<HTMLInputElement>("input")) {
    values[field.name] =
      field.type === "checkbox" ? (field.checked ? "on" : "") : field.value;
  }
  return readStampSheet(values, locale);
}

/** The stamp that the sheet makes, or why it can't. */
function stampMade(): ReturnType<typeof stampEdit> | string | null {
  if (!current) {
    return null;
  }
  const stamp = stampValues();
  if (typeof stamp === "string") {
    return stamp;
  }
  return (
    stampEdit(
      current,
      stillThere(current, selection),
      stamp,
      geometry,
      stampNames(),
      stampChosen(),
      locale,
      modulesHere(),
    ) ?? text("stamp.nothing")
  );
}

const showStampPreview = previewSheet(stampSheet, stampForm, stampMade);

stampForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const made = sheetDone(
    stampSheet,
    stampForm,
    stampMade(),
    (made) => made.ids,
  );
  if (!made) {
    return;
  }
  lastStamp = stampValues() as Stamp;
  const material = stampChosen();
  lastStampMaterial = material.id;
  // The drawing names the rubber now, which the library keeps where it has none.
  if (
    material.id === STAMP_RUBBER.id &&
    !library.materials.some((each) => each.id === STAMP_RUBBER.id)
  ) {
    void keepMaterial(window.app.saveMaterial(STAMP_RUBBER));
  }
});

/** The names of the layers and the lines of a peel help, in the language. */
export function peelNames(): PeelNames {
  return {
    kissLayer: text("peel.kissLayer"),
    throughLayer: text("peel.throughLayer"),
    kiss: text("peel.kiss"),
    border: text("peel.border"),
  };
}

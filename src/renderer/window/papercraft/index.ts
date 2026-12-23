/**
 * The sheets that unfold a 3D model into paper, or take it apart into flat parts.
 */

import { platesOf } from "../../../shared/document/plates.ts";
import { locale, text } from "../../language.ts";
import { chatEventHtml } from "../../page.ts";
import { redrawn } from "../../redraw-form.ts";
import { show } from "../chat/index.ts";
import {
  flat,
  flatLoaded,
  papercraft,
  papercraftLoaded,
} from "../later/index.ts";
import { openModelSheet } from "../model-sheets/index.ts";
import { current } from "../state/index.ts";
import { setPlateComing, showPlate } from "../view/index.ts";

// The sheet of papercraft: a model unfolded into paper beside the main process, its
// pieces laid onto the canvas one by one and nested onto the sheets of the machine,
// all in one step. The sheet closes as it starts, so that the canvas shows them come.
const papercraftSheet = document.querySelector(
  "#papercraft-sheet",
) as HTMLDialogElement;

const papercraftForm = document.querySelector(
  "#papercraft-form",
) as HTMLFormElement;

let papercraftState:
  | import("../../papercraft-sheet.ts").PaperSheetState
  | null = null;

export async function openPapercraftSheet() {
  await papercraftLoaded();
  papercraftState ??= papercraft.PAPER_SHEET_START;
  papercraftForm.innerHTML = papercraft.papercraftSheetHtml(
    papercraftState,
    locale,
  );
  papercraftSheet.showModal();
}

/** The state of the papercraft sheet as its fields are now. */
function papercraftNow(): import("../../papercraft-sheet.ts").PaperSheetState {
  const values: Record<string, string> = {};
  for (const field of papercraftForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? String(field.checked)
        : field.value;
  }
  papercraftState = papercraft.paperSheetState(
    papercraftState ?? papercraft.PAPER_SHEET_START,
    values,
  );
  return papercraftState;
}

papercraftForm.addEventListener("change", (event) => {
  const state = papercraftNow();
  // A choice that shows other fields draws the form again.
  if (
    ["source", "shape", "machine", "fit", "print"].includes(
      (event.target as HTMLInputElement).name,
    )
  ) {
    redrawn(
      papercraftForm,
      () => {
        papercraftForm.innerHTML = papercraft.papercraftSheetHtml(
          state,
          locale,
        );
      },
      document.activeElement,
    );
  }
});

papercraftForm.addEventListener("click", async (event) => {
  const target = event.target as HTMLElement;
  if (target.closest('[data-papercraft="cancel"]')) {
    papercraftSheet.close();
  } else if (target.closest('[data-papercraft="file"]')) {
    const chosen = await window.app.papercraftFile();
    if (chosen) {
      papercraftState = { ...papercraftNow(), file: chosen.name };
      papercraftForm.innerHTML = papercraft.papercraftSheetHtml(
        papercraftState,
        locale,
      );
    }
  }
});

papercraftForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const state = papercraftNow();
  const ask =
    state.source === "file" && state.file === null
      ? text("papercraft.noFile")
      : papercraft.paperSheetAsk(state, locale);
  if (typeof ask === "string") {
    const refusal = papercraftForm.querySelector(".refusal") as HTMLElement;
    refusal.textContent = ask;
    refusal.hidden = false;
    return;
  }
  papercraftSheet.close();
  const answer = await window.app.papercraft(ask);
  if (answer && "refused" in answer) {
    show(
      chatEventHtml(
        {
          type: "error",
          message: text("papercraft.failed", { why: answer.refused }),
        },
        text,
      ) as string,
    );
  } else if (answer) {
    for (const line of papercraft.paperMadeLines(answer.made, locale)) {
      show(chatEventHtml({ type: "note", text: line }, text) as string);
    }
    // Paper that lies after the sheets the drawing fills shows there, once its step came.
    if (answer.made.plate > 0) {
      if (current && answer.made.plate < platesOf(current)) {
        showPlate(answer.made.plate);
      } else {
        setPlateComing(answer.made.plate);
      }
    }
  }
});

// The sheet of a model of 3D in flat parts: a file, dropped onto the window or chosen
// here, taken apart beside the main process, nested as the canvas shows it and put
// together in the 3D view, all in one step.
const flatSheet = document.querySelector("#flat-sheet") as HTMLDialogElement;

const flatForm = document.querySelector("#flat-form") as HTMLFormElement;

let flatState: import("../../flat-sheet.ts").FlatSheetState | null = null;

/** Opens the sheet, with the file that was dropped onto the window where one was. */
export async function openFlatSheet(file?: string) {
  await flatLoaded();
  flatState = {
    ...(flatState ?? flat.FLAT_SHEET_START),
    ...(file === undefined ? {} : { source: "file" as const, file }),
    material: await window.app.flatThickness(),
  };
  flatForm.innerHTML = flat.flatSheetHtml(flatState, locale);
  if (!flatSheet.open) {
    flatSheet.showModal();
  }
}

/** The state of the sheet as its fields are now. */
function flatNow(): import("../../flat-sheet.ts").FlatSheetState {
  const values: Record<string, string> = {};
  for (const field of flatForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? String(field.checked)
        : field.value;
  }
  flatState = flat.flatSheetState(flatState ?? flat.FLAT_SHEET_START, values);
  return flatState;
}

flatForm.addEventListener("change", (event) => {
  const state = flatNow();
  // A choice that shows other fields draws the form again.
  if (
    ["source", "fit", "way"].includes((event.target as HTMLInputElement).name)
  ) {
    redrawn(
      flatForm,
      () => {
        flatForm.innerHTML = flat.flatSheetHtml(state, locale);
      },
      document.activeElement,
    );
  }
});

flatForm.addEventListener("click", async (event) => {
  const target = event.target as HTMLElement;
  if (target.closest('[data-flat="cancel"]')) {
    flatSheet.close();
  } else if (target.closest('[data-flat="file"]')) {
    const chosen = await window.app.flatFile();
    if (chosen) {
      flatState = { ...flatNow(), file: chosen.name };
      flatForm.innerHTML = flat.flatSheetHtml(flatState, locale);
    }
  }
});

flatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const ask = flat.flatSheetAsk(flatNow(), locale);
  if (typeof ask === "string") {
    const refusal = flatForm.querySelector(".refusal") as HTMLElement;
    refusal.textContent = ask;
    refusal.hidden = false;
    return;
  }
  flatSheet.close();
  const answer = await window.app.flatParts(ask);
  if (answer && "refused" in answer) {
    show(
      chatEventHtml(
        { type: "error", message: flat.flatRefusal(answer, locale) },
        text,
      ) as string,
    );
  } else if (answer) {
    for (const line of flat.flatMadeLines(answer.made, locale)) {
      show(chatEventHtml({ type: "note", text: line }, text) as string);
    }
    // Parts that lie after the plates the drawing fills show there, once their step came.
    const plate = answer.made.plates[0]?.at ?? 0;
    if (plate > 0) {
      if (current && plate < platesOf(current)) {
        showPlate(plate);
      } else {
        setPlateComing(plate);
      }
    }
    // The parts come together as the model has them, so that the user sees what they make.
    if (answer.made.placed > 0) {
      await openModelSheet(answer.made.name, true);
    }
  }
});

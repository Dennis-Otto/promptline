/**
 * The sheet that fills a sheet with stickers, their bleed and tabs, and the registration
 * marks.
 */

import { marksEdit } from "../../../shared/document/align-marks.ts";
import { DEFAULT_BLEED, stickerGap } from "../../../shared/document/bleed.ts";
import type { Document, DrawObject } from "../../../shared/document/model.ts";
import { applyAll } from "../../../shared/document/operations.ts";
import { DEFAULT_TAB, peelEdit } from "../../../shared/document/peel.ts";
import { formatNumber } from "../../../shared/i18n.ts";
import { refusalWords } from "../../../shared/refusal.ts";
import { tell } from "../../alerts/index.ts";
import { locale, text } from "../../language.ts";
import { stillThere } from "../../tools/select.ts";
import type { Edit } from "../../tools/shapes.ts";
import {
  printed,
  readStickerSheet,
  rememberedSheet,
  STICKER_SHEET_KEY,
  sheetsLoaded,
  stickerOf,
  stickerSheetEdit,
  stickerSheetHint,
  stickerSheetHtml,
  stickerSheetShown,
} from "../later/index.ts";
import { geometry } from "../paths/index.ts";
import { bleedStep } from "../picture-steps/index.ts";
import { plateShown } from "../plates/index.ts";
import { sheetDone } from "../sheet-parts/index.ts";
import { peelNames } from "../stamp/index.ts";
import { current, selection, setSelection } from "../state/index.ts";
import { commit, previewSheet } from "../view/index.ts";

/**
 * The alignment marks of the plate shown, beside the print of the O1 whose cut lines
 * the X1 or the C1 cuts after it, as one step; where it has no such design, or the
 * marks don't fit on the plate, the page says why.
 */
export function placeMarks() {
  if (!current) {
    return;
  }
  const placed = marksEdit(current, plateShown, {
    layer: text("marks.layer"),
    mark: text("marks.mark"),
  });
  if (placed.result === "placed") {
    setSelection([]);
    void commit(placed);
  } else if (placed.result === "nothing") {
    tell(text("marks.cannot"), text("marks.nothing"));
  } else if (placed.result === "no-room") {
    tell(
      text("marks.cannot"),
      text("marks.noRoom", { by: formatNumber(locale, placed.by) }),
    );
  }
}

// Peel tabs for die-cut stickers: each selected closed shape gets its tab, cut
// through, and the kiss cut across its base, in one step.
export function addPeelTabs() {
  if (!current) {
    return;
  }
  try {
    const made = peelEdit(
      current,
      stillThere(current, selection),
      { kind: "tab", tab: DEFAULT_TAB },
      peelNames(),
    );
    setSelection(made.ids);
    void commit(made);
  } catch (error) {
    tell(text("peel.refused"), text("peel.refusedDetail"));
    console.warn((error as Error).message);
  }
}

// The sheet that fills a sticker sheet: it starts with what was chosen last, and the
// copies of the sticker come in one step.
const stickerSheetDialog = document.querySelector(
  "#sticker-sheet",
) as HTMLDialogElement;

const stickerSheetForm = document.querySelector(
  "#sticker-sheet-form",
) as HTMLFormElement;

/** The values of the fields of the sticker sheet, by their names. */
function stickerSheetValues(): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of stickerSheetForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] = field.value;
  }
  return values;
}

/** The fields that count for the values chosen, and the note that fits them. */
function showStickerSheetParts() {
  const values = stickerSheetValues();
  const shown = stickerSheetShown(values);
  for (const part of stickerSheetForm.querySelectorAll<HTMLElement>(
    '[data-part="custom"]',
  )) {
    part.hidden = !shown.custom;
  }
  (
    stickerSheetForm.querySelector(
      '[data-part="peel"] select',
    ) as HTMLSelectElement
  ).disabled = !shown.peel;
  (
    stickerSheetForm.querySelector('[data-part="border"]') as HTMLElement
  ).hidden = !shown.border;
  (stickerSheetForm.querySelector(".hint") as HTMLElement).textContent =
    stickerSheetHint(values, locale);
}

export async function openStickerSheet() {
  await sheetsLoaded();
  if (!current) {
    return;
  }
  let marks = true;
  try {
    marks = printed(
      current,
      stickerOf(current, stillThere(current, selection)),
    );
  } catch {
    // Without a sticker the sheet says why when it is filled.
  }
  stickerSheetForm.innerHTML = stickerSheetHtml(locale, {
    ...rememberedSheet(localStorage.getItem(STICKER_SHEET_KEY)),
    marks,
  });
  showStickerSheetParts();
  stickerSheetDialog.showModal();
  stickerSheetForm
    .querySelector<HTMLSelectElement>('select[name="size"]')
    ?.focus();
  showStickerPreview();
}

stickerSheetForm.addEventListener("change", showStickerSheetParts);

stickerSheetForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-sticker-sheet="cancel"]')) {
    stickerSheetDialog.close();
  }
});

/** The bleed of the pictures of the sticker of a sheet, kept for its document, as each change of the sheet shows it again. */
let stickerBled: {
  readonly document: Document;
  readonly ids: string;
  readonly edit: Promise<Edit | null>;
} | null = null;

function stickerBleed(
  shown: Document,
  sticker: { readonly objects: string[]; readonly contours: string[] },
): Promise<Edit | null> {
  const ids = sticker.objects.join(" ");
  if (stickerBled?.document !== shown || stickerBled.ids !== ids) {
    stickerBled = {
      document: shown,
      ids,
      edit: bleedStep(
        shown,
        sticker.objects,
        stickerGap(shown, sticker) + DEFAULT_BLEED,
      ),
    };
  }
  return stickerBled.edit;
}

/** The sticker sheet that the sheet makes, or why it can't. */
async function stickerMade(): Promise<
  ReturnType<typeof stickerSheetEdit> | string | null
> {
  const shown = current;
  if (!shown) {
    return null;
  }
  const marks = (
    stickerSheetForm.querySelector('input[name="marks"]') as HTMLInputElement
  ).checked;
  const sheet = readStickerSheet(stickerSheetValues(), marks, locale);
  let made: ReturnType<typeof stickerSheetEdit> | string;
  try {
    if (typeof sheet === "string") {
      made = sheet;
    } else {
      const ids = stillThere(shown, selection);
      // A peel border is the contour at its distance, which CanvasKit computes.
      const borders = new Map<string, string>();
      if (sheet.cut === "through" && sheet.peel === "border") {
        for (const id of stickerOf(shown, ids).contours) {
          const outline = geometry.outline(shown.objects[id] as DrawObject);
          const d = outline ? geometry.offset(outline, sheet.border) : null;
          if (d) {
            borders.set(id, d);
          }
        }
      }
      // The pictures of the sticker bleed beyond its cut first, where they don't yet.
      const bled = await stickerBleed(shown, stickerOf(shown, ids));
      const sheetMade = stickerSheetEdit(
        bled ? applyAll(shown, bled.operations).document : shown,
        ids,
        sheet,
        {
          ...peelNames(),
          sticker: text("stickerSheet.sticker"),
          sheet: text("stickerSheet.title"),
          frame: text("stickerSheet.frame"),
          marks: text("registration.layer"),
        },
        borders,
      );
      made = bled
        ? {
            ...sheetMade,
            operations: [...bled.operations, ...sheetMade.operations],
          }
        : sheetMade;
    }
  } catch (error) {
    made = refusalWords(error, locale);
  }
  return made;
}

const showStickerPreview = previewSheet(
  stickerSheetDialog,
  stickerSheetForm,
  stickerMade,
);

stickerSheetForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const marks = (
    stickerSheetForm.querySelector('input[name="marks"]') as HTMLInputElement
  ).checked;
  const sheet = readStickerSheet(stickerSheetValues(), marks, locale);
  void stickerMade().then((made) => {
    if (
      sheetDone(
        stickerSheetDialog,
        stickerSheetForm,
        made,
        (each) => each.ids,
      ) &&
      typeof sheet !== "string"
    ) {
      // The sheet starts with these numbers the next time.
      const { marks: _marks, ...kept } = sheet;
      localStorage.setItem(STICKER_SHEET_KEY, JSON.stringify(kept));
    }
  });
});

/**
 * The sheet of the mechanisms: a pin hinge, a sliding latch and a number lock.
 */

import type {
  Mechanism,
  MechanismKind,
} from "../../../shared/document/mechanism.ts";
import { openCutLayer } from "../../../shared/document/model.ts";
import { applyAll } from "../../../shared/document/operations.ts";
import { refusalWords } from "../../../shared/refusal.ts";
import { locale, text } from "../../language.ts";
import { redrawn } from "../../redraw-form.ts";
import type { Edit } from "../../tools/shapes.ts";
import { generators, generatorsLoaded } from "../later/index.ts";
import { plateShown } from "../plates/index.ts";
import { pointer } from "../rulers/index.ts";
import {
  hideRefusal,
  membersOfGroup,
  sheetDone,
  sheetKerf,
  sheetThickness,
} from "../sheet-parts/index.ts";
import { current } from "../state/index.ts";
import { formValues } from "../test-grids/index.ts";
import { previewSheet } from "../view/index.ts";

// The sheet of a pin hinge, a sliding latch or a number lock: its kind, then its own
// numbers, each sized by the material; its parts come where the context menu opened,
// as a group that keeps its numbers, in one step. From the inspector it changes the
// numbers of a kit, whose parts it draws anew where they lie.
const mechanismSheet = document.querySelector(
  "#mechanism-sheet",
) as HTMLDialogElement;

const mechanismForm = document.querySelector(
  "#mechanism-form",
) as HTMLFormElement;

/** Where the pointer was as the sheet opened; null for the free room of the plate. */
let mechanismAt: [number, number] | null = null;

/** The group of the kit that the sheet changes; null for a new one. */
let mechanismChanging: string | null = null;

export async function openMechanismSheet(changing: string | null = null) {
  await generatorsLoaded();
  if (!current) {
    return;
  }
  mechanismAt = pointer
    ? [Math.round(pointer[0]), Math.round(pointer[1])]
    : null;
  mechanismChanging = changing;
  const kit = changing ? current.groups?.[changing]?.mechanism : undefined;
  showMechanismForm(kit?.kind ?? "pin-hinge", kit);
  mechanismSheet.showModal();
  mechanismForm
    .querySelector<HTMLInputElement>('input:not([type="hidden"])')
    ?.focus();
  showMechanismPreview();
}

/** The form of the sheet for a kind, with the numbers of a kit that it changes, and what was typed. */
function showMechanismForm(
  kind: MechanismKind,
  kit?: Mechanism,
  typed?: Readonly<Record<string, string>>,
) {
  if (!current) {
    return;
  }
  mechanismForm.innerHTML = generators.mechanismSheetHtml(locale, kind, {
    thickness: sheetThickness(current),
    kerf: sheetKerf(current),
    mechanism: kit,
    typed,
  });
}

mechanismForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-mechanism="cancel"]')) {
    mechanismSheet.close();
  }
});

// Another kind draws the sheet anew with the numbers of that kind.
mechanismForm.addEventListener("change", (event) => {
  const select = (event.target as HTMLElement).closest<HTMLSelectElement>(
    '[data-mechanism="kind"]',
  );
  if (select && current) {
    const kit = mechanismChanging
      ? current.groups?.[mechanismChanging]?.mechanism
      : undefined;
    redrawn(
      mechanismForm,
      () =>
        showMechanismForm(
          select.value as MechanismKind,
          kit,
          formValues(mechanismForm),
        ),
      document.activeElement,
    );
  }
});

hideRefusal(mechanismForm);

/** The parts of the kit that the sheet makes or changes, or why it can't. */
function mechanismMade(): (Edit & { group: string }) | string | null {
  if (!current) {
    return null;
  }
  const kit = generators.readMechanismSheet(formValues(mechanismForm), locale);
  if (typeof kit === "string") {
    return kit;
  }
  try {
    const changing = mechanismChanging;
    if (changing && current.groups?.[changing]?.mechanism) {
      return {
        ...generators.mechanismRebuild(current, changing, kit),
        group: changing,
      };
    }
    const layer = openCutLayer(current);
    if (!layer) {
      return text("icons.locked");
    }
    const [x, y] =
      mechanismAt ?? generators.freeKitAt(current, kit, layer.id, plateShown);
    return generators.mechanismEdit(current, kit, { x, y, layer: layer.id });
  } catch (error) {
    return refusalWords(error, locale);
  }
}

const showMechanismPreview = previewSheet(
  mechanismSheet,
  mechanismForm,
  mechanismMade,
);

mechanismForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const base = current;
  sheetDone(mechanismSheet, mechanismForm, mechanismMade(), (made) =>
    base
      ? membersOfGroup(applyAll(base, made.operations).document, made.group)
      : [],
  );
});

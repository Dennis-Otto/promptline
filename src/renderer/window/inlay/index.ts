/**
 * The sheet of an inlay.
 */

import {
  type Inlay,
  inlayCorners,
  inlayMaterials,
  inlayShapes,
  inlayStart,
} from "../../../shared/document/inlay.ts";
import { documentMaterial } from "../../../shared/document/look.ts";
import {
  type Document,
  type DrawObject,
  plateSlot,
  platesSize,
} from "../../../shared/document/model.ts";
import { platesOf } from "../../../shared/document/plates.ts";
import { fitBox } from "../../canvas/view.ts";
import { locale } from "../../language.ts";
import type { InlayEdit } from "../../tools/inlay.ts";
import { stillThere } from "../../tools/select.ts";
import { canvas } from "../elements/index.ts";
import {
  cornersText,
  fitText,
  inlayEdit,
  inlayNamesOf,
  inlayRefusalText,
  inlaySheetHtml,
  inlaySummary,
  kerfField,
  readInlaySheet,
  sheetsLoaded,
} from "../later/index.ts";
import { geometry } from "../paths/index.ts";
import { wholeArea } from "../plates/index.ts";
import {
  current,
  inlayViewBefore,
  library,
  modulesHere,
  selection,
  setInlayViewBefore,
  setSelection,
  view,
} from "../state/index.ts";
import {
  endSheetPreview,
  glide,
  insets,
  previewSheet,
  repaint,
} from "../view/index.ts";

// The sheet that makes an inlay of the selected shapes: the materials of the base and
// of the inserts with their kerfs, the fit, the rounding of sharp corners and the
// numbers. The canvas previews the pockets and the inserts as the values change; its
// button nests the inserts beside the main process, each way shown on the canvas, and
// all of it is one step.
const inlaySheet = document.querySelector("#inlay-sheet") as HTMLDialogElement;

const inlayForm = document.querySelector("#inlay-form") as HTMLFormElement;

let inlayIds: string[] = [];

/** The values of the fields of the inlay sheet, by their names. */
function inlayValues(): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of inlayForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input:not([type=checkbox]), select")) {
    values[field.name] = field.value;
  }
  return values;
}

/** Whether a switch of the inlay sheet is on. */
function inlaySwitch(name: string): boolean {
  return (inlayForm.querySelector(`input[name="${name}"]`) as HTMLInputElement)
    .checked;
}

/** The inlay that the sheet asks for, or why it can't be. */
function inlayChoice(): Inlay | string {
  return readInlaySheet(
    inlayValues(),
    { round: inlaySwitch("round"), numbers: inlaySwitch("numbers") },
    inlayMaterials(library.materials),
    locale,
    modulesHere(),
  );
}

/**
 * The inlay that the sheet makes, or why it can't: under the fields, what it makes and
 * its sharp corners, or at once why not.
 */
function inlayMade(): Exclude<InlayEdit, { refused: unknown }> | string | null {
  const made = inlayMaking();
  const refusal = inlayForm.querySelector(".refusal") as HTMLElement;
  refusal.textContent = typeof made === "string" ? made : "";
  refusal.hidden = typeof made !== "string";
  return made;
}

function inlayMaking():
  | Exclude<InlayEdit, { refused: unknown }>
  | string
  | null {
  if (!current) {
    return null;
  }
  const choice = inlayChoice();
  const summary = inlayForm.querySelector(".inlay-summary") as HTMLElement;
  const warning = inlayForm.querySelector(".inlay-corners") as HTMLElement;
  const rounding = inlayForm.querySelector(
    '[data-part="round"]',
  ) as HTMLElement;
  (inlayForm.querySelector("output") as HTMLOutputElement).value = fitText(
    Number(inlayValues().fit),
    locale,
  );
  if (typeof choice === "string") {
    summary.textContent = "";
    return choice;
  }
  const corners = inlayCorners(current, inlayShapes(current, inlayIds), choice);
  warning.textContent = cornersText(corners, locale);
  warning.hidden = corners.count === 0;
  rounding.hidden = corners.count === 0;
  const made = inlayEdit(
    current,
    inlayIds,
    choice,
    inlayNamesOf(locale),
    geometry,
  );
  if ("refused" in made) {
    summary.textContent = "";
    return inlayRefusalText(made.refused, locale);
  }
  const shown = current;
  summary.textContent = inlaySummary(
    { pockets: made.pockets.length, plate: made.plate + 1 },
    choice,
    made.skipped.map((id) => (shown.objects[id] as DrawObject).name),
    locale,
  );
  return made;
}

const showInlayPreview = previewSheet(inlaySheet, inlayForm, inlayMade);

/**
 * The view of every plate with the new one of the inserts after them, left of the
 * sheet, so that its preview and then the nesting of the inserts show whole.
 */
function seeInlayPlates(shown: Document) {
  const whole = wholeArea(shown);
  const room = insets();
  glide(
    fitBox(
      {
        ...whole,
        ...(() => {
          // With the plate that the inserts take after the last.
          const plates = platesSize(plateSlot(shown), platesOf(shown) + 1);
          return {
            width: Math.max(whole.x + whole.width, plates.width) - whole.x,
            height: Math.max(whole.y + whole.height, plates.height) - whole.y,
          };
        })(),
      },
      canvas.width,
      canvas.height,
      {
        ...room,
        right: Math.max(
          room.right,
          (innerWidth - inlaySheet.getBoundingClientRect().left) *
            window.devicePixelRatio,
        ),
      },
    ),
  );
}

inlaySheet.addEventListener("close", () => {
  if (inlayViewBefore) {
    glide(inlayViewBefore);
    setInlayViewBefore(undefined);
  }
});

export async function openInlaySheet() {
  await sheetsLoaded();
  if (!current) {
    return;
  }
  inlayIds = stillThere(current, selection);
  const materials = inlayMaterials(library.materials);
  const start = inlayStart(materials, documentMaterial(current));
  inlayForm.innerHTML = inlaySheetHtml(
    materials,
    { base: start?.base.id ?? "", insert: start?.insert.id ?? "" },
    inlayShapes(current, inlayIds).length,
    locale,
    modulesHere().cut,
  );
  inlaySheet.showModal();
  inlayForm.querySelector<HTMLSelectElement>('select[name="insert"]')?.focus();
  setInlayViewBefore(view);
  seeInlayPlates(current);
  showInlayPreview();
}

// Another material brings its own kerf into its field.
inlayForm.addEventListener("change", (event) => {
  const field = event.target as HTMLSelectElement;
  if (field.name === "base" || field.name === "insert") {
    (
      inlayForm.querySelector(
        `input[name="${field.name}Kerf"]`,
      ) as HTMLInputElement
    ).value = kerfField(
      library.materials.find((each) => each.id === field.value),
      locale,
      modulesHere().cut,
    );
  }
});

inlayForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-inlay="cancel"]')) {
    inlaySheet.close();
  }
});

inlayForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const made = inlayMade();
  if (made === null || typeof made === "string") {
    return;
  }
  endSheetPreview(false);
  // The view stays on the plate of the inserts, whose nesting shows there until the
  // step comes.
  setInlayViewBefore(undefined);
  inlaySheet.close();
  void window.app.inlay(made.label, made.operations).then((done) => {
    if (done && "refused" in done) {
      console.warn(`The document refused "${made.label}":`, done.refused);
      repaint();
      return;
    }
    if (done && current) {
      setSelection(
        stillThere(
          current,
          made.operations.flatMap((operation) =>
            operation.type === "add-object" ? [operation.object.id] : [],
          ),
        ),
      );
      repaint();
    }
  });
});

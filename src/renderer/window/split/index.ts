/**
 * The sheet that splits a part larger than the machine into pieces that join, and the
 * same at once for the button of the check.
 */

import { type Document, layerHolding } from "../../../shared/document/model.ts";
import { largeParts, splitStart } from "../../../shared/document/split-ask.ts";
import { cutPictures, splitEdit } from "../../../shared/document/split-edit.ts";
import {
  type SplitAsk,
  type SplitPlan,
  splitPlan,
} from "../../../shared/document/split-part.ts";
import { refusalWords } from "../../../shared/refusal.ts";
import { startMachineOf } from "../../../shared/settings.ts";
import { locale, text } from "../../language.ts";
import { stillThere } from "../../tools/select.ts";
import { onLargePart } from "../check/index.ts";
import { note } from "../elements/index.ts";
import {
  heldWithin,
  readSplitSheet,
  seamMoved,
  seamPlace,
  sheetsLoaded,
  splitNotes,
  splitPreviewSvg,
  splitSheetHtml,
  splitSummary,
} from "../later/index.ts";
import { clipStep, cropStep } from "../picture-steps/index.ts";
import {
  current,
  library,
  modulesHere,
  selection,
  setSelection,
  settings,
} from "../state/index.ts";
import { commit } from "../view/index.ts";

const splitSheet = document.querySelector("#split-sheet") as HTMLDialogElement;

const splitForm = document.querySelector("#split-form") as HTMLFormElement;

/** The part that the sheet splits, where its seams were put, and the plan that it shows. */
let part = "";
let moved: Record<string, number> = {};
let plan: SplitPlan | null = null;

/** What the drawing says a split starts with. */
function start(shown: Document): SplitAsk {
  return splitStart(
    shown,
    library.materials,
    modulesHere(),
    settings.machines,
    startMachineOf(settings),
  );
}

/** Puts the pieces of a plan into the drawing, the pictures on them cut along the seams. */
async function split(shown: Document, made: SplitPlan): Promise<boolean> {
  const edit = splitEdit(shown, made);
  const cut = await cutPictures(shown, edit, (request, after) =>
    request.kind === "crop"
      ? cropStep(after, request.ids[0] as string, request.area)
      : clipStep(after, request),
  );
  const operations = [...edit.operations, ...cut];
  // Drawn on meanwhile: the pieces would take the place of what isn't there any more.
  if (current !== shown) {
    note(text("split.changed"));
    return false;
  }
  setSelection(
    operations.flatMap((operation) =>
      operation.type === "add-object" ? [operation.object.id] : [],
    ),
  );
  return commit({ label: edit.label, operations });
}

/** Splits a part as Promptline would, at once, as the button of the check does; else says why not. */
export async function splitAtOnce(id: string): Promise<void> {
  const shown = current;
  if (!shown) {
    return;
  }
  try {
    if (await split(shown, splitPlan(shown, id, start(shown)))) {
      const done = current;
      note(text("split.done"), {
        label: text("split.other"),
        run: () => {
          // The part again, and its sheet, unless something else was drawn since.
          if (current === done) {
            void window.app.undo().then(() => openSplitSheet(id));
          }
        },
      });
    }
  } catch (error) {
    note(refusalWords(error, locale));
  }
}

/** The values of the fields of the sheet, by their names. */
function values(): Record<string, string> {
  const all: Record<string, string> = {};
  for (const field of splitForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    all[field.name] = field.value;
  }
  return all;
}

/** Plans anew from the fields and the seams that were moved, and shows the plan, or why there is none. */
function showPlan() {
  const shown = current;
  if (!shown) {
    return;
  }
  const refusal = splitForm.querySelector(".refusal") as HTMLElement;
  const asked = readSplitSheet(values(), locale);
  let why = typeof asked === "string" ? asked : "";
  if (typeof asked !== "string") {
    try {
      plan = splitPlan(shown, part, {
        ...start(shown),
        ...asked,
        kerf: () => asked.kerf,
        moved,
      });
      const { numbers } = splitEdit(shown, plan);
      drawPlan(shown, plan, numbers);
    } catch (error) {
      why = refusalWords(error, locale);
    }
  }
  if (why) {
    plan = null;
  }
  refusal.textContent = why;
  refusal.hidden = why === "";
  (splitForm.querySelector("button.primary") as HTMLButtonElement).disabled =
    why !== "";
}

function drawPlan(
  shown: Document,
  made: SplitPlan,
  numbers: readonly string[],
) {
  const preview = splitForm.querySelector(".split-preview") as HTMLElement;
  // The seam that the keyboard is on stays the one that it moves.
  const held = (document.activeElement as HTMLElement | null)?.dataset.seam;
  preview.innerHTML = splitPreviewSvg(made, locale);
  if (held) {
    preview.querySelector<SVGElement>(`[data-seam="${held}"]`)?.focus();
  }
  (splitForm.querySelector(".split-summary") as HTMLElement).textContent =
    splitSummary(made, locale);
  const layer = layerHolding(shown, made.part.objects[0] as string).name;
  const notes = splitForm.querySelector(".split-notes") as HTMLElement;
  notes.textContent = splitNotes(made, numbers, layer, locale);
  notes.hidden = notes.textContent === "";
  (
    splitForm.querySelector('[data-split="reset"]') as HTMLButtonElement
  ).hidden = Object.keys(moved).length === 0;
}

/** Opens the sheet for a part, or for the largest part of what is selected. */
export async function openSplitSheet(id?: string) {
  await sheetsLoaded();
  const shown = current;
  const chosen = shown ? stillThere(shown, selection) : [];
  part =
    id ??
    (shown ? largeParts(shown, chosen, settings.machines)[0] : undefined) ??
    chosen[0] ??
    "";
  moved = {};
  if (!(shown && part)) {
    return;
  }
  try {
    plan = splitPlan(shown, part, start(shown));
  } catch (error) {
    note(refusalWords(error, locale));
    return;
  }
  splitForm.innerHTML = splitSheetHtml(plan, locale);
  drawPlan(shown, plan, splitEdit(shown, plan).numbers);
  splitSheet.showModal();
}

splitForm.addEventListener("change", (event) => {
  // Another joint or another size takes other seams: those that were moved go back.
  if ((event.target as HTMLElement).matches("input, select")) {
    moved = {};
    showPlan();
  }
});

splitForm.addEventListener("click", (event) => {
  const what = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-split]",
  )?.dataset.split;
  if (what === "cancel") {
    splitSheet.close();
  } else if (what === "reset") {
    moved = {};
    showPlan();
  }
});

/** The seam that an event is on, as the plan has it. */
const seamAt = (target: EventTarget | null) => {
  const id = (target as Element | null)?.closest<SVGElement>("[data-seam]")
    ?.dataset.seam;
  return plan?.seams.find((seam) => seam.id === id);
};

splitForm.addEventListener("keydown", (event) => {
  const seam = seamAt(event.target);
  const at =
    plan && seam
      ? seamMoved(seamPlace(plan, seam), event.key, event.shiftKey)
      : null;
  if (seam && at !== null) {
    event.preventDefault();
    moved = { ...moved, [seam.id]: at };
    showPlan();
  }
});

// A seam goes with the pointer, within the range that keeps every piece on the bed.
splitForm.addEventListener("pointerdown", (event) => {
  const seam = seamAt(event.target);
  const picture = splitForm.querySelector<HTMLElement>(".split-preview");
  const svg = picture?.querySelector("svg");
  const matrix = svg?.getScreenCTM()?.inverse();
  if (!(seam && plan && picture && matrix)) {
    return;
  }
  event.preventDefault();
  const range = seamPlace(plan, seam);
  const { box } = plan;
  picture.setPointerCapture(event.pointerId);
  let waiting = false;
  const drag = (move: PointerEvent) => {
    const { x, y } = new DOMPoint(move.clientX, move.clientY).matrixTransform(
      matrix,
    );
    moved = {
      ...moved,
      [seam.id]: heldWithin(range, seam.axis === "x" ? x - box.x : y - box.y),
    };
    // Once for each frame, however many moves come between two.
    if (!waiting) {
      waiting = true;
      requestAnimationFrame(() => {
        waiting = false;
        showPlan();
      });
    }
  };
  const end = () => {
    picture.removeEventListener("pointermove", drag);
    picture.removeEventListener("pointerup", end);
    picture.removeEventListener("pointercancel", end);
  };
  picture.addEventListener("pointermove", drag);
  picture.addEventListener("pointerup", end);
  picture.addEventListener("pointercancel", end);
});

splitForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const shown = current;
  if (shown && plan) {
    const made = plan;
    splitSheet.close();
    void split(shown, made).catch((error: unknown) => {
      note(refusalWords(error, locale));
    });
  }
});

/** Takes the note of a part that is too large away again. */
let noted = () => {};

// A part that just became larger than the machine takes says so where it is drawn.
onLargePart((shown, id) => {
  if (id === null) {
    noted();
    return;
  }
  const name = shown.objects[id]?.name ?? id;
  noted = note(text("split.larger", { name }), {
    label: text("menu.split"),
    run: () => void openSplitSheet(id),
  });
});

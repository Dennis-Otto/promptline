/**
 * The sheet of an order: each row of a table as often as ordered, laid out on plates, a
 * file for each.
 */

import { straightLayout } from "../../../shared/document/along.ts";
import type { DrawnNames } from "../../../shared/document/drawn-names.ts";
import {
  type Document,
  plateSlot,
  platesSize,
} from "../../../shared/document/model.ts";
import type { Order } from "../../../shared/document/order.ts";
import { materialDesign } from "../../../shared/document/pieces.ts";
import { platesOf } from "../../../shared/document/plates.ts";
import { placeholders } from "../../../shared/document/series.ts";
import { tell } from "../../alerts/index.ts";
import { fitBox } from "../../canvas/view.ts";
import { KeptLast } from "../../kept-last.ts";
import { locale, text } from "../../language.ts";
import {
  MAX_ORDER_FILE,
  orderFileText,
  orderOf,
  orderPreview,
  orderSummaryHtml,
  unreadFont,
} from "../../order-sheet.ts";
import { stillThere } from "../../tools/select.ts";
import { canvas } from "../elements/index.ts";
import { fontFor, fonts } from "../fonts/index.ts";
import { keepProblem } from "../kit/index.ts";
import {
  current,
  orderShown,
  selection,
  setOrderShown,
  settings,
} from "../state/index.ts";
import { outline } from "../text/index.ts";
import {
  commit,
  fitArtboard,
  glide,
  insets,
  previewSheet,
} from "../view/index.ts";

// An order: the rows of a table of orders, each as often as ordered, made into copies
// of the design and laid out on as many plates as they take; the canvas shows the
// plates side by side while the sheet is open, and its button saves a file of xTool
// Studio for each plate. The document itself doesn't change.
const orderSheet = document.querySelector("#order-sheet") as HTMLDialogElement;

const orderForm = document.querySelector("#order-form") as HTMLFormElement;

const orderSummary = orderForm.querySelector("#order-summary") as HTMLElement;

const orderSaved = orderForm.querySelector(".order-saved") as HTMLElement;

const orderSave = orderForm.querySelector(
  '[type="submit"]',
) as HTMLButtonElement;

// The design of the order, chosen as the sheet opens: the selection, else the drawing.
let orderDesign: string[] = [];

// The names drawn into the design, one of which each row takes; null where it has none.
let orderDrawn: DrawnNames | null = null;

// Whether the files of the order are being saved, while the button waits.
let orderSaving = false;

// The order as reckoned last, which the buttons take from the preview: hundreds of
// copies take a moment to nest.
const orderKept = new KeptLast<Order | string>();

/** The view of all the plates side by side, left of the sheet, as their number changes. */
function showOrderPlates(plates: number) {
  if (!current || plates === orderShown) {
    return;
  }
  setOrderShown(plates);
  const room = insets();
  glide(
    fitBox(
      { x: 0, y: 0, ...platesSize(plateSlot(current), plates) },
      canvas.width,
      canvas.height,
      {
        ...room,
        right: Math.max(
          room.right,
          (innerWidth - orderSheet.getBoundingClientRect().left) *
            window.devicePixelRatio,
        ),
      },
    ),
  );
}

function orderNow(): Order | string {
  const field = (name: string) =>
    orderForm.elements.namedItem(name) as HTMLInputElement;
  if (!current) {
    return text("order.nothing");
  }
  const design = stillThere(current, orderDesign);
  // A text whose font the page can't read would keep the outline of its placeholder.
  const font = unreadFont(current, design, (family) => fonts.has(family));
  if (font) {
    return text("order.noFont", { font });
  }
  const shown = current;
  const form = {
    rows: field("rows").value,
    each: field("each").valueAsNumber,
    gap: field("gap").valueAsNumber,
    turn: field("turn").checked,
  };
  return orderKept.of(
    [shown, orderDesign, orderDrawn, ...Object.values(form), settings, locale],
    () =>
      orderOf(
        shown,
        design,
        form,
        (object, words) =>
          outline(
            words,
            object.fontSize,
            straightLayout(object),
            object.fontFamily,
          ),
        settings,
        locale,
        orderDrawn,
      ),
  );
}

const showOrderPreview = previewSheet(orderSheet, orderForm, () => {
  const order = orderNow();
  orderSummary.innerHTML = current
    ? orderSummaryHtml(order, current, locale, settings.currency)
    : "";
  // The note of what was saved stays: a preview drawn anew, as when the field gives
  // its focus to the button or the document changes, says nothing of new files.
  orderSave.disabled = orderSaving || typeof order === "string";
  if (typeof order !== "string") {
    showOrderPlates(order.plates.length);
  }
  return typeof order === "string" || !current
    ? order
    : { label: order.label, operations: orderPreview(current, order) };
});

/** Says which columns fill the design, and its names that are drawn. */
function showOrderFields(shown: Document) {
  const fields = placeholders(shown, orderDesign);
  const said = [
    ...(orderDrawn ? [text("order.drawnFields")] : []),
    ...(fields.length > 0
      ? [
          text("order.fields", {
            fields: fields.map((each) => `{${each}}`).join(", "),
          }),
        ]
      : []),
  ];
  (orderForm.querySelector("#order-fields") as HTMLElement).textContent =
    said.join(" ") || text("order.noFields");
}

/** Opens the sheet for a design, the selection or the drawing unless given, with its rows where a list has them. */
export function openOrderSheet(design?: readonly string[], rows?: string) {
  if (!current) {
    return;
  }
  const shown = current;
  orderDesign = design
    ? [...design]
    : materialDesign(shown, stillThere(shown, selection));
  orderDrawn = null;
  if (rows !== undefined) {
    // The list counts its pieces itself.
    (orderForm.elements.namedItem("rows") as HTMLTextAreaElement).value = rows;
    (orderForm.elements.namedItem("each") as HTMLInputElement).value = "1";
  }
  showOrderFields(shown);
  orderSaved.hidden = true;
  orderSheet.showModal();
  showOrderPreview();
  // The fonts of its texts, where the page hasn't read them yet: the preview anew.
  void readDesignFonts(shown, orderDesign).then((read) => {
    if (read) {
      showOrderPreview();
    }
  });
  // The names that a list drew into the design, which the main process keeps.
  const asked = orderDesign;
  void window.app.namesDrawn(asked).then((drawn) => {
    if (drawn && asked === orderDesign && orderSheet.open) {
      orderDrawn = drawn;
      showOrderFields(shown);
      showOrderPreview();
    }
  });
}

/** Reads the fonts of the texts of a design that hold placeholders; whether it read one. */
async function readDesignFonts(shown: Document, ids: readonly string[]) {
  let read = false;
  for (const id of ids) {
    const object = shown.objects[id];
    if (
      object?.kind === "text" &&
      !fonts.has(object.fontFamily) &&
      placeholders(shown, [id]).length > 0
    ) {
      read = (await fontFor(object.fontFamily)) !== null || read;
    }
  }
  return read;
}

orderForm
  .querySelector('[value="cancel"]')
  ?.addEventListener("click", () => orderSheet.close());

// The plates of the order into the drawing, in place of the design, as one step: the
// sheet closes, and the bar of the plates takes them on, to laser one after the other.
orderForm
  .querySelector('[data-order="plates"]')
  ?.addEventListener("click", () => {
    const order = orderNow();
    if (typeof order === "string" || !current) {
      return;
    }
    const shown = current;
    orderSheet.close();
    void commit({
      label: order.label,
      operations: [
        ...orderPreview(shown, order),
        ...(order.plates.length === platesOf(shown)
          ? []
          : [{ type: "set-plates" as const, plates: order.plates.length }]),
      ],
    });
  });

// Closed, the view goes back to the artboard where it showed several plates.
orderSheet.addEventListener("close", () => {
  orderKept.forget();
  if (orderShown > 1) {
    fitArtboard();
  }
  setOrderShown(0);
});

// A table of orders from a file: its text goes into the field, as if pasted.
const orderFile = orderForm.elements.namedItem("file") as HTMLInputElement;

orderForm
  .querySelector('[data-order="load"]')
  ?.addEventListener("click", () => orderFile.click());

orderFile.addEventListener("change", async () => {
  const file = orderFile.files?.[0];
  orderFile.value = "";
  if (!file) {
    return;
  }
  if (file.size > MAX_ORDER_FILE) {
    void tell(
      text("order.fileTooLarge", { file: file.name }),
      text("order.fileTooLargeDetail"),
    );
    return;
  }
  const rows = orderForm.elements.namedItem("rows") as HTMLTextAreaElement;
  rows.value = orderFileText(await file.arrayBuffer());
  rows.dispatchEvent(new Event("input", { bubbles: true }));
});

orderForm.addEventListener("submit", (event) => {
  // The sheet stays open, and says what was saved.
  event.preventDefault();
  const order = orderNow();
  if (typeof order === "string") {
    return;
  }
  orderSave.disabled = true;
  orderSaving = true;
  orderSaved.hidden = true;
  void window.app
    .orderFiles(order.plates.map((plate) => plate.document))
    .then((count) => {
      if (count) {
        orderSaved.textContent =
          count === 1 ? text("order.savedOne") : text("order.saved", { count });
        orderSaved.hidden = false;
      }
    })
    .catch((error: unknown) => {
      orderSaved.textContent = text("order.notSaved");
      orderSaved.hidden = false;
      keepProblem(error);
    })
    .finally(() => {
      orderSaving = false;
      orderSave.disabled = false;
    });
});

// What was saved is said until the order changes: a new entry in the form.
orderForm.addEventListener("input", () => {
  orderSaved.hidden = true;
});

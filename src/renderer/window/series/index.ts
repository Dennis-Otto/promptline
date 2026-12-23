/**
 * The sheet of a series: a design many times, each copy with a name of its own.
 */

import type { Document, Id } from "../../../shared/document/model.ts";
import { wholeDesign } from "../../../shared/document/personalize.ts";
import { bedPieces } from "../../../shared/document/pieces.ts";
import { tell } from "../../alerts/index.ts";
import { escapeHtml } from "../../html.ts";
import { locale, text } from "../../language.ts";
import { MAX_ORDER_FILE, orderFileText } from "../../order-sheet.ts";
import { chatEventHtml } from "../../page.ts";
import type { SheetAsk } from "../../series-sheet.ts";
import { stillThere } from "../../tools/select.ts";
import { show } from "../chat/index.ts";
import {
  chosenTexts,
  columnsHtml,
  columnTexts,
  fitHtml,
  PLAN_DELAY,
  planHtml,
  sheetAsk,
  sheetFit,
  sheetsLoaded,
  sheetTable,
  widthHint,
} from "../later/index.ts";
import { current, selection } from "../state/index.ts";

// A series of names of the selection: a sheet takes the names, or a table such as a
// CSV, the text of the design that each column goes into, and how a name fits; what
// becomes of the names shows before anything is made. Each name then makes a copy,
// made and nested beside the main process, each copy and each way of the nesting shown
// on the canvas as it comes, all of it one step.
export const seriesSheet = document.querySelector(
  "#series-sheet",
) as HTMLDialogElement;

const seriesForm = document.querySelector("#series-form") as HTMLFormElement;

const seriesRowsField = seriesForm.elements.namedItem(
  "rows",
) as HTMLTextAreaElement;

const seriesFit = seriesForm.elements.namedItem("fit") as HTMLSelectElement;

const seriesWidth = seriesForm.elements.namedItem("width") as HTMLInputElement;

const seriesNest = seriesForm.elements.namedItem("nest") as HTMLInputElement;

const seriesPieces = seriesForm.elements.namedItem(
  "pieces",
) as HTMLInputElement;

const seriesPlan = seriesForm.querySelector("#series-plan") as HTMLElement;

const seriesMake = seriesForm.querySelector(
  'button[type="submit"]',
) as HTMLButtonElement;

/** The objects of the design, the columns that the sheet shows, and the text that each goes into. */
let seriesDesign: Id[] = [];

let seriesColumns: readonly string[] = [];

let seriesChosen: Record<string, Id | null> = {};

/** The how-manyth plan the sheet asked for, so that an older answer is left be. */
let seriesAsked = 0;

let seriesTimer: ReturnType<typeof setTimeout> | undefined;

/** The table of the names as the sheet holds them now. */
function seriesTable() {
  return sheetTable(current as Document, seriesDesign, seriesRowsField.value);
}

/** What the sheet asks now, or why it can't yet. */
function seriesAskNow(): SheetAsk | string {
  const table = seriesTable();
  return sheetAsk(
    seriesDesign,
    table,
    seriesChosen,
    sheetFit(seriesFit.value, seriesWidth.value),
    seriesPieces.checked ? "pieces" : seriesNest.checked ? "nest" : "rows",
    locale,
  );
}

/** The choices of the fit for the text that takes the names, with its width as the hint of the field. */
function showSeriesFit() {
  const shown = current as Document;
  const main = chosenTexts(seriesColumns, seriesChosen)?.text ?? null;
  seriesFit.innerHTML = fitHtml(
    shown,
    seriesDesign,
    main,
    seriesFit.value,
    locale,
  );
  seriesWidth.placeholder = widthHint(shown, main, locale);
  (seriesWidth.closest("label") as HTMLElement).hidden =
    seriesFit.value !== "box";
}

/** The choices of the texts, once more where the columns of the names changed. */
function showSeriesColumns() {
  const shown = current as Document;
  const { columns } = seriesTable();
  if (columns.join("\n") === seriesColumns.join("\n")) {
    return;
  }
  const fresh = columnTexts(shown, seriesDesign, columns);
  seriesChosen = Object.fromEntries(
    columns.map((column): [string, Id | null] => [
      column,
      (column in seriesChosen ? seriesChosen[column] : fresh[column]) ?? null,
    ]),
  );
  seriesColumns = columns;
  (seriesForm.querySelector("#series-columns") as HTMLElement).innerHTML =
    columnsHtml(shown, seriesDesign, columns, seriesChosen, locale);
  showSeriesFit();
}

/** What becomes of the names, from the work thread a moment after the last change. */
function planSeries() {
  clearTimeout(seriesTimer);
  seriesAsked += 1;
  const asked = seriesAsked;
  const ask = seriesAskNow();
  seriesMake.disabled = typeof ask === "string";
  if (typeof ask === "string") {
    seriesPlan.innerHTML = `<p class="series-summary${seriesTable().rows.length > 0 ? " warn" : ""}">${escapeHtml(ask)}</p>`;
    return;
  }
  seriesPlan.innerHTML = `<p class="series-summary">${escapeHtml(text("series.planning"))}</p>`;
  seriesTimer = setTimeout(async () => {
    const planned = await window.app.personalizePlan(ask);
    if (asked === seriesAsked && seriesSheet.open) {
      seriesPlan.innerHTML =
        "lines" in planned
          ? planHtml(planned.lines, locale)
          : `<p class="series-summary warn">${escapeHtml(planned.error)}</p>`;
    }
  }, PLAN_DELAY);
}

export async function openSeriesSheet() {
  await sheetsLoaded();
  if (!current) {
    return;
  }
  seriesDesign = wholeDesign(current, stillThere(current, selection));
  seriesColumns = [];
  seriesChosen = {};
  // The names stay for the next design, as for a family's bauble and tag; the width
  // was that of the text before.
  seriesFit.value = "box";
  seriesWidth.value = "";
  showSeriesColumns();
  // The pieces that the camera found on the bed, which the names may go onto.
  const count = bedPieces(current.bed?.zone).length;
  seriesPieces.disabled = count === 0;
  seriesPieces.checked = seriesPieces.checked && count > 0;
  seriesNest.disabled = seriesPieces.checked;
  const label = seriesPieces.closest("label") as HTMLElement;
  label.title = text(count > 0 ? "series.onPiecesHint" : "series.noPieces");
  (seriesForm.querySelector("#series-pieces") as HTMLElement).textContent =
    text("series.onPieces", { count });
  planSeries();
  seriesSheet.showModal();
}

seriesForm.addEventListener("input", (event) => {
  if (!current) {
    return;
  }
  const target = event.target as HTMLElement;
  if (target === seriesRowsField) {
    showSeriesColumns();
  } else if (target.matches('select[name="column"]')) {
    const select = target as HTMLSelectElement;
    seriesChosen[select.dataset.column as string] = select.value || null;
    showSeriesFit();
  } else if (target === seriesFit) {
    showSeriesFit();
  }
  seriesNest.disabled = seriesPieces.checked;
  planSeries();
});

// A list of names or a table from a file: its text goes into the field, as if pasted.
const seriesFile = seriesForm.elements.namedItem("file") as HTMLInputElement;

seriesForm
  .querySelector('[data-series="load"]')
  ?.addEventListener("click", () => seriesFile.click());

seriesFile.addEventListener("change", async () => {
  const file = seriesFile.files?.[0];
  seriesFile.value = "";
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
  seriesRowsField.value = orderFileText(await file.arrayBuffer());
  seriesRowsField.dispatchEvent(new Event("input", { bubbles: true }));
});

seriesForm
  .querySelector('[value="cancel"]')
  ?.addEventListener("click", () => seriesSheet.close());

seriesSheet.addEventListener("close", () => clearTimeout(seriesTimer));

seriesForm.addEventListener("submit", async (event) => {
  const ask = current ? seriesAskNow() : "";
  if (typeof ask === "string") {
    event.preventDefault();
    return;
  }
  // The sheet closes, so that the canvas shows each copy as it comes.
  const made = await window.app.personalize(ask);
  const said = (message: string) =>
    show(chatEventHtml({ type: "error", message }, text) as string);
  if (made && "error" in made) {
    said(text("series.failed", { why: made.error }));
  } else if (made && made.unplaced.length > 0) {
    said(text("series.unplaced", { names: made.unplaced.join(", ") }));
  } else if (made && made.left > 0) {
    said(text("series.left", { count: made.left }));
  }
});

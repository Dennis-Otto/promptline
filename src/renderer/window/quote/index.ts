/**
 * The sheet of a quote.
 */

import { locale, text } from "../../language.ts";
import {
  assemblyPlaceholder,
  quoteFieldsAsk,
  quoteSheetHtml,
} from "../../quote-sheet.ts";
import { keepProblem } from "../kit/index.ts";
import { activeTabName } from "../tabs/index.ts";

// The quote of the design: what it costs to make and what to charge for a count of
// pieces, reckoned by the main process from the open document, the library and the
// settings, the minutes of assembly from the newest guide of the chat unless typed;
// its button saves it as a PDF where the user chooses.
const quoteSheet = document.querySelector("#quote-sheet") as HTMLDialogElement;

const quoteForm = document.querySelector("#quote-form") as HTMLFormElement;

const quoteBody = quoteForm.querySelector("#quote-body") as HTMLElement;

const quoteSaved = quoteForm.querySelector(".quote-saved") as HTMLElement;

const quoteSave = quoteForm.querySelector(
  '[type="submit"]',
) as HTMLButtonElement;

// Each ask of the sheet, counted, so that only the answer to the last one shows.
let quoteAsks = 0;

/** What the fields of the sheet ask. */
function quoteAsk() {
  const field = (name: string) =>
    (quoteForm.elements.namedItem(name) as HTMLInputElement).value;
  return quoteFieldsAsk({ count: field("count"), assembly: field("assembly") });
}

/** The quote of the fields as they are, once the main process reckoned it. */
async function showQuote() {
  const asked = ++quoteAsks;
  const ask = quoteAsk();
  try {
    const shown = await window.app.quote(ask);
    if (asked !== quoteAsks) {
      return;
    }
    (quoteForm.elements.namedItem("assembly") as HTMLInputElement).placeholder =
      assemblyPlaceholder(shown.guide);
    quoteBody.innerHTML = quoteSheetHtml(
      shown,
      ask.assemblyMinutes !== null,
      locale,
    );
  } catch (error) {
    keepProblem(error);
    if (asked === quoteAsks) {
      quoteBody.textContent = text("quote.failed");
    }
  }
}

export function openQuoteSheet() {
  quoteSaved.hidden = true;
  quoteBody.textContent = text("quote.wait");
  quoteSheet.showModal();
  void showQuote();
}

quoteForm
  .querySelector('[value="cancel"]')
  ?.addEventListener("click", () => quoteSheet.close());

quoteForm.addEventListener("input", () => {
  quoteSaved.hidden = true;
  void showQuote();
});

quoteForm.addEventListener("submit", (event) => {
  // The sheet stays open, and says where the PDF went.
  event.preventDefault();
  quoteSave.disabled = true;
  quoteSaved.hidden = true;
  void window.app
    .quotePdf({ ...quoteAsk(), design: activeTabName })
    .then((saved) => {
      if (saved) {
        quoteSaved.textContent =
          "name" in saved
            ? text("quote.saved", { name: saved.name })
            : text("quote.notSaved", { why: saved.problem });
        quoteSaved.hidden = false;
      }
    })
    .catch((error) => {
      keepProblem(error);
      quoteSaved.textContent = text("quote.pdfFailed");
      quoteSaved.hidden = false;
    })
    .finally(() => {
      quoteSave.disabled = false;
    });
});

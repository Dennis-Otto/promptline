/**
 * The sheet that reports a problem.
 */

import { locale } from "../../language.ts";
import { problemSheetHtml } from "../../problem-sheet.ts";

// The sheet that reports a problem: the report of the last errors, to read, then to
// copy, with the page of a new issue on GitHub, which opens empty.
const problemSheet = document.querySelector(
  "#problem-sheet",
) as HTMLDialogElement;

const problemForm = document.querySelector("#problem-form") as HTMLFormElement;

let problemText = "";

export async function openProblemSheet() {
  problemForm.innerHTML = problemSheetHtml(null, locale);
  problemSheet.showModal();
  problemText = await window.app.problemReport();
  problemForm.innerHTML = problemSheetHtml(problemText, locale);
  problemForm.querySelector<HTMLButtonElement>("[data-problem=issue]")?.focus();
}

async function copyProblem() {
  await window.app.copyText(problemText);
  const copied = problemForm.querySelector<HTMLElement>(".problem-copied");
  if (copied) {
    copied.hidden = false;
  }
}

problemForm.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-problem]",
  );
  if (button?.dataset.problem === "close") {
    problemSheet.close();
  } else if (button?.dataset.problem === "copy") {
    void copyProblem();
  }
});

problemForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void copyProblem().then(() => window.app.openIssue());
});

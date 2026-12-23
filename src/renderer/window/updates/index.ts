/**
 * A newer release of the app, on its button and in its sheet.
 */

import type { UpdateState } from "../../../main/updates.ts";
import { locale } from "../../language.ts";
import {
  downloadShown,
  updateBadge,
  updateSheetHtml,
} from "../../update-view.ts";

// The updates of an installed app: a button in the title bar while there is one, and
// the sheet with what is new, the progress of the download and the restart.
const updateButton = document.querySelector(
  "#update-button",
) as HTMLButtonElement;

const updateSheet = document.querySelector(
  "#update-sheet",
) as HTMLDialogElement;

const updateBody = updateSheet.querySelector(".update-body") as HTMLElement;

let update: UpdateState = { state: "off" };

function showUpdate(next: UpdateState) {
  const was = update.state;
  update = next;
  const badge = updateBadge(update, locale);
  updateButton.hidden = badge === null;
  updateButton.textContent = badge ?? "";
  updateButton.dataset.state = update.state;
  updateButton.title = badge ?? "";
  const line = updateBody.querySelector(".update-status");
  const bar = updateBody.querySelector("progress");
  if (
    updateSheet.open &&
    update.state === "downloading" &&
    was === "downloading" &&
    line &&
    bar
  ) {
    const shown = downloadShown(update, locale);
    line.textContent = shown.line;
    bar.value = Number(shown.percent);
  } else if (updateSheet.open) {
    updateBody.innerHTML = updateSheetHtml(update, locale);
  }
  // Downloaded, it offers the restart, even where its sheet was put aside meanwhile.
  if (update.state === "ready" && was === "downloading" && !updateSheet.open) {
    openUpdate();
  }
}

function openUpdate() {
  updateBody.innerHTML = updateSheetHtml(update, locale);
  if (!updateSheet.open) {
    updateSheet.showModal();
  }
}

updateButton.addEventListener("click", openUpdate);

updateBody.addEventListener("click", (event) => {
  const action = (event.target as Element).closest<HTMLElement>("[data-update]")
    ?.dataset.update;
  if (action === "download") {
    void window.app.downloadUpdate();
  } else if (action === "install") {
    void window.app.installUpdate();
  } else if (action === "page") {
    void window.app.openUpdatePage();
  } else if (action === "later" || action === "close") {
    updateSheet.close();
  }
});

export function wireUpdates(): void {
  window.app.onUpdate(showUpdate);
  window.app.onUpdateOpen(openUpdate);
  void window.app.updateState().then(showUpdate);
}

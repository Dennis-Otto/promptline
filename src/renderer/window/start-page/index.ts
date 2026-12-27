/**
 * The start page of an empty drawing.
 */

import type { Document } from "../../../shared/document/model.ts";
import { startsWithLaser } from "../../../shared/document/start.ts";
import { locale, text } from "../../language.ts";
import { materialPickerHtml } from "../../material-picker.ts";
import { startPageHtml } from "../../start-page.ts";
import {
  blanks,
  current,
  library,
  recipes,
  setStartShown,
  shownTab,
  startPage,
  startShown,
  tests,
  testsShown,
} from "../state/index.ts";

const startDismissed = new Set<number>();

// The start page of an empty tab: the question, with a button into the chat, ideas
// that start a chat, parts that come at once, the recipes, the projects opened last and
// the sample; the first object drawn, a photo of the bed or "Start empty" puts it aside.
export function showStartPage(shown: Document) {
  const wanted =
    Object.keys(shown.objects).length === 0 &&
    // It would lie over the photo that the user just took of the bed.
    !shown.bed &&
    // Taking a blank began it, and the page would hide where that takes print.
    !shown.blank &&
    shownTab !== null &&
    !startDismissed.has(shownTab) &&
    // An empty drawing of the tests waits for the photo of a device, not for an idea.
    !(testsShown() && tests?.drawing);
  // Made anew each time it comes up: projects were opened and saved since.
  const comes = wanted && startPage.hidden;
  startPage.hidden = !wanted;
  if (comes || (wanted && !startShown)) {
    setStartShown(true);
    void window.app.recentFiles().then((recent) => {
      startPage.innerHTML = startPageHtml(
        recent,
        recipes,
        locale,
        startMaterialHtml(),
        blanks,
      );
    });
  } else if (wanted) {
    showStartMaterial(shown);
  }
}

/** The list of the materials for the start page and the welcome; empty where no laser works. */
export function startMaterialHtml(): string {
  return current && startsWithLaser(current)
    ? materialPickerHtml("start-material", library.materials, locale, {
        chosen: current.material?.id ?? null,
        ...(current.material ? { missing: current.material.name } : {}),
        none: text("start.materialNone"),
      })
    : "";
}

/** The list of the start page after a step, such as another machine, or a material chosen elsewhere. */
function showStartMaterial(shown: Document) {
  const row = startPage.querySelector<HTMLElement>(".start-material");
  const list = row?.querySelector("select");
  if (
    row &&
    (row.hidden === startsWithLaser(shown) ||
      (list && list.value !== (shown.material?.id ?? "")))
  ) {
    list?.remove();
    row.insertAdjacentHTML("beforeend", startMaterialHtml());
    row.hidden = !startsWithLaser(shown);
  }
}

export function leaveStart() {
  if (shownTab !== null) {
    startDismissed.add(shownTab);
  }
  startPage.hidden = true;
}

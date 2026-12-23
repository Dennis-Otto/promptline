/**
 * What a click on a finding of the check does.
 */

import {
  acknowledgeEdit,
  keysOf as findingKeys,
  restoreEdit,
} from "../../../shared/document/acknowledge.ts";
import type { Place } from "../../../shared/document/check.ts";
import { fixEdit } from "../../../shared/document/check-fix.ts";
import type { Document, DrawObject } from "../../../shared/document/model.ts";
import { fitBox } from "../../canvas/view.ts";
import { nextPlace, placeBox } from "../../check-list.ts";
import { canvasTakes } from "../../keys.ts";
import { boundsOf, stillThere } from "../../tools/select.ts";
import { drawCheckList, findings } from "../check/index.ts";
import { canvas } from "../elements/index.ts";
import { keyFocusAt } from "../focus/index.ts";
import { showWorkLayer } from "../imported/index.ts";
import { frameOf } from "../marks/index.ts";
import { chooseTool, showPanel } from "../panels/index.ts";
import { splitAtOnce } from "../split/index.ts";
import {
  checkButton,
  checkList,
  checkState,
  current,
  findingSpot,
  measure,
  selection,
  setCheckState,
  setFindingSpot,
  setSelection,
} from "../state/index.ts";
import { commit, glide, insets, repaint } from "../view/index.ts";

function closeCheck() {
  checkList.hidden = true;
  checkButton.setAttribute("aria-expanded", "false");
  if (findingSpot) {
    setFindingSpot(null);
    repaint();
  }
}

/**
 * Shows a place of a finding: selects its objects and zooms to them, or to the place
 * itself where they are large, which a ring marks.
 */
function showPlace(shown: Document, place: Place) {
  chooseTool("select");
  setSelection(stillThere(shown, [...place.ids]));
  setFindingSpot(
    place.x === undefined || place.y === undefined ? null : [place.x, place.y],
  );
  const box = placeBox(
    frameOf(
      selection.flatMap((id) => {
        const each = boundsOf(shown.objects[id] as DrawObject, measure);
        return each ? [each] : [];
      }),
    ),
    findingSpot,
  );
  if (box) {
    glide(fitBox(box, canvas.width, canvas.height, insets()));
  } else {
    repaint();
  }
}

export function wireCheckActions(): void {
  checkButton.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!checkList.hidden) {
      closeCheck();
      return;
    }
    if (current) {
      drawCheckList(current);
    }
    checkList.hidden = false;
    checkButton.setAttribute("aria-expanded", "true");
  });
  checkList.addEventListener("click", (event) => {
    event.stopPropagation();
    const target = event.target as Element;
    const shown = current;
    if (!shown) {
      return;
    }
    // What stood shows again; a finding stands, which the check lists no more.
    if (target.closest("[data-restore]")) {
      void commit(restoreEdit(shown));
      return;
    }
    if (target.closest("[data-material]")) {
      closeCheck();
      showWorkLayer(true);
      return;
    }
    const accept = target.closest<HTMLElement>("[data-accept]");
    const standing = accept && findings[Number(accept.dataset.accept)];
    if (standing) {
      void commit(acknowledgeEdit(shown, findingKeys([standing]), [standing]));
      return;
    }
    // What needs no eye for the design is fixed at once, as one step that undo takes back.
    const fix = target.closest<HTMLElement>("[data-fix]");
    const fixed = fix && findings[Number(fix.dataset.fix)];
    if (fixed?.kind === "too-large") {
      closeCheck();
      void splitAtOnce(fixed.ids[0] as string);
      return;
    }
    if (fixed) {
      void commit(fixEdit(shown, fixed));
      return;
    }
    const button = target.closest<HTMLElement>("[data-finding]");
    const index = Number(button?.dataset.finding);
    const finding = button && findings[index];
    if (!finding) {
      return;
    }
    // A finding of a layer shows the layers; one of objects shows its places, one after
    // the other, while the list stays open.
    if (finding.layer) {
      closeCheck();
      showPanel("layers");
      return;
    }
    setCheckState({
      ...checkState,
      shown: nextPlace(checkState.shown, index, finding.places.length),
    });
    drawCheckList(shown);
    showPlace(shown, finding.places[checkState.shown?.place ?? 0] as Place);
  });
  document.addEventListener("click", () => {
    if (!checkList.hidden) {
      closeCheck();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (
      canvasTakes(event, keyFocusAt(event.target)) &&
      event.key === "Escape" &&
      !checkList.hidden
    ) {
      closeCheck();
    }
  });
}

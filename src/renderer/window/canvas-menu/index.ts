/**
 * What the menu of the canvas offers for what is selected.
 */

import { bedFound, photoRemoval } from "../../../shared/document/bed.ts";
import { freeHolders, pieceAt } from "../../../shared/document/bed-shapes.ts";
import { breakable } from "../../../shared/document/break.ts";
import { pointOnPicture } from "../../../shared/document/image.ts";
import { inlayShapes } from "../../../shared/document/inlay.ts";
import { joinable } from "../../../shared/document/join.ts";
import { letterings } from "../../../shared/document/lettering-edit.ts";
import { machineOf } from "../../../shared/document/machines.ts";
import { canvasBed, type Document } from "../../../shared/document/model.ts";
import { peelable } from "../../../shared/document/peel.ts";
import { wholeDesign } from "../../../shared/document/personalize.ts";
import { largeParts } from "../../../shared/document/split-ask.ts";
import { hasHoles, pickable } from "../../../shared/document/subpaths.ts";
import { testCellOf } from "../../../shared/document/test-grid.ts";
import type { MenuState } from "../../menu.ts";
import { stillThere } from "../../tools/select.ts";
import { copied, styleCopied } from "../commands/index.ts";
import { depthOf } from "../depth/index.ts";
import { canvas } from "../elements/index.ts";
import { livePaired } from "../live-video/index.ts";
import {
  bedView,
  gridShown,
  liveOnCanvas,
  materialView,
  outlineView,
  pickedCell,
  selection,
  settings,
  snapping,
} from "../state/index.ts";

/**
 * What the context menu of the canvas depends on, which the palette lists too: with the
 * point of a right click, whether a hole or a part of a path lies there.
 */
/** Whether a point of the artboard lies on the one picture selected. */
function onPictureSelected(
  shown: Document,
  at: [number, number] | null,
): boolean {
  const picture =
    selection.length === 1 ? shown.objects[selection[0] as string] : undefined;
  return (
    at !== null &&
    picture?.kind === "image" &&
    pointOnPicture(picture, at) !== null
  );
}

export function canvasMenuState(
  shown: Document,
  at: [number, number] | null = null,
): MenuState {
  const selected = stillThere(shown, selection);
  return {
    selected: selection.length,
    canPaste: copied.length > 0,
    canPasteStyle: styleCopied !== null,
    gridShown,
    snapping,
    guides: (shown.guides ?? []).length > 0,
    outlineView,
    materialView,
    liveView: livePaired ? liveOnCanvas : undefined,
    grouped: selection.some((id) => Boolean(shown.objects[id]?.group)),
    breakable: breakable(shown, selection),
    holes: hasHoles(shown, selected),
    holeHere: at !== null && pickable(shown, selected, at, true),
    partHere: at !== null && pickable(shown, selected, at, false),
    joinable: joinable(shown, selection),
    paths: selection.some((id) => shown.objects[id]?.kind === "path"),
    stretchable:
      selection.length === 1 &&
      shown.objects[selection[0] as string]?.kind === "path",
    lettered: letterings(shown, wholeDesign(shown, selected)).length === 1,
    picture:
      selection.length === 1 &&
      shown.objects[selection[0] as string]?.kind === "image",
    pictureHere: onPictureSelected(shown, at),
    depthMap:
      selection.length === 1
        ? depthOf(shown.objects[selection[0] as string])
        : undefined,
    texts: selected.some((id) => shown.objects[id]?.kind === "text"),
    peelable:
      machineOf(shown.artboard)?.id === "c1" &&
      peelable(shown, stillThere(shown, selection)).length > 0,
    inlay: inlayShapes(shown, selected).length > 0,
    large: largeParts(shown, selected, settings.machines).length > 0,
    editable:
      selection.length === 1 &&
      ["rect", "ellipse", "path"].includes(
        shown.objects[selection[0] as string]?.kind ?? "",
      ),
    testCell: at !== null && testCellOf(shown, pickedCell) !== null,
    // What was found on the photo, only while the canvas shows it.
    pieceHere:
      bedView.found && at !== null && pieceAt(canvasBed(shown), at) !== null,
    pieces: bedView.found && (shown.bed?.pieces?.length ?? 0) > 0,
    holders: bedView.found && freeHolders(shown).length > 0,
    photoView: shown.bed?.photo ? bedView.photo : undefined,
    foundView: bedFound(shown.bed) ? bedView.found : undefined,
    removable: photoRemoval(shown.bed) !== null,
  };
}

/** Whether text of the page is marked, such as a message of the chat. */
export function textMarked(): boolean {
  const marked = getSelection();
  return marked !== null && !marked.isCollapsed && marked.toString() !== "";
}

export function wireCanvasMenu(): void {
  // A click on the canvas leaves text marked elsewhere, so that copy copies the drawing.
  canvas.addEventListener("pointerdown", () =>
    getSelection()?.removeAllRanges(),
  );
}

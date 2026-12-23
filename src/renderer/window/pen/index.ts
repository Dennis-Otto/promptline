/**
 * The pen, which draws a path point by point.
 */

import { applyAll } from "../../../shared/document/operations.ts";
import type { View } from "../../canvas/view.ts";
import { text } from "../../language.ts";
import { freeName } from "../../tools/groups.ts";
import {
  addAnchor,
  closesAt,
  constrained,
  type Point,
  pathEdit,
  pullHandles,
  removeLast,
} from "../../tools/pen.ts";
import { canvas } from "../elements/index.ts";
import { snappedIn } from "../marks/index.ts";
import {
  current,
  currentTab,
  pen,
  setSelection,
  view,
} from "../state/index.ts";
import { commit, draw, repaint } from "../view/index.ts";

// The pen: a click sets a corner, a drag pulls the handles of a smooth point, a click
// on the first point closes the path, and Enter, Escape, a double click or another
// tool ends it. Shift keeps a point on 0, 45 or 90 degrees; points snap to the grid.
/** The point of a click or a move of the pen, snapped and, with Shift, kept on its angle. */
function penPoint(event: PointerEvent): Point {
  const point = snappedIn(event, view as View);
  const last = pen.draft?.anchors.at(-1);
  return event.shiftKey && last ? constrained(last.at, point) : point;
}

/** Draws the document with the path so far, and a line to the pointer while it moves. */
export function repaintPen() {
  if (!current) {
    return;
  }
  const shown =
    pen.draft && pen.hover && !pen.dragging
      ? addAnchor(pen.draft, pen.hover)
      : pen.draft;
  // Its name comes with the step: to look for a free one among thousands of objects at
  // each move of the pointer held the pen up, and the canvas doesn't show it.
  const edit = shown && pathEdit(current, shown);
  draw(edit ? applyAll(current, edit.operations).document : current);
}

export function penDown(event: PointerEvent) {
  if (!view) {
    return;
  }
  const point = penPoint(event);
  const tolerance = (6 * window.devicePixelRatio) / view.scale;
  if (pen.draft && closesAt(pen.draft, point, tolerance)) {
    pen.draft = { ...pen.draft, closed: true };
    void endPath();
    return;
  }
  pen.draft = addAnchor(pen.draft, point);
  pen.dragging = true;
  canvas.setPointerCapture(event.pointerId);
  repaintPen();
}

export function penMove(event: PointerEvent) {
  if (!(view && pen.draft)) {
    return;
  }
  if (pen.dragging) {
    pen.draft = pullHandles(pen.draft, snappedIn(event, view));
  } else {
    pen.hover = penPoint(event);
  }
  repaintPen();
}

/** Ends the path: a step of two points or more, nothing of fewer. */
export async function endPath() {
  const draft = pen.draft;
  pen.draft = null;
  pen.hover = null;
  pen.dragging = false;
  if (!(draft && current)) {
    return;
  }
  const tab = currentTab;
  const edit = pathEdit(current, draft, freeName(current, text("kind.path")));
  if (edit) {
    await commit(edit);
    // Another tab was chosen meanwhile, whose selection is its own.
    if (tab !== currentTab) {
      return;
    }
    const added = edit.operations[0];
    setSelection(added?.type === "add-object" ? [added.object.id] : []);
  }
  repaint();
}

export function wirePen(): void {
  // A double click ends an open path where its second click set no new point.
  canvas.addEventListener("dblclick", () => {
    if (pen.draft) {
      pen.draft = removeLast(pen.draft);
      void endPath();
    }
  });
}

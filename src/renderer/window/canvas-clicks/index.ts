/**
 * A click that answers a choice, a double click and a right click on the canvas.
 */

import { curveOf, radiusOf, shareAt } from "../../../shared/document/along.ts";
import { boxKnown } from "../../../shared/document/check.ts";
import {
  constraintsAfterInsert,
  pathConstraints,
  pinsAfterInsert,
  pointIndex,
  withPins,
} from "../../../shared/document/constraints.ts";
import { nearestSide } from "../../../shared/document/follow.ts";
import type { Document, DrawObject } from "../../../shared/document/model.ts";
import { testCellOf } from "../../../shared/document/test-grid.ts";
import { locale, text } from "../../language.ts";
import { tracedText } from "../../laser-sheet.ts";
import { pickMark } from "../../marks.ts";
import { contextMenu } from "../../menu.ts";
import { pricedItems } from "../../picture-cost.ts";
import { menuHere } from "../../shortcuts.ts";
import { withGroups } from "../../tools/groups.ts";
import {
  insertPoint,
  pointAt,
  pointsEdit,
  toggleSmooth,
  toLocal,
} from "../../tools/points.ts";
import { objectAt } from "../../tools/select.ts";
import type { Edit } from "../../tools/shapes.ts";
import { canvasMenuState, textMarked } from "../canvas-menu/index.ts";
import { openCodeSheet } from "../codes/index.ts";
import { run } from "../commands/index.ts";
import { laserCall, sheetAgain } from "../device-sheet/index.ts";
import { canvas } from "../elements/index.ts";
import { editWords } from "../gestures/index.ts";
import { appearance } from "../kit/index.ts";
import { pointIn, pointTolerance } from "../marks/index.ts";
import { setSheetAfterMosaic } from "../nesting/index.ts";
import { endPick, pickHit, showPickHint } from "../picking/index.ts";
import { startPoints } from "../points/index.ts";
import { bracketKeys } from "../settings/index.ts";
import {
  type CanvasPick,
  canvasPick,
  current,
  followHover,
  measure,
  menuPoint,
  pickedCell,
  pickHover,
  points,
  selection,
  setFollowHover,
  setMenuPoint,
  setPickedCell,
  setPickHover,
  setSelection,
  setTracePicking,
  settings,
  tracePicking,
  view,
} from "../state/index.ts";
import { alongTo, radiusFrom } from "../text/index.ts";
import { commit, repaint } from "../view/index.ts";

/** The step that a click on an object at a point makes of a choice; null where it takes none. */
function pickedStep(
  shown: Document,
  { kind, id }: CanvasPick,
  hit: string,
  point: [number, number],
): Edit | null {
  if (kind === "follow") {
    const side = nearestSide(shown.objects[hit] as DrawObject, point);
    return side
      ? {
          label: "Keep an object on a side",
          operations: [
            {
              type: "update-object",
              id,
              patch: { follows: { id: hit, side: side.side, at: side.at } },
            },
          ],
        }
      : null;
  }
  if (kind === "centre") {
    return {
      label: "Keep an object on the centre of another",
      operations: [
        {
          type: "update-object",
          id,
          patch: { centres: { id: hit }, follows: undefined },
        },
      ],
    };
  }
  if (kind === "along") {
    // The middle of the text goes where the curve was clicked.
    const at = shareAt(shown, { id: hit }, point);
    return at === null ? null : alongTo(id, { id: hit, at });
  }
  const object = shown.objects[id];
  return object?.kind === "text"
    ? radiusFrom(shown, id, {
        id: hit,
        ...((object.arc ?? 0) < 0 ? { down: true } : {}),
      })
    : null;
}

export function wireCanvasClicks(): void {
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (!(canvasPick && view && current && event.button === 0)) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      const hit = pickHit(event);
      const made =
        hit && hit !== canvasPick.id
          ? pickedStep(current, canvasPick, hit, pointIn(event, view))
          : null;
      // A click on nothing that it takes leaves the choice as it is.
      if (made) {
        endPick();
        void commit(made);
      }
    },
    true,
  );
  // The object under the pointer that a click would take lights up: a side, a curve with a
  // radius, any curve, or any other object; with the mark of where one that follows goes.
  canvas.addEventListener("pointermove", (event) => {
    const pick = canvasPick;
    if (!(pick && view && current)) {
      return;
    }
    const shown = current;
    const hit = pickHit(event);
    const takes = (id: string) =>
      pick.kind === "arcFrom"
        ? radiusOf(shown, id) !== null
        : pick.kind === "along"
          ? curveOf(shown, { id }) !== null
          : pick.kind === "follow"
            ? nearestSide(shown.objects[id] as DrawObject, [0, 0]) !== null
            : true;
    const next = hit && hit !== pick.id && takes(hit) ? hit : null;
    const mark =
      pick.kind === "follow"
        ? pickMark(shown, pick.id, hit, pointIn(event, view), locale)
        : null;
    if (
      next !== pickHover ||
      JSON.stringify(mark) !== JSON.stringify(followHover)
    ) {
      setPickHover(next);
      setFollowHover(mark);
      repaint();
    }
  });
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && canvasPick) {
      endPick();
      repaint();
    }
  });
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (!(tracePicking && view && event.button === 0)) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      const [x, y] = pointIn(event, view);
      setTracePicking(false);
      showPickHint(null);
      void laserCall(
        "laser.o1Tracing",
        () => window.app.printer.trace([x, y]),
        (traced) => tracedText(traced, locale),
      ).then(() => {
        setSheetAfterMosaic(true);
        sheetAgain();
      });
    },
    true,
  );
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && tracePicking) {
      setTracePicking(false);
      showPickHint(null);
    }
  });
  // A right click selects what is under the pointer, as a left click does, unless it is
  // selected already, and opens the menu of the selection, or of the canvas.
  canvas.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    if (!(view && current)) {
      return;
    }
    const hit = objectAt(
      current,
      pointIn(event, view),
      (4 * window.devicePixelRatio) / view.scale,
      measure,
      boxKnown,
    );
    if (hit === null || !selection.includes(hit)) {
      setSelection(hit === null ? [] : withGroups(current, [hit]));
      repaint();
    }
    // A right click on a cell of a material test picks it, as a click does.
    const cell = testCellOf(current, hit) ? hit : null;
    if (cell !== pickedCell) {
      setPickedCell(cell);
      repaint();
    }
    setMenuPoint(pointIn(event, view));
    void window.app.contextMenu(
      menuHere(
        pricedItems(
          contextMenu(canvasMenuState(current, menuPoint), locale),
          settings.pictureModel,
          text,
        ),
        bracketKeys(),
      ),
    );
  });
  // On macOS, copy, cut and paste come from the menu Edit of the menu bar, as events of
  // the clipboard; outside a field of text, they act on the canvas, but marked text
  // copies as text.
  if (appearance.platform === "darwin") {
    for (const kind of ["copy", "cut", "paste"] as const) {
      document.addEventListener(kind, (event) => {
        const target = event.target;
        if (
          (target instanceof Element && target.matches("input, textarea")) ||
          (kind === "copy" && textMarked())
        ) {
          return;
        }
        event.preventDefault();
        void run(kind);
      });
    }
  }
  canvas.addEventListener("dblclick", (event) => {
    if (!(view && current) || canvas.dataset.activeTool !== "select") {
      return;
    }
    const point = pointIn(event as unknown as PointerEvent, view);
    const object = points ? current.objects[points.id] : undefined;
    if (points && object) {
      const local = toLocal(object.transform, point);
      if (!local) {
        return;
      }
      const tolerance = pointTolerance(object);
      const hit = pointAt(points.parts, local, tolerance, null);
      if (hit) {
        const next = toggleSmooth(points.parts, hit);
        const anchor = next[hit.part]?.anchors[hit.index];
        points.selected = hit;
        void commit(
          pointsEdit(
            current,
            points.id,
            next,
            anchor?.in ? "Make a curve" : "Make a corner",
          ),
        );
        return;
      }
      const added = insertPoint(points.parts, local, tolerance * 1.5);
      if (added) {
        points.selected = added.ref;
        const at = pointIndex(added.parts, added.ref.part, added.ref.index);
        void commit(
          withPins(
            pointsEdit(
              current,
              points.id,
              added.parts,
              "Add a point",
              constraintsAfterInsert(pathConstraints(object), at),
            ),
            pinsAfterInsert(current, points.id, at),
          ),
        );
      }
      return;
    }
    const hit = objectAt(
      current,
      point,
      (4 * window.devicePixelRatio) / view.scale,
      measure,
      boxKnown,
    );
    const kind = hit ? current.objects[hit]?.kind : undefined;
    const hitObject = hit ? current.objects[hit] : undefined;
    // A text gives its words to the inspector, as in xTool Studio.
    if (hit && kind === "text") {
      editWords(hit);
      return;
    }
    // A code opens its sheet again, as its points are its modules.
    if (
      hit &&
      hitObject?.kind === "path" &&
      hitObject.code &&
      !hitObject.locked
    ) {
      openCodeSheet(hit);
      return;
    }
    if (hit && (kind === "rect" || kind === "ellipse" || kind === "path")) {
      void startPoints(hit);
    }
  });
}

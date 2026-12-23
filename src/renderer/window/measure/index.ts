/**
 * The points that the red dot of the X1 measures.
 */

import type { MeasuredHeights } from "../../../main/x1/ipc.ts";
import { MAX_HEIGHTS } from "../../../shared/document/bed.ts";
import { canvasTakes } from "../../keys.ts";
import { locale, text } from "../../language.ts";
import { measuredChanges } from "../../laser-sheet.ts";
import type { Point } from "../../tools/pen.ts";
import { laserCall, laserFields, showLaser } from "../device-sheet/index.ts";
import { documents } from "../documents/index.ts";
import { canvas, laserSheet } from "../elements/index.ts";
import { keyFocusAt } from "../focus/index.ts";
import { pointIn } from "../marks/index.ts";
import { endBedPick, showPickHint } from "../picking/index.ts";
import { plateShownCorner } from "../plates/index.ts";
import {
  laserState,
  measurePicking,
  measurePoints,
  setMeasurePoints,
  testRuns,
  view,
} from "../state/index.ts";
import { repaint } from "../view/index.ts";

/** What the hint says while the points are chosen, with its button that measures them. */
export function showMeasureHint() {
  const points = measurePoints;
  if (points === null) {
    showPickHint(text("laser.measurePick"));
  } else if (points.length === 0) {
    showPickHint(text("laser.measurePickPoints"));
  } else {
    showPickHint(text("laser.measurePickCount", { points: points.length }), {
      label: text("laser.measurePickGo"),
      run: () => measureAt(points),
    });
  }
  repaint();
}

/** Ends the choice of the points; the sheet comes back as it was. */
export function endMeasurePick() {
  endBedPick();
  showPickHint(null);
  repaint();
  if (laserState && !laserSheet.open) {
    if (!testRuns) {
      laserSheet.showModal();
    }
    showLaser();
  }
}

/**
 * Measures at the points chosen, as one step of the history: the main process asks
 * before the head moves; null is a measurement declined.
 */
function measureAt(points: readonly Point[]) {
  endMeasurePick();
  let measured: MeasuredHeights | null | undefined;
  void laserCall(
    "laser.measuring",
    () =>
      window.app.laser.measure(
        points.map(([x, y]): Point => {
          const [left, top] = plateShownCorner();
          return [x - left, y - top];
        }),
      ),
    (value) => {
      measured = value;
      return "";
    },
  ).then(() => {
    if (measured !== undefined) {
      showLaser(measuredChanges(measured, locale));
    }
  });
}

export function wireMeasure(): void {
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (!(measurePicking && view && event.button === 0)) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      const [x, y] = pointIn(event, view);
      const point: Point = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
      if (measurePoints === null) {
        measureAt([point]);
        return;
      }
      setMeasurePoints([...measurePoints, point]);
      if (measurePoints.length >= MAX_HEIGHTS) {
        measureAt(measurePoints);
      } else {
        showMeasureHint();
      }
    },
    true,
  );
  // Escape, or the button of the hint, gives the choice up.
  addEventListener("keydown", (event) => {
    // Enter measures the points chosen, as the button of the hint does, unless the
    // keyboard has another button, such as the one that gives it up.
    if (
      event.key === "Enter" &&
      measurePicking &&
      measurePoints?.length &&
      canvasTakes(event, keyFocusAt(event.target))
    ) {
      event.preventDefault();
      measureAt(measurePoints);
      return;
    }
    if (event.key === "Escape" && measurePicking) {
      // The key would close the sheet again that it brings back.
      event.preventDefault();
      endMeasurePick();
    }
  });
  // The sheet follows the document: a photo taken shows its boxes.
  documents.follow(() => {
    if (laserSheet.open) {
      showLaser(laserFields());
    }
  });
}

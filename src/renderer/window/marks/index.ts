/**
 * What lies over the drawing: the points of a path with their marks, distances, the size
 * at the pointer, and the frame of the selection.
 */

import { Link, Pin } from "lucide";
import {
  keptSides,
  nextPoint,
  pathConstraints,
  pathFreedom,
  pins,
  pointIndex,
  pointsOf,
  previousPoint,
} from "../../../shared/document/constraints.ts";
import {
  canvasBed,
  type Document,
  type DrawObject,
} from "../../../shared/document/model.ts";
import { formatNumber } from "../../../shared/i18n.ts";
import { type PointsOverlay, ROTATE_GAP } from "../../canvas/draw.ts";
import { gridSpacing, snapToGrid } from "../../canvas/grid.ts";
import { toDocument, type View } from "../../canvas/view.ts";
import { escapeHtml } from "../../html.ts";
import { formatMm, pointHtml } from "../../inspector.ts";
import { locale } from "../../language.ts";
import { heightMarks } from "../../laser-sheet.ts";
import { iconSvg } from "../../layers.ts";
import { type LiveHole, liveHole } from "../../live-view.ts";
import { constraintMarks, followMarks } from "../../marks.ts";
import { distanceText } from "../../size-tag.ts";
import type { Point } from "../../tools/pen.ts";
import { parsePath, toWorld } from "../../tools/points.ts";
import { boundsOf, stillThere } from "../../tools/select.ts";
import type { Box } from "../../tools/shapes.ts";
import { snapPointAt } from "../../tools/snap-points.ts";
import { handleAt, SIDE_WITH_HANDLE } from "../../tools/transform.ts";
import { canvas } from "../elements/index.ts";
import {
  distances,
  distanceTags,
  plateShownCorner,
  setDistances,
} from "../plates/index.ts";
import {
  bedView,
  canvasPick,
  constrainAngle,
  constrainDistance,
  constrainLength,
  constraintProblem,
  current,
  followHover,
  gridSetting,
  heightsAt,
  liveDrawn,
  liveOnCanvas,
  liveStatus,
  materialView,
  measure,
  measuredBox,
  measurePoints,
  pen,
  points,
  relating,
  selection,
  setConstrainAngle,
  setConstrainDistance,
  setConstrainLength,
  setGesture,
  setGuideDrag,
  setGuides,
  setPoints,
  setSnapMark,
  snapping,
  solver,
  view,
} from "../state/index.ts";

/** The frame that the drawing leaves clear for the video, one object while it stays. */
let liveFrame: LiveHole | null = null;

/** The step of the grid that drawing and moving snap to, in mm; null without snapping. */
export function snapStep(): number | null {
  return snapping && view
    ? gridSpacing(gridSetting, view.scale / window.devicePixelRatio).minor
    : null;
}

/**
 * The frame that the drawing leaves clear for the live video: where the canvas shows
 * it and the worker drew a picture; the same object while it stays the same, so that
 * the picture that the canvas keeps of a slow drawing stays good.
 */
export function liveHoleNow(): LiveHole | null {
  const hole = liveHole(
    liveOnCanvas && !materialView,
    liveStatus,
    liveDrawn,
    plateShownCorner(),
  );
  if (JSON.stringify(hole) !== JSON.stringify(liveFrame)) {
    liveFrame = hole;
  }
  return liveFrame;
}

export const pointIn = (event: PointerEvent, shown: View) =>
  toDocument(
    shown,
    event.offsetX * window.devicePixelRatio,
    event.offsetY * window.devicePixelRatio,
  );

export const snappedIn = (event: PointerEvent, shown: View) => {
  const point = pointIn(event, shown);
  setSnapMark(null);
  if (snapping && current) {
    const near = snapPointAt(
      current,
      point,
      (6 * window.devicePixelRatio) / shown.scale,
      measuredBox,
      new Set(selection),
    );
    if (near) {
      const mark: [number, number] = [near[0], near[1]];
      setSnapMark(mark);
      return mark;
    }
  }
  const step = snapStep();
  return step ? snapToGrid(point, step) : point;
};

/** Gives up a drag that goes on: nothing of it stays, neither its guides and its tag nor the points as it dragged them. */
export function cancelGesture() {
  setGesture(null);
  setGuides([]);
  setDistances([]);
  setSnapMark(null);
  sizeTag.hidden = true;
  delete canvas.dataset.panning;
  if (points) {
    points.preview = null;
  }
}

/** Ends the drag of a guide, which stays where it was. */
export function endGuideDrag() {
  setGuideDrag(null);
  delete document.body.dataset.guideDrag;
}

// The tag beside the pointer while a drag draws, scales or moves; hidden otherwise.
export const sizeTag = document.querySelector("#size-tag") as HTMLOutputElement;

// The lengths of the distances of a move, each in the middle of its line.
export function showDistanceTags(at: View) {
  if (distances.length === 0 && distanceTags.childElementCount === 0) {
    return;
  }
  const box = canvas.getBoundingClientRect();
  const across = box.width / canvas.width;
  const down = box.height / canvas.height;
  distanceTags.replaceChildren(
    ...distances.map((spacing) => {
      const tag = document.createElement("output");
      tag.className = "distance-tag";
      tag.textContent = distanceText(spacing.distance, locale);
      const middle = (spacing.from + spacing.to) / 2;
      const [x, y] =
        spacing.axis === "x" ? [spacing.at, middle] : [middle, spacing.at];
      tag.style.left = `${box.left + (x * at.scale + at.offsetX) * across}px`;
      tag.style.top = `${box.top + (y * at.scale + at.offsetY) * down}px`;
      return tag;
    }),
  );
}

export function showSizeTag(event: PointerEvent, words: string | null) {
  sizeTag.hidden = words === null;
  sizeTag.textContent = words ?? "";
  sizeTag.style.left = `${event.clientX + 14}px`;
  sizeTag.style.top = `${event.clientY + 18}px`;
}

/** The frame of the selection in a document, such as one that a drag shows. */
export function frameIn(shown: Document): Box | null {
  return frameOf(
    stillThere(shown, selection).flatMap((id) => {
      const box = boundsOf(shown.objects[id] as DrawObject, measure);
      return box ? [box] : [];
    }),
  );
}

/** The points of the path and the handles of its last point, over the canvas. */
export function overlayOf(): PointsOverlay | null {
  if (!pen.draft) {
    return pointsOverlay();
  }
  const last = pen.draft.anchors.at(-1);
  return {
    anchors: pen.draft.anchors.map((anchor, index) => ({
      at: anchor.at,
      large: index === 0 && pen.draft !== null && pen.draft.anchors.length > 1,
      selected: anchor === last,
    })),
    handles: [last?.in, last?.out]
      .filter((handle): handle is Point => handle !== undefined)
      .map((to) => ({ from: (last as { at: Point }).at, to })),
  };
}

// The frame of the selection, which scales and turns it.
/** The box around the boxes, or null without any. */
export function frameOf(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) {
    return null;
  }
  // Not spread into Math.min, which throws from some 120,000 boxes on.
  let [x, y, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const box of boxes) {
    x = Math.min(x, box.x);
    y = Math.min(y, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  }
  return { x, y, width: right - x, height: bottom - y };
}

/** The frame of the selection as worked out last, for the document and the selection it is of. */
let frameKept: {
  document: Document;
  selection: readonly string[];
  frame: Box | null;
} | null = null;

/**
 * The frame of the selection in the document of now, or null without one; kept while
 * both stay the same, as each move of the pointer over the canvas asks for it.
 */
export function selectionFrame(): Box | null {
  if (!current) {
    return null;
  }
  const shown = current;
  if (frameKept?.document === shown && frameKept.selection === selection) {
    return frameKept.frame;
  }
  const frame = frameOf(
    stillThere(shown, selection).flatMap((id) => {
      const box = boundsOf(shown.objects[id] as DrawObject, measure);
      return box ? [box] : [];
    }),
  );
  frameKept = { document: shown, selection, frame };
  return frame;
}

/** The handle of the frame under the point, within 5 pixels at every zoom. */
export function handleOf(frame: Box, point: [number, number], shown: View) {
  const ratio = window.devicePixelRatio;
  return handleAt(
    frame,
    point,
    (5 * ratio) / shown.scale,
    (ROTATE_GAP * ratio) / shown.scale,
    (SIDE_WITH_HANDLE * ratio) / shown.scale,
  );
}

/** Follows the document: an undo or the chat may change the path, or take it away. */
export function syncPoints(shown: Document) {
  if (!points) {
    return;
  }
  const object = shown.objects[points.id];
  if (!object) {
    setPoints(null);
    return;
  }
  if (object.kind !== "path" || object.d === points.d || points.preview) {
    return;
  }
  const parts = parsePath(object.d);
  if (!parts) {
    setPoints(null);
    return;
  }
  points.d = object.d;
  points.parts = parts;
  const selected = points.selected;
  if (selected && !parts[selected.part]?.anchors[selected.index]) {
    points.selected = null;
  }
}

/** The points and the handles of the selected one, on the artboard. */
/**
 * The marks of the constraints of the path whose points are edited, where the canvas
 * shows its sides and points, in pixels of the page; none without points.
 */
export function showMarks(ratio: number) {
  // Looked up here, as the first paint comes before this part of the module runs.
  const marksLayer = document.querySelector("#marks") as HTMLElement;
  const object = points && current?.objects[points.id];
  if (!(points && object && view)) {
    // Without points: where each selected object that follows a side keeps its centre.
    const shown = view;
    // While a side is being chosen, also where the object would go on the one under the pointer.
    const picking = canvasPick && followHover ? [followHover] : [];
    const follows =
      shown && current
        ? [...followMarks(current, selection, locale), ...picking]
        : [];
    // The points chosen for the red dot, and where it measured, each with its
    // height, only while its step, chosen in the history, is the current one.
    const heights = shown
      ? heightMarks(
          current && canvasBed(current),
          measurePoints,
          locale,
          heightsAt !== null,
          bedView.photo,
        )
      : [];
    marksLayer.replaceChildren(
      ...heights.map((mark) => {
        const element = document.createElement("span");
        element.className = mark.pending
          ? "height-mark pending"
          : "height-mark";
        element.style.left = `${(mark.at[0] * (shown as View).scale + (shown as View).offsetX) / ratio}px`;
        element.style.top = `${(mark.at[1] * (shown as View).scale + (shown as View).offsetY) / ratio}px`;
        element.innerHTML = `<span class="height-label">${escapeHtml(mark.text)}</span>`;
        return element;
      }),
      ...follows.map((mark) => {
        const element = document.createElement("span");
        element.className = picking.includes(mark)
          ? "constraint-mark follow picking"
          : "constraint-mark follow";
        element.style.left = `${(mark.at[0] * (shown as View).scale + (shown as View).offsetX) / ratio}px`;
        element.style.top = `${(mark.at[1] * (shown as View).scale + (shown as View).offsetY) / ratio}px`;
        element.innerHTML = `${iconSvg(Link).replace('class="lucide"', 'class="lucide mark-icon"')}<span>${escapeHtml(mark.text)}</span>`;
        return element;
      }),
    );
    marksLayer.dataset.marks = String(follows.length);
    marksLayer.dataset.heights = String(heights.length);
    return;
  }
  const shown = view;
  const marks = constraintMarks(
    points.preview ?? points.parts,
    pathConstraints(object),
    locale,
  );
  marksLayer.replaceChildren(
    ...marks.map((mark) => {
      const element = document.createElement("span");
      element.className = mark.pin
        ? "constraint-mark pin"
        : mark.point
          ? "constraint-mark point"
          : "constraint-mark";
      const [x, y] = toWorld(object.transform, mark.at);
      element.style.left = `${(x * shown.scale + shown.offsetX) / ratio}px`;
      element.style.top = `${(y * shown.scale + shown.offsetY) / ratio}px`;
      if (mark.pin) {
        element.innerHTML = iconSvg(Pin).replace(
          'class="lucide"',
          'class="lucide mark-icon"',
        );
      } else {
        element.textContent = mark.text;
      }
      return element;
    }),
  );
  marksLayer.dataset.marks = String(marks.length);
}

export function pointsOverlay(): PointsOverlay | null {
  const object = points && current?.objects[points.id];
  if (!(points && object)) {
    return null;
  }
  const parts = points.preview ?? points.parts;
  const selected = points.selected;
  const world = (point: Point) => toWorld(object.transform, point);
  const chosen = selected && parts[selected.part]?.anchors[selected.index];
  return {
    anchors: parts.flatMap((part, partIndex) =>
      part.anchors.map((anchor, index) => ({
        at: world(anchor.at),
        selected: selected?.part === partIndex && selected.index === index,
      })),
    ),
    handles: chosen
      ? [chosen.in, chosen.out]
          .filter((handle): handle is Point => handle !== undefined)
          .map((to) => ({ from: world(chosen.at), to: world(to) }))
      : [],
    kept: keptSides(parts, pathConstraints(object)).map(([from, to]) => ({
      from: world(from),
      to: world(to),
    })),
  };
}

/** The tolerance of a click on a point, 6 pixels at every zoom, in the path's units. */
export function pointTolerance(object: DrawObject): number {
  const [a, b, c, d] = object.transform;
  const scale = Math.sqrt(Math.abs(a * d - b * c)) || 1;
  return (6 * window.devicePixelRatio) / ((view as View).scale * scale);
}

/** The fields of the selected point of the path whose points are edited, or nothing. */
export function selectedPointHtml(shown: Document): string {
  const object = points && shown.objects[points.id];
  const selected = points?.selected;
  const parts = points ? (points.preview ?? points.parts) : [];
  const anchor = selected && parts[selected.part]?.anchors[selected.index];
  if (!(object && anchor)) {
    return "";
  }
  // The side from the point to the next, with the constraints that keep it.
  const from = pointIndex(parts, selected.part, selected.index);
  const to = nextPoint(parts, from);
  const kept =
    object.kind === "path"
      ? (object.constraints ?? []).filter((each) => each.from === from)
      : [];
  const next = to === null ? null : pointsOf(parts)[to];
  const length = kept.find((each) => each.kind === "length")?.length;
  const angle = kept.find((each) => each.kind === "angle")?.angle;
  if (angle !== undefined) {
    setConstrainAngle(formatNumber(locale, Math.abs(angle)));
  }
  const distance = kept.find((each) => each.kind === "distance")?.length;
  if (distance !== undefined) {
    setConstrainDistance(formatNumber(locale, formatMm(distance)));
  }
  setConstrainLength(
    formatNumber(
      locale,
      formatMm(
        length ??
          (next
            ? Math.hypot(next[0] - anchor.at[0], next[1] - anchor.at[1])
            : 0),
      ),
    ),
  );
  return pointHtml(toWorld(object.transform, anchor.at), object.name, locale, {
    kinds: kept.map((each) => (each.on ? "pin-on" : each.kind)),
    length: constrainLength,
    angle: constrainAngle,
    distance: constrainDistance,
    relating:
      relating?.from === from
        ? relating.kind === "symmetric" && relating.other !== undefined
          ? "symmetric-axis"
          : relating.kind
        : null,
    curve: Boolean(
      (anchor.in || anchor.out) &&
        to !== null &&
        previousPoint(parts, from) !== null,
    ),
    problem: constraintProblem,
    freedom: solver
      ? pathFreedom(parts, pathConstraints(object), solver)
      : null,
    placed: pathConstraints(object).some(pins),
    hasSide: to !== null,
  });
}

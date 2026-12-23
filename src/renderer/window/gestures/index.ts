/**
 * The pointer on the canvas: select, move, scale, turn, draw, and drag a guide.
 */

import { plateUnder } from "../../../shared/document/align.ts";
import { boxKnown } from "../../../shared/document/check.ts";
import {
  constrainedParts,
  pathConstraints,
  pointIndex,
  smoothed,
} from "../../../shared/document/constraints.ts";
import {
  type RulerGuide,
  topOpenLayer,
} from "../../../shared/document/model.ts";
import { testCellOf } from "../../../shared/document/test-grid.ts";
import { formatNumber } from "../../../shared/i18n.ts";
import { formatPosition, snapToGrid } from "../../canvas/grid.ts";
import { pan, toDocument, zoom } from "../../canvas/view.ts";
import { wheelZoom, wheelZooms } from "../../canvas/zooming.ts";
import { KeptLast } from "../../kept-last.ts";
import { locale, text } from "../../language.ts";
import { lockedAt } from "../../locked.ts";
import { offsetText, sizeText, typedMove, typedText } from "../../size-tag.ts";
import { freeName, selectOnCanvas } from "../../tools/groups.ts";
import {
  evenSnap,
  guideEdit,
  rulerGuideAt,
  smartSnap,
  spacings,
} from "../../tools/guides.ts";
import { marqueeRect, marqueeSelection } from "../../tools/marquee.ts";
import {
  dragPoint,
  pointsEdit,
  toLocal,
  toPathData,
} from "../../tools/points.ts";
import { draggedTo } from "../../tools/preview.ts";
import {
  boundsOf,
  moveEdit,
  type NudgeRun,
  objectAt,
  stillThere,
} from "../../tools/select.ts";
import { dragBox, shapeEdit, shapeOfTool } from "../../tools/shapes.ts";
import {
  cursorOf,
  dragAngle,
  type Handle,
  rotateEdit,
  scaleEdit,
} from "../../tools/transform.ts";
import { noteLocked, noteLockedLayers } from "../edits/index.ts";
import { canvas, DRAWS, inspector } from "../elements/index.ts";
import {
  endGuideDrag,
  frameIn,
  handleOf,
  pointIn,
  selectionFrame,
  showSizeTag,
  sizeTag,
  snappedIn,
  snapStep,
} from "../marks/index.ts";
import { chooseTool, revealInspector, showPanel } from "../panels/index.ts";
import { passDown } from "../pass-actions/index.ts";
import { transformPath } from "../paths/index.ts";
import { penDown, penMove } from "../pen/index.ts";
import { cropTo } from "../picture-steps/index.ts";
import { guided, setDistances, shownBoxes } from "../plates/index.ts";
import { pointsDown } from "../points/index.ts";
import {
  cursorX,
  cursorY,
  drawRulers,
  rulerX,
  rulerY,
  setPointer,
} from "../rulers/index.ts";
import {
  cropping,
  current,
  dark,
  type Gesture,
  gesture,
  gliding,
  guideDrag,
  guides,
  measure,
  measuring,
  passUi,
  pen,
  points,
  selection,
  setGesture,
  setGliding,
  setGuideDrag,
  setGuides,
  setMeasuring,
  setPendingText,
  setPickedCell,
  setSelection,
  setSnapMark,
  setSpaceHeld,
  setView,
  showMeasured,
  snapping,
  solver,
  spaceHeld,
  view,
} from "../state/index.ts";
import { placeText } from "../text/index.ts";
import { commit, draw, moveView, repaint, viewFrame } from "../view/index.ts";

// A drag on the canvas: a shape tool spans a shape, whose preview follows the pointer
// until letting go commits it as a step; the hand pans the view.
/** The nudges in a row, which undo takes back as one step. */
export let nudging: NudgeRun | null = null;
export function setNudging(value: NudgeRun | null): void {
  nudging = value;
}

function guidePlace(event: PointerEvent, axis: "x" | "y"): number | null {
  const ruler = (axis === "y" ? rulerX : rulerY).getBoundingClientRect();
  const box = canvas.getBoundingClientRect();
  if (
    !view ||
    (axis === "y" ? event.clientY < ruler.bottom : event.clientX < ruler.right)
  ) {
    return null;
  }
  const ratio = window.devicePixelRatio;
  const [x, y] = toDocument(
    view,
    (event.clientX - box.left) * ratio,
    (event.clientY - box.top) * ratio,
  );
  const step = snapStep() || 0.1;
  return Math.round((axis === "x" ? x : y) / step) * step + 0;
}

function startGuide(
  axis: "x" | "y",
  index: number | null,
  event: PointerEvent,
  holder: HTMLElement,
) {
  setGuideDrag({ axis, index, at: guidePlace(event, axis) });
  holder.setPointerCapture(event.pointerId);
  document.body.dataset.guideDrag = axis;
  repaint();
}

/** Space let go: a drag does what the tool does again. */
function letGoOfSpace() {
  setSpaceHeld(false);
  delete canvas.dataset.space;
}

/** Gives the words of a text to the inspector, selected to type over. */
export function editWords(id: string) {
  setSelection([id]);
  setPendingText(id);
  chooseTool("select");
  showPanel("inspector");
  repaint();
}

/**
 * The move of a drag at the distance typed, along the direction dragged, as CAD does:
 * the tag shows the distance, Enter or letting go puts it there.
 */
export function moveTyped(move: Extract<Gesture, { kind: "move" }>) {
  if (!current) {
    return;
  }
  const exact = typedMove(...move.dragged, move.typed);
  const [dx, dy] = exact ?? move.dragged;
  setGuides([]);
  setDistances([]);
  move.edit = moveEdit(current, selection, dx, dy, exact !== null);
  showSizeTag(
    { clientX: move.at[0], clientY: move.at[1] } as PointerEvent,
    move.typed === ""
      ? offsetText(dx, dy, locale)
      : typedText(move.typed, locale),
  );
  draw(move.edit ? draggedTo(current, move.edit.operations) : current);
}

const finish = async (event: PointerEvent) => {
  const done = gesture;
  setGesture(null);
  setGuides([]);
  setDistances([]);
  sizeTag.hidden = true;
  setSnapMark(null);
  delete canvas.dataset.panning;
  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
  if (done?.kind === "crop") {
    void cropTo(done.from, done.to);
    return;
  }
  if (done?.kind === "marquee") {
    repaint();
    // A click that finds nothing to select says so where something lies there, locked.
    const [x, y] = done.from;
    if (current && view && done.to[0] === x && done.to[1] === y) {
      const locked = lockedAt(
        current,
        done.from,
        (4 * window.devicePixelRatio) / view.scale,
        measure,
      );
      if (locked) {
        noteLocked(locked);
      }
    }
    return;
  }
  if (done?.kind === "pan" || done?.kind === "measure" || !done) {
    return;
  }
  // The points that were dragged are the points of the path now.
  if (done.kind === "points" && points) {
    if (points.preview && done.edit) {
      points.parts = points.preview;
      points.d = toPathData(points.parts);
    }
    points.preview = null;
  }
  if (done.edit && event.type === "pointerup") {
    if (done.kind === "shape") {
      // The new shape becomes the selection, as in every editor of vectors.
      const added = done.edit.operations[0];
      setSelection(added?.type === "add-object" ? [added.object.id] : []);
    }
    await commit(done.edit);
  } else {
    repaint();
    // Dragged or scaled, what is locked stays where it is, and says why.
    const [first] = current ? stillThere(current, selection) : [];
    const held = first ? current?.objects[first] : undefined;
    if (
      held?.locked &&
      event.type === "pointerup" &&
      (done.kind === "scale" ||
        done.kind === "rotate" ||
        (done.kind === "move" && done.dragged.some((by) => by !== 0)))
    ) {
      noteLocked({ object: held, layer: null });
    }
  }
};

// The turns of the wheel of one frame draw once, at the next frame: a fast wheel or a
// pinch sends several, and a large drawing takes its time to draw.
let wheelFrame = 0;

export function wireGestures(): void {
  for (const [ruler, axis] of [
    [rulerX, "y"],
    [rulerY, "x"],
  ] as const) {
    ruler.addEventListener("pointerdown", (event) => {
      if (current && view && event.button === 0) {
        startGuide(axis, null, event, ruler);
      }
    });
  }
  addEventListener("pointercancel", () => {
    if (guideDrag) {
      endGuideDrag();
      repaint();
    }
  });
  addEventListener("pointermove", (event) => {
    if (guideDrag) {
      setGuideDrag({ ...guideDrag, at: guidePlace(event, guideDrag.axis) });
      repaint();
    }
  });
  addEventListener("pointerup", (event) => {
    if (!(guideDrag && current)) {
      return;
    }
    const drag = { ...guideDrag, at: guidePlace(event, guideDrag.axis) };
    endGuideDrag();
    const edit = guideEdit(current, drag);
    if (edit) {
      void commit(edit);
    } else {
      repaint();
    }
  });
  addEventListener("keyup", (event) => {
    if (event.code === "Space" && spaceHeld) {
      event.preventDefault();
      letGoOfSpace();
    }
  });
  addEventListener("blur", letGoOfSpace);
  // A press on the canvas takes what a field of the inspector holds first, as Tab would,
  // before the press changes the selection that the field belongs to: a width typed for
  // one object never goes to the next one clicked.
  document.addEventListener(
    "pointerdown",
    (event) => {
      const field = document.activeElement;
      if (
        event.target === canvas &&
        field instanceof HTMLInputElement &&
        inspector.contains(field)
      ) {
        field.blur();
      }
    },
    true,
  );
  // The middle button pans with every tool, as in the programs of drawing and of CAD,
  // and so does the left one while Space is held; the cursor grabs while it does.
  canvas.addEventListener("mousedown", (event) => {
    if (event.button === 1) {
      // Without it, Windows shows its autoscroll instead.
      event.preventDefault();
    }
  });
  canvas.addEventListener("pointerdown", (event) => {
    if (view && (event.button === 1 || (event.button === 0 && spaceHeld))) {
      setGesture({ kind: "pan", x: event.clientX, y: event.clientY });
      canvas.dataset.panning = "true";
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (!(view && current) || event.button !== 0) {
      return;
    }
    // While a picture is cropped, a drag frames the part that it keeps.
    if (cropping) {
      const at = pointIn(event, view);
      setGesture({ kind: "crop", from: at, to: at });
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    // A tool of the mask of a print pass picks a colour or paints on its picture.
    if (passUi.tool && passDown(event, view)) {
      return;
    }
    const tool = canvas.dataset.activeTool;
    if (tool && DRAWS.has(tool) && !topOpenLayer(current)) {
      noteLockedLayers();
      return;
    }
    if (tool === "pen") {
      penDown(event);
      return;
    }
    if (tool === "text") {
      // On a text the tool edits its words, as in xTool Studio; elsewhere it writes one.
      // Its field takes the focus once the press has given it to the canvas.
      const hit = objectAt(
        current,
        pointIn(event, view),
        (4 * window.devicePixelRatio) / view.scale,
        measure,
        boxKnown,
      );
      if (hit && current.objects[hit]?.kind === "text") {
        setTimeout(() => editWords(hit));
        return;
      }
      void placeText(snappedIn(event, view));
      return;
    }
    if (shapeOfTool(tool)) {
      // A new shape starts and ends where it lines up with the others, as a move does.
      const others = shownBoxes(current);
      setGesture({
        kind: "shape",
        from: guided(snappedIn(event, view), others),
        edit: null,
        others,
        name: new KeptLast(),
      });
    } else if (tool === "select") {
      // While its points are edited, a point or a handle moves, and the path stays.
      const point = pointIn(event, view);
      // A guide of the rulers under the pointer moves, or goes back into its ruler.
      const onGuide = rulerGuideAt(
        current.guides ?? [],
        point,
        (4 * window.devicePixelRatio) / view.scale,
      );
      if (!points && onGuide !== null) {
        const guide = current.guides?.[onGuide] as RulerGuide;
        startGuide(guide.axis, onGuide, event, canvas);
        return;
      }
      if (points && pointsDown(event, point)) {
        return;
      }
      // A handle of the frame of the selection scales or turns it.
      const frame = selectionFrame();
      const handle = frame && handleOf(frame, point, view);
      if (frame && handle === "rotate") {
        setGesture({ kind: "rotate", box: frame, from: point, edit: null });
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (frame && handle) {
        setGesture({
          kind: "scale",
          handle: handle as Exclude<Handle, "rotate">,
          box: frame,
          edit: null,
        });
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      // A hit within 4 pixels of an outline counts, at every zoom.
      const hit = objectAt(
        current,
        point,
        (4 * window.devicePixelRatio) / view.scale,
        measure,
        boxKnown,
      );
      setSelection(selectOnCanvas(current, selection, hit, event.shiftKey));
      setPickedCell(testCellOf(current, hit) ? hit : null);
      if (selection.length > 0) {
        revealInspector();
      }
      repaint();
      // On the empty canvas, a drag draws the selection rectangle.
      if (!hit) {
        setGesture({
          kind: "marquee",
          from: point,
          to: point,
          selected: [...selection],
          extend: event.shiftKey,
        });
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (!selection.includes(hit)) {
        return;
      }
      // The boxes that the selection lines up with: the other objects that show.
      const others = shownBoxes(
        current,
        new Set(stillThere(current, selection)),
      );
      setGesture({
        kind: "move",
        from: point,
        edit: null,
        start: selectionFrame(),
        others,
        typed: "",
        dragged: [0, 0],
        at: [event.clientX, event.clientY],
      });
    } else if (tool === "hand") {
      setGesture({ kind: "pan", x: event.clientX, y: event.clientY });
    } else if (tool === "measure") {
      // A measure from where the pointer goes down, on the grid while snapping is on.
      const from = snappedIn(event, view);
      setMeasuring({ from, to: from });
      setGesture({ kind: "measure" });
      showMeasured();
    } else {
      return;
    }
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (view) {
      // The status bar and the rulers show where the pointer is, in mm.
      const at = pointIn(event, view);
      setPointer(at);
      cursorX.textContent = formatNumber(locale, formatPosition(at[0]));
      cursorY.textContent = formatNumber(locale, formatPosition(at[1]));
      if (!gesture) {
        drawRulers(view);
      }
    }
    if (canvas.dataset.activeTool === "pen" && !gesture) {
      penMove(event);
      return;
    }
    // Over a handle of the frame, the cursor says what a drag does; with Space held, it grabs.
    if (
      !(gesture || spaceHeld) &&
      view &&
      canvas.dataset.activeTool === "select"
    ) {
      const frame = selectionFrame();
      const handle = frame && handleOf(frame, pointIn(event, view), view);
      canvas.style.cursor = handle ? cursorOf(handle) : "";
    }
    if (gesture?.kind === "points" && view && current && points) {
      const object = current.objects[points.id];
      const local = object && toLocal(object.transform, snappedIn(event, view));
      if (local) {
        points.preview = dragPoint(
          points.parts,
          gesture.ref,
          local,
          event.altKey,
        );
        // A path with constraints keeps them as a point moves, the dragged one staying.
        const constraints = pathConstraints(object);
        if (solver && constraints.length > 0 && gesture.ref.what === "at") {
          points.preview =
            constrainedParts(
              points.preview,
              constraints,
              [pointIndex(points.preview, gesture.ref.part, gesture.ref.index)],
              solver,
            ) ?? points.preview;
        } else if (gesture.ref.what !== "at") {
          // A handle of a point that keeps its curves tangent turns the other along.
          points.preview = smoothed(points.preview, constraints, {
            point: pointIndex(
              points.preview,
              gesture.ref.part,
              gesture.ref.index,
            ),
            handle: gesture.ref.what,
          });
        }
        gesture.edit = pointsEdit(
          current,
          points.id,
          points.preview,
          gesture.ref.what === "at" ? "Move a point" : "Move a handle",
        );
        draw(
          gesture.edit ? draggedTo(current, gesture.edit.operations) : current,
        );
      }
      return;
    }
    if (gesture?.kind === "scale" && view && current) {
      gesture.edit = scaleEdit(
        current,
        selection,
        gesture.box,
        gesture.handle,
        snappedIn(event, view),
        { uniform: event.shiftKey, centred: event.altKey },
        transformPath,
      );
      const scaled = gesture.edit
        ? draggedTo(current, gesture.edit.operations)
        : current;
      const frame = frameIn(scaled);
      showSizeTag(event, frame && sizeText(frame, locale));
      draw(scaled);
      return;
    }
    if (gesture?.kind === "rotate" && view && current) {
      const angle = dragAngle(
        gesture.box,
        gesture.from,
        pointIn(event, view),
        event.shiftKey,
      );
      gesture.edit = rotateEdit(
        current,
        selection,
        gesture.box,
        angle,
        transformPath,
      );
      canvas.style.cursor = "grabbing";
      draw(
        gesture.edit ? draggedTo(current, gesture.edit.operations) : current,
      );
      return;
    }
    if (!(gesture && view && current)) {
      return;
    }
    if (gesture.kind === "pan") {
      const ratio = window.devicePixelRatio;
      const moved = pan(
        view,
        (event.clientX - gesture.x) * ratio,
        (event.clientY - gesture.y) * ratio,
      );
      setGesture({ kind: "pan", x: event.clientX, y: event.clientY });
      moveView(moved);
      return;
    }
    if (gesture.kind === "crop") {
      gesture.to = pointIn(event, view);
      draw(current);
      return;
    }
    if (gesture.kind === "marquee") {
      gesture.to = pointIn(event, view);
      // A click that hardly moves stays a click, which only cleared the selection.
      const [dx, dy] = [
        (gesture.to[0] - gesture.from[0]) * view.scale,
        (gesture.to[1] - gesture.from[1]) * view.scale,
      ];
      if (Math.hypot(dx, dy) >= 3 * window.devicePixelRatio) {
        revealInspector();
        setSelection(
          marqueeSelection(
            current,
            marqueeRect(gesture.from, gesture.to),
            (object) => boundsOf(object, measure),
            gesture.selected,
            gesture.extend,
          ),
        );
      }
      draw(current);
      return;
    }
    if (gesture.kind === "measure") {
      if (measuring) {
        setMeasuring({ ...measuring, to: snappedIn(event, view) });
        showMeasured();
        draw(current);
      }
      return;
    }
    if (gesture.kind === "move") {
      // The selection moves by whole steps of the grid while snapping is on.
      const [x, y] = pointIn(event, view);
      const step = snapStep();
      let [dx, dy] = step
        ? snapToGrid([x - gesture.from[0], y - gesture.from[1]], step)
        : [x - gesture.from[0], y - gesture.from[1]];
      // Smart guides: the edges and the middle line up with those of the others,
      // within six pixels, before the grid.
      setGuides([]);
      const start = gesture.start;
      const plate =
        start &&
        plateUnder(current, { ...start, x: start.x + dx, y: start.y + dy });
      if (snapping && start && plate) {
        const lined = smartSnap(
          { ...start, x: start.x + dx, y: start.y + dy },
          gesture.others,
          plate,
          (6 * window.devicePixelRatio) / view.scale,
        );
        dx += lined.dx;
        dy += lined.dy;
        setGuides(lined.guides);
        // Where no edge lines up, as far from the one beside it as from the other.
        const even = evenSnap(
          { ...start, x: start.x + dx, y: start.y + dy },
          gesture.others,
          plate,
          (6 * window.devicePixelRatio) / view.scale,
        );
        dx += lined.dx === 0 ? even.dx : 0;
        dy += lined.dy === 0 ? even.dy : 0;
      }
      gesture.dragged = [dx, dy];
      gesture.at = [event.clientX, event.clientY];
      // A distance typed holds; the pointer gives only the direction.
      if (gesture.typed !== "") {
        moveTyped(gesture);
        return;
      }
      // How far it lies from those beside it, as lines with their lengths.
      setDistances(
        snapping && start && plate
          ? spacings(
              { ...start, x: start.x + dx, y: start.y + dy },
              gesture.others,
              plate,
            )
          : [],
      );
      gesture.edit = moveEdit(current, selection, dx, dy, guides.length > 0);
      showSizeTag(event, gesture.edit && offsetText(dx, dy, locale));
      draw(
        gesture.edit ? draggedTo(current, gesture.edit.operations) : current,
      );
      return;
    }
    if (gesture.kind !== "shape") {
      return;
    }
    const shown = current;
    const kind = shapeOfTool(canvas.dataset.activeTool);
    const box =
      kind &&
      dragBox({
        from: gesture.from,
        to: guided(snappedIn(event, view), gesture.others),
        square: event.shiftKey,
        centred: event.altKey,
      });
    gesture.edit =
      kind && box
        ? shapeEdit(
            shown,
            kind,
            box,
            gesture.name.of([shown, kind], () =>
              freeName(shown, text(`kind.${kind}`)),
            ),
          )
        : null;
    showSizeTag(event, box ? sizeText(box, locale) : null);
    draw(gesture.edit ? draggedTo(current, gesture.edit.operations) : current);
  });
  canvas.addEventListener("pointerup", (event) => {
    if (pen.dragging) {
      pen.dragging = false;
      canvas.releasePointerCapture(event.pointerId);
    }
  });
  canvas.addEventListener("pointerup", finish);
  canvas.addEventListener("pointercancel", finish);
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (!(view && current)) {
        return;
      }
      const ratio = window.devicePixelRatio;
      // Pinch and Ctrl or ⌘ with the wheel zoom about the pointer, a notch by 10 %; the
      // wheel alone pans. Either ends a glide.
      setGliding(gliding + 1);
      setView(
        wheelZooms(event)
          ? zoom(
              view,
              wheelZoom(event),
              event.offsetX * ratio,
              event.offsetY * ratio,
            )
          : pan(view, -event.deltaX * ratio, -event.deltaY * ratio),
      );
      if (wheelFrame === 0) {
        wheelFrame = requestAnimationFrame(() => {
          wheelFrame = 0;
          viewFrame();
        });
      }
    },
    { passive: false },
  );
  dark.addEventListener("change", () => repaint());
  canvas.addEventListener("pointerleave", () => {
    setPointer(null);
    cursorX.textContent = "–";
    cursorY.textContent = "–";
    if (view) {
      drawRulers(view);
    }
  });
}

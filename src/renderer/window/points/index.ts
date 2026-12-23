/**
 * The points of a path, chosen and dragged on the canvas.
 */

import { boxKnown } from "../../../shared/document/check.ts";
import {
  type ConstraintKind,
  constraintsAfterRemove,
  nearestObjectPoint,
  pathConstraints,
  pinsAfterRemove,
  pointIndex,
  withPins,
} from "../../../shared/document/constraints.ts";
import { parseMm } from "../../inspector.ts";
import { canvasTakes, enterIsCanvas } from "../../keys.ts";
import { text } from "../../language.ts";
import {
  convertEdit,
  parsePath,
  pointAt,
  pointsEdit,
  removePoint,
  shapePath,
  toLocal,
} from "../../tools/points.ts";
import { objectAt, stillThere } from "../../tools/select.ts";
import { constrain } from "../edits/index.ts";
import { canvas } from "../elements/index.ts";
import { keyFocusAt } from "../focus/index.ts";
import { cancelGesture, pointTolerance } from "../marks/index.ts";
import { chooseTool } from "../panels/index.ts";
import {
  constrainAngle,
  constrainDistance,
  current,
  gesture,
  measure,
  points,
  relating,
  selection,
  setConstraintProblem,
  setGesture,
  setPoints,
  setRelating,
  setSelection,
  setSolver,
  view,
} from "../state/index.ts";
import { commit, repaint } from "../view/index.ts";

let solverAsked = false;

function loadSolver() {
  if (solverAsked) {
    return;
  }
  solverAsked = true;
  // The solver comes in a module of its own, which the page loads only now.
  void import("../../../shared/document/solver.ts")
    .then(({ makeSolver }) => makeSolver("./planegcs.wasm"))
    .then((loaded) => {
      setSolver(loaded);
    })
    .catch((error: Error) => console.warn("The solver didn't load:", error));
}

// The points of a path: a double click on a shape, or Edit Points of its context
// menu, shows them; a drag moves a point or a handle, mirrored unless Alt; a double
// click makes a corner a curve or a curve a corner, or adds a point on a segment;
// Delete takes the selected point away; Escape or a click beside the path ends it.
/** Shows the points of a shape, a rectangle or an ellipse made a path first. */
export async function startPoints(id: string) {
  const object = current?.objects[id];
  if (!(current && object)) {
    return;
  }
  const d = object.kind === "path" ? object.d : shapePath(object);
  const parts = d === null ? null : parsePath(d);
  if (!(d && parts)) {
    return;
  }
  setRelating(null);
  setConstraintProblem(null);
  chooseTool("select");
  setSelection([id]);
  setPoints({ id, d, parts, preview: null, selected: null });
  loadSolver();
  if (object.kind !== "path") {
    await commit(convertEdit(current, id));
  }
  repaint();
}

/** A press while points are shown: on a point or a handle, it drags it; true where it took the press. */
export function pointsDown(
  event: PointerEvent,
  point: [number, number],
): boolean {
  const object = points && current?.objects[points.id];
  if (!(points && object && current && view)) {
    return false;
  }
  const local = toLocal(object.transform, point);
  const hit =
    local &&
    pointAt(points.parts, local, pointTolerance(object), points.selected);
  if (relating && relating.kind !== "pin-on" && hit?.what === "at") {
    // The point that starts the other side of a relation, or the other point of a pair.
    const picked = pointIndex(points.parts, hit.part, hit.index);
    const { from, other } = relating;
    const kind = relating.kind as ConstraintKind;
    if (kind === "symmetric" && other === undefined) {
      // The other point first, then the point that starts the side to mirror about.
      setRelating({ kind, from, other: picked });
      repaint();
      return true;
    }
    setRelating(null);
    setConstraintProblem(
      constrain({
        kind,
        from,
        ...(kind === "symmetric"
          ? { other: other as number, axis: picked }
          : { other: picked }),
        ...(kind === "angle" ? { angle: parseMm(constrainAngle) ?? 90 } : {}),
        ...(kind === "distance"
          ? { length: parseMm(constrainDistance) ?? 0 }
          : {}),
      }),
    );
    repaint();
    return true;
  }
  if (relating?.kind === "pin-on") {
    // The point of another object nearest to the click, which the point stays on.
    const { from } = relating;
    setRelating(null);
    const near = nearestObjectPoint(
      current,
      point,
      (8 * window.devicePixelRatio) / view.scale,
      points.id,
    );
    setConstraintProblem(
      near
        ? constrain({ kind: "pin", from, on: near })
        : text("constraints.noObjectPoint"),
    );
    repaint();
    return true;
  }
  if (hit) {
    setConstraintProblem(null);
    points.selected = hit.what === "at" ? hit : points.selected;
    setGesture({ kind: "points", ref: hit, edit: null });
    canvas.setPointerCapture(event.pointerId);
    repaint();
    return true;
  }
  const on = objectAt(
    current,
    point,
    (4 * window.devicePixelRatio) / view.scale,
    measure,
    boxKnown,
  );
  if (on === points.id) {
    points.selected = null;
    repaint();
    return true;
  }
  setPoints(null);
  return false;
}

export function wirePoints(): void {
  // The keys of the points come before those of the selection; Enter starts them for
  // the one selected shape.
  addEventListener(
    "keydown",
    (event) => {
      const field = (event.target as HTMLElement).closest(
        "input, textarea, select",
      );
      if (field) {
        return;
      }
      const focus = keyFocusAt(event.target);
      if (!points) {
        const only = current ? stillThere(current, selection) : [];
        const kind =
          only.length === 1
            ? current?.objects[only[0] as string]?.kind
            : undefined;
        // Not during a drag, whose Enter puts the selection at the distance typed, and
        // not of a button that has the focus, such as that of a question: Enter presses it.
        if (
          event.key === "Enter" &&
          enterIsCanvas(focus) &&
          !gesture &&
          canvas.dataset.activeTool === "select" &&
          (kind === "rect" || kind === "ellipse" || kind === "path")
        ) {
          event.preventDefault();
          void startPoints(only[0] as string);
        }
        return;
      }
      if (!canvasTakes(event, focus)) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        // The drag of a point is given up first, and the point goes back.
        if (gesture) {
          cancelGesture();
          repaint();
          return;
        }
        // A relation that waits for its other side ends first, then the points.
        if (relating) {
          setRelating(null);
          repaint();
          return;
        }
        setPoints(null);
        repaint();
        return;
      }
      const selected = points.selected;
      if (
        (event.key === "Delete" || event.key === "Backspace") &&
        selected &&
        current
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const next = removePoint(points.parts, selected);
        points.selected = null;
        if (next) {
          const at = pointIndex(points.parts, selected.part, selected.index);
          void commit(
            withPins(
              pointsEdit(
                current,
                points.id,
                next,
                "Delete a point",
                constraintsAfterRemove(
                  points.parts,
                  pathConstraints(current.objects[points.id]),
                  at,
                ),
              ),
              pinsAfterRemove(current, points.id, at),
            ),
          );
        } else {
          repaint();
        }
      }
    },
    true,
  );
}

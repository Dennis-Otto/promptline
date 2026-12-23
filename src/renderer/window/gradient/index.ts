/**
 * The stops of a gradient, dragged and typed in the inspector.
 */

import {
  type Gradient,
  sortedStops,
} from "../../../shared/document/gradient.ts";
import { applyAll } from "../../../shared/document/operations.ts";
import {
  barColors,
  gradientEdit,
  movedStop,
  reversed,
  startGradient,
  stopStep,
  withoutStop,
  withStopAt,
} from "../../gradient-editor.ts";
import { nudgeRun, stillThere } from "../../tools/select.ts";
import { inspector } from "../elements/index.ts";
import { shownGradient } from "../inspector/index.ts";
import {
  current,
  draggedStop,
  selectedStop,
  selection,
  setDraggedStop,
  setSelectedStop,
  setSliding,
  sliding,
} from "../state/index.ts";
import { commit, draw, repaint } from "../view/index.ts";

export async function changeGradient(what: string) {
  if (!current) {
    return;
  }
  const ids = stillThere(current, selection);
  const object = current.objects[ids[0] as string];
  const gradient = shownGradient();
  let next: Gradient | null | undefined;
  if (what === "none") {
    next = null;
    setSelectedStop(null);
  } else if (what === "linear" || what === "radial") {
    next = gradient
      ? { ...gradient, kind: what }
      : startGradient(what, object?.style.fill ?? null);
  } else if (what === "reverse" && gradient) {
    next = reversed(gradient);
    if (selectedStop !== null) {
      setSelectedStop(gradient.stops.length - 1 - selectedStop);
    }
  } else if (what === "remove" && gradient && selectedStop !== null) {
    next = withoutStop(gradient, selectedStop) ?? undefined;
    setSelectedStop(null);
  }
  if (next !== undefined) {
    await commit(gradientEdit(current, ids, next));
  }
}

/** Where on the bar the pointer is, from 0 to 1. */
function barOffset(bar: HTMLElement, event: PointerEvent): number {
  const box = bar.getBoundingClientRect();
  return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
}

export function wireGradient(): void {
  inspector.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement;
    const bar = target.closest<HTMLElement>(".gradient-bar");
    const gradient = shownGradient();
    if (!(bar && gradient && current)) {
      return;
    }
    event.preventDefault();
    const stop = target.closest<HTMLElement>(".stop");
    if (stop) {
      // The bar stays while the marker moves; the inspector shows it again after.
      const index = Number(stop.dataset.stop);
      setSelectedStop(index);
      setDraggedStop({ index, bar, moved: false });
      bar.setPointerCapture(event.pointerId);
      for (const each of bar.querySelectorAll(".stop")) {
        each.setAttribute("aria-pressed", String(each === stop));
      }
      return;
    }
    // A click on the bar adds a colour there, in the colour that the bar has there.
    const added = withStopAt(gradient, barOffset(bar, event));
    if (added.index >= 0) {
      setSelectedStop(added.index);
      void commit(gradientEdit(current, selection, added.gradient));
    }
  });
  inspector.addEventListener("pointermove", (event) => {
    const gradient = shownGradient();
    if (!(draggedStop && gradient && current)) {
      return;
    }
    draggedStop.moved = true;
    const moved = movedStop(
      gradient,
      draggedStop.index,
      barOffset(draggedStop.bar, event),
    );
    const marker = draggedStop.bar.querySelector<HTMLElement>(
      `.stop[data-stop="${draggedStop.index}"]`,
    );
    if (marker) {
      marker.style.left = `${barOffset(draggedStop.bar, event) * 100}%`;
    }
    // The colours of the bar follow the marker, as the shape on the canvas does.
    draggedStop.bar.style.background = `linear-gradient(90deg, ${barColors(moved.gradient)})`;
    const edit = gradientEdit(current, selection, moved.gradient);
    draw(edit ? applyAll(current, edit.operations).document : current);
  });
  inspector.addEventListener("pointerup", (event) => {
    const dragged = draggedStop;
    setDraggedStop(null);
    const gradient = shownGradient();
    if (!(dragged && gradient && current)) {
      return;
    }
    // A click selects the marker: the inspector shows its colour and its buttons.
    if (!dragged.moved) {
      repaint();
      return;
    }
    const moved = movedStop(
      gradient,
      dragged.index,
      barOffset(dragged.bar, event),
    );
    setSelectedStop(moved.index);
    void commit(gradientEdit(current, selection, moved.gradient));
  });
  // By the keyboard, Enter or Space on a marker selects it, as a click does, and the
  // arrows move it along the bar, those in a row one step that undo takes back at once.
  inspector.addEventListener("click", (event) => {
    const stop = (event.target as Element).closest<HTMLElement>(".stop");
    // The pointer selected it as it was let go.
    if (stop && event.detail === 0) {
      setSelectedStop(Number(stop.dataset.stop));
      repaint();
    }
  });
  inspector.addEventListener("keydown", (event) => {
    const stop = (event.target as Element).closest<HTMLElement>(".stop");
    const by = stop ? stopStep(event.key, event.shiftKey) : null;
    const gradient = shownGradient();
    if (!(stop && by !== null && gradient && current)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const index = Number(stop.dataset.stop);
    const moved = movedStop(
      gradient,
      index,
      (sortedStops(gradient)[index]?.offset ?? 0) + by,
    );
    setSelectedStop(moved.index);
    const run = nudgeRun(sliding, [...selection, "stop"], performance.now());
    setSliding(run);
    const edit = gradientEdit(current, selection, moved.gradient);
    void commit(edit && { ...edit, joins: run.key }).then(() => {
      // Past another marker, it has that one's place in the row, and the focus with it.
      if (moved.index !== index) {
        inspector
          .querySelector<HTMLElement>(`.stop[data-stop="${moved.index}"]`)
          ?.focus({ preventScroll: true });
      }
    });
  });
}

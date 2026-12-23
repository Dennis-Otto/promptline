/**
 * The zoom of the canvas with its list, and the view that an agent asks for.
 */

import type { GridChoice } from "../../../shared/settings.ts";
import { visibleRegion } from "../../../shared/window-view.ts";
import { zoomPercent } from "../../canvas/grid.ts";
import { fitBox, type View } from "../../canvas/view.ts";
import {
  choiceAt,
  movedChoice,
  percentOf,
  steppedZoom,
  typedZoom,
  type ZoomChoice,
  zoomChoices,
  zoomChoicesHtml,
  zoomKey,
  zoomRange,
  zoomShown,
  zoomTyped,
} from "../../canvas/zooming.ts";
import { locale, text } from "../../language.ts";
import { stillThere } from "../../tools/select.ts";
import { documents } from "../documents/index.ts";
import { canvas } from "../elements/index.ts";
import { chooseTool } from "../panels/index.ts";
import { setZoomTypedIn, zoomField, zoomTypedIn } from "../rulers/index.ts";
import {
  current,
  gridShown,
  liveOnCanvas,
  materialView,
  outlineView,
  selection,
  setSelection,
  snapping,
  view,
} from "../state/index.ts";
import {
  fitArtboard,
  glide,
  insets,
  repaint,
  zoomedTo,
  zoomedView,
  zoomToSelection,
} from "../view/index.ts";
import {
  gridButton,
  lookButton,
  outlineButton,
  snapButton,
  spacingSelect,
} from "../view-buttons/index.ts";

// The zoom of the status bar: a percent typed, digits and one decimal mark alone, goes
// on Enter or on leaving the field; Escape, or nothing that is a zoom, puts back the
// zoom of the canvas. The arrows step it a level; its list offers fitting and the
// levels, the keys going through it while the field keeps the focus, as a combobox.
const zoomOpen = document.querySelector("#zoom-open") as HTMLButtonElement;

const zoomList = document.querySelector("#zoom-choices") as HTMLElement;

let zoomListed: ZoomChoice[] = [];

let zoomActive = -1;

/** The zoom of the canvas in percent, unrounded. */
const zoomPercentNow = () =>
  view ? percentOf(view.scale, window.devicePixelRatio) : 100;

/** Shows the zoom of the canvas in the field again, over what was typed. */
function showZoomNow() {
  setZoomTypedIn(false);
  zoomField.value = zoomShown(zoomPercentNow(), locale);
}

/** Glides to a zoom in percent, within the least and the most, as the field shows at once. */
function zoomToPercent(percent: number) {
  if (current && view) {
    const target = zoomedTo(view, percent);
    setZoomTypedIn(false);
    zoomField.value = zoomShown(
      percentOf(target.scale, window.devicePixelRatio),
      locale,
    );
    glide(target);
  } else {
    showZoomNow();
  }
}

/** Takes the percent typed, if there is one; else shows the zoom again. */
function takeTypedZoom() {
  const percent = zoomTypedIn ? typedZoom(zoomField.value) : null;
  if (percent === null) {
    showZoomNow();
  } else {
    zoomToPercent(percent);
  }
}

function showZoomList() {
  zoomList.innerHTML = zoomChoicesHtml(
    zoomListed,
    zoomActive,
    zoomPercentNow(),
    text,
  );
  if (zoomActive < 0) {
    zoomField.removeAttribute("aria-activedescendant");
    return;
  }
  zoomField.setAttribute("aria-activedescendant", `zoom-choice-${zoomActive}`);
  zoomList
    .querySelector('[aria-selected="true"]')
    ?.scrollIntoView({ block: "nearest" });
}

function openZoomList() {
  zoomListed = zoomChoices(
    current !== undefined && stillThere(current, selection).length > 0,
  );
  zoomActive = choiceAt(zoomListed, zoomPercentNow());
  zoomList.hidden = false;
  showZoomList();
  // Over the field, from its left edge.
  const box = (zoomField.parentElement as HTMLElement).getBoundingClientRect();
  zoomList.style.left = `${box.left}px`;
  zoomList.style.bottom = `${innerHeight - box.top + 6}px`;
  zoomField.setAttribute("aria-expanded", "true");
  zoomOpen.setAttribute("aria-expanded", "true");
}

function closeZoomList() {
  zoomList.hidden = true;
  zoomField.removeAttribute("aria-activedescendant");
  zoomField.setAttribute("aria-expanded", "false");
  zoomOpen.setAttribute("aria-expanded", "false");
}

function chooseZoom(choice: ZoomChoice | undefined) {
  closeZoomList();
  if (!choice) {
    takeTypedZoom();
  } else if ("level" in choice) {
    zoomToPercent(choice.level);
  } else {
    showZoomNow();
    if (choice.command === "zoom-fit") {
      fitArtboard();
    } else {
      zoomToSelection();
    }
  }
}

// The whole percent is chosen once the field takes the focus, also by a click, whose
// release would put the cursor in it otherwise, so that what is typed replaces it.
let zoomClicked = false;

// The button and the list leave the focus where it was: a choice by the mouse leaves the
// keys to the canvas, and one in the field to the field. A click elsewhere, or Escape,
// closes the list.
zoomOpen.addEventListener("mousedown", (event) => event.preventDefault());

zoomList.addEventListener("mousedown", (event) => event.preventDefault());

zoomOpen.addEventListener("click", () => {
  if (zoomList.hidden) {
    openZoomList();
  } else {
    closeZoomList();
  }
});

zoomList.addEventListener("click", (event) => {
  const option = (event.target as Element).closest<HTMLElement>(
    "[data-zoom-level], [data-zoom-command]",
  );
  if (option) {
    chooseZoom(zoomListed[Number(option.id.slice("zoom-choice-".length))]);
    if (document.activeElement === zoomField) {
      zoomField.select();
    }
  }
});

export function wireZoom(): void {
  // The view that the agent reads and sets: the page does what the clicks of the user do,
  // the selection, a zoom and the switches of the status bar, so that the user watches
  // it happen, and answers how the view stands then.
  window.app.onAgentView((asked) => {
    // As the user's clicks, on the newest step, also one that came a moment ago.
    documents.flush();
    if (!current) {
      window.app.answerAgentView(asked.id, "the window shows no drawing yet");
      return;
    }
    const shown = current;
    if (asked.select) {
      setSelection(stillThere(shown, [...asked.select]));
      if (selection.length > 0) {
        chooseTool("select");
      }
    }
    const switched = (
      button: HTMLButtonElement,
      now: boolean,
      wanted: boolean | undefined,
    ) => {
      if (wanted !== undefined && wanted !== now) {
        button.click();
      }
    };
    switched(gridButton, gridShown, asked.grid);
    switched(snapButton, snapping, asked.snap);
    switched(outlineButton, outlineView, asked.outline);
    switched(lookButton, materialView, asked.look);
    if (asked.spacing !== undefined && spacingSelect.value !== asked.spacing) {
      spacingSelect.value = asked.spacing;
      spacingSelect.dispatchEvent(new Event("change"));
    }
    // The selection shows, and a view comes where the canvas had none yet; else nothing
    // changed that the switches didn't draw themselves, and a paint at L takes seconds.
    if (asked.select || !view) {
      repaint();
    }
    const from = view as View;
    const target = asked.region
      ? fitBox(asked.region, canvas.width, canvas.height, insets())
      : asked.zoom
        ? zoomedView(shown, from, asked.zoom)
        : asked.percent
          ? zoomedTo(from, asked.percent)
          : from;
    if (target !== from) {
      glide(target);
    }
    const panel = document.querySelector<HTMLElement>(
      '[data-panel][aria-selected="true"]',
    );
    window.app.answerAgentView(asked.id, {
      selection,
      zoom: zoomPercent(target.scale, window.devicePixelRatio),
      visible: visibleRegion(target, canvas.width, canvas.height, insets()),
      grid: gridShown,
      spacing: spacingSelect.value as GridChoice,
      snap: snapping,
      outline: outlineView,
      look: materialView,
      live: liveOnCanvas,
      tool: canvas.dataset.activeTool ?? "select",
      panel: panel?.dataset.panel ?? "",
    });
  });
  // A letter typed or pasted alone changes nothing, not even what was chosen; what is
  // left of a paste of more drops all but the digits and one decimal mark.
  zoomField.addEventListener("beforeinput", (event) => {
    const inserted =
      event.data ?? event.dataTransfer?.getData("text/plain") ?? null;
    if (
      event.inputType.startsWith("insert") &&
      inserted !== null &&
      zoomTyped(inserted, 0).text === ""
    ) {
      event.preventDefault();
    }
  });
  zoomField.addEventListener("input", () => {
    const typed = zoomTyped(
      zoomField.value,
      zoomField.selectionStart ?? zoomField.value.length,
    );
    if (typed.text !== zoomField.value) {
      zoomField.value = typed.text;
      zoomField.setSelectionRange(typed.caret, typed.caret);
    }
    setZoomTypedIn(true);
  });
  zoomField.addEventListener("mousedown", () => {
    zoomClicked = document.activeElement !== zoomField;
  });
  zoomField.addEventListener("mouseup", (event) => {
    if (zoomClicked) {
      event.preventDefault();
      zoomField.select();
    }
    zoomClicked = false;
  });
  zoomField.addEventListener("focus", () => zoomField.select());
  zoomField.addEventListener("blur", () => {
    closeZoomList();
    takeTypedZoom();
  });
  // The keys of the field are its own: no shortcut of the canvas sees them.
  zoomField.addEventListener("keydown", (event) => {
    const action = zoomKey(event.key, event.altKey, !zoomList.hidden);
    if (!action) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const { least, most } = zoomRange(window.devicePixelRatio);
    switch (action) {
      case "in":
      case "out":
        zoomToPercent(
          steppedZoom(
            (zoomTypedIn && typedZoom(zoomField.value)) || zoomPercentNow(),
            action,
            least,
            most,
          ),
        );
        return;
      case "open":
        openZoomList();
        return;
      case "close":
        closeZoomList();
        return;
      case "apply":
        chooseZoom(zoomList.hidden ? undefined : zoomListed[zoomActive]);
        zoomField.select();
        return;
      case "restore":
        showZoomNow();
        zoomField.blur();
        return;
      default:
        zoomActive = movedChoice(zoomActive, action, zoomListed.length);
        showZoomList();
    }
  });
  addEventListener(
    "pointerdown",
    (event) => {
      const target = event.target as Element;
      if (
        !(zoomList.hidden || zoomList.contains(target)) &&
        !(zoomField.parentElement as HTMLElement).contains(target)
      ) {
        closeZoomList();
      }
    },
    true,
  );
  addEventListener(
    "keydown",
    (event) => {
      if (
        event.key === "Escape" &&
        !zoomList.hidden &&
        event.target !== zoomField
      ) {
        event.stopPropagation();
        closeZoomList();
      }
    },
    true,
  );
  addEventListener("resize", closeZoomList);
}

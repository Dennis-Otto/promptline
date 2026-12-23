/**
 * The panels of the sidebar, the history and the features, and the tools of the canvas.
 */

import { featureTree } from "../../../shared/document/features.ts";
import type { HistoryList } from "../../../shared/document/history.ts";
import type { Document } from "../../../shared/document/model.ts";
import { featuresHtml } from "../../features-panel.ts";
import { historyHtml } from "../../history-panel.ts";
import { locale, text } from "../../language.ts";
import { type Panel, panelTabStep, type Tool } from "../../page.ts";
import { relisted } from "../../redraw-form.ts";
import { animate, canvas } from "../elements/index.ts";
import { heldFocus } from "../focus/index.ts";
import { priceWaiting, showInspector } from "../inspector/index.ts";
import { showLayers, treesWaiting } from "../layers/index.ts";
import { endPath } from "../pen/index.ts";
import { leaveStart } from "../start-page/index.ts";
import {
  current,
  gesture,
  heightsAt,
  points,
  selection,
  setHeightsAt,
  setPoints,
  setSelection,
  showMeasured,
  startPage,
} from "../state/index.ts";
import { liveRedraw, placeIndicator, repaint } from "../view/index.ts";

/** How many steps the list of the history showed last, so that a new one comes in; -1 before the first. */
let shownSteps = -1;

/** Writes a list of buttons anew; the keyboard stays on the one that had it, by its data. */
function writeList(list: HTMLElement, html: string, marks: readonly string[]) {
  const before = document.activeElement as HTMLElement | null;
  const again = relisted(
    list,
    () => {
      list.innerHTML = html;
    },
    before,
    marks,
  );
  if (before && again) {
    heldFocus.passOn(before, again);
  }
}

// The feature tree, while its panel shows: a click on an object selects it.
const featureList = document.querySelector("#features") as HTMLUListElement;

export function showFeatures(shown: Document | undefined = current) {
  if (
    !shown ||
    (document.querySelector("#panel-features") as HTMLElement).hidden
  ) {
    return;
  }
  writeList(featureList, featuresHtml(featureTree(shown), selection, locale), [
    "feature",
  ]);
}

featureList.addEventListener("click", (event) => {
  const row = (event.target as Element).closest<HTMLElement>("[data-feature]");
  if (!(row && current?.objects[row.dataset.feature as string])) {
    return;
  }
  setSelection([row.dataset.feature as string]);
  chooseTool("select");
  repaint();
  showFeatures();
});

// The list of the history, while its panel shows: a click on a step goes to it.
const historyList = document.querySelector("#history") as HTMLUListElement;

/** Whether the list shows all the steps of a long history, until its panel closes. */
let historyWhole = false;

export async function showHistory(list?: HistoryList) {
  if ((document.querySelector("#panel-history") as HTMLElement).hidden) {
    historyWhole = false;
    leaveHeights(null);
    return;
  }
  const shown = list ?? (await window.app.history());
  historyShown = shown;
  const steps = shown.done.length;
  leaveHeights(steps);
  writeList(
    historyList,
    historyHtml(
      shown,
      locale,
      historyWhole ? Number.POSITIVE_INFINITY : undefined,
    ),
    ["step", "checkpoint"],
  );
  // A step that was just done comes in at the top.
  if (steps > shownSteps && shownSteps >= 0) {
    const newest = historyList.querySelector('[aria-current="step"]');
    if (newest) {
      animate(newest, "enter");
    }
  }
  shownSteps = steps;
}

/** Takes the heights off the canvas once the history stands elsewhere than their step. */
function leaveHeights(position: number | null) {
  if (heightsAt !== null && heightsAt !== position) {
    setHeightsAt(null);
    repaint();
  }
}

/** The list of the history as the panel shows it last, whose checkpoints name the next. */
let historyShown: HistoryList | null = null;

historyList.addEventListener("click", (event) => {
  if ((event.target as Element).closest("[data-more-steps]")) {
    historyWhole = true;
    void showHistory(historyShown ?? undefined);
    return;
  }
  // A checkpoint brings its drawing back, as one step.
  const kept = (event.target as Element).closest<HTMLElement>(
    "[data-checkpoint]",
  );
  if (kept) {
    void window.app
      .checkpoint({ restore: kept.dataset.checkpoint as string })
      .then((list) => showHistory(list));
    return;
  }
  const step = (event.target as Element).closest<HTMLElement>("[data-step]");
  if (step) {
    const position = Number(step.dataset.step);
    void window.app.goToStep(position).then((list) => {
      setHeightsAt(step.hasAttribute("data-heights") ? position : null);
      void showHistory(list);
      repaint();
    });
  }
});

export function chooseTool(tool: Tool) {
  if (tool !== "pen") {
    void endPath();
  }
  const changed = canvas.dataset.activeTool !== tool;
  const edited = tool !== "select" && points !== null;
  if (tool !== "select") {
    setPoints(null);
    // Whoever takes a tool begins to draw: the start page would lie over the sheet.
    if (!startPage.hidden) {
      leaveStart();
    }
  }
  for (const button of document.querySelectorAll<HTMLElement>(
    "button[data-tool]",
  )) {
    button.setAttribute("aria-pressed", String(button.dataset.tool === tool));
  }
  canvas.dataset.activeTool = tool;
  if (changed) {
    showMeasured();
    // The handles, the points and the measure of the tool before go from the canvas, and
    // the fields of a point from the inspector.
    requestAnimationFrame(() => {
      if (edited) {
        repaint();
      } else if (!gesture) {
        liveRedraw();
      }
    });
  }
}

export function showPanel(panel: Panel) {
  const tabs = [...document.querySelectorAll<HTMLElement>("[data-panel]")];
  const was = tabs.findIndex(
    (tab) => tab.getAttribute("aria-selected") === "true",
  );
  const now = tabs.findIndex((tab) => tab.dataset.panel === panel);
  for (const tab of tabs) {
    tab.setAttribute("aria-selected", String(tab.dataset.panel === panel));
    // Tab reaches the chosen one; the arrows go to the others.
    tab.tabIndex = tab.dataset.panel === panel ? 0 : -1;
    if (panel === "inspector") {
      tab.classList.remove("waiting");
    }
  }
  for (const section of document.querySelectorAll<HTMLElement>(".panel")) {
    const shows = section.id === `panel-${panel}`;
    // The panel comes in from the side of its tab.
    if (shows && section.hidden && was !== -1 && was !== now) {
      animate(section, now > was ? "enter-right" : "enter-left");
    }
    section.hidden = !shows;
  }
  placeIndicator();
  void showHistory();
  showFeatures();
  if (panel === "layers" && treesWaiting && current) {
    showLayers(current);
  }
  if (panel === "inspector" && priceWaiting) {
    showInspector(priceWaiting.shown, priceWaiting.selected);
  }
}

/**
 * After a selection on the canvas: the inspector where the layers or the history show,
 * so that what was selected can be changed at once; while the chat is open, it stays
 * and the tab of the inspector is marked.
 */
export function revealInspector() {
  const shown = document.querySelector<HTMLElement>(
    '[data-panel][aria-selected="true"]',
  )?.dataset.panel;
  if (shown === "layers" || shown === "history" || shown === "features") {
    showPanel("inspector");
  } else if (shown === "chat") {
    document
      .querySelector('[data-panel="inspector"]')
      ?.classList.add("waiting");
  }
}

export function wirePanels(): void {
  // Keep a checkpoint: the drawing as it is now, under the next free name.
  document.querySelector("#keep-checkpoint")?.addEventListener("click", () => {
    const taken = new Set(
      (historyShown?.checkpoints ?? []).map((each) => each.name),
    );
    let count = taken.size + 1;
    while (taken.has(text("history.checkpointName", { count }))) {
      count += 1;
    }
    void window.app
      .checkpoint({ keep: text("history.checkpointName", { count }) })
      .then((list) => showHistory(list));
  });
  document.querySelector("#tools")?.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      "[data-tool]",
    );
    if (button?.dataset.tool) {
      chooseTool(button.dataset.tool as Tool);
    }
  });
  document.querySelector(".segmented")?.addEventListener("click", (event) => {
    const tab = (event.target as Element).closest<HTMLElement>("[data-panel]");
    if (tab?.dataset.panel) {
      showPanel(tab.dataset.panel as Panel);
    }
  });
  // The arrows, Home and End go from tab to tab of the sidebar, as tabs do.
  document.querySelector(".segmented")?.addEventListener("keydown", (event) => {
    const key = (event as KeyboardEvent).key;
    const tabs = [...document.querySelectorAll<HTMLElement>("[data-panel]")];
    const at = tabs.indexOf(document.activeElement as HTMLElement);
    const to = panelTabStep(key, at, tabs.length);
    const tab = to === null ? undefined : tabs[to];
    if (tab?.dataset.panel) {
      // The key is the tabs' alone: the arrows don't also move the selection.
      event.preventDefault();
      event.stopPropagation();
      showPanel(tab.dataset.panel as Panel);
      tab.focus();
    }
  });
}

/**
 * The tabs of the documents.
 */

import { dropIndex, type TabList, tabMenu, tabsHtml } from "../../doc-tabs.ts";
import { locale } from "../../language.ts";
import { chats } from "../chat/index.ts";
import { takeTests } from "../device-sheet/index.ts";
import { documents, enterTab, tabViews } from "../documents/index.ts";
import { animate } from "../elements/index.ts";
import { heldFocus } from "../focus/index.ts";
import { painted } from "../nesting/index.ts";
import { endPath } from "../pen/index.ts";
import {
  current,
  pictures,
  setCurrentTab,
  setMenuTab,
  shownTab,
  testsShown,
} from "../state/index.ts";
import { repaint, setTabClosed } from "../view/index.ts";

/** The tabs that the tab bar showed last, so that a new one grows in. */
let knownTabs = new Set<number>();

/** A tab dragged along the tab bar, from where the pointer took it. */
let tabDrag: {
  id: number;
  element: HTMLElement;
  startX: number;
  moved: boolean;
} | null = null;

/** Whether a drag of a tab just ended, whose click chooses nothing. */
let tabDragged = false;

// The tabs of the documents: each keeps its view and its selection while another is
// worked on, and a tab seen for the first time shows its whole artboard.
const docTabs = document.querySelector("#doc-tabs") as HTMLElement;

// The name of the tab that is worked on, as its tab shows it, which a quote names.
export let activeTabName = "";

/** The tabs that the bar shows, for the bar in another language. */
export let tabList: TabList | null = null;

/** Of more tabs than fit, brings the one chosen into view; that tab, where there is one. */
function showChosenTab(): HTMLElement | null {
  const chosen = docTabs.querySelector<HTMLElement>('[aria-selected="true"]');
  chosen?.scrollIntoView({ block: "nearest", inline: "nearest" });
  return chosen;
}

// In a window made narrower, it lay beyond the end of the bar before. The observer never
// hears of a width that came and went within a frame, such as of a window made wide and
// narrow at once, though the row scrolled with it: so the window says it as well.
new ResizeObserver(() => {
  showChosenTab();
}).observe(docTabs);
window.addEventListener("resize", () => {
  showChosenTab();
});

export function showTabs(list: TabList) {
  tabList = list;
  // The keys of the bar stay in it where the arrows went from tab to tab.
  const held =
    document.activeElement !== null &&
    docTabs.contains(document.activeElement) &&
    heldFocus.has(document.activeElement);
  const scrolled = docTabs.firstElementChild?.scrollLeft ?? 0;
  docTabs.innerHTML = tabsHtml(list, locale);
  (docTabs.firstElementChild as HTMLElement).scrollLeft = scrolled;
  const chosen = showChosenTab();
  if (held && chosen) {
    heldFocus.hold(chosen);
    chosen.focus({ preventScroll: true });
  }
  activeTabName = list.tabs.find((tab) => tab.id === list.active)?.name ?? "";
  // A tab that wasn't there before grows in, after the first that the page shows.
  for (const tab of list.tabs) {
    if (knownTabs.size > 0 && !knownTabs.has(tab.id)) {
      const element = docTabs.querySelector(`[data-tab="${tab.id}"]`);
      if (element) {
        animate(element, "enter");
      }
    }
  }
  // A tab that closed leaves its picture, its document and its decoded pictures behind.
  for (const id of knownTabs) {
    if (!list.tabs.some((tab) => tab.id === id)) {
      setTabClosed(true);
      pictures.forget(id);
      documents.forget(id);
      chats.forget(id);
    }
  }
  knownTabs = new Set(list.tabs.map((tab) => tab.id));
  for (const id of tabViews.keys()) {
    if (!list.tabs.some((tab) => tab.id === id)) {
      tabViews.delete(id);
    }
  }
  // The document of a tab chosen comes with its tab and took it up already; a list
  // of another tab without its document takes it up here.
  if (list.active !== shownTab) {
    const first = shownTab === null;
    if (first) {
      setCurrentTab(list.active);
    }
    enterTab(list.active, first ? undefined : current);
    if (!first) {
      repaint();
    }
  }
}

/**
 * Shows a tab as chosen at once, before its document comes from the main process: a
 * large one takes a moment, and the click shouldn't seem to go nowhere meanwhile.
 */
function pressTab(id: number) {
  for (const tab of docTabs.querySelectorAll<HTMLElement>("[data-tab]")) {
    const chosen = Number(tab.dataset.tab) === id;
    tab.setAttribute("aria-selected", String(chosen));
    tab.tabIndex = chosen ? 0 : -1;
  }
}

docTabs.addEventListener("click", (event) => {
  // The click that ends a drag of a tab chooses nothing.
  if (tabDragged) {
    tabDragged = false;
    return;
  }
  const target = event.target as Element;
  const close = target.closest<HTMLElement>("[data-close-tab]");
  if (close) {
    void window.app.closeTab(Number(close.dataset.closeTab));
  } else if (target.closest("[data-new-tab]")) {
    void endPath();
    void window.app.project("new-tab");
  } else {
    const tab = target.closest<HTMLElement>("[data-tab]");
    const id = Number(tab?.dataset.tab);
    if (tab && id !== shownTab) {
      // A path of the pen that isn't ended ends in its own drawing.
      void endPath();
      // While the agent works, the tab stays: it doesn't seem chosen for a moment.
      if (!document.body.classList.contains("thinking")) {
        pressTab(id);
      }
      // The tab shows chosen in the next frame, before its document comes; one that
      // can't be chosen, as while an agent works from a phone, gives the place back.
      void painted()
        .then(() => window.app.selectTab(id))
        .then((chosen) => {
          if (!chosen && shownTab !== null) {
            pressTab(shownTab);
          }
        });
    }
  }
});

// The right click opens the menu of a tab.
docTabs.addEventListener("contextmenu", (event) => {
  const tab = (event.target as Element).closest<HTMLElement>("[data-tab]");
  if (!tab) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  setMenuTab(Number(tab.dataset.tab));
  void window.app.contextMenu(tabMenu(locale));
});

// A tab dragged along the bar moves there once it is let go.
docTabs.addEventListener("pointerdown", (event) => {
  const target = event.target as Element;
  const tab = target.closest<HTMLElement>("[data-tab]");
  if (event.button !== 0 || !tab || target.closest("[data-close-tab]")) {
    return;
  }
  tabDrag = {
    id: Number(tab.dataset.tab),
    element: tab,
    startX: event.clientX,
    moved: false,
  };
});

docTabs.addEventListener("pointermove", (event) => {
  if (!tabDrag) {
    return;
  }
  // The button was let go outside of the bar, which didn't hear it.
  if (event.buttons === 0) {
    tabDrag = null;
    return;
  }
  const dx = event.clientX - tabDrag.startX;
  if (!tabDrag.moved) {
    if (Math.abs(dx) < 5) {
      return;
    }
    tabDrag.moved = true;
    tabDrag.element.setPointerCapture(event.pointerId);
    tabDrag.element.classList.add("dragging");
  }
  tabDrag.element.style.translate = `${dx}px 0`;
});

function endTabDrag(event: PointerEvent) {
  const drag = tabDrag;
  tabDrag = null;
  if (!drag?.moved) {
    return;
  }
  // Only the end of a drag has a click after it, which chooses nothing.
  tabDragged = event.type === "pointerup";
  const tabs = [...docTabs.querySelectorAll<HTMLElement>("[data-tab]")];
  const middles = tabs.map((tab) => {
    const box = tab.getBoundingClientRect();
    return box.left + box.width / 2;
  });
  drag.element.style.translate = "";
  drag.element.classList.remove("dragging");
  if (event.type === "pointerup") {
    void window.app.tabAction(
      "move",
      drag.id,
      dropIndex(middles, tabs.indexOf(drag.element), event.clientX),
    );
  }
}

docTabs.addEventListener("pointerup", endTabDrag);

docTabs.addEventListener("pointercancel", endTabDrag);

// The wheel goes along the tabs where more are open than fit.
docTabs.addEventListener(
  "wheel",
  (event) => {
    const row = docTabs.firstElementChild;
    if (row) {
      row.scrollLeft += event.deltaX || event.deltaY;
    }
  },
  { passive: true },
);

// The middle button closes a tab, as in a browser.
docTabs.addEventListener("auxclick", (event) => {
  const tab = (event.target as Element).closest<HTMLElement>("[data-tab]");
  if (event.button === 1 && tab) {
    void window.app.closeTab(Number(tab.dataset.tab));
  }
});

// The arrow keys go from tab to tab in the tab bar, and are its alone: they move no
// object that is selected in the tab before, nor its double in the next.
docTabs.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    event.stopPropagation();
    if (document.activeElement) {
      heldFocus.hold(document.activeElement);
    }
    void endPath();
    void window.app.project(
      event.key === "ArrowRight" ? "next-tab" : "previous-tab",
    );
  }
});

export async function wireTabs(): Promise<void> {
  showTabs(await window.app.tabs());
  window.app.onTabsChanged((list) => {
    showTabs(list);
    // Whether the drawing of the test under way is the one that shows.
    if (testsShown()) {
      void window.app.deviceTests.state().then(takeTests);
    }
  });
}

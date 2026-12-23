/**
 * How wide the sidebar is.
 */

import { DEFAULT_SETTINGS } from "../../../shared/settings.ts";
import { sidebarWidth } from "../../page.ts";
import { repaint } from "../view/index.ts";

// The left edge of the sidebar: a drag makes it wider or narrower, the arrow keys
// too, a double click brings back its width at first; the settings keep the width.
const grip = document.querySelector("#sidebar-grip") as HTMLElement;

export function showSidebarWidth(width: number) {
  document.documentElement.style.setProperty("--sidebar-width", `${width}px`);
}

async function keepSidebarWidth(width: number) {
  showSidebarWidth(width);
  repaint();
  await window.app.setSettings({ sidebarWidth: width });
}

/** Where the pointer took hold of the edge, from the left of the sidebar. */
let gripOffset = 0;

grip.addEventListener("pointerdown", (event) => {
  gripOffset =
    event.clientX -
    (document.querySelector("#sidebar") as HTMLElement).getBoundingClientRect()
      .left;
  grip.setPointerCapture(event.pointerId);
  document.body.classList.add("resizing-sidebar");
});

grip.addEventListener("pointermove", (event) => {
  if (!grip.hasPointerCapture(event.pointerId)) {
    return;
  }
  const gap = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--gap"),
  );
  // The canvas follows as the page lays the sidebar out anew, which `refit` hears.
  showSidebarWidth(
    sidebarWidth(event.clientX - gripOffset, innerWidth, gap || 0),
  );
});

grip.addEventListener("pointerup", (event) => {
  grip.releasePointerCapture(event.pointerId);
  document.body.classList.remove("resizing-sidebar");
  void keepSidebarWidth(
    Math.round(
      (
        document.querySelector("#sidebar") as HTMLElement
      ).getBoundingClientRect().width,
    ),
  );
});

grip.addEventListener("dblclick", () => {
  void keepSidebarWidth(DEFAULT_SETTINGS.sidebarWidth);
});

grip.addEventListener("keydown", (event) => {
  const step =
    event.key === "ArrowLeft" ? 16 : event.key === "ArrowRight" ? -16 : 0;
  if (step) {
    event.preventDefault();
    const box = (
      document.querySelector("#sidebar") as HTMLElement
    ).getBoundingClientRect();
    void keepSidebarWidth(
      sidebarWidth(box.left - step, innerWidth, innerWidth - box.right),
    );
  }
});

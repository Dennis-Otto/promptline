/**
 * The buttons of the status bar: the grid, snapping, outlines, the material and the
 * photo of the bed.
 */

import type { BedView } from "../../../shared/document/bed.ts";
import { documentLook } from "../../../shared/document/own-look.ts";
import { rasterize } from "../../canvas/raster.ts";
import { text } from "../../language.ts";
import { chatEventHtml } from "../../page.ts";
import { show } from "../chat/index.ts";
import { showLaser } from "../device-sheet/index.ts";
import { canvas, laserSheet } from "../elements/index.ts";
import { drawOffPage, kit } from "../kit/index.ts";
import {
  autoView,
  bedView,
  current,
  foundButton,
  gridShown,
  materialView,
  outlineView,
  photoButton,
  setBedView,
  setGridSetting,
  setGridShown,
  setMaterialView,
  setOutlineView,
  setSnapping,
  setView,
  snapping,
  view,
} from "../state/index.ts";
import { repaint } from "../view/index.ts";

// The grid of the status bar: shown or not, its spacing, and snapping to it.
export const gridButton = document.querySelector(
  "#toggle-grid",
) as HTMLButtonElement;

export const snapButton = document.querySelector(
  "#toggle-snap",
) as HTMLButtonElement;

export const spacingSelect = document.querySelector(
  "#grid-spacing",
) as HTMLSelectElement;

// The outline view: each shape as the hairline of its outline, the paths of the laser.
export const outlineButton = document.querySelector(
  "#toggle-outline",
) as HTMLButtonElement;

outlineButton.addEventListener("click", () => {
  setOutlineView(!outlineView);
  outlineButton.setAttribute("aria-pressed", String(outlineView));
  repaint();
});

// The material preview: the design made of the material of its layers, without grid.
export const lookButton = document.querySelector(
  "#toggle-look",
) as HTMLButtonElement;

lookButton.addEventListener("click", () => {
  setMaterialView(!materialView);
  lookButton.setAttribute("aria-pressed", String(materialView));
  repaint();
});

/**
 * Saves the design made of its material as a PNG of 200 dpi, as a customer sees it: drawn
 * and packed off the page, as those of an export are, or by the page where no worker does.
 */
export async function savePreview() {
  if (!current) {
    return;
  }
  const shown = current;
  const look = documentLook(shown);
  const bytes =
    (await drawOffPage(shown, 200, {}, look)) ??
    rasterize(kit, shown, 200, look);
  if (typeof bytes === "string") {
    show(chatEventHtml({ type: "error", message: bytes }, text) as string);
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "image/png" }),
  );
  // Named after the project, without the mark of unsaved changes.
  const name =
    (document.querySelector("#title") as HTMLElement).textContent
      ?.replace(/[•*●]/g, "")
      .trim() || "Promptline";
  link.download = `${text("look.file", { name })}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

gridButton.addEventListener("click", () => {
  setGridShown(!gridShown);
  gridButton.setAttribute("aria-pressed", String(gridShown));
  repaint();
});

// The photo or the scan of the bed, and what was found on it, shown or hidden for every
// drawing as the grid is, and kept for the next start; the phone follows. Hidden is only
// not drawn: the check, the files and a job stay as they are.
export function showBed(changes: Partial<BedView>) {
  setBedView({ ...bedView, ...changes });
  repaint();
  if (laserSheet.open) {
    showLaser();
  }
  void window.app.setSettings({
    ...(changes.photo === undefined ? {} : { bedPhotoShown: changes.photo }),
    ...(changes.found === undefined ? {} : { bedFoundShown: changes.found }),
  });
}

snapButton.addEventListener("click", () => {
  setSnapping(!snapping);
  snapButton.setAttribute("aria-pressed", String(snapping));
});

spacingSelect.addEventListener("change", () => {
  setGridSetting(
    spacingSelect.value === "auto" ? "auto" : Number(spacingSelect.value),
  );
  repaint();
});

// While the artboard is fitted as it came, it fits again as the window, the sidebar or
// the start page change what is free of the canvas, so that nothing lies behind them.
const refit = new ResizeObserver(() => {
  if (view && view === autoView) {
    setView(undefined);
  }
  repaint();
});

export function wireViewButtons(): void {
  photoButton.addEventListener("click", () =>
    showBed({ photo: !bedView.photo }),
  );
  foundButton.addEventListener("click", () =>
    showBed({ found: !bedView.found }),
  );
  refit.observe(canvas);
  for (const selector of ["#sidebar", "#tools"]) {
    const element = document.querySelector(selector);
    if (element) {
      refit.observe(element);
    }
  }
}

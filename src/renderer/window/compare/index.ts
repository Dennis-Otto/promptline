/**
 * The sheet that shows a picture engraved by each raster method, side by side.
 */

import { MISSED_BASE } from "../../../shared/document/carried.ts";
import type {
  Area,
  CompareAnswer,
  CompareRequest,
  Pixels,
  Tint,
} from "../../../shared/document/compare.ts";
import {
  DOTS_PER_MM,
  linesOf,
  type Raster,
  type RasterMode,
} from "../../../shared/document/dither.ts";
import { shownMaterial } from "../../../shared/document/material-library.ts";
import type { Document } from "../../../shared/document/model.ts";
import { documentLook } from "../../../shared/document/own-look.ts";
import { answered } from "../../answered.ts";
import { type Compared, compareDithered, pngOf } from "../../canvas/engrave.ts";
import type { TilePlace, TileView } from "../../compare-sheet.ts";
import { locale, text } from "../../language.ts";
import { failedHere } from "../answers/index.ts";
import { documents } from "../documents/index.ts";
import { dither, kit, pictureJobs } from "../kit/index.ts";
import {
  COMPARE_MODES,
  compareArea,
  compareBase,
  compareSheetHtml,
  compareStatus,
  panned,
  previewOf,
  sheetsLoaded,
  shrunkTo,
  tilePlace,
} from "../later/index.ts";
import { engraveChosen, machineLines } from "../paths/index.ts";
import { current, library } from "../state/index.ts";

// The sheet Compare: a picture engraved in each raster method side by side, as the
// laser burns it into the material, each method as soon as the worker made it; whole,
// at its actual size or zoomed, a drag moving every method alike, and a click taking
// one. The chat's compare_engraving shows the same sheet, where the user picks.
export const compareSheet = document.querySelector(
  "#compare-sheet",
) as HTMLDialogElement;

const compareForm = document.querySelector("#compare-form") as HTMLFormElement;

/** The comparison on the sheet: of which picture, with which raster, the methods made so far and how they show. */
interface Comparing {
  readonly run: number;
  readonly id: string;
  readonly raster: Raster;
  readonly modes: readonly RasterMode[];
  readonly tiles: Map<RasterMode, Pixels>;
  readonly area: Area;
  view: TileView;
  /** The point of the picture in the middle of each method, from 0 to 1 each way. */
  centre: [number, number];
}

let comparing: Comparing | null = null;

let compareRuns = 0;

/** How the methods showed last, which the sheet opens with again. */
let compareView: TileView = "fit";

/** A drag over the methods, from where the pointer was last, and whether it moved, so that it takes none. */
let comparePan: { x: number; y: number; moved: boolean } | null = null;

/** What the sheet made: the methods and how, or null where it can't read the picture. */
type Made = {
  readonly compared: Compared;
  readonly raster: Raster;
  readonly tiles: ReadonlyMap<RasterMode, Pixels>;
} | null;

/**
 * Opens the sheet for a picture and engraves it in each method, each tile filling as
 * its method comes; another comparison ends this one, and so does closing the sheet,
 * unless the chat asked, which gets what was made. The methods made and how, or null
 * where it can't read the picture.
 */
export async function openCompare(
  id: string,
  chosen?: readonly RasterMode[],
  asked: Document | undefined = current,
  forChat = false,
): Promise<Made> {
  await sheetsLoaded();
  // Every method where none is chosen, a list that comes with the sheets.
  const modes = chosen ?? COMPARE_MODES;
  const picture = asked?.objects[id];
  if (!(asked && picture?.kind === "image")) {
    return null;
  }
  compareRuns += 1;
  const run = compareRuns;
  const tint: Tint = documentLook(asked);
  const raster = compareBase(picture.raster, tint);
  const machine = machineLines(asked);
  const lines = linesOf(raster, { linesPerMm: machine ?? DOTS_PER_MM });
  const { dots: _dots, ...area } = compareArea(
    picture.width,
    picture.height,
    lines,
  );
  const tiles = new Map<RasterMode, Pixels>();
  comparing = {
    run,
    id,
    raster,
    modes,
    tiles,
    area,
    view: compareView,
    centre: [0.5, 0.5],
  };
  compareForm.innerHTML = compareSheetHtml(
    {
      name: picture.name,
      lines,
      material: shownMaterial(asked, library.materials, locale),
      modes,
      chosen: picture.raster?.mode ?? null,
      view: compareView,
      part: area.width < picture.width ? area : null,
    },
    locale,
  );
  if (!compareSheet.open) {
    compareSheet.showModal();
  }
  // Read off the page, then each method engraved by the worker of the dithering.
  const read = await pictureJobs({
    kind: "compare",
    picture,
    raster,
    lines: machine,
  });
  const compared =
    read &&
    (await compareDithered(
      dither,
      read,
      raster,
      modes,
      tint,
      (mode, pixels) => {
        tiles.set(mode, pixels);
        if (comparing?.run === run) {
          placeTiles(mode);
          showCompareStatus();
        }
      },
      () => compareRuns !== run || !(forChat || compareSheet.open),
    ));
  if (!compared) {
    if (comparing?.run === run) {
      const status = compareForm.querySelector(".compare-count");
      if (status) {
        status.textContent = text("compare.unreadable");
      }
    }
    return null;
  }
  return { compared, raster, tiles };
}

/** How many methods are ready, on the bar of the sheet; its ring stops when all are. */
function showCompareStatus() {
  if (!comparing) {
    return;
  }
  const done = comparing.tiles.size;
  const all = comparing.modes.length;
  const status = compareForm.querySelector<HTMLElement>(".compare-status");
  const count = status?.querySelector(".compare-count");
  if (status && count) {
    count.textContent = compareStatus(done, all, locale);
    status.toggleAttribute("data-done", done >= all);
  }
}

/**
 * Lays each method that is ready into its tile as the view and the point in the middle
 * say, or only the one given: drawn anew where its size changed, else only moved.
 */
function placeTiles(only?: RasterMode) {
  if (!comparing) {
    return;
  }
  for (const tile of compareForm.querySelectorAll<HTMLElement>(
    ".compare-tile",
  )) {
    const mode = tile.dataset.mode as RasterMode;
    const pixels = comparing.tiles.get(mode);
    if (!pixels || (only && mode !== only)) {
      continue;
    }
    drawTile(
      tile,
      pixels,
      tilePlace(
        comparing.view,
        pixels,
        comparing.area,
        comparing.centre,
        devicePixelRatio,
      ),
    );
  }
}

/** One method in its tile: its pixels as many as the screen shows, where the tile shows them. */
function drawTile(tile: HTMLElement, pixels: Pixels, place: TilePlace) {
  const view = tile.querySelector(".compare-view") as HTMLElement;
  let canvas = view.querySelector("canvas");
  if (!canvas) {
    canvas = document.createElement("canvas");
    view.replaceChildren(canvas);
    // The order in which the methods came, which the end-to-end test reads.
    tile.dataset.ready = String(
      compareForm.querySelectorAll(".compare-tile[data-ready]").length + 1,
    );
  }
  if (
    canvas.width !== place.drawn.width ||
    canvas.height !== place.drawn.height ||
    !canvas.dataset.drawn
  ) {
    const shown = shrunkTo(pixels, place.drawn.width, place.drawn.height);
    canvas.width = shown.width;
    canvas.height = shown.height;
    canvas.dataset.drawn = "true";
    canvas
      .getContext("2d")
      ?.putImageData(
        new ImageData(
          new Uint8ClampedArray(shown.rgba),
          shown.width,
          shown.height,
        ),
        0,
        0,
      );
  }
  canvas.style.width = `${place.width}px`;
  canvas.style.height = `${place.height}px`;
  canvas.style.left = `${place.left}px`;
  canvas.style.top = `${place.top}px`;
}

compareSheet.addEventListener("close", () => {
  comparing = null;
  comparePan = null;
});

// Escape closes the sheet alone: the picture stays selected, to work on with the method taken.
compareSheet.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.stopPropagation();
  }
  // The arrows move the part that all of them show, as a drag does, with Shift farther.
  const by = ARROWS[event.key];
  const tile = (event.target as Element).closest(".compare-tile");
  if (by && tile && comparing && comparing.view !== "fit") {
    event.preventDefault();
    const step = event.shiftKey ? 120 : 30;
    panTiles([by[0] * step, by[1] * step]);
  }
});

/** Where the picture goes under its frame by each arrow, as its part goes the other way. */
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [1, 0],
  ArrowRight: [-1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/** Moves the picture under the frame of each method by so many pixels. */
function panTiles(by: [number, number]) {
  const first = comparing?.tiles.values().next().value;
  if (!(comparing && first)) {
    return;
  }
  comparing.centre = panned(
    comparing.centre,
    by,
    tilePlace(comparing.view, first, comparing.area, comparing.centre, 1),
  );
  placeTiles();
}

compareForm.addEventListener("pointerdown", (event) => {
  const tile = (event.target as Element).closest<HTMLElement>(".compare-tile");
  if (!(tile && comparing && comparing.view !== "fit")) {
    return;
  }
  tile.setPointerCapture(event.pointerId);
  comparePan = { x: event.clientX, y: event.clientY, moved: false };
});

compareForm.addEventListener("pointermove", (event) => {
  if (!comparePan) {
    return;
  }
  const by: [number, number] = [
    event.clientX - comparePan.x,
    event.clientY - comparePan.y,
  ];
  // A click that wobbles a little still takes the method.
  if (!comparePan.moved && Math.hypot(...by) < 4) {
    return;
  }
  comparePan = { x: event.clientX, y: event.clientY, moved: true };
  panTiles(by);
});

compareForm.addEventListener("click", (event) => {
  const target = event.target as Element;
  const view = target.closest<HTMLElement>("[data-view]");
  if (view && comparing) {
    comparing.view = view.dataset.view as TileView;
    compareView = comparing.view;
    for (const each of compareForm.querySelectorAll("[data-view]")) {
      each.setAttribute("aria-pressed", String(each === view));
    }
    (compareForm.querySelector(".compare-pan") as HTMLElement).hidden =
      compareView === "fit";
    placeTiles();
    return;
  }
  const tile = target.closest<HTMLElement>(".compare-tile");
  // A drag looked at another part, and takes no method.
  const dragged = comparePan?.moved;
  comparePan = null;
  if (!(tile && comparing) || dragged) {
    return;
  }
  const raster = {
    ...comparing.raster,
    mode: tile.dataset.mode as RasterMode,
  };
  const id = comparing.id;
  compareSheet.close();
  // The method that the picture has already takes no step.
  const picture = current?.objects[id];
  if (!(picture?.kind === "image" && picture.raster?.mode === raster.mode)) {
    void engraveChosen(id, raster);
  }
});

/** The previews that the chat asked for, of the methods that the sheet made, or why there are none. */
async function compareAnswer(
  asked: Document,
  request: CompareRequest,
): Promise<CompareAnswer | string> {
  const made = await openCompare(request.id, request.modes, asked, true);
  // The chat reads English, whichever language the window speaks.
  if (!made) {
    return "the window can't read the picture";
  }
  const previews = request.modes.flatMap((mode) => {
    const pixels = made.tiles.get(mode);
    const small = pixels ? previewOf(pixels, request.view, request.size) : null;
    const png = small
      ? pngOf(kit, small.rgba, small.width, small.height)
      : null;
    return png ? [{ mode, png }] : [];
  });
  return { ...made.compared, raster: made.raster, previews };
}

export function wireCompare(): void {
  // The chat's compare_engraving: the same sheet, and small previews of the methods.
  window.app.onCompare((carried) => {
    const { id, request } = carried;
    const asked = documents.carried(carried);
    if (!asked) {
      window.app.answerCompare(id, MISSED_BASE);
      return;
    }
    void answered(
      compareAnswer(asked, request),
      (why) => failedHere(why, "compare the methods"),
      (answer) => window.app.answerCompare(id, answer),
    );
  });
}

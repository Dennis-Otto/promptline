/**
 * The bar of the plates, their names over the canvas, the variants of a design, and the
 * room of the status bar.
 */

import { plateUnder } from "../../../shared/document/align.ts";
import { bedFound, shownArea } from "../../../shared/document/bed.ts";
import {
  canvasBed,
  type Document,
  type DrawObject,
  plateCornerOf,
  plateSlot,
  plateSpaces,
  platesSize,
} from "../../../shared/document/model.ts";
import { plateSummaries, platesOf } from "../../../shared/document/plates.ts";
import { sidedNames } from "../../../shared/document/sides.ts";
import {
  type VariantName,
  variantsOf,
  variantsWidth,
} from "../../../shared/document/variants.ts";
import type { View } from "../../canvas/view.ts";
import { locale, text } from "../../language.ts";
import {
  plateBarHtml,
  plateEdges,
  plateTagAt,
  plateTagsHtml,
  wheelAcross,
} from "../../plate-bar.ts";
import { rulerBoxes, type Spacing, smartSnap } from "../../tools/guides.ts";
import type { Box } from "../../tools/shapes.ts";
import { variantPickAt, variantPicksHtml } from "../../variant-picks.ts";
import { canvas } from "../elements/index.ts";
import { heldFocus } from "../focus/index.ts";
import { opening } from "../kit/index.ts";
import {
  bedView,
  current,
  foundButton,
  materialView,
  nearBox,
  photoButton,
  setGuides,
  snapping,
  view,
} from "../state/index.ts";

/** The distances of the selection being moved to its nearest neighbours, with their lengths. */
export let distances: Spacing[] = [];
export function setDistances(value: Spacing[]): void {
  distances = value;
}

export const distanceTags = document.querySelector(
  "#distance-tags",
) as HTMLElement;

// The variants of a design side by side: a button above the place of each keeps it,
// its objects onto the artboard, and removes the others, in one step. When one more
// comes, the view glides to show them all, and back to the artboard when none is left.
export const variantPicks = document.querySelector(
  "#variant-picks",
) as HTMLElement;

/** How many variants the drawing of the tab had; null for a tab chosen again, which keeps its view. */
export let variantsSeen: number | null = 0;
export function setVariantsSeen(value: number | null): void {
  variantsSeen = value;
}

export function showVariantPicks(at: View, shown: Document) {
  const names = variantsOf(shown).map((each) => each.name);
  variantPicks.hidden = names.length === 0;
  if (variantPicks.dataset.shown !== `${locale}:${names.join()}`) {
    variantPicks.innerHTML = variantPicksHtml(names, locale);
    variantPicks.dataset.shown = `${locale}:${names.join()}`;
  }
  const box = canvas.getBoundingClientRect();
  const across = box.width / canvas.width;
  const down = box.height / canvas.height;
  for (const button of variantPicks.querySelectorAll<HTMLElement>(
    "[data-variant]",
  )) {
    const [x, y] = variantPickAt(shown, button.dataset.variant as VariantName);
    button.style.left = `${box.left + (x * at.scale + at.offsetX) * across}px`;
    button.style.top = `${box.top + (y * at.scale + at.offsetY) * down}px`;
  }
}

// The plates of the drawing in rows of three: the bar in the status bar shows each with
// what lies on it, and a click shows that plate, which xTool Studio then opens; the
// name of each stands over its corner, whole. When more plates come, the view shows
// them all.
export const plateBar = document.querySelector("#plate-bar") as HTMLElement;

export const plateTags = document.querySelector("#plate-tags") as HTMLElement;

/** The plate, counted from 0, that the window shows, which xTool Studio opens. */
export let plateShown = 0;
export function setPlateShown(value: typeof plateShown): void {
  plateShown = value;
}

/** Counts the plates chosen and asked for, so that an answer from before a choice counts no more. */
export let plateAsks = 0;
export function setPlateAsks(value: typeof plateAsks): void {
  plateAsks = value;
}

/** How many plates the drawing of the tab had; null for a tab chosen again, which keeps its view. */
export let platesSeen: number | null = 1;
export function setPlatesSeen(value: number | null): void {
  platesSeen = value;
}

/**
 * The area of the whole drawing: every plate, the variants beside the artboard, and the
 * photo of the bed where it shows.
 */
export function wholeArea(shown: Document) {
  const area = shownArea(shown.artboard, canvasBed(shown), bedView.photo);
  const plates = platesSize(plateSlot(shown), platesOf(shown));
  const right = Math.max(
    area.x + area.width,
    plates.width,
    variantsWidth(shown),
  );
  const bottom = Math.max(area.y + area.height, plates.height);
  return { ...area, width: right - area.x, height: bottom - area.y };
}

/** Where the plate shown begins on the canvas, its left and top edge in mm: the laser's places on it lie that far away. */
export function plateShownCorner(): readonly [number, number] {
  return current ? plateCornerOf(current, plateShown) : [0, 0];
}

/** A box on the canvas in mm on the plate shown, as the laser takes it; null stays null. */
export function onPlateShown(box: Box | null): Box | null {
  const [left, top] = plateShownCorner();
  return box && { ...box, x: box.x - left, y: box.y - top };
}

export function showPlates(at: View, shown: Document) {
  // What lies on each plate, of the drawing, not of a step being shown.
  const whole = current ?? shown;
  const plates = platesOf(whole);
  plateShown = Math.min(plateShown, plates - 1);
  // Of a project that is still coming, the plates show once their times are known.
  const summaries =
    plates > 1 && !opening.settling ? plateSummaries(whole) : [];
  const key = `${locale}:${plateShown}:${JSON.stringify(summaries)}`;
  if (plateBar.dataset.shown !== key) {
    // The focus stays in the bar: on the button that had it, such as the one that adds
    // a plate, or on the plate shown where a plate had it, as the keys choose plates.
    const active = document.activeElement as HTMLElement | null;
    const focused = active && plateBar.contains(active) ? active : null;
    const scrolled = plateTrack()?.scrollLeft ?? 0;
    plateBar.innerHTML = plateBarHtml(summaries, plateShown, locale);
    plateBar.dataset.shown = key;
    const track = plateTrack();
    const pressed = plateBar.querySelector<HTMLElement>(
      '[aria-pressed="true"]',
    );
    // Where the plates are many, their track scrolls: to a plate just added at its
    // end, else from where it was to the plate shown.
    if (track && summaries.length > Number(plateBar.dataset.count ?? 0)) {
      track.scrollLeft = track.scrollWidth;
    } else if (track) {
      track.scrollLeft = scrolled;
      pressed?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    if (focused) {
      const again =
        focused.dataset.plateAdd !== undefined
          ? plateBar.querySelector<HTMLElement>("[data-plate-add]")
          : focused.dataset.plateScroll !== undefined
            ? plateBar.querySelector<HTMLElement>(
                `[data-plate-scroll="${focused.dataset.plateScroll}"]`,
              )
            : pressed;
      if (again) {
        heldFocus.passOn(focused, again);
        again.focus({ preventScroll: true });
      }
    }
    plateBar.dataset.count = String(summaries.length);
    showPlateEdges();
    fitStatusBarSoon();
  }
  const tags = platesOf(shown);
  plateTags.hidden = tags <= 1;
  // The names with the side of each plate of two sides, Plate 1 · front.
  const tagNames = sidedNames(shown, text("plates.front"), text("plates.back"));
  const tagKey = `${locale}:${tags}:${JSON.stringify(tagNames ?? [])}`;
  if (plateTags.dataset.shown !== tagKey) {
    plateTags.innerHTML = plateTagsHtml(tags, locale, tagNames);
    plateTags.dataset.shown = tagKey;
  }
  const box = canvas.getBoundingClientRect();
  const across = box.width / canvas.width;
  const down = box.height / canvas.height;
  for (const tag of plateTags.querySelectorAll<HTMLElement>(
    "[data-plate], [data-plate-name]",
  )) {
    const plate = Number(tag.dataset.plate ?? tag.dataset.plateName);
    const [x, y] = plateTagAt(shown, plate);
    tag.style.left = `${box.left + (x * at.scale + at.offsetX) * across}px`;
    tag.style.top = `${box.top + (y * at.scale + at.offsetY) * down}px`;
    if (tag.tagName === "BUTTON") {
      tag.setAttribute("aria-pressed", String(plate === plateShown));
      // Whole, in lines over its plate as wide as the plate and the space beside it,
      // so that the names of plates side by side don't overlap.
      (tag.firstElementChild as HTMLElement).style.maxWidth =
        `${Math.max(96, (plateSlot(shown).width + plateSpaces(plateSlot(shown)).across) * at.scale * across - 12)}px`;
    }
  }
}

/** The track of the plates, which scrolls where they are many; none for one plate. */
export function plateTrack(): HTMLElement | null {
  return plateBar.querySelector<HTMLElement>(".plate-track");
}

/** The arrows at the ends of the track where the plates don't fit, and the fade of an end that hides more. */
function showPlateEdges() {
  const track = plateTrack();
  const edges = track
    ? plateEdges(track.scrollLeft, track.clientWidth, track.scrollWidth)
    : { more: false, before: false, after: false };
  plateBar.toggleAttribute("data-more", edges.more);
  plateBar.toggleAttribute("data-before", edges.before);
  plateBar.toggleAttribute("data-after", edges.after);
  for (const arrow of plateBar.querySelectorAll<HTMLButtonElement>(
    "[data-plate-scroll]",
  )) {
    arrow.disabled =
      Number(arrow.dataset.plateScroll) < 0 ? !edges.before : !edges.after;
  }
}

// Where the status bar is too narrow for all that it shows, as in a small window beside
// the sidebar, the place of the pointer gives way and each plate shows only its name;
// where even that leaves no room for a whole plate, the zoom, and then the measure: the
// plates keep their room, so that each one can be chosen, as their track would
// otherwise shrink to nothing under the sidebar.
const statusBar = document.querySelector("#statusbar") as HTMLElement;

/** Whether the status bar shows all that it holds, and a whole plate where they scroll. */
function statusBarFits(): boolean {
  const whole = () => statusBar.scrollWidth - statusBar.clientWidth <= 0.5;
  const track = plateTrack();
  const plate = track?.querySelector<HTMLElement>(".plate");
  if (!track || !plate) {
    return whole();
  }
  // With the arrows of the track as they would be here, not as they were: none where
  // all the plates fit, else both. Arrows of before would take room that they won't, or
  // leave room that they take, and the bar would swing between two ways to fit.
  plateBar.removeAttribute("data-more");
  if (track.scrollWidth - track.clientWidth <= 0.5) {
    return whole();
  }
  plateBar.setAttribute("data-more", "");
  return whole() && track.clientWidth >= plate.offsetWidth;
}

/** What the status bar leaves out, one after the other, where it is too narrow. */
const STATUS_GIVES = ["data-tight", "data-no-zoom", "data-no-measured"];

function fitStatusBar() {
  // Measured with all that it shows first, at once, so that no frame shows it so.
  for (const each of STATUS_GIVES) {
    statusBar.removeAttribute(each);
  }
  for (const each of STATUS_GIVES) {
    if (statusBarFits()) {
      break;
    }
    statusBar.toggleAttribute(each, true);
  }
  showPlateEdges();
}

let statusFitting = 0;

/** Fits the status bar at the next frame, once for all that changed its room. */
export function fitStatusBarSoon() {
  cancelAnimationFrame(statusFitting);
  statusFitting = requestAnimationFrame(fitStatusBar);
}

// Its room changes with the window and the sidebar, and what it holds with each part.
const roomObserver = new ResizeObserver(fitStatusBarSoon);

/** The boxes of the objects on the layers that show, but those left out. */
export function shownBoxes(
  shown: Document,
  without: ReadonlySet<string> = new Set(),
): Box[] {
  return [
    ...shown.layers
      .filter((layer) => layer.visible)
      .flatMap((layer) =>
        layer.objects.flatMap((id) => {
          const box = without.has(id)
            ? null
            : nearBox(shown.objects[id] as DrawObject);
          return box ? [box] : [];
        }),
      ),
    // The guides of the rulers, which moves and new shapes snap to too.
    ...rulerBoxes(shown.guides ?? [], shown.artboard),
  ];
}

/**
 * A point of a new shape where it lines up with the edges and the middles of the
 * others and of the plate under it, within six pixels, while snapping is on; the guides
 * show with what.
 */
export function guided(
  point: [number, number],
  others: readonly Box[],
): [number, number] {
  setGuides([]);
  if (!(snapping && view && current)) {
    return point;
  }
  const at = { x: point[0], y: point[1], width: 0, height: 0 };
  const lined = smartSnap(
    at,
    others,
    plateUnder(current, at),
    (6 * window.devicePixelRatio) / view.scale,
  );
  setGuides(lined.guides);
  return [point[0] + lined.dx, point[1] + lined.dy];
}

/**
 * The toggles of the photo of the bed and of what was found on it, each where the
 * drawing has it, and for the tests what the canvas draws of them.
 */
export function showBedToggles(shown: Document) {
  const photo = shown.bed?.photo !== undefined;
  const found = bedFound(shown.bed);
  photoButton.hidden = !photo;
  foundButton.hidden = !found;
  photoButton.setAttribute("aria-pressed", String(bedView.photo));
  foundButton.setAttribute("aria-pressed", String(bedView.found));
  canvas.dataset.bedPhoto = String(photo && bedView.photo && !materialView);
  canvas.dataset.bedFound = String(found && bedView.found && !materialView);
}

export function wirePlates(): void {
  // Scroll events don't bubble, so the bar hears its track's as they pass down to it.
  plateBar.addEventListener("scroll", showPlateEdges, true);
  new ResizeObserver(showPlateEdges).observe(plateBar);
  for (const each of [
    statusBar,
    ...statusBar.children,
    document.querySelector("#sidebar") as HTMLElement,
  ]) {
    roomObserver.observe(each);
  }
  window.addEventListener("resize", fitStatusBarSoon);
  // The wheel of a mouse scrolls the plates sideways, as a trackpad does.
  plateBar.addEventListener(
    "wheel",
    (event) => {
      const track = plateTrack();
      const across = wheelAcross(event.deltaX, event.deltaY);
      if (!track || track.scrollWidth <= track.clientWidth || across === 0) {
        return;
      }
      event.preventDefault();
      track.scrollLeft += across;
    },
    { passive: false },
  );
}

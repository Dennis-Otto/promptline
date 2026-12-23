/**
 * The layers panel as it shows the drawing, a long tree in parts.
 */

import { chosenMaterial } from "../../../shared/document/material-library.ts";
import type { Document } from "../../../shared/document/model.ts";
import { locale, text } from "../../language.ts";
import { type TreeParts, treePartHtml, wholeGroups } from "../../layers.ts";
import { materialOptionsHtml } from "../../material-picker.ts";
import { layerRows } from "../../page.ts";
import { PanelRedraw } from "../../panel-redraw.ts";
import { stillThere } from "../../tools/select.ts";
import { followTreeKeys, tendTrees } from "../../tree-keys/index.ts";
import { panelPress } from "../elements/index.ts";
import { drawPanel, setShownPicker, shownPicker } from "../focus/index.ts";
import {
  collapsedGroups,
  current,
  deviceMarks,
  library,
  modulesHere,
  selection,
  shownTab,
} from "../state/index.ts";

/** How often the list of the layers was written, and the selection marked in it last. */
let treeWritten = 0;

let treeMarked = { written: -1, selected: "" };

// The layer of the selection, which the commands of a layer act on from the search.
export function selectedLayer(shown: Document): string | null {
  const first = stillThere(shown, selection)[0];
  return (
    shown.layers.find((layer) => first && layer.objects.includes(first))?.id ??
    null
  );
}

// The panel of the layers: the eye, the lock, the process, the name by a double
// click, the order by dragging, a new layer and a deleted one, each one step.
export const layerList = document.querySelector("#layers") as HTMLElement;

export const materialSelect = document.querySelector(
  "#material",
) as HTMLSelectElement;

const layersPanel = document.querySelector("#panel-layers") as HTMLElement;

/** Whether the objects of the layers wait for their panel to show. */
export let treesWaiting = false;

export const layersRedraw = new PanelRedraw();

/** The tab whose layers the list shows. */
let layersTab: number | null = null;

/**
 * Lists the layers again, with the presets of the material, unless the user is
 * renaming one, which keeps its field; and the material of the drawing above them.
 * After a step of the document, a list that comes out the same stays as it is, and one
 * that is written again keeps the focus and what is typed (panel-redraw.ts).
 */
export function showLayers(shown: Document, stepped = false) {
  if (
    stepped &&
    panelPress.holds("layers", () => {
      if (current) {
        showLayers(current);
      }
    })
  ) {
    return;
  }
  const chosen = chosenMaterial(shown, library.materials, locale);
  const picker = materialOptionsHtml(library.materials, locale, {
    chosen: chosen?.id ?? null,
    ...(chosen && !chosen.material ? { missing: chosen.name } : {}),
    none: text("layers.material"),
  });
  // After a step, each list is written again only where it changed: a move of
  // thousands of objects leaves their rows as they are, which the page would otherwise
  // build anew. Otherwise always, as after a field of a name that replaced a row.
  if (!stepped || picker !== shownPicker) {
    setShownPicker(picker);
    materialSelect.innerHTML = picker;
  }
  materialSelect.dataset.chosen = chosen?.id ?? "";
  // A panel that doesn't show lists its layers without their objects, which may be
  // thousands, and lists them once it shows.
  const shows = !layersPanel.hidden;
  treesWaiting = !shows;
  // The list of another tab takes the place of a name that was being typed in this one.
  const another = layersTab !== shownTab;
  if (another || !layerList.querySelector("input.rename")) {
    // After a step, the rows without the selection, which the drawing that follows marks
    // in them: so a step of a large selection, such as a nudge, finds the rows the same.
    const rows = layerRows(
      shown,
      text,
      {
        selection: stepped ? [] : selection,
        collapsed: collapsedGroups,
        marks: deviceMarks,
      },
      library.materials,
      shows && treePartsShown,
      modulesHere(),
    );
    if (!stepped || another || rows !== rowsShown()) {
      shownRows = rows;
      drawPanel(layersRedraw, layerList, !another, () => {
        layerList.innerHTML = rows;
      });
      layersTab = shownTab;
      treeWritten += 1;
      placeTreeRests();
    }
  }
}

/**
 * What the list of the layers shows, as written last; the rows
 * null since a part of a tree opened or closed, until a step asks for them.
 */
let shownRows: string | null = "";

/** The document whose rows the list of the layers shows. */
let rowsDocument: Document | undefined;

/**
 * The rows that the list of the layers shows: worked out where a part of a tree opened
 * or closed since they were written, once a step compares them, not each time a part
 * scrolls into view.
 */
function rowsShown(): string {
  if (shownRows === null) {
    shownRows = rowsDocument
      ? layerRows(
          rowsDocument,
          text,
          { selection: [], collapsed: collapsedGroups, marks: deviceMarks },
          library.materials,
          treePartsShown,
          modulesHere(),
        )
      : "";
  }
  return shownRows;
}

/**
 * The parts of the large trees that show in full, by layer: the first of each, and
 * those that scrolled near the view. The others wait as placeholders as high as their
 * rows, so that a drawing of ten thousand objects puts a few hundred rows in the page.
 */
const treePartsOpen = new Map<string, Set<number>>();

const treePartsShown: TreeParts = (layer, part) =>
  part === 0 || (treePartsOpen.get(layer)?.has(part) ?? false);

/** How high a row of the tree is, in pixels of the page, as a placeholder reckons it. */
const TREE_ROW = 26;

/** How far beyond the panel's view a part of a tree shows, and goes again, in pixels. */
const TREE_NEAR = 600;

const treeRests = new IntersectionObserver(
  (entries) => {
    let opened = false;
    for (const entry of entries) {
      if (entry.isIntersecting && entry.target.isConnected) {
        opened = openTreePart(entry.target as HTMLElement) || opened;
      }
    }
    // The selection is marked once for all the parts that came near together.
    if (opened) {
      treeWrittenAgain();
    }
  },
  { root: layersPanel, rootMargin: `${TREE_NEAR}px 0px` },
);

/** Gives each placeholder of the trees its height, and shows its part once it comes near. */
function placeTreeRests() {
  treeRests.disconnect();
  for (const rest of layerList.querySelectorAll<HTMLElement>(".tree-rest")) {
    rest.style.height = `${Number(rest.dataset.rows) * TREE_ROW}px`;
    treeRests.observe(rest);
  }
}

/** The list of the layers as written, with the parts of the trees that show now. */
function treeWrittenAgain() {
  shownRows = null;
  rowsDocument = current;
  treeWritten += 1;
  if (current) {
    markTree(stillThere(current, selection));
  }
}

/** Shows a part of a tree in the place of its placeholder, with its selection marked. */
function openTreePart(rest: HTMLElement): boolean {
  const layerId = rest.closest<HTMLElement>("ul.tree")?.dataset.layer;
  const layer = current?.layers.find((each) => each.id === layerId);
  if (!(current && layer && layerId)) {
    return false;
  }
  const part = Number(rest.dataset.part);
  treeRests.unobserve(rest);
  rest.insertAdjacentHTML(
    "afterend",
    treePartHtml(
      current,
      layer,
      part,
      { selection: [], collapsed: collapsedGroups, marks: deviceMarks },
      text,
    ),
  );
  rest.remove();
  const open = treePartsOpen.get(layerId) ?? new Set<number>();
  open.add(part);
  treePartsOpen.set(layerId, open);
  return true;
}

/**
 * Puts the parts of the trees that scrolled far out of the panel's view back into
 * their placeholders, each as high as it was, so that the page keeps a few hundred
 * rows however far the user scrolls.
 */
function closeFarTreeParts() {
  const view = layersPanel.getBoundingClientRect();
  let closed = false;
  // Where each part lies, all measured before any closes, so that the page lays the
  // panel out once rather than once for each part that it closes.
  const parts = [
    ...layerList.querySelectorAll<HTMLElement>(
      "ul.tree > li[data-part]:not(.tree-rest)",
    ),
  ].flatMap((first) => {
    const part = Number(first.dataset.part);
    if (part === 0) {
      return [];
    }
    // The rows of the part, up to where the next part begins.
    const rows: HTMLElement[] = [first];
    for (
      let next = first.nextElementSibling as HTMLElement | null;
      next && next.dataset.part === undefined;
      next = next.nextElementSibling as HTMLElement | null
    ) {
      rows.push(next);
    }
    const top = first.getBoundingClientRect().top;
    const bottom = (rows.at(-1) as HTMLElement).getBoundingClientRect().bottom;
    return [{ first, part, rows, top, bottom }];
  });
  for (const { first, part, rows, top, bottom } of parts) {
    const layerId = (first.parentElement as HTMLElement).dataset
      .layer as string;
    if (
      bottom < view.top - 2 * TREE_NEAR ||
      top > view.bottom + 2 * TREE_NEAR
    ) {
      const rest = document.createElement("li");
      rest.className = "tree-rest";
      rest.dataset.part = String(part);
      rest.dataset.rows = String(
        rows.reduce(
          (sum, row) =>
            sum +
            (row.classList.contains("members")
              ? row.querySelectorAll(".node").length
              : 1),
          0,
        ),
      );
      rest.setAttribute("aria-hidden", "true");
      rest.style.height = `${bottom - top}px`;
      first.before(rest);
      for (const row of rows) {
        row.remove();
      }
      treePartsOpen.get(layerId)?.delete(part);
      treeRests.observe(rest);
      closed = true;
    }
  }
  if (closed) {
    treeWrittenAgain();
  }
}

let treeScrolled = 0;

layersPanel.addEventListener("scroll", () => {
  cancelAnimationFrame(treeScrolled);
  treeScrolled = requestAnimationFrame(closeFarTreeParts);
});

/** Marks the selection in the tree of the objects, without drawing it again. */
export function markTree(selected: readonly string[]) {
  // The same selection in the same rows is marked already.
  const marked = { written: treeWritten, selected: selected.join(" ") };
  if (
    marked.written === treeMarked.written &&
    marked.selected === treeMarked.selected
  ) {
    return;
  }
  const written = marked.written !== treeMarked.written;
  treeMarked = marked;
  // The first drawing comes before the panel's constant, so it asks the page.
  const tree = document.querySelector("#layers") as HTMLElement;
  // A set, as a tree of thousands of objects asks for each whether it is selected.
  const chosen = new Set(selected);
  // Only a mark that changes is set, so that the rows of a large tree stay as they are.
  const mark = (node: HTMLElement, on: boolean) => {
    if (node.getAttribute("aria-selected") !== String(on)) {
      node.setAttribute("aria-selected", String(on));
    }
  };
  for (const node of tree.querySelectorAll<HTMLElement>(".node[data-object]")) {
    mark(node, chosen.has(node.dataset.object as string));
  }
  const groups = tree.querySelectorAll<HTMLElement>(".node[data-group]");
  if (groups.length > 0 && current) {
    const whole = wholeGroups(current, chosen);
    for (const node of groups) {
      mark(node, whole.has(node.dataset.group as string));
    }
  }
  tendTrees(tree, written);
}

export function layerIdOf(target: EventTarget | null): string | null {
  return (
    (target as HTMLElement | null)?.closest<HTMLElement>("li.layer")?.dataset
      .layer ?? null
  );
}

export function wireLayers(): void {
  followTreeKeys(layerList, {
    open: (rest) => {
      if (openTreePart(rest)) {
        treeWrittenAgain();
      }
    },
  });
  layerList.addEventListener("input", (event) =>
    layersRedraw.typed(event.target),
  );
}

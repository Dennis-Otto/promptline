/**
 * The inspector as it shows what is selected.
 */

import { leanDocument } from "../../../shared/document/check.ts";
import { fitSteps } from "../../../shared/document/fits.ts";
import type { Gradient } from "../../../shared/document/gradient.ts";
import type { Document, Matrix } from "../../../shared/document/model.ts";
import { leastGap } from "../../../shared/document/nest-gap.ts";
import { priceOf } from "../../../shared/document/price.ts";
import type { Settings } from "../../../shared/settings.ts";
import { type FitsState, fitsHtml, fitsPart } from "../../fits-view.ts";
import { type FitWorker, fitter } from "../../fitter.ts";
import { escapeHtml } from "../../html.ts";
import { GROUPS, inspect, inspectorHtml } from "../../inspector.ts";
import { locale, text } from "../../language.ts";
import { testView, withTestView } from "../../material-test-view.ts";
import { PanelRedraw } from "../../panel-redraw.ts";
import { pricedActions } from "../../picture-cost.ts";
import { stillThere } from "../../tools/select.ts";
import type { Box } from "../../tools/shapes.ts";
import { animate, inspector } from "../elements/index.ts";
import { drawPanel, shownPicker } from "../focus/index.ts";
import { capOf, fontFor, fonts, widthOf } from "../fonts/index.ts";
import { pictureJobs } from "../kit/index.ts";
import { selectedPointHtml } from "../marks/index.ts";
import { nesting, painted, sayNested } from "../nesting/index.ts";
import { withPassUi } from "../pass-pictures/index.ts";
import { plateShown } from "../plates/index.ts";
import {
  contourDistance,
  current,
  deviceMarks,
  library,
  measure,
  measuredBox,
  modulesHere,
  nestSpace,
  pendingText,
  pickedCell,
  repeatFields,
  roundRadius,
  selectedStop,
  selection,
  setPendingText,
  setSelectedStop,
  setTypedAhead,
  settings,
  shownTab,
  spacingGap,
  spreadCount,
  typedAhead,
} from "../state/index.ts";

/** The selection that the inspector showed last; a new one fades in. */
let lastInspected = "";

/** The policy of the page allows no style in the markup, so the swatches get theirs here. */
export function paintSwatches(root: ParentNode) {
  for (const swatch of root.querySelectorAll<HTMLElement>(
    ".swatch[data-color]",
  )) {
    swatch.style.backgroundColor = swatch.dataset.color as string;
  }
}

export const inspectorRedraw = new PanelRedraw();

/** The tab and the selection that the inspector shows. */
let inspectorShows = "";

/** Whether a width or a height typed keeps the proportions, as the chain in the width says. */
export let keepRatio = false;
export function setKeepRatio(value: typeof keepRatio): void {
  keepRatio = value;
}

/** How many pieces the price in the inspector is reckoned for. */
export let quantity = 1;
export function setQuantity(value: typeof quantity): void {
  quantity = value;
}

/** What the hidden inspector showed without its price, which it shows once it shows. */
export let priceWaiting: {
  shown: Document;
  selected: readonly string[];
} | null = null;

/** The price of each document as reckoned last, with the settings and the quantity it is of. */
const prices = new WeakMap<
  Document,
  { settings: Settings; quantity: number; price: ReturnType<typeof priceOf> }
>();

/**
 * The price of the job of a document, reckoned once for it: the inspector shows again
 * for each frame of a marquee, a hover or a sheet over the same document, and for a
 * tab chosen again, and the price takes each step of each device of each plate.
 */
function priceNow(shown: Document) {
  const kept = prices.get(shown);
  if (kept?.settings === settings && kept.quantity === quantity) {
    return kept.price;
  }
  const price = priceOf(shown, settings, quantity);
  prices.set(shown, { settings, quantity, price });
  return price;
}

export function showInspector(shown: Document, selected: readonly string[]) {
  // With nothing selected, the time of the job and the order of the cuts wait while the
  // chat hides the inspector, as the price does.
  const resting = selected.length === 0 && inspector.hidden;
  const inspection = withTestView(
    pricedActions(
      inspect(
        shown,
        selected,
        measure,
        locale,
        contourDistance,
        repeatFields,
        spacingGap,
        roundRadius,
        widthOf,
        settings.machines,
        capOf,
        plateShown,
        !resting,
        (family) => fonts.get(family) ?? null,
      ),
      settings.pictureModel,
      text,
    ),
    testView(
      shown,
      selected,
      pickedCell,
      library.materials,
      locale,
      modulesHere(),
    ),
  );
  // The font of a selected text is read now, for its changes to come.
  if (inspection.font) {
    void fontFor(inspection.font);
  }
  // A selected picture is likely engraved, cropped or traced next: the worker of the
  // pictures loads CanvasKit meanwhile.
  if (selected.some((id) => shown.objects[id]?.kind === "image")) {
    pictureJobs.warm();
  }
  // A marker of a gradient that is gone is no longer selected.
  const stops = inspection.gradient?.value?.stops.length ?? 0;
  if (selectedStop !== null && selectedStop >= stops) {
    setSelectedStop(null);
  }
  // With nothing selected, the price of the job by the rates of the settings, once the
  // inspector shows: the chat, where an agent makes its steps, hides it, and the price
  // of a traced picture at 10,000 objects took each step 0.3 s.
  const priced = selected.length === 0 && inspection !== null;
  priceWaiting = priced && inspector.hidden ? { shown, selected } : null;
  const price = priced && !inspector.hidden ? priceNow(shown) : null;
  // One part selected: how many more of it fit, as counted so far.
  const fits = fitsState(shown, selected);
  // A box beside an action, such as Turn parts, stays as the user ticked it while the
  // inspector draws anew, as a nesting ended with Escape or a step of the drawing has it.
  const ticked = new Set(
    [
      ...inspector.querySelectorAll<HTMLInputElement>(
        ".action-check input:checked",
      ),
    ].map((input) => input.dataset.act),
  );
  const html =
    selectedPointHtml(shown) +
    inspectorHtml(
      withPassUi({
        ...inspection,
        spread: spreadCount,
        ...(price
          ? { price, currency: settings.currency }
          : fits
            ? { fits }
            : {}),
        ...(selected.length === 0
          ? {
              // Beside its name, the line without a material says to choose one.
              materials: shownPicker.replace(
                `>${escapeHtml(text("layers.material"))}<`,
                `>${escapeHtml(text("inspector.chooseMaterial"))}<`,
              ),
            }
          : {}),
        // Beside the button that nests, the space that it keeps.
        ...(inspection.actions?.some((action) => action.act === "nest")
          ? { nest: { space: nestSpace, least: leastGap(shown, selected) } }
          : {}),
      }),
      locale,
      selectedStop,
      keepRatio,
      openGroups(),
      deviceMarks,
    );
  const inspected = selected.join(" ");
  const shows = `${shownTab} ${inspected}`;
  drawPanel(inspectorRedraw, inspector, shows === inspectorShows, () => {
    inspector.innerHTML = html;
  });
  inspectorShows = shows;
  // What is selected anew fades in; a change of the same selection doesn't move.
  if (inspected !== lastInspected) {
    lastInspected = inspected;
    animate(inspector, "refresh");
  }
  for (const input of inspector.querySelectorAll<HTMLInputElement>(
    ".action-check input",
  )) {
    input.checked = ticked.has(input.dataset.act);
  }
  sayNested(inspected);
  paintSwatches(inspector);
  paintGradient(inspector);
  // A text just written: its words, selected to type over. What was typed before the
  // field came goes in as though typed there, and Enter or Escape then leave it.
  if (pendingText && shown.objects[pendingText]) {
    setPendingText(null);
    const ahead = typedAhead;
    setTypedAhead(null);
    const words =
      inspector.querySelector<HTMLInputElement>('input[name="text"]');
    words?.focus();
    words?.select();
    if (words && ahead?.words != null) {
      document.execCommand(
        ahead.words === "" ? "delete" : "insertText",
        false,
        ahead.words,
      );
    }
    if (ahead?.leave) {
      words?.blur();
    }
  }
}

/**
 * The count of how many more of the selected part fit: the document and the part it
 * counts on, its count so far, and the step that places the copies once it ends.
 */
export let fitting: {
  readonly document: Document;
  readonly part: readonly string[];
  readonly key: string;
  count: number;
  done: boolean;
  capped: boolean;
  /** Where each copy lies, once the count ended; null for a part without a size. */
  matrices: readonly Matrix[] | null;
} | null = null;

// The counts of how many more fit, by a worker off the page, which a large part kept
// the window still for seconds by.
const countFits = fitter(() => new Worker("fits.js") as unknown as FitWorker);

/** The boxes of the texts not yet outlined, as the canvas measures them, for the count off the page. */
function unlinedBoxes(document: Document): Record<string, Box | null> {
  const boxes: Record<string, Box | null> = {};
  for (const object of Object.values(document.objects)) {
    if (object.kind === "text" && !object.d) {
      boxes[object.id] = measuredBox(object);
    }
  }
  return boxes;
}

/**
 * How many more of the selected part fit, as counted so far; a count of a new part
 * or a changed document starts, a few copies a frame, so that the window stays
 * responsive. Null where the selection is no part, or the canvas shows a search.
 */
function fitsState(
  shown: Document,
  selected: readonly string[],
): FitsState | null {
  const part = shown === current && !nesting ? fitsPart(shown, selected) : null;
  if (!part) {
    fitting = null;
    return null;
  }
  const key = part.join(" ");
  if (!(fitting && fitting.document === shown && fitting.key === key)) {
    startFitting(shown, part, key);
  }
  const job = fitting as NonNullable<typeof fitting>;
  return { count: job.count, done: job.done, capped: job.capped };
}

/** How long the steps rest before the count of how many more fit begins, in ms. */
const FITS_LATER = 250;

function startFitting(start: Document, part: string[], key: string) {
  const job: NonNullable<typeof fitting> = {
    document: start,
    part,
    key,
    count: 0,
    done: false,
    capped: false,
    matrices: null,
  };
  fitting = job;
  const shown = () => {
    const row = inspector.querySelector("[data-fits]");
    if (row) {
      row.outerHTML = fitsHtml(job, locale);
    }
  };
  // The count begins once the steps rest a moment: the worker takes a copy of the
  // whole drawing, a tenth of a second at 10,000 objects, which each step of a drag,
  // a nudge or an agent would pay otherwise.
  setTimeout(() => {
    if (fitting !== job) {
      return;
    }
    void countFits(
      { document: leanDocument(start), ids: part, boxes: unlinedBoxes(start) },
      (count) => {
        if (fitting === job) {
          job.count = count;
          shown();
        }
      },
    ).then((made) => {
      if (fitting !== job) {
        return;
      }
      if (!made) {
        fitOnPage(job);
        return;
      }
      job.count = made.count;
      job.capped = made.capped;
      job.matrices = made.matrices;
      job.done = true;
      shown();
    });
  }, FITS_LATER);
}

/** The count on the page, a few copies a frame, where no worker counts. */
function fitOnPage(job: NonNullable<typeof fitting>) {
  const steps = fitSteps(job.document, job.part, measuredBox);
  void (async () => {
    while (!job.done) {
      await painted();
      if (fitting !== job) {
        return;
      }
      // Copies for about a frame, then the row says how many so far.
      const until = performance.now() + 12;
      let next = steps.next();
      while (!next.done && performance.now() < until) {
        job.count = next.value.count;
        next = steps.next();
      }
      if (next.done) {
        job.matrices = next.value?.matrices ?? null;
        job.count = next.value?.count ?? 0;
        job.capped = next.value?.capped ?? false;
        job.done = true;
      } else {
        job.count = next.value.count;
      }
      const row = inspector.querySelector("[data-fits]");
      if (row) {
        row.outerHTML = fitsHtml(job, locale);
      }
    }
  })();
}

// The groups of the inspector that are open, as they were left, also after a restart:
// a convenience of this computer, which works without it, all of them closed.
export const GROUPS_KEY = "promptline.inspector.open";

export function openGroups(): ReadonlySet<string> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(GROUPS_KEY) ?? "[]");
    return new Set(
      Array.isArray(kept)
        ? kept.filter((each) => (GROUPS as readonly unknown[]).includes(each))
        : [],
    );
  } catch {
    return new Set();
  }
}

// The gradient of the selected shape: its kind, its markers, which a click selects
// and a drag moves, and the bar, where a click adds a colour.
/** The gradient of the one selected shape, or null. */
export function shownGradient(): Gradient | null {
  const ids = current ? stillThere(current, selection) : [];
  const only =
    ids.length === 1 && current ? current.objects[ids[0] as string] : null;
  return only?.style.gradient ?? null;
}

/** Paints the bar and the markers, whose colours the policy of the page keeps out of the markup. */
function paintGradient(root: ParentNode) {
  const bar = root.querySelector<HTMLElement>(".gradient-bar");
  if (bar) {
    bar.style.background = `linear-gradient(90deg, ${bar.dataset.colors})`;
  }
  for (const stop of root.querySelectorAll<HTMLElement>(".stop")) {
    stop.style.left = `${Number(stop.dataset.offset) * 100}%`;
    stop.style.backgroundColor = stop.dataset.color as string;
  }
}

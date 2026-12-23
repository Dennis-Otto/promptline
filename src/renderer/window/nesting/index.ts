/**
 * A nesting that runs, and the way that it tries now.
 */

import { X } from "lucide";
import { platesOf } from "../../../shared/document/plates.ts";
import type { NestLook } from "../../../shared/nest-look.ts";
import { escapeHtml } from "../../html.ts";
import { readNestSpace } from "../../inspector.ts";
import { locale, text } from "../../language.ts";
import { iconSvg } from "../../layers.ts";
import { nestLookText } from "../../page.ts";
import { stillThere } from "../../tools/select.ts";
import { announcer, canvas, inspector, messages } from "../elements/index.ts";
import { current, nestSpace, selection } from "../state/index.ts";

/** Whether the window nests the selection now, which a second click then leaves be. */
export let nesting = false;

/**
 * What the last nesting of the window said, on its button, of the selection that it
 * nested: the inspector draws anew as the drawing changes, and the button keeps it
 * until the selection changes or a nesting starts again.
 */
let nested: { readonly selected: string; readonly said: string } | null = null;

/** Puts on the button of the nesting what the last one said, of this selection only. */
export function sayNested(selected: string) {
  if (nested && nested.selected !== selected) {
    nested = null;
  }
  if (nested) {
    inspector
      .querySelector('[data-act="nest"]')
      ?.setAttribute("title", nested.said);
  }
}

// Whether a detail photo of the X1 grows on the canvas, and whether its sheet closed for
// it, which comes back with what it found.
export let mosaicGrowing = false;
export function setMosaicGrowing(value: typeof mosaicGrowing): void {
  mosaicGrowing = value;
}

export let sheetAfterMosaic = false;
export function setSheetAfterMosaic(value: typeof sheetAfterMosaic): void {
  sheetAfterMosaic = value;
}

/** Ends what the bar above the canvas shows: a nesting or a series, or a detail photo. */
export function stopLook(): Promise<unknown> {
  return mosaicGrowing
    ? window.app.laser.cancelMosaic()
    : window.app.nestCancel();
}

/**
 * Nests the selection by its shapes beside the main process, which shows each way that
 * it tries on the canvas (onNestProgress) and makes the best one step; the button then
 * says what didn't fit, or onto how many plates it went.
 */
export async function nestLive(turn: boolean, sheet = false) {
  if (nesting || !current) {
    return;
  }
  // A space that is no number has its field marked, and nothing moves.
  const space = readNestSpace(nestSpace);
  if (typeof space === "string") {
    inspector
      .querySelector<HTMLInputElement>(`input[name="nest-${space}"]`)
      ?.focus();
    return;
  }
  nesting = true;
  nested = null;
  const start = current;
  const selected = selection.join(" ");
  try {
    const made = await window.app.nest(
      stillThere(start, selection),
      turn,
      sheet,
      space,
    );
    const stayed = made
      ? [
          made.left > 0 ? text("inspector.nestLeft", { count: made.left }) : "",
          made.kept > 0 ? text("inspector.nestKept", { count: made.kept }) : "",
        ]
          .filter(Boolean)
          .join(" ")
      : "";
    const said =
      stayed ||
      (made && made.plates !== platesOf(start)
        ? made.plates > 1
          ? text("plates.nested", { plates: made.plates })
          : text("plates.nestedOne")
        : null);
    if (said) {
      nested = { selected, said };
      sayNested(selection.join(" "));
    }
  } finally {
    nesting = false;
  }
}

/** Once the window painted what it shows now, so that a search can go on. */
export function painted(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => setTimeout(resolve, 0)),
  );
}

/**
 * Shows above the canvas what a nesting tries now, with a ring that turns, and for
 * one of an agent the same in the row of its tool in the chat; null hides both.
 */
export function showNestLook(look: NestLook | null, chat = true) {
  let bar = document.querySelector<HTMLElement>("#nest-look");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "nest-look";
    bar.innerHTML = `<span class="ring" aria-hidden="true"></span><span class="title"></span><span class="try"></span><button type="button" class="nest-stop" data-tip="${escapeHtml(text("nest.look.stop"))}" aria-label="${escapeHtml(text("nest.look.stop"))}">${iconSvg(X).replace('width="24" height="24"', 'width="12" height="12"')}</button>`;
    (bar.querySelector(".nest-stop") as HTMLElement).addEventListener(
      "click",
      () => void stopLook(),
    );
    canvas.parentElement?.append(bar);
  }
  const words = look ? nestLookText(look, locale, text) : null;
  bar.hidden = words === null;
  // What it does, once: the tries that it counts are for the eye.
  announcer.bar(bar.id, words?.title ?? null);
  // Only a nesting, a series or a detail photo can be ended; a search for a size ends
  // with its tool.
  const stop = bar.querySelector(".nest-stop") as HTMLElement;
  stop.hidden = !(
    look?.kind === "nesting" ||
    look?.kind === "series" ||
    look?.kind === "mosaic"
  );
  const tip = text(
    look?.kind === "mosaic" ? "mosaic.look.stop" : "nest.look.stop",
  );
  stop.dataset.tip = tip;
  stop.setAttribute("aria-label", tip);
  (bar.querySelector(".title") as HTMLElement).textContent = words?.title ?? "";
  (bar.querySelector(".try") as HTMLElement).textContent = words?.detail ?? "";
  const running = messages.querySelectorAll<HTMLElement>(
    ".tool[data-call]:not([data-ok])",
  );
  const row = chat ? running[running.length - 1] : undefined;
  if (row) {
    let detail = row.querySelector<HTMLElement>(".tool-detail");
    if (!detail) {
      detail = document.createElement("span");
      detail.className = "tool-detail";
      row.append(detail);
    }
    detail.hidden = words === null;
    detail.textContent = words?.detail ?? "";
  }
}

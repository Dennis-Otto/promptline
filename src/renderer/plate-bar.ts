/**
 * The plates of the drawing in the status bar: a button for each plate, with how many
 * parts lie on it and how long the laser runs it, which shows it and makes it the one
 * that xTool Studio opens; a button beside each empty plate that takes it away; and one
 * that adds a plate. Many plates scroll in a track of their own, by the wheel or the
 * arrows at its ends, while the button that adds one stays in sight; a double click on
 * a plate names it. Above the canvas, the number and the name of each plate over its
 * corner, which a click makes the plate shown and a double click names too. As plain functions, so that the tests run them without a page.
 */
import { spokenTime } from "../shared/document/job.ts";
import { isO1, MACHINES } from "../shared/document/machines.ts";
import {
  type Document,
  MAX_PLATE_NAME,
  plateArtboard,
} from "../shared/document/model.ts";
import {
  type PlateSummary,
  plateLeft,
  plateTop,
} from "../shared/document/plates.ts";
import {
  type Locale,
  type MessageKey,
  plateTitle,
  textOf,
} from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** What lies on a plate, in words: how many parts and how long a laser runs them, or that it is empty. */
export function plateWhat(plate: PlateSummary, locale: Locale): string {
  const text = textOf(locale);
  if (plate.objects === 0) {
    return text("plates.empty");
  }
  return plate.seconds === null
    ? text("plates.parts", { count: plate.objects })
    : text("plates.summary", {
        count: plate.objects,
        time: spokenTime(plate.seconds),
      });
}

/**
 * The buttons of the plates in a track that scrolls, the one shown pressed, with an
 * arrow at each end of the track that the page shows where the plates don't fit, and
 * the one that adds a plate after it; where the drawing takes one plate, only that one,
 * with a word beside its plus.
 */
export function plateBarHtml(
  plates: readonly PlateSummary[],
  shown: number,
  locale: Locale,
): string {
  const text = textOf(locale);
  const add = `<button type="button" class="plate-add" data-plate-add aria-label="${escapeHtml(text("plates.add"))}" title="${escapeHtml(text("plates.add"))}"><b class="plate-plus" aria-hidden="true">+</b>${plates.length <= 1 ? `<span class="word">${escapeHtml(text("plates.addShort"))}</span>` : ""}</button>`;
  if (plates.length <= 1) {
    return add;
  }
  // The machine of each plate where they differ, and the side of a plate of two sides.
  const machines = new Set(plates.map((plate) => plate.machine ?? ""));
  const buttons = plates.map((plate) => {
    const name = plateTitle(text, plate.at, plate.name);
    const machine = MACHINES.find((each) => each.id === plate.machine);
    const what = [
      plateWhat(plate, locale),
      ...(machines.size > 1 && machine
        ? [
            isO1(machine.id)
              ? text(`machine.${machine.id}` as MessageKey)
              : machine.name.replace(/^xTool /, ""),
          ]
        : []),
      ...(plate.side
        ? [text(plate.side === "front" ? "plates.front" : "plates.back")]
        : []),
    ].join(" · ");
    const hint = text("plates.show", { at: plate.at + 1, what });
    const button = `<button type="button" class="plate" data-plate="${plate.at}" aria-pressed="${plate.at === shown}" title="${escapeHtml(hint)}"><b>${escapeHtml(name)}</b><span>${escapeHtml(what)}</span></button>`;
    const remove =
      plate.objects === 0
        ? `<button type="button" class="plate-remove" data-plate-remove="${plate.at}" aria-label="${escapeHtml(text("plates.remove", { at: plate.at + 1 }))}" title="${escapeHtml(text("plates.remove", { at: plate.at + 1 }))}">×</button>`
        : "";
    return button + remove;
  });
  const arrow = (by: -1 | 1) => {
    const label = escapeHtml(text(by < 0 ? "plates.earlier" : "plates.later"));
    return `<button type="button" class="plate-scroll" data-plate-scroll="${by}" aria-label="${label}" title="${label}">${by < 0 ? "‹" : "›"}</button>`;
  };
  return `${arrow(-1)}<div class="plate-track">${buttons.join("")}</div>${arrow(1)}${add}`;
}

/**
 * Whether the plates are more than their track shows, and whether more lie before
 * and after what it shows, from where it is scrolled to: half a pixel of rounding is
 * none.
 */
export function plateEdges(
  scrolled: number,
  shown: number,
  whole: number,
): {
  readonly more: boolean;
  readonly before: boolean;
  readonly after: boolean;
} {
  return {
    more: whole - shown > 0.5,
    before: scrolled > 0.5,
    after: whole - shown - scrolled > 0.5,
  };
}

/**
 * How far a turn of the wheel scrolls the plates sideways: as far as it turns, up or
 * down for a mouse, or sideways for a trackpad, whichever is more; 0 for none.
 */
export function wheelAcross(deltaX: number, deltaY: number): number {
  return Math.abs(deltaY) > Math.abs(deltaX) ? deltaY : deltaX;
}

/**
 * The numbers and names of the plates above the canvas, as buttons: a click makes the
 * plate the one shown, a double click names it; none where the drawing takes one plate.
 * Out of the order of the keyboard, as the bar of the plates does the same by it.
 */
export function plateTagsHtml(
  plates: number,
  locale: Locale,
  names: readonly string[] = [],
): string {
  const text = textOf(locale);
  return plates <= 1
    ? ""
    : Array.from({ length: plates }, (_, at) => {
        const hint = escapeHtml(text("plates.tag", { at: at + 1 }));
        return `<button type="button" class="plate-tag" data-plate="${at}" tabindex="-1" aria-pressed="false" title="${hint}"><span>${escapeHtml(plateTitle(text, at, names[at]))}</span></button>`;
      }).join("");
}

/** The field that names a plate in place of its button, with the name that it has. */
export function plateNameFieldHtml(
  at: number,
  name: string,
  locale: Locale,
): string {
  const text = textOf(locale);
  return `<input type="text" class="plate-name" data-plate-name="${at}" value="${escapeHtml(name)}" maxlength="${MAX_PLATE_NAME}" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(text("plates.rename", { at: at + 1 }))}" placeholder="${escapeHtml(text("plates.namePlaceholder", { at: at + 1 }))}">`;
}

/** Where the name of a plate stands, in mm: over the top left corner of the plate. */
export function plateTagAt(document: Document, at: number): [number, number] {
  return [plateLeft(document, at), plateTop(document, at)];
}

/** The box of a plate on the canvas, in mm, which the view fits when it is shown. */
export function plateBox(
  document: Document,
  at: number,
): { x: number; y: number; width: number; height: number } {
  return {
    x: plateLeft(document, at),
    y: plateTop(document, at),
    width: plateArtboard(document, at).width,
    height: plateArtboard(document, at).height,
  };
}

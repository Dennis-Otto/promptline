/**
 * How many more of the selection fit, as the inspector says it: a count that grows
 * while the window counts, such as "7× more fit", and the button that places the
 * copies as one step. The part is one object, or one group as a whole. Plain
 * functions, so that the tests run them without a page.
 */
import type { Document, Id } from "../shared/document/model.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** The count so far, whether it has ended, and whether it stopped at its most. */
export interface FitsState {
  readonly count: number;
  readonly done: boolean;
  readonly capped: boolean;
}

/**
 * The part whose copies are counted: the one object selected, or the objects of the
 * one group whose every object the selection holds; null for any other selection, or
 * one that only helps to draw or lies on a hidden layer.
 */
export function fitsPart(
  document: Document,
  selection: readonly Id[],
): Id[] | null {
  const objects = selection.flatMap((id) => {
    const object = document.objects[id];
    return object ? [object] : [];
  });
  const first = objects[0];
  if (!first) {
    return null;
  }
  const hidden = document.layers.some(
    (layer) =>
      !layer.visible &&
      objects.some((object) => layer.objects.includes(object.id)),
  );
  if (hidden || objects.some((object) => object.helper)) {
    return null;
  }
  if (objects.length === 1) {
    return [first.id];
  }
  const group = first.group;
  const members = Object.values(document.objects).filter(
    (object) => group && object.group === group,
  );
  return group &&
    objects.every((object) => object.group === group) &&
    members.length === objects.length
    ? objects.map((object) => object.id)
    : null;
}

/** The row of the inspector: the count, or that it counts, and the button that places them. */
export function fitsHtml(state: FitsState, locale: Locale = "en"): string {
  const text = textOf(locale);
  const words = !state.done
    ? state.count > 0
      ? `${text("fits.count", { count: state.count })} …`
      : text("fits.counting")
    : state.count === 0
      ? text("fits.none")
      : text(state.capped ? "fits.capped" : "fits.count", {
          count: state.count,
        });
  const ready = state.done && state.count > 0;
  return (
    `<div class="fits" data-fits title="${escapeHtml(text("fits.hint"))}">` +
    `<span class="fits-count" role="status">${escapeHtml(words)}</span>` +
    `<button type="button" data-act="fits:place"${ready ? "" : " disabled"}>${escapeHtml(text("fits.place"))}</button></div>`
  );
}

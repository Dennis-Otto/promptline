/**
 * The editor of a gradient in the inspector: none, linear or radial; a bar with a
 * marker for each colour, which a click selects and a drag moves, and where a click
 * on the bar adds a colour; the angle of a linear one; and a button that turns it
 * round. Each change is one step of the history. As plain functions, so that the
 * tests run them without a page.
 */
import {
  colorAt,
  type Gradient,
  MAX_STOPS,
  sortedStops,
} from "../shared/document/gradient.ts";
import type { Document, DrawObject, Id } from "../shared/document/model.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import type { Edit } from "./tools/shapes.ts";

/** Offsets of stops to a thousandth, so that a drag leaves no dust. */
function tidy(offset: number): number {
  return Math.round(Math.min(1, Math.max(0, offset)) * 1000) / 1000;
}

/** A gradient that starts from the fill: its colour to white, left to right. */
export function startGradient(
  kind: Gradient["kind"],
  fill: string | null,
): Gradient {
  return {
    kind,
    angle: 0,
    stops: [
      { offset: 0, color: fill ?? "#000000" },
      { offset: 1, color: "#ffffff" },
    ],
  };
}

/** The gradient with a stop added at the offset, in the colour that is there; and its index. */
export function withStopAt(
  gradient: Gradient,
  offset: number,
): { gradient: Gradient; index: number } {
  const stops = sortedStops(gradient);
  if (stops.length >= MAX_STOPS) {
    return { gradient: { ...gradient, stops }, index: -1 };
  }
  const at = tidy(offset);
  const added = { offset: at, color: colorAt(gradient, at) };
  const next = sortedStops({ ...gradient, stops: [...stops, added] });
  return { gradient: { ...gradient, stops: next }, index: next.indexOf(added) };
}

/** The gradient with a stop moved to an offset; its stops stay sorted, and the index follows. */
export function movedStop(
  gradient: Gradient,
  index: number,
  offset: number,
): { gradient: Gradient; index: number } {
  const stops = sortedStops(gradient);
  const moved = {
    ...(stops[index] as Gradient["stops"][number]),
    offset: tidy(offset),
  };
  const next = sortedStops({
    ...gradient,
    stops: stops.map((stop, at) => (at === index ? moved : stop)),
  });
  return { gradient: { ...gradient, stops: next }, index: next.indexOf(moved) };
}

/**
 * How far a key moves the stop that has the focus: by a hundredth of the bar with the
 * arrows, by a tenth with Shift; null for another key.
 */
export function stopStep(key: string, shift: boolean): number | null {
  const step = shift ? 0.1 : 0.01;
  return key === "ArrowLeft" || key === "ArrowDown"
    ? -step
    : key === "ArrowRight" || key === "ArrowUp"
      ? step
      : null;
}

/** The gradient without a stop; null where it would keep fewer than two. */
export function withoutStop(
  gradient: Gradient,
  index: number,
): Gradient | null {
  const stops = sortedStops(gradient);
  if (stops.length <= 2) {
    return null;
  }
  return { ...gradient, stops: stops.filter((_, at) => at !== index) };
}

/** The gradient turned round: the last colour first. */
export function reversed(gradient: Gradient): Gradient {
  return {
    ...gradient,
    stops: sortedStops(gradient)
      .map((stop) => ({ ...stop, offset: tidy(1 - stop.offset) }))
      .reverse(),
  };
}

/** The gradient with a stop in another colour. */
export function recolored(
  gradient: Gradient,
  index: number,
  color: string,
): Gradient {
  return {
    ...gradient,
    stops: sortedStops(gradient).map((stop, at) =>
      at === index ? { ...stop, color } : stop,
    ),
  };
}

/**
 * The step that gives the objects a gradient, or takes it away with null: the fill
 * keeps the colour of the first stop, for what knows only colours. Null where
 * nothing changes.
 */
export function gradientEdit(
  document: Document,
  ids: readonly Id[],
  gradient: Gradient | null,
): Edit | null {
  const changed = ids.filter(
    (id) =>
      JSON.stringify(
        (document.objects[id] as DrawObject).style.gradient ?? null,
      ) !== JSON.stringify(gradient),
  );
  if (changed.length === 0) {
    return null;
  }
  return {
    label: gradient ? "Change the gradient" : "Remove the gradient",
    operations: changed.map((id) => {
      const style = (document.objects[id] as DrawObject).style;
      return {
        type: "update-object",
        id,
        patch: {
          style: {
            ...style,
            fill: gradient
              ? (sortedStops(gradient)[0]?.color as string)
              : style.fill,
            gradient,
          },
        },
      };
    }),
  };
}

/** The colours of the bar of a gradient as CSS takes them, each at its place, from the left. */
export function barColors(gradient: Gradient): string {
  return sortedStops(gradient)
    .map(
      (stop) =>
        `${stop.color} ${formatNumber("en", String(stop.offset * 100))}%`,
    )
    .join(",");
}

/**
 * The editor as HTML: the kind, and with a gradient its bar, a marker for each stop,
 * the angle of a linear one, and the buttons for the selected stop. The page paints
 * the colours from data-colors and data-color, as its policy forbids inline styles.
 */
export function gradientEditorHtml(
  gradient: Gradient | null,
  selected: number | null,
  locale: Locale = "en",
): string {
  // Without a gradient, the picker of the fill begins one.
  if (!gradient) {
    return "";
  }
  const text = textOf(locale);
  const kind = gradient.kind;
  const kinds = (["none", "linear", "radial"] as const)
    .map(
      (each) =>
        `<button type="button" data-act="gradient:${each}" aria-pressed="${each === kind}">${escapeHtml(text(`gradient.${each}`))}</button>`,
    )
    .join("");
  const head =
    `<div class="gradient"><span class="title">${escapeHtml(text("gradient.title"))}</span>` +
    `<div class="gradient-kind" role="group" aria-label="${escapeHtml(text("gradient.title"))}">${kinds}</div>`;
  const stops = sortedStops(gradient);
  const colors = barColors(gradient);
  const markers = stops
    .map(
      (stop, index) =>
        `<button type="button" class="stop" data-stop="${index}" data-offset="${stop.offset}" data-color="${stop.color}" aria-pressed="${index === selected}" aria-label="${escapeHtml(text("gradient.stop", { color: stop.color, offset: formatNumber(locale, String(Math.round(stop.offset * 100))) }))}"></button>`,
    )
    .join("");
  const chosen = selected === null ? undefined : stops[selected];
  const angle =
    gradient.kind === "linear"
      ? `<label class="field field-deg"><span class="label">${escapeHtml(text("field.rotation"))}</span>` +
        `<input name="gradientAngle" value="${escapeHtml(formatNumber(locale, String(gradient.angle)))}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">°</span></label>`
      : "";
  const stopTools = chosen
    ? `<button type="button" class="swatch" data-pick="stop" data-color="${chosen.color}" aria-label="${escapeHtml(text("gradient.color"))}" aria-haspopup="dialog"></button>` +
      `<button type="button" data-act="gradient:remove"${stops.length <= 2 ? " disabled" : ""}>${escapeHtml(text("gradient.remove"))}</button>`
    : "";
  return (
    head +
    `<div class="gradient-bar" data-colors="${escapeHtml(colors)}">${markers}</div>` +
    `<div class="gradient-tools">${angle}<button type="button" data-act="gradient:reverse">${escapeHtml(text("gradient.reverse"))}</button>${stopTools}</div>` +
    `<p class="hint">${escapeHtml(text("gradient.hint"))}</p></div>`
  );
}

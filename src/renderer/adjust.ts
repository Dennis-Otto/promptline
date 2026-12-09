/**
 * The adjustments of an engraved picture in the inspector: a slider for its
 * brightness, its contrast, its gamma and how much it is sharpened, and one for the
 * threshold where that is its mode, each with its number beside it to type, and Reset,
 * which takes the adjustments back to what changes nothing. They stay on the picture,
 * which keeps itself as it came, so that any of them changes again later. Plain
 * functions, so that the tests run them without a page.
 */
import {
  ADJUSTMENTS,
  adjusts,
  type Raster,
} from "../shared/document/dither.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** The numbers of a raster that the inspector shows as sliders, in their order. */
export const SLIDER_KEYS = ["threshold", ...ADJUSTMENTS] as const;
export type SliderKey = (typeof SLIDER_KEYS)[number];

/**
 * Where each slider runs, and by which step. Gamma's runs by tenths of a tenfold, so
 * that 0.1 lies at its left end, 1 in its middle and 10 at its right end.
 */
export const SLIDERS: Readonly<
  Record<SliderKey, { min: number; max: number; step: number }>
> = {
  threshold: { min: 0, max: 255, step: 1 },
  brightness: { min: -100, max: 100, step: 1 },
  contrast: { min: -100, max: 100, step: 1 },
  gamma: { min: -100, max: 100, step: 1 },
  sharpen: { min: 0, max: 3, step: 0.1 },
};

/** Where a slider stands for a value. */
export function sliderOf(key: SliderKey, value: number): number {
  return key === "gamma" ? Math.round(100 * Math.log10(value)) : value;
}

/** The value that a slider stands for where it stands, gamma to two decimals. */
export function valueOfSlider(key: SliderKey, position: number): number {
  return key === "gamma"
    ? Math.round(10 ** (position / 100) * 100) / 100
    : key === "sharpen"
      ? Math.round(position * 10) / 10
      : position;
}

/** The sliders of an engraved picture: their values, and whether Reset has something to take back. */
export interface Adjust {
  readonly values: Readonly<Partial<Record<SliderKey, number>>>;
  readonly reset: boolean;
}

/** The sliders of a raster: the threshold where that is its mode, and its adjustments. */
export function adjustOf(raster: Raster): Adjust {
  return {
    values: {
      ...(raster.mode === "threshold"
        ? { threshold: raster.threshold ?? 128 }
        : {}),
      brightness: raster.brightness ?? 0,
      contrast: raster.contrast ?? 0,
      gamma: raster.gamma ?? 1,
      sharpen: raster.sharpen ?? 0,
    },
    reset: adjusts(raster),
  };
}

/** The name of the slider of a key, which the page tells from the field of its number. */
export function sliderName(key: SliderKey): string {
  return `adjust-${key}`;
}

/** The key of a slider by its name; null for another input. */
export function sliderKey(name: string): SliderKey | null {
  const key = name.slice("adjust-".length) as SliderKey;
  return name.startsWith("adjust-") && SLIDER_KEYS.includes(key) ? key : null;
}

/** The sliders as HTML, each with its number to type, and the button Reset. */
export function adjustHtml(adjust: Adjust, locale: Locale = "en"): string {
  const text = textOf(locale);
  const rows = SLIDER_KEYS.filter((key) => adjust.values[key] !== undefined)
    .map((key) => {
      const value = adjust.values[key] as number;
      const { min, max, step } = SLIDERS[key];
      const label = escapeHtml(text(`field.${key}`));
      return (
        `<label class="field adjust-field"><span class="label" title="${label}">${label}</span>` +
        `<input type="range" name="${sliderName(key)}" min="${min}" max="${max}" step="${step}" value="${sliderOf(key, value)}" aria-label="${label}">` +
        `<input name="${key}" value="${escapeHtml(formatNumber(locale, String(value)))}" spellcheck="false" autocomplete="off" inputmode="decimal" aria-label="${label}"></label>`
      );
    })
    .join("");
  return (
    `<div class="adjust"><span class="title">${escapeHtml(text("adjust.title"))}</span>${rows}` +
    `<div class="actions"><button type="button" data-act="raster:reset" title="${escapeHtml(text("hint.rasterReset"))}"${adjust.reset ? "" : " disabled"}>${escapeHtml(text("adjust.reset"))}</button></div></div>`
  );
}

/**
 * The values of a laser in words, as the sheet of the materials, a preset, a run of an
 * order and a result of a material say them: "30 %, 200 µs, 300 DPI, 1×". Plain
 * functions, so that the window and the main process say them alike.
 */
import { type Locale, textOf } from "../i18n.ts";
import {
  type Laser,
  type LaserField,
  type LaserModule,
  laserFields,
} from "./materials.ts";
import type { Process } from "./model.ts";

const VALUE_UNITS: Readonly<Record<Exclude<LaserField, "beam">, string>> = {
  power: " %",
  speed: " mm/s",
  passes: "×",
  lines: "/cm",
  dpi: " DPI",
  dot: " µs",
};

/** A number to a thousandth, with the decimal mark of the language. */
export function valueText(value: number, locale: Locale): string {
  const shown = String(Math.round(value * 1000) / 1000);
  return locale === "de" ? shown.replace(".", ",") : shown;
}

/**
 * What a laser does for a process, in words: the values that the panel of its module
 * shows, such as "30 %, 200 µs, 300 DPI, 1×" for a picture on the diode.
 */
export function laserText(
  laser: Laser,
  process: Process,
  module: LaserModule,
  locale: Locale,
): string {
  return laserFields(process, module, laser.beam)
    .flatMap((field) => {
      if (field === "beam") {
        return laser.beam ? [textOf(locale)(`layers.beam.${laser.beam}`)] : [];
      }
      const value = laser[field];
      return value === undefined
        ? []
        : [`${valueText(value, locale)}${VALUE_UNITS[field]}`];
    })
    .join(", ");
}

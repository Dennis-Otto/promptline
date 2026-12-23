/**
 * The sheet of the iron-on template: what the design goes on and its size, where on a
 * T-shirt, what the template is of, and, each empty for the size's own, how far from
 * the collar, how wide the garment is and the room around a piece. As plain
 * functions, so that the tests run them without a page.
 */
import {
  DEFAULT_IRON_TEMPLATE,
  defaultGarmentSize,
  GARMENT_SIZES,
  garmentSizes,
  IRON_GARMENTS,
  IRON_PLACEMENTS,
  type IronGarment,
  type IronPlacement,
  type IronTemplate,
  placesOnShirt,
  TEMPLATE_MATERIALS,
  TEMPLATE_RANGES,
  type TemplateMaterial,
} from "../shared/document/iron-template.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** The form of the sheet as HTML, in the language, with the choices made so far. */
export function ironTemplateSheetHtml(
  locale: Locale = "en",
  chosen: Partial<IronTemplate> = {},
): string {
  const text = textOf(locale);
  const garment = chosen.garment ?? DEFAULT_IRON_TEMPLATE.garment;
  const sizes = garmentSizes(garment);
  const size =
    chosen.size && sizes.includes(chosen.size)
      ? chosen.size
      : defaultGarmentSize(garment);
  const facts = GARMENT_SIZES[garment][size] as {
    width: number;
    distance: number;
  };
  const select = <T extends string>(
    name: string,
    choices: readonly T[],
    current: T,
    label: (choice: T) => string,
  ) =>
    `<select name="${name}">${choices
      .map(
        (each) =>
          `<option value="${escapeHtml(each)}"${each === current ? " selected" : ""}>${escapeHtml(label(each))}</option>`,
      )
      .join("")}</select>`;
  // A number left empty is the size's own, which the field shows greyed.
  const number = (
    name: string,
    label: string,
    placeholder: number,
    value: number | undefined,
  ) =>
    `<label class="setting"><span>${escapeHtml(label)}</span><span class="with-unit"><input name="${name}" value="${value === undefined ? "" : escapeHtml(formatNumber(locale, value))}" placeholder="${escapeHtml(formatNumber(locale, placeholder))}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>`;
  const setting = (label: string, field: string) =>
    `<label class="setting"><span>${escapeHtml(label)}</span>${field}</label>`;
  return (
    `<div class="settings-group">` +
    setting(
      text("ironTemplate.garment"),
      select("garment", IRON_GARMENTS, garment, (each) =>
        text(`ironTemplate.garment.${each}`),
      ),
    ) +
    setting(
      text("ironTemplate.size"),
      select("size", sizes, size, (each) => each.replace("x", " × ")),
    ) +
    (placesOnShirt(garment)
      ? setting(
          text("ironTemplate.placement"),
          select(
            "placement",
            IRON_PLACEMENTS,
            chosen.placement ?? DEFAULT_IRON_TEMPLATE.placement,
            (each) => text(`ironTemplate.placement.${each}`),
          ),
        )
      : "") +
    setting(
      text("ironTemplate.material"),
      select(
        "material",
        TEMPLATE_MATERIALS,
        chosen.material ?? DEFAULT_IRON_TEMPLATE.material,
        (each) => text(`ironTemplate.material.${each}`),
      ),
    ) +
    `</div><div class="settings-group">` +
    number(
      "distance",
      text("ironTemplate.distance"),
      facts.distance,
      chosen.distance,
    ) +
    number("width", text("ironTemplate.width"), facts.width, chosen.width) +
    number(
      "clearance",
      text("ironTemplate.clearance"),
      DEFAULT_IRON_TEMPLATE.clearance,
      chosen.clearance === DEFAULT_IRON_TEMPLATE.clearance
        ? undefined
        : chosen.clearance,
    ) +
    `</div><p class="hint">${escapeHtml(text("ironTemplate.hint"))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-iron-template="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("ironTemplate.make"))}</button></div>`
  );
}

/** The template from the values of the form, an empty number the size's own, or why it is wrong. */
export function readIronTemplateSheet(
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
): IronTemplate | string {
  const text = textOf(locale);
  const garment = IRON_GARMENTS.includes(values.garment as IronGarment)
    ? (values.garment as IronGarment)
    : DEFAULT_IRON_TEMPLATE.garment;
  const numbers: Record<string, number | undefined> = {};
  for (const name of ["distance", "width", "clearance"] as const) {
    const typed = (values[name] ?? "").trim();
    if (typed === "") {
      continue;
    }
    const value = parseMm(typed);
    const [least, most] = TEMPLATE_RANGES[name];
    if (value === null || value < least || value > most) {
      return text("ironTemplate.refused", {
        field: text(`ironTemplate.${name}`),
        least: formatNumber(locale, least),
        most: formatNumber(locale, most),
      });
    }
    numbers[name] = value;
  }
  return {
    garment,
    size: garmentSizes(garment).includes(values.size ?? "")
      ? (values.size as string)
      : defaultGarmentSize(garment),
    placement: IRON_PLACEMENTS.includes(values.placement as IronPlacement)
      ? (values.placement as IronPlacement)
      : DEFAULT_IRON_TEMPLATE.placement,
    material: TEMPLATE_MATERIALS.includes(values.material as TemplateMaterial)
      ? (values.material as TemplateMaterial)
      : DEFAULT_IRON_TEMPLATE.material,
    clearance: numbers.clearance ?? DEFAULT_IRON_TEMPLATE.clearance,
    ...(numbers.distance === undefined ? {} : { distance: numbers.distance }),
    ...(numbers.width === undefined ? {} : { width: numbers.width }),
  };
}

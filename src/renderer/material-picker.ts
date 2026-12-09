/**
 * The picker of a material, one and the same wherever the window chooses a material:
 * the layers panel, the sheet of the xTool devices, the material test, the kerf test,
 * the inlay and the stamp. It lists the user's own materials first, then Promptline's,
 * each in its group; names each with its thickness only where the name doesn't say it
 * already; shows a material of the drawing that the library lacks by the name that the
 * drawing keeps; and ends with the line that opens the sheet of the materials. The
 * picker keeps what it shows in its attributes, so that the page draws it again when
 * the library changes. Plain functions, so that the tests run them without a page.
 */
import { builtIn, materialLabel } from "../shared/document/material-library.ts";
import type { Material } from "../shared/document/materials.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** The choice of every material picker that opens the sheet of the materials. */
export const EDIT_MATERIALS = "::edit";

/** What a picker chooses from and shows. */
export interface PickerChoice {
  /** The id of the material chosen, or null for none. */
  readonly chosen: string | null;
  /** The name of the material chosen where the library lacks it, as the drawing keeps it. */
  readonly missing?: string;
  /** The line of no material, by its label; without it, a material is always chosen. */
  readonly none?: string;
  /**
   * Whether the line of no material shows always, as where a test may be of no
   * material; else it shows only while none is chosen, as a placeholder.
   */
  readonly noneAlways?: boolean;
  /** Only the materials that the laser cuts, as a kerf test and an inlay take. */
  readonly cutsOnly?: boolean;
  /** Materials that the library lacks but the place offers, such as the rubber of a stamp. */
  readonly extra?: readonly Material[];
}

/** Whether the laser cuts a material, so that a kerf test or an inlay can take it. */
export const cuts = (material: Material): boolean => !!material.laser.cut;

/**
 * The choices of a picker as HTML: the material chosen that the library lacks, the line
 * of no material where it shows, the user's own materials, Promptline's, and the line
 * that edits them.
 */
export function materialOptionsHtml(
  library: readonly Material[],
  locale: Locale,
  choice: PickerChoice,
): string {
  const text = textOf(locale);
  const offered = [
    ...library,
    ...(choice.extra ?? []).filter(
      (extra) => !library.some((each) => each.id === extra.id),
    ),
  ].filter((each) => !choice.cutsOnly || cuts(each));
  const listed = offered.some((each) => each.id === choice.chosen);
  const missing =
    choice.chosen && !listed && choice.missing !== undefined
      ? `<option value="${escapeHtml(choice.chosen)}" selected disabled>${escapeHtml(text("materials.unknown", { name: choice.missing }))}</option>`
      : "";
  const shown = listed || missing !== "";
  const none =
    choice.none !== undefined && (choice.noneAlways || !shown)
      ? `<option value=""${shown ? "" : " selected"}>${escapeHtml(choice.none)}</option>`
      : "";
  const group = (label: string, materials: readonly Material[]) =>
    materials.length === 0
      ? ""
      : `<optgroup label="${escapeHtml(label)}">` +
        materials
          .map(
            (material) =>
              `<option value="${escapeHtml(material.id)}"${material.id === choice.chosen ? " selected" : ""}>${escapeHtml(materialLabel(material, locale))}</option>`,
          )
          .join("") +
        "</optgroup>";
  return (
    missing +
    none +
    group(
      text("materials.groupOwn"),
      offered.filter((each) => !builtIn(each.id)),
    ) +
    group(
      text("materials.origin.built-in"),
      offered.filter((each) => builtIn(each.id)),
    ) +
    `<hr><option value="${EDIT_MATERIALS}">${escapeHtml(text("materials.edit"))}</option>`
  );
}

/**
 * A picker as HTML, a select of the name given, its choices and, in its attributes,
 * what it chose from, so that the page can draw it again for another library.
 */
export function materialPickerHtml(
  name: string,
  library: readonly Material[],
  locale: Locale,
  choice: PickerChoice,
): string {
  const attribute = (key: string, value: string | undefined) =>
    value === undefined ? "" : ` data-${key}="${escapeHtml(value)}"`;
  return (
    `<select name="${escapeHtml(name)}" data-picker` +
    attribute("chosen", choice.chosen ?? "") +
    attribute("missing", choice.missing) +
    attribute("none", choice.none) +
    (choice.noneAlways ? " data-none-always" : "") +
    (choice.cutsOnly ? " data-cuts-only" : "") +
    attribute(
      "extra",
      choice.extra?.length
        ? choice.extra.map((each) => each.id).join(" ")
        : undefined,
    ) +
    `>${materialOptionsHtml(library, locale, choice)}</select>`
  );
}

/**
 * What a picker drawn by materialPickerHtml chose from, by its attributes, with the
 * material that it shows now; its extra materials of those that the page offers.
 */
export function pickerChoiceOf(
  data: Readonly<Record<string, string | undefined>>,
  chosen: string,
  extras: readonly Material[] = [],
): PickerChoice {
  const extra = (data.extra ?? "").split(" ");
  return {
    chosen: chosen || null,
    ...(data.missing === undefined ? {} : { missing: data.missing }),
    ...(data.none === undefined ? {} : { none: data.none }),
    noneAlways: data.noneAlways !== undefined,
    cutsOnly: data.cutsOnly !== undefined,
    extra: extras.filter((each) => extra.includes(each.id)),
  };
}

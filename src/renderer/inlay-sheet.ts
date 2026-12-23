/**
 * The sheet that makes an inlay (Intarsie) of the selected shapes: the material of the
 * base plate and of the inserts, each with its kerf from the library to change, the fit
 * on a slider from tight to loose, the rounding of corners too sharp for a pocket,
 * which shows only where there are such, and the numbers, which show only for two
 * shapes or more. Below them, what the inlay makes. Plain functions, so that the tests
 * run them without a page.
 */
import {
  FIT_STEP,
  type Inlay,
  type InlayCorners,
  type InlayNames,
  type InlayRefusal,
  inlaySide,
  MAX_FIT,
} from "../shared/document/inlay.ts";
import {
  DEFAULT_MODULE,
  DEFAULT_MODULES,
  type LaserModule,
  type Material,
  materialKerf,
  type ProcessModules,
} from "../shared/document/materials.ts";
import { MAX_KERF } from "../shared/document/model.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";
import { materialPickerHtml } from "./material-picker.ts";

/** The names of what an inlay adds, in a language. */
export function inlayNamesOf(locale: Locale = "en"): InlayNames {
  const text = textOf(locale);
  return {
    base: text("inlay.layerBase"),
    insert: text("inlay.layerInsert"),
    baseNumbers: text("inlay.layerBaseNumbers"),
    insertNumbers: text("inlay.layerInsertNumbers"),
    pocket: (number) => text("inlay.pocket", { number }),
    insertPart: (number) => text("inlay.insertPart", { number }),
  };
}

/** The kerf of a material on the module that cuts as its field shows it, in mm. */
export function kerfField(
  material: Material | undefined,
  locale: Locale = "en",
  module: LaserModule = DEFAULT_MODULE,
): string {
  return formatNumber(
    locale,
    (material && materialKerf(material, module)) ?? 0,
  );
}

/** The fit as the sheet says it beside its slider: exact, or so much tight or loose. */
export function fitText(fit: number, locale: Locale = "en"): string {
  const text = textOf(locale);
  const mm = formatNumber(locale, Math.abs(fit).toFixed(2));
  if (Math.abs(fit) < FIT_STEP / 2) {
    return text("inlay.fitExact");
  }
  return text(fit < 0 ? "inlay.fitTight" : "inlay.fitLoose", { mm });
}

/**
 * The form of the sheet as HTML, in the language: the materials that the laser cuts,
 * those chosen first, and how many shapes the inlay is made of.
 */
export function inlaySheetHtml(
  materials: readonly Material[],
  chosen: { readonly base: string; readonly insert: string },
  count: number,
  locale: Locale = "en",
  module: LaserModule = DEFAULT_MODULE,
): string {
  const text = textOf(locale);
  const say = (key: Parameters<typeof text>[0]) => escapeHtml(text(key));
  // The same picker as everywhere, of the materials that the laser cuts.
  const picker = (name: string, chosen: string) =>
    materialPickerHtml(name, materials, locale, { chosen, cutsOnly: true });
  const kerf = (name: string, label: string, id: string) =>
    `<label class="setting"><span>${escapeHtml(label)}</span><span class="with-unit"><input name="${name}" value="${escapeHtml(
      kerfField(
        materials.find((each) => each.id === id),
        locale,
        module,
      ),
    )}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>`;
  const switchOf = (name: string, label: string, hidden: boolean) =>
    `<label class="setting" data-part="${name}"${hidden ? " hidden" : ""}><span>${escapeHtml(label)}</span><input type="checkbox" role="switch" name="${name}" checked></label>`;
  return (
    `<p class="hint">${say("inlay.hint")}</p>` +
    `<div class="settings-group">` +
    `<label class="setting"><span>${say("inlay.base")}</span>${picker("base", chosen.base)}</label>` +
    kerf("baseKerf", text("inlay.baseKerf"), chosen.base) +
    `<label class="setting"><span>${say("inlay.insert")}</span>${picker("insert", chosen.insert)}</label>` +
    kerf("insertKerf", text("inlay.insertKerf"), chosen.insert) +
    // The fit from tight to loose, exact in its middle.
    `<div class="setting fit"><span>${say("inlay.fit")}</span>` +
    `<span class="fit-slider"><span class="end">${say("inlay.tight")}</span>` +
    `<input type="range" name="fit" min="-${MAX_FIT}" max="${MAX_FIT}" step="${FIT_STEP}" value="0" list="inlay-fit-marks" aria-label="${say("inlay.fit")}">` +
    `<datalist id="inlay-fit-marks"><option value="0"></option></datalist>` +
    `<span class="end">${say("inlay.loose")}</span></span>` +
    `<output name="fit-value">${escapeHtml(fitText(0, locale))}</output></div>` +
    switchOf("round", text("inlay.round"), true) +
    switchOf("numbers", text("inlay.numbers"), count < 2) +
    `</div>` +
    `<p class="hint inlay-corners" hidden></p>` +
    `<p class="inlay-summary"></p>` +
    `<p class="refusal" role="alert" hidden></p>` +
    `<div class="alert-buttons"><button type="button" data-inlay="cancel">${say("file.cancel")}</button>` +
    `<button type="submit" class="default">${say("inlay.make")}</button></div>`
  );
}

/**
 * The inlay from the values of the form and its switches, of the materials that the
 * laser cuts, or why it isn't one.
 */
export function readInlaySheet(
  values: Readonly<Record<string, string>>,
  switches: { readonly round: boolean; readonly numbers: boolean },
  materials: readonly Material[],
  locale: Locale = "en",
  modules: ProcessModules = DEFAULT_MODULES,
): Inlay | string {
  const text = textOf(locale);
  const base = materials.find((each) => each.id === values.base);
  const insert = materials.find((each) => each.id === values.insert);
  if (!(base && insert)) {
    return text("inlay.refused.material");
  }
  const kerfs = [values.baseKerf, values.insertKerf].map((value) =>
    parseMm(value ?? ""),
  );
  if (!kerfs.every((kerf) => kerf !== null && kerf >= 0 && kerf <= MAX_KERF)) {
    return text("inlay.refused.kerf", { most: formatNumber(locale, MAX_KERF) });
  }
  // The slider gives a number within its range, as a page can't give another.
  const fit = Math.min(MAX_FIT, Math.max(-MAX_FIT, Number(values.fit) || 0));
  return {
    base: inlaySide(base, locale, kerfs[0] as number, modules),
    insert: inlaySide(insert, locale, kerfs[1] as number, modules),
    fit,
    round: switches.round,
    numbers: switches.numbers,
  };
}

/** The warning of the corners too sharp for a pocket; empty where there are none. */
export function cornersText(
  corners: InlayCorners,
  locale: Locale = "en",
): string {
  return corners.count === 0
    ? ""
    : textOf(locale)("inlay.corners", {
        count: corners.count,
        depth: formatNumber(locale, corners.deepest.toFixed(2)),
      });
}

/**
 * What an inlay makes, as the sheet says it under its fields: how many pockets in the
 * base, the plate of the inserts, counted from 1, and the shapes too thin for a pocket.
 */
export function inlaySummary(
  made: { readonly pockets: number; readonly plate: number },
  inlay: Inlay,
  skipped: readonly string[],
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const summary = text("inlay.summary", {
    count: made.pockets,
    base: inlay.base.material.name,
    insert: inlay.insert.material.name,
    plate: made.plate,
  });
  return skipped.length === 0
    ? summary
    : `${summary} ${text("inlay.skipped", { names: skipped.join(", ") })}`;
}

/** Why the inlay can't be made, as the sheet says it. */
export function inlayRefusalText(
  refusal: InlayRefusal,
  locale: Locale = "en",
): string {
  return textOf(locale)(`inlay.refused.${refusal}`);
}

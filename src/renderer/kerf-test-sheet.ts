/**
 * The sheet of a kerf test: the material of the user's library to cut, the module of the
 * X1 that cuts it, whose kerf the test tells, the kerfs that
 * the slots stand for from one to another a step apart, the width of the tab and how
 * deep the slots go. Cut once, the slot that holds the tab tight tells the kerf, which
 * the inspector of the test then keeps for the material. Plain functions, for the
 * tests.
 */
import {
  KERF_DEPTH,
  KERF_RANGE,
  KERF_TAB,
  type KerfTest,
  kerfSteps,
  MIN_SLOT,
  materialKerfTest,
} from "../shared/document/kerf-test.ts";
import { MAX_KERF_SLOTS } from "../shared/document/material-test.ts";
import {
  DEFAULT_MODULES,
  isModule,
  LASER_MODULES,
  type Material,
  MODULE_NAMES,
  type ProcessModules,
} from "../shared/document/materials.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";
import { cuts, materialPickerHtml } from "./material-picker.ts";

const field = (name: string, value: string, width = "") =>
  `<input name="${name}" value="${escapeHtml(value)}" inputmode="decimal" autocomplete="off"${width ? ` class="${width}"` : ""}>`;

/**
 * The form of the sheet as HTML, with the material chosen where the laser cuts it and the
 * module that cuts, as the settings choose it.
 */
export function kerfTestSheetHtml(
  locale: Locale = "en",
  materials: readonly Material[] = [],
  chosen: string | null = null,
  modules: ProcessModules = DEFAULT_MODULES,
): string {
  const text = textOf(locale);
  const material = materials.find((each) => each.id === chosen && cuts(each));
  const mm = (value: number) => formatNumber(locale, value);
  const withUnit = (name: string, value: number) =>
    `<span class="with-unit">${field(name, mm(value))}<span class="unit">mm</span></span>`;
  return (
    `<p class="hint">${escapeHtml(text("kerf.hint"))}</p>` +
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("grid.material"))}</span>${materialPickerHtml("material", materials, locale, { chosen: material?.id ?? null, none: text("grid.noMaterial"), noneAlways: true, cutsOnly: true })}</label>` +
    `<label class="setting"><span title="${escapeHtml(text("kerf.moduleHint"))}">${escapeHtml(text("kerf.module"))}</span><select name="module">${LASER_MODULES.map((module) => `<option value="${module}"${module === modules.cut ? " selected" : ""}>${escapeHtml(MODULE_NAMES[module])}</option>`).join("")}</select></label>` +
    `<label class="setting"><span title="${escapeHtml(text("kerf.rangeHint"))}">${escapeHtml(text("kerf.range"))}</span><span class="range">${field("from", mm(KERF_RANGE.from), "short")}<span class="dash">–</span>${field("to", mm(KERF_RANGE.to), "short")}<span class="unit">mm</span></span></label>` +
    `<label class="setting"><span>${escapeHtml(text("kerf.step"))}</span>${withUnit("step", KERF_RANGE.step)}</label>` +
    `<label class="setting"><span>${escapeHtml(text("kerf.tab"))}</span>${withUnit("tab", KERF_TAB)}</label>` +
    `<label class="setting"><span>${escapeHtml(text("kerf.depth"))}</span>${withUnit("depth", KERF_DEPTH)}</label>` +
    `</div><p class="grid-summary"></p><p class="refusal" role="alert" hidden></p>` +
    `<div class="alert-buttons"><button type="button" data-kerf="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("grid.make"))}</button></div>`
  );
}

/** The kerf test from the values of the form, of the material chosen, or why it isn't one. */
export function readKerfTestSheet(
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
  materials: readonly Material[] = [],
  modules: ProcessModules = DEFAULT_MODULES,
): KerfTest | string {
  const text = textOf(locale);
  const number = (name: string) => parseMm(values[name] ?? "");
  const [from, to, step, tab, depth] = [
    number("from"),
    number("to"),
    number("step"),
    number("tab"),
    number("depth"),
  ];
  const kerfs =
    from === null || to === null || step === null
      ? null
      : kerfSteps(from, to, step);
  if (!Array.isArray(kerfs)) {
    return text("kerf.refusedRange", { most: MAX_KERF_SLOTS });
  }
  const widest = Math.max(...kerfs);
  if (
    !(
      tab !== null &&
      depth !== null &&
      tab <= 50 &&
      tab - 2 * widest >= MIN_SLOT &&
      depth >= 3 &&
      depth <= 50
    )
  ) {
    return text("kerf.refusedTab");
  }
  return materialKerfTest({
    material: materials.find((each) => each.id === values.material) ?? null,
    locale,
    module: isModule(values.module) ? values.module : modules.cut,
    modules,
    from: from as number,
    to: to as number,
    step: step as number,
    tab,
    depth,
    unit: text("kerf.unit"),
    decimal: locale === "de" ? "," : ".",
  });
}

/**
 * What the sheet says of the test that its values make: how many slots, about how large,
 * and where Promptline knows no power and speed to cut the material with the module, that
 * the user sets them first, as it never makes one up.
 */
export function kerfTestSummary(
  read: KerfTest | string,
  locale: Locale = "en",
): string {
  if (typeof read === "string") {
    return "";
  }
  const tab = read.tab ?? KERF_TAB;
  const depth = read.depth ?? KERF_DEPTH;
  const width = 6 + read.kerfs.length * Math.max(tab + 4, 9) + 5 + tab;
  const height = depth + 13;
  const mm = (value: number) => formatNumber(locale, String(Math.round(value)));
  const text = textOf(locale);
  const summary = text("kerf.summary", {
    count: read.kerfs.length,
    width: mm(width),
    height: mm(height),
  });
  return read.material && !read.laser
    ? `${summary}. ${text("kerf.noValues")}`
    : summary;
}

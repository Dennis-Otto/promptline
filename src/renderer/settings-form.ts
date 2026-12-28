/**
 * The sheet of the settings: its groups and controls, made from one description of
 * the settings, in the language of the interface, and the value of a control as the
 * main process checks it. As plain functions, so that the tests run them without a page.
 */

import { LASER_MODULES, MODULE_NAMES } from "../shared/document/materials.ts";
import {
  formatNumber,
  LANGUAGE_NAMES,
  type Locale,
  type MessageKey,
  type Text,
  textOf,
} from "../shared/i18n.ts";
import { type Settings, UI_SCALES } from "../shared/settings.ts";
import { escapeHtml } from "./html.ts";
import { currencySign } from "./price-view.ts";

/** An option of a choice: its value, and its label, as a text of the dictionary or as it is. */
type Option = readonly [
  value: string,
  label: MessageKey | { readonly as: string },
];

type Control =
  | { readonly kind: "choice"; readonly options: readonly Option[] }
  | { readonly kind: "switch" }
  | { readonly kind: "mm" }
  | { readonly kind: "text" }
  /** A picture that the user chooses, as a data URL, with a button that takes it away. */
  | { readonly kind: "picture" }
  | { readonly kind: "port" }
  | { readonly kind: "pixels" }
  | { readonly kind: "amount"; readonly unit: string }
  /** An amount that may stay empty, its unit with {currency} for the sign of the currency. */
  | { readonly kind: "optional"; readonly unit: string };

interface Row {
  readonly key: keyof Settings;
  readonly hint?: MessageKey;
  readonly control: Control;
}

interface Group {
  readonly title: MessageKey;
  readonly rows: readonly Row[];
}

const mmOption = (value: string): Option => [value, { as: `${value} mm` }];

/** The modules of the X1, by their names. */
const MODULE_OPTIONS: readonly Option[] = LASER_MODULES.map((module) => [
  module,
  { as: MODULE_NAMES[module] },
]);

/** The settings, in the groups of the sheet; each row's label is `settings.<its key>`. */
export const SETTINGS_GROUPS: readonly Group[] = [
  {
    title: "settings.general",
    rows: [
      {
        key: "theme",
        control: {
          kind: "choice",
          options: [
            ["system", "settings.theme.system"],
            ["light", "settings.theme.light"],
            ["dark", "settings.theme.dark"],
          ],
        },
      },
      {
        key: "language",
        control: {
          kind: "choice",
          options: [
            ["system", "settings.language.system"],
            ["de", { as: LANGUAGE_NAMES.de }],
            ["en", { as: LANGUAGE_NAMES.en }],
          ],
        },
      },
      {
        key: "uiScale",
        hint: "settings.uiScale.hint",
        control: {
          kind: "choice",
          options: UI_SCALES.map(
            (scale): Option => [String(scale), { as: `${scale} %` }],
          ),
        },
      },
      { key: "sidebarWidth", control: { kind: "pixels" } },
      {
        key: "startMachine",
        control: {
          kind: "choice",
          options: [
            ["x1", { as: "xTool X1" }],
            ["c1", { as: "xTool C1" }],
            ["o1", "machine.o1"],
            ["o1-small", "machine.o1-small"],
            ["o1-rotary", "machine.o1-rotary"],
            ["x1-rotary", "machine.x1-rotary"],
          ],
        },
      },
    ],
  },
  {
    title: "settings.canvas",
    rows: [
      { key: "gridShown", control: { kind: "switch" } },
      {
        key: "gridSpacing",
        control: {
          kind: "choice",
          options: [
            ["auto", "settings.gridSpacing.auto"],
            ...["0.1", "0.5", "1", "2", "5", "10"].map(mmOption),
          ],
        },
      },
      { key: "snapping", control: { kind: "switch" } },
      { key: "bedPhotoShown", control: { kind: "switch" } },
      { key: "bedFoundShown", control: { kind: "switch" } },
    ],
  },
  {
    title: "settings.tools",
    rows: [
      { key: "nudge", control: { kind: "mm" } },
      { key: "bigNudge", control: { kind: "mm" } },
      {
        key: "copyOffset",
        hint: "settings.copyOffset.hint",
        control: { kind: "mm" },
      },
    ],
  },
  {
    title: "settings.chat",
    rows: [
      {
        key: "claudeCommand",
        hint: "settings.claudeCommand.hint",
        control: { kind: "text" },
      },
      {
        key: "webAccess",
        hint: "settings.webAccess.hint",
        control: { kind: "switch" },
      },
      {
        key: "selfCheck",
        hint: "settings.selfCheck.hint",
        control: { kind: "switch" },
      },
      {
        key: "limitResume",
        hint: "settings.limitResume.hint",
        control: { kind: "switch" },
      },
      {
        key: "limitSwitch",
        hint: "settings.limitSwitch.hint",
        control: { kind: "switch" },
      },
    ],
  },
  {
    title: "settings.laser",
    rows: [
      {
        key: "cutModule",
        control: { kind: "choice", options: MODULE_OPTIONS },
      },
      {
        key: "scoreModule",
        control: { kind: "choice", options: MODULE_OPTIONS },
      },
      {
        key: "engraveModule",
        hint: "settings.engraveModule.hint",
        control: { kind: "choice", options: MODULE_OPTIONS },
      },
      {
        key: "bedCell",
        hint: "settings.bedCell.hint",
        control: { kind: "optional", unit: "mm" },
      },
    ],
  },
  {
    title: "settings.pricing",
    rows: [
      { key: "hourlyRate", control: { kind: "amount", unit: "{currency}/h" } },
      { key: "setupCost", control: { kind: "amount", unit: "{currency}" } },
      {
        key: "materialPrice",
        hint: "settings.materialPrice.hint",
        control: { kind: "amount", unit: "{currency}/m²" },
      },
      { key: "margin", control: { kind: "amount", unit: "%" } },
      {
        key: "colorInkPrice",
        hint: "settings.colorInkPrice.hint",
        control: { kind: "amount", unit: "{currency}" },
      },
      {
        key: "whiteInkPrice",
        hint: "settings.whiteInkPrice.hint",
        control: { kind: "amount", unit: "{currency}" },
      },
      {
        key: "flexibleWhiteInkPrice",
        hint: "settings.whiteInkPrice.hint",
        control: { kind: "amount", unit: "{currency}" },
      },
      {
        key: "varnishInkPrice",
        hint: "settings.colorInkPrice.hint",
        control: { kind: "amount", unit: "{currency}" },
      },
    ],
  },
  {
    title: "settings.quote",
    rows: [
      {
        key: "machineRate",
        hint: "settings.machineRate.hint",
        control: { kind: "optional", unit: "{currency}/h" },
      },
      {
        key: "labourRate",
        hint: "settings.labourRate.hint",
        control: { kind: "optional", unit: "{currency}/h" },
      },
      {
        key: "jobMinutes",
        hint: "settings.jobMinutes.hint",
        control: { kind: "optional", unit: "min" },
      },
      { key: "quoteMargin", control: { kind: "optional", unit: "%" } },
      {
        key: "vatRate",
        hint: "settings.vatRate.hint",
        control: { kind: "optional", unit: "%" },
      },
      {
        key: "currency",
        hint: "settings.currency.hint",
        control: { kind: "text" },
      },
    ],
  },
  {
    title: "settings.workshop",
    rows: [
      {
        key: "workshopName",
        hint: "settings.workshopName.hint",
        control: { kind: "text" },
      },
      { key: "workshopLogo", control: { kind: "picture" } },
    ],
  },
  {
    title: "settings.other",
    rows: [
      {
        key: "mcpPort",
        hint: "settings.mcpPort.hint",
        control: { kind: "port" },
      },
      { key: "checkForUpdates", control: { kind: "switch" } },
    ],
  },
];

function optionLabel(label: Option[1], text: Text, locale: Locale): string {
  return typeof label === "string"
    ? text(label)
    : formatNumber(locale, label.as);
}

function controlHtml(
  row: Row,
  value: unknown,
  text: Text,
  locale: Locale,
  settings: Settings,
): string {
  // A screen reader says the hint with the field, and why a value was refused.
  const said = `${row.hint ? `setting-${row.key}-hint ` : ""}setting-${row.key}-refusal`;
  const name = `name="${row.key}" id="setting-${row.key}" aria-describedby="${said}"`;
  switch (row.control.kind) {
    case "choice":
      return (
        `<select ${name}>` +
        row.control.options
          .map(
            ([option, label]) =>
              `<option value="${option}"${option === String(value) ? " selected" : ""}>${escapeHtml(optionLabel(label, text, locale))}</option>`,
          )
          .join("") +
        "</select>"
      );
    case "switch":
      return `<input type="checkbox" role="switch" ${name}${value ? " checked" : ""}>`;
    case "mm":
      return `<span class="with-unit"><input ${name} inputmode="decimal" value="${escapeHtml(formatNumber(locale, value as number))}"><span class="unit">mm</span></span>`;
    case "amount":
      return `<span class="with-unit"><input ${name} inputmode="decimal" value="${escapeHtml(formatNumber(locale, value as number))}"><span class="unit">${escapeHtml(row.control.unit.replace("{currency}", currencySign(settings.currency)))}</span></span>`;
    case "optional":
      return `<span class="with-unit"><input ${name} inputmode="decimal" placeholder="–" value="${value === null ? "" : escapeHtml(formatNumber(locale, value as number))}"><span class="unit">${escapeHtml(row.control.unit.replace("{currency}", currencySign(settings.currency)))}</span></span>`;
    case "port":
      return `<input ${name} inputmode="numeric" value="${escapeHtml(String(value))}">`;
    case "pixels":
      return `<span class="with-unit"><input ${name} inputmode="numeric" value="${escapeHtml(String(value))}"><span class="unit">px</span></span>`;
    case "picture":
      return (
        '<span class="setting-picture">' +
        (value ? `<img src="${escapeHtml(String(value))}" alt="">` : "") +
        `<button type="button" id="setting-${row.key}" aria-describedby="setting-${row.key}-refusal" data-picture="choose">${escapeHtml(text("settings.logoChoose"))}</button>` +
        (value
          ? `<button type="button" data-picture="remove">${escapeHtml(text("settings.logoRemove"))}</button>`
          : "") +
        '<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden></span>'
      );
    case "text":
      return `<input ${name} spellcheck="false" autocomplete="off" value="${escapeHtml(String(value))}">`;
  }
}

/** The groups of the sheet as HTML, in the language, each control with the value of the settings. */
export function settingsHtml(
  settings: Settings,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return SETTINGS_GROUPS.map(
    (group) =>
      `<section class="settings-group"><h3>${escapeHtml(text(group.title))}</h3>` +
      group.rows
        .map(
          (row) =>
            `<div class="setting" data-setting="${row.key}">` +
            `<label for="setting-${row.key}">${escapeHtml(text(`settings.${row.key}`))}</label>` +
            controlHtml(row, settings[row.key], text, locale, settings) +
            (row.hint
              ? `<p class="hint" id="setting-${row.key}-hint">${escapeHtml(text(row.hint))}</p>`
              : "") +
            `<p class="refusal" id="setting-${row.key}-refusal" role="alert" hidden></p></div>`,
        )
        .join("") +
      "</section>",
  ).join("");
}

/** What a refused setting takes, in the language, which the sheet shows under its row. */
export function refusalText(
  key: keyof Settings,
  locale: Locale = "en",
): string {
  return textOf(locale)(`takes.${key}`);
}

/** The value of a control, as the settings take it: a switch on or off, else its text. */
export function controlValue(control: {
  type: string;
  checked: boolean;
  value: string;
}): boolean | string {
  return control.type === "checkbox" ? control.checked : control.value;
}

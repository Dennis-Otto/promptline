/**
 * The sheet of the settings: its groups and controls, made from one description of
 * the settings, and the value of a control as the main process checks it. As plain
 * functions, so that the tests run them without a page.
 */

import type { Settings } from "../shared/settings.ts";
import { escapeHtml } from "./page.ts";

type Control =
  | {
      readonly kind: "choice";
      readonly options: readonly (readonly [string, string])[];
    }
  | { readonly kind: "switch" }
  | { readonly kind: "mm" }
  | { readonly kind: "text" }
  | { readonly kind: "port" };

interface Row {
  readonly key: keyof Settings;
  readonly label: string;
  readonly hint?: string;
  readonly control: Control;
}

interface Group {
  readonly title: string;
  readonly rows: readonly Row[];
}

/** The settings, in the groups of the sheet. */
export const SETTINGS_GROUPS: readonly Group[] = [
  {
    title: "General",
    rows: [
      {
        key: "theme",
        label: "Appearance",
        control: {
          kind: "choice",
          options: [
            ["system", "System"],
            ["light", "Light"],
            ["dark", "Dark"],
          ],
        },
      },
    ],
  },
  {
    title: "Canvas",
    rows: [
      { key: "gridShown", label: "Show the grid", control: { kind: "switch" } },
      {
        key: "gridSpacing",
        label: "Grid spacing",
        control: {
          kind: "choice",
          options: [
            ["auto", "By the zoom"],
            ["0.1", "0.1 mm"],
            ["0.5", "0.5 mm"],
            ["1", "1 mm"],
            ["2", "2 mm"],
            ["5", "5 mm"],
            ["10", "10 mm"],
          ],
        },
      },
      {
        key: "snapping",
        label: "Snap to the grid",
        control: { kind: "switch" },
      },
    ],
  },
  {
    title: "Tools by hand",
    rows: [
      { key: "nudge", label: "Arrow keys move by", control: { kind: "mm" } },
      { key: "bigNudge", label: "With Shift, by", control: { kind: "mm" } },
      {
        key: "copyOffset",
        label: "Copies lie beside by",
        hint: "Duplicates and pasted copies; 0 puts them in place.",
        control: { kind: "mm" },
      },
    ],
  },
  {
    title: "Chat",
    rows: [
      {
        key: "claudeCommand",
        label: "Claude Code",
        hint: "The command that starts it, such as claude or the path of its program.",
        control: { kind: "text" },
      },
    ],
  },
  {
    title: "Other agents and updates",
    rows: [
      {
        key: "mcpPort",
        label: "Port of the MCP server",
        hint: "On this computer only; a restart takes it up.",
        control: { kind: "port" },
      },
      {
        key: "checkForUpdates",
        label: "Look for updates",
        control: { kind: "switch" },
      },
    ],
  },
];

function controlHtml(row: Row, value: unknown): string {
  const name = `name="${row.key}" id="setting-${row.key}"`;
  switch (row.control.kind) {
    case "choice":
      return (
        `<select ${name}>` +
        row.control.options
          .map(
            ([option, label]) =>
              `<option value="${option}"${option === value ? " selected" : ""}>${escapeHtml(label)}</option>`,
          )
          .join("") +
        "</select>"
      );
    case "switch":
      return `<input type="checkbox" role="switch" ${name}${value ? " checked" : ""}>`;
    case "mm":
      return `<span class="with-unit"><input ${name} inputmode="decimal" value="${escapeHtml(String(value))}"><span class="unit">mm</span></span>`;
    case "port":
      return `<input ${name} inputmode="numeric" value="${escapeHtml(String(value))}">`;
    case "text":
      return `<input ${name} spellcheck="false" autocomplete="off" value="${escapeHtml(String(value))}">`;
  }
}

/** The groups of the sheet as HTML, each control with the value of the settings. */
export function settingsHtml(settings: Settings): string {
  return SETTINGS_GROUPS.map(
    (group) =>
      `<section class="settings-group"><h3>${escapeHtml(group.title)}</h3>` +
      group.rows
        .map(
          (row) =>
            `<div class="setting" data-setting="${row.key}">` +
            `<label for="setting-${row.key}">${escapeHtml(row.label)}</label>` +
            controlHtml(row, settings[row.key]) +
            (row.hint ? `<p class="hint">${escapeHtml(row.hint)}</p>` : "") +
            '<p class="refusal" hidden></p></div>',
        )
        .join("") +
      "</section>",
  ).join("");
}

/** The value of a control, as the settings take it: a switch on or off, else its text. */
export function controlValue(control: {
  type: string;
  checked: boolean;
  value: string;
}): boolean | string {
  return control.type === "checkbox" ? control.checked : control.value;
}

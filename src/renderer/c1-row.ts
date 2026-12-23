/**
 * The tool of the C1 in the row of a layer on its artboard: a menu of the tools that
 * the layer's process takes, as xTool Studio names them, then the values of the tool,
 * each empty for xTool Studio's own, which shows as its placeholder; and the material
 * ironed onto fabric that the layer is cut or printed in, heat transfer vinyl or
 * transfer paper. As plain functions, so that the tests run them without a page.
 */
import type { MarkStates } from "../shared/device-tests.ts";
import {
  C1_TOOL_INFO,
  type C1Key,
  type C1Settings,
  type C1Tool,
  c1Default,
  c1Problem,
  c1Takes,
  c1ToolOf,
  c1ToolsFor,
  FOILS,
  IRON_ON_MATERIALS,
  type IronOnMaterial,
  ironOnRefusal,
  isC1Number,
  PATTERNS,
  PENS,
  PRINT_EFFECTS,
  TIPS,
} from "../shared/document/c1-tools.ts";
import type { Layer } from "../shared/document/model.ts";
import type { LayerPatch } from "../shared/document/operations.ts";
import { numberText, type Text } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** The units of the values that are numbers, after their fields. */
const UNITS: Readonly<Partial<Record<C1Key, string>>> = {
  pressure: "g",
  speed: "mm/s",
  passes: "×",
  temperature: "°C",
  width: "mm",
  spacing: "mm",
  angle: "°",
  power: "%",
};

/** The choices of the values that are a menu. */
const CHOICES: Readonly<Partial<Record<C1Key, readonly string[]>>> = {
  foil: FOILS,
  tip: TIPS,
  pen: PENS,
  pattern: PATTERNS,
  effect: PRINT_EFFECTS,
};

/** The tool of the C1, its values and the material ironed onto fabric of a layer, as HTML, the numbers as the language writes them; a tool that xTool Studio doesn't offer yet with its mark. */
export function c1RowHtml(
  layer: Layer,
  text: Text,
  marks: MarkStates = {},
): string {
  const tool = c1ToolOf(layer);
  if (!tool) {
    return "";
  }
  const own: C1Settings = layer.c1?.tool === tool ? layer.c1 : { tool };
  const offered = c1ToolsFor(layer.process);
  // A tool that xTool Studio doesn't offer yet says so, until the user tried it.
  const tried = marks["c1-chop"]?.state;
  const untried = text(tried ? "deviceTest.failedHere" : "laser.experimental");
  const nameOf = (each: C1Tool) =>
    text(`c1.tool.${each}`) +
    (C1_TOOL_INFO[each].listed || tried === "works"
      ? ""
      : ` (${untried.toLowerCase()})`);
  const of = (setting: string) =>
    escapeHtml(text("layers.c1Of", { setting, name: layer.name }));
  const menu =
    offered.length > 1
      ? `<select class="c1-choice c1-tool" data-act="c1-tool" aria-label="${escapeHtml(text("layers.c1ToolOf", { name: layer.name }))}" title="${escapeHtml(text("layers.c1ToolHint"))}">` +
        offered
          .map(
            (each) =>
              `<option value="${each}"${each === tool ? " selected" : ""}>${escapeHtml(nameOf(each))}</option>`,
          )
          .join("") +
        "</select>"
      : "";
  const fields = c1Takes(tool)
    .map((key) => {
      const label = text(`c1.${key}`);
      const choices = CHOICES[key];
      if (choices) {
        const chosen = own[key] ?? c1Default(tool, key);
        return (
          `<select class="c1-choice" data-act="c1-${key}" name="c1-${key}" aria-label="${of(label)}" title="${escapeHtml(label)}">` +
          choices
            .map(
              (each) =>
                `<option value="${each}"${each === chosen ? " selected" : ""}>${escapeHtml(text(`c1.${key}.${each}` as Parameters<Text>[0]))}</option>`,
            )
            .join("") +
          "</select>"
        );
      }
      if (key === "bleed") {
        const on =
          own.bleed ?? c1Default(tool, key, layer.process === "print-and-cut");
        return `<label class="c1-check" title="${escapeHtml(text("hint.bleed"))}"><input type="checkbox" class="c1-switch" data-act="c1-${key}" name="c1-${key}"${on ? " checked" : ""} aria-label="${of(label)}">${escapeHtml(label)}</label>`;
      }
      const value = own[key];
      return `<label title="${escapeHtml(label)}"><span class="value-name">${escapeHtml(label)}</span><input data-act="c1-${key}" name="c1-${key}" value="${value === undefined ? "" : numberText(text, value as number)}" placeholder="${numberText(text, c1Default(tool, key) as number)}" spellcheck="false" autocomplete="off" inputmode="decimal" aria-label="${of(label)}"><span class="unit">${UNITS[key]}</span></label>`;
    })
    .join("");
  // The material ironed onto fabric that the layer is cut or printed in.
  const materials = IRON_ON_MATERIALS.filter(
    (material) => ironOnRefusal(layer.name, layer.process, material) === null,
  );
  const iron =
    materials.length > 0
      ? `<select class="c1-choice c1-iron" data-act="iron-on" name="iron-on" title="${escapeHtml(text("layers.ironOnHint"))}" aria-label="${of(text("layers.ironOn"))}">${[
          "",
          ...materials,
        ]
          .map(
            (material) =>
              `<option value="${material}"${(layer.ironOn ?? "") === material ? " selected" : ""}>${escapeHtml(text(material ? `layers.ironOn.${material as IronOnMaterial}` : "layers.ironOn.none"))}</option>`,
          )
          .join("")}</select>`
      : "";
  return menu + fields + iron;
}

/**
 * The change of a layer that a field of its row of the C1 makes, by the name of the
 * field and what it holds now: another tool, with xTool Studio's values; a value of the
 * tool, empty for xTool Studio's own; or iron-on vinyl. Null where the value is wrong.
 */
export function typedC1(
  layer: Layer,
  field: string,
  value: string | boolean,
): LayerPatch | null {
  if (field === "iron-on") {
    if (value === "") {
      return { ironOn: undefined };
    }
    return IRON_ON_MATERIALS.includes(value as IronOnMaterial) &&
      ironOnRefusal(layer.name, layer.process, value as IronOnMaterial) === null
      ? { ironOn: value as IronOnMaterial }
      : null;
  }
  const tool = c1ToolOf(layer) as C1Tool;
  const key = field.slice("c1-".length);
  if (key === "tool") {
    return c1ToolsFor(layer.process).includes(value as C1Tool)
      ? { c1: { tool: value as C1Tool } }
      : null;
  }
  const own: Record<string, unknown> = {
    ...(layer.c1?.tool === tool ? layer.c1 : {}),
    tool,
  };
  if (key === "bleed") {
    own.bleed = value === true;
  } else if (isC1Number(key)) {
    const typed = String(value).trim();
    const number = typed === "" ? undefined : parseMm(typed);
    if (number === null) {
      return null;
    }
    own[key] = number;
  } else {
    own[key] = value;
  }
  const settings = Object.fromEntries(
    Object.entries(own).filter(([, each]) => each !== undefined),
  ) as unknown as C1Settings;
  return c1Problem(settings) === null ? { c1: settings } : null;
}

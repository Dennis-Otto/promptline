/**
 * The sheet of the materials: the library on the left, Promptline's and the user's own,
 * with a new one and the deleted one below it; on the right the one chosen, its name,
 * its thickness and its kerf, also that of each laser module where the user measured
 * one, the standard values and the presets of each process, and
 * its example photos, from the photo of the bed or a picture file. Each change of a
 * field keeps the material as the fields say it. As plain functions, so that the tests
 * run them without a page.
 */
import { Camera, type IconNode, ImagePlus, Plus, Trash2, Undo2 } from "lucide";
import {
  type LibraryView,
  type ListedMaterial,
  MATERIAL_PROCESSES,
  MAX_MATERIAL_NAME,
  MAX_PRESET_NAME,
  MAX_PRESETS,
  MAX_SAMPLES,
  MAX_THICKNESS,
  type MaterialProcess,
  materialName,
  materialPriceFrom,
  newPresetId,
  presetName,
  STANDARD,
  sameModule,
} from "../shared/document/material-library.ts";
import {
  DEFAULT_MODULE,
  LASER_MODULES,
  type Laser,
  type LaserField,
  type LaserModule,
  laserFields as laserFieldsOf,
  laserOnly,
  laserProblem,
  type Material,
  type MaterialPrice,
  MODULE_NAMES,
  PRICE_UNITS,
  type Preset,
} from "../shared/document/materials.ts";
import { MAX_KERF } from "../shared/document/model.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";

/** The values of a preset that a new one starts from where its process has none. */
const FIRST_LASER: Laser = { power: 50, speed: 100, passes: 1 };

/** An icon of Lucide with the class of the sheet, smaller in a small button. */
function icon(node: IconNode, small = false): string {
  return iconSvg(node).replace(
    'class="lucide"',
    `class="lucide material-icon${small ? " small" : ""}"`,
  );
}

/** The parts of the sheet that stay: the list and its buttons, the details, the refusal and the buttons below. */
export function materialsSheetHtml(locale: Locale): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  return (
    '<div class="materials-body">' +
    '<div class="materials-side">' +
    `<div class="materials-list" role="listbox" aria-label="${say("materials.list")}"></div>` +
    '<div class="materials-deleted" hidden></div>' +
    '<div class="materials-list-buttons">' +
    `<button type="button" class="material-button" data-materials-act="new">${icon(Plus)}<span>${say("materials.new")}</span></button>` +
    `<button type="button" class="material-button" data-materials-act="delete">${say("materials.delete")}</button>` +
    "</div></div>" +
    '<div class="materials-detail"></div>' +
    "</div>" +
    '<p class="refusal material-refusal" role="alert" hidden></p>' +
    '<div class="alert-buttons">' +
    `<button type="button" class="material-button other" data-materials-act="restore">${say("materials.restore")}</button>` +
    `<button type="button" class="material-button wide default" data-materials-act="done">${say("materials.done")}</button>` +
    "</div>"
  );
}

/** The materials of the library as options, the one chosen marked, each with its thickness. */
export function materialListHtml(
  view: LibraryView,
  chosen: string | null,
  locale: Locale,
): string {
  const text = textOf(locale);
  // One stop for the Tab key, from which the arrow keys go on.
  const stop = chosen ?? view.materials[0]?.id;
  return view.materials
    .map((material) => {
      const name = escapeHtml(material.name[locale]);
      return (
        `<button type="button" role="option" class="material-item" data-material="${escapeHtml(material.id)}" aria-selected="${material.id === chosen}" title="${name}" tabindex="${material.id === stop ? 0 : -1}">` +
        `<span class="material-item-name">${name}</span>` +
        `<span class="material-item-thickness">${escapeHtml(formatValue(material.thickness, locale))} mm</span>` +
        // A mark for the materials of the user's and those changed, as the details say.
        (material.origin === "built-in"
          ? ""
          : `<span class="material-item-origin" title="${escapeHtml(text(`materials.origin.${material.origin}`))}">●</span>`) +
        "</button>"
      );
    })
    .join("");
}

/** Promptline's materials that were deleted, each with a button that brings it back alone; empty for none. */
export function deletedMaterialsHtml(
  view: LibraryView,
  locale: Locale,
): string {
  const text = textOf(locale);
  return view.deleted.length === 0
    ? ""
    : `<p class="materials-deleted-title">${escapeHtml(text("materials.deleted"))}</p>${view.deleted
        .map(({ id, name }) => {
          const back = escapeHtml(
            text("materials.bringBack", { name: name[locale] }),
          );
          return (
            '<div class="material-deleted">' +
            `<span class="material-item-name" title="${escapeHtml(name[locale])}">${escapeHtml(name[locale])}</span>` +
            `<button type="button" class="material-back" data-material-back="${escapeHtml(id)}" aria-label="${back}" title="${back}">${icon(Undo2, true)}</button>` +
            "</div>"
          );
        })
        .join("")}`;
}

/**
 * The place in the list of materials that a key goes to from the one at `at` of `count`:
 * the arrows to the one below or above, Home and End to the first and the last; null for
 * another key, or where there is none.
 */
export function materialStep(
  key: string,
  at: number,
  count: number,
): number | null {
  const to = {
    ArrowDown: at + 1,
    ArrowUp: at - 1,
    Home: 0,
    End: count - 1,
  }[key];
  return to === undefined || at < 0 || to < 0 || to >= count ? null : to;
}

/** A number as the fields show it, with the decimal mark of the language. */
function formatValue(value: number, locale: Locale): string {
  const shown = String(Math.round(value * 1000) / 1000);
  return locale === "de" ? shown.replace(".", ",") : shown;
}

/** The three fields of what the laser does, named by a prefix, with their units. */
function laserFields(
  prefix: string,
  laser: Laser | undefined,
  label: string,
  locale: Locale,
): string {
  const text = textOf(locale);
  return (["power", "speed", "passes"] as const)
    .map((key) => {
      const unit = key === "power" ? "%" : key === "speed" ? "mm/s" : "×";
      const name = text(`materials.${key}`);
      return (
        `<label class="material-value"><input class="material-input small value" name="${prefix}:${key}" value="${laser ? escapeHtml(formatValue(laser[key], locale)) : ""}" placeholder="–" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(text("materials.valueOf", { value: name, preset: label }))}" title="${escapeHtml(name)}">` +
        `<span class="unit">${unit}</span></label>`
      );
    })
    .join("");
}

/** A process with its standard values and the user's presets, each row of fields, and the button that adds one. */
function processHtml(
  material: Material,
  process: MaterialProcess,
  locale: Locale,
): string {
  const text = textOf(locale);
  const standard = text("presets.standard");
  const presets = material.presets?.[process] ?? [];
  const rows =
    `<div class="material-preset" data-preset="${STANDARD}">` +
    `<span class="material-preset-label">${escapeHtml(standard)}</span>` +
    laserFields(
      `${process}:${STANDARD}`,
      material.laser[process],
      standard,
      locale,
    ) +
    "<span></span></div>" +
    presets
      .map((preset) => {
        const name = escapeHtml(preset.name);
        const remove = escapeHtml(
          text("materials.deletePreset", { name: preset.name }),
        );
        return (
          `<div class="material-preset" data-preset="${escapeHtml(preset.id)}">` +
          `<span class="material-preset-name"><input class="material-input small" name="${process}:${escapeHtml(preset.id)}:name" value="${name}" maxlength="${MAX_PRESET_NAME}" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(text("materials.presetName"))}">` +
          // The module that the values are for, where it is another than the CO2 of the standard values.
          (preset.module === undefined || preset.module === DEFAULT_MODULE
            ? ""
            : `<small class="material-preset-module">${escapeHtml(MODULE_NAMES[preset.module])}</small>`) +
          "</span>" +
          laserFields(
            `${process}:${escapeHtml(preset.id)}`,
            preset.laser,
            preset.name,
            locale,
          ) +
          `<button type="button" class="material-icon-button" data-preset-delete="${process}:${escapeHtml(preset.id)}" aria-label="${remove}" title="${remove}">${icon(Trash2, true)}</button>` +
          "</div>"
        );
      })
      .join("");
  return (
    `<section class="material-process" data-process="${process}">` +
    `<h3 class="material-heading"><span>${escapeHtml(text(`process.${process}`))}</span>` +
    `<button type="button" class="material-add-preset" data-preset-add="${process}"${presets.length >= MAX_PRESETS ? " disabled" : ""}>${icon(Plus, true)}<span>${escapeHtml(text("materials.addPreset"))}</span></button></h3>` +
    rows +
    "</section>"
  );
}

/** When an example photo was kept, as a date of the language. */
function takenDate(taken: string, locale: Locale): string {
  const date = new Date(taken);
  return Number.isNaN(date.getTime())
    ? taken
    : date.toLocaleDateString(locale === "de" ? "de-DE" : "en-GB");
}

/**
 * The details of a material: its name, thickness and kerf and where it comes from;
 * the standard values and the presets of each process; its example photos, with the
 * buttons that add one from the photo of the bed, where the drawing has one, or from a
 * picture file.
 */
export function materialDetailHtml(
  material: ListedMaterial,
  locale: Locale,
  bed: boolean,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const samples = material.samples ?? [];
  const full = samples.length >= MAX_SAMPLES;
  return (
    `<div class="material-fields" data-material="${escapeHtml(material.id)}">` +
    `<label class="material-field material-name"><span>${say("materials.name")}</span><input class="material-input" name="name" value="${escapeHtml(material.name[locale])}" maxlength="${MAX_MATERIAL_NAME}" autocomplete="off" spellcheck="false"></label>` +
    `<label class="material-field"><span>${say("materials.thickness")}</span><span class="material-number"><input class="material-input number" name="thickness" value="${escapeHtml(formatValue(material.thickness, locale))}" inputmode="decimal" autocomplete="off" spellcheck="false"><span class="unit">mm</span></span></label>` +
    `<label class="material-field" title="${say("materials.kerfHint")}"><span>${say("materials.kerf")}</span><span class="material-number"><input class="material-input number" name="kerf" value="${material.kerf ? escapeHtml(formatValue(material.kerf, locale)) : ""}" placeholder="–" inputmode="decimal" autocomplete="off" spellcheck="false"><span class="unit">mm</span></span></label>` +
    priceHtml(material.price, locale) +
    `<p class="material-origin">${say(`materials.origin.${material.origin}`)}</p>` +
    "</div>" +
    kerfsHtml(material, locale) +
    `<p class="material-hint">${say("materials.processHint")}</p>` +
    MATERIAL_PROCESSES.map((process) =>
      processHtml(material, process, locale),
    ).join("") +
    `<section class="material-samples-section"><h3 class="material-heading"><span>${say("materials.samples")}</span></h3>` +
    `<p class="material-hint">${say("materials.samplesHint")}</p>` +
    '<div class="material-samples">' +
    (samples.length === 0
      ? `<p class="material-note">${say("materials.noSamples")}</p>`
      : samples
          .map((sample) => {
            const when = text(
              sample.source === "bed"
                ? "materials.sampleBed"
                : "materials.sampleFile",
              { date: takenDate(sample.taken, locale) },
            );
            return (
              `<figure class="material-sample" title="${escapeHtml(when)}"><img class="material-thumbnail" src="${escapeHtml(sample.thumbnail)}" alt="${escapeHtml(when)}">` +
              `<button type="button" class="material-icon-button on-sample" data-sample-delete="${escapeHtml(sample.id)}" aria-label="${say("materials.deleteSample")}" title="${say("materials.deleteSample")}">${icon(Trash2, true)}</button></figure>`
            );
          })
          .join("")) +
    "</div>" +
    '<div class="material-sample-buttons">' +
    `<button type="button" class="material-button" data-materials-act="sample-bed" title="${say(bed ? "materials.fromBedHint" : "materials.noBed")}"${bed && !full ? "" : " disabled"}>${icon(Camera)}<span>${say("materials.fromBed")}</span></button>` +
    `<button type="button" class="material-button" data-materials-act="sample-file" title="${say("materials.fromFileHint")}"${full ? " disabled" : ""}>${icon(ImagePlus)}<span>${say("materials.fromFile")}</span></button>` +
    "</div></section>"
  );
}

/**
 * The kerf of each module of the X1, a field each that shows it where the user measured
 * one for it, folded away while there is none; else the kerf of the material counts.
 */
function kerfsHtml(material: Material, locale: Locale): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  return (
    `<details class="material-kerfs"${material.kerfs ? " open" : ""}><summary class="material-kerfs-title">${say("materials.kerfs")}</summary>` +
    `<p class="material-hint">${say("materials.kerfsHint")}</p><div class="material-fields">` +
    LASER_MODULES.map((module) => {
      const own = material.kerfs?.[module];
      return `<label class="material-field"><span>${escapeHtml(MODULE_NAMES[module])}</span><span class="material-number"><input class="material-input number" name="kerf:${module}" value="${own === undefined ? "" : escapeHtml(formatValue(own, locale))}" placeholder="${say("materials.kerfAsAbove")}" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(text("materials.kerfOf", { module: MODULE_NAMES[module] }))}"><span class="unit">mm</span></span></label>`;
    }).join("") +
    "</div></details>"
  );
}

/**
 * The fields of the price of a material: its amount and what it is for, a sheet, a m²
 * or a piece, or none; and the size of the sheet, which only a price per sheet takes.
 */
function priceHtml(price: MaterialPrice | undefined, locale: Locale): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const value = (number: number | undefined) =>
    number === undefined ? "" : escapeHtml(formatValue(number, locale));
  const per = price?.per ?? "";
  const sheet = price?.per === "sheet" ? price : undefined;
  const field = (name: string, shown: string, label: string) =>
    `<input class="material-input number" name="${name}" value="${shown}" placeholder="–" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="${label}">`;
  return (
    `<label class="material-field" title="${say("materials.priceHint")}"><span>${say("materials.price")}</span><span class="material-number">` +
    field("price-amount", value(price?.amount), say("materials.price")) +
    `<select class="material-input" name="price-per" aria-label="${say("materials.priceFor")}">` +
    ["", ...PRICE_UNITS]
      .map(
        (unit) =>
          `<option value="${unit}"${unit === per ? " selected" : ""}>${say(`materials.pricePer.${unit || "none"}` as MessageKey)}</option>`,
      )
      .join("") +
    "</select></span></label>" +
    `<label class="material-field" title="${say("materials.priceHint")}"><span>${say("materials.priceSheet")}</span><span class="material-number">` +
    field("price-width", value(sheet?.width), say("materials.priceWidth")) +
    '<span class="unit">×</span>' +
    field("price-height", value(sheet?.height), say("materials.priceHeight")) +
    '<span class="unit">mm</span></span></label>'
  );
}

/** A number as the user types it, with a point or a comma; null for none or one that is wrong. */
function numberOf(typed: string): number | null {
  const value = Number(typed.trim().replace(",", "."));
  return typed.trim() === "" || !Number.isFinite(value) ? null : value;
}

/**
 * What a field says that showed a number `before`: that number itself while the field
 * still shows it, as it shows no more than three decimals, so that a sheet of 1.5875 mm
 * stays one when its name changes; else what was typed.
 */
function keptNumber(
  typed: string,
  before: number | undefined,
  locale: Locale,
): number | null {
  return before !== undefined && typed === formatValue(before, locale)
    ? before
    : numberOf(typed);
}

/**
 * What the laser does by three fields: none where all are empty, else the power with
 * the speed and the passes, 100 mm/s and one pass where they are empty, as the fields
 * of a layer take them; the name of the field that is wrong where one is. What the sheet
 * has no field for, the lines per cm, the dots of a picture and the beam, stays as it
 * was `before`.
 */
function typedLaser(
  read: (key: string) => string,
  prefix: string,
  before: Laser | undefined,
  locale: Locale,
): Laser | null | { readonly wrong: string } {
  const [power, speed, passes] = (["power", "speed", "passes"] as const).map(
    (key) => read(`${prefix}:${key}`),
  ) as [string, string, string];
  if (power === "" && speed === "" && passes === "") {
    return null;
  }
  const value = (key: "power" | "speed" | "passes", typed: string) =>
    keptNumber(typed, before?.[key], locale) ?? Number.NaN;
  const typed = {
    power: value("power", power),
    speed: speed === "" ? 100 : value("speed", speed),
    passes: passes === "" ? 1 : value("passes", passes),
  };
  for (const key of ["power", "speed", "passes"] as const) {
    if (laserProblem({ ...FIRST_LASER, [key]: typed[key] })) {
      return { wrong: `${prefix}:${key}` };
    }
  }
  return laserOnly({ ...before, ...typed });
}

/** The material as the fields of the sheet say it, or the text of why not and the field it is about. */
export type SheetMaterial =
  | { readonly material: Material }
  | { readonly refused: MessageKey; readonly field: string };

/**
 * The material as the fields of its details say it, by their names: the name, which
 * keeps the names of both languages where it stays, the thickness, the kerf, measured
 * once the user changed it, the standard values of each process and each preset with
 * its name.
 */
export function sheetMaterial(
  material: Material,
  values: Readonly<Record<string, string>>,
  locale: Locale,
): SheetMaterial {
  const read = (key: string) => (values[key] ?? "").trim();
  const name = materialName(read("name"));
  if (!name) {
    return { refused: "materials.refused.name", field: "name" };
  }
  const thickness = keptNumber(read("thickness"), material.thickness, locale);
  if (thickness === null || thickness <= 0 || thickness > MAX_THICKNESS) {
    return { refused: "materials.refused.thickness", field: "thickness" };
  }
  const kerf =
    read("kerf") === "" ? 0 : keptNumber(read("kerf"), material.kerf, locale);
  if (kerf === null || kerf < 0 || kerf > MAX_KERF) {
    return { refused: "materials.refused.kerf", field: "kerf" };
  }
  const kerfs: Partial<Record<LaserModule, number>> = {};
  for (const module of LASER_MODULES) {
    const name = `kerf:${module}`;
    const before = material.kerfs?.[module];
    // The kerf of a module stays where the sheet shows no field of it; an empty one takes it away.
    const typed =
      values[name] === undefined
        ? before
        : read(name) === ""
          ? undefined
          : keptNumber(read(name), before, locale);
    if (typed === null || (typed ?? 0) < 0 || (typed ?? 0) > MAX_KERF) {
      return { refused: "materials.refused.kerf", field: name };
    }
    if (typed !== undefined) {
      kerfs[module] = typed;
    }
  }
  // A price that came after the fields were drawn, as by an agent, stays as it is.
  const price =
    values["price-per"] === undefined
      ? material.price
      : typedPrice(read, material.price, locale);
  if (typeof price === "string") {
    return {
      refused:
        price === "price-per"
          ? "materials.refused.priceFor"
          : "materials.refused.price",
      field: price,
    };
  }
  const laser: Partial<Record<MaterialProcess, Laser>> = {};
  const presets: Partial<Record<MaterialProcess, Preset[]>> = {};
  for (const process of MATERIAL_PROCESSES) {
    const standard = typedLaser(
      read,
      `${process}:${STANDARD}`,
      material.laser[process],
      locale,
    );
    if (standard && "wrong" in standard) {
      return { refused: "refused.laser", field: standard.wrong };
    }
    if (standard) {
      laser[process] = standard;
    }
    const kept: Preset[] = [];
    for (const preset of material.presets?.[process] ?? []) {
      const prefix = `${process}:${preset.id}`;
      // A preset that came after the fields were drawn, as by an agent, stays as it is.
      if (values[`${prefix}:name`] === undefined) {
        kept.push(preset);
        continue;
      }
      const own = presetName(read(`${prefix}:name`));
      // Two modules may each have a preset of one name.
      const taken = kept.some(
        (each) =>
          sameModule(each.module, preset.module) &&
          each.name.toLowerCase() === own.toLowerCase(),
      );
      if (!own || own.toLowerCase() === STANDARD || taken) {
        return {
          refused: "materials.refused.presetName",
          field: `${prefix}:name`,
        };
      }
      const typed = typedLaser(read, prefix, preset.laser, locale);
      if (typed === null || "wrong" in typed) {
        return {
          refused: "refused.laser",
          field: typed?.wrong ?? `${prefix}:power`,
        };
      }
      kept.push({ ...preset, name: own, laser: typed });
    }
    if (kept.length > 0) {
      presets[process] = kept;
    }
  }
  const {
    kerf: _kerf,
    kerfs: _kerfs,
    kerfMeasured,
    presets: _presets,
    price: _price,
    ...rest
  } = material as Material & { kerf?: number };
  return {
    material: {
      ...rest,
      name:
        name === material.name[locale] ? material.name : { en: name, de: name },
      thickness,
      laser,
      ...(kerf > 0 ? { kerf } : {}),
      // A kerf that the user types in is their own, no longer an estimate.
      ...(kerfMeasured || kerf !== (material.kerf ?? 0)
        ? { kerfMeasured: true }
        : {}),
      ...(Object.keys(kerfs).length > 0 ? { kerfs } : {}),
      ...(Object.keys(presets).length > 0 ? { presets } : {}),
      ...(price ? { price } : {}),
    },
  };
}

/**
 * The price of a material as its fields say it: none where it is for nothing; else the
 * name of the field that is wrong, the amount, a side of the sheet, or what an amount is
 * for where the material had no price `before` that this takes away.
 */
function typedPrice(
  read: (key: string) => string,
  before: MaterialPrice | undefined,
  locale: Locale,
): MaterialPrice | undefined | string {
  const per = read("price-per");
  if (per === "") {
    return !before && read("price-amount") !== "" ? "price-per" : undefined;
  }
  const sheet = before?.per === "sheet" ? before : undefined;
  const amount = keptNumber(read("price-amount"), before?.amount, locale);
  if (!materialPriceFrom({ per: "m2", amount })) {
    return "price-amount";
  }
  const width = keptNumber(read("price-width"), sheet?.width, locale);
  const height = keptNumber(read("price-height"), sheet?.height, locale);
  return (
    materialPriceFrom({ per, amount, width, height }) ??
    (materialPriceFrom({ per, amount, width, height: width })
      ? "price-height"
      : "price-width")
  );
}

/**
 * The material with a new preset of a process, by a name that no other of it has,
 * starting from the standard values, else those of its last preset.
 */
export function presetAdded(
  material: Material,
  process: MaterialProcess,
  locale: Locale,
): Material {
  const text = textOf(locale);
  const presets = material.presets?.[process] ?? [];
  const names = new Set(presets.map((each) => each.name.toLowerCase()));
  let number = 1;
  while (names.has(text("materials.newPreset", { number }).toLowerCase())) {
    number += 1;
  }
  const standard = material.laser[process];
  const last = standard ? undefined : presets[presets.length - 1];
  const laser = standard ?? last?.laser ?? FIRST_LASER;
  return {
    ...material,
    presets: {
      ...material.presets,
      [process]: [
        ...presets,
        {
          id: newPresetId(material),
          name: text("materials.newPreset", { number }),
          laser,
          module: last?.module ?? DEFAULT_MODULE,
        },
      ],
    },
  };
}

/** The values of a laser as the sheet of a preset says them, each with its unit. */
const VALUE_UNITS: Readonly<Record<Exclude<LaserField, "beam">, string>> = {
  power: " %",
  speed: " mm/s",
  passes: "×",
  lines: "/cm",
  dpi: " DPI",
  dot: " µs",
};

/**
 * What a preset of a process keeps of a laser, in words: the values that the panel of
 * its module shows, such as "30 %, 200 µs, 300 DPI, 1×" for a picture on the diode.
 */
export function laserText(
  laser: Laser,
  process: MaterialProcess,
  module: LaserModule,
  locale: Locale,
): string {
  return laserFieldsOf(process, module, laser.beam)
    .flatMap((field) => {
      if (field === "beam") {
        return laser.beam ? [textOf(locale)(`layers.beam.${laser.beam}`)] : [];
      }
      const value = laser[field];
      return value === undefined
        ? []
        : [`${formatValue(value, locale)}${VALUE_UNITS[field]}`];
    })
    .join(", ");
}

/** What the small sheet of a preset asks: its title, what it keeps, the name it starts from and its button. */
export interface PresetAsk {
  readonly title: MessageKey;
  readonly detail: string;
  readonly name: string;
  readonly button: MessageKey;
}

/** The small sheet that names a preset, to keep the values of a layer or to rename one. */
export function presetSheetHtml(ask: PresetAsk, locale: Locale): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  return (
    `<header><h2 id="preset-title">${say(ask.title)}</h2></header>` +
    `<p class="preset-detail">${escapeHtml(ask.detail)}</p>` +
    `<label class="preset-name"><span>${say("presets.name")}</span><input class="material-input" name="preset-name" value="${escapeHtml(ask.name)}" placeholder="${say("presets.placeholder")}" maxlength="${MAX_PRESET_NAME}" autocomplete="off" spellcheck="false"></label>` +
    '<p class="refusal material-refusal" role="alert" hidden></p>' +
    '<div class="alert-buttons">' +
    `<button type="button" class="material-button wide" data-preset-act="cancel">${say("file.cancel")}</button>` +
    `<button type="submit" class="material-button wide default">${say(ask.button)}</button>` +
    "</div>"
  );
}

/**
 * Whether a preset of a process may take a name: one at all, other than Standard,
 * and, for a renamed one, of no other preset of the process.
 */
export function presetNameFree(
  material: Material,
  process: MaterialProcess,
  name: string,
  renamed: string | null,
): boolean {
  const tidy = presetName(name).toLowerCase();
  const presets = material.presets?.[process] ?? [];
  const module = presets.find((each) => each.id === renamed)?.module;
  return (
    tidy !== "" &&
    tidy !== STANDARD &&
    (renamed === null ||
      !presets.some(
        (each) =>
          each.id !== renamed &&
          sameModule(each.module, module) &&
          each.name.toLowerCase() === tidy,
      ))
  );
}

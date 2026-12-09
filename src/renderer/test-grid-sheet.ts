/**
 * The sheet of a material test: the material of the user's library and what the laser
 * does, the powers and the speeds from one value to another in so many steps, how often
 * it runs, and the size of a cell. The ranges start around the standard values of the
 * material. Each cell gets a layer of its own with its values; lasered once on a rest
 * of the material, the best cell shows the values, which become a preset. Plain
 * functions, for the tests.
 */
import type { Material } from "../shared/document/materials.ts";
import type { Process } from "../shared/document/model.ts";
import {
  MAX_TEST_SIDE,
  materialGrid,
  startRanges,
  TEST_PROCESSES,
  type TestGrid,
} from "../shared/document/test-grid.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** About how large a test grid is on the artboard, in mm, with its labels and its title. */
export function gridSize(grid: TestGrid): { width: number; height: number } {
  const cell = grid.cell ?? 10;
  const gap = grid.gap ?? 4;
  return {
    width: 16 + grid.speeds.length * (cell + gap) - gap,
    height: (grid.title ? 8 : 0) + 12 + grid.powers.length * (cell + gap) - gap,
  };
}

const field = (name: string, value: string | number, width = "") =>
  `<input name="${name}" value="${escapeHtml(String(value))}" inputmode="decimal" autocomplete="off"${width ? ` class="${width}"` : ""}>`;

/**
 * The choice of a material of the library, the one chosen selected, and none for a test
 * of no material; the materials that `can` takes only.
 */
export function materialChoice(
  materials: readonly Material[],
  chosen: string | null,
  locale: Locale,
  can: (material: Material) => boolean = () => true,
): string {
  const text = textOf(locale);
  return (
    `<select name="material"><option value=""${chosen ? "" : " selected"}>${escapeHtml(text("grid.noMaterial"))}</option>` +
    materials
      .filter(can)
      .map(
        (each) =>
          `<option value="${escapeHtml(each.id)}"${each.id === chosen ? " selected" : ""}>${escapeHtml(each.name[locale])}</option>`,
      )
      .join("") +
    "</select>"
  );
}

/**
 * The form of the sheet as HTML: the material and the process chosen, with the ranges
 * that they start with, and the material's name as the title it suggests.
 */
export function testGridSheetHtml(
  process: Process = "engrave-vector",
  locale: Locale = "en",
  materials: readonly Material[] = [],
  chosen: string | null = null,
): string {
  const text = textOf(locale);
  const material = materials.find((each) => each.id === chosen) ?? null;
  const start = startRanges(process, material?.laser[process]);
  const decimal = (value: number) => formatNumber(locale, value);
  const range = (
    name: "power" | "speed",
    values: { from: number; to: number },
    unit: string,
  ) =>
    `<span class="range">${field(`${name}From`, decimal(values.from), "short")}<span class="dash">–</span>${field(`${name}To`, decimal(values.to), "short")}<span class="unit">${unit}</span></span>`;
  const processes = TEST_PROCESSES.map(
    (each) =>
      `<option value="${each}"${each === process ? " selected" : ""}>${escapeHtml(text(`process.${each}`))}</option>`,
  ).join("");
  const placeholder = material?.name[locale] ?? text("grid.labelHint");
  return (
    `<p class="hint">${escapeHtml(text("grid.hint"))}</p>` +
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("grid.material"))}</span>${materialChoice(materials, material?.id ?? null, locale)}</label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.process"))}</span><select name="process">${processes}</select></label>` +
    `<label class="setting"><span title="${escapeHtml(text("grid.powerHint"))}">${escapeHtml(text("grid.power"))}</span>${range("power", start.power, "%")}</label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.powerSteps"))}</span>${field("powerSteps", start.power.steps, "short")}</label>` +
    `<label class="setting"><span title="${escapeHtml(text("grid.speedHint"))}">${escapeHtml(text("grid.speed"))}</span>${range("speed", start.speed, "mm/s")}</label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.speedSteps"))}</span>${field("speedSteps", start.speed.steps, "short")}</label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.passes"))}</span>${field("passes", start.passes, "short")}</label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.cell"))}</span><span class="with-unit">${field("cell", 10)}<span class="unit">mm</span></span></label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.gap"))}</span><span class="with-unit">${field("gap", 4)}<span class="unit">mm</span></span></label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.label"))}</span><input name="title" class="title" maxlength="60" autocomplete="off" placeholder="${escapeHtml(placeholder)}"></label>` +
    `</div><p class="grid-summary"></p><p class="refusal" hidden></p>` +
    `<div class="alert-buttons"><button type="button" data-grid="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("grid.make"))}</button></div>`
  );
}

/** The test grid from the values of the form, of the material chosen, or why it isn't one. */
export function readTestGridSheet(
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
  materials: readonly Material[] = [],
): TestGrid | string {
  const text = textOf(locale);
  const number = (name: string) => parseMm(values[name] ?? "");
  const process = (TEST_PROCESSES as readonly string[]).includes(
    values.process ?? "",
  )
    ? (values.process as Process)
    : "engrave-vector";
  const [powerFrom, powerTo, speedFrom, speedTo] = [
    number("powerFrom"),
    number("powerTo"),
    number("speedFrom"),
    number("speedTo"),
  ];
  const [powerSteps, speedSteps, passes] = [
    number("powerSteps"),
    number("speedSteps"),
    number("passes"),
  ];
  const [cell, gap] = [number("cell"), number("gap")];
  const within = (value: number | null, low: number, high: number) =>
    value !== null && value >= low && value <= high;
  if (!(within(powerFrom, 1, 100) && within(powerTo, 1, 100))) {
    return text("grid.refusedPower");
  }
  if (!(within(speedFrom, 0.1, 1000) && within(speedTo, 0.1, 1000))) {
    return text("grid.refusedSpeed");
  }
  const whole = (value: number | null) =>
    value !== null &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_TEST_SIDE;
  if (!(whole(powerSteps) && whole(speedSteps))) {
    return text("grid.refusedSteps", { most: MAX_TEST_SIDE });
  }
  if (!(passes !== null && Number.isInteger(passes) && within(passes, 1, 50))) {
    return text("grid.refusedPasses");
  }
  if (!(within(cell, 2, 100) && within(gap, 0, 50))) {
    return text("grid.refusedCell");
  }
  const title = (values.title ?? "").trim().slice(0, 60);
  return materialGrid({
    process,
    material: materials.find((each) => each.id === values.material) ?? null,
    locale,
    power: {
      from: powerFrom as number,
      to: powerTo as number,
      steps: powerSteps as number,
    },
    speed: {
      from: speedFrom as number,
      to: speedTo as number,
      steps: speedSteps as number,
    },
    passes: passes as number,
    cell: cell as number,
    gap: gap as number,
    title,
    powerLabel: text("grid.axisPower"),
    speedLabel: text("grid.axisSpeed"),
    decimal: locale === "de" ? "," : ".",
  });
}

/** What the sheet says of the grid that its values make: how many cells, how large. */
export function testGridSummary(
  read: TestGrid | string,
  locale: Locale = "en",
): string {
  if (typeof read === "string") {
    return "";
  }
  const { width, height } = gridSize(read);
  const mm = (value: number) => formatNumber(locale, String(Math.round(value)));
  return textOf(locale)("grid.summary", {
    count: read.powers.length * read.speeds.length,
    width: mm(width),
    height: mm(height),
  });
}

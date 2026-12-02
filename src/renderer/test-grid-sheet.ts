/**
 * The sheet of a material test: what the laser does, the powers and the speeds from
 * one value to another in so many steps, how often it runs, and the size of a square.
 * Each square gets a layer of its own with its values; lasered once on a rest of the
 * material, the best square shows the values. Plain functions, for the tests.
 */
import type { Process } from "../shared/document/model.ts";
import {
  defaultTestGrid,
  MAX_TEST_SIDE,
  type TestGrid,
} from "../shared/document/test-grid.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** The processes that a material test tries. */
export const TEST_PROCESSES = ["engrave-vector", "cut", "score"] as const;

/** Values from one to another in so many even steps, rounded as the laser takes them. */
export function spread(from: number, to: number, count: number): number[] {
  if (count <= 1) {
    return [from];
  }
  return Array.from({ length: count }, (_, at) => {
    const value = from + ((to - from) * at) / (count - 1);
    return value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  });
}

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

/** The form of the sheet as HTML, with the values that a process starts with. */
export function testGridSheetHtml(
  process: Process = "engrave-vector",
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const start = defaultTestGrid(process);
  const range = (
    name: "power" | "speed",
    values: readonly number[],
    unit: string,
  ) =>
    `<span class="range">${field(`${name}From`, values[0] as number, "short")}<span class="dash">–</span>${field(`${name}To`, values.at(-1) as number, "short")}<span class="unit">${unit}</span></span>`;
  const processes = TEST_PROCESSES.map(
    (each) =>
      `<option value="${each}"${each === process ? " selected" : ""}>${escapeHtml(text(`process.${each}`))}</option>`,
  ).join("");
  return (
    `<p class="hint">${escapeHtml(text("grid.hint"))}</p>` +
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("grid.label"))}</span><input name="title" class="title" maxlength="60" autocomplete="off" placeholder="${escapeHtml(text("grid.labelHint"))}"></label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.process"))}</span><select name="process">${processes}</select></label>` +
    `<label class="setting"><span title="${escapeHtml(text("grid.powerHint"))}">${escapeHtml(text("grid.power"))}</span>${range("power", start.powers, "%")}</label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.powerSteps"))}</span>${field("powerSteps", start.powers.length, "short")}</label>` +
    `<label class="setting"><span title="${escapeHtml(text("grid.speedHint"))}">${escapeHtml(text("grid.speed"))}</span>${range("speed", start.speeds, "mm/s")}</label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.speedSteps"))}</span>${field("speedSteps", start.speeds.length, "short")}</label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.passes"))}</span>${field("passes", 1, "short")}</label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.cell"))}</span><span class="with-unit">${field("cell", 10)}<span class="unit">mm</span></span></label>` +
    `<label class="setting"><span>${escapeHtml(text("grid.gap"))}</span><span class="with-unit">${field("gap", 4)}<span class="unit">mm</span></span></label>` +
    `</div><p class="grid-summary"></p><p class="refusal" hidden></p>` +
    `<div class="alert-buttons"><button type="button" data-grid="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("grid.make"))}</button></div>`
  );
}

/** The test grid from the values of the form, or why it isn't one. */
export function readTestGridSheet(
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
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
  return {
    process,
    ...(title ? { title } : {}),
    powerLabel: text("grid.axisPower"),
    speedLabel: text("grid.axisSpeed"),
    powers: spread(
      powerFrom as number,
      powerTo as number,
      powerSteps as number,
    ),
    speeds: spread(
      speedFrom as number,
      speedTo as number,
      speedSteps as number,
    ),
    passes: passes as number,
    cell: cell as number,
    gap: gap as number,
  };
}

/** What the sheet says of the grid that its values make: how many squares, how large. */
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

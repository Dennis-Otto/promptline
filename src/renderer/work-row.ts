/**
 * The first row of the inspector of a selection: what the machine does with it, as a
 * list to choose from, and under it the layer that has its power and speed, a button
 * that leads there, which says where the values are missing yet. As plain functions, so
 * that the tests run them without a page.
 */
import {
  isLaserMachine,
  isO1,
  machineOf,
} from "../shared/document/machines.ts";
import { moduleKind } from "../shared/document/materials.ts";
import type { Document, Process } from "../shared/document/model.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import type { Work } from "./tools/work.ts";

/** What the row shows, in the words of the window. */
export interface WorkRow {
  /** Who does it: the laser, the cutter, the printer or the machine. */
  readonly label: string;
  readonly process: Process | null;
  readonly choices: readonly { process: Process; label: string }[];
  /** The layer and its values, or that no material gives any yet; absent for objects of several layers. */
  readonly values?: { readonly text: string; readonly missing: boolean };
}

/** What a process is called where a machine prints, cuts or lasers. */
export function processName(
  process: Process,
  document: Document,
  locale: Locale,
): string {
  const text = textOf(locale);
  if (process === "none") {
    return text("work.nothing");
  }
  // The O1 prints what Promptline prints and cuts, and cuts nothing.
  return process === "print-and-cut" && isO1(machineOf(document.artboard)?.id)
    ? text("process.print")
    : text(`process.${process}`);
}

/** The machine that does it: the X1 and a machine of the user's are lasers. */
function whoWorks(document: Document, process: Process | null): MessageKey {
  const machine = machineOf(document.artboard)?.id;
  if (process === "print-and-cut" && isLaserMachine(machine)) {
    return "work.machine";
  }
  return isO1(machine)
    ? "work.printer"
    : machine === "c1"
      ? "work.cutter"
      : "work.laser";
}

export function workRow(
  document: Document,
  work: Work,
  locale: Locale,
): WorkRow {
  const text = textOf(locale);
  const { process, layer } = work;
  const machine = machineOf(document.artboard)?.id;
  // The values of a laser: the C1 and the O1 have none of them.
  const lasers =
    layer !== null &&
    layer.process === process &&
    moduleKind(layer.process) !== null &&
    machine !== "c1" &&
    !isO1(machine);
  const laser = lasers ? layer.laser : undefined;
  const number = (value: number) => formatNumber(locale, String(value));
  return {
    label: text(whoWorks(document, process)),
    process,
    choices: work.choices.map((each) => ({
      process: each,
      label: processName(each, document, locale),
    })),
    ...(layer === null
      ? {}
      : {
          values: laser
            ? {
                text: text("work.values", {
                  layer: layer.name,
                  power: number(laser.power),
                  speed: number(laser.speed),
                }),
                missing: false,
              }
            : {
                text:
                  lasers && document.material === undefined
                    ? text("work.noMaterial")
                    : text("work.layer", { layer: layer.name }),
                missing: lasers && document.material === undefined,
              },
        }),
  };
}

export function workRowHtml(row: WorkRow, locale: Locale): string {
  const text = textOf(locale);
  const { process, values } = row;
  const shown = row.choices.find((each) => each.process === process);
  // With one thing alone that it can do, there is nothing to choose.
  const choice =
    row.choices.length === 1 && shown
      ? `<span class="work-only process-${process}">${escapeHtml(shown.label)}</span>`
      : `<select name="work"${process ? ` class="process-${process}"` : ""} title="${escapeHtml(text("work.hint"))}">` +
        (process === null
          ? `<option value="" selected disabled>${escapeHtml(text("inspector.mixed"))}</option>`
          : "") +
        row.choices
          .map(
            (each) =>
              `<option value="${each.process}"${each.process === process ? " selected" : ` data-act="work:${each.process}"`}>${escapeHtml(each.label)}</option>`,
          )
          .join("") +
        "</select>";
  return (
    `<div class="work-row"><label class="field field-select"><span class="label">${escapeHtml(row.label)}</span>${choice}</label>` +
    (values?.missing
      ? `<button type="button" class="work-values missing" data-act="work:material" title="${escapeHtml(text("work.materialHint"))}">${escapeHtml(values.text)}</button>`
      : values
        ? `<button type="button" class="work-values" data-act="work:layer" title="${escapeHtml(text("work.layerHint"))}">${escapeHtml(values.text)}</button>`
        : "") +
    "</div>"
  );
}

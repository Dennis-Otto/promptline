/**
 * What the machine will do, under the findings of the check: each process with its number
 * of objects and its power and speed, so that whoever is about to start sees that the
 * outline is cut and not engraved, and whether a material gave the values at all. As a
 * plain function, so that the tests run it without a page.
 */
import { isO1, machineOf } from "../shared/document/machines.ts";
import {
  type OwnWork,
  ownWorkKey,
} from "../shared/document/material-library.ts";
import { laserOn, moduleKind } from "../shared/document/materials.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  PROCESSES,
  type Process,
} from "../shared/document/model.ts";
import { workWithoutValues } from "../shared/document/without-values.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { processName } from "./work-row.ts";

/** The most values of one process that a line shows; more would say nothing at a glance. */
const MOST_VALUES = 2;

/**
 * The lines of the machine's work as HTML, or nothing where it has none; `own` has the
 * values of the objects with a process of their own. Below them, what has no values: the
 * material to choose where the drawing names none, else the layers by their names.
 */
export function jobHtml(
  document: Document,
  locale: Locale = "en",
  own: OwnWork = {},
): string {
  const text = textOf(locale);
  const machine = machineOf(document.artboard)?.id;
  const lasers = machine !== "c1" && !isO1(machine);
  const number = (value: number) => formatNumber(locale, String(value));
  const counts = new Map<Process, number>();
  const values = new Map<Process, Set<string>>();
  for (const layer of document.layers) {
    const made = (id: Id) => {
      const object = document.objects[id] as DrawObject;
      return object.helper === true
        ? "none"
        : (object.process ?? layer.process);
    };
    for (const id of layer.visible ? layer.objects : []) {
      const process = made(id);
      if (process === "none") {
        continue;
      }
      counts.set(process, (counts.get(process) ?? 0) + 1);
      if (!lasers || !moduleKind(process)) {
        continue;
      }
      const laser =
        laserOn(layer, process) ?? own[ownWorkKey(layer.id, process)];
      if (laser) {
        const { power, speed } = laser;
        const said = text("job.values", {
          power: number(power),
          speed: number(speed),
        });
        values.set(process, (values.get(process) ?? new Set()).add(said));
      }
    }
  }
  if (counts.size === 0) {
    return "";
  }
  const lines = PROCESSES.filter((process) => counts.has(process)).map(
    (process) => {
      const own = [...(values.get(process) ?? [])];
      const said =
        own.length > 0 && own.length <= MOST_VALUES
          ? `<span class="job-values">${escapeHtml(own.join(" · "))}</span>`
          : "";
      return (
        `<li class="job-line process-${process}"><span class="job-name">${escapeHtml(processName(process, document, locale))}</span>` +
        `<span class="job-count">${escapeHtml(text("layers.objects", { count: counts.get(process) as number }))}</span>${said}</li>`
      );
    },
  );
  const without = workWithoutValues(document, own);
  const why = document.material
    ? text("job.noValues", {
        layers: [...new Set(without.map(({ name }) => name))].join(", "),
      })
    : text("job.noMaterial");
  const material =
    without.length > 0
      ? `<p class="job-missing">${escapeHtml(why)} <button type="button" class="job-material" data-material>${escapeHtml(text("job.choose"))}</button></p>`
      : "";
  return `<section class="job"><h3 class="job-title">${escapeHtml(text("job.title"))}</h3><ul class="job-lines">${lines.join("")}</ul>${material}</section>`;
}

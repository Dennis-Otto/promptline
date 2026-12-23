/**
 * What the machine does with the files that just came in, as a card over the canvas: a row
 * for each new layer with its process, which can be changed there, since a file says what is
 * cut only by its colours, its lines and its names. As plain functions, so that the tests
 * run them without a page.
 */
import { isO1, machineOf } from "../shared/document/machines.ts";
import { moduleKind } from "../shared/document/materials.ts";
import type { Document, Layer } from "../shared/document/model.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { processOptions } from "./layers.ts";
import { processName } from "./work-row.ts";

/** A file that came in: its name and the layers that it added, by their ids. */
export interface ImportedFile {
  readonly file: string;
  readonly layers: readonly string[];
}

/** The layers of the files that the document still has, from the top to the bottom, as the panel lists them. */
export function importedLayers(
  document: Document,
  files: readonly ImportedFile[],
): Layer[] {
  const ids = new Set(files.flatMap(({ layers }) => layers));
  return document.layers.filter((layer) => ids.has(layer.id)).reverse();
}

/** Whether a laser runs a layer that has no values yet, as no material is chosen. */
function withoutValues(document: Document, layers: readonly Layer[]): boolean {
  const machine = machineOf(document.artboard)?.id;
  return (
    document.material === undefined &&
    machine !== "c1" &&
    !isO1(machine) &&
    layers.some((layer) => moduleKind(layer.process) && !layer.laser)
  );
}

/** The card as HTML; nothing once the document has none of the layers. */
export function importHtml(
  document: Document,
  files: readonly ImportedFile[],
  locale: Locale,
): string {
  const layers = importedLayers(document, files);
  if (layers.length === 0) {
    return "";
  }
  const text = textOf(locale);
  const printer = isO1(machineOf(document.artboard)?.id);
  const [only] = files;
  const alone = files.length === 1 && only ? only.file : null;
  // The title says the file already, which the names of the layers end with.
  const end = alone ? ` (${alone.replace(/\.(svg|dxf)$/i, "")})` : "";
  const rows = layers.map((layer) => {
    const style = document.objects[layer.objects[0] ?? ""]?.style;
    const color = style?.stroke ?? style?.fill ?? null;
    const { name } = layer;
    const shown = end && name.endsWith(end) ? name.slice(0, -end.length) : name;
    return (
      `<li class="import-row" data-import="${escapeHtml(layer.id)}">` +
      `<svg class="import-swatch" viewBox="0 0 1 1" aria-hidden="true">${color ? `<rect width="1" height="1" fill="${escapeHtml(color)}"></rect>` : ""}</svg>` +
      `<button type="button" class="import-name" title="${escapeHtml(text("import.select"))}"><span class="import-words">${escapeHtml(shown)}</span><span class="import-count">${escapeHtml(text("layers.objects", { count: layer.objects.length }))}</span></button>` +
      `<select class="process process-${layer.process}" aria-label="${escapeHtml(text("layers.process", { name: layer.name }))}">${processOptions(layer.process, text, printer)}</select></li>`
    );
  });
  const title = alone
    ? text("import.title", { file: alone })
    : text("import.titles", { count: files.length });
  return (
    `<header class="import-head"><h2 id="import-card-title">${escapeHtml(title)}</h2><button type="button" class="import-close" aria-label="${escapeHtml(text("note.close"))}" title="${escapeHtml(text("note.close"))}"></button></header>` +
    `<p class="import-hint">${escapeHtml(text("import.hint"))}</p><ul class="import-rows">${rows.join("")}</ul>` +
    (withoutValues(document, layers)
      ? `<p class="import-missing">${escapeHtml(text("job.noMaterial"))} <button type="button" class="import-material">${escapeHtml(text("job.choose"))}</button></p>`
      : "")
  );
}

/** What a screen reader says of a file that came in: each layer with what is done there. */
export function importSaid(
  document: Document,
  file: ImportedFile,
  locale: Locale,
): string {
  const text = textOf(locale);
  return [
    text("import.title", { file: file.file }),
    ...importedLayers(document, [file]).map(
      (layer) =>
        `${layer.name}: ${processName(layer.process, document, locale)}, ${text("layers.objects", { count: layer.objects.length })}.`,
    ),
    text("import.reach"),
  ].join(" ");
}

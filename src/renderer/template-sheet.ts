/**
 * The sheet of the user's templates: a name and a button that keeps the selection, or
 * the drawing, as a template; the templates with their pictures, each to rename or
 * delete; and the fields of the one chosen, which it is put in with. As plain
 * functions, so that the tests run them without a page.
 */
import { Pencil, Trash2 } from "lucide";
import {
  MAX_TEMPLATE_NAME,
  type TemplateView,
} from "../shared/document/templates.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";

/** The parts of the sheet that stay: the row that saves, the grid, the fields and the buttons. */
export function templateSheetHtml(locale: Locale, selected: number): string {
  const text = textOf(locale);
  return (
    `<div class="template-save">` +
    `<input name="template-name" maxlength="${MAX_TEMPLATE_NAME}" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(text("templates.name"))}" placeholder="${escapeHtml(text("templates.name"))}">` +
    `<button type="button" data-template-act="save">${escapeHtml(text(selected > 0 ? "templates.saveSelection" : "templates.saveAll"))}</button></div>` +
    `<div class="template-grid" role="group" aria-label="${escapeHtml(text("templates.title"))}"></div>` +
    '<div class="template-fields"></div>' +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-template-act="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="button" class="default" data-template-act="insert" disabled>${escapeHtml(text("templates.insert"))}</button></div>`
  );
}

/** A picture of SVG as the source of an image, which runs nothing of what it holds. */
export function svgSource(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * The templates as tiles: each its picture and its name, which a click chooses, the
 * one being renamed with its name in a field; a line where there are none.
 */
export function templateGridHtml(
  templates: readonly TemplateView[],
  locale: Locale,
  chosen: string | null,
  renaming: string | null,
): string {
  const text = textOf(locale);
  if (templates.length === 0) {
    return `<p class="template-note">${escapeHtml(text("templates.empty"))}</p>`;
  }
  return templates
    .map((template) => {
      const id = escapeHtml(template.id);
      const name = escapeHtml(template.name);
      const label =
        template.id === renaming
          ? `<input name="template-rename" value="${name}" maxlength="${MAX_TEMPLATE_NAME}" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(text("templates.rename", { name: template.name }))}">`
          : `<span>${name}</span>`;
      return (
        `<div class="template-tile${template.id === chosen ? " chosen" : ""}">` +
        `<button type="button" aria-pressed="${template.id === chosen}" data-template="${id}" title="${name}"><img class="template-preview" src="${svgSource(template.preview)}" alt=""></button>` +
        label +
        `<span class="template-actions">` +
        `<button type="button" class="icon-button" data-template-rename="${id}" title="${escapeHtml(text("templates.rename", { name: template.name }))}" aria-label="${escapeHtml(text("templates.rename", { name: template.name }))}">${iconSvg(Pencil)}</button>` +
        `<button type="button" class="icon-button" data-template-delete="${id}" title="${escapeHtml(text("templates.delete", { name: template.name }))}" aria-label="${escapeHtml(text("templates.delete", { name: template.name }))}">${iconSvg(Trash2)}</button>` +
        "</span></div>"
      );
    })
    .join("");
}

/** Whether a template has fields to fill in, else it comes in as it is. */
export function asksForFields({ fields }: TemplateView): boolean {
  return (
    fields.texts.length + fields.names.length + fields.parameters.length > 0
  );
}

/**
 * The fields of a template to fill in: one for each placeholder, each name that stands
 * in a design and each parameter.
 */
export function templateFieldsHtml(
  template: TemplateView,
  locale: Locale,
): string {
  const text = textOf(locale);
  const { texts, parameters, names } = template.fields;
  if (!asksForFields(template)) {
    return `<p class="template-note">${escapeHtml(text("templates.noFields", { name: template.name }))}</p>`;
  }
  const field = (name: string, value: string, placeholder: string) =>
    `<label class="template-field"><span class="template-field-name">${escapeHtml(name)}</span><input name="field:${escapeHtml(name)}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" autocomplete="off" spellcheck="false"></label>`;
  return (
    `<h3>${escapeHtml(text("templates.fields", { name: template.name }))}</h3>` +
    texts.map((name) => field(name, "", `{${name}}`)).join("") +
    [...names, ...parameters]
      .map(({ name, value }) => field(name, value, value))
      .join("") +
    (names.length > 0
      ? `<p class="template-note">${escapeHtml(text("templates.drawn"))}</p>`
      : "") +
    // A list gives each piece one name, so the design has to have one alone.
    (names.length === 1
      ? `<button type="button" class="template-names" data-template-act="names">${escapeHtml(text("menu.namesList"))}</button>`
      : "")
  );
}

/** The values of the fields of the sheet, by their names, from the pairs of its form. */
export function templateValues(
  pairs: Iterable<[string, FormDataEntryValue]>,
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of pairs) {
    if (key.startsWith("field:") && typeof value === "string" && value.trim()) {
      values[key.slice("field:".length)] = value.trim();
    }
  }
  return values;
}

/**
 * The sheet of the templates, and what a phone asks to be inserted.
 */

import { straightLayout } from "../../../shared/document/along.ts";
import { filled } from "../../../shared/document/series.ts";
import {
  insertTemplateEdit,
  type TemplateView,
} from "../../../shared/document/templates.ts";
import { recipeFields, recipePrompts } from "../../../shared/recipes.ts";
import { askPage } from "../../alerts/index.ts";
import { locale, text } from "../../language.ts";
import {
  asksForFields,
  templateFieldsHtml,
  templateGridHtml,
  templateSheetHtml,
  templateValues,
} from "../../template-sheet.ts";
import { stillThere } from "../../tools/select.ts";
import { note } from "../elements/index.ts";
import { bytesOfUrl, fontFor, fonts, parsedFont } from "../fonts/index.ts";
import { drawAnotherName } from "../lettering/index.ts";
import { openNamesSheet } from "../names/index.ts";
import { sendAll } from "../recipes/index.ts";
import { pointer } from "../rulers/index.ts";
import { current, recipes, selection, setSelection } from "../state/index.ts";
import { outline } from "../text/index.ts";
import { commit } from "../view/index.ts";

// The sheet of the user's templates: the selection, or the drawing, kept by a name; a
// click on one puts it in, or shows its fields first where it has any, at the pointer
// or where it was, in one step. Pencil and bin rename and delete one.
const templateSheet = document.querySelector(
  "#template-sheet",
) as HTMLDialogElement;

const templateForm = document.querySelector(
  "#template-form",
) as HTMLFormElement;

let templatesShown: TemplateView[] = [];

let templateChosen: string | null = null;

let templateRenaming: string | null = null;

let templateAt: [number, number] | null = null;

export async function openTemplateSheet() {
  if (!current) {
    return;
  }
  templateAt = pointer;
  templateChosen = null;
  templateRenaming = null;
  templateForm.innerHTML = templateSheetHtml(
    locale,
    stillThere(current, selection).length,
  );
  templateSheet.showModal();
  templateForm
    .querySelector<HTMLInputElement>('input[name="template-name"]')
    ?.focus();
  showTemplates(await window.app.templates());
}

/** Says why not below the templates; nothing clears it. */
function refuseTemplate(why: string) {
  const refusal = templateForm.querySelector(".refusal") as HTMLElement;
  refusal.textContent = why;
  refusal.hidden = why === "";
}

/** Shows the templates of the library, or why it refused the change. */
function showTemplates(listed: TemplateView[] | { refused: string }) {
  if (!Array.isArray(listed)) {
    refuseTemplate(listed.refused);
    return;
  }
  refuseTemplate("");
  templatesShown = listed;
  const chosen = listed.find((each) => each.id === templateChosen);
  templateChosen = chosen?.id ?? null;
  (templateForm.querySelector(".template-grid") as HTMLElement).innerHTML =
    templateGridHtml(listed, locale, templateChosen, templateRenaming);
  (templateForm.querySelector(".template-fields") as HTMLElement).innerHTML =
    chosen ? templateFieldsHtml(chosen, locale) : "";
  (
    templateForm.querySelector(
      '[data-template-act="insert"]',
    ) as HTMLButtonElement
  ).disabled = !chosen;
  templateForm
    .querySelector<HTMLInputElement>('input[name="template-rename"]')
    ?.select();
}

/** Deletes a template once the user agrees, as nothing brings it back. */
async function removeTemplate(id: string) {
  const template = templatesShown.find((each) => each.id === id);
  if (
    template &&
    (await askPage(
      text("materials.deleteAsk", { name: template.name }),
      text("templates.deleteDetail"),
      text("materials.delete"),
    ))
  ) {
    showTemplates(await window.app.deleteTemplate(id));
  }
}

async function saveTemplate() {
  const field = templateForm.querySelector(
    'input[name="template-name"]',
  ) as HTMLInputElement;
  const name = field.value.trim();
  if (!(current && name)) {
    refuseTemplate(text("templates.nameFirst"));
    field.focus();
    return;
  }
  const chosen = stillThere(current, selection);
  // A template of that name goes for good, so the user agrees first.
  const same = templatesShown.find(
    (each) => each.name.toLowerCase() === name.toLowerCase(),
  );
  if (
    same &&
    !(await askPage(
      text("templates.replaceAsk", { name: same.name }),
      text("templates.replaceDetail"),
      text("templates.replace"),
    ))
  ) {
    return;
  }
  const saved = await window.app.saveTemplate(name, chosen);
  if (Array.isArray(saved)) {
    field.value = "";
  }
  showTemplates(saved);
}

/** Gives the template being renamed the name of its field; an empty one or its own, none. */
async function finishRename() {
  const id = templateRenaming;
  const field = templateForm.querySelector<HTMLInputElement>(
    'input[name="template-rename"]',
  );
  templateRenaming = null;
  const template = templatesShown.find((each) => each.id === id);
  const name = field?.value.trim() ?? "";
  if (!(template && name) || name === template.name) {
    showTemplates(templatesShown);
    return;
  }
  const other = templatesShown.find(
    (each) =>
      each.id !== template.id && each.name.toLowerCase() === name.toLowerCase(),
  );
  if (other) {
    showTemplates(templatesShown);
    refuseTemplate(text("templates.taken", { name: other.name }));
    return;
  }
  showTemplates(await window.app.renameTemplate(template.id, name));
}

/** Reads the fonts of the texts of a template that say other words, where the page hasn't yet. */
async function readTemplateFonts(
  template: TemplateView,
  values: Readonly<Record<string, string>>,
) {
  for (const object of Object.values(template.document.objects)) {
    const family =
      object.kind === "text" && filled(object.text, values) !== object.text
        ? object.fontFamily
        : null;
    const own = family ? template.document.fonts?.[family] : undefined;
    if (!family || fonts.has(family)) {
      continue;
    }
    if (own && !current?.fonts?.[family]) {
      try {
        fonts.set(family, await parsedFont(bytesOfUrl(own.src)));
      } catch {
        // Its texts keep the outlines they were saved with.
      }
    } else {
      await fontFor(family);
    }
  }
}

/**
 * Puts a template into the drawing with the values of its fields, where it was or at a
 * point, selected as one step of the user: its objects and the step, why not, or null
 * without a drawing. Another name in its design is drawn once the template is there.
 */
async function placeTemplate(
  template: TemplateView,
  values: Readonly<Record<string, string>>,
  at: Parameters<typeof insertTemplateEdit>[4],
) {
  await readTemplateFonts(template, values);
  if (!current) {
    return null;
  }
  const made = insertTemplateEdit(
    current,
    template,
    values,
    (object, words) =>
      outline(
        words,
        object.fontSize,
        straightLayout(object),
        object.fontFamily,
      ),
    at,
  );
  if (typeof made === "string") {
    return made;
  }
  setSelection(made.ids);
  const placed = commit({
    label: made.label,
    operations: made.operations,
  }).then(async () => {
    for (const { id, text: name } of made.names) {
      await drawAnotherName(id, name);
    }
  });
  return { ids: made.ids, placed };
}

/** Opens the sheet of a list of names for the chosen template, with what its other fields say. */
async function namesForTemplate() {
  const template = templatesShown.find((each) => each.id === templateChosen);
  if (!template) {
    return;
  }
  const { [template.fields.names[0]?.name ?? ""]: _name, ...values } =
    templateValues(new FormData(templateForm));
  templateSheet.close();
  await openNamesSheet({
    source: { template: template.id, values },
    template: {
      name: template.name,
      // With the name that it has: the rows of the order give each piece its own.
      place: async () => {
        const made = await placeTemplate(template, values, {});
        if (made === null || typeof made === "string") {
          note(made ?? text("order.nothing"));
          return null;
        }
        await made.placed;
        return made.ids;
      },
    },
  });
}

/** Puts the chosen template in with the values of its fields, and closes the sheet. */
async function insertTemplate() {
  const template = templatesShown.find((each) => each.id === templateChosen);
  if (!(current && template)) {
    return;
  }
  const values = templateValues(new FormData(templateForm));
  const made = await placeTemplate(
    template,
    values,
    templateAt ? { x: templateAt[0], y: templateAt[1] } : {},
  );
  if (made === null) {
    return;
  }
  if (typeof made === "string") {
    // A value that isn't one: its field is marked, and the sheet says why.
    const name = made.slice(0, made.indexOf(":"));
    for (const input of templateForm.querySelectorAll<HTMLInputElement>(
      ".template-field input",
    )) {
      input.setAttribute(
        "aria-invalid",
        String(input.name === `field:${name}`),
      );
    }
    refuseTemplate(made);
    return;
  }
  templateSheet.close();
}

templateForm.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const act = target.closest<HTMLElement>("[data-template-act]")?.dataset
    .templateAct;
  const tile = target.closest<HTMLElement>("[data-template]")?.dataset.template;
  const renamed = target.closest<HTMLElement>("[data-template-rename]")?.dataset
    .templateRename;
  const deleted = target.closest<HTMLElement>("[data-template-delete]")?.dataset
    .templateDelete;
  if (act === "cancel") {
    templateSheet.close();
  } else if (act === "save") {
    void saveTemplate();
  } else if (act === "insert") {
    void insertTemplate();
  } else if (act === "names") {
    void namesForTemplate();
  } else if (tile) {
    templateChosen = tile;
    const chosen = templatesShown.find((each) => each.id === tile);
    // One without fields comes in at once; one with fields shows them first.
    if (!asksForFields(chosen as TemplateView)) {
      void insertTemplate();
      return;
    }
    showTemplates(templatesShown);
    templateForm
      .querySelector<HTMLInputElement>(".template-field input")
      ?.focus();
  } else if (renamed) {
    templateRenaming = renamed;
    showTemplates(templatesShown);
  } else if (deleted) {
    void removeTemplate(deleted);
  }
});

// Enter saves in the name, renames in a name being changed, and puts the template in
// from its fields; Escape gives up the new name and leaves the sheet open.
templateForm.addEventListener("submit", (event) => event.preventDefault());

templateForm.addEventListener("keydown", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.name === "template-rename" && event.key === "Escape") {
    event.preventDefault();
    templateRenaming = null;
    showTemplates(templatesShown);
    return;
  }
  if (event.key !== "Enter" || event.isComposing) {
    return;
  }
  if (input.name === "template-name") {
    event.preventDefault();
    void saveTemplate();
  } else if (input.name === "template-rename") {
    event.preventDefault();
    void finishRename();
  } else if (input.name?.startsWith("field:")) {
    event.preventDefault();
    void insertTemplate();
  }
});

templateForm.addEventListener("focusout", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.name === "template-rename" && templateRenaming) {
    void finishRename();
  }
});

export function wireTemplates(): void {
  // Another computer that shares the library, or an agent, changed them. A name that is
  // being typed stays.
  window.app.onTemplatesChanged(async () => {
    if (templateSheet.open && templateRenaming === null) {
      showTemplates(await window.app.templates());
    }
  });
  // A recipe or a template that a phone runs with a tap, as a click here runs it: the
  // phone hears at once whether it ran, and a recipe sends its messages after.
  window.app.phone.onRun(async ({ id, kind, shortcut, values }) => {
    const given = (name: string) =>
      Object.hasOwn(values, name) ? (values[name] as string).trim() : "";
    if (kind === "recipe") {
      const recipe = recipes.find((each) => each.id === shortcut);
      window.app.phone.answerRun(id, recipe ? null : text("phone.runGone"));
      if (recipe) {
        void sendAll(
          recipePrompts(
            recipe,
            Object.fromEntries(
              recipeFields(recipe).map((field) => [field, given(field)]),
            ),
          ),
        );
      }
      return;
    }
    const template = (await window.app.templates()).find(
      (each) => each.id === shortcut,
    );
    const made = template
      ? await placeTemplate(
          template,
          Object.fromEntries(
            Object.keys(values)
              .filter((name) => given(name) !== "")
              .map((name) => [name, given(name)]),
          ),
          {},
        )
      : null;
    window.app.phone.answerRun(
      id,
      made === null
        ? text("phone.runGone")
        : typeof made === "string"
          ? made
          : null,
    );
  });
}

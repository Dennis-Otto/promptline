/**
 * The parameters of the design in the inspector.
 */

import { parameterEdit } from "../../../shared/document/parametric.ts";
import { formulaRefusal } from "../../formula-refusals.ts";
import { locale } from "../../language.ts";
import { inspector } from "../elements/index.ts";
import { current } from "../state/index.ts";
import { commit } from "../view/index.ts";

// The parameters below the artboard: a value or a formula for each, one that is new,
// and one that goes; each change computes every field that names it, in one step.
/** Commits the step of a parameter, or marks the field with why not. */
export function commitParameter(
  field: HTMLElement,
  edit: ReturnType<typeof parameterEdit>,
) {
  if (typeof edit === "string") {
    field.setAttribute("aria-invalid", "true");
    field.title = formulaRefusal(edit, locale);
    return;
  }
  field.removeAttribute("aria-invalid");
  void commit(edit);
}

export function changeParameter(what: string, from: HTMLElement) {
  if (!current) {
    return;
  }
  if (what === "parameter:remove") {
    const name =
      from.closest<HTMLElement>("[data-parameter]")?.dataset.parameter;
    if (name) {
      commitParameter(from, parameterEdit(current, name, null));
    }
    return;
  }
  const name = inspector.querySelector<HTMLInputElement>(
    'input[name="parameter-name"]',
  );
  const value = inspector.querySelector<HTMLInputElement>(
    'input[name="parameter-new"]',
  );
  if (name && value && name.value.trim() && value.value.trim()) {
    const edit = parameterEdit(current, name.value.trim(), value.value);
    // Taken, the row is empty for the next one.
    if (edit && typeof edit !== "string") {
      name.value = "";
      value.value = "";
    }
    commitParameter(value, edit);
  }
}

export function wireParameters(): void {
  // Enter in the value of a new parameter adds it, as its button does.
  inspector.addEventListener("keydown", (event) => {
    const input = event.target as HTMLInputElement;
    if (event.key === "Enter" && input.name === "parameter-new") {
      event.preventDefault();
      changeParameter("parameter:add", input);
    }
  });
}

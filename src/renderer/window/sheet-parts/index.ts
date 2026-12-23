/**
 * What the sheets share: how one is done, what it added, and the material of the
 * drawing.
 */

import { chosenMaterial } from "../../../shared/document/material-library.ts";
import { kerfToStart } from "../../../shared/document/materials.ts";
import { type Document, openCutLayer } from "../../../shared/document/model.ts";
import type { Edit } from "../../tools/shapes.ts";
import { generators } from "../later/index.ts";
import { current, library, modulesHere, setSelection } from "../state/index.ts";
import { commit, endSheetPreview } from "../view/index.ts";

/**
 * The end of a sheet's button: why it can't, in the sheet, or the step, which the
 * canvas shows at once in place of the preview, with what it made selected.
 */
export function sheetDone<T extends Edit>(
  sheet: HTMLDialogElement,
  form: HTMLFormElement,
  made: T | string | null,
  selected: (made: T) => string[],
): T | null {
  if (made === null) {
    return null;
  }
  if (typeof made === "string") {
    const refusal = form.querySelector<HTMLElement>(".refusal");
    if (refusal) {
      refusal.textContent = made;
      refusal.hidden = false;
    }
    return null;
  }
  endSheetPreview(false);
  sheet.close();
  setSelection(selected(made));
  void commit(made);
  return made;
}

/**
 * The objects that a step adds: a test selects them once laid out, so that the inspector
 * says what to do with it after lasering.
 */
export function addedObjects(made: Edit): string[] {
  return made.operations.flatMap((operation) =>
    operation.type === "add-object" ? [operation.object.id] : [],
  );
}

/** The material of the drawing in the library, which a test starts with; null for none. */
export function drawingMaterial(): string | null {
  return current
    ? (chosenMaterial(current, library.materials)?.material?.id ?? null)
    : null;
}

/** The thickness of the drawing's material, or of a box or a kit in it, else 3 mm. */
export function sheetThickness(document: Document): number {
  return (
    generators.materialThickness(document, library.materials) ??
    generators.groupThickness(document) ??
    3
  );
}

/**
 * The kerf that the cuts of the drawing burn away: that of the layer that a sheet cuts on,
 * else its material's; none on the C1, whose blade burns nothing.
 */
export function sheetKerf(document: Document): number | undefined {
  if (document.artboard.machine === "c1") {
    return undefined;
  }
  const material = chosenMaterial(document, library.materials)?.material;
  return (
    openCutLayer(document)?.kerf ??
    (material ? kerfToStart(material, modulesHere().cut) : undefined)
  );
}

/** The ids of the members of a group as a document has them. */
export function membersOfGroup(document: Document, group: string): string[] {
  return Object.values(document.objects)
    .filter((object) => object.group === group)
    .map((object) => object.id);
}

// What a sheet of the generators refused goes once the user changes what it refused.
export function hideRefusal(form: HTMLFormElement) {
  form.addEventListener("input", () => {
    const refusal = form.querySelector<HTMLElement>(".refusal");
    if (refusal) {
      refusal.hidden = true;
    }
  });
}

/**
 * The material of the drawing and of a layer, and the kerf that comes with it.
 */

import { chosenMaterial } from "../../../shared/document/material-library.ts";
import {
  chooseMaterialEdit,
  type Material,
  materialOf,
} from "../../../shared/document/materials.ts";
import type { Document } from "../../../shared/document/model.ts";
import { selectedTest } from "../../../shared/document/test-grid.ts";
import { askPage, tell } from "../../alerts/index.ts";
import { locale, text } from "../../language.ts";
import { chosenText } from "../../laser-sheet.ts";
import { kerfOffer, testMaterial } from "../../material-test-view.ts";
import { stillThere } from "../../tools/select.ts";
import { materialSelect } from "../layers/index.ts";
import { current, library, modulesHere, selection } from "../state/index.ts";
import { canvasStatus, commit } from "../view/index.ts";

/**
 * The material of a drawing that begins: a part of the empty drawing, which stays without
 * changes to save; a step like any other once something was drawn.
 */
export async function chooseStartMaterial(id: string) {
  if (id && !(await window.app.startMaterial(id))) {
    chooseMaterial(id);
  }
}

/**
 * Makes a material of the library the drawing's, as both pickers of the drawing's
 * material do, the layers panel and the sheet of the xTool devices: what the laser does
 * on each layer by its process and the material that the drawing keeps, as one step,
 * which both pickers then show. A material that no layer has values for is the
 * drawing's all the same, which its tooltip says. Returns what it did, in a line.
 */
export function chooseMaterial(id: string): string | null {
  const material = materialOf(id, library.materials);
  if (!(current && material)) {
    return null;
  }
  const made = chooseMaterialEdit(current, material, locale, modulesHere());
  const said = chosenText(material, made.layers.length, locale);
  materialSelect.title =
    made.layers.length > 0 ? text("layers.materialHint") : said;
  void commit(made);
  return said;
}

/**
 * The material of the drawing in the library, or the one named, such as the material
 * that a test tests, and a layer of the drawing, or null.
 */
export function layerMaterial(
  layerId: string,
  materialId: string | null = null,
): { material: Material; layer: Document["layers"][number] } | null {
  const material = !current
    ? null
    : materialId
      ? library.materials.find((each) => each.id === materialId)
      : chosenMaterial(current, library.materials, locale)?.material;
  const layer = current?.layers.find((each) => each.id === layerId);
  return material && layer ? { material, layer } : null;
}

/**
 * Brings the design to the measured kerf of a material as one step that undo takes
 * back, its boxes, kits and layers to cut, after a question that shows each change
 * where `ask`; whether it did.
 */
export async function applyKerf(
  material: Material,
  ask: boolean,
): Promise<boolean> {
  const offer = current
    ? kerfOffer(current, material, locale, modulesHere())
    : null;
  if (
    !offer ||
    (ask &&
      !(await askPage(
        text("kerfApply.title", { kerf: offer.kerf }),
        offer.detail,
        offer.label,
      )))
  ) {
    return false;
  }
  const done = await commit({
    label: offer.plan.label,
    operations: offer.plan.operations,
  });
  if (done) {
    canvasStatus.textContent = text("kerfApply.done", { kerf: offer.kerf });
  }
  return done;
}

/**
 * Asks to bring the boxes and the kits to the kerf that the user measured for the module
 * that cuts them now, as after another module was chosen: their joints made up for that
 * of the one before.
 */
export async function offerKerf() {
  const material = current
    ? chosenMaterial(current, library.materials, locale)?.material
    : null;
  if (material) {
    await applyKerf(material, true);
  }
}

/**
 * Apply to the design: the measured kerf of the material that the selected kerf test
 * tests, at once as its button says it; or, from the commands, that of the drawing's
 * material after the question, and why nothing changes where nothing does.
 */
export async function applyMaterialKerf(from: "test" | "drawing") {
  if (!current) {
    return;
  }
  const selected =
    from === "test"
      ? selectedTest(current, stillThere(current, selection))
      : null;
  const material =
    from === "drawing"
      ? (chosenMaterial(current, library.materials, locale)?.material ?? null)
      : selected
        ? testMaterial(current, selected.test, library.materials, locale)
            .material
        : null;
  if (
    from === "drawing" &&
    !(material && kerfOffer(current, material, locale, modulesHere()))
  ) {
    tell(text("kerfApply.none"), text("kerfApply.noneDetail"));
    return;
  }
  if (material) {
    await applyKerf(material, from === "drawing");
  }
}

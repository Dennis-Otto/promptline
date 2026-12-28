/**
 * The library of the materials: its sheet, the presets, and the fields that choose one.
 */

import { isWebp } from "../../../shared/document/image.ts";
import { kerfTestModule } from "../../../shared/document/kerf-test.ts";
import { laserText } from "../../../shared/document/laser-text.ts";
import {
  chosenMaterial,
  type LibraryView,
  type MaterialProcess,
  matchingPreset,
  presetEdit,
  renamedPreset,
  withoutPreset,
  withoutSample,
  withPreset,
} from "../../../shared/document/material-library.ts";
import {
  type Material,
  MODULE_NAMES,
  moduleOf,
  withMaterialKerf,
} from "../../../shared/document/materials.ts";
import { STAMP_RUBBER } from "../../../shared/document/stamp.ts";
import {
  materialTestOf,
  selectedTest,
  testCellOf,
} from "../../../shared/document/test-grid.ts";
import { formatNumber } from "../../../shared/i18n.ts";
import { refusalWords } from "../../../shared/refusal.ts";
import { askPage, tell } from "../../alerts/index.ts";
import { locale, text } from "../../language.ts";
import { PRESET_ACTIONS } from "../../layers.ts";
import {
  EDIT_MATERIALS,
  materialOptionsHtml,
  pickerChoiceOf,
} from "../../material-picker.ts";
import { testMaterial } from "../../material-test-view.ts";
import {
  deletedMaterialsHtml,
  materialDetailHtml,
  materialListHtml,
  materialStep,
  materialsSheetHtml,
  presetAdded,
  presetNameFree,
  presetSheetHtml,
  sheetMaterial,
} from "../../materials-sheet.ts";
import { stillThere } from "../../tools/select.ts";
import { webpAs } from "../../webp.ts";
import { laserFields, showLaser } from "../device-sheet/index.ts";
import { laserSheet } from "../elements/index.ts";
import { picturePage, sayFailure } from "../kit/index.ts";
import { materialSelect, showLayers } from "../layers/index.ts";
import { selectionFrame } from "../marks/index.ts";
import {
  applyKerf,
  chooseMaterial,
  layerMaterial,
} from "../material-choice/index.ts";
import { showMaterialResults } from "../results/index.ts";
import {
  current,
  library,
  modulesHere,
  pickedCell,
  selection,
  setLibrary,
} from "../state/index.ts";
import { canvasStatus, commit, repaint } from "../view/index.ts";

/**
 * Draws the material pickers of the open sheets again for the library as it is now,
 * each keeping its choice; one whose material went tells its sheet, as a choice does.
 * The sheet of the xTool devices draws itself.
 */
function showMaterialPickers() {
  for (const picker of document.querySelectorAll<HTMLSelectElement>(
    ":is(dialog[open], #start-page) select[data-picker]:not(#laser-form select)",
  )) {
    const before = picker.value;
    picker.innerHTML = materialOptionsHtml(
      library.materials,
      locale,
      pickerChoiceOf(picker.dataset, before, [STAMP_RUBBER]),
    );
    if (picker.value !== before) {
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  if (laserSheet.open) {
    showLaser(laserFields());
  }
}

/** Takes the library that main says, and shows it where it shows. */
function showLibrary(view: LibraryView) {
  setLibrary(view);
  if (current) {
    showLayers(current);
  }
  if (materialsSheet.open) {
    showMaterialsSheet();
  }
  showMaterialPickers();
}

/** Keeps a material in the library; says why not where main refuses it. */
export async function keepMaterial(
  change: Promise<LibraryView | { refused: string }>,
): Promise<LibraryView | null> {
  const kept = await change;
  if ("refused" in kept) {
    if (materialsSheet.open) {
      refuseMaterial(kept.refused);
    } else {
      tell(text("refused.material"), kept.refused);
    }
    return null;
  }
  showLibrary(kept);
  return kept;
}

/**
 * A choice of the dropdown of presets of a layer: a preset sets the layer's values in
 * one step; the lines below it keep the values as a preset, or rename or delete the
 * one chosen.
 */
export async function choosePreset(layerId: string, value: string) {
  const found = layerMaterial(layerId);
  if (!(current && found)) {
    return;
  }
  const { material, layer } = found;
  const process = layer.process as MaterialProcess;
  const matched = matchingPreset(
    material,
    layer,
    moduleOf(layer, modulesHere()),
  );
  // The dropdown shows the layer as it is until the step or the sheet changes it.
  showLayers(current);
  if (value === PRESET_ACTIONS.save) {
    openPresetSheet(layerId, null);
  } else if (value === PRESET_ACTIONS.rename && matched?.name) {
    openPresetSheet(layerId, matched.id);
  } else if (value === PRESET_ACTIONS.delete && matched?.name) {
    const yes = await askPage(
      text("presets.deleteAsk", { name: matched.name }),
      text("presets.deleteDetail", {
        material: material.name[locale],
        process: text(`process.${process}`),
      }),
      text("materials.delete"),
    );
    if (yes) {
      await keepMaterial(
        window.app.saveMaterial(withoutPreset(material, process, matched.id)),
      );
    }
  } else {
    await commit(presetEdit(current, layerId, material, value, modulesHere()));
  }
}

// The small sheet that names a preset: the values of a layer kept by a name, or a
// preset of the user's renamed. Enter keeps it, Escape leaves it.
export const presetSheet = document.querySelector(
  "#preset-sheet",
) as HTMLDialogElement;

const presetForm = document.querySelector("#preset-form") as HTMLFormElement;

let presetAsked: {
  layer: string;
  renamed: string | null;
  material: string | null;
} | null = null;

function openPresetSheet(
  layerId: string,
  renamed: string | null,
  materialId: string | null = null,
) {
  const found = layerMaterial(layerId, materialId);
  const laser = found?.layer.laser;
  if (!(found && laser)) {
    return;
  }
  const { material, layer } = found;
  const preset = renamed
    ? material.presets?.[layer.process]?.find((each) => each.id === renamed)
    : undefined;
  presetAsked = { layer: layerId, renamed, material: materialId };
  presetForm.innerHTML = presetSheetHtml(
    {
      title: renamed ? "presets.renameTitle" : "presets.saveTitle",
      detail: text("presets.saveDetail", {
        material: material.name[locale],
        process: text(`process.${layer.process as MaterialProcess}`),
        values: laserText(
          laser,
          layer.process as MaterialProcess,
          moduleOf(layer, modulesHere()),
          locale,
        ),
      }),
      name: preset?.name ?? "",
      button: renamed ? "presets.renameButton" : "presets.saveButton",
    },
    locale,
  );
  presetSheet.showModal();
  presetForm.querySelector<HTMLInputElement>('[name="preset-name"]')?.select();
}

presetForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-preset-act="cancel"]')) {
    presetSheet.close();
  }
});

presetForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const asked = presetAsked;
  const found = asked && layerMaterial(asked.layer, asked.material);
  const laser = found?.layer.laser;
  if (!(asked && found && laser)) {
    presetSheet.close();
    return;
  }
  const { material, layer } = found;
  const process = layer.process as MaterialProcess;
  const field = presetForm.querySelector(
    '[name="preset-name"]',
  ) as HTMLInputElement;
  const refusal = presetForm.querySelector(".refusal") as HTMLElement;
  if (!presetNameFree(material, process, field.value, asked.renamed)) {
    refusal.textContent = text("materials.refused.presetName");
    refusal.hidden = false;
    field.setAttribute("aria-invalid", "true");
    field.focus();
    return;
  }
  // Keeping values under the name of a preset of the process changes that preset.
  let kept: Material;
  try {
    kept = asked.renamed
      ? renamedPreset(material, process, asked.renamed, field.value)
      : withPreset(
          material,
          process,
          field.value,
          laser,
          layer.kerf,
          moduleOf(layer, modulesHere()),
        ).material;
  } catch (error) {
    refusal.textContent = refusalWords(error, locale);
    refusal.hidden = false;
    return;
  }
  presetSheet.close();
  void keepMaterial(window.app.saveMaterial(kept));
});

/**
 * The sheet that keeps the values of the cell of a material test that was clicked as a
 * preset of the material that its grid tests, else of the drawing's material.
 */
export function openCellPresetSheet() {
  const cell = current ? testCellOf(current, pickedCell) : null;
  const test = cell && current ? materialTestOf(current, cell.group) : null;
  if (!(current && cell && test)) {
    return;
  }
  const { material, name } = testMaterial(
    current,
    test,
    library.materials,
    locale,
  );
  if (!material) {
    tell(
      text("refused.material"),
      name
        ? text("test.missing", { material: name })
        : text("test.chooseMaterial"),
    );
    return;
  }
  openPresetSheet(cell.layer.id, null, material.id);
}

/**
 * Keeps the kerf of the slot that holds the tab tight as the kerf of the material that
 * the selected kerf test tests, on the module of the X1 that cut it, in the library, for
 * every project.
 */
export async function keepTestKerf(kerf: number) {
  const selected = current
    ? selectedTest(current, stillThere(current, selection))
    : null;
  const material =
    current && selected
      ? testMaterial(current, selected.test, library.materials, locale).material
      : null;
  if (!(current && selected && material)) {
    return;
  }
  // Where the slot of no kerf fits, the cut is too fine to make up for: the material
  // keeps none. Either way the kerf is measured now, for the module that cut the test.
  const module = kerfTestModule(current, selected.group, modulesHere());
  const kept = await keepMaterial(
    window.app.saveMaterial(withMaterialKerf(material, kerf, module)),
  );
  if (kept) {
    canvasStatus.textContent = text("test.kerfKept", {
      material: material.name[locale],
      module: MODULE_NAMES[module],
      kerf: `${formatNumber(locale, kerf)} mm`,
    });
    repaint();
    // The design of the material offered the kerf at once, as the test was cut for it.
    const saved = kept.materials.find((each) => each.id === material.id);
    if (saved) {
      await applyKerf(saved, true);
    }
  }
}

// The sheet of the materials: the library on the left, the one chosen on the right,
// each change of a field kept at once; a new one starts from the one shown.
const materialsSheet = document.querySelector(
  "#materials-sheet",
) as HTMLDialogElement;

const materialsForm = document.querySelector(
  "#materials-form",
) as HTMLFormElement;

const sampleFile = document.querySelector(
  "#material-sample-file",
) as HTMLInputElement;

let materialShown: string | null = null;

/** What the details show of a material, which they draw again where it changes. */
let detailShown = "";

export function openMaterialsSheet() {
  materialsForm.innerHTML = materialsSheetHtml(locale);
  materialShown =
    (current && chosenMaterial(current, library.materials)?.material?.id) ??
    null;
  detailShown = "";
  showMaterialsSheet();
  materialsSheet.showModal();
  materialsForm
    .querySelector<HTMLElement>('.material-item[aria-selected="true"]')
    ?.scrollIntoView({ block: "nearest" });
  void window.app.materials().then(showLibrary);
}

/** Says why not below the details; nothing clears it. */
function refuseMaterial(why: string) {
  const refusal = materialsForm.querySelector(".refusal") as HTMLElement | null;
  if (refusal) {
    refusal.textContent = why;
    refusal.hidden = why === "";
  }
}

/** The material that the details show, from the library. */
function shownMaterial() {
  return library.materials.find((each) => each.id === materialShown);
}

/**
 * The library in the sheet: the list, and the details of the one shown, drawn again
 * where it changed, unless the user is in a field of it whose material changed only
 * by its values, as the fields say them already; the field keeps its focus.
 */
function showMaterialsSheet() {
  const list = materialsForm.querySelector(".materials-list") as HTMLElement;
  const detail = materialsForm.querySelector(
    ".materials-detail",
  ) as HTMLElement;
  if (!shownMaterial()) {
    materialShown = library.materials[0]?.id ?? null;
  }
  const material = shownMaterial();
  const inList = list.contains(document.activeElement);
  list.innerHTML = materialListHtml(library, materialShown, locale);
  if (inList) {
    list.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }
  const deleted = materialsForm.querySelector(
    ".materials-deleted",
  ) as HTMLElement;
  deleted.innerHTML = deletedMaterialsHtml(library, locale);
  deleted.hidden = library.deleted.length === 0;
  (
    materialsForm.querySelector(
      '[data-materials-act="delete"]',
    ) as HTMLButtonElement
  ).disabled = !material;
  (
    materialsForm.querySelector(
      '[data-materials-act="restore"]',
    ) as HTMLButtonElement
  ).disabled = !library.restorable;
  const bed = !!current?.bed?.photo;
  const shape = material
    ? JSON.stringify([
        material.id,
        material.origin,
        bed,
        Object.values(material.presets ?? {}).map((each) =>
          (each ?? []).map((preset) => preset.id),
        ),
        (material.samples ?? []).map((each) => each.id),
      ])
    : "";
  const focused = document.activeElement as HTMLInputElement | null;
  const editing = !!focused && detail.contains(focused);
  if (editing && shape === detailShown) {
    return;
  }
  detailShown = shape;
  detail.innerHTML = material ? materialDetailHtml(material, locale, bed) : "";
  showMaterialResults(detail, material);
  if (editing && focused.name) {
    detail
      .querySelector<HTMLInputElement>(`[name="${CSS.escape(focused.name)}"]`)
      ?.focus();
  }
}

/** The fields of the details by their names. */
function detailValues(): Record<string, string> {
  const values: Record<string, string> = {};
  for (const input of materialsForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >(".materials-detail :is(input, select)[name]")) {
    values[input.name] = input.value;
  }
  return values;
}

/**
 * The change of a field on its way to the library, which a button pressed right after
 * waits for: each keeps the whole material, so it would take the change back.
 */
let materialKept: Promise<unknown> = Promise.resolve();

/** The field of the details whose value was refused, and still is; null for none. */
function refusedField(): HTMLElement | null {
  return materialsForm.querySelector<HTMLElement>(
    ".materials-detail [aria-invalid]",
  );
}

/** Keeps the material shown as its fields say it, or marks the field that is wrong. */
function keepShownMaterial() {
  const material = shownMaterial();
  if (!material) {
    return;
  }
  for (const wrong of materialsForm.querySelectorAll("[aria-invalid]")) {
    wrong.removeAttribute("aria-invalid");
  }
  const read = sheetMaterial(material, detailValues(), locale);
  if ("refused" in read) {
    refuseMaterial(text(read.refused));
    materialsForm
      .querySelector(`[name="${CSS.escape(read.field)}"]`)
      ?.setAttribute("aria-invalid", "true");
    return;
  }
  refuseMaterial("");
  materialKept = keepMaterial(window.app.saveMaterial(read.material)).catch(
    sayFailure,
  );
}

materialsForm.addEventListener("change", (event) => {
  const field = event.target as HTMLInputElement | HTMLSelectElement;
  if (!field.closest(".materials-detail")) {
    return;
  }
  // No price leaves no amount behind, which would ask what it is for.
  if (field.name === "price-per" && field.value === "") {
    for (const input of materialsForm.querySelectorAll<HTMLInputElement>(
      '.materials-detail input[name^="price-"]',
    )) {
      input.value = "";
    }
  }
  keepShownMaterial();
});

// Enter in a field keeps it, as leaving it does, and leaves the sheet open.
materialsForm.addEventListener("keydown", (event) => {
  const field = event.target as HTMLElement;
  if (event.key === "Enter" && field.matches(".materials-detail input")) {
    event.preventDefault();
    keepShownMaterial();
  } else if (field.matches(".material-item")) {
    // The arrow keys go through the list, as through any list to choose from.
    const items = [
      ...materialsForm.querySelectorAll<HTMLElement>(".material-item"),
    ];
    const to = materialStep(event.key, items.indexOf(field), items.length);
    if (to !== null) {
      event.preventDefault();
      items[to]?.click();
    }
  }
});

materialsForm.addEventListener("submit", (event) => event.preventDefault());

materialsForm.addEventListener("click", (event) => {
  void materialsClick(event.target as HTMLElement);
});

async function materialsClick(target: HTMLElement) {
  // The details name their material too, but a click in them chooses none.
  const named = target.closest<HTMLElement>("[data-material]");
  const item = named?.classList.contains("material-item") ? named : null;
  const act = target.closest<HTMLElement>("[data-materials-act]")?.dataset
    .materialsAct;
  // A value refused as this very press left its field stays to be read and changed,
  // where the sheet would close or show another material without it; Escape lets it go.
  const refused = refusedField();
  if (refused && (item || act === "done")) {
    refused.focus();
    return;
  }
  if (item) {
    materialShown = item.dataset.material as string;
    refuseMaterial("");
    showMaterialsSheet();
    return;
  }
  // With what was typed a moment before, whose save ends first.
  await materialKept;
  const material = shownMaterial();
  const added = target.closest<HTMLElement>("[data-preset-add]")?.dataset
    .presetAdd as MaterialProcess | undefined;
  const removed = target.closest<HTMLElement>("[data-preset-delete]")?.dataset
    .presetDelete;
  const sample = target.closest<HTMLElement>("[data-sample-delete]")?.dataset
    .sampleDelete;
  const back = target.closest<HTMLElement>("[data-material-back]")?.dataset
    .materialBack;
  if (back) {
    // Nothing is lost by it, so nothing is asked; the sheet shows it.
    materialShown = back;
    await keepMaterial(window.app.restoreMaterials(back));
    return;
  }
  if (material && added) {
    await keepMaterial(
      window.app.saveMaterial(presetAdded(material, added, locale)),
    );
    // The name of the new preset, to type over.
    materialsForm
      .querySelector<HTMLInputElement>(
        `.material-process[data-process="${added}"] .material-preset:last-child input`,
      )
      ?.select();
    return;
  }
  if (material && removed) {
    const [process, id] = removed.split(":") as [MaterialProcess, string];
    await keepMaterial(
      window.app.saveMaterial(withoutPreset(material, process, id)),
    );
    return;
  }
  if (material && sample) {
    await keepMaterial(
      window.app.saveMaterial(withoutSample(material, sample)),
    );
    return;
  }
  switch (act) {
    case "new": {
      const made = await window.app.addMaterial(
        text("materials.newName"),
        materialShown ?? "",
      );
      if ("refused" in made) {
        refuseMaterial(made.refused);
        return;
      }
      materialShown = made.added;
      showLibrary(made);
      materialsForm
        .querySelector<HTMLElement>('.material-item[aria-selected="true"]')
        ?.scrollIntoView({ block: "nearest" });
      materialsForm.querySelector<HTMLInputElement>('[name="name"]')?.select();
      return;
    }
    case "delete": {
      if (
        material &&
        (await askPage(
          text("materials.deleteAsk", { name: material.name[locale] }),
          text(
            material.origin === "own"
              ? "materials.deleteOwn"
              : "materials.deleteBuiltIn",
          ),
          text("materials.delete"),
        ))
      ) {
        await keepMaterial(window.app.deleteMaterial(material.id));
      }
      return;
    }
    case "restore": {
      if (
        await askPage(
          text("materials.restoreAsk"),
          text("materials.restoreDetail"),
          text("materials.restore"),
        )
      ) {
        await keepMaterial(window.app.restoreMaterials());
      }
      return;
    }
    case "sample-bed":
      if (material) {
        await keepMaterial(
          window.app.addMaterialSample(material.id, { box: selectionFrame() }),
        );
        showSamples();
      }
      return;
    case "sample-file":
      sampleFile.value = "";
      sampleFile.click();
      return;
    case "done":
      materialsSheet.close();
      return;
  }
}

// A picture file as an example photo of the material shown.
sampleFile.addEventListener("change", async () => {
  const file = sampleFile.files?.[0];
  const material = shownMaterial();
  if (!(file && material)) {
    return;
  }
  const read = new Uint8Array(await file.arrayBuffer());
  // A WebP as a PNG, as the main process reads PNG and JPEG.
  const made = isWebp(read)
    ? await webpAs(read, "image/png", picturePage)
    : read;
  const bytes = typeof made === "string" ? read : made;
  await keepMaterial(window.app.addMaterialSample(material.id, { bytes }));
  showSamples();
});

/** Scrolls the example photos of the details into view, where one was added. */
function showSamples() {
  materialsForm
    .querySelector(".material-sample-buttons")
    ?.scrollIntoView({ block: "nearest" });
}

export function wireMaterials(): void {
  // The material of the layers panel; its last line opens the sheet of the materials.
  materialSelect.addEventListener("change", () => {
    chooseMaterial(materialSelect.value);
    if (current) {
      showLayers(current);
    }
  });
  // "Edit Materials…", the last line of every material picker, opens the sheet of the
  // materials over the sheet that has the picker; the picker keeps what it showed, and
  // the sheet that owns it hears nothing of the line. Each other choice is kept, so that
  // the picker can go back to it.
  document.addEventListener(
    "change",
    (event) => {
      const picker = event.target;
      if (
        !(
          picker instanceof HTMLSelectElement &&
          (picker === materialSelect || picker.dataset.picker !== undefined)
        )
      ) {
        return;
      }
      if (picker.value !== EDIT_MATERIALS) {
        picker.dataset.chosen = picker.value;
        return;
      }
      event.stopImmediatePropagation();
      picker.value = picker.dataset.chosen ?? "";
      openMaterialsSheet();
    },
    true,
  );
  void window.app.materials().then(showLibrary);
  window.app.onMaterials(showLibrary);
}

// The materials in the walk: the library, its lists, and a material test.
// test/e2e.mjs walks them.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { boxEdit } from "../src/shared/document/box.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  expect,
  menuCommand,
  pointOnPage,
  recordMenus,
  viewRests,
} from "./e2e-help.mjs";

/**
 * The user's materials, as a user goes: Edit Materials at the end of the material menu
 * opens the library, where a new material is named and learns an example photo from a
 * picture file; chosen for the drawing, the values of a layer changed by hand are kept
 * as a preset, which the other layer then takes from its menu as one step that undo
 * takes back; deleted, the material stays the drawing's by its name.
 */
export async function materialsSteps(page, app) {
  const refused = await page.evaluate(async () => {
    const shown = await window.app.document();
    const first = shown.layers[0];
    return window.app.edit("Layers for presets", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...shown.layers.slice(1).map((layer) => ({
        type: "remove-layer",
        id: layer.id,
      })),
      {
        type: "update-layer",
        id: first.id,
        patch: { process: "engrave-vector", name: "Logo" },
      },
      {
        type: "add-layer",
        layer: {
          id: "layer-text",
          name: "Text",
          visible: true,
          locked: false,
          process: "engrave-vector",
          objects: [],
        },
        index: 1,
      },
      ...[first.id, "layer-text"].map((layer, at) => ({
        type: "add-object",
        layer,
        index: 0,
        object: {
          id: `square-${at}`,
          kind: "rect",
          name: `Square ${at + 1}`,
          transform: [1, 0, 0, 1, 20 + at * 60, 20],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 40,
          height: 40,
          cornerRadius: 0,
        },
      })),
    ]);
  });
  expect(!refused, `The layers for the presets were refused: ${refused}.`);
  await page.click('[data-panel="layers"]');
  await page.waitForSelector('#layers li.layer[data-layer="layer-text"]');
  // A new material in the sheet, named, with an example photo from a picture file.
  await page.selectOption("#material", "::edit");
  await page.waitForSelector(
    '#materials-sheet[open] [data-materials-act="new"]',
  );
  await page.click('#materials-sheet [data-materials-act="new"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector('.material-item[aria-selected="true"]')
        ?.dataset.material.startsWith("own-") &&
      document.activeElement?.getAttribute("name") === "name",
  );
  // A value that is refused keeps the sheet and says why, also as Done leaves its field.
  await page.fill('#materials-form [name="thickness"]', "0");
  await page.click('#materials-sheet [data-materials-act="done"]');
  const stayed = await page.evaluate(() => ({
    open: document.querySelector("#materials-sheet").open,
    field: document.activeElement?.getAttribute("name"),
    why: document.querySelector("#materials-form .material-refusal")
      .textContent,
  }));
  expect(
    stayed.open &&
      stayed.field === "thickness" &&
      stayed.why === "The thickness is above 0 and at most 60 mm.",
    `A thickness of 0 and Done left the sheet at ${JSON.stringify(stayed)}.`,
  );
  await page.fill('#materials-form [name="thickness"]', "3");
  await page.fill('#materials-form [name="name"]', "Probe Kork");
  await page.press('#materials-form [name="name"]', "Enter");
  await page.waitForFunction(() =>
    document
      .querySelector('.material-item[aria-selected="true"]')
      ?.textContent.includes("Probe Kork"),
  );
  const id = await page.$eval(
    '.material-item[aria-selected="true"]',
    (item) => item.dataset.material,
  );
  // The arrow keys go through the list, which keeps the keyboard.
  await page.focus('.material-item[aria-selected="true"]');
  const chosen = () =>
    page.evaluate(() => ({
      id: document.querySelector('.material-item[aria-selected="true"]').dataset
        .material,
      focused: document.activeElement?.dataset.material,
      name: document.querySelector('#materials-form [name="name"]').value,
    }));
  await page.keyboard.press("Home");
  const first = await chosen();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown");
  const last = await chosen();
  expect(
    first.id !== id &&
      first.focused === first.id &&
      last.id === id &&
      last.focused === id &&
      last.name === "Probe Kork",
    `The keys of the list went to ${JSON.stringify({ first, last })}.`,
  );
  const png = await app.evaluate(({ nativeImage }) => {
    const size = 64;
    const bitmap = Buffer.alloc(size * size * 4);
    for (let at = 0; at < size * size; at += 1) {
      bitmap.set([90, 140, 200 + (at % 7), 255], at * 4);
    }
    return nativeImage
      .createFromBitmap(bitmap, { width: size, height: size })
      .toPNG()
      .toString("base64");
  });
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-sample-"));
  const file = path.join(folder, "sample.png");
  writeFileSync(file, Buffer.from(png, "base64"));
  try {
    await page.setInputFiles("#material-sample-file", file);
    await page.waitForSelector("#materials-sheet .material-sample img", {
      timeout: 10_000,
    });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  const kept = await page.evaluate(
    async (id) =>
      (await window.app.materials()).materials.find((each) => each.id === id),
    id,
  );
  expect(
    kept?.name.en === "Probe Kork" &&
      kept.origin === "own" &&
      kept.samples?.length === 1 &&
      kept.samples[0].source === "file",
    `The new material is ${JSON.stringify({ ...kept, samples: kept?.samples?.length })}.`,
  );
  await page.click('#materials-sheet [data-materials-act="done"]');
  await page.waitForSelector("#materials-sheet", { state: "hidden" });
  // Chosen for the drawing, the values of a layer changed by hand become a preset.
  await page.selectOption("#material", id);
  await page.waitForFunction(
    async (id) => (await window.app.document()).material?.id === id,
    id,
  );
  const top = '#layers li.layer[data-layer="layer-text"]';
  await page.fill(`${top} [name="laser-power"]`, "35");
  await page.press(`${top} [name="laser-power"]`, "Tab");
  await page.waitForFunction(
    (top) =>
      document.querySelector(`${top} select.preset`)?.selectedOptions[0]
        ?.value === "",
    top,
  );
  await page.selectOption(`${top} select.preset`, "::save");
  await page.waitForSelector('#preset-sheet[open] [name="preset-name"]');
  await page.fill('#preset-form [name="preset-name"]', "Dark");
  await page.press('#preset-form [name="preset-name"]', "Enter");
  await page.waitForSelector("#preset-sheet", { state: "hidden" });
  await page.waitForFunction(
    (top) =>
      (
        document.querySelector(`${top} select.preset`)?.selectedOptions[0]
          ?.value ?? ""
      ).startsWith("preset-"),
    top,
  );
  const preset = await page.$eval(
    `${top} select.preset`,
    (select) => select.value,
  );
  // The other layer takes it from its menu, as one step that undo takes back.
  const before = await page.evaluate(
    async () => (await window.app.document()).layers[0],
  );
  await page.selectOption(
    `#layers li.layer[data-layer="${before.id}"] select.preset`,
    preset,
  );
  await page.waitForFunction(
    async () => (await window.app.document()).layers[0].laser?.power === 35,
  );
  const taken = await page.evaluate(
    async () => (await window.app.document()).layers,
  );
  expect(
    JSON.stringify(taken[0].laser) === JSON.stringify(taken[1].laser),
    `The preset set ${JSON.stringify(taken[0].laser)} for ${JSON.stringify(taken[1].laser)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    async (power) =>
      (await window.app.document()).layers[0].laser?.power === power,
    before.laser?.power,
  );
  // Deleted, the material stays the drawing's by its name, and its values stay.
  await menuCommand(app, "materials");
  await page.waitForFunction(
    (id) =>
      document.querySelector("#materials-sheet")?.open &&
      document.querySelector('.material-item[aria-selected="true"]')?.dataset
        .material === id,
    id,
  );
  await page.click('#materials-sheet [data-materials-act="delete"]');
  await page.waitForSelector("#alert[open]");
  await page.click("#alert button.default");
  await page.waitForFunction(
    async (id) =>
      !(await window.app.materials()).materials.some((each) => each.id === id),
    id,
  );
  // One of Promptline's, deleted, stands under the list, from where it alone comes back.
  const builtIn = "leather-2";
  await page.click(
    `#materials-sheet .material-item[data-material="${builtIn}"]`,
  );
  await page.click('#materials-sheet [data-materials-act="delete"]');
  await page.waitForSelector("#alert[open]");
  await page.click("#alert button.default");
  const back = `#materials-sheet [data-material-back="${builtIn}"]`;
  await page.waitForSelector(back);
  if (process.env.PROMPTLINE_E2E_STILLS) {
    await page.locator("#materials-sheet").screenshot({
      path: `${process.env.PROMPTLINE_E2E_STILLS}/materials-deleted.png`,
    });
  }
  await page.click(back);
  await page.waitForSelector(
    `#materials-sheet .material-item[data-material="${builtIn}"]`,
  );
  await page.waitForSelector("#materials-sheet .materials-deleted", {
    state: "hidden",
  });
  await page.click('#materials-sheet [data-materials-act="done"]');
  await page.waitForSelector("#materials-sheet", { state: "hidden" });
  const unknown = await page.$eval("#material", (select) => ({
    value: select.value,
    text: select.selectedOptions[0]?.textContent,
  }));
  expect(
    unknown.value === id && unknown.text?.includes("Probe Kork"),
    `The menu of the material shows ${JSON.stringify(unknown)} once it is deleted.`,
  );
}

/**
 * One material picker everywhere: the sheet of the xTool devices shows the drawing's
 * material in the same menu as the layers panel, Promptline's materials in their
 * group, each thickness said once, and *Edit Materials…* last, which opens the library
 * over the sheet. Chosen there, a material is the drawing's, with the values of its
 * layers and the thickness, as one step that one undo takes back from both menus. The
 * actions of the X1 stand as a calm list whose "?" opens an explanation, with small
 * tags where untried; German fits, light and dark. A material test keeps a material of
 * its own in the same menu. The main process stands in for a paired X1, so nothing
 * reaches a device.
 */
export async function materialPickerSteps(page, app) {
  const language = await page.evaluate(() => document.documentElement.lang);
  const status = await page.evaluate(() => window.app.laser.status());
  const laserStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("laser-status");
      ipcMain.handle("laser-status", () => status);
    }, status);
  await laserStatus({
    paired: true,
    ip: "192.0.2.10",
    name: "xTool X1",
    serial: null,
    busy: false,
  });
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.click('[data-panel="layers"]');
  await page.selectOption("#material", "plywood-3");
  await page.waitForFunction(
    async () => (await window.app.document()).material?.id === "plywood-3",
  );
  const before = await page.evaluate(async () =>
    (await window.app.document()).layers.map((layer) => layer.laser),
  );
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="capture"]:not([disabled])',
    { timeout: 15_000 },
  );
  const pickers = () =>
    page.evaluate(async () => {
      const sheet = document.querySelector(
        '#laser-sheet select[name="material"]',
      );
      const panel = document.querySelector("#material");
      return {
        drawing: (await window.app.document()).material?.id,
        sheet: sheet?.value,
        panel: panel.value,
        thickness: document.querySelector(
          '#laser-sheet input[name="thickness"]',
        )?.value,
        groups: [...(sheet?.querySelectorAll("optgroup") ?? [])].map(
          (group) => group.label,
        ),
        labels: [...(sheet?.options ?? [])].map((option) => option.textContent),
        panelLabels: [...panel.options].map((option) => option.textContent),
        said: document.querySelector('#laser-sheet [role="status"]')
          ?.textContent,
      };
    });
  const opened = await pickers();
  expect(
    opened.sheet === "plywood-3" &&
      opened.panel === "plywood-3" &&
      opened.thickness === "3" &&
      opened.groups.at(-1) === "Von Promptline" &&
      opened.labels.includes("Birkensperrholz 3 mm") &&
      opened.labels.includes("Schiefer · 5 mm") &&
      !opened.labels.some((label) => /(\d+(?:,\d+)?) mm · \1 mm/.test(label)) &&
      opened.labels.at(-1) === "Materialien bearbeiten …" &&
      JSON.stringify(opened.labels) === JSON.stringify(opened.panelLabels),
    `The device sheet opened its material as ${JSON.stringify(opened)}.`,
  );
  // Chosen in the device sheet, slate is the drawing's, in the layers panel too, and
  // the thickness follows it.
  await page.selectOption('#laser-sheet select[name="material"]', "slate");
  await page.waitForFunction(
    () =>
      document.querySelector('#laser-sheet input[name="thickness"]')?.value ===
        "5" && document.querySelector("#material")?.value === "slate",
    null,
    { timeout: 15_000 },
  );
  const chosen = await pickers();
  expect(
    chosen.drawing === "slate" &&
      chosen.sheet === "slate" &&
      chosen.said?.includes("Schiefer"),
    `Choosing slate in the device sheet gave ${JSON.stringify(chosen)}.`,
  );
  // One undo takes back the material, the values of the layers and the thickness.
  const undone = await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () =>
      document.querySelector('#laser-sheet input[name="thickness"]')?.value ===
        "3" &&
      document.querySelector('#laser-sheet select[name="material"]')?.value ===
        "plywood-3",
    null,
    { timeout: 15_000 },
  );
  const back = await pickers();
  const layersBack = await page.evaluate(async () =>
    (await window.app.document()).layers.map((layer) => layer.laser),
  );
  expect(
    undone === "Set the material Slate" &&
      back.drawing === "plywood-3" &&
      back.panel === "plywood-3" &&
      JSON.stringify(layersBack) === JSON.stringify(before),
    `Undo of the material undid "${undone}" to ${JSON.stringify(back)}, the layers ${JSON.stringify(layersBack)}.`,
  );
  // The actions as a calm list: a tooltip each, the explanation behind its "?", and a
  // small tag where untried. In German, light and dark, nothing breaks or is cut off.
  await page.click('#laser-sheet [data-laser="help:measure"]');
  await page.waitForSelector("#laser-sheet .laser-help-text");
  const calm = await page.evaluate(() => {
    const tags = [...document.querySelectorAll("#laser-sheet .experimental")];
    return {
      help: document.querySelector("#laser-sheet .laser-help-text").textContent,
      expanded: document
        .querySelector('#laser-sheet [data-laser="help:measure"]')
        .getAttribute("aria-expanded"),
      order: [
        ...document.querySelectorAll("#laser-sheet .laser-action-button"),
      ].map((button) => button.dataset.laser),
      tip: document.querySelector('#laser-sheet [data-laser="capture"]').title,
      tags: tags.map((tag) => tag.textContent),
      sizes: tags.map((tag) =>
        Number.parseFloat(getComputedStyle(tag).fontSize),
      ),
      paragraphs: document.querySelectorAll("#laser-sheet .laser-actions p")
        .length,
      bottom: [
        ...document.querySelectorAll("#laser-sheet .sheet-buttons button"),
      ].map((button) => button.textContent),
    };
  });
  expect(
    calm.help.startsWith("Miss die Höhe") &&
      calm.expanded === "true" &&
      calm.order.join() ===
        "capture,live,capture-measured,on-material,measure,capture-mosaic,align" &&
      calm.tip === "Das Bett fotografieren und das Material darauf finden" &&
      calm.tags.length === 4 &&
      calm.tags.every((tag) => tag === "Experimentell") &&
      calm.sizes.every((size) => size <= 11) &&
      calm.paragraphs === 1 &&
      calm.bottom.join() === "Schließen",
    `The device sheet shows its actions as ${JSON.stringify(calm)}.`,
  );
  const crowded = () =>
    page.evaluate(() => {
      const sheet = document
        .querySelector("#laser-form")
        .getBoundingClientRect();
      return [
        ...document.querySelectorAll(
          "#laser-sheet button, #laser-sheet select, #laser-sheet .laser-action-label",
        ),
      ]
        .filter(
          (each) =>
            each.scrollHeight > each.clientHeight + 1 ||
            each.scrollWidth > each.clientWidth + 1 ||
            each.getBoundingClientRect().right > sheet.right + 1,
        )
        .map((each) => each.textContent.slice(0, 40) || each.name);
    });
  const wasDark = await page.evaluate(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    const cut = await crowded();
    const look = await page.evaluate(() => {
      const label = document.querySelector("#laser-sheet .laser-action-label");
      const icon = document.querySelector(
        "#laser-sheet .laser-action.main .laser-action-icon",
      );
      return [getComputedStyle(label).color, getComputedStyle(icon).color];
    });
    expect(
      cut.length === 0 &&
        look[0].startsWith(
          colorScheme === "dark" ? "rgba(255, 255, 255" : "rgba(0, 0, 0",
        ) &&
        look[1] === "rgb(255, 255, 255)",
      `In ${colorScheme}, the device sheet cuts ${cut.join(", ")} and shows ${look.join(" and ")}.`,
    );
  }
  await page.emulateMedia({ colorScheme: wasDark ? "dark" : "light" });
  await page.click('#laser-sheet [data-laser="help:measure"]');
  await page.waitForFunction(
    () => !document.querySelector("#laser-sheet .laser-help-text"),
  );
  // Its last line opens the library over the sheet, which keeps its material; a new
  // material of the user's own then stands first in its own group.
  await page.selectOption('#laser-sheet select[name="material"]', "::edit");
  await page.waitForSelector(
    '#materials-sheet[open] [data-materials-act="new"]',
  );
  const kept = await pickers();
  expect(
    kept.sheet === "plywood-3" &&
      kept.drawing === "plywood-3" &&
      (await page.evaluate(() => document.querySelector("#laser-sheet").open)),
    `Edit Materials… left the device sheet at ${JSON.stringify(kept)}.`,
  );
  await page.click('#materials-sheet [data-materials-act="new"]');
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("name") === "name",
  );
  await page.fill('#materials-form [name="name"]', "Probe Filz");
  await page.press('#materials-form [name="name"]', "Enter");
  await page.waitForFunction(() =>
    document
      .querySelector('#laser-sheet select[name="material"] optgroup')
      ?.textContent.includes("Probe Filz"),
  );
  const own = await pickers();
  expect(
    own.groups[0] === "Eigene Materialien" &&
      own.groups.at(-1) === "Von Promptline" &&
      own.labels.some((label) => /^Probe Filz · [\d,]+ mm$/.test(label)) &&
      own.sheet === "plywood-3",
    `With a material of the user's own, the device sheet offers ${JSON.stringify(own)}.`,
  );
  await page.click('#materials-sheet [data-materials-act="delete"]');
  await page.waitForSelector("#alert[open]");
  await page.click("#alert button.default");
  await page.waitForFunction(
    () =>
      !document
        .querySelector('#laser-sheet select[name="material"]')
        ?.textContent.includes("Probe Filz"),
  );
  await page.click('#materials-sheet [data-materials-act="done"]');
  await page.waitForSelector("#materials-sheet", { state: "hidden" });
  expect(
    await page.evaluate(() => document.querySelector("#laser-sheet").open),
    "Closing the library closed the device sheet as well.",
  );
  await page.click('#laser-sheet [data-laser="close"]');
  await page.waitForSelector("#laser-sheet", { state: "hidden" });
  // A material test tests a material of its own on purpose, in the same menu, whose
  // last line opens the library too.
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="test-grid"]');
  await page.waitForSelector("#grid-sheet[open]");
  const grid = await page.evaluate(() => {
    const picker = document.querySelector('#grid-form [name="material"]');
    return {
      value: picker.value,
      first: picker.options[0]?.textContent,
      last: [...picker.options].at(-1)?.textContent,
      groups: [...picker.querySelectorAll("optgroup")].map(
        (group) => group.label,
      ),
    };
  });
  expect(
    grid.value === "plywood-3" &&
      grid.first === "Kein Material" &&
      grid.last === "Materialien bearbeiten …" &&
      grid.groups.at(-1) === "Von Promptline",
    `The material test offers its material as ${JSON.stringify(grid)}.`,
  );
  await page.selectOption('#grid-form [name="material"]', "walnut-3");
  await page.waitForFunction(
    () =>
      document.querySelector("#grid-sheet")?.open &&
      document.querySelector('#grid-form [name="material"]')?.value ===
        "walnut-3",
  );
  await page.selectOption('#grid-form [name="material"]', "::edit");
  await page.waitForSelector(
    '#materials-sheet[open] [data-materials-act="done"]',
  );
  await page.click('#materials-sheet [data-materials-act="done"]');
  await page.waitForSelector("#materials-sheet", { state: "hidden" });
  const tested = await page.evaluate(async () => ({
    open: document.querySelector("#grid-sheet").open,
    test: document.querySelector('#grid-form [name="material"]')?.value,
    drawing: (await window.app.document()).material?.id,
  }));
  expect(
    tested.open && tested.test === "walnut-3" && tested.drawing === "plywood-3",
    `After the library, the material test shows ${JSON.stringify(tested)}.`,
  );
  // Another process writes the sheet anew with the values that fit it, and its list
  // keeps the focus, so that the arrow keys go on through it.
  await page.focus('#grid-form [name="process"]');
  await page.selectOption('#grid-form [name="process"]', "score");
  await page.waitForFunction(
    () => {
      const list = document.querySelector('#grid-form [name="process"]');
      return list?.value === "score" && document.activeElement === list;
    },
    null,
    { timeout: 5_000 },
  );
  await page.click('#grid-form [data-grid="cancel"]');
  await page.waitForSelector("#grid-sheet", { state: "hidden" });
  await laserStatus(status);
  await page.evaluate(
    (language) => window.app.setSettings({ language }),
    language,
  );
  await page.waitForFunction(
    (language) => document.documentElement.lang === language,
    language,
  );
}

/**
 * A material test and a kerf test, as a user goes: with birch plywood the drawing's
 * material, Material Test… of the + opens its sheet with the ranges around the
 * material's values to engrave; scoring instead starts around its values to score;
 * the grid of 3 × 3 cells shows on the canvas while the sheet is open, and Add lays it
 * out as one step, selected, its inspector saying what to do after lasering. A click
 * into a cell, which is only an outline, picks it and shows its values; a right click
 * on it offers Save as Preset… first, which keeps its values as the preset Dunkel of
 * birch plywood to score. Kerf Test… lays out the comb and the tab of birch plywood;
 * its inspector offers each slot as the kerf, the material's pressed, and a click on
 * one keeps it for the material, measured now. A box of the drawing that makes up for a
 * kerf of its own and its layer to cut take it at once where the question that the click
 * asks says so; otherwise Apply to the design in the inspector brings them to it later,
 * each one step. Undo takes each back, the tests one step each.
 */
export async function materialTestSteps(page, app) {
  await recordMenus(app);
  const refused = await page.evaluate(async () => {
    const shown = await window.app.document();
    return window.app.edit("An empty drawing for the tests", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
    ]);
  });
  expect(!refused, `The empty drawing was refused: ${refused}.`);
  await page.click('[data-panel="layers"]');
  await page.selectOption("#material", "plywood-3");
  await page.waitForFunction(
    async () => (await window.app.document()).material?.id === "plywood-3",
  );
  const layersBefore = (await page.evaluate(() => window.app.document())).layers
    .length;
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="test-grid"]');
  await page.waitForSelector("#grid-sheet[open]");
  const field = (name) =>
    page.$eval(`#grid-form [name="${name}"]`, (input) => input.value);
  const opened = {
    material: await field("material"),
    process: await field("process"),
    powers: `${await field("powerFrom")}–${await field("powerTo")}`,
    speeds: `${await field("speedFrom")}–${await field("speedTo")}`,
  };
  expect(
    JSON.stringify(opened) ===
      JSON.stringify({
        material: "plywood-3",
        process: "engrave-vector",
        powers: "10–30",
        speeds: "150–450",
      }),
    `The sheet of the material test opened with ${JSON.stringify(opened)}.`,
  );
  // Scoring starts around birch plywood's 15 % at 150 mm/s.
  await page.selectOption('#grid-form [name="process"]', "score");
  await page.waitForFunction(
    () =>
      document.querySelector('#grid-form [name="powerFrom"]')?.value === "7.5",
  );
  await page.fill('#grid-form [name="powerSteps"]', "3");
  await page.fill('#grid-form [name="speedSteps"]', "3");
  await page.waitForFunction(
    () =>
      document.querySelector("#grid-form .grid-summary")?.textContent ===
        "9 cells, about 54 × 58 mm" &&
      document.querySelector("#canvas").dataset.previewing === "true",
    null,
    { timeout: 5_000 },
  );
  await page.click('#grid-form button[type="submit"]');
  await page.waitForSelector("#grid-sheet", { state: "hidden" });
  await page.waitForFunction(
    (before) =>
      window.app
        .document()
        .then((shown) => shown.layers.length === before + 10),
    layersBefore,
    { timeout: 5_000 },
  );
  const grid = await page.evaluate(() => window.app.document());
  const [groupId, group] = Object.entries(grid.groups ?? {}).find(
    ([, each]) => each.test?.kind === "grid",
  ) ?? [null, null];
  const cells = grid.layers
    .filter((layer) => layer.name.startsWith("Test ") && layer.laser)
    .filter((layer) => layer.name !== "Test labels");
  expect(
    group?.name === "Birch plywood 3 mm" &&
      group.test.material?.id === "plywood-3" &&
      cells.length === 9 &&
      cells.every((layer) => layer.process === "score"),
    `The grid is ${JSON.stringify(group)} with ${cells.map((layer) => layer.name).join(", ")}.`,
  );
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head")?.textContent ===
        "Material testBirch plywood 3 mm" &&
      document
        .querySelector("#panel-inspector p.hint")
        ?.textContent.startsWith("After lasering, click the best cell"),
    null,
    { timeout: 5_000 },
  );
  // The grid fills the canvas; a click into the middle of the cell of the highest
  // power at the lowest speed picks it.
  await menuCommand(app, "zoom-selection");
  await viewRests(page);
  const best = cells.find(
    (layer) => layer.laser.power === 23 && layer.laser.speed === 75,
  );
  const cellId = best?.objects[0];
  const cell = grid.objects[cellId];
  expect(
    cell?.kind === "rect" && cell.style.fill === null,
    `The cell is ${JSON.stringify(cell)}.`,
  );
  const onPage = (x, y) => pointOnPage(page, x, y);
  const [cx, cy] = await onPage(
    cell.transform[4] + cell.width / 2,
    cell.transform[5] + cell.height / 2,
  );
  await page.mouse.click(cx, cy);
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector p.hint")?.textContent ===
      "Cell 23 %, 75 mm/s, 1×. “Save as Preset…” keeps its values for Birch plywood 3 mm.",
    null,
    { timeout: 5_000 },
  );
  const menus = await app.evaluate(() => globalThis.recordedMenus.length);
  await page.mouse.click(cx, cy, { button: "right" });
  let labels = [];
  for (let tries = 0; tries < 50 && labels.length === 0; tries += 1) {
    await page.waitForTimeout(100);
    labels = await app.evaluate(
      (_electron, before) =>
        globalThis.recordedMenus.length > before
          ? globalThis.recordedMenus.at(-1).map((item) => item.label ?? "—")
          : [],
      menus,
    );
  }
  expect(
    labels[0] === "Save as Preset…" && labels[1] === "—",
    `The menu of a cell starts with ${labels.slice(0, 3).join(", ")}.`,
  );
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Save as Preset…")
      .click(),
  );
  await page.waitForSelector('#preset-sheet[open] [name="preset-name"]');
  await page.fill('#preset-form [name="preset-name"]', "Dunkel");
  await page.press('#preset-form [name="preset-name"]', "Enter");
  await page.waitForSelector("#preset-sheet", { state: "hidden" });
  await page.waitForFunction(
    async () =>
      (await window.app.materials()).materials
        .find((each) => each.id === "plywood-3")
        ?.presets?.score?.some(
          (preset) =>
            preset.name === "Dunkel" &&
            preset.laser.power === 23 &&
            preset.laser.speed === 75,
        ),
    null,
    { timeout: 5_000 },
  );
  // The kerf test of birch plywood: the comb and the tab, its slots as the kerf.
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="kerf-test"]');
  await page.waitForSelector("#kerf-sheet[open]");
  await page.waitForFunction(
    () =>
      document.querySelector('#kerf-form [name="material"]')?.value ===
        "plywood-3" &&
      document.querySelector('#kerf-form [name="module"]')?.value ===
        "55@co2" &&
      document.querySelector("#kerf-form .grid-summary")?.textContent ===
        "7 slots, about 87 × 23 mm" &&
      document.querySelector("#canvas").dataset.previewing === "true",
    null,
    { timeout: 5_000 },
  );
  await page.click('#kerf-form button[type="submit"]');
  await page.waitForSelector("#kerf-sheet", { state: "hidden" });
  await page.waitForSelector(
    '#panel-inspector [data-act="test:kerf:0.15"][aria-pressed="true"]',
    { timeout: 5_000 },
  );
  const kerfs = await page.$$eval(
    '#panel-inspector [data-act^="test:kerf:"]',
    (all) => all.map((each) => each.textContent).join(", "),
  );
  expect(
    kerfs === "0.05 mm, 0.1 mm, 0.15 mm, 0.2 mm, 0.25 mm, 0.3 mm, 0.35 mm",
    `The kerf test offers ${kerfs}.`,
  );
  // A box of the drawing that makes up for 0.1 mm itself, on a layer to cut with the
  // material's kerf, beside the test, which stays selected.
  const drawn = await page.evaluate(() => window.app.document());
  const boxLayer = {
    type: "add-layer",
    layer: {
      id: "kerf-box",
      name: "Box",
      visible: true,
      locked: false,
      process: "cut",
      kerf: 0.15,
      objects: [],
    },
    index: drawn.layers.length,
  };
  const boxed = boxEdit(
    applyAll(drawn, [boxLayer]).document,
    { width: 60, depth: 40, height: 30, thickness: 3, kerf: 0.1 },
    { x: 200, y: 150, layer: "kerf-box", name: "Kerf box" },
  );
  const boxRefused = await page.evaluate(
    ([label, operations]) => window.app.edit(label, operations),
    [boxed.label, [boxLayer, ...boxed.operations]],
  );
  expect(!boxRefused, `The box was refused: ${boxRefused}.`);
  const kerfsOfBox = (group) =>
    page.evaluate(async (group) => {
      const shown = await window.app.document();
      return [
        shown.groups?.[group]?.box?.kerf ?? null,
        shown.layers.find((layer) => layer.id === "kerf-box")?.kerf ?? null,
      ];
    }, group);
  await page.click('#panel-inspector [data-act="test:kerf:0.2"]');
  // The click keeps the kerf as measured, then asks to bring the design to it.
  await page.waitForSelector("#alert[open]", { timeout: 5_000 });
  const offered = await page.evaluate(async () => ({
    title: document.querySelector("#alert-title")?.textContent,
    detail: document.querySelector("#alert-detail")?.textContent,
    button: document.querySelector('#alert button[data-answer="0"]')
      ?.textContent,
    kept: (await window.app.materials()).materials.find(
      (each) => each.id === "plywood-3",
    ),
  }));
  expect(
    offered.title === "Apply 0.2 mm to the design?" &&
      offered.detail?.startsWith(
        "Each takes it where it lies: Kerf box 0.1 mm → 0.2 mm; ",
      ) &&
      offered.detail.includes("; the layer Box 0.15 mm → 0.2 mm") &&
      offered.detail.endsWith(" Undo takes it back.") &&
      offered.button === "Apply to the design: 1 part" &&
      offered.kept?.kerfs?.["55@co2"] === 0.2 &&
      offered.kept?.kerf === 0.15,
    `The click on 0.2 mm asked ${JSON.stringify(offered)}.`,
  );
  await page.click('#alert button[data-answer="0"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector('#panel-inspector [data-act="test:kerf:0.2"]')
        ?.getAttribute("aria-pressed") === "true" &&
      document.querySelector("#canvas-status")?.textContent ===
        "The design takes the kerf of 0.2 mm now.",
    null,
    { timeout: 5_000 },
  );
  const applied = await kerfsOfBox(boxed.group);
  expect(
    JSON.stringify(applied) === "[0.2,0.2]",
    `The box and its layer have the kerfs ${JSON.stringify(applied)}.`,
  );
  // Back to the kerf it had, not applied at once: the inspector offers it then.
  await page.click('#panel-inspector [data-act="test:kerf:0.15"]');
  await page.waitForSelector("#alert[open]", { timeout: 5_000 });
  await page.click('#alert button[data-answer="1"]');
  await page.waitForSelector('#panel-inspector [data-act="test:apply-kerf"]', {
    timeout: 5_000,
  });
  const later = await page.evaluate(async () => ({
    label: document.querySelector(
      '#panel-inspector [data-act="test:apply-kerf"]',
    )?.textContent,
    kerf: (await window.app.materials()).materials.find(
      (each) => each.id === "plywood-3",
    )?.kerfs?.["55@co2"],
  }));
  expect(
    later.label === offered.button && later.kerf === 0.15,
    `After Cancel, the inspector offers ${JSON.stringify(later)}.`,
  );
  expect(
    JSON.stringify(await kerfsOfBox(boxed.group)) === "[0.2,0.2]",
    "Cancel changed the box.",
  );
  await page.click('#panel-inspector [data-act="test:apply-kerf"]');
  await page.waitForSelector('#panel-inspector [data-act="test:apply-kerf"]', {
    state: "detached",
    timeout: 5_000,
  });
  expect(
    JSON.stringify(await kerfsOfBox(boxed.group)) === "[0.15,0.15]",
    "Apply to the design didn't bring the box to 0.15 mm.",
  );
  // Undo takes each step back: the two kerfs, the box, then each test.
  for (const kerfs of ["[0.2,0.2]", "[0.1,0.15]", "[null,null]"]) {
    await page.evaluate(() => window.app.undo());
    await page.waitForFunction(
      async ([group, kerfs]) => {
        const shown = await window.app.document();
        return (
          JSON.stringify([
            shown.groups?.[group]?.box?.kerf ?? null,
            shown.layers.find((layer) => layer.id === "kerf-box")?.kerf ?? null,
          ]) === kerfs
        );
      },
      [boxed.group, kerfs],
      { timeout: 5_000 },
    );
  }
  for (const layers of [layersBefore + 10, layersBefore]) {
    await page.evaluate(() => window.app.undo());
    await page.waitForFunction(
      async (layers) => (await window.app.document()).layers.length === layers,
      layers,
      { timeout: 5_000 },
    );
  }
  expect(groupId !== null, "The grid had no group.");
}

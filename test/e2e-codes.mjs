// The sheets of codes, stamps, inlays, names and templates in the walk. test/e2e.mjs
// walks them.

import { codePayload } from "../src/shared/document/code-spec.ts";
import { qrModules } from "../src/shared/document/qr.ts";
import { startVariantsEdit } from "../src/shared/document/variants.ts";
import { filledModules, readQr } from "./code-raster.ts";
import {
  callTool,
  connected,
  expect,
  layersList,
  mcpClient,
  menuCommand,
  pointOnPage,
  recordMenus,
  viewRests,
} from "./e2e-help.mjs";

/**
 * The icons, the templates of the user, and variants side by side.
 */
export async function librarySteps(page) {
  // The "+" of the tools offers the icons of the library, which the page reads only
  // now: a search for Herz shows the heart first, and a click puts it into the
  // drawing as one filled path, selected, as one step that undo takes back. The count
  // before comes from main, and the layers show it before the "+" is clicked: the steps
  // before end with two undos, which the page may show a frame after main did them, so
  // a count read off the page at once may be that of the drawing before the undo.
  const iconCounts = () =>
    page.evaluate(async () => ({
      shown: [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ),
      kept: (await window.app.document()).layers.reduce(
        (sum, layer) => sum + layer.objects.length,
        0,
      ),
    }));
  const iconCountShown = async (count, when) => {
    try {
      await layersList(page, count);
    } catch {
      expect(
        false,
        `The layers didn't show ${count} objects ${when}: ${JSON.stringify(await iconCounts())}`,
      );
    }
  };
  const countBeforeIcon = (await iconCounts()).kept;
  await iconCountShown(countBeforeIcon, "before the heart");
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="icon"]');
  await page.waitForSelector("#icon-sheet[open] .icon-grid [data-icon]", {
    timeout: 10_000,
  });
  await page.fill('#icon-form input[name="query"]', "Herz");
  await page.waitForFunction(
    () =>
      document.querySelector("#icon-form .icon-grid [data-icon]")?.dataset
        .icon === "heart",
    null,
    { timeout: 5_000 },
  );
  await page.click('#icon-form [data-icon="heart"]');
  await iconCountShown(countBeforeIcon + 1, "with the heart");
  const placedIcon = await page.evaluate(async () => {
    const shown = await window.app.document();
    const id = document.querySelector("#canvas")?.dataset.selected ?? "";
    const object = shown.objects[id];
    return {
      open: document.querySelector("#icon-sheet").open,
      kind: object?.kind,
      name: object?.name,
      fill: object?.style.fill,
      stroke: object?.style.stroke,
      parts: (object?.d?.match(/M/g) ?? []).length,
    };
  });
  expect(
    placedIcon.open === false &&
      placedIcon.kind === "path" &&
      placedIcon.name === "heart" &&
      placedIcon.fill === "#000000" &&
      placedIcon.stroke === null &&
      placedIcon.parts >= 2,
    `The heart didn't come in as a filled outline: ${JSON.stringify(placedIcon)}`,
  );
  await page.evaluate(() => window.app.undo());
  await layersList(page, countBeforeIcon);

  // My templates: with nothing selected, the sheet keeps the whole drawing under the
  // name typed, its title saying {Name}; a click on the template shows that field,
  // and Enter puts the drawing in again with the name filled in, as one step that
  // undo takes back. The pencil renames the template, and the bin deletes it.
  await page.evaluate(() =>
    window.app.edit("Name the title", [
      { type: "update-object", id: "title", patch: { text: "{Name}" } },
    ]),
  );
  const objectsOf = () =>
    page.evaluate(
      async () => Object.keys((await window.app.document()).objects).length,
    );
  const objectsBeforeTemplate = await objectsOf();
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="template"]');
  await page.waitForSelector("#template-sheet[open] .template-note");
  expect(
    (await page.textContent('#template-form [data-template-act="save"]')) ===
      "Save Drawing",
    "Without a selection, the sheet of templates doesn't offer to save the drawing.",
  );
  await page.fill('#template-form input[name="template-name"]', "Schild");
  await page.press('#template-form input[name="template-name"]', "Enter");
  await page.waitForSelector("#template-form .template-tile [data-template]");
  await page.click("#template-form .template-tile [data-template]");
  await page.waitForSelector('#template-form input[name="field:Name"]');
  expect(
    await page.evaluate(
      () => document.activeElement?.getAttribute("name") === "field:Name",
    ),
    "The field of the template chosen doesn't take the keys.",
  );
  await page.keyboard.type("Probe");
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (n) =>
      window.app
        .document()
        .then((shown) => Object.keys(shown.objects).length === n * 2),
    objectsBeforeTemplate,
    { timeout: 5_000 },
  );
  const insertedTemplate = await page.evaluate(async () => {
    const shown = await window.app.document();
    const selected = (
      document.querySelector("#canvas")?.dataset.selected ?? ""
    ).split(" ");
    return {
      open: document.querySelector("#template-sheet").open,
      texts: Object.values(shown.objects)
        .filter((object) => object.kind === "text")
        .map((object) => object.text),
      groups: Object.values(shown.groups ?? {}).map((group) => group.name),
      selected: selected.length,
      step: (await window.app.history()).done.at(-1)?.label,
    };
  });
  expect(
    insertedTemplate.open === false &&
      insertedTemplate.texts.join() === "{Name},Probe" &&
      insertedTemplate.groups.includes("Schild") &&
      insertedTemplate.selected === objectsBeforeTemplate &&
      insertedTemplate.step === "Insert Schild",
    `The template didn't come in with its field filled: ${JSON.stringify(insertedTemplate)}`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) =>
      window.app
        .document()
        .then((shown) => Object.keys(shown.objects).length === n),
    objectsBeforeTemplate,
    { timeout: 5_000 },
  );
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="template"]');
  await page.waitForSelector("#template-sheet[open] [data-template-rename]");
  await page.click("#template-form [data-template-rename]");
  await page.fill('#template-form input[name="template-rename"]', "Muster");
  await page.press('#template-form input[name="template-rename"]', "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector("#template-form .template-tile span")
        ?.textContent === "Muster",
    null,
    { timeout: 5_000 },
  );
  // It goes for good, so the window asks first.
  await page.click("#template-form [data-template-delete]");
  await page.click('#alert[open] button[data-answer="0"]');
  await page.waitForSelector("#template-form .template-grid .template-note");
  expect(
    (await page.evaluate(() => window.app.templates())).length === 0,
    "The bin didn't delete the template.",
  );
  await page.click('#template-form [data-template-act="cancel"]');
  await page.evaluate(() => window.app.undo());

  // Variants side by side: started as the agent starts them, B beside the artboard
  // with a button above it; the view glides to show both, and a click on "Take
  // Variant B" keeps B on the artboard and removes A, as one step that undo takes back.
  const beforeVariants = await page.evaluate(() => window.app.document());
  const startedVariants = startVariantsEdit(beforeVariants, [], 2);
  await page.evaluate(
    ({ label, operations }) => window.app.edit(label, operations),
    startedVariants,
  );
  await page.waitForSelector(
    '#variant-picks:not([hidden]) [data-variant="B"]',
    { timeout: 5_000 },
  );
  await viewRests(page);
  const picks = await page.evaluate(() => {
    const box = document.querySelector("#canvas").getBoundingClientRect();
    return [...document.querySelectorAll("#variant-picks [data-variant]")].map(
      (button) => {
        const at = button.getBoundingClientRect();
        return {
          text: button.textContent,
          inside:
            at.left >= box.left &&
            at.right <= box.right &&
            at.top >= box.top &&
            at.bottom <= box.bottom,
        };
      },
    );
  });
  expect(
    picks.length === 2 &&
      picks[1].text === "Take Variant B" &&
      picks.every((pick) => pick.inside),
    `The view doesn't show a button above each variant: ${JSON.stringify(picks)}`,
  );
  await page.click('#variant-picks [data-variant="B"]');
  await page.waitForSelector("#variant-picks[hidden]", {
    state: "attached",
    timeout: 5_000,
  });
  const pickedVariant = await page.evaluate(async () => {
    const shown = await window.app.document();
    return {
      objects: Object.values(shown.objects).map(
        (object) => `${object.name}:${object.variant ?? "-"}`,
      ),
      step: (await window.app.history()).done.at(-1)?.label,
    };
  });
  const namesBefore = Object.values(beforeVariants.objects).map(
    (object) => `${object.name}:-`,
  );
  expect(
    pickedVariant.objects.sort().join() === namesBefore.sort().join() &&
      pickedVariant.step === "Take variant B",
    `Variant B didn't take the place of A: ${JSON.stringify(pickedVariant)}`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector("#variant-picks:not([hidden])", {
    timeout: 5_000,
  });
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector("#variant-picks[hidden]", {
    state: "attached",
    timeout: 5_000,
  });
}

/**
 * Codes, as a user makes them: QR Code … opens the sheet, whose preview shows the code
 * of the text typed while the canvas shows where it goes; a Wi-Fi network takes fields
 * of its own; Add makes one path that keeps the code, which a camera reads back; a
 * double click opens the sheet again, and Apply changes the code in one step; Edit
 * Code … in the inspector opens it too. Barcode … makes a Code 128 with its text
 * beneath, an EAN-13 with a wrong check digit says the right one, and the chat adds
 * a DataMatrix and changes it by its id.
 */
export async function codesSteps(page, app) {
  const command = (name) => menuCommand(app, name);
  const cleared = await page.evaluate(async () => {
    const shown = await window.app.document();
    return window.app.edit(
      "Clear the drawing for the codes",
      Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
    );
  });
  expect(!cleared, `The drawing wasn't cleared for the codes: ${cleared}.`);
  const codes = () =>
    page.evaluate(async () =>
      Object.values((await window.app.document()).objects).filter(
        (each) => each.code,
      ),
    );
  const sheetGone = async () => {
    await page.waitForSelector("#code-sheet", { state: "hidden" });
    await page.waitForFunction(
      () => document.querySelector("#canvas")?.dataset.previewing === undefined,
    );
  };
  await command("qr-code");
  await page.waitForSelector("#code-sheet[open]");
  const focused = await page.evaluate(() =>
    document.activeElement?.getAttribute("name"),
  );
  expect(focused === "text", `The sheet of a code focused ${focused}.`);
  await page.fill('#code-form input[name="text"]', "https://example.com/Probe");
  await page.waitForSelector("#code-form .code-preview svg path");
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === "true",
  );
  // A Wi-Fi network shows its own fields, and no code until it has its name.
  await page.selectOption('#code-form select[name="kind"]', "wifi");
  const fields = await page.evaluate(() =>
    [...document.querySelectorAll("#code-form [data-part]")]
      .filter((row) => !row.hidden)
      .map((row) => row.querySelector("[name]")?.getAttribute("name")),
  );
  expect(
    ["ssid", "password", "security", "hidden", "size", "level"].every((name) =>
      fields.includes(name),
    ) && !fields.some((name) => ["text", "name", "width"].includes(name)),
    `A Wi-Fi code showed the fields ${fields}.`,
  );
  await page.waitForFunction(
    () => document.querySelector("#code-form .code-preview")?.innerHTML === "",
  );
  await page.fill('#code-form input[name="ssid"]', "Muster");
  await page.fill('#code-form input[name="password"]', "probe-123");
  await page.waitForSelector("#code-form .code-preview svg path");
  await page.click('#code-form button[type="submit"]');
  await sheetGone();
  const [wifi] = await codes();
  expect(
    wifi?.code.type === "qr" &&
      wifi.code.content.kind === "wifi" &&
      wifi.code.content.ssid === "Muster" &&
      wifi.code.content.security === "WPA" &&
      wifi.code.width === 30,
    `Add made the code ${JSON.stringify(wifi?.code)}.`,
  );
  const payload = codePayload(wifi.code.content);
  const modules = qrModules(payload, wifi.code.level ?? "M").length;
  const read = readQr(
    filledModules(wifi.d, modules, modules, wifi.code.width / modules),
  );
  expect(
    read === "WIFI:T:WPA;S:Muster;P:probe-123;;",
    `A camera reads the code as ${read}.`,
  );
  // A double click on the middle of its finder at the top left opens it again.
  await command("zoom-selection");
  await viewRests(page);
  const onPage = (x, y) => pointOnPage(page, x, y);
  const finder = 3.5 * (wifi.code.width / modules);
  const [fx, fy] = await onPage(
    wifi.transform[4] + finder,
    wifi.transform[5] + finder,
  );
  await page.mouse.dblclick(fx, fy);
  await page.waitForSelector("#code-sheet[open]");
  const reopened = await page.evaluate(() => ({
    ssid: document.querySelector('#code-form input[name="ssid"]')?.value,
    kind: document.querySelector('#code-form select[name="kind"]')?.value,
  }));
  expect(
    reopened.ssid === "Muster" && reopened.kind === "wifi",
    `The double click opened ${JSON.stringify(reopened)}.`,
  );
  await page.fill('#code-form input[name="size"]', "20");
  await page.click('#code-form button[type="submit"]');
  await sheetGone();
  const [smaller] = await codes();
  expect(
    smaller?.id === wifi.id && smaller.code.width === 20,
    `Apply made ${JSON.stringify(smaller?.code)} of ${smaller?.id}.`,
  );
  const changed = await page.evaluate(() => window.app.undo());
  expect(
    changed === "Change the code of Muster",
    `Undo after Apply undid "${changed}".`,
  );
  // Edit Code … in the inspector opens the sheet as well.
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector button[data-act="code"]');
  await page.waitForSelector("#code-sheet[open]");
  await page.click('#code-form [data-code="cancel"]');
  await sheetGone();
  // Barcode … makes a Code 128 with its text beneath.
  await command("barcode");
  await page.waitForSelector("#code-sheet[open]");
  const barcode = await page.evaluate(() => ({
    type: document.querySelector('#code-form select[name="type"]')?.value,
    width: document.querySelector('#code-form input[name="width"]')?.value,
  }));
  expect(
    barcode.type === "code128" && barcode.width === "50",
    `Barcode … opened ${JSON.stringify(barcode)}.`,
  );
  await page.fill('#code-form input[name="text"]', "Probe-42");
  await page.waitForSelector("#code-form .code-preview svg path");
  await page.click('#code-form button[type="submit"]');
  await sheetGone();
  const bars = (await codes()).find((each) => each.code.type === "code128");
  expect(
    bars?.code.label === true && /[LQC]/.test(bars.d),
    `The barcode came as ${JSON.stringify(bars?.code)}.`,
  );
  // An EAN-13 starts at its own size, and a wrong check digit says the right one.
  await command("barcode");
  await page.waitForSelector("#code-sheet[open]");
  await page.selectOption('#code-form select[name="type"]', "ean13");
  const ean = await page.evaluate(() => ({
    label: document.querySelector("#code-form [data-text-label]")?.textContent,
    width: document.querySelector('#code-form input[name="width"]')?.value,
    quiet: document.querySelector('#code-form input[name="quiet"]')?.value,
  }));
  expect(
    ["Digits", "Ziffern"].includes(ean.label) &&
      ["31.35", "31,35"].includes(ean.width) &&
      ean.quiet === "11",
    `An EAN-13 showed ${JSON.stringify(ean)}.`,
  );
  await page.fill('#code-form input[name="text"]', "4006381333932");
  await page.click('#code-form button[type="submit"]');
  await page.waitForSelector("#code-form .refusal:not([hidden])");
  const why = await page.textContent("#code-form .refusal");
  expect(/ 1\.$/.test(why ?? ""), `A wrong check digit said "${why}".`);
  await page.fill('#code-form input[name="text"]', "400638133393");
  await page.click('#code-form button[type="submit"]');
  await sheetGone();
  const article = (await codes()).find((each) => each.code.type === "ean13");
  expect(
    article?.code.content.text === "400638133393",
    `The EAN-13 came as ${JSON.stringify(article?.code)}.`,
  );
  // The chat adds a DataMatrix and changes it by its id.
  const client = await mcpClient(page, "Codes agent");
  if (client === null) {
    console.log(
      "The codes of the chat go untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  try {
    const matrix = await callTool(client, "add_code", {
      type: "datamatrix",
      text: "Probe",
      x: 150,
      y: 20,
      size: 12,
    });
    await callTool(client, "add_code", { id: matrix.id, text: "Muster" });
    const made = (await codes()).find((each) => each.id === matrix.id);
    expect(
      made?.code.type === "datamatrix" &&
        made.code.content.text === "Muster" &&
        made.code.width === 12,
      `The chat made the code ${JSON.stringify(made?.code)}.`,
    );
  } finally {
    await client.close();
  }
}

/**
 * A rubber stamp, as the user makes one: a letter on the canvas, a right click on it,
 * As Stamp … in its menu, a sheet whose margin the canvas shows at once, and Make
 * Stamp, which mirrors the letter, engraves around it inside a frame and cuts the
 * frame with its notch, in one step, the drawing and the library taking the rubber;
 * undo takes it back, and the chat makes one with make_stamp.
 */
export async function stampSteps(page, app) {
  const command = (name) => menuCommand(app, name);
  // An L of 20 by 10 mm, its foot reaching right, so that the mirror shows.
  const letter = await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer = shown.layers.find((each) => !each.locked)?.id;
    const refused = await window.app.edit("Draw a letter for the stamp", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "add-object",
        layer,
        index: 0,
        object: {
          id: "stamp-letter",
          kind: "path",
          name: "Probe",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d: "M50 40 H56 V44 H70 V50 H50 Z",
        },
      },
    ]);
    return refused ? null : "stamp-letter";
  });
  expect(letter, "The letter for the stamp wasn't drawn.");
  await command("select-all");
  await command("zoom-selection");
  await viewRests(page);
  const onPage = (x, y) => pointOnPage(page, x, y);
  // A right click on the letter opens its menu, natively, which the main process
  // records here instead of showing.
  await recordMenus(app);
  const [x, y] = await onPage(53, 47);
  await page.mouse.click(x, y, { button: "right" });
  let labels = [];
  for (let tries = 0; tries < 50 && labels.length === 0; tries += 1) {
    await page.waitForTimeout(100);
    labels = await app.evaluate(() =>
      (globalThis.recordedMenus.at(-1) ?? []).map((item) => item.label ?? "—"),
    );
  }
  const label = labels.find((each) =>
    ["As Stamp…", "Als Stempel …"].includes(each),
  );
  expect(label, `The menu of the letter shows ${labels.join(", ")}.`);
  await app.evaluate(
    (_, label) =>
      globalThis.recordedMenus
        .at(-1)
        .find((item) => item.label === label)
        .click(),
    label,
  );
  await page.waitForSelector("#stamp-sheet[open]");
  const focused = await page.evaluate(() =>
    document.activeElement?.getAttribute("name"),
  );
  expect(focused === "margin", `The sheet of a stamp focused ${focused}.`);
  // The canvas shows the stamp at once, and again as the margin changes.
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === "true",
  );
  await page.fill('#stamp-form input[name="margin"]', "0");
  await page.click('#stamp-form button[type="submit"]');
  await page.waitForSelector("#stamp-form .refusal:not([hidden])");
  await page.fill('#stamp-form input[name="margin"]', "4");
  await page.click('#stamp-form button[type="submit"]');
  await page.waitForSelector("#stamp-sheet", { state: "hidden" });
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === undefined,
  );
  const made = await page.evaluate(async () => {
    const shown = await window.app.document();
    const layerOf = (id) =>
      shown.layers.find((layer) => layer.objects.includes(id));
    const members = Object.values(shown.objects).filter((each) => each.group);
    return {
      letter: Boolean(shown.objects["stamp-letter"]),
      group: shown.groups?.[members[0]?.group]?.name,
      members: members.map((each) => ({
        d: each.d,
        process: layerOf(each.id)?.process,
        laser: layerOf(each.id)?.laser,
      })),
      material: shown.material,
      library: (await window.app.materials()).materials.some(
        (each) => each.id === "own-stamp-rubber",
      ),
    };
  });
  const outline = made.members.find((each) => each.process === "cut");
  const engraving = made.members.find(
    (each) => each.process === "engrave-vector",
  );
  expect(
    !made.letter &&
      ["Stamp", "Stempel"].includes(made.group) &&
      made.members.length === 2 &&
      outline?.d === "M46 36 H58 L60 38 L62 36 H74 V54 H46 Z" &&
      engraving?.laser?.passes === 2 &&
      made.material?.id === "own-stamp-rubber" &&
      made.library,
    `Make Stamp made ${JSON.stringify(made)}.`,
  );
  const undone = await page.evaluate(() => window.app.undo());
  expect(
    undone === "Make a stamp of 1 object(s)",
    `Undo after Make Stamp undid "${undone}".`,
  );
  const back = await page.evaluate(
    async () => (await window.app.document()).objects["stamp-letter"]?.d,
  );
  expect(
    back === "M50 40 H56 V44 H70 V50 H50 Z",
    `Undo brought back the letter as ${back}.`,
  );
  // The sheet opens again with the margin of the last stamp.
  await command("select-all");
  await command("stamp");
  await page.waitForSelector("#stamp-sheet[open]");
  const again = await page.inputValue('#stamp-form input[name="margin"]');
  const againMaterial = await page.inputValue(
    '#stamp-form select[name="material"]',
  );
  expect(
    again === "4" && againMaterial === "own-stamp-rubber",
    `The sheet opened again with the margin ${again} and ${againMaterial}.`,
  );
  await page.click('#stamp-form [data-stamp="cancel"]');
  await page.waitForSelector("#stamp-sheet", { state: "hidden" });
  // The chat makes one by the name of the letter, without the notch.
  const client = await mcpClient(page, "Stamp agent");
  if (client === null) {
    console.log(
      "The stamps of the chat go untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  try {
    const stamp = await callTool(client, "make_stamp", {
      ids: ["Probe"],
      margin: 2,
      handle: false,
    });
    const cut = await page.evaluate(
      async (id) => (await window.app.document()).objects[id]?.d,
      stamp.ids[1],
    );
    expect(
      stamp.material === "Stamp rubber" &&
        stamp.library === undefined &&
        cut === "M48 38 H72 V52 H48 Z",
      `The chat made the stamp ${JSON.stringify(stamp)} cut along ${cut}.`,
    );
  } finally {
    await client.close();
  }
}

/**
 * An inlay, as a user makes one in German: a square and a star selected, Intarsie
 * erstellen … from the menu opens its sheet beside the canvas, which previews the
 * pockets and the inserts and warns of the star's sharp points, rounded by the switch
 * it shows; walnut for the inserts brings its kerf, the slider makes the fit a little
 * loose, and every label fits. Erstellen nests the inserts onto the second plate, each
 * way shown on the canvas, and all of it is one step that undo takes back. The
 * inspector opens the sheet as well, and make_inlay makes the same from the chat.
 */
export async function inlaySteps(page, app) {
  const started = Date.now();
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  const star =
    "M 20 0 L 26 14 L 40 14 L 29 23 L 33 38 L 20 29 L 7 38 L 11 23 L 0 14 L 14 14 Z";
  const refused = await page.evaluate(async (star) => {
    const shown = await window.app.document();
    const layer =
      shown.layers.find((each) => each.visible && !each.locked) ??
      shown.layers[0];
    const style = { fill: null, stroke: "#000000", strokeWidth: 0.1 };
    return window.app.edit("Inlay shapes", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
      {
        type: "set-material",
        material: { id: "plywood-3", name: "Birkensperrholz 3 mm" },
      },
      {
        type: "add-object",
        layer: layer.id,
        index: 0,
        object: {
          id: "inlay-square",
          kind: "rect",
          name: "Muster",
          transform: [1, 0, 0, 1, 20, 20],
          style,
          process: null,
          width: 30,
          height: 30,
          cornerRadius: 0,
        },
      },
      {
        type: "add-object",
        layer: layer.id,
        index: 1,
        object: {
          id: "inlay-star",
          kind: "path",
          name: "Stern",
          d: star,
          transform: [1, 0, 0, 1, 80, 20],
          style,
          process: null,
        },
      },
    ]);
  }, star);
  expect(!refused, `The shapes of the inlay were refused: ${refused}.`);
  const stepsBefore = (await page.evaluate(() => window.app.history())).done
    .length;
  await menuCommand(app, "select-all");
  await page.waitForFunction(
    () =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === 2,
  );
  await menuCommand(app, "inlay");
  await page.waitForSelector("#inlay-sheet[open]");
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === "true",
    null,
    { timeout: 10_000 },
  );
  const opened = await page.evaluate(async () => {
    const form = document.querySelector("#inlay-form");
    const field = (name) => form.querySelector(`[name="${name}"]`);
    // The view shows the new plate of the inserts whole, left of the sheet: its right
    // edge from where the names of the plates stand.
    const { artboard } = await window.app.document();
    const [one, two] = [
      ...document.querySelectorAll("#plate-tags .plate-tag"),
    ].map((tag) => tag.getBoundingClientRect().left);
    // The space beside a plate is a tenth of its width, at least 20 mm, by 5 mm.
    const across = Math.max(20, Math.round(artboard.width / 10 / 5) * 5);
    const plateRight =
      two === undefined
        ? Number.POSITIVE_INFINITY
        : two + ((two - one) * artboard.width) / (artboard.width + across);
    // Each label of a setting shows whole, without being cut short.
    const cut = [...form.querySelectorAll(".setting > span:first-child")]
      .filter((label) => label.scrollWidth > label.clientWidth + 1)
      .map((label) => label.textContent);
    const sheet = document.querySelector("#inlay-sheet");
    return {
      title: document.querySelector("#inlay-title")?.textContent,
      base: field("base").value,
      insert: field("insert").value,
      kerf: field("baseKerf").value,
      corners: form.querySelector(".inlay-corners").hidden
        ? ""
        : form.querySelector(".inlay-corners").textContent,
      round: !form.querySelector('[data-part="round"]').hidden,
      rounded: field("round").checked,
      numbers: !form.querySelector('[data-part="numbers"]').hidden,
      summary: form.querySelector(".inlay-summary").textContent,
      cut,
      wide: sheet.scrollWidth > sheet.clientWidth + 1,
      beside: sheet.classList.contains("previews"),
      plateShown: plateRight <= sheet.getBoundingClientRect().left + 1,
    };
  });
  expect(
    opened.title === "Intarsie erstellen" &&
      opened.base === "plywood-3" &&
      opened.insert !== "plywood-3" &&
      opened.kerf === "0,15" &&
      /^Spitze Ecken: 5\./.test(opened.corners) &&
      opened.round &&
      opened.rounded &&
      opened.numbers &&
      /Taschen in Birkensperrholz 3 mm: 2\. .*Platte 2\./.test(
        opened.summary,
      ) &&
      opened.cut.length === 0 &&
      !opened.wide &&
      opened.beside &&
      opened.plateShown,
    `The sheet of the inlay opened as ${JSON.stringify(opened)}`,
  );
  // Walnut for the inserts brings its kerf; the slider makes the fit a little loose.
  await page.selectOption('#inlay-form select[name="insert"]', "walnut-3");
  await page.evaluate(() => {
    const slider = document.querySelector('#inlay-form input[name="fit"]');
    slider.value = "0.05";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    slider.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForFunction(
    () =>
      document.querySelector('#inlay-form output[name="fit-value"]')
        ?.textContent === "0,05 mm locker",
  );
  const chosen = await page.evaluate(() => ({
    kerf: document.querySelector('#inlay-form input[name="insertKerf"]').value,
    summary: document.querySelector("#inlay-form .inlay-summary").textContent,
    corners: document.querySelector("#inlay-form .inlay-corners").hidden,
  }));
  expect(
    chosen.kerf === "0,15" &&
      /Einlagen aus Nussbaumsperrholz 3 mm/.test(chosen.summary) &&
      chosen.corners,
    `Another insert and a loose fit showed ${JSON.stringify(chosen)}`,
  );
  // The fit takes the star's points back far enough: no warning. Exact again, they
  // reach too far, and the switch rounds them.
  await page.evaluate(() => {
    const slider = document.querySelector('#inlay-form input[name="fit"]');
    slider.value = "0";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForFunction(
    () => !document.querySelector("#inlay-form .inlay-corners").hidden,
  );
  await page.evaluate(async () => {
    globalThis.inlayLooks = [];
    // A look comes as what it changes in the document that the window has.
    const plates = (await window.app.document()).plates ?? 1;
    window.app.onNestProgress((look) =>
      globalThis.inlayLooks.push(
        look?.kind === "nesting"
          ? {
              tries: look.tries,
              window: look.window === true,
              plates: look.document
                ? (look.document.plates ?? 1)
                : look.patch.keys.includes("plates")
                  ? (look.patch.fields.plates ?? plates)
                  : 1,
            }
          : null,
      ),
    );
  });
  await page.click('#inlay-form button[type="submit"]');
  await page.waitForSelector("#inlay-sheet", { state: "hidden" });
  await page.waitForFunction(
    () =>
      globalThis.inlayLooks.length > 0 && globalThis.inlayLooks.at(-1) === null,
    null,
    { timeout: 60_000 },
  );
  const made = await page.evaluate(async () => {
    const shown = await window.app.document();
    const groups = Object.values(shown.groups ?? {}).filter(
      (group) => group.inlay,
    );
    // The second plate begins a tenth of the width beside the first, at least 20 mm.
    const stride =
      shown.artboard.width +
      Math.max(20, Math.round(shown.artboard.width / 10 / 5) * 5);
    const inserts = groups.filter((group) => group.inlay.part === "insert");
    return {
      looks: globalThis.inlayLooks,
      plates: shown.plates,
      layers: shown.layers
        .filter((layer) => layer.objects.length > 0)
        .map(
          (layer) => `${layer.name}:${layer.process}:${layer.objects.length}`,
        ),
      pockets: groups.filter((group) => group.inlay.part === "pocket").length,
      inserts: inserts.length,
      fit: inserts.every((group) => group.inlay.fit === 0),
      // Each insert with its number lies on the second plate.
      onPlate: Object.values(shown.objects)
        .filter((object) => inserts.some((group) => group.id === object.group))
        .every((object) => object.transform[4] > stride - 100),
      gone: !shown.objects["inlay-square"] && !shown.objects["inlay-star"],
      history: (await window.app.history()).done,
      previewing: document.querySelector("#canvas")?.dataset.previewing,
    };
  });
  const ways = made.looks.filter((look) => look && look.tries > 0);
  expect(
    made.plates === 2 &&
      made.pockets === 2 &&
      made.inserts === 2 &&
      made.fit &&
      made.onPlate &&
      made.gone &&
      made.layers.join("|") ===
        "Grundplatte:cut:2|Einlage:cut:2|Grundplatte · Nummern:engrave-vector:2|Einlage · Nummern:engrave-vector:2" &&
      made.history.length === stepsBefore + 1 &&
      made.history.at(-1)?.label === "Make an inlay of 2 shape(s)" &&
      made.looks[0]?.plates === 2 &&
      ways.length > 0 &&
      made.looks.slice(0, -1).every((look) => look.window) &&
      made.previewing === undefined,
    `The inlay made ${JSON.stringify(made)}`,
  );
  // One undo takes all of it back.
  await page.evaluate(() => window.app.undo());
  const undone = await page.evaluate(async () => {
    const shown = await window.app.document();
    return {
      plates: shown.plates ?? 1,
      back: !!shown.objects["inlay-square"] && !!shown.objects["inlay-star"],
    };
  });
  expect(
    undone.plates === 1 && undone.back,
    `Undo left ${JSON.stringify(undone)}`,
  );
  // The inspector of the shapes opens the sheet too, from its group Create; Escape
  // closes it and its preview.
  await menuCommand(app, "select-all");
  await page.click('[data-panel="inspector"]');
  await page.waitForSelector('#panel-inspector [data-act="inlay"]', {
    state: "attached",
  });
  if (
    (await page.$('#panel-inspector [data-more][aria-expanded="false"]')) !==
    null
  ) {
    await page.click("#panel-inspector [data-more]");
  }
  await page.click('#panel-inspector [data-act="inlay"]');
  await page.waitForSelector("#inlay-sheet[open]");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#inlay-sheet", { state: "hidden" });
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === undefined,
  );
  // The chat makes the same with make_inlay.
  const allowed = await page.evaluate(() => window.app.allowMcpClient("Inlay"));
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url !== null) {
    const client = await connected(url, allowed.token, "e2e-inlay");
    const called = await client.callTool({
      name: "make_inlay",
      arguments: { ids: ["inlay-star"], insert: "walnut-3", nest: false },
    });
    await client.close();
    expect(!called.isError, `make_inlay failed: ${JSON.stringify(called)}`);
    const result = JSON.parse(called.content[0].text);
    expect(
      result.pockets.length === 1 &&
        result.inserts.length === 1 &&
        result.plate === 2 &&
        result.corners.count === 5 &&
        result.corners.rounded &&
        result.nested === null,
      `make_inlay made ${JSON.stringify(result)}`,
    );
    await page.evaluate(() => window.app.undo());
  }
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");
  console.log(`Inlay checked in ${Date.now() - started} ms.`);
}

/**
 * A series of names as a user makes it: a bauble with a name in a group; Series of
 * Names, from the menu, opens the sheet; pasted names, the long one and one with a
 * letter that Inter lacks, are named in the plan before anything is made; fitted into
 * the ball, the copies come one after the other on the canvas, each group named after
 * its name, the long name smaller, then nested, all of it one step that undo takes
 * back. In German, the sheet's labels fit on their lines. The chat makes the same with
 * personalize_design.
 */
export async function personalizeSteps(page, app) {
  const started = Date.now();
  const refused = await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer =
      shown.layers.find((each) => each.visible && !each.locked) ??
      shown.layers[0];
    const object = (index, object) => ({
      type: "add-object",
      layer: layer.id,
      index,
      object: {
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        group: "p-group",
        ...object,
      },
    });
    return window.app.edit("A bauble", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...Object.keys(shown.groups ?? {}).map((id) => ({
        type: "remove-group",
        id,
      })),
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
      { type: "add-group", group: { id: "p-group", name: "Sample bauble" } },
      object(0, {
        id: "p-ball",
        kind: "ellipse",
        name: "Sample ball",
        transform: [1, 0, 0, 1, 60, 60],
        radiusX: 30,
        radiusY: 30,
      }),
      object(1, {
        id: "p-eye",
        kind: "ellipse",
        name: "Sample eye",
        transform: [1, 0, 0, 1, 60, 26],
        radiusX: 3,
        radiusY: 3,
      }),
      object(2, {
        id: "p-name",
        kind: "text",
        name: "Sample name",
        transform: [1, 0, 0, 1, 48, 56],
        style: { fill: "#000000", stroke: null, strokeWidth: 0 },
        text: "Anna",
        fontFamily: "Inter",
        fontSize: 10,
        d: "M 0 0 L 24 0 L 24 8 L 0 8 Z",
      }),
    ]);
  });
  expect(!refused, `The bauble was refused: ${refused}.`);
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="p-name"]');
  await menuCommand(app, "series");
  await page.waitForSelector("#series-sheet[open]");
  // The sheet keeps the names of the series before; without names, it makes nothing.
  await page.fill('#series-form textarea[name="rows"]', "");
  const choices = await page.evaluate(() => ({
    columns: [
      ...document.querySelectorAll("#series-columns .series-option span"),
    ].map((each) => each.textContent),
    texts: [
      ...document.querySelectorAll(
        '#series-columns select[name="column"] option',
      ),
    ].map((each) => each.textContent),
    fits: [
      ...document.querySelectorAll('#series-form select[name="fit"] option'),
    ].map((each) => each.value),
    make: document.querySelector('#series-form button[type="submit"]').disabled,
  }));
  expect(
    JSON.stringify(choices.columns) === '["Names into"]' &&
      JSON.stringify(choices.texts) === '["“Anna”"]' &&
      JSON.stringify(choices.fits) === '["box","shape:p-ball","none"]' &&
      choices.make,
    `The sheet offered ${JSON.stringify(choices)}.`,
  );
  const planned = async () => {
    await page.waitForFunction(
      () =>
        !document
          .querySelector("#series-plan")
          ?.textContent.includes("Checking"),
      null,
      { timeout: 30_000 },
    );
    return page.textContent("#series-plan");
  };
  await page.fill(
    '#series-form textarea[name="rows"]',
    "Anna\nBen\nMaximiliane-Sophie\nŁukasz",
  );
  const plan = await planned();
  expect(
    plan.startsWith(
      "4 names · 1 shrinks a lot · 1 with characters the font lacks",
    ) &&
      plan.includes("Maximiliane-Sophie") &&
      plan.includes("lacks Ł"),
    `The plan said ${plan}.`,
  );
  await page.selectOption('#series-form select[name="fit"]', "shape:p-ball");
  const inBall = await planned();
  const widthShown = await page.isVisible('#series-form input[name="width"]');
  expect(
    !widthShown && /Maximiliane-Sophie\d+%/.test(inBall),
    `In the ball the plan said ${inBall}, the width ${widthShown ? "shown" : "hidden"}.`,
  );
  await page.evaluate(async () => {
    globalThis.seriesLooks = [];
    // A look comes as what it changes in the document that the window has.
    const ids = new Set(Object.keys((await window.app.document()).objects));
    const countOf = (look) =>
      look.document
        ? Object.keys(look.document.objects).length
        : (look.patch.order?.length ??
          ids.size +
            look.patch.objects.filter(([id]) => !ids.has(id)).length -
            look.patch.removed.length);
    window.app.onNestProgress((look) =>
      globalThis.seriesLooks.push(
        look
          ? {
              kind: look.kind,
              made: look.made,
              window: look.window === true,
              stop: !document.querySelector("#nest-look .nest-stop")?.hidden,
              objects: countOf(look),
            }
          : null,
      ),
    );
  });
  const steps = (await page.evaluate(() => window.app.history())).done.length;
  await page.click('#series-form button[type="submit"]');
  await page.waitForSelector("#series-sheet[open]", { state: "detached" });
  // The step of the series, once it is there or the time is up.
  const until = Date.now() + 60_000;
  while (
    (await page.evaluate(() => window.app.history())).done.length === steps &&
    Date.now() < until
  ) {
    await page.waitForTimeout(100);
  }
  await page.waitForFunction(() => globalThis.seriesLooks.at(-1) === null);
  const looks = await page.evaluate(() => globalThis.seriesLooks);
  const made = await page.evaluate(() => window.app.document());
  const groups = Object.values(made.groups ?? {}).map((group) => group.name);
  const names = Object.values(made.objects)
    .filter((object) => object.kind === "text")
    .map((object) => [object.text, object.fontSize]);
  const balls = Object.values(made.objects).filter(
    (object) => object.kind === "ellipse" && object.radiusX === 30,
  );
  const history = await page.evaluate(() => window.app.history());
  const series = looks.filter((look) => look?.kind === "series");
  expect(
    JSON.stringify(groups) === '["Anna","Ben","Maximiliane-Sophie","Łukasz"]' &&
      names.length === 4 &&
      names[2][1] < 10 &&
      names[1][1] === 10 &&
      balls.length === 4 &&
      history.done.length === steps + 1 &&
      history.done.at(-1).label === "Make a series of 4 names" &&
      history.done.at(-1).agent === null,
    `The series made ${JSON.stringify({ groups, names, balls: balls.length, last: history.done.at(-1) })}.`,
  );
  expect(
    series.length >= 2 &&
      series.at(-1).made === 4 &&
      series.at(-1).objects === 12 &&
      series.every((look) => look.window && look.stop) &&
      looks.some((look) => look?.kind === "nesting") &&
      looks.at(-1) === null,
    `The canvas showed ${JSON.stringify(looks)}.`,
  );
  // The ball is the design's own group, named after the first name.
  await page.evaluate(() => window.app.undo());
  const undone = await page.evaluate(() => window.app.document());
  expect(
    Object.keys(undone.objects).length === 3 &&
      undone.groups?.["p-group"]?.name === "Sample bauble",
    `Undo left ${JSON.stringify(Object.values(undone.groups ?? {}))}.`,
  );
  // In German, each label of the sheet fits on its line.
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.click('#layers .node[data-object="p-name"]');
  await menuCommand(app, "series");
  await page.waitForSelector("#series-sheet[open]");
  const german = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        "#series-sheet .series-option > span:first-child, #series-sheet .series-check, #series-sheet .series-pieces, #series-sheet [data-series], #series-sheet .sheet-buttons button",
      ),
    ].map((each) => ({
      text: each.textContent.trim(),
      wraps:
        each.scrollWidth > each.clientWidth + 1 ||
        each.getBoundingClientRect().height >
          2 * parseFloat(getComputedStyle(each).fontSize) + 6,
    })),
  );
  expect(
    german.length >= 6 &&
      german.some((each) => each.text === "Namen in") &&
      german.some((each) => each.text === "Auf Platten verschachteln") &&
      german.every((each) => !each.wraps),
    `German labels of the sheet wrap: ${JSON.stringify(german)}.`,
  );
  await page.click('#series-form [value="cancel"]');
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");
  // The chat's way, where this Promptline holds the port of MCP.
  const client = await mcpClient(page, "e2e-series");
  if (client === null) {
    console.log(
      "personalize_design goes untested here: another Promptline holds the port of MCP.",
    );
  } else {
    try {
      const preview = await callTool(client, "personalize_design", {
        template: ["Sample bauble"],
        names: ["Dora", "Łukasz"],
        preview: true,
      });
      expect(
        preview.names === 2 &&
          preview.missing[0]?.name === "Łukasz" &&
          (await page.evaluate(() => window.app.history())).done.length ===
            steps,
        `The preview said ${JSON.stringify(preview)}.`,
      );
      const byChat = await callTool(client, "personalize_design", {
        template: ["Sample bauble"],
        names: Array.from({ length: 12 }, (_, at) => `Probe ${at + 1}`),
        fit: "shape",
      });
      expect(
        byChat.copies.length === 12 && byChat.left === 0,
        `personalize_design made ${JSON.stringify(byChat)}.`,
      );
      await page.evaluate(() => window.app.undo());
    } finally {
      await client.close();
    }
  }
  console.log(`A series of names walked in ${Date.now() - started} ms.`);
}

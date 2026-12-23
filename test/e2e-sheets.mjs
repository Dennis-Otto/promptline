// The sheets that no other step opens: test/e2e.mjs runs these steps with its own helpers.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { removeFolder } from "./remove-folder.mjs";

/** The sheets of the recipes, of a picture as a drawing and of an update, one after the other. */
export async function rareSheetSteps(page, app, helpers) {
  await recipeSteps(page, helpers);
  await vectorizeSteps(page, helpers);
  await updateSteps(page, app, helpers);
}

/**
 * A recipe, as a user keeps one: a message with a word in braces, sent once, is saved
 * from its own button with a name; the start page of a new tab offers it, asks for the
 * word and sends the message with it, which the agent hears.
 */
async function recipeSteps(page, { expect, useEchoAgent, agentSays }) {
  const home = mkdtempSync(path.join(tmpdir(), "promptline-recipe-"));
  const restore = await useEchoAgent(page, home);
  const kept = await page.evaluate(() => window.app.recipes());
  let tab = null;
  try {
    await page.click('[data-panel="chat"]');
    const prompt = '.composer textarea[name="prompt"]';
    await page.fill(prompt, "A sign for {Name}");
    await page.press(prompt, "Enter");
    await agentSays(page, "A sign for {Name}");
    const sent = page
      .locator("#messages .message.user", { hasText: "A sign for {Name}" })
      .last();
    await sent.hover();
    await sent.locator(".save-recipe").click();
    await page.waitForSelector("#recipe-sheet[open]");
    const offered = await page.evaluate(() => ({
      name: document.querySelector('#recipe-form [name="name"]').value,
      // The newest message has none after it to keep as well.
      following: !document
        .querySelector('#recipe-form [name="following"]')
        .closest("label").hidden,
    }));
    expect(
      offered.name.length > 0 && !offered.following,
      `The sheet of a new recipe offers ${JSON.stringify(offered)}.`,
    );
    await page.fill('#recipe-form [name="name"]', "Probe sign");
    await page.click('#recipe-form [type="submit"]');
    await page.waitForFunction(() =>
      document
        .querySelector("#messages .message.note:last-child")
        ?.textContent.includes("Probe sign"),
    );
    const recipe = (await page.evaluate(() => window.app.recipes())).find(
      (each) => each.name === "Probe sign",
    );
    expect(
      recipe?.prompts.join() === "A sign for {Name}",
      `The recipe is kept as ${JSON.stringify(recipe)}.`,
    );
    // A new tab: its start page offers the recipe, which asks for the word in braces.
    await page.evaluate(() => window.app.project("new-tab"));
    ({ active: tab } = await page.evaluate(() => window.app.tabs()));
    const entry = `#start-page:not([hidden]) [data-recipe="${recipe.id}"]`;
    await page.waitForSelector(entry, { timeout: 10_000 });
    await page.click(entry);
    await page.waitForSelector('#recipe-values[open] [name="Name"]');
    await page.fill('#recipe-values [name="Name"]', "Probe Anna");
    await page.click('#recipe-values [type="submit"]');
    await agentSays(page, "A sign for Probe Anna");
    expect(
      !(await page.isVisible("#recipe-values")),
      "The sheet of the values of a recipe stayed open.",
    );
  } finally {
    for (const { id } of await page.evaluate(() => window.app.recipes())) {
      if (!kept.some((each) => each.id === id)) {
        await page.evaluate((id) => window.app.deleteRecipe(id), id);
      }
    }
    if (tab !== null) {
      await page.evaluate((id) => {
        void window.app.closeTab(id);
      }, tab);
      const gone = (id) =>
        !document.querySelector(`#doc-tabs [data-tab="${id}"]`);
      await page.waitForFunction(
        (id) =>
          !document.querySelector(`#doc-tabs [data-tab="${id}"]`) ||
          document.querySelector("#alert")?.open,
        tab,
        { timeout: 15_000 },
      );
      // Its chat is a change that the tab asks about.
      if (await page.isVisible("#alert")) {
        await page.click('#alert button[data-answer="1"]');
      }
      await page.waitForFunction(gone, tab, { timeout: 15_000 });
    }
    await page.evaluate((was) => window.app.setSettings(was), restore);
    await removeFolder(home);
  }
}

/**
 * A picture made into a drawing by its sheet: an area of the specks that is no number is
 * refused there with why; with one, the dark disc of the picture becomes a path above it,
 * in one step that undo takes back. test/e2e-vectorize.mjs has the rest of the sheet.
 */
async function vectorizeSteps(page, { expect }) {
  const refused = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 120;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 120, 120);
    context.fillStyle = "#101010";
    context.beginPath();
    context.arc(60, 60, 40, 0, 2 * Math.PI);
    context.fill();
    const shown = await window.app.document();
    const layer = shown.layers.find((each) => each.visible && !each.locked);
    return window.app.edit("A picture for the drawing", [
      {
        type: "add-object",
        layer: layer.id,
        index: layer.objects.length,
        object: {
          id: "vector-picture",
          kind: "image",
          name: "Vector picture",
          transform: [1, 0, 0, 1, 20, 20],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 60,
          height: 60,
          src: canvas.toDataURL("image/png"),
        },
      },
    ]);
  });
  expect(!refused, `The picture for the drawing was refused: ${refused}.`);
  const ids = () =>
    page.evaluate(async () =>
      Object.keys((await window.app.document()).objects),
    );
  const before = await ids();
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="vector-picture"] .name');
  await page.click('[data-panel="inspector"]');
  if (
    (await page.$('#panel-inspector [data-more][aria-expanded="false"]')) !==
    null
  ) {
    await page.click("#panel-inspector [data-more]");
  }
  await page.click('#panel-inspector [data-act="vectorize"]');
  await page.waitForSelector("#vector-sheet[open]");
  await page.fill('#vector-form [name="speck"]', "dust");
  await page.click('#vector-form [type="submit"]');
  await page.waitForSelector("#vector-form .refusal:not([hidden])");
  await page.fill('#vector-form [name="speck"]', "0");
  await page.click('#vector-form [type="submit"]');
  await page.waitForSelector("#vector-sheet", {
    state: "hidden",
    timeout: 20_000,
  });
  const made = await page.evaluate(async (before) => {
    const { objects } = await window.app.document();
    return Object.values(objects)
      .filter((object) => !before.includes(object.id))
      .map(({ kind, name }) => ({ kind, name }));
  }, before);
  expect(
    made.length === 1 && made[0].kind === "path",
    `The sheet made ${JSON.stringify(made)} of the picture.`,
  );
  await page.evaluate(() => window.app.undo());
  expect(
    (await ids()).join() === before.join(),
    "Undo didn't take the drawing of the picture back.",
  );
  await page.evaluate(() => window.app.undo());
}

/**
 * An update, as the main process tells the window of one: its button in the title bar
 * opens the sheet with what is new, the download runs in both, put aside with Later it
 * comes back by itself once it is there to restart into, and Restart asks the main
 * process for it. No server is asked, and nothing is installed.
 */
async function updateSteps(page, app, { expect }) {
  const tell = (state) =>
    app.evaluate(
      ({ BrowserWindow }, state) =>
        BrowserWindow.getAllWindows()[0].webContents.send(
          "update-changed",
          state,
        ),
      state,
    );
  // An installed app may know of a real one already, which its button then shows.
  const known = await page.evaluate(() => window.app.updateState());
  const wasHidden = await page.isHidden("#update-button");
  // The main process stands in for the two things that a click asks of it.
  await app.evaluate(({ ipcMain }) => {
    globalThis.updateAsked = [];
    for (const what of ["update-download", "update-install"]) {
      ipcMain.removeHandler(what);
      ipcMain.handle(what, () => {
        globalThis.updateAsked.push(what);
      });
    }
  });
  const asked = () => app.evaluate(() => globalThis.updateAsked.join());
  const badge = () => page.textContent("#update-button");
  const release = { version: "99.1.2", notes: "- A **probe** of the notes" };
  try {
    await tell({ state: "available", ...release });
    await page.waitForSelector('#update-button[data-state="available"]');
    await page.click("#update-button");
    await page.waitForSelector("#update-sheet[open] .update-notes strong");
    expect(
      (await page.textContent("#update-sheet .update-status")).includes(
        release.version,
      ),
      "The sheet of an update doesn't name its version.",
    );
    await page.click('#update-sheet [data-update="download"]');
    expect(
      (await asked()) === "update-download",
      `Download asked the main process for "${await asked()}".`,
    );
    const progress = { state: "downloading", total: 84_200_000, ...release };
    await tell({ ...progress, percent: 10 });
    await page.waitForSelector("#update-sheet progress");
    await tell({ ...progress, percent: 42.4 });
    await page.waitForFunction(
      () => document.querySelector("#update-sheet progress")?.value === 42.4,
    );
    expect(
      (await badge()) === "42 %",
      `The button of a download shows "${await badge()}".`,
    );
    await page.click('#update-sheet [data-update="later"]');
    await page.waitForSelector("#update-sheet", { state: "hidden" });
    // There, it offers the restart by itself.
    await tell({ state: "ready", ...release });
    await page.click('#update-sheet[open] [data-update="install"]');
    expect(
      (await asked()) === "update-download,update-install",
      `Restart asked the main process for "${await asked()}".`,
    );
    await page.click('#update-sheet [data-update="later"]');
    await page.waitForSelector("#update-sheet", { state: "hidden" });
  } finally {
    await tell(known);
  }
  await page.waitForSelector("#update-button", {
    state: wasHidden ? "hidden" : "visible",
  });
}

// The library that several computers share, walked as a user does it in the settings:
// test/e2e.mjs runs these steps with its own helpers. The other computer is this test,
// which writes into the folder as the service of the user would bring its files.

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * A folder chosen in the settings takes the library, a recipe that another computer
 * brings is there without a click, a later version of it puts the one of here aside,
 * which a click takes back, and sharing ends with everything still here.
 */
export async function sharingSteps(page, app, { expect }) {
  const cloud = mkdtempSync(path.join(tmpdir(), "promptline-cloud-"));
  writeFileSync(path.join(cloud, "Muster.txt"), "A file of the user.");
  const stills = process.env.PROMPTLINE_E2E_STILLS;
  const still = async (name) => {
    if (stills) {
      mkdirSync(stills, { recursive: true });
      const png = await page.locator("#settings").screenshot();
      writeFileSync(path.join(stills, `${name}.png`), png);
    }
  };
  await app.evaluate(({ dialog }, folder) => {
    globalThis.sharingOpen = dialog.showOpenDialog;
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [folder],
    });
  }, cloud);
  const recipes = await page.evaluate(() => window.app.recipes());
  const act = (name) => `#library-sharing [data-sharing="${name}"]`;
  const says = (part) =>
    page.waitForFunction(
      (part) =>
        document.querySelector("#library-sharing").textContent.includes(part),
      part,
      { timeout: 15_000 },
    );
  const names = () =>
    page.evaluate(async () =>
      (await window.app.recipes()).map(({ name, prompts }) => [name, prompts]),
    );
  /** Writes a recipe into the folder as another computer has it. */
  const elsewhere = (inside, id, name, prompt, changed, past = []) => {
    mkdirSync(path.join(inside, "recipes"), { recursive: true });
    writeFileSync(
      path.join(inside, "recipes", `${id}.json`),
      `${JSON.stringify({
        format: "promptline-entry",
        version: 1,
        shelf: "recipes",
        id,
        changed,
        past,
        value: { id, name, prompts: [prompt] },
      })}\n`,
    );
  };
  try {
    await page.evaluate(() =>
      window.app.saveRecipe({
        name: "Sommer",
        prompts: ["Draw a sun of plywood."],
      }),
    );
    await page.click('[data-command="settings"]');
    await page.waitForSelector(act("choose"));
    await page.locator("#library-sharing").scrollIntoViewIfNeeded();
    await still("sharing-off");
    await page.click(act("choose"));
    await says("The same as the folder");
    // Beside the user's own file, the library has a folder of its own.
    const [inside] = readdirSync(cloud)
      .filter((name) => name !== "Muster.txt")
      .map((name) => path.join(cloud, name));
    expect(
      inside && existsSync(path.join(inside, "promptline-library.json")),
      `The folder holds ${readdirSync(cloud)}, no library.`,
    );
    const [file] = readdirSync(path.join(inside, "recipes"));
    const mine = JSON.parse(
      readFileSync(path.join(inside, "recipes", file), "utf8"),
    );
    expect(mine.value.name === "Sommer", `The library has ${mine.value.name}.`);
    // A recipe of the other computer comes by itself, as its file does.
    elsewhere(inside, "winter-1", "Winter", "Draw a star.", Date.now());
    await page.waitForFunction(
      async () =>
        (await window.app.recipes()).some(({ name }) => name === "Winter"),
      null,
      { timeout: 15_000 },
    );
    await says("2 recipes");
    await still("sharing-on");
    // The other computer changed the first one without having seen it, and later.
    elsewhere(
      inside,
      mine.id,
      "Sommer",
      "Draw a sun of acrylic.",
      Date.now() + 1000,
    );
    await page.click(act("now"));
    await says("Earlier versions kept: 1");
    expect(
      JSON.stringify(await names()).includes("a sun of acrylic"),
      `The later version isn't here: ${JSON.stringify(await names())}.`,
    );
    await page.click("#library-sharing details summary");
    await still("sharing-aside");
    await page.click(act("back"));
    await page.waitForFunction(
      () => !document.querySelector("#library-sharing details"),
      null,
      { timeout: 10_000 },
    );
    expect(
      JSON.stringify(await names()).includes("a sun of plywood"),
      `The version of here didn't come back: ${JSON.stringify(await names())}.`,
    );
    // It ends with a question, and everything stays here.
    await page.click(act("leave"));
    await page.waitForSelector("#alert[open]");
    await still("sharing-leave");
    await page.click("#alert button.default");
    await says("Choose Folder");
    expect((await names()).length >= 2, "The recipes went with the sharing.");
  } finally {
    await app.evaluate(({ dialog }) => {
      dialog.showOpenDialog = globalThis.sharingOpen;
    });
    await page.evaluate(
      async (kept) => {
        await window.app.leaveSharedLibrary();
        for (const { id } of await window.app.recipes()) {
          if (!kept.includes(id)) {
            await window.app.deleteRecipe(id);
          }
        }
        document.querySelector("#settings").close();
      },
      recipes.map(({ id }) => id),
    );
  }
}

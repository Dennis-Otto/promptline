// A drawing of another program, chosen in the dialog of Import: its red lines are cut, its
// blue ones scored, its areas engraved and its dashes scored, a card over the canvas says
// so, by hand and by keyboard each can be changed there with the values of the material,
// and it goes once it is done with; a DXF brings its layers and its blocks. test/e2e.mjs
// calls it.
import { writeFileSync } from "node:fs";
import path from "node:path";

const SIGN = `<svg xmlns="http://www.w3.org/2000/svg" width="200mm" height="120mm" viewBox="0 0 200 120" fill="none" stroke-width="0.1">
  <rect x="5" y="5" width="190" height="110" stroke="#ff0000"/>
  <path d="M60 8 V112 M140 8 V112" stroke="#000" stroke-dasharray="3 2"/>
  <circle cx="100" cy="60" r="34" stroke="#0000ff"/>
  <rect x="85" y="50" width="30" height="20" fill="#222"/>
</svg>`;

/** A plate with a bolt hole and its thread, inserted twice, on the layers of a program of CAD. */
const PLATE = [
  "0 SECTION 2 TABLES 0 TABLE 2 LAYER",
  "0 LAYER 2 Outline 62 1 0 LAYER 2 Engraving 62 3",
  "0 ENDTAB 0 ENDSEC 0 SECTION 2 BLOCKS",
  "0 BLOCK 2 Bolt 0 CIRCLE 8 0 40 3 0 CIRCLE 8 0 40 2 0 ENDBLK",
  "0 ENDSEC 0 SECTION 2 ENTITIES",
  "0 LWPOLYLINE 8 Outline 70 1 10 0 20 0 10 90 20 0 10 90 20 40 10 0 20 40",
  "0 INSERT 2 Bolt 8 Outline 10 10 20 20",
  "0 INSERT 2 Bolt 8 Outline 10 80 20 20",
  "0 LINE 8 Engraving 10 20 20 20 11 70 21 20",
  "0 ENDSEC 0 EOF",
]
  .join(" ")
  .split(" ")
  .join("\n");

/** Imports both files in a tab of their own, which it closes. */
export async function importSteps(page, app, { expect, folder, menuCommand }) {
  const read = () => page.evaluate(() => window.app.document());
  const bring = async (name, text) => {
    const file = path.join(folder, name);
    writeFileSync(file, text);
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, file);
    await menuCommand(app, "import");
    await page.waitForFunction(
      (title) =>
        document
          .querySelector("#import-card-title")
          ?.textContent.startsWith(title),
      name,
    );
  };
  const card = page.locator("#import-card");
  await page.evaluate(() => window.app.project("new-tab"));
  await page.waitForSelector("#start-page:not([hidden])");
  try {
    await page.locator("#canvas").focus();
    await bring("Sign.svg", SIGN);
    const chosen = () =>
      card
        .locator("select")
        .evaluateAll((lists) => lists.map((list) => list.value).join());
    expect(
      (await chosen()) === "cut,score,score,engrave-vector",
      `The sign came in as ${await chosen()}.`,
    );
    // The keyboard reaches the card from the canvas, and what is wrong is changed there, with
    // what the material says for it, while the list keeps the focus.
    const material = await page.$eval(
      "#material",
      (list) => [...list.options].find((each) => each.value)?.value,
    );
    await card.locator(".import-material").click();
    await page.waitForFunction(() => document.activeElement?.id === "material");
    await page.selectOption("#material", material);
    await card.locator(".import-material").waitFor({ state: "detached" });
    await page.locator("#canvas").focus();
    await page.keyboard.press("F6");
    await page.waitForFunction(() =>
      document.activeElement?.closest("#import-card"),
    );
    const blue = card.locator("select").nth(1);
    await blue.focus();
    await blue.selectOption("cut");
    await page.waitForFunction(async () => {
      const { layers } = await window.app.document();
      return (
        layers.filter((each) => each.process === "cut" && each.laser).length ===
        3
      );
    });
    await page.waitForFunction(
      () =>
        document.activeElement?.value === "cut" &&
        document.activeElement.closest("#import-card"),
    );
    // A name selects what lies there; a press on the canvas ends the card.
    await card.locator(".import-name").first().click();
    await page.waitForFunction(
      () =>
        document.querySelectorAll('#layers .node[aria-selected="true"]')
          .length === 1,
    );
    await page.keyboard.press("Escape");
    await card.waitFor({ state: "hidden" });
    await page.evaluate(() => window.app.undo());

    await page.locator("#canvas").focus();
    await bring("Plate.dxf", PLATE);
    expect(
      (await chosen()) === "cut,engrave-vector",
      `The plate came in as ${await chosen()}.`,
    );
    const { layers, objects, groups } = await read();
    expect(
      layers
        .slice(-2)
        .map(({ name }) => name)
        .join() === "Engraving (Plate),Outline (Plate)" &&
        Object.values(groups)
          .map(({ id, name }) =>
            [
              name,
              Object.values(objects).filter(({ group }) => group === id).length,
            ].join(" "),
          )
          .join() === "Bolt 2,Bolt 2",
      `The plate has the layers ${JSON.stringify(layers.slice(-2))} and the groups ${JSON.stringify(groups)}.`,
    );
    // It goes with its step.
    await page.evaluate(() => window.app.undo());
    await card.waitFor({ state: "hidden" });
    expect(
      (await read()).layers.length === layers.length - 2,
      "The layers of the plate stayed after undo.",
    );
  } finally {
    // Without its changes, which the sheet of the page asks about.
    await page.evaluate(() => {
      void window.app.project("close-tab");
    });
    await page.locator("#alert .alert-buttons button").first().click();
    await page.waitForSelector("#alert", { state: "hidden" });
  }
}

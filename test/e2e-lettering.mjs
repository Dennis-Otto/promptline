// The name in a design, walked as the user does: a frame drawn round it in its sheet, the
// design kept as a template, another name drawn in its place, and the template put in
// with a third one. test/e2e.mjs runs these steps with its own helpers, a drawing that
// stands in for the picture model; with PROMPTLINE_E2E_STILLS set to a folder, they
// leave pictures there.

import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { letteringPicture } from "../src/shared/document/lettering-picture.ts";
import { encodePng } from "../src/shared/png.ts";
import { drawn, JOINED, SIGN } from "./lettering-fixtures.ts";

export async function letteringSteps(page, app, { expect, menuCommand }) {
  const read = () => page.evaluate(() => window.app.document());
  const steps = () =>
    page.evaluate(async () => (await window.app.history()).done.length);
  const out = process.env.PROMPTLINE_E2E_STILLS;
  const shoot = async (name) => {
    if (out) {
      mkdirSync(out, { recursive: true });
      await page.screenshot({ path: path.join(out, `lettering-${name}.png`) });
    }
  };
  /** The names within the outlines of the drawing, once they are these. */
  const namesBecome = (names) =>
    page.waitForFunction(
      async (names) =>
        Object.values((await window.app.document()).objects)
          .flatMap((object) => object.lettering?.text ?? [])
          .sort()
          .join() === names,
      [...names].sort().join(),
      { timeout: 30_000 },
    );
  const before = await steps();
  const stoodIn = (file) =>
    app.evaluate((_electron, file) => {
      const was = process.env.PROMPTLINE_PICTURE_STAND_IN;
      if (file === null) {
        delete process.env.PROMPTLINE_PICTURE_STAND_IN;
      } else {
        process.env.PROMPTLINE_PICTURE_STAND_IN = file;
      }
      return was ?? null;
    }, file);
  await page.evaluate(async (d) => {
    const shown = await window.app.document();
    await window.app.edit("A sign alone", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "add-object",
        layer: shown.layers.find((layer) => !layer.locked).id,
        index: 0,
        object: {
          id: "sign",
          kind: "path",
          name: "Schild Muster",
          transform: [1, 0, 0, 1, 20, 30],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d,
        },
      },
    ]);
  }, SIGN);
  const openSheet = async () => {
    await page.evaluate(() => document.activeElement?.blur());
    await menuCommand(app, "select-all");
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.selected === "sign",
    );
    await menuCommand(app, "name-in-design");
    await page.waitForSelector("#lettering-sheet[open] svg");
  };
  const type = (field, value) =>
    page.fill(`#lettering-form input[name="${field}"]`, value);

  // 1. A frame drawn round the strip that stands for the name, what it says, and the
  // design kept as a template.
  await openSheet();
  const at = (x, y) =>
    page.evaluate(
      ([x, y]) => {
        const svg = document.querySelector("#lettering-form svg");
        const point = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM());
        return [point.x, point.y];
      },
      [x, y],
    );
  await page.mouse.move(...(await at(12, 52)));
  await page.mouse.down();
  await page.mouse.move(...(await at(50, 60)), { steps: 3 });
  await page.mouse.move(...(await at(88, 65)), { steps: 3 });
  await page.mouse.up();
  await type("lettering-text", "Muster");
  await type("lettering-template", "Familienschild");
  await shoot("marked");
  await page.press('#lettering-form input[name="lettering-template"]', "Enter");
  await page.waitForSelector("#lettering-sheet", { state: "hidden" });
  const marked = (await read()).objects.sign.lettering;
  const near = (value, expected) => Math.abs(value - expected) < 0.02;
  expect(
    marked?.text === "Muster" &&
      near(marked.area.x, 0.12) &&
      near(marked.area.y, 0.65) &&
      near(marked.area.width, 0.76) &&
      near(marked.area.height, 0.1625),
    `The name isn't marked where the frame was drawn: ${JSON.stringify(marked)}`,
  );
  const [kept] = await page.evaluate(() => window.app.templates());
  expect(
    kept?.name === "Familienschild" && kept.fields.names[0]?.value === "Muster",
    `The template doesn't ask for the name: ${JSON.stringify(kept?.fields)}`,
  );

  // 2. Another name: its picture comes into the chat, and its outline into the design,
  // whose size and place stay.
  const picture = letteringPicture(SIGN, marked);
  const file = path.join(
    mkdtempSync(path.join(tmpdir(), "promptline-e2e-name-")),
    "drawn.png",
  );
  writeFileSync(file, encodePng(drawn(picture, picture.frame, [JOINED])));
  const was = await stoodIn(file);
  try {
    await openSheet();
    await type("lettering-new", "Sommer");
    await shoot("another");
    await page.press('#lettering-form input[name="lettering-new"]', "Enter");
    await namesBecome(["Sommer"]);
    await page.waitForFunction(
      () =>
        document.querySelector("#messages")?.textContent.includes("“Sommer”") ||
        document.querySelector("#messages")?.textContent.includes("„Sommer“"),
      null,
      { timeout: 5_000 },
    );
    await shoot("drawn");
    const { sign } = (await read()).objects;
    expect(
      sign.d !== SIGN && sign.transform.join() === "1,0,0,1,20,30",
      `The sign has moved, or its outline stayed: ${sign.transform.join()}`,
    );

    // 3. The template asks for the name, with the one that it has, and draws a third.
    await page.click('#tools [data-command="add"]');
    await page.click('#add-menu [data-add="template"]');
    await page.click("#template-form .template-tile [data-template]");
    const field = page.locator('#template-form input[name^="field:"]');
    expect(
      (await field.inputValue()) === "Muster",
      "The template doesn't show the name that it has.",
    );
    await field.fill("Winter");
    await shoot("template");
    await field.press("Enter");
    await namesBecome(["Sommer", "Winter"]);
  } finally {
    await stoodIn(was);
  }
  await page.evaluate(
    async ({ id, before }) => {
      await window.app.deleteTemplate(id);
      while ((await window.app.history()).done.length > before) {
        await window.app.undo();
      }
    },
    { id: kept.id, before },
  );
  console.log("Another name was drawn into a design, and into its template.");
}

// A cup on the X1's rotary attachment, from the inspector to xTool Studio: test/e2e.mjs
// runs these steps with its own helpers.
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { unzipSync } from "fflate";
import { giveValues } from "./e2e-values.mjs";
import { removeFolder } from "./remove-folder.mjs";

/**
 * A tumbler for the X1, as the user goes: the X1 round a cup chosen in the inspector of
 * the artboard, marked Experimental, with the diameters of the tumbler typed in; a band
 * all round it and a mark drawn upright on it; opened in xTool Studio, whose stand-in
 * (PROMPTLINE_XTOOL_STAND_IN) gets a project in the mode of the RA3's chuck, the design
 * turned as the X1 holds the tumbler; then held by the rollers, which the check warns of,
 * as the tumbler tapers, and opened again in their mode. The sheet of the devices takes
 * no photo of the bed under a cup. No xTool Studio starts and no device is reached.
 */
export async function rotarySteps(page, app, { expect }) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-rotary-"));
  const standIn = path.join(folder, "opened.txt");
  const opened = () =>
    existsSync(standIn)
      ? readFileSync(standIn, "utf8").split("\n").filter(Boolean)
      : [];
  /** What the next project of xTool Studio says of the cup, once the button opened it. */
  const openInStudio = async () => {
    const count = opened().length;
    await page.click('[data-command="open-in-xtool"]');
    const until = Date.now() + 15_000;
    while (opened().length <= count && Date.now() < until) {
      await page.waitForTimeout(50);
    }
    const file = opened()[count];
    expect(file, `xTool Studio got ${JSON.stringify(opened())}.`);
    const files = unzipSync(readFileSync(file));
    const json = (name) => JSON.parse(Buffer.from(files[name]).toString());
    const project = json("project.json");
    const canvas = project.activeCanvasId;
    const device = json(`devices/device-${project.activeDeviceId}.json`);
    const { activeMode, modes } = device.processing[canvas];
    return {
      device: device.extId,
      mode: activeMode,
      data: modes[activeMode].data,
      displays: json(`canvases/${canvas}/displays-0.json`).displays.map(
        ({ name, x, y, width, height }) =>
          [name, x, y, width, height].map((each) =>
            typeof each === "number" ? Math.round(each * 10) / 10 : each,
          ),
      ),
    };
  };
  const detail = (words) =>
    page.waitForFunction(
      (words) =>
        document
          .querySelector("#panel-inspector .inspect-head span")
          ?.textContent.startsWith(words),
      words,
      { timeout: 5_000 },
    );
  const typeInto = async (name, value) => {
    await page.fill(`#panel-inspector input[name="${name}"]`, value);
    await page.press(`#panel-inspector input[name="${name}"]`, "Enter");
  };
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { standIn, project }) => {
      globalThis.rotarySave = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = process.env.PROMPTLINE_XTOOL_STAND_IN ?? null;
      process.env.PROMPTLINE_XTOOL_STAND_IN = standIn;
      return was;
    },
    { standIn, project: path.join(folder, "Tumbler.promptline") },
  );
  try {
    const blank = page.locator(
      '#start-page:not([hidden]) [data-start="blank"]',
    );
    if (await blank.count()) {
      await blank.click();
    }
    await page.click('[data-panel="inspector"]');
    await page.selectOption(
      '#panel-inspector select[name="machine"]',
      "machine:x1-rotary",
    );
    await detail("251.33 × 150 mm · xTool X1 · rotary");
    const tag = await page.textContent("#panel-inspector .experimental");
    expect(tag === "Experimental", `The rotary attachment is marked "${tag}".`);
    await typeInto("cupTop", "86.9");
    await detail("273 × 150 mm · xTool X1 · rotary");
    await typeInto("cupBottom", "67.1");
    await detail(
      "273 × 150 mm · xTool X1 · rotary · 23 % narrower at its narrow end",
    );
    // A band all round the tumbler, and a mark upright on its front.
    const refused = await page.evaluate(async () => {
      const shown = await window.app.document();
      const layer = shown.layers[0].id;
      const rect = (id, x, y, width, height) => ({
        type: "add-object",
        layer,
        index: 0,
        object: {
          id,
          kind: "rect",
          name: id,
          transform: [1, 0, 0, 1, x, y],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          width,
          height,
          cornerRadius: 0,
        },
      });
      return window.app.edit("A band and a mark", [
        {
          type: "update-layer",
          id: layer,
          patch: { process: "engrave-vector" },
        },
        rect("band", 0, 10, 273, 6),
        rect("mark", 126.5, 40, 20, 60),
      ]);
    });
    expect(!refused, `The band and the mark were refused: ${refused}.`);
    await giveValues(page);
    const chuck = await openInStudio();
    // The top of the tumbler lies at the left after the jaws, and the band goes round
    // from the top of the canvas to 273 mm; the mark lies in the middle of the way round.
    expect(
      JSON.stringify(chuck) ===
        JSON.stringify({
          device: "X1",
          mode: "LASER_CYLINDER_CATCH",
          data: {
            rotaryAttachmentModel: "ra3",
            rotaryAttachmentGripMode: "external",
            diameter: 86.9,
            perimeter: 273,
          },
          displays: [
            ["mark", 180.5, 126.5, 60, 20],
            ["band", 150.5, 0, 6, 273],
          ],
        }),
      `xTool Studio got ${JSON.stringify(chuck)} for the chuck.`,
    );
    // On the rollers, which carry no tumbler that tapers, as the check says.
    await page.click('#panel-inspector [data-act="cup-grip:rollers"]');
    await page.waitForSelector(
      '#panel-inspector [data-act="cup-grip:rollers"][aria-pressed="true"]',
    );
    await page.waitForFunction(
      () => document.querySelector("#check")?.textContent.includes("1"),
      null,
      { timeout: 10_000 },
    );
    await page.click("#check");
    const said = await page.textContent("#check-list");
    expect(
      /The cup tapers, and the rollers of the RA3 carry straight ones only/.test(
        said,
      ),
      `The check says "${said}".`,
    );
    await page.click("#check");
    const rollers = await openInStudio();
    expect(
      rollers.mode === "LASER_CYLINDER_ROLLER" &&
        rollers.data.rotaryAttachmentGripMode === undefined &&
        rollers.displays[0][1] === 165.5,
      `xTool Studio got ${JSON.stringify(rollers)} for the rollers.`,
    );
  } finally {
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.rotarySave;
      if (was === null) {
        delete process.env.PROMPTLINE_XTOOL_STAND_IN;
      } else {
        process.env.PROMPTLINE_XTOOL_STAND_IN = was;
      }
    }, before);
    // The tab goes again, its changes since the save with it.
    await page.evaluate((id) => {
      void window.app.closeTab(id);
    }, tab);
    await page.waitForFunction(
      (id) =>
        !document.querySelector(`#doc-tabs [data-tab="${id}"]`) ||
        document.querySelector("#alert")?.open,
      tab,
      { timeout: 15_000 },
    );
    if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
      await page.click('#alert button[data-answer="1"]');
    }
    await page.waitForFunction(
      (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      tab,
      { timeout: 15_000 },
    );
    await removeFolder(folder);
  }
}

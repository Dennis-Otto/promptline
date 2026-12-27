// A picture all the way round a glass, from the sheet of the window and from the tool of
// the agent: test/e2e.mjs runs these steps with its own helpers. With PROMPTLINE_E2E_STILLS
// set to a folder, they leave pictures there.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { removeFolder } from "./remove-folder.mjs";

/** The hills of a panorama whose ends don't meet, as a PNG of the shape that the picture model makes. */
const hills = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 1024;
  const context = canvas.getContext("2d");
  const sky = context.createLinearGradient(0, 0, 1536, 700);
  sky.addColorStop(0, "#f7d9b0");
  sky.addColorStop(1, "#9fc2dd");
  context.fillStyle = sky;
  context.fillRect(0, 0, 1536, 1024);
  for (const [y, height, wave, colour] of [
    [520, 60, 300, "#8fa7a0"],
    [650, 45, 210, "#5f8374"],
    [800, 30, 150, "#33594a"],
  ]) {
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(0, 1024);
    for (let x = 0; x <= 1536; x += 4) {
      context.lineTo(x, y + height * Math.sin((x + y) / wave) - x / 60);
    }
    context.lineTo(1536, 1024);
    context.fill();
  }
  return canvas.toDataURL("image/png");
};

/**
 * A glass of 78 mm and 95 mm of print: the sheet, opened from the menu, takes its sizes
 * and the wish, has the stand-in of the picture model paint a panorama whose ends don't
 * meet, joins them, and shows the picture on the glass, which the arrow keys turn, and
 * twice side by side; laid on the artboard, it is exactly as wide as the way round. Then
 * a picture of the user's round a mug with a handle, chosen as a file, and last the tool
 * of the agent, which joins the ends of the picture that lies there with the picture
 * model. No picture model is asked and no device is reached.
 */
export async function wrapSteps(
  page,
  app,
  { expect, mcpClient, callTool, menuCommand },
) {
  const stills = process.env.PROMPTLINE_E2E_STILLS;
  const still = async (name) => {
    if (stills) {
      await page.screenshot({ path: path.join(stills, `${name}.png`) });
    }
  };
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-wrap-"));
  const file = path.join(folder, "hills.png");
  const url = await page.evaluate(hills);
  writeFileSync(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const { pictureModel } = await page.evaluate(() => window.app.settings());
  const was = await app.evaluate((_electron, file) => {
    const before = process.env.PROMPTLINE_PICTURE_STAND_IN ?? null;
    process.env.PROMPTLINE_PICTURE_STAND_IN = file;
    return before;
  }, file);
  // None where another Promptline open on this computer holds the port.
  const client = await mcpClient(page, "e2e-wrap");
  const type = (name, value) =>
    page.fill(`#wrap-form [name="${name}"]`, String(value));
  const made = () =>
    page.waitForSelector("#wrap-sheet .wrap-place:not([hidden])", {
      timeout: 60_000,
    });
  /** The picture that goes round, and the artboard that it lies on. */
  const round = async () => {
    const shown = await page.evaluate(() => window.app.document());
    const pictures = Object.values(shown.objects).filter(
      ({ kind }) => kind === "image",
    );
    expect(
      pictures.length === 1,
      `${pictures.length} pictures lie on the artboard.`,
    );
    return { picture: pictures[0], artboard: shown.artboard };
  };
  const place = async () => {
    await page.click('#wrap-sheet [data-wrap="place"]');
    await page.waitForFunction(
      () => !document.querySelector("#wrap-sheet").open,
    );
  };
  try {
    const blank = page.locator(
      '#start-page:not([hidden]) [data-start="blank"]',
    );
    if (await blank.count()) {
      await blank.click();
    }
    await page.evaluate(() =>
      window.app.setSettings({ pictureModel: "chatgpt" }),
    );
    await menuCommand(app, "wrap-picture");
    await page.waitForSelector("#wrap-sheet[open] #wrap-form textarea");
    // Without a wish, the sheet says what is missing.
    await page.click('#wrap-form [type="submit"]');
    await page.waitForSelector("#wrap-form .refusal:not([hidden])");
    await page.selectOption('#wrap-form [name="machine"]', "o1-rotary");
    await type("top", 78);
    await type("length", 95);
    await type("prompt", "Hills in the morning mist, one after the other");
    await still("wrap-form");
    await page.click('#wrap-form [type="submit"]');
    await made();
    const said = await page.textContent("#wrap-sheet .wrap-said");
    expect(
      /nobody sees where it begins/.test(said),
      `The sheet says of the join: ${said}`,
    );
    const flat = await page.evaluate(() => {
      const canvas = document.querySelector("#wrap-flat");
      const box = canvas.parentElement;
      return {
        shown: !box.hidden,
        twice: canvas.width / 2 / canvas.height,
        middle: box.scrollLeft + box.clientWidth / 2,
        half: canvas.clientWidth / 2,
      };
    });
    expect(
      flat.shown &&
        Math.abs(flat.twice - (Math.PI * 78) / 95) < 0.02 &&
        Math.abs(flat.middle - flat.half) < 2,
      `The picture twice side by side is ${JSON.stringify(flat)}.`,
    );
    // The join in front, until the keys turn the glass.
    const turned = () => page.getAttribute("#wrap-cup", "aria-valuenow");
    expect((await turned()) === "0", `The glass shows ${await turned()}°.`);
    await still("wrap-join");
    await page.focus("#wrap-cup");
    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(
      () =>
        document.querySelector("#wrap-cup").getAttribute("aria-valuenow") ===
        "5",
    );
    await page.click('#wrap-sheet [data-wrap="motif"]');
    await page.waitForFunction(
      () =>
        document.querySelector("#wrap-cup").getAttribute("aria-valuenow") ===
        "180",
    );
    await still("wrap-motif");
    await place();
    const glass = await round();
    expect(
      glass.artboard.machine === "o1-rotary" &&
        glass.artboard.cup.top === 78 &&
        glass.artboard.height === 95 &&
        glass.picture.wraps === true &&
        glass.picture.width === glass.artboard.width &&
        glass.picture.height === 95,
      `The picture round the glass is ${JSON.stringify({ ...glass, picture: { ...glass.picture, src: "", unscaled: "" } })}.`,
    );
    await still("wrap-artboard");

    // A picture of the user's round a mug whose handle stays free, joined here alone.
    await menuCommand(app, "wrap-picture");
    await page.waitForSelector("#wrap-sheet[open]");
    await page.selectOption('#wrap-form [name="source"]', "own");
    await page.selectOption('#wrap-form [name="join"]', "here");
    await page.click('#wrap-form [name="handle"]');
    await type("gap", 40);
    await page.setInputFiles("#wrap-file", file);
    await page.waitForFunction(
      () =>
        document.querySelector("#wrap-form .papercraft-file").textContent ===
        "hills.png",
    );
    await page.click('#wrap-form [type="submit"]');
    await page.waitForFunction(() =>
      document
        .querySelector("#wrap-sheet .wrap-said")
        .textContent.startsWith("The picture runs from one side of the handle"),
    );
    await page.waitForFunction(
      () => document.querySelector("#wrap-flat").width < 2200,
    );
    await still("wrap-handle");
    await place();
    const mug = await round();
    expect(
      Math.abs(mug.artboard.width - (Math.PI * 78 - 40)) < 0.2 &&
        mug.picture.width === mug.artboard.width &&
        mug.picture.wraps === undefined,
      `The picture of the mug is ${mug.picture.width} mm wide on an artboard of ${mug.artboard.width} mm.`,
    );

    if (!client) {
      return;
    }
    // The agent, for a straight glass on the X1, with the ends joined by the picture model.
    const asked = await callTool(client, "make_wrap_picture", {
      picture: mug.picture.id,
      prompt: "Hills in the morning mist",
      top: 70,
      length: 100,
      machine: "x1-rotary",
      join: "model",
    });
    expect(
      asked.job !== undefined && Math.abs(asked.width - Math.PI * 70) < 0.1,
      `make_wrap_picture answered ${JSON.stringify(asked)}.`,
    );
    const { join } = await callTool(client, "wait_for_pictures", {
      job: asked.job,
    });
    expect(join?.by === "model", `The join is ${JSON.stringify(join)}.`);
    const tumbler = await round();
    expect(
      tumbler.artboard.machine === "x1-rotary" &&
        tumbler.picture.wraps === true &&
        tumbler.picture.width === tumbler.artboard.width,
      "The picture of the agent doesn't go round the glass of the X1.",
    );
    const { findings } = await callTool(client, "check_document", {});
    expect(
      !findings.some(({ kind }) => kind.startsWith("wrap-")),
      `The check finds ${JSON.stringify(findings)}.`,
    );
  } finally {
    await client?.close();
    await app.evaluate((_electron, was) => {
      if (was === null) {
        delete process.env.PROMPTLINE_PICTURE_STAND_IN;
      } else {
        process.env.PROMPTLINE_PICTURE_STAND_IN = was;
      }
    }, was);
    await page.evaluate(
      (pictureModel) => window.app.setSettings({ pictureModel }),
      pictureModel,
    );
    if (await page.evaluate(() => document.querySelector("#wrap-sheet").open)) {
      await page.evaluate(() => document.querySelector("#wrap-sheet").close());
    }
    // The tab goes again, its changes with it.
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

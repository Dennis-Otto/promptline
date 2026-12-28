// What leaves for xTool Studio in the walk: an order, its quote, a design opened
// again, and a project on several devices. test/e2e.mjs walks them.

import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { callTool, expect, mcpClient, menuCommand } from "./e2e-help.mjs";
import { giveValues } from "./e2e-values.mjs";
import { removeFolder } from "./remove-folder.mjs";

/**
 * An order on two plates, saved as a file for each, and its quote.
 */
export async function orderSteps(page, app) {
  // The list on plates: a plate 60 × 40 mm, ordered one more time than a plate takes,
  // goes onto two plates, shown side by side while the sheet is open; the button saves
  // a file of xTool Studio for each in the folder chosen, which the dialog answers here.
  const orderFolder = await app.evaluate(() =>
    process
      .getBuiltinModule("node:fs")
      .mkdtempSync(
        process
          .getBuiltinModule("node:path")
          .join(
            process.getBuiltinModule("node:os").tmpdir(),
            "promptline-e2e-order-",
          ),
      ),
  );
  await app.evaluate(({ dialog, shell }, chosen) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
    shell.showItemInFolder = () => {};
  }, orderFolder);
  const orderedArtboard = await page.evaluate(async () => {
    const shown = await window.app.document();
    const refused = await window.app.edit("Order design", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "order-plate",
          kind: "rect",
          name: "Plate",
          transform: [1, 0, 0, 1, 10, 10],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 60,
          height: 40,
          cornerRadius: 0,
        },
      },
    ]);
    return { refused, artboard: shown.artboard };
  });
  expect(
    !orderedArtboard.refused,
    `The design of the order was refused: ${orderedArtboard.refused}.`,
  );
  await giveValues(page);
  const onePlate =
    Math.floor((orderedArtboard.artboard.width + 2) / 62) *
    Math.floor((orderedArtboard.artboard.height + 2) / 42);
  await menuCommand(app, "prepare-order");
  await page.waitForSelector("#order-sheet[open]");
  await page.fill('#order-form input[name="each"]', String(onePlate + 1));
  await page.waitForFunction(
    () =>
      document.querySelector("#canvas")?.dataset.previewing === "true" &&
      document.querySelectorAll("#order-summary ol.order-plates li").length ===
        2,
    null,
    { timeout: 20_000 },
  );
  const orderSaid = await page.textContent("#order-summary");
  expect(
    orderSaid.includes(String(onePlate + 1)) &&
      orderSaid.includes(
        `${orderedArtboard.artboard.width} × ${orderedArtboard.artboard.height} mm`,
      ),
    `The sheet of the order says "${orderSaid}".`,
  );
  await page.click('#order-form [type="submit"]');
  // The files of the plates take a while on a slow runner of Linux under Xvfb. Where
  // they never come, the question of the app, such as why the kerf couldn't be made
  // up for, says more than the wait.
  await page
    .waitForSelector("#order-form .order-saved:not([hidden])", {
      timeout: 60_000,
    })
    .catch(async (error) => {
      // The sheets open in each window, the button and the note, and the files there.
      const shown = await app.evaluate(({ BrowserWindow }) =>
        Promise.all(
          BrowserWindow.getAllWindows().map((window) =>
            window.webContents.executeJavaScript(`({
              open: [...document.querySelectorAll("dialog[open]")].map(
                (sheet) => sheet.id + ": " + sheet.innerText.slice(0, 400),
              ),
              save: document.querySelector('#order-form [type="submit"]')?.disabled,
              note: document.querySelector("#order-form .order-saved")?.hidden,
              said: document.querySelector("#order-form .order-saved")?.textContent,
            })`),
          ),
        ),
      );
      const saved = await app.evaluate(
        (_electron, folder) =>
          process.getBuiltinModule("node:fs").readdirSync(folder),
        orderFolder,
      );
      throw new Error(
        `${error.message}
The windows show: ${JSON.stringify(shown)}
The folder holds: ${JSON.stringify(saved)}`,
      );
    });
  // The note stays when the preview is drawn anew, as when a field gives its focus
  // away or the document changes: a new entry alone takes it away.
  await page.dispatchEvent("#order-form", "change");
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect(
    await page.isVisible("#order-form .order-saved"),
    "The note of the files saved went away as the preview was drawn anew.",
  );
  const orderFiles = await app.evaluate(
    (_electron, folder) =>
      process.getBuiltinModule("node:fs").readdirSync(folder),
    orderFolder,
  );
  expect(
    orderFiles.length === 2 && orderFiles.every((name) => name.endsWith(".xs")),
    `The order saved ${JSON.stringify(orderFiles)}.`,
  );
  await page.click('#order-form [value="cancel"]');
  await page.waitForSelector("#order-sheet", { state: "hidden" });
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === undefined,
  );
  await quoteSteps(page, app, orderFolder);
}

/**
 * Open in xTool Studio again after a change, as the user and the chat agent go, with a
 * stand-in that notes each file that xTool Studio would get: xTool Studio only brings
 * the tab of a file that it has open to the front, as it was, so the same design opens
 * its file again, and a changed one a new file, which it opens in a new tab; the chat
 * of the window says so once, and the file of the old tab stays as it was. The agent's
 * answer names the new tab with a note for the user, and the window adds no word of
 * its own. No xTool Studio starts.
 */
export async function xtoolAgainSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-xtool-again-"));
  const standIn = path.join(folder, "opened.txt");
  const file = (tab) => path.join(folder, `${tab}.xs`);
  /** The files that xTool Studio got, in order. */
  const opened = () =>
    existsSync(standIn)
      ? readFileSync(standIn, "utf8").split("\n").filter(Boolean)
      : [];
  const got = async (count) => {
    const until = Date.now() + 15_000;
    while (opened().length < count && Date.now() < until) {
      await page.waitForTimeout(50);
    }
    expect(
      opened().length === count,
      `xTool Studio got ${JSON.stringify(opened())}, not ${count} file(s).`,
    );
    return opened().at(-1);
  };
  const notes = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("#messages .message.note")].map(
        (each) => each.textContent,
      ),
    );
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { standIn, project }) => {
      globalThis.xtoolAgainSave = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = process.env.PROMPTLINE_XTOOL_STAND_IN ?? null;
      process.env.PROMPTLINE_XTOOL_STAND_IN = standIn;
      return was;
    },
    { standIn, project: path.join(folder, "Again.promptline") },
  );
  const client = await mcpClient(page, "e2e-xtool-again");
  try {
    const refused = await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit("A part for xTool Studio", [
        {
          type: "add-object",
          layer: shown.layers[0].id,
          index: 0,
          object: {
            id: "again-part",
            kind: "rect",
            name: "Again part",
            transform: [1, 0, 0, 1, 20, 20],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 40,
            height: 20,
            cornerRadius: 0,
          },
        },
      ]);
    });
    expect(!refused, `The part for xTool Studio was refused: ${refused}.`);
    const notesBefore = (await notes()).length;
    // Without a material, no layer says how strong and how fast: the window asks first,
    // naming them, and Cancel opens nothing and saves nothing.
    await page.click('[data-command="open-in-xtool"]');
    await page.waitForSelector("#alert[open]");
    const asked = await page.textContent("#alert");
    await page.click("#alert .alert-buttons button >> text=Cancel");
    await page.waitForSelector("#alert[open]", { state: "detached" });
    expect(
      /no power and no speed/.test(asked) &&
        opened().length === 0 &&
        !existsSync(file("Again")),
      `A part without values asked "${asked}", and xTool Studio got ${JSON.stringify(opened())}.`,
    );
    await giveValues(page);
    // As the user: the button of the title bar saves the project first, then opens its
    // file; the same design again opens the same file, whose tab xTool Studio shows.
    await page.click('[data-command="open-in-xtool"]');
    expect(
      (await got(1)) === file("Again"),
      `The first open gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    await page.click('[data-command="open-in-xtool"]');
    expect(
      (await got(2)) === file("Again"),
      `The same design opened again gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    const first = readFileSync(file("Again"));
    // Changed, the design goes into a new file, which xTool Studio opens in a new tab,
    // and the chat says so once; the file of the old tab stays as it was.
    await page.evaluate(() =>
      window.app.edit("Wider", [
        { type: "update-object", id: "again-part", patch: { width: 60 } },
      ]),
    );
    await page.click('[data-command="open-in-xtool"]');
    expect(
      (await got(3)) === file("Again (2)"),
      `The changed design gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    const said =
      "xTool Studio shows the new state in a new tab, “Again (2)”. You may close the tab “Again” with the state before, if it is still open.";
    await page.waitForFunction(
      (said) =>
        [...document.querySelectorAll("#messages .message.note")].some(
          (each) => each.textContent === said,
        ),
      said,
      { timeout: 15_000 },
    );
    expect(
      (await notes()).length === notesBefore + 1 &&
        Buffer.compare(readFileSync(file("Again")), first) === 0,
      `After the change the chat says ${JSON.stringify(await notes())}, and the old file changed: ${Buffer.compare(readFileSync(file("Again")), first) !== 0}.`,
    );
    // As the chat agent: the same design opens its tab again, a change a new file in a
    // new tab, which the answer names with a note for the user; the window adds none.
    if (client) {
      const call = (name, input) => callTool(client, name, input);
      const again = await call("open_in_xtool");
      expect(
        again.opened && again.tab === "Again (2)" && !again.note,
        `open_in_xtool of the same design answered ${JSON.stringify(again)}.`,
      );
      expect(
        (await got(4)) === file("Again (2)"),
        `The agent's open of the same design gave xTool Studio ${JSON.stringify(opened())}.`,
      );
      await call("update_object", { id: "again-part", height: 30 });
      const changed = await call("open_in_xtool");
      expect(
        changed.opened &&
          changed.tab === "Again (3)" &&
          /new tab, "Again \(3\)"/.test(changed.note ?? "") &&
          /close the tab "Again \(2\)"/.test(changed.note ?? ""),
        `open_in_xtool after a change answered ${JSON.stringify(changed)}.`,
      );
      expect(
        (await got(5)) === file("Again (3)") &&
          existsSync(file("Again (2)")) &&
          (await notes()).length === notesBefore + 1,
        `The agent's open after a change gave xTool Studio ${JSON.stringify(opened())}, and the chat says ${JSON.stringify(await notes())}.`,
      );
    } else {
      console.log(
        "open_in_xtool goes untested here: another Promptline holds the port of MCP.",
      );
    }
  } finally {
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.xtoolAgainSave;
      if (was === null) {
        delete process.env.PROMPTLINE_XTOOL_STAND_IN;
      } else {
        process.env.PROMPTLINE_XTOOL_STAND_IN = was;
      }
    }, before);
    await client?.close();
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

/**
 * A project made on several devices, as the user and the chat agent go: an O1 prints a
 * picture and the X1 cuts round it, on one plate. The bar of the steps names both in
 * their order; the X1's step asks before it opens while the print isn't done, and the
 * check finds it opened too early; each step opens alone in xTool Studio, on its device;
 * the user ticks the print done; the C1 cuts it on its electrostatic mat, which material
 * of 2.5 mm is too thick for; the offset between the O1 and the X1 is measured once, its
 * print and its lines opened in xTool Studio; the price and the order give the time of
 * each device and the ink. The agent lists, sets and opens the steps and reads the
 * groups of the offset, refused where the print isn't done. A stand-in notes each file
 * that xTool Studio would get: no xTool Studio starts, and no device is contacted.
 * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
 */
export async function multiDeviceSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-steps-"));
  const standIn = path.join(folder, "opened.txt");
  /** The files that xTool Studio got, in order. */
  const opened = () =>
    existsSync(standIn)
      ? readFileSync(standIn, "utf8").split("\n").filter(Boolean)
      : [];
  const got = async (count) => {
    const until = Date.now() + 15_000;
    while (opened().length < count && Date.now() < until) {
      await page.waitForTimeout(50);
    }
    expect(
      opened().length === count,
      `xTool Studio got ${JSON.stringify(opened())}, not ${count} file(s).`,
    );
    return path.basename(opened().at(-1) ?? "");
  };
  const waitFor = (test, arg, what) =>
    page.waitForFunction(test, arg, { timeout: 15_000 }).catch(async () => {
      throw new Error(
        `${what}: ${await page.evaluate(() => document.querySelector("#step-bar")?.textContent)}`,
      );
    });
  const bar = () => page.textContent("#step-bar");
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { standIn, project }) => {
      globalThis.stepsSave = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = process.env.PROMPTLINE_XTOOL_STAND_IN ?? null;
      process.env.PROMPTLINE_XTOOL_STAND_IN = standIn;
      return was;
    },
    { standIn, project: path.join(folder, "Steps.promptline") },
  );
  const client = await mcpClient(page, "e2e-steps");
  try {
    const refused = await page.evaluate(async () => {
      const shown = await window.app.document();
      const [cut, print] = shown.layers;
      const rect = (id, x, y, width, height, fill) => ({
        id,
        kind: "rect",
        name: id,
        transform: [1, 0, 0, 1, x, y],
        style: fill
          ? { fill, stroke: null, strokeWidth: 0 }
          : { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width,
        height,
        cornerRadius: 0,
      });
      return window.app.edit("A print and its cut", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        {
          type: "set-artboard",
          artboard: { width: 330, height: 420, machine: "o1" },
        },
        { type: "update-layer", id: cut.id, patch: { process: "cut" } },
        {
          type: "update-layer",
          id: print.id,
          patch: { process: "print-and-cut", visible: true },
        },
        {
          type: "add-object",
          layer: print.id,
          index: 0,
          object: rect("steps-art", 40, 40, 100, 80, "#d03030"),
        },
        {
          type: "add-object",
          layer: cut.id,
          index: 0,
          object: rect("steps-outline", 35, 35, 110, 90),
        },
      ]);
    });
    expect(!refused, `The print and its cut were refused: ${refused}.`);
    await giveValues(page);
    // As the user: the bar names both steps in their order, and the O1 next.
    await waitFor(
      () =>
        !document.querySelector("#step-bar").hidden &&
        document.querySelectorAll("#step-bar .device-step-chip").length === 2,
      null,
      "The bar of the steps didn't show two steps",
    );
    const shownBar = await bar();
    expect(
      /1 · O1 prints/.test(shownBar) &&
        /2 · X1 cuts/.test(shownBar) &&
        /Next: O1/.test(shownBar) &&
        /Measure the offset O1 → X1/.test(shownBar),
      `The bar of the steps says "${shownBar}".`,
    );
    // The X1's step before the print asks first: cancelled, nothing opens.
    await page.click('#step-bar [data-step-open="0:x1"]');
    await page.waitForSelector("#alert[open]");
    const asked = await page.textContent("#alert");
    expect(
      /Step 1 isn't done yet: its material goes through the O1 first\. Open step 2 anyway\?/.test(
        asked,
      ),
      `Opening the cut first asked "${asked}".`,
    );
    await page.click('#alert button[data-answer="1"]');
    await page.waitForSelector("#alert", { state: "hidden" });
    await page.waitForTimeout(300);
    expect(opened().length === 0, `It opened ${JSON.stringify(opened())}.`);
    // Anyway: it opens alone on the X1, and the check finds it opened too early.
    await page.click('#step-bar [data-step-open="0:x1"]');
    await page.waitForSelector("#alert[open]");
    await page.click('#alert button[data-answer="0"]');
    expect(
      (await got(1)) === "Steps – 2 · X1 cuts.xs",
      `The cut gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    await waitFor(
      () =>
        document
          .querySelector('#step-bar [data-step="0:x1"]')
          ?.classList.contains("state-opened") &&
        document.querySelector("#check")?.className === "warning",
      null,
      "The cut wasn't marked opened, or the check found nothing",
    );
    await page.click("#check");
    await page.waitForSelector("#check-list:not([hidden]) .finding.warning");
    const early = await page.textContent("#check-list .finding");
    expect(
      /1 step was opened or done before the step that its material goes through first/.test(
        early,
      ),
      `The check lists "${early}".`,
    );
    await page.keyboard.press("Escape");
    await page.waitForSelector("#check-list", { state: "hidden" });
    // The print opens alone on the O1 without a question; the user ticks it done.
    await page.click('#step-bar [data-step-open="0:o1"]');
    expect(
      (await got(2)) === "Steps – 1 · O1 prints.xs",
      `The print gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    await page.check('#step-bar [data-step-done="0:o1"]');
    await waitFor(
      () =>
        document
          .querySelector('#step-bar [data-step="0:o1"]')
          ?.classList.contains("state-done") &&
        /Next: X1/.test(document.querySelector("#step-bar").textContent) &&
        document.querySelector("#check")?.className === "ok",
      null,
      "The print wasn't done, or the check still finds the order",
    );
    // The C1 cuts it on its electrostatic mat, which card of 2.5 mm is too thick for.
    await page.selectOption('#step-bar [data-step-cutter="0"]', "c1");
    await page.waitForSelector("#step-bar [data-step-mat]");
    await page.selectOption("#step-bar [data-step-mat]", "electrostatic");
    await page.evaluate(() =>
      window.app.edit("Card", [
        {
          type: "set-material",
          material: { id: "steps-card", name: "Card 2.5 mm" },
        },
      ]),
    );
    await waitFor(
      () => document.querySelector("#check")?.className === "error",
      null,
      "The card wasn't too thick for the electrostatic mat",
    );
    await page.click("#check");
    await page.waitForSelector("#check-list:not([hidden]) .finding.error");
    const thick = await page.textContent("#check-list .finding.error");
    expect(
      /1 step of the C1 takes material thicker than the 2 mm it takes/.test(
        thick,
      ),
      `The check lists "${thick}".`,
    );
    await page.keyboard.press("Escape");
    for (let undo = 0; undo < 3; undo += 1) {
      await page.evaluate(() => window.app.undo());
    }
    await waitFor(
      async () => {
        const shown = await window.app.document();
        return (
          shown.workflow?.cutters === undefined &&
          shown.material === undefined &&
          document.querySelector("#check")?.className === "ok"
        );
      },
      null,
      "Undo didn't bring the X1 back",
    );
    // The offset between the O1 and the X1, measured once: its print and its lines
    // open in xTool Studio, and the groups that the user read make the offset.
    await page.click('#step-bar [data-step-offset="o1>x1"]');
    await page.waitForSelector("#offset-sheet[open]");
    await page.click('#offset-form [data-offset-open="print"]');
    expect(
      (await got(3)) === "Offset test O1-X1 – print.xs",
      `The print of the test gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    await page.click('#offset-form [data-offset-open="cut"]');
    expect(
      (await got(4)) === "Offset test O1-X1 – lines.xs",
      `The lines of the test gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    await page.waitForSelector("#offset-form .offset-message");
    await page.fill('#offset-form input[name="x"]', "40");
    await page.fill('#offset-form input[name="y"]', "12");
    await page.click("#offset-form [data-offset-keep]");
    await page.waitForSelector("#offset-form .offset-message.failed");
    const wrong = await page.textContent("#offset-form .offset-message");
    expect(
      wrong === "Enter an integer between 1 and 29.",
      `A group of 40 said "${wrong}".`,
    );
    await page.fill('#offset-form input[name="x"]', "17");
    await page.press('#offset-form input[name="x"]', "Enter");
    await waitFor(
      () =>
        /Offset O1 → X1: X 0\.2, Y -0\.3 mm/.test(
          document.querySelector("#step-bar").textContent,
        ) &&
        /Kept: X 0\.2 mm, Y -0\.3 mm\./.test(
          document.querySelector("#offset-form .offset-message")?.textContent ??
            "",
        ),
      null,
      "The offset read wasn't kept",
    );
    await page.click("#offset-form [data-offset-close]");
    await page.waitForSelector("#offset-sheet", { state: "hidden" });
    // While the chat hides the inspector, the price of the job waits for it: a step
    // made then leaves it out, and it comes as the inspector shows.
    await page.click('[data-panel="chat"]');
    const outline = async () => {
      const shown = await window.app.document();
      return JSON.stringify([shown.layers, Object.keys(shown.objects)]);
    };
    const unpriced = await page.evaluate(outline);
    await page.evaluate(() => window.app.undo());
    await waitFor(
      () => document.querySelector("#panel-inspector .price") === null,
      null,
      "The hidden inspector reckoned the price",
    );
    await page.evaluate(() => window.app.redo());
    await waitFor(
      async (was) => {
        const shown = await window.app.document();
        return (
          JSON.stringify([shown.layers, Object.keys(shown.objects)]) === was
        );
      },
      unpriced,
      "Undo and redo didn't bring the design back",
    );
    // The price of a piece: the time of each device and the ink of the O1; and the time
    // of the job, which waited for the inspector too.
    await page.click('[data-panel="inspector"]');
    await waitFor(
      () => {
        const price =
          document.querySelector("#panel-inspector .price")?.textContent ?? "";
        return (
          /O1 time \(/.test(price) &&
          /X1 time \(/.test(price) &&
          /Ink of the O1/.test(price) &&
          /Time of the job/.test(
            document.querySelector("#panel-inspector")?.textContent ?? "",
          )
        );
      },
      null,
      "The price didn't give the time of each device and the ink, or the inspector the time of the job",
    );
    // The order: the time of each device.
    await menuCommand(app, "prepare-order");
    await page.waitForSelector("#order-sheet[open]");
    // One piece: the sheet keeps the count of the order before.
    await page.fill('#order-form textarea[name="rows"]', "");
    await page.fill('#order-form input[name="each"]', "1");
    await page
      .waitForFunction(
        () =>
          /TimeO1 \d+ (h|min|s).* · X1 \d+ (h|min|s)/.test(
            document.querySelector("#order-summary")?.textContent ?? "",
          ),
        null,
        { timeout: 15_000 },
      )
      .catch(async () => {
        throw new Error(
          `The order didn't give the time of each device: ${await page.textContent("#order-summary")}`,
        );
      });
    await page.click('#order-form [value="cancel"]');
    await page.waitForSelector("#order-sheet", { state: "hidden" });
    // As the chat agent: the steps, opened and set, refused where the print isn't done.
    if (client) {
      const call = (name, input) => callTool(client, name, input);
      const listed = await call("list_steps");
      expect(
        listed.severalDevices &&
          listed.next === 2 &&
          listed.steps[0].state === "done" &&
          listed.steps[1].state === "opened" &&
          listed.offsets[0].offset?.x === 0.2,
        `list_steps answered ${JSON.stringify(listed)}.`,
      );
      await call("set_step", { step: 1, state: "open" });
      const early = await client.callTool({
        name: "open_step_in_xtool",
        arguments: { step: 2 },
      });
      const earlyText = early.content.find(
        (each) => each.type === "text",
      )?.text;
      expect(
        early.isError && /isn't done yet/.test(earlyText ?? ""),
        `open_step_in_xtool before the print answered ${earlyText}.`,
      );
      // The offset kept since moves the cut: it goes into a new file of its own.
      await call("set_step", { step: 1, state: "done" });
      const went = await call("open_step_in_xtool", { step: 2 });
      expect(
        went.opened &&
          went.device === "X1" &&
          (await got(5)) === "Steps – 2 · X1 cuts (2).xs",
        `open_step_in_xtool answered ${JSON.stringify(went)}, and xTool Studio got ${JSON.stringify(opened())}.`,
      );
      const finer = await call("measure_device_offset", {
        pair: "o1>x1",
        groupX: 16,
        groupY: 15,
      });
      expect(
        finer.offset.x === 0.3 && finer.offset.y === -0.3,
        `measure_device_offset answered ${JSON.stringify(finer)}.`,
      );
      await waitFor(
        () =>
          /Offset O1 → X1: X 0\.3, Y -0\.3 mm/.test(
            document.querySelector("#step-bar").textContent,
          ),
        null,
        "The bar didn't show the agent's offset",
      );
      const price = await call("estimate_price");
      expect(
        price.devices?.map((each) => each.device).join() === "O1,X1" &&
          price.inkEach >= 0,
        `estimate_price answered ${JSON.stringify(price)}.`,
      );
      const whole = await client.callTool({
        name: "open_in_xtool",
        arguments: {},
      });
      expect(
        whole.isError &&
          /made on several devices/.test(
            whole.content.find((each) => each.type === "text")?.text ?? "",
          ),
        `open_in_xtool of the plate of two devices answered ${JSON.stringify(whole.content)}.`,
      );
    } else {
      console.log(
        "The steps of the chat go untested here: another Promptline holds the port of MCP.",
      );
    }
  } finally {
    await page.evaluate(() => window.app.setSettings({ deviceOffsets: {} }));
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.stepsSave;
      if (was === null) {
        delete process.env.PROMPTLINE_XTOOL_STAND_IN;
      } else {
        process.env.PROMPTLINE_XTOOL_STAND_IN = was;
      }
    }, before);
    await client?.close();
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

/**
 * The quote of the design: without the figures of the settings it says what it needs;
 * with them, it reckons the order of the count typed, with the minutes of assembly
 * typed, and saves a PDF where the user chooses, which the dialog answers here.
 */
async function quoteSteps(page, app, folder) {
  const before = await page.evaluate(() => window.app.settings());
  await menuCommand(app, "quote");
  await page.waitForSelector("#quote-sheet[open]");
  await page.waitForSelector("#quote-body .quote-needs li");
  const needs = await page.textContent("#quote-body .quote-needs");
  expect(
    needs.includes("the machine rate in the settings, under Quote"),
    `The quote without its figures says "${needs}".`,
  );
  await page.evaluate(() =>
    window.app.setSettings({
      machineRate: 30,
      labourRate: 20,
      jobMinutes: 10,
      quoteMargin: 25,
      vatRate: 19,
    }),
  );
  await page.fill('#quote-form input[name="count"]', "3");
  await page.fill('#quote-form input[name="assembly"]', "12");
  // The material and its price are all that it may still need then.
  await page
    .waitForFunction(
      () => {
        const body = document.querySelector("#quote-body");
        return (
          body?.querySelector("thead")?.textContent?.includes("3 pieces") &&
          body.textContent?.includes("12 min") &&
          ![...body.querySelectorAll(".quote-needs li")].some((need) =>
            need.textContent?.includes("in the settings"),
          )
        );
      },
      null,
      { timeout: 20_000 },
    )
    .catch(async (error) => {
      throw new Error(
        `${error.message}
The quote shows: ${await page.textContent("#quote-body")}`,
      );
    });
  const target = await app.evaluate(({ dialog }, chosen) => {
    const file = process
      .getBuiltinModule("node:path")
      .join(chosen, "Quote.pdf");
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    return file;
  }, folder);
  await page.click('#quote-form [type="submit"]');
  await page.waitForSelector("#quote-form .quote-saved:not([hidden])", {
    timeout: 60_000,
  });
  const head = await app.evaluate(
    (_electron, file) =>
      process
        .getBuiltinModule("node:fs")
        .readFileSync(file)
        .subarray(0, 5)
        .toString(),
    target,
  );
  expect(head === "%PDF-", `The quote saved a file that starts "${head}".`);
  expect(
    (await page.textContent("#quote-form .quote-saved")) ===
      "Saved as Quote.pdf.",
    "The sheet of the quote doesn't say where the PDF went.",
  );
  await page.click('#quote-form [value="cancel"]');
  await page.waitForSelector("#quote-sheet", { state: "hidden" });
  await page.evaluate(
    (settings) =>
      window.app.setSettings({
        machineRate: settings.machineRate,
        labourRate: settings.labourRate,
        jobMinutes: settings.jobMinutes,
        quoteMargin: settings.quoteMargin,
        vatRate: settings.vatRate,
      }),
    before,
  );
}

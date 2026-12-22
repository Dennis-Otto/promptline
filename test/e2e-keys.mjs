// Whose a key, a click and a paste are, walked in two tabs whose drawings have objects of
// the same ids, as each drawing counts from 1: test/e2e.mjs runs these steps with its own
// helpers.

import { encodePng } from "../src/shared/png.ts";

/** A small picture as base64, of one colour. */
function greenPng() {
  const [width, height] = [40, 20];
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < rgba.length; at += 4) {
    rgba.set([40, 160, 80, 255], at);
  }
  return Buffer.from(encodePng({ width, height, rgba })).toString("base64");
}

/**
 * An arrow key on the tab of a drawing switches the tab and moves nothing, here or
 * there; Enter answers the question of an unsaved drawing while its rectangle is
 * selected; a sheet and the + menu keep their keys; ten nudges at once move ten steps;
 * Escape in a drag leaves no lengths behind; another tool hides the measure; a picture
 * pastes after a copy of Promptline's own; cropping ends with its tab; and the search
 * closes the tab that shows, not the one whose menu was open.
 */
export async function keysSteps(page, app, { expect, recordMenus }) {
  const started = Date.now();
  const mod = await page.evaluate(() =>
    document.body.dataset.platform === "darwin" ? "Meta" : "Control",
  );
  const png = greenPng();
  const read = () => page.evaluate(() => window.app.document());
  const active = () =>
    page.evaluate(async () => (await window.app.tabs()).active);
  const menuCommand = (command) =>
    app.evaluate(
      ({ BrowserWindow }, command) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send(
          "menu-command",
          command,
        ),
      command,
    );
  /** Waits until a check of the drawing passes, and gives the drawing. */
  const until = async (check, what) => {
    const end = Date.now() + 10_000;
    for (;;) {
      const shown = await read();
      if (check(shown)) {
        return shown;
      }
      if (Date.now() > end) {
        throw new Error(`Timed out: ${what}`);
      }
      await page.waitForTimeout(50);
    }
  };
  /** Waits until the window shows a tab with its drawing of so many objects. */
  const shows = (tab, objects) =>
    page.waitForFunction(
      ([tab, objects]) =>
        document
          .querySelector(`#doc-tabs [data-tab="${tab}"]`)
          ?.getAttribute("aria-selected") === "true" &&
        document.querySelector("#canvas").dataset.objects === String(objects),
      [tab, objects],
      { timeout: 10_000 },
    );
  /** Where the rectangle of the drawing lies, its left and top edge in mm. */
  const placeOf = (shown) =>
    shown.objects["rect-1"]?.transform.slice(4).join(",");
  /** A new tab with one filled rectangle, which every drawing calls rect-1. */
  const newTab = async (x, y, width, height) => {
    const before = await active();
    await page.click("#doc-tabs [data-new-tab]");
    await page.waitForFunction(
      async (before) => (await window.app.tabs()).active !== before,
      before,
      { timeout: 10_000 },
    );
    const tab = await active();
    await shows(tab, 0);
    const refused = await page.evaluate(
      async ({ x, y, width, height }) => {
        const layer = (await window.app.document()).layers.at(-1).id;
        return window.app.edit("Rectangle", [
          {
            type: "add-object",
            layer,
            index: 0,
            object: {
              id: "rect-1",
              kind: "rect",
              name: "Rectangle 1",
              transform: [1, 0, 0, 1, x, y],
              style: { fill: "#cccccc", stroke: "#000000", strokeWidth: 0.1 },
              process: null,
              width,
              height,
              cornerRadius: 0,
            },
          },
        ]);
      },
      { x, y, width, height },
    );
    expect(refused === null, `The rectangle was refused: ${refused}.`);
    await shows(tab, 1);
    return tab;
  };
  const chooseTab = async (tab, objects) => {
    await page.click(`#doc-tabs [data-tab="${tab}"] .doc-name`);
    // Its tab shows as chosen at once, its drawing once the main process has it.
    await page.waitForFunction(
      async (tab) => (await window.app.tabs()).active === tab,
      tab,
      { timeout: 10_000 },
    );
    await shows(tab, objects);
  };
  const select = async (id) => {
    await page.click('[data-panel="layers"]');
    await page.click(`#layers .node[data-object="${id}"] .name`);
    await page.waitForFunction(
      (id) => document.querySelector("#canvas").dataset.selected === id,
      id,
      { timeout: 5_000 },
    );
    await page.evaluate(() => document.activeElement?.blur());
  };
  const selected = () =>
    page.evaluate(() => document.querySelector("#canvas").dataset.selected);
  const tabs = [];
  const clipboardBefore = await app.evaluate(({ clipboard }) =>
    clipboard.readText(),
  );
  const panel = await page.$eval(
    '.segmented [aria-selected="true"]',
    (tab) => tab.dataset.panel,
  );
  await app.evaluate(({ dialog }) => {
    globalThis.keysSave = dialog.showSaveDialog;
    dialog.showSaveDialog = async () => ({ canceled: true, filePath: "" });
  });
  try {
    const first = await newTab(10, 10, 40, 40);
    tabs.push(first);
    const second = await newTab(200, 150, 60, 40);
    tabs.push(second);

    // The arrow on the tab goes to the next one, and moves no rectangle, here or there.
    await chooseTab(first, 1);
    await select("rect-1");
    await page.focus(`#doc-tabs [data-tab="${first}"]`);
    await page.keyboard.press("ArrowRight");
    await shows(second, 1);
    await page.waitForTimeout(300);
    expect(
      placeOf(await read()) === "200,150",
      `The arrow on the tab moved the other rectangle to ${placeOf(await read())}.`,
    );
    expect(
      await page.evaluate(
        (tab) =>
          document.activeElement?.closest?.("[data-tab]")?.dataset.tab ===
          String(tab),
        second,
      ),
      "The focus didn't stay in the tab bar for the next arrow key.",
    );
    await page.keyboard.press("ArrowLeft");
    await shows(first, 1);
    expect(
      placeOf(await read()) === "10,10",
      `The arrows on the tabs moved the rectangle to ${placeOf(await read())}.`,
    );
    // A step made from the drawing of a tab that no longer shows is refused.
    const stale = await page.evaluate(
      (tab) =>
        window.app.edit(
          "Late",
          [{ type: "remove-object", id: "rect-1" }],
          undefined,
          tab,
        ),
      second,
    );
    expect(
      typeof stale === "string" && (await read()).objects["rect-1"],
      `A step of another tab was answered with ${JSON.stringify(stale)}.`,
    );

    // Enter answers the question about the changes with its default button, Save, while
    // the rectangle is selected, which stays a rectangle.
    await select("rect-1");
    await page.evaluate((tab) => void window.app.closeTab(tab), first);
    await page.waitForSelector("#alert[open]", { timeout: 10_000 });
    await page.keyboard.press("Enter");
    await page.waitForSelector("#alert[open]", {
      state: "detached",
      timeout: 5_000,
    });
    const answered = await read();
    expect(
      answered.objects["rect-1"]?.kind === "rect" &&
        (await page.evaluate(
          () => document.querySelector("#canvas").dataset.points,
        )) === undefined,
      `Enter on the question left ${JSON.stringify(answered.objects["rect-1"])}.`,
    );

    // Escape closes a sheet and leaves the selection; Delete and an arrow key on its
    // button do nothing to the drawing behind it.
    await select("rect-1");
    for (const keys of [[], ["Delete", "ArrowDown", "Backspace"]]) {
      await menuCommand("finger-box");
      await page.waitForSelector("#box-sheet[open]");
      if (keys.length > 0) {
        await page.focus('#box-form [data-box="cancel"]');
      }
      for (const key of keys) {
        await page.keyboard.press(key);
      }
      await page.keyboard.press("Escape");
      await page.waitForSelector("#box-sheet", { state: "hidden" });
      await page.waitForTimeout(200);
      expect(
        (await selected()) === "rect-1" && placeOf(await read()) === "10,10",
        `After ${[...keys, "Escape"].join(", ")} in the sheet, "${await selected()}" is selected at ${placeOf(await read())}.`,
      );
    }
    // The arrows of the + menu go through its tiles alone.
    await page.click('#tools [data-command="add"]');
    await page.waitForSelector("#add-menu:not([hidden])");
    for (let press = 0; press < 3; press += 1) {
      await page.keyboard.press("ArrowDown");
    }
    await page.keyboard.press("Escape");
    await page.waitForSelector("#add-menu", { state: "hidden" });
    await page.waitForTimeout(200);
    expect(
      placeOf(await read()) === "10,10",
      `The arrows of the + menu moved the rectangle to ${placeOf(await read())}.`,
    );

    // Ten presses before the first answer move ten steps, back with one undo.
    const { nudge } = await page.evaluate(() => window.app.settings());
    await page.evaluate(() => {
      document.activeElement?.blur();
      for (let press = 0; press < 10; press += 1) {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "ArrowRight",
            bubbles: true,
            cancelable: true,
          }),
        );
      }
    });
    await until(
      (shown) =>
        Math.abs(shown.objects["rect-1"].transform[4] - 10 - 10 * nudge) < 0.05,
      "ten nudges at once didn't move the rectangle ten steps",
    );
    await page.waitForTimeout(300);
    await page.evaluate(() => window.app.undo());
    await until((shown) => placeOf(shown) === "10,10", "undo of the nudges");

    // Escape in a drag takes its lengths off the canvas, and the move with them.
    const snapOn =
      (await page.getAttribute("#toggle-snap", "aria-pressed")) === "true";
    if (!snapOn) {
      await page.click("#toggle-snap");
    }
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("v");
    await menuCommand("zoom-fit");
    await page.waitForTimeout(400);
    const box = await page.locator("#canvas").boundingBox();
    const [scale, left, top] = (
      await page.evaluate(() => document.querySelector("#canvas").dataset.view)
    )
      .split(",")
      .map(Number);
    const [x, y] = [box.x + left + 25 * scale, box.y + top + 35 * scale];
    const lengths = () =>
      page.evaluate(
        () => document.querySelector("#distance-tags").childElementCount,
      );
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 40, y + 30, { steps: 5 });
    const dragged = await lengths();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await page.waitForTimeout(200);
    expect(
      dragged > 0 &&
        (await lengths()) === 0 &&
        (await page.$eval("#size-tag", (tag) => tag.hidden)) &&
        placeOf(await read()) === "10,10",
      `A drag with ${dragged} lengths given up left ${await lengths()} and the rectangle at ${placeOf(await read())}.`,
    );
    if (!snapOn) {
      await page.click("#toggle-snap");
    }

    // The length measured goes from the status bar with the tool.
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("m");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 3 });
    await page.mouse.up();
    const measuring = await page.$eval("#measured", (each) => each.hidden);
    await page.keyboard.press("v");
    expect(
      !measuring && (await page.$eval("#measured", (each) => each.hidden)),
      "The length measured stayed in the status bar after another tool.",
    );

    // A picture of another program pastes, though the rectangle was copied before it.
    await select("rect-1");
    await menuCommand("copy");
    for (let tries = 0; ; tries += 1) {
      const held = await app.evaluate(({ clipboard }) => clipboard.readText());
      if (/<svg/.test(held)) {
        break;
      }
      expect(tries < 50, "The copy didn't reach the clipboard as SVG.");
      await page.waitForTimeout(100);
    }
    await app.evaluate(
      ({ clipboard, ClipboardItem }, png) =>
        clipboard.write([
          new ClipboardItem({
            "image/png": new Blob([Buffer.from(png, "base64")], {
              type: "image/png",
            }),
          }),
        ]),
      png,
    );
    await menuCommand("paste");
    const pasted = await until(
      (shown) => Object.keys(shown.objects).length === 2,
      "nothing was pasted",
    );
    const picture = Object.values(pasted.objects).find(
      (object) => object.kind === "image",
    );
    expect(
      picture?.id === "image-1",
      `Pasted ${Object.values(pasted.objects)
        .map((object) => `${object.kind} ${object.id}`)
        .join(", ")}, not the picture.`,
    );

    // Cropping it ends with its tab: a drag in the other one crops no picture there.
    await chooseTab(second, 1);
    await page.evaluate(async (object) => {
      const layer = (await window.app.document()).layers.at(-1).id;
      await window.app.edit("The same picture", [
        { type: "add-object", layer, index: 0, object },
      ]);
    }, picture);
    await shows(second, 2);
    await chooseTab(first, 2);
    await select("image-1");
    await page.click('[data-panel="inspector"]');
    if (
      (await page.$('#panel-inspector [data-more][aria-expanded="false"]')) !==
      null
    ) {
      await page.click("#panel-inspector [data-more]");
    }
    await page.click('#panel-inspector [data-act="crop"]');
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.cropping === "image-1",
      null,
      { timeout: 5_000 },
    );
    await chooseTab(second, 2);
    await page
      .waitForFunction(
        () => document.querySelector("#canvas").dataset.cropping === undefined,
        null,
        { timeout: 5_000 },
      )
      .catch(() => expect(false, "Cropping went on in the other tab."));

    // The search closes the tab that shows, though the menu of the first was open last.
    await recordMenus(app);
    await page.click(`#doc-tabs [data-tab="${first}"]`, { button: "right" });
    await page.waitForTimeout(300);
    await page.keyboard.press(`${mod}+k`);
    await page.waitForSelector("#palette[open]");
    await page.keyboard.type("Close Tab");
    const found = await page.textContent(
      '#palette-list [aria-selected="true"] .label',
    );
    expect(found === "Close Tab", `The search offered ${found} first.`);
    await page.keyboard.press("Enter");
    await page.waitForSelector("#alert[open]", { timeout: 10_000 });
    await page.click('#alert button[data-answer="1"]');
    await page.waitForFunction(
      (tab) => !document.querySelector(`#doc-tabs [data-tab="${tab}"]`),
      second,
      { timeout: 10_000 },
    );
    expect(
      (await page.$(`#doc-tabs [data-tab="${first}"]`)) !== null,
      "Close Tab of the search closed the tab whose menu was open before.",
    );
  } finally {
    await app.evaluate(({ dialog }) => {
      dialog.showSaveDialog = globalThis.keysSave;
    });
    await app.evaluate(
      ({ clipboard }, text) => clipboard.writeText(text),
      clipboardBefore,
    );
    for (const tab of tabs) {
      if ((await page.$(`#doc-tabs [data-tab="${tab}"]`)) === null) {
        continue;
      }
      await page.evaluate((tab) => void window.app.closeTab(tab), tab);
      await page.waitForFunction(
        (tab) =>
          !document.querySelector(`#doc-tabs [data-tab="${tab}"]`) ||
          document.querySelector("#alert")?.open,
        tab,
        { timeout: 15_000 },
      );
      if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
        await page.click('#alert button[data-answer="1"]');
      }
      await page.waitForFunction(
        (tab) => !document.querySelector(`#doc-tabs [data-tab="${tab}"]`),
        tab,
        { timeout: 15_000 },
      );
    }
    await page.click(`[data-panel="${panel}"]`);
  }
  console.log(`The walk of the keys took ${Date.now() - started} ms.`);
}

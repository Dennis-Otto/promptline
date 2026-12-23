// Letters in the walk: texts, fonts, names on pieces, and the numbers of the
// artboard. test/e2e.mjs walks them.

import { readFileSync } from "node:fs";
import path from "node:path";
import { callTool, expect, mcpClient } from "./e2e-help.mjs";
import { combineProgressSteps } from "./e2e-shapes.mjs";

/**
 * Letters fitted, bridged and welded, a cake topper, a series on found pieces, and shapes that the chat combines.
 */
export async function lettersSteps(page, app) {
  // A name and a plate: Fit text makes the name as large as its letters fit into the
  // plate, broken into lines with Wrap, as one step that undo takes back.
  await page.evaluate(() =>
    window.app.edit("Add a name and a plate", [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "fit-plate",
          kind: "ellipse",
          name: "Fit plate",
          transform: [1, 0, 0, 1, 150, 100],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          radiusX: 40,
          radiusY: 40,
        },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "fit-name",
          kind: "text",
          name: "Fit name",
          transform: [1, 0, 0, 1, 10, 10],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          text: "Anna Maria Muster",
          fontFamily: "Inter",
          fontSize: 5,
          d: "M 0 0 L 40 0 L 40 5 L 0 5 Z",
        },
      },
    ]),
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="fit-name"]');
  await page.click('#layers .node[data-object="fit-plate"]', {
    modifiers: ["Shift"],
  });
  await page.click('[data-panel="inspector"]');
  await page.check('#panel-inspector input[data-act="fit-text:lines"]');
  await page.click('#panel-inspector button[data-act="fit-text"]');
  // The name as the document has it, once it is as large as asked or the time is up.
  const nameWhen = async (done) => {
    const until = Date.now() + 10_000;
    for (;;) {
      const name = (await page.evaluate(() => window.app.document())).objects[
        "fit-name"
      ];
      if (done(name) || Date.now() > until) {
        return name;
      }
      await page.waitForTimeout(100);
    }
  };
  const fittedName = await nameWhen((name) => name.fontSize > 10);
  expect(
    fittedName.text === "Anna\nMaria\nMuster" &&
      fittedName.align === "center" &&
      fittedName.transform[4] > 110 &&
      fittedName.transform[4] < 150,
    `Fit text made ${JSON.stringify({ ...fittedName, d: undefined })}.`,
  );
  await page.evaluate(() => window.app.undo());
  const unfitted = await nameWhen((name) => name.fontSize === 5);
  expect(
    unfitted.fontSize === 5 && unfitted.text === "Anna Maria Muster",
    `Undo left ${JSON.stringify({ ...unfitted, d: undefined })}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.keyboard.press("Escape");

  // Letters: the ring of an O, whose island Bridges holds by cutting the ring through,
  // and two letters apart, which Join welds into one piece; each one step.
  await page.evaluate(() =>
    window.app.edit("Add letters", [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "stencil-o",
          kind: "path",
          name: "Stencil O",
          transform: [1, 0, 0, 1, 20, 120],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d: "M 0 0 L 20 0 L 20 30 L 0 30 Z M 5 5 L 5 25 L 15 25 L 15 5 Z",
        },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "weld-pair",
          kind: "path",
          name: "Weld pair",
          transform: [1, 0, 0, 1, 60, 120],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d: "M 0 0 L 10 0 L 10 20 L 0 20 Z M 14 0 L 24 0 L 24 20 L 14 20 Z",
        },
      },
    ]),
  );
  // The number of closed parts of a path, once it differs from a number or the time is up.
  const partsWhen = async (id, not) => {
    const until = Date.now() + 10_000;
    for (;;) {
      const d = (await page.evaluate(() => window.app.document())).objects[id]
        ?.d;
      const parts = (d?.match(/M/g) ?? []).length;
      if (parts !== not || Date.now() > until) {
        return parts;
      }
      await page.waitForTimeout(100);
    }
  };
  const openMake = async () => {
    if (
      (await page.$('#panel-inspector [data-more][aria-expanded="false"]')) !==
      null
    ) {
      await page.click("#panel-inspector [data-more]");
    }
  };
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="stencil-o"]');
  await page.click('[data-panel="inspector"]');
  await openMake();
  await page.fill('#panel-inspector input[name="letters-width"]', "3");
  await page.click('#panel-inspector button[data-act="letters:stencil"]');
  const stencilled = await partsWhen("stencil-o", 2);
  expect(stencilled === 1, `Bridges left ${stencilled} parts of the O.`);
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="weld-pair"]');
  await page.click('[data-panel="inspector"]');
  await openMake();
  expect(
    (await page.$('#panel-inspector button[data-act="letters:stencil"]')) ===
      null,
    "Letters without islands offer bridges.",
  );
  await page.click('#panel-inspector button[data-act="letters:weld"]');
  const welded = await partsWhen("weld-pair", 2);
  expect(welded === 1, `Join left ${welded} parts of the pair.`);
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  const unwelded = await partsWhen("weld-pair", 1);
  expect(unwelded === 2, `Undo left ${unwelded} parts of the pair.`);
  await page.evaluate(() => window.app.undo());
  await page.keyboard.press("Escape");

  // A cake topper from the + menu: its sheet makes a name on two stakes as a group
  // that keeps its numbers; a number changed in the inspector draws it anew.
  const topperOf = async (done) => {
    const until = Date.now() + 10_000;
    for (;;) {
      const shown = await page.evaluate(() => window.app.document());
      const group = Object.values(shown.groups ?? {}).find(
        (each) => each.topper,
      );
      if (done(group) || Date.now() > until) {
        return group;
      }
      await page.waitForTimeout(100);
    }
  };
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="cake-topper"]');
  await page.waitForSelector("#topper-sheet[open]");
  await page.fill('#topper-form input[name="text"]', "Mia");
  // Its font comes from the list of the inspector, above the sheet, each font showing
  // the name typed in it.
  await page.click("#topper-form [data-sheet-font]");
  await page.waitForSelector(".font-menu:popover-open [data-family]");
  // A preview of a font of this computer reads and parses its file in the window, some
  // of many MB, one after another; on a busy runner of Windows with its hundreds of
  // fonts the first one other than the chosen comes after a while, so this waits for
  // it longer than for a step that the page does at once.
  const previewed = await page.waitForFunction(
    () => {
      const field = document.querySelector(
        '#topper-form input[name="fontFamily"]',
      );
      const drawn = [
        ...document.querySelectorAll(".font-menu [data-family]"),
      ].find(
        (option) =>
          option.dataset.family !== field.value &&
          option.querySelector("[data-preview] svg path"),
      );
      return drawn?.dataset.family;
    },
    null,
    { timeout: 45_000 },
  );
  const otherFont = await previewed.jsonValue();
  await page.evaluate((family) => {
    [...document.querySelectorAll(".font-menu [data-family]")]
      .find((option) => option.dataset.family === family)
      .click();
  }, otherFont);
  await page.waitForFunction(
    (family) =>
      !document.querySelector(".font-menu") &&
      document.querySelector("#topper-form .sheet-font-family")?.textContent ===
        family &&
      document.querySelector('#topper-form input[name="fontFamily"]')?.value ===
        family,
    otherFont,
  );
  await page.click('#topper-form button[type="submit"]');
  await page.waitForSelector("#topper-sheet[open]", { state: "detached" });
  const topper = await topperOf((group) => group);
  expect(
    topper?.topper.text === "Mia" &&
      topper.topper.stakes === 2 &&
      topper.topper.fontFamily === otherFont,
    `The sheet made ${JSON.stringify(topper)}, not in ${otherFont}.`,
  );
  await page.fill('#panel-inspector input[name="stakeLength"]', "100");
  await page.press('#panel-inspector input[name="stakeLength"]', "Enter");
  const longer = await topperOf((group) => group?.topper.stakeLength === 100);
  expect(
    longer?.topper.stakeLength === 100,
    `The inspector left ${JSON.stringify(longer)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  const untopped = await topperOf((group) => !group);
  expect(!untopped, `Undo left ${JSON.stringify(untopped)}.`);
  await page.keyboard.press("Escape");

  // Pieces that the camera found on the bed: a series of a tag whose text says {Name}
  // lays each name onto a piece of its own, in the order that a reader goes, in its
  // middle, as one step; the name left over is said, and undo takes it all back.
  await page.evaluate(() =>
    window.app.edit("Add a tag and the pieces", [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "series-tag",
          kind: "rect",
          name: "Series tag",
          transform: [1, 0, 0, 1, 10, 10],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 40,
          height: 15,
          cornerRadius: 0,
        },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "series-name",
          kind: "text",
          name: "Series name",
          transform: [1, 0, 0, 1, 14, 14],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          text: "{Name}",
          fontFamily: "Inter",
          fontSize: 5,
          d: "M 0 0 L 20 0 L 20 5 L 0 5 Z",
        },
      },
      {
        type: "set-bed",
        bed: {
          shown: false,
          kept: false,
          zone: [
            [
              [200, 105],
              [280, 105],
              [280, 145],
              [200, 145],
            ],
            [
              [100, 100],
              [180, 100],
              [180, 140],
              [100, 140],
            ],
          ],
        },
      },
    ]),
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="series-tag"]');
  await page.click('#layers .node[data-object="series-name"]', {
    modifiers: ["Shift"],
  });
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector button[data-act="series"]');
  await page.waitForSelector("#series-sheet[open]");
  const onPiecesWords = await page.textContent("#series-pieces");
  expect(
    onPiecesWords === "On the pieces found (2)" &&
      (await page.isEnabled('#series-form input[name="pieces"]')),
    `The sheet offers "${onPiecesWords}".`,
  );
  await page.fill('#series-form textarea[name="rows"]', "Anna\nBen\nCarla");
  await page.check('#series-form input[name="pieces"]');
  await page.click('#series-form button[type="submit"]');
  await page.waitForSelector("#series-sheet[open]", { state: "detached" });
  // The tag of each name, once both are there or the time is up.
  const tagsWhen = async (count) => {
    const until = Date.now() + 10_000;
    for (;;) {
      const shown = await page.evaluate(() => window.app.document());
      const tags = Object.values(shown.groups ?? {}).map((group) => ({
        name: group.name,
        tag: Object.values(shown.objects).find(
          (each) => each.group === group.id && each.kind === "rect",
        ),
      }));
      if (tags.length === count || Date.now() > until) {
        return tags;
      }
      await page.waitForTimeout(100);
    }
  };
  const laidTags = await tagsWhen(2);
  const tagAt = (name) =>
    laidTags.find((each) => each.name.endsWith(name))?.tag?.transform ?? [];
  const [anna, ben] = [tagAt("Anna"), tagAt("Ben")];
  expect(
    laidTags.length === 2 &&
      Math.abs(anna[4] - 120) < 1 &&
      Math.abs(anna[5] - 112.5) < 1 &&
      Math.abs(ben[4] - 220) < 1 &&
      Math.abs(ben[5] - 117.5) < 1,
    `The series laid ${JSON.stringify(laidTags)}.`,
  );
  const unplacedWords = await page.textContent("#messages");
  expect(
    unplacedWords.includes("No piece was left for Carla"),
    "The chat doesn't say which name found no piece.",
  );
  await page.evaluate(() => window.app.undo());
  const unlaid = await tagsWhen(0);
  expect(unlaid.length === 0, `Undo left ${JSON.stringify(unlaid)}.`);
  await page.evaluate(() => window.app.undo());
  await page.keyboard.press("Escape");

  // The chat's geometry: the main process sends the page a request with the document,
  // and the page answers with the step that CanvasKit computed.
  const sentDocument = await page.evaluate(() => window.app.document());
  const answered = await app.evaluate(
    ({ BrowserWindow, ipcMain }, document) =>
      new Promise((resolve) => {
        ipcMain.once("geometry-answer", (_event, id, answer) =>
          resolve({ id, answer }),
        );
        BrowserWindow.getAllWindows()[0].webContents.send("geometry", {
          id: 99,
          request: { kind: "combine", ids: ["star", "circle"], op: "union" },
          document,
        });
      }),
    sentDocument,
  );
  expect(
    answered.id === 99 &&
      answered.answer?.label === "Unite 2 objects" &&
      answered.answer.operations.length === 3,
    `The page answered the geometry with ${JSON.stringify(answered).slice(0, 200)}.`,
  );
  // Many detailed shapes combine in workers off the page, while the window shows how
  // far they are and keeps drawing.
  const combiner = await mcpClient(page, "e2e-combine");
  if (combiner) {
    try {
      await combineProgressSteps(page, combiner);
    } finally {
      await combiner.close();
    }
  }
}

/**
 * The text tool, the size of the artboard, a parameter with its formula, and the width of the sidebar.
 */
export async function textAndArtboardSteps(page, app) {
  // The text tool: a click writes "Text" there and gives its words to the inspector,
  // selected to type over; Enter takes new words, and the canvas draws one more
  // shape. The words join the step that wrote the text, which undo takes back as one.
  const shapesNow = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("t");
  const board = await page.locator("#canvas").boundingBox();
  await page.mouse.click(
    board.x + board.width * 0.5,
    board.y + board.height * 0.3,
  );
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("name") === "text",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.type("Laser");
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (n) =>
      document.querySelector('input[name="text"]')?.value === "Laser" &&
      document.querySelector("#canvas").dataset.objects ===
        String(Number(n) + 1),
    shapesNow,
    { timeout: 5_000 },
  );
  // Its font: the button lists the fonts, each with the words in it; Inter, which
  // Promptline brings, shows its preview, and Escape closes the list.
  await page.click("#panel-inspector [data-font]");
  await page.waitForSelector('.font-menu [data-preview="Inter"] svg path', {
    timeout: 5_000,
  });
  await page.keyboard.press("Escape");
  await page.waitForSelector(".font-menu", { state: "detached" });
  await fontListSteps(page, app);
  // Its lines line up in the middle, a step that undo takes back first.
  await page.click('#panel-inspector [data-act="textAlign:center"]');
  await page.waitForSelector(
    '#panel-inspector [data-act="textAlign:center"][aria-pressed="true"]',
    { timeout: 5_000 },
  );
  // It bends up as a half circle, typed beside its slider; a real drag of the slider,
  // straight in its middle, keeps the slider and the document until it is let go,
  // which bends it more as one step.
  const textId = await page.evaluate(
    () => document.querySelector("#canvas").dataset.selected,
  );
  const arcOf = () =>
    page.evaluate(
      async (id) => (await window.app.document()).objects[id]?.arc ?? 0,
      textId,
    );
  await page.fill('#panel-inspector input[name="bend-degrees"]', "180");
  await page.press('#panel-inspector input[name="bend-degrees"]', "Enter");
  await page.waitForFunction(
    async (id) => ((await window.app.document()).objects[id]?.arc ?? 0) > 0,
    textId,
    { timeout: 5_000 },
  );
  const half = await arcOf();
  expect(half > 0, `The text bent up has the arc ${half}.`);
  // The inspector draws its panel anew once the text is bent, and the slider of the
  // panel it replaces has no box: it is measured again until the new one stands.
  const bendSlider = page.locator('#panel-inspector input[name="bend-angle"]');
  await bendSlider.waitFor({ state: "visible", timeout: 5_000 });
  let slider = await bendSlider.boundingBox();
  for (let tries = 0; slider === null && tries < 50; tries += 1) {
    await page.waitForTimeout(100);
    slider = await bendSlider.boundingBox();
  }
  expect(
    slider !== null,
    "The slider of the bend never stood in the inspector.",
  );
  const sliderAt = (degrees) =>
    slider.x + 8 + ((degrees + 360) / 720) * (slider.width - 16);
  await page.mouse.move(sliderAt(180), slider.y + slider.height / 2);
  await page.mouse.down();
  await page.mouse.move(sliderAt(300), slider.y + slider.height / 2, {
    steps: 6,
  });
  expect(
    (await arcOf()) === half,
    "The slider of the bend changed the document before it was let go.",
  );
  await page.mouse.up();
  await page.waitForFunction(
    async ([id, was]) => {
      const arc = (await window.app.document()).objects[id]?.arc ?? 0;
      return arc > 0 && arc < was;
    },
    [textId, half],
    { timeout: 5_000 },
  );
  // Brought back to where it began, the slider sends no change, as Chromium has it: the
  // inspector follows the selection again all the same once the pointer is let go.
  const bent = await arcOf();
  await bendSlider.evaluate((input) => {
    const began = input.value;
    for (const value of ["20", "40", began]) {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    input.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  });
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  await bendSlider.waitFor({ state: "detached", timeout: 5_000 });
  expect(
    (await arcOf()) === bent,
    "The slider brought back to where it began bent the text.",
  );
  await page.click('[data-panel="layers"]');
  await page.click(`#layers .node[data-object="${textId}"]`);
  await page.click('[data-panel="inspector"]');
  await bendSlider.waitFor({ state: "visible", timeout: 5_000 });
  // It takes the radius of a circle where it stands, and follows it.
  const circle = await page.evaluate(
    async () =>
      Object.values((await window.app.document()).objects).find(
        (object) => object.kind === "ellipse",
      )?.id,
  );
  await page.evaluate(
    ([id, from]) =>
      window.app.edit("Take a radius", [
        { type: "update-object", id, patch: { arcFrom: { id: from } } },
      ]),
    [textId, circle],
  );
  await page.waitForSelector('#panel-inspector [data-act="arcFrom:release"]', {
    timeout: 5_000,
  });
  const radius = await page.evaluate(
    async (id) => (await window.app.document()).objects[id]?.radiusX,
    circle,
  );
  await page.evaluate(
    ([id, r]) =>
      window.app.edit("Bigger", [
        {
          type: "update-object",
          id,
          patch: { radiusX: r + 10, radiusY: r + 10 },
        },
      ]),
    [circle, radius],
  );
  await page.waitForFunction(
    async ([id, r]) =>
      (await window.app.document()).objects[id]?.arc === r + 10,
    [textId, radius],
    { timeout: 5_000 },
  );
  // Along the circle instead: the inspector names it, and the text lies on it.
  await page.evaluate(
    ([id, along]) =>
      window.app.edit("Along", [
        {
          type: "update-object",
          id,
          patch: { arcFrom: undefined, along: { id: along, at: 0.75 } },
        },
      ]),
    [textId, circle],
  );
  await page.waitForSelector('#panel-inspector [data-act="along:release"]', {
    timeout: 5_000,
  });
  await page.waitForFunction(
    async (id) =>
      (await window.app.document()).objects[id]?.transform.join(",") ===
      "1,0,0,1,0,0",
    textId,
    { timeout: 5_000 },
  );
  for (let step = 0; step < 5; step += 1) {
    await page.evaluate(() => window.app.undo());
  }
  const centred = await page.evaluate(() => window.app.undo());
  expect(
    centred === "Change the layout of the text",
    `The side of the text made "${centred}".`,
  );
  const wrote = await page.evaluate(() => window.app.undo());
  expect(wrote === "Write a text", `The text and its words made "${wrote}".`);
  await page.waitForFunction(
    (n) => document.querySelector("#canvas").dataset.objects === n,
    shapesNow,
    { timeout: 5_000 },
  );

  // The tool Measure: a drag across tells the distance and the angle in the status
  // bar, 0 degrees for a line to the right, and changes nothing of the document.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("m");
  await page.mouse.move(
    board.x + board.width * 0.4,
    board.y + board.height * 0.6,
  );
  await page.mouse.down();
  await page.mouse.move(
    board.x + board.width * 0.6,
    board.y + board.height * 0.6,
    {
      steps: 5,
    },
  );
  await page.mouse.up();
  const measured = await page.evaluate(() => ({
    text: document.querySelector("#measured").textContent,
    hidden: document.querySelector("#measured").hidden,
    objects: document.querySelector("#canvas").dataset.objects,
  }));
  expect(
    /^\d+(\.\d+)? mm · 0°$/.test(measured.text) &&
      !measured.hidden &&
      measured.objects === shapesNow,
    `The tool Measure showed ${JSON.stringify(measured)}.`,
  );
  await page.keyboard.press("v");

  // Without a selection the inspector shows the artboard: a width typed with a comma
  // sets it, a preset takes its turn, and undo takes each step back.
  await page.click("#canvas");
  await page.keyboard.press("Escape");
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head strong")
        ?.textContent === "Artboard",
  );
  const artboardWidth = 'input[name="artboardWidth"]';
  await page.fill(artboardWidth, "320,5");
  await page.press(artboardWidth, "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "320.5 × 320 mm · xTool X1",
  );
  // The arrows at the right of the field step it as the arrow keys do, as a step;
  // they are no buttons, so that no style of the buttons around them reaches them.
  const widthArrow = await page.evaluate(() => {
    const arrow = document
      .querySelector('input[name="artboardWidth"]')
      ?.closest(".field")
      ?.querySelector('.stepper-button[data-way="ArrowUp"]');
    const box = arrow?.getBoundingClientRect();
    const field = arrow?.closest(".field")?.getBoundingClientRect();
    return {
      tag: arrow?.tagName,
      inside:
        Boolean(box && field) &&
        box.right <= field.right &&
        box.top >= field.top &&
        box.bottom <= field.bottom &&
        box.height <= 12,
    };
  });
  expect(
    widthArrow.tag === "SPAN" && widthArrow.inside,
    `The arrows of the width are ${JSON.stringify(widthArrow)}`,
  );
  await page.hover('input[name="artboardWidth"]');
  await page.click(
    '.field:has(input[name="artboardWidth"]) .stepper-button[data-way="ArrowUp"]',
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "321.5 × 320 mm · xTool X1",
  );
  // Only the working areas of the X1, the C1 and the O1's boards and cup, and the X1
  // round a cup and inside a crystal, stand in its list, no sizes of paper.
  const artboardActions = await page.evaluate(() =>
    [...document.querySelectorAll("#panel-inspector [data-act]")]
      .map((button) => button.dataset.act)
      .filter((act) => /^(preset|machine):/.test(act)),
  );
  expect(
    artboardActions.join() ===
      "machine:x1,machine:c1,machine:o1,machine:o1-small,machine:o1-rotary,machine:x1-rotary,machine:x1-crystal",
    `The artboard offers ${artboardActions.join()}`,
  );
  // The working area of the xTool C1, then of the X1, which the artboard then names;
  // the artboard of the start has the X1's size, which counts as the X1 too.
  await page.selectOption(
    '#panel-inspector select[name="machine"]',
    "machine:c1",
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "304.8 × 304.8 mm · xTool C1",
  );
  await page.selectOption(
    '#panel-inspector select[name="machine"]',
    "machine:x1",
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "615 × 320 mm · xTool X1",
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "615 × 320 mm · xTool X1",
  );

  // Below the artboard, a parameter: added by its name and value; the frame's width
  // takes it by a formula with =, and follows it when it changes. Undo takes the three
  // steps back.
  await page.fill('input[name="parameter-name"]', "Breite");
  await page.fill('input[name="parameter-new"]', "120");
  await page.click('#panel-inspector [data-act="parameter:add"]');
  await page.waitForSelector('#panel-inspector [data-parameter="Breite"]');
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="frame"]');
  await page.click('[data-panel="inspector"]');
  // Typing a formula lists the parameters whose names fit, the first marked, and
  // Enter puts it in; the next Enter takes the formula.
  await page.click('input[name="width"]');
  await page.fill('input[name="width"]', "");
  await page.keyboard.type("=br");
  await page.waitForSelector(
    '.variables-menu [data-insert="Breite"][aria-selected="true"]',
    { timeout: 5_000 },
  );
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("name") === "width" &&
      document.activeElement.value === "=Breite",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.querySelector('input[name="width"]')?.value === "=Breite",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  await page.waitForSelector(
    '#panel-inspector input[name="parameter-expression"]',
  );
  await page.fill('input[name="parameter-expression"]', "150");
  await page.press('input[name="parameter-expression"]', "Enter");
  await page.waitForFunction(
    async () => {
      const document = await window.app.document();
      return document.objects.frame?.width === 150;
    },
    null,
    { timeout: 5_000 },
  );
  for (let step = 0; step < 3; step += 1) {
    await page.evaluate(() => window.app.undo());
  }
  await page.waitForSelector('#panel-inspector [data-parameter="Breite"]', {
    state: "detached",
  });

  // The left edge of the sidebar: a drag of 200 pixels to the left makes it as much
  // wider, and its fields take more columns; a double click brings back 320 pixels.
  const sidebarBox = await page.locator("#sidebar").boundingBox();
  const gripBox = await page.locator("#sidebar-grip").boundingBox();
  await page.mouse.move(gripBox.x + 3, gripBox.y + gripBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(gripBox.x - 197, gripBox.y + gripBox.height / 2, {
    steps: 6,
  });
  await page.mouse.up();
  const wider = await page.locator("#sidebar").boundingBox();
  expect(
    Math.abs(wider.width - sidebarBox.width - 200) <= 2,
    `The sidebar is ${wider.width} pixels wide after the drag, not ${sidebarBox.width + 200}.`,
  );
  await page.dblclick("#sidebar-grip");
  await page.waitForFunction(
    () =>
      Math.round(
        document.querySelector("#sidebar").getBoundingClientRect().width,
      ) === 320,
    null,
    { timeout: 5_000 },
  );
}

/**
 * The fonts of this computer, as the chat and the window list them, with a text
 * selected: list_fonts answers a second time at once, as only the files that came or
 * changed are read, and the same fonts as the window has; their names are kept in
 * the cache in the user's data for the next start; and the list of the inspector,
 * opened again, still offers them.
 */
async function fontListSteps(page, app) {
  const client = await mcpClient(page, "e2e-fonts");
  let computer = (await page.evaluate(() => window.app.fonts())).map(
    (each) => each.family,
  );
  if (client) {
    const timed = async () => {
      const started = Date.now();
      const listed = await callTool(client, "list_fonts");
      return { listed, took: Date.now() - started };
    };
    const first = await timed();
    const second = await timed();
    await client.close();
    console.log(
      `Fonts: list_fonts named ${second.listed.computer.length} of this computer in ${first.took} ms, then in ${second.took} ms.`,
    );
    expect(
      second.took < 2_000 &&
        second.listed.computer.join() === first.listed.computer.join() &&
        second.listed.computer.join() === computer.join(),
      `list_fonts took ${second.took} ms the second time, and named ${second.listed.computer.length} fonts where the window has ${computer.length}.`,
    );
    computer = second.listed.computer;
  }
  // Their names kept for the next start, where this computer has fonts.
  const cache = path.join(
    await app.evaluate(({ app }) => app.getPath("userData")),
    "font-cache.json",
  );
  if (computer.length > 0) {
    const kept = JSON.parse(readFileSync(cache, "utf8"));
    // A collection keeps several fonts in one file.
    const names = Object.values(kept.files ?? {}).flatMap(({ fonts }) => fonts);
    expect(
      kept.version === 2 && names.length >= computer.length,
      `The cache of the fonts, of version ${kept.version}, keeps ${names.length} names for ${computer.length} fonts.`,
    );
  }
  // The list of the inspector, opened again, offers them still.
  await page.click("#panel-inspector [data-font]");
  await page.waitForFunction(
    (some) => {
      const offered = new Set(
        [...document.querySelectorAll(".font-menu [data-family]")].map(
          (option) => option.dataset.family,
        ),
      );
      return offered.has("Inter") && some.every((each) => offered.has(each));
    },
    computer.slice(0, 5),
    { timeout: 10_000 },
  );
  await page.keyboard.press("Escape");
  await page.waitForSelector(".font-menu", { state: "detached" });
}

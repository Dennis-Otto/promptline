// The canvas in the walk: the pointer, the zoom, the view, and the steps back and
// forth. test/e2e.mjs walks them.

import {
  clearProbes,
  connected,
  expect,
  menuCommand,
  pairPhone,
  pointOnPage,
  probeLayers,
  recordMenus,
  unpairPhone,
  viewRests,
} from "./e2e-help.mjs";
import { panelFieldSteps } from "./e2e-panel-fields.mjs";

/**
 * The pointer and the keys, as a user goes: the tools that draw show a crosshair of
 * Promptline's own, dark with a white halo, and the text tool an I-beam; on the pad
 * of a sketch the pen shows its colour and width and the eraser its size. The text
 * tool keeps what was typed on Escape and on a click elsewhere, and a double click
 * edits a text. Space held over the canvas moves the view with a drag. Ctrl+Z twice
 * right after a nudge of many objects takes both steps back, and redo both again.
 */
export async function pointerSteps(page, app) {
  const mod =
    (await page.evaluate(() => document.body.dataset.platform)) === "darwin"
      ? "Meta"
      : "Control";
  await cursorSteps(page, app);
  const layers = await probeLayers(page);
  // An empty drawing, so that a click elsewhere lands on nothing; the start page,
  // which an empty drawing shows, goes aside.
  await clearProbes(page, { made: [] });
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.objects === "0",
  );
  const blank = page.locator('#start-page:not([hidden]) [data-start="blank"]');
  if (await blank.count()) {
    await blank.click();
  }
  try {
    await textToolSteps(page, mod);
    await spacePanSteps(page, layers);
    await undoKeySteps(page, mod, layers);
    await panelFieldSteps(page, layers, { expect });
  } finally {
    await clearProbes(page, layers);
  }
}

/**
 * The pointers of the canvas and of the pad of a sketch: each tool that draws shows
 * the crosshair of Promptline, and the text tool its I-beam; on the pad the pen shows
 * a dot of its colour as wide as it draws, the eraser a ring of its size and a line
 * the crosshair, in the window and on a paired phone.
 */
async function cursorSteps(page, app) {
  await page.evaluate(() => document.activeElement?.blur());
  const shown = {};
  for (const [key, tool] of [
    ["r", "rectangle"],
    ["e", "ellipse"],
    ["p", "pen"],
    ["m", "measure"],
    ["t", "text"],
  ]) {
    await page.keyboard.press(key);
    shown[tool] = await page.$eval(
      "#canvas",
      (canvas) =>
        `${canvas.dataset.activeTool} ${getComputedStyle(canvas).cursor}`,
    );
  }
  await page.keyboard.press("v");
  expect(
    Object.entries(shown).every(([tool, cursor]) => {
      const [, active, spot, fallback] =
        cursor.match(
          /^(\w+) url\("data:image\/svg\+xml,.+"\) (\d+ \d+), (\w+)$/,
        ) ?? [];
      return (
        active === tool &&
        (tool === "text"
          ? spot === "7 12" && fallback === "text"
          : spot === "12 12" && fallback === "crosshair")
      );
    }),
    `The tools show the pointers ${JSON.stringify(shown).slice(0, 1200)}.`,
  );
  // The pad of a sketch: the pointer as the pen, in black, then red and thick, as
  // the eraser and as a line.
  await page.click('[data-panel="chat"]');
  await page.click(".composer .sketch");
  await page.waitForSelector("#sketch-sheet[open] .sketch-ink");
  const paper = await page.locator("#sketch-sheet .sketch-ink").boundingBox();
  const onPaper = async () => {
    await page.mouse.move(
      paper.x + paper.width * 0.5,
      paper.y + paper.height * 0.5,
    );
    await page.mouse.move(
      paper.x + paper.width * 0.55,
      paper.y + paper.height * 0.5,
    );
    return page.$eval("#sketch-sheet .sketch-ink", (ink) =>
      decodeURIComponent(ink.style.cursor),
    );
  };
  const pen = await onPaper();
  await page.click('#sketch-sheet [data-color="red"]');
  const red = await onPaper();
  await page.click('#sketch-sheet [data-width="8"]');
  const thick = await onPaper();
  await page.click('#sketch-sheet [data-sketch-tool="eraser"]');
  const eraser = await onPaper();
  await page.click('#sketch-sheet [data-sketch-tool="line"]');
  const line = await onPaper();
  const size = (cursor) => Number(cursor.match(/width='(\d+)'/)?.[1]);
  expect(
    pen.includes("fill='#1d1d1f'") &&
      red.includes("fill='#ff3b30'") &&
      size(thick) > size(red) &&
      eraser.includes("stroke='#1d1d1f'") &&
      !/fill='#/.test(eraser) &&
      size(eraser) > size(thick) &&
      line.endsWith("12 12, crosshair"),
    `The pad shows the pointers ${JSON.stringify({ pen, red, thick, eraser, line }).slice(0, 2000)}.`,
  );
  await page.click('#sketch-sheet [data-sketch="cancel"]');
  await page.waitForSelector("#sketch-sheet:not([open])", {
    state: "attached",
  });
  const phone = await pairPhone(page, app);
  if (!phone) {
    console.log(
      "The pointer of the pad of the phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
    );
    return;
  }
  try {
    await phone.click("#composer .sketch-open");
    await phone.waitForSelector("#sketch[open] .sketch-ink");
    const pad = await phone.locator("#sketch .sketch-ink").boundingBox();
    await phone.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2);
    await phone.mouse.move(pad.x + pad.width / 2 + 5, pad.y + pad.height / 2);
    const onPhone = await phone.$eval("#sketch .sketch-ink", (ink) =>
      decodeURIComponent(ink.style.cursor),
    );
    expect(
      onPhone.includes("fill='#1d1d1f'"),
      `The pad of the phone shows the pointer ${onPhone.slice(0, 600)}.`,
    );
    await phone.click('#sketch [data-sketch="cancel"]');
  } finally {
    await unpairPhone(page, phone);
  }
}

/**
 * The text tool as in xTool Studio: a click, "Anna" and Escape keep Anna, and "Ben"
 * and a click elsewhere keep Ben, each text one step; a text emptied goes and leaves
 * no step; undo takes each text back in one. A double click on a text gives its words
 * to type over, and the text tool on a text edits it rather than writing another. A
 * width typed for one shape goes to it, though another is clicked right after.
 */
async function textToolSteps(page, mod) {
  const board = await page.locator("#canvas").boundingBox();
  const steps = () =>
    page.evaluate(async () => (await window.app.history()).done.length);
  const hasWords = (expected) =>
    page.waitForFunction(
      async (expected) =>
        JSON.stringify(
          Object.values((await window.app.document()).objects)
            .filter((object) => object.kind === "text")
            .map((object) => object.text)
            .sort(),
        ) === JSON.stringify(expected),
      expected,
      { timeout: 5_000 },
    );
  const write = async (x, y) => {
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("t");
    await page.mouse.click(
      board.x + board.width * x,
      board.y + board.height * y,
    );
    await page.waitForFunction(
      () =>
        document.activeElement?.getAttribute("name") === "text" &&
        document.activeElement.value === "Text",
      null,
      { timeout: 5_000 },
    );
  };
  const start = await steps();
  await write(0.25, 0.3);
  await page.keyboard.type("Anna");
  await page.keyboard.press("Escape");
  await hasWords(["Anna"]);
  await write(0.45, 0.3);
  await page.keyboard.type("Ben");
  await page.mouse.click(
    board.x + board.width * 0.4,
    board.y + board.height * 0.7,
  );
  await hasWords(["Anna", "Ben"]);
  const written = (await steps()) - start;
  expect(written === 2, `Two texts took ${written} steps.`);
  // An emptied text goes, and leaves no step.
  await write(0.55, 0.45);
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    async (n) => (await window.app.history()).done.length === n,
    start + 2,
    { timeout: 5_000 },
  );
  await hasWords(["Anna", "Ben"]);
  // Undo takes Ben back in one step, then Anna; redo brings Anna again.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+z`);
  await hasWords(["Anna"]);
  await page.keyboard.press(`${mod}+z`);
  await hasWords([]);
  await page.keyboard.press(`${mod}+Shift+z`);
  await hasWords(["Anna"]);
  // A double click on Anna gives her words to type over.
  // The canvas has her again a frame after the drawing has.
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
  const anna = await page.evaluate(async () =>
    Object.values((await window.app.document()).objects).find(
      (object) => object.kind === "text",
    ),
  );
  const [scale, offsetX, offsetY] = (
    await page.$eval("#canvas", (canvas) => canvas.dataset.view)
  )
    .split(",")
    .map(Number);
  const onAnna = [
    board.x + (anna.transform[4] + 5) * scale + offsetX,
    board.y + (anna.transform[5] + 6) * scale + offsetY,
  ];
  await page.mouse.dblclick(...onAnna);
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("name") === "text" &&
      document.activeElement.value === "Anna",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.type("Carla");
  await page.keyboard.press("Enter");
  await hasWords(["Carla"]);
  const changed = await page.evaluate(
    async () => (await window.app.history()).done.at(-1)?.label,
  );
  expect(changed === "Change the text", `New words made "${changed}".`);
  // The text tool on a text edits it, and Escape leaves it as it was.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("t");
  await page.mouse.click(...onAnna);
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("name") === "text" &&
      document.activeElement.value === "Carla",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");
  await hasWords(["Carla"]);
  // A width typed for one square goes to it, though the other is clicked right after.
  await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer = shown.layers.find((each) => each.visible && !each.locked).id;
    const square = (id, x) => ({
      type: "add-object",
      layer,
      index: 0,
      object: {
        id,
        kind: "rect",
        name: id,
        transform: [1, 0, 0, 1, x, 120],
        style: { fill: "#cccccc", stroke: "#000000", strokeWidth: 0.2 },
        process: null,
        width: 30,
        height: 30,
        cornerRadius: 0,
      },
    });
    await window.app.edit("Two samples", [
      square("sample-a", 40),
      square("sample-b", 100),
    ]);
  });
  const onSquare = (x) => [
    board.x + (x + 15) * scale + offsetX,
    board.y + 135 * scale + offsetY,
  ];
  await page.mouse.click(...onSquare(40));
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.selected === "sample-a",
    null,
    { timeout: 5_000 },
  );
  await page.click('#panel-inspector input[name="width"]', { clickCount: 3 });
  await page.keyboard.type("55");
  await page.mouse.click(...onSquare(100));
  await page.waitForFunction(
    async () => {
      const { objects } = await window.app.document();
      return objects["sample-a"]?.width === 55;
    },
    null,
    { timeout: 5_000 },
  );
  const widths = await page.evaluate(async () => {
    const { objects } = await window.app.document();
    return [objects["sample-a"]?.width, objects["sample-b"]?.width];
  });
  const selected = await page.$eval(
    "#canvas",
    (canvas) => canvas.dataset.selected,
  );
  expect(
    widths.join() === "55,30" && selected === "sample-b",
    `The width typed went to ${JSON.stringify({ widths, selected })}.`,
  );
}

/**
 * Space held over the canvas moves the view with a drag and moves nothing of the
 * drawing, though a square lies under the pointer; the pointer grabs meanwhile.
 */
async function spacePanSteps(page, layers) {
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("v");
  const board = await page.locator("#canvas").boundingBox();
  const middle = [board.x + board.width * 0.4, board.y + board.height * 0.5];
  const [scale, offsetX, offsetY] = (
    await page.$eval("#canvas", (canvas) => canvas.dataset.view)
  )
    .split(",")
    .map(Number);
  const under = [
    (middle[0] - board.x - offsetX) / scale,
    (middle[1] - board.y - offsetY) / scale,
  ];
  await page.evaluate(
    ([layer, x, y]) =>
      window.app.edit("Sample square", [
        {
          type: "add-object",
          layer,
          index: 0,
          object: {
            id: "space-sample",
            kind: "rect",
            name: "Sample square",
            transform: [1, 0, 0, 1, x - 20, y - 20],
            style: { fill: "#cccccc", stroke: "#000000", strokeWidth: 0.2 },
            process: null,
            width: 40,
            height: 40,
            cornerRadius: 0,
          },
        },
      ]),
    [layers.cut, ...under],
  );
  await page.waitForFunction(
    async () => (await window.app.document()).objects["space-sample"],
    null,
    { timeout: 5_000 },
  );
  const state = () =>
    page.evaluate(async () => ({
      view: document.querySelector("#canvas").dataset.view,
      space: document.querySelector("#canvas").dataset.space ?? null,
      steps: (await window.app.history()).done.length,
      square: (await window.app.document()).objects[
        "space-sample"
      ]?.transform.join(),
    }));
  const before = await state();
  await page.mouse.move(...middle);
  await page.mouse.move(middle[0] + 3, middle[1] + 3);
  await page.keyboard.down("Space");
  const grab = await page.$eval(
    "#canvas",
    (canvas) => getComputedStyle(canvas).cursor,
  );
  await page.mouse.down();
  await page.mouse.move(middle[0] + 120, middle[1] + 60, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up("Space");
  const after = await state();
  expect(
    grab === "grab" &&
      after.view !== before.view &&
      after.steps === before.steps &&
      after.square === before.square &&
      after.space === null,
    `Space and a drag left ${JSON.stringify({ grab, before, after })}.`,
  );
  // The artboard fits the window again.
  await page.keyboard.press("Shift+Digit1");
}

/**
 * Undo and redo by key with many objects, as a traced picture has: Ctrl+Z twice right
 * after a nudge of all of them takes back the nudges and then the objects, the second
 * press as sure as the first; redo brings both back; a list chosen from last leaves
 * the keys to the drawing; and a text typed right after its click, before its field
 * is there in the large drawing, keeps every letter.
 */
async function undoKeySteps(page, mod, layers) {
  const before = await page.$eval("#canvas", (canvas) =>
    Number(canvas.dataset.objects),
  );
  await page.evaluate(async (layer) => {
    await window.app.edit(
      "Many samples",
      Array.from({ length: 1000 }, (_, at) => ({
        type: "add-object",
        layer,
        index: at,
        object: {
          id: `key-sample-${at}`,
          kind: "rect",
          name: `Sample ${at}`,
          transform: [
            1,
            0,
            0,
            1,
            10 + (at % 40) * 6,
            10 + Math.floor(at / 40) * 6,
          ],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 3,
          height: 3,
          cornerRadius: 0,
        },
      })),
    );
  }, layers.cut);
  await page.waitForFunction(
    (n) => Number(document.querySelector("#canvas").dataset.objects) === n,
    before + 1000,
    { timeout: 30_000 },
  );
  const xIs = (x) =>
    page.waitForFunction(
      async (x) =>
        (await window.app.document()).objects["key-sample-0"]?.transform[4] ===
        x,
      x,
      { timeout: 30_000 },
    );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("v");
  await page.keyboard.press(`${mod}+a`);
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.selected.split(" ").length >= n,
    1000,
    { timeout: 10_000 },
  );
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await xIs(12);
  // Twice at once, the second right after the first, as a user goes back.
  await page.keyboard.press(`${mod}+z`);
  await page.keyboard.press(`${mod}+z`);
  await page.waitForFunction(
    (n) => Number(document.querySelector("#canvas").dataset.objects) === n,
    before,
    { timeout: 30_000 },
  );
  // Redo brings the samples back, then their nudges: Ctrl+Y where the system has it.
  await page.keyboard.press(mod === "Meta" ? "Meta+Shift+z" : "Control+y");
  await page.keyboard.press(`${mod}+Shift+z`);
  await xIs(12);
  // A list chosen from last has no undo of its own: the keys undo the drawing there.
  await page.focus("#grid-spacing");
  await page.keyboard.press(`${mod}+z`);
  await xIs(10);
  // A text typed right after its click keeps every letter, though its field comes later.
  await page.evaluate(() => document.activeElement?.blur());
  const board = await page.locator("#canvas").boundingBox();
  await page.keyboard.press("t");
  await page.mouse.click(
    board.x + board.width * 0.3,
    board.y + board.height * 0.8,
  );
  await page.keyboard.type("Dora");
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    async () =>
      Object.values((await window.app.document()).objects).some(
        (object) => object.kind === "text" && object.text === "Dora",
      ),
    null,
    { timeout: 30_000 },
  );
  const tool = await page.$eval(
    "#canvas",
    (canvas) => canvas.dataset.activeTool,
  );
  expect(tool === "select", `Typing a text right away chose the tool ${tool}.`);
}

/**
 * The zoom of the status bar, as the user zooms: a notch of the wheel with Ctrl zooms
 * 10 % about the pointer, the list of the field takes 200 % and offers fitting the
 * selection while something is selected, a percent typed zooms on Enter with the
 * letters left out, and Escape puts back the zoom that the canvas shows. The canvas
 * ends fitted and a step nearer, as the steps before left it.
 */
export async function zoomFieldSteps(page) {
  const real = 96 / 25.4;
  const viewNow = () =>
    page.$eval("#canvas", (canvas) =>
      canvas.dataset.view.split(",").map(Number),
    );
  const zoomedTo = (percent) =>
    page.waitForFunction(
      (scale) =>
        Math.abs(
          Number(document.querySelector("#canvas").dataset.view.split(",")[0]) -
            scale,
        ) < 1e-6,
      (percent / 100) * real,
      { timeout: 5_000 },
    );
  const box = await page.locator("#canvas").boundingBox();
  // On whole pixels, as the wheel names where the pointer is.
  const at = [
    Math.round(box.x + box.width * 0.4),
    Math.round(box.y + box.height * 0.45),
  ];
  await page.mouse.move(...at);
  const before = await viewNow();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await page.waitForFunction(
    (was) => document.querySelector("#canvas").dataset.view !== was,
    before.join(","),
    { timeout: 5_000 },
  );
  const after = await viewNow();
  const under = (view) => [
    (at[0] - box.x - view[1]) / view[0],
    (at[1] - box.y - view[2]) / view[0],
  ];
  expect(
    Math.abs(after[0] / before[0] - 1.1) < 1e-6 &&
      Math.hypot(
        under(after)[0] - under(before)[0],
        under(after)[1] - under(before)[1],
      ) < 1e-3,
    `A notch of the wheel zoomed by ${after[0] / before[0]}, and the point under the pointer went from ${under(before)} to ${under(after)}.`,
  );

  // The list: fitting, the selection while something is selected, and the levels.
  await page.focus("#canvas");
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+KeyA" : "Control+KeyA",
  );
  await page.click("#zoom-open");
  await page.waitForSelector("#zoom-choices:not([hidden])", {
    timeout: 5_000,
  });
  const listed = await page.$$eval("#zoom-choices [role=option]", (all) =>
    all.map((each) => each.dataset.zoomCommand ?? each.textContent),
  );
  expect(
    listed.join("|") ===
      "zoom-fit|zoom-selection|10 %|25 %|50 %|75 %|100 %|150 %|200 %|300 %|400 %|800 %",
    `The list of the zoom offers ${listed.join(", ")}.`,
  );
  await page.click('#zoom-choices [data-zoom-level="200"]');
  await zoomedTo(200);
  expect(
    (await page.inputValue("#zoom")) === "200" &&
      (await page.$eval("#zoom-choices", (list) => list.hidden)) &&
      (await page.evaluate(() => document.activeElement?.id)) !== "zoom",
    "Choosing 200 % in the list didn't show 200 %, close the list and leave the keys to the canvas.",
  );
  await page.keyboard.press("Escape");

  // A percent typed, the letters left out, on Enter; Escape puts the zoom back.
  await page.click("#zoom");
  await page.keyboard.type("1a5b0");
  const typed = await page.inputValue("#zoom");
  expect(typed === "150", `The field of the zoom took "${typed}".`);
  await page.keyboard.press("Enter");
  await zoomedTo(150);
  await page.keyboard.type("333");
  await page.keyboard.press("Escape");
  const restored = await page.inputValue("#zoom");
  expect(
    restored === "150" &&
      (await page.evaluate(() => document.activeElement?.id)) !== "zoom" &&
      Math.abs((await viewNow())[0] / real - 1.5) < 1e-6,
    `Escape left the field at "${restored}".`,
  );
  await page.keyboard.press("Shift+Digit1");
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+Equal" : "Control+Equal",
  );
}

/**
 * A large step, as the user goes: 1500 paths come in one step in a tab of their own,
 * which undo takes back and redo brings again, each at once; another tab and back
 * shows the drawing at once, as the picture of the tab, and draws it right after; and
 * the panel of the layers lists the objects once it shows. The sheets that the page
 * loads the first time they open are walked by their own steps, such as codesSteps.
 */
export async function historySteps(page) {
  const drawn = (count) =>
    page.waitForFunction(
      (n) => document.querySelector("#canvas").dataset.objects === n,
      String(count),
      { timeout: 20_000 },
    );
  await page.evaluate(() => window.app.project("new-tab"));
  await drawn(0);
  const { active: large } = await page.evaluate(() => window.app.tabs());
  const layer = (await page.evaluate(() => window.app.document())).layers[0].id;
  const operations = Array.from({ length: 1500 }, (_, index) => ({
    type: "add-object",
    layer,
    index,
    object: {
      id: `Probe ${index}`,
      kind: "path",
      name: `Probe ${index}`,
      transform: [1, 0, 0, 1, (index % 50) * 4, Math.floor(index / 50) * 4],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.2 },
      process: null,
      d: "M 0 0 L 3 0 L 3 3 Z",
    },
  }));
  await page.evaluate((all) => window.app.edit("Probe", all), operations);
  await drawn(1500);
  // Undo, as Edit > Undo asks, takes the step back, and redo brings it again, each at once.
  const timed = async (step, count) => {
    const start = Date.now();
    await page.evaluate((name) => window.app[name](), step);
    await drawn(count);
    return Date.now() - start;
  };
  const undoing = await timed("undo", 0);
  const redoing = await timed("redo", 1500);
  expect(
    undoing < 3_000 && redoing < 5_000,
    `Undo of 1500 paths took ${undoing} ms, redo ${redoing} ms.`,
  );
  // Another tab, and back by its tab: the picture shows before the drawing is drawn.
  await page.evaluate(() => window.app.project("new-tab"));
  await drawn(0);
  const { active: other } = await page.evaluate(() => window.app.tabs());
  const back = await page.evaluate(async (id) => {
    const canvas = document.querySelector("#canvas");
    delete canvas.dataset.picture;
    const start = performance.now();
    const marks = {};
    const done = new Promise((resolve) => {
      const observer = new MutationObserver(() => {
        if (
          marks.picture === undefined &&
          canvas.dataset.picture === String(id)
        ) {
          marks.picture = performance.now() - start;
          marks.drawnThen = canvas.dataset.objects;
        }
        if (canvas.dataset.objects === "1500") {
          marks.drawn = performance.now() - start;
          observer.disconnect();
          resolve();
        }
      });
      observer.observe(canvas, { attributes: true });
    });
    document.querySelector(`#doc-tabs [data-tab="${id}"]`).click();
    await Promise.race([
      done,
      new Promise((resolve) => setTimeout(resolve, 20_000)),
    ]);
    return marks;
  }, large);
  expect(
    back.picture !== undefined &&
      back.drawnThen === "0" &&
      back.picture < 1_000 &&
      back.drawn < 10_000,
    `Back to the large tab: ${JSON.stringify(back)}.`,
  );
  // The panel of the layers lists the objects once it shows: the rows near the view,
  // the others as placeholders as high as their rows, which come as it scrolls.
  await page.click('[data-panel="layers"]');
  await page.waitForFunction(
    () => {
      const rows = document.querySelectorAll("#layers .node[data-object]");
      const rest = [...document.querySelectorAll("#layers .tree-rest")].reduce(
        (sum, each) => sum + Number(each.dataset.rows),
        0,
      );
      return (
        rows.length > 0 && rows.length < 1500 && rows.length + rest === 1500
      );
    },
    null,
    { timeout: 20_000 },
  );
  await page.evaluate(() => {
    const panel = document.querySelector("#panel-layers");
    panel.scrollTop = panel.scrollHeight;
  });
  // The topmost object is listed first, so the bottom of the list is the first added.
  await page.waitForSelector('#layers .node[data-object="Probe 0"]', {
    timeout: 20_000,
  });
  // In one open group, the panel lists the rows near the view alone as well.
  const refusedGroup = await page.evaluate(async () => {
    const shown = await window.app.document();
    return window.app.edit("Group the probes", [
      { type: "add-group", group: { id: "probes", name: "Probes" } },
      ...Object.keys(shown.objects).map((id) => ({
        type: "update-object",
        id,
        patch: { group: "probes" },
      })),
    ]);
  });
  expect(
    refusedGroup === null,
    `The group of the probes was refused: ${refusedGroup}.`,
  );
  await page.waitForFunction(
    () => {
      const rows = document.querySelectorAll("#layers .node").length;
      const rest = [...document.querySelectorAll("#layers .tree-rest")].reduce(
        (sum, each) => sum + Number(each.dataset.rows),
        0,
      );
      return (
        document.querySelector('#layers .node[data-group="probes"]') &&
        rows < 1000 &&
        rows + rest === 1501
      );
    },
    null,
    { timeout: 20_000 },
  );
  await page.click('[data-panel="chat"]');
  // The two tabs go again; the large one asks about its changes, which go.
  await page.evaluate((id) => window.app.closeTab(id), other);
  await page.evaluate((id) => {
    void window.app.closeTab(id);
  }, large);
  await page.waitForSelector("#alert[open]");
  await page.click('#alert button[data-answer="1"]');
  await page.waitForFunction(
    (ids) =>
      ids.every(
        (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      ),
    [large, other],
    { timeout: 10_000 },
  );
}

/**
 * Editing as a user does it, with the right click and the menu of the canvas: a star
 * with a star-shaped hole, and a speck beside it as tracing leaves one; a right click
 * in the hole fills that hole, which undo takes back; one on the speck removes the
 * speck alone; Fill Holes fills what is left.
 */
export async function editSteps(page, app) {
  await recordMenus(app);
  const command = (name) => menuCommand(app, name);
  /** A star of five points about a centre; the other way round for a hole. */
  const star = (x, y, outer, inner, back) => {
    const points = Array.from({ length: 10 }, (_, at) => {
      const angle = ((at * 36 - 90) * Math.PI) / 180;
      const radius = at % 2 === 0 ? outer : inner;
      return `${(x + radius * Math.cos(angle)).toFixed(3)} ${(y + radius * Math.sin(angle)).toFixed(3)}`;
    });
    return `M${(back ? points.reverse() : points).join(" L")} Z`;
  };
  const d = `${star(100, 100, 40, 16, false)} ${star(100, 100, 20, 8, true)} M160 60 H162 V62 H160 Z`;
  const refused = await page.evaluate(async (d) => {
    const shown = await window.app.document();
    return window.app.edit("A star with a hole", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "star-ring",
          kind: "path",
          name: "Sample star",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d,
        },
      },
    ]);
  }, d);
  expect(!refused, `The star with a hole was refused: ${refused}.`);
  const parts = async () =>
    (
      (await page.evaluate(() => window.app.document())).objects["star-ring"]
        ?.d ?? ""
    ).match(/M/gi)?.length ?? 0;
  const partsBecome = async (count, what) => {
    let now = await parts();
    for (let tries = 0; tries < 50 && now !== count; tries += 1) {
      await page.waitForTimeout(100);
      now = await parts();
    }
    expect(
      now === count,
      `${what} left ${now} parts of the star, not ${count}.`,
    );
  };
  await command("select-all");
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.selected === "star-ring",
    null,
    { timeout: 5_000 },
  );
  await command("zoom-selection");
  await viewRests(page);
  /** Where a point of the artboard is on the page, as the canvas shows it now. */
  const onPage = (x, y) => pointOnPage(page, x, y);
  /** The labels of the menu that a right click at a point of the artboard opens. */
  const rightClick = async (x, y) => {
    const before = await app.evaluate(() => globalThis.recordedMenus.length);
    const [left, top] = await onPage(x, y);
    await page.mouse.click(left, top, { button: "right" });
    for (
      let tries = 0;
      tries < 50 &&
      (await app.evaluate(() => globalThis.recordedMenus.length)) === before;
      tries += 1
    ) {
      await page.waitForTimeout(100);
    }
    return app.evaluate(() =>
      (globalThis.recordedMenus.at(-1) ?? []).map((item) => item.label ?? "—"),
    );
  };
  const choose = (label) =>
    app.evaluate(
      (_electron, label) =>
        globalThis.recordedMenus
          .at(-1)
          .find((item) => item.label === label)
          .click(),
      label,
    );
  let labels = await rightClick(100, 100);
  expect(
    ["Fill This Hole", "Fill Holes", "Remove This Part"].every((label) =>
      labels.includes(label),
    ),
    `A right click in the hole of the star offers ${labels.join(", ")}.`,
  );
  await choose("Fill This Hole");
  await partsBecome(2, "Fill This Hole");
  await page.evaluate(() => window.app.undo());
  await partsBecome(3, "Undo of Fill This Hole");
  // On the solid part of the star, no hole is there to fill alone.
  labels = await rightClick(100, 70);
  expect(
    !labels.includes("Fill This Hole") && labels.includes("Fill Holes"),
    `A right click on the star itself offers ${labels.join(", ")}.`,
  );
  labels = await rightClick(161, 61);
  expect(
    labels.includes("Remove This Part"),
    `A right click on the speck offers ${labels.join(", ")}.`,
  );
  await choose("Remove This Part");
  await partsBecome(2, "Remove This Part");
  await command("fill-holes");
  await partsBecome(1, "Fill Holes");
  await checkpointSteps(page, command);
  await layerSteps(page);
}

/**
 * A checkpoint, as the user keeps one in the history panel: the star is kept, then
 * deleted; a click on the checkpoint brings it back as one step, which undo takes back.
 */
async function checkpointSteps(page, command) {
  await page.click('[data-panel="history"]');
  await page.click("#keep-checkpoint");
  await page.waitForSelector(
    '#history .checkpoint [data-checkpoint="Checkpoint 1"]',
    { timeout: 5_000 },
  );
  await command("select-all");
  await command("delete");
  const star = () =>
    page.evaluate(
      async () =>
        (await window.app.document()).objects["star-ring"] !== undefined,
    );
  const starBecomes = async (there, what) => {
    let now = await star();
    for (let tries = 0; tries < 50 && now !== there; tries += 1) {
      await page.waitForTimeout(100);
      now = await star();
    }
    expect(now === there, `${what} left the star ${now ? "there" : "gone"}.`);
  };
  await starBecomes(false, "Delete");
  await page.click('#history [data-checkpoint="Checkpoint 1"]');
  await starBecomes(true, "The checkpoint");
  // The newest step of the list goes back to the checkpoint.
  await page.waitForFunction(
    () =>
      document.querySelector('#history .step[aria-current="step"] .label')
        ?.textContent === "Back to Checkpoint 1",
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  await starBecomes(false, "Undo of the checkpoint");
  await page.evaluate(() => window.app.redo());
  await starBecomes(true, "Redo of the checkpoint");
}

/**
 * Layers that go: one added in the panel goes again by its bin; one that an agent made
 * goes by itself once the agent removes its last object, which undo brings back; and
 * remove_layer moves the objects of a layer onto the one below.
 */
async function layerSteps(page) {
  const layers = () =>
    page.evaluate(async () =>
      (await window.app.document()).layers.map((layer) => ({
        id: layer.id,
        name: layer.name,
        objects: layer.objects.length,
      })),
    );
  const layersBecome = async (count, what) => {
    let now = await layers();
    for (let tries = 0; tries < 50 && now.length !== count; tries += 1) {
      await page.waitForTimeout(100);
      now = await layers();
    }
    expect(
      now.length === count,
      `${what} left the layers ${JSON.stringify(now)}, not ${count}.`,
    );
    return now;
  };
  await page.click('[data-panel="layers"]');
  const start = await layers();
  await page.click("#add-layer");
  const added = (await layersBecome(start.length + 1, "Add Layer")).at(-1);
  await page.click(`#layers li[data-layer="${added.id}"] [data-act="remove"]`);
  await layersBecome(start.length, "The bin of the new layer");
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("End-to-end layers"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    return;
  }
  const client = await connected(url, allowed.token, "e2e-layers");
  try {
    const call = async (name, args) => {
      const result = await client.callTool({ name, arguments: args });
      const said = result.content?.[0]?.text ?? "";
      expect(!result.isError, `${name} failed: ${said}`);
      return JSON.parse(said);
    };
    const { id: layer } = await call("add_layer", {
      name: "Probe layer",
      process: "engrave-vector",
    });
    const { id: shape } = await call("add_shape", {
      kind: "rect",
      x: 10,
      y: 10,
      width: 20,
      height: 10,
      layer,
    });
    await layersBecome(start.length + 1, "add_layer");
    await call("remove_objects", { ids: [shape] });
    await layersBecome(start.length, "Removing the last object of its layer");
    await page.evaluate(() => window.app.undo());
    const back = await layersBecome(start.length + 1, "Undo");
    expect(
      back.at(-1)?.objects === 1,
      `Undo brought back ${JSON.stringify(back.at(-1))}.`,
    );
    const below = back.at(-2);
    const removed = await call("remove_layer", {
      id: "Probe layer",
      objects: "move",
    });
    const after = await layersBecome(start.length, "remove_layer");
    expect(
      removed.to === below.id && after.at(-1)?.objects === below.objects + 1,
      `remove_layer gave ${JSON.stringify(removed)} and left ${JSON.stringify(after)}.`,
    );
  } finally {
    await client.close();
  }
}

/**
 * A nesting that takes a while, as the user watches it: the chat's nest_objects lays
 * twenty parts by the degree beside the main process, and the window shows the ways
 * that it tries while it searches, counted and with the best rest, and stays
 * responsive; the one step comes at the end. The window's own Nest, with Turn parts
 * ticked and ended with Escape, moves nothing, and the box stays ticked.
 */
export async function nestLiveSteps(page, app) {
  const started = Date.now();
  const refused = await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer =
      shown.layers.find((each) => each.visible && !each.locked) ??
      shown.layers[0];
    const ell = (width, height, bar) =>
      `M0 0 L${width} 0 L${width} ${bar} L${bar} ${bar} L${bar} ${height} L0 ${height} Z`;
    const rectangle = (width, height) =>
      `M0 0 L${width} 0 L${width} ${height} L0 ${height} Z`;
    return window.app.edit("Parts to nest", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
      ...Array.from({ length: 20 }, (_, at) => ({
        type: "add-object",
        layer: layer.id,
        index: at,
        object: {
          id: `live-${at}`,
          kind: "path",
          name: `Sample ${at + 1}`,
          d:
            at % 2 ? ell(30 + at, 25 + at, 8) : rectangle(25 + 2 * at, 12 + at),
          transform: [1, 0, 0, 1, 3000 + at * 100, 3000],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
        },
      })),
    ]);
  });
  expect(!refused, `The parts to nest were refused: ${refused}.`);
  const ids = Array.from({ length: 20 }, (_, at) => `live-${at}`);
  await page.evaluate(async () => {
    globalThis.liveLooks = [];
    // A look comes as what it changes in the document that the window has.
    const base = (await window.app.document()).objects;
    const objectsOf = (look) => {
      if (look.document) {
        return look.document.objects;
      }
      const objects = { ...base, ...Object.fromEntries(look.patch.objects) };
      for (const id of look.patch.removed) {
        delete objects[id];
      }
      return objects;
    };
    window.app.onNestProgress((look) =>
      globalThis.liveLooks.push(
        look?.kind === "nesting"
          ? {
              tries: look.tries,
              of: look.of ?? 0,
              window: look.window === true,
              at: performance.now(),
              detail: document.querySelector("#nest-look .try")?.textContent,
              stop: !document.querySelector("#nest-look .nest-stop")?.hidden,
              laid: Object.values(objectsOf(look)).filter(
                (object) => object.transform[4] < 2000,
              ).length,
            }
          : null,
      ),
    );
  });
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("Live nesting"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url !== null) {
    const client = await connected(url, allowed.token, "e2e-live-nest");
    const asked = Date.now();
    const call = client.callTool({
      name: "nest_objects",
      arguments: { ids, turn: true },
    });
    await page.waitForFunction(
      () => globalThis.liveLooks.some((look) => look?.tries > 0),
      null,
      { timeout: 60_000 },
    );
    const firstSeen = Date.now() - asked;
    // While it searches, the window gets its answers at once, and the drawing is as
    // it was: the ways are previews, not steps.
    const before = Date.now();
    const unmoved = await page.evaluate(async (ids) => {
      const shown = await window.app.document();
      return ids.filter((id) => shown.objects[id].transform[4] >= 2000).length;
    }, ids);
    const answered = Date.now() - before;
    const searching = await page.evaluate(
      () => globalThis.liveLooks.at(-1) !== null,
    );
    const nested = await call;
    const took = Date.now() - asked;
    await client.close();
    expect(!nested.isError, `nest_objects failed: ${JSON.stringify(nested)}`);
    const made = JSON.parse(nested.content[0].text);
    await page.waitForFunction(() => globalThis.liveLooks.at(-1) === null);
    const looks = await page.evaluate(() => globalThis.liveLooks);
    const ways = looks.filter((look) => look && look.tries > 0);
    expect(
      ways.length >= 2 &&
        ways.every(
          (look, at) =>
            !look.window &&
            look.stop &&
            look.of >= look.tries &&
            look.laid > 0 &&
            /\d+ (of|von) \d+/.test(look.detail ?? "") &&
            (at === 0 || look.tries > (ways[at - 1]?.tries ?? 0)),
        ),
      `The window didn't follow the ways of the nesting: ${JSON.stringify(looks)}`,
    );
    expect(
      firstSeen < took - 200,
      `The first way showed only at the end: after ${firstSeen} of ${took} ms.`,
    );
    expect(
      !searching || (unmoved === 20 && answered < 1500),
      `While nesting, the window waited ${answered} ms and saw ${unmoved} parts unmoved.`,
    );
    const laid = await page.evaluate(async (ids) => {
      const shown = await window.app.document();
      return ids.filter((id) => shown.objects[id].transform[4] < 2000).length;
    }, ids);
    expect(
      made.left === 0 &&
        made.parts.length === 20 &&
        made.parts.every((part) => part.plate >= 1 && part.degrees >= 0) &&
        made.remnant?.percent > 0 &&
        laid === 20,
      `nest_objects laid ${JSON.stringify(made)}, ${laid} on the plates.`,
    );
    console.log(
      `Live nesting: ${ways.length} ways shown, the first after ${firstSeen} ms of ${took} ms; the window answered in ${answered} ms.`,
    );
    await page.evaluate(() => window.app.undo());
  }
  // The window's own Nest, as the user goes: all selected, Turn parts ticked, Nest,
  // then Escape: the parts stay where they were, and the box stays ticked.
  await page.evaluate(() => {
    globalThis.liveLooks = [];
  });
  await menuCommand(app, "select-all");
  await page.waitForFunction(
    () =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === 20,
  );
  await page.click('[data-panel="inspector"]');
  const turnBox = '#panel-inspector input[data-act="nest:turn"]';
  await page.click(turnBox);
  await page.click('#panel-inspector [data-act="nest"]');
  await page.waitForFunction(
    () => globalThis.liveLooks.some((look) => look?.tries > 0),
    null,
    { timeout: 60_000 },
  );
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => globalThis.liveLooks.at(-1) === null, null, {
    timeout: 10_000,
  });
  const kept = await page.evaluate(
    async ({ ids, turnBox }) => {
      const shown = await window.app.document();
      return {
        unmoved: ids.filter((id) => shown.objects[id].transform[4] >= 2000)
          .length,
        bar: document.querySelector("#nest-look")?.hidden,
        window: globalThis.liveLooks.some((look) => look?.window),
        ticked: document.querySelector(turnBox)?.checked,
      };
    },
    { ids, turnBox },
  );
  expect(
    kept.unmoved === 20 && kept.bar === true && kept.window && kept.ticked,
    `Escape didn't end the nesting of the window: ${JSON.stringify(kept)}`,
  );
  console.log(`Live nesting checked in ${Date.now() - started} ms.`);
}

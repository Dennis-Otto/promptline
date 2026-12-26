// The plates in the walk: their machines, names and laser modules, in the window and
// on the phone. test/e2e.mjs walks them.

import {
  callTool,
  coloursAt,
  expect,
  inkIn,
  mcpClient,
  menuCommand,
  pairPhone,
  runTemp,
  strayPointer,
  unpairPhone,
  until,
  viewRests,
} from "./e2e-help.mjs";
import { giveValues } from "./e2e-values.mjs";

/**
 * The modules of the X1: the settings choose the diode for engraving, and the drawing
 * on the X1 takes it at once with the values of its plywood for the diode, as one step
 * that undo takes back; the menu of a layer gives it a module of its own. Everything
 * is put back as it was.
 */
export async function laserModulesSteps(page) {
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const id = shown.layers[0].id;
    await window.app.edit("Engrave on the X1", [
      {
        type: "set-artboard",
        artboard: { ...shown.artboard, machine: "x1" },
      },
      {
        type: "update-layer",
        id,
        patch: { process: "engrave-vector", laser: undefined },
      },
      {
        type: "set-material",
        material: { id: "plywood-3", name: "Birch plywood 3 mm" },
      },
    ]);
    return { id, json: JSON.stringify(shown) };
  });
  const select = `#layers li.layer[data-layer="${before.id}"] select[data-act="module"]`;
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === "55@co2",
    select,
    { timeout: 5_000 },
  );
  await page.click('[data-command="settings"]');
  await page.waitForSelector("#setting-engraveModule");
  await page.selectOption("#setting-engraveModule", "20@blue");
  await page.waitForFunction(
    async (selector) => {
      const shown = await window.app.document();
      const laser = shown.layers[0].laser;
      return (
        document.querySelector(selector)?.value === "20@blue" &&
        laser?.power === 55 &&
        laser?.speed === 550 &&
        shown.layers[0].module === undefined
      );
    },
    select,
    { timeout: 5_000 },
  );
  const chosen = await page.evaluate(async () => ({
    settings: (await window.app.settings()).engraveModule,
    options: [
      ...document.querySelectorAll("#setting-engraveModule option"),
    ].map((option) => option.textContent),
  }));
  expect(
    chosen.settings === "20@blue" &&
      chosen.options.join(",") ===
        "CO₂ 55 W,Diode 20 W,Fiber 30 W,UV 5 W,MOPA 60 W",
    `The settings of the modules are ${JSON.stringify(chosen)}.`,
  );
  await page.click("#settings [data-close]");
  await page.waitForSelector("#settings", { state: "hidden" });
  // On the diode the row shows what xTool Studio shows for an area: the beam and the
  // lines per cm; the beam changes as one step.
  const row = `#layers li.layer[data-layer="${before.id}"] .laser`;
  const shown = await page.evaluate(
    (selector) => ({
      lines: document.querySelector(`${selector} [name="laser-lines"]`)?.value,
      beam: document.querySelector(`${selector} [name="laser-beam"]`)?.value,
    }),
    row,
  );
  expect(
    shown.lines === "140" && shown.beam === "swing",
    `The diode's row shows ${JSON.stringify(shown)}.`,
  );
  await page.evaluate((selector) => {
    const menu = document.querySelector(`${selector} [name="laser-beam"]`);
    menu.value = "vertical";
    menu.dispatchEvent(new Event("change", { bubbles: true }));
  }, row);
  await page.waitForFunction(
    async () =>
      (await window.app.document()).layers[0].laser?.beam === "vertical",
    null,
    { timeout: 5_000 },
  );
  // The menu of the layer: a module of its own, which the drawing keeps; the panel of
  // the layers may be closed, so the change comes as the menu sends it.
  await page.evaluate((selector) => {
    const menu = document.querySelector(selector);
    menu.value = "30@red";
    menu.dispatchEvent(new Event("change", { bubbles: true }));
  }, select);
  await page.waitForFunction(
    async () => (await window.app.document()).layers[0].module === "30@red",
    null,
    { timeout: 5_000 },
  );
  // Back: the layer's module, its beam, the step of the settings, the setting, the
  // drawing.
  await page.evaluate(async () => {
    await window.app.undo();
    await window.app.undo();
    await window.app.undo();
    await window.app.setSettings({ engraveModule: "55@co2" });
    await window.app.undo();
  });
  const after = await page.evaluate(async () =>
    JSON.stringify(await window.app.document()),
  );
  expect(
    after === before.json,
    "Undo didn't bring the drawing back from the laser modules.",
  );
}

/**
 * A plate on a machine of its own, and a plate on both sides, as the user makes them
 * in the inspector and as the agent makes them with its tools. The second plate goes
 * to the O1 and back to the X1 of the artboard; the first is engraved on both sides,
 * its back's plate shown, turned upside down, found by a frame, and one side again.
 * The agent does the same, and set_laser_modules names a layer whose module xTool
 * Studio recommends nothing for. The drawing is as it was after.
 */
export async function plateMachinesSteps(page) {
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const id = shown.layers[0].id;
    const refused = await window.app.edit("Two plates", [
      ...Object.keys(shown.objects).map((each) => ({
        type: "remove-object",
        id: each,
      })),
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      {
        type: "set-artboard",
        artboard: { width: 615, height: 320, machine: "x1" },
      },
      { type: "update-layer", id, patch: { process: "cut", visible: true } },
      {
        type: "set-material",
        material: { id: "plywood-3", name: "Birch plywood 3 mm" },
      },
      {
        type: "add-object",
        layer: id,
        index: 0,
        object: {
          id: "two-sided",
          kind: "rect",
          name: "Two sided",
          transform: [1, 0, 0, 1, 40, 30],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 60,
          height: 40,
          cornerRadius: 0,
        },
      },
      { type: "set-plates", plates: 2 },
    ]);
    return { refused, steps: (await window.app.history()).done.length };
  });
  expect(!before.refused, `The two plates were refused: ${before.refused}.`);
  const documentOf = () => page.evaluate(() => window.app.document());
  const waitFor = (test, what) =>
    page.waitForFunction(test, null, { timeout: 10_000 }).catch(async () => {
      throw new Error(
        `${what}: ${JSON.stringify(await documentOf()).slice(0, 600)}`,
      );
    });
  // The second plate shown, with nothing selected, the inspector offers its machines.
  await page.click('#plate-bar [data-plate="1"]');
  await page.waitForSelector(
    '#plate-bar [data-plate="1"][aria-pressed="true"]',
  );
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document.querySelector('#panel-inspector select[name="machine"]')
        ?.value === "plate-machine:x1",
    null,
    { timeout: 5_000 },
  );
  await page.selectOption(
    '#panel-inspector select[name="machine"]',
    "plate-machine:o1",
  );
  await waitFor(
    async () =>
      (await window.app.document()).plateMachines?.[1] === "o1" &&
      /O1/.test(
        document.querySelector('#plate-bar [data-plate="1"] span')
          ?.textContent ?? "",
      ),
    "The second plate didn't go to the O1",
  );
  // The inspector follows once the click is over.
  await waitFor(
    () =>
      /330 × 420 mm · xTool O1/.test(
        document.querySelector("#panel-inspector .inspect-head span")
          ?.textContent ?? "",
      ) &&
      document.querySelector('#panel-inspector [data-act="plate-back"]') ===
        null,
    "The inspector doesn't show the O1's plate",
  );
  // Like Plate 1 again: the artboard's machine.
  await page.selectOption(
    '#panel-inspector select[name="machine"]',
    "plate-machine:",
  );
  await waitFor(
    async () =>
      ((await window.app.document()).plateMachines ?? []).every(
        (machine) => machine === "",
      ),
    "The second plate didn't go back to the artboard's machine",
  );
  // The first plate on both sides: its back's plate comes after it and shows.
  await page.click('#plate-bar [data-plate="0"]');
  await page.waitForSelector(
    '#plate-bar [data-plate="0"][aria-pressed="true"]',
  );
  await page.click('#panel-inspector [data-act="plate-back"]');
  await waitFor(async () => {
    const shown = await window.app.document();
    return (
      shown.plates === 3 &&
      shown.plateBacks?.[0]?.plate === 1 &&
      (await window.app.plate()) === 1
    );
  }, "Both sides of the first plate didn't come");
  // The inspector follows once the click is over, here as well.
  await waitFor(
    () =>
      /back of plate 1|Rückseite von Platte 1/.test(
        document.querySelector("#panel-inspector .inspect-head span")
          ?.textContent ?? "",
      ),
    "The inspector doesn't show the back of the first plate",
  );
  const sides = await page.evaluate(() => ({
    bar: [...document.querySelectorAll("#plate-bar .plate span")].map(
      (each) => each.textContent,
    ),
    tags: [...document.querySelectorAll("#plate-tags .plate-tag")].map(
      (each) => each.textContent,
    ),
    head: document.querySelector("#panel-inspector .inspect-head span")
      ?.textContent,
  }));
  expect(
    /front|Vorderseite/.test(sides.bar[0] ?? "") &&
      /back|Rückseite/.test(sides.bar[1] ?? "") &&
      /front|Vorderseite/.test(sides.tags[0] ?? "") &&
      /back of plate 1|Rückseite von Platte 1/.test(sides.head ?? ""),
    `The two sides show as ${JSON.stringify(sides)}.`,
  );
  await page.click('#panel-inspector [data-act="plate-flip:upside-down"]');
  await waitFor(
    async () =>
      (await window.app.document()).plateBacks?.[0]?.flip === "upside-down",
    "The blank didn't turn upside down",
  );
  await page.waitForSelector('#panel-inspector [data-act="plate-align:frame"]');
  await page.click('#panel-inspector [data-act="plate-align:frame"]');
  await waitFor(
    async () =>
      (await window.app.document()).plateBacks?.[0]?.align === "frame",
    "The blank isn't found by a frame",
  );
  // The front makes the frame last, the back cuts the part turned over: the check
  // finds no engraving off the blank.
  await page.click('#panel-inspector [data-act="plate-one-side"]');
  await waitFor(async () => {
    const shown = await window.app.document();
    return shown.plates === 2 && shown.plateBacks === undefined;
  }, "One side only kept the back");
  // The agent does the same with its tools, and is refused where the window offers no
  // button.
  const client = await mcpClient(page, "e2e-plate-machines");
  if (!client) {
    console.log(
      "The agent's plates of their own machines go untested here: another Promptline holds the port.",
    );
  } else {
    const machine = await callTool(client, "set_plate_machine", {
      plate: 2,
      machine: "o1",
    });
    const listed = await callTool(client, "list_plates");
    expect(
      machine.changed === true &&
        listed.plates[1].machine === "o1" &&
        listed.plates[1].own === true &&
        listed.plates[1].width === 330,
      `set_plate_machine made ${JSON.stringify({ machine, listed })}.`,
    );
    const refused = await client.callTool({
      name: "set_plate_back",
      arguments: { plate: 2 },
    });
    expect(
      refused.isError === true,
      "set_plate_back turned over a plate on the O1.",
    );
    await callTool(client, "set_plate_machine", { plate: 2, machine: "" });
    const back = await callTool(client, "set_plate_back", {
      plate: 1,
      flip: "sideways",
      align: "jig",
    });
    expect(
      back.front === 1 &&
        back.back === 2 &&
        back.blank !== null &&
        back.turnedParts.length === 1,
      `set_plate_back made ${JSON.stringify(back)}.`,
    );
    await page.waitForFunction(
      () =>
        /back|Rückseite/.test(
          document.querySelector('#plate-bar [data-plate="1"] span')
            ?.textContent ?? "",
        ),
      null,
      { timeout: 5_000 },
    );
    const sided = await callTool(client, "list_plates");
    expect(
      sided.plates[0].side === "front" && sided.plates[1].side === "back",
      `list_plates lists ${JSON.stringify(sided.plates)}.`,
    );
    await callTool(client, "set_plate_back", { plate: 1, remove: true });
    // The fiber on plywood: xTool Studio recommends nothing for it.
    const modules = await callTool(client, "set_laser_modules", {
      cut: "30@red",
    });
    expect(
      modules.unsuited.length >= 1,
      `set_laser_modules named ${JSON.stringify(modules)}.`,
    );
    await page.evaluate(() => window.app.undo());
    await page.evaluate(() => window.app.setSettings({ cutModule: "55@co2" }));
    await client.close();
  }
  // Back to the drawing before the plates.
  const back = await page.evaluate(async (steps) => {
    for (
      let left = (await window.app.history()).done.length - (steps - 1);
      left > 0;
      left -= 1
    ) {
      await window.app.undo();
    }
    return (await window.app.document()).plates ?? 1;
  }, before.steps);
  expect(back === 1, `Undo left ${back} plates.`);
}

/**
 * The grid on every plate, as on the first: with all plates in view, the lines of the
 * grid show on the second plate as they do on the artboard, read from the pixels of
 * the window where they lie and beside them. Once they showed only on the first
 * plate.
 */
async function gridOnPlatesSteps(page) {
  const hidden =
    (await page.getAttribute("#toggle-grid", "aria-pressed")) === "false";
  if (hidden) {
    await page.click("#toggle-grid");
    await page.waitForSelector('#toggle-grid[aria-pressed="true"]');
    await viewRests(page);
  }
  try {
    // Where lines of the grid inside the first two plates cross rows from their top
    // to their bottom, in pixels of the screen: the line and a pixel to each side,
    // and four pixels left and right of it, where the sheet is bare.
    const samples = await page.evaluate(async () => {
      const shown = await window.app.document();
      const canvas = document.querySelector("#canvas");
      const frame = canvas.getBoundingClientRect();
      const [scale, offsetX, offsetY] = canvas.dataset.view
        .split(",")
        .map(Number);
      const ratio = window.devicePixelRatio;
      const round = (value) => Number(value.toPrecision(12));
      let minor = Number(document.querySelector("#grid-spacing")?.value);
      if (!(minor > 0)) {
        minor = 0.1;
        while (minor * scale < 6 && minor < 1000) {
          minor = round(minor * 10);
        }
      }
      const major = round(minor * 10);
      const strength = Math.min(1, Math.max(0, (minor * scale - 6) / 12));
      const { width, height } = shown.artboard;
      // The second plate lies a tenth of the width to the right, at least 20 mm.
      const across = Math.max(20, Math.round(width / 10 / 5) * 5);
      // The thick lines inside a plate or, where the zoom leaves none inside, the
      // thin ones where they show at least half as strong.
      const step = width > major ? major : strength >= 0.5 ? minor : width;
      const xs = [];
      for (let x = step; x < width - 1e-6 && xs.length < 4; x += step) {
        xs.push(x);
      }
      const shows = (element) =>
        element?.id === "canvas" || element?.id === "canvas-software";
      return [0, width + across].map((corner, plate) => {
        const rows = [];
        for (const x of xs) {
          const column = Math.round((offsetX + (corner + x) * scale) * ratio);
          for (let at = 1; at < 10; at += 1) {
            const row = Math.round(
              (offsetY + (height * at * scale) / 10) * ratio,
            );
            if (
              !shows(
                document.elementFromPoint(
                  frame.left + column / ratio,
                  frame.top + row / ratio,
                ),
              )
            ) {
              continue;
            }
            rows.push(
              [-1, 0, 1, -4, 4].map((shift) => [
                (column + shift + 0.5) / (frame.width * ratio),
                (row + 0.5) / (frame.height * ratio),
              ]),
            );
          }
        }
        return { plate: plate + 1, step, rows };
      });
    });
    const box = await page.locator("#canvas").boundingBox();
    const png = (await page.screenshot({ clip: box })).toString("base64");
    const found = [];
    for (const { plate, step, rows } of samples) {
      const colours = await coloursAt(page, png, rows.flat());
      const sums = colours.map(([red, green, blue]) => red + green + blue);
      let bare = 0;
      let lined = 0;
      for (let at = 0; at < rows.length; at += 1) {
        const [before, on, after, left, right] = sums.slice(at * 5, at * 5 + 5);
        // Bare sheet on both sides, and the line apart from it.
        if (Math.abs(left - right) <= 6) {
          bare += 1;
          const sheet = (left + right) / 2;
          if (
            Math.max(
              ...[before, on, after].map((sum) => Math.abs(sum - sheet)),
            ) > 12
          ) {
            lined += 1;
          }
        }
      }
      found.push({ plate, step, rows: rows.length, bare, lined });
    }
    expect(
      found.length === 2 &&
        found.every(({ bare, lined }) => bare >= 4 && lined >= bare / 2),
      `The grid doesn't show on every plate: ${JSON.stringify(found)}.`,
    );
  } finally {
    if (hidden) {
      await page.click("#toggle-grid");
    }
  }
}

/**
 * The names of the plates and a sketch on any plate, as a user meets them with three
 * plates: a double click on the second plate names it Eiche, which the bar and the
 * tag over the plate show beside its number, and Escape keeps the old name of
 * another; the sketch of the window offers each plate by its number and name, and a
 * plate chosen keeps the strokes drawn. The agent shows a plate by its name, as a
 * click does: the window marks it and glides to it. The paired phone shows the
 * numbers and the name over the plates, and its sketch starts on the plate that its
 * canvas shows and offers the others; a plate that the agent shows, the phone marks
 * and glides to as well.
 */
async function plateNamesSteps(page, app) {
  await page.dblclick('#plate-bar [data-plate="1"]');
  await page.waitForSelector('#plate-bar .plate-name[data-plate-name="1"]');
  await page.fill("#plate-bar .plate-name", "Eiche");
  await page.press("#plate-bar .plate-name", "Enter");
  await page.waitForFunction(
    () =>
      /^(Plate|Platte) 2 · Eiche$/.test(
        document.querySelector('#plate-bar [data-plate="1"] b')?.textContent ??
          "",
      ),
    null,
    { timeout: 5_000 },
  );
  const named = await page.evaluate(async () => ({
    names: (await window.app.document()).plateNames,
    tag: document.querySelector('#plate-tags [data-plate="1"]')?.textContent,
    first: document.querySelector('#plate-tags [data-plate="0"]')?.textContent,
  }));
  expect(
    JSON.stringify(named.names) === '["","Eiche"]' &&
      /^(Plate|Platte) 2 · Eiche$/.test(named.tag ?? "") &&
      /^(Plate|Platte) 1$/.test(named.first ?? ""),
    `Naming the second plate made ${JSON.stringify(named)}.`,
  );
  // Escape keeps the old name: the first plate stays without one.
  await page.dblclick('#plate-bar [data-plate="0"]');
  await page.waitForSelector('#plate-bar .plate-name[data-plate-name="0"]');
  await page.fill("#plate-bar .plate-name", "Buche");
  await page.press("#plate-bar .plate-name", "Escape");
  await page.waitForSelector('#plate-bar button[data-plate="0"]');
  expect(
    JSON.stringify(
      await page.evaluate(async () => (await window.app.document()).plateNames),
    ) === '["","Eiche"]',
    "Escape in the field of the name of a plate named it all the same.",
  );
  // The name over a plate: a click makes it the plate shown and the view stays, a
  // double click names it there. All plates in view first, their names with them.
  await menuCommand(app, "zoom-fit");
  await viewRests(page);
  await gridOnPlatesSteps(page);
  const shownBefore = await page.$eval(
    '#plate-bar button[aria-pressed="true"]',
    (button) => button.dataset.plate,
  );
  const other = shownBefore === "0" ? "1" : "0";
  const viewBefore = await page.$eval(
    `#plate-tags [data-plate="${other}"]`,
    (tag) => tag.style.left,
  );
  await page.click(`#plate-tags [data-plate="${other}"]`);
  await page.waitForSelector(
    `#plate-bar [data-plate="${other}"][aria-pressed="true"]`,
  );
  const tagShown = await page.$eval(
    `#plate-tags [data-plate="${other}"]`,
    (tag) => ({
      pressed: tag.getAttribute("aria-pressed"),
      left: tag.style.left,
    }),
  );
  expect(
    tagShown.pressed === "true" && tagShown.left === viewBefore,
    `A click on the name over plate ${Number(other) + 1} made ${JSON.stringify(tagShown)}, before at ${viewBefore}.`,
  );
  await page.dblclick('#plate-tags [data-plate="0"]');
  await page.waitForSelector('#plate-tags .plate-name[data-plate-name="0"]');
  await page.fill("#plate-tags .plate-name", "Buche");
  await page.press("#plate-tags .plate-name", "Enter");
  await page.waitForFunction(
    async () =>
      JSON.stringify((await window.app.document()).plateNames) ===
      '["Buche","Eiche"]',
    null,
    { timeout: 5_000 },
  );
  // An empty name takes it away again.
  await page.dblclick('#plate-tags [data-plate="0"]');
  await page.waitForSelector('#plate-tags .plate-name[data-plate-name="0"]');
  await page.fill("#plate-tags .plate-name", "");
  await page.press("#plate-tags .plate-name", "Enter");
  await page.waitForFunction(
    async () =>
      JSON.stringify((await window.app.document()).plateNames) ===
      '["","Eiche"]',
    null,
    { timeout: 5_000 },
  );
  await page.click(`#plate-tags [data-plate="${shownBefore}"]`);
  await page.waitForSelector(
    `#plate-bar [data-plate="${shownBefore}"][aria-pressed="true"]`,
  );
  // The sketch of the window: what the canvas shows, or any plate, by its name.
  await page.click('[data-panel="chat"]');
  await page.click(".composer .sketch");
  await page.waitForSelector("#sketch-sheet[open] [data-sketch-place]");
  const places = await page.$$eval(
    "#sketch-sheet [data-sketch-place] option",
    (options) => options.map((option) => [option.value, option.textContent]),
  );
  expect(
    places.length === 4 &&
      places[0][0] === "view" &&
      /^(Plate|Platte) 2 · Eiche$/.test(places[2][1]) &&
      places[3][0] === "2",
    `The sketch offers ${JSON.stringify(places)}.`,
  );
  const paper = await page.locator("#sketch-sheet .sketch-ink").boundingBox();
  await page.mouse.move(
    paper.x + paper.width * 0.3,
    paper.y + paper.height * 0.3,
  );
  await page.mouse.down();
  await page.mouse.move(
    paper.x + paper.width * 0.6,
    paper.y + paper.height * 0.6,
    {
      steps: 5,
    },
  );
  await strayPointer(page, "#sketch-sheet .sketch-ink");
  await page.mouse.up();
  // Neither another pointer nor the keys that redo elsewhere touch the stroke.
  await page.keyboard.press("ControlOrMeta+Shift+KeyZ");
  expect(
    (await inkIn(page, "#sketch-sheet .sketch-ink", [0.8, 0.8, 0.2, 0.2])) ===
      0 &&
      (await inkIn(page, "#sketch-sheet .sketch-ink", [0, 0, 0.7, 0.7])) > 20,
    "A second pointer drew into the stroke of the first, or Shift undid it.",
  );
  await page.selectOption("#sketch-sheet [data-sketch-place]", "1");
  // The paper takes the shape of the plate, and the stroke stays on it.
  await page.waitForFunction(
    () => {
      const ink = document.querySelector("#sketch-sheet .sketch-ink");
      const data = ink
        ?.getContext("2d")
        ?.getImageData(0, 0, ink.width, ink.height).data;
      let drawn = 0;
      for (let at = 3; at < (data?.length ?? 0); at += 4) {
        drawn += data[at] > 0 ? 1 : 0;
      }
      return drawn > 20;
    },
    null,
    { timeout: 5_000 },
  );
  expect(
    !(await page.isDisabled('#sketch-sheet [data-sketch="send"]')),
    "Choosing another plate for the sketch lost its stroke.",
  );
  await page.click('#sketch-sheet [data-sketch="cancel"]');
  await page.waitForSelector("#sketch-sheet:not([open])", {
    state: "attached",
  });
  const agent = await agentShowsPlateSteps(page, app, shownBefore);
  await agentViewSteps(page);
  const phone = await pairPhone(page, app);
  if (!phone) {
    await agent?.close();
    console.log(
      "The plates on the phone go untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests them.",
    );
    return;
  }
  try {
    await phone.click('[data-tab="canvas"]');
    await phone.waitForFunction(
      () => document.querySelectorAll("#canvas .plate-tag").length === 3,
      null,
      { timeout: 10_000 },
    );
    // The names are lines of the page over the drawing, whole, never cut short.
    const tags = await phone.$$eval("#canvas .plate-names .plate-tag", (each) =>
      each.map((tag) => ({
        text: tag.textContent,
        size: Number.parseFloat(getComputedStyle(tag).fontSize),
        high: tag.getBoundingClientRect().height,
        top: tag.getBoundingClientRect().top,
        cut: tag.scrollWidth > tag.clientWidth + 1,
      })),
    );
    const board = await phone.$eval("#canvas .artboard", (each) =>
      each.getBoundingClientRect(),
    );
    expect(
      /^(Plate|Platte) 1$/.test(tags[0].text) &&
        /^(Plate|Platte) 2 · Eiche$/.test(tags[1].text) &&
        tags.every(
          (tag) => tag.size > 0 && tag.high > 8 && tag.high < 40 && !tag.cut,
        ) &&
        tags[0].top >= board.top - 30 &&
        tags[0].top < board.top,
      `The phone names the plates ${JSON.stringify({ tags, top: board.top })}.`,
    );
    await phone.click('[data-tab="chat"]');
    await phone.click("#composer .sketch-open");
    await phone.waitForSelector("#sketch[open] [data-sketch-place]");
    const onPhone = await phone.$$eval(
      "#sketch [data-sketch-place] option",
      (options) => ({
        chosen: options.find((option) => option.selected)?.value,
        names: options.map((option) => option.textContent),
      }),
    );
    expect(
      onPhone.names.length === 3 &&
        /^(Plate|Platte) 2 · Eiche$/.test(onPhone.names[1]) &&
        onPhone.chosen === "1",
      `The sketch of the phone offers ${JSON.stringify(onPhone)}.`,
    );
    const pad = await phone.locator("#sketch .sketch-ink").boundingBox();
    await phone.mouse.move(pad.x + pad.width * 0.3, pad.y + pad.height * 0.3);
    await phone.mouse.down();
    await phone.mouse.move(pad.x + pad.width * 0.6, pad.y + pad.height * 0.6, {
      steps: 5,
    });
    await phone.mouse.up();
    await phone.selectOption("#sketch [data-sketch-place]", "2");
    await phone.waitForFunction(
      () =>
        document.querySelector("#sketch [data-sketch-place]")?.value === "2" &&
        !document.querySelector('#sketch [data-sketch="send"]')?.disabled,
      null,
      { timeout: 5_000 },
    );
    await phone.click('#sketch [data-sketch="cancel"]');
    if (agent) {
      await phoneFollowsPlateSteps(page, app, phone, agent, shownBefore);
    }
  } finally {
    await agent?.close();
    await unpairPhone(page, phone);
  }
}

/**
 * The agent shows a plate by its name, as the user's click on it does: the bar and
 * the name over the plate mark it, the main process knows it, list_plates says it,
 * and the view glides to it, the plate then filling the canvas; a plate that the
 * drawing doesn't take is refused with those that it does. The plate shown before
 * shows again after, with all the plates in view. Returns the client of the agent,
 * for the phone; null where another Promptline holds the port of the MCP server.
 */
async function agentShowsPlateSteps(page, app, shownBefore) {
  const client = await mcpClient(page, "e2e-show-plate");
  if (!client) {
    console.log(
      "The agent showing a plate goes untested here: another Promptline holds the port.",
    );
    return null;
  }
  const lefts = () =>
    page.$$eval("#plate-tags [data-plate]", (tags) =>
      tags.map((tag) => Number.parseFloat(tag.style.left)),
    );
  const apart = (places) => places[1] - places[0];
  const before = apart(await lefts());
  const shown = await callTool(client, "show_plate", { plate: "eiche" });
  expect(
    shown.plate === 2 && shown.name === "Eiche" && shown.plates === 3,
    `show_plate answered ${JSON.stringify(shown)}.`,
  );
  await page.waitForSelector(
    '#plate-bar [data-plate="1"][aria-pressed="true"]',
    { timeout: 5_000 },
  );
  await page.waitForSelector(
    '#plate-tags [data-plate="1"][aria-pressed="true"]',
    { timeout: 5_000 },
  );
  // The view goes there, and the plate fills the canvas: the plates lie further apart.
  await viewRests(page);
  const after = await lefts();
  const canvasBox = await page.locator("#canvas").boundingBox();
  const there = {
    main: await page.evaluate(() => window.app.plate()),
    listed: (await callTool(client, "list_plates")).shown,
    before,
    after: apart(after),
    left: after[1],
    canvas: [canvasBox.x, canvasBox.x + canvasBox.width],
  };
  expect(
    there.main === 1 &&
      there.listed === 2 &&
      there.after > there.before * 1.5 &&
      there.left >= there.canvas[0] &&
      there.left < there.canvas[1],
    `The window didn't glide to the plate that the agent showed: ${JSON.stringify(there)}.`,
  );
  const refused = await client.callTool({
    name: "show_plate",
    arguments: { plate: 9 },
  });
  const why = refused.content.find((each) => each.type === "text")?.text ?? "";
  expect(
    refused.isError && /There is no plate 9: the drawing takes 3/.test(why),
    `show_plate of a plate that the drawing lacks answered ${why}.`,
  );
  await showPlateAgain(page, app, client, shownBefore);
  return client;
}

/**
 * The agent sees the view and changes it as the user's clicks do, so the user
 * watches it: the grid of the status bar turns off and on again, the zoom of the
 * status bar follows, and a selection of the agent is the window's own, which a
 * hidden layer refuses. The view is as it was after.
 */
async function agentViewSteps(page) {
  const client = await mcpClient(page, "e2e-agent-view");
  if (!client) {
    console.log(
      "The agent's view goes untested here: another Promptline holds the port.",
    );
    return;
  }
  try {
    const before = await callTool(client, "get_view");
    expect(
      typeof before.zoom === "number" &&
        Array.isArray(before.selected) &&
        before.plate >= 1 &&
        before.visible.width > 0,
      `get_view answered ${JSON.stringify(before)}.`,
    );
    const pressed = () => page.getAttribute("#toggle-grid", "aria-pressed");
    const gridWas = await pressed();
    const turned = await callTool(client, "set_view", {
      grid: gridWas !== "true",
    });
    await page.waitForFunction(
      (was) =>
        document.querySelector("#toggle-grid")?.getAttribute("aria-pressed") !==
        was,
      gridWas,
      { timeout: 5_000 },
    );
    expect(
      turned.grid === (gridWas !== "true"),
      `set_view of the grid answered ${JSON.stringify(turned)}.`,
    );
    await callTool(client, "set_view", { grid: gridWas === "true" });
    expect(
      (await pressed()) === gridWas,
      "The grid didn't come back as the agent turned it on again.",
    );
    const zoomed = await callTool(client, "set_view", { zoom: "in" });
    await viewRests(page);
    const shownZoom = await page.inputValue("#zoom");
    expect(
      zoomed.zoom > before.zoom && shownZoom === String(zoomed.zoom),
      `The zoom of the agent, ${zoomed.zoom} %, isn't what the status bar shows: ${shownZoom}.`,
    );
    // A percent, as the user types it into the field of the status bar.
    const typedIn = await callTool(client, "set_view", { percent: 250 });
    await page.waitForFunction(
      () => document.querySelector("#zoom").value === "250",
      null,
      { timeout: 5_000 },
    );
    expect(
      typedIn.zoom === 250,
      `set_view of 250 % answered ${typedIn.zoom} %.`,
    );
    await callTool(client, "set_view", { zoom: "fit" });
    const all = await callTool(client, "select_objects", { all: true });
    const read = await callTool(client, "get_view");
    expect(
      all.selected.length > 0 &&
        JSON.stringify(read.selected) === JSON.stringify(all.selected),
      `The window didn't keep the agent's selection: ${JSON.stringify({ all: all.selected.length, read: read.selected.length })}.`,
    );
    await callTool(client, "select_objects", { none: true });
    expect(
      (await callTool(client, "get_view")).selected.length === 0,
      "The agent's empty selection left objects selected.",
    );
  } finally {
    await client.close();
  }
}

/** The plate shown before shows again, by the agent, with all the plates in view. */
async function showPlateAgain(page, app, client, shownBefore) {
  await callTool(client, "show_plate", { plate: Number(shownBefore) + 1 });
  await page.waitForSelector(
    `#plate-bar [data-plate="${shownBefore}"][aria-pressed="true"]`,
    { timeout: 5_000 },
  );
  await viewRests(page);
  await menuCommand(app, "zoom-fit");
  await viewRests(page);
}

/**
 * The phone follows a plate that the agent shows: it marks its name over the plate
 * and glides to it, the plate in the middle of its canvas.
 */
async function phoneFollowsPlateSteps(page, app, phone, agent, shownBefore) {
  await phone.click('[data-tab="canvas"]');
  await callTool(agent, "show_plate", { plate: 3 });
  await phone.waitForFunction(
    () =>
      /^(Plate|Platte) 3$/.test(
        document.querySelector('#canvas .plate-tag[aria-current="true"]')
          ?.textContent ?? "",
      ),
    null,
    { timeout: 10_000 },
  );
  const seen = () =>
    phone.evaluate(() => {
      const [x, , width] = (
        document.querySelector("#drawing")?.getAttribute("viewBox") ?? ""
      )
        .split(" ")
        .map(Number);
      const third = document.querySelectorAll("#canvas .artboard")[2];
      return {
        middle: x + width / 2,
        plate:
          Number(third?.getAttribute("x") ?? 0) +
          Number(third?.getAttribute("width") ?? 0) / 2,
      };
    });
  let view = await seen();
  await until(
    async () => {
      view = await seen();
      return Math.abs(view.middle - view.plate) < 1;
    },
    5_000,
    "the phone to glide to the plate that the agent showed",
  ).catch((error) => {
    throw new Error(`${error.message} It shows ${JSON.stringify(view)}.`);
  });
  await showPlateAgain(page, app, agent, shownBefore);
}

/**
 * The photo of the bed under any plate: one taken on the first plate, while the third
 * is shown, the sheet of the laser says lies under the first, and its button lays it
 * under the third as one step, with what the camera found on it; undo lays it back.
 * The photo goes again after, so that the nesting after it fills the whole plates.
 */
async function bedUnderPlateSteps(page, command) {
  const photoSrc = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 40;
    const context = canvas.getContext("2d");
    context.fillStyle = "rgb(190,150,100)";
    context.fillRect(0, 0, 40, 40);
    return canvas.toDataURL("image/png");
  });
  await page.evaluate(
    (src) =>
      window.app.edit("Photograph the bed", [
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: false,
            photo: {
              src,
              x: 0,
              y: 0,
              width: 40,
              height: 40,
              taken: "2026-12-10T12:00:00.000Z",
              camera: "far",
              thickness: 3,
            },
            zone: [
              [
                [5, 5],
                [35, 5],
                [35, 35],
                [5, 35],
              ],
            ],
          },
        },
      ]),
    photoSrc,
  );
  // The sheet anew, as it opens: the third plate is shown.
  await page.click('#laser-sheet [data-laser="close"]');
  await command("devices");
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
  await page.waitForSelector("#laser-sheet[open] .laser-plates .bed-elsewhere");
  const elsewhere = await page.textContent("#laser-sheet .bed-elsewhere");
  expect(
    /(plate|Platte) 1\./.test(elsewhere ?? "") &&
      /(Plate|Platte) 3/.test(elsewhere ?? ""),
    `The sheet says of the photo "${elsewhere}".`,
  );
  await page.click('#laser-sheet [data-laser="bed-here"]');
  await page.waitForFunction(
    async () => (await window.app.document()).bed?.plate === 2,
  );
  await page.waitForSelector("#laser-sheet .bed-elsewhere", {
    state: "detached",
  });
  const moved = await page.evaluate(async () => {
    const bed = (await window.app.document()).bed;
    return { zone: bed?.zone?.[0]?.[0], photo: bed?.photo?.x };
  });
  expect(
    JSON.stringify(moved) === JSON.stringify({ zone: [5, 5], photo: 0 }),
    `The photo moved its places on its plate: ${JSON.stringify(moved)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    async () => (await window.app.document()).bed?.plate === undefined,
  );
  // Choosing another plate in the bar of the plates lays the photo under it at once,
  // as one step, which undo takes back.
  await page.click('#laser-sheet [data-laser="close"]');
  await page.click('#plate-bar [data-plate="1"]');
  await page.waitForFunction(
    async () => (await window.app.document()).bed?.plate === 1,
  );
  const followed = await page.evaluate(async () => ({
    step: (await window.app.history()).done.at(-1)?.label,
    zone: (await window.app.document()).bed?.zone?.[0]?.[0],
  }));
  expect(
    followed.step === "Move the bed photo to plate 2" &&
      JSON.stringify(followed.zone) === JSON.stringify([5, 5]),
    `The photo followed the plate chosen: ${JSON.stringify(followed)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    async () => (await window.app.document()).bed?.plate === undefined,
  );
  await page.evaluate(() =>
    window.app.edit("Remove the bed photo", [{ type: "set-bed", bed: null }]),
  );
  // The third plate shown again and the sheet open, as the steps after expect them.
  await page.click('#plate-bar [data-plate="2"]');
  await page.waitForSelector(
    '#plate-bar [data-plate="2"][aria-pressed="true"]',
  );
  await command("devices");
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
  await page.waitForSelector('#laser-sheet[open] [data-laser="close"]');
}

/**
 * Several plates, as a user goes: three parts that each take a plate of their own lie
 * on the artboard; Nest lays the second and the third onto plates beside it; the bar
 * of the plates shows three, each with its part; a click shows the second; the sheet
 * of the laser says which plate it runs, and Next Plate opens the third in xTool
 * Studio, which isn't installed here, so the file it wrote says which plate went;
 * Save xTool Files saves a file for each plate; an empty plate added goes again; the
 * parts made smaller, Nest lays them all onto the first plate, and the plates that it
 * emptied go.
 */
export async function platesSteps(page, app) {
  const started = Date.now();
  const placed = await page.evaluate(async () => {
    const shown = await window.app.document();
    const width = Math.round(shown.artboard.width * 0.6);
    const height = Math.round(shown.artboard.height * 0.6);
    const refused = await window.app.edit("Parts for plates", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      // No material of a photo, which would keep the first plate to its zone.
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      ...[0, 1, 2].map((at) => ({
        type: "add-object",
        layer: shown.layers[0].id,
        index: at,
        object: {
          id: `part-${at}`,
          kind: "rect",
          name: `Part ${at + 1}`,
          transform: [1, 0, 0, 1, 10 + at * 5, 10 + at * 5],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width,
          height,
          cornerRadius: 0,
        },
      })),
    ]);
    return refused;
  });
  expect(!placed, `The parts for the plates were refused: ${placed}.`);
  const command = (name) => menuCommand(app, name);
  await command("select-all");
  await page.waitForFunction(
    () =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === 3,
  );
  // One plate: the bar offers only to add one.
  expect(
    (await page.$$("#plate-bar .plate")).length === 0 &&
      (await page.$$("#plate-bar [data-plate-add]")).length === 1,
    "The bar of the plates shows plates for a drawing of one.",
  );
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector [data-act="nest"]');
  await page.waitForFunction(
    () => document.querySelectorAll("#plate-bar .plate").length === 3,
    null,
    { timeout: 120_000 },
  );
  const plates = await page.evaluate(async () => ({
    plates: (await window.app.document()).plates,
    said: [...document.querySelectorAll("#plate-bar .plate span")].map(
      (each) => each.textContent,
    ),
    tags: document.querySelectorAll("#plate-tags .plate-tag").length,
  }));
  expect(
    plates.plates === 3 &&
      plates.tags === 3 &&
      plates.said.every((each) => /^1 /.test(each)),
    `Nesting onto plates made ${JSON.stringify(plates)}.`,
  );
  // A click shows the second plate, which xTool Studio then opens.
  await page.click('#plate-bar [data-plate="1"]');
  await page.waitForSelector(
    '#plate-bar [data-plate="1"][aria-pressed="true"]',
  );
  expect(
    (await page.evaluate(() => window.app.plate())) === 1,
    "The app didn't learn which plate the window shows.",
  );
  // In the narrowest window, beside the sidebar, the place of the pointer gives way to
  // the plates, which a click still chooses: their track would shrink to nothing under
  // the sidebar else.
  const windowKept = await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    const kept = {
      size: window.getContentSize(),
      maximized: window.isMaximized(),
    };
    window.unmaximize();
    window.setContentSize(900, kept.size[1]);
    return kept;
  });
  await page.waitForSelector("#statusbar[data-tight]");
  for (const plate of ["0", "1"]) {
    await page.click(`#plate-bar [data-plate="${plate}"]`);
    await page.waitForSelector(
      `#plate-bar [data-plate="${plate}"][aria-pressed="true"]`,
    );
  }
  await app.evaluate(({ BrowserWindow }, kept) => {
    const window = BrowserWindow.getAllWindows()[0];
    window.setContentSize(kept.size[0], kept.size[1]);
    if (kept.maximized) {
      window.maximize();
    }
  }, windowKept);
  await giveValues(page);
  // xTool Studio is nowhere, so that no real one opens; the file it would open stays.
  await app.evaluate(() => {
    globalThis.platesKept = {
      LOCALAPPDATA: process.env.LOCALAPPDATA,
      ProgramFiles: process.env.ProgramFiles,
      "ProgramFiles(x86)": process.env["ProgramFiles(x86)"],
    };
    for (const name of Object.keys(globalThis.platesKept)) {
      process.env[name] = "/promptline-e2e-nowhere";
    }
  });
  // No laser is paired here: the sheet searches for one first, and Back shows the plates.
  await command("devices");
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
  await page.waitForSelector("#laser-sheet[open] .laser-plates");
  const laserSaid = await page.textContent("#laser-sheet .laser-plates");
  expect(
    /2 (of|von) 3/.test(laserSaid),
    `The sheet of the laser says "${laserSaid}".`,
  );
  // A project without a file is saved first, where the user chooses, as the file for
  // xTool Studio goes beside it; one with a file asks nothing.
  const besideFolder = await app.evaluate(({ dialog }) => {
    const folder = process
      .getBuiltinModule("node:fs")
      .mkdtempSync(
        process
          .getBuiltinModule("node:path")
          .join(
            process.getBuiltinModule("node:os").tmpdir(),
            "promptline-e2e-beside-",
          ),
      );
    globalThis.besideKept = dialog.showSaveDialog;
    globalThis.besideAsked = [];
    // With a window, the dialog takes it first and its options after it.
    dialog.showSaveDialog = async (...given) => {
      globalThis.besideAsked.push(given.at(-1)?.title);
      return {
        canceled: false,
        filePath: process
          .getBuiltinModule("node:path")
          .join(folder, "Plates.promptline"),
      };
    };
    return folder;
  });
  await page.click('#laser-sheet [data-laser="plate-next"]');
  await page.waitForSelector(
    '#plate-bar [data-plate="2"][aria-pressed="true"]',
  );
  await page.waitForSelector("#alert[open]");
  const failed = await page.textContent("#alert-title");
  expect(
    /xTool Studio/.test(failed ?? ""),
    `Opening the plate without xTool Studio says "${failed}".`,
  );
  await page.click("#alert .alert-buttons button");
  await page.waitForSelector("#alert[open]", { state: "detached" });
  const recentFolders = (
    await page.evaluate(() => window.app.recentFiles())
  ).map((each) => each.file);
  // The files for xTool Studio new since the step began, beside the project saved and
  // beside each recent project of this run, in its own temp folder: never in a folder
  // where runs started at the same time put theirs, such as the system's temp folder.
  const { wentOut, asked } = await app.evaluate(
    ({ dialog }, { since, folder, projects, own }) => {
      const fs = process.getBuiltinModule("node:fs");
      const path = process.getBuiltinModule("node:path");
      dialog.showSaveDialog = globalThis.besideKept;
      const ours = (each) => {
        const relative = path.relative(own, each);
        return !relative.startsWith("..") && !path.isAbsolute(relative);
      };
      const folders = [
        ...new Set([folder, ...projects.map((file) => path.dirname(file))]),
      ].filter(ours);
      return {
        wentOut: folders.flatMap((each) =>
          fs
            .readdirSync(each)
            .filter(
              (name) =>
                name.endsWith(".xs") &&
                fs.statSync(path.join(each, name)).mtimeMs >= since,
            ),
        ),
        asked: globalThis.besideAsked,
      };
    },
    {
      since: started,
      folder: besideFolder,
      projects: recentFolders,
      own: runTemp,
    },
  );
  expect(
    asked.every((title) => /xTool Studio/.test(title ?? "")),
    `The save before xTool Studio asked ${JSON.stringify(asked)}.`,
  );
  expect(
    wentOut.length === 1 && /3 (of|von) 3\.xs$/.test(wentOut[0]),
    `Next Plate opened ${JSON.stringify(wentOut)} beside the project.`,
  );
  expect(
    await page.isDisabled('#laser-sheet [data-laser="plate-next"]'),
    "Next Plate goes on past the last plate.",
  );
  await bedUnderPlateSteps(page, command);
  await page.click('#laser-sheet [data-laser="close"]');
  await app.evaluate(() => {
    for (const [name, value] of Object.entries(globalThis.platesKept)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  });
  // A file of xTool Studio for each plate, in the folder chosen.
  const platesFolder = await app.evaluate(({ dialog, shell }) => {
    const fs = process.getBuiltinModule("node:fs");
    const folder = fs.mkdtempSync(
      process
        .getBuiltinModule("node:path")
        .join(
          process.getBuiltinModule("node:os").tmpdir(),
          "promptline-e2e-plates-",
        ),
    );
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [folder],
    });
    shell.showItemInFolder = () => {};
    return folder;
  });
  await page.evaluate(() => window.app.project("save-xtool"));
  const platesFiles = await app.evaluate(
    (_electron, folder) =>
      process.getBuiltinModule("node:fs").readdirSync(folder).sort(),
    platesFolder,
  );
  expect(
    platesFiles.length === 3 &&
      platesFiles.every((name) => /[123] (of|von) 3\.xs$/.test(name)),
    `Save xTool Files saved ${JSON.stringify(platesFiles)}.`,
  );
  // An empty plate added, and taken away again.
  await page.click("#plate-bar [data-plate-add]");
  await page.waitForSelector('#plate-bar [data-plate-remove="3"]');
  await page.click('#plate-bar [data-plate-remove="3"]');
  await page.waitForFunction(
    () => document.querySelectorAll("#plate-bar .plate").length === 3,
  );
  // Smaller, the parts all fit onto the first plate: nested again, they go there, and
  // the plates that the nesting emptied go with them.
  const shrunk = await page.evaluate(async () => {
    const shown = await window.app.document();
    return window.app.edit(
      "Smaller parts",
      Object.keys(shown.objects).map((id) => ({
        type: "update-object",
        id,
        patch: {
          width: Math.round(shown.artboard.width * 0.3),
          height: Math.round(shown.artboard.height * 0.3),
        },
      })),
    );
  });
  expect(!shrunk, `The smaller parts were refused: ${shrunk}.`);
  await command("select-all");
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector [data-act="nest"]');
  // The button says so once the nesting ended, as the inspector draws anew.
  await page
    .waitForFunction(
      () =>
        document.querySelectorAll("#plate-bar .plate").length === 0 &&
        /one plate|eine Platte/.test(
          document
            .querySelector('#panel-inspector [data-act="nest"]')
            ?.getAttribute("title") ?? "",
        ),
      null,
      { timeout: 120_000 },
    )
    .catch(() => {});
  const together = await page.evaluate(async () => ({
    plates: (await window.app.document()).plates ?? 1,
    said: document
      .querySelector('#panel-inspector [data-act="nest"]')
      ?.getAttribute("title"),
  }));
  expect(
    together.plates === 1 && /one plate|eine Platte/.test(together.said ?? ""),
    `Nesting the smaller parts made ${JSON.stringify(together)}.`,
  );
  // Undo brings the three plates back, as what follows has them.
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelectorAll("#plate-bar .plate").length === 3,
  );
  await plateNamesSteps(page, app);
  // Many plates scroll in their track, by the arrows at its ends and by the wheel, and
  // the rest of the status bar keeps its size: the shield of the check shrank to
  // nothing once.
  await page.evaluate(() =>
    window.app.edit("Many plates", [{ type: "set-plates", plates: 30 }]),
  );
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#plate-bar .plate").length === 30 &&
      document.querySelector("#plate-bar")?.hasAttribute("data-more"),
    null,
    { timeout: 5_000 },
  );
  const shieldWidth = await page.$eval(
    "#check svg",
    (svg) => svg.getBoundingClientRect().width,
  );
  expect(
    shieldWidth >= 12,
    `With 30 plates the shield of the check is ${shieldWidth} px wide.`,
  );
  const trackAt = () =>
    page.$eval("#plate-bar .plate-track", (track) => track.scrollLeft);
  await page.$eval("#plate-bar .plate-track", (track) => {
    track.scrollLeft = 0;
  });
  await page.waitForSelector('#plate-bar [data-plate-scroll="-1"]:disabled');
  await page.click('#plate-bar [data-plate-scroll="1"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#plate-bar .plate-track").scrollLeft > 50 &&
      !document.querySelector('#plate-bar [data-plate-scroll="-1"]').disabled,
    null,
    { timeout: 5_000 },
  );
  const beforeWheel = await trackAt();
  await page.hover("#plate-bar .plate-track");
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(
    (before) =>
      document.querySelector("#plate-bar .plate-track").scrollLeft > before,
    beforeWheel,
    { timeout: 5_000 },
  );
  // The arrow keys show the next plate, and the focus stays on the plate shown.
  await page.click('#plate-bar [data-plate="1"]');
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(
    () =>
      document.querySelector('#plate-bar [aria-pressed="true"]')?.dataset
        .plate === "2" && document.activeElement?.dataset.plate === "2",
    null,
    { timeout: 5_000 },
  );
  // The arrow key moved none of the objects selected: undo takes back the plates. It
  // nudged the selection too once.
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelectorAll("#plate-bar .plate").length === 3,
  );
  // The drawing of one plate again for what follows.
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Clear the plates", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      { type: "set-plates", plates: 1 },
    ]);
  });
  await page.waitForFunction(
    () => document.querySelectorAll("#plate-bar .plate").length === 0,
  );
}

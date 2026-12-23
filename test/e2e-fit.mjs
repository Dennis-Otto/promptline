// What makes the parts of a kit fit the board on the bed, walked as the user does: the
// slots brought to it from the check and from their sheet, the space that a nesting
// keeps, and the kerf measured for one laser module. test/e2e.mjs runs these steps with
// its own helpers; with PROMPTLINE_E2E_STILLS set to a folder, they leave pictures there.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { slotFeatures } from "../src/shared/document/keep-slots.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { assembleParts, withAssembled } from "../src/shared/solid/assemble.ts";
import { solidParts } from "../src/shared/solid/parts.ts";

/** Two cards that cross, each with a slot so wide from its middle, half as deep as it is high. */
function cards(layer, width) {
  const [left, right] = [50 - width / 2, 50 + width / 2];
  return [
    ["card-a", `M0 0 H${left} V30 H${right} V0 H100 V60 H0 Z`, 20],
    ["card-b", `M0 0 H100 V60 H${right} V30 H${left} V60 H0 Z`, 100],
  ].map(([id, d, y]) => ({
    type: "add-object",
    layer,
    index: 0,
    object: {
      id,
      kind: "path",
      name: id,
      transform: [1, 0, 0, 1, 20, y],
      style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
      process: null,
      d,
    },
  }));
}

export async function fitSteps(page, app, { expect }) {
  const started = Date.now();
  const read = () => page.evaluate(() => window.app.document());
  const command = (name) =>
    app.evaluate(
      ({ BrowserWindow }, name) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send(
          "menu-command",
          name,
        ),
      name,
    );
  const out = process.env.PROMPTLINE_E2E_STILLS;
  const shoot = async (name) => {
    if (out) {
      mkdirSync(out, { recursive: true });
      await page.screenshot({ path: path.join(out, `fit-${name}.png`) });
    }
  };
  /** The widths of the slots of a card once both are so wide, in mm. */
  const slotsBecome = async (width) =>
    page.waitForFunction(
      async (width) => {
        const shown = await window.app.document();
        const right = 50 + width / 2;
        return ["card-a", "card-b"].every((id) =>
          shown.objects[id]?.d.includes(String(right)),
        );
      },
      width,
      { timeout: 10_000 },
    );

  // 1. A kit drawn for plywood of 3.7 mm put together of 3 mm: the check names its two
  // slots, and its button brings both to the board.
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Empty for the kit", [
      { type: "set-assembly", assembly: null },
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      { type: "set-artboard", artboard: { width: 300, height: 200 } },
      {
        type: "add-layer",
        index: shown.layers.length,
        layer: {
          id: "kit-cuts",
          name: "Kit",
          visible: true,
          locked: false,
          process: "cut",
          kerf: 0.15,
          objects: [],
        },
      },
    ]);
  });
  const kit = cards("kit-cuts", 3.7);
  const alone = applyAll(createDocument({ width: 300, height: 200 }), [
    {
      type: "add-layer",
      index: 0,
      layer: {
        id: "kit-cuts",
        name: "Kit",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
    },
    ...kit,
  ]).document;
  const assembly = withAssembled(
    undefined,
    assembleParts(alone, solidParts(alone), 3),
    3,
  );
  await page.evaluate(
    ([kit, assembly]) =>
      window.app.edit("The kit for a thicker board", [
        ...kit,
        { type: "set-assembly", assembly },
      ]),
    [kit, assembly],
  );
  await page.waitForFunction(
    () => document.querySelector("#check")?.className === "warning",
    null,
    { timeout: 20_000 },
  );
  await page.click("#check");
  const fix = '#check-list .fix:has-text("Bring Slots to 3 mm")';
  await page.waitForSelector(fix, { timeout: 20_000 });
  const said = await page.textContent("#check-list");
  expect(
    said.includes(
      "2 slots or gaps are 0.7 mm wider than the board or finger in them: the joint wobbles.",
    ),
    `The check says ${said}.`,
  );
  await shoot("check");
  await page.click(fix);
  await slotsBecome(3);
  await page.keyboard.press("Escape");

  // 2. The same kit for a board of 4 mm, from the sheet: it measured the slots of 3 mm,
  // and without a size only they change.
  await command("select-all");
  await page.waitForFunction(
    () =>
      document.querySelector("#canvas").dataset.selected?.split(" ").length ===
      2,
  );
  await command("keep-slots");
  await page.waitForSelector("#slots-sheet[open]");
  const from = await page.inputValue('#slots-form input[name="from"]');
  expect(from === "3", `The sheet measured slots of ${from} mm, not 3.`);
  await page.fill('#slots-form input[name="thickness"]', "4");
  await shoot("slots-sheet");
  await page.click('#slots-form button[type="submit"]');
  await page.waitForSelector("#slots-sheet[open]", { state: "detached" });
  await slotsBecome(4);
  const wide = slotFeatures((await read()).objects["card-a"].d, 4);
  expect(
    wide.length === 1 && Math.abs(wide[0].width - 4) < 0.01,
    `The slots for 4 mm are ${JSON.stringify(wide)}.`,
  );

  // 3. Nested with a gap less than the kerf needs, which the inspector says, then with
  // the gap typed.
  await page.click('[data-panel="inspector"]');
  const gap = '#panel-inspector input[name="nest-gap"]';
  await page.fill(gap, "0.1");
  await page.press(gap, "Enter");
  await page.waitForSelector("#panel-inspector .nest-least:not([hidden])");
  const least = await page.textContent("#panel-inspector .nest-least");
  expect(
    least ===
      "The parts lie 0.3 mm apart at least: the laser burns 0.15 mm away beside each.",
    `Below the gap the inspector says ${least}.`,
  );
  await shoot("nest-least");
  await page.fill(gap, "7");
  await page.press(gap, "Enter");
  await page.waitForSelector("#panel-inspector .nest-least", {
    state: "hidden",
  });
  const before = JSON.stringify((await read()).objects["card-a"].transform);
  await page.click('#panel-inspector [data-act="nest"]');
  await page.waitForFunction(
    async (before) =>
      JSON.stringify(
        (await window.app.document()).objects["card-a"].transform,
      ) !== before,
    before,
    { timeout: 60_000 },
  );
  const nested = (await read()).objects;
  const apart = Math.abs(
    nested["card-a"].transform[5] - nested["card-b"].transform[5],
  );
  const beside = Math.abs(
    nested["card-a"].transform[4] - nested["card-b"].transform[4],
  );
  expect(
    Math.max(apart - 60, beside - 100) >= 6.99,
    `The cards lie ${beside} and ${apart} mm from each other after a nesting 7 mm apart.`,
  );
  expect(
    (await page.inputValue(gap)) === "7",
    "The gap typed went with the nesting.",
  );
  await page.fill(gap, "2");
  await page.press(gap, "Enter");

  // 4. A kerf test cut by the diode: the slot that fits is kept for the diode alone, and
  // the sheet of the materials shows it there.
  await page.evaluate(() =>
    window.app.edit("Birch plywood", [
      {
        type: "set-material",
        material: { id: "plywood-3", name: "Birch plywood 3 mm" },
      },
    ]),
  );
  await page.click('#tools [data-command="add"]');
  await page.waitForSelector("#add-menu:not([hidden])");
  await page.click('#add-menu [data-add="kerf-test"]');
  await page.waitForSelector("#kerf-sheet[open]");
  await page.selectOption('#kerf-form [name="module"]', "20@blue");
  await shoot("kerf-sheet");
  await page.click('#kerf-form button[type="submit"]');
  await page.waitForSelector("#kerf-sheet", { state: "hidden" });
  const slot = '#panel-inspector [data-act="test:kerf:0.2"]';
  await page.waitForSelector(slot, { timeout: 10_000 });
  const hint = await page.textContent("#panel-inspector");
  expect(
    hint.includes("cut by the Diode 20 W"),
    `The inspector of the test says ${hint}.`,
  );
  await shoot("kerf-inspector");
  await page.click(slot);
  await page.waitForSelector(`${slot}[aria-pressed="true"]`, {
    timeout: 5_000,
  });
  const kept = await page.evaluate(
    async () =>
      (await window.app.materials()).materials.find(
        (each) => each.id === "plywood-3",
      )?.kerfs,
  );
  expect(
    kept?.["20@blue"] === 0.2 && kept?.["55@co2"] === undefined,
    `The library keeps the kerfs ${JSON.stringify(kept)}.`,
  );

  // 5. A box of the + menu makes up for the kerf of the CO2, which cuts it, on the layer
  // that cuts; once the diode cuts instead, a question brings it to the kerf measured.
  await command("finger-box");
  await page.waitForSelector("#box-sheet[open]");
  const starts = await page.inputValue('#box-form input[name="kerf"]');
  expect(
    starts === "0.15",
    `A box of plywood starts with a kerf of ${starts}.`,
  );
  await page.click('#box-form button[type="submit"]');
  await page.waitForSelector("#box-sheet", { state: "hidden" });
  const boxes = async () => {
    const { groups, layers, objects } = await read();
    // Groups of boxes of before may be left without a panel.
    const holds = (id) => (layer) =>
      layer.objects.some((each) => objects[each].group === id);
    const [id, box] = Object.entries(groups).find(
      ([id, group]) => group.box && layers.some(holds(id)),
    );
    const cuts = layers.find(holds(id));
    return { box: box.box.kerf, process: cuts.process, layer: cuts.kerf };
  };
  const fresh = await boxes();
  expect(
    fresh.box === 0.15 && fresh.process === "cut",
    `The box came as ${JSON.stringify(fresh)}.`,
  );
  await page.click('[data-command="settings"]');
  const module = '#settings-form select[name="cutModule"]';
  await page.selectOption(module, "20@blue");
  await page.waitForSelector("#alert[open]", { timeout: 10_000 });
  const question = await page.textContent("#alert");
  expect(
    question.includes("0.15 mm → 0.2 mm"),
    `After the diode was chosen, the question says ${question}.`,
  );
  await page.click("#alert button.default");
  await page.waitForFunction(
    async () =>
      Object.values((await window.app.document()).groups).some(
        (group) => group.box?.kerf === 0.2,
      ),
    null,
    { timeout: 10_000 },
  );
  const after = await boxes();
  expect(
    after.box === 0.2 && !(await page.isVisible("#alert")),
    `With the diode, the box and its layer have ${JSON.stringify(after)}.`,
  );
  await page.selectOption(module, "55@co2");
  await page.waitForFunction(
    async () => (await window.app.settings()).cutModule === "55@co2",
  );
  await page.keyboard.press("Escape");
  await page.waitForSelector("#settings", { state: "hidden" });

  await command("materials");
  await page.waitForSelector("#materials-sheet[open] .material-kerfs");
  await page.click('#materials-form [data-material="plywood-3"]');
  const field = '#materials-form input[name="kerf:20@blue"]';
  await page.waitForSelector(field);
  expect(
    (await page.inputValue(field)) === "0.2",
    "The sheet of the materials doesn't show the kerf of the diode.",
  );
  await shoot("materials");
  // Emptied, the diode takes the kerf of the material again.
  await page.fill(field, "");
  await page.press(field, "Tab");
  await page.waitForFunction(
    async () =>
      (await window.app.materials()).materials.find(
        (each) => each.id === "plywood-3",
      )?.kerfs === undefined,
    null,
    { timeout: 5_000 },
  );
  await page.click('#materials-form [data-materials-act="done"]');
  await page.waitForSelector("#materials-sheet", { state: "hidden" });
  console.log(`The fit of the parts walked in ${Date.now() - started} ms.`);
}

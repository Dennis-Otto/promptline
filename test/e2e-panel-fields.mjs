// The fields of the inspector and the layers under the hands of the user, while the
// drawing changes meanwhile: test/e2e.mjs runs these steps on an empty drawing with its own helpers.

const PLATE = "fields-plate";
const LID = "fields-lid";
const STAR = "fields-star";

/**
 * A width and a height typed one after the other with Tab between them, each over all of
 * its field; a width typed while a step of somebody else comes, which is taken whole and
 * once; a width typed for one plate, and the other one pressed on the canvas; a button of
 * the inspector pressed right after a value typed, which does what it says; two
 * parameters changed one after the other, each its own; and the power and the speed of a
 * layer typed with Tab between them, the speed while a step of somebody else comes.
 * Also a width refused, with why below it, and typed as a sum and in cm, and the stroke
 * of both plates at once; and that no field cuts off its number, in both languages.
 */
export async function panelFieldSteps(page, layers, { expect }) {
  const read = () => page.evaluate(() => window.app.document());
  /** Waits until the drawing passes a check, and gives it. */
  const until = async (check, what) => {
    const end = Date.now() + 5_000;
    for (;;) {
      const shown = await read();
      if (check(shown)) {
        return shown;
      }
      if (Date.now() > end) {
        const sizes = Object.values(shown.objects).map(
          ({ id, width, height, transform }) => ({
            id,
            width,
            height,
            transform,
          }),
        );
        throw new Error(
          `Timed out: ${what} The drawing has ${JSON.stringify({ sizes, parameters: shown.parameters })}.`,
        );
      }
      await page.waitForTimeout(50);
    }
  };
  const countSteps = () =>
    page.evaluate(async () => (await window.app.history()).done.length);
  /** Marks the fields as they are drawn now, so that `redrawn` knows the next ones. */
  const mark = () =>
    page.evaluate(() => {
      for (const field of document.querySelectorAll(
        "#panel-inspector input, #layers input",
      )) {
        field.dataset.before = "true";
      }
    });
  const redrawn = (name) =>
    page.waitForFunction(
      (name) => {
        const field = document.querySelector(
          `:is(#panel-inspector, #layers) input[name="${name}"]`,
        );
        return field !== null && field.dataset.before === undefined;
      },
      name,
      { timeout: 5_000 },
    );
  /** The field that has the focus: its name, its parameter, its value and what of it is selected. */
  const active = () =>
    page.evaluate(() => {
      const field = document.activeElement;
      return {
        name: field?.getAttribute("name"),
        parameter: field?.closest("[data-parameter]")?.dataset.parameter,
        value: field?.value,
        selected: field?.value?.slice(field.selectionStart, field.selectionEnd),
      };
    });
  /** Types over all of a field of a panel, which stays in it. */
  const typeOver = async (selector, words, panel = "#panel-inspector") => {
    await page.click(`${panel} ${selector}`);
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(words);
  };
  const width = 'input[name="width"]';
  const cut = (shown) => shown.layers.find((each) => each.id === layers.cut);

  // On the X1, whose layers have a power and a speed.
  const before = await read();
  await page.evaluate(
    async ({ layer, plate, lid }) => {
      const shown = await window.app.document();
      const rect = (id, name, x) => ({
        type: "add-object",
        layer,
        index: 0,
        object: {
          id,
          kind: "rect",
          name,
          transform: [1, 0, 0, 1, x, 20],
          style: { fill: "#cccccc", stroke: "#000000", strokeWidth: 0.2 },
          process: null,
          width: 40,
          height: 30,
          cornerRadius: 0,
        },
      });
      const parameter = (name, expression) => ({
        type: "set-parameter",
        name,
        parameter: { name, expression },
      });
      await window.app.edit("Two plates", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        {
          type: "set-artboard",
          artboard: { width: 615, height: 320, machine: "x1" },
        },
        rect(plate, "Plate", 20),
        rect(lid, "Lid", 160),
        parameter("first_edge", "5"),
        parameter("second_edge", "7"),
      ]);
    },
    { layer: layers.cut, plate: PLATE, lid: LID },
  );
  await until((shown) => shown.objects[LID], "the two plates to be there.");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("v");
  await page.keyboard.press("Shift+Digit1");
  await page.click('[data-panel="layers"]');
  await page.click(`#layers .node[data-object="${PLATE}"]`);
  await page.click('[data-panel="inspector"]');
  await page.waitForSelector(`#panel-inspector ${width}`);

  // Tab goes on to the height with all of it selected, also once the step of the width
  // drew the inspector anew.
  await typeOver(width, "60");
  await mark();
  await page.keyboard.press("Tab");
  await redrawn("height");
  const tabbed = await active();
  expect(
    tabbed.name === "height" && tabbed.selected === "30",
    `After Tab from the width, the focus is on ${JSON.stringify(tabbed)}.`,
  );
  await page.keyboard.type("50");
  await page.keyboard.press("Enter");
  await until(
    ({ objects }) =>
      objects[PLATE].width === 60 && objects[PLATE].height === 50,
    "a plate of 60 × 50 mm typed with Tab.",
  );

  // A step of somebody else after the first digit: the field keeps it, nothing is taken.
  await redrawn("width");
  const steps = await countSteps();
  await typeOver(width, "1");
  await mark();
  await page.evaluate(
    (id) =>
      window.app.edit("A step meanwhile", [
        { type: "update-object", id, patch: { name: "Lid of the box" } },
      ]),
    LID,
  );
  await redrawn("width");
  const half = await active();
  const between = await read();
  expect(
    half.name === "width" &&
      half.value === "1" &&
      between.objects[PLATE].width === 60,
    `A step while the width was typed left the field ${JSON.stringify(half)} and a plate of ${between.objects[PLATE].width} mm.`,
  );
  await page.keyboard.type("20");
  await page.keyboard.press("Enter");
  await until(
    ({ objects }) => objects[PLATE].width === 120,
    "a plate 120 mm wide, typed while a step came.",
  );
  expect(
    (await countSteps()) === steps + 2,
    `The width typed while a step came made ${(await countSteps()) - steps - 1} steps, not 1.`,
  );

  // The other plate pressed on the canvas: what was typed is of the plate before.
  await typeOver(width, "80");
  const box = await page.locator("#canvas").boundingBox();
  const [scale, left, top] = (
    await page.$eval("#canvas", (canvas) => canvas.dataset.view)
  )
    .split(",")
    .map(Number);
  await page.mouse.click(box.x + left + 180 * scale, box.y + top + 35 * scale);
  await page.waitForFunction(
    (id) => document.querySelector("#canvas").dataset.selected === id,
    LID,
    { timeout: 5_000 },
  );
  await until(
    ({ objects }) => objects[PLATE].width === 80 && objects[LID].width === 40,
    "the width typed for the plate on the plate, not on the lid pressed after it.",
  );

  // A button pressed right after a value typed: the step of the value comes between the
  // press and its end, and the button still does what it says.
  await page.waitForSelector(`#panel-inspector ${width}`);
  await typeOver(width, "55");
  const button = page.locator('#panel-inspector [data-act="align:left"]');
  await button.scrollIntoViewIfNeeded();
  const place = await button.boundingBox();
  await page.mouse.move(place.x + place.width / 2, place.y + place.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(150);
  await page.mouse.up();
  await until(
    ({ objects }) =>
      objects[LID].width === 55 && objects[LID].transform[4] === 0,
    "a lid 55 mm wide at the left edge, by a value typed and a button pressed after it.",
  );

  // A width that is none says why below its field, until a sum and a length in cm do.
  const refusal = "#panel-inspector .field-refused";
  await page.waitForSelector(`#panel-inspector ${width}`);
  await typeOver(width, "-5");
  await page.keyboard.press("Enter");
  await page.waitForSelector(refusal, { timeout: 5_000 });
  const why = await page.textContent(refusal);
  expect(
    why === (await page.getAttribute(`#panel-inspector ${width}`, "title")),
    `The line below the refused width says ${JSON.stringify(why)}.`,
  );
  for (const [typed, wide] of [
    ["90/2 + 5", 50],
    ["4.5 cm", 45],
  ]) {
    await typeOver(width, typed);
    await page.keyboard.press("Enter");
    await until(
      ({ objects }) => objects[LID].width === wide,
      `a lid ${wide} mm wide, typed as ${typed}.`,
    );
  }
  await page.waitForFunction(
    (selector) => document.querySelector(selector) === null,
    refusal,
    { timeout: 5_000 },
  );

  // Both plates at once: a stroke that differs says so, and one typed goes to both.
  await page.evaluate(
    (id) =>
      window.app.edit("A wider line", [
        {
          type: "update-object",
          id,
          patch: { style: { fill: null, stroke: "#000000", strokeWidth: 1 } },
        },
      ]),
    LID,
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ControlOrMeta+A");
  const stroke = '#panel-inspector input[name="strokeWidth"]';
  await page.waitForFunction(
    (selector) => {
      const field = document.querySelector(selector);
      return field?.value === "" && field.placeholder !== "";
    },
    stroke,
    { timeout: 5_000 },
  );
  await typeOver('input[name="strokeWidth"]', "0.3");
  await page.keyboard.press("Enter");
  await until(
    ({ objects }) =>
      [PLATE, LID].every((id) => objects[id].style.strokeWidth === 0.3) &&
      objects[LID].style.fill === null &&
      objects[PLATE].style.fill === "#cccccc",
    "a stroke of 0.3 mm around both plates, each with its own fill.",
  );

  // Two parameters, one after the other: each keeps what was typed into it.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  const field = (name) =>
    `[data-parameter="${name}"] input[name="parameter-expression"]`;
  await page.waitForSelector(`#panel-inspector ${field("second_edge")}`);
  await typeOver(field("first_edge"), "6");
  await mark();
  await page.click(`#panel-inspector ${field("second_edge")}`);
  await redrawn("parameter-expression");
  const second = await active();
  expect(
    second.parameter === "second_edge" && second.value === "7",
    `After the first parameter was changed, the focus is on ${JSON.stringify(second)}.`,
  );
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("9");
  await mark();
  await page.keyboard.press("Enter");
  await until(
    ({ parameters }) =>
      parameters.first_edge.expression === "6" &&
      parameters.second_edge.expression === "9",
    "the first parameter at 6 and the second at 9.",
  );
  await redrawn("parameter-expression");
  const entered = await active();
  expect(
    entered.parameter === "second_edge" && entered.value === "9",
    `After Enter in the second parameter, the focus is on ${JSON.stringify(entered)}.`,
  );

  // Another name for it goes into the formulas that have it, and Tab goes on to its value.
  await page.evaluate(() =>
    window.app.edit("A third edge", [
      {
        type: "set-parameter",
        name: "third_edge",
        parameter: { name: "third_edge", expression: "second_edge / 2" },
      },
    ]),
  );
  await page.waitForSelector(`#panel-inspector ${field("third_edge")}`);
  await page.click(
    '#panel-inspector [data-parameter="second_edge"] input[name="parameter-rename"]',
  );
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("rim");
  await mark();
  await page.keyboard.press("Tab");
  await until(
    ({ parameters }) =>
      !parameters.second_edge &&
      parameters.rim.expression === "9" &&
      parameters.third_edge.expression === "rim / 2",
    "the second parameter under the name rim, in the third as well.",
  );
  await redrawn("parameter-expression");
  const renamed = await active();
  expect(
    renamed.parameter === "rim" && renamed.value === "9",
    `After Tab out of the name of a parameter, the focus is on ${JSON.stringify(renamed)}.`,
  );

  // The laser of a layer: its power, Tab, its speed, whose field has the 100 mm/s that
  // came with the power and is ready to be typed over; and a step after its first digit
  // that adds an object, so that the count of the layer is drawn anew.
  await page.click('[data-panel="layers"]');
  const layer = `li.layer[data-layer="${layers.cut}"]`;
  await page.waitForSelector(`#layers ${layer} [name="laser-power"]`);
  await page.evaluate(
    (id) =>
      window.app.edit("A layer without a laser", [
        { type: "update-layer", id, patch: { laser: undefined } },
      ]),
    layers.cut,
  );
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === "",
    `#layers ${layer} [name="laser-power"]`,
    { timeout: 5_000 },
  );
  await typeOver(`${layer} [name="laser-power"]`, "60", "#layers");
  await mark();
  await page.keyboard.press("Tab");
  await redrawn("laser-speed");
  const speed = await active();
  expect(
    speed.name === "laser-speed" && speed.selected === speed.value,
    `After Tab from the power, the focus is on ${JSON.stringify(speed)}.`,
  );
  await page.keyboard.type("1");
  await mark();
  await page.evaluate(
    ({ layer, id }) =>
      window.app.edit("Another object meanwhile", [
        {
          type: "add-object",
          layer,
          index: 0,
          object: {
            id,
            kind: "ellipse",
            name: "Hole",
            transform: [1, 0, 0, 1, 40, 80],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.2 },
            process: null,
            radiusX: 3,
            radiusY: 3,
          },
        },
      ]),
    { layer: layers.cut, id: "fields-hole" },
  );
  await redrawn("laser-speed");
  const digit = await active();
  expect(
    digit.name === "laser-speed" && digit.value === "1",
    `A step while the speed was typed left ${JSON.stringify(digit)}.`,
  );
  await page.keyboard.type("20");
  await page.keyboard.press("Enter");
  await until(
    (shown) => cut(shown).laser?.power === 60 && cut(shown).laser.speed === 120,
    "the layer at 60 % and 120 mm/s, typed while a step came.",
  );
  await page.evaluate(() => document.activeElement?.blur());

  // Every number of the inspector shows whole, beside its name or below it, in both
  // languages: a radius of 20,25 mm stood there as 20,2.
  await page.evaluate(
    ({ layer, id }) =>
      window.app.edit("A star of 20.25 mm inside", [
        {
          type: "add-object",
          layer,
          index: 0,
          object: {
            id,
            kind: "path",
            name: "Star",
            transform: [1, 0, 0, 1, 340.55, 80.25],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.25 },
            process: null,
            d: "M0 -40.55 L20.25 0 L0 40.55 L-20.25 0 Z",
            generator: { type: "star", points: 5, outer: 40.55, inner: 20.25 },
          },
        },
      ]),
    { layer: layers.cut, id: STAR },
  );
  await page.click(`#layers .node[data-object="${STAR}"]`);
  await page.click('[data-panel="inspector"]');
  const { language, sidebarWidth } = await page.evaluate(() =>
    window.app.settings(),
  );
  for (const [spoken, point] of [
    ["de", ","],
    ["en", "."],
  ]) {
    await page.evaluate(
      (language) => window.app.setSettings({ language }),
      spoken,
    );
    await page.waitForFunction(
      (value) =>
        document.querySelector('#panel-inspector input[name="inner"]')
          ?.value === value,
      `20${point}25`,
      { timeout: 5_000 },
    );
    // Side by side while there is room for both: the widths where a name just fits.
    for (let wide = 300; wide <= 360; wide += 10) {
      await page.evaluate(
        (sidebarWidth) => window.app.setSettings({ sidebarWidth }),
        wide,
      );
      await page.waitForFunction(
        (wide) => document.querySelector("#sidebar").offsetWidth === wide,
        wide,
        { timeout: 5_000 },
      );
      const cutOff = await page.$$eval("#panel-inspector .field input", (all) =>
        all
          .filter(
            (input) =>
              input.checkVisibility() &&
              input.scrollWidth > input.clientWidth + 1,
          )
          .map((input) => `${input.name} ${input.value}`),
      );
      expect(
        cutOff.length === 0,
        `At ${wide} pixels, fields of the inspector cut off their number: ${cutOff.join(", ")}.`,
      );
    }
  }
  await page.evaluate(
    ({ language, sidebarWidth, id }) =>
      Promise.all([
        window.app.setSettings({ language, sidebarWidth }),
        window.app.edit("Without the star", [{ type: "remove-object", id }]),
      ]),
    { language, sidebarWidth, id: STAR },
  );

  await page.evaluate(
    ({ id, laser, artboard }) =>
      window.app.edit("Without the plates' laser and parameters", [
        { type: "update-layer", id, patch: { laser } },
        { type: "set-parameter", name: "first_edge", parameter: null },
        { type: "set-parameter", name: "second_edge", parameter: null },
        { type: "set-artboard", artboard },
      ]),
    { id: layers.cut, laser: cut(before).laser, artboard: before.artboard },
  );
}

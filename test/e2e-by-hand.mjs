// The first sign that somebody makes by hand: the start page gives way to the tool, the
// inspector says that the outline is engraved and has it cut, the check says what the
// machine will do and that no material is chosen, and a note says why something locked
// doesn't take a click. test/e2e.mjs calls it with an empty drawing.

/** Draws a sign in an empty drawing with two layers, one that engraves and one that cuts. */
export async function byHandSteps(page, { expect, pointOnPage, viewRests }) {
  const read = () => page.evaluate(() => window.app.document());
  const at = async (x, y) => pointOnPage(page, x, y);
  await page.evaluate(() => window.app.project("new-tab"));
  await page.waitForSelector("#start-page:not([hidden])");
  try {
    await page.click('[data-tool="rectangle"]');
    expect(
      await page.locator("#start-page").isHidden(),
      "The start page lies over the drawing while a tool is chosen.",
    );
    await page.keyboard.press("Shift+1");
    await viewRests(page);
    await page.mouse.move(...(await at(100, 100)));
    await page.mouse.down();
    await page.mouse.move(...(await at(300, 180)), { steps: 4 });
    await page.mouse.up();
    await page.waitForFunction(
      async () =>
        Object.keys((await window.app.document()).objects).length === 1,
    );
    // Somebody who draws an outline finds what the laser does with it, and has it cut.
    await page.click('[data-panel="inspector"]');
    const work = page.locator('#panel-inspector select[name="work"]');
    expect(
      (await work.inputValue()) === "engrave-vector" &&
        (await page
          .locator('#panel-inspector [data-act="work:material"]')
          .isVisible()),
      "The inspector doesn't say that the outline is engraved, without values.",
    );
    await work.selectOption("cut");
    await page.waitForFunction(async () => {
      const { layers, objects } = await window.app.document();
      const cut = layers.find((layer) => layer.process === "cut");
      return (
        cut.objects.length === 1 &&
        objects[cut.objects[0]].style.stroke === "#e03131"
      );
    });
    // The check says so too, and leads to the materials, whose list has the focus then.
    await page.click("#check");
    await page.waitForSelector("#check-list .job .process-cut");
    await page.click("#check-list [data-material]");
    await page.waitForFunction(() => document.activeElement?.id === "material");
    const material = await page.$eval(
      "#material",
      (list) => [...list.options].find((each) => each.value)?.value,
    );
    await page.selectOption("#material", material);
    await page.waitForFunction(
      async () =>
        (await window.app.document()).layers.find(
          (layer) => layer.process === "cut",
        ).laser !== undefined,
    );
    // A value that no laser takes says why beside its field, until it goes.
    const power = page.locator('#layers input[name="laser-power"]').first();
    const before = await power.inputValue();
    await power.fill("500");
    await power.press("Enter");
    await page.waitForSelector("#field-note:popover-open");
    await power.fill(before);
    await power.press("Enter");
    await page.waitForSelector("#field-note", { state: "detached" });
    // Locked, the sign says so where it is clicked, and the button of the note unlocks it.
    const [sign] = Object.keys((await read()).objects);
    await page.evaluate(
      (id) =>
        window.app.edit("Lock the sign", [
          { type: "update-object", id, patch: { locked: true } },
        ]),
      sign,
    );
    await page.waitForSelector('#layers .lock[aria-pressed="true"]');
    await page.click('[data-tool="select"]');
    // Its handles stay as long as it is selected, and don't scale it either.
    await page.mouse.click(...(await at(300, 100)));
    await page.click("#canvas-note .canvas-note-close");
    await page.locator("#canvas").press("Escape");
    await page.mouse.click(...(await at(300, 110)));
    await page.click("#canvas-note .canvas-note-action");
    await page.waitForFunction(
      async (id) => !(await window.app.document()).objects[id].locked,
      sign,
    );
    // Nothing new has a place on locked layers, which the note says as well.
    await page.evaluate(async () => {
      const { layers } = await window.app.document();
      await window.app.edit(
        "Lock the layers",
        layers.map(({ id }) => ({
          type: "update-layer",
          id,
          patch: { locked: true },
        })),
      );
    });
    await page.waitForSelector("#layers .layer.locked");
    await page.click('[data-tool="ellipse"]');
    await page.mouse.click(...(await at(400, 200)));
    await page.click("#canvas-note .canvas-note-action");
    await page.waitForFunction(async () =>
      (await window.app.document()).layers.some((layer) => !layer.locked),
    );
    // What is there to be cut comes onto the layer that cuts, by the search of commands too.
    await page.evaluate(async () => {
      const { layers } = await window.app.document();
      await window.app.edit(
        "Unlock the layers",
        layers.map(({ id }) => ({
          type: "update-layer",
          id,
          patch: { locked: false },
        })),
      );
    });
    await page.click('#tools [data-command="add"]');
    await page.waitForSelector("#add-menu:not([hidden])");
    await page.click('#add-menu [data-add="coaster"]');
    await page.waitForFunction(
      async () =>
        (await window.app.document()).layers.find(
          (layer) => layer.process === "cut",
        ).objects.length === 2,
    );
    // The keyboard goes through the tree of a layer: down to the next object, which it
    // selects, with Shift both, F2 names it, and nothing moves on the canvas meanwhile.
    await page.click('[data-panel="layers"]');
    const placed = JSON.stringify((await read()).objects[sign].transform);
    const tree = page.locator("#layers ul.tree:has(.node + .node)");
    await tree.locator('.node[tabindex="0"]').focus();
    await page.keyboard.press("Home");
    const first = await page.evaluate(
      () => document.activeElement.dataset.object,
    );
    await page.keyboard.press("ArrowDown");
    await page.waitForFunction(
      (before) =>
        document.activeElement.matches('.node[aria-selected="true"]') &&
        document.activeElement.dataset.object !== before,
      first,
    );
    await page.keyboard.press("Shift+ArrowUp");
    await page.waitForFunction(
      () =>
        document.querySelectorAll('#layers .node[aria-selected="true"]')
          .length === 2,
    );
    await page.keyboard.press("F2");
    await page.keyboard.type("Door");
    await page.keyboard.press("Enter");
    await page.waitForFunction(async () =>
      Object.values((await window.app.document()).objects).some(
        (object) => object.name === "Door",
      ),
    );
    expect(
      JSON.stringify((await read()).objects[sign].transform) === placed,
      "The arrows of the tree moved the sign on the canvas.",
    );
  } finally {
    await page.click('[data-tool="select"]');
    // Without its changes, which the sheet of the page asks about.
    await page.evaluate(() => {
      void window.app.project("close-tab");
    });
    await page.locator("#alert .alert-buttons button").first().click();
    await page.waitForSelector("#alert", { state: "hidden" });
  }
}

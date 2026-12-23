// What lies in the laser, asked on the start page of a new drawing: every layer has its
// values then, nothing is there to save, and a text written on the sheet reads at the
// zoom of the whole bed, in a small shape as large as it fits. test/e2e.mjs calls it.

export async function startMaterialSteps(
  page,
  { expect, pointOnPage, viewRests },
) {
  const read = () => page.evaluate(() => window.app.document());
  await page.evaluate(() => window.app.project("new-tab"));
  await page.waitForSelector("#start-page:not([hidden]) .start-material");
  try {
    const list = page.locator('#start-page select[name="start-material"]');
    const material = await list.evaluate(
      (list) =>
        [...list.options].find((each) => each.value.startsWith("plywood"))
          .value,
    );
    await list.selectOption(material);
    await page.waitForFunction(async () =>
      (await window.app.document()).layers.every((layer) => layer.laser),
    );
    const { material: chosen } = await read();
    const undo = (await page.evaluate(() => window.app.history())).done.length;
    expect(
      chosen.id === material &&
        undo === 0 &&
        (await page.locator("#start-page").isVisible()) &&
        !(await page.textContent("#title")).includes("—"),
      `The material of a new drawing came as ${JSON.stringify({ chosen, undo })}.`,
    );
    // The list of the layers has it too, and another machine asks for none.
    await page.waitForFunction(
      (id) => document.querySelector("#material").value === id,
      material,
    );
    await page.click('#start-page [data-start="blank"]');
    await page.keyboard.press("Shift+1");
    await viewRests(page);
    const write = async (x, y) => {
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.press("t");
      await page.mouse.click(...(await pointOnPage(page, x, y)));
      await page.waitForFunction(
        () => document.activeElement?.getAttribute("name") === "text",
      );
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      return Object.values((await read()).objects)
        .filter((object) => object.kind === "text")
        .at(-1);
    };
    const large = await write(300, 200);
    const layer = (await read()).layers.at(-1).id;
    await page.evaluate(
      (layer) =>
        window.app.edit("A tag", [
          {
            type: "add-object",
            layer,
            index: 0,
            object: {
              id: "tag",
              kind: "rect",
              name: "Tag",
              transform: [1, 0, 0, 1, 40, 40],
              style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
              process: null,
              width: 60,
              height: 25,
              cornerRadius: 3,
            },
          },
        ]),
      layer,
    );
    const small = await write(46, 48);
    expect(
      large.fontSize >= 15 && small.fontSize === 10,
      `New texts are ${large.fontSize} mm high on the bed and ${small.fontSize} mm on a tag.`,
    );
  } finally {
    // Without its changes, which the sheet of the page asks about.
    await page.evaluate(() => {
      void window.app.project("close-tab");
    });
    await page.locator("#alert .alert-buttons button").first().click();
    await page.waitForSelector("#alert", { state: "hidden" });
  }
}

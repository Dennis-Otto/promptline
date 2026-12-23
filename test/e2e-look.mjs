// The 3D view in the material of the design: of slate it is dark with its engravings
// light, of clear acrylic one sees through it, and without a material it is wood again.
// test/e2e.mjs calls it with the view of its five boxes open.

/** Chooses materials for the boxes and looks at an engraved lid and at a plain one. */
export async function lookSteps(page, { expect, sample, places }) {
  const choose = async (material) => {
    await page.evaluate(
      (material) =>
        window.app.edit("Another material", [
          { type: "set-material", material },
        ]),
      material,
    );
    // The pictures of the faces are made anew on the new sheet.
    await page.waitForFunction(() => {
      const state = document
        .querySelector("#model-sheet .model3d-stage")
        .model3d.state();
      return state.loading === 0;
    });
    await page.waitForTimeout(300);
    const [mark, plain] = await sample(places);
    return { mark, plain };
  };
  const bright = ([r, g, b]) => (r + g + b) / 3;
  const wood = await choose({ id: "plywood-3", name: "Birch plywood 3 mm" });
  const slate = await choose({ id: "slate", name: "Slate" });
  const acrylic = await choose({ id: "acrylic-3", name: "Acrylic 3 mm" });
  expect(
    bright(wood.mark) < bright(wood.plain) - 40 &&
      wood.plain[0] > wood.plain[2] + 25 &&
      bright(slate.plain) < 90 &&
      bright(slate.mark) > bright(slate.plain) + 60 &&
      Math.abs(acrylic.plain[0] - acrylic.plain[2]) < 35 &&
      bright(acrylic.plain) > 130 &&
      bright(acrylic.mark) > bright(acrylic.plain) + 15,
    `The boxes look so in 3D: ${JSON.stringify({ wood, slate, acrylic })}.`,
  );
  for (let step = 0; step < 3; step += 1) {
    await page.evaluate(() => window.app.undo());
  }
  await page.waitForFunction(
    () =>
      document.querySelector("#model-sheet .model3d-stage").model3d.state()
        .loading === 0,
  );
}

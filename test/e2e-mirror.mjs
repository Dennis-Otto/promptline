// A name for clear acrylic, engraved from behind, walked as the user does: the button over
// the chat turns it over, here on the computer and without the agent, and the answer names
// it; mirrored, it needs the button no more. test/e2e.mjs runs these steps with its own
// helpers.

export async function mirrorSteps(page, _app, { expect }) {
  const chip = '.quick-actions [data-quick="mirror"]';
  const across = () =>
    page.evaluate(
      async () =>
        (await window.app.document()).objects["e2e-name"].transform[0],
    );
  const steps = () =>
    page.evaluate(async () => (await window.app.history()).done.length);
  await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer = shown.layers.find((each) => each.visible && !each.locked);
    await window.app.edit("A name on acrylic alone", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "set-material",
        material: { id: "acrylic-3", name: "Acrylic 3 mm" },
      },
      {
        type: "add-object",
        layer: layer.id,
        index: 0,
        object: {
          id: "e2e-name",
          kind: "text",
          name: "Muster",
          transform: [1, 0, 0, 1, 30, 60],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: "engrave-vector",
          text: "Muster",
          fontFamily: "Inter",
          fontSize: 20,
          d: "M 0 0 L 60 0 L 60 20 L 0 20 Z",
        },
      },
    ]);
  });
  const before = await steps();
  await page.click('[data-panel="chat"]');
  await page.click(chip);
  await page.waitForFunction(
    async () =>
      (await window.app.document()).objects["e2e-name"].transform[0] < 0,
    null,
    { timeout: 20_000 },
  );
  await page.waitForFunction(
    () =>
      /^Mirrored side to side .*: Muster\.$/.test(
        [...document.querySelectorAll("#messages .message.agent")]
          .at(-1)
          ?.textContent.trim() ?? "",
      ),
    null,
    { timeout: 20_000 },
  );
  expect(
    (await steps()) === before + 1,
    `Mirroring took ${(await steps()) - before} steps.`,
  );
  await page.waitForSelector(chip, { state: "detached" });
  await page.evaluate(() => window.app.undo());
  expect((await across()) === 1, "The mirrored name didn't come back.");
}

// The power and speed of the layers of a drawing, for the steps that open it in xTool
// Studio: test/e2e.mjs runs those with its own helpers.

/**
 * Power and speed for every layer of the drawing shown that has none, as a material or
 * the user gives them: without, Promptline asks before the drawing goes to xTool Studio.
 */
export async function giveValues(page) {
  const refused = await page.evaluate(async () => {
    const { layers } = await window.app.document();
    return window.app.edit(
      "Power and speed",
      layers
        .filter((layer) => !layer.laser)
        .map(({ id }) => ({
          type: "update-layer",
          id,
          patch: { laser: { power: 60, speed: 12, passes: 1 } },
        })),
    );
  });
  if (refused) {
    throw new Error(`Power and speed for the layers were refused: ${refused}`);
  }
}

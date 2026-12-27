// A name for clear acrylic, engraved from behind, walked as the user does: typed into the
// chat, and then with the button over it, the name turns over here on the computer,
// without the agent, and the answer names it; mirrored, it needs the button no more.
// test/e2e.mjs runs these steps with its own helpers.

/** In the page: how often the chat has said that it mirrored the name. */
const said = () =>
  [...document.querySelectorAll("#messages .message.agent")].filter((each) =>
    /^Mirrored side to side .*: Muster\.$/.test(each.textContent.trim()),
  ).length;

export async function mirrorSteps(page, _app, { expect }) {
  const prompt = '.composer textarea[name="prompt"]';
  const chip = '.quick-actions [data-quick="mirror"]';
  const steps = () =>
    page.evaluate(async () => (await window.app.history()).done.length);
  const lies = (mirrored) =>
    page.waitForFunction(
      async (mirrored) =>
        (await window.app.document()).objects["e2e-name"].transform[0] < 0 ===
        mirrored,
      mirrored,
      { timeout: 20_000 },
    );
  /** The name turned over by one way of asking, in one step of the history, and back. */
  const mirrors = async (way, ask) => {
    const [before, answers] = [await steps(), await page.evaluate(said)];
    await ask();
    await lies(true);
    await page.waitForFunction(`(${said})() > ${answers}`, null, {
      timeout: 20_000,
    });
    const taken = (await steps()) - before;
    expect(taken === 1, `Mirroring ${way} took ${taken} steps.`);
    await page.waitForSelector(chip, { state: "detached" });
    await page.evaluate(() => window.app.undo());
    await lies(false);
  };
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
  await page.click('[data-panel="chat"]');
  // Typed first: the answers that the agent offered before stand in place of the buttons
  // until the user writes.
  await mirrors("by a message", async () => {
    await page.fill(prompt, "Mirror it");
    await page.press(prompt, "Enter");
  });
  await mirrors("by the button", () => page.click(chip));
}

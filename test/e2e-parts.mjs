// The window by the keyboard and as a screen reader hears it: test/e2e.mjs runs these
// steps with its own helpers.

/**
 * F6 goes from the canvas to the sidebar, the status bar, the title bar and the tools and
 * back, past every object, Shift+F6 the other way, and each part gives the keyboard back
 * to the control that had it; a tool that F6 reached keeps its keys. What the canvas is
 * for a screen reader, what the position of the pointer isn't, and that a download says
 * its stage once, not each of its megabytes, by the tree of accessibility of Chromium.
 */
export async function partsSteps(page, app, { expect }) {
  const at = () =>
    page.evaluate(() => {
      const on = document.activeElement;
      const part = on?.closest(
        "#titlebar, #tools, #canvas, #sidebar, #statusbar, #start-page",
      );
      return {
        part: part?.id ?? null,
        control:
          on?.dataset?.panel ?? on?.dataset?.tool ?? on?.id ?? on?.tagName,
      };
    });
  await page.keyboard.press("Escape");
  await page.focus("#canvas");
  // An empty drawing shows the start page over the canvas, a part as well.
  const started = await page.isVisible("#start-page");
  const parts = [
    "sidebar",
    "statusbar",
    "titlebar",
    "tools",
    ...(started ? ["start-page"] : []),
    "canvas",
  ];
  const round = [];
  for (const _part of parts) {
    await page.keyboard.press("F6");
    round.push((await at()).part);
  }
  expect(round.join() === parts.join(), `F6 went to ${round.join(", ")}.`);
  // The status bar keeps the control that had the keyboard there.
  await page.focus("#toggle-snap");
  await page.keyboard.press("Shift+F6");
  const back = await at();
  await page.keyboard.press("F6");
  const again = await at();
  expect(
    back.part === "sidebar" && again.control === "toggle-snap",
    `Shift+F6 went to ${JSON.stringify(back)}, and F6 back to ${JSON.stringify(again)}.`,
  );
  // The spacing of the grid as the language writes it.
  const spacings = await page.evaluate(() => ({
    german: document.documentElement.lang === "de",
    half: document.querySelector('#grid-spacing [value="0.5"]')?.textContent,
  }));
  expect(
    spacings.half === (spacings.german ? "0,5 mm" : "0.5 mm"),
    `The grid is offered at ${spacings.half}.`,
  );
  // An open sheet keeps the keyboard.
  await page.keyboard.press("F1");
  await page.waitForSelector("#shortcuts[open]");
  await page.keyboard.press("F6");
  const inSheet = await page.evaluate(
    () => document.activeElement?.closest("dialog")?.id ?? null,
  );
  expect(inSheet === "shortcuts", `F6 left the open sheet for ${inSheet}.`);
  await page.keyboard.press("Escape");
  await page.waitForSelector("#shortcuts", { state: "hidden" });
  await page.focus("#canvas");

  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send("Accessibility.getFullAXTree");
  await session.detach();
  const live = (node) =>
    node.properties?.find((each) => each.name === "live")?.value.value;
  const named = (name) => nodes.find((node) => node.name?.value === name);
  const canvas = named("Canvas") ?? named("Zeichenfläche");
  expect(
    canvas?.role.value === "application" &&
      /F6/.test(canvas.description?.value ?? ""),
    `The canvas is ${canvas?.role.value} with "${canvas?.description?.value}".`,
  );
  const spoken = nodes.filter(
    (node) =>
      node.role?.value === "status" && !["off", undefined].includes(live(node)),
  );
  const pointers = await page.evaluate(() =>
    ["cursor-x", "cursor-y", "size-tag"].map((id) =>
      document.querySelector(`#${id}`)?.getAttribute("aria-live"),
    ),
  );
  expect(
    pointers.every((each) => each === "off") && spoken.length < 8,
    `The page speaks by ${spoken.length} statuses; the pointer by ${pointers}.`,
  );

  // A model that downloads: its stage once, and what came of it at the end.
  const lines = () =>
    page.$$eval("#chat-status > *", (all) => all.map((one) => one.textContent));
  const look = (sent) =>
    app.evaluate(
      ({ BrowserWindow }, sent) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send(
          "depth-progress",
          sent,
        ),
      sent,
    );
  const before = (await lines()).length;
  for (let received = 1; received <= 9; received += 1) {
    await look({ kind: "download", received: received * 1e6, total: 9e6 });
  }
  await look({ kind: "failed", reason: "offline" });
  await page.waitForFunction(
    () => document.querySelector("#depth-look .depth-close")?.hidden === false,
    null,
    { timeout: 5_000 },
  );
  const said = (await lines()).slice(-2);
  expect(
    said.length === 2 &&
      !/MB/.test(said.join()) &&
      /: ./.test(said[1]) &&
      (await lines()).length <= before + 2,
    `A screen reader heard ${JSON.stringify(said)} of a download.`,
  );
  await page.click("#depth-look .depth-close");
  await page.waitForSelector("#depth-look", { state: "hidden" });
}

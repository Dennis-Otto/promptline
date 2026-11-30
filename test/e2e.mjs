// The end-to-end test of Promptline, which scripts/e2e-app.mjs runs once the app has
// opened its window and its page reaches nothing of Node: in the step App of
// scripts/check.sh, and with --installed in the checks of the installers. It gets the
// page of the first window and the app of Playwright.

/** Fails with what the page shows instead of what it should. */
function expect(ok, what) {
  if (!ok) {
    throw new Error(what);
  }
}

export default async function test(page) {
  // Diagnostics for the CI on Linux (not for merging): the messages and errors of the
  // page, the pointer events that reach the canvas, and its state, with the error.
  const seen = [];
  page.on("console", (message) =>
    seen.push(`${message.type()}: ${message.text()}`),
  );
  page.on("pageerror", (error) => seen.push(`pageerror: ${error.message}`));
  await page.evaluate(() => {
    window.pointerLog = [];
    for (const type of [
      "pointerdown",
      "pointermove",
      "pointerup",
      "pointercancel",
    ]) {
      document
        .querySelector("#canvas")
        ?.addEventListener(type, (event) =>
          window.pointerLog.push(
            `${type}@${Math.round(event.offsetX)},${Math.round(event.offsetY)}/${event.button}/${event.pointerId}`,
          ),
        );
    }
  });
  try {
    await steps(page);
  } catch (error) {
    const state = await page.evaluate(() => ({
      renderer: document.querySelector("#canvas")?.dataset.renderer,
      objects: document.querySelector("#canvas")?.dataset.objects,
      failure: document.body.dataset.failure,
      tool: document.querySelector("#canvas")?.dataset.activeTool,
      size: [innerWidth, innerHeight, devicePixelRatio],
      canvas: [
        document.querySelector("#canvas")?.width,
        document.querySelector("#canvas")?.height,
      ],
      count: document.querySelector("#layers .layer .count")?.textContent,
      pointers: window.pointerLog.slice(-12),
      focus: document.activeElement?.outerHTML.slice(0, 80),
    }));
    const lines = [
      error.message,
      `STATE ${JSON.stringify(state)}`,
      "SEEN",
      ...seen.slice(-20),
    ];
    throw new Error(lines.join(" ¦ "));
  }
}

async function steps(page) {
  // The canvas draws the welcome document with CanvasKit: 3 shapes, and 1 text that
  // waits for the text tool.
  // The canvas draws, or the page says why it couldn't.
  await page.waitForFunction(
    () =>
      document.querySelector("#canvas")?.dataset.objects !== undefined ||
      document.body.dataset.failure !== undefined,
    null,
    { timeout: 20_000 },
  );
  const failure = await page.evaluate(() => document.body.dataset.failure);
  if (failure !== undefined) {
    throw new Error(`The canvas didn't start: ${failure}`);
  }
  const drawn = await page.evaluate(() => ({
    ...document.querySelector("#canvas").dataset,
  }));
  expect(
    drawn.objects === "3" && drawn.skipped === "1",
    `The canvas drew ${JSON.stringify(drawn)}, not the 3 shapes and 1 text of the welcome document.`,
  );

  // The page reaches only the calls of window.app.
  const calls = await page.evaluate(() =>
    Object.keys(globalThis.app ?? {}).sort(),
  );
  expect(
    calls.join() ===
      "appearance,chat,document,edit,onChatEvent,onDocumentChanged,redo,undo",
    `The page reaches more than the calls of window.app: ${calls.join(", ")}`,
  );

  // The layers, from the top, and the icons of Lucide in place of their placeholders.
  const layers = await page.$$eval("#layers .layer .name", (names) =>
    names.map((name) => name.textContent),
  );
  expect(
    layers.join() === "Engrave,Cut",
    `The panel of the layers lists ${layers.join(", ")}`,
  );
  const placeholders = await page.$$eval(
    "i[data-lucide]",
    (icons) => icons.length,
  );
  expect(placeholders === 0, `${placeholders} icons were not drawn.`);

  // A key chooses its tool, and a tab its panel.
  await page.keyboard.press("r");
  const pressed = await page.getAttribute(
    'button[data-tool="rectangle"]',
    "aria-pressed",
  );
  expect(pressed === "true", "The key R didn't choose the rectangle.");
  await page.click('[data-panel="layers"]');
  expect(
    await page.isVisible("#panel-layers"),
    "The tab Layers didn't show the panel of the layers.",
  );

  // A drag with the rectangle draws one on the top layer, as a step that undo takes
  // back and redo applies again; the panel of the layers counts the objects.
  const count = () => page.textContent("#layers .layer .count");
  const before = Number(await count());
  const box = await page.locator("#canvas").boundingBox();
  const x = box.x + box.width * 0.3;
  const y = box.y + box.height * 0.55;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 30, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before + 1),
    { timeout: 5_000 },
  );
  const mod =
    (await page.evaluate(() => document.body.dataset.platform)) === "darwin"
      ? "Meta"
      : "Control";
  await page.keyboard.press(`${mod}+z`);
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before),
    { timeout: 5_000 },
  );
  await page.keyboard.press(`${mod}+Shift+z`);
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before + 1),
    { timeout: 5_000 },
  );
  const drawnAfter = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  expect(
    drawnAfter === "4",
    `The canvas drew ${drawnAfter} shapes after the rectangle by hand, not 4.`,
  );
}

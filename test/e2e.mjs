// The end-to-end test of Promptline, which scripts/e2e-app.mjs runs once the app has
// opened its window and its page reaches nothing of Node: in the step App of
// scripts/check.sh, and with --installed in the checks of the installers. It gets the
// page of the first window and the app of Playwright.

/** The canvas draws the welcome document with CanvasKit, and the page reaches only window.app.document. */
export default async function test(page) {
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
  if (drawn.objects !== "3" || drawn.skipped !== "1") {
    throw new Error(
      `The canvas drew ${JSON.stringify(drawn)}, not the 3 shapes and 1 text of the welcome document.`,
    );
  }
  const calls = await page.evaluate(() => Object.keys(globalThis.app ?? {}));
  if (calls.join() !== "document") {
    throw new Error(
      `The page reaches more than window.app.document: ${calls.join(", ")}`,
    );
  }
}

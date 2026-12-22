// The guided test of the devices: test/e2e.mjs runs these steps with its own helpers. No
// device is reached: stand-ins answer in place of the X1.
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Test My Devices… from the sheet of the devices: the panel lists the tests of the
 * devices chosen; the first opens its drawing in a tab of its own, runs the photo of the
 * bed by the window's own call, whose words go to the step, and passes; the measurement,
 * started from the panel and clicked on the canvas, still asks in the main process and
 * fails here, so that the sheet of the devices says so beside its button, and once it
 * passed, with the other test that hangs on it, shows no mark at all. The results lie in
 * the app's data, the report is on the clipboard without the address of the X1, the chat
 * reads what failed, and the guide goes on where it was after it was closed.
 */
export async function deviceTestSteps(
  page,
  app,
  { expect, mcpClient, callTool },
) {
  const before = await page.evaluate(() => window.app.tabs());
  const status = await page.evaluate(() => window.app.laser.status());
  // In the smallest window, whose start page lay over the guide and took its clicks.
  const windowKept = await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    const kept = {
      size: window.getContentSize(),
      maximized: window.isMaximized(),
    };
    window.unmaximize();
    window.setContentSize(...window.getMinimumSize());
    return kept;
  });
  const handle = (channel, value) =>
    app.evaluate(
      ({ ipcMain }, [channel, value]) => {
        globalThis.deviceTestAsked ??= [];
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, (_event, ...args) => {
          globalThis.deviceTestAsked.push([channel, args]);
          return value;
        });
      },
      [channel, value],
    );
  const shown = (selector, words) =>
    page.waitForFunction(
      ([selector, words]) =>
        document
          .querySelector(`#device-test ${selector}`)
          ?.textContent.includes(words),
      [selector, words],
      { timeout: 10_000 },
    );
  const press = (act) => page.click(`#device-test [data-device-test="${act}"]`);
  const kept = async () => {
    const folder = await app.evaluate(({ app }) => app.getPath("userData"));
    return JSON.parse(
      readFileSync(path.join(folder, "device-tests", "results.json"), "utf8"),
    );
  };
  try {
    await handle("laser-status", {
      paired: true,
      ip: "192.0.2.41",
      name: "X1 stand-in",
      serial: "STANDIN0041",
      busy: false,
    });
    await page.evaluate(() => window.app.project("new-tab"));
    await page.waitForSelector("#start-page:not([hidden])");
    await page.click('[data-command="laser"]');
    await page.click('#laser-sheet[open] [data-laser="test"]:not([disabled])');
    await page.waitForSelector("#device-test:not([hidden])");
    // Only the X1: the tests of the others leave the list.
    for (const device of ["c1", "o1"]) {
      await page.uncheck(`#device-test input[value="${device}"]`);
      await page.waitForFunction(
        (device) =>
          document.querySelector(`#device-test input[value="${device}"]`)
            ?.checked === false,
        device,
      );
    }
    const rows = await page.$$eval("#device-test .device-test-row", (each) =>
      each.map((row) => row.dataset.deviceTest),
    );
    expect(
      rows[0] === "show:x1-photo" &&
        rows.every((row) => row.startsWith("show:x1-")),
      `The tests of the X1 alone are ${rows.join()}.`,
    );
    const free = await page.evaluate(() => {
      const box = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      return box("#sidebar").left - box("#device-test").right;
    });
    expect(free >= 0, `The panel lies ${-free} px under the sidebar.`);

    // The first test, in a drawing of its own.
    await press("show:x1-photo");
    await shown("h2", "Photo of the bed");
    await press("start");
    await shown("h2", "Step 1 of 3");
    const tabs = await page.evaluate(() => window.app.tabs());
    expect(
      tabs.tabs.find(({ id }) => id === tabs.active)?.name === "Test – X1" &&
        tabs.active !== before.active,
      `The drawing of the test is ${JSON.stringify(tabs)}.`,
    );
    await press("answer:next");
    await shown("h2", "Step 2 of 3");
    await handle("laser-capture", {
      ok: true,
      value: { pieces: [{}], loops: 1, area: 60_000, material: null },
    });
    await press("run");
    await shown(".device-test-said", "600 cm²");
    expect(
      !(await page.evaluate(() => document.querySelector("#laser-sheet").open)),
      "The sheet of the devices opened over the panel.",
    );
    await page.fill('#device-test input[name="note"]', "Line runs true");
    await press("answer:works");
    await shown("h2", "Step 3 of 3");
    await press("answer:works");
    await shown("h2", "Live video");
    const passed = (await kept()).results["x1-photo"];
    expect(
      passed?.answer === "works" &&
        passed.note === "Line runs true" &&
        passed.said.some(({ step, text }) => step === 2 && /600/.test(text)),
      `The first test is kept as ${JSON.stringify(passed)}.`,
    );

    // The measurement asks in the main process as ever, whose answer here is a refusal.
    await press("list");
    await press("show:x1-height");
    await press("start");
    await shown("h2", "Step 1 of 5");
    await press("answer:next");
    await press("answer:works");
    await shown(".device-test-warning", "Close the lid");
    await handle("laser-measure", {
      ok: false,
      problem: "lid-open",
      message: "The lid is open.",
    });
    await press("run");
    await page.waitForSelector('#canvas[data-measuring="true"]');
    const canvas = await page.locator("#canvas").boundingBox();
    const panel = await page.locator("#device-test").boundingBox();
    await page.mouse.click(
      (canvas.x + panel.x) / 2,
      canvas.y + canvas.height / 2,
    );
    await shown(".device-test-said.refusal", "lid");
    const asked = await app.evaluate(() => globalThis.deviceTestAsked);
    expect(
      asked.filter(([channel]) => channel === "laser-measure").length === 1,
      `The measurement was asked for as ${JSON.stringify(asked)}.`,
    );
    await page.fill(
      '#device-test input[name="note"]',
      "X1 at 192.0.2.41 stood still",
    );
    await press("answer:fails");
    await shown("h2", "Low material");

    // The button of the measurement says that it failed here.
    await page.click('[data-command="laser"]');
    const tag = () =>
      page.evaluate(
        () =>
          document.querySelector(
            '#laser-sheet[open] [data-laser="measure"] .experimental',
          )?.textContent ?? null,
      );
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="measure"]:not([disabled])',
    );
    expect(
      (await tag()) === "Didn't work",
      `Measure Height says ${await tag()}.`,
    );
    await page.click('#laser-sheet [data-laser="close"]');

    // What failed, for the chat and on the clipboard, without the address.
    const client = await mcpClient(page, "e2e-device-test");
    if (client) {
      const read = await callTool(client, "read_device_tests");
      const failed = read.tests.find(({ id }) => id === "x1-height");
      expect(
        failed.answer === "fails" &&
          failed.failedAt.step === 3 &&
          !JSON.stringify(read).includes("192.0.2.41"),
        `The chat reads ${JSON.stringify(failed)}.`,
      );
      await client.close();
    }
    await press("list");
    await press("copy");
    await shown(".device-test-message", "clipboard");
    const report = await app.evaluate(({ clipboard }) => clipboard.readText());
    expect(
      (await report).includes("stood still") &&
        !(await report).includes("192.0.2.41"),
      `The report is ${await report}`,
    );

    // Closed and opened again, it goes on; both tests passed, the mark is gone.
    await press("close");
    await page.waitForSelector("#device-test", { state: "hidden" });
    for (const test of ["x1-height", "x1-low"]) {
      await page.evaluate(async (test) => {
        await window.app.deviceTests.act({ do: "show", test });
        while (
          (await window.app.deviceTests.state()).now?.test === test &&
          (await window.app.deviceTests.state()).results[test]?.answer !==
            "works"
        ) {
          await window.app.deviceTests.act({ do: "answer", answer: "works" });
        }
        await window.app.deviceTests.act({ do: "close" });
      }, test);
    }
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="measure"]:not([disabled])',
    );
    expect(
      (await tag()) === null,
      `Measure Height still says ${await tag()} once its tests passed.`,
    );
    await page.click('#laser-sheet [data-laser="close"]');
  } finally {
    await page.evaluate(async (before) => {
      // The marks of the sheet stand as they did, for the steps after these.
      const { results } = await window.app.deviceTests.state();
      for (const test of Object.keys(results)) {
        await window.app.deviceTests.act({ do: "forget", test });
      }
      await window.app.deviceTests.act({
        do: "devices",
        devices: ["x1", "c1", "o1"],
      });
      await window.app.deviceTests.act({ do: "close" });
      for (const { id } of (await window.app.tabs()).tabs) {
        if (!before.tabs.some((tab) => tab.id === id)) {
          await window.app.closeTab(id);
        }
      }
      await window.app.selectTab(before.active);
    }, before);
    await app.evaluate(({ BrowserWindow }, kept) => {
      const window = BrowserWindow.getAllWindows()[0];
      window.setContentSize(...kept.size);
      if (kept.maximized) {
        window.maximize();
      }
    }, windowKept);
    await handle("laser-status", status);
  }
}

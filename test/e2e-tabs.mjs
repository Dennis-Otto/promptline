// More tabs than fit into the title bar: test/e2e.mjs runs these steps with its own helpers.

/**
 * Eight tabs in the narrowest window: none of the bar lies under the buttons beside it,
 * the + stays at its end and opens one more, the tab chosen is in view, also once a wide
 * window is made narrow, and the wheel
 * goes back to the first, which a click chooses. Before, the tabs ran on under the
 * buttons, so that a click on the + zoomed.
 */
export async function crowdedTabsSteps(page, app, { expect }) {
  const kept = await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    const kept = {
      size: window.getContentSize(),
      maximized: window.isMaximized(),
    };
    window.unmaximize();
    window.setContentSize(900, kept.size[1]);
    return kept;
  });
  await page.waitForFunction(() => innerWidth <= 920, null, {
    timeout: 10_000,
  });
  const before = await page.evaluate(() => window.app.tabs());
  const count = () => page.locator("#doc-tabs [data-tab]").count();
  try {
    while ((await count()) < 8) {
      const tabs = await count();
      await page.click("#doc-tabs [data-new-tab]", { timeout: 5_000 });
      await page.waitForFunction(
        (tabs) =>
          document.querySelectorAll("#doc-tabs [data-tab]").length === tabs + 1,
        tabs,
        { timeout: 10_000 },
      );
    }
    // Once the last tab has grown in.
    await page.waitForFunction(
      () =>
        document.querySelector("#doc-tabs").getAnimations({ subtree: true })
          .length === 0,
      null,
      { timeout: 5_000 },
    );
    const seen = await page.evaluate(() => {
      const box = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      const bar = box("#doc-tabs");
      const chosen = box('#doc-tabs [aria-selected="true"]');
      const plus = box("#doc-tabs [data-new-tab]");
      return {
        under: bar.right - box('#titlebar [data-command="search"]').left,
        over: box("#titlebar .group").right - bar.left,
        plus: plus.right - bar.right,
        chosen: [bar.left - chosen.left, chosen.right - plus.left],
      };
    });
    expect(
      seen.under <= 0 &&
        seen.over <= 0 &&
        seen.plus <= 0.5 &&
        seen.chosen.every((beyond) => beyond <= 0.5),
      `Eight tabs in a narrow window lie ${JSON.stringify(seen)} px beyond.`,
    );
    // Wider and narrow again: the chosen tab, the last, stays in view.
    for (const width of [1200, 900]) {
      await app.evaluate(({ BrowserWindow }, width) => {
        const [window] = BrowserWindow.getAllWindows();
        window.setContentSize(width, window.getContentSize()[1]);
      }, width);
      await page.waitForFunction(
        (width) => {
          const box = (selector) =>
            document.querySelector(selector).getBoundingClientRect();
          const chosen = box('#doc-tabs [aria-selected="true"]');
          return (
            Math.abs(innerWidth - width) <= 20 &&
            chosen.left >= box("#doc-tabs").left - 0.5 &&
            chosen.right <= box("#doc-tabs [data-new-tab]").left + 0.5
          );
        },
        width,
        { timeout: 10_000 },
      );
    }
    await page.hover("#doc-tabs [aria-selected='true']");
    await page.mouse.wheel(0, -2_000);
    await page.waitForFunction(
      () => document.querySelector("#doc-tabs .doc-row").scrollLeft === 0,
      null,
      { timeout: 5_000 },
    );
    const first = before.tabs[0].id;
    await page.click(`#doc-tabs [data-tab="${first}"] .doc-name`);
    await page.waitForFunction(
      async (first) => (await window.app.tabs()).active === first,
      first,
      { timeout: 10_000 },
    );
  } finally {
    // The new tabs go again, and the tab from before shows.
    await page.evaluate(async (before) => {
      for (const tab of (await window.app.tabs()).tabs) {
        if (!before.tabs.some(({ id }) => id === tab.id)) {
          await window.app.closeTab(tab.id);
        }
      }
      await window.app.selectTab(before.active);
    }, before);
    await app.evaluate(({ BrowserWindow }, kept) => {
      const window = BrowserWindow.getAllWindows()[0];
      window.setContentSize(kept.size[0], kept.size[1]);
      if (kept.maximized) {
        window.maximize();
      }
    }, kept);
  }
}

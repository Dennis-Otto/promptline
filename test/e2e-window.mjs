// The window in the walk: its settings, its tabs, and its commands. test/e2e.mjs
// walks them.

import { zoomFieldSteps } from "./e2e-canvas.mjs";
import {
  controlKey,
  expect,
  menuCommand,
  openChatOptions,
} from "./e2e-help.mjs";

/**
 * The settings, and the sample project with a step on all of it.
 */
export async function settingsSteps(page) {
  const mod = await controlKey(page);
  // The gear of the title bar opens the settings. A step of the arrow keys changes at
  // once and is kept; a port that the settings don't take says why. The test runs
  // with the user's own settings, so it puts back what it found, whatever happens.
  const found = await page.evaluate(() => window.app.settings());
  try {
    await page.click('[data-command="settings"]');
    expect(
      await page.isVisible("#settings"),
      "The gear didn't open the settings.",
    );
    await page.fill("#setting-nudge", "2,5");
    await page.press("#setting-nudge", "Tab");
    await page.waitForFunction(
      async () => (await window.app.settings()).nudge === 2.5,
      null,
      { timeout: 5_000 },
    );
    await page.fill("#setting-mcpPort", "80");
    await page.press("#setting-mcpPort", "Tab");
    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-setting="mcpPort"] .refusal')
          ?.textContent.startsWith("Takes a port from 1024 to 65535"),
      null,
      { timeout: 5_000 },
    );
    // An MCP client allowed by its name shows its token once, and goes again.
    await page.fill("#mcp-client-name", "Terminal");
    await page.click("#mcp-clients .mcp-allow button");
    await page.waitForSelector("#mcp-clients code.token", { timeout: 5_000 });
    const shownToken = await page.textContent("#mcp-clients code.token");
    expect(
      shownToken.startsWith("pl_") &&
        (await page.textContent("#mcp-clients .mcp-client .name")) ===
          "Terminal",
      "The settings didn't allow the MCP client.",
    );
    await page.fill("#mcp-client-name", "terminal");
    await page.click("#mcp-clients .mcp-allow button");
    await page.waitForFunction(
      () =>
        document.querySelector("#mcp-clients .mcp-allow .refusal")
          ?.textContent === "Another client has this name already.",
      null,
      { timeout: 5_000 },
    );
    await page.click("#mcp-clients [data-revoke]");
    await page.waitForSelector("#mcp-clients .mcp-none", { timeout: 5_000 });
    // A key of the OpenAI API goes into the keychain, where the system has one, and
    // the page shows only that it is saved.
    if ((await page.evaluate(() => window.app.providerKeys())).available) {
      await page.fill("#key-openai", "sk-end-to-end");
      await page.press("#key-openai", "Enter");
      await page.waitForSelector("#provider-keys .key-saved", {
        timeout: 5_000,
      });
      expect(
        !(await page.content()).includes("sk-end-to-end"),
        "The page shows a saved key.",
      );
      await page.click("#provider-keys [data-remove-key]");
      await page.waitForSelector("#key-openai", { timeout: 5_000 });
    }
    await page.uncheck("#setting-gridShown");
    await page.waitForFunction(
      () =>
        document.querySelector("#toggle-grid")?.getAttribute("aria-pressed") ===
        "false",
      null,
      { timeout: 5_000 },
    );
    await page.click("#settings [data-close]");
    expect(!(await page.isVisible("#settings")), "The settings didn't close.");
  } finally {
    await page.evaluate((settings) => window.app.setSettings(settings), found);
  }

  // The sample project opens from the menu as a copy without a file, in a tab of
  // its own: the name large in the middle, among dozens of ornaments.
  const tabsBefore = await page.$$eval(
    "#doc-tabs [data-tab]",
    (all) => all.length,
  );
  await page.evaluate(() => window.app.project("sample"));
  await page.waitForFunction(
    async (count) =>
      Object.values((await window.app.document()).objects).some(
        (object) => object.kind === "text" && object.text === "Promptline",
      ) &&
      document.querySelector("#title")?.textContent === "Sample Project" &&
      document.querySelectorAll("#doc-tabs [data-tab]").length === count,
    tabsBefore + 1,
    { timeout: 10_000 },
  );

  // A step on all of the sample comes within a moment: the check for the machine
  // runs off the page, and what the inspector measures is kept. Before, a nudge of
  // everything took half a second here, and seconds in a larger design.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+a`);
  const settled = () =>
    page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => done(performance.now())),
          ),
        ),
    );
  await settled();
  const nudged = await page.evaluate(() => performance.now());
  await page.keyboard.press("ArrowRight");
  const nudge = (await settled()) - nudged;
  await page.keyboard.press(`${mod}+z`);
  await settled();
  expect(
    nudge < 1_000,
    `A nudge of the whole sample took ${Math.round(nudge)} ms.`,
  );
  // And the check still comes, a moment later.
  await page.waitForFunction(
    () => {
      const check = document.querySelector("#check");
      return check && !("checking" in check.dataset);
    },
    null,
    { timeout: 10_000 },
  );

  // Nudges in a row are one step: one undo takes all three back.
  await page.waitForTimeout(1_100);
  const objectsNow = () =>
    page.evaluate(async () =>
      JSON.stringify((await window.app.document()).objects),
    );
  const beforeNudges = await objectsNow();
  const stepsBefore = (await page.evaluate(() => window.app.history())).done
    .length;
  for (let press = 0; press < 3; press += 1) {
    await page.keyboard.press("ArrowRight");
  }
  await page.waitForTimeout(300);
  await settled();
  const stepsAfter = (await page.evaluate(() => window.app.history())).done
    .length;
  await page.evaluate(() => window.app.undo());
  expect(
    stepsAfter === stepsBefore + 1 && (await objectsNow()) === beforeNudges,
    `Three nudges made ${stepsAfter - stepsBefore} steps, and one undo ${(await objectsNow()) === beforeNudges ? "took them back" : "left some"}.`,
  );

  // A distance typed while dragging puts the selection exactly that far, along the
  // direction of the drag; the tag shows it.
  await page.click("#doc-tabs [data-new-tab]");
  await page.waitForSelector('#start-page:not([hidden]) [data-start="blank"]');
  await page.click('#start-page [data-start="blank"]');
  // Without snapping, the outline lies where the pointer drew it, so a press on it
  // takes it; only an outline is hit, not the inside of a rectangle without a fill.
  const snapOn =
    (await page.getAttribute("#toggle-snap", "aria-pressed")) === "true";
  if (snapOn) await page.click("#toggle-snap");
  await page.click('[data-tool="rectangle"]');
  const canvasBox = await page.locator("#canvas").boundingBox();
  const [mx, my] = [
    canvasBox.x + canvasBox.width / 2,
    canvasBox.y + canvasBox.height / 2,
  ];
  await page.mouse.move(mx - 60, my - 40);
  await page.mouse.down();
  await page.mouse.move(mx + 60, my + 40, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.objects === "1",
    null,
    { timeout: 5_000 },
  );
  await page.click('[data-tool="select"]');
  const shiftOf = () =>
    page.evaluate(
      async () =>
        Object.values((await window.app.document()).objects)[0].transform[4],
    );
  const fromX = await shiftOf();
  // On the left side, away from its handle in the middle, which would scale it.
  await page.mouse.move(mx - 60, my - 20);
  await page.mouse.down();
  await page.mouse.move(mx - 20, my - 17, { steps: 4 });
  await page.keyboard.type("25");
  const typedTag = await page.$eval("#size-tag", (tag) => tag.textContent);
  await page.keyboard.press("Enter");
  await page.mouse.up();
  await page.waitForFunction(
    (from) =>
      window.app
        .document()
        .then(
          (document) =>
            Object.values(document.objects)[0].transform[4] !== from,
        ),
    fromX,
    { timeout: 5_000 },
  );
  const toX = await shiftOf();
  // Enter puts it there and does nothing more: the rectangle stays one, not a path
  // whose points are edited.
  const kindAfter = await page.evaluate(
    async () => Object.values((await window.app.document()).objects)[0].kind,
  );
  expect(
    Math.abs(toX - fromX - 25) < 1e-6 &&
      typedTag === "→ 25 mm ↵" &&
      kindAfter === "rect",
    `The ${kindAfter} moved ${toX - fromX} mm with "25" typed, the tag said "${typedTag}".`,
  );
  if (snapOn) await page.click("#toggle-snap");

  // The buttons name their shortcuts, and Ctrl or Cmd with = zooms in as the button does.
  const zoomTitle = await page.$eval(
    '#titlebar [data-command="zoom-in"]',
    (button) => button.title,
  );
  expect(
    /\((Ctrl\+=|⌘=)\)$/.test(zoomTitle),
    `The button that zooms in says "${zoomTitle}".`,
  );
  const zoomBefore = await page.inputValue("#zoom");
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+Equal" : "Control+Equal",
  );
  await page.waitForFunction(
    (before) => document.querySelector("#zoom").value !== before,
    zoomBefore,
    { timeout: 5_000 },
  );
  await zoomFieldSteps(page);
}

/**
 * The tabs, the options of the chat, a search of the settings, larger words, the keyboard, and the report of a problem.
 */
export async function windowSteps(page, app) {
  // A copy of a tab has a name of its own.
  const active = (await page.evaluate(() => window.app.tabs())).active;
  await page.evaluate((id) => window.app.tabAction("duplicate", id), active);
  await page.waitForFunction(
    () => {
      const names = [...document.querySelectorAll("#doc-tabs .doc-name")].map(
        (each) => each.textContent,
      );
      return names.length > 1 && new Set(names).size === names.length;
    },
    null,
    { timeout: 5_000 },
  );

  // The one button under the chat says what is chosen behind it, whole; it opens the
  // models, which show their whole names, and Escape brings the focus back to it.
  await page.click('[data-panel="chat"]');
  const options = await page.$eval("#chat-options-open", (button) => ({
    words: button.textContent,
    cut: [...button.querySelectorAll("span")].some(
      (each) => each.scrollWidth > each.clientWidth,
    ),
  }));
  expect(
    !options.cut && /Claude.*Balanced[\s\S]*Any style/.test(options.words),
    `The button under the chat says ${JSON.stringify(options)}.`,
  );
  await openChatOptions(page);
  const cut = await page.$$eval(".chat-models select", (selects) => {
    const context = document.createElement("canvas").getContext("2d");
    return selects
      .filter((select) => {
        context.font = getComputedStyle(select).font;
        const label = select.selectedOptions[0]?.textContent ?? "";
        return context.measureText(label).width + 8 > select.clientWidth;
      })
      .map((select) => select.selectedOptions[0]?.textContent);
  });
  expect(cut.length === 0, `The chat cuts off the names ${cut.join(", ")}.`);
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () =>
      document.activeElement?.id === "chat-options-open" &&
      !document.querySelector("#chat-options").matches(":popover-open"),
    null,
    { timeout: 5_000 },
  );
  // The settings find one by its words, and list its group alone.
  await page.click('#titlebar [data-command="settings"]');
  await page.waitForSelector("#settings[open]");
  await page.fill("#settings .settings-find", "vat");
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#settings .settings-way").length === 1 &&
      [...document.querySelectorAll("#settings .setting")].filter((row) =>
        row.checkVisibility(),
      ).length === 1,
    null,
    { timeout: 5_000 },
  );
  // Escape empties the field first; a group of the list brings its settings to the top.
  await page.keyboard.press("Escape");
  await page.locator("#settings .settings-way", { hasText: "Prices" }).click();
  await page.waitForFunction(
    () =>
      document.querySelector('#settings .settings-way[aria-current="true"]')
        ?.textContent === "Prices",
    null,
    { timeout: 5_000 },
  );
  // Larger words and buttons, which the canvas draws as sharp as before.
  // A small window takes them only as large as leaves the page the room of the smallest
  // one: that of a screen of 1024 px, as GitHub's Windows has it, stays below 125 %.
  const sharp = await page.evaluate(() => devicePixelRatio);
  const most = await app.evaluate(({ BrowserWindow }) => {
    const [window] = BrowserWindow.getAllWindows();
    const { width, height } = window.getBounds();
    const [least, lowest] = window.getMinimumSize();
    return Math.max(1, Math.min(width / least, height / lowest));
  });
  await page.selectOption("#setting-uiScale", "125");
  await page.waitForFunction(
    (wanted) => Math.abs(devicePixelRatio - wanted) < 0.01,
    sharp * Math.min(1.25, most),
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.setSettings({ uiScale: 100 }));
  await page.waitForFunction(
    (before) => Math.abs(devicePixelRatio - before) < 0.01,
    sharp,
    { timeout: 5_000 },
  );
  await page.click("#settings [data-close]");

  // Tab on the canvas selects the objects one by one and says which; past the last,
  // the focus goes on out of the canvas.
  await page.keyboard.press("Escape");
  await page.focus("#canvas");
  await page.keyboard.press("Tab");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.selected !== "",
    null,
    { timeout: 5_000 },
  );
  const tabbedSay = await page.textContent("#canvas-status");
  expect(
    / selected, 1 of 1$/.test(tabbedSay ?? "") &&
      (await page.evaluate(() => document.activeElement?.id)) === "canvas",
    `Tab on the canvas said "${tabbedSay}".`,
  );
  await page.keyboard.press("Tab");
  const tabbedOut = await page.evaluate(() => ({
    selected: document.querySelector("#canvas").dataset.selected,
    focus: document.activeElement?.id,
  }));
  expect(
    tabbedOut.selected === "" && tabbedOut.focus !== "canvas",
    `Tab past the last object left ${JSON.stringify(tabbedOut)}.`,
  );

  // The arrows go from tab to tab of the sidebar; only the chosen one is in the order of
  // Tab. With an object selected, they move nothing of the drawing.
  await page.focus("#canvas");
  await page.keyboard.press("Tab");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.selected !== "",
    null,
    { timeout: 5_000 },
  );
  const sidebarObjects = () =>
    page.evaluate(async () =>
      JSON.stringify((await window.app.document()).objects),
    );
  const beforeArrows = await sidebarObjects();
  await page.focus('[data-panel="chat"]');
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(300);
  expect(
    (await sidebarObjects()) === beforeArrows,
    "The arrows on the tabs of the sidebar moved the selection as well.",
  );
  const tabbedPanel = await page.evaluate(() => ({
    chosen: document.querySelector('[data-panel][aria-selected="true"]')
      ?.dataset.panel,
    focus: document.activeElement?.dataset?.panel,
    reachable: [...document.querySelectorAll("[data-panel]")].filter(
      (tab) => tab.tabIndex === 0,
    ).length,
  }));
  expect(
    tabbedPanel.chosen === tabbedPanel.focus &&
      tabbedPanel.chosen !== "chat" &&
      tabbedPanel.reachable === 1,
    `The arrows on the tabs of the sidebar gave ${JSON.stringify(tabbedPanel)}.`,
  );
  await page.keyboard.press("Home");
  await page.waitForSelector('[data-panel="chat"][aria-selected="true"]');
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.selected === "",
    null,
    { timeout: 5_000 },
  );

  // Report a Problem shows the report, scrubbed, to read and to copy; nothing opens
  // by itself.
  await menuCommand(app, "report-problem");
  await page.waitForSelector(
    '#problem-sheet[open] [data-problem="copy"]:not([disabled])',
    { timeout: 10_000 },
  );
  const reportShown = await page.inputValue("#problem-sheet textarea");
  expect(
    reportShown.startsWith("**Promptline ") &&
      !/[A-Za-z]:[\\/]Users/.test(reportShown),
    `The report of a problem began "${reportShown.slice(0, 80)}".`,
  );
  await page.click('#problem-sheet [data-problem="copy"]');
  await page.waitForSelector("#problem-sheet .problem-copied:not([hidden])");
  await page.click('#problem-sheet [data-problem="close"]');
  await page.waitForSelector("#problem-sheet", { state: "hidden" });
}

/**
 * The inspector shows the few buttons that the selection needs most and "More …" with
 * the rest by task; the search of commands, from Ctrl+K or its button, finds what runs
 * on the selection by any word for it, the last used first, and Enter runs it; the "+"
 * finds as one types. German names fit without wrapping.
 */
export async function commandSteps(page) {
  const started = Date.now();
  const refused = await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer =
      shown.layers.find((each) => each.visible && !each.locked) ??
      shown.layers[0];
    return window.app.edit("A plate", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...Object.keys(shown.groups ?? {}).map((id) => ({
        type: "remove-group",
        id,
      })),
      {
        type: "add-object",
        layer: layer.id,
        index: 0,
        object: {
          id: "c-plate",
          kind: "rect",
          name: "Sample plate",
          transform: [1, 0, 0, 1, 40, 40],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 40,
          height: 20,
          cornerRadius: 0,
        },
      },
    ]);
  });
  expect(!refused, `The plate was refused: ${refused}.`);
  const drawn = () =>
    page.evaluate(() =>
      Number(document.querySelector("#canvas").dataset.objects),
    );
  const objectsBecome = (count) =>
    page.waitForFunction(
      (count) =>
        document.querySelector("#canvas").dataset.objects === String(count),
      count,
      { timeout: 5_000 },
    );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="c-plate"]');
  await page.click('[data-panel="inspector"]');
  // In sight: a few buttons and More …, open as it was left at the start.
  const sight = await page.evaluate(() => ({
    primary: [
      ...document.querySelectorAll(
        "#panel-inspector .actions.primary [data-act]",
      ),
    ].map((each) => each.dataset.act),
    more: document
      .querySelector("#panel-inspector [data-more]")
      ?.getAttribute("aria-expanded"),
    tasks: [
      ...document.querySelectorAll("#panel-inspector .more-group h4"),
    ].map((each) => each.textContent),
  }));
  expect(
    sight.primary.length >= 1 &&
      sight.primary.length <= 5 &&
      sight.more === "true" &&
      sight.tasks.join() === "Make,Arrange,Shape,Laser",
    `The inspector showed ${JSON.stringify(sight)}.`,
  );
  // Closed, More … hides the rest, and stays closed for the next selection.
  await page.click("#panel-inspector [data-more]");
  await page.waitForSelector("#panel-inspector #more-actions", {
    state: "hidden",
  });
  expect(
    !(await page.isVisible('#panel-inspector [data-act="contour:out"]')) &&
      (await page.evaluate(() =>
        localStorage.getItem("promptline.inspector.open"),
      )) === "[]",
    "More … didn't close.",
  );
  // Ctrl+K finds Offset Outside, hidden in More …, and Enter runs it.
  const before = await drawn();
  await page.keyboard.press("Control+K");
  await page.waitForSelector("#palette[open]");
  await page.keyboard.type("outside");
  const found = await page.textContent(
    '#palette-list [aria-selected="true"] .label',
  );
  expect(found === "Offset Outside", `The search offered ${found} first.`);
  await page.keyboard.press("Enter");
  await page.waitForSelector("#palette", { state: "hidden" });
  await objectsBecome(before + 1);
  await page.evaluate(() => window.app.undo());
  await objectsBecome(before);
  // The button of the title bar opens it too, the command used last first; another
  // word finds a command, a German one too.
  await page.click('#titlebar [data-command="search"]');
  await page.waitForSelector("#palette[open]");
  const recent = await page.evaluate(() => {
    const entry = document.querySelector("#palette-list .entry");
    return {
      label: entry?.querySelector(".label")?.textContent,
      kind: entry?.querySelector(".kind")?.textContent,
      recent: entry?.classList.contains("recent"),
      input: document.activeElement?.id,
    };
  });
  expect(
    recent.label === "Offset Outside" &&
      recent.kind === "Shape" &&
      recent.recent &&
      recent.input === "palette-input",
    `The search began with ${JSON.stringify(recent)}.`,
  );
  const firstFor = async (typed) => {
    await page.fill("#palette-input", typed);
    return page.textContent('#palette-list [aria-selected="true"] .label');
  };
  const words = {
    Stempel: await firstFor("Stempel"),
    QR: await firstFor("QR"),
    Material: [
      await firstFor("Material"),
      ...(await page.$$eval("#palette-list .entry .label", (labels) =>
        labels.map((each) => each.textContent),
      )),
    ],
  };
  expect(
    words.Stempel === "As Stamp" &&
      words.QR === "QR Code" &&
      words.Material[0] === "Material Test" &&
      words.Material.includes("Materials"),
    `Other words found ${JSON.stringify(words)}.`,
  );
  // A sentence that names no command goes to the chat.
  const asked = await firstFor("make a lid for this plate");
  expect(
    asked === "Ask the chat: “make a lid for this plate”",
    `A sentence offered ${asked}.`,
  );
  await page.keyboard.press("Escape");
  await page.waitForSelector("#palette", { state: "hidden" });
  // Without a selection, what needs one isn't offered.
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="c-plate"]');
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.selected === "",
  );
  await page.keyboard.press("Control+K");
  await page.waitForSelector("#palette[open]");
  const unselected = await page.evaluate(async () => {
    const input = document.querySelector("#palette-input");
    input.value = "outside";
    input.dispatchEvent(new Event("input"));
    return [...document.querySelectorAll("#palette-list .entry")].map(
      (each) => each.className,
    );
  });
  expect(
    unselected.join() === "entry ask",
    `Without a selection the search offered ${unselected}.`,
  );
  await page.keyboard.press("Escape");
  await page.waitForSelector("#palette", { state: "hidden" });
  // The "+" finds as one types; Enter adds what fits best.
  await page.click('#tools [data-command="add"]');
  await page.waitForSelector("#add-menu:not([hidden])");
  expect(
    (await page.evaluate(() => document.activeElement?.name)) === "add-search",
    "The field of the + has no focus.",
  );
  await page.keyboard.type("gear");
  const fits = await page.evaluate(() => ({
    tiles: [
      ...document.querySelectorAll("#add-menu [data-add]:not([hidden])"),
    ].map((each) => each.dataset.add),
    groups: [
      ...document.querySelectorAll("#add-menu .add-group:not([hidden]) h3"),
    ].map((each) => each.textContent),
  }));
  expect(
    fits.tiles.join() === "gear" && fits.groups.join() === "Construction",
    `The + left ${JSON.stringify(fits)}.`,
  );
  await page.fill('#add-menu input[name="add-search"]', "zzzz");
  expect(
    (await page.textContent("#add-menu .add-none")) ===
      "Nothing fits “zzzz”." && (await page.isVisible("#add-menu .add-none")),
    "The + didn't say that nothing fits.",
  );
  await page.fill('#add-menu input[name="add-search"]', "Zahnrad");
  const gears = await drawn();
  await page.keyboard.press("Enter");
  await page.waitForSelector("#add-menu", { state: "hidden" });
  await objectsBecome(gears + 1);
  await page.evaluate(() => window.app.undo());
  await objectsBecome(gears);
  // In German, the names of the +, of the inspector and of the search fit in one
  // line, and the + needs no scrolling.
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  const wraps = (selector) =>
    page.evaluate(
      (selector) =>
        [...document.querySelectorAll(selector)]
          .filter((each) => each.getClientRects().length > 0)
          .flatMap((each) =>
            each.getBoundingClientRect().height >
              2 * parseFloat(getComputedStyle(each).fontSize) + 6 ||
            each.scrollWidth > each.clientWidth + 1
              ? [each.textContent]
              : [],
          ),
      selector,
    );
  await page.click('#tools [data-command="add"]');
  await page.waitForSelector("#add-menu:not([hidden])");
  const plus = {
    wrapped: await wraps("#add-menu [data-add] strong, #add-menu h3"),
    scrolls: await page.evaluate(() => {
      const menu = document.querySelector("#add-menu");
      return menu.scrollHeight > menu.clientHeight + 1;
    }),
  };
  await page.keyboard.press("Escape");
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="c-plate"]');
  await page.click('[data-panel="inspector"]');
  await page.click("#panel-inspector [data-more]");
  const inspector = await wraps(
    "#panel-inspector .actions button, #panel-inspector .more-group h4",
  );
  await page.keyboard.press("Control+K");
  await page.waitForSelector("#palette[open]");
  const search = await wraps("#palette-list .entry .label");
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");
  expect(
    plus.wrapped.length === 0 &&
      !plus.scrolls &&
      inspector.length === 0 &&
      search.length === 0,
    `German names wrap: ${JSON.stringify({ plus, inspector, search })}.`,
  );
  console.log(`The commands walked in ${Date.now() - started} ms.`);
}

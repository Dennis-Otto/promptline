// The end-to-end test of Promptline, which scripts/e2e-app.mjs runs once the app has
// opened its window and its page reaches nothing of Node: in the step App of
// scripts/check.sh, and with --installed in the checks of the installers. It gets the
// page of the first window and the app of Playwright.

import path from "node:path";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { agentGapsSteps, batchSteps, sizesSteps } from "./e2e-agent.mjs";
import { alignMarksSteps } from "./e2e-align-marks.mjs";
import { traceBlankSteps } from "./e2e-blank.mjs";
import { blankSteps } from "./e2e-blanks.mjs";
import { byHandSteps } from "./e2e-by-hand.mjs";
import { c1ToolsSteps, matSteps, startScanSteps } from "./e2e-c1.mjs";
import {
  editSteps,
  historySteps,
  nestLiveSteps,
  pointerSteps,
} from "./e2e-canvas.mjs";
import {
  answerUndoSteps,
  composerSteps,
  limitSteps,
  stallSteps,
  streamSteps,
} from "./e2e-chat.mjs";
import { chatPictureSteps, gifTempoSteps } from "./e2e-chat-pictures.mjs";
import {
  previewPhotoSteps,
  previewSteps,
  reviewSteps,
  standByPlaceSteps,
  thinWebSteps,
} from "./e2e-check.mjs";
import {
  codesSteps,
  inlaySteps,
  librarySteps,
  personalizeSteps,
  stampSteps,
} from "./e2e-codes.mjs";
import { deviceTestSteps } from "./e2e-device-test.mjs";
import { dictationSteps } from "./e2e-dictation.mjs";
import {
  cleanUpSteps,
  fillRuleSteps,
  pdfSteps,
  roundTraceSteps,
  webpSteps,
  xcsChatSteps,
} from "./e2e-files.mjs";
import { fitSteps } from "./e2e-fit.mjs";
import { flatSteps } from "./e2e-flat.mjs";
import { generatorSteps } from "./e2e-generators.mjs";
import { goneFileSteps } from "./e2e-gone-file.mjs";
import { goodsSteps } from "./e2e-goods.mjs";
import {
  agentSays,
  callTool,
  expect,
  makeRunTemp,
  mcpClient,
  menuCommand,
  pairPhone,
  phoneWindow,
  pointOnPage,
  protoField,
  recordMenus,
  removeRunData,
  runTemp,
  setRunTemp,
  TEMP_VARIABLES,
  unpairPhone,
  until,
  useEchoAgent,
  useFakeClaude,
  viewRests,
} from "./e2e-help.mjs";
import { image3dSteps } from "./e2e-image3d.mjs";
import { importSteps } from "./e2e-import.mjs";
import { keysSteps } from "./e2e-keys.mjs";
import {
  canvasSteps,
  largePathSteps,
  largePictureSteps,
  longChatSteps,
  newestDocumentSteps,
  speedSteps,
} from "./e2e-large.mjs";
import { letteringSteps } from "./e2e-lettering.mjs";
import { lettersSteps, textAndArtboardSteps } from "./e2e-letters.mjs";
import { liveSteps, phoneLiveSteps } from "./e2e-live.mjs";
import { manyPicturesSteps } from "./e2e-many-pictures.mjs";
import {
  materialPickerSteps,
  materialsSteps,
  materialTestSteps,
} from "./e2e-materials.mjs";
import { mirrorSteps } from "./e2e-mirror.mjs";
import {
  depthSteps,
  NO_KEY_CHECK,
  NO_UPSCALE_MODEL,
  upscaleSteps,
} from "./e2e-models.mjs";
import { namesSteps } from "./e2e-names.mjs";
import { askedNetwork, guardApp, NO_DEVICE_SEARCH } from "./e2e-network.mjs";
import { o1PassesSteps, o1PrintSteps, o1SeriesSteps } from "./e2e-o1.mjs";
import { oneAtATimeSteps } from "./e2e-one-at-a-time.mjs";
import { openLargeSteps } from "./e2e-open-large.mjs";
import { multiDeviceSteps, orderSteps, xtoolAgainSteps } from "./e2e-order.mjs";
import { ordersSteps } from "./e2e-orders.mjs";
import { papercraftSteps } from "./e2e-papercraft.mjs";
import { partsSteps } from "./e2e-parts.mjs";
import { phoneSteps } from "./e2e-phone.mjs";
import { phoneLargeDrawingSteps } from "./e2e-phone-fast.mjs";
import { phonePageSteps } from "./e2e-phone-page.mjs";
import {
  backgroundSteps,
  photoSteps,
  pictureOnPartSteps,
} from "./e2e-pictures.mjs";
import {
  laserModulesSteps,
  plateMachinesSteps,
  platesSteps,
} from "./e2e-plates.mjs";
import {
  canvasMenuSteps,
  givenFilesSteps,
  projectCloseSteps,
  projectPictureSteps,
  projectSteps,
} from "./e2e-project.mjs";
import { resultsSteps } from "./e2e-results.mjs";
import { rotarySteps } from "./e2e-rotary.mjs";
import {
  combineSteps,
  shapeSteps,
  toolsAndPointsSteps,
} from "./e2e-shapes.mjs";
import { sharingSteps } from "./e2e-sharing.mjs";
import { rareSheetSteps } from "./e2e-sheets.mjs";
import { sketchSteps } from "./e2e-sketch.mjs";
import { smallPartsSteps } from "./e2e-small-parts.mjs";
import {
  crystalSteps,
  incrementalSolidcraftSteps,
  model3dSteps,
} from "./e2e-solid.mjs";
import { splitSteps } from "./e2e-split.mjs";
import { startPageRoom, startSteps } from "./e2e-start.mjs";
import { startMaterialSteps } from "./e2e-start-material.mjs";
import { stockSteps } from "./e2e-stock.mjs";
import { surePhotoSteps } from "./e2e-sure-photo.mjs";
import { crowdedTabsSteps } from "./e2e-tabs.mjs";
import { textSteps } from "./e2e-text.mjs";
import { thicknessSteps } from "./e2e-thickness.mjs";
import { traceColorsSteps, vectorizeSheetSteps } from "./e2e-vectorize.mjs";
import { waitForAnswers } from "./e2e-waits.ts";
import { chosenSteps, stepTimes } from "./e2e-walk.ts";
import { webSteps } from "./e2e-web.mjs";
import { commandSteps, settingsSteps, windowSteps } from "./e2e-window.mjs";
import { workshopSteps } from "./e2e-workshop.mjs";
import { wrapSteps } from "./e2e-wrap.mjs";
import { bedSteps, deviceSheetSteps, printCutSteps } from "./e2e-x1.mjs";

/**
 * Runs the steps in English, whatever language the system has, and switches to German
 * once on the way; the user's own settings come back at the end, whatever happens.
 */
export default async function test(page, app) {
  waitForAnswers(page);
  // The first start of an installed app on a slow runner of Linux under Xvfb takes a
  // while; where the canvas never comes, the page says what it shows instead.
  await page
    .waitForFunction(
      () =>
        document.querySelector("#canvas")?.dataset.objects !== undefined ||
        document.body.dataset.failure !== undefined,
      null,
      { timeout: 60_000 },
    )
    .catch(async (error) => {
      const shown = await page
        .evaluate(() =>
          document.body.textContent.replace(/\s+/g, " ").slice(0, 600),
        )
        .catch((why) => `no answer: ${why}`);
      throw new Error(`${error.message}
The page says: ${JSON.stringify(shown)}`);
    });
  // An update of Playwright may change what waitForAnswers changes: then each wait for an
  // answer of the app would end at once again, and nothing else would say so.
  expect(
    await page
      .waitForFunction(async () => false, null, { timeout: 200 })
      .then(
        () => false,
        () => true,
      ),
    "waitForFunction takes a promise for a yes again: see test/e2e-waits.ts.",
  );
  // Without motion, so that each step finds the page where it ends.
  await page.emulateMedia({ reducedMotion: "reduce" });
  // The temp folder of this run, in the test and in the app's main process, which keeps
  // it until it closes.
  setRunTemp(makeRunTemp());
  removeRunData(
    await app.evaluate(({ app }) => app.getPath("userData")),
    path.dirname(runTemp),
  );
  const systemTemp = TEMP_VARIABLES.map((name) => [name, process.env[name]]);
  const ownTemp = Object.fromEntries(
    TEMP_VARIABLES.map((name) => [name, runTemp]),
  );
  Object.assign(process.env, ownTemp);
  // Never the real model that makes pictures sharp: a step gives a tiny one of its own;
  // and never a key of the test to a provider.
  await app.evaluate(
    (_electron, set) => {
      Object.assign(process.env, set);
    },
    {
      ...NO_UPSCALE_MODEL,
      ...NO_KEY_CHECK,
      ...NO_DEVICE_SEARCH,
      ...ownTemp,
    },
  );
  // And nothing at all beyond this computer, which the end asks for.
  await guardApp(app);
  const original = await page.evaluate(() => window.app.settings());
  // A command that no system has keeps Claude Code out of the test, as the field of the
  // chat starts it ahead once it has the focus; the steps of the chat give stand-ins.
  await page.evaluate(() =>
    window.app.setSettings({ claudeCommand: "promptline-no-such-agent" }),
  );
  try {
    await page.evaluate(() => window.app.setSettings({ language: "de" }));
    await page.waitForFunction(
      () =>
        document.documentElement.lang === "de" &&
        document.querySelector('[data-panel="layers"] span')?.textContent ===
          "Ebenen",
      null,
      { timeout: 5_000 },
    );
    await page.evaluate(() => window.app.setSettings({ language: "en" }));
    await page.waitForFunction(
      () =>
        document.documentElement.lang === "en" &&
        document.querySelector("#title")?.textContent === "Untitled",
      null,
      { timeout: 5_000 },
    );
    // The setup of the first start, which a new profile shows and the settings open
    // again: it asks whether the agents of the chat are ready, a machine chosen gives
    // the new document its working area at once, and one button starts.
    if (
      !(await page.evaluate(() => document.querySelector("#setup-sheet").open))
    ) {
      await page.evaluate(() =>
        document.querySelector("#settings").showModal(),
      );
      await page.click("#settings [data-open-setup]");
    }
    await page.waitForSelector(
      '#setup-sheet[open] [data-agent="claude"]:not([data-state="checking"])',
      { timeout: 40_000 },
    );
    const agentStates = await page.$$eval("#setup-sheet .setup-agent", (all) =>
      all.map((each) => `${each.dataset.agent} ${each.dataset.state}`).join(),
    );
    expect(
      /^claude (ready|signed-out|missing),codex (ready|signed-out|missing)$/.test(
        agentStates,
      ),
      `The setup shows the agents as ${agentStates}.`,
    );
    // Claude Code isn't there, as the command above has it: a button installs it in the
    // terminal, whose script is only written here, and the sheet waits for it.
    await app.evaluate(() => {
      process.env.PROMPTLINE_NO_TERMINAL = "1";
    });
    // Asked again, as a new profile asked before the command above was set.
    await page.click('#setup-sheet [data-setup="recheck"]');
    await page.waitForSelector(
      '#setup-sheet [data-agent="claude"][data-state="missing"]',
      { timeout: 40_000 },
    );
    await page.click(
      '#setup-sheet [data-agent="claude"] [data-step="install"]',
    );
    await page.waitForFunction(
      () => {
        const row = document.querySelector(
          '#setup-sheet [data-agent="claude"]',
        );
        return (
          /terminal that opened/.test(row?.textContent ?? "") &&
          row?.contains(document.activeElement)
        );
      },
      null,
      { timeout: 5_000 },
    );
    const script = await app.evaluate(async ({ app: electron }) => {
      const { readFile } = process.getBuiltinModule("node:fs/promises");
      const { join } = process.getBuiltinModule("node:path");
      return readFile(
        join(
          electron.getPath("userData"),
          "agent",
          process.platform === "win32" ? "setup.ps1" : "setup.command",
        ),
        "utf8",
      );
    });
    expect(
      /https:\/\/claude\.ai\/install\.(ps1|sh)[\s\S]+auth login/.test(script),
      `The setup would run ${script}`,
    );
    await page.click('#setup-sheet [data-setup="recheck"]');
    await page.waitForSelector(
      '#setup-sheet [data-agent="claude"][data-state="missing"]',
      { timeout: 40_000 },
    );
    const artboardWidth = async (width) => {
      for (let tries = 0; tries < 50; tries += 1) {
        const now = await page.evaluate(
          async () => (await window.app.document()).artboard.width,
        );
        if (now === width) {
          return now;
        }
        await page.waitForTimeout(100);
      }
      return page.evaluate(
        async () => (await window.app.document()).artboard.width,
      );
    };
    await page.selectOption('#setup-sheet select[name="startMachine"]', "c1");
    const onC1 = await artboardWidth(304.8);
    await page.selectOption('#setup-sheet select[name="startMachine"]', "x1");
    const onX1 = await artboardWidth(615);
    expect(
      onC1 === 304.8 && onX1 === 615,
      `The new document is ${onC1} mm wide on the C1 and ${onX1} mm on the X1.`,
    );
    await page.click('#setup-sheet [data-setup="done"]');
    await page.waitForFunction(
      async () =>
        !document.querySelector("#setup-sheet").open &&
        (await window.app.settings()).welcomed === true,
      null,
      { timeout: 5_000 },
    );
    // In the dark appearance the list of a select is dark with light text, not light
    // grey with light text.
    const wasDark = await page.evaluate(
      () => matchMedia("(prefers-color-scheme: dark)").matches,
    );
    await page.emulateMedia({ colorScheme: "dark" });
    const option = await page.evaluate(() => {
      const style = getComputedStyle(
        document.querySelector("#grid-spacing option"),
      );
      return [style.backgroundColor, style.color];
    });
    expect(
      option[0] === "rgb(40, 40, 44)" &&
        option[1].startsWith("rgba(255, 255, 255"),
      `An option of a select in the dark is ${option.join(" on ")}.`,
    );
    await page.emulateMedia({ colorScheme: wasDark ? "dark" : "light" });
    // Promptline starts with one empty document, its start page with the button into
    // the chat, the ideas for the chat and the parts that come at once. The sample
    // opens from it in its place, as the document was untouched; a new tab comes
    // beside, and a click shows the other, which keeps its own drawing; a tab closed
    // comes back with the command that reopens it.
    await page.waitForSelector(
      '#start-page:not([hidden]) [data-start="chat"]',
      { timeout: 10_000 },
    );
    const start = await page.$$eval("#start-page [data-add]", (all) =>
      all.map((each) => each.dataset.add).join(),
    );
    expect(
      start === "finger-box,cake-topper,test-grid,qr-code,icon,template" &&
        (await page.$("#start-page textarea")) === null,
      `The start page offers ${start} at once, and a field of its own: ${(await page.$("#start-page textarea")) !== null}.`,
    );
    await startPageRoom(page, app);
    const firstNames = await page.$$eval("#doc-tabs .doc-name", (all) =>
      all.map((each) => each.textContent).join(),
    );
    expect(
      firstNames === "Untitled",
      `Promptline starts with the tabs ${firstNames}.`,
    );
    await page.click('#start-page [data-start="sample"]');
    await page.waitForFunction(
      () =>
        document.querySelectorAll("#doc-tabs [data-tab]").length === 1 &&
        document.querySelector("#title")?.textContent === "Sample Project" &&
        Number(document.querySelector("#canvas").dataset.objects) > 20,
      null,
      { timeout: 10_000 },
    );
    await page.click("#doc-tabs [data-new-tab]");
    await page.waitForFunction(
      () =>
        document.querySelectorAll("#doc-tabs [data-tab]").length === 2 &&
        document
          .querySelector("#doc-tabs [data-tab]:nth-child(2)")
          ?.getAttribute("aria-selected") === "true" &&
        document.querySelector("#canvas").dataset.objects === "0",
      null,
      { timeout: 5_000 },
    );
    const names = await page.$$eval("#doc-tabs .doc-name", (all) =>
      all.map((each) => each.textContent).join(),
    );
    expect(
      names === "Sample Project,Untitled",
      `A new tab came beside the sample, in the tabs ${names}.`,
    );
    await page.click("#doc-tabs [data-tab]:first-child");
    await page.waitForFunction(
      () => Number(document.querySelector("#canvas").dataset.objects) > 20,
      null,
      { timeout: 5_000 },
    );
    await page.click("#doc-tabs [data-tab]:nth-child(2)");
    await page.waitForFunction(
      () =>
        document
          .querySelector("#doc-tabs [data-tab]:nth-child(2)")
          ?.getAttribute("aria-selected") === "true" &&
        document.querySelector("#canvas").dataset.objects === "0",
      null,
      { timeout: 5_000 },
    );
    await page.click("#doc-tabs [data-new-tab]");
    await page.waitForFunction(
      () => document.querySelectorAll("#doc-tabs [data-tab]").length === 3,
      null,
      { timeout: 5_000 },
    );
    await page.evaluate(() => window.app.project("close-tab"));
    await page.waitForFunction(
      () =>
        document.querySelectorAll("#doc-tabs [data-tab]").length === 2 &&
        document
          .querySelector("#doc-tabs [data-tab]:nth-child(2)")
          ?.getAttribute("aria-selected") === "true",
      null,
      { timeout: 5_000 },
    );
    // The tab closed last comes back, and goes again.
    await page.evaluate(() => window.app.project("reopen-tab"));
    await page.waitForFunction(
      () => document.querySelectorAll("#doc-tabs [data-tab]").length === 3,
      null,
      { timeout: 5_000 },
    );
    await page.evaluate(() => window.app.project("close-tab"));
    await page.waitForFunction(
      () =>
        document.querySelectorAll("#doc-tabs [data-tab]").length === 2 &&
        document
          .querySelector("#doc-tabs [data-tab]:nth-child(2)")
          ?.getAttribute("aria-selected") === "true",
      null,
      { timeout: 5_000 },
    );
    // Promptline starts empty; the steps draw on the shapes of the welcome drawing
    // of the tests, put in as one step.
    expect(
      (await page.$eval("#canvas", (canvas) => canvas.dataset.objects)) === "0",
      "Promptline doesn't start with an empty artboard.",
    );
    const welcome = welcomeDocument();
    await page.evaluate(
      (operations) => window.app.edit("Welcome", operations),
      welcome.layers.flatMap((layer) =>
        layer.objects.map((id, index) => ({
          type: "add-object",
          layer: layer.id,
          index,
          object: welcome.objects[id],
        })),
      ),
    );
    await page.waitForFunction(
      (count) => document.querySelector("#canvas").dataset.objects === count,
      String(Object.keys(welcome.objects).length),
      { timeout: 5_000 },
    );
    // "More …" of the inspector starts closed; opened, it stays open, here and
    // after a restart. The steps then find it open.
    const panel = await page.$eval(
      '.segmented [aria-selected="true"]',
      (tab) => tab.dataset.panel,
    );
    await page.click('[data-panel="layers"]');
    await page.click('#layers .node[data-object="frame"]');
    await page.click('[data-panel="inspector"]');
    expect(
      (await page.$('#panel-inspector [data-more][aria-expanded="false"]')) !==
        null &&
        (await page.$("#panel-inspector #more-actions[hidden]")) !== null,
      "More … of the inspector isn't closed at first.",
    );
    await page.click("#panel-inspector [data-more]");
    await page.waitForFunction(
      () =>
        JSON.parse(
          localStorage.getItem("promptline.inspector.open") ?? "[]",
        ).join() === "more",
      null,
      { timeout: 5_000 },
    );
    await page.keyboard.press("Escape");
    await page.click(`[data-panel="${panel}"]`);
    await steps(page, app);
    const asked = await askedNetwork(app);
    expect(
      asked.length === 0,
      `The walk would send beyond this computer, to ${asked.join(", ")}: give what lies there a stand-in.`,
    );
  } finally {
    for (const [name, value] of systemTemp) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
    await page.evaluate(
      (settings) => window.app.setSettings(settings),
      original,
    );
    // A test that failed half way leaves changes; the window closes without asking,
    // so that no question waits for an answer that never comes.
    await app.evaluate(({ BrowserWindow }) => {
      for (const window of BrowserWindow.getAllWindows()) {
        window.removeAllListeners("close");
      }
    });
  }
}

/**
 * The walk through the app, one step after the other, each by the name that
 * PROMPTLINE_E2E_ONLY takes, and last those that it can't go without, as the drawing or
 * the chat that they leave is what it goes on with.
 */
const WALK = [
  ["start", startSteps],
  ["device-sheet", deviceSheetSteps],
  ["mat", matSteps],
  ["composer", composerSteps],
  ["tools-and-points", toolsAndPointsSteps],
  ["shapes", shapeSteps],
  ["combine", combineSteps],
  ["letters", lettersSteps],
  ["library", librarySteps],
  ["text-and-artboard", textAndArtboardSteps],
  ["project", projectSteps, ["composer"]],
  ["project-pictures", projectPictureSteps, ["project"]],
  ["canvas-menus", canvasMenuSteps],
  ["project-close", projectCloseSteps, ["project"]],
  ["settings", settingsSteps],
  ["sharing", (page, app) => sharingSteps(page, app, { expect })],
  ["window", windowSteps, ["settings"]],
  ["order", orderSteps],
  ["plates", platesSteps],
  ["xtool-again", xtoolAgainSteps],
  ["orders", ordersSteps],
  ["results", resultsSteps],
  ["rotary", (page, app) => rotarySteps(page, app, { expect })],
  [
    "wrap",
    (page, app) =>
      wrapSteps(page, app, { expect, mcpClient, callTool, menuCommand }),
    ["settings"],
  ],
  ["c1-tools", c1ToolsSteps],
  ["multi-device", multiDeviceSteps],
  ["laser-modules", laserModulesSteps],
  ["o1-print", o1PrintSteps],
  ["o1-passes", o1PassesSteps],
  ["plate-machines", plateMachinesSteps],
  ["fill-rule", fillRuleSteps],
  ["clean-up", cleanUpSteps],
  ["round-trace", roundTraceSteps],
  [
    "vectorize-sheet",
    (page) => vectorizeSheetSteps(page, { expect }),
    ["plates"],
  ],
  ["trace-colors", (page) => traceColorsSteps(page, { expect }), ["plates"]],
  ["small-parts", (page) => smallPartsSteps(page, { expect })],
  ["split", splitSteps],
  ["newest-document", newestDocumentSteps],
  ["background", backgroundSteps, ["plates"]],
  ["picture-on-part", pictureOnPartSteps, ["settings"]],
  ["large-picture", largePictureSteps, ["settings"]],
  [
    "many-pictures",
    (page, app) =>
      manyPicturesSteps(page, app, { expect, mcpClient, callTool }),
  ],
  [
    "open-large",
    (page, app) => openLargeSteps(page, app, { expect, mcpClient, callTool }),
  ],
  ["large-path", largePathSteps],
  ["review", reviewSteps, ["settings"]],
  ["thin-web", thinWebSteps, ["settings"]],
  ["print-cut", printCutSteps, ["settings"]],
  ["o1-series", o1SeriesSteps, ["settings"]],
  [
    "sure-photo",
    (page, app) =>
      surePhotoSteps(page, {
        expect,
        fitView: async () => {
          await menuCommand(app, "zoom-fit");
          await viewRests(page);
        },
      }),
  ],
  [
    "trace-blank",
    (page, app) => traceBlankSteps(page, app, { expect, mcpClient, callTool }),
    ["settings"],
  ],
  ["start-scan", startScanSteps],
  ["by-hand", (page) => byHandSteps(page, { expect, pointOnPage, viewRests })],
  [
    "import",
    (page, app) =>
      importSteps(page, app, { expect, folder: runTemp, menuCommand }),
  ],
  ["gone-file", (page) => goneFileSteps(page, { expect, folder: runTemp })],
  [
    "start-material",
    (page) => startMaterialSteps(page, { expect, pointOnPage, viewRests }),
  ],
  [
    "align-marks",
    (page, app) =>
      alignMarksSteps(page, app, { expect, mcpClient, callTool, until }),
  ],
  [
    "device-test",
    (page, app) => deviceTestSteps(page, app, { expect, mcpClient, callTool }),
  ],
  ["stand-by-place", standByPlaceSteps, ["settings"]],
  ["preview", previewSteps],
  ["preview-photo", previewPhotoSteps],
  ["stall", stallSteps],
  [
    "web",
    (page, app) =>
      webSteps(page, app, { expect, mcpClient, callTool, useFakeClaude }),
  ],
  ["phone", phoneSteps],
  [
    "phone-large-drawing",
    (page, app) =>
      phoneLargeDrawingSteps(page, app, { expect, pairPhone, unpairPhone }),
  ],
  [
    "phone-page",
    (_page, app) =>
      phonePageSteps((address) => phoneWindow(app, address), { expect }),
  ],
  ["speed", speedSteps],
  ["long-chat", longChatSteps],
  ["history", historySteps],
  ["canvas", canvasSteps],
  ["given-files", givenFilesSteps],
  ["materials", materialsSteps],
  ["material-picker", materialPickerSteps],
  ["sizes", sizesSteps],
  ["pdf", pdfSteps],
  ["xcs-chat", xcsChatSteps],
  ["webp", webpSteps],
  ["agent-gaps", agentGapsSteps],
  ["edit", editSteps],
  ["nest-live", nestLiveSteps],
  ["chat-picture", chatPictureSteps, ["sizes"]],
  ["gif-tempo", gifTempoSteps],
  ["model3d", model3dSteps],
  ["crystal", crystalSteps],
  [
    "image3d",
    (page, app) =>
      image3dSteps(page, app, { expect, mcpClient, callTool, protoField }),
  ],
  [
    "text",
    (page, app) => textSteps(page, app, { expect, mcpClient, callTool }),
  ],
  [
    "dictation",
    (page, app) =>
      dictationSteps(page, app, { expect, menuCommand, protoField }),
  ],
  ["incremental-solidcraft", incrementalSolidcraftSteps],
  [
    "generators",
    (page, app) =>
      generatorSteps(page, app, { expect, mcpClient, callTool, recordMenus }),
  ],
  ["fit", (page, app) => fitSteps(page, app, { expect })],
  [
    "papercraft",
    (page, app) => papercraftSteps(page, app, { expect, mcpClient, callTool }),
  ],
  ["flat", (page) => flatSteps(page, { expect, mcpClient, callTool })],
  [
    "thickness",
    (page, app) => thicknessSteps(page, app, { expect, mcpClient, callTool }),
  ],
  ["sketch", sketchSteps, ["chat-picture"]],
  ["depth", depthSteps],
  ["upscale", upscaleSteps],
  ["batch", batchSteps],
  ["stream", streamSteps],
  ["answer-undo", answerUndoSteps],
  [
    "rare-sheets",
    (page, app) =>
      rareSheetSteps(page, app, { expect, useEchoAgent, agentSays }),
  ],
  ["limit", limitSteps],
  ["material-test", materialTestSteps],
  ["photo", photoSteps],
  ["codes", codesSteps],
  [
    "lettering",
    (page, app) => letteringSteps(page, app, { expect, menuCommand }),
  ],
  ["names", (page, app) => namesSteps(page, app, { expect, menuCommand })],
  [
    "goods",
    (page, app) =>
      goodsSteps(page, app, { expect, mcpClient, callTool, menuCommand }),
  ],
  [
    "blanks",
    (page, app) =>
      blankSteps(page, app, {
        expect,
        menuCommand,
        mcpClient,
        callTool,
        useFakeClaude,
      }),
  ],
  [
    "stock",
    (page, app) =>
      stockSteps(page, app, {
        expect,
        menuCommand,
        mcpClient,
        callTool,
        useFakeClaude,
      }),
  ],
  [
    "workshop",
    (page, app) => workshopSteps(page, app, { expect, menuCommand }),
  ],
  ["mirror", (page, app) => mirrorSteps(page, app, { expect })],
  ["stamp", stampSteps],
  ["inlay", inlaySteps],
  ["personalize", personalizeSteps],
  ["commands", commandSteps],
  ["keys", (page, app) => keysSteps(page, app, { expect, recordMenus })],
  ["parts", (page, app) => partsSteps(page, app, { expect })],
  ["crowded-tabs", (page, app) => crowdedTabsSteps(page, app, { expect })],
  ["one-at-a-time", (page, app) => oneAtATimeSteps(page, app, { expect })],
  ["pointer", pointerSteps],
  ["bed", bedSteps],
  ["phone-live", phoneLiveSteps],
  ["live", liveSteps],
];

/** Where the second half of the walk begins, which takes as long as the first. */
const SECOND_HALF = "speed";

/** Walks through the app, or takes the steps alone that the environment asks for. */
async function steps(page, app) {
  const took = [];
  for (const [name, step] of chosenSteps(WALK, SECOND_HALF, process.env)) {
    const since = performance.now();
    await step(page, app).catch((error) => {
      throw new Error(`The step ${name}: ${error.message}`, { cause: error });
    });
    took.push([name, performance.now() - since]);
  }
  console.log(stepTimes(took));
}

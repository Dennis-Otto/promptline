// The end-to-end test of Promptline, which scripts/e2e-app.mjs runs once the app has
// opened its window and its page reaches nothing of Node: in the step App of
// scripts/check.sh, and with --installed in the checks of the installers. It gets the
// page of the first window and the app of Playwright.

import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { unzipSync } from "fflate";
import { gifOf } from "../src/main/solidcraft/views.ts";
import { codePayload } from "../src/shared/document/code-spec.ts";
import { packProject } from "../src/shared/document/file.ts";
import { qrModules } from "../src/shared/document/qr.ts";
import { documentSvg } from "../src/shared/document/svg.ts";
import { startVariantsEdit } from "../src/shared/document/variants.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { filledModules, readQr } from "./code-raster.ts";
import { traceBlankSteps } from "./e2e-blank.mjs";
import { generatorSteps } from "./e2e-generators.mjs";
import { manyPicturesSteps } from "./e2e-many-pictures.mjs";
import { papercraftSteps } from "./e2e-papercraft.mjs";
import { phoneLargeDrawingSteps } from "./e2e-phone-fast.mjs";
import { stillsSteps } from "./e2e-stills.mjs";
import { fakeLive, fakePlace, makeVideo } from "./live-fake.mjs";
import { longChatEntries } from "./long-chat.ts";
import { sizedPdf, textPdf, twoPagesPdf } from "./pdf-fixtures.ts";

/**
 * Native menus that the main process builds are recorded in globalThis.recordedMenus
 * instead of shown: each is still a real menu, whose popup does nothing, so that the
 * menu bar of macOS, which opening a project builds again, still takes it. The menu
 * bar itself isn't recorded.
 */
async function recordMenus(app) {
  await app.evaluate(({ Menu }) => {
    globalThis.recordedMenus = [];
    globalThis.buildMenu ??= Menu.buildFromTemplate.bind(Menu);
    Menu.buildFromTemplate = (template) => {
      const menu = globalThis.buildMenu(template);
      if (template[0]?.role !== "appMenu") {
        globalThis.recordedMenus.push(template);
        menu.popup = () => {};
      }
      return menu;
    };
  });
}

/** Fails with what the page shows instead of what it should. */
function expect(ok, what) {
  if (!ok) {
    throw new Error(what);
  }
}

/** The variables that tmpdir() reads, on Windows and on the other systems. */
const TEMP_VARIABLES = ["TEMP", "TMP", "TMPDIR"];

/**
 * The temp folder of this run alone, which test() makes in the system's and gives the
 * test and the app's main process as theirs: each file that a step or the app puts
 * into the temp folder lies beside this run's own, never beside those of a run started
 * at the same time, such as from another session, which a step that lists a folder
 * would see. It goes once the process ends, after the app closed.
 */
let runTemp = "";

/**
 * Makes the temp folder of this run, and removes it when the process ends: after
 * e2e-app.mjs closed the app, as Windows removes no file that the app still holds. A
 * folder that stays all the same doesn't fail the test, which passed or failed before.
 */
function makeRunTemp() {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-run-"));
  process.once("exit", () => {
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
    } catch (error) {
      console.warn(`The temp folder of the run stays: ${error.message}`);
    }
  });
  return folder;
}

/**
 * Removes the app's data of this run when the process ends, after e2e-app.mjs closed
 * the app: the folder `promptline-e2e-data-XXXXXX` that e2e-app.mjs of the blueprint
 * makes in the system's temp folder for PROMPTLINE_USER_DATA and leaves there, some
 * 10 MB a run. Only a folder of that name directly in the system's temp folder, never
 * the user's own data. A folder that stays all the same doesn't fail the test.
 */
function removeRunData(folder, systemTemp) {
  const same = (one, other) =>
    process.platform === "win32"
      ? one.toLowerCase() === other.toLowerCase()
      : one === other;
  const resolved = path.resolve(folder);
  if (
    !path.basename(resolved).startsWith("promptline-e2e-data-") ||
    !same(path.dirname(resolved), path.resolve(systemTemp))
  ) {
    return;
  }
  process.once("exit", () => {
    try {
      rmSync(resolved, { recursive: true, force: true, maxRetries: 5 });
    } catch (error) {
      console.warn(`The app's data of the run stays: ${error.message}`);
    }
  });
}

/**
 * Runs the steps in English, whatever language the system has, and switches to German
 * once on the way; the user's own settings come back at the end, whatever happens.
 */
export default async function test(page, app) {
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
  // Without motion, so that each step finds the page where it ends.
  await page.emulateMedia({ reducedMotion: "reduce" });
  // The temp folder of this run, in the test and in the app's main process, which keeps
  // it until it closes.
  runTemp = makeRunTemp();
  removeRunData(
    await app.evaluate(({ app }) => app.getPath("userData")),
    path.dirname(runTemp),
  );
  const systemTemp = TEMP_VARIABLES.map((name) => [name, process.env[name]]);
  const ownTemp = Object.fromEntries(
    TEMP_VARIABLES.map((name) => [name, runTemp]),
  );
  Object.assign(process.env, ownTemp);
  // Never the real model that makes pictures sharp: a step gives a tiny one of its own.
  await app.evaluate(
    (_electron, set) => {
      Object.assign(process.env, set);
    },
    { ...NO_UPSCALE_MODEL, ...ownTemp },
  );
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

/** The steps of the test, in English. */
async function steps(page, app) {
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
    drawn.objects === "4" && drawn.skipped === "0",
    `The canvas drew ${JSON.stringify(drawn)}, not the 3 shapes and the title of the welcome document.`,
  );

  // The page reaches only the calls of window.app.
  const calls = await page.evaluate(() =>
    Object.keys(globalThis.app ?? {}).sort(),
  );
  expect(
    calls.join() ===
      "addMaterial,addMaterialSample,agentLimits,agentReadiness,allowMcpClient,answerAgentView,answerAlert,answerCompare,answerGeometry,answerModelStills,answerPicture,answerWebp,appearance,cancelPictures,chat,chatLog,chatModels,chatPicture,checkUpdates,checkpoint,closeTab,contextMenu,copyText,cutter,deleteMaterial,deleteRecipe,deleteTemplate,depthMap,depthModel,document,documentWhole,downloadFile,downloadUpdate,dropFile,edit,exportSelection,fileMenu,fontBytes,fonts,geometryProgress,goToStep,guidePictures,guideRead,guideSave,history,inlay,installUpdate,laser,loadFont,materials,mcpClients,model3d,modelStillsProgress,nest,nestCancel,onAgentLimits,onAgentView,onAlert,onChatEvent,onChatReplaced,onCompare,onCutterButton,onDepthProgress,onDocumentChanged,onGeometry,onLaserButton,onLiveFrames,onLiveState,onLiveView,onMaterials,onMenuCommand,onModelStills,onMosaicProgress,onNestProgress,onOpenSettings,onPicture,onPlateShown,onPrinterButton,onProjectChanged,onScanProgress,onSettingsChanged,onTabsChanged,onTurnsChanged,onUpdate,onUpdateOpen,onWebp,onWindowShown,openFile,openIssue,openRecent,openUpdatePage,orderFiles,papercraft,papercraftFile,pastePdf,personalize,personalizePlan,phone,pickPicture,picturePpi,plate,printPass,printer,problemReport,project,providerKeys,readClipboard,recentFiles,recipes,redo,redoTurn,regionEdit,removeProviderKey,renameTemplate,reportProblem,restoreMaterials,retryChat,revokeMcpClient,saveMaterial,saveRecipe,saveTemplate,selectTab,setProviderKey,setSettings,settings,solidcraft,steerChat,stopChat,styleReference,tabAction,tabs,templates,turnBefore,undo,undoTurn,updateState,upscaleModel,warmChat,workflow,writeClipboard",
    `The page reaches more than the calls of window.app: ${calls.join(", ")}`,
  );
  // What the status bar hides doesn't show, such as the live video, which no X1 paired
  // offers, though every button has a display of its own.
  const hiddenShown = await page.evaluate(() =>
    [...document.querySelectorAll("#statusbar [hidden]")].map((each) => [
      each.id || each.className,
      getComputedStyle(each).display,
    ]),
  );
  expect(
    hiddenShown.some(([id]) => id === "toggle-live") &&
      hiddenShown.every(([, display]) => display === "none"),
    `The status bar shows what it hides: ${JSON.stringify(hiddenShown)}.`,
  );
  // A client allowed in the settings calls the MCP server by its token: its picture of
  // the canvas, which CanvasKit draws, matches the exported SVG, which Chromium draws,
  // pixel by pixel; taken back, the client gets 401. Another Promptline open on this
  // computer may hold the port, so only the CI insists on the server.
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("End-to-end test"),
  );
  expect(
    allowed.token?.startsWith("pl_") &&
      (allowed.command === null || allowed.command.includes(allowed.token)),
    `No token for a new MCP client: ${JSON.stringify(allowed)}`,
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  expect(
    url !== null || !process.env.CI,
    "The MCP server of the app didn't start.",
  );
  if (url !== null) {
    const client = new Client({ name: "e2e", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: {
          headers: { authorization: `Bearer ${allowed.token}` },
        },
      }),
    );
    const preview = await client.callTool({
      name: "render_preview",
      arguments: {},
    });
    await client.close();
    const png = preview.content.find((each) => each.type === "image")?.data;
    expect(png, "render_preview gave no picture.");
    // The picture is kept as a file of the chat in the app's data, where it stays
    // after a restart, not in a temporary folder.
    const keptFile = preview.content
      .filter((each) => each.type === "text")
      .map((each) => each.text)
      .join("\n")
      .match(/files? of the chat, .*?: (.+)$/m)?.[1];
    const dataFolder = await app.evaluate(({ app }) => app.getPath("userData"));
    expect(
      keptFile &&
        path
          .relative(
            path.join(dataFolder, "chat-files", "tool-pictures"),
            keptFile,
          )
          .split(path.sep).length === 2,
      `render_preview kept its picture at ${keptFile}, not in ${dataFolder}.`,
    );
    const shown = await page.evaluate(() => window.app.document());
    const compared = await page.evaluate(
      async ({ png, svg }) => {
        const load = (src) =>
          new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error("A picture didn't load."));
            image.src = src;
          });
        const drawn = await load(`data:image/png;base64,${png}`);
        const exported = await load(`data:image/svg+xml;base64,${svg}`);
        const { width, height } = drawn;
        const pixelsOf = (image) => {
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext("2d");
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, width, height);
          context.drawImage(image, 0, 0, width, height);
          return context.getImageData(0, 0, width, height).data;
        };
        const a = pixelsOf(drawn);
        const b = pixelsOf(exported);
        const at = (x, y) => (y * width + x) * 4;
        const near = (from, i, to, x, y) => {
          // A pixel matches when the other picture has one alike within a pixel,
          // so that smoothing along an edge doesn't count.
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
                continue;
              }
              const j = at(nx, ny);
              if (
                Math.abs(from[i] - to[j]) <= 64 &&
                Math.abs(from[i + 1] - to[j + 1]) <= 64 &&
                Math.abs(from[i + 2] - to[j + 2]) <= 64
              ) {
                return true;
              }
            }
          }
          return false;
        };
        let ink = 0;
        let differing = 0;
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const i = at(x, y);
            const inked =
              Math.min(a[i], a[i + 1], a[i + 2], b[i], b[i + 1], b[i + 2]) <
              250;
            if (!inked) {
              continue;
            }
            ink += 1;
            if (!near(a, i, b, x, y) || !near(b, i, a, x, y)) {
              differing += 1;
            }
          }
        }
        return { width, height, ink, differing };
      },
      {
        png,
        svg: Buffer.from(documentSvg(shown).svg).toString("base64"),
      },
    );
    expect(
      compared.ink > 1000 && compared.differing <= compared.ink * 0.01,
      `The canvas and the exported SVG differ: ${JSON.stringify(compared)}`,
    );
    console.log(`Canvas and SVG: ${JSON.stringify(compared)}`);

    // A nesting of an agent shows each way that it tries on the canvas, above it what
    // it tries, and goes once the step is there; the step is taken back after.
    await page.evaluate(() => {
      globalThis.looks = [];
      window.app.onNestProgress((look) =>
        globalThis.looks.push(
          look && {
            kind: look.kind,
            tries: look.tries,
            shown: !document.querySelector("#nest-look")?.hidden,
          },
        ),
      );
    });
    const shapes = Object.entries(shown.objects)
      .filter(([, object]) => object.kind !== "text")
      .map(([id]) => id);
    const nester = new Client({ name: "e2e-nest", version: "1.0.0" });
    await nester.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: {
          headers: { authorization: `Bearer ${allowed.token}` },
        },
      }),
    );
    // The frame keeps its room: copies of the star fit only on the free border around
    // it, and counting them places none.
    const counted = await nester.callTool({
      name: "count_fits",
      arguments: { ids: ["star"] },
    });
    const fits = counted.isError ? null : JSON.parse(counted.content[0].text);
    const uncounted = await page.evaluate(() => window.app.document());
    expect(
      fits?.count > 0 &&
        !fits.capped &&
        Object.keys(uncounted.objects).length ===
          Object.keys(shown.objects).length,
      `count_fits answered ${JSON.stringify(counted)}`,
    );
    // A cake topper of the chat, which the window draws, as one step.
    const topped = await nester.callTool({
      name: "add_cake_topper",
      arguments: { text: "Ben", stakes: 1 },
    });
    const made = topped.isError ? null : JSON.parse(topped.content[0].text);
    const withTopper = await page.evaluate(() => window.app.document());
    expect(
      made !== null &&
        withTopper.groups?.[made.group]?.topper?.stakes === 1 &&
        withTopper.objects[made.path]?.kind === "path",
      `add_cake_topper answered ${JSON.stringify(topped)}`,
    );
    await page.evaluate(() => window.app.undo());
    const nested = await nester.callTool({
      name: "nest_objects",
      arguments: { ids: shapes },
    });
    await nester.close();
    expect(!nested.isError, `nest_objects failed: ${JSON.stringify(nested)}`);
    await page.waitForFunction(() => globalThis.looks.at(-1) === null);
    const looks = await page.evaluate(() => globalThis.looks);
    // The ways that it tries, a few each second, each later than the one before.
    const tries = looks.filter(
      (look) => look?.kind === "nesting" && look.tries > 0,
    );
    expect(
      tries.length > 0 &&
        tries.every(
          (look, at) => at === 0 || look.tries > (tries[at - 1]?.tries ?? 0),
        ),
      `The nesting showed no tries, one after the other: ${JSON.stringify(looks)}`,
    );
    const bar = await page.evaluate(() => {
      const shown = document.querySelector("#nest-look");
      return (
        shown && { hidden: shown.hidden, role: shown.getAttribute("role") }
      );
    });
    expect(
      bar?.hidden === true && bar.role === "status",
      `The bar of the nesting didn't go: ${JSON.stringify(bar)}`,
    );
    await page.evaluate(() => window.app.undo());

    // Christmas balls with names, nine for a board of 300 × 213 mm that takes eight:
    // turned, the agent's nesting lays eight on the board, the way that leaves the
    // largest rest, and the ninth on a second plate, and counts eight that fit beside the
    // ninth. They lie on a layer of their own, the others hidden, as what shows on the
    // board keeps its room in the count.
    const ballsAdded = await page.evaluate(async () => {
      const circle = (cx, cy, r) =>
        `M${cx + r} ${cy} A${r} ${r} 0 1 1 ${cx - r} ${cy} A${r} ${r} 0 1 1 ${cx + r} ${cy} Z`;
      const d = `${circle(37, 53.28, 37)} M29.6 18.5 L44.4 18.5 L44.4 11.1 L29.6 11.1 Z ${circle(37, 5.55, 5.55)}`;
      const before = await window.app.document();
      const layer = "e2e-balls";
      const index = 0;
      return window.app.edit("Add balls", [
        ...before.layers.map((each) => ({
          type: "update-layer",
          id: each.id,
          patch: { visible: false },
        })),
        {
          type: "add-layer",
          layer: {
            ...before.layers[0],
            id: layer,
            name: "Balls",
            visible: true,
            locked: false,
            objects: [],
          },
          index: 0,
        },
        {
          type: "set-bed",
          bed: {
            shown: false,
            kept: false,
            zone: [
              [
                [20, 20],
                [320, 20],
                [320, 233],
                [20, 233],
              ],
            ],
          },
        },
        ...Array.from({ length: 9 }, (_, at) => ({
          type: "add-object",
          layer,
          index: index + at,
          object: {
            id: `ball${at}`,
            name: `Ball ${at}`,
            kind: "path",
            d,
            transform: [1, 0, 0, 1, 1000 + at * 100, 1000],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
          },
        })),
      ]);
    });
    expect(ballsAdded === null, `The balls weren't added: ${ballsAdded}`);
    const baller = new Client({ name: "e2e-balls", version: "1.0.0" });
    await baller.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: {
          headers: { authorization: `Bearer ${allowed.token}` },
        },
      }),
    );
    const ballIds = Array.from({ length: 9 }, (_, at) => `ball${at}`);
    const ballsNested = await baller.callTool({
      name: "nest_objects",
      arguments: { ids: ballIds, turn: true },
    });
    const ballsLaid = ballsNested.isError
      ? null
      : JSON.parse(ballsNested.content[0].text);
    const ballsOnBoard = await page.evaluate(async (ids) => {
      const shown = await window.app.document();
      return ids.filter((id) => {
        const [, , , , e, f] = shown.objects[id].transform;
        return e < 400 && f < 400;
      }).length;
    }, ballIds);
    expect(
      ballsLaid?.left === 0 &&
        ballsLaid.plates === 2 &&
        ballsLaid.turned >= 8 &&
        ballsOnBoard === 8,
      `nest_objects laid ${JSON.stringify(ballsNested)}, ${ballsOnBoard} on the board`,
    );
    await page.evaluate(() => window.app.undo());
    // The first ball beside the board, the others far off: eight more fit.
    await page.evaluate(() =>
      window.app.edit("Move", [
        {
          type: "update-object",
          id: "ball0",
          patch: { transform: [1, 0, 0, 1, 330, 40] },
        },
      ]),
    );
    const ballsCounted = await baller.callTool({
      name: "count_fits",
      arguments: { ids: ["ball0"], turn: true },
    });
    await baller.close();
    const ballFits = ballsCounted.isError
      ? null
      : JSON.parse(ballsCounted.content[0].text);
    expect(
      ballFits?.count === 8,
      `count_fits of a ball answered ${JSON.stringify(ballsCounted)}`,
    );
    await page.evaluate(() => window.app.undo());
    await page.evaluate(() => window.app.undo());

    // An agent finds the heart by its German word and puts it in, centred on the
    // artboard, as the window computes its outline; undo takes it back.
    const iconAgent = new Client({ name: "e2e-icons", version: "1.0.0" });
    await iconAgent.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: {
          headers: { authorization: `Bearer ${allowed.token}` },
        },
      }),
    );
    const found = await iconAgent.callTool({
      name: "search_icons",
      arguments: { query: "Herz", limit: 3 },
    });
    const added = await iconAgent.callTool({
      name: "add_icon",
      arguments: { icon: "Herz", name: "Herz innen", size: 40 },
    });
    await iconAgent.close();
    const foundIcons = JSON.parse(found.content[0].text).icons;
    const addedIcon = JSON.parse(added.content[0].text);
    const withIcon = await page.evaluate(() => window.app.document());
    const heart = withIcon.objects[addedIcon.id];
    expect(
      foundIcons[0]?.name === "heart" &&
        addedIcon.icon === "heart" &&
        heart?.kind === "path" &&
        heart.name === "Herz innen" &&
        heart.style.fill === "#000000",
      `The agent's heart didn't come in: ${JSON.stringify({ foundIcons, addedIcon })}`,
    );
    await page.evaluate(() => window.app.undo());
  }
  await page.evaluate(
    (id) => window.app.revokeMcpClient(id),
    allowed.client.id,
  );
  if (url !== null) {
    const refused = await fetch(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${allowed.token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: "{}",
    });
    expect(
      refused.status === 401,
      `A client taken back got ${refused.status}, not 401.`,
    );
  }

  const laserCalls = await page.evaluate(() =>
    Object.keys(globalThis.app.laser).sort().join(),
  );
  expect(
    laserCalls ===
      "align,alignMarks,cancelMosaic,capture,captureMeasured,captureMosaic,cutPrint,discover,forget,live,measure,pair,status",
    `The page reaches more of the X1 than its calls: ${laserCalls}`,
  );

  const cutterCalls = await page.evaluate(() =>
    Object.keys(globalThis.app.cutter).sort().join(),
  );
  expect(
    cutterCalls === "cut,discover,forget,free,pair,scan,startScan,status",
    `The page reaches more of the C1 than its calls: ${cutterCalls}`,
  );

  // The title bar names the device that the drawing is set up for, and opens the sheet
  // of the xTool devices: with no device paired, it searches the network for the X1
  // and the C1 at once.
  const deviceButton = (...names) =>
    page.waitForFunction(
      (names) =>
        names.includes(
          document.querySelector(".device-button-name")?.textContent,
        ),
      names,
      { timeout: 5_000 },
    );
  await deviceButton("xTool X1");
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
  // The C1 chosen in the list sets the artboard to its mat as one step, which undo
  // takes back.
  const artboard = await page.evaluate(
    async () => (await window.app.document()).artboard,
  );
  await page.click('#laser-sheet [data-laser="use:c1"]');
  await page.waitForSelector(
    '#laser-sheet [data-laser="use:c1"][aria-current="true"] .device-used',
    { timeout: 15_000 },
  );
  const used = await page.evaluate(
    async () => (await window.app.document()).artboard,
  );
  expect(
    used.machine === "c1" && used.width === 304.8 && used.height === 304.8,
    `Choosing the C1 made the artboard ${JSON.stringify(used)}.`,
  );
  await deviceButton("xTool C1");
  await page.evaluate(() => window.app.undo());
  await deviceButton("xTool X1");
  const undone = await page.evaluate(
    async () => (await window.app.document()).artboard,
  );
  expect(
    JSON.stringify(undone) === JSON.stringify(artboard),
    `Undo left the artboard ${JSON.stringify(undone)}, not ${JSON.stringify(artboard)}.`,
  );
  // The O1 chosen in the list sets the artboard to its large board. Unpaired, it fetches
  // the last scan of its board that xTool Studio keeps, here a small board drawn for the
  // test with a white card on it: the artboard becomes the small board, the scan lies
  // under the drawing and the card is found, as one step that undo takes back.
  const printerCalls = await page.evaluate(() =>
    Object.keys(globalThis.app.printer).sort().join(),
  );
  expect(
    printerCalls ===
      "blanks,board,cut,discover,forget,jig,jigFill,pair,parts,scan,startScan,status,trace",
    `The page reaches more of the O1 than its calls: ${printerCalls}`,
  );
  await page.click('#laser-sheet [data-laser="use:o1"]');
  await page.waitForSelector(
    '#laser-sheet [data-laser="use:o1"][aria-current="true"] .device-used',
    { timeout: 15_000 },
  );
  // The O1 only prints: the cuts of the drawing go to the X1, and the button names both
  // devices of the steps.
  await deviceButton("xTool O1", "O1 → X1");
  const onO1 = await page.evaluate(
    async () => (await window.app.document()).artboard,
  );
  expect(
    onO1.machine === "o1" && onO1.width === 330 && onO1.height === 420,
    `Choosing the O1 made the artboard ${JSON.stringify(onO1)}.`,
  );
  const studio = mkdtempSync(path.join(tmpdir(), "promptline-studio-"));
  const shownBoard = path.join(
    studio,
    "DT002/diagnostic/O1/backup/board-background/small-board/UV_PRINT/02_UV_PRINT_getACBSImage/output",
  );
  mkdirSync(shownBoard, { recursive: true });
  // At 2 pixels per mm, 5 mm beyond the board's edges, the card 50 × 70 mm at 132, 26.
  const boardJpeg = await app.evaluate(({ nativeImage }) => {
    const [width, height] = [680, 264];
    const bitmap = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const [u, v] = [x / 2 - 5, y / 2 - 5];
        const board = u >= 0 && v >= 0 && u < 330 && v < 122;
        const card = u >= 132 && v >= 26 && u < 182 && v < 96;
        const grey = card ? 235 : board ? 84 : 20;
        bitmap.writeUInt32LE(
          ((255 << 24) | (grey << 16) | (grey << 8) | grey) >>> 0,
          (y * width + x) * 4,
        );
      }
    }
    return nativeImage
      .createFromBitmap(bitmap, { width, height })
      .toJPEG(95)
      .toString("base64");
  });
  writeFileSync(
    path.join(shownBoard, "1.jpeg"),
    Buffer.from(boardJpeg, "base64"),
  );
  await app.evaluate((_, folder) => {
    process.env.PROMPTLINE_STUDIO_STAND_IN = folder;
  }, studio);
  await page.click('#laser-sheet [data-laser="board-scan"]:not([disabled])');
  await page.waitForFunction(
    () =>
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent.includes("small board lies under the drawing"),
    null,
    { timeout: 15_000 },
  );
  const scannedBoard = await page.evaluate(async () => {
    const { artboard, bed } = await window.app.document();
    return {
      artboard,
      camera: bed?.photo?.camera,
      pieces: bed?.pieces?.length,
      said: document.querySelector('#laser-sheet [role="status"]').textContent,
    };
  });
  expect(
    scannedBoard.artboard.machine === "o1-small" &&
      scannedBoard.artboard.height === 122 &&
      scannedBoard.camera === "board" &&
      scannedBoard.pieces === 1 &&
      scannedBoard.said.includes("Found 1 piece(s)"),
    `The scan of the O1's board gave ${JSON.stringify(scannedBoard)}.`,
  );
  await bedLayerSteps(app, page);
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await deviceButton("xTool X1");
  const beforeO1 = await page.evaluate(
    async () => (await window.app.document()).artboard,
  );
  expect(
    JSON.stringify(beforeO1) === JSON.stringify(artboard),
    `Undo left the artboard ${JSON.stringify(beforeO1)} after the O1's scan.`,
  );
  await app.evaluate(() => {
    delete process.env.PROMPTLINE_STUDIO_STAND_IN;
  });
  rmSync(studio, { recursive: true, force: true });
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="close"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="close"]');
  expect(
    !(await page.evaluate(() => document.querySelector("#laser-sheet").open)),
    "The sheet of the xTool devices didn't close.",
  );
  // The menu File opens it too, as xTool Devices…, and the toolbar shows a laser.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "devices",
    ),
  );
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
  await page.click('#laser-sheet [data-laser="close"]');
  // With an X1 paired, as the main process says it, the sheet shows its controls; in
  // German, whose labels are the longest, no button breaks its label onto a second
  // line or reaches past the sheet.
  const unpaired = await page.evaluate(() => window.app.laser.status());
  const laserStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("laser-status");
      ipcMain.handle("laser-status", () => status);
    }, status);
  await laserStatus({
    paired: true,
    ip: "192.0.2.10",
    name: "xTool X1",
    serial: null,
    busy: false,
  });
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="capture"]:not([disabled])',
    { timeout: 15_000 },
  );
  const crowded = await page.evaluate(() => {
    const sheet = document.querySelector("#laser-form").getBoundingClientRect();
    return [...document.querySelectorAll("#laser-sheet button")]
      .filter(
        (button) =>
          button.scrollHeight > button.clientHeight + 1 ||
          button.getBoundingClientRect().right > sheet.right + 1,
      )
      .map((button) => button.textContent);
  });
  expect(
    crowded.length === 0,
    `Buttons of the sheet of the X1 break or overflow: ${crowded.join(", ")}`,
  );
  // The question before the head moves comes in a window of Promptline's own, over
  // the main one, which only that window answers (0306): it looks like the app's
  // alerts, gives its page nothing but the question, and Escape cancels; its default
  // button measures, which fails here, as no X1 is there.
  const askedToMeasure = async (answer) => {
    const opened = app.waitForEvent("window", { timeout: 15_000 });
    const measured = page.evaluate(() =>
      window.app.laser.measure([[150, 100]]),
    );
    const question = await opened;
    await question.waitForFunction(
      () => document.activeElement?.matches("#confirm button.default"),
      null,
      { timeout: 15_000 },
    );
    await app.evaluate(
      ({ BrowserWindow }) =>
        new Promise((resolve) => {
          const shown = () =>
            BrowserWindow.getAllWindows().find(
              (each) =>
                each.webContents.getURL().endsWith("/confirm.html") &&
                each.isVisible(),
            );
          const until = Date.now() + 10_000;
          const look = () =>
            shown() || Date.now() > until ? resolve() : setTimeout(look, 50);
          look();
        }),
    );
    const shape = await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows().find((each) =>
        each.webContents.getURL().endsWith("/confirm.html"),
      );
      return {
        visible: window?.isVisible(),
        modal: window?.isModal(),
        parent: Boolean(window?.getParentWindow()),
      };
    });
    // The window takes the height of its question, which on macOS may come a moment
    // after it shows.
    const fits = await question
      .waitForFunction(
        () => document.body.scrollHeight <= innerHeight + 1,
        null,
        { timeout: 5_000 },
      )
      .then(
        () => true,
        () => false,
      );
    const look = await question.evaluate(() => ({
      title: document.querySelector("#alert-title")?.textContent,
      buttons: [...document.querySelectorAll("#confirm button")].map(
        (button) => button.textContent,
      ),
      page: typeof window.app,
      calls: Object.keys(window.confirmation).sort().join(),
      sizes: [
        document.body.scrollHeight,
        innerHeight,
        document.querySelector("#confirm")?.getBoundingClientRect().height,
      ],
    }));
    look.fits = fits;
    // The answer closes the window, which may come before the key or the click ends.
    await answer(question).catch((error) => {
      if (!question.isClosed()) {
        throw error;
      }
    });
    return { shape, look, measured: await measured };
  };
  const declinedMove = await askedToMeasure((question) =>
    question.keyboard.press("Escape"),
  );
  expect(
    declinedMove.shape.visible &&
      declinedMove.shape.modal &&
      declinedMove.shape.parent &&
      declinedMove.look.title === "Mit dem roten Punkt messen?" &&
      declinedMove.look.buttons.length === 2 &&
      declinedMove.look.buttons[1] === "Messen" &&
      declinedMove.look.page === "undefined" &&
      declinedMove.look.calls === "answer,fit,request" &&
      declinedMove.look.fits &&
      declinedMove.measured.ok === true &&
      declinedMove.measured.value === null,
    `The question before the head moves came as ${JSON.stringify(declinedMove)}`,
  );
  const allowedMove = await askedToMeasure((question) =>
    question.click("#confirm button.default"),
  );
  const questionsLeft = await app.evaluate(
    ({ BrowserWindow }) =>
      new Promise((resolve) => {
        const left = () =>
          BrowserWindow.getAllWindows().filter(
            (each) =>
              !each.isDestroyed() &&
              each.webContents.getURL().endsWith("/confirm.html"),
          ).length;
        const until = Date.now() + 5_000;
        const look = () =>
          left() === 0 || Date.now() > until
            ? resolve(left())
            : setTimeout(look, 50);
        look();
      }),
  );
  expect(
    allowedMove.measured.ok === false && questionsLeft === 0,
    `Measuring after the yes gave ${JSON.stringify(allowedMove.measured)}, ${questionsLeft} questions left open`,
  );
  // The height, measured as in xTool Studio: the button, then a click on the
  // material in the picture. The main process stands in for the X1 here, with 49.31 mm
  // at the first point and a tenth more at each next one; its question before the
  // head moves is its own (0306). The thickness of the field stays the material's.
  await app.evaluate(({ ipcMain }) => {
    globalThis.measuredAt = [];
    ipcMain.removeHandler("laser-measure");
    ipcMain.handle("laser-measure", (_event, points) => {
      globalThis.measuredAt.push(points);
      const heights = points.map(([x, y], index) => ({
        x,
        y,
        height: Math.round((49.31 + index / 10) * 100) / 100,
      }));
      const sum = heights.reduce((total, { height }) => total + height, 0);
      return {
        ok: true,
        value: {
          heights,
          height: Math.round((sum / heights.length) * 100) / 100,
          straightened: false,
        },
      };
    });
  });
  const thicknessField = '#laser-sheet[open] input[name="thickness"]';
  const thicknessBefore = await page.inputValue(thicknessField);
  const measureButton = '#laser-sheet [data-laser="measure"]:not([disabled])';
  const picking = () =>
    page.evaluate(() => ({
      sheet: document.querySelector("#laser-sheet").open,
      hint: !document.querySelector("#pick-hint")?.hidden,
      canvas: document.querySelector("#canvas").dataset.measuring === "true",
    }));
  await page.click(measureButton);
  await page.waitForSelector("#pick-hint:not([hidden])");
  const choosing = await picking();
  expect(
    !choosing.sheet && choosing.hint && choosing.canvas,
    `Measure Height doesn't hand the click to the picture: ${JSON.stringify(choosing)}`,
  );
  // Escape gives the choice up; the sheet comes back as it was.
  await page.keyboard.press("Escape");
  await page.waitForSelector("#laser-sheet[open]");
  const given = await picking();
  expect(
    given.sheet && !given.hint && !given.canvas,
    `Escape doesn't give up the choice of the point: ${JSON.stringify(given)}`,
  );
  await page.click(measureButton);
  await page.waitForSelector("#pick-hint:not([hidden])");
  const picture = await page.locator("#canvas").boundingBox();
  const pictureMiddle = [
    picture.x + picture.width / 2,
    picture.y + picture.height / 2,
  ];
  await page.mouse.click(pictureMiddle[0], pictureMiddle[1]);
  const statusOf = (start) =>
    page.waitForFunction(
      (start) =>
        document
          .querySelector('#laser-sheet[open] [role="status"]')
          ?.textContent?.startsWith(start),
      start,
      { timeout: 15_000 },
    );
  await statusOf("Höhe 49,3 mm");
  const told = await page.textContent('#laser-sheet [role="status"]');
  const points = await app.evaluate(() => globalThis.measuredAt);
  const thicknessKept = await page.inputValue(thicknessField);
  expect(
    told ===
      "Höhe 49,3 mm gemessen, wie xTool Studio sie zeigt. Das nächste Foto liegt auf dieser Höhe." &&
      thicknessKept === thicknessBefore &&
      points.length === 1 &&
      points[0].length === 1 &&
      points[0][0].every(Number.isFinite),
    `Measuring at a point says ${told} for ${JSON.stringify(points)}, the thickness ${thicknessKept}, not ${thicknessBefore}`,
  );
  // Several points: each click marks its point with its number, and Enter measures
  // them all at once; the hint counts them and has its own button for it.
  await page.click(
    '#laser-sheet [data-laser="measure-points"]:not([disabled])',
  );
  await page.waitForSelector("#pick-hint:not([hidden])");
  await page.mouse.click(pictureMiddle[0] - 40, pictureMiddle[1]);
  await page.mouse.click(pictureMiddle[0] + 40, pictureMiddle[1]);
  await page.waitForSelector('#marks[data-heights="2"]');
  const chosen = await page.evaluate(() => ({
    hint: document.querySelector("#pick-hint span")?.textContent,
    go: document.querySelector("#pick-hint .pick-go")?.textContent,
    marks: [...document.querySelectorAll("#marks .height-mark.pending")].map(
      (mark) => mark.textContent,
    ),
  }));
  expect(
    chosen.hint === "2 von 9 Punkten: Klicke weitere an oder auf „Messen“." &&
      chosen.go === "Messen" &&
      chosen.marks.join() === "1,2",
    `Choosing two points shows ${JSON.stringify(chosen)}`,
  );
  await page.keyboard.press("Enter");
  await statusOf("2 Punkte gemessen");
  const toldPoints = await page.textContent('#laser-sheet [role="status"]');
  const pointsMeasured = await app.evaluate(() => globalThis.measuredAt);
  const unmarked = await page.getAttribute("#marks", "data-heights");
  expect(
    toldPoints ===
      "2 Punkte gemessen: 49,3 bis 49,4 mm, im Mittel 49,4 mm. Das nächste Foto liegt auf dieser Höhe." &&
      pointsMeasured.length === 2 &&
      pointsMeasured[1].length === 2 &&
      pointsMeasured[1][0][0] < pointsMeasured[1][1][0] &&
      unmarked === "0",
    `Measuring two points says ${toldPoints} for ${JSON.stringify(pointsMeasured)}, ${unmarked} marks left`,
  );
  // A measurement in the document, as the main process makes it a step: the sheet
  // says what photos lie at, and the canvas leaves the heights off, where they would
  // stand in the way of the drawing. The step of the measurement, chosen in the
  // history, marks each point with its height until the history goes elsewhere or
  // its panel closes. Forget drops the height as a step of its own.
  await page.evaluate(() =>
    window.app.edit("Measure the height", [
      {
        type: "set-bed",
        bed: {
          shown: true,
          kept: false,
          heights: [
            { x: 120, y: 90, height: 49.31 },
            { x: 300, y: 160, height: 49.52 },
          ],
        },
      },
    ]),
  );
  await page.waitForSelector("#laser-sheet[open] .laser-height");
  const measuredNow = await page.evaluate(() => ({
    kept: document.querySelector("#laser-sheet .laser-height span")
      ?.textContent,
    marks: document.querySelector("#marks")?.dataset.heights,
  }));
  expect(
    measuredNow.kept === "Fotos liegen auf der gemessenen Höhe von 49,4 mm." &&
      measuredNow.marks === "0",
    `A measurement of two points shows ${JSON.stringify(measuredNow)}`,
  );
  await page.click('#laser-sheet [data-laser="close"]');
  const panelBefore = await page.getAttribute(
    '[data-panel][aria-selected="true"]',
    "data-panel",
  );
  await page.click('[data-panel="history"]');
  const measuredStep = await page.evaluate(() => {
    const steps = [...document.querySelectorAll("#history .step button")];
    const button = steps.find(
      (each) => each.querySelector(".label")?.textContent === "Höhe messen",
    );
    return button ? Number(button.dataset.step) : null;
  });
  expect(
    measuredStep !== null,
    "The history shows no step that measured the height.",
  );
  await page.click(`#history [data-step="${measuredStep}"]`);
  await page.waitForSelector('#marks[data-heights="2"]');
  const marked = await page.evaluate(() =>
    [...document.querySelectorAll("#marks .height-mark")].map(
      (mark) => mark.textContent,
    ),
  );
  expect(
    marked.join("|") === "1 · 49,3 mm|2 · 49,5 mm",
    `The step of the measurement marks ${JSON.stringify(marked)}`,
  );
  // Another step chosen takes them off, and so does another panel.
  await page.click(`#history [data-step="${measuredStep - 1}"]`);
  await page.waitForSelector('#marks[data-heights="0"]');
  await page.click(`#history [data-step="${measuredStep}"]`);
  await page.waitForSelector('#marks[data-heights="2"]');
  await page.click(`[data-panel="${panelBefore}"]`);
  await page.waitForSelector('#marks[data-heights="0"]');
  await page.click('[data-command="laser"]');
  await page.click('#laser-sheet [data-laser="forget-height"]:not([disabled])');
  await page.waitForFunction(
    () => !document.querySelector("#laser-sheet .laser-height"),
  );
  const forgotten = await page.evaluate(async () => ({
    heights: (await window.app.document()).bed?.heights,
    step: (await window.app.history()).done.at(-1)?.label,
    marks: document.querySelector("#marks")?.dataset.heights,
  }));
  expect(
    forgotten.heights === undefined &&
      forgotten.step === "Forget the measured height" &&
      forgotten.marks === "0",
    `Forget left ${JSON.stringify(forgotten)}`,
  );
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="capture"]:not([disabled])',
    { timeout: 15_000 },
  );
  // A photo suggests the material that its largest piece looks like, and one click
  // takes it for the layers, as one step. The main process stands in for the X1.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("laser-capture");
    ipcMain.handle("laser-capture", () => ({
      ok: true,
      value: {
        pieces: [
          {
            box: { x: 10, y: 10, width: 200, height: 150 },
            area: 30_000,
            grey: 180,
            holes: 0,
          },
        ],
        loops: 1,
        area: 28_000,
        material: {
          kind: "poplar",
          material: "poplar-3",
          certainty: 0.8,
          surface: { hue: 42, chroma: 0.2, lightness: 0.72, texture: 4 },
        },
      },
    }));
  });
  await page.click('#laser-sheet [data-laser="capture"]:not([disabled])');
  await page.waitForSelector(
    '#laser-sheet .laser-suggestion [data-laser="take"]:not([disabled])',
    { timeout: 15_000 },
  );
  const suggested = await page.evaluate(() => {
    const row = document.querySelector("#laser-sheet .laser-suggestion");
    const take = row.querySelector("button");
    return {
      text: row.querySelector("span").textContent,
      wraps: take.scrollHeight > take.clientHeight + 1,
    };
  });
  expect(
    suggested.text === "Sieht aus wie Pappelsperrholz" && !suggested.wraps,
    `The photo suggests ${JSON.stringify(suggested)}`,
  );
  await page.click('#laser-sheet [data-laser="take"]');
  await page.waitForFunction(
    () =>
      !document.querySelector("#laser-sheet .laser-suggestion") &&
      document.querySelector('#laser-sheet select[name="material"]')?.value ===
        "poplar-3",
    null,
    { timeout: 15_000 },
  );
  const takenLayers = await page.evaluate(async () =>
    (await window.app.document()).layers.map((layer) => layer.laser),
  );
  expect(
    takenLayers.some((laser) => laser?.power === 55 && laser?.speed === 15),
    `Taking poplar left the layers at ${JSON.stringify(takenLayers)}`,
  );
  await page.evaluate(() => window.app.undo());
  // The photo with its height in one go: the main process stands in for the X1, as
  // if the user let the head move and the red dot found 49.31 mm on the largest piece.
  await app.evaluate(({ ipcMain }) => {
    globalThis.measuredGiven = [];
    ipcMain.removeHandler("laser-capture-measured");
    ipcMain.handle("laser-capture-measured", (_event, thickness) => {
      globalThis.measuredGiven.push(thickness);
      return {
        ok: true,
        value: {
          pieces: [
            {
              box: { x: 10, y: 10, width: 200, height: 150 },
              area: 30_000,
              grey: 180,
              holes: 0,
            },
          ],
          loops: 1,
          area: 28_000,
          material: null,
          measured: { result: "measured", at: [110, 85], height: 49.31 },
          height: 49.31,
        },
      };
    });
  });
  await page.click(
    '#laser-sheet [data-laser="capture-measured"]:not([disabled])',
  );
  await statusOf("1 Materialstück(e) gefunden");
  const withHeight = await page.textContent('#laser-sheet [role="status"]');
  const givenThickness = await app.evaluate(() => globalThis.measuredGiven);
  const thicknessAfter = await page.inputValue(thicknessField);
  expect(
    withHeight ===
      "1 Materialstück(e) gefunden: 280 cm² zum Platzieren. Höhe 49,3 mm gemessen, wie xTool Studio sie zeigt. Das Foto liegt jetzt auf dieser Höhe." &&
      givenThickness.length === 1 &&
      thicknessAfter === thicknessBefore,
    `The photo with its height says ${withHeight} for ${JSON.stringify(givenThickness)}, the thickness ${thicknessAfter}`,
  );
  // The detail photo of the close camera: the main process stands in for the X1, says
  // how far it is, and waits for the cancel, which ends it after the photo of the
  // moment; the sheet shows the bar and then what became of it.
  await app.evaluate(({ ipcMain }) => {
    globalThis.mosaicAsked = [];
    ipcMain.removeHandler("laser-capture-mosaic");
    ipcMain.handle("laser-capture-mosaic", async (event, thickness, area) => {
      globalThis.mosaicAsked.push([thickness, area]);
      event.sender.send("laser-mosaic-progress", 0, 2);
      event.sender.send("laser-mosaic-progress", 1, 2);
      await new Promise((resolve) => {
        globalThis.mosaicCancel = resolve;
      });
      return { ok: true, value: { result: "cancelled", done: 1, of: 2 } };
    });
    ipcMain.removeHandler("laser-cancel-mosaic");
    ipcMain.handle("laser-cancel-mosaic", () => globalThis.mosaicCancel?.());
  });
  await page.click(
    '#laser-sheet [data-laser="capture-mosaic"]:not([disabled])',
  );
  await page.waitForSelector(
    '#laser-sheet .laser-progress progress[value="1"]',
    { timeout: 15_000 },
  );
  const progressed = await page.textContent(
    "#laser-sheet .laser-progress span",
  );
  await page.click('#laser-sheet [data-laser="cancel-mosaic"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent?.startsWith("Nach 1 von 2 Fotos abgebrochen"),
    null,
    { timeout: 15_000 },
  );
  const mosaicAsked = await app.evaluate(() => globalThis.mosaicAsked);
  expect(
    progressed === "Detailfoto: 1 von 2 Fotos …" &&
      mosaicAsked.length === 1 &&
      mosaicAsked[0][0] === givenThickness[0],
    `The detail photo said ${progressed} for ${JSON.stringify(mosaicAsked)}`,
  );
  // Each photo lands on the canvas as it is taken: the main process sends the detail
  // photo so far as the bed's photo under the drawing. The sheet steps out of the way,
  // the bar above the canvas counts the photos, and Escape ends it after the photo of
  // the moment, when the sheet comes back and says what became of it.
  const beforeLook = await page.evaluate(() => window.app.document());
  await app.evaluate(({ ipcMain, nativeImage }, shown) => {
    globalThis.mosaicLooked = [];
    ipcMain.removeHandler("laser-capture-mosaic");
    ipcMain.handle("laser-capture-mosaic", async (event, thickness) => {
      // The first photo, 20 × 10 mm at 2 px/mm, clear where no photo lies yet.
      const pixels = Buffer.alloc(40 * 20 * 4);
      for (let at = 0; at < 40 * 20; at += 1) {
        pixels.set(at % 40 < 20 ? [40, 160, 220, 255] : [0, 0, 0, 0], at * 4);
      }
      const src = `data:image/png;base64,${nativeImage
        .createFromBitmap(pixels, { width: 40, height: 20 })
        .toPNG()
        .toString("base64")}`;
      const photo = {
        src,
        x: 100,
        y: 100,
        width: 20,
        height: 10,
        taken: new Date().toISOString(),
        camera: "near",
        thickness,
      };
      event.sender.send("laser-mosaic-progress", 0, 9);
      event.sender.send("nest-progress", {
        kind: "mosaic",
        document: { ...shown, bed: { ...shown.bed, photo } },
        done: 1,
        of: 9,
        window: true,
      });
      event.sender.send("laser-mosaic-progress", 1, 9);
      await new Promise((resolve) => {
        globalThis.mosaicCancel = resolve;
      });
      event.sender.send("nest-progress", null);
      return { ok: true, value: { result: "cancelled", done: 1, of: 9 } };
    });
    ipcMain.removeHandler("laser-cancel-mosaic");
    ipcMain.handle("laser-cancel-mosaic", () => {
      globalThis.mosaicLooked.push("cancelled");
      globalThis.mosaicCancel?.();
    });
  }, beforeLook);
  await page.click(
    '#laser-sheet [data-laser="capture-mosaic"]:not([disabled])',
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#nest-look")?.hidden === false &&
      document.querySelector("#nest-look .try")?.textContent ===
        "1 von 9 Fotos",
    null,
    { timeout: 15_000 },
  );
  const growing = await page.evaluate(() => ({
    title: document.querySelector("#nest-look .title")?.textContent,
    stop: document.querySelector("#nest-look .nest-stop")?.hidden === false,
    tip: document.querySelector("#nest-look .nest-stop")?.dataset.tip,
    sheet: document.querySelector("#laser-sheet")?.open,
    photo: document.querySelector("#canvas")?.dataset.bedPhoto,
  }));
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () =>
      document.querySelector("#laser-sheet")?.open &&
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent?.startsWith("Nach 1 von 9 Fotos abgebrochen"),
    null,
    { timeout: 15_000 },
  );
  const afterLook = await page.evaluate(() => ({
    bar: document.querySelector("#nest-look")?.hidden,
    photo: document.querySelector("#canvas")?.dataset.bedPhoto,
  }));
  const looked = await app.evaluate(() => globalThis.mosaicLooked);
  const stillShown = await page.evaluate(() => window.app.document());
  expect(
    growing.title === "Detailfoto" &&
      growing.stop &&
      growing.tip === "Detailfoto abbrechen (Esc)" &&
      growing.sheet === false &&
      growing.photo === "true" &&
      afterLook.bar === true &&
      String(afterLook.photo) === String(beforeLook.bed?.photo !== undefined) &&
      JSON.stringify(looked) === '["cancelled"]' &&
      JSON.stringify(stillShown.bed ?? null) ===
        JSON.stringify(beforeLook.bed ?? null),
    `The detail photo grew on the canvas as ${JSON.stringify(growing)}, then ${JSON.stringify(afterLook)} after ${JSON.stringify(looked)}`,
  );
  // Pairing another device: the search leaves out the X1 that is paired already, and
  // says so where it finds nothing else.
  const discovered = (devices) =>
    app.evaluate(({ ipcMain }, devices) => {
      for (const channel of [
        "laser-discover",
        "cutter-discover",
        "printer-discover",
      ]) {
        ipcMain.removeHandler(channel);
      }
      ipcMain.handle("laser-discover", () => ({
        ok: true,
        value: devices.filter((each) => each.code === "JS001"),
      }));
      ipcMain.handle("cutter-discover", () => ({
        ok: true,
        value: devices.filter((each) => each.code === "DQ003"),
      }));
      ipcMain.handle("printer-discover", () => ({
        ok: true,
        value: devices.filter((each) => each.code === "DT002"),
      }));
    }, devices);
  const pairedX1 = {
    ip: "192.0.2.10",
    name: "xTool X1",
    serial: "X",
    firmware: "",
    code: "JS001",
  };
  const newC1 = {
    ip: "192.0.2.11",
    name: "xTool C1",
    serial: "C",
    firmware: "",
    code: "DQ003",
  };
  const newO1 = {
    ip: "192.0.2.12",
    name: "xTool O1",
    serial: "O",
    firmware: "",
    code: "DT002",
  };
  await discovered([pairedX1, newC1, newO1]);
  await page.click('#laser-sheet [data-laser="add"]:not([disabled])');
  await page.waitForSelector("#laser-sheet .laser-found li", {
    timeout: 15_000,
  });
  const offered = await page.$$eval(
    "#laser-sheet .laser-found li span",
    (rows) => rows.map((row) => row.textContent),
  );
  expect(
    offered.length === 2 &&
      offered[0].includes("192.0.2.11") &&
      offered[1] === "xTool O1 · 192.0.2.12",
    `The search offers ${JSON.stringify(offered)} to pair, with the X1 paired already.`,
  );
  await discovered([pairedX1]);
  await page.click('#laser-sheet [data-laser="search"]:not([disabled])');
  await page.waitForFunction(
    () =>
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent.includes("schon gekoppelt"),
    null,
    { timeout: 15_000 },
  );
  expect(
    (await page.$$("#laser-sheet .laser-found li")).length === 0,
    "The search offers the paired X1 to pair again.",
  );
  await page.click('#laser-sheet [data-laser="back"]:not([disabled])');
  await page.click('#laser-sheet [data-laser="close"]');
  await laserStatus(unpaired);
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");

  // With a scan of the C1 under the drawing and the C1 paired, as the main process
  // says it, Find free area makes the zone what of the card on the mat is still blank:
  // without the hole of an earlier cut and a word printed on it, a margin taken off.
  // The C1 has no part in it; undo takes the steps back.
  const c1Unpaired = await page.evaluate(() => window.app.cutter.status());
  const cutterStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("cutter-status");
      ipcMain.handle("cutter-status", () => status);
    }, status);
  await cutterStatus({
    paired: true,
    ip: "192.0.2.30",
    name: "xTool C1",
    serial: null,
    busy: false,
  });
  const bedBefore = await page.evaluate(
    async () => (await window.app.document()).bed ?? null,
  );
  // A scan of 200 × 160 mm at 2 pixels per mm: the lavender mat with its grid each
  // inch, a card from 20 to 180 mm across and 20 to 140 mm down, a hole from 30 to
  // 60 mm, and a word printed dark from 100 to 120 mm across, 40 to 50 mm down.
  const scanSrc = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 320;
    const context = canvas.getContext("2d");
    const fill = (colour, x, y, width, height) => {
      context.fillStyle = colour;
      context.fillRect(x, y, width, height);
    };
    fill("rgb(140,140,170)", 0, 0, 400, 320);
    for (let mm = 25.4; mm < 200; mm += 25.4) {
      fill("rgb(200,200,215)", Math.round(mm * 2), 0, 1, 320);
      fill("rgb(200,200,215)", 0, Math.round(mm * 2), 400, 1);
    }
    fill("rgb(220,215,195)", 40, 40, 320, 240);
    fill("rgb(140,140,170)", 60, 60, 60, 60);
    fill("rgb(30,30,30)", 200, 80, 40, 20);
    return canvas.toDataURL("image/png");
  });
  await page.evaluate(
    (src) =>
      window.app.edit("Probe scan", [
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: false,
            photo: {
              src,
              x: 0,
              y: 0,
              width: 200,
              height: 160,
              taken: "2026-12-06T08:00:00.000Z",
              camera: "scan",
              thickness: 0,
            },
          },
        },
      ]),
    scanSrc,
  );
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="use:c1"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="use:c1"]');
  await page.waitForSelector(
    '#laser-sheet [data-laser="free"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="free"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent.includes("cm² of the sheet are free"),
    null,
    { timeout: 15_000 },
  );
  // Whether a point lies in the zone, by the rule of even and odd.
  const inZone = (zone, [x, y]) =>
    zone.filter((loop) => {
      let crossed = false;
      for (let i = 0, j = loop.length - 1; i < loop.length; j = i, i += 1) {
        const [[xi, yi], [xj, yj]] = [loop[i], loop[j]];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
          crossed = !crossed;
        }
      }
      return crossed;
    }).length %
      2 ===
    1;
  const freeZone = await page.evaluate(
    async () => (await window.app.document()).bed?.zone ?? [],
  );
  expect(
    inZone(freeZone, [100, 120]) &&
      !inZone(freeZone, [110, 45]) &&
      !inZone(freeZone, [45, 45]) &&
      !inZone(freeZone, [10, 10]),
    `Find free area made the zone ${JSON.stringify(freeZone)}.`,
  );
  await page.click('#laser-sheet [data-laser="close"]');
  for (let step = 0; step < 3; step += 1) {
    await page.evaluate(() => window.app.undo());
  }
  const bedAfter = await page.evaluate(
    async () => (await window.app.document()).bed ?? null,
  );
  expect(
    JSON.stringify(bedAfter) === JSON.stringify(bedBefore),
    `Undo left the bed ${JSON.stringify(bedAfter)?.slice(0, 200)}.`,
  );

  // Cut around print: with a sheet printed with two squares under the drawing, cut_scan
  // without fetching draws a line around each on a layer that cuts, as one step. The
  // button of the sheet of the C1 says what its call drew; there the main process
  // answers for the C1, which the test never reaches.
  const printedBefore = await page.evaluate(() => window.app.document());
  // A scan of 120 × 100 mm at 4 pixels per mm: the mat with its grid, white paper from
  // 10 to 110 mm across and 10 to 90 mm down, a black square at 25 mm and a red one at
  // 60 mm across, both 10 mm wide.
  const printSrc = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 400;
    const context = canvas.getContext("2d");
    const fill = (colour, x, y, width, height) => {
      context.fillStyle = colour;
      context.fillRect(x * 4, y * 4, width * 4, height * 4);
    };
    fill("rgb(140,140,170)", 0, 0, 120, 100);
    for (let mm = 25.4; mm < 120; mm += 25.4) {
      fill("rgb(200,200,215)", mm - 0.25, 0, 0.5, 100);
      fill("rgb(200,200,215)", 0, mm - 0.25, 120, 0.5);
    }
    fill("rgb(245,245,240)", 10, 10, 100, 80);
    fill("rgb(20,20,20)", 25, 25, 10, 10);
    fill("rgb(220,40,40)", 60, 40, 10, 10);
    return canvas.toDataURL("image/png");
  });
  await page.evaluate(
    (src) =>
      window.app.edit("Probe print", [
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: false,
            photo: {
              src,
              x: 0,
              y: 0,
              width: 120,
              height: 100,
              taken: "2026-12-06T09:00:00.000Z",
              camera: "scan",
              thickness: 0,
            },
          },
        },
      ]),
    printSrc,
  );
  if (url !== null) {
    const printer = await page.evaluate(() =>
      window.app.allowMcpClient("Probe print"),
    );
    const cutClient = new Client({ name: "e2e-cut", version: "1.0.0" });
    await cutClient.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: {
          headers: { authorization: `Bearer ${printer.token}` },
        },
      }),
    );
    const cutResult = await cutClient.callTool({
      name: "cut_scan",
      arguments: { fetch: false },
    });
    await cutClient.close();
    await page.evaluate(
      (id) => window.app.revokeMcpClient(id),
      printer.client.id,
    );
    expect(!cutResult.isError, `cut_scan failed: ${JSON.stringify(cutResult)}`);
    const made = JSON.parse(
      cutResult.content.find((each) => each.type === "text")?.text ?? "{}",
    );
    const cutDocument = await page.evaluate(() => window.app.document());
    const cutLayer = cutDocument.layers.find((layer) =>
      layer.objects.includes(made.lines?.[0]),
    );
    expect(
      made.lines?.length === 2 &&
        cutLayer?.process === "cut" &&
        cutDocument.groups?.[made.group]?.name === "Scan cut 1",
      `cut_scan drew ${JSON.stringify(made)} on ${JSON.stringify(cutLayer)}.`,
    );
    await page.evaluate(() => window.app.undo());
  }
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("cutter-cut");
    ipcMain.handle("cutter-cut", () => ({
      ok: true,
      value: {
        width: 120,
        height: 100,
        taken: "2026-12-06T09:00:00.000Z",
        shapes: 2,
      },
    }));
  });
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="use:c1"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="use:c1"]');
  await page.waitForSelector(
    '#laser-sheet [data-laser="cut-scan"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="cut-scan"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector('#laser-sheet [role="status"]')
        ?.textContent.includes("2 cut line(s) around the print"),
    null,
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="close"]');
  // What the steps changed: the bed, the layers, the objects and the artboard.
  const changedOf = (document) =>
    JSON.stringify({
      bed: document.bed ?? null,
      layers: document.layers.map((layer) => [layer.id, layer.process]),
      objects: Object.keys(document.objects).sort(),
      artboard: document.artboard,
    });
  const printedState = changedOf(printedBefore);
  for (let step = 0; step < 5; step += 1) {
    if (
      changedOf(await page.evaluate(() => window.app.document())) ===
      printedState
    ) {
      break;
    }
    await page.evaluate(() => window.app.undo());
  }
  const printedAfter = changedOf(
    await page.evaluate(() => window.app.document()),
  );
  expect(
    printedAfter === printedState,
    `Undo didn't take the print and its cut back: ${printedAfter.slice(0, 300)} is not ${printedState.slice(0, 300)}.`,
  );
  await cutterStatus(c1Unpaired);

  // A sticker sheet on the mat of the C1: its sheet starts cut through with a peel tab
  // and holds each German label on one line, the peel help closed for a kiss-cut
  // sheet. Filled, each sticker is a group, the kiss cuts lie on a layer below the cuts
  // through, and the sheet starts with that choice the next time. Undo takes it back.
  // Add peel tabs, and the chat's sheet with a peel border that the window computes,
  // do the same.
  const stickerBefore = await page.evaluate(() => window.app.document());
  const stickerPanel = await page.$eval(
    '.segmented [aria-selected="true"]',
    (tab) => tab.dataset.panel,
  );
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.evaluate(
    (index) =>
      window.app.edit("Probe sticker", [
        {
          type: "set-artboard",
          artboard: { width: 304.8, height: 304.8, machine: "c1" },
        },
        {
          type: "add-object",
          layer: "layer-1",
          index,
          object: {
            id: "Probe",
            kind: "ellipse",
            name: "Probe",
            transform: [1, 0, 0, 1, 60, 60],
            style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
            process: null,
            radiusX: 12,
            radiusY: 12,
          },
        },
      ]),
    stickerBefore.layers.find((layer) => layer.id === "layer-1").objects.length,
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="Probe"]');
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector [data-act="sticker-sheet"]');
  await page.waitForSelector("#sticker-sheet[open]");
  const stickerForm = await page.evaluate(() => {
    const form = document.querySelector("#sticker-sheet-form");
    const sheet = form.getBoundingClientRect();
    const peel = form.querySelector('select[name="peel"]');
    return {
      cut: form.querySelector('select[name="cut"]').value,
      peel: peel.value,
      open: !peel.disabled,
      custom: form.querySelector('[data-part="custom"]').hidden,
      crowded: [
        ...document.querySelectorAll(
          "#sticker-sheet button, #sticker-sheet label > span:first-child, #sticker-sheet select",
        ),
      ]
        .filter(
          (element) =>
            (element.tagName !== "SELECT" &&
              element.getClientRects().length > 1) ||
            element.scrollWidth > element.clientWidth + 1 ||
            element.getBoundingClientRect().right > sheet.right + 1,
        )
        .map((element) => element.textContent),
    };
  });
  expect(
    stickerForm.cut === "through" &&
      stickerForm.peel === "tab" &&
      stickerForm.open &&
      stickerForm.custom &&
      stickerForm.crowded.length === 0,
    `The sheet of a sticker sheet starts as ${JSON.stringify(stickerForm)}.`,
  );
  await page.selectOption('#sticker-sheet-form select[name="cut"]', "kiss");
  expect(
    await page.$eval(
      '#sticker-sheet-form select[name="peel"]',
      (select) => select.disabled,
    ),
    "The peel help stays open for a sheet that is kiss cut.",
  );
  await page.selectOption('#sticker-sheet-form select[name="cut"]', "through");
  await page.selectOption('#sticker-sheet-form select[name="size"]', "a5");
  await page.click('#sticker-sheet-form button[type="submit"]');
  await page.waitForSelector("#sticker-sheet[open]", { state: "detached" });
  const sheetDocument = await page.evaluate(() => window.app.document());
  const kissAt = sheetDocument.layers.findIndex(
    (layer) => layer.cutMode === "kiss",
  );
  const throughAt = sheetDocument.layers.findIndex(
    (layer) => layer.cutMode === "through",
  );
  const stickerCount = Object.values(sheetDocument.groups ?? {}).filter(
    (group) => /^Sticker \d+$/.test(group.name),
  ).length;
  expect(
    kissAt >= 0 &&
      kissAt < throughAt &&
      sheetDocument.layers[kissAt].name === "Halbschnitt" &&
      sheetDocument.layers[kissAt].objects.length === stickerCount &&
      stickerCount > 10 &&
      sheetDocument.objects.Probe === undefined,
    `The sticker sheet made ${stickerCount} stickers on ${JSON.stringify(sheetDocument.layers.map((layer) => [layer.name, layer.cutMode, layer.objects.length]))}.`,
  );
  // The next sheet starts with A5.
  await page.click('#panel-inspector [data-act="sticker-sheet"]');
  await page.waitForSelector("#sticker-sheet[open]");
  expect(
    (await page.inputValue('#sticker-sheet-form select[name="size"]')) === "a5",
    "The sticker sheet forgot the size chosen last.",
  );
  await page.click('#sticker-sheet-form [data-sticker-sheet="cancel"]');
  await page.waitForSelector("#sticker-sheet[open]", { state: "detached" });
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    async () => Boolean((await window.app.document()).objects.Probe),
    null,
    { timeout: 5_000 },
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="Probe"]');
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector [data-act="peel-tabs"]');
  await page.waitForFunction(
    async () =>
      (await window.app.document()).layers.some(
        (layer) => layer.cutMode === "kiss" && layer.objects.length === 1,
      ),
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  if (url !== null) {
    const stickerAgent = await page.evaluate(() =>
      window.app.allowMcpClient("Probe sticker"),
    );
    const stickerClient = new Client({ name: "e2e-sticker", version: "1.0.0" });
    await stickerClient.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: {
          headers: { authorization: `Bearer ${stickerAgent.token}` },
        },
      }),
    );
    const sheetResult = await stickerClient.callTool({
      name: "add_sticker_sheet",
      arguments: { ids: ["Probe"], size: "a5", peel: "border", marks: false },
    });
    await stickerClient.close();
    await page.evaluate(
      (id) => window.app.revokeMcpClient(id),
      stickerAgent.client.id,
    );
    const bordered = await page.evaluate(() => window.app.document());
    const borders = Object.values(bordered.objects).filter((object) =>
      object.name.endsWith("peel border"),
    );
    expect(
      !sheetResult.isError && borders.length > 10,
      `add_sticker_sheet with a peel border made ${borders.length}: ${JSON.stringify(sheetResult).slice(0, 300)}.`,
    );
    await page.evaluate(() => window.app.undo());
  }
  await page.evaluate(() => window.app.undo());
  await page.click(`[data-panel="${stickerPanel}"]`);
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");
  const stickerAfter = changedOf(
    await page.evaluate(() => window.app.document()),
  );
  expect(
    stickerAfter === changedOf(stickerBefore),
    `Undo didn't take the sticker sheet back: ${stickerAfter.slice(0, 300)}.`,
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

  // A file chosen for the chat waits as a chip above the field, which its button takes
  // off again.
  await page.setInputFiles('.composer input[name="files"]', {
    name: "sketch.png",
    mimeType: "image/png",
    buffer: Buffer.from("png"),
  });
  await page.waitForSelector(".pending-files .pending-file", {
    timeout: 5_000,
  });
  await page.click(".pending-files .remove-file");
  await page.waitForSelector(".pending-files .pending-file", {
    state: "detached",
    timeout: 5_000,
  });
  // The field keeps the focus for the message; the keys of the tools need it gone.
  expect(
    await page.evaluate(
      () => document.activeElement?.getAttribute("name") === "prompt",
    ),
    "Taking a file off didn't give the field of the message the focus.",
  );
  // The parts of a large project at once, 52 SVG files: 50 wait as chips, and one
  // line of the chat names the two left out, not a line for each.
  const failuresBefore = await page.$$eval(
    "#messages .message.failure",
    (lines) => lines.length,
  );
  await page.setInputFiles(
    '.composer input[name="files"]',
    Array.from({ length: 52 }, (_, n) => ({
      name: `${String(n).padStart(2, "0")}_Teil.svg`,
      mimeType: "image/svg+xml",
      buffer: Buffer.from("<svg/>"),
    })),
  );
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".pending-files .pending-file").length === 50,
    null,
    { timeout: 5_000 },
  );
  const leftOut = await page.$$eval("#messages .message.failure", (lines) =>
    lines.map((line) => line.textContent),
  );
  expect(
    leftOut.length === failuresBefore + 1 &&
      /50.*50_Teil\.svg, 51_Teil\.svg\.$/.test(leftOut.at(-1)),
    `52 files left ${JSON.stringify(leftOut.slice(failuresBefore))} in the chat.`,
  );
  for (let left = 50; left > 0; left -= 1) {
    await page.click(".pending-files .remove-file");
  }
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".pending-files .pending-file").length === 0,
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  // Shift+Enter starts a new line of the message, which stays unsent.
  await page.focus('.composer textarea[name="prompt"]');
  await page.keyboard.type("A box");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("with a lid");
  const lines = await page.evaluate(() => ({
    value: document.querySelector('textarea[name="prompt"]').value,
    sent: document.querySelectorAll("#messages .message.user").length,
  }));
  expect(
    lines.value === "A box\nwith a lid" && lines.sent === 0,
    `Shift+Enter made ${JSON.stringify(lines)}.`,
  );
  await page.fill('.composer textarea[name="prompt"]', "");
  await page.evaluate(() => document.activeElement?.blur());

  // The pace under the chat is a setting, kept as soon as it is chosen.
  const pace = await page.evaluate(
    async () => (await window.app.settings()).chatEffort,
  );
  for (const chosen of ["low", pace]) {
    await page.selectOption("#chat-effort", chosen);
    await page.waitForFunction(
      async (value) => (await window.app.settings()).chatEffort === value,
      chosen,
      { timeout: 5_000 },
    );
  }

  // A message to an agent that doesn't start fails, and Send again sends it once more,
  // each time as a message of its own with one button to send it again; a command
  // that no system has keeps Claude Code out of the test.
  await page.evaluate(() =>
    window.app.setSettings({ claudeCommand: "promptline-no-such-agent" }),
  );
  await page.fill('.composer textarea[name="prompt"]', "Hello");
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await page.waitForSelector("#messages .retry-row .retry", {
    timeout: 20_000,
  });
  await page.$eval("#messages .retry-row .retry", (button) => button.click());
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#messages .message.user").length === 2 &&
      document.querySelectorAll("#messages .retry-row").length === 1 &&
      !document.body.classList.contains("thinking"),
    null,
    { timeout: 20_000 },
  );
  // A reply of the agent has a button that copies it as it was written.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", {
      type: "text",
      text: "A **box** of 3 mm",
    }),
  );
  await page.hover("#messages .message.agent:last-child");
  await page.$eval("#messages .message.agent:last-child .copy", (button) =>
    button.click(),
  );
  await page.waitForSelector(
    '#messages .message.agent:last-child .copy[data-copied="true"]',
    { timeout: 5_000 },
  );
  const copied = await app.evaluate(({ clipboard }) => clipboard.readText());
  expect(copied === "A **box** of 3 mm", `The reply copied as "${copied}".`);
  // A chat longer than its panel shows the newest reply whole, with the space below it,
  // apart from the dots of the agent at work.
  await page.evaluate(() => {
    document.querySelector("#messages").style.maxHeight = "120px";
    document.body.classList.add("thinking");
  });
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", {
      type: "text",
      text: "The train: wheels of module 1.5, each turned so that its teeth stand in the gaps of the one before.",
    }),
  );
  await page.waitForFunction(
    () => document.querySelectorAll("#messages .message.agent").length >= 2,
    null,
    { timeout: 5_000 },
  );
  const spacing = await page.evaluate(async () => {
    const list = document.querySelector("#messages");
    // The reply comes in with a short movement up, which has to end first.
    await Promise.all(
      list.lastElementChild.getAnimations().map((each) => each.finished),
    );
    const reply = list.lastElementChild.getBoundingClientRect();
    const dots = document
      .querySelector(".working .dots")
      .getBoundingClientRect();
    return {
      below: list.scrollHeight - list.scrollTop - list.clientHeight,
      gap: dots.top - reply.bottom,
      scrolls: list.scrollHeight > list.clientHeight,
    };
  });
  await page.evaluate(() => {
    document.querySelector("#messages").style.maxHeight = "";
    document.body.classList.remove("thinking");
  });
  expect(
    spacing.scrolls && spacing.below <= 1 && spacing.gap >= 8,
    `The newest reply touches the dots of the agent at work: ${JSON.stringify(spacing)}`,
  );
  // While the agent works, a message steers it: Send comes back beside Stop, the
  // message waits over the field, and goes into the chat where the agent read it, at
  // its next step. A stand-in for Claude Code keeps Claude Code out of the test.
  const fakes = mkdtempSync(path.join(tmpdir(), "promptline-fake-claude-"));
  const script = fileURLToPath(
    new URL("./fixtures/fake-claude.mjs", import.meta.url),
  );
  const fakeClaude = path.join(
    fakes,
    process.platform === "win32" ? "fake-claude.cmd" : "fake-claude",
  );
  writeFileSync(
    fakeClaude,
    process.platform === "win32"
      ? `@node "${script}" %*\r\n`
      : `#!/bin/sh\nexec node "${script}" "$@"\n`,
  );
  chmodSync(fakeClaude, 0o755);
  await page.evaluate(
    (command) =>
      window.app.setSettings({ claudeCommand: command, chatAgent: "claude" }),
    fakeClaude,
  );
  const prompt = '.composer textarea[name="prompt"]';
  await page.fill(prompt, "Draw a frame");
  await page.press(prompt, "Enter");
  await page.waitForSelector("#messages .tool:not([data-ok])", {
    timeout: 20_000,
  });
  const working = await page.evaluate(() => ({
    thinking: document.body.classList.contains("thinking"),
    placeholder: document.querySelector('.composer textarea[name="prompt"]')
      .placeholder,
    send: getComputedStyle(document.querySelector('.composer [type="submit"]'))
      .display,
  }));
  expect(
    working.thinking &&
      working.placeholder ===
        "Write in between: the agent reads it at its next step…" &&
      working.send === "none",
    `The field while the agent works: ${JSON.stringify(working)}.`,
  );
  // A picture goes with it, as with any message: Send comes back for it alone too.
  await page.setInputFiles('.composer input[name="files"]', {
    name: "Blau.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await page.waitForSelector(".pending-files .pending-file", {
    timeout: 5_000,
  });
  const sendForFile = await page.$eval(
    '.composer [type="submit"]',
    (button) => getComputedStyle(button).display !== "none",
  );
  expect(sendForFile, "Send didn't come back for a file in between.");
  await page.fill(prompt, "Make it blue");
  const sendBack = await page.$eval(
    '.composer [type="submit"]',
    (button) => getComputedStyle(button).display !== "none",
  );
  expect(sendBack, "Send didn't come back for a message in between.");
  await page.press(prompt, "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector("#messages .message.user.steered")?.dataset
        .prompt === "Make it blue" &&
      [...document.querySelectorAll("#messages .message.agent")].some(
        (reply) => reply.dataset.text === "Steered: Make it blue with image",
      ) &&
      !document.body.classList.contains("thinking") &&
      document.querySelectorAll(".steers .steer").length === 0,
    null,
    { timeout: 20_000 },
  );
  // The picture went with it: the agent saw it, and the chat shows it with the message.
  const steeredFiles = await page.evaluate(() => ({
    sent: [
      ...document.querySelectorAll(
        "#messages .message.user.steered .sent-file .file-name",
      ),
    ].map((name) => name.textContent),
    waiting: document.querySelectorAll(".pending-files .pending-file").length,
  }));
  expect(
    steeredFiles.sent.join("|") === "Blau.png" && steeredFiles.waiting === 0,
    `The picture of the message in between: ${JSON.stringify(steeredFiles)}.`,
  );
  const steeredNote = await page.textContent(
    "#messages .message.user.steered .steer-note",
  );
  expect(
    steeredNote === "Written while the agent worked",
    `The message read in between says "${steeredNote}".`,
  );
  // The answers that the agent offered stand over the field in place of the quick
  // actions, out of its message; a click sends one.
  const answers = await page.evaluate(() => ({
    replies: [...document.querySelectorAll(".quick-actions .reply")].map(
      (chip) => chip.textContent,
    ),
    words: [...document.querySelectorAll("#messages .message.agent")]
      .map((reply) => reply.textContent)
      .join(" "),
  }));
  expect(
    answers.replies.join("|") === "Make it red|Keep it" &&
      !answers.words.includes("replies"),
    `The answers offered: ${JSON.stringify(answers)}.`,
  );
  // One that the agent didn't read when Stop ended the turn waits over the field
  // until then, and comes back into the field.
  await page.click('.quick-actions .reply[data-reply="0"]');
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("#messages .message.user")].some(
        (message) => message.dataset.prompt === "Make it red",
      ) && document.querySelectorAll(".quick-actions .reply").length === 0,
    null,
    { timeout: 10_000 },
  );
  await page.waitForSelector("#messages .tool:not([data-ok])", {
    timeout: 20_000,
  });
  await page.fill(prompt, "hold on");
  await page.press(prompt, "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector(".steers .steer .steer-text")?.textContent ===
        "hold on" &&
      document.querySelector(".steers .steer .steer-state")?.textContent ===
        "Read at the next step",
    null,
    { timeout: 5_000 },
  );
  await page.click(".composer .stop");
  await page.waitForFunction(
    () =>
      !document.body.classList.contains("thinking") &&
      document.querySelector('.composer textarea[name="prompt"]').value ===
        "hold on" &&
      document.querySelectorAll(".steers .steer").length === 0,
    null,
    { timeout: 20_000 },
  );
  const placeholderAfter = await page.getAttribute(prompt, "placeholder");
  expect(
    placeholderAfter === "Draw a box of 10 × 8 cm…",
    `After the turn the field says "${placeholderAfter}".`,
  );
  await page.fill(prompt, "");
  await page.evaluate(() =>
    window.app.setSettings({ claudeCommand: "promptline-no-such-agent" }),
  );
  rmSync(fakes, { recursive: true, force: true, maxRetries: 5 });
  // The keys of the tools need the field of the message without the focus.
  await page.evaluate(() => document.activeElement?.blur());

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
  // The panel of the layers: the eye hides a layer, a double click renames it, the
  // plus adds one on top, and undo takes each step back.
  const names = () =>
    page.$$eval("#layers .layer .name", (cells) =>
      cells.map((cell) => cell.textContent).join(),
    );
  const rowOf = (name) => `#layers .layer:has(.name:text-is("${name}"))`;
  await page.click(`${rowOf("Engrave")} [data-act="visible"]`);
  await page.waitForSelector(`#layers .layer.hidden[data-layer="engrave"]`);
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector(
    `#layers .layer:not(.hidden)[data-layer="engrave"]`,
  );
  await page.dblclick(`${rowOf("Cut")} .name`);
  await page.fill("#layers input.rename", "Outline");
  await page.press("#layers input.rename", "Enter");
  await page.waitForFunction(() =>
    [...document.querySelectorAll("#layers .layer .name")].some(
      (cell) => cell.textContent === "Outline",
    ),
  );
  await page.click("#add-layer");
  await page.waitForFunction(
    () => document.querySelectorAll("#layers .layer").length === 3,
  );
  const added = await names();
  expect(
    added === "Layer 3,Engrave,Outline",
    `The panel lists ${added} after a rename and a new layer.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("#layers .layer .name")]
        .map((cell) => cell.textContent)
        .join() === "Engrave,Cut",
  );

  // The tree below each layer lists its objects; Ctrl+G groups the selection into a
  // folder, a double click renames it, Shift+Ctrl+G takes it apart, and undo takes
  // the three steps back.
  const nodes = await page.$$eval(
    "#layers .node[data-object]",
    (all) => all.length,
  );
  expect(nodes === 4, `The tree lists ${nodes} objects, not 4.`);
  const ctrl =
    (await page.evaluate(() => document.body.dataset.platform)) === "darwin"
      ? "Meta"
      : "Control";
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${ctrl}+a`);
  await page.keyboard.press(`${ctrl}+g`);
  // The group shows on each layer of its objects, which keep their layers.
  await page.waitForSelector("#layers .node.group");
  const members = await page.$$eval("#layers .node.group .count", (all) =>
    all.map((each) => each.textContent).join("+"),
  );
  expect(
    members === "3+1",
    `The group holds ${members} objects on its layers, not 3+1.`,
  );
  await page.dblclick("#layers .node.group .name");
  await page.fill("#layers .node input.rename", "Parts");
  await page.press("#layers .node input.rename", "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector("#layers .node.group .name")?.textContent ===
      "Parts",
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${ctrl}+Shift+g`);
  await page.waitForSelector("#layers .node.group", { state: "detached" });
  for (let step = 0; step < 3; step += 1) {
    await page.evaluate(() => window.app.undo());
  }
  await page.waitForFunction(
    () =>
      !document.querySelector("#layers .node.group") &&
      document.querySelectorAll("#layers .node[data-object]").length === 4,
    null,
    { timeout: 5_000 },
  );
  // The button of an object in its row of the tree puts it into the chat, as a chip
  // like that of a file, with the icon of its kind; its own button takes it off.
  await page.hover('#layers .node[data-object="frame"]');
  await page.click(
    '#layers .node[data-object="frame"] [data-act="refer-object"]',
  );
  await page.waitForSelector(
    "#panel-chat:not([hidden]) .pending-file.object .file-name",
    { timeout: 5_000 },
  );
  const referred = await page.textContent(".pending-file.object .file-name");
  expect(referred === "Frame", `The chip of the object says "${referred}".`);
  await page.click(".pending-file.object .remove-file");
  await page.waitForSelector(".pending-file", {
    state: "detached",
    timeout: 5_000,
  });
  await page.evaluate(() => document.activeElement?.blur());
  await page.click('[data-panel="layers"]');
  // The lock of an object in its row of the tree: Select All leaves it out then, and
  // undo takes the lock back.
  await page.hover('#layers .node[data-object="frame"]');
  await page.click(
    '#layers .node[data-object="frame"] [data-act="lock-object"]',
  );
  await page.waitForSelector(
    '#layers .node[data-object="frame"] [data-act="lock-object"][aria-pressed="true"]',
    { timeout: 5_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${ctrl}+a`);
  await page.waitForFunction(
    () =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === 3,
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector(
    '#layers .node[data-object="frame"] [data-act="lock-object"][aria-pressed="false"]',
    { timeout: 5_000 },
  );
  // Enter shows the points of the selected star; a drag moves its first point, a
  // double click on it makes a curve of the corner, each one step; Escape ends it.
  await page.click('#layers .node[data-object="star"]');
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.points === "10",
    null,
    { timeout: 5_000 },
  );
  const area = await page.locator("#canvas").boundingBox();
  const firstPoint = async () => {
    const [px, py] = (
      await page.evaluate(
        () => document.querySelector("#canvas").dataset.firstPoint,
      )
    )
      .split(",")
      .map(Number);
    return [area.x + px, area.y + py];
  };
  const [px, py] = await firstPoint();
  await page.mouse.move(px, py);
  await page.mouse.down();
  // Far enough that snapping to the grid, at the zoom of any size of the window,
  // never takes the point back to where it was.
  await page.mouse.move(px + 45, py + 30, { steps: 6 });
  await page.mouse.up();
  const moved = await page.evaluate(() => window.app.undo());
  expect(moved === "Move a point", `The drag of a point made "${moved}".`);
  const [qx, qy] = await firstPoint();
  await page.mouse.dblclick(qx, qy);
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.points === "10",
    null,
    { timeout: 5_000 },
  );
  const curved = await page.evaluate(() => window.app.undo());
  expect(
    curved === "Make a curve",
    `The double click on a point made "${curved}".`,
  );
  // The selected point has its place in the inspector, which a value typed moves.
  await page.click('[data-panel="inspector"]');
  const [rx, ry] = await firstPoint();
  await page.mouse.click(rx, ry);
  await page.waitForSelector('input[name="pointX"]');
  await page.fill('input[name="pointX"]', "60");
  await page.press('input[name="pointX"]', "Enter");
  await page.waitForFunction(
    () => document.querySelector('input[name="pointX"]')?.value === "60",
    null,
    { timeout: 5_000 },
  );
  const typed = await page.evaluate(() => window.app.undo());
  expect(
    typed === "Move a point",
    `The typed place of a point made "${typed}".`,
  );
  // A relation to another side waits for the click on its point, which Escape gives up
  // without leaving the points.
  await page.click('[data-act="constrain:parallel"]');
  await page.waitForSelector('.constraints .hint[role="status"]', {
    timeout: 10_000,
  });
  await page.keyboard.press("Escape");
  await page.waitForSelector('.constraints .hint[role="status"]', {
    state: "detached",
    timeout: 10_000,
  });
  // The side from the selected point keeps a constraint, which the solver of the page,
  // planegcs as WebAssembly, solves at once; the button again frees the side, and undo
  // takes both back.
  await page.click('[data-act="constrain:horizontal"]');
  await page.waitForSelector(
    '[data-act="constrain:horizontal"][aria-pressed="true"]',
    { timeout: 10_000 },
  );
  // The inspector says how much of the path the constraints leave free.
  await page.waitForSelector(".constraints .freedom[data-freedom]", {
    timeout: 5_000,
  });
  // The canvas marks the side that the constraint keeps.
  await page.waitForFunction(
    () =>
      document.querySelector("#marks .constraint-mark")?.textContent === "↔",
    null,
    { timeout: 5_000 },
  );
  await page.click('[data-act="constrain:horizontal"]');
  await page.waitForSelector(
    '[data-act="constrain:horizontal"][aria-pressed="false"]',
    { timeout: 10_000 },
  );
  const freed = await page.evaluate(() => window.app.undo());
  expect(
    freed === "Free a side of horizontal",
    `Freeing a side made "${freed}".`,
  );
  const kept = await page.evaluate(() => window.app.undo());
  expect(
    kept === "Keep a side horizontal",
    `The constraint on a side made "${kept}".`,
  );
  // Pin holds the selected point where it is, as one step.
  await page.click('[data-act="constrain:pin"]');
  await page.waitForSelector(
    '[data-act="constrain:pin"][aria-pressed="true"]',
    {
      timeout: 10_000,
    },
  );
  const pinnedStep = await page.evaluate(() => window.app.undo());
  expect(pinnedStep === "Pin a point", `Pinning a point made "${pinnedStep}".`);
  await page.click('[data-panel="layers"]');
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () =>
      document.querySelector("#canvas").dataset.points === undefined &&
      document.querySelectorAll("#marks .constraint-mark").length === 0,
    null,
    { timeout: 5_000 },
  );

  // The inspector of a path lists its constraints, each with a button that takes it
  // off as a step.
  await page.evaluate(() =>
    window.app.edit("Keep two sides", [
      {
        type: "update-object",
        id: "star",
        patch: {
          constraints: [
            { kind: "horizontal", from: 0 },
            { kind: "vertical", from: 2 },
          ],
        },
      },
    ]),
  );
  await page.click('#layers .node[data-object="star"]');
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".constraint-list .constraint-row").length ===
      2,
    null,
    { timeout: 5_000 },
  );
  await page.click(".constraint-list .remove-constraint");
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".constraint-list .constraint-row").length ===
      1,
    null,
    { timeout: 5_000 },
  );
  const listFreed = await page.evaluate(() => window.app.undo());
  expect(
    listFreed === "Free a side of horizontal",
    `The list of the constraints took one off as "${listFreed}".`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector(".constraint-list", {
    state: "detached",
    timeout: 5_000,
  });
  await page.click('[data-panel="layers"]');

  // An object follows a side of a path: the inspector says which, and lets it go.
  await page.evaluate(() =>
    window.app.edit("Follow", [
      {
        type: "update-object",
        id: "circle",
        patch: { follows: { id: "star", side: 0, at: 0.5 } },
      },
    ]),
  );
  await page.click('#layers .node[data-object="circle"] .name');
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector(".follow-row span")
        ?.textContent?.startsWith("Follows side 1 of Star"),
    null,
    { timeout: 5_000 },
  );
  // The canvas marks the point of the side that the selected circle follows.
  await page.waitForFunction(
    () =>
      document.querySelector("#marks .constraint-mark.follow")?.textContent ===
      "S1 · 50 %",
    null,
    { timeout: 5_000 },
  );
  // Its field moves it along the side, and the mark with it.
  await page.$eval('input[name="follow-at"]', (input) => {
    input.value = "25";
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForFunction(
    () =>
      document.querySelector("#marks .constraint-mark.follow")?.textContent ===
      "S1 · 25 %",
    null,
    { timeout: 5_000 },
  );
  await page.$eval('[data-act="follow:release"]', (button) => button.click());
  await page.waitForSelector('[data-act="follow:pick"]', { timeout: 5_000 });
  // Choosing a side waits for a click on one, which Escape gives up.
  await page.$eval('[data-act="follow:pick"]', (button) => button.click());
  await page.waitForSelector('[data-act="follow:pick"][aria-pressed="true"]', {
    timeout: 5_000,
  });
  // A bar above the canvas says what a click takes, with a button that gives it up
  // as Escape does, keeping the selection.
  await page.waitForSelector("#pick-hint:not([hidden])", { timeout: 5_000 });
  await page.click("#pick-hint .pick-cancel");
  await page.waitForSelector("#pick-hint", { state: "hidden", timeout: 5_000 });
  expect(
    (await page.$('[data-act="follow:pick"][aria-pressed="true"]')) === null &&
      (await page.$("#panel-inspector .inspect-head")) !== null,
    "Abbrechen didn't give up choosing a side, or let go of the selection.",
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.click('[data-panel="layers"]');

  // Shift+2 zooms to the selection, here the star alone, and Shift+1 back to the
  // artboard, as the steps below expect it.
  await page.keyboard.press("Shift+Digit1");
  const fitted = await page.textContent("#zoom");
  await page.click('#layers .node[data-object="star"]');
  await page.keyboard.press("Shift+Digit2");
  await page.waitForFunction(
    (before) => document.querySelector("#zoom").textContent !== before,
    fitted,
    { timeout: 5_000 },
  );
  const closer = await page.textContent("#zoom");
  expect(
    Number.parseInt(closer, 10) > Number.parseInt(fitted, 10),
    `Zoom to the selection went from ${fitted} to ${closer}.`,
  );
  await page.keyboard.press("Shift+Digit1");
  await page.waitForFunction(
    (before) => document.querySelector("#zoom").textContent === before,
    fitted,
    { timeout: 5_000 },
  );

  // Back to nothing selected, and to the rectangle, which the steps below draw with.
  await page.keyboard.press("Escape");
  await page.keyboard.press("r");

  // The status bar shows the zoom, and where the pointer is on the artboard in mm;
  // its magnet turns snapping to the grid off, so that the drags below land exactly
  // where the mouse lets go.
  const box = await page.locator("#canvas").boundingBox();
  const x = box.x + box.width * 0.3;
  const y = box.y + box.height * 0.55;
  const zoom = await page.textContent("#zoom");
  expect(/^\d+ %$/.test(zoom), `The status bar shows the zoom "${zoom}".`);
  await page.mouse.move(x, y);
  const readout = await page.textContent("#cursor-x");
  expect(
    /^-?\d+\.\d$/.test(readout),
    `The status bar shows the pointer at x "${readout}".`,
  );
  // The middle button pans the canvas with every tool: after a drag of 100 pixels to
  // the right, the same point of the screen shows a point of the artboard further left.
  const pointerX = async () => Number(await page.textContent("#cursor-x"));
  const unpanned = await pointerX();
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(x + 100, y, { steps: 4 });
  await page.mouse.up({ button: "middle" });
  await page.mouse.move(x, y + 1);
  await page.mouse.move(x, y);
  const panned = await pointerX();
  expect(
    panned < unpanned - 1,
    `The middle button didn't pan: the pointer was at x ${unpanned} mm, and at ${panned} mm after.`,
  );
  await page.click("#toggle-snap");
  expect(
    (await page.getAttribute("#toggle-snap", "aria-pressed")) === "false",
    "The magnet didn't turn snapping off.",
  );
  // The outline view shows only the paths, as hairlines, and back.
  for (const shown of ["true", "false"]) {
    await page.click("#toggle-outline");
    await page.waitForFunction(
      (value) => document.querySelector("#canvas").dataset.outline === value,
      shown,
      { timeout: 5_000 },
    );
  }

  // A drag out of the top ruler places a guide across the artboard, and a drag of it
  // back onto the ruler with the selection tool takes it away, each as a step; without
  // snapping, the guide lands where the pointer let go.
  await page.keyboard.press("v");
  const rulerBox = await page.locator("#ruler-x").boundingBox();
  const guideX = rulerBox.x + rulerBox.width * 0.6;
  const guideY = rulerBox.y + rulerBox.height + 140;
  const guideCount = (n) =>
    page.waitForFunction(
      (count) => document.querySelector("#canvas").dataset.guides === count,
      String(n),
      { timeout: 5_000 },
    );
  await page.mouse.move(guideX, rulerBox.y + rulerBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(guideX, guideY, { steps: 5 });
  await page.mouse.up();
  await guideCount(1);
  await page.mouse.move(guideX + 40, guideY);
  await page.mouse.down();
  await page.mouse.move(guideX + 40, rulerBox.y + rulerBox.height / 2, {
    steps: 5,
  });
  await page.mouse.up();
  await guideCount(0);
  await page.keyboard.press("r");

  // F1 shows the sheet of the shortcuts, which Escape closes again.
  await page.keyboard.press("F1");
  await page.waitForSelector("#shortcuts[open] .shortcut-list kbd");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#shortcuts", { state: "hidden" });

  // A drag with the rectangle draws one on the top layer, as a step that undo takes
  // back and redo applies again; the panel of the layers counts the objects.
  const count = () => page.textContent("#layers .layer .count");
  const before = Number(await count());
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 30, { steps: 4 });
  // While it draws, the tag beside the pointer shows its size.
  const tag = await page.textContent("#size-tag");
  expect(
    /^\d+\.\d × \d+\.\d mm$/.test(tag) &&
      !(await page.locator("#size-tag").isHidden()),
    `The tag beside the pointer shows "${tag}" while a rectangle is drawn.`,
  );
  await page.mouse.up();
  await page.waitForSelector("#size-tag", { state: "hidden" });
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

  // The list of the history shows the step at the top, as the current one by the
  // user; a click on the row below goes back before it, and one on it forward again.
  await page.click('[data-panel="history"]');
  await page.waitForSelector('#history .step[aria-current="step"]');
  const newest = await page.$eval(
    '#history .step[aria-current="step"] button',
    (button) => ({
      step: Number(button.dataset.step),
      who: button.querySelector(".who")?.textContent,
    }),
  );
  expect(
    newest.step > 0 && newest.who === "You",
    `The history shows the newest step as ${JSON.stringify(newest)}.`,
  );
  await page.click(`#history [data-step="${newest.step - 1}"]`);
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before),
    { timeout: 5_000 },
  );
  await page.waitForSelector(
    `#history .step.undone [data-step="${newest.step}"]`,
  );
  await page.click(`#history [data-step="${newest.step}"]`);
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before + 1),
    { timeout: 5_000 },
  );
  // The feature tree shows the parametric objects, or what would stand there.
  await page.click('[data-panel="features"]');
  await page.waitForSelector("#features .feature, #features .feature-empty", {
    timeout: 5_000,
  });
  await page.click('[data-panel="layers"]');
  const drawnAfter = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  expect(
    drawnAfter === "5",
    `The canvas drew ${drawnAfter} shapes after the rectangle by hand, not 5.`,
  );

  // The select tool picks the rectangle by its outline, moves it by a drag, and
  // Delete removes it, as a step that undo takes back. The canvas marks the ids of
  // what it selected.
  const selected = () =>
    page.evaluate(() => document.querySelector("#canvas").dataset.selected);
  await page.keyboard.press("v");
  await page.mouse.click(x, y + 15);
  const rectangle = await selected();
  expect(
    /^rect-\d+$/.test(rectangle),
    `A click on the outline of the rectangle selected "${rectangle}".`,
  );
  // The drag starts on the outline away from the handles, which scale instead.
  const placeOf = (id) =>
    page.evaluate(
      async (id) =>
        (await window.app.document()).objects[id]?.transform.join(","),
      id,
    );
  const placed = await placeOf(rectangle);
  await page.mouse.move(x + 15, y);
  await page.mouse.down();
  await page.mouse.move(x + 55, y + 10, { steps: 4 });
  await page.mouse.up();
  // The move is a step of the history in the main process, which the window gets a
  // moment later: a click before it would still find the rectangle where it was, as
  // on a slow runner.
  for (
    let tries = 0;
    tries < 50 && (await placeOf(rectangle)) === placed;
    tries += 1
  ) {
    await page.waitForTimeout(100);
  }
  await page.mouse.click(x, y + 15);
  expect(
    (await selected()) !== rectangle,
    "The rectangle is still where it was after the drag that should move it.",
  );
  await page.mouse.click(x + 40, y + 25);
  expect(
    (await selected()) === rectangle,
    "The moved rectangle isn't where the drag left it.",
  );
  await page.keyboard.press("Delete");
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before),
    { timeout: 5_000 },
  );
  await page.keyboard.press(`${mod}+z`);
  await page.waitForFunction(
    (n) => document.querySelector("#layers .layer .count")?.textContent === n,
    String(before + 1),
    { timeout: 5_000 },
  );

  // The inspector shows the width of the selected rectangle, and takes a new one with
  // a comma, as a German keyboard types it.
  await page.mouse.click(x + 40, y + 25);
  await page.click('[data-panel="inspector"]');
  const width = 'input[name="width"]';
  await page.fill(width, "12,5");
  await page.press(width, "Enter");
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === "12.5",
    width,
    { timeout: 5_000 },
  );
  // Alone, the rectangle lines up on the artboard: its left edge on 0; undo puts it back.
  const xField = 'input[name="x"]';
  const xBefore = await page.inputValue(xField);
  await page.click('#panel-inspector [data-act="align:left"]');
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === "0",
    xField,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    ([selector, value]) => document.querySelector(selector)?.value === value,
    [xField, xBefore],
    { timeout: 5_000 },
  );
  // Repeat makes a row of three, two copies as one step; undo takes them back.
  const objects = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ),
    );
  const single = await objects();
  await page.click('#panel-inspector [data-act="repeat:grid"]');
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) ===
      n + 2,
    single,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) === n,
    single,
    { timeout: 5_000 },
  );
  // The rectangle alone is selected again, for the steps that follow.
  await page.mouse.click(x + 40, y + 25);

  // Outline stroke puts the area that the stroke covers in the place of the
  // rectangle, which CanvasKit computes; undo brings the rectangle back.
  await page.click('#panel-inspector [data-act="outline-stroke"]');
  await page.waitForFunction(
    () =>
      !document.querySelector('#panel-inspector input[name="cornerRadius"]'),
    null,
    { timeout: 5_000 },
  );
  const outlined = await page.evaluate(() => window.app.undo());
  expect(
    outlined === "Outline the stroke of 1 object(s)",
    `Outline stroke made "${outlined}".`,
  );
  // The rectangle is back; the tree selects it again for the steps that follow.
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object^="rect"] .name');
  await page.click('[data-panel="inspector"]');
  await page.waitForSelector('#panel-inspector input[name="cornerRadius"]', {
    timeout: 5_000,
  });

  // The swatch of the fill opens the picker of colours, and a colour of its palette
  // fills the rectangle, as one step.
  await page.click('[data-pick="fill"]');
  await page.click('[data-choose="#e03131"]');
  await page.waitForFunction(
    () => document.querySelector('input[name="fill"]')?.value === "#e03131",
    null,
    { timeout: 5_000 },
  );
  expect(
    (await page.$(".color-picker")) === null,
    "The picker of colours stayed open after the choice.",
  );

  // A linear gradient starts from the red fill, in the picker of the fill; a click on
  // its bar adds a colour, a drag moves it, and the angle turns it. Undo takes the
  // four steps back.
  const markers = () => page.$$eval(".gradient-bar .stop", (all) => all.length);
  expect(
    (await page.$("#panel-inspector .gradient")) === null,
    "A fill without a gradient shows the editor of one.",
  );
  await page.click('#panel-inspector [data-pick="fill"]');
  await page.click(
    '#panel-inspector .color-picker .fill-kind [data-act="gradient:linear"]',
  );
  await page.waitForSelector(".gradient-bar");
  expect((await markers()) === 2, "A new gradient doesn't have two colours.");
  const bar = await page.locator(".gradient-bar").boundingBox();
  await page.mouse.click(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.waitForFunction(
    () => document.querySelectorAll(".gradient-bar .stop").length === 3,
    null,
    { timeout: 5_000 },
  );
  const middle = await page
    .locator('.gradient-bar .stop[data-stop="1"]')
    .boundingBox();
  await page.mouse.move(
    middle.x + middle.width / 2,
    middle.y + middle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    bar.x + bar.width * 0.25,
    middle.y + middle.height / 2,
    {
      steps: 4,
    },
  );
  await page.mouse.up();
  await page.waitForFunction(
    () => {
      const offset = Number(
        document.querySelector('.gradient-bar .stop[data-stop="1"]')?.dataset
          .offset,
      );
      return offset > 0.2 && offset < 0.3;
    },
    null,
    { timeout: 5_000 },
  );
  await page.fill('input[name="gradientAngle"]', "45");
  await page.press('input[name="gradientAngle"]', "Enter");
  await page.waitForFunction(
    () => document.querySelector('input[name="gradientAngle"]')?.value === "45",
    null,
    { timeout: 5_000 },
  );
  for (let step = 0; step < 4; step += 1) {
    await page.evaluate(() => window.app.undo());
  }
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .gradient") === null &&
      document.querySelector('input[name="fill"]')?.value === "#e03131",
    null,
    { timeout: 5_000 },
  );

  // The handle at the bottom left corner of the frame scales the rectangle from its
  // top right corner: dragged 30 pixels down, it is twice as high. The angle typed
  // into the inspector turns it. Undo takes both back.
  const field = (name) => page.inputValue(`input[name="${name}"]`);
  const high = Number((await field("height")).replace(",", "."));
  await page.mouse.move(x + 40, y + 40);
  const cursor = await page.evaluate(
    () => document.querySelector("#canvas").style.cursor,
  );
  expect(
    cursor === "nesw-resize",
    `Over the corner the cursor is "${cursor}".`,
  );
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 70, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(
    (before) =>
      Math.abs(
        Number(
          document
            .querySelector('input[name="height"]')
            ?.value.replace(",", "."),
        ) -
          2 * before,
      ) < 0.2,
    high,
    { timeout: 5_000 },
  );
  await page.fill('input[name="rotation"]', "45");
  await page.press('input[name="rotation"]', "Enter");
  await page.waitForFunction(
    () => document.querySelector('input[name="rotation"]')?.value === "45",
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelector('input[name="rotation"]')?.value === "0",
    null,
    { timeout: 5_000 },
  );

  // Everything selected, half as wide: the star, a path, scales through CanvasKit,
  // which moves its points, and the canvas still draws every shape.
  const shapesBefore = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+a`);
  await page.click('[data-panel="inspector"]');
  const allWide = Number(
    (await page.inputValue('input[name="width"]')).replace(",", "."),
  );
  await page.fill('input[name="width"]', String(allWide / 2));
  await page.press('input[name="width"]', "Enter");
  await page.waitForFunction(
    (half) =>
      Math.abs(
        Number(
          document
            .querySelector('input[name="width"]')
            ?.value.replace(",", "."),
        ) - half,
      ) < 0.1,
    allWide / 2,
    { timeout: 5_000 },
  );
  const shapesAfter = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  expect(
    shapesAfter === shapesBefore,
    `The canvas drew ${shapesAfter} shapes after the scale, not ${shapesBefore}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (wide) =>
      Math.abs(
        Number(
          document
            .querySelector('input[name="width"]')
            ?.value.replace(",", "."),
        ) - wide,
      ) < 0.1,
    allWide,
    { timeout: 5_000 },
  );

  // Still everything selected: Unite makes one path of the shapes, the text aside;
  // a contour outside adds one around each. CanvasKit computes both; undo takes them back.
  await page.click('#panel-inspector [data-act="boolean:union"]');
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.objects === "1",
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) => document.querySelector("#canvas").dataset.objects === n,
    shapesBefore,
    { timeout: 5_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+a`);
  await page.fill('input[name="offset"]', "3");
  await page.press('input[name="offset"]', "Tab");
  await page.click('#panel-inspector [data-act="contour:out"]');
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.objects ===
      String(2 * Number(n)),
    shapesBefore,
    { timeout: 5_000 },
  );
  expect(
    (await page.inputValue('input[name="offset"]')) === "3",
    "The field of the contour forgot its distance.",
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) => document.querySelector("#canvas").dataset.objects === n,
    shapesBefore,
    { timeout: 5_000 },
  );

  // Weeding… opens its sheet, which in German holds each label on one line; its Add
  // puts a frame around everything selected as one group on the layer that cuts, as
  // one step that undo takes back.
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+a`);
  await page.click('#panel-inspector [data-act="weeding"]');
  await page.waitForSelector("#weeding-sheet[open]");
  const weedingCrowded = await page.evaluate(() => {
    const sheet = document
      .querySelector("#weeding-form")
      .getBoundingClientRect();
    return [
      ...document.querySelectorAll(
        "#weeding-sheet button, #weeding-sheet label > span:first-child",
      ),
    ]
      .filter(
        (element) =>
          element.getClientRects().length > 1 ||
          element.scrollHeight > element.clientHeight + 1 ||
          element.getBoundingClientRect().right > sheet.right + 1,
      )
      .map((element) => element.textContent);
  });
  expect(
    weedingCrowded.length === 0,
    `Labels of the sheet of weeding break or overflow: ${weedingCrowded.join(", ")}`,
  );
  await page.fill('#weeding-form input[name="margin"]', "2,5");
  await page.click('#weeding-form button[type="submit"]');
  await page.waitForSelector("#weeding-sheet[open]", { state: "detached" });
  await page.waitForFunction(
    (n) =>
      Number(document.querySelector("#canvas").dataset.objects) > Number(n),
    shapesBefore,
    { timeout: 5_000 },
  );
  const weeded = await page.evaluate(async () =>
    Object.values((await window.app.document()).groups ?? {}).find(
      (group) => group.weeding !== undefined,
    ),
  );
  expect(
    weeded?.name === "Entgittern" && weeded.weeding.margin === 2.5,
    `The weeding made ${JSON.stringify(weeded)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) => document.querySelector("#canvas").dataset.objects === n,
    shapesBefore,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");

  // The check in the status bar is green while all is ready; with the circle beyond
  // the artboard it counts an error, its list names it, and a click selects it. It
  // comes from a worker, a moment after the last change.
  await page
    .waitForFunction(
      () => document.querySelector("#check")?.className === "ok",
      null,
      { timeout: 5_000 },
    )
    .catch(() => {});
  expect(
    (await page.getAttribute("#check", "class")) === "ok" &&
      (await page.textContent("#check .count")) === "",
    `The check shows "${await page.getAttribute("#check", "class")}" with "${await page.textContent("#check .count")}".`,
  );
  await page.evaluate(() =>
    window.app.edit("Beyond", [
      {
        type: "update-object",
        id: "circle",
        patch: { transform: [1, 0, 0, 1, 605, 100] },
      },
    ]),
  );
  await page.waitForFunction(
    () => document.querySelector("#check")?.className === "error",
    null,
    { timeout: 5_000 },
  );
  await page.click("#check");
  await page.waitForSelector("#check-list:not([hidden]) .finding.error");
  const finding = await page.textContent("#check-list .finding");
  expect(
    finding.includes("1 object(s) reach beyond the artboard"),
    `The check lists "${finding}".`,
  );
  // The list stays open while the canvas shows the place of the finding.
  await page.click("#check-list .finding");
  expect(
    (await page.isVisible("#check-list")) &&
      (await page.evaluate(
        () => document.querySelector("#canvas").dataset.selected,
      )) === "circle",
    "A click on the finding didn't select the circle.",
  );
  await page.keyboard.press("Escape");
  await page.waitForSelector("#check-list", { state: "hidden" });
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelector("#check")?.className === "ok",
    null,
    { timeout: 5_000 },
  );

  // How many more fit: one part selected, the inspector counts the copies that fit
  // beside what lies on the artboard, the frame and its inside taken, and Place puts
  // them there as one step, after which no more fit.
  await page.evaluate(() =>
    window.app.edit("Add a square", [
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: {
          id: "fit-square",
          kind: "rect",
          name: "Fit square",
          transform: [1, 0, 0, 1, 5, 5],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 50,
          height: 50,
          cornerRadius: 0,
        },
      },
    ]),
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="fit-square"]');
  await page.click('[data-panel="inspector"]');
  await page.waitForSelector(
    '#panel-inspector [data-act="fits:place"]:not([disabled])',
    { timeout: 20_000 },
  );
  const fitWords = await page.textContent("#panel-inspector .fits-count");
  const fitCount = Number(/^(\d+)× more fit$/.exec(fitWords)?.[1]);
  expect(fitCount > 0, `The inspector says "${fitWords}".`);
  const beforeFits = Number(
    await page.evaluate(
      () => document.querySelector("#canvas").dataset.objects,
    ),
  );
  await page.click('#panel-inspector [data-act="fits:place"]');
  await page.waitForFunction(
    (n) => Number(document.querySelector("#canvas").dataset.objects) === n,
    beforeFits + fitCount,
    { timeout: 5_000 },
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .fits-count")?.textContent ===
      "No more fit",
    null,
    { timeout: 20_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) => Number(document.querySelector("#canvas").dataset.objects) === n,
    beforeFits - 1,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");

  // A name and a plate: Fit text makes the name as large as its letters fit into the
  // plate, broken into lines with Wrap, as one step that undo takes back.
  await page.evaluate(() =>
    window.app.edit("Add a name and a plate", [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "fit-plate",
          kind: "ellipse",
          name: "Fit plate",
          transform: [1, 0, 0, 1, 150, 100],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          radiusX: 40,
          radiusY: 40,
        },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "fit-name",
          kind: "text",
          name: "Fit name",
          transform: [1, 0, 0, 1, 10, 10],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          text: "Anna Maria Muster",
          fontFamily: "Inter",
          fontSize: 5,
          d: "M 0 0 L 40 0 L 40 5 L 0 5 Z",
        },
      },
    ]),
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="fit-name"]');
  await page.click('#layers .node[data-object="fit-plate"]', {
    modifiers: ["Shift"],
  });
  await page.click('[data-panel="inspector"]');
  await page.check('#panel-inspector input[data-act="fit-text:lines"]');
  await page.click('#panel-inspector button[data-act="fit-text"]');
  // The name as the document has it, once it is as large as asked or the time is up.
  const nameWhen = async (done) => {
    const until = Date.now() + 10_000;
    for (;;) {
      const name = (await page.evaluate(() => window.app.document())).objects[
        "fit-name"
      ];
      if (done(name) || Date.now() > until) {
        return name;
      }
      await page.waitForTimeout(100);
    }
  };
  const fittedName = await nameWhen((name) => name.fontSize > 10);
  expect(
    fittedName.text === "Anna\nMaria\nMuster" &&
      fittedName.align === "center" &&
      fittedName.transform[4] > 110 &&
      fittedName.transform[4] < 150,
    `Fit text made ${JSON.stringify({ ...fittedName, d: undefined })}.`,
  );
  await page.evaluate(() => window.app.undo());
  const unfitted = await nameWhen((name) => name.fontSize === 5);
  expect(
    unfitted.fontSize === 5 && unfitted.text === "Anna Maria Muster",
    `Undo left ${JSON.stringify({ ...unfitted, d: undefined })}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.keyboard.press("Escape");

  // Letters: the ring of an O, whose island Bridges holds by cutting the ring through,
  // and two letters apart, which Join welds into one piece; each one step.
  await page.evaluate(() =>
    window.app.edit("Add letters", [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "stencil-o",
          kind: "path",
          name: "Stencil O",
          transform: [1, 0, 0, 1, 20, 120],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d: "M 0 0 L 20 0 L 20 30 L 0 30 Z M 5 5 L 5 25 L 15 25 L 15 5 Z",
        },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "weld-pair",
          kind: "path",
          name: "Weld pair",
          transform: [1, 0, 0, 1, 60, 120],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d: "M 0 0 L 10 0 L 10 20 L 0 20 Z M 14 0 L 24 0 L 24 20 L 14 20 Z",
        },
      },
    ]),
  );
  // The number of closed parts of a path, once it differs from a number or the time is up.
  const partsWhen = async (id, not) => {
    const until = Date.now() + 10_000;
    for (;;) {
      const d = (await page.evaluate(() => window.app.document())).objects[id]
        ?.d;
      const parts = (d?.match(/M/g) ?? []).length;
      if (parts !== not || Date.now() > until) {
        return parts;
      }
      await page.waitForTimeout(100);
    }
  };
  const openMake = async () => {
    if (
      (await page.$('#panel-inspector [data-more][aria-expanded="false"]')) !==
      null
    ) {
      await page.click("#panel-inspector [data-more]");
    }
  };
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="stencil-o"]');
  await page.click('[data-panel="inspector"]');
  await openMake();
  await page.fill('#panel-inspector input[name="letters-width"]', "3");
  await page.click('#panel-inspector button[data-act="letters:stencil"]');
  const stencilled = await partsWhen("stencil-o", 2);
  expect(stencilled === 1, `Bridges left ${stencilled} parts of the O.`);
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="weld-pair"]');
  await page.click('[data-panel="inspector"]');
  await openMake();
  expect(
    (await page.$('#panel-inspector button[data-act="letters:stencil"]')) ===
      null,
    "Letters without islands offer bridges.",
  );
  await page.click('#panel-inspector button[data-act="letters:weld"]');
  const welded = await partsWhen("weld-pair", 2);
  expect(welded === 1, `Join left ${welded} parts of the pair.`);
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  const unwelded = await partsWhen("weld-pair", 1);
  expect(unwelded === 2, `Undo left ${unwelded} parts of the pair.`);
  await page.evaluate(() => window.app.undo());
  await page.keyboard.press("Escape");

  // A cake topper from the + menu: its sheet makes a name on two stakes as a group
  // that keeps its numbers; a number changed in the inspector draws it anew.
  const topperOf = async (done) => {
    const until = Date.now() + 10_000;
    for (;;) {
      const shown = await page.evaluate(() => window.app.document());
      const group = Object.values(shown.groups ?? {}).find(
        (each) => each.topper,
      );
      if (done(group) || Date.now() > until) {
        return group;
      }
      await page.waitForTimeout(100);
    }
  };
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="cake-topper"]');
  await page.waitForSelector("#topper-sheet[open]");
  await page.fill('#topper-form input[name="text"]', "Mia");
  // Its font comes from the list of the inspector, above the sheet, each font showing
  // the name typed in it.
  await page.click("#topper-form [data-sheet-font]");
  await page.waitForSelector(".font-menu:popover-open [data-family]");
  // A preview of a font of this computer reads and parses its file in the window, some
  // of many MB, one after another; on a busy runner of Windows with its hundreds of
  // fonts the first one other than the chosen comes after a while, so this waits for
  // it longer than for a step that the page does at once.
  const previewed = await page.waitForFunction(
    () => {
      const field = document.querySelector(
        '#topper-form input[name="fontFamily"]',
      );
      const drawn = [
        ...document.querySelectorAll(".font-menu [data-family]"),
      ].find(
        (option) =>
          option.dataset.family !== field.value &&
          option.querySelector("[data-preview] svg path"),
      );
      return drawn?.dataset.family;
    },
    null,
    { timeout: 45_000 },
  );
  const otherFont = await previewed.jsonValue();
  await page.evaluate((family) => {
    [...document.querySelectorAll(".font-menu [data-family]")]
      .find((option) => option.dataset.family === family)
      .click();
  }, otherFont);
  await page.waitForFunction(
    (family) =>
      !document.querySelector(".font-menu") &&
      document.querySelector("#topper-form .sheet-font-family")?.textContent ===
        family &&
      document.querySelector('#topper-form input[name="fontFamily"]')?.value ===
        family,
    otherFont,
  );
  await page.click('#topper-form button[type="submit"]');
  await page.waitForSelector("#topper-sheet[open]", { state: "detached" });
  const topper = await topperOf((group) => group);
  expect(
    topper?.topper.text === "Mia" &&
      topper.topper.stakes === 2 &&
      topper.topper.fontFamily === otherFont,
    `The sheet made ${JSON.stringify(topper)}, not in ${otherFont}.`,
  );
  await page.fill('#panel-inspector input[name="stakeLength"]', "100");
  await page.press('#panel-inspector input[name="stakeLength"]', "Enter");
  const longer = await topperOf((group) => group?.topper.stakeLength === 100);
  expect(
    longer?.topper.stakeLength === 100,
    `The inspector left ${JSON.stringify(longer)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  const untopped = await topperOf((group) => !group);
  expect(!untopped, `Undo left ${JSON.stringify(untopped)}.`);
  await page.keyboard.press("Escape");

  // Pieces that the camera found on the bed: a series of a tag whose text says {Name}
  // lays each name onto a piece of its own, in the order that a reader goes, in its
  // middle, as one step; the name left over is said, and undo takes it all back.
  await page.evaluate(() =>
    window.app.edit("Add a tag and the pieces", [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "series-tag",
          kind: "rect",
          name: "Series tag",
          transform: [1, 0, 0, 1, 10, 10],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 40,
          height: 15,
          cornerRadius: 0,
        },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "series-name",
          kind: "text",
          name: "Series name",
          transform: [1, 0, 0, 1, 14, 14],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          text: "{Name}",
          fontFamily: "Inter",
          fontSize: 5,
          d: "M 0 0 L 20 0 L 20 5 L 0 5 Z",
        },
      },
      {
        type: "set-bed",
        bed: {
          shown: false,
          kept: false,
          zone: [
            [
              [200, 105],
              [280, 105],
              [280, 145],
              [200, 145],
            ],
            [
              [100, 100],
              [180, 100],
              [180, 140],
              [100, 140],
            ],
          ],
        },
      },
    ]),
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="series-tag"]');
  await page.click('#layers .node[data-object="series-name"]', {
    modifiers: ["Shift"],
  });
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector button[data-act="series"]');
  await page.waitForSelector("#series-sheet[open]");
  const onPiecesWords = await page.textContent("#series-pieces");
  expect(
    onPiecesWords === "On the pieces found (2)" &&
      (await page.isEnabled('#series-form input[name="pieces"]')),
    `The sheet offers "${onPiecesWords}".`,
  );
  await page.fill('#series-form textarea[name="rows"]', "Anna\nBen\nCarla");
  await page.check('#series-form input[name="pieces"]');
  await page.click('#series-form button[type="submit"]');
  await page.waitForSelector("#series-sheet[open]", { state: "detached" });
  // The tag of each name, once both are there or the time is up.
  const tagsWhen = async (count) => {
    const until = Date.now() + 10_000;
    for (;;) {
      const shown = await page.evaluate(() => window.app.document());
      const tags = Object.values(shown.groups ?? {}).map((group) => ({
        name: group.name,
        tag: Object.values(shown.objects).find(
          (each) => each.group === group.id && each.kind === "rect",
        ),
      }));
      if (tags.length === count || Date.now() > until) {
        return tags;
      }
      await page.waitForTimeout(100);
    }
  };
  const laidTags = await tagsWhen(2);
  const tagAt = (name) =>
    laidTags.find((each) => each.name.endsWith(name))?.tag?.transform ?? [];
  const [anna, ben] = [tagAt("Anna"), tagAt("Ben")];
  expect(
    laidTags.length === 2 &&
      Math.abs(anna[4] - 120) < 1 &&
      Math.abs(anna[5] - 112.5) < 1 &&
      Math.abs(ben[4] - 220) < 1 &&
      Math.abs(ben[5] - 117.5) < 1,
    `The series laid ${JSON.stringify(laidTags)}.`,
  );
  const unplacedWords = await page.textContent("#messages");
  expect(
    unplacedWords.includes("No piece was left for Carla"),
    "The chat doesn't say which name found no piece.",
  );
  await page.evaluate(() => window.app.undo());
  const unlaid = await tagsWhen(0);
  expect(unlaid.length === 0, `Undo left ${JSON.stringify(unlaid)}.`);
  await page.evaluate(() => window.app.undo());
  await page.keyboard.press("Escape");

  // The chat's geometry: the main process sends the page a request with the document,
  // and the page answers with the step that CanvasKit computed.
  const sentDocument = await page.evaluate(() => window.app.document());
  const answered = await app.evaluate(
    ({ BrowserWindow, ipcMain }, document) =>
      new Promise((resolve) => {
        ipcMain.once("geometry-answer", (_event, id, answer) =>
          resolve({ id, answer }),
        );
        BrowserWindow.getAllWindows()[0].webContents.send("geometry", {
          id: 99,
          request: { kind: "combine", ids: ["star", "circle"], op: "union" },
          document,
        });
      }),
    sentDocument,
  );
  expect(
    answered.id === 99 &&
      answered.answer?.label === "Unite 2 objects" &&
      answered.answer.operations.length === 3,
    `The page answered the geometry with ${JSON.stringify(answered).slice(0, 200)}.`,
  );
  // Many detailed shapes combine in workers off the page, while the window shows how
  // far they are and keeps drawing.
  const combiner = await mcpClient(page, "e2e-combine");
  if (combiner) {
    try {
      await combineProgressSteps(page, combiner);
    } finally {
      await combiner.close();
    }
  }

  // The "+" of the tools offers the icons of the library, which the page reads only
  // now: a search for Herz shows the heart first, and a click puts it into the
  // drawing as one filled path, selected, as one step that undo takes back.
  const countBeforeIcon = await page.evaluate(() =>
    [...document.querySelectorAll("#layers .layer .count")].reduce(
      (sum, cell) => sum + Number(cell.textContent),
      0,
    ),
  );
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="icon"]');
  await page.waitForSelector("#icon-sheet[open] .icon-grid [data-icon]", {
    timeout: 10_000,
  });
  await page.fill('#icon-form input[name="query"]', "Herz");
  await page.waitForFunction(
    () =>
      document.querySelector("#icon-form .icon-grid [data-icon]")?.dataset
        .icon === "heart",
    null,
    { timeout: 5_000 },
  );
  await page.click('#icon-form [data-icon="heart"]');
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) ===
      n + 1,
    countBeforeIcon,
    { timeout: 5_000 },
  );
  const placedIcon = await page.evaluate(async () => {
    const shown = await window.app.document();
    const id = document.querySelector("#canvas")?.dataset.selected ?? "";
    const object = shown.objects[id];
    return {
      open: document.querySelector("#icon-sheet").open,
      kind: object?.kind,
      name: object?.name,
      fill: object?.style.fill,
      stroke: object?.style.stroke,
      parts: (object?.d?.match(/M/g) ?? []).length,
    };
  });
  expect(
    placedIcon.open === false &&
      placedIcon.kind === "path" &&
      placedIcon.name === "heart" &&
      placedIcon.fill === "#000000" &&
      placedIcon.stroke === null &&
      placedIcon.parts >= 2,
    `The heart didn't come in as a filled outline: ${JSON.stringify(placedIcon)}`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) === n,
    countBeforeIcon,
    { timeout: 5_000 },
  );

  // My templates: with nothing selected, the sheet keeps the whole drawing under the
  // name typed, its title saying {Name}; a click on the template shows that field,
  // and Enter puts the drawing in again with the name filled in, as one step that
  // undo takes back. The pencil renames the template, and the bin deletes it.
  await page.evaluate(() =>
    window.app.edit("Name the title", [
      { type: "update-object", id: "title", patch: { text: "{Name}" } },
    ]),
  );
  const objectsOf = () =>
    page.evaluate(
      async () => Object.keys((await window.app.document()).objects).length,
    );
  const objectsBeforeTemplate = await objectsOf();
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="template"]');
  await page.waitForSelector("#template-sheet[open] .template-note");
  expect(
    (await page.textContent('#template-form [data-template-act="save"]')) ===
      "Save Drawing",
    "Without a selection, the sheet of templates doesn't offer to save the drawing.",
  );
  await page.fill('#template-form input[name="template-name"]', "Schild");
  await page.press('#template-form input[name="template-name"]', "Enter");
  await page.waitForSelector("#template-form .template-tile [data-template]");
  await page.click("#template-form .template-tile [data-template]");
  await page.waitForSelector('#template-form input[name="field:Name"]');
  expect(
    await page.evaluate(
      () => document.activeElement?.getAttribute("name") === "field:Name",
    ),
    "The field of the template chosen doesn't take the keys.",
  );
  await page.keyboard.type("Probe");
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (n) =>
      window.app
        .document()
        .then((shown) => Object.keys(shown.objects).length === n * 2),
    objectsBeforeTemplate,
    { timeout: 5_000 },
  );
  const insertedTemplate = await page.evaluate(async () => {
    const shown = await window.app.document();
    const selected = (
      document.querySelector("#canvas")?.dataset.selected ?? ""
    ).split(" ");
    return {
      open: document.querySelector("#template-sheet").open,
      texts: Object.values(shown.objects)
        .filter((object) => object.kind === "text")
        .map((object) => object.text),
      groups: Object.values(shown.groups ?? {}).map((group) => group.name),
      selected: selected.length,
      step: (await window.app.history()).done.at(-1)?.label,
    };
  });
  expect(
    insertedTemplate.open === false &&
      insertedTemplate.texts.join() === "{Name},Probe" &&
      insertedTemplate.groups.includes("Schild") &&
      insertedTemplate.selected === objectsBeforeTemplate &&
      insertedTemplate.step === "Insert Schild",
    `The template didn't come in with its field filled: ${JSON.stringify(insertedTemplate)}`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) =>
      window.app
        .document()
        .then((shown) => Object.keys(shown.objects).length === n),
    objectsBeforeTemplate,
    { timeout: 5_000 },
  );
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="template"]');
  await page.waitForSelector("#template-sheet[open] [data-template-rename]");
  await page.click("#template-form [data-template-rename]");
  await page.fill('#template-form input[name="template-rename"]', "Muster");
  await page.press('#template-form input[name="template-rename"]', "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector("#template-form .template-tile span")
        ?.textContent === "Muster",
    null,
    { timeout: 5_000 },
  );
  await page.click("#template-form [data-template-delete]");
  await page.waitForSelector("#template-form .template-grid .template-note");
  expect(
    (await page.evaluate(() => window.app.templates())).length === 0,
    "The bin didn't delete the template.",
  );
  await page.click('#template-form [data-template-act="cancel"]');
  await page.evaluate(() => window.app.undo());

  // Variants side by side: started as the agent starts them, B beside the artboard
  // with a button above it; the view glides to show both, and a click on "Take
  // Variant B" keeps B on the artboard and removes A, as one step that undo takes back.
  const beforeVariants = await page.evaluate(() => window.app.document());
  const startedVariants = startVariantsEdit(beforeVariants, [], 2);
  await page.evaluate(
    ({ label, operations }) => window.app.edit(label, operations),
    startedVariants,
  );
  await page.waitForSelector(
    '#variant-picks:not([hidden]) [data-variant="B"]',
    { timeout: 5_000 },
  );
  await page.waitForTimeout(400);
  const picks = await page.evaluate(() => {
    const box = document.querySelector("#canvas").getBoundingClientRect();
    return [...document.querySelectorAll("#variant-picks [data-variant]")].map(
      (button) => {
        const at = button.getBoundingClientRect();
        return {
          text: button.textContent,
          inside:
            at.left >= box.left &&
            at.right <= box.right &&
            at.top >= box.top &&
            at.bottom <= box.bottom,
        };
      },
    );
  });
  expect(
    picks.length === 2 &&
      picks[1].text === "Take Variant B" &&
      picks.every((pick) => pick.inside),
    `The view doesn't show a button above each variant: ${JSON.stringify(picks)}`,
  );
  await page.click('#variant-picks [data-variant="B"]');
  await page.waitForSelector("#variant-picks[hidden]", {
    state: "attached",
    timeout: 5_000,
  });
  const pickedVariant = await page.evaluate(async () => {
    const shown = await window.app.document();
    return {
      objects: Object.values(shown.objects).map(
        (object) => `${object.name}:${object.variant ?? "-"}`,
      ),
      step: (await window.app.history()).done.at(-1)?.label,
    };
  });
  const namesBefore = Object.values(beforeVariants.objects).map(
    (object) => `${object.name}:-`,
  );
  expect(
    pickedVariant.objects.sort().join() === namesBefore.sort().join() &&
      pickedVariant.step === "Take variant B",
    `Variant B didn't take the place of A: ${JSON.stringify(pickedVariant)}`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector("#variant-picks:not([hidden])", {
    timeout: 5_000,
  });
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector("#variant-picks[hidden]", {
    state: "attached",
    timeout: 5_000,
  });

  // The text tool: a click writes "Text" there and gives its words to the inspector,
  // selected to type over; Enter takes new words, and the canvas draws one more
  // shape. The words join the step that wrote the text, which undo takes back as one.
  const shapesNow = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("t");
  const board = await page.locator("#canvas").boundingBox();
  await page.mouse.click(
    board.x + board.width * 0.5,
    board.y + board.height * 0.3,
  );
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("name") === "text",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.type("Laser");
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (n) =>
      document.querySelector('input[name="text"]')?.value === "Laser" &&
      document.querySelector("#canvas").dataset.objects ===
        String(Number(n) + 1),
    shapesNow,
    { timeout: 5_000 },
  );
  // Its font: the button lists the fonts, each with the words in it; Inter, which
  // Promptline brings, shows its preview, and Escape closes the list.
  await page.click("#panel-inspector [data-font]");
  await page.waitForSelector('.font-menu [data-preview="Inter"] svg path', {
    timeout: 5_000,
  });
  await page.keyboard.press("Escape");
  await page.waitForSelector(".font-menu", { state: "detached" });
  await fontListSteps(page, app);
  // Its lines line up in the middle, a step that undo takes back first.
  await page.click('#panel-inspector [data-act="textAlign:center"]');
  await page.waitForSelector(
    '#panel-inspector [data-act="textAlign:center"][aria-pressed="true"]',
    { timeout: 5_000 },
  );
  // It bends up as a half circle, typed beside its slider; a real drag of the slider,
  // straight in its middle, keeps the slider and the document until it is let go,
  // which bends it more as one step.
  const textId = await page.evaluate(
    () => document.querySelector("#canvas").dataset.selected,
  );
  const arcOf = () =>
    page.evaluate(
      async (id) => (await window.app.document()).objects[id]?.arc ?? 0,
      textId,
    );
  await page.fill('#panel-inspector input[name="bend-degrees"]', "180");
  await page.press('#panel-inspector input[name="bend-degrees"]', "Enter");
  await page.waitForFunction(
    async (id) => ((await window.app.document()).objects[id]?.arc ?? 0) > 0,
    textId,
    { timeout: 5_000 },
  );
  const half = await arcOf();
  expect(half > 0, `The text bent up has the arc ${half}.`);
  const slider = await page
    .locator('#panel-inspector input[name="bend-angle"]')
    .boundingBox();
  const sliderAt = (degrees) =>
    slider.x + 8 + ((degrees + 360) / 720) * (slider.width - 16);
  await page.mouse.move(sliderAt(180), slider.y + slider.height / 2);
  await page.mouse.down();
  await page.mouse.move(sliderAt(300), slider.y + slider.height / 2, {
    steps: 6,
  });
  expect(
    (await arcOf()) === half,
    "The slider of the bend changed the document before it was let go.",
  );
  await page.mouse.up();
  await page.waitForFunction(
    async ([id, was]) => {
      const arc = (await window.app.document()).objects[id]?.arc ?? 0;
      return arc > 0 && arc < was;
    },
    [textId, half],
    { timeout: 5_000 },
  );
  // It takes the radius of a circle where it stands, and follows it.
  const circle = await page.evaluate(
    async () =>
      Object.values((await window.app.document()).objects).find(
        (object) => object.kind === "ellipse",
      )?.id,
  );
  await page.evaluate(
    ([id, from]) =>
      window.app.edit("Take a radius", [
        { type: "update-object", id, patch: { arcFrom: { id: from } } },
      ]),
    [textId, circle],
  );
  await page.waitForSelector('#panel-inspector [data-act="arcFrom:release"]', {
    timeout: 5_000,
  });
  const radius = await page.evaluate(
    async (id) => (await window.app.document()).objects[id]?.radiusX,
    circle,
  );
  await page.evaluate(
    ([id, r]) =>
      window.app.edit("Bigger", [
        {
          type: "update-object",
          id,
          patch: { radiusX: r + 10, radiusY: r + 10 },
        },
      ]),
    [circle, radius],
  );
  await page.waitForFunction(
    async ([id, r]) =>
      (await window.app.document()).objects[id]?.arc === r + 10,
    [textId, radius],
    { timeout: 5_000 },
  );
  // Along the circle instead: the inspector names it, and the text lies on it.
  await page.evaluate(
    ([id, along]) =>
      window.app.edit("Along", [
        {
          type: "update-object",
          id,
          patch: { arcFrom: undefined, along: { id: along, at: 0.75 } },
        },
      ]),
    [textId, circle],
  );
  await page.waitForSelector('#panel-inspector [data-act="along:release"]', {
    timeout: 5_000,
  });
  await page.waitForFunction(
    async (id) =>
      (await window.app.document()).objects[id]?.transform.join(",") ===
      "1,0,0,1,0,0",
    textId,
    { timeout: 5_000 },
  );
  for (let step = 0; step < 5; step += 1) {
    await page.evaluate(() => window.app.undo());
  }
  const centred = await page.evaluate(() => window.app.undo());
  expect(
    centred === "Change the layout of the text",
    `The side of the text made "${centred}".`,
  );
  const wrote = await page.evaluate(() => window.app.undo());
  expect(wrote === "Write a text", `The text and its words made "${wrote}".`);
  await page.waitForFunction(
    (n) => document.querySelector("#canvas").dataset.objects === n,
    shapesNow,
    { timeout: 5_000 },
  );

  // The tool Measure: a drag across tells the distance and the angle in the status
  // bar, 0 degrees for a line to the right, and changes nothing of the document.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("m");
  await page.mouse.move(
    board.x + board.width * 0.4,
    board.y + board.height * 0.6,
  );
  await page.mouse.down();
  await page.mouse.move(
    board.x + board.width * 0.6,
    board.y + board.height * 0.6,
    {
      steps: 5,
    },
  );
  await page.mouse.up();
  const measured = await page.evaluate(() => ({
    text: document.querySelector("#measured").textContent,
    hidden: document.querySelector("#measured").hidden,
    objects: document.querySelector("#canvas").dataset.objects,
  }));
  expect(
    /^\d+(\.\d+)? mm · 0°$/.test(measured.text) &&
      !measured.hidden &&
      measured.objects === shapesNow,
    `The tool Measure showed ${JSON.stringify(measured)}.`,
  );
  await page.keyboard.press("v");

  // Without a selection the inspector shows the artboard: a width typed with a comma
  // sets it, a preset takes its turn, and undo takes each step back.
  await page.click("#canvas");
  await page.keyboard.press("Escape");
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head strong")
        ?.textContent === "Artboard",
  );
  const artboardWidth = 'input[name="artboardWidth"]';
  await page.fill(artboardWidth, "320,5");
  await page.press(artboardWidth, "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "320.5 × 320 mm",
  );
  // The arrows at the right of the field step it as the arrow keys do, as a step;
  // they are no buttons, so that no style of the buttons around them reaches them.
  const widthArrow = await page.evaluate(() => {
    const arrow = document
      .querySelector('input[name="artboardWidth"]')
      ?.closest(".field")
      ?.querySelector('.stepper-button[data-way="ArrowUp"]');
    const box = arrow?.getBoundingClientRect();
    const field = arrow?.closest(".field")?.getBoundingClientRect();
    return {
      tag: arrow?.tagName,
      inside:
        Boolean(box && field) &&
        box.right <= field.right &&
        box.top >= field.top &&
        box.bottom <= field.bottom &&
        box.height <= 12,
    };
  });
  expect(
    widthArrow.tag === "SPAN" && widthArrow.inside,
    `The arrows of the width are ${JSON.stringify(widthArrow)}`,
  );
  await page.hover('input[name="artboardWidth"]');
  await page.click(
    '.field:has(input[name="artboardWidth"]) .stepper-button[data-way="ArrowUp"]',
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "321.5 × 320 mm",
  );
  // Only the working areas of the X1, the C1 and the O1's boards and cup stand as
  // buttons, no sizes of paper.
  const artboardActions = await page.evaluate(() =>
    [...document.querySelectorAll("#panel-inspector [data-act]")]
      .map((button) => button.dataset.act)
      .filter((act) => /^(preset|machine):/.test(act)),
  );
  expect(
    artboardActions.join() ===
      "machine:x1,machine:c1,machine:o1,machine:o1-small,machine:o1-rotary",
    `The artboard offers ${artboardActions.join()}`,
  );
  // The working area of the xTool C1, then of the X1, which the artboard then names;
  // the artboard of the start has the X1's size, which counts as the X1 too.
  await page.click('#panel-inspector [data-act="machine:c1"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "304.8 × 304.8 mm · xTool C1",
  );
  await page.click('#panel-inspector [data-act="machine:x1"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "615 × 320 mm · xTool X1",
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "615 × 320 mm · xTool X1",
  );

  // Below the artboard, a parameter: added by its name and value; the frame's width
  // takes it by a formula with =, and follows it when it changes. Undo takes the three
  // steps back.
  await page.fill('input[name="parameter-name"]', "Breite");
  await page.fill('input[name="parameter-new"]', "120");
  await page.click('#panel-inspector [data-act="parameter:add"]');
  await page.waitForSelector('#panel-inspector [data-parameter="Breite"]');
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="frame"]');
  await page.click('[data-panel="inspector"]');
  // Typing a formula lists the parameters whose names fit, the first marked, and
  // Enter puts it in; the next Enter takes the formula.
  await page.click('input[name="width"]');
  await page.fill('input[name="width"]', "");
  await page.keyboard.type("=br");
  await page.waitForSelector(
    '.variables-menu [data-insert="Breite"][aria-selected="true"]',
    { timeout: 5_000 },
  );
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("name") === "width" &&
      document.activeElement.value === "=Breite",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.querySelector('input[name="width"]')?.value === "=Breite",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  await page.waitForSelector(
    '#panel-inspector input[name="parameter-expression"]',
  );
  await page.fill('input[name="parameter-expression"]', "150");
  await page.press('input[name="parameter-expression"]', "Enter");
  await page.waitForFunction(
    async () => {
      const document = await window.app.document();
      return document.objects.frame?.width === 150;
    },
    null,
    { timeout: 5_000 },
  );
  for (let step = 0; step < 3; step += 1) {
    await page.evaluate(() => window.app.undo());
  }
  await page.waitForSelector('#panel-inspector [data-parameter="Breite"]', {
    state: "detached",
  });

  // The left edge of the sidebar: a drag of 200 pixels to the left makes it as much
  // wider, and its fields take more columns; a double click brings back 320 pixels.
  const sidebarBox = await page.locator("#sidebar").boundingBox();
  const gripBox = await page.locator("#sidebar-grip").boundingBox();
  await page.mouse.move(gripBox.x + 3, gripBox.y + gripBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(gripBox.x - 197, gripBox.y + gripBox.height / 2, {
    steps: 6,
  });
  await page.mouse.up();
  const wider = await page.locator("#sidebar").boundingBox();
  expect(
    Math.abs(wider.width - sidebarBox.width - 200) <= 2,
    `The sidebar is ${wider.width} pixels wide after the drag, not ${sidebarBox.width + 200}.`,
  );
  await page.dblclick("#sidebar-grip");
  await page.waitForFunction(
    () =>
      Math.round(
        document.querySelector("#sidebar").getBoundingClientRect().width,
      ) === 320,
    null,
    { timeout: 5_000 },
  );

  // The project: saved where the dialog says, with its name in the title, then a new
  // document, and the saved one opened again. The dialogs answer in the main process.
  const file = await app.evaluate(() =>
    process
      .getBuiltinModule("node:path")
      .join(
        process.getBuiltinModule("node:os").tmpdir(),
        `promptline-e2e-${process.pid}.promptline`,
      ),
  );
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: chosen });
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
  }, file);
  const title = () => page.textContent("#title");
  expect(
    (await title()) === "Untitled — Edited",
    `The title of the changed project is "${await title()}".`,
  );
  // Closing the tab asks first what to do with the changes, as a sheet of the page,
  // not as a message box of the system; Cancel keeps them.
  await page.evaluate(() => {
    void window.app.project("close-tab");
  });
  await page.waitForSelector("#alert[open]");
  const asked = await page.textContent("#alert-title");
  expect(
    asked === "Do you want to save the changes to Untitled?",
    `The sheet asks "${asked}".`,
  );
  const order = await page.$$eval("#alert .alert-buttons button", (buttons) =>
    buttons.map((button) => button.textContent).join(),
  );
  expect(order === "Don't Save,Cancel,Save", `The sheet offers ${order}.`);
  await page.click('#alert button[data-answer="2"]');
  await page.waitForSelector("#alert[open]", { state: "detached" });
  expect(
    (await title()) === "Untitled — Edited",
    `Cancel didn't keep the changes: the title is "${await title()}".`,
  );
  await page.evaluate(() => window.app.project("save"));
  const name = file.split(/[\\/]/).pop().replace(".promptline", "");
  await page.waitForFunction(
    (n) => document.querySelector("#title")?.textContent === n,
    name,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.project("new"));
  await page.waitForFunction(
    () => document.querySelector("#title")?.textContent === "Untitled",
    null,
    { timeout: 5_000 },
  );
  // A new document comes in a tab of its own, with a layer to cut and one to
  // engrave; the project opened takes the place of that new tab.
  const fresh = await page.$$eval("#layers .layer", (rows) => rows.length);
  expect(fresh === 2, `A new document has ${fresh} layers, not 2.`);
  await page.evaluate(() => window.app.project("open"));
  await page.waitForFunction(
    (n) =>
      document.querySelector("#title")?.textContent === n &&
      document.querySelectorAll("#layers .layer").length === 2,
    name,
    { timeout: 5_000 },
  );

  // A picture of the project goes into the file as an entry of its own, its bytes
  // under their SHA-256, and comes back as the same picture when the file opens again
  // (the format 3). The opened project closes again, back to the one before.
  {
    const pictured = file.replace(/\.promptline$/, " picture.promptline");
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: chosen,
      });
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, pictured);
    await page.evaluate(() => window.app.project("new"));
    await page.waitForFunction(
      () => document.querySelector("#title")?.textContent === "Untitled",
      null,
      { timeout: 5_000 },
    );
    const src = await page.evaluate(async () => {
      // Noise, which no zip packs smaller, so that its data URL is long enough to
      // be an entry of its own.
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const context = canvas.getContext("2d");
      const noise = context.createImageData(64, 64);
      let state = 12345;
      for (let at = 0; at < noise.data.length; at += 1) {
        state = (Math.imul(state, 1103515245) + 12345) >>> 0;
        noise.data[at] = at % 4 === 3 ? 255 : state >>> 24;
      }
      context.putImageData(noise, 0, 0);
      const url = canvas.toDataURL("image/png");
      const shown = await window.app.document();
      await window.app.edit("Picture", [
        {
          type: "add-object",
          layer: shown.layers[0].id,
          index: 0,
          object: {
            id: "saved-picture",
            kind: "image",
            name: "Noise",
            transform: [1, 0, 0, 1, 10, 10],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 20,
            height: 20,
            src: url,
          },
        },
      ]);
      return (await window.app.document()).objects["saved-picture"]?.src;
    });
    expect(
      typeof src === "string" && src.length > 4096,
      `The new tab took no picture long enough to be an entry: ${String(src).length} characters.`,
    );
    const pictureName = pictured
      .split(/[\\/]/)
      .pop()
      .replace(".promptline", "");
    await page.evaluate(() => window.app.project("save"));
    await page.waitForFunction(
      (n) => document.querySelector("#title")?.textContent === n,
      pictureName,
      { timeout: 10_000 },
    );
    const entries = unzipSync(new Uint8Array(readFileSync(pictured)));
    const savedManifest = JSON.parse(
      new TextDecoder().decode(entries["manifest.json"]),
    );
    const bytes = Buffer.from(src.slice(src.indexOf(",") + 1), "base64");
    const hash = createHash("sha256").update(bytes).digest("hex");
    expect(
      savedManifest.version === 3 &&
        savedManifest.blobs?.[hash] === "image/png" &&
        Buffer.from(entries[`blobs/${hash}`] ?? []).equals(bytes) &&
        !new TextDecoder()
          .decode(entries["document.json"])
          .includes("data:image/png"),
      `The saved project keeps its picture as ${JSON.stringify(Object.keys(entries))} with ${JSON.stringify(savedManifest)}.`,
    );
    await page.evaluate(() => window.app.project("close-tab"));
    await page.waitForFunction(
      (n) => document.querySelector("#title")?.textContent === n,
      name,
      { timeout: 5_000 },
    );
    await page.evaluate(() => window.app.project("open"));
    const opened = await page.waitForFunction(
      async (n) =>
        document.querySelector("#title")?.textContent === n &&
        (await window.app.document()).objects["saved-picture"]?.src,
      pictureName,
      { timeout: 10_000 },
    );
    expect(
      (await opened.jsonValue()) === src,
      "The picture of the saved project came back changed.",
    );
    await page.evaluate(() => window.app.project("close-tab"));
    await page.waitForFunction(
      (n) => document.querySelector("#title")?.textContent === n,
      name,
      { timeout: 5_000 },
    );
    rmSync(pictured, { force: true });
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: chosen,
      });
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, file);
  }

  // A project of xTool Studio dropped onto the window opens in a tab of its own,
  // named after its file, with a layer for each process; closing the tab goes back.
  const xsFile = file.replace(/\.promptline$/, ".xs");
  const xsName = xsFile.split(/[\\/]/).pop().replace(".xs", "");
  let xsId = 0;
  writeFileSync(
    xsFile,
    documentXs(welcomeDocument(), "Probe", 0, () => {
      xsId += 1;
      return `probe-${xsId}`;
    }).bytes,
  );
  const xsTabs = await page.$$eval(
    "#doc-tabs [data-tab]",
    (tabs) => tabs.length,
  );
  // The chat of the project, which shows again as its tab does, from the entries that
  // the window kept of it and those that came since.
  const chatShown = () =>
    page.$eval("#messages", (list) =>
      [...list.children].map((row) => row.textContent).join("\n"),
    );
  const chatBefore = await chatShown();
  /** Drops a file of the disk onto the canvas, as one dragged from the Explorer. */
  const dropFile = async (chosen) => {
    await page.evaluate(() => {
      const input = document.createElement("input");
      input.type = "file";
      input.id = "xs-drop";
      input.hidden = true;
      document.body.append(input);
    });
    // A file chosen by Playwright lies on the disk, as one dragged from the Explorer.
    await page.setInputFiles("#xs-drop", chosen);
    await page.evaluate(() => {
      const input = document.querySelector("#xs-drop");
      const transfer = new DataTransfer();
      transfer.items.add(input.files[0]);
      input.remove();
      document.querySelector("#canvas").dispatchEvent(
        new DragEvent("drop", {
          dataTransfer: transfer,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
  };
  await dropFile(xsFile);
  await page.waitForFunction(
    ([n, count]) =>
      document.querySelector("#title")?.textContent === n &&
      document.querySelectorAll("#doc-tabs [data-tab]").length === count + 1,
    [xsName, xsTabs],
    { timeout: 5_000 },
  );
  const xsLayers = await page.$$eval("#layers .layer .name", (names) =>
    names.map((each) => each.textContent).join(),
  );
  expect(
    xsLayers.length > 0 &&
      Number(await page.$eval("#canvas", (canvas) => canvas.dataset.objects)) >
        0,
    `The project of xTool Studio opened with the layers "${xsLayers}".`,
  );
  await page.evaluate(() => window.app.project("close-tab"));
  await page.waitForFunction(
    ([n, count]) =>
      document.querySelector("#title")?.textContent === n &&
      document.querySelectorAll("#doc-tabs [data-tab]").length === count &&
      document.querySelectorAll("#layers .layer").length === 2,
    [name, xsTabs],
    { timeout: 5_000 },
  );
  await page
    .waitForFunction(
      (before) =>
        [...document.querySelector("#messages").children]
          .map((row) => row.textContent)
          .join("\n") === before,
      chatBefore,
      { timeout: 5_000 },
    )
    .catch(() => {});
  const chatAfter = await chatShown();
  expect(
    chatBefore.length > 0 && chatAfter === chatBefore,
    `The chat of the project showed again with its tab: ${chatAfter.length} characters, ${chatBefore.length} before.`,
  );
  // A project of xTool Creative Space, the older app of xTool, opens the same way,
  // with a layer for each process and the values of the laser of each object.
  const xcsFile = file.replace(/\.promptline$/, " alt.xcs");
  const xcsName = xcsFile.split(/[\\/]/).pop().replace(".xcs", "");
  writeFileSync(xcsFile, xcsProject());
  await dropFile(xcsFile);
  await page.waitForFunction(
    ([n, count]) =>
      document.querySelector("#title")?.textContent === n &&
      document.querySelectorAll("#doc-tabs [data-tab]").length === count + 1,
    [xcsName, xsTabs],
    { timeout: 5_000 },
  );
  const xcsOpened = await page.evaluate(() => window.app.document());
  const xcsLayers = xcsOpened.layers.map((layer) => [
    layer.process,
    layer.laser?.power,
    layer.laser?.speed,
    layer.objects.length,
  ]);
  expect(
    JSON.stringify(xcsLayers) === JSON.stringify(XCS_LAYERS) &&
      Object.keys(xcsOpened.objects).length === 3,
    `The project of xTool Creative Space opened with the layers ${JSON.stringify(xcsLayers)}.`,
  );
  await page.evaluate(() => window.app.project("close-tab"));
  await page.waitForFunction(
    ([n, count]) =>
      document.querySelector("#title")?.textContent === n &&
      document.querySelectorAll("#doc-tabs [data-tab]").length === count &&
      document.querySelectorAll("#layers .layer").length === 2,
    [name, xsTabs],
    { timeout: 5_000 },
  );

  // Export as SVG writes the file for xTool Studio in mm, text as paths; the project
  // keeps its own file.
  const svgFile = file.replace(/\.promptline$/, ".svg");
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: chosen });
  }, svgFile);
  await page.evaluate(() => window.app.project("export"));
  const svg = await app.evaluate(
    (_electron, path) =>
      process.getBuiltinModule("node:fs").readFileSync(path, "utf8"),
    svgFile,
  );
  expect(
    svg.includes('width="615mm" height="320mm"') &&
      svg.includes('data-process="cut"'),
    "The exported SVG lacks its size in mm or its layers.",
  );
  expect(
    (await title()) === name,
    `The export changed the title to "${await title()}".`,
  );
  // The same export with a name that ends in .dxf writes DXF for laser software.
  const dxfFile = file.replace(/\.promptline$/, ".dxf");
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: chosen });
  }, dxfFile);
  await page.evaluate(() => window.app.project("export"));
  const dxf = await app.evaluate(
    (_electron, path) =>
      process.getBuiltinModule("node:fs").readFileSync(path, "utf8"),
    dxfFile,
  );
  expect(
    dxf.includes("AC1009") && dxf.includes("POLYLINE"),
    "The exported DXF lacks its version or its polylines.",
  );
  // A kerf on the layer that cuts, typed in its row: the export asks the window to
  // move the cut outlines outwards, so that the SVG differs, and undo takes it back.
  await page.click('[data-panel="layers"]');
  await page.fill(
    '#layers .layer[data-layer="layer-1"] input[name="kerf"]',
    "0,5",
  );
  await page.press(
    '#layers .layer[data-layer="layer-1"] input[name="kerf"]',
    "Enter",
  );
  await page.waitForFunction(
    () =>
      document.querySelector(
        '#layers .layer[data-layer="layer-1"] input[name="kerf"]',
      )?.value === "0.5",
    null,
    { timeout: 5_000 },
  );
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: chosen });
  }, svgFile);
  await page.evaluate(() => window.app.project("export"));
  const kerfed = await app.evaluate(
    (_electron, path) =>
      process.getBuiltinModule("node:fs").readFileSync(path, "utf8"),
    svgFile,
  );
  expect(
    kerfed !== svg && kerfed.includes('data-process="cut"'),
    "The kerf of the layer that cuts didn't change the exported SVG.",
  );
  const kerfStep = await page.evaluate(() => window.app.undo());
  expect(
    kerfStep === "Set the kerf of Cut to 0.5 mm",
    `The kerf was the step "${kerfStep}".`,
  );
  // With a name that ends in .png, the window draws the artboard at 300 dpi.
  const exportedPng = file.replace(/\.promptline$/, ".png");
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: chosen });
  }, exportedPng);
  await page.evaluate(() => window.app.project("export"));
  const png = await app.evaluate((_electron, path) => {
    const bytes = process.getBuiltinModule("node:fs").readFileSync(path);
    return {
      signature: bytes.subarray(1, 4).toString("latin1"),
      width: bytes.readUInt32BE(16),
      height: bytes.readUInt32BE(20),
    };
  }, exportedPng);
  expect(
    png.signature === "PNG" && png.width === 7264 && png.height === 3780,
    `The exported PNG is ${JSON.stringify(png)} rather than 7264 × 3780 pixels.`,
  );
  // A worker with CanvasKit of its own drew it, byte for byte as the page would
  // (test/rasterer.test.ts), while the window stayed to be used.
  expect(
    page.workers().some((worker) => worker.url().endsWith("/raster.js")),
    `The PNG came from no worker: ${page.workers().map((worker) => worker.url())}.`,
  );
  // Import brings the exported shapes back onto a layer of their own, named after the
  // file, as one step that undo takes back.
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
  }, svgFile);
  // As many shapes as the canvas draws, which has no text to leave out.
  const drawnShapes = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  await page.evaluate(() => window.app.project("import"));
  await page.waitForFunction(
    (layer) =>
      document.querySelector("#layers .layer .name")?.textContent === layer,
    svgFile.split(/[\\/]/).pop().replace(".svg", ""),
    { timeout: 5_000 },
  );
  const imported = await page.textContent("#layers .layer .count");
  expect(
    imported === drawnShapes,
    `The import brought ${imported} shapes, not ${drawnShapes}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelectorAll("#layers .layer").length === 2,
    null,
    { timeout: 5_000 },
  );
  // The DXF of the export comes back too: a polyline for each outline, the letters
  // of the title among them.
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
  }, dxfFile);
  await page.evaluate(() => window.app.project("import"));
  await page.waitForFunction(
    () => document.querySelectorAll("#layers .layer").length === 3,
    null,
    { timeout: 5_000 },
  );
  const fromDxf = Number(await page.textContent("#layers .layer .count"));
  expect(
    fromDxf >= Number(drawnShapes),
    `The import of the DXF brought ${fromDxf} shapes, fewer than ${drawnShapes}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelectorAll("#layers .layer").length === 2,
    null,
    { timeout: 5_000 },
  );
  // A PNG comes in as a picture on a layer of raster engraving, which CanvasKit
  // decodes and the canvas draws.
  const pngFile = file.replace(/\.promptline$/, ".png");
  await app.evaluate(({ dialog }, chosen) => {
    process
      .getBuiltinModule("node:fs")
      .writeFileSync(
        chosen,
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          "base64",
        ),
      );
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
  }, pngFile);
  await page.evaluate(() => window.app.project("import"));
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.objects ===
        String(Number(n) + 1) &&
      document.querySelectorAll("#layers .layer").length === 3,
    drawnShapes,
    { timeout: 5_000 },
  );
  // Selected, the picture is engraved by the page with CanvasKit: Atkinson's dots at
  // 10 per mm, made by the worker off the page, which undo takes back to the picture
  // as it came.
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="image-1"] .name');
  await page.click('[data-panel="inspector"]');
  await page.selectOption(
    '#panel-inspector select[name="raster-mode"]',
    "atkinson",
  );
  await page.waitForSelector(
    '#panel-inspector [data-act="raster:atkinson"][selected]',
    { state: "attached", timeout: 5_000 },
  );
  expect(
    page.workers().some((worker) => worker.url().endsWith("/dither.js")),
    `The dots came from no worker: ${page.workers().map((worker) => worker.url())}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForSelector(
    '#panel-inspector [data-act="raster:none"][selected]',
    { state: "attached", timeout: 5_000 },
  );
  // Crop starts the framing of a part, which Escape ends without a step.
  await page.click('#panel-inspector [data-act="crop"]');
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.cropping === "image-1",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.cropping === undefined,
    null,
    { timeout: 5_000 },
  );
  // Traced in colours by the page: the green of the picture over white, one drawing
  // above it, which undo takes back.
  const pictured = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  await page.click('#panel-inspector [data-act="trace:colors"]');
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.objects ===
      String(Number(n) + 1),
    pictured,
    { timeout: 10_000 },
  );
  const tracedColors = await page.evaluate(() => window.app.undo());
  expect(
    tracedColors.startsWith("Trace ") && tracedColors.endsWith(" in colours"),
    `Tracing in colours made "${tracedColors}".`,
  );
  // A layered picture: the sheet shows the sheets stacked, and makes two of them, each
  // a cut outline with its number, side by side below the picture, as one step that
  // undo takes back.
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="image-1"] .name');
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector [data-act="layered"]');
  await page.waitForSelector(
    "#layered-sheet[open] .layered-preview svg.stacked-sheets",
    { timeout: 10_000 },
  );
  await page.selectOption('#layered-form select[name="count"]', "2");
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#layered-sheet .stacked-sheets path")
        .length === 4,
    null,
    { timeout: 10_000 },
  );
  await page.click('#layered-form button[type="submit"]');
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.objects ===
      String(Number(n) + 4),
    pictured,
    { timeout: 10_000 },
  );
  const layered = await page.evaluate(() => window.app.undo());
  expect(
    layered.startsWith("Make a layered picture of "),
    `The layered picture made "${layered}".`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelectorAll("#layers .layer").length === 2,
    null,
    { timeout: 5_000 },
  );

  // A right click on the canvas beside the artboard opens the menu of the canvas,
  // natively, which the main process records here instead of showing; its Select All
  // selects every object, Ctrl+D duplicates them as one step, and undo takes it back.
  await recordMenus(app);
  await page.click('[data-panel="layers"]');
  const counts = () =>
    page.$$eval("#layers .layer .count", (cells) =>
      cells.map((cell) => Number(cell.textContent)),
    );
  const start = await counts();
  const total = start.reduce((sum, count) => sum + count, 0);
  await page.mouse.click(box.x + box.width / 2, box.y + 86, {
    button: "right",
  });
  // The menu reaches the main process over IPC, a moment after the click.
  let labels = [];
  for (let tries = 0; tries < 50 && labels.length === 0; tries += 1) {
    await page.waitForTimeout(100);
    labels = await app.evaluate(() =>
      (globalThis.recordedMenus.at(-1) ?? []).map((item) => item.label ?? "—"),
    );
  }
  expect(
    labels.includes("Select All") && labels.includes("Show the Grid"),
    `The context menu of the canvas shows ${labels.join(", ")}.`,
  );
  // Its Box with Finger Joints opens the sheet, whose Make adds the five panels of
  // an open box as one step, which undo takes back.
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Box with Finger Joints…")
      .click(),
  );
  await page.waitForSelector("#box-sheet[open]");
  await page.fill('#box-form input[name="width"]', "60");
  // While the sheet is open, the canvas shows the box that it makes, beside the sheet,
  // which stands at the right; Escape takes the preview away with the sheet.
  const previewing = () =>
    page.waitForFunction(
      () => document.querySelector("#canvas").dataset.previewing === "true",
      null,
      { timeout: 5_000 },
    );
  await previewing();
  const boxSheetAt = await page.locator("#box-sheet").boundingBox();
  const innerWide = await page.evaluate(() => innerWidth);
  expect(
    boxSheetAt.x > innerWide / 2,
    `The sheet of the box stands at ${boxSheetAt.x} of ${innerWide}, over the canvas.`,
  );
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.previewing === undefined,
    null,
    { timeout: 5_000 },
  );
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Box with Finger Joints…")
      .click(),
  );
  await page.waitForSelector("#box-sheet[open]");
  await page.fill('#box-form input[name="width"]', "60");
  await previewing();
  await page.click('#box-form button[type="submit"]');
  await page.waitForSelector("#box-sheet[open]", { state: "detached" });
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) ===
      n + 5,
    total,
    { timeout: 5_000 },
  );
  // The box keeps its numbers: selected, the inspector shows them, a new height draws
  // the panels again, and the button Lid adds a sixth panel.
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "Box with finger joints",
    null,
    { timeout: 5_000 },
  );
  const boxHeight = '#panel-inspector input[name="boxHeight"]';
  await page.fill(boxHeight, "45");
  await page.press(boxHeight, "Enter");
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === "45",
    boxHeight,
    { timeout: 5_000 },
  );
  await page.click('#panel-inspector [data-act="box:lid"]');
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) ===
      n + 6,
    total,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  // The + of the tools adds a folding box from its sheet: its outline to cut and its
  // folds to score, as a group whose numbers the inspector shows and changes, each
  // a step that undo takes back.
  await page.click('[data-command="add"]');
  await page.click('#add-menu [data-add="folding-box"]');
  await page.waitForSelector("#folding-sheet[open]");
  await page.fill('#folding-form input[name="length"]', "70");
  await page.click('#folding-form button[type="submit"]');
  await page.waitForSelector("#folding-sheet[open]", { state: "detached" });
  const folded = async () =>
    page.evaluate(async () => {
      const document = await window.app.document();
      const group = Object.values(document.groups ?? {}).find(
        (each) => each.folding !== undefined,
      );
      return {
        folding: group?.folding,
        layers: Object.values(document.objects)
          .filter((object) => group && object.group === group.id)
          .map(
            (object) =>
              document.layers.find((layer) => layer.objects.includes(object.id))
                ?.process,
          ),
      };
    });
  let made = await folded();
  expect(
    made.folding?.kind === "box" &&
      made.folding.length === 70 &&
      made.layers.join() === "cut,score",
    `The folding box made ${JSON.stringify(made)}.`,
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "Folding box",
    null,
    { timeout: 5_000 },
  );
  const foldHeight = '#panel-inspector input[name="foldHeight"]';
  await page.fill(foldHeight, "90");
  await page.press(foldHeight, "Enter");
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === "90",
    foldHeight,
    { timeout: 5_000 },
  );
  made = await folded();
  expect(
    made.folding?.height === 90,
    `The folding box kept ${JSON.stringify(made.folding)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  for (let tries = 0; tries < 50 && made.folding; tries += 1) {
    await page.waitForTimeout(100);
    made = await folded();
  }
  expect(!made.folding, "Undo left the folding box.");
  // Its Living Hinge puts the slits of a hinge where the pointer is, as one object;
  // undo takes it back.
  const menusBefore = await app.evaluate(() => globalThis.recordedMenus.length);
  await page.mouse.click(box.x + box.width / 2, box.y + 86, {
    button: "right",
  });
  for (
    let tries = 0;
    tries < 50 &&
    (await app.evaluate(() => globalThis.recordedMenus.length)) === menusBefore;
    tries += 1
  ) {
    await page.waitForTimeout(100);
  }
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Living Hinge")
      .click(),
  );
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) ===
      n + 1,
    total,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) === n,
    total,
    { timeout: 5_000 },
  );
  // The jigsaw puzzle of the + menu fills an area with pieces as one object on a layer
  // that cuts, whose columns the inspector changes; undo takes both back.
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="puzzle"]');
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) ===
      n + 1,
    total,
    { timeout: 5_000 },
  );
  await page.click('[data-panel="inspector"]');
  await page.fill('input[name="columns"]', "5");
  await page.press('input[name="columns"]', "Enter");
  await page.waitForFunction(
    () =>
      document.querySelector('#panel-inspector input[name="columns"]')
        ?.value === "5" &&
      document.querySelector("#panel-inspector .inspect-head span")
        ?.textContent === "Jigsaw puzzle",
    null,
    { timeout: 5_000 },
  );
  const puzzled = await page.evaluate(async () => {
    const document = await window.app.document();
    const puzzle = Object.values(document.objects).find(
      (object) => object.generator?.type === "puzzle",
    );
    const layer = document.layers.find((each) =>
      each.objects.includes(puzzle?.id),
    );
    return { columns: puzzle?.generator.columns, process: layer?.process };
  });
  expect(
    puzzled.columns === 5 && puzzled.process === "cut",
    `The puzzle is ${JSON.stringify(puzzled)}`,
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) === n,
    total,
    { timeout: 5_000 },
  );
  await page.mouse.click(box.x + box.width / 2, box.y + 86, {
    button: "right",
  });
  labels = [];
  for (let tries = 0; tries < 50 && labels.length === 0; tries += 1) {
    await page.waitForTimeout(100);
    labels = await app.evaluate(() => {
      const menu = globalThis.recordedMenus.at(-1) ?? [];
      return menu.length > 0 && globalThis.recordedMenus.length > 1
        ? menu.map((item) => item.label ?? "—")
        : [];
    });
  }
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Select All")
      .click(),
  );
  await page.waitForFunction(
    (n) =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === n,
    total,
    { timeout: 5_000 },
  );
  await page.keyboard.press(`${mod}+d`);
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) === n,
    2 * total,
    { timeout: 5_000 },
  );
  await page.keyboard.press(`${mod}+z`);
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) === n,
    total,
    { timeout: 5_000 },
  );
  // What another program copied, the SVG of a rectangle on the clipboard of the
  // system, pastes as a shape of its own; undo takes it back. The text that the
  // clipboard held before comes back afterwards.
  const clipboardBefore = await app.evaluate(({ clipboard }) =>
    clipboard.readText(),
  );
  await app.evaluate(({ clipboard }) =>
    clipboard.writeText(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="10mm" viewBox="0 0 20 10"><rect x="1" y="2" width="5" height="4"/></svg>',
    ),
  );
  await page.keyboard.press(`${mod}+v`);
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) ===
      n + 1,
    total,
    { timeout: 5_000 },
  );
  await page.keyboard.press(`${mod}+z`);
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("#layers .layer .count")].reduce(
        (sum, cell) => sum + Number(cell.textContent),
        0,
      ) === n,
    total,
    { timeout: 5_000 },
  );
  await app.evaluate(
    ({ clipboard }, text) => clipboard.writeText(text),
    clipboardBefore,
  );

  // A drag on the empty canvas draws the selection rectangle, which selects what it
  // touches: across the whole artboard, every object.
  await page.keyboard.press("Escape");
  // The first point from the left, half way down, where the canvas itself is, beside
  // the toolbar and left of the artboard.
  const marqueeStart = await page.evaluate(
    ({ x, y, width }) => {
      const canvas = document.querySelector("#canvas");
      for (let at = x + 2; at < x + width / 2; at += 4) {
        if (document.elementFromPoint(at, y) === canvas) {
          return at + 4;
        }
      }
      return x + 40;
    },
    {
      x: box.x,
      y: box.y + box.height / 2,
      width: box.width,
    },
  );
  // Up and right over the top half, then with Shift down and right over the rest.
  const marqueeMiddle = box.y + box.height / 2;
  await page.mouse.move(marqueeStart, marqueeMiddle);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 5, box.y + 5, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.down("Shift");
  await page.mouse.move(marqueeStart, marqueeMiddle);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 5, box.y + box.height - 5, {
    steps: 8,
  });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await page.waitForFunction(
    (n) =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === n,
    total,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");

  // The pen: two clicks and a drag set two corners and a smooth point, Enter ends the
  // path as one step on the top layer, and the canvas draws it.
  await page.keyboard.press("p");
  const penCount = async () =>
    Number(await page.textContent("#layers .layer .count"));
  const beforePen = await penCount();
  const shapesBeforePen = Number(
    await page.evaluate(
      () => document.querySelector("#canvas").dataset.objects,
    ),
  );
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.3);
  await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.3);
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5, {
    steps: 4,
  });
  await page.mouse.up();
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (n) =>
      Number(document.querySelector("#layers .layer .count")?.textContent) ===
      n,
    beforePen + 1,
    { timeout: 5_000 },
  );
  const shapesAfterPen = Number(
    await page.evaluate(
      () => document.querySelector("#canvas").dataset.objects,
    ),
  );
  expect(
    shapesAfterPen === shapesBeforePen + 1,
    `The canvas drew ${shapesAfterPen} shapes after the path of the pen, not ${shapesBeforePen + 1}.`,
  );
  await page.keyboard.press("v");

  // Saved, the app closes without asking about changes; then the file goes.
  await page.evaluate(() => window.app.project("save"));
  await page.waitForFunction(
    (n) => document.querySelector("#title")?.textContent === n,
    name,
    { timeout: 5_000 },
  );
  await app.evaluate(
    (_electron, saved) => process.getBuiltinModule("node:fs").rmSync(saved),
    file,
  );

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
        document.querySelector('[data-setting="mcpPort"] .refusal')
          ?.textContent === "Takes a port from 1024 to 65535.",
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
  const zoomBefore = await page.$eval("#zoom", (zoom) => zoom.textContent);
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+Equal" : "Control+Equal",
  );
  await page.waitForFunction(
    (before) => document.querySelector("#zoom").textContent !== before,
    zoomBefore,
    { timeout: 5_000 },
  );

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

  // The models under the chat show their whole names.
  await page.click('[data-panel="chat"]');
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
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "report-problem",
    ),
  );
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

  // Prepare an Order: a plate 60 × 40 mm, ordered one more time than a plate takes,
  // goes onto two plates, shown side by side while the sheet is open; the button saves
  // a file of xTool Studio for each in the folder chosen, which the dialog answers here.
  const orderFolder = await app.evaluate(() =>
    process
      .getBuiltinModule("node:fs")
      .mkdtempSync(
        process
          .getBuiltinModule("node:path")
          .join(
            process.getBuiltinModule("node:os").tmpdir(),
            "promptline-e2e-order-",
          ),
      ),
  );
  await app.evaluate(({ dialog, shell }, chosen) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
    shell.showItemInFolder = () => {};
  }, orderFolder);
  const orderedArtboard = await page.evaluate(async () => {
    const shown = await window.app.document();
    const refused = await window.app.edit("Order design", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "order-plate",
          kind: "rect",
          name: "Plate",
          transform: [1, 0, 0, 1, 10, 10],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 60,
          height: 40,
          cornerRadius: 0,
        },
      },
    ]);
    return { refused, artboard: shown.artboard };
  });
  expect(
    !orderedArtboard.refused,
    `The design of the order was refused: ${orderedArtboard.refused}.`,
  );
  const onePlate =
    Math.floor((orderedArtboard.artboard.width + 2) / 62) *
    Math.floor((orderedArtboard.artboard.height + 2) / 42);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "prepare-order",
    ),
  );
  await page.waitForSelector("#order-sheet[open]");
  await page.fill('#order-form input[name="each"]', String(onePlate + 1));
  await page.waitForFunction(
    () =>
      document.querySelector("#canvas")?.dataset.previewing === "true" &&
      document.querySelectorAll("#order-summary ol.order-plates li").length ===
        2,
    null,
    { timeout: 20_000 },
  );
  const orderSaid = await page.textContent("#order-summary");
  expect(
    orderSaid.includes(String(onePlate + 1)) &&
      orderSaid.includes(
        `${orderedArtboard.artboard.width} × ${orderedArtboard.artboard.height} mm`,
      ),
    `The sheet of the order says "${orderSaid}".`,
  );
  await page.click('#order-form [type="submit"]');
  // The files of the plates take a while on a slow runner of Linux under Xvfb. Where
  // they never come, the question of the app, such as why the kerf couldn't be made
  // up for, says more than the wait.
  await page
    .waitForSelector("#order-form .order-saved:not([hidden])", {
      timeout: 60_000,
    })
    .catch(async (error) => {
      // The sheets open in each window, the button and the note, and the files there.
      const shown = await app.evaluate(({ BrowserWindow }) =>
        Promise.all(
          BrowserWindow.getAllWindows().map((window) =>
            window.webContents.executeJavaScript(`({
              open: [...document.querySelectorAll("dialog[open]")].map(
                (sheet) => sheet.id + ": " + sheet.innerText.slice(0, 400),
              ),
              save: document.querySelector('#order-form [type="submit"]')?.disabled,
              note: document.querySelector("#order-form .order-saved")?.hidden,
              said: document.querySelector("#order-form .order-saved")?.textContent,
            })`),
          ),
        ),
      );
      const saved = await app.evaluate(
        (_electron, folder) =>
          process.getBuiltinModule("node:fs").readdirSync(folder),
        orderFolder,
      );
      throw new Error(
        `${error.message}
The windows show: ${JSON.stringify(shown)}
The folder holds: ${JSON.stringify(saved)}`,
      );
    });
  // The note stays when the preview is drawn anew, as when a field gives its focus
  // away or the document changes: a new entry alone takes it away.
  await page.dispatchEvent("#order-form", "change");
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect(
    await page.isVisible("#order-form .order-saved"),
    "The note of the files saved went away as the preview was drawn anew.",
  );
  const orderFiles = await app.evaluate(
    (_electron, folder) =>
      process.getBuiltinModule("node:fs").readdirSync(folder),
    orderFolder,
  );
  expect(
    orderFiles.length === 2 && orderFiles.every((name) => name.endsWith(".xs")),
    `The order saved ${JSON.stringify(orderFiles)}.`,
  );
  await page.click('#order-form [value="cancel"]');
  await page.waitForSelector("#order-sheet", { state: "hidden" });
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === undefined,
  );
  await platesSteps(page, app);
  await xtoolAgainSteps(page, app);
  await c1ToolsSteps(page, app);
  await multiDeviceSteps(page, app);
  await laserModulesSteps(page);
  await o1PrintSteps(page);
  await o1PassesSteps(page, app);
  await plateMachinesSteps(page);
  await fillRuleSteps(page);
  await cleanUpSteps(page, app);
  await roundTraceSteps(page, app);
  await newestDocumentSteps(page, app);
  await backgroundSteps(page, app);
  await pictureOnPartSteps(page, app);
  await largePictureSteps(page);
  await manyPicturesSteps(page, app, { expect, mcpClient, callTool });
  await largePathSteps(page);
  await reviewSteps(page);
  await thinWebSteps(page);
  await printCutSteps(page, app);
  await o1SeriesSteps(page, app);
  await traceBlankSteps(page, app, { expect, mcpClient, callTool });
  await startScanSteps(page, app);
  await alignMarksSteps(page, app);
  await standByPlaceSteps(page);
  await previewSteps(page);
  await previewPhotoSteps(page);
  await stallSteps(page, app);
  await phoneSteps(page, app);
  await phoneLargeDrawingSteps(page, app, { expect, pairPhone, unpairPhone });
  await speedSteps(page, app);
  await longChatSteps(page, app);
  await historySteps(page);
  await canvasSteps(page, app);
  await givenFilesSteps(page, app);
  await materialsSteps(page, app);
  await materialPickerSteps(page, app);
  await sizesSteps(page, app);
  await pdfSteps(page, app);
  await xcsChatSteps(page, app);
  await webpSteps(page, app);
  await agentGapsSteps(page, app);
  await editSteps(page, app);
  await nestLiveSteps(page, app);
  await chatPictureSteps(page, app);
  await gifTempoSteps(page, app);
  await model3dSteps(page, app);
  await incrementalSolidcraftSteps(page, app);
  await generatorSteps(page, app, { expect, mcpClient, callTool, recordMenus });
  await papercraftSteps(page, app, { expect, mcpClient, callTool });
  await sketchSteps(page, app);
  await depthSteps(page, app);
  await upscaleSteps(page, app);
  await batchSteps(page);
  await streamSteps(page);
  await answerUndoSteps(page, app);
  await materialTestSteps(page, app);
  await photoSteps(page);
  await codesSteps(page, app);
  await stampSteps(page, app);
  await inlaySteps(page, app);
  await personalizeSteps(page, app);
  await commandSteps(page);
  await pointerSteps(page, app);
  await bedSteps(page, app);
  await phoneLiveSteps(page, app);
  await liveSteps(page, app);
}

/**
 * The X1's live video on two phones at once, with a stand-in of the X1 that the main
 * process plays as it would the laser's, its H.264 made by the page's own encoder: each
 * phone's Live tab plays it and offers picture-in-picture; a camera chosen on one phone
 * reaches the other, which says so; a browser with HLS only asks for the playlist and
 * one with neither shows still pictures from the window's worker; Stop stops it, and
 * once no phone watches, the video stops. No X1 is reached.
 */
async function phoneLiveSteps(page, app) {
  const supported = await page.evaluate(async () => {
    if (typeof VideoEncoder === "undefined") {
      return false;
    }
    const encode = await VideoEncoder.isConfigSupported({
      codec: "avc1.42001f",
      width: 640,
      height: 360,
      avc: { format: "annexb" },
    });
    return encode.supported === true;
  });
  if (!supported) {
    console.log(
      "Phone live: this Chromium doesn't encode H.264; the phone's video isn't walked here.",
    );
    return;
  }
  const phone = await pairPhone(page, app);
  if (!phone) {
    return;
  }
  const started = Date.now();
  const far = await makeVideo(page, {
    width: 1280,
    height: 720,
    frames: 40,
    label: "Probe",
    hue: 200,
  });
  const near = await makeVideo(page, {
    width: 640,
    height: 480,
    frames: 40,
    label: "Muster",
    hue: 200,
  });
  const file = path.join(
    mkdtempSync(path.join(tmpdir(), "promptline-live-")),
    "stand-in.json",
  );
  writeFileSync(
    file,
    JSON.stringify({
      fps: 20,
      far: {
        units: far.map((unit) => unit.data),
        place: fakePlace("far", 0, 0, 400, 225),
      },
      near: {
        units: near.map((unit) => unit.data),
        place: fakePlace("near", 100, 50, 80, 60),
      },
    }),
  );
  await app.evaluate((_, file) => {
    process.env.PROMPTLINE_LIVE_STAND_IN = file;
  }, file);
  // How the video stands, as the window hears it.
  await page.evaluate(() => {
    window.liveStates = [];
    window.app.onLiveState((status) => window.liveStates.push(status));
  });
  const playing = (who, camera) =>
    who.waitForFunction(
      (camera) => {
        const video = document.querySelector(".live-video");
        const stage = document.querySelector(".live-stage");
        // The pictures of the camera itself, not the other's last ones: the close
        // camera's 640 × 480 stand, by the track's matrix or turned by the page, and
        // the overview's 1280 × 720 lie as they are.
        const size = `${video.videoWidth}x${video.videoHeight}`;
        const turned = video.dataset.turn === "true";
        const right =
          camera === "near"
            ? size === "480x640" || (size === "640x480" && turned)
            : size === "1280x720" && !turned;
        return (
          stage.dataset.state === "live" && video.currentTime > 0.3 && right
        );
      },
      camera,
      { timeout: 20_000 },
    );
  const stage = (who) =>
    who.evaluate(() => {
      const video = document.querySelector(".live-video");
      return {
        state: document.querySelector(".live-stage").dataset.state,
        mode: document.querySelector(".live-stage").dataset.mode,
        time: video.currentTime,
        width: video.videoWidth,
        height: video.videoHeight,
        turn: video.dataset.turn,
        badge: !document.querySelector(".live-badge").hidden,
        fps: document.querySelector(".live-fps").textContent,
        pip: !document.querySelector(".live-pip").disabled,
        pipEnabled: document.pictureInPictureEnabled === true,
        hint: document.querySelector(".live-hint").textContent,
      };
    });
  try {
    // The Live tab shows where the X1's video can be watched, and plays it.
    await phone.waitForSelector('[data-tab="live"]:not([hidden])', {
      timeout: 10_000,
    });
    await phone.click('[data-tab="live"]');
    await playing(phone, "far");
    const first = await stage(phone);
    expect(
      first.mode === "mse" && first.badge && /\d/.test(first.fps),
      `The phone plays the video as ${JSON.stringify(first)}.`,
    );
    // Picture-in-picture is offered, where the browser has it.
    expect(
      first.pip === first.pipEnabled,
      `The phone offers picture-in-picture as ${JSON.stringify(first)}.`,
    );
    // Two fingers apart zoom the picture, and the factor shows; full screen keeps
    // the zoom, its button ends it, and a tap on the factor fits the picture again.
    const zoomOf = () =>
      phone.evaluate(() => {
        const stage = document.querySelector(".live-stage");
        const level = document.querySelector(".live-level");
        return {
          zoomed: stage.hasAttribute("data-zoomed"),
          transform: stage.querySelector(".live-zoom").style.transform,
          level: level.hidden ? null : level.textContent,
          full:
            document.fullscreenElement === stage ||
            stage.classList.contains("full"),
          pressed: document
            .querySelector(".live-full")
            .getAttribute("aria-pressed"),
          scrolled: window.scrollY,
        };
      });
    const fingers = await phone.context().newCDPSession(phone);
    const spot = await phone.locator(".live-stage").boundingBox();
    const middle = {
      x: Math.round(spot.x + spot.width / 2),
      y: Math.round(spot.y + spot.height / 2),
    };
    const touch = (type, apart) =>
      fingers.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          apart === null
            ? []
            : [-1, 1].map((side, id) => ({
                x: middle.x + (side * apart) / 2,
                y: middle.y,
                id,
              })),
      });
    await touch("touchStart", 40);
    for (let apart = 60; apart <= 160; apart += 20) {
      await touch("touchMove", apart);
    }
    await touch("touchEnd", null);
    const pinched = await zoomOf();
    expect(
      pinched.zoomed &&
        Math.abs(Number(/scale\(([\d.]+)\)/.exec(pinched.transform)?.[1]) - 4) <
          0.05 &&
        pinched.level === "4×" &&
        pinched.scrolled === 0,
      `Two fingers zoomed the phone's picture as ${JSON.stringify(pinched)}.`,
    );
    await phone.click(".live-full");
    await phone.waitForFunction(
      () =>
        document.querySelector(".live-full").getAttribute("aria-pressed") ===
        "true",
      null,
      { timeout: 10_000 },
    );
    const over = await zoomOf();
    expect(
      over.full && over.zoomed && over.level === "4×",
      `The phone's picture went full screen as ${JSON.stringify(over)}.`,
    );
    await fullScreenSettled(phone);
    await phone.click(".live-full");
    await phone.waitForFunction(
      () =>
        !document.fullscreenElement &&
        !document.querySelector(".live-stage").classList.contains("full"),
      null,
      { timeout: 15_000 },
    );
    await phone.click(".live-level");
    const fitted = await zoomOf();
    expect(
      !fitted.full &&
        !fitted.zoomed &&
        fitted.transform === "" &&
        fitted.level === null &&
        fitted.pressed === "false",
      `The phone's picture didn't fit again: ${JSON.stringify(fitted)}.`,
    );
    await fingers.detach();
    // A second phone, paired on its own, watches the same video at the same time.
    const status = await page.evaluate(() => window.app.phone.status());
    const [second] = await Promise.all([
      app.waitForEvent("window"),
      app.evaluate(({ BrowserWindow }, address) => {
        const window = new BrowserWindow({
          width: 390,
          height: 844,
          webPreferences: { partition: "phone-live-second" },
        });
        void window.loadURL(address);
      }, `http://127.0.0.1:${status.port}/#${status.code}`),
    ]);
    await second.waitForSelector('.link[data-state="on"]', {
      timeout: 10_000,
    });
    await second.waitForSelector('[data-tab="live"]:not([hidden])', {
      timeout: 10_000,
    });
    await second.click('[data-tab="live"]');
    await playing(second, "far");
    await playing(phone, "far");
    // The close camera, chosen on one phone, reaches the other at once, which says so.
    await phone.click('[data-live-camera="near"]');
    await second.waitForFunction(
      () =>
        document
          .querySelector('[data-live-camera="near"]')
          .getAttribute("aria-pressed") === "true" &&
        !document.querySelector(".toast").hidden &&
        /Close-up|Nah/.test(document.querySelector(".toast").textContent),
      null,
      { timeout: 10_000 },
    );
    await playing(second, "near");
    await playing(phone, "near");
    const turned = await stage(second);
    console.log(
      `Phone live: the close camera stands ${turned.width} × ${turned.height}, ${turned.turn === "true" ? "turned by the page" : "turned by the player from the track's matrix"}.`,
    );
    await phone.click('[data-live-camera="far"]');
    await playing(second, "far");
    // A browser with HLS only: the page asks for the playlist, by the key of its watch.
    await second.evaluate(() =>
      localStorage.setItem("promptline-live-mode", "hls"),
    );
    await second.reload();
    await second.waitForSelector('.link[data-state="on"]', {
      timeout: 10_000,
    });
    await second.waitForSelector('[data-tab="live"]:not([hidden])');
    await second.click('[data-tab="live"]');
    await second.waitForFunction(
      () =>
        document.querySelector(".live-stage").dataset.mode === "hls" &&
        performance
          .getEntriesByType("resource")
          .some(
            (entry) =>
              entry.name.includes("/api/live/live.m3u8?w=") &&
              entry.responseStatus === 200,
          ),
      null,
      { timeout: 15_000 },
    );
    // Where this Chromium plays HLS by itself, as newer ones do, the video plays too.
    await second.waitForFunction(
      () => {
        const video = document.querySelector(".live-video");
        return video.canPlayType("application/vnd.apple.mpegurl") === ""
          ? true
          : video.currentTime > 0.3 && video.videoWidth > 0;
      },
      null,
      { timeout: 20_000 },
    );
    // The close camera, chosen on the other phone: the page plays the close camera's
    // own video anew, since Safari on the iPhone kept the size of the far camera's
    // pictures across the discontinuity and stretched the close camera's to it.
    const hlsSource = () =>
      second.$eval(".live-video", (video) => video.getAttribute("src") ?? "");
    expect(
      (await hlsSource()).includes("&c=far"),
      `The HLS of the phone plays the far camera's video: ${await hlsSource()}.`,
    );
    await phone.click('[data-live-camera="near"]');
    await second.waitForFunction(
      () =>
        document
          .querySelector(".live-video")
          .getAttribute("src")
          ?.includes("&c=near"),
      null,
      { timeout: 20_000 },
    );
    if (
      await second.$eval(
        ".live-video",
        (video) => video.canPlayType("application/vnd.apple.mpegurl") !== "",
      )
    ) {
      await playing(second, "near");
    }
    await phone.click('[data-live-camera="far"]');
    await playing(phone, "far");
    console.log(
      "Phone live: HLS starts the close camera's own video anew after a switch.",
    );
    // A browser with neither: still pictures, which the window's worker makes.
    await second.evaluate(() =>
      localStorage.setItem("promptline-live-mode", "jpeg"),
    );
    await second.reload();
    await second.waitForSelector('.link[data-state="on"]', {
      timeout: 10_000,
    });
    await second.waitForSelector('[data-tab="live"]:not([hidden])');
    await second.click('[data-tab="live"]');
    await second.waitForFunction(
      () => {
        const still = document.querySelector(".live-still");
        return (
          !still.hidden &&
          still.src.startsWith("data:image/jpeg") &&
          still.naturalWidth === 640 &&
          document.querySelector(".live-pip").disabled
        );
      },
      null,
      { timeout: 15_000 },
    );
    await second.evaluate(() =>
      localStorage.removeItem("promptline-live-mode"),
    );
    // Stop: the phone says it is off and offers to start again.
    await phone.click(".live-stop");
    await phone.waitForSelector(".live-start:not([hidden])");
    expect(
      (await stage(phone)).state === "off",
      "The phone's live view is off after Stop.",
    );
    await second.close();
    await safariSteps(page, app, playing);
  } finally {
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_LIVE_STAND_IN;
    });
    rmSync(path.dirname(file), { recursive: true, force: true });
  }
  await unpairPhone(page, phone);
  // Once no phone watches, the video stops.
  await page.waitForFunction(
    () => window.liveStates.at(-1)?.state === "off",
    null,
    { timeout: 15_000 },
  );
  console.log(`Phone live: walked in ${Date.now() - started} ms.`);
}

/**
 * The way from the app on the home screen of an iPhone to Safari, as a user goes. A
 * phone window made to look like that app, by a script of this test (navigator.
 * standalone, and WebKit's presentation mode without picture-in-picture), offers Open
 * in Safari instead of picture-in-picture. A tap asks for a link and opens it by an
 * x-safari-https address, as iOS opens no x-safari-http one, which the window catches
 * and which nothing hands to the system:
 * - the app goes behind at once, as iOS opens Safari: back in front, it says Opened in
 *   Safari and watches no more;
 * - it stays in front: it offers the link to copy, which, opened in a fresh browser,
 *   pairs that browser as the phone's Safari, on the Live tab, playing;
 * - opened there again, it pairs nothing new and opens the Live tab again;
 * - in a browser that isn't paired, the used link says it ran out, above the pairing;
 * - the next link of the app, in another browser that takes Promptline's certificate
 *   as the user does in Safari, goes by the HTTPS bridge to the page over HTTP and
 *   renews the same Safari, whose key of before gets 401.
 */
async function safariSteps(page, app, playing) {
  const status = await page.evaluate(() => window.app.phone.status());
  const base = `http://127.0.0.1:${status.port}`;
  const count = async () =>
    (await page.evaluate(() => window.app.phone.status())).phones.length;
  const before = await count();
  // Nothing may hand an address to the system: neither the shell nor the browser.
  await app.evaluate(({ shell, session }) => {
    globalThis.handedOut = [];
    globalThis.safariAddresses = [];
    globalThis.openExternal = shell.openExternal;
    shell.openExternal = async (address) => {
      globalThis.handedOut.push(address);
    };
    for (const name of [
      "phone-safari-app",
      "phone-safari-1",
      "phone-safari-2",
      "phone-safari-3",
    ]) {
      session
        .fromPartition(name)
        .setPermissionRequestHandler(
          (_contents, permission, callback, details) => {
            // The address for Safari, where the system would take it, refused as
            // any: the test notes it; anything else asked of the system fails.
            const address = details?.externalURL ?? "";
            if (
              permission === "openExternal" &&
              address.startsWith("x-safari-")
            ) {
              globalThis.safariAddresses.push(address);
            } else if (permission === "openExternal") {
              globalThis.handedOut.push(permission);
            }
            callback(false);
          },
        );
    }
    // Safari takes Promptline's own certificate as the user taps through its warning
    // once: that browser does, for that certificate only, and the test notes it.
    globalThis.trusted = [];
    session
      .fromPartition("phone-safari-2")
      .setCertificateVerifyProc((request, callback) => {
        const own = request.certificate.subjectName === "Promptline";
        if (own) {
          globalThis.trusted.push(request.hostname);
        }
        callback(own ? 0 : -3);
      });
  });
  /** A phone window in a session of its own, with a script before the page's own. */
  const open = async (partition, address, options = {}) => {
    const [window, id] = await Promise.all([
      app.waitForEvent("window"),
      app.evaluate(
        ({ BrowserWindow }, { partition, agent }) => {
          const window = new BrowserWindow({
            width: 375,
            height: 667,
            webPreferences: { partition },
          });
          if (agent) {
            window.webContents.setUserAgent(agent);
          }
          void window.loadURL("about:blank");
          return window.id;
        },
        { partition, agent: options.agent },
      ),
    ]);
    if (options.init) {
      await window.addInitScript(options.init);
    }
    await go(id, address);
    return { window, id };
  };
  const go = (id, address) =>
    app.evaluate(
      ({ BrowserWindow }, { id, address }) => {
        void BrowserWindow.fromId(id).loadURL(address);
      },
      { id, address },
    );
  // The page of a link opened anew, not the one before it, on the Live tab.
  const liveOpen = (who) =>
    who.waitForFunction(
      () =>
        window.openedBefore !== true &&
        document
          .querySelector('[data-tab="live"]')
          .getAttribute("aria-selected") === "true" &&
        location.pathname === "/" &&
        location.search === "",
      null,
      { timeout: 15_000 },
    );
  // The app on the home screen of an iPhone: WebKit's presentation mode without
  // picture-in-picture, a page of its own, a hidden page as the test says, and a
  // clipboard that the test reads, so that the computer's own stays as it is.
  const home = await open("phone-safari-app", `${base}/#${status.code}`, {
    agent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
    init: () => {
      Object.defineProperty(Navigator.prototype, "standalone", {
        get: () => true,
      });
      HTMLVideoElement.prototype.webkitSetPresentationMode = () => undefined;
      HTMLVideoElement.prototype.webkitSupportsPresentationMode = () => false;
      Object.defineProperty(Document.prototype, "hidden", {
        get: () => window.testHidden === true,
      });
      window.copied = [];
      Object.defineProperty(Navigator.prototype, "clipboard", {
        get: () => ({
          writeText: async (text) => {
            window.copied.push(text);
          },
        }),
      });
    },
  });
  const app1 = home.window;
  // The window cancels the navigation to x-safari-, which Playwright's own actions
  // then wait for: in the app, the page's own clicks and waits instead.
  const tap = (selector) =>
    app1.evaluate(
      (selector) => document.querySelector(selector).click(),
      selector,
    );
  const opened = [];
  await app.evaluate(({ BrowserWindow }, id) => {
    BrowserWindow.fromId(id).webContents.on("will-navigate", (event, url) => {
      event.preventDefault();
      globalThis.safariAddresses.push(url);
    });
  }, home.id);
  // A tap on In Safari öffnen, and the address that the app then opened: counted from
  // before the tap, since the app may open it before the test looks, on a slow runner
  // too; caught by the window as it navigates, or as it asks the system to open it,
  // which the session refuses, so that nothing reaches the system either way.
  const openSafari = async () => {
    const at = await app.evaluate(() => globalThis.safariAddresses.length);
    await tap(".live-safari-open");
    const until = Date.now() + 15_000;
    for (;;) {
      if ((await app.evaluate(() => globalThis.safariAddresses.length)) > at) {
        // Both ways may note the same address: the last, once both had their say.
        await page.waitForTimeout(300);
        const address = (
          await app.evaluate(() => globalThis.safariAddresses)
        ).at(-1);
        opened.push(address);
        return address;
      }
      if (Date.now() > until) {
        const shown = await app1.evaluate(() => ({
          safari: document.querySelector(".live-safari")?.textContent?.trim(),
          hint: document.querySelector(".live-hint")?.textContent,
        }));
        throw new Error(
          `The app opened no address for Safari: ${JSON.stringify(shown)}`,
        );
      }
      await page.waitForTimeout(100);
    }
  };
  await app1.waitForSelector('.link[data-state="on"]', { timeout: 10_000 });
  await app1.waitForSelector('[data-tab="live"]:not([hidden])', {
    timeout: 10_000,
  });
  await app1.click('[data-tab="live"]');
  await app1.waitForFunction(
    () =>
      document.querySelector(".live-stage").dataset.state === "live" &&
      document.querySelector(".live-video").currentTime > 0.3,
    null,
    { timeout: 20_000 },
  );
  const offered = await app1.evaluate(() => ({
    safari: !document.querySelector(".live-safari").hidden,
    button: document.querySelector(".live-safari-open").textContent.trim(),
    why: document.querySelector(".live-safari-why").textContent,
    pip: document.querySelector(".live-pip").disabled,
    hint: document.querySelector(".live-hint").hidden,
  }));
  expect(
    offered.safari &&
      /Open in Safari|In Safari öffnen/.test(offered.button) &&
      /Safari/.test(offered.why) &&
      offered.pip &&
      offered.hint,
    `The app on the home screen offers Safari as ${JSON.stringify(offered)}.`,
  );
  // The page behind the bar has the bar's colour, which iOS 26 gives the space under
  // the status bar, and the tab below it the page's own: no seam at the top.
  const colours = await app1.evaluate(() => {
    const colour = (element) => getComputedStyle(element).backgroundColor;
    return {
      html: colour(document.documentElement),
      body: colour(document.body),
      bar: colour(document.querySelector(".bar")),
      live: colour(document.querySelector("#live")),
    };
  });
  expect(
    colours.html === colours.bar &&
      colours.body === colours.bar &&
      colours.live !== colours.bar,
    `The top of the app on the home screen is ${JSON.stringify(colours)}.`,
  );
  // iOS opens Safari, and the app goes behind: back in front, it watches no more.
  const first = await openSafari();
  await app1.evaluate(() => {
    window.testHidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await app1.evaluate(() => {
    window.testHidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await app1.waitForFunction(
    () =>
      /Opened in Safari|In Safari geöffnet/.test(
        document.querySelector(".live-note").textContent,
      ) &&
      !document.querySelector(".live-start").hidden &&
      document.querySelector(".live-stage").dataset.state === "off",
    null,
    { timeout: 5_000 },
  );
  await app1.waitForTimeout(1700);
  expect(
    await app1.evaluate(
      () => document.querySelector(".live-safari-fallback").hidden,
    ),
    "The app offers no link to copy once Safari opened.",
  );
  // iOS doesn't open it: the app stays in front, and offers the link to copy.
  await tap(".live-start");
  const second = await openSafari();
  await app1.waitForFunction(
    () => !document.querySelector(".live-safari-fallback").hidden,
    null,
    { timeout: 5_000 },
  );
  const link = await app1.evaluate(
    () => document.querySelector(".live-safari-address").value,
  );
  await tap(".live-safari-copy");
  await app1.waitForFunction(
    () =>
      /Copied|Kopiert/.test(
        document.querySelector(".live-safari-copy").textContent,
      ),
    null,
    { timeout: 5_000 },
  );
  // Safari by HTTPS, as iOS opens no x-safari-http address, on the port of the
  // bridge; the link to copy, the same code, over HTTP on the page's own port.
  const bridged =
    /^x-safari-https:\/\/127\.0\.0\.1:(\d+)(\/handover\?c=[A-Za-z0-9_-]{32})$/.exec(
      second,
    );
  expect(
    first !== second &&
      bridged !== null &&
      Number(bridged[1]) !== status.port &&
      link === `${base}${bridged[2]}` &&
      (await app1.evaluate(() => window.copied.at(-1))) === link,
    `The app opened ${first} and ${second}, and offers ${link}.`,
  );
  // The link, pasted into Safari: paired as the phone's Safari, on the Live tab, playing.
  // A new browser on a busy runner of Windows takes a while to open the stream of the
  // app, which the page tries again every 3 s where its first try comes too early, so
  // the dot of the bar waits for its state longer than for a page already open.
  const SAFARI_LINK_WAIT = 30_000;
  const safari = await open("phone-safari-1", link);
  await safari.window.waitForSelector('.link[data-state="on"]', {
    timeout: SAFARI_LINK_WAIT,
  });
  await liveOpen(safari.window);
  await playing(safari.window, "far");
  await page.waitForFunction(
    () =>
      document
        .querySelector("#phone-form")
        .textContent.includes("iPhone · Safari"),
    null,
    { timeout: 5_000 },
  );
  expect(
    (await count()) === before + 2,
    "The window lists the phone and its Safari, once each.",
  );
  // Opened there again: nothing new, and the Live tab again.
  await safari.window.evaluate(() => {
    window.openedBefore = true;
  });
  await go(safari.id, link);
  await safari.window.waitForSelector('.link[data-state="on"]', {
    timeout: SAFARI_LINK_WAIT,
  });
  await liveOpen(safari.window);
  expect(
    (await count()) === before + 2 &&
      (await safari.window.evaluate(
        () => document.querySelector(".pair-expired").hidden,
      )),
    "A Safari paired already opens the link again without a new phone or a note.",
  );
  // In a browser that isn't paired, the used link says so, above the pairing.
  const stranger = await open("phone-safari-3", link);
  await stranger.window.waitForSelector(".pair-expired:not([hidden])", {
    timeout: 10_000,
  });
  expect(
    /expired|abgelaufen/.test(
      await stranger.window.textContent(".pair-expired"),
    ) &&
      (await stranger.window.isVisible(".pair-form")) &&
      (await count()) === before + 2,
    "A used link says that it ran out, and pairs nothing.",
  );
  await stranger.window.close();
  // The next link of the app, in another browser, as iOS opens it: by HTTPS, which
  // Promptline's bridge answers with its own certificate and sends on to the page over
  // HTTP. The same Safari, with a new key.
  const third = await openSafari();
  const other = await open("phone-safari-2", third.replace(/^x-safari-/, ""));
  await other.window.waitForSelector('.link[data-state="on"]', {
    timeout: SAFARI_LINK_WAIT,
  });
  await liveOpen(other.window);
  const trusted = await app.evaluate(() => globalThis.trusted);
  expect(
    third.startsWith("x-safari-https://") &&
      trusted.includes("127.0.0.1") &&
      other.window.url().startsWith(`${base}/`),
    `Safari took Promptline's certificate at ${trusted.join(", ")} and went on to ${other.window.url()}.`,
  );
  const names = (
    await page.evaluate(() => window.app.phone.status())
  ).phones.map((phone) => phone.name);
  expect(
    names.length === before + 2 &&
      names.filter((name) => name === "iPhone · Safari").length === 1 &&
      (await safari.window.evaluate(
        async () => (await fetch("/api/hello")).status,
      )) === 401,
    `One Safari for the phone, with a new key: ${names.join(", ")}.`,
  );
  const handedOut = await app.evaluate(({ shell }) => {
    shell.openExternal = globalThis.openExternal;
    return globalThis.handedOut;
  });
  expect(
    handedOut.length === 0,
    `Nothing went to the system: ${handedOut.join(", ")}.`,
  );
  await other.window.close();
  await safari.window.close();
  await app1.close();
  console.log(`Phone to Safari: opened ${opened.length} links by x-safari-.`);
}

/**
 * The X1's live video, with a stand-in of the X1 whose H.264 the page's own encoder
 * makes, as a user goes: the chat needs a paired X1 for it; the button of the canvas
 * lays the video under the drawing, which isn't drawn again for its pictures; the bar
 * switches the camera; the sheet shows a small picture, with a still of the other
 * camera that switches to it; the menu of a right click and the command switch it off
 * and on; a hidden window stops it and a visible one starts it again; another client
 * that holds the video or takes it over is said, with Try again, and Promptline takes
 * nothing back by itself; the chat switches it off; one click stops it.
 */
async function liveSteps(page, app) {
  const started = Date.now();
  const client = await mcpClient(page, "Live test");
  if (client) {
    const answer = await client.callTool({
      name: "live_view",
      arguments: { on: true },
    });
    const said = answer.content.find((each) => each.type === "text")?.text;
    expect(
      answer.isError && /No X1 is paired/.test(said ?? ""),
      `live_view without a paired X1 answered: ${said}`,
    );
  }
  const supported = await page.evaluate(async () => {
    if (
      typeof VideoEncoder === "undefined" ||
      typeof VideoDecoder === "undefined"
    ) {
      return false;
    }
    const [encode, decode] = await Promise.all([
      VideoEncoder.isConfigSupported({
        codec: "avc1.42001f",
        width: 640,
        height: 360,
        avc: { format: "annexb" },
      }),
      VideoDecoder.isConfigSupported({ codec: "avc1.42001f" }),
    ]);
    return encode.supported === true && decode.supported === true;
  });
  if (!supported) {
    console.log(
      "Live: this Chromium neither encodes nor decodes H.264; the video isn't walked here.",
    );
    await client?.close();
    return;
  }
  // The pictures of both cameras, made up: the overview camera's 16:9, the close
  // camera's 4:3, each a pattern with a moving block and its number.
  const far = await makeVideo(page, {
    width: 1280,
    height: 720,
    frames: 40,
    label: "Probe",
    hue: 30,
  });
  const near = await makeVideo(page, {
    width: 640,
    height: 480,
    frames: 40,
    label: "Muster",
    hue: 30,
  });
  const { artboard } = await page.evaluate(() => window.app.document());
  const [width, height] = [artboard.width, artboard.height];
  await fakeLive(
    app,
    { far, near },
    {
      far: fakePlace(
        "far",
        -width / 10,
        -height / 10,
        width * 1.2,
        height * 1.2,
      ),
      near: fakePlace("near", width / 4, height / 4, width / 2, height / 2),
    },
  );
  const fake = () =>
    app.evaluate(() => ({
      calls: globalThis.fakeLive.calls,
      states: globalThis.fakeLive.states,
    }));
  const bar = () =>
    page.evaluate(() => ({
      ...document.querySelector("#live-bar").dataset,
      hidden: document.querySelector("#live-bar").hidden,
      layer: !document.querySelector("#live-layer").hidden,
    }));
  const framesOver = (frames, camera) =>
    page.waitForFunction(
      ({ frames, camera }) => {
        const shown = document.querySelector("#live-bar").dataset;
        return Number(shown.frames) > frames && shown.drawn === camera;
      },
      { frames, camera },
      { timeout: 20_000 },
    );
  // The window learns of the pairing as the sheet of the devices opens.
  await page.click('[data-command="laser"]');
  await page.waitForSelector('#laser-sheet[open] [data-laser="live"]', {
    timeout: 15_000,
  });
  await page.click('#laser-sheet [data-laser="close"]');
  await page.waitForSelector("#toggle-live:not([hidden])", { timeout: 10_000 });
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "zoom-fit",
    ),
  );
  // Each drawing of the whole canvas writes how many objects it drew.
  await page.evaluate(() => {
    globalThis.liveDraws = 0;
    new MutationObserver((records) => {
      globalThis.liveDraws += records.length;
    }).observe(document.querySelector("#canvas"), {
      attributes: true,
      attributeFilter: ["data-objects"],
    });
  });

  // The button of the canvas: the overview camera's video under the drawing.
  await page.click("#toggle-live");
  await framesOver(10, "far");
  let shown = await bar();
  expect(
    !shown.hidden && shown.layer && shown.state === "live",
    `The live video didn't show on the canvas: ${JSON.stringify(shown)}`,
  );
  expect(
    (await fake()).calls[0]?.port === true,
    `The first video came without a port: ${JSON.stringify((await fake()).calls)}`,
  );
  // Under the drawing: where the artboard lies, the video shows through it.
  const brownish = async () => {
    const box = await page.locator("#canvas").boundingBox();
    const points = await page.evaluate(
      ({ width, height }) => {
        const canvas = document.querySelector("#canvas");
        const frame = canvas.getBoundingClientRect();
        const [scale, offsetX, offsetY] = canvas.dataset.view
          .split(",")
          .map(Number);
        const inside = [];
        for (const across of [0.2, 0.35, 0.5, 0.65, 0.8]) {
          for (const down of [0.3, 0.5, 0.7]) {
            const [x, y] = [
              offsetX + width * across * scale,
              offsetY + height * down * scale,
            ];
            if (
              document.elementFromPoint(frame.left + x, frame.top + y) ===
              canvas
            ) {
              inside.push([x / frame.width, y / frame.height]);
            }
          }
        }
        return inside;
      },
      { width, height },
    );
    const png = (await page.screenshot({ clip: box })).toString("base64");
    const colours = await coloursAt(page, png, points);
    return {
      of: colours.length,
      video: colours.filter(([r, g, b]) => r - b > 12 && r + g + b < 420)
        .length,
      colours,
    };
  };
  // The first picture comes a little after the video runs, and later on a busy runner,
  // as the CI's check is after its unit tests; then the drawing clears its frame.
  await page.waitForFunction(
    () => Number(document.querySelector("#live-bar")?.dataset.frames) > 0,
    null,
    { timeout: 20_000 },
  );
  let through = await brownish();
  for (
    let tries = 0;
    tries < 20 && !(through.of > 0 && through.video >= through.of / 2);
    tries += 1
  ) {
    await page.waitForTimeout(250);
    through = await brownish();
  }
  expect(
    through.of > 0 && through.video >= through.of / 2,
    `The video doesn't show under the artboard: ${JSON.stringify(through)}`,
  );
  // Where the system takes WebGL away from the canvas, as when a GPU resets or on the
  // Linux of the CI, the drawing goes on in software, on a layer above the canvas: the
  // video still shows through it, not the last picture that WebGL left on the canvas.
  await page.evaluate(() => {
    const canvas = document.querySelector("#canvas");
    (canvas.getContext("webgl2") ?? canvas.getContext("webgl"))
      ?.getExtension("WEBGL_lose_context")
      ?.loseContext();
  });
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.renderer === "software",
    null,
    { timeout: 10_000 },
  );
  let lost = await brownish();
  for (
    let tries = 0;
    tries < 20 && !(lost.of > 0 && lost.video >= lost.of / 2);
    tries += 1
  ) {
    await page.waitForTimeout(250);
    lost = await brownish();
  }
  expect(
    lost.of > 0 && lost.video >= lost.of / 2,
    `Without WebGL, the video doesn't show under the artboard: ${JSON.stringify(lost)}`,
  );
  // The pictures come, the drawing isn't drawn again for them. The mark counts the
  // pictures of the last second, which a busy runner holds up now and then, so the
  // test waits for 15 more pictures while that second holds 8 or more; the video comes
  // at 20 a second.
  const before = await page.evaluate(() => ({
    draws: globalThis.liveDraws,
    frames: Number(document.querySelector("#live-bar").dataset.frames),
  }));
  await page
    .waitForFunction(
      (frames) => {
        const shown = document.querySelector("#live-bar").dataset;
        return Number(shown.frames) - frames >= 15 && Number(shown.fps) >= 8;
      },
      before.frames,
      { timeout: 20_000 },
    )
    .catch(() => {});
  const after = await page.evaluate(() => ({
    draws: globalThis.liveDraws,
    frames: Number(document.querySelector("#live-bar").dataset.frames),
    fps: Number(document.querySelector("#live-bar").dataset.fps),
  }));
  expect(
    after.frames - before.frames >= 15 && after.fps >= 8,
    `The video came at ${after.fps} pictures a second: ${JSON.stringify([before, after])}`,
  );
  expect(
    after.draws - before.draws <= 2,
    `The drawing was drawn ${after.draws - before.draws} times for ${after.frames - before.frames} pictures of video.`,
  );

  // The bar switches to the close camera, and back.
  await page.click('#live-bar [data-live="camera:near"]');
  await framesOver(0, "near");
  await page.click('#live-bar [data-live="camera:far"]');
  await framesOver(0, "far");
  expect(
    (await fake()).calls.filter((call) => call.port).length === 1,
    `Switching the camera opened another port: ${JSON.stringify((await fake()).calls)}`,
  );

  // The sheet: a small picture of the same camera, a still of the other below it,
  // which switches to it.
  await page.click('[data-command="laser"]');
  await page.click('#laser-sheet [data-laser="live"]');
  await page.waitForSelector("#laser-sheet .live-picture.showing canvas", {
    timeout: 15_000,
  });
  await page.waitForSelector(
    '#laser-sheet .live-still[data-laser="camera:near"] img',
    {
      timeout: 15_000,
    },
  );
  // Nothing of it is cut off or reaches past the sheet, in German too.
  const cramped = await page.evaluate(() => {
    const sheet = document.querySelector("#laser-form").getBoundingClientRect();
    return [
      ...document.querySelectorAll(
        "#laser-sheet .laser-live button, #laser-sheet .live-picture",
      ),
    ]
      .filter(
        (each) =>
          each.scrollWidth > each.clientWidth + 1 ||
          each.getBoundingClientRect().right > sheet.right + 1,
      )
      .map((each) => each.textContent.slice(0, 40));
  });
  expect(
    cramped.length === 0,
    `The live picture of the sheet cuts ${cramped.join(", ")}.`,
  );
  // The wheel zooms the picture about the pointer, which then comes at the camera's
  // own size; its buttons fit it and zoom it in; it goes full screen with its zoom,
  // Esc ends that and leaves the sheet open, and the picture fits again.
  const zoomOf = () =>
    page.evaluate(() => {
      const frame = document.querySelector("#laser-sheet .live-frame");
      return {
        zoomed: frame.hasAttribute("data-zoomed"),
        transform: frame.querySelector(".live-zoom").style.transform,
        level: frame.querySelector(".live-level")?.textContent,
        full: document.fullscreenElement === frame,
        inSlot: frame.parentElement?.classList.contains("live-slot") === true,
        open: document.querySelector("#laser-sheet").open,
        width: frame.querySelector("canvas").width,
      };
    });
  const viewer = await page.locator("#laser-sheet .live-frame").boundingBox();
  await page.mouse.move(
    viewer.x + viewer.width * 0.7,
    viewer.y + viewer.height * 0.4,
  );
  for (let step = 0; step < 4; step += 1) {
    await page.mouse.wheel(0, -100);
  }
  await page.waitForFunction(
    () => document.querySelector("#laser-sheet .live-frame canvas").width > 640,
    null,
    { timeout: 5_000 },
  );
  const wheeled = await zoomOf();
  expect(
    wheeled.zoomed &&
      /scale\(/.test(wheeled.transform) &&
      /^2[.,]2×$/.test(wheeled.level) &&
      wheeled.width === 1280,
    `The wheel zoomed the sheet's picture as ${JSON.stringify(wheeled)}.`,
  );
  await page.click('#laser-sheet [data-zoom="fit"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#laser-sheet .live-frame canvas").width === 640,
    null,
    { timeout: 5_000 },
  );
  await page.click('#laser-sheet [data-zoom="in"]');
  await page.click('#laser-sheet [data-zoom="full"]');
  await page.waitForFunction(
    () => document.fullscreenElement?.classList.contains("live-frame"),
    null,
    { timeout: 10_000 },
  );
  const full = await zoomOf();
  expect(
    full.full && full.open && /^1[.,]5×$/.test(full.level),
    `The sheet's picture went full screen as ${JSON.stringify(full)}.`,
  );
  await fullScreenSettled(page);
  await page.keyboard.press("Escape");
  // Out of full screen, the frame goes back into the sheet at the event that says so.
  await page.waitForFunction(
    () =>
      !document.fullscreenElement &&
      document
        .querySelector("#laser-sheet .live-frame")
        ?.parentElement?.classList.contains("live-slot"),
    null,
    { timeout: 15_000 },
  );
  const back = await zoomOf();
  expect(
    back.open && back.inSlot && /^1[.,]5×$/.test(back.level),
    `Esc left the sheet's full screen as ${JSON.stringify(back)}.`,
  );
  await page.click('#laser-sheet [data-zoom="fit"]');
  await page.click("#laser-sheet .live-still");
  await page.waitForSelector(
    '#laser-sheet .live-still[data-laser="camera:far"] img',
    { timeout: 15_000 },
  );
  await framesOver(0, "near");
  shown = await bar();
  expect(
    shown.camera === "near" && !shown.hidden,
    `The still of the sheet didn't switch the canvas too: ${JSON.stringify(shown)}`,
  );
  await page.click('#laser-sheet [data-laser="close"]');

  // The menu of a right click switches it off, the command on again.
  await recordMenus(app);
  // The canvas fills the window under its bars, so a right click goes where the canvas
  // itself takes it, not the bar of the live video, the status bar or a panel, which lie
  // elsewhere with each size of the window; and where it hits no object, whose own menu
  // has no live video. Spots nearest the bottom middle come first.
  const spots = await page.evaluate(() => {
    const canvas = document.querySelector("#canvas");
    const box = canvas.getBoundingClientRect();
    const found = [];
    for (let row = 1; row < 12; row += 1) {
      for (let column = 1; column < 12; column += 1) {
        const x = box.left + (box.width * column) / 12;
        const y = box.top + (box.height * row) / 12;
        if (document.elementFromPoint(x, y) === canvas) {
          found.push([x, y]);
        }
      }
    }
    const middle = [box.left + box.width / 2, box.bottom];
    return found.sort(
      (a, b) =>
        Math.hypot(a[0] - middle[0], a[1] - middle[1]) -
        Math.hypot(b[0] - middle[0], b[1] - middle[1]),
    );
  });
  let item = null;
  for (const [x, y] of spots.slice(0, 8)) {
    await page.mouse.click(x, y, { button: "right" });
    for (let tries = 0; tries < 10 && !item; tries += 1) {
      await page.waitForTimeout(100);
      item = await app.evaluate(() => {
        const found = (globalThis.recordedMenus.at(-1) ?? []).find((each) =>
          /Live Video of the X1|Livebild des X1/.test(each.label ?? ""),
        );
        return found ? { label: found.label, checked: found.checked } : null;
      });
    }
    if (item) {
      break;
    }
    // The click hit an object, which it chose: choose none again.
    await page.keyboard.press("Escape");
  }
  expect(
    item?.checked === true,
    `The context menu offers ${JSON.stringify(item)}.`,
  );
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((each) =>
        /Live Video of the X1|Livebild des X1/.test(each.label ?? ""),
      )
      .click(),
  );
  await page.waitForSelector("#live-bar", { state: "hidden" });
  expect(
    (await fake()).calls.at(-1)?.camera === null,
    "The live video ran on with nothing showing it.",
  );
  const gone = await brownish();
  expect(
    gone.video < through.video,
    `The video still shows under the artboard: ${JSON.stringify(gone)}`,
  );
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "live-view",
    ),
  );
  await framesOver(0, "near");

  // Minimised, the window watches nothing and the X1 sends nothing; shown, it goes on.
  const calls = (await fake()).calls.length;
  const stopped = async () => {
    for (let tries = 0; tries < 50; tries += 1) {
      if ((await fake()).calls.at(-1)?.camera === null) {
        return true;
      }
      await page.waitForTimeout(100);
    }
    return false;
  };
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.minimize(),
  );
  const minimised = await stopped();
  if (!minimised) {
    // Where the system has no window manager to minimise it, as on a CI, the page
    // hears that it is hidden as it would.
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        value: "hidden",
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(await stopped(), "The hidden window kept the video.");
  }
  const hidden = await fake();
  expect(
    hidden.calls.length === calls + 1,
    `The minimised window kept the video: ${JSON.stringify(hidden.calls.slice(calls))}`,
  );
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.restore(),
  );
  if (!minimised) {
    await page.evaluate(() => {
      delete document.visibilityState;
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }
  const frames = Number((await bar()).frames);
  await framesOver(frames, "near");

  // Another client takes the video over: Promptline says so, and leaves it.
  await app.evaluate(() => globalThis.fakeLive.takeOver());
  await page.waitForSelector('#live-bar [data-live="again"]', {
    timeout: 10_000,
  });
  shown = await bar();
  const text = await page.textContent("#live-bar");
  expect(
    shown.state === "elsewhere" &&
      /Home Assistant|xTool Studio/.test(text ?? ""),
    `The bar didn't say that the video shows elsewhere: ${text}`,
  );
  const taken = (await fake()).calls.length;
  await page.waitForTimeout(1500);
  expect(
    (await fake()).calls.length === taken,
    "Promptline fought for the video by itself.",
  );
  // Try again, now that it is free.
  await app.evaluate(() => globalThis.fakeLive.release());
  await page.click('#live-bar [data-live="again"]');
  await framesOver(Number((await bar()).frames), "near");
  expect(
    (await fake()).calls.at(-1)?.again === true,
    "Try again didn't ask once more.",
  );
  // Another client holds the video as Promptline asks for it.
  await app.evaluate(() => globalThis.fakeLive.hold());
  await page.click('#live-bar [data-live="camera:far"]');
  await page.waitForFunction(
    () => document.querySelector("#live-bar").dataset.state === "elsewhere",
  );
  await app.evaluate(() => globalThis.fakeLive.release());
  await page.click('#live-bar [data-live="again"]');
  await framesOver(0, "far");

  // The chat switches it off, and the window's video too.
  if (client) {
    const off = await callTool(client, "live_view", { on: false });
    expect(
      off.state === "off",
      `live_view off answered ${JSON.stringify(off)}`,
    );
    await client.close();
  } else {
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send("live-view", {
        camera: "far",
        on: false,
      }),
    );
  }
  await page.waitForSelector("#live-bar", { state: "hidden" });
  // The chat switches it on, as the window shows it.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send("live-view", {
      camera: "near",
      on: true,
    }),
  );
  await framesOver(0, "near");
  // One click stops it.
  await page.click('#live-bar [data-live="stop"]');
  await page.waitForSelector("#live-bar", { state: "hidden" });
  shown = await bar();
  expect(
    !shown.layer &&
      (await page.getAttribute("#toggle-live", "aria-pressed")) === "false" &&
      (await fake()).calls.at(-1)?.camera === null,
    `The stop left the video running: ${JSON.stringify(shown)}`,
  );
  console.log(
    `Live: ${after.fps} pictures a second, the drawing drawn ${after.draws - before.draws} times for ${after.frames - before.frames} pictures of video, ${minimised ? "minimised" : "hidden"}; the walk took ${Date.now() - started} ms.`,
  );
}

/**
 * The pointer and the keys, as a user goes: the tools that draw show a crosshair of
 * Promptline's own, dark with a white halo, and the text tool an I-beam; on the pad
 * of a sketch the pen shows its colour and width and the eraser its size. The text
 * tool keeps what was typed on Escape and on a click elsewhere, and a double click
 * edits a text. Space held over the canvas moves the view with a drag. Ctrl+Z twice
 * right after a nudge of many objects takes both steps back, and redo both again.
 */
async function pointerSteps(page, app) {
  const mod =
    (await page.evaluate(() => document.body.dataset.platform)) === "darwin"
      ? "Meta"
      : "Control";
  await cursorSteps(page, app);
  const layers = await probeLayers(page);
  // An empty drawing, so that a click elsewhere lands on nothing; the start page,
  // which an empty drawing shows, goes aside.
  await clearProbes(page, { made: [] });
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.objects === "0",
  );
  const blank = page.locator('#start-page:not([hidden]) [data-start="blank"]');
  if (await blank.count()) {
    await blank.click();
  }
  try {
    await textToolSteps(page, mod);
    await spacePanSteps(page, layers);
    await undoKeySteps(page, mod, layers);
  } finally {
    await clearProbes(page, layers);
  }
}

/**
 * The pointers of the canvas and of the pad of a sketch: each tool that draws shows
 * the crosshair of Promptline, and the text tool its I-beam; on the pad the pen shows
 * a dot of its colour as wide as it draws, the eraser a ring of its size and a line
 * the crosshair, in the window and on a paired phone.
 */
async function cursorSteps(page, app) {
  await page.evaluate(() => document.activeElement?.blur());
  const shown = {};
  for (const [key, tool] of [
    ["r", "rectangle"],
    ["e", "ellipse"],
    ["p", "pen"],
    ["m", "measure"],
    ["t", "text"],
  ]) {
    await page.keyboard.press(key);
    shown[tool] = await page.$eval(
      "#canvas",
      (canvas) =>
        `${canvas.dataset.activeTool} ${getComputedStyle(canvas).cursor}`,
    );
  }
  await page.keyboard.press("v");
  expect(
    Object.entries(shown).every(([tool, cursor]) => {
      const [, active, spot, fallback] =
        cursor.match(
          /^(\w+) url\("data:image\/svg\+xml,.+"\) (\d+ \d+), (\w+)$/,
        ) ?? [];
      return (
        active === tool &&
        (tool === "text"
          ? spot === "7 12" && fallback === "text"
          : spot === "12 12" && fallback === "crosshair")
      );
    }),
    `The tools show the pointers ${JSON.stringify(shown).slice(0, 1200)}.`,
  );
  // The pad of a sketch: the pointer as the pen, in black, then red and thick, as
  // the eraser and as a line.
  await page.click('[data-panel="chat"]');
  await page.click(".composer .sketch");
  await page.waitForSelector("#sketch-sheet[open] .sketch-ink");
  const paper = await page.locator("#sketch-sheet .sketch-ink").boundingBox();
  const onPaper = async () => {
    await page.mouse.move(
      paper.x + paper.width * 0.5,
      paper.y + paper.height * 0.5,
    );
    await page.mouse.move(
      paper.x + paper.width * 0.55,
      paper.y + paper.height * 0.5,
    );
    return page.$eval("#sketch-sheet .sketch-ink", (ink) =>
      decodeURIComponent(ink.style.cursor),
    );
  };
  const pen = await onPaper();
  await page.click('#sketch-sheet [data-color="red"]');
  const red = await onPaper();
  await page.click('#sketch-sheet [data-width="8"]');
  const thick = await onPaper();
  await page.click('#sketch-sheet [data-sketch-tool="eraser"]');
  const eraser = await onPaper();
  await page.click('#sketch-sheet [data-sketch-tool="line"]');
  const line = await onPaper();
  const size = (cursor) => Number(cursor.match(/width='(\d+)'/)?.[1]);
  expect(
    pen.includes("fill='#1d1d1f'") &&
      red.includes("fill='#ff3b30'") &&
      size(thick) > size(red) &&
      eraser.includes("stroke='#1d1d1f'") &&
      !/fill='#/.test(eraser) &&
      size(eraser) > size(thick) &&
      line.endsWith("12 12, crosshair"),
    `The pad shows the pointers ${JSON.stringify({ pen, red, thick, eraser, line }).slice(0, 2000)}.`,
  );
  await page.click('#sketch-sheet [data-sketch="cancel"]');
  await page.waitForSelector("#sketch-sheet:not([open])", {
    state: "attached",
  });
  const phone = await pairPhone(page, app);
  if (!phone) {
    console.log(
      "The pointer of the pad of the phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
    );
    return;
  }
  try {
    await phone.click("#composer .sketch-open");
    await phone.waitForSelector("#sketch[open] .sketch-ink");
    const pad = await phone.locator("#sketch .sketch-ink").boundingBox();
    await phone.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2);
    await phone.mouse.move(pad.x + pad.width / 2 + 5, pad.y + pad.height / 2);
    const onPhone = await phone.$eval("#sketch .sketch-ink", (ink) =>
      decodeURIComponent(ink.style.cursor),
    );
    expect(
      onPhone.includes("fill='#1d1d1f'"),
      `The pad of the phone shows the pointer ${onPhone.slice(0, 600)}.`,
    );
    await phone.click('#sketch [data-sketch="cancel"]');
  } finally {
    await unpairPhone(page, phone);
  }
}

/**
 * The text tool as in xTool Studio: a click, "Anna" and Escape keep Anna, and "Ben"
 * and a click elsewhere keep Ben, each text one step; a text emptied goes and leaves
 * no step; undo takes each text back in one. A double click on a text gives its words
 * to type over, and the text tool on a text edits it rather than writing another. A
 * width typed for one shape goes to it, though another is clicked right after.
 */
async function textToolSteps(page, mod) {
  const board = await page.locator("#canvas").boundingBox();
  const steps = () =>
    page.evaluate(async () => (await window.app.history()).done.length);
  const hasWords = (expected) =>
    page.waitForFunction(
      async (expected) =>
        JSON.stringify(
          Object.values((await window.app.document()).objects)
            .filter((object) => object.kind === "text")
            .map((object) => object.text)
            .sort(),
        ) === JSON.stringify(expected),
      expected,
      { timeout: 5_000 },
    );
  const write = async (x, y) => {
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("t");
    await page.mouse.click(
      board.x + board.width * x,
      board.y + board.height * y,
    );
    await page.waitForFunction(
      () =>
        document.activeElement?.getAttribute("name") === "text" &&
        document.activeElement.value === "Text",
      null,
      { timeout: 5_000 },
    );
  };
  const start = await steps();
  await write(0.25, 0.3);
  await page.keyboard.type("Anna");
  await page.keyboard.press("Escape");
  await hasWords(["Anna"]);
  await write(0.45, 0.3);
  await page.keyboard.type("Ben");
  await page.mouse.click(
    board.x + board.width * 0.4,
    board.y + board.height * 0.7,
  );
  await hasWords(["Anna", "Ben"]);
  const written = (await steps()) - start;
  expect(written === 2, `Two texts took ${written} steps.`);
  // An emptied text goes, and leaves no step.
  await write(0.55, 0.45);
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    async (n) => (await window.app.history()).done.length === n,
    start + 2,
    { timeout: 5_000 },
  );
  await hasWords(["Anna", "Ben"]);
  // Undo takes Ben back in one step, then Anna; redo brings Anna again.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+z`);
  await hasWords(["Anna"]);
  await page.keyboard.press(`${mod}+z`);
  await hasWords([]);
  await page.keyboard.press(`${mod}+Shift+z`);
  await hasWords(["Anna"]);
  // A double click on Anna gives her words to type over.
  const anna = await page.evaluate(async () =>
    Object.values((await window.app.document()).objects).find(
      (object) => object.kind === "text",
    ),
  );
  const [scale, offsetX, offsetY] = (
    await page.$eval("#canvas", (canvas) => canvas.dataset.view)
  )
    .split(",")
    .map(Number);
  const onAnna = [
    board.x + (anna.transform[4] + 5) * scale + offsetX,
    board.y + (anna.transform[5] + 6) * scale + offsetY,
  ];
  await page.mouse.dblclick(...onAnna);
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("name") === "text" &&
      document.activeElement.value === "Anna",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.type("Carla");
  await page.keyboard.press("Enter");
  await hasWords(["Carla"]);
  const changed = await page.evaluate(
    async () => (await window.app.history()).done.at(-1)?.label,
  );
  expect(changed === "Change the text", `New words made "${changed}".`);
  // The text tool on a text edits it, and Escape leaves it as it was.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("t");
  await page.mouse.click(...onAnna);
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("name") === "text" &&
      document.activeElement.value === "Carla",
    null,
    { timeout: 5_000 },
  );
  await page.keyboard.press("Escape");
  await hasWords(["Carla"]);
  // A width typed for one square goes to it, though the other is clicked right after.
  await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer = shown.layers.find((each) => each.visible && !each.locked).id;
    const square = (id, x) => ({
      type: "add-object",
      layer,
      index: 0,
      object: {
        id,
        kind: "rect",
        name: id,
        transform: [1, 0, 0, 1, x, 120],
        style: { fill: "#cccccc", stroke: "#000000", strokeWidth: 0.2 },
        process: null,
        width: 30,
        height: 30,
        cornerRadius: 0,
      },
    });
    await window.app.edit("Two samples", [
      square("sample-a", 40),
      square("sample-b", 100),
    ]);
  });
  const onSquare = (x) => [
    board.x + (x + 15) * scale + offsetX,
    board.y + 135 * scale + offsetY,
  ];
  await page.mouse.click(...onSquare(40));
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.selected === "sample-a",
    null,
    { timeout: 5_000 },
  );
  await page.click('#panel-inspector input[name="width"]', { clickCount: 3 });
  await page.keyboard.type("55");
  await page.mouse.click(...onSquare(100));
  await page.waitForFunction(
    async () => {
      const { objects } = await window.app.document();
      return objects["sample-a"]?.width === 55;
    },
    null,
    { timeout: 5_000 },
  );
  const widths = await page.evaluate(async () => {
    const { objects } = await window.app.document();
    return [objects["sample-a"]?.width, objects["sample-b"]?.width];
  });
  const selected = await page.$eval(
    "#canvas",
    (canvas) => canvas.dataset.selected,
  );
  expect(
    widths.join() === "55,30" && selected === "sample-b",
    `The width typed went to ${JSON.stringify({ widths, selected })}.`,
  );
}

/**
 * Space held over the canvas moves the view with a drag and moves nothing of the
 * drawing, though a square lies under the pointer; the pointer grabs meanwhile.
 */
async function spacePanSteps(page, layers) {
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("v");
  const board = await page.locator("#canvas").boundingBox();
  const middle = [board.x + board.width * 0.4, board.y + board.height * 0.5];
  const [scale, offsetX, offsetY] = (
    await page.$eval("#canvas", (canvas) => canvas.dataset.view)
  )
    .split(",")
    .map(Number);
  const under = [
    (middle[0] - board.x - offsetX) / scale,
    (middle[1] - board.y - offsetY) / scale,
  ];
  await page.evaluate(
    ([layer, x, y]) =>
      window.app.edit("Sample square", [
        {
          type: "add-object",
          layer,
          index: 0,
          object: {
            id: "space-sample",
            kind: "rect",
            name: "Sample square",
            transform: [1, 0, 0, 1, x - 20, y - 20],
            style: { fill: "#cccccc", stroke: "#000000", strokeWidth: 0.2 },
            process: null,
            width: 40,
            height: 40,
            cornerRadius: 0,
          },
        },
      ]),
    [layers.cut, ...under],
  );
  await page.waitForFunction(
    async () => (await window.app.document()).objects["space-sample"],
    null,
    { timeout: 5_000 },
  );
  const state = () =>
    page.evaluate(async () => ({
      view: document.querySelector("#canvas").dataset.view,
      space: document.querySelector("#canvas").dataset.space ?? null,
      steps: (await window.app.history()).done.length,
      square: (await window.app.document()).objects[
        "space-sample"
      ]?.transform.join(),
    }));
  const before = await state();
  await page.mouse.move(...middle);
  await page.mouse.move(middle[0] + 3, middle[1] + 3);
  await page.keyboard.down("Space");
  const grab = await page.$eval(
    "#canvas",
    (canvas) => getComputedStyle(canvas).cursor,
  );
  await page.mouse.down();
  await page.mouse.move(middle[0] + 120, middle[1] + 60, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up("Space");
  const after = await state();
  expect(
    grab === "grab" &&
      after.view !== before.view &&
      after.steps === before.steps &&
      after.square === before.square &&
      after.space === null,
    `Space and a drag left ${JSON.stringify({ grab, before, after })}.`,
  );
  // The artboard fits the window again.
  await page.keyboard.press("Shift+Digit1");
}

/**
 * Undo and redo by key with many objects, as a traced picture has: Ctrl+Z twice right
 * after a nudge of all of them takes back the nudges and then the objects, the second
 * press as sure as the first; redo brings both back; a list chosen from last leaves
 * the keys to the drawing; and a text typed right after its click, before its field
 * is there in the large drawing, keeps every letter.
 */
async function undoKeySteps(page, mod, layers) {
  const before = await page.$eval("#canvas", (canvas) =>
    Number(canvas.dataset.objects),
  );
  await page.evaluate(async (layer) => {
    await window.app.edit(
      "Many samples",
      Array.from({ length: 1000 }, (_, at) => ({
        type: "add-object",
        layer,
        index: at,
        object: {
          id: `key-sample-${at}`,
          kind: "rect",
          name: `Sample ${at}`,
          transform: [
            1,
            0,
            0,
            1,
            10 + (at % 40) * 6,
            10 + Math.floor(at / 40) * 6,
          ],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 3,
          height: 3,
          cornerRadius: 0,
        },
      })),
    );
  }, layers.cut);
  await page.waitForFunction(
    (n) => Number(document.querySelector("#canvas").dataset.objects) === n,
    before + 1000,
    { timeout: 30_000 },
  );
  const xIs = (x) =>
    page.waitForFunction(
      async (x) =>
        (await window.app.document()).objects["key-sample-0"]?.transform[4] ===
        x,
      x,
      { timeout: 30_000 },
    );
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("v");
  await page.keyboard.press(`${mod}+a`);
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.selected.split(" ").length >= n,
    1000,
    { timeout: 10_000 },
  );
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await xIs(12);
  // Twice at once, the second right after the first, as a user goes back.
  await page.keyboard.press(`${mod}+z`);
  await page.keyboard.press(`${mod}+z`);
  await page.waitForFunction(
    (n) => Number(document.querySelector("#canvas").dataset.objects) === n,
    before,
    { timeout: 30_000 },
  );
  // Redo brings the samples back, then their nudges: Ctrl+Y where the system has it.
  await page.keyboard.press(mod === "Meta" ? "Meta+Shift+z" : "Control+y");
  await page.keyboard.press(`${mod}+Shift+z`);
  await xIs(12);
  // A list chosen from last has no undo of its own: the keys undo the drawing there.
  await page.focus("#grid-spacing");
  await page.keyboard.press(`${mod}+z`);
  await xIs(10);
  // A text typed right after its click keeps every letter, though its field comes later.
  await page.evaluate(() => document.activeElement?.blur());
  const board = await page.locator("#canvas").boundingBox();
  await page.keyboard.press("t");
  await page.mouse.click(
    board.x + board.width * 0.3,
    board.y + board.height * 0.8,
  );
  await page.keyboard.type("Dora");
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    async () =>
      Object.values((await window.app.document()).objects).some(
        (object) => object.kind === "text" && object.text === "Dora",
      ),
    null,
    { timeout: 30_000 },
  );
  const tool = await page.$eval(
    "#canvas",
    (canvas) => canvas.dataset.activeTool,
  );
  expect(tool === "select", `Typing a text right away chose the tool ${tool}.`);
}

/** A rectangle of the walks of the check, outlined in black and without a fill. */
function probeRect(id, name, layer, x, y, width, height, more = {}) {
  return {
    type: "add-object",
    layer,
    index: 0,
    object: {
      id,
      kind: "rect",
      name,
      transform: [1, 0, 0, 1, x, y],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      width,
      height,
      cornerRadius: 0,
      ...more,
    },
  };
}

/**
 * A layer that cuts and one that engraves, shown and open, whatever the drawing has:
 * the walks of the check add those it lacks, and get their ids to take them out again.
 */
function probeLayers(page) {
  return page.evaluate(async () => {
    const shown = await window.app.document();
    const open = (layer) => layer.visible && !layer.locked;
    const cut = shown.layers.find(
      (layer) => open(layer) && layer.process === "cut",
    );
    const engrave = shown.layers.find(
      (layer) => open(layer) && layer.process === "engrave-vector",
    );
    const template = shown.layers[0];
    const made = [];
    if (!cut) {
      made.push({
        ...template,
        id: "probe-cut",
        name: "Probe cut",
        process: "cut",
        objects: [],
        visible: true,
        locked: false,
      });
    }
    if (!engrave) {
      made.push({
        ...template,
        id: "probe-engrave",
        name: "Probe engrave",
        process: "engrave-vector",
        objects: [],
        visible: true,
        locked: false,
      });
    }
    if (made.length > 0) {
      await window.app.edit(
        "Probe layers",
        made.map((layer, index) => ({ type: "add-layer", layer, index })),
      );
    }
    return {
      cut: cut?.id ?? "probe-cut",
      engrave: engrave?.id ?? "probe-engrave",
      made: made.map((layer) => layer.id),
    };
  });
}

/** Takes every object out of the drawing, and the layers that a walk added. */
function clearProbes(page, layers) {
  return page.evaluate(async (made) => {
    const shown = await window.app.document();
    await window.app.edit("Clear the probes", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...made.map((id) => ({ type: "remove-layer", id })),
    ]);
  }, layers.made);
}

/**
 * Makes a stand-in for Claude Code the agent of the chat, with more settings where
 * given, and gives back what takes it away again.
 */
async function useFakeClaude(page, more = {}) {
  const fakes = mkdtempSync(path.join(tmpdir(), "promptline-fake-claude-"));
  const script = fileURLToPath(
    new URL("./fixtures/fake-claude.mjs", import.meta.url),
  );
  const fakeClaude = path.join(
    fakes,
    process.platform === "win32" ? "fake-claude.cmd" : "fake-claude",
  );
  writeFileSync(
    fakeClaude,
    process.platform === "win32"
      ? `@node "${script}" %*\r\n`
      : `#!/bin/sh\nexec node "${script}" "$@"\n`,
  );
  chmodSync(fakeClaude, 0o755);
  await page.evaluate(
    ({ command, more }) =>
      window.app.setSettings({
        claudeCommand: command,
        chatAgent: "claude",
        ...more,
      }),
    { command: fakeClaude, more },
  );
  return async () => {
    await page.click('[data-panel="chat"]');
    await page.fill('.composer textarea[name="prompt"]', "");
    await page.evaluate(() =>
      window.app.setSettings({ claudeCommand: "promptline-no-such-agent" }),
    );
    rmSync(fakes, { recursive: true, force: true, maxRetries: 5 });
    await page.evaluate(() => document.activeElement?.blur());
  };
}

/**
 * The check with its places, as a user and an agent go: a plate to cut and a sign to
 * engrave on another layer lie on each other, which the list names; a click selects
 * both and rings the place where they meet, while the list stays open; Leave as it is
 * lets the finding stand, and Show again brings it back. In a turn of a stand-in for
 * Claude Code, a third part laid on the sign is the only finding that the agent hears
 * of, and only once, even where it comes again. A clamp made an area kept free in the
 * inspector keeps the parts off it, which the agent finds with its place over MCP and
 * lets stand.
 */
async function reviewSteps(page) {
  const started = Date.now();
  const layers = await probeLayers(page);
  const refused = await page.evaluate(
    (operations) => window.app.edit("Probe parts", operations),
    [
      probeRect("probe-a", "Probe A", layers.cut, 20, 20, 40, 30),
      { type: "add-group", group: { id: "probe-sign", name: "Sample sign" } },
      probeRect("probe-b", "Probe B", layers.engrave, 40, 30, 40, 30, {
        group: "probe-sign",
      }),
    ],
  );
  expect(!refused, `The parts of the check were refused: ${refused}.`);
  // Across the layers, the plate and the sign lie on each other.
  await page.waitForFunction(
    () => document.querySelector("#check")?.className === "warning",
    null,
    { timeout: 5_000 },
  );
  await page.click("#check");
  await page.waitForSelector("#check-list:not([hidden]) .finding.warning");
  // The check runs a moment after the last change: until then the list may still
  // name what the steps before left.
  await page
    .waitForFunction(
      () =>
        document.querySelector("#check-list .finding")?.textContent ===
        "2 part(s) lie on each other.",
      null,
      { timeout: 5_000 },
    )
    .catch(() => {});
  const listed = await page.textContent("#check-list .finding");
  const lying =
    listed === "2 part(s) lie on each other."
      ? []
      : await page.evaluate(async () => {
          const shown = await window.app.document();
          return shown.layers.flatMap((layer) =>
            layer.objects.map(
              (id) =>
                `${id} (${shown.objects[id]?.kind}, ${layer.process}, plate count ${shown.plates ?? 1})`,
            ),
          );
        });
  expect(
    listed === "2 part(s) lie on each other.",
    `The check lists "${listed}"; the drawing holds ${JSON.stringify(lying)}.`,
  );
  await page.click("#check-list .finding");
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.finding,
  );
  const place = await page.evaluate(() => ({
    selected: document.querySelector("#canvas").dataset.selected,
    finding: document.querySelector("#canvas").dataset.finding,
    open: !document.querySelector("#check-list").hidden,
  }));
  const [x, y] = place.finding.split(",").map(Number);
  expect(
    place.open &&
      place.selected.split(" ").sort().join() === "probe-a,probe-b" &&
      [
        [60, 30],
        [40, 50],
      ].some(([px, py]) => Math.hypot(px - x, py - y) < 0.01),
    `The place of the finding: ${JSON.stringify(place)}.`,
  );
  // Leave as it is: the finding goes, a line counts it, and Show again brings it back.
  await page.click('#check-list .accept[data-accept="0"]');
  await page.waitForSelector("#check-list .accepted");
  const standing = await page.evaluate(async () => ({
    check: document.querySelector("#check").className,
    line: document.querySelector("#check-list .accepted").textContent,
    accepted: (await window.app.document()).check?.accepted,
  }));
  expect(
    standing.check === "ok" &&
      standing.line.startsWith("1 finding(s) left as they are.") &&
      standing.accepted?.join() === "overlap:probe-a+probe-sign",
    `After Leave as it is: ${JSON.stringify(standing)}.`,
  );
  await page.click("#check-list .restore");
  await page.waitForSelector("#check-list .finding.warning");
  await page.click('#check-list .accept[data-accept="0"]');
  await page.waitForSelector("#check-list .accepted");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#check-list", { state: "hidden" });

  // A turn of a stand-in for Claude Code, in which a third part comes onto the sign:
  // the check after it names that one only, as the agent answers.
  const done = await useFakeClaude(page, { selfCheck: true });
  await page.click('[data-panel="chat"]');
  const prompt = '.composer textarea[name="prompt"]';
  const third = probeRect("probe-c", "Probe C", layers.cut, 70, 40, 30, 30);
  const count = (selector) => page.$$eval(selector, (all) => all.length);
  /** A turn in which the drawing changes while the agent's tool runs. */
  const turn = async (message, operations) => {
    const answered = await count("#messages .message.agent");
    const tools = await count("#messages .tool");
    await page.fill(prompt, message);
    await page.press(prompt, "Enter");
    await page.waitForFunction(
      (tools) => document.querySelectorAll("#messages .tool").length > tools,
      tools,
      { timeout: 20_000 },
    );
    await page.evaluate(
      (operations) => window.app.edit("Probe C", operations),
      operations,
    );
    await page.fill(prompt, "Go on");
    await page.press(prompt, "Enter");
    await page.waitForFunction(
      (answered) =>
        document.querySelectorAll("#messages .message.agent").length >
          answered && !document.body.classList.contains("thinking"),
      answered,
      { timeout: 20_000 },
    );
  };
  const notes = await count("#messages .message.note");
  await turn("Lay a third part", [third]);
  const reviewed = await page.evaluate(() => ({
    notes: document.querySelectorAll("#messages .message.note").length,
    answers: [...document.querySelectorAll("#messages .message.agent")]
      .map((reply) => reply.dataset.text)
      .filter((text) => text?.startsWith("Reviewed:")),
  }));
  expect(
    reviewed.notes === notes + 1 &&
      reviewed.answers.join() === "Reviewed: overlap:probe-c+probe-sign",
    `The check after the turn: ${JSON.stringify(reviewed)}.`,
  );
  // Gone and back in a later turn, the agent doesn't hear of it again.
  await page.evaluate(() =>
    window.app.edit("Remove Probe C", [
      { type: "remove-object", id: "probe-c" },
    ]),
  );
  await turn("Once more", [third]);
  const again = await count("#messages .message.note");
  expect(
    again === notes + 1,
    `The check gave the agent the same finding again: ${again - notes} notes.`,
  );

  // A clamp kept free in the inspector keeps the parts off it.
  await page.evaluate(
    (operations) => window.app.edit("Probe clamp", operations),
    [
      probeRect("probe-clamp", "Probe clamp", layers.cut, 100, 90, 20, 20),
      probeRect("probe-d", "Probe D", layers.cut, 110, 100, 30, 20),
    ],
  );
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="probe-clamp"]');
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector input[data-act="reserved"]');
  await page.waitForFunction(
    () => document.querySelector("#check")?.className === "error",
    null,
    { timeout: 5_000 },
  );
  const clamped = await page.evaluate(
    async () => (await window.app.document()).objects["probe-clamp"],
  );
  expect(
    clamped?.reserved === true && clamped.helper === true,
    `The clamp kept free is ${JSON.stringify(clamped)}.`,
  );
  await page.click("#check");
  await page.waitForSelector("#check-list:not([hidden]) .finding.error");
  const kept = await page.textContent("#check-list .finding.error");
  expect(
    kept === "1 object(s) lie on an area kept free, or nearer to it than 1 mm.",
    `The check of the clamp lists "${kept}".`,
  );
  await page.keyboard.press("Escape");

  // Over MCP: the place of the clamp, which the agent lets stand.
  const client = await mcpClient(page, "Check walk");
  if (client) {
    const call = async (name, args = {}) => {
      const answer = await client.callTool({ name, arguments: args });
      return JSON.parse(answer.content[0].text);
    };
    const checked = await call("check_document");
    const clamp = checked.findings.find((each) => each.kind === "reserved");
    expect(
      clamp?.places.length === 1 &&
        typeof clamp.places[0].x === "number" &&
        typeof clamp.places[0].y === "number" &&
        clamp.places[0].key === "reserved:probe-clamp+probe-d",
      `check_document names the clamp: ${JSON.stringify(checked.findings)}.`,
    );
    const left = await call("acknowledge_findings", { kind: "reserved" });
    const listedLeft = await call("check_document", { accepted: true });
    expect(
      left.keys.join() === "reserved:probe-clamp+probe-d" &&
        !listedLeft.findings.some((each) => each.kind === "reserved") &&
        listedLeft.accepted.some((each) => each.kind === "reserved"),
      `The clamp let stand: ${JSON.stringify({ left, listedLeft })}.`,
    );
    await client.close();
  }

  // A file dropped in whose two outlines cross: once its layer is cut, the check marks
  // the crossing as the template's.
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-template-"));
  const template = path.join(folder, "Sample A.svg");
  writeFileSync(
    template,
    '<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="40mm" viewBox="0 0 60 40"><rect x="2" y="2" width="30" height="30" fill="none" stroke="#000"/><rect x="20" y="20" width="30" height="16" fill="none" stroke="#000"/></svg>',
  );
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.id = "template-drop";
    input.hidden = true;
    document.body.append(input);
  });
  await page.setInputFiles("#template-drop", template);
  const dropped = await page.evaluate(async () => {
    const input = document.querySelector("#template-drop");
    const put = await window.app.dropFile(input.files[0]);
    input.remove();
    return put;
  });
  rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  const brought = await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer = shown.layers.find((each) => each.name === "Sample A");
    await window.app.edit("Cut Sample A", [
      { type: "update-layer", id: layer.id, patch: { process: "cut" } },
    ]);
    return { layer: layer.id, source: shown.check?.source };
  });
  await page.click("#check");
  await page.waitForSelector("#check-list:not([hidden]) .source");
  const tag = await page.textContent("#check-list .source");
  expect(
    dropped &&
      tag === "In the template" &&
      brought.source?.length === 1 &&
      brought.source[0].startsWith("crossing:"),
    `The template's finding: ${JSON.stringify({ dropped, tag, brought })}.`,
  );
  await page.keyboard.press("Escape");
  await done();
  await clearProbes(page, { made: [...layers.made, brought.layer] });
  console.log(`The check walk took ${Date.now() - started} ms.`);
}

/**
 * A region up close, as the agent looks at a place of the check: render_preview of 30
 * mm around the corner of a plate to cut, in 600 pixels as outlines, shows it at 20
 * pixels per mm with its cut line in red.
 */
async function previewSteps(page) {
  const layers = await probeLayers(page);
  await page.evaluate(
    (operations) => window.app.edit("Probe plate", operations),
    [probeRect("probe-a", "Probe A", layers.cut, 20, 20, 40, 30)],
  );
  const client = await mcpClient(page, "Preview walk");
  if (client) {
    const preview = await client.callTool({
      name: "render_preview",
      arguments: {
        region: { x: 15, y: 15, width: 30, height: 30 },
        pixels: 600,
        mode: "outline",
      },
    });
    await client.close();
    const words = preview.content.find((each) => each.type === "text")?.text;
    const png = preview.content.find((each) => each.type === "image")?.data;
    const bytes = Buffer.from(png ?? "", "base64");
    const size = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
    // The cut line of Probe A in red, at x 20 mm, 5 mm into the region.
    const red = await page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(90, 150, 20, 300);
      let count = 0;
      for (let at = 0; at < data.length; at += 4) {
        // Red, or red smoothed with the white beside it.
        if (
          data[at] > 200 &&
          data[at] - data[at + 1] > 60 &&
          data[at] - data[at + 2] > 60
        ) {
          count += 1;
        }
      }
      return count;
    }, png);
    expect(
      size.join() === "600,600" &&
        words ===
          "The region from 15, 15 mm of 30 × 30 mm at 508 dpi, 20 pixels per mm, as outline." &&
        red > 50,
      `render_preview of a region: ${JSON.stringify({ size, words, red })}.`,
    );
  }
  await clearProbes(page, layers);
}

/**
 * The drawing over a large photo of the bed, as the agent looks at it: the photo of the
 * overview camera, 782 × 360 mm at 4 pixels per mm with a blue square of 10 mm at 100,
 * 100 mm, lies in render_preview of the mode material where it lies on the canvas, as
 * the main process cuts out the part that each picture shows: up close at 10 pixels per
 * mm, the square's edges within half a mm, and at 1 pixel per mm, made smaller.
 */
async function previewPhotoSteps(page) {
  const layers = await probeLayers(page);
  const bed = await page.evaluate(
    async (operation) => {
      const shown = await window.app.document();
      const canvas = document.createElement("canvas");
      canvas.width = 3128;
      canvas.height = 1440;
      const context = canvas.getContext("2d");
      // Wood with noise, so that the photo is as large as one of the camera.
      const wood = context.createImageData(canvas.width, canvas.height);
      for (let at = 0; at < wood.data.length; at += 4) {
        const noise = (Math.imul(at, 2654435761) >>> 24) / 16 - 8;
        wood.data.set([180 + noise, 140 + noise, 100 + noise, 255], at);
      }
      context.putImageData(wood, 0, 0);
      context.fillStyle = "#0000ff";
      context.fillRect((92 + 100) * 4, (13 + 100) * 4, 40, 40);
      const refused = await window.app.edit("Probe photo", [
        operation,
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: false,
            photo: {
              src: canvas.toDataURL("image/jpeg", 0.85),
              x: -92,
              y: -13,
              width: 782,
              height: 360,
              taken: new Date().toISOString(),
              camera: "far",
              thickness: 3,
            },
          },
        },
      ]);
      return { before: shown.bed ?? null, refused };
    },
    probeRect("probe-photo", "Probe photo", layers.cut, 300, 150, 10, 10),
  );
  expect(!bed.refused, `The photo wasn't laid: ${bed.refused}.`);
  const client = await mcpClient(page, "Photo preview walk");
  if (client) {
    const looks = [];
    for (const [region, pixels] of [
      [{ x: 90, y: 90, width: 30, height: 30 }, 300],
      [{ x: 0, y: 0, width: 400, height: 200 }, 400],
    ]) {
      const preview = await client.callTool({
        name: "render_preview",
        arguments: { ids: ["probe-photo"], region, pixels, mode: "material" },
      });
      looks.push({
        words: preview.content.find((each) => each.type === "text")?.text,
        png: preview.content.find((each) => each.type === "image")?.data,
      });
    }
    await client.close();
    // Whether the pixels at places of each picture are the blue of the square.
    const blue = await page.evaluate(
      async ({ looks, places }) => {
        const blueAt = async (png, spots) => {
          const image = new Image();
          image.src = `data:image/png;base64,${png}`;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext("2d");
          context.drawImage(image, 0, 0);
          return spots.map(([x, y]) => {
            const [red, green, blue] = context.getImageData(x, y, 1, 1).data;
            return blue > 150 && red < 100 && green < 100;
          });
        };
        return [
          await blueAt(looks[0].png, places[0]),
          await blueAt(looks[1].png, places[1]),
        ];
      },
      {
        looks,
        // Inside the square and half a mm beside each edge, up close; then at its
        // middle and beside it.
        places: [
          [
            [150, 150],
            [104, 150],
            [96, 150],
            [196, 150],
            [204, 150],
            [150, 104],
            [150, 96],
            [150, 196],
            [150, 204],
          ],
          [
            [105, 105],
            [97, 105],
            [113, 105],
            [105, 97],
            [105, 113],
          ],
        ],
      },
    );
    expect(
      looks[0].words ===
        "The region from 90, 90 mm of 30 × 30 mm at 254 dpi, 10 pixels per mm, only probe-photo, as material." &&
        blue[0].join() === "true,true,false,true,false,true,false,true,false" &&
        blue[1].join() === "true,false,false,false,false",
      `render_preview over the photo of the bed: ${JSON.stringify({ words: looks.map((each) => each.words), blue })}.`,
    );
  }
  await page.evaluate(
    (before) =>
      window.app.edit("Take the probe photo away", [
        { type: "set-bed", bed: before },
      ]),
    bed.before,
  );
  await clearProbes(page, layers);
}

/**
 * A turn that hangs, as a user goes: a stand-in for Claude Code that says nothing for
 * two seconds brings the word that it says nothing, with Try again and Stop; tried
 * again, the agent starts anew and says nothing again, and Stop ends the turn.
 */
async function stallSteps(page, app) {
  const done = await useFakeClaude(page);
  await page.click('[data-panel="chat"]');
  const prompt = '.composer textarea[name="prompt"]';
  await app.evaluate(() => {
    process.env.PROMPTLINE_STALL_MS = "2000";
  });
  await page.fill(prompt, "hold still");
  await page.press(prompt, "Enter");
  await page.waitForSelector("#messages .stall-row", { timeout: 20_000 });
  const stalled = await page.textContent("#messages .stall-row span");
  expect(
    stalled === "No answer for 2 s.",
    `A turn that hangs says "${stalled}".`,
  );
  await page.click("#messages .stall-row .stall-retry");
  await page.waitForSelector("#messages .stall-row", {
    state: "detached",
    timeout: 5_000,
  });
  await page.waitForSelector("#messages .stall-row", { timeout: 20_000 });
  await page.click("#messages .stall-row .stall-stop");
  await page.waitForFunction(
    () =>
      !document.body.classList.contains("thinking") &&
      !document.querySelector("#messages .stall-row"),
    null,
    { timeout: 20_000 },
  );
  await app.evaluate(() => {
    delete process.env.PROMPTLINE_STALL_MS;
  });
  await done();
}

/**
 * Cut around print where the material lies, the way the user and the chat go: on a
 * photo of the X1's bed, whose red print is the material's own, so a part over it lies
 * on the material, cut_scan draws a line around each printed shape, print at the edge
 * of the board too, and the button of the X1's sheet does the same; told of white
 * print and burns, by light and burns or the two boxes under the button, both cut
 * around the white square and leave the black print; on the O1's board that xTool Studio scanned, the
 * button of the O1's sheet fetches the scan and cuts in one step, and cut_scan from o1
 * too. The O1 and the X1 answer by stand-ins: the folder of xTool Studio's scans and
 * the X1's status. Undo takes all of it back.
 */
async function printCutSteps(page, app) {
  const client = await mcpClient(page, "e2e-print-cut");
  if (!client) {
    return;
  }
  const call = (name, input = {}) => callTool(client, name, input);
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const { groups, ...rest } = shown;
    const json = JSON.stringify(
      Object.keys(groups ?? {}).length > 0 ? { ...rest, groups } : rest,
    );
    const steps = (await window.app.history()).done.length;
    await window.app.edit(
      "Empty for the print cut",
      Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
    );
    return { json, steps };
  });
  const german =
    (await page.evaluate(() => document.documentElement.lang)) === "de";
  const status = () =>
    page.evaluate(
      () =>
        document.querySelector('#laser-sheet [role="status"]')?.textContent ??
        "",
    );
  const groups = async () =>
    Object.values(
      (await page.evaluate(() => window.app.document())).groups ?? {},
    )
      .map((group) => group.name)
      .sort();
  const unpaired = await page.evaluate(() => window.app.laser.status());
  const laserStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("laser-status");
      ipcMain.handle("laser-status", () => status);
    }, status);
  const studio = mkdtempSync(path.join(tmpdir(), "promptline-print-cut-"));
  try {
    // A photo of the overview camera, 200 × 150 mm at 4 pixels per mm: the honeycomb,
    // dark cells of 5 mm in light walls of 1 mm, and on it a board of poplar from 20,
    // 20, 160 × 110 mm, printed with a black square of 20 mm at 50, 50, a red bar of
    // 30 × 10 mm at 100, 50, black print over its left edge at 20, 85 and a white
    // square of 15 mm at 130, 90.
    const photoSrc = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 600;
      const context = canvas.getContext("2d");
      const fill = (colour, x, y, width, height) => {
        context.fillStyle = colour;
        context.fillRect(x * 4, y * 4, width * 4, height * 4);
      };
      fill("rgb(225,225,225)", 0, 0, 200, 150);
      for (let x = 1; x < 200; x += 6) {
        for (let y = 1; y < 150; y += 6) {
          fill("rgb(35,35,35)", x, y, 5, 5);
        }
      }
      fill("rgb(200,172,128)", 20, 20, 160, 110);
      fill("rgb(25,22,20)", 50, 50, 20, 20);
      fill("rgb(200,40,40)", 100, 50, 30, 10);
      fill("rgb(25,22,20)", 20, 85, 12, 15);
      fill("rgb(246,246,243)", 130, 90, 15, 15);
      return canvas.toDataURL("image/png");
    });
    await page.evaluate(
      (src) =>
        window.app.edit("Probe photo", [
          {
            type: "set-bed",
            bed: {
              shown: true,
              kept: false,
              photo: {
                src,
                x: 0,
                y: 0,
                width: 200,
                height: 150,
                taken: "2026-12-14T08:00:00.000Z",
                camera: "far",
                thickness: 3,
              },
            },
          },
        ]),
      photoSrc,
    );
    // The material found again on the photo: the red print is the board's, so a
    // part over it lies on the material, and the check says nothing of it.
    await call("set_material_zone", { find: true });
    const layer = await call("add_layer", {
      name: "Print cut",
      process: "cut",
    });
    await call("add_shape", {
      kind: "rect",
      x: 98,
      y: 48,
      width: 34,
      height: 14,
      name: "Over the print",
      layer: layer.id,
    });
    const off = (await call("check_document")).findings.filter(
      (finding) => finding.kind === "off-material",
    );
    expect(
      off.length === 0,
      `A part over the red print lies off the material: ${JSON.stringify(off)}.`,
    );
    // The chat: cut_scan takes the X1's photo under the drawing unless told, the print
    // at the edge too, the white square taken for a magnet.
    const cut = await call("cut_scan");
    expect(
      cut.lines?.length === 3 && (await groups()).includes("Photo cut 1"),
      `cut_scan on the X1's photo drew ${JSON.stringify(cut)}.`,
    );
    await call("undo");
    // Told that white print is print and black marks are burns: the red bar and the
    // white square.
    const told = await call("cut_scan", { light: true, burns: true });
    expect(
      told.lines?.length === 2,
      `cut_scan with light and burns drew ${JSON.stringify(told)}.`,
    );
    await call("undo");
    // The window: with an X1 paired, its sheet cuts on the photo under the drawing.
    await laserStatus({
      paired: true,
      ip: "192.0.2.10",
      name: "xTool X1",
      serial: null,
      busy: false,
    });
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:x1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:x1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="cut-print"]:not([disabled])',
      { timeout: 15_000 },
    );
    const drawnLines = (count) =>
      german
        ? `${count} Schnittlinie(n) um den Druck, auf der Ebene, die schneidet. Lass das Material so auf dem Bett`
        : `${count} cut line(s) around the print, on the layer that cuts. Leave the material on the bed`;
    const cutPrint = async (count) => {
      await page.click('#laser-sheet [data-laser="cut-print"]');
      await page
        .waitForFunction(
          (drawn) =>
            document
              .querySelector('#laser-sheet [role="status"]')
              ?.textContent.includes(drawn),
          drawnLines(count),
          { timeout: 30_000 },
        )
        .catch(() => {});
      const said = await status();
      expect(
        said.includes(drawnLines(count)) &&
          (await groups()).includes(german ? "Foto-Schnitt 1" : "Photo cut 1"),
        `The X1's button to cut around the print said "${said}", not ${count} lines.`,
      );
      await page.evaluate(() => window.app.undo());
    };
    await cutPrint(3);
    // The two boxes under the button, for white print and burns.
    await page.check('#laser-sheet input[name="printLight"]');
    await page.check('#laser-sheet input[name="printBurns"]');
    await cutPrint(2);
    await page.click('#laser-sheet [data-laser="close"]');
    await laserStatus(unpaired);

    // The O1: xTool Studio's last scan of the small board, at 2 pixels per mm and 5 mm
    // beyond its edges, a white sheet from 50, 20 to 200, 100 on it, printed with a
    // black square at 70, 40 and a blue bar at 120, 40.
    const board = path.join(
      studio,
      "DT002/diagnostic/O1/backup/board-background/small-board/UV_PRINT/02_UV_PRINT_getACBSImage/output",
    );
    mkdirSync(board, { recursive: true });
    const boardJpeg = await app.evaluate(({ nativeImage }) => {
      const [width, height] = [680, 264];
      const bitmap = Buffer.alloc(width * height * 4);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const [u, v] = [x / 2 - 5, y / 2 - 5];
          const within = (left, top, right, bottom) =>
            u >= left && v >= top && u < right && v < bottom;
          const [red, green, blue] = within(70, 40, 90, 60)
            ? [20, 20, 20]
            : within(120, 40, 150, 55)
              ? [40, 60, 200]
              : within(50, 20, 200, 100)
                ? [235, 235, 232]
                : within(0, 0, 330, 122)
                  ? [84, 84, 84]
                  : [20, 20, 20];
          bitmap.writeUInt32LE(
            ((255 << 24) | (red << 16) | (green << 8) | blue) >>> 0,
            (y * width + x) * 4,
          );
        }
      }
      return nativeImage
        .createFromBitmap(bitmap, { width, height })
        .toJPEG(95)
        .toString("base64");
    });
    writeFileSync(path.join(board, "1.jpeg"), Buffer.from(boardJpeg, "base64"));
    await app.evaluate((_, folder) => {
      process.env.PROMPTLINE_STUDIO_STAND_IN = folder;
    }, studio);
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:o1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:o1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="board-cut"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="board-cut"]');
    const onBoard = german
      ? "2 Schnittlinie(n) um den Druck, auf der Ebene, die schneidet, dort, wo der Scan"
      : "2 cut line(s) around the print, on the layer that cuts, where the scan shows it on the board";
    await page
      .waitForFunction(
        (onBoard) =>
          document
            .querySelector('#laser-sheet [role="status"]')
            ?.textContent.includes(onBoard),
        onBoard,
        { timeout: 30_000 },
      )
      .catch(() => {});
    const boardSaid = await status();
    const scanned = await page.evaluate(() => window.app.document());
    expect(
      boardSaid.includes(onBoard) &&
        scanned.artboard.machine === "o1-small" &&
        scanned.bed?.photo?.camera === "board" &&
        (await groups()).includes(german ? "Scan-Schnitt 1" : "Scan cut 1"),
      `The O1's button to cut around the print said "${boardSaid}" on ${JSON.stringify(scanned.artboard)}.`,
    );
    await page.evaluate(() => window.app.undo());
    await page.click('#laser-sheet [data-laser="close"]');
    // The chat: cut_scan from o1 fetches the same scan and cuts, and says that the O1
    // cuts nothing itself.
    const fromO1 = await call("cut_scan", { from: "o1" });
    expect(
      fromO1.lines?.length === 2 && /The O1 cuts nothing/.test(fromO1.note),
      `cut_scan from o1 drew ${JSON.stringify(fromO1)}.`,
    );
  } finally {
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_STUDIO_STAND_IN;
    });
    rmSync(studio, { recursive: true, force: true });
    await laserStatus(unpaired);
    // Undo, step by step, to before the drawing was emptied.
    const done = async () =>
      (await page.evaluate(() => window.app.history())).done.length;
    for (let left = 30; left > 0 && (await done()) > before.steps; left -= 1) {
      await page.evaluate(() => window.app.undo());
    }
    await client.close();
  }
  // The group of the cut lines, undone, may leave an empty list of groups.
  const after = await page.evaluate(async () => {
    const { groups, ...rest } = await window.app.document();
    return JSON.stringify(
      Object.keys(groups ?? {}).length > 0 ? { ...rest, groups } : rest,
    );
  });
  expect(
    after === before.json,
    "Undo didn't bring the drawing back from the print cut.",
  );
}

/**
 * The series on the O1's board, on xTool Studio's last scan of the small board, made up
 * here (PROMPTLINE_STUDIO_STAND_IN): a design onto four loose blanks, one of them
 * turned and one round; the prints of three parts that the X1 cut onto those that lie
 * on the board, one turned, one turned over, one missing and a disc of offcut beside
 * them; a jig made from a blank selected, kept as a template, brought back and filled;
 * and a nesting within the sheet that the O1 and the X1 share. Each from the window's
 * O1 sheet or inspector and from the chat, the prints gliding onto their places on the
 * canvas, and each one step that undo takes back. No device is reached.
 */
async function o1SeriesSteps(page, app) {
  const client = await mcpClient(page, "e2e-o1-series");
  if (!client) {
    return;
  }
  const started = Date.now();
  const call = (name, input = {}) => callTool(client, name, input);
  const refusal = async (name, input = {}) => {
    const answer = await client.callTool({ name, arguments: input });
    return answer.isError
      ? (answer.content.find((each) => each.type === "text")?.text ?? "")
      : null;
  };
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const { groups, ...rest } = shown;
    const json = JSON.stringify(
      Object.keys(groups ?? {}).length > 0 ? { ...rest, groups } : rest,
    );
    const steps = (await window.app.history()).done.length;
    return { json, steps };
  });
  const refused = await page.evaluate(async () => {
    const shown = await window.app.document();
    // Two layers, one that the X1 cuts and one that the O1 prints, and a logo on it.
    const square = (id, name, x, y, size) => ({
      type: "add-object",
      layer: "series-print",
      index: 0,
      object: {
        id,
        kind: "rect",
        name,
        transform: [1, 0, 0, 1, x, y],
        style: { fill: "#1c7ed6", stroke: null, strokeWidth: 0 },
        process: null,
        width: size,
        height: size,
        cornerRadius: 0,
      },
    });
    const layer = (id, name, process) => ({
      type: "add-layer",
      layer: { id, name, visible: true, locked: false, process, objects: [] },
      index: 0,
    });
    return window.app.edit("Layers for the O1's series", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
      {
        type: "set-artboard",
        artboard: { width: 615, height: 320, machine: "x1" },
      },
      layer("series-cut", "Series cut", "cut"),
      layer("series-print", "Series print", "print-and-cut"),
      // Within the O1's large board too, which the O1 chosen in its sheet makes of it.
      square("series-logo", "Logo", 150, 200, 10),
    ]);
  });
  expect(!refused, `The parts of the O1's series were refused: ${refused}.`);
  const german =
    (await page.evaluate(() => document.documentElement.lang)) === "de";
  const status = () =>
    page.evaluate(
      () =>
        document.querySelector('#laser-sheet [role="status"]')?.textContent ??
        "",
    );
  const undo = () => page.evaluate(() => window.app.undo());
  // The looks of the glides, with whether the O1's sheet gave way to the canvas.
  await page.evaluate(() => {
    globalThis.seriesLooks = [];
    window.app.onNestProgress((look) =>
      globalThis.seriesLooks.push(
        look?.kind === "glide"
          ? {
              what: look.what,
              done: look.done,
              of: look.of,
              window: look.window === true,
              sheet: document.querySelector("#laser-sheet")?.open === true,
              title: document.querySelector("#nest-look")?.textContent ?? "",
            }
          : null,
      ),
    );
  });
  const glides = () => page.evaluate(() => globalThis.seriesLooks);
  /** Three parts that the X1 cuts on the plate shown, a print on each. */
  const drawParts = () =>
    page.evaluate(() => {
      const path = (id, name, d, x, y) => ({
        type: "add-object",
        layer: "series-cut",
        index: 0,
        object: {
          id,
          kind: "path",
          name,
          d,
          transform: [1, 0, 0, 1, x, y],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
        },
      });
      const square = (id, name, x, y, size) => ({
        type: "add-object",
        layer: "series-print",
        index: 0,
        object: {
          id,
          kind: "rect",
          name,
          transform: [1, 0, 0, 1, x, y],
          style: { fill: "#1c7ed6", stroke: null, strokeWidth: 0 },
          process: null,
          width: size,
          height: size,
          cornerRadius: 0,
        },
      });
      return window.app.edit("Parts that the X1 cut", [
        path(
          "series-ell",
          "Ell",
          "M0 0 L80 0 L80 24 L28 24 L28 68 L0 68 Z",
          20,
          20,
        ),
        path("series-flag", "Flag", "M0 0 L72 12 L60 44 L16 60 Z", 120, 20),
        path(
          "series-boot",
          "Boot",
          "M0 0 L36 0 L36 52 L88 52 L88 80 L0 80 Z",
          220,
          20,
        ),
        square("series-ell-print", "Ell print", 24, 24, 8),
        square("series-flag-print", "Flag print", 140, 40, 8),
        square("series-boot-print", "Boot print", 228, 80, 8),
      ]);
    });
  const studio = mkdtempSync(path.join(tmpdir(), "promptline-o1-series-"));
  const scanFolder = path.join(
    studio,
    "DT002/diagnostic/O1/backup/board-background/small-board/UV_PRINT/02_UV_PRINT_getACBSImage/output",
  );
  mkdirSync(scanFolder, { recursive: true });
  /**
   * Writes xTool Studio's last scan of the small board, 2 pixels per mm and 5 mm
   * beyond its edges: its grey, and white shapes on it, each a polygon or a disc in mm.
   */
  const writeScan = async (shapes) => {
    const jpeg = await app.evaluate(({ nativeImage }, shapes) => {
      const [width, height] = [680, 264];
      const inside = (shape, u, v) => {
        if (shape.disc) {
          const [x, y, radius] = shape.disc;
          return (u - x) ** 2 + (v - y) ** 2 <= radius * radius;
        }
        let odd = false;
        const points = shape.polygon;
        for (
          let at = 0, back = points.length - 1;
          at < points.length;
          back = at++
        ) {
          const [x0, y0] = points[at];
          const [x1, y1] = points[back];
          if (
            y0 > v !== y1 > v &&
            u < ((x1 - x0) * (v - y0)) / (y1 - y0) + x0
          ) {
            odd = !odd;
          }
        }
        return odd;
      };
      const bitmap = Buffer.alloc(width * height * 4);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const [u, v] = [(x + 0.5) / 2 - 5, (y + 0.5) / 2 - 5];
          const onBoard = u >= 0 && v >= 0 && u < 330 && v < 122;
          const [red, green, blue] = !onBoard
            ? [20, 20, 20]
            : shapes.some((shape) => inside(shape, u, v))
              ? [235, 235, 232]
              : [84, 84, 84];
          bitmap.writeUInt32LE(
            ((255 << 24) | (red << 16) | (green << 8) | blue) >>> 0,
            (y * width + x) * 4,
          );
        }
      }
      return nativeImage
        .createFromBitmap(bitmap, { width, height })
        .toJPEG(95)
        .toString("base64");
    }, shapes);
    writeFileSync(path.join(scanFolder, "1.jpeg"), Buffer.from(jpeg, "base64"));
  };
  /** Points turned by degrees about the origin, turned over first where flipped, their box's corner at x, y. */
  const laidOut = (points, turn, flip, x, y) => {
    const angle = (turn * Math.PI) / 180;
    const turned = points.map(([px, py]) => {
      const u = flip ? -px : px;
      return [
        Math.cos(angle) * u - Math.sin(angle) * py,
        Math.sin(angle) * u + Math.cos(angle) * py,
      ];
    });
    const left = Math.min(...turned.map(([px]) => px));
    const top = Math.min(...turned.map(([, py]) => py));
    return turned.map(([px, py]) => [px - left + x, py - top + y]);
  };
  const tag = [
    [0, 0],
    [30, 0],
    [30, 50],
    [0, 50],
  ];
  const openO1Sheet = async () => {
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:o1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:o1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="board-blanks"]:not([disabled])',
      { timeout: 15_000 },
    );
  };
  /** Clicks a series of the O1's sheet and waits until its sheet says what came of it. */
  const series = async (action, said) => {
    await page.evaluate(() => {
      globalThis.seriesLooks = [];
    });
    const steps = (await page.evaluate(() => window.app.history())).done.length;
    await page.click(`#laser-sheet [data-laser="${action}"]`);
    await page
      .waitForFunction(
        (said) =>
          new RegExp(said).test(
            document.querySelector('#laser-sheet [role="status"]')
              ?.textContent ?? "",
          ) && document.querySelector("#laser-sheet")?.open,
        said.source,
        { timeout: 30_000 },
      )
      .catch(() => {});
    const text = await status();
    const after = (await page.evaluate(() => window.app.history())).done.length;
    expect(
      said.test(text) && after === steps + 1,
      `The O1's ${action} said "${text}", ${after - steps} step(s).`,
    );
  };
  try {
    await app.evaluate((_, folder) => {
      process.env.PROMPTLINE_STUDIO_STAND_IN = folder;
    }, studio);

    // 1. A design onto loose blanks: four on the small board, the second lying across,
    // the third turned by 30°, the fourth round.
    await writeScan([
      { polygon: laidOut(tag, 0, false, 20, 30) },
      { polygon: laidOut(tag, 90, false, 75, 45) },
      { polygon: laidOut(tag, 30, false, 160, 32) },
      { disc: [270, 61, 22] },
    ]);
    // The logo alone on the plate shown is the design, nothing selected.
    await call("select_objects", { none: true });
    await openO1Sheet();
    const blanksSaid = german
      ? /Das Design liegt auf 4 Rohling\(en\), auf Platte 2\./
      : /The design lies on 4 blank\(s\), on plate 2\./;
    await series("board-blanks", blanksSaid);
    const blanksLooks = await glides();
    const onBlanks = await page.evaluate(async () => {
      const shown = await window.app.document();
      return {
        copies: Object.values(shown.objects).filter((object) =>
          /^Logo \d$/.test(object.name),
        ).length,
        machine: shown.plateMachines?.[1],
        camera: shown.bed?.photo?.camera,
      };
    });
    const frames = blanksLooks.filter((look) => look);
    expect(
      onBlanks.copies === 4 &&
        onBlanks.machine === "o1-small" &&
        onBlanks.camera === "board" &&
        frames.length === 11 &&
        frames.every(
          (look, at) =>
            look.what === "blanks" &&
            look.window &&
            !look.sheet &&
            look.done === at &&
            look.title.length > 0,
        ) &&
        blanksLooks.at(-1) === null,
      `The design didn't glide onto the blanks: ${JSON.stringify({ onBlanks, blanksLooks })}`,
    );
    await undo();
    await page.click('#laser-sheet [data-laser="close"]');
    // The chat, the same: the newest scan fetched, and one step.
    const placed = await call("place_on_blanks", {
      ids: ["series-logo"],
      fetch: true,
    });
    expect(
      placed.blanks === 4 && placed.plate === 2 && placed.copies.length === 4,
      `place_on_blanks placed ${JSON.stringify(placed)}.`,
    );
    await call("undo");

    // 2. The prints onto the parts that the X1 cut: the ell turned by 33°, the flag
    // turned over, the boot missing, and a disc of offcut beside them, each larger than
    // a coin, below which the scan finds no material.
    await drawParts();
    await writeScan([
      {
        polygon: laidOut(
          [
            [0, 0],
            [80, 0],
            [80, 24],
            [28, 24],
            [28, 68],
            [0, 68],
          ],
          33,
          false,
          12,
          8,
        ),
      },
      {
        polygon: laidOut(
          [
            [0, 0],
            [72, 12],
            [60, 44],
            [16, 60],
          ],
          -70,
          true,
          140,
          20,
        ),
      },
      { disc: [290, 60, 16] },
    ]);
    // Without a scan under the drawing, the chat is told how to get one.
    const noScan = await refusal("print_onto_cut_parts");
    expect(
      /fetch_o1_scan puts the newest under it/.test(noScan ?? ""),
      `print_onto_cut_parts without a scan said ${noScan}.`,
    );
    await openO1Sheet();
    const partsSaid = german
      ? /Drucke liegen auf 1 von 3 Teil\(en\), auf Platte 2\. Nicht auf der Platte: Teil 3\. Umgedreht: Teil 2\./
      : /Prints lie on 1 of 3 part\(s\), on plate 2\. Not on the board: part 3\. Turned over: part 2\./;
    await series("board-parts", partsSaid);
    const partsLooks = (await glides()).filter((look) => look);
    expect(
      partsLooks.length === 11 &&
        partsLooks.every((look) => look.what === "parts" && !look.sheet),
      `The prints didn't glide onto the parts: ${JSON.stringify(partsLooks)}`,
    );
    await undo();
    await page.click('#laser-sheet [data-laser="close"]');
    const printed = await call("print_onto_cut_parts", { fetch: true });
    expect(
      printed.parts === 3 &&
        printed.printed === 1 &&
        JSON.stringify(printed.missing) === "[3]" &&
        JSON.stringify(printed.turned) === "[2]" &&
        printed.strangers === 1,
      `print_onto_cut_parts printed ${JSON.stringify(printed)}.`,
    );
    // The bar of the steps goes on with the board's print: the cut plate's steps are done.
    const states = await page.evaluate(
      async () => (await window.app.document()).workflow?.states ?? {},
    );
    expect(
      states["0:o1"] === "done" && states["0:x1"] === "done",
      `The steps of the cut plate are ${JSON.stringify(states)}.`,
    );
    await call("undo");
    const mirrored = await call("print_onto_cut_parts", {
      fetch: true,
      mirrored: true,
    });
    expect(
      mirrored.printed === 2,
      `print_onto_cut_parts mirrored printed ${JSON.stringify(mirrored)}.`,
    );
    await call("undo");
    await undo();

    // 3. A jig: from the tag selected in the window, then filled with the logo where
    // it lies against its corner stop, the scan not showing it.
    await page.evaluate(() =>
      window.app.edit("The tag", [
        {
          type: "add-object",
          layer: "series-cut",
          index: 0,
          object: {
            id: "series-tag",
            kind: "rect",
            name: "Tag",
            transform: [1, 0, 0, 1, 240, 150],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 30,
            height: 50,
            cornerRadius: 0,
          },
        },
      ]),
    );
    await call("select_objects", { ids: ["series-tag"] });
    await openO1Sheet();
    const jigSaid = german
      ? /Eine Schablone von [\d,]+ × [\d,]+ mm mit \d+ Aussparung\(en\), auf Platte 2/
      : /A jig of [\d.]+ × [\d.]+ mm with \d+ pocket\(s\), on plate 2/;
    await series("board-jig", jigSaid);
    const jigged = await page.evaluate(async () => {
      const shown = await window.app.document();
      const jig = Object.values(shown.groups ?? {}).find((group) => group.jig);
      return {
        pockets: jig?.jig?.pockets.length ?? 0,
        board: jig?.jig?.board,
        name: jig?.name,
      };
    });
    expect(
      jigged.pockets >= 4 &&
        jigged.board === "o1-small" &&
        /^Jig for \d+ blanks$/.test(jigged.name ?? ""),
      `The window's jig is ${JSON.stringify(jigged)}.`,
    );
    await call("select_objects", { ids: ["series-logo"] });
    const fillSaid = german
      ? /Das Design liegt in \d+ Aussparung\(en\), auf Platte 3, die Schablone am Eckanschlag\./
      : /The design lies in \d+ pocket\(s\), on plate 3, the jig against its corner stop\./;
    await series("board-jig-fill", fillSaid);
    const jigLooks = (await glides()).filter((look) => look);
    expect(
      jigLooks.length === 11 && jigLooks.every((look) => look.what === "jig"),
      `The logo didn't glide into the pockets: ${JSON.stringify(jigLooks)}`,
    );
    await undo();
    await undo();
    await page.click('#laser-sheet [data-laser="close"]');
    // The chat: a jig of four pockets, kept as a template, brought back and filled.
    const made = await call("make_jig", { ids: ["series-tag"], count: 4 });
    expect(
      made.pockets === 4 && made.board === "o1",
      `make_jig made ${JSON.stringify(made)}.`,
    );
    const jigIds = await page.evaluate(async (group) => {
      const shown = await window.app.document();
      return Object.values(shown.objects)
        .filter((object) => object.group === group)
        .map((object) => object.id);
    }, made.group);
    await call("save_template", { name: "E2E jig", ids: jigIds });
    await call("undo");
    await call("insert_template", { name: "E2E jig" });
    const filled = await call("fill_jig", {
      ids: ["series-logo"],
      by: "stop",
    });
    expect(
      filled.pockets === 4 &&
        filled.by === "stop" &&
        filled.copies.length === 4,
      `fill_jig from the template filled ${JSON.stringify(filled)}.`,
    );
    await page.evaluate(async () => {
      const kept = (await window.app.templates()).find(
        (template) => template.name === "E2E jig",
      );
      if (kept) {
        await window.app.deleteTemplate(kept.id);
      }
    });
    await call("undo");
    await call("undo");

    // 4. Ten parts of 100 mm nested within the sheet that the O1 and the X1 share,
    // a plate of the O1's large board beside the X1's: nine to a plate of 330 × 320
    // mm, its corners marked.
    await page.evaluate(() =>
      window.app.edit("Parts for one sheet", [
        // The first plate on the X1 again, which the O1 chosen in its sheet changed.
        {
          type: "set-artboard",
          artboard: { width: 615, height: 320, machine: "x1" },
        },
        { type: "set-plates", plates: 2, machines: ["", "o1"] },
        ...Array.from({ length: 10 }, (_, at) => ({
          type: "add-object",
          layer: "series-cut",
          index: 0,
          object: {
            id: `series-square-${at}`,
            kind: "rect",
            name: `Square ${at + 1}`,
            transform: [1, 0, 0, 1, 3000 + at * 120, 3000],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 100,
            height: 100,
            cornerRadius: 0,
          },
        })),
      ]),
    );
    const squares = Array.from(
      { length: 10 },
      (_, at) => `series-square-${at}`,
    );
    const onSheet = async () =>
      page.evaluate(async () => {
        const shown = await window.app.document();
        return {
          plates: shown.plates ?? 1,
          marks: Object.values(shown.groups ?? {}).filter((group) =>
            /^(Sheet|Bogen) 330 × 320/.test(group.name),
          ).length,
        };
      });
    const nested = await call("nest_objects", {
      ids: squares,
      sheet: ["o1", "x1"],
    });
    const chatSheet = await onSheet();
    expect(
      nested.left === 0 &&
        nested.plates === 2 &&
        nested.sheet?.width === 330 &&
        nested.sheet?.height === 320 &&
        chatSheet.marks === 2,
      `nest_objects on the shared sheet: ${JSON.stringify({ nested, chatSheet })}`,
    );
    await call("undo");
    // The window: the squares selected, More, Nest on One Sheet.
    await call("select_objects", { ids: squares });
    await page.click('[data-panel="inspector"]');
    if (
      (await page.$('#panel-inspector [data-more][aria-expanded="false"]')) !==
      null
    ) {
      await page.click("#panel-inspector [data-more]");
    }
    const sheetButton = '#panel-inspector [data-act="nest:sheet"]';
    await page.waitForSelector(sheetButton);
    const buttonLabel = await page.textContent(sheetButton);
    expect(
      /O1 \+ X1 \(330 × 320 mm\)/.test(buttonLabel ?? ""),
      `The button of the sheet says "${buttonLabel}".`,
    );
    await page.click(sheetButton);
    // The nesting runs beside the main process: its step comes once it ends.
    for (let tries = 0; tries < 600; tries += 1) {
      const last = await page.evaluate(
        async () => (await window.app.history()).done.at(-1)?.label ?? "",
      );
      if (/^Nest \d+ part/.test(last)) {
        break;
      }
      await page.waitForTimeout(100);
    }
    const windowSheet = await onSheet();
    const nestedBy = await page.evaluate(async () => {
      const shown = await window.app.document();
      return {
        steps: (await window.app.history()).done
          .slice(-3)
          .map((step) => step.label),
        groups: Object.values(shown.groups ?? {}).map((group) => group.name),
        machines: shown.plateMachines,
        artboard: shown.artboard,
        selected: document.querySelector("#canvas")?.dataset.selected,
      };
    });
    expect(
      windowSheet.marks === 2 && windowSheet.plates === 2,
      `The window's nesting on the shared sheet: ${JSON.stringify({ ...windowSheet, ...nestedBy })}`,
    );
    await undo();
  } finally {
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_STUDIO_STAND_IN;
    });
    rmSync(studio, { recursive: true, force: true });
    await page.evaluate(() => {
      document.querySelector("#laser-sheet")?.close();
    });
    // Undo, step by step, to before the parts were drawn.
    const done = async () =>
      (await page.evaluate(() => window.app.history())).done.length;
    for (let left = 40; left > 0 && (await done()) > before.steps; left -= 1) {
      await undo();
    }
    await client.close();
  }
  const after = await page.evaluate(async () => {
    const { groups, ...rest } = await window.app.document();
    return JSON.stringify(
      Object.keys(groups ?? {}).length > 0 ? { ...rest, groups } : rest,
    );
  });
  expect(
    after === before.json,
    "Undo didn't bring the drawing back from the O1's series.",
  );
  console.log(`The O1's series checked in ${Date.now() - started} ms.`);
}

/**
 * Alignment marks from the O1 to the X1 and the C1, on stand-ins of their photos
 * (PROMPTLINE_MARKS_STAND_IN) and of xTool Studio (PROMPTLINE_XTOOL_STAND_IN): a sticker
 * for the O1, its print and its cut contour, whose print step opened in xTool Studio
 * gets the three marks as one step, which the chat says; on the bar of the steps, Align
 * to marks on the X1's cut finds them on a made-up photo of the print turned and moved,
 * photographs each with the close camera once the app's own window asked, and lays the
 * cut contour onto the print less the offset kept, as one step that the canvas shows as
 * it goes, and the X1's step then cuts only the contour; the chat's align_to_marks does
 * the same, and on the C1, chosen in the sheet of the devices, its scan. Without marks,
 * the chat is refused and pointed to cut_scan. No device is reached.
 */
async function alignMarksSteps(page, app) {
  const client = await mcpClient(page, "e2e-align-marks");
  if (!client) {
    return;
  }
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-align-marks-"));
  const opened = path.join(folder, "opened.txt");
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { opened, project }) => {
      globalThis.alignMarksSave = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = {
        xtool: process.env.PROMPTLINE_XTOOL_STAND_IN ?? null,
        marks: process.env.PROMPTLINE_MARKS_STAND_IN ?? null,
      };
      process.env.PROMPTLINE_XTOOL_STAND_IN = opened;
      return was;
    },
    { opened, project: path.join(folder, "Marks.promptline") },
  );
  const laserBefore = await page.evaluate(() => window.app.laser.status());
  const cutterBefore = await page.evaluate(() => window.app.cutter.status());
  const statusOf = (channel, status) =>
    app.evaluate(
      ({ ipcMain }, [channel, status]) => {
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, () => status);
      },
      [channel, status],
    );
  const paired = (name) => ({
    paired: true,
    ip: "192.0.2.31",
    name,
    serial: "STAND-IN",
    busy: false,
  });
  const call = (name, input = {}) => callTool(client, name, input);
  const status = () =>
    page.evaluate(
      () =>
        document.querySelector('#laser-sheet [role="status"]')?.textContent ??
        "",
    );
  // The question in the app's own window, answered by its default button.
  const answered = async (start) => {
    const shown = app.waitForEvent("window", { timeout: 30_000 });
    const started = start();
    const question = await shown;
    await question.waitForFunction(
      () => document.activeElement?.matches("#confirm button.default"),
      null,
      { timeout: 15_000 },
    );
    const asked = await question.evaluate(() => document.body.textContent);
    await question.click("#confirm button.default").catch((error) => {
      if (!question.isClosed()) {
        throw error;
      }
    });
    return { asked, result: await started };
  };
  // The titles that the canvas shows as the marks are looked for.
  await page.evaluate(() => {
    window.marksLooks = [];
    new MutationObserver(() => {
      const shown = document.querySelector(
        "#nest-look:not([hidden]) .title",
      )?.textContent;
      if (shown && window.marksLooks.at(-1) !== shown) {
        window.marksLooks.push(shown);
      }
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
  });
  const looks = () => page.evaluate(() => window.marksLooks.splice(0));
  const marks = () =>
    page.evaluate(async () => {
      const shown = await window.app.document();
      const group = Object.values(shown.groups ?? {}).find(
        (each) => each.marks,
      );
      return group
        ? {
            frames: group.marks.frames,
            centres: Object.values(shown.objects)
              .filter((each) => each.group === group.id && each.kind === "path")
              .map((each) => [each.transform[4], each.transform[5]]),
          }
        : null;
    });
  const transformOf = (id) =>
    page.evaluate(
      async (id) => (await window.app.document()).objects[id].transform,
      id,
    );
  // How far a transform's corner and its x axis lie from those expected, in mm.
  const off = (got, want) =>
    Math.max(
      Math.hypot(got[4] - want[4], got[5] - want[5]),
      Math.hypot(got[0] - want[0], got[1] - want[1]) * 100,
    );
  try {
    // The sticker for the O1: a picture printed and its contour, cut after the print.
    const refused = await page.evaluate(() =>
      window.app.edit("A sticker for the O1", [
        {
          type: "set-artboard",
          artboard: { width: 330, height: 420, machine: "o1" },
        },
        {
          type: "add-layer",
          layer: {
            id: "marks-print",
            name: "Print",
            visible: true,
            locked: false,
            process: "print-and-cut",
            objects: [],
          },
          index: 0,
        },
        {
          type: "add-layer",
          layer: {
            id: "marks-cut",
            name: "Cut",
            visible: true,
            locked: false,
            process: "cut",
            objects: [],
          },
          index: 1,
        },
        {
          type: "add-object",
          layer: "marks-print",
          index: 0,
          object: {
            id: "marks-sticker",
            kind: "rect",
            name: "Sticker",
            transform: [1, 0, 0, 1, 100, 80],
            style: { fill: "#3366cc", stroke: null, strokeWidth: 0 },
            process: null,
            width: 60,
            height: 40,
            cornerRadius: 0,
          },
        },
        {
          type: "add-object",
          layer: "marks-cut",
          index: 0,
          object: {
            id: "marks-contour",
            kind: "path",
            name: "Contour",
            transform: [1, 0, 0, 1, 98, 78],
            style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
            process: null,
            d: "M0 0 L64 0 L64 44 L0 44 Z",
          },
        },
      ]),
    );
    expect(!refused, `The sticker for the O1 was refused: ${refused}.`);
    // Without marks, the chat's alignment is refused and names the cut around the print.
    const none = await client.callTool({
      name: "align_to_marks",
      arguments: {},
    });
    const noneText = none.content?.find((each) => each.type === "text")?.text;
    expect(
      none.isError && /cut_scan/.test(noneText ?? ""),
      `align_to_marks without marks said ${noneText}.`,
    );
    // The window opens the O1's plate in xTool Studio: the marks come first, as one
    // step, and the chat says why.
    // The notes of the chat's log, not of its rows: the window draws only the newest
    // block of a chat that it redraws, as one that changed while it waited for a frame,
    // so its rows of notes can be fewer after the click than before.
    const notesBefore = await page.evaluate(
      async () =>
        (await window.app.chatLog()).entries.filter(
          (each) => each.type === "note",
        ).length,
    );
    await page.click('[data-command="open-in-xtool"]');
    await page.waitForFunction(
      async () => {
        const shown = await window.app.document();
        return Object.values(shown.groups ?? {}).some((each) => each.marks);
      },
      null,
      { timeout: 15_000 },
    );
    // The notes that came since the click, by the log, and whether the window's chat
    // shows the newest of them as its last row of a note.
    const noteSince = () =>
      page.evaluate(async (count) => {
        const notes = (await window.app.chatLog()).entries
          .filter((each) => each.type === "note")
          .slice(count)
          .map((each) => each.text);
        const rows = document.querySelectorAll("#messages .message.note");
        const last = rows[rows.length - 1]?.textContent ?? "";
        return notes.some((note) => last.includes(note.slice(0, 60)))
          ? notes.join(" ")
          : "";
      }, notesBefore);
    // Opened once xTool Studio's stand-in has the file and the chat has said why: the
    // main process tells the window only after the file went out, so the note can come
    // after the file. Where either never comes, the check below says what did.
    await until(
      async () => existsSync(opened) && /O1/.test(await noteSince()),
      15_000,
      "the O1's file and the note of its marks",
    ).catch(() => {});
    const placed = await marks();
    const note = await noteSince();
    const xs = existsSync(opened)
      ? readFileSync(opened, "utf8").split("\n").filter(Boolean)
      : [];
    expect(
      placed?.centres.length === 3 &&
        placed.frames.includes("marks-sticker") &&
        placed.frames.includes("marks-contour") &&
        xs.length === 1 &&
        /O1/.test(note),
      `Opening the O1's sticker placed ${JSON.stringify(placed)}, opened ${JSON.stringify(xs)}, said "${note}".`,
    );
    // The O1's file prints the marks with the sticker and leaves the contour out.
    const files = unzipSync(readFileSync(xs[0]));
    const project = JSON.parse(new TextDecoder().decode(files["project.json"]));
    const displays = JSON.parse(
      new TextDecoder().decode(
        files[`canvases/${project.activeCanvasId}/displays-0.json`],
      ),
    ).displays;
    const printed = displays.filter(
      (each) => each.customData?.processingType === "VECTOR_PRINT",
    ).length;
    expect(
      printed === 7,
      `The O1's file prints ${printed} displays, not the sticker and six of its marks.`,
    );
    // The title bar's button opened the print, the first step of the plate; the cut of
    // the X1 after it now aligns to the marks on the bar of the steps.
    await page.waitForSelector('#step-bar [data-step-align="0:x1"]', {
      timeout: 15_000,
    });
    expect(
      /1 · O1/.test(path.basename(xs[0])) &&
        !(await page.$('#step-bar [data-step-align="0:o1"]')),
      `The print opened as ${xs[0]}, and the bar aligns the wrong step.`,
    );
    // The print on the X1's bed, turned 6° and moved, in made-up photos: the overview
    // camera's at 4 px/mm, and one at 16 px/mm that the close camera's are cut from.
    const turn = (6 * Math.PI) / 180;
    const truth = [
      Math.cos(turn),
      Math.sin(turn),
      -Math.sin(turn),
      Math.cos(turn),
      35,
      -10,
    ];
    const moved = ([x, y]) => [
      truth[0] * x + truth[2] * y + truth[4],
      truth[1] * x + truth[3] * y + truth[5],
    ];
    const printedMarks = placed.centres.map(moved);
    const draw = (frame, scale, ground) =>
      page.evaluate(
        ({ frame, scale, ground, marks, truth }) => {
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(frame.width * scale);
          canvas.height = Math.round(frame.height * scale);
          const context = canvas.getContext("2d");
          context.fillStyle = ground;
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.scale(scale, scale);
          context.translate(-frame.x, -frame.y);
          // The sticker printed, where the print lies.
          context.save();
          context.transform(...truth);
          context.fillStyle = "#3366cc";
          context.fillRect(100, 80, 60, 40);
          context.restore();
          const disc = (x, y, r, colour) => {
            context.fillStyle = colour;
            context.beginPath();
            context.arc(x, y, r, 0, 2 * Math.PI);
            context.fill();
          };
          for (const [x, y] of marks) {
            disc(x, y, 5, "#141414");
            disc(x, y, 3.5, "#f4f4f0");
            disc(x, y, 2, "#141414");
          }
          return canvas.toDataURL("image/png");
        },
        { frame, scale, ground, marks: printedMarks, truth },
      );
    const xs0 = printedMarks.map(([x]) => x);
    const ys0 = printedMarks.map(([, y]) => y);
    const far = { x: 0, y: 0, width: 300, height: 220 };
    const near = {
      x: Math.floor(Math.min(...xs0) - 20),
      y: Math.floor(Math.min(...ys0) - 20),
      width: Math.ceil(Math.max(...xs0) - Math.min(...xs0) + 40),
      height: Math.ceil(Math.max(...ys0) - Math.min(...ys0) + 40),
    };
    const standIn = path.join(folder, "photos.json");
    writeFileSync(
      standIn,
      JSON.stringify({
        far: { ...far, src: await draw(far, 4, "rgb(205,170,120)") },
        near: { ...near, src: await draw(near, 16, "rgb(205,170,120)") },
      }),
    );
    await app.evaluate((_, file) => {
      process.env.PROMPTLINE_MARKS_STAND_IN = file;
    }, standIn);
    await statusOf("laser-status", paired("xTool X1"));
    const contour = await transformOf("marks-contour");
    const sticker = await transformOf("marks-sticker");
    const multiplied = (m, n) => [
      m[0] * n[0] + m[2] * n[1],
      m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3],
      m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4],
      m[1] * n[4] + m[3] * n[5] + m[5],
    ];
    const lies = async () => ({
      contour: off(
        await transformOf("marks-contour"),
        multiplied(truth, contour),
      ),
      sticker: off(
        await transformOf("marks-sticker"),
        multiplied(truth, sticker),
      ),
    });
    // The print is done, and the offset kept between the O1 and the X1 moves the X1's
    // step: the design comes to lie short of the print by it.
    await page.click('#step-bar [data-step-done="0:o1"]');
    await page.evaluate(() =>
      window.app.setSettings({
        deviceOffsets: { "o1>x1": { x: 0.5, y: -0.25 } },
      }),
    );
    const short = (matrix) => [
      ...matrix.slice(0, 4),
      matrix[4] - 0.5,
      matrix[5] + 0.25,
    ];
    const shortLies = async () => ({
      contour: off(
        await transformOf("marks-contour"),
        short(multiplied(truth, contour)),
      ),
      sticker: off(
        await transformOf("marks-sticker"),
        short(multiplied(truth, sticker)),
      ),
    });
    // The window: the button on the X1's step aligns to the marks, the close camera once
    // the user lets the head move, and the bar says how it went.
    const stepsBefore = (await page.evaluate(() => window.app.history())).done
      .length;
    const barSaid = () =>
      page.evaluate(
        () =>
          document.querySelector("#step-bar .device-step-said")?.textContent ??
          "",
      );
    const windowAsked = await answered(() =>
      page.click('#step-bar [data-step-align="0:x1"]'),
    ).catch(async (error) => {
      throw new Error(`${error.message}; the bar said "${await barSaid()}".`);
    });
    await page
      .waitForFunction(
        () =>
          /°/.test(
            document.querySelector("#step-bar .device-step-said")
              ?.textContent ?? "",
          ),
        null,
        { timeout: 60_000 },
      )
      .catch(() => {});
    const windowSaid = await barSaid();
    const angle = Number(
      (windowSaid.match(/(-?[\d.,]+)\s*°/)?.[1] ?? "").replace(",", "."),
    );
    const windowLies = await shortLies();
    const windowSteps = (await page.evaluate(() => window.app.history())).done
      .slice(stepsBefore)
      .map((each) => each.label);
    const windowLooks = await looks();
    expect(
      windowLies.contour < 0.15 &&
        windowLies.sticker < 0.15 &&
        Math.abs(angle - 6) < 0.1 &&
        /0[.,]5 mm/.test(windowSaid) &&
        /X1/.test(windowAsked.asked) &&
        windowSteps.length === 2 &&
        windowLooks.length > 0,
      `Align to marks on the bar laid the contour ${windowLies.contour} mm and the sticker ${windowLies.sticker} mm off, said "${windowSaid}", asked "${windowAsked.asked}", made ${JSON.stringify(windowSteps)}, showed ${JSON.stringify(windowLooks)}.`,
    );
    // The X1's step opens alone: the contour, moved by the offset onto the print, without
    // the marks or the sticker printed already.
    await page.click('#step-bar [data-step-open="0:x1"]');
    const cutUntil = Date.now() + 15_000;
    let cutFile = "";
    while (!cutFile && Date.now() < cutUntil) {
      const lines = readFileSync(opened, "utf8").split("\n").filter(Boolean);
      cutFile = lines.length > 1 ? (lines.at(-1) ?? "") : "";
      if (!cutFile) {
        await page.waitForTimeout(50);
      }
    }
    const cutFiles = cutFile ? unzipSync(readFileSync(cutFile)) : {};
    const cutProject = cutFile
      ? JSON.parse(new TextDecoder().decode(cutFiles["project.json"]))
      : null;
    const cutDisplays = cutProject
      ? JSON.parse(
          new TextDecoder().decode(
            cutFiles[`canvases/${cutProject.activeCanvasId}/displays-0.json`],
          ),
        ).displays
      : [];
    expect(
      /2 · X1/.test(path.basename(cutFile)) &&
        cutDisplays.length === 1 &&
        cutDisplays[0].customData?.processingType !== "VECTOR_PRINT",
      `The X1's step opened ${cutFile} with ${JSON.stringify(cutDisplays.map((each) => each.customData?.processingType))}.`,
    );
    // Undo takes the step back, then the alignment, then the photo.
    const stepsAfter = (await page.evaluate(() => window.app.history())).done
      .length;
    for (let undo = stepsBefore; undo < stepsAfter; undo += 1) {
      await page.evaluate(() => window.app.undo());
    }
    const undone = await lies();
    expect(
      Math.abs(undone.contour - off(contour, multiplied(truth, contour))) <
        1e-6,
      "Undo didn't take the alignment back.",
    );
    // The chat: align_to_marks the same on the O1's plate, after the app's own window
    // asked.
    const chat = await answered(() => call("align_to_marks"));
    const chatLies = await shortLies();
    expect(
      chat.result.result === "aligned" &&
        chat.result.device === "x1" &&
        chat.result.precision === "near" &&
        chat.result.offset?.[0] === 0.5 &&
        chat.result.error < 0.3 &&
        chatLies.contour < 0.15,
      `align_to_marks laid the contour ${chatLies.contour} mm off and answered ${JSON.stringify(chat.result)}.`,
    );
    await call("undo");
    await call("undo");
    await page.evaluate(() => window.app.setSettings({ deviceOffsets: {} }));
    // The C1: its scan of the mat at 8 px/mm, the print laid on it the same way.
    const scan = { x: 0, y: 0, width: 304.8, height: 304.8 };
    const scanned = path.join(folder, "scan.json");
    writeFileSync(
      scanned,
      JSON.stringify({
        scan: { ...scan, src: await draw(scan, 8, "#ffffff") },
      }),
    );
    await app.evaluate((_, file) => {
      process.env.PROMPTLINE_MARKS_STAND_IN = file;
    }, scanned);
    await statusOf("cutter-status", paired("xTool C1"));
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:c1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:c1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="align-marks"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="align-marks"]');
    await page
      .waitForFunction(
        () =>
          /°/.test(
            document.querySelector('#laser-sheet [role="status"]')
              ?.textContent ?? "",
          ),
        null,
        { timeout: 60_000 },
      )
      .catch(() => {});
    const c1Said = await status();
    const c1Lies = await lies();
    expect(
      c1Lies.contour < 0.15 && /C1/.test(c1Said),
      `Align to marks on the C1 laid the contour ${c1Lies.contour} mm off and said "${c1Said}".`,
    );
    await page.click('#laser-sheet [data-laser="close"]');
    await page.evaluate(() => window.app.undo());
    await page.evaluate(() => window.app.undo());
    const c1Chat = await call("align_to_marks", { under: false });
    expect(
      c1Chat.result === "aligned" &&
        c1Chat.device === "c1" &&
        c1Chat.precision === "scan",
      `align_to_marks on the C1 answered ${JSON.stringify(c1Chat)}.`,
    );
  } finally {
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.alignMarksSave;
      for (const [name, value] of [
        ["PROMPTLINE_XTOOL_STAND_IN", was.xtool],
        ["PROMPTLINE_MARKS_STAND_IN", was.marks],
      ]) {
        if (value === null) {
          delete process.env[name];
        } else {
          process.env[name] = value;
        }
      }
    }, before);
    await statusOf("laser-status", laserBefore);
    await statusOf("cutter-status", cutterBefore);
    await page.evaluate(() => window.app.setSettings({ deviceOffsets: {} }));
    await client.close();
    if (
      await page.evaluate(() => document.querySelector("#laser-sheet")?.open)
    ) {
      await page.click('#laser-sheet [data-laser="close"]').catch(() => {});
    }
    // The tab goes again, its changes since the save with it.
    await page.evaluate((id) => {
      void window.app.closeTab(id);
    }, tab);
    await page.waitForFunction(
      (id) =>
        !document.querySelector(`#doc-tabs [data-tab="${id}"]`) ||
        document.querySelector("#alert")?.open,
      tab,
      { timeout: 15_000 },
    );
    if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
      await page.click('#alert button[data-answer="1"]');
    }
    await page.waitForFunction(
      (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      tab,
      { timeout: 15_000 },
    );
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

/**
 * Promptline starts a scan of the O1's board and of the C1's mat itself, on stand-ins
 * that answer as the devices answered xTool Studio in its logs (PROMPTLINE_O1_STAND_IN
 * and PROMPTLINE_C1_STAND_IN): from the window, by Start scan in each device's sheet,
 * and from the chat, by fetch_o1_scan and fetch_c1_scan with start. A window of the
 * app's own asks first, the canvas shows each step, and the scan lies under the drawing
 * with the card found, one step that undo takes back. An open lid, a board for
 * textiles, a busy device and no mat say why, and nothing starts. No device is reached.
 */
async function startScanSteps(page, app) {
  const client = await mcpClient(page, "e2e-start-scans");
  if (!client) {
    return;
  }
  const done = async () =>
    (await page.evaluate(() => window.app.history())).done.length;
  const before = await done();
  const beforeJson = JSON.stringify(
    await page.evaluate(() => window.app.document()),
  );
  const standIns = (o1, c1) =>
    app.evaluate(
      (_, [o1, c1]) => {
        process.env.PROMPTLINE_O1_STAND_IN = o1;
        process.env.PROMPTLINE_C1_STAND_IN = c1;
      },
      [o1, c1],
    );
  // The steps of the C1 before answer its status for the window themselves; here it
  // is the stand-in's, paired, until the steps after get the earlier answer back.
  const c1Before = await page.evaluate(() => window.app.cutter.status());
  const cutterStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("cutter-status");
      ipcMain.handle("cutter-status", () => status);
    }, status);
  await cutterStatus({
    paired: true,
    ip: "192.0.2.30",
    name: "xTool C1",
    serial: "STAND-IN-C1",
    busy: false,
  });
  const status = () =>
    page.evaluate(
      () =>
        document.querySelector('#laser-sheet [role="status"]')?.textContent ??
        "",
    );
  const said = (pattern) =>
    page
      .waitForFunction(
        (source) =>
          new RegExp(source).test(
            document.querySelector('#laser-sheet [role="status"]')
              ?.textContent ?? "",
          ),
        pattern.source,
        { timeout: 90_000 },
      )
      .catch(() => {});
  // Each step that the canvas shows of a scan, as it shows it.
  await page.evaluate(() => {
    window.scanStepsShown = [];
    new MutationObserver(() => {
      const shown = document.querySelector(
        "#scan-look:not([hidden]) .title",
      )?.textContent;
      if (shown && window.scanStepsShown.at(-1) !== shown) {
        window.scanStepsShown.push(shown);
      }
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
  });
  const stepsShown = () =>
    page.evaluate(() => window.scanStepsShown.splice(0).join(" | "));
  const scanLookHidden = () =>
    page.evaluate(() => document.querySelector("#scan-look")?.hidden ?? true);
  // The question in the app's own window, answered by its default button or Escape.
  const answered = async (start, yes) => {
    const opened = app.waitForEvent("window", { timeout: 30_000 });
    const started = start();
    const question = await opened;
    await question.waitForFunction(
      () => document.activeElement?.matches("#confirm button.default"),
      null,
      { timeout: 15_000 },
    );
    const asked = await question.evaluate(() => document.body.textContent);
    await (yes
      ? question.click("#confirm button.default")
      : question.keyboard.press("Escape")
    ).catch((error) => {
      if (!question.isClosed()) {
        throw error;
      }
    });
    return { asked, result: await started };
  };
  const textOf = (answer) =>
    answer.content?.find((each) => each.type === "text")?.text ?? "";
  const scanned = () =>
    page.evaluate(async () => {
      const { artboard, bed } = await window.app.document();
      const { done } = await window.app.history();
      return {
        machine: artboard.machine,
        camera: bed?.photo?.camera,
        pieces: bed?.pieces?.length,
        label: done.at(-1)?.label,
      };
    });
  try {
    // The window, the O1: its sheet's Start scan asks with the small board that lies in
    // it, and the canvas shows the steps of the scan as they come.
    await standIns("small,slow", "ready");
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:o1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:o1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="board-start-scan"]:not([disabled])',
      { timeout: 15_000 },
    );
    const o1Window = await answered(
      () => page.click('#laser-sheet [data-laser="board-start-scan"]'),
      true,
    );
    await said(/small board lies under|kleinen Platte liegt unter/);
    const o1Scanned = await scanned();
    const o1Steps = await stepsShown();
    expect(
      /Scan the board in the O1\?|Die Platte im O1 scannen\?/.test(
        o1Window.asked,
      ) &&
        /small board|kleine Platte/.test(o1Window.asked) &&
        o1Scanned.machine === "o1-small" &&
        o1Scanned.camera === "board" &&
        o1Scanned.pieces === 1 &&
        o1Scanned.label === "Scan the O1's board" &&
        /goes home|Ausgangsposition/.test(o1Steps) &&
        /measures how high|misst, wie hoch/.test(o1Steps) &&
        /O1 scans|O1 scannt/.test(o1Steps) &&
        (await scanLookHidden()),
      `Start scan of the O1 asked "${o1Window.asked}", showed "${o1Steps}" and gave ${JSON.stringify(o1Scanned)}; the sheet said "${await status()}".`,
    );
    await page.evaluate(() => window.app.undo());
    expect(
      (await scanned()).machine === "o1",
      "Undo didn't take back the O1's scan.",
    );
    // An open lid says so before anything is asked or moves.
    await standIns("small,lid-open", "ready");
    await page.click(
      '#laser-sheet [data-laser="board-start-scan"]:not([disabled])',
    );
    await said(/lid of the O1 is open|Deckel des O1 ist offen/);
    expect(
      /lid of the O1 is open|Deckel des O1 ist offen/.test(await status()),
      `Start scan with the O1's lid open said "${await status()}".`,
    );
    await page.click('#laser-sheet [data-laser="close"]');

    // The chat, the O1: fetch_o1_scan with start asks in the same window, here with
    // the large board, whose two strips it stitches; the canvas shows its steps too.
    await standIns("large,slow", "ready");
    const o1Agent = await answered(
      () =>
        client.callTool({
          name: "fetch_o1_scan",
          arguments: { start: true },
        }),
      true,
    );
    const o1AgentText = textOf(o1Agent.result);
    const o1AgentScanned = await scanned();
    const o1AgentSteps = await stepsShown();
    expect(
      !o1Agent.result.isError &&
        /large board|große Platte/.test(o1Agent.asked) &&
        /^The large board of the O1 \(machine o1\), 330 × 420 mm from 0, 0, scanned at/.test(
          o1AgentText,
        ) &&
        /Material found/.test(o1AgentText) &&
        o1AgentScanned.machine === "o1" &&
        o1AgentScanned.camera === "board" &&
        o1AgentScanned.label === "Scan the O1's board" &&
        /goes home|Ausgangsposition/.test(o1AgentSteps) &&
        (await scanLookHidden()),
      `fetch_o1_scan with start asked "${o1Agent.asked}", showed "${o1AgentSteps}" and answered "${o1AgentText.slice(0, 300)}" on ${JSON.stringify(o1AgentScanned)}.`,
    );
    await page.evaluate(() => window.app.undo());
    // Declined, nothing changes; refused, it says why and asks nothing.
    const steps = await done();
    const o1Declined = await answered(
      () =>
        client.callTool({
          name: "fetch_o1_scan",
          arguments: { start: true },
        }),
      false,
    );
    expect(
      JSON.parse(textOf(o1Declined.result)).scanned === false &&
        (await done()) === steps,
      `fetch_o1_scan declined answered ${textOf(o1Declined.result)}.`,
    );
    for (const [words, why] of [
      ["textile", /No board lies in the O1/],
      ["busy", /The O1 is busy/],
      ["lid-open", /lid of the O1 is open/],
    ]) {
      await standIns(words, "ready");
      const refused = await client.callTool({
        name: "fetch_o1_scan",
        arguments: { start: true },
      });
      expect(
        refused.isError && why.test(textOf(refused)),
        `fetch_o1_scan with start on an O1 "${words}" answered ${textOf(refused)}.`,
      );
    }
    // Without start, the last scan stays the O1's own, newer than Studio's none.
    await standIns("small", "ready");
    const last = await client.callTool({ name: "fetch_o1_scan" });
    expect(
      !last.isError &&
        /^The large board of the O1 \(machine o1\)/.test(textOf(last)),
      `fetch_o1_scan after the scan answered ${textOf(last).slice(0, 200)}.`,
    );
    await page.evaluate(() => window.app.undo());

    // The window, the C1: its sheet's Start scan asks, the C1 pulls the mat through,
    // and Promptline waits for the new scan.
    await page.click('[data-command="laser"]');
    await page.waitForSelector(
      '#laser-sheet[open] [data-laser="use:c1"]:not([disabled])',
      { timeout: 15_000 },
    );
    await page.click('#laser-sheet [data-laser="use:c1"]');
    await page.waitForSelector(
      '#laser-sheet [data-laser="start-scan"]:not([disabled])',
      { timeout: 15_000 },
    );
    const c1Window = await answered(
      () => page.click('#laser-sheet [data-laser="start-scan"]'),
      true,
    );
    await said(/mat lies under the drawing|Matte liegt unter der Zeichnung/);
    const c1Scanned = await scanned();
    const c1Steps = await stepsShown();
    expect(
      /Scan the mat in the C1\?|Die Matte im C1 scannen\?/.test(
        c1Window.asked,
      ) &&
        c1Scanned.camera === "scan" &&
        c1Scanned.pieces === 1 &&
        c1Scanned.label === "Scan the mat of the C1" &&
        /C1 scans|C1 scannt/.test(c1Steps) &&
        (await scanLookHidden()),
      `Start scan of the C1 asked "${c1Window.asked}", showed "${c1Steps}" and gave ${JSON.stringify(c1Scanned)}; the sheet said "${await status()}".`,
    );
    await page.evaluate(() => window.app.undo());
    await page.click('#laser-sheet [data-laser="close"]');

    // The chat, the C1: no mat and a busy C1 say why; then fetch_c1_scan with start
    // asks in the same window and lays the new scan under the drawing.
    for (const [words, why] of [
      ["unloaded", /No mat is loaded in the C1/],
      ["busy", /The C1 is busy/],
    ]) {
      await standIns("small", words);
      const refused = await client.callTool({
        name: "fetch_c1_scan",
        arguments: { start: true },
      });
      expect(
        refused.isError && why.test(textOf(refused)),
        `fetch_c1_scan with start on a C1 "${words}" answered ${textOf(refused)}.`,
      );
    }
    await standIns("small", "ready");
    const c1Agent = await answered(
      () =>
        client.callTool({
          name: "fetch_c1_scan",
          arguments: { start: true },
        }),
      true,
    );
    const c1AgentText = textOf(c1Agent.result);
    expect(
      !c1Agent.result.isError &&
        /^The mat of the C1, 304\.8 × [\d.]+ mm from 0, 0, scanned just now/.test(
          c1AgentText,
        ) &&
        (await scanned()).label === "Scan the mat of the C1",
      `fetch_c1_scan with start answered "${c1AgentText.slice(0, 300)}".`,
    );
  } finally {
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_O1_STAND_IN;
      delete process.env.PROMPTLINE_C1_STAND_IN;
    });
    await cutterStatus(c1Before);
    if (
      await page.evaluate(() => document.querySelector("#laser-sheet").open)
    ) {
      await page.click('#laser-sheet [data-laser="close"]');
    }
    for (let left = 20; left > 0 && (await done()) > before; left -= 1) {
      await page.evaluate(() => window.app.undo());
    }
    await client.close();
  }
  expect(
    JSON.stringify(await page.evaluate(() => window.app.document())) ===
      beforeJson,
    "Undo didn't bring the drawing back from the scans.",
  );
}

/**
 * A finding let stand stays so where the part is drawn anew, the way the user and the
 * agent go: the user leaves a part beyond the artboard as it is in the list of the
 * check, the agent draws the part again in the same place, and the check still says
 * nothing; a part moved farther shows the finding again, which acknowledge_findings
 * lets stand by its place too, and restore shows again. Undo takes it all back.
 */
async function standByPlaceSteps(page) {
  const client = await mcpClient(page, "e2e-stand-by-place");
  if (!client) {
    return;
  }
  const call = (name, input = {}) => callTool(client, name, input);
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const json = JSON.stringify(shown);
    const steps = (await window.app.history()).done.length;
    await window.app.edit(
      "Empty to let stand",
      Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
    );
    return { json, steps };
  });
  const outside = async () =>
    (await call("check_document")).findings.filter(
      (finding) => finding.kind === "outside",
    );
  // The places let stand of the parts beyond the artboard here; those of steps before
  // may stand beside them.
  const outsidePlaces = async () =>
    (
      (await page.evaluate(() => window.app.document())).check?.places ?? []
    ).filter(
      (place) => place.kind === "outside" && place.y >= 15 && place.y <= 45,
    );
  try {
    const { width } = (await page.evaluate(() => window.app.document()))
      .artboard;
    const layer = await call("add_layer", {
      name: "Stand cut",
      process: "cut",
    });
    const beyond = (x) =>
      call("add_shape", {
        kind: "rect",
        x,
        y: 20,
        width: 20,
        height: 20,
        name: "Beyond",
        layer: layer.id,
      });
    const first = await beyond(width - 10);
    expect(
      (await outside()).length === 1,
      "check_document doesn't name the part beyond the artboard.",
    );
    // The user leaves it as it is in the list of the check.
    await page.click("#check");
    await page.waitForSelector("#check-list:not([hidden])");
    await page
      .locator("#check-list li", {
        hasText: /beyond the artboard|über die Arbeitsfläche hinaus/,
      })
      .locator(".accept")
      .click();
    await page.waitForSelector("#check-list .accepted");
    await page.keyboard.press("Escape");
    await page.waitForSelector("#check-list", { state: "hidden" });
    const marks = (await page.evaluate(() => window.app.document())).check;
    const [kept] = await outsidePlaces();
    expect(
      marks?.accepted?.includes(`outside:${first.id}`) &&
        (await outsidePlaces()).length === 1 &&
        kept.x > width - 15,
      `Leave as it is kept ${JSON.stringify(marks)}.`,
    );
    // The agent draws the part anew, in the same place, and removes the old one: the
    // finding still stands.
    const second = await beyond(width - 10);
    await call("remove_objects", { ids: [first.id] });
    const listed = await call("check_document", { accepted: true });
    expect(
      (await outside()).length === 0 &&
        listed.accepted.some((finding) => finding.kind === "outside"),
      `The part drawn anew shows again: ${JSON.stringify(listed)}.`,
    );
    await page.waitForFunction(
      () => document.querySelector("#check")?.className === "ok",
      null,
      { timeout: 15_000 },
    );
    // Moved farther than the tolerance, it shows; the agent lets it stand there too.
    await call("update_object", { id: second.id, x: width - 4 });
    expect(
      (await outside()).length === 1,
      "The part moved farther still stands.",
    );
    await call("acknowledge_findings", { kind: "outside" });
    const both = await outsidePlaces();
    expect(
      (await outside()).length === 0 && both.length === 2,
      `acknowledge_findings kept ${JSON.stringify(both)}.`,
    );
    // All shown again: no key and no place stands.
    await call("acknowledge_findings", { restore: true });
    const shown = (await page.evaluate(() => window.app.document())).check;
    expect(
      (await outside()).length === 1 && !shown?.accepted && !shown?.places,
      `Show again left ${JSON.stringify(shown)}.`,
    );
  } finally {
    const done = async () =>
      (await page.evaluate(() => window.app.history())).done.length;
    for (let left = 30; left > 0 && (await done()) > before.steps; left -= 1) {
      await page.evaluate(() => window.app.undo());
    }
    await client.close();
  }
  const after = await page.evaluate(async () =>
    JSON.stringify(await window.app.document()),
  );
  expect(
    after === before.json,
    "Undo didn't bring the drawing back from the findings let stand.",
  );
}

/**
 * Thin webs and pins that don't fit, as an agent goes over MCP: on a layer that cuts
 * 3 mm birch plywood, a plate of 40 × 20 mm with a hole of 4 mm whose edge lies 1 mm
 * from the plate's edge; check_document names the thin web at its place, and the check
 * list of the window shows it, a click ringing the place. The agent moves the hole
 * inward, and the web is gone from both. Two discs then go on a square axle with
 * place_parts: the round hole too large is loose on it, the one too small tight.
 * Undo takes it all back, to the drawing as it was.
 */
async function thinWebSteps(page) {
  const client = await mcpClient(page, "e2e-thin-web");
  if (!client) {
    return;
  }
  const call = (name, input = {}) => callTool(client, name, input);
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const json = JSON.stringify(shown);
    const steps = (await window.app.history()).done.length;
    await window.app.edit(
      "Empty for thin webs",
      Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
    );
    return { json, steps };
  });
  /** The findings of a kind that check_document names. */
  const named = async (kind) =>
    (await call("check_document")).findings.filter(
      (finding) => finding.kind === kind,
    );
  /** Waits until a line of the open check list does or doesn't hold a text. */
  const listed = (words, shown = true) =>
    page.waitForFunction(
      ({ words, shown }) =>
        [...document.querySelectorAll("#check-list .finding")].some((each) =>
          each.textContent.includes(words),
        ) === shown,
      { words, shown },
      { timeout: 15_000 },
    );
  try {
    const layer = await call("add_layer", { name: "Web cut", process: "cut" });
    await call("set_material", { material: "plywood-3" });
    const plate = await call("add_shape", {
      kind: "rect",
      x: 20,
      y: 20,
      width: 40,
      height: 20,
      name: "Web plate",
      layer: layer.id,
    });
    // Its edge 1 mm from the top edge of the plate: a web of 1 mm, where 80 % of the
    // 3 mm and the kerf of 0.15 mm hold.
    const hole = await call("add_shape", {
      kind: "ellipse",
      x: 26,
      y: 23,
      radiusX: 2,
      radiusY: 2,
      name: "Web hole",
      layer: layer.id,
    });
    const [web] = await named("thin-web");
    const [place] = web?.places ?? [];
    expect(
      web?.severity === "warning" &&
        web.size === 2.55 &&
        web.places.length === 1 &&
        place.ids.slice().sort().join() === [hole.id, plate.id].sort().join() &&
        Math.hypot(place.x - 26, place.y - 20.5) < 0.1,
      `check_document names the thin web as ${JSON.stringify(web)}.`,
    );
    // The window: the list of the check names the web, a click rings it.
    await page.click("#check");
    await page.waitForSelector("#check-list:not([hidden])");
    await listed("web(s) of material");
    const line = page.locator("#check-list .finding", {
      hasText: "web(s) of material",
    });
    const text = await line.textContent();
    expect(
      text ===
        "1 web(s) of material between the cuts of a part are narrower than 2.55 mm, as between a hole and the edge: they break or burn through.",
      `The check list names the web as "${text}".`,
    );
    await line.click();
    await page.waitForFunction(
      () => document.querySelector("#canvas")?.dataset.finding,
      null,
      { timeout: 15_000 },
    );
    const ringed = await page.evaluate(() => ({
      selected: document.querySelector("#canvas").dataset.selected,
      finding: document.querySelector("#canvas").dataset.finding,
    }));
    const [x, y] = ringed.finding.split(",").map(Number);
    expect(
      ringed.selected.split(" ").sort().join() ===
        [hole.id, plate.id].sort().join() && Math.hypot(x - 26, y - 20.5) < 0.1,
      `The click on the web rings ${JSON.stringify(ringed)}.`,
    );
    // The agent moves the hole to the middle of the plate: the web holds.
    await call("update_object", { id: hole.id, x: 40, y: 30 });
    expect(
      (await named("thin-web")).length === 0,
      "check_document still names a thin web with the hole in the middle.",
    );
    await listed("web(s) of material", false);
    await page.keyboard.press("Escape");
    await page.waitForSelector("#check-list", { state: "hidden" });

    // Two discs of 20 mm on a square axle of 3 mm, one over the other: a round hole of
    // 4.3 mm that the axle touches with its corners, and one of 3 mm, smaller than it.
    const disc = (x, name) =>
      call("add_shape", {
        kind: "ellipse",
        x,
        y: 70,
        radiusX: 10,
        radiusY: 10,
        name,
        layer: layer.id,
      });
    const round = await disc(90, "Loose disc");
    const roundHole = await call("add_shape", {
      kind: "ellipse",
      x: 90,
      y: 70,
      radiusX: 2.15,
      radiusY: 2.15,
      name: "Loose hole",
      layer: layer.id,
    });
    const small = await disc(120, "Tight disc");
    const smallHole = await call("add_shape", {
      kind: "ellipse",
      x: 120,
      y: 70,
      radiusX: 1.5,
      radiusY: 1.5,
      name: "Tight hole",
      layer: layer.id,
    });
    const axle = await call("add_shape", {
      kind: "rect",
      x: 150,
      y: 55,
      width: 3,
      height: 30,
      name: "Square axle",
      layer: layer.id,
    });
    const { parts } = await call("list_parts");
    const partOf = (object) =>
      parts.find((part) => part.id.split(":")[0] === object.id)?.id;
    expect(
      [round, small, axle].every(partOf),
      `list_parts lists ${JSON.stringify(parts.map((part) => part.id))}.`,
    );
    // The discs face up, the middles of their holes at 10, 10; the axle stands upright
    // through them, 3 mm square across, from 10 mm below the floor to 20 mm above.
    await call("place_parts", {
      parts: [
        { id: partOf(round), at: [0, 20, 3], facing: "up" },
        { id: partOf(small), at: [0, 20, 8], facing: "up" },
        { id: partOf(axle), at: [8.5, 8.5, 20], facing: "front" },
      ],
      thickness: 3,
    });
    const [tight] = await named("pin-tight");
    const [loose] = await named("pin-loose");
    const at = (finding, x, y) =>
      finding?.places.length === 1 &&
      Math.hypot(finding.places[0].x - x, finding.places[0].y - y) < 0.1;
    expect(
      tight?.places[0].ids.join() === [smallHole.id, axle.id].join() &&
        at(tight, 120, 70) &&
        tight.size > 0.2 &&
        tight.size < 1,
      `check_document names the tight hole as ${JSON.stringify(tight)}.`,
    );
    expect(
      loose?.places[0].ids.join() === [roundHole.id, axle.id].join() &&
        at(loose, 90, 70) &&
        loose.size > 50 &&
        loose.size < 85,
      `check_document names the loose hole as ${JSON.stringify(loose)}.`,
    );
    await page.click("#check");
    await page.waitForSelector("#check-list:not([hidden])");
    await listed("hole(s) are smaller than the part through them");
    await listed(`hole(s) are only ${loose.size} % filled`);
    await page.keyboard.press("Escape");
    await page.waitForSelector("#check-list", { state: "hidden" });
  } finally {
    // Undo, step by step, to before the drawing was emptied.
    const done = async () =>
      (await page.evaluate(() => window.app.history())).done.length;
    for (let left = 30; left > 0 && (await done()) > before.steps; left -= 1) {
      await call("undo");
    }
    await client.close();
  }
  const after = await page.evaluate(async () =>
    JSON.stringify(await window.app.document()),
  );
  expect(
    after === before.json,
    "Undo didn't bring the drawing back from the webs.",
  );
}

/**
 * What the O1 prints is a picture, never a part or a cut: on a layer of print and cut,
 * an open line and two shapes printed over each other are no cut gone wrong on the O1,
 * and list_parts finds no part in them; on the C1, which cuts round its prints, the
 * check names them. Everything is put back as it was.
 */
/**
 * The prints of a picture on the O1, as the user makes a night light of clear acrylic
 * printed from behind: a synthetic night sky over the sea, with stars of a white middle
 * and a boat, on a plate of the O1. In the inspector the preset Acrylic from behind gives
 * it a print of colour and one of white, both mirrored; the colour picker of the mask
 * takes the sky and the sea off the white, whose stars keep their middles as the holes
 * are filled, and the canvas shows the mask as it changes. Open all gives xTool Studio a
 * project for each print, through the stand-in, no dialog and no xTool Studio: the second
 * holds white ink alone, over the picture with the sky and the sea clear. Then the chat
 * does the same on a second picture in three calls, and a shape filled white is refused,
 * naming the passes.
 */
async function o1PassesSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-o1-passes-"));
  const standIn = path.join(folder, "opened.txt");
  const opened = () =>
    existsSync(standIn)
      ? readFileSync(standIn, "utf8").split("\n").filter(Boolean)
      : [];
  const got = async (count) => {
    const until = Date.now() + 30_000;
    while (opened().length < count && Date.now() < until) {
      await page.waitForTimeout(50);
    }
    expect(
      opened().length === count,
      `xTool Studio got ${JSON.stringify(opened())}, not ${count} file(s).`,
    );
    return opened().slice(-count);
  };
  /** The profiles and the pictures of a project of xTool Studio. */
  const xsOf = (file) => {
    const files = unzipSync(readFileSync(file));
    const json = (name) =>
      JSON.parse(Buffer.from(files[name]).toString("utf8"));
    const canvas = json("project.json").activeCanvasId;
    const { displays } = json(`canvases/${canvas}/displays-0.json`);
    return {
      inks: Object.values(json("profiles.json").profiles).map(
        (profile) => profile.values.inkMode,
      ),
      // The alignment marks that the file prints, each its white and its black.
      marks: displays.filter((display) =>
        /^(Alignment mark|Ausrichtmarke)/.test(display.name),
      ).length,
      pictures: displays
        .filter((display) => display.resourcePath)
        .map(
          (display) =>
            `data:image/png;base64,${Buffer.from(files[display.resourcePath]).toString("base64")}`,
        ),
    };
  };
  /** How clear a picture is at points given as shares of its width and height. */
  const alphasAt = (src, points) =>
    page.evaluate(
      async ({ src, points }) => {
        // The page may fetch no data URL: its bytes, decoded as a PNG.
        const bytes = Uint8Array.from(
          atob(src.slice(src.indexOf(",") + 1)),
          (character) => character.charCodeAt(0),
        );
        const bitmap = await createImageBitmap(
          new Blob([bytes], { type: "image/png" }),
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d");
        context.drawImage(bitmap, 0, 0);
        return points.map(([x, y]) => {
          const data = context.getImageData(
            Math.floor(x * bitmap.width),
            Math.floor(y * bitmap.height),
            1,
            1,
          ).data;
          return data[3];
        });
      },
      {
        src: src.startsWith("data:") ? src : `data:image/png;base64,${src}`,
        points,
      },
    );
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { standIn, project }) => {
      globalThis.o1PassesSave = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = process.env.PROMPTLINE_XTOOL_STAND_IN ?? null;
      process.env.PROMPTLINE_XTOOL_STAND_IN = standIn;
      return was;
    },
    { standIn, project: path.join(folder, "Night light.promptline") },
  );
  const client = await mcpClient(page, "e2e-o1-passes");
  try {
    // The night sky, 400 × 200 pixels for 40 × 20 mm, each colour a box of whole
    // pixels: sky, sea, two stars of yellow round a middle of paper white, a boat.
    const refused = await page.evaluate(async () => {
      const night = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 400;
        canvas.height = 200;
        const context = canvas.getContext("2d");
        const box = (colour, x, y, width, height) => {
          context.fillStyle = colour;
          context.fillRect(x, y, width, height);
        };
        box("#0f1446", 0, 0, 400, 100);
        box("#0a3c78", 0, 100, 400, 100);
        box("#f0d25a", 90, 40, 20, 20);
        box("#fafaeb", 96, 46, 8, 8);
        box("#f0d25a", 290, 20, 16, 16);
        box("#fafaeb", 295, 25, 6, 6);
        box("#e6781e", 220, 115, 100, 30);
        return canvas.toDataURL("image/png");
      };
      const shown = await window.app.document();
      const picture = (id, x) => ({
        id,
        kind: "image",
        name: id,
        transform: [1, 0, 0, 1, x, 60],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 40,
        height: 20,
        src: night(),
      });
      return window.app.edit("A night light for the O1", [
        {
          type: "set-artboard",
          artboard: {
            ...shown.artboard,
            machine: "o1",
            width: 330,
            height: 420,
          },
        },
        {
          type: "add-layer",
          layer: {
            ...shown.layers[0],
            id: "night-print",
            name: "Night print",
            process: "print-and-cut",
            objects: [],
            visible: true,
            locked: false,
          },
          index: 0,
        },
        {
          type: "add-object",
          layer: "night-print",
          index: 0,
          object: picture("night-window", 50),
        },
        {
          type: "add-object",
          layer: "night-print",
          index: 1,
          object: picture("night-chat", 150),
        },
      ]);
    });
    expect(!refused, `The night light was refused: ${refused}.`);
    // As the user: the picture chosen, the preset gives it its two prints.
    await page.click('[data-panel="layers"]');
    await page.click('#layers .node[data-object="night-window"]');
    await page.click('[data-panel="inspector"]');
    await page.click('#panel-inspector [data-act="pass:preset:acrylic"]');
    const passesOf = (id) =>
      page.evaluate(
        async (id) => (await window.app.document()).objects[id].passes,
        id,
      );
    // The mask of the white, on the canvas: where the picture isn't paper white, and
    // the small holes of the stars' white middles filled by the preset: all of it.
    await page.waitForFunction(
      () => document.querySelector("#canvas")?.dataset.passShare === "100",
      undefined,
      { timeout: 15_000 },
    );
    const preset = await passesOf("night-window");
    expect(
      preset?.mirror === true &&
        preset.passes.map((pass) => pass.ink).join() === "color,white",
      `The preset gave ${JSON.stringify(preset)}.`,
    );
    // The picker takes the sky and the sea off, a click on each.
    await page.click('#panel-inspector [data-act="pass:tool:pick"]');
    const at = async ([x, y]) => {
      const box = await page.locator("#canvas").boundingBox();
      const [scale, offsetX, offsetY] = (
        await page.$eval("#canvas", (canvas) => canvas.dataset.view)
      )
        .split(",")
        .map(Number);
      return [box.x + offsetX + x * scale, box.y + offsetY + y * scale];
    };
    for (const [count, point] of [
      [1, [70, 62]],
      [2, [60, 77]],
    ]) {
      const [x, y] = await at(point);
      await page.mouse.click(x, y);
      await page.waitForFunction(
        async (count) =>
          (
            (await window.app.document()).objects["night-window"].passes
              .passes[1].mask.picks ?? []
          ).length === count,
        count,
        { timeout: 15_000 },
      );
    }
    // The holes of the stars filled up to 5 mm² rather than 3, in the field of the mask.
    await page.fill('#panel-inspector [data-pass-field="fillHoles"]', "5");
    await page.press('#panel-inspector [data-pass-field="fillHoles"]', "Tab");
    await page.waitForFunction(
      async () =>
        (await window.app.document()).objects["night-window"].passes.passes[1]
          .mask.fillHoles === 5,
      undefined,
      { timeout: 15_000 },
    );
    // The stars, their middles and the boat: 3656 of 80000 pixels.
    await page.waitForFunction(
      () => document.querySelector("#canvas")?.dataset.passShare === "4.6",
      undefined,
      { timeout: 15_000 },
    );
    const mask = (await passesOf("night-window")).passes[1].mask;
    expect(
      mask.picks.length === 2 && mask.picks.every((pick) => !pick.keep),
      `The picks of the white are ${JSON.stringify(mask.picks)}.`,
    );
    await page.click('#panel-inspector [data-act="pass:tool:pick"]');
    // On the material, with the white; then back to the mask.
    await page.click('#panel-inspector [data-act="pass:look:white"]');
    await page.waitForFunction(
      () => document.querySelector("#canvas")?.dataset.passes === "white",
    );
    await page.click('#panel-inspector [data-act="pass:look:white"]');
    // Open all: a project for each print, saved beside the project, no dialog.
    await page.click('#panel-inspector [data-act="pass:open-all"]');
    const [colour, white] = await got(2);
    expect(
      /– (Print|Druck) 1 \((Colour|Farbe)\)\.xs$/.test(colour) &&
        /– (Print|Druck) 2 \((White|Weiß)\)\.xs$/.test(white),
      `xTool Studio got ${JSON.stringify(opened())}.`,
    );
    const colourXs = xsOf(colour);
    const whiteXs = xsOf(white);
    // The first print has both pictures, the one without passes as it always prints;
    // the second the white alone, of the picture with passes.
    expect(
      colourXs.inks.includes("C") &&
        colourXs.pictures.length === 2 &&
        whiteXs.inks.join() === "W",
      `The inks of the prints are ${JSON.stringify([colourXs.inks, whiteXs.inks])}.`,
    );
    // The white's picture, mirrored: clear sky and sea, the boat and a star's middle
    // white ink.
    const [sky, sea, boat, middle] = await alphasAt(whiteXs.pictures[0], [
      [0.5, 0.1],
      [0.75, 0.85],
      [1 - 0.675, 0.65],
      [1 - 0.25, 0.25],
    ]);
    expect(
      whiteXs.pictures.length === 1 &&
        sky === 0 &&
        sea === 0 &&
        boat === 255 &&
        middle === 255,
      `The white print is clear at ${[sky, sea, boat, middle]} (sky, sea, boat, star).`,
    );
    // As the chat agent: the same on the other picture in three calls.
    if (client) {
      const call = (name, input) => callTool(client, name, input);
      const made = await call("add_print_pass", {
        id: "night-chat",
        preset: "acrylic",
      });
      const masked = await call("set_pass_mask", {
        id: "night-chat",
        print: 2,
        take_off: [
          [170, 62],
          [160, 77],
        ],
        fill_holes: 5,
      });
      expect(
        made.passes.length === 2 && masked.passes[1].printsOnPercent === 4.6,
        `The chat's white prints on ${JSON.stringify(masked.passes)}.`,
      );
      const went = await call("open_in_xtool", { print: 2 });
      const again = (await got(3)).at(-1);
      const chatXs = xsOf(again);
      // Both pictures print their white now, each with the sky and the sea clear.
      const clear = await Promise.all(
        chatXs.pictures.map((picture) =>
          alphasAt(picture, [
            [0.5, 0.1],
            [1 - 0.675, 0.65],
          ]),
        ),
      );
      expect(
        went.opened &&
          went.print === 2 &&
          chatXs.inks.join() === "W" &&
          clear.length === 2 &&
          clear.every(([sky, boat]) => sky === 0 && boat === 255),
        `open_in_xtool print 2 answered ${JSON.stringify(went)}, its file ${again} is clear at ${JSON.stringify(clear)} (sky, boat).`,
      );
      // White on the O1 is a print of its own: a shape filled white is refused.
      const whiteShape = await client.callTool({
        name: "add_shape",
        arguments: {
          kind: "rect",
          x: 150,
          y: 60,
          width: 10,
          height: 10,
          fill: "#ffffff",
          layer: "night-print",
        },
      });
      const said = whiteShape.content.find(
        (each) => each.type === "text",
      )?.text;
      expect(
        whiteShape.isError && /add_print_pass/.test(said ?? ""),
        `A shape filled white on the O1 answered ${said}.`,
      );
    } else {
      console.log(
        "The print passes from the chat go untested here: another Promptline holds the port of MCP.",
      );
    }
    // What the white's mask covers, measured a moment after the change for the ink.
    await page.waitForFunction(
      async () => {
        const covers = (await window.app.document()).objects["night-window"]
          .passes.passes[1].covers;
        return covers && Math.round(covers.share * 1000) / 10 === 4.6;
      },
      undefined,
      { timeout: 15_000 },
    );
    // The X1 cuts the night light out after: each print becomes a step of its own.
    const outlined = await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit("The outline of the night light", [
        {
          type: "add-layer",
          layer: {
            ...shown.layers[0],
            id: "night-cut",
            name: "Night cut",
            process: "cut",
            objects: [],
            visible: true,
            locked: false,
          },
          index: 0,
        },
        {
          type: "add-object",
          layer: "night-cut",
          index: 0,
          object: {
            id: "night-outline",
            kind: "rect",
            name: "Outline",
            transform: [1, 0, 0, 1, 45, 55],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 150,
            height: 30,
            cornerRadius: 0,
          },
        },
      ]);
    });
    expect(!outlined, `The outline was refused: ${outlined}.`);
    await page.waitForFunction(
      () =>
        !document.querySelector("#step-bar").hidden &&
        document.querySelectorAll("#step-bar .device-step-chip").length === 3,
      undefined,
      { timeout: 15_000 },
    );
    const stepBar = await page.textContent("#step-bar");
    expect(
      /1 · O1 (prints|drucken) (pass|Durchgang) 1/.test(stepBar) &&
        /2 · O1 (prints|drucken) (pass|Durchgang) 2/.test(stepBar) &&
        /3 · X1 (cuts|schneiden)/.test(stepBar),
      `The bar of the steps says "${stepBar}".`,
    );
    // The white's own button opens its step: it asks first, as the colour isn't done.
    const files = opened().length;
    await page.click('#panel-inspector [data-act="pass:open:1"]');
    await page.waitForSelector("#alert[open]");
    await page.click('#alert button[data-answer="0"]');
    const [whiteStep] = await got(files + 1).then((all) => all.slice(-1));
    const whiteStepXs = xsOf(whiteStep);
    expect(
      /– 2 · O1 (prints|drucken) (pass|Durchgang) 2\.xs$/.test(whiteStep) &&
        whiteStepXs.inks.every((ink) => ink === "W") &&
        whiteStepXs.marks === 0,
      `The white's step gave xTool Studio ${whiteStep} with ${JSON.stringify(whiteStepXs.inks)} and ${whiteStepXs.marks} parts of alignment marks.`,
    );
    // Opening it placed the alignment marks for the X1, which print with the first print alone.
    const placedMarks = await page.evaluate(
      async () =>
        Object.values((await window.app.document()).objects).filter((each) =>
          /^(Alignment mark|Ausrichtmarke)/.test(each.name),
        ).length,
    );
    expect(
      placedMarks === 6,
      `The plate holds ${placedMarks} parts of alignment marks.`,
    );
    await page.waitForFunction(
      () =>
        document
          .querySelector('#step-bar [data-step="0:o1:1"]')
          ?.classList.contains("state-opened"),
      undefined,
      { timeout: 15_000 },
    );
    // The colour's step from the bar opens without a question.
    await page.click('#step-bar [data-step-open="0:o1:0"]');
    const [colourStep] = (await got(files + 2)).slice(-1);
    const colourStepXs = xsOf(colourStep);
    expect(
      /– 1 · O1 (prints|drucken) (pass|Durchgang) 1\.xs$/.test(colourStep) &&
        colourStepXs.inks.includes("C") &&
        colourStepXs.marks === 6,
      `The colour's step gave xTool Studio ${colourStep} with ${colourStepXs.marks} parts of alignment marks.`,
    );
    if (client) {
      // The chat names the step of each print, and opens the plate step by step.
      const listed = await callTool(client, "list_print_passes", {
        id: "night-window",
      });
      const whole = await client.callTool({
        name: "open_in_xtool",
        arguments: { print: 2 },
      });
      const refusal = whole.content.find((each) => each.type === "text")?.text;
      expect(
        listed.pictures[0].passes.map((pass) => pass.step).join() === "1,2" &&
          whole.isError &&
          /open_step_in_xtool/.test(refusal ?? ""),
        `list_print_passes says ${JSON.stringify(listed.pictures[0].passes.map((pass) => pass.step))}, open_in_xtool print 2 answered ${refusal}.`,
      );
    }
  } finally {
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.o1PassesSave;
      if (was === null) {
        delete process.env.PROMPTLINE_XTOOL_STAND_IN;
      } else {
        process.env.PROMPTLINE_XTOOL_STAND_IN = was;
      }
    }, before);
    await client?.close();
    await page.evaluate((id) => {
      void window.app.closeTab(id);
    }, tab);
    await page.waitForFunction(
      (id) =>
        !document.querySelector(`#doc-tabs [data-tab="${id}"]`) ||
        document.querySelector("#alert")?.open,
      tab,
      { timeout: 15_000 },
    );
    if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
      await page.click('#alert button[data-answer="1"]');
    }
    await page.waitForFunction(
      (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      tab,
      { timeout: 15_000 },
    );
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

async function o1PrintSteps(page) {
  const client = await mcpClient(page, "e2e-o1-print");
  if (!client) {
    console.log(
      "What the O1 prints goes unchecked here: another Promptline holds the port.",
    );
    return;
  }
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const template = shown.layers[0];
    const style = { fill: null, stroke: "#000000", strokeWidth: 0.1 };
    const rect = (id, x, y) => ({
      id,
      name: id,
      kind: "rect",
      transform: [1, 0, 0, 1, x, y],
      style,
      process: null,
      width: 40,
      height: 30,
      cornerRadius: 0,
    });
    await window.app.edit("Prints on the O1", [
      {
        type: "set-artboard",
        artboard: { ...shown.artboard, machine: "o1", width: 330, height: 420 },
      },
      {
        type: "add-layer",
        layer: {
          ...template,
          id: "probe-print",
          name: "Probe print",
          process: "print-and-cut",
          objects: [],
          visible: true,
          locked: false,
        },
        index: 0,
      },
      {
        type: "add-object",
        layer: "probe-print",
        index: 0,
        object: rect("print-a", 20, 40),
      },
      {
        type: "add-object",
        layer: "probe-print",
        index: 1,
        object: rect("print-b", 40, 50),
      },
      {
        type: "add-object",
        layer: "probe-print",
        index: 2,
        object: {
          id: "print-line",
          name: "print-line",
          kind: "path",
          d: "M 20 120 L 80 120",
          transform: [1, 0, 0, 1, 0, 0],
          style,
          process: null,
        },
      },
    ]);
    return shown.artboard;
  });
  // The findings of the probe's prints, by their kinds.
  const printed = async () => {
    const checked = await callTool(client, "check_document");
    return [
      ...new Set(
        checked.findings
          .filter((each) =>
            each.places.some((place) => place.key.includes("print-")),
          )
          .map((each) => each.kind),
      ),
    ].sort();
  };
  const onO1 = await printed();
  const parts = await callTool(client, "list_parts");
  const printParts = parts.parts.filter((part) => part.id.startsWith("print-"));
  // On the C1, which cuts round what it prints, the open line and the crossing count.
  await page.evaluate(
    (artboard) =>
      window.app.edit("Prints on the C1", [
        {
          type: "set-artboard",
          artboard: { ...artboard, machine: "c1", width: 330, height: 420 },
        },
      ]),
    before,
  );
  const onC1 = await printed();
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await client.close();
  expect(
    !onO1.includes("open-cut") &&
      !onO1.includes("crossing") &&
      printParts.length === 0 &&
      onC1.includes("open-cut") &&
      onC1.includes("crossing"),
    `The prints found ${JSON.stringify({ onO1, onC1, printParts })}.`,
  );
}

/**
 * The modules of the X1: the settings choose the diode for engraving, and the drawing
 * on the X1 takes it at once with the values of its plywood for the diode, as one step
 * that undo takes back; the menu of a layer gives it a module of its own. Everything
 * is put back as it was.
 */
async function laserModulesSteps(page) {
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const id = shown.layers[0].id;
    await window.app.edit("Engrave on the X1", [
      {
        type: "set-artboard",
        artboard: { ...shown.artboard, machine: "x1" },
      },
      {
        type: "update-layer",
        id,
        patch: { process: "engrave-vector", laser: undefined },
      },
      {
        type: "set-material",
        material: { id: "plywood-3", name: "Birch plywood 3 mm" },
      },
    ]);
    return { id, json: JSON.stringify(shown) };
  });
  const select = `#layers li.layer[data-layer="${before.id}"] select[data-act="module"]`;
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === "55@co2",
    select,
    { timeout: 5_000 },
  );
  await page.click('[data-command="settings"]');
  await page.waitForSelector("#setting-engraveModule");
  await page.selectOption("#setting-engraveModule", "20@blue");
  await page.waitForFunction(
    async (selector) => {
      const shown = await window.app.document();
      const laser = shown.layers[0].laser;
      return (
        document.querySelector(selector)?.value === "20@blue" &&
        laser?.power === 55 &&
        laser?.speed === 550 &&
        shown.layers[0].module === undefined
      );
    },
    select,
    { timeout: 5_000 },
  );
  const chosen = await page.evaluate(async () => ({
    settings: (await window.app.settings()).engraveModule,
    options: [
      ...document.querySelectorAll("#setting-engraveModule option"),
    ].map((option) => option.textContent),
  }));
  expect(
    chosen.settings === "20@blue" &&
      chosen.options.join(",") ===
        "CO₂ 55 W,Diode 20 W,Fiber 30 W,UV 5 W,MOPA 60 W",
    `The settings of the modules are ${JSON.stringify(chosen)}.`,
  );
  await page.click("#settings [data-close]");
  await page.waitForSelector("#settings", { state: "hidden" });
  // On the diode the row shows what xTool Studio shows for an area: the beam and the
  // lines per cm; the beam changes as one step.
  const row = `#layers li.layer[data-layer="${before.id}"] .laser`;
  const shown = await page.evaluate(
    (selector) => ({
      lines: document.querySelector(`${selector} [name="laser-lines"]`)?.value,
      beam: document.querySelector(`${selector} [name="laser-beam"]`)?.value,
    }),
    row,
  );
  expect(
    shown.lines === "140" && shown.beam === "swing",
    `The diode's row shows ${JSON.stringify(shown)}.`,
  );
  await page.evaluate((selector) => {
    const menu = document.querySelector(`${selector} [name="laser-beam"]`);
    menu.value = "vertical";
    menu.dispatchEvent(new Event("change", { bubbles: true }));
  }, row);
  await page.waitForFunction(
    async () =>
      (await window.app.document()).layers[0].laser?.beam === "vertical",
    null,
    { timeout: 5_000 },
  );
  // The menu of the layer: a module of its own, which the drawing keeps; the panel of
  // the layers may be closed, so the change comes as the menu sends it.
  await page.evaluate((selector) => {
    const menu = document.querySelector(selector);
    menu.value = "30@red";
    menu.dispatchEvent(new Event("change", { bubbles: true }));
  }, select);
  await page.waitForFunction(
    async () => (await window.app.document()).layers[0].module === "30@red",
    null,
    { timeout: 5_000 },
  );
  // Back: the layer's module, its beam, the step of the settings, the setting, the
  // drawing.
  await page.evaluate(async () => {
    await window.app.undo();
    await window.app.undo();
    await window.app.undo();
    await window.app.setSettings({ engraveModule: "55@co2" });
    await window.app.undo();
  });
  const after = await page.evaluate(async () =>
    JSON.stringify(await window.app.document()),
  );
  expect(
    after === before.json,
    "Undo didn't bring the drawing back from the laser modules.",
  );
}

/**
 * A plate on a machine of its own, and a plate on both sides, as the user makes them
 * in the inspector and as the agent makes them with its tools. The second plate goes
 * to the O1 and back to the X1 of the artboard; the first is engraved on both sides,
 * its back's plate shown, turned upside down, found by a frame, and one side again.
 * The agent does the same, and set_laser_modules names a layer whose module xTool
 * Studio recommends nothing for. The drawing is as it was after.
 */
async function plateMachinesSteps(page) {
  const before = await page.evaluate(async () => {
    const shown = await window.app.document();
    const id = shown.layers[0].id;
    const refused = await window.app.edit("Two plates", [
      ...Object.keys(shown.objects).map((each) => ({
        type: "remove-object",
        id: each,
      })),
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      {
        type: "set-artboard",
        artboard: { width: 615, height: 320, machine: "x1" },
      },
      { type: "update-layer", id, patch: { process: "cut", visible: true } },
      {
        type: "set-material",
        material: { id: "plywood-3", name: "Birch plywood 3 mm" },
      },
      {
        type: "add-object",
        layer: id,
        index: 0,
        object: {
          id: "two-sided",
          kind: "rect",
          name: "Two sided",
          transform: [1, 0, 0, 1, 40, 30],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 60,
          height: 40,
          cornerRadius: 0,
        },
      },
      { type: "set-plates", plates: 2 },
    ]);
    return { refused, steps: (await window.app.history()).done.length };
  });
  expect(!before.refused, `The two plates were refused: ${before.refused}.`);
  const documentOf = () => page.evaluate(() => window.app.document());
  const waitFor = (test, what) =>
    page.waitForFunction(test, null, { timeout: 10_000 }).catch(async () => {
      throw new Error(
        `${what}: ${JSON.stringify(await documentOf()).slice(0, 600)}`,
      );
    });
  // The second plate shown, with nothing selected, the inspector offers its machines.
  await page.click('#plate-bar [data-plate="1"]');
  await page.waitForSelector(
    '#plate-bar [data-plate="1"][aria-pressed="true"]',
  );
  await page.click('[data-panel="inspector"]');
  await page.waitForSelector(
    '#panel-inspector [data-act="plate-machine:x1"][aria-pressed="true"]',
    { timeout: 5_000 },
  );
  await page.click('#panel-inspector [data-act="plate-machine:o1"]');
  await waitFor(
    async () =>
      (await window.app.document()).plateMachines?.[1] === "o1" &&
      /O1/.test(
        document.querySelector('#plate-bar [data-plate="1"] span')
          ?.textContent ?? "",
      ),
    "The second plate didn't go to the O1",
  );
  const onO1 = await page.evaluate(() => ({
    head: document.querySelector("#panel-inspector .inspect-head span")
      ?.textContent,
    back: document.querySelector('#panel-inspector [data-act="plate-back"]'),
  }));
  expect(
    /330 × 420 mm · xTool O1/.test(onO1.head ?? "") && onO1.back === null,
    `The O1's plate shows ${JSON.stringify(onO1)} in the inspector.`,
  );
  // Like Plate 1 again: the artboard's machine.
  await page.click('#panel-inspector [data-act="plate-machine:"]');
  await waitFor(
    async () =>
      ((await window.app.document()).plateMachines ?? []).every(
        (machine) => machine === "",
      ),
    "The second plate didn't go back to the artboard's machine",
  );
  // The first plate on both sides: its back's plate comes after it and shows.
  await page.click('#plate-bar [data-plate="0"]');
  await page.waitForSelector(
    '#plate-bar [data-plate="0"][aria-pressed="true"]',
  );
  await page.click('#panel-inspector [data-act="plate-back"]');
  await waitFor(async () => {
    const shown = await window.app.document();
    return (
      shown.plates === 3 &&
      shown.plateBacks?.[0]?.plate === 0 &&
      (await window.app.plate()) === 1
    );
  }, "Both sides of the first plate didn't come");
  const sides = await page.evaluate(() => ({
    bar: [...document.querySelectorAll("#plate-bar .plate span")].map(
      (each) => each.textContent,
    ),
    tags: [...document.querySelectorAll("#plate-tags .plate-tag")].map(
      (each) => each.textContent,
    ),
    head: document.querySelector("#panel-inspector .inspect-head span")
      ?.textContent,
  }));
  expect(
    /front|Vorderseite/.test(sides.bar[0] ?? "") &&
      /back|Rückseite/.test(sides.bar[1] ?? "") &&
      /front|Vorderseite/.test(sides.tags[0] ?? "") &&
      /back of plate 1|Rückseite von Platte 1/.test(sides.head ?? ""),
    `The two sides show as ${JSON.stringify(sides)}.`,
  );
  await page.click('#panel-inspector [data-act="plate-flip:upside-down"]');
  await waitFor(
    async () =>
      (await window.app.document()).plateBacks?.[0]?.flip === "upside-down",
    "The blank didn't turn upside down",
  );
  await page.waitForSelector('#panel-inspector [data-act="plate-align:frame"]');
  await page.click('#panel-inspector [data-act="plate-align:frame"]');
  await waitFor(
    async () =>
      (await window.app.document()).plateBacks?.[0]?.align === "frame",
    "The blank isn't found by a frame",
  );
  // The front makes the frame last, the back cuts the part turned over: the check
  // finds no engraving off the blank.
  await page.click('#panel-inspector [data-act="plate-one-side"]');
  await waitFor(async () => {
    const shown = await window.app.document();
    return shown.plates === 2 && shown.plateBacks === undefined;
  }, "One side only kept the back");
  // The agent does the same with its tools, and is refused where the window offers no
  // button.
  const client = await mcpClient(page, "e2e-plate-machines");
  if (!client) {
    console.log(
      "The agent's plates of their own machines go untested here: another Promptline holds the port.",
    );
  } else {
    const machine = await callTool(client, "set_plate_machine", {
      plate: 2,
      machine: "o1",
    });
    const listed = await callTool(client, "list_plates");
    expect(
      machine.changed === true &&
        listed.plates[1].machine === "o1" &&
        listed.plates[1].own === true &&
        listed.plates[1].width === 330,
      `set_plate_machine made ${JSON.stringify({ machine, listed })}.`,
    );
    const refused = await client.callTool({
      name: "set_plate_back",
      arguments: { plate: 2 },
    });
    expect(
      refused.isError === true,
      "set_plate_back turned over a plate on the O1.",
    );
    await callTool(client, "set_plate_machine", { plate: 2, machine: "" });
    const back = await callTool(client, "set_plate_back", {
      plate: 1,
      flip: "sideways",
      align: "jig",
    });
    expect(
      back.front === 1 &&
        back.back === 2 &&
        back.blank !== null &&
        back.turnedParts.length === 1,
      `set_plate_back made ${JSON.stringify(back)}.`,
    );
    await page.waitForFunction(
      () =>
        /back|Rückseite/.test(
          document.querySelector('#plate-bar [data-plate="1"] span')
            ?.textContent ?? "",
        ),
      null,
      { timeout: 5_000 },
    );
    const sided = await callTool(client, "list_plates");
    expect(
      sided.plates[0].side === "front" && sided.plates[1].side === "back",
      `list_plates lists ${JSON.stringify(sided.plates)}.`,
    );
    await callTool(client, "set_plate_back", { plate: 1, remove: true });
    // The fiber on plywood: xTool Studio recommends nothing for it.
    const modules = await callTool(client, "set_laser_modules", {
      cut: "30@red",
    });
    expect(
      modules.unsuited.length >= 1,
      `set_laser_modules named ${JSON.stringify(modules)}.`,
    );
    await page.evaluate(() => window.app.undo());
    await page.evaluate(() => window.app.setSettings({ cutModule: "55@co2" }));
    await client.close();
  }
  // Back to the drawing before the plates.
  const back = await page.evaluate(async (steps) => {
    for (
      let left = (await window.app.history()).done.length - (steps - 1);
      left > 0;
      left -= 1
    ) {
      await window.app.undo();
    }
    return (await window.app.document()).plates ?? 1;
  }, before.steps);
  expect(back === 1, `Undo left ${back} plates.`);
}

/**
 * The grid on every plate, as on the first: with all plates in view, the lines of the
 * grid show on the second plate as they do on the artboard, read from the pixels of
 * the window where they lie and beside them. Once they showed only on the first
 * plate.
 */
async function gridOnPlatesSteps(page) {
  const hidden =
    (await page.getAttribute("#toggle-grid", "aria-pressed")) === "false";
  if (hidden) {
    await page.click("#toggle-grid");
    await page.waitForSelector('#toggle-grid[aria-pressed="true"]');
    await page.waitForTimeout(500);
  }
  try {
    // Where lines of the grid inside the first two plates cross rows from their top
    // to their bottom, in pixels of the screen: the line and a pixel to each side,
    // and four pixels left and right of it, where the sheet is bare.
    const samples = await page.evaluate(async () => {
      const shown = await window.app.document();
      const canvas = document.querySelector("#canvas");
      const frame = canvas.getBoundingClientRect();
      const [scale, offsetX, offsetY] = canvas.dataset.view
        .split(",")
        .map(Number);
      const ratio = window.devicePixelRatio;
      const round = (value) => Number(value.toPrecision(12));
      let minor = Number(document.querySelector("#grid-spacing")?.value);
      if (!(minor > 0)) {
        minor = 0.1;
        while (minor * scale < 6 && minor < 1000) {
          minor = round(minor * 10);
        }
      }
      const major = round(minor * 10);
      const strength = Math.min(1, Math.max(0, (minor * scale - 6) / 12));
      const { width, height } = shown.artboard;
      // The second plate lies a tenth of the width to the right, at least 20 mm.
      const across = Math.max(20, Math.round(width / 10 / 5) * 5);
      // The thick lines inside a plate or, where the zoom leaves none inside, the
      // thin ones where they show at least half as strong.
      const step = width > major ? major : strength >= 0.5 ? minor : width;
      const xs = [];
      for (let x = step; x < width - 1e-6 && xs.length < 4; x += step) {
        xs.push(x);
      }
      const shows = (element) =>
        element?.id === "canvas" || element?.id === "canvas-software";
      return [0, width + across].map((corner, plate) => {
        const rows = [];
        for (const x of xs) {
          const column = Math.round((offsetX + (corner + x) * scale) * ratio);
          for (let at = 1; at < 10; at += 1) {
            const row = Math.round(
              (offsetY + (height * at * scale) / 10) * ratio,
            );
            if (
              !shows(
                document.elementFromPoint(
                  frame.left + column / ratio,
                  frame.top + row / ratio,
                ),
              )
            ) {
              continue;
            }
            rows.push(
              [-1, 0, 1, -4, 4].map((shift) => [
                (column + shift + 0.5) / (frame.width * ratio),
                (row + 0.5) / (frame.height * ratio),
              ]),
            );
          }
        }
        return { plate: plate + 1, step, rows };
      });
    });
    const box = await page.locator("#canvas").boundingBox();
    const png = (await page.screenshot({ clip: box })).toString("base64");
    const found = [];
    for (const { plate, step, rows } of samples) {
      const colours = await coloursAt(page, png, rows.flat());
      const sums = colours.map(([red, green, blue]) => red + green + blue);
      let bare = 0;
      let lined = 0;
      for (let at = 0; at < rows.length; at += 1) {
        const [before, on, after, left, right] = sums.slice(at * 5, at * 5 + 5);
        // Bare sheet on both sides, and the line apart from it.
        if (Math.abs(left - right) <= 6) {
          bare += 1;
          const sheet = (left + right) / 2;
          if (
            Math.max(
              ...[before, on, after].map((sum) => Math.abs(sum - sheet)),
            ) > 12
          ) {
            lined += 1;
          }
        }
      }
      found.push({ plate, step, rows: rows.length, bare, lined });
    }
    expect(
      found.length === 2 &&
        found.every(({ bare, lined }) => bare >= 4 && lined >= bare / 2),
      `The grid doesn't show on every plate: ${JSON.stringify(found)}.`,
    );
  } finally {
    if (hidden) {
      await page.click("#toggle-grid");
    }
  }
}

/**
 * The names of the plates and a sketch on any plate, as a user meets them with three
 * plates: a double click on the second plate names it Eiche, which the bar and the
 * tag over the plate show beside its number, and Escape keeps the old name of
 * another; the sketch of the window offers each plate by its number and name, and a
 * plate chosen keeps the strokes drawn. The agent shows a plate by its name, as a
 * click does: the window marks it and glides to it. The paired phone shows the
 * numbers and the name over the plates, and its sketch starts on the plate that its
 * canvas shows and offers the others; a plate that the agent shows, the phone marks
 * and glides to as well.
 */
async function plateNamesSteps(page, app) {
  await page.dblclick('#plate-bar [data-plate="1"]');
  await page.waitForSelector('#plate-bar .plate-name[data-plate-name="1"]');
  await page.fill("#plate-bar .plate-name", "Eiche");
  await page.press("#plate-bar .plate-name", "Enter");
  await page.waitForFunction(
    () =>
      /^(Plate|Platte) 2 · Eiche$/.test(
        document.querySelector('#plate-bar [data-plate="1"] b')?.textContent ??
          "",
      ),
    null,
    { timeout: 5_000 },
  );
  const named = await page.evaluate(async () => ({
    names: (await window.app.document()).plateNames,
    tag: document.querySelector('#plate-tags [data-plate="1"]')?.textContent,
    first: document.querySelector('#plate-tags [data-plate="0"]')?.textContent,
  }));
  expect(
    JSON.stringify(named.names) === '["","Eiche"]' &&
      /^(Plate|Platte) 2 · Eiche$/.test(named.tag ?? "") &&
      /^(Plate|Platte) 1$/.test(named.first ?? ""),
    `Naming the second plate made ${JSON.stringify(named)}.`,
  );
  // Escape keeps the old name: the first plate stays without one.
  await page.dblclick('#plate-bar [data-plate="0"]');
  await page.waitForSelector('#plate-bar .plate-name[data-plate-name="0"]');
  await page.fill("#plate-bar .plate-name", "Buche");
  await page.press("#plate-bar .plate-name", "Escape");
  await page.waitForSelector('#plate-bar button[data-plate="0"]');
  expect(
    JSON.stringify(
      await page.evaluate(async () => (await window.app.document()).plateNames),
    ) === '["","Eiche"]',
    "Escape in the field of the name of a plate named it all the same.",
  );
  // The name over a plate: a click makes it the plate shown and the view stays, a
  // double click names it there. All plates in view first, their names with them.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "zoom-fit",
    ),
  );
  await page.waitForTimeout(1_000);
  await gridOnPlatesSteps(page);
  const shownBefore = await page.$eval(
    '#plate-bar button[aria-pressed="true"]',
    (button) => button.dataset.plate,
  );
  const other = shownBefore === "0" ? "1" : "0";
  const viewBefore = await page.$eval(
    `#plate-tags [data-plate="${other}"]`,
    (tag) => tag.style.left,
  );
  await page.click(`#plate-tags [data-plate="${other}"]`);
  await page.waitForSelector(
    `#plate-bar [data-plate="${other}"][aria-pressed="true"]`,
  );
  const tagShown = await page.$eval(
    `#plate-tags [data-plate="${other}"]`,
    (tag) => ({
      pressed: tag.getAttribute("aria-pressed"),
      left: tag.style.left,
    }),
  );
  expect(
    tagShown.pressed === "true" && tagShown.left === viewBefore,
    `A click on the name over plate ${Number(other) + 1} made ${JSON.stringify(tagShown)}, before at ${viewBefore}.`,
  );
  await page.dblclick('#plate-tags [data-plate="0"]');
  await page.waitForSelector('#plate-tags .plate-name[data-plate-name="0"]');
  await page.fill("#plate-tags .plate-name", "Buche");
  await page.press("#plate-tags .plate-name", "Enter");
  await page.waitForFunction(
    async () =>
      JSON.stringify((await window.app.document()).plateNames) ===
      '["Buche","Eiche"]',
    null,
    { timeout: 5_000 },
  );
  // An empty name takes it away again.
  await page.dblclick('#plate-tags [data-plate="0"]');
  await page.waitForSelector('#plate-tags .plate-name[data-plate-name="0"]');
  await page.fill("#plate-tags .plate-name", "");
  await page.press("#plate-tags .plate-name", "Enter");
  await page.waitForFunction(
    async () =>
      JSON.stringify((await window.app.document()).plateNames) ===
      '["","Eiche"]',
    null,
    { timeout: 5_000 },
  );
  await page.click(`#plate-tags [data-plate="${shownBefore}"]`);
  await page.waitForSelector(
    `#plate-bar [data-plate="${shownBefore}"][aria-pressed="true"]`,
  );
  // The sketch of the window: what the canvas shows, or any plate, by its name.
  await page.click('[data-panel="chat"]');
  await page.click(".composer .sketch");
  await page.waitForSelector("#sketch-sheet[open] [data-sketch-place]");
  const places = await page.$$eval(
    "#sketch-sheet [data-sketch-place] option",
    (options) => options.map((option) => [option.value, option.textContent]),
  );
  expect(
    places.length === 4 &&
      places[0][0] === "view" &&
      /^(Plate|Platte) 2 · Eiche$/.test(places[2][1]) &&
      places[3][0] === "2",
    `The sketch offers ${JSON.stringify(places)}.`,
  );
  const paper = await page.locator("#sketch-sheet .sketch-ink").boundingBox();
  await page.mouse.move(
    paper.x + paper.width * 0.3,
    paper.y + paper.height * 0.3,
  );
  await page.mouse.down();
  await page.mouse.move(
    paper.x + paper.width * 0.6,
    paper.y + paper.height * 0.6,
    {
      steps: 5,
    },
  );
  await page.mouse.up();
  await page.selectOption("#sketch-sheet [data-sketch-place]", "1");
  // The paper takes the shape of the plate, and the stroke stays on it.
  await page.waitForFunction(
    () => {
      const ink = document.querySelector("#sketch-sheet .sketch-ink");
      const data = ink
        ?.getContext("2d")
        ?.getImageData(0, 0, ink.width, ink.height).data;
      let drawn = 0;
      for (let at = 3; at < (data?.length ?? 0); at += 4) {
        drawn += data[at] > 0 ? 1 : 0;
      }
      return drawn > 20;
    },
    null,
    { timeout: 5_000 },
  );
  expect(
    !(await page.isDisabled('#sketch-sheet [data-sketch="send"]')),
    "Choosing another plate for the sketch lost its stroke.",
  );
  await page.click('#sketch-sheet [data-sketch="cancel"]');
  await page.waitForSelector("#sketch-sheet:not([open])", {
    state: "attached",
  });
  const agent = await agentShowsPlateSteps(page, app, shownBefore);
  await agentViewSteps(page);
  const phone = await pairPhone(page, app);
  if (!phone) {
    await agent?.close();
    console.log(
      "The plates on the phone go untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests them.",
    );
    return;
  }
  try {
    await phone.click('[data-tab="canvas"]');
    await phone.waitForFunction(
      () => document.querySelectorAll("#canvas .plate-tag").length === 3,
      null,
      { timeout: 10_000 },
    );
    // The names are lines of the page over the drawing, whole, never cut short.
    const tags = await phone.$$eval("#canvas .plate-names .plate-tag", (each) =>
      each.map((tag) => ({
        text: tag.textContent,
        size: Number.parseFloat(getComputedStyle(tag).fontSize),
        high: tag.getBoundingClientRect().height,
        top: tag.getBoundingClientRect().top,
        cut: tag.scrollWidth > tag.clientWidth + 1,
      })),
    );
    const board = await phone.$eval("#canvas .artboard", (each) =>
      each.getBoundingClientRect(),
    );
    expect(
      /^(Plate|Platte) 1$/.test(tags[0].text) &&
        /^(Plate|Platte) 2 · Eiche$/.test(tags[1].text) &&
        tags.every(
          (tag) => tag.size > 0 && tag.high > 8 && tag.high < 40 && !tag.cut,
        ) &&
        tags[0].top >= board.top - 30 &&
        tags[0].top < board.top,
      `The phone names the plates ${JSON.stringify({ tags, top: board.top })}.`,
    );
    await phone.click('[data-tab="chat"]');
    await phone.click("#composer .sketch-open");
    await phone.waitForSelector("#sketch[open] [data-sketch-place]");
    const onPhone = await phone.$$eval(
      "#sketch [data-sketch-place] option",
      (options) => ({
        chosen: options.find((option) => option.selected)?.value,
        names: options.map((option) => option.textContent),
      }),
    );
    expect(
      onPhone.names.length === 3 &&
        /^(Plate|Platte) 2 · Eiche$/.test(onPhone.names[1]) &&
        onPhone.chosen === "1",
      `The sketch of the phone offers ${JSON.stringify(onPhone)}.`,
    );
    const pad = await phone.locator("#sketch .sketch-ink").boundingBox();
    await phone.mouse.move(pad.x + pad.width * 0.3, pad.y + pad.height * 0.3);
    await phone.mouse.down();
    await phone.mouse.move(pad.x + pad.width * 0.6, pad.y + pad.height * 0.6, {
      steps: 5,
    });
    await phone.mouse.up();
    await phone.selectOption("#sketch [data-sketch-place]", "2");
    await phone.waitForFunction(
      () =>
        document.querySelector("#sketch [data-sketch-place]")?.value === "2" &&
        !document.querySelector('#sketch [data-sketch="send"]')?.disabled,
      null,
      { timeout: 5_000 },
    );
    await phone.click('#sketch [data-sketch="cancel"]');
    if (agent) {
      await phoneFollowsPlateSteps(page, app, phone, agent, shownBefore);
    }
  } finally {
    await agent?.close();
    await unpairPhone(page, phone);
  }
}

/**
 * The agent shows a plate by its name, as the user's click on it does: the bar and
 * the name over the plate mark it, the main process knows it, list_plates says it,
 * and the view glides to it, the plate then filling the canvas; a plate that the
 * drawing doesn't take is refused with those that it does. The plate shown before
 * shows again after, with all the plates in view. Returns the client of the agent,
 * for the phone; null where another Promptline holds the port of the MCP server.
 */
async function agentShowsPlateSteps(page, app, shownBefore) {
  const client = await mcpClient(page, "e2e-show-plate");
  if (!client) {
    console.log(
      "The agent showing a plate goes untested here: another Promptline holds the port.",
    );
    return null;
  }
  const lefts = () =>
    page.$$eval("#plate-tags [data-plate]", (tags) =>
      tags.map((tag) => Number.parseFloat(tag.style.left)),
    );
  const apart = (places) => places[1] - places[0];
  const before = apart(await lefts());
  const shown = await callTool(client, "show_plate", { plate: "eiche" });
  expect(
    shown.plate === 2 && shown.name === "Eiche" && shown.plates === 3,
    `show_plate answered ${JSON.stringify(shown)}.`,
  );
  await page.waitForSelector(
    '#plate-bar [data-plate="1"][aria-pressed="true"]',
    { timeout: 5_000 },
  );
  await page.waitForSelector(
    '#plate-tags [data-plate="1"][aria-pressed="true"]',
    { timeout: 5_000 },
  );
  // The glide ends, and the plate fills the canvas: the plates lie further apart.
  await page.waitForTimeout(800);
  const after = await lefts();
  const canvasBox = await page.locator("#canvas").boundingBox();
  const there = {
    main: await page.evaluate(() => window.app.plate()),
    listed: (await callTool(client, "list_plates")).shown,
    before,
    after: apart(after),
    left: after[1],
    canvas: [canvasBox.x, canvasBox.x + canvasBox.width],
  };
  expect(
    there.main === 1 &&
      there.listed === 2 &&
      there.after > there.before * 1.5 &&
      there.left >= there.canvas[0] &&
      there.left < there.canvas[1],
    `The window didn't glide to the plate that the agent showed: ${JSON.stringify(there)}.`,
  );
  const refused = await client.callTool({
    name: "show_plate",
    arguments: { plate: 9 },
  });
  const why = refused.content.find((each) => each.type === "text")?.text ?? "";
  expect(
    refused.isError && /There is no plate 9: the drawing takes 3/.test(why),
    `show_plate of a plate that the drawing lacks answered ${why}.`,
  );
  await showPlateAgain(page, app, client, shownBefore);
  return client;
}

/**
 * The agent sees the view and changes it as the user's clicks do, so the user
 * watches it: the grid of the status bar turns off and on again, the zoom of the
 * status bar follows, and a selection of the agent is the window's own, which a
 * hidden layer refuses. The view is as it was after.
 */
async function agentViewSteps(page) {
  const client = await mcpClient(page, "e2e-agent-view");
  if (!client) {
    console.log(
      "The agent's view goes untested here: another Promptline holds the port.",
    );
    return;
  }
  try {
    const before = await callTool(client, "get_view");
    expect(
      typeof before.zoom === "number" &&
        Array.isArray(before.selected) &&
        before.plate >= 1 &&
        before.visible.width > 0,
      `get_view answered ${JSON.stringify(before)}.`,
    );
    const pressed = () => page.getAttribute("#toggle-grid", "aria-pressed");
    const gridWas = await pressed();
    const turned = await callTool(client, "set_view", {
      grid: gridWas !== "true",
    });
    await page.waitForFunction(
      (was) =>
        document.querySelector("#toggle-grid")?.getAttribute("aria-pressed") !==
        was,
      gridWas,
      { timeout: 5_000 },
    );
    expect(
      turned.grid === (gridWas !== "true"),
      `set_view of the grid answered ${JSON.stringify(turned)}.`,
    );
    await callTool(client, "set_view", { grid: gridWas === "true" });
    expect(
      (await pressed()) === gridWas,
      "The grid didn't come back as the agent turned it on again.",
    );
    const zoomed = await callTool(client, "set_view", { zoom: "in" });
    await page.waitForTimeout(600);
    const shownZoom = await page.textContent("#zoom");
    expect(
      zoomed.zoom > before.zoom && shownZoom?.includes(String(zoomed.zoom)),
      `The zoom of the agent, ${zoomed.zoom} %, isn't what the status bar shows: ${shownZoom}.`,
    );
    await callTool(client, "set_view", { zoom: "fit" });
    const all = await callTool(client, "select_objects", { all: true });
    const read = await callTool(client, "get_view");
    expect(
      all.selected.length > 0 &&
        JSON.stringify(read.selected) === JSON.stringify(all.selected),
      `The window didn't keep the agent's selection: ${JSON.stringify({ all: all.selected.length, read: read.selected.length })}.`,
    );
    await callTool(client, "select_objects", { none: true });
    expect(
      (await callTool(client, "get_view")).selected.length === 0,
      "The agent's empty selection left objects selected.",
    );
  } finally {
    await client.close();
  }
}

/** The plate shown before shows again, by the agent, with all the plates in view. */
async function showPlateAgain(page, app, client, shownBefore) {
  await callTool(client, "show_plate", { plate: Number(shownBefore) + 1 });
  await page.waitForSelector(
    `#plate-bar [data-plate="${shownBefore}"][aria-pressed="true"]`,
    { timeout: 5_000 },
  );
  await page.waitForTimeout(400);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "zoom-fit",
    ),
  );
  await page.waitForTimeout(600);
}

/**
 * The phone follows a plate that the agent shows: it marks its name over the plate
 * and glides to it, the plate in the middle of its canvas.
 */
async function phoneFollowsPlateSteps(page, app, phone, agent, shownBefore) {
  await phone.click('[data-tab="canvas"]');
  await callTool(agent, "show_plate", { plate: 3 });
  await phone.waitForFunction(
    () =>
      /^(Plate|Platte) 3$/.test(
        document.querySelector('#canvas .plate-tag[aria-current="true"]')
          ?.textContent ?? "",
      ),
    null,
    { timeout: 10_000 },
  );
  await phone.waitForTimeout(800);
  const view = await phone.evaluate(() => {
    const [x, , width] = (
      document.querySelector("#drawing")?.getAttribute("viewBox") ?? ""
    )
      .split(" ")
      .map(Number);
    const third = document.querySelectorAll("#canvas .artboard")[2];
    return {
      middle: x + width / 2,
      plate:
        Number(third?.getAttribute("x") ?? 0) +
        Number(third?.getAttribute("width") ?? 0) / 2,
    };
  });
  expect(
    Math.abs(view.middle - view.plate) < 1,
    `The phone didn't glide to the plate that the agent showed: ${JSON.stringify(view)}.`,
  );
  await showPlateAgain(page, app, agent, shownBefore);
}

/**
 * Several plates, as a user goes: three parts that each take a plate of their own lie
 * on the artboard; Nest lays the second and the third onto plates beside it; the bar
 * of the plates shows three, each with its part; a click shows the second; the sheet
 * of the laser says which plate it runs, and Next Plate opens the third in xTool
 * Studio, which isn't installed here, so the file it wrote says which plate went;
 * Save xTool Files saves a file for each plate; an empty plate added goes again; the
 * parts made smaller, Nest lays them all onto the first plate, and the plates that it
 * emptied go.
 */
/**
 * The photo of the bed under any plate: one taken on the first plate, while the third
 * is shown, the sheet of the laser says lies under the first, and its button lays it
 * under the third as one step, with what the camera found on it; undo lays it back.
 * The photo goes again after, so that the nesting after it fills the whole plates.
 */
async function bedUnderPlateSteps(page, command) {
  const photoSrc = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 40;
    const context = canvas.getContext("2d");
    context.fillStyle = "rgb(190,150,100)";
    context.fillRect(0, 0, 40, 40);
    return canvas.toDataURL("image/png");
  });
  await page.evaluate(
    (src) =>
      window.app.edit("Photograph the bed", [
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: false,
            photo: {
              src,
              x: 0,
              y: 0,
              width: 40,
              height: 40,
              taken: "2026-12-10T12:00:00.000Z",
              camera: "far",
              thickness: 3,
            },
            zone: [
              [
                [5, 5],
                [35, 5],
                [35, 35],
                [5, 35],
              ],
            ],
          },
        },
      ]),
    photoSrc,
  );
  // The sheet anew, as it opens: the third plate is shown.
  await page.click('#laser-sheet [data-laser="close"]');
  await command("devices");
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
  await page.waitForSelector("#laser-sheet[open] .laser-plates .bed-elsewhere");
  const elsewhere = await page.textContent("#laser-sheet .bed-elsewhere");
  expect(
    /(plate|Platte) 1\./.test(elsewhere ?? "") &&
      /(Plate|Platte) 3/.test(elsewhere ?? ""),
    `The sheet says of the photo "${elsewhere}".`,
  );
  await page.click('#laser-sheet [data-laser="bed-here"]');
  await page.waitForFunction(
    async () => (await window.app.document()).bed?.plate === 2,
  );
  await page.waitForSelector("#laser-sheet .bed-elsewhere", {
    state: "detached",
  });
  const moved = await page.evaluate(async () => {
    const bed = (await window.app.document()).bed;
    return { zone: bed?.zone?.[0]?.[0], photo: bed?.photo?.x };
  });
  expect(
    JSON.stringify(moved) === JSON.stringify({ zone: [5, 5], photo: 0 }),
    `The photo moved its places on its plate: ${JSON.stringify(moved)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    async () => (await window.app.document()).bed?.plate === undefined,
  );
  // Choosing another plate in the bar of the plates lays the photo under it at once,
  // as one step, which undo takes back.
  await page.click('#laser-sheet [data-laser="close"]');
  await page.click('#plate-bar [data-plate="1"]');
  await page.waitForFunction(
    async () => (await window.app.document()).bed?.plate === 1,
  );
  const followed = await page.evaluate(async () => ({
    step: (await window.app.history()).done.at(-1)?.label,
    zone: (await window.app.document()).bed?.zone?.[0]?.[0],
  }));
  expect(
    followed.step === "Move the bed photo to plate 2" &&
      JSON.stringify(followed.zone) === JSON.stringify([5, 5]),
    `The photo followed the plate chosen: ${JSON.stringify(followed)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    async () => (await window.app.document()).bed?.plate === undefined,
  );
  await page.evaluate(() =>
    window.app.edit("Remove the bed photo", [{ type: "set-bed", bed: null }]),
  );
  // The third plate shown again and the sheet open, as the steps after expect them.
  await page.click('#plate-bar [data-plate="2"]');
  await page.waitForSelector(
    '#plate-bar [data-plate="2"][aria-pressed="true"]',
  );
  await command("devices");
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
  await page.waitForSelector('#laser-sheet[open] [data-laser="close"]');
}

/**
 * The tools of the C1, as the user and the chat agent go, each design opened in xTool
 * Studio by a stand-in that notes each file it would get, no save dialog shown and no
 * xTool Studio started: a card with a name in gold foil from the sheet of the window
 * and an envelope with an address in ink from the chat; a sticker whose picture bleeds;
 * a design of two colours of vinyl, each colour on a plate of its own; the same as heat
 * transfer vinyl, mirrored; and the iron-on templates of a kids' T-shirt for it, each
 * on the mat of the C1, with the guide that the chat offers as a PDF.
 */
async function c1ToolsSteps(page, app) {
  const client = await mcpClient(page, "e2e-c1-tools");
  if (!client) {
    console.log(
      "The tools of the C1 go untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const call = (name, input = {}) => callTool(client, name, input);
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-c1-tools-"));
  const standIn = path.join(folder, "opened.txt");
  /** The files that xTool Studio got, in order. */
  const opened = () =>
    existsSync(standIn)
      ? readFileSync(standIn, "utf8").split("\n").filter(Boolean)
      : [];
  /** The next file that xTool Studio gets, unpacked: its JSON read, the rest as bytes. */
  const nextXs = async (open) => {
    const count = opened().length;
    await open();
    const until = Date.now() + 15_000;
    while (opened().length <= count && Date.now() < until) {
      await page.waitForTimeout(50);
    }
    const file = opened().at(-1);
    expect(
      opened().length === count + 1 && file?.endsWith(".xs"),
      `xTool Studio got ${JSON.stringify(opened())}.`,
    );
    const files = Object.fromEntries(
      Object.entries(unzipSync(readFileSync(file))).map(([name, data]) => [
        name,
        name.endsWith(".json")
          ? JSON.parse(Buffer.from(data).toString("utf8"))
          : data,
      ]),
    );
    const project = files["project.json"];
    const device = files[`devices/device-${project.activeDeviceId}.json`];
    const { displays } =
      files[`canvases/${project.activeCanvasId}/displays-0.json`];
    return {
      file,
      files,
      extId: device.extId,
      displays,
      types: [
        ...new Set(
          displays
            .map((display) => display.customData?.processingType)
            .filter(Boolean),
        ),
      ].sort(),
    };
  };
  const open = () => page.click('[data-command="open-in-xtool"]');
  const shown = () => page.evaluate(() => window.app.document());
  const tabs = [];
  let projects = 0;
  /** A new tab on the C1, whose project the stubbed save dialog names. */
  const newTab = async () => {
    await page.evaluate(() => window.app.project("new-tab"));
    tabs.push((await page.evaluate(() => window.app.tabs())).active);
    projects += 1;
    await app.evaluate(
      ({ dialog }, project) => {
        dialog.showSaveDialog = async () => ({
          canceled: false,
          filePath: project,
        });
      },
      path.join(folder, `C1 ${projects}.promptline`),
    );
    await call("set_artboard", { machine: "c1" });
  };
  const before = await app.evaluate(({ dialog }, standIn) => {
    globalThis.c1ToolsSave = dialog.showSaveDialog;
    const was = process.env.PROMPTLINE_XTOOL_STAND_IN ?? null;
    process.env.PROMPTLINE_XTOOL_STAND_IN = standIn;
    return was;
  }, standIn);
  try {
    // (a) A card from the + of the tools with a name in gold foil, and an envelope
    // from the chat with the address in black ink; the folds embossed on their own.
    await newTab();
    await page.click('[data-command="add"]');
    await page.click('#add-menu [data-add="card"]');
    await page.waitForSelector("#folding-sheet[open]");
    await page.fill('#folding-form input[name="width"]', "90");
    await page.fill('#folding-form input[name="height"]', "60");
    await page.fill('#folding-form input[name="text"]', "Anna");
    expect(
      (await page.inputValue('#folding-form select[name="foil"]')) === "gold" &&
        (await page.inputValue('#folding-form select[name="font"]')) ===
          "Hershey Script",
      "The sheet of a card doesn't offer the name in gold foil in Hershey Script.",
    );
    await page.click('#folding-form button[type="submit"]');
    await page.waitForSelector("#folding-sheet[open]", { state: "detached" });
    const envelope = await call("add_folding", {
      kind: "envelope",
      width: 100,
      height: 70,
      x: 10,
      y: 90,
      text: "Anna Muster\nGartenweg 1\n12345 Musterstadt",
    });
    const folded = await shown();
    const toolOf = (id) =>
      folded.layers.find((layer) => layer.objects.includes(id))?.c1;
    const name = Object.values(folded.objects).find(
      (object) => object.kind === "text" && object.text === "Anna",
    );
    expect(
      name &&
        toolOf(name.id)?.tool === "foil-line" &&
        toolOf(name.id)?.foil === "gold" &&
        toolOf(envelope.text)?.tool === "pen-line" &&
        toolOf(envelope.text)?.pen === "black",
      `The words went onto ${JSON.stringify(folded.layers.map((layer) => [layer.name, layer.c1]))}.`,
    );
    const card = await nextXs(open);
    expect(
      card.extId === "DQ003" &&
        [
          "DQ_BRUSH_LINE",
          "DQ_FINE_CUT",
          "DQ_HOT_PRESS_LINE",
          "DQ_PRESS_LINE",
        ].every((type) => card.types.includes(type)),
      `The card and the envelope opened in xTool Studio for ${card.extId} with ${JSON.stringify(card.types)}.`,
    );
    // (b) A sticker of a picture, which bleeds 1 mm beyond its cut, printed and cut.
    await newTab();
    const picture = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 240;
      canvas.height = 240;
      const context = canvas.getContext("2d");
      context.fillStyle = "#2f9e44";
      context.beginPath();
      context.arc(120, 120, 100, 0, 2 * Math.PI);
      context.fill();
      context.fillStyle = "#fab005";
      context.fillRect(80, 80, 80, 80);
      return canvas.toDataURL("image/png");
    });
    await page.evaluate(
      (src) =>
        window.app.edit("A picture for a sticker", [
          {
            type: "add-layer",
            layer: {
              id: "c1-picture",
              name: "Picture",
              visible: true,
              locked: false,
              process: "print-and-cut",
              objects: [],
            },
            index: 1,
          },
          {
            type: "add-object",
            layer: "c1-picture",
            index: 0,
            object: {
              id: "c1-badge",
              kind: "image",
              name: "Badge",
              transform: [1, 0, 0, 1, 40, 40],
              style: { fill: null, stroke: null, strokeWidth: 0 },
              process: null,
              width: 40,
              height: 40,
              src,
            },
          },
        ]),
      picture,
    );
    const sticker = await call("make_sticker", { ids: ["c1-badge"] });
    const bled = (await shown()).objects["c1-badge"];
    expect(
      JSON.stringify(sticker.bled) === '["c1-badge"]' &&
        bled.bleed > 0.9 &&
        bled.width > 41.8 &&
        bled.src !== picture,
      `The sticker's picture bled to ${JSON.stringify({ bled: sticker.bled, bleed: bled.bleed, width: bled.width })}.`,
    );
    const printed = await nextXs(() => call("open_in_xtool"));
    const bitmap = printed.displays.find((display) => display.name === "Badge");
    expect(
      printed.types.includes("INK_PRINT") &&
        printed.types.includes("DQ_FINE_CUT") &&
        bitmap?.type === "BITMAP" &&
        bitmap.width > 41.8,
      `The sticker opened with ${JSON.stringify(printed.types)}, its picture ${JSON.stringify(bitmap && { type: bitmap.type, width: bitmap.width })}.`,
    );
    // (c) A design of two colours cut in vinyl from the sheet of the window: a layer and
    // a plate for each colour, with the same marks, each a job of its own.
    await newTab();
    const shape = (id, x, fill, extra) => ({
      id,
      name: id,
      transform: [1, 0, 0, 1, x, 60],
      style: { fill, stroke: null, strokeWidth: 0 },
      process: null,
      ...extra,
    });
    await page.evaluate(
      (objects) =>
        window.app.edit(
          "A design of two colours",
          objects.map((object, index) => ({
            type: "add-object",
            layer: "layer-1",
            index,
            object,
          })),
        ),
      [
        // An L, which reads otherwise mirrored.
        shape("c1-star", 60, "#e03131", {
          kind: "path",
          d: "M 0 0 L 30 0 L 30 8 L 10 8 L 10 40 L 0 40 Z",
        }),
        shape("c1-dot", 79, "#1971c2", {
          kind: "ellipse",
          radiusX: 6,
          radiusY: 6,
          transform: [1, 0, 0, 1, 85, 85],
        }),
      ],
    );
    await page.click('[data-panel="layers"]');
    await page.click('#layers .node[data-object="c1-star"]');
    await page.click('#layers .node[data-object="c1-dot"]', {
      modifiers: ["Shift"],
    });
    await page.click('[data-panel="inspector"]');
    await page.click('#panel-inspector [data-act="vinyl"]');
    await page.waitForSelector("#vinyl-sheet[open]");
    await page.click('#vinyl-form button[type="submit"]');
    await page.waitForSelector("#vinyl-sheet[open]", { state: "detached" });
    const cut = await shown();
    const vinylLayers = cut.layers.filter((layer) =>
      layer.objects.some((id) => id === "c1-star" || id === "c1-dot"),
    );
    expect(
      cut.plates === 2 && vinylLayers.length === 2,
      `The vinyl made ${cut.plates} plate(s) and the layers ${JSON.stringify(cut.layers.map((layer) => layer.name))}.`,
    );
    const red = await nextXs(() => call("open_in_xtool", { plate: 1 }));
    const blue = await nextXs(() => call("open_in_xtool", { plate: 2 }));
    expect(
      red.displays.some((display) => display.name === "c1-star") &&
        blue.displays.some((display) => display.name === "c1-dot") &&
        !red.displays.some((display) => display.name === "c1-dot") &&
        red.types.includes("DQ_FINE_CUT"),
      `The plates of vinyl opened with ${JSON.stringify([red.displays.map((each) => each.name), blue.displays.map((each) => each.name)])}.`,
    );
    // (d) The same as heat transfer vinyl: the red layer by the select of its row, the
    // blue one by the chat, which says how it irons; each cut mirrored.
    const [redLayer, blueLayer] = vinylLayers;
    await page.click('[data-panel="layers"]');
    await page.selectOption(
      `#layers li.layer[data-layer="${redLayer.id}"] select[data-act="iron-on"]`,
      "vinyl",
    );
    const ironed = await call("update_layer", {
      id: blueLayer.id,
      ironOn: "vinyl",
    });
    expect(
      /glue side/.test(ironed.note ?? "") &&
        (await shown()).layers.filter((layer) => layer.ironOn === "vinyl")
          .length === 2,
      `The layers of vinyl iron on as ${JSON.stringify((await shown()).layers.map((layer) => [layer.name, layer.ironOn]))}, the chat noting ${ironed.note}.`,
    );
    const mirrored = await nextXs(() => call("open_in_xtool", { plate: 1 }));
    const starOf = (xs) =>
      JSON.stringify(
        xs.displays.find((display) => display.name === "c1-star")?.dPath ??
          xs.displays.find((display) => display.name === "c1-star"),
      );
    expect(
      starOf(mirrored) !== starOf(red),
      "The star of heat transfer vinyl opened in xTool Studio as drawn, not mirrored.",
    );
    // (e) The iron-on templates for a kids' T-shirt from the sheet of the window: one
    // for each colour, in the order of ironing, each on a plate of its own after the
    // design, cut on the C1 from baking paper; then the chat's, with its guide.
    await page.click('#layers .node[data-object="c1-star"]');
    await page.click('[data-panel="inspector"]');
    await page.click('#panel-inspector [data-act="iron-template"]');
    await page.waitForSelector("#iron-template-sheet[open]");
    expect(
      (await page.inputValue('#iron-template-form select[name="garment"]')) ===
        "tshirt-kids" &&
        (await page.inputValue('#iron-template-form select[name="size"]')) ===
          "122-128",
      "The sheet of the template doesn't start at a kids' T-shirt of 122-128.",
    );
    await page.selectOption(
      '#iron-template-form select[name="garment"]',
      "tote",
    );
    await page.waitForFunction(
      () =>
        !document.querySelector('#iron-template-form select[name="placement"]'),
    );
    await page.selectOption(
      '#iron-template-form select[name="garment"]',
      "tshirt-kids",
    );
    await page.waitForSelector('#iron-template-form select[name="placement"]');
    await page.click('#iron-template-form button[type="submit"]');
    await page.waitForSelector("#iron-template-sheet[open]", {
      state: "detached",
    });
    const templated = await shown();
    const templateLayer = templated.layers.at(-1);
    expect(
      templated.plates === 4 &&
        templateLayer.cutMode === "through" &&
        templateLayer.objects.length >= 6 &&
        JSON.stringify(templated.plateNames?.slice(2)) ===
          JSON.stringify(
            /^de/.test(await page.evaluate(() => document.documentElement.lang))
              ? ["Schablone 1: Rot", "Schablone 2: Blau"]
              : ["Template 1: Red", "Template 2: Blue"],
          ),
      `The templates came onto ${templated.plates} plates named ${JSON.stringify(templated.plateNames)}, ${templateLayer.objects.length} objects on ${templateLayer.name}.`,
    );
    const first = await nextXs(() => call("open_in_xtool", { plate: 3 }));
    expect(
      first.extId === "DQ003" &&
        first.types.length === 1 &&
        first.types[0] === "DQ_FINE_CUT" &&
        first.displays.length >= 3,
      `The first template opened for ${first.extId} with ${JSON.stringify(first.types)} and ${first.displays.length} object(s).`,
    );
    await page.evaluate(() => window.app.undo());
    const made = await call("add_iron_on_template", {
      garment: "tshirt-kids",
      size: "122-128",
      language: "de",
    });
    expect(
      made.machine === "c1" &&
        made.templates.length === 2 &&
        made.templates.every((template) => template.windows === 1) &&
        typeof made.guide === "string" &&
        made.guide.endsWith(".pdf") &&
        readFileSync(made.guide).subarray(0, 5).toString() === "%PDF-",
      `add_iron_on_template made ${JSON.stringify(made)}.`,
    );
    await page.click('[data-panel="chat"]');
    await page
      .locator("#messages .download", { hasText: ".pdf" })
      .last()
      .waitFor({ timeout: 10_000 });
  } finally {
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.c1ToolsSave;
      if (was === null) {
        delete process.env.PROMPTLINE_XTOOL_STAND_IN;
      } else {
        process.env.PROMPTLINE_XTOOL_STAND_IN = was;
      }
    }, before);
    await client.close();
    for (const tab of tabs) {
      await page.evaluate((id) => {
        void window.app.closeTab(id);
      }, tab);
      await page.waitForFunction(
        (id) =>
          !document.querySelector(`#doc-tabs [data-tab="${id}"]`) ||
          document.querySelector("#alert")?.open,
        tab,
        { timeout: 15_000 },
      );
      if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
        await page.click('#alert button[data-answer="1"]');
      }
      await page.waitForFunction(
        (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
        tab,
        { timeout: 15_000 },
      );
    }
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

/**
 * Open in xTool Studio again after a change, as the user and the chat agent go, with a
 * stand-in that notes each file that xTool Studio would get: xTool Studio only brings
 * the tab of a file that it has open to the front, as it was, so the same design opens
 * its file again, and a changed one a new file, which it opens in a new tab; the chat
 * of the window says so once, and the file of the old tab stays as it was. The agent's
 * answer names the new tab with a note for the user, and the window adds no word of
 * its own. No xTool Studio starts.
 */
async function xtoolAgainSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-xtool-again-"));
  const standIn = path.join(folder, "opened.txt");
  const file = (tab) => path.join(folder, `${tab}.xs`);
  /** The files that xTool Studio got, in order. */
  const opened = () =>
    existsSync(standIn)
      ? readFileSync(standIn, "utf8").split("\n").filter(Boolean)
      : [];
  const got = async (count) => {
    const until = Date.now() + 15_000;
    while (opened().length < count && Date.now() < until) {
      await page.waitForTimeout(50);
    }
    expect(
      opened().length === count,
      `xTool Studio got ${JSON.stringify(opened())}, not ${count} file(s).`,
    );
    return opened().at(-1);
  };
  const notes = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("#messages .message.note")].map(
        (each) => each.textContent,
      ),
    );
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { standIn, project }) => {
      globalThis.xtoolAgainSave = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = process.env.PROMPTLINE_XTOOL_STAND_IN ?? null;
      process.env.PROMPTLINE_XTOOL_STAND_IN = standIn;
      return was;
    },
    { standIn, project: path.join(folder, "Again.promptline") },
  );
  const client = await mcpClient(page, "e2e-xtool-again");
  try {
    const refused = await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit("A part for xTool Studio", [
        {
          type: "add-object",
          layer: shown.layers[0].id,
          index: 0,
          object: {
            id: "again-part",
            kind: "rect",
            name: "Again part",
            transform: [1, 0, 0, 1, 20, 20],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 40,
            height: 20,
            cornerRadius: 0,
          },
        },
      ]);
    });
    expect(!refused, `The part for xTool Studio was refused: ${refused}.`);
    const notesBefore = (await notes()).length;
    // As the user: the button of the title bar saves the project first, then opens its
    // file; the same design again opens the same file, whose tab xTool Studio shows.
    await page.click('[data-command="open-in-xtool"]');
    expect(
      (await got(1)) === file("Again"),
      `The first open gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    await page.click('[data-command="open-in-xtool"]');
    expect(
      (await got(2)) === file("Again"),
      `The same design opened again gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    const first = readFileSync(file("Again"));
    // Changed, the design goes into a new file, which xTool Studio opens in a new tab,
    // and the chat says so once; the file of the old tab stays as it was.
    await page.evaluate(() =>
      window.app.edit("Wider", [
        { type: "update-object", id: "again-part", patch: { width: 60 } },
      ]),
    );
    await page.click('[data-command="open-in-xtool"]');
    expect(
      (await got(3)) === file("Again (2)"),
      `The changed design gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    const said =
      "xTool Studio shows the new state in a new tab, “Again (2)”. You may close the tab “Again” with the state before, if it is still open.";
    await page.waitForFunction(
      (said) =>
        [...document.querySelectorAll("#messages .message.note")].some(
          (each) => each.textContent === said,
        ),
      said,
      { timeout: 15_000 },
    );
    expect(
      (await notes()).length === notesBefore + 1 &&
        Buffer.compare(readFileSync(file("Again")), first) === 0,
      `After the change the chat says ${JSON.stringify(await notes())}, and the old file changed: ${Buffer.compare(readFileSync(file("Again")), first) !== 0}.`,
    );
    // As the chat agent: the same design opens its tab again, a change a new file in a
    // new tab, which the answer names with a note for the user; the window adds none.
    if (client) {
      const call = (name, input) => callTool(client, name, input);
      const again = await call("open_in_xtool");
      expect(
        again.opened && again.tab === "Again (2)" && !again.note,
        `open_in_xtool of the same design answered ${JSON.stringify(again)}.`,
      );
      expect(
        (await got(4)) === file("Again (2)"),
        `The agent's open of the same design gave xTool Studio ${JSON.stringify(opened())}.`,
      );
      await call("update_object", { id: "again-part", height: 30 });
      const changed = await call("open_in_xtool");
      expect(
        changed.opened &&
          changed.tab === "Again (3)" &&
          /new tab, "Again \(3\)"/.test(changed.note ?? "") &&
          /close the tab "Again \(2\)"/.test(changed.note ?? ""),
        `open_in_xtool after a change answered ${JSON.stringify(changed)}.`,
      );
      expect(
        (await got(5)) === file("Again (3)") &&
          existsSync(file("Again (2)")) &&
          (await notes()).length === notesBefore + 1,
        `The agent's open after a change gave xTool Studio ${JSON.stringify(opened())}, and the chat says ${JSON.stringify(await notes())}.`,
      );
    } else {
      console.log(
        "open_in_xtool goes untested here: another Promptline holds the port of MCP.",
      );
    }
  } finally {
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.xtoolAgainSave;
      if (was === null) {
        delete process.env.PROMPTLINE_XTOOL_STAND_IN;
      } else {
        process.env.PROMPTLINE_XTOOL_STAND_IN = was;
      }
    }, before);
    await client?.close();
    // The tab goes again, its changes since the save with it.
    await page.evaluate((id) => {
      void window.app.closeTab(id);
    }, tab);
    await page.waitForFunction(
      (id) =>
        !document.querySelector(`#doc-tabs [data-tab="${id}"]`) ||
        document.querySelector("#alert")?.open,
      tab,
      { timeout: 15_000 },
    );
    if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
      await page.click('#alert button[data-answer="1"]');
    }
    await page.waitForFunction(
      (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      tab,
      { timeout: 15_000 },
    );
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

/**
 * A project made on several devices, as the user and the chat agent go: an O1 prints a
 * picture and the X1 cuts round it, on one plate. The bar of the steps names both in
 * their order; the X1's step asks before it opens while the print isn't done, and the
 * check finds it opened too early; each step opens alone in xTool Studio, on its device;
 * the user ticks the print done; the C1 cuts it on its electrostatic mat, which material
 * of 2.5 mm is too thick for; the offset between the O1 and the X1 is measured once, its
 * print and its lines opened in xTool Studio; the price and the order give the time of
 * each device and the ink. The agent lists, sets and opens the steps and reads the
 * groups of the offset, refused where the print isn't done. A stand-in notes each file
 * that xTool Studio would get: no xTool Studio starts, and no device is contacted.
 * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
 */
async function multiDeviceSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-steps-"));
  const standIn = path.join(folder, "opened.txt");
  /** The files that xTool Studio got, in order. */
  const opened = () =>
    existsSync(standIn)
      ? readFileSync(standIn, "utf8").split("\n").filter(Boolean)
      : [];
  const got = async (count) => {
    const until = Date.now() + 15_000;
    while (opened().length < count && Date.now() < until) {
      await page.waitForTimeout(50);
    }
    expect(
      opened().length === count,
      `xTool Studio got ${JSON.stringify(opened())}, not ${count} file(s).`,
    );
    return path.basename(opened().at(-1) ?? "");
  };
  const waitFor = (test, arg, what) =>
    page.waitForFunction(test, arg, { timeout: 15_000 }).catch(async () => {
      throw new Error(
        `${what}: ${await page.evaluate(() => document.querySelector("#step-bar")?.textContent)}`,
      );
    });
  const bar = () => page.textContent("#step-bar");
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { standIn, project }) => {
      globalThis.stepsSave = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = process.env.PROMPTLINE_XTOOL_STAND_IN ?? null;
      process.env.PROMPTLINE_XTOOL_STAND_IN = standIn;
      return was;
    },
    { standIn, project: path.join(folder, "Steps.promptline") },
  );
  const client = await mcpClient(page, "e2e-steps");
  try {
    const refused = await page.evaluate(async () => {
      const shown = await window.app.document();
      const [cut, print] = shown.layers;
      const rect = (id, x, y, width, height, fill) => ({
        id,
        kind: "rect",
        name: id,
        transform: [1, 0, 0, 1, x, y],
        style: fill
          ? { fill, stroke: null, strokeWidth: 0 }
          : { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width,
        height,
        cornerRadius: 0,
      });
      return window.app.edit("A print and its cut", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        {
          type: "set-artboard",
          artboard: { width: 330, height: 420, machine: "o1" },
        },
        { type: "update-layer", id: cut.id, patch: { process: "cut" } },
        {
          type: "update-layer",
          id: print.id,
          patch: { process: "print-and-cut", visible: true },
        },
        {
          type: "add-object",
          layer: print.id,
          index: 0,
          object: rect("steps-art", 40, 40, 100, 80, "#d03030"),
        },
        {
          type: "add-object",
          layer: cut.id,
          index: 0,
          object: rect("steps-outline", 35, 35, 110, 90),
        },
      ]);
    });
    expect(!refused, `The print and its cut were refused: ${refused}.`);
    // As the user: the bar names both steps in their order, and the O1 next.
    await waitFor(
      () =>
        !document.querySelector("#step-bar").hidden &&
        document.querySelectorAll("#step-bar .device-step-chip").length === 2,
      null,
      "The bar of the steps didn't show two steps",
    );
    const shownBar = await bar();
    expect(
      /1 · O1 prints/.test(shownBar) &&
        /2 · X1 cuts/.test(shownBar) &&
        /Next: O1/.test(shownBar) &&
        /Measure the offset O1 → X1/.test(shownBar),
      `The bar of the steps says "${shownBar}".`,
    );
    // The X1's step before the print asks first: cancelled, nothing opens.
    await page.click('#step-bar [data-step-open="0:x1"]');
    await page.waitForSelector("#alert[open]");
    const asked = await page.textContent("#alert");
    expect(
      /Step 1 isn't done yet: its material goes through the O1 first\. Open step 2 anyway\?/.test(
        asked,
      ),
      `Opening the cut first asked "${asked}".`,
    );
    await page.click('#alert button[data-answer="1"]');
    await page.waitForSelector("#alert", { state: "hidden" });
    await page.waitForTimeout(300);
    expect(opened().length === 0, `It opened ${JSON.stringify(opened())}.`);
    // Anyway: it opens alone on the X1, and the check finds it opened too early.
    await page.click('#step-bar [data-step-open="0:x1"]');
    await page.waitForSelector("#alert[open]");
    await page.click('#alert button[data-answer="0"]');
    expect(
      (await got(1)) === "Steps – 2 · X1 cuts.xs",
      `The cut gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    await waitFor(
      () =>
        document
          .querySelector('#step-bar [data-step="0:x1"]')
          ?.classList.contains("state-opened") &&
        document.querySelector("#check")?.className === "warning",
      null,
      "The cut wasn't marked opened, or the check found nothing",
    );
    await page.click("#check");
    await page.waitForSelector("#check-list:not([hidden]) .finding.warning");
    const early = await page.textContent("#check-list .finding");
    expect(
      /1 step\(s\) were opened or done before the step that their material goes through first/.test(
        early,
      ),
      `The check lists "${early}".`,
    );
    await page.keyboard.press("Escape");
    await page.waitForSelector("#check-list", { state: "hidden" });
    // The print opens alone on the O1 without a question; the user ticks it done.
    await page.click('#step-bar [data-step-open="0:o1"]');
    expect(
      (await got(2)) === "Steps – 1 · O1 prints.xs",
      `The print gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    await page.check('#step-bar [data-step-done="0:o1"]');
    await waitFor(
      () =>
        document
          .querySelector('#step-bar [data-step="0:o1"]')
          ?.classList.contains("state-done") &&
        /Next: X1/.test(document.querySelector("#step-bar").textContent) &&
        document.querySelector("#check")?.className === "ok",
      null,
      "The print wasn't done, or the check still finds the order",
    );
    // The C1 cuts it on its electrostatic mat, which card of 2.5 mm is too thick for.
    await page.selectOption('#step-bar [data-step-cutter="0"]', "c1");
    await page.waitForSelector("#step-bar [data-step-mat]");
    await page.selectOption("#step-bar [data-step-mat]", "electrostatic");
    await page.evaluate(() =>
      window.app.edit("Card", [
        {
          type: "set-material",
          material: { id: "steps-card", name: "Card 2.5 mm" },
        },
      ]),
    );
    await waitFor(
      () => document.querySelector("#check")?.className === "error",
      null,
      "The card wasn't too thick for the electrostatic mat",
    );
    await page.click("#check");
    await page.waitForSelector("#check-list:not([hidden]) .finding.error");
    const thick = await page.textContent("#check-list .finding.error");
    expect(
      /1 step\(s\) of the C1 take material thicker than the 2 mm it takes/.test(
        thick,
      ),
      `The check lists "${thick}".`,
    );
    await page.keyboard.press("Escape");
    for (let undo = 0; undo < 3; undo += 1) {
      await page.evaluate(() => window.app.undo());
    }
    await waitFor(
      async () => {
        const shown = await window.app.document();
        return (
          shown.workflow?.cutters === undefined &&
          shown.material === undefined &&
          document.querySelector("#check")?.className === "ok"
        );
      },
      null,
      "Undo didn't bring the X1 back",
    );
    // The offset between the O1 and the X1, measured once: its print and its lines
    // open in xTool Studio, and the groups that the user read make the offset.
    await page.click('#step-bar [data-step-offset="o1>x1"]');
    await page.waitForSelector("#offset-sheet[open]");
    await page.click('#offset-form [data-offset-open="print"]');
    expect(
      (await got(3)) === "Offset test O1-X1 – print.xs",
      `The print of the test gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    await page.click('#offset-form [data-offset-open="cut"]');
    expect(
      (await got(4)) === "Offset test O1-X1 – lines.xs",
      `The lines of the test gave xTool Studio ${JSON.stringify(opened())}.`,
    );
    await page.waitForSelector("#offset-form .offset-message");
    await page.fill('#offset-form input[name="x"]', "40");
    await page.fill('#offset-form input[name="y"]', "12");
    await page.click("#offset-form [data-offset-keep]");
    await page.waitForSelector("#offset-form .offset-message.failed");
    const wrong = await page.textContent("#offset-form .offset-message");
    expect(
      wrong === "Enter an integer between 1 and 29.",
      `A group of 40 said "${wrong}".`,
    );
    await page.fill('#offset-form input[name="x"]', "17");
    await page.click("#offset-form [data-offset-keep]");
    await waitFor(
      () =>
        /Offset O1 → X1: X 0\.2, Y -0\.3 mm/.test(
          document.querySelector("#step-bar").textContent,
        ) &&
        /Kept: X 0\.2 mm, Y -0\.3 mm\./.test(
          document.querySelector("#offset-form .offset-message")?.textContent ??
            "",
        ),
      null,
      "The offset read wasn't kept",
    );
    await page.click("#offset-form [data-offset-close]");
    await page.waitForSelector("#offset-sheet", { state: "hidden" });
    // The price of a piece: the time of each device and the ink of the O1.
    await page.click('[data-panel="inspector"]');
    await waitFor(
      () => {
        const price =
          document.querySelector("#panel-inspector .price")?.textContent ?? "";
        return (
          /O1 time \(/.test(price) &&
          /X1 time \(/.test(price) &&
          /Ink of the O1/.test(price)
        );
      },
      null,
      "The price didn't give the time of each device and the ink",
    );
    // The order: the time of each device.
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send(
        "menu-command",
        "prepare-order",
      ),
    );
    await page.waitForSelector("#order-sheet[open]");
    // One piece: the sheet keeps the count of the order before.
    await page.fill('#order-form textarea[name="rows"]', "");
    await page.fill('#order-form input[name="each"]', "1");
    await page
      .waitForFunction(
        () =>
          /TimeO1 \d+ (h|min|s).* · X1 \d+ (h|min|s)/.test(
            document.querySelector("#order-summary")?.textContent ?? "",
          ),
        null,
        { timeout: 15_000 },
      )
      .catch(async () => {
        throw new Error(
          `The order didn't give the time of each device: ${await page.textContent("#order-summary")}`,
        );
      });
    await page.click('#order-form [value="cancel"]');
    await page.waitForSelector("#order-sheet", { state: "hidden" });
    // As the chat agent: the steps, opened and set, refused where the print isn't done.
    if (client) {
      const call = (name, input) => callTool(client, name, input);
      const listed = await call("list_steps");
      expect(
        listed.severalDevices &&
          listed.next === 2 &&
          listed.steps[0].state === "done" &&
          listed.steps[1].state === "opened" &&
          listed.offsets[0].offset?.x === 0.2,
        `list_steps answered ${JSON.stringify(listed)}.`,
      );
      await call("set_step", { step: 1, state: "open" });
      const early = await client.callTool({
        name: "open_step_in_xtool",
        arguments: { step: 2 },
      });
      const earlyText = early.content.find(
        (each) => each.type === "text",
      )?.text;
      expect(
        early.isError && /isn't done yet/.test(earlyText ?? ""),
        `open_step_in_xtool before the print answered ${earlyText}.`,
      );
      // The offset kept since moves the cut: it goes into a new file of its own.
      await call("set_step", { step: 1, state: "done" });
      const went = await call("open_step_in_xtool", { step: 2 });
      expect(
        went.opened &&
          went.device === "X1" &&
          (await got(5)) === "Steps – 2 · X1 cuts (2).xs",
        `open_step_in_xtool answered ${JSON.stringify(went)}, and xTool Studio got ${JSON.stringify(opened())}.`,
      );
      const finer = await call("measure_device_offset", {
        pair: "o1>x1",
        groupX: 16,
        groupY: 15,
      });
      expect(
        finer.offset.x === 0.3 && finer.offset.y === -0.3,
        `measure_device_offset answered ${JSON.stringify(finer)}.`,
      );
      await waitFor(
        () =>
          /Offset O1 → X1: X 0\.3, Y -0\.3 mm/.test(
            document.querySelector("#step-bar").textContent,
          ),
        null,
        "The bar didn't show the agent's offset",
      );
      const price = await call("estimate_price");
      expect(
        price.devices?.map((each) => each.device).join() === "O1,X1" &&
          price.inkEach >= 0,
        `estimate_price answered ${JSON.stringify(price)}.`,
      );
      const whole = await client.callTool({
        name: "open_in_xtool",
        arguments: {},
      });
      expect(
        whole.isError &&
          /made on several devices/.test(
            whole.content.find((each) => each.type === "text")?.text ?? "",
          ),
        `open_in_xtool of the plate of two devices answered ${JSON.stringify(whole.content)}.`,
      );
    } else {
      console.log(
        "The steps of the chat go untested here: another Promptline holds the port of MCP.",
      );
    }
  } finally {
    await page.evaluate(() => window.app.setSettings({ deviceOffsets: {} }));
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.stepsSave;
      if (was === null) {
        delete process.env.PROMPTLINE_XTOOL_STAND_IN;
      } else {
        process.env.PROMPTLINE_XTOOL_STAND_IN = was;
      }
    }, before);
    await client?.close();
    await page.evaluate((id) => {
      void window.app.closeTab(id);
    }, tab);
    await page.waitForFunction(
      (id) =>
        !document.querySelector(`#doc-tabs [data-tab="${id}"]`) ||
        document.querySelector("#alert")?.open,
      tab,
      { timeout: 15_000 },
    );
    if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
      await page.click('#alert button[data-answer="1"]');
    }
    await page.waitForFunction(
      (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      tab,
      { timeout: 15_000 },
    );
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

async function platesSteps(page, app) {
  const started = Date.now();
  const placed = await page.evaluate(async () => {
    const shown = await window.app.document();
    const width = Math.round(shown.artboard.width * 0.6);
    const height = Math.round(shown.artboard.height * 0.6);
    const refused = await window.app.edit("Parts for plates", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      // No material of a photo, which would keep the first plate to its zone.
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      ...[0, 1, 2].map((at) => ({
        type: "add-object",
        layer: shown.layers[0].id,
        index: at,
        object: {
          id: `part-${at}`,
          kind: "rect",
          name: `Part ${at + 1}`,
          transform: [1, 0, 0, 1, 10 + at * 5, 10 + at * 5],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width,
          height,
          cornerRadius: 0,
        },
      })),
    ]);
    return refused;
  });
  expect(!placed, `The parts for the plates were refused: ${placed}.`);
  const command = (name) =>
    app.evaluate(
      ({ BrowserWindow }, name) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send(
          "menu-command",
          name,
        ),
      name,
    );
  await command("select-all");
  await page.waitForFunction(
    () =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === 3,
  );
  // One plate: the bar offers only to add one.
  expect(
    (await page.$$("#plate-bar .plate")).length === 0 &&
      (await page.$$("#plate-bar [data-plate-add]")).length === 1,
    "The bar of the plates shows plates for a drawing of one.",
  );
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector [data-act="nest"]');
  await page.waitForFunction(
    () => document.querySelectorAll("#plate-bar .plate").length === 3,
    null,
    { timeout: 120_000 },
  );
  const plates = await page.evaluate(async () => ({
    plates: (await window.app.document()).plates,
    said: [...document.querySelectorAll("#plate-bar .plate span")].map(
      (each) => each.textContent,
    ),
    tags: document.querySelectorAll("#plate-tags .plate-tag").length,
  }));
  expect(
    plates.plates === 3 &&
      plates.tags === 3 &&
      plates.said.every((each) => /^1 /.test(each)),
    `Nesting onto plates made ${JSON.stringify(plates)}.`,
  );
  // A click shows the second plate, which xTool Studio then opens.
  await page.click('#plate-bar [data-plate="1"]');
  await page.waitForSelector(
    '#plate-bar [data-plate="1"][aria-pressed="true"]',
  );
  expect(
    (await page.evaluate(() => window.app.plate())) === 1,
    "The app didn't learn which plate the window shows.",
  );
  // In the narrowest window, beside the sidebar, the place of the pointer gives way to
  // the plates, which a click still chooses: their track would shrink to nothing under
  // the sidebar else.
  const windowKept = await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    const kept = {
      size: window.getContentSize(),
      maximized: window.isMaximized(),
    };
    window.unmaximize();
    window.setContentSize(900, kept.size[1]);
    return kept;
  });
  await page.waitForSelector("#statusbar[data-tight]");
  for (const plate of ["0", "1"]) {
    await page.click(`#plate-bar [data-plate="${plate}"]`);
    await page.waitForSelector(
      `#plate-bar [data-plate="${plate}"][aria-pressed="true"]`,
    );
  }
  await app.evaluate(({ BrowserWindow }, kept) => {
    const window = BrowserWindow.getAllWindows()[0];
    window.setContentSize(kept.size[0], kept.size[1]);
    if (kept.maximized) {
      window.maximize();
    }
  }, windowKept);
  // xTool Studio is nowhere, so that no real one opens; the file it would open stays.
  await app.evaluate(() => {
    globalThis.platesKept = {
      LOCALAPPDATA: process.env.LOCALAPPDATA,
      ProgramFiles: process.env.ProgramFiles,
      "ProgramFiles(x86)": process.env["ProgramFiles(x86)"],
    };
    for (const name of Object.keys(globalThis.platesKept)) {
      process.env[name] = "/promptline-e2e-nowhere";
    }
  });
  // No laser is paired here: the sheet searches for one first, and Back shows the plates.
  await command("devices");
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
  await page.waitForSelector("#laser-sheet[open] .laser-plates");
  const laserSaid = await page.textContent("#laser-sheet .laser-plates");
  expect(
    /2 (of|von) 3/.test(laserSaid),
    `The sheet of the laser says "${laserSaid}".`,
  );
  // A project without a file is saved first, where the user chooses, as the file for
  // xTool Studio goes beside it; one with a file asks nothing.
  const besideFolder = await app.evaluate(({ dialog }) => {
    const folder = process
      .getBuiltinModule("node:fs")
      .mkdtempSync(
        process
          .getBuiltinModule("node:path")
          .join(
            process.getBuiltinModule("node:os").tmpdir(),
            "promptline-e2e-beside-",
          ),
      );
    globalThis.besideKept = dialog.showSaveDialog;
    globalThis.besideAsked = [];
    // With a window, the dialog takes it first and its options after it.
    dialog.showSaveDialog = async (...given) => {
      globalThis.besideAsked.push(given.at(-1)?.title);
      return {
        canceled: false,
        filePath: process
          .getBuiltinModule("node:path")
          .join(folder, "Plates.promptline"),
      };
    };
    return folder;
  });
  await page.click('#laser-sheet [data-laser="plate-next"]');
  await page.waitForSelector(
    '#plate-bar [data-plate="2"][aria-pressed="true"]',
  );
  await page.waitForSelector("#alert[open]");
  const failed = await page.textContent("#alert-title");
  expect(
    /xTool Studio/.test(failed ?? ""),
    `Opening the plate without xTool Studio says "${failed}".`,
  );
  await page.click("#alert .alert-buttons button");
  await page.waitForSelector("#alert[open]", { state: "detached" });
  const recentFolders = (
    await page.evaluate(() => window.app.recentFiles())
  ).map((each) => each.file);
  // The files for xTool Studio new since the step began, beside the project saved and
  // beside each recent project of this run, in its own temp folder: never in a folder
  // where runs started at the same time put theirs, such as the system's temp folder.
  const { wentOut, asked } = await app.evaluate(
    ({ dialog }, { since, folder, projects, own }) => {
      const fs = process.getBuiltinModule("node:fs");
      const path = process.getBuiltinModule("node:path");
      dialog.showSaveDialog = globalThis.besideKept;
      const ours = (each) => {
        const relative = path.relative(own, each);
        return !relative.startsWith("..") && !path.isAbsolute(relative);
      };
      const folders = [
        ...new Set([folder, ...projects.map((file) => path.dirname(file))]),
      ].filter(ours);
      return {
        wentOut: folders.flatMap((each) =>
          fs
            .readdirSync(each)
            .filter(
              (name) =>
                name.endsWith(".xs") &&
                fs.statSync(path.join(each, name)).mtimeMs >= since,
            ),
        ),
        asked: globalThis.besideAsked,
      };
    },
    {
      since: started,
      folder: besideFolder,
      projects: recentFolders,
      own: runTemp,
    },
  );
  expect(
    asked.every((title) => /xTool Studio/.test(title ?? "")),
    `The save before xTool Studio asked ${JSON.stringify(asked)}.`,
  );
  expect(
    wentOut.length === 1 && /3 (of|von) 3\.xs$/.test(wentOut[0]),
    `Next Plate opened ${JSON.stringify(wentOut)} beside the project.`,
  );
  expect(
    await page.isDisabled('#laser-sheet [data-laser="plate-next"]'),
    "Next Plate goes on past the last plate.",
  );
  await bedUnderPlateSteps(page, command);
  await page.click('#laser-sheet [data-laser="close"]');
  await app.evaluate(() => {
    for (const [name, value] of Object.entries(globalThis.platesKept)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  });
  // A file of xTool Studio for each plate, in the folder chosen.
  const platesFolder = await app.evaluate(({ dialog, shell }) => {
    const fs = process.getBuiltinModule("node:fs");
    const folder = fs.mkdtempSync(
      process
        .getBuiltinModule("node:path")
        .join(
          process.getBuiltinModule("node:os").tmpdir(),
          "promptline-e2e-plates-",
        ),
    );
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [folder],
    });
    shell.showItemInFolder = () => {};
    return folder;
  });
  await page.evaluate(() => window.app.project("save-xtool"));
  const platesFiles = await app.evaluate(
    (_electron, folder) =>
      process.getBuiltinModule("node:fs").readdirSync(folder).sort(),
    platesFolder,
  );
  expect(
    platesFiles.length === 3 &&
      platesFiles.every((name) => /[123] (of|von) 3\.xs$/.test(name)),
    `Save xTool Files saved ${JSON.stringify(platesFiles)}.`,
  );
  // An empty plate added, and taken away again.
  await page.click("#plate-bar [data-plate-add]");
  await page.waitForSelector('#plate-bar [data-plate-remove="3"]');
  await page.click('#plate-bar [data-plate-remove="3"]');
  await page.waitForFunction(
    () => document.querySelectorAll("#plate-bar .plate").length === 3,
  );
  // Smaller, the parts all fit onto the first plate: nested again, they go there, and
  // the plates that the nesting emptied go with them.
  const shrunk = await page.evaluate(async () => {
    const shown = await window.app.document();
    return window.app.edit(
      "Smaller parts",
      Object.keys(shown.objects).map((id) => ({
        type: "update-object",
        id,
        patch: {
          width: Math.round(shown.artboard.width * 0.3),
          height: Math.round(shown.artboard.height * 0.3),
        },
      })),
    );
  });
  expect(!shrunk, `The smaller parts were refused: ${shrunk}.`);
  await command("select-all");
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector [data-act="nest"]');
  // The button says so once the nesting ended, as the inspector draws anew.
  await page
    .waitForFunction(
      () =>
        document.querySelectorAll("#plate-bar .plate").length === 0 &&
        /one plate|eine Platte/.test(
          document
            .querySelector('#panel-inspector [data-act="nest"]')
            ?.getAttribute("title") ?? "",
        ),
      null,
      { timeout: 120_000 },
    )
    .catch(() => {});
  const together = await page.evaluate(async () => ({
    plates: (await window.app.document()).plates ?? 1,
    said: document
      .querySelector('#panel-inspector [data-act="nest"]')
      ?.getAttribute("title"),
  }));
  expect(
    together.plates === 1 && /one plate|eine Platte/.test(together.said ?? ""),
    `Nesting the smaller parts made ${JSON.stringify(together)}.`,
  );
  // Undo brings the three plates back, as what follows has them.
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelectorAll("#plate-bar .plate").length === 3,
  );
  await plateNamesSteps(page, app);
  // Many plates scroll in their track, by the arrows at its ends and by the wheel, and
  // the rest of the status bar keeps its size: the shield of the check shrank to
  // nothing once.
  await page.evaluate(() =>
    window.app.edit("Many plates", [{ type: "set-plates", plates: 30 }]),
  );
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#plate-bar .plate").length === 30 &&
      document.querySelector("#plate-bar")?.hasAttribute("data-more"),
    null,
    { timeout: 5_000 },
  );
  const shieldWidth = await page.$eval(
    "#check svg",
    (svg) => svg.getBoundingClientRect().width,
  );
  expect(
    shieldWidth >= 12,
    `With 30 plates the shield of the check is ${shieldWidth} px wide.`,
  );
  const trackAt = () =>
    page.$eval("#plate-bar .plate-track", (track) => track.scrollLeft);
  await page.$eval("#plate-bar .plate-track", (track) => {
    track.scrollLeft = 0;
  });
  await page.waitForSelector('#plate-bar [data-plate-scroll="-1"]:disabled');
  await page.click('#plate-bar [data-plate-scroll="1"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#plate-bar .plate-track").scrollLeft > 50 &&
      !document.querySelector('#plate-bar [data-plate-scroll="-1"]').disabled,
    null,
    { timeout: 5_000 },
  );
  const beforeWheel = await trackAt();
  await page.hover("#plate-bar .plate-track");
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(
    (before) =>
      document.querySelector("#plate-bar .plate-track").scrollLeft > before,
    beforeWheel,
    { timeout: 5_000 },
  );
  // The arrow keys show the next plate, and the focus stays on the plate shown.
  await page.click('#plate-bar [data-plate="1"]');
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(
    () =>
      document.querySelector('#plate-bar [aria-pressed="true"]')?.dataset
        .plate === "2" && document.activeElement?.dataset.plate === "2",
    null,
    { timeout: 5_000 },
  );
  // The arrow key moved none of the objects selected: undo takes back the plates. It
  // nudged the selection too once.
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelectorAll("#plate-bar .plate").length === 3,
  );
  // The drawing of one plate again for what follows.
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Clear the plates", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      { type: "set-plates", plates: 1 },
    ]);
  });
  await page.waitForFunction(
    () => document.querySelectorAll("#plate-bar .plate").length === 0,
  );
}

/**
 * A made-up photo of the X1's bed under the drawing: two coasters, a board held by two
 * white clamps, and a band of the frame along its top. The chat finds each piece and
 * each holder on it, never the frame; Keep holders free in the sheet of the X1, in
 * German, puts an area kept free on each clamp as one step, which undo takes back; a
 * right click on a coaster draws its outline as a path; the check finds a part on a
 * clamp, and the nesting lays the parts beside the clamps.
 */
async function bedSteps(page, app) {
  const started = Date.now();
  // The photo at 4 pixels per mm, as the overview camera's: the honeycomb, dark cells
  // in bright walls, and on it what lies there, with a little noise of the camera.
  const src = await page.evaluate(() => {
    const [width, height, scale] = [400, 250, 4];
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext("2d");
    const image = context.createImageData(canvas.width, canvas.height);
    const rect = (left, top, across, down) => (x, y) =>
      x >= left && y >= top && x < left + across && y < top + down;
    const disc = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 < r * r;
    const [poplar, clamp, frame] = [
      [200, 172, 128],
      [238, 238, 236],
      [128, 130, 134],
    ];
    const things = [
      [rect(0, 0, 400, 14), frame],
      [disc(80, 75, 35), poplar],
      [disc(165, 75, 35), poplar],
      [rect(220, 40, 150, 180), poplar],
      [rect(280, 30, 20, 25), clamp],
      [rect(360, 120, 25, 20), clamp],
    ];
    let state = 7;
    const random = () => {
      state = (state * 16_807) % 2_147_483_647;
      return state / 2_147_483_647 - 0.5;
    };
    for (let row = 0; row < canvas.height; row += 1) {
      for (let column = 0; column < canvas.width; column += 1) {
        const [x, y] = [(column + 0.5) / scale, (row + 0.5) / scale];
        let colour = x % 6 < 1 || y % 6 < 1 ? [225, 225, 225] : [35, 35, 35];
        for (const [shape, own] of things) {
          if (shape(x, y)) {
            colour = own;
          }
        }
        const noise = random() * 6;
        image.data.set(
          [colour[0] + noise, colour[1] + noise, colour[2] + noise, 255],
          (row * canvas.width + column) * 4,
        );
      }
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.92);
  });
  const refused = await page.evaluate(async (src) => {
    const shown = await window.app.document();
    return window.app.edit("A photo of the bed", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "add-layer",
        layer: {
          id: "bed-cut",
          name: "Cut",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
        index: shown.layers.length,
      },
      {
        type: "set-bed",
        bed: {
          shown: true,
          kept: false,
          photo: {
            src,
            x: 0,
            y: 0,
            width: 400,
            height: 250,
            taken: "2026-12-09T09:00:00.000Z",
            camera: "far",
            thickness: 3,
          },
        },
      },
    ]);
  }, src);
  expect(!refused, `The photo of the bed was refused: ${refused}.`);
  const client = await mcpClient(page, "Bed walk");
  if (!client) {
    return;
  }
  // The chat finds it all again on the photo: two coasters and the board, numbered
  // as a reader goes, and the two clamps; the frame is no piece.
  const before = Date.now();
  const found = await callTool(client, "set_material_zone", { find: true });
  const took = Date.now() - before;
  const boxes = (list) =>
    list.map(({ box }) =>
      [box.x, box.y, box.width, box.height].map(Math.round),
    );
  const near = (box, expected) =>
    box.every((value, at) => Math.abs(value - expected[at]) <= 2);
  const pieces = boxes(found.pieces);
  const holders = boxes(found.holders);
  expect(
    pieces.length === 3 &&
      near(pieces[0], [45, 40, 70, 70]) &&
      near(pieces[1], [130, 40, 70, 70]) &&
      near(pieces[2], [220, 40, 150, 180]),
    `The photo found the pieces ${JSON.stringify(pieces)}.`,
  );
  expect(
    holders.length === 2 &&
      near(holders[0], [280, 30, 20, 25]) &&
      near(holders[1], [360, 120, 25, 20]) &&
      found.holders.every(({ keptFree }) => keptFree === false),
    `The photo found the holders ${JSON.stringify(found.holders)}.`,
  );
  // The sheet of the X1, in German: the holders with their button, which keeps them
  // free as one step.
  const unpaired = await page.evaluate(() => window.app.laser.status());
  const laserStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("laser-status");
      ipcMain.handle("laser-status", () => status);
    }, status);
  await laserStatus({
    paired: true,
    ip: "192.0.2.10",
    name: "xTool X1",
    serial: null,
    busy: false,
  });
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="keep-holders"]:not([disabled])',
    { timeout: 15_000 },
  );
  const line = await page.evaluate(() => {
    const row = document.querySelector("#laser-sheet .laser-holders");
    const button = row.querySelector("button");
    const sheet = document.querySelector("#laser-form").getBoundingClientRect();
    return {
      text: row.querySelector("span").textContent,
      label: button.textContent,
      fits:
        button.scrollHeight <= button.clientHeight + 1 &&
        button.getBoundingClientRect().right <= sheet.right + 1,
    };
  });
  expect(
    line.text.startsWith("2 Halter auf dem Foto") &&
      line.label === "Halter freihalten" &&
      line.fits,
    `The sheet shows the holders as ${JSON.stringify(line)}.`,
  );
  const reserved = () =>
    page.evaluate(async () =>
      Object.values((await window.app.document()).objects).filter(
        (object) => object.reserved,
      ),
    );
  await page.click('#laser-sheet [data-laser="keep-holders"]');
  await page.waitForFunction(async () => {
    const shown = await window.app.document();
    return (
      Object.values(shown.objects).filter((object) => object.reserved)
        .length === 2
    );
  });
  const kept = await reserved();
  expect(
    kept.map(({ name }) => name).join() === "Halter 1,Halter 2" &&
      kept.every((each) => each.helper),
    `Keep holders free made ${JSON.stringify(kept.map(({ name }) => name))}.`,
  );
  await page.waitForFunction(() =>
    document
      .querySelector("#laser-sheet .laser-holders")
      ?.textContent.includes("werden freigehalten"),
  );
  // One undo takes both areas back, and redo brings them again.
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(async () =>
    Object.values((await window.app.document()).objects).every(
      (object) => !object.reserved,
    ),
  );
  await page.evaluate(() => window.app.redo());
  await page.waitForFunction(
    async () =>
      Object.values((await window.app.document()).objects).filter(
        (object) => object.reserved,
      ).length === 2,
  );
  await page.click('#laser-sheet [data-laser="close"]');
  await laserStatus(unpaired);
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");
  const read = await callTool(client, "read_bed");
  expect(
    read.holders.every(({ keptFree }) => keptFree),
    `read_bed says of the holders ${JSON.stringify(read.holders)}.`,
  );
  // A right click on the first coaster: its outline as a path, selected.
  const onPage = async (x, y) => {
    const box = await page.locator("#canvas").boundingBox();
    const [scale, left, top] = (
      await page.evaluate(() => document.querySelector("#canvas").dataset.view)
    )
      .split(",")
      .map(Number);
    return [box.x + left + x * scale, box.y + top + y * scale];
  };
  await recordMenus(app);
  const [x, y] = await onPage(80, 75);
  await page.mouse.click(x, y, { button: "right" });
  let labels = [];
  for (let tries = 0; tries < 50 && labels.length === 0; tries += 1) {
    await page.waitForTimeout(100);
    labels = await app.evaluate(() =>
      (globalThis.recordedMenus.at(-1) ?? []).map((item) => item.label ?? "—"),
    );
  }
  expect(
    labels.includes("Outline as Path") &&
      labels.includes("All Outlines as Paths") &&
      !labels.includes("Keep Holders Free"),
    `The menu on a coaster shows ${labels.join(", ")}.`,
  );
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Outline as Path")
      .click(),
  );
  await page.waitForFunction(async () =>
    Object.values((await window.app.document()).objects).some(
      (object) => object.name === "Outline of piece 1",
    ),
  );
  const outline = await page.evaluate(async () => {
    const path = Object.values((await window.app.document()).objects).find(
      (object) => object.name === "Outline of piece 1",
    );
    const numbers = path.d.match(/-?\d+(\.\d+)?/g).map(Number);
    const xs = numbers.filter((_, at) => at % 2 === 0);
    const ys = numbers.filter((_, at) => at % 2 === 1);
    return [
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    ].map(Math.round);
  });
  expect(
    near(outline, [45, 40, 70, 70]),
    `The outline of the coaster lies at ${JSON.stringify(outline)}.`,
  );
  // A part laid on a clamp is what the check finds; nested, the parts lie on the
  // material and off the clamps.
  const parts = await page.evaluate(async () => {
    const shown = await window.app.document();
    const ids = Object.keys(shown.objects).filter(
      (id) => shown.objects[id].kind === "path",
    );
    const made = Array.from({ length: 8 }, (_, at) => `bed-part-${at}`);
    await window.app.edit("Parts for the bed", [
      ...ids.map((id) => ({ type: "remove-object", id })),
      ...made.map((id, at) => ({
        type: "add-object",
        layer: "bed-cut",
        index: at,
        object: {
          id,
          kind: "rect",
          name: `Muster ${at + 1}`,
          transform: [1, 0, 0, 1, 282, 32],
          style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
          process: null,
          width: 30,
          height: 30,
          cornerRadius: 0,
        },
      })),
    ]);
    return made;
  });
  const checked = await callTool(client, "check_document");
  expect(
    checked.findings.some((finding) => finding.kind === "reserved"),
    `The check found ${JSON.stringify(checked.findings.map(({ kind }) => kind))}.`,
  );
  await callTool(client, "nest_objects", { ids: parts, plates: false });
  const laid = await page.evaluate(async () => {
    const shown = await window.app.document();
    const boxOf = (object) => {
      const [a, b, c, d, e, f] = object.transform;
      const corners = [
        [0, 0],
        [object.width, 0],
        [object.width, object.height],
        [0, object.height],
      ].map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]);
      const xs = corners.map(([x]) => x);
      const ys = corners.map(([, y]) => y);
      return [
        Math.min(...xs),
        Math.min(...ys),
        Math.max(...xs),
        Math.max(...ys),
      ];
    };
    const objects = Object.values(shown.objects);
    const areas = objects.filter((object) => object.reserved).map(boxOf);
    return objects
      .filter((object) => object.name.startsWith("Muster"))
      .map(boxOf)
      .filter((box) =>
        areas.some(
          (area) =>
            box[0] < area[2] &&
            area[0] < box[2] &&
            box[1] < area[3] &&
            area[1] < box[3],
        ),
      ).length;
  });
  expect(laid === 0, `${laid} nested parts lie on a clamp.`);
  // Clean up: the drawing as the next walk expects it, without the bed.
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Clear the bed walk", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      { type: "remove-layer", id: "bed-cut" },
      { type: "set-bed", bed: null },
    ]);
  });
  await client.close();
  console.log(
    `Bed: found 3 pieces and 2 holders in ${took} ms; the walk took ${Date.now() - started} ms.`,
  );
}

/**
 * Unites eight detailed stars through the MCP server, as an agent does: the workers
 * combine them off the page, the bar above the canvas counts the pairs combined while
 * the window keeps drawing frames, and the step makes the bottom star one path in the
 * place of them all, which undo takes back.
 */
async function combineProgressSteps(page, client) {
  const count = 8;
  const spikes = 500;
  const star = (cx, cy, phase) =>
    `${Array.from({ length: 2 * spikes }, (_, i) => {
      const angle = (Math.PI * i) / spikes + phase;
      const r = i % 2 === 0 ? 14 : 11;
      return `${i === 0 ? "M" : "L"}${(cx + r * Math.cos(angle)).toFixed(3)} ${(cy + r * Math.sin(angle)).toFixed(3)}`;
    }).join(" ")} Z`;
  const before = await page.evaluate(() => window.app.document());
  const layer = before.layers.find((each) => !each.locked && each.visible);
  const ids = Array.from({ length: count }, (_, i) => `e2e-star-${i}`);
  const refused = await page.evaluate(
    (operations) => window.app.edit("Stars", operations),
    ids.map((id, i) => ({
      type: "add-object",
      layer: layer.id,
      index: layer.objects.length + i,
      object: {
        id,
        kind: "path",
        name: `Star ${i}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
        process: null,
        // A grid of three columns, each star over its neighbours.
        d: star(40 + (i % 3) * 18, 40 + Math.floor(i / 3) * 18, i * 0.37),
      },
    })),
  );
  expect(refused === null, `The stars weren't added: ${refused}`);
  // What the window shows while the workers combine: the bar, and its frames.
  await page.evaluate(() => {
    const watch = { bars: [], frames: 0, gap: 0, done: false };
    window.combineWatch = watch;
    let last = performance.now();
    const frame = () => {
      const now = performance.now();
      watch.gap = Math.max(watch.gap, now - last);
      last = now;
      watch.frames += 1;
      if (!watch.done) {
        requestAnimationFrame(frame);
      }
    };
    requestAnimationFrame(frame);
    watch.observer = new MutationObserver(() => {
      const bar = document.querySelector("#nest-look");
      if (bar && !bar.hidden && bar.textContent) {
        watch.bars.push(bar.textContent);
      }
    });
    watch.observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  });
  const started = Date.now();
  const made = await callTool(client, "combine_shapes", { ids, op: "union" });
  const took = Date.now() - started;
  const watched = await page.evaluate(() => {
    const watch = window.combineWatch;
    watch.done = true;
    watch.observer.disconnect();
    return {
      bars: [...new Set(watch.bars)],
      frames: watch.frames,
      gap: watch.gap,
      shown: document.querySelector("#nest-look")?.hidden === false,
    };
  });
  expect(
    watched.bars.some((bar) => bar.includes(`of ${count - 1} pairs`)) &&
      !watched.shown,
    `The bar of the combination showed ${JSON.stringify(watched)}.`,
  );
  expect(
    watched.frames >= 3 && watched.gap < took / 2,
    `The window drew ${watched.frames} frames in ${took} ms, the longest gap ${Math.round(watched.gap)} ms.`,
  );
  const after = await page.evaluate(() => window.app.document());
  const [path] = made.added ?? [];
  expect(
    made.added?.length === 1 &&
      path === ids[0] &&
      after.objects[path]?.kind === "path" &&
      after.objects[path]?.name === "Star 0" &&
      ids.slice(1).every((id) => !after.objects[id]) &&
      Math.abs(made.box.x - 26) < 0.5 &&
      Math.abs(made.box.y - 26) < 0.5 &&
      Math.abs(made.box.width - 64) < 0.5 &&
      Math.abs(made.box.height - 64) < 0.5,
    `combine_shapes made ${JSON.stringify(made)}.`,
  );
  // One undo brings the stars back, a second takes them away.
  await page.evaluate(() => window.app.undo());
  const undone = await page.evaluate(() => window.app.document());
  expect(
    ids.every((id) => undone.objects[id]) &&
      undone.objects[path]?.d !== after.objects[path]?.d,
    "Undo didn't bring the stars back.",
  );
  await page.evaluate(() => window.app.undo());
}

/**
 * The gaps that the logs of the chat agent showed, walked as the agent and the user go:
 * a text centred in the free space of a lid, beside its slot, and one at its top left
 * with a margin; an icon on a plate by x and y from the plate's corner; the document
 * read in pages that stay short. In the window, a subtraction keeps the name and the
 * group of the lid, and a delete of all of a group takes the group away, which undo
 * brings back.
 */
async function agentGapsSteps(page, app) {
  const client = await mcpClient(page, "e2e-agent-gaps");
  if (!client) {
    return;
  }
  const objectCount = async () =>
    Object.keys((await page.evaluate(() => window.app.document())).objects)
      .length;
  const before = await objectCount();
  try {
    const { artboard, layers } = await callTool(client, "get_document", {
      summary: true,
    });
    const cut =
      layers.find(
        (layer) => layer.process === "cut" && !layer.locked && layer.visible,
      )?.id ??
      (await callTool(client, "add_layer", { name: "E2E Cut", process: "cut" }))
        .id;
    const lid = {
      x: artboard.width - 140,
      y: artboard.height - 80,
      width: 120,
      height: 60,
    };
    const made = [];
    made.push(
      (
        await callTool(client, "add_shape", {
          kind: "rect",
          ...lid,
          name: "E2E Deckel",
          layer: cut,
        })
      ).id,
    );
    made.push(
      (
        await callTool(client, "add_shape", {
          kind: "rect",
          x: lid.x + 10,
          y: lid.y + 10,
          width: 10,
          height: 40,
          name: "E2E Slot",
          layer: cut,
        })
      ).id,
    );
    // "Write Mia centred in the free space of the lid."
    const centred = await callTool(client, "add_text", {
      text: "Mia",
      in: "E2E Deckel",
      fontSize: 8,
    });
    const box = centred.box;
    expect(
      centred.placed?.in === "E2E Deckel" &&
        box.x >= lid.x + 10 + 10 + 2 - 0.5 &&
        box.x + box.width <= lid.x + lid.width - 2 + 0.5 &&
        box.y >= lid.y + 2 - 0.5 &&
        box.y + box.height <= lid.y + lid.height - 2 + 0.5,
      `add_text in the lid placed ${JSON.stringify(centred)} in ${JSON.stringify(lid)}.`,
    );
    // "And an A at its top left, 5 mm from the edge."
    const corner = await callTool(client, "add_text", {
      text: "A",
      in: "E2E Deckel",
      anchor: "top-left",
      margin: 5,
      fontSize: 5,
    });
    expect(
      Math.abs(corner.box.y - (lid.y + 5)) < 1 &&
        corner.box.x >= lid.x + 5 - 0.01 &&
        corner.box.x < lid.x + 30,
      `add_text at the top left placed ${JSON.stringify(corner.box)} in ${JSON.stringify(lid)}.`,
    );
    // An icon on plate 1, 10 mm from its corner, as list_parts gives places.
    const icon = await callTool(client, "add_icon", {
      icon: "heart",
      plate: 1,
      x: 10,
      y: 12,
      size: 10,
    });
    expect(
      icon.plate === 1 &&
        icon.box.x >= 10 - 0.01 &&
        icon.box.x < 12 &&
        icon.box.y >= 12 - 0.01 &&
        icon.box.y < 14,
      `add_icon on plate 1 answered ${JSON.stringify(icon)}.`,
    );
    // The window has them.
    await page.waitForFunction(
      (ids) =>
        window.app
          .document()
          .then((shown) => ids.every((id) => Boolean(shown.objects[id]))),
      [centred.id, corner.id, icon.id],
      { timeout: 10_000 },
    );
    // Every property of every object, in pages that stay short.
    const read = await client.callTool({
      name: "get_document",
      arguments: { detail: true },
    });
    const text = read.content.find((each) => each.type === "text")?.text ?? "";
    const page1 = JSON.parse(text);
    expect(
      !read.isError &&
        text.length < 21_000 &&
        page1.objects.length > 0 &&
        (page1.next !== undefined || page1.total === page1.objects.length),
      `get_document with detail answered ${text.length} characters: ${text.slice(0, 200)}.`,
    );
    await callTool(client, "remove_objects", {
      ids: [centred.id, corner.id, icon.id],
    });
    // In the window: the lid less its slot keeps its name and its group.
    await callTool(client, "group_objects", { ids: made, name: "E2E Box" });
    await callTool(client, "select_objects", { ids: made });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send(
        "menu-command",
        "subtract",
      ),
    );
    await page.waitForFunction(
      (slot) => window.app.document().then((shown) => !shown.objects[slot]),
      made[1],
      { timeout: 10_000 },
    );
    const cutOut = await page.evaluate(async (id) => {
      const shown = await window.app.document();
      const object = shown.objects[id];
      return {
        kind: object?.kind,
        name: object?.name,
        group: shown.groups?.[object?.group]?.name,
      };
    }, made[0]);
    expect(
      cutOut.kind === "path" &&
        cutOut.name === "E2E Deckel" &&
        cutOut.group === "E2E Box",
      `Subtract in the window left the lid as ${JSON.stringify(cutOut)}.`,
    );
    // A delete of all of the group takes the group away, and undo brings it back.
    await callTool(client, "select_objects", { ids: ["E2E Box"] });
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("Delete");
    const groupNamed = (name) =>
      page.evaluate(
        async (wanted) =>
          Object.values((await window.app.document()).groups ?? {}).some(
            (group) => group.name === wanted,
          ),
        name,
      );
    await page.waitForFunction(
      (id) => window.app.document().then((shown) => !shown.objects[id]),
      made[0],
      { timeout: 5_000 },
    );
    expect(
      !(await groupNamed("E2E Box")),
      "Deleting all of a group in the window left the group.",
    );
    await page.evaluate(() => window.app.undo());
    await page.waitForFunction(
      (id) => window.app.document().then((shown) => Boolean(shown.objects[id])),
      made[0],
      { timeout: 5_000 },
    );
    expect(
      await groupNamed("E2E Box"),
      "Undo of the delete didn't bring the group back.",
    );
    await callTool(client, "remove_objects", { ids: ["E2E Box"] });
    expect(
      (await objectCount()) === before,
      `The walk left ${(await objectCount()) - before} objects behind.`,
    );
  } finally {
    await client.close();
  }
}

/**
 * A client of the MCP server of the app, allowed under its name; null where another
 * Promptline open on this computer holds the port, which only the CI rules out.
 * Closed, it is no longer allowed, so that the list of the settings shows only the
 * clients that a step allows there.
 */
async function mcpClient(page, name) {
  const allowed = await page.evaluate(
    (who) => window.app.allowMcpClient(who),
    name,
  );
  // Where a step closed the window first, the client went with the app's settings.
  const revoke = () =>
    page
      .evaluate((id) => window.app.revokeMcpClient(id), allowed.client.id)
      .catch((error) => {
        if (!page.isClosed()) {
          throw error;
        }
      });
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    await revoke();
    return null;
  }
  const client = new Client({ name, version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: `Bearer ${allowed.token}` } },
    }),
  );
  const close = client.close.bind(client);
  client.close = async () => {
    await close();
    await revoke();
  };
  return client;
}

/**
 * The fonts of this computer, as the chat and the window list them, with a text
 * selected: list_fonts answers a second time at once, as only the files that came or
 * changed are read, and the same fonts as the window has; their names are kept in
 * the cache in the user's data for the next start; and the list of the inspector,
 * opened again, still offers them.
 */
async function fontListSteps(page, app) {
  const client = await mcpClient(page, "e2e-fonts");
  let computer = (await page.evaluate(() => window.app.fonts())).map(
    (each) => each.family,
  );
  if (client) {
    const timed = async () => {
      const started = Date.now();
      const listed = await callTool(client, "list_fonts");
      return { listed, took: Date.now() - started };
    };
    const first = await timed();
    const second = await timed();
    await client.close();
    console.log(
      `Fonts: list_fonts named ${second.listed.computer.length} of this computer in ${first.took} ms, then in ${second.took} ms.`,
    );
    expect(
      second.took < 2_000 &&
        second.listed.computer.join() === first.listed.computer.join() &&
        second.listed.computer.join() === computer.join(),
      `list_fonts took ${second.took} ms the second time, and named ${second.listed.computer.length} fonts where the window has ${computer.length}.`,
    );
    computer = second.listed.computer;
  }
  // Their names kept for the next start, where this computer has fonts.
  const cache = path.join(
    await app.evaluate(({ app }) => app.getPath("userData")),
    "font-cache.json",
  );
  if (computer.length > 0) {
    const kept = JSON.parse(readFileSync(cache, "utf8"));
    expect(
      kept.version === 1 && Object.keys(kept.files).length >= computer.length,
      `The cache of the fonts keeps ${Object.keys(kept.files ?? {}).length} files for ${computer.length} fonts.`,
    );
  }
  // The list of the inspector, opened again, offers them still.
  await page.click("#panel-inspector [data-font]");
  await page.waitForFunction(
    (some) => {
      const offered = new Set(
        [...document.querySelectorAll(".font-menu [data-family]")].map(
          (option) => option.dataset.family,
        ),
      );
      return offered.has("Inter") && some.every((each) => offered.has(each));
    },
    computer.slice(0, 5),
    { timeout: 10_000 },
  );
  await page.keyboard.press("Escape");
  await page.waitForSelector(".font-menu", { state: "detached" });
}

/**
 * Waits out the animation of macOS into full screen, during which the window ignores
 * the page leaving full screen again; other systems have none.
 */
async function fullScreenSettled(page) {
  if (process.platform === "darwin") {
    await page.waitForTimeout(1500);
  }
}

/** What a tool of the MCP server answers, as JSON, or why it failed. */
async function callTool(client, name, input = {}) {
  const answer = await client.callTool({ name, arguments: input });
  const text = answer.content.find((each) => each.type === "text")?.text;
  expect(!answer.isError, `${name} failed: ${text}`);
  return text?.startsWith("{") ? JSON.parse(text) : answer;
}

/**
 * The colours of a picture of PNG at points given as parts of its width and height,
 * each [red, green, blue], on white where it is clear.
 */
function coloursAt(page, png, points) {
  return page.evaluate(
    async ({ png, points }) => {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("The picture didn't load."));
        image.src = `data:image/png;base64,${png}`;
      });
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, image.width, image.height);
      context.drawImage(image, 0, 0);
      return points.map(([x, y]) => [
        ...context.getImageData(
          Math.floor(x * image.width),
          Math.floor(y * image.height),
          1,
          1,
        ).data,
      ]);
    },
    { png, points },
  );
}

/**
 * The scan of the board and the card found on it, each behind a toggle of the status
 * bar beside the grid's: off, the scan or the outline of the card leaves the canvas,
 * which the settings keep, and on again it comes back, the drawing as it was. The
 * context menu of the canvas removes the scan with all found on it as one step, and
 * its toggles with it; undo brings it back. The sheet of the devices opens again, on
 * its list.
 */
async function bedLayerSteps(app, page) {
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="close"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="close"]');
  await page.waitForSelector("#toggle-photo:not([hidden])", { timeout: 5_000 });
  await page.waitForSelector("#toggle-found:not([hidden])", { timeout: 5_000 });
  const drawing = async () =>
    JSON.stringify((await page.evaluate(() => window.app.document())).objects);
  const before = await drawing();
  // The grey of the card against the board's, and the green of the zone's outline at
  // the middles of its edges, as the canvas shows them now.
  const layers = async () => {
    const box = await page.locator("#canvas").boundingBox();
    const { card, board, edges } = await page.evaluate(async () => {
      const canvas = document.querySelector("#canvas");
      const frame = canvas.getBoundingClientRect();
      const [scale, offsetX, offsetY] = canvas.dataset.view
        .split(",")
        .map(Number);
      const at = ([x, y], dx = 0, dy = 0) => [
        (offsetX + x * scale + dx) / frame.width,
        (offsetY + y * scale + dy) / frame.height,
      ];
      const grid = (left, top, right, bottom) => {
        const points = [];
        for (let u = 0; u < 5; u += 1) {
          for (let v = 0; v < 5; v += 1) {
            points.push(
              at([
                left + ((right - left) * (u + 0.5)) / 5,
                top + ((bottom - top) * (v + 0.5)) / 5,
              ]),
            );
          }
        }
        return points;
      };
      const loop = (await window.app.document()).bed.zone[0];
      const edges = [];
      for (let index = 0; index < loop.length; index += 1) {
        const [a, b] = [loop[index], loop[(index + 1) % loop.length]];
        const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        for (let dx = -3; dx <= 3; dx += 1) {
          for (let dy = -3; dy <= 3; dy += 1) {
            edges.push(at(middle, dx, dy));
          }
        }
      }
      // The card lies at 132 to 182 by 26 to 96 mm, the board around it.
      return {
        card: grid(140, 34, 174, 88),
        board: grid(20, 20, 110, 100),
        edges,
      };
    });
    const png = (await page.screenshot({ clip: box })).toString("base64");
    const colours = await coloursAt(page, png, [...card, ...board, ...edges]);
    const median = (list) => {
      const sorted = list
        .map(([r, g, b]) => (r + g + b) / 3)
        .sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    };
    const flags = await page.$eval("#canvas", (canvas) => ({
      photo: canvas.dataset.bedPhoto,
      found: canvas.dataset.bedFound,
    }));
    return {
      ...flags,
      contrast: Math.round(
        median(colours.slice(0, card.length)) -
          median(colours.slice(card.length, card.length + board.length)),
      ),
      green: colours
        .slice(card.length + board.length)
        .filter(([r, g, b]) => g - r > 50 && g - b > 20).length,
    };
  };
  const shown = await layers();
  expect(
    shown.photo === "true" &&
      shown.found === "true" &&
      shown.contrast > 60 &&
      shown.green > 0,
    `The scan and the card found on it didn't show: ${JSON.stringify(shown)}`,
  );
  const pressed = (id) =>
    page.$eval(id, (button) => button.getAttribute("aria-pressed"));
  const kept = () => page.evaluate(() => window.app.settings());
  // Off, each leaves the canvas alone, the other staying.
  await page.click("#toggle-photo");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.bedPhoto === "false",
    null,
    { timeout: 5_000 },
  );
  const noPhoto = await layers();
  expect(
    (await pressed("#toggle-photo")) === "false" &&
      !(await kept()).bedPhotoShown &&
      noPhoto.found === "true" &&
      Math.abs(noPhoto.contrast) < 15 &&
      noPhoto.green > 0,
    `The toggle Photo/Scan didn't hide the scan alone: ${JSON.stringify(noPhoto)}`,
  );
  await page.click("#toggle-found");
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.bedFound === "false",
    null,
    { timeout: 5_000 },
  );
  const nothing = await layers();
  expect(
    (await pressed("#toggle-found")) === "false" &&
      !(await kept()).bedFoundShown &&
      nothing.photo === "false" &&
      nothing.green === 0,
    `The toggle Material Detection didn't hide the outline: ${JSON.stringify(nothing)}`,
  );
  // On again, both come back.
  await page.click("#toggle-photo");
  await page.click("#toggle-found");
  await page.waitForFunction(
    () => {
      const { bedPhoto, bedFound } = document.querySelector("#canvas").dataset;
      return bedPhoto === "true" && bedFound === "true";
    },
    null,
    { timeout: 5_000 },
  );
  const again = await layers();
  const settings = await kept();
  expect(
    again.contrast > 60 &&
      again.green > 0 &&
      settings.bedPhotoShown &&
      settings.bedFoundShown &&
      (await drawing()) === before,
    `The toggles didn't bring the scan and the card back: ${JSON.stringify(again)}`,
  );
  // The chat's toggle answers in a few lines, with how much was found, not with the
  // outlines, which read_bed gives.
  const agent = await mcpClient(page, "e2e-bed-toggle");
  if (agent) {
    try {
      const hidden = await agent.callTool({
        name: "set_bed_photo",
        arguments: { found: false },
      });
      const text = hidden.content.find((each) => each.type === "text")?.text;
      const brief = JSON.parse(text ?? "{}");
      await page.waitForFunction(
        () => document.querySelector("#canvas").dataset.bedFound === "false",
        null,
        { timeout: 5_000 },
      );
      await callTool(agent, "set_bed_photo", { found: true });
      await page.waitForFunction(
        () => document.querySelector("#canvas").dataset.bedFound === "true",
        null,
        { timeout: 5_000 },
      );
      expect(
        !hidden.isError &&
          text.length < 1_000 &&
          brief.found === false &&
          brief.pieces === 1 &&
          brief.zone?.area > 0 &&
          /read_bed/.test(brief.outlines),
        `set_bed_photo answered ${text?.length} characters: ${text?.slice(0, 300)}.`,
      );
    } finally {
      await agent.close();
    }
  }
  // The context menu of the canvas, where no object lies, removes the scan.
  await recordMenus(app);
  const box = await page.locator("#canvas").boundingBox();
  let offered = false;
  for (const [x, y] of [
    [box.x + box.width / 2, box.y + 20],
    [box.x + 20, box.y + box.height / 2],
    [box.x + box.width - 20, box.y + box.height - 20],
    [box.x + box.width / 2, box.y + box.height - 20],
  ]) {
    await page.mouse.click(x, y, { button: "right" });
    for (let tries = 0; tries < 10 && !offered; tries += 1) {
      await page.waitForTimeout(100);
      offered = await app.evaluate(() =>
        (globalThis.recordedMenus.at(-1) ?? []).some(
          (each) => each.label === "Remove the Photo/Scan",
        ),
      );
    }
    if (offered) {
      break;
    }
    await page.keyboard.press("Escape");
  }
  const offers = await app.evaluate(() =>
    (globalThis.recordedMenus.at(-1) ?? []).map((each) => ({
      label: each.label,
      checked: each.checked,
    })),
  );
  expect(
    offered &&
      offers.some(
        (each) => each.label === "Show the Photo/Scan" && each.checked,
      ) &&
      offers.some(
        (each) => each.label === "Show the Material Detection" && each.checked,
      ),
    `The context menu of the canvas offers ${JSON.stringify(offers)}.`,
  );
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((each) => each.label === "Remove the Photo/Scan")
      .click(),
  );
  await page.waitForSelector("#toggle-photo", {
    state: "hidden",
    timeout: 5_000,
  });
  const removed = await page.evaluate(async () => ({
    bed: (await window.app.document()).bed ?? null,
    found: document.querySelector("#toggle-found").hidden,
  }));
  expect(
    removed.bed === null && removed.found && (await drawing()) === before,
    `Removing the scan left ${JSON.stringify(removed)}.`,
  );
  // Undo brings the scan back with the card found on it, and the toggles.
  const undone = await page.evaluate(() => window.app.undo());
  await page.waitForSelector("#toggle-photo:not([hidden])", { timeout: 5_000 });
  const back = await page.evaluate(async () => {
    const { bed } = await window.app.document();
    return {
      camera: bed?.photo?.camera,
      pieces: bed?.pieces?.length,
      zone: bed?.zone?.length,
    };
  });
  expect(
    undone === "Remove the scan" &&
      back.camera === "board" &&
      back.pieces === 1 &&
      back.zone > 0,
    `Undo of "${undone}" brought back ${JSON.stringify(back)}.`,
  );
  const restored = await layers();
  expect(
    restored.contrast > 60 && restored.green > 0,
    `After undo the scan and the card didn't show: ${JSON.stringify(restored)}`,
  );
  await app.evaluate(({ Menu }) => {
    Menu.buildFromTemplate = globalThis.buildMenu;
  });
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "devices",
    ),
  );
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="back"]:not([disabled])',
    { timeout: 15_000 },
  );
  await page.click('#laser-sheet [data-laser="back"]');
}

/** Drops a file of the disk onto the window, as one dragged from the Explorer or the Finder. */
async function dropFile(page, file) {
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.id = "file-drop";
    input.hidden = true;
    document.body.append(input);
  });
  await page.setInputFiles("#file-drop", file);
  await page.evaluate(() => {
    const input = document.querySelector("#file-drop");
    const transfer = new DataTransfer();
    transfer.items.add(input.files[0]);
    input.remove();
    document.querySelector("#canvas").dispatchEvent(
      new DragEvent("drop", {
        dataTransfer: transfer,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
}

/**
 * A drawing that fills by the rule of even and odd, as a user drops it onto the
 * window: a ball with a star and letters cut out, all its parts turning the same way.
 * It comes in on a layer of its own, and the canvas shows the star and the counters of
 * the letters as holes rather than black; undo takes it away again.
 */
async function fillRuleSteps(page) {
  const objects = await page.$eval("#canvas", (canvas) =>
    Number(canvas.dataset.objects),
  );
  await dropFile(
    page,
    fileURLToPath(new URL("fixtures/evenodd-ball.svg", import.meta.url)),
  );
  await page.waitForFunction(
    (count) =>
      Number(document.querySelector("#canvas").dataset.objects) > count,
    objects,
    { timeout: 10_000 },
  );
  const ball = await page.evaluate(async () => {
    const shown = await window.app.document();
    const found = Object.values(shown.objects).find(
      (object) => object.name === "Probe ball",
    );
    return found && { id: found.id, artboard: shown.artboard };
  });
  expect(ball, "The ball of the dropped drawing isn't in the document.");
  const client = await mcpClient(page, "e2e-fill-rule");
  if (client) {
    const preview = await client.callTool({
      name: "render_preview",
      arguments: { ids: [ball.id] },
    });
    await client.close();
    const png = preview.content.find((each) => each.type === "image")?.data;
    expect(png, "render_preview gave no picture of the ball.");
    // The drawing measures 100 × 120 mm from the top left of the artboard.
    const { width, height } = ball.artboard;
    const [star, body, counter] = await coloursAt(page, png, [
      [50 / width, 45 / height],
      [20 / width, 65 / height],
      [35 / width, 80 / height],
    ]);
    const light = (colour) => (colour[0] + colour[1] + colour[2]) / 3;
    expect(
      light(star) > 200 && light(body) < 120 && light(counter) < 120,
      `The ball shows the star ${star}, the ball ${body} and the counter of the O ${counter}: the star should be clear.`,
    );
  }
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (count) =>
      Number(document.querySelector("#canvas").dataset.objects) === count,
    objects,
  );
}

/**
 * Clean Up Paths, as a user goes: a square, the same square drawn the other way round
 * on top of it and a line along its top; Select All and the command leave the square
 * alone in one step, and the chat's check right after it finds no line on another.
 */
async function cleanUpSteps(page, app) {
  const square = "M20 20 L80 20 L80 80 L20 80 Z";
  const refused = await page.evaluate(
    async (paths) => {
      const shown = await window.app.document();
      return window.app.edit("Lines twice", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        ...paths.map(([id, d], index) => ({
          type: "add-object",
          layer: shown.layers[0].id,
          index,
          object: {
            id,
            kind: "path",
            name: id,
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            d,
          },
        })),
      ]);
    },
    [
      ["clean-square", square],
      ["clean-copy", "M80 20 L20 20 L20 80 L80 80 Z"],
      ["clean-line", "M30 20 L70 20"],
    ],
  );
  expect(!refused, `The lines twice were refused: ${refused}.`);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "select-all",
    ),
  );
  await page.waitForFunction(
    () =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === 3,
  );
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "normalize-paths",
    ),
  );
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.objects === "1",
    null,
    { timeout: 5_000 },
  );
  const left = await page.evaluate(async () => {
    const shown = await window.app.document();
    return {
      ids: Object.keys(shown.objects),
      d: shown.objects["clean-square"]?.d,
    };
  });
  expect(
    left.ids.join() === "clean-square" &&
      left.d === "M20 20 L80 20 L80 80 L20 80 Z",
    `Clean Up Paths left ${JSON.stringify(left.ids)}, the square ${left.d}.`,
  );
  const client = await mcpClient(page, "e2e-clean-up");
  if (client) {
    const checked = await callTool(client, "normalize_paths", { check: true });
    await client.close();
    expect(
      checked.left === 0 && checked.duplicates === 0 && checked.overlaps === 0,
      `Right after Clean Up Paths, the check finds ${JSON.stringify(checked)}.`,
    );
  }
  // One step: undo brings the copy and the line back.
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.objects === "3",
  );
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Clear the lines", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
    ]);
  });
}

/** How far path data of lines and curves lies off a circle at most, at its anchors and the middles of its curves. */
function offCircle(d, cx, cy, r) {
  let off = 0;
  let from = [0, 0];
  const reach = ([x, y]) => {
    off = Math.max(off, Math.abs(Math.hypot(x - cx, y - cy) - r));
  };
  for (const [, command, rest] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const numbers = (rest.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    if (command === "C") {
      const [ax, ay, bx, by, x, y] = numbers;
      reach([
        (from[0] + 3 * ax + 3 * bx + x) / 8,
        (from[1] + 3 * ay + 3 * by + y) / 8,
      ]);
      from = [x, y];
    } else if (command !== "Z") {
      from = [numbers[0], numbers[1]];
    }
    if (command !== "Z") {
      reach(from);
    }
  }
  return off;
}

/**
 * A picture of a circle of 24 × 24 pixels over 24 mm, as one of few pixels from the
 * web: vectorized in the chat, it comes out as a true circle of four curves, round
 * within a fifth of a mm, without a warning of steps. Then the edges of the pixels of
 * a circle as a path, as an older trace drew it: *Smooth Paths* from the context menu
 * makes a circle of them, round within a fifth of a mm, in one step, and undo brings
 * the steps back.
 */
async function roundTraceSteps(page, app) {
  const client = await mcpClient(page, "e2e-round-trace");
  if (!client) {
    return;
  }
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 24;
    const context = canvas.getContext("2d");
    const pixels = context.createImageData(24, 24);
    for (let y = 0; y < 24; y += 1) {
      for (let x = 0; x < 24; x += 1) {
        const grey = Math.hypot(x + 0.5 - 12, y + 0.5 - 12) <= 10 ? 0 : 255;
        pixels.data.set([grey, grey, grey, 255], (y * 24 + x) * 4);
      }
    }
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL("image/png");
  });
  const refused = await page.evaluate(async (src) => {
    const shown = await window.app.document();
    return window.app.edit("A picture of few pixels", [
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "round-picture",
          kind: "image",
          name: "Muster",
          transform: [1, 0, 0, 1, 20, 20],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 24,
          height: 24,
          src,
        },
      },
    ]);
  }, png);
  expect(!refused, `The picture was refused: ${refused}.`);
  const made = await callTool(client, "vectorize_picture", {
    id: "round-picture",
    mode: "outline",
  });
  const traced = await page.evaluate(
    async (id) => (await window.app.document()).objects[id]?.d,
    made.id,
  );
  const curves = (traced?.match(/C/g) ?? []).length;
  const off = offCircle(traced ?? "", 32, 32, 10);
  expect(
    curves === 4 && off < 0.2 && made.warning === undefined,
    `The circle of few pixels came out as ${curves} curves, ${off} mm off round, ${made.warning ?? "without a warning"}: ${traced}.`,
  );
  // The edges of the pixels of the same circle, as a path.
  const corners = [];
  for (let at = 0; at < 1440; at += 1) {
    const angle = (at / 1440) * 2 * Math.PI;
    const point = [
      Math.round(100 + 10 * Math.cos(angle)),
      Math.round(100 + 10 * Math.sin(angle)),
    ];
    const last = corners.at(-1);
    if (last && last[0] === point[0] && last[1] === point[1]) {
      continue;
    }
    if (last && last[0] !== point[0] && last[1] !== point[1]) {
      corners.push([point[0], last[1]]);
    }
    corners.push(point);
  }
  corners.pop();
  const stairs = `M${corners.map(([x, y]) => `${x} ${y}`).join(" L")} Z`;
  await page.evaluate(async (d) => {
    const shown = await window.app.document();
    await window.app.edit("Clear the picture", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "round-stairs",
          kind: "path",
          name: "Probe",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d,
        },
      },
    ]);
  }, stairs);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "select-all",
    ),
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#canvas")?.dataset.selected === "round-stairs",
  );
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "smooth-paths",
    ),
  );
  await page.waitForFunction(
    async () =>
      (
        (await window.app.document()).objects["round-stairs"]?.d.match(/L/g) ??
        []
      ).length < 10,
    null,
    { timeout: 5_000 },
  );
  const smooth = await page.evaluate(
    async () => (await window.app.document()).objects["round-stairs"]?.d,
  );
  const smoothOff = offCircle(smooth ?? "", 100, 100, 10);
  expect(
    smoothOff < 0.2,
    `Smooth Paths left the steps ${smoothOff} mm off round: ${smooth}.`,
  );
  await client.close();
  await page.evaluate(() => window.app.undo());
  const back = await page.evaluate(
    async () => (await window.app.document()).objects["round-stairs"]?.d,
  );
  expect(back === stairs, "Undo didn't bring the steps back.");
  await page.evaluate(async () => {
    const shown = await window.app.document();
    await window.app.edit("Clear the steps", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
    ]);
  });
}

/**
 * A command right after a step acts on the drawing of that step, also where the window
 * shows the step only with its next frame: as it does for a step that comes right after
 * one that took long to show, in a window behind others that draws no frames for a
 * while (the installer of 1.34.5 on macOS). Select All from the menu, sent as the step
 * comes, and ⌘A / Ctrl+A, pressed as it comes, each select the objects of that step,
 * not those of the step before it.
 */
async function newestDocumentSteps(page, app) {
  const mac =
    (await page.evaluate(() => document.body.dataset.platform)) === "darwin";
  // Each show of the drawing takes 60 ms, as one of a large drawing does, and the frames
  // come late: a step that comes right after another waits for its frame.
  await page.evaluate(() => {
    const query = Document.prototype.querySelector;
    const frame = window.requestAnimationFrame;
    globalThis.newestHooks = { query, frame };
    Document.prototype.querySelector = function (selectors) {
      if (selectors === "#panel-history") {
        const until = performance.now() + 60;
        let spins = 0;
        while (performance.now() < until) {
          spins += 1;
        }
        globalThis.newestSpins = spins;
      }
      return query.call(this, selectors);
    };
    window.requestAnimationFrame = (run) =>
      setTimeout(() => run(performance.now()), 250);
    if (!globalThis.newestListens) {
      globalThis.newestListens = true;
      window.app.onDocumentChanged((message) =>
        globalThis.newestProbe?.(message),
      );
    }
  });
  // Select All from the menu of the main process, sent right after the second step.
  const menuAfterStep = () =>
    app.evaluate(({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents;
      const send = contents.send;
      let left = 2;
      contents.send = (channel, ...args) => {
        send.call(contents, channel, ...args);
        left -= channel === "document-changed" ? 1 : 0;
        if (left === 0) {
          delete contents.send;
          send.call(contents, "menu-command", "select-all");
        }
      };
    });
  const tries = [];
  try {
    for (const [at, way] of ["menu", "key", "menu", "key"].entries()) {
      if (way === "menu") {
        await menuAfterStep();
      }
      const made = await page.evaluate(
        async ({ way, mac, at }) => {
          const canvas = document.querySelector("#canvas");
          const shown = await window.app.document();
          const layer = shown.layers[0].id;
          const rect = (id, x) => ({
            type: "add-object",
            layer,
            index: 0,
            object: {
              id,
              kind: "rect",
              name: id,
              transform: [1, 0, 0, 1, 20 + 3 * x, 20],
              style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
              process: null,
              width: 2,
              height: 2,
              cornerRadius: 0,
            },
          });
          // Each try makes one more than the one before, so that its count is its own.
          const count = at + 2;
          let seen = 0;
          let held = null;
          let probed;
          const second = new Promise((resolve) => {
            probed = resolve;
          });
          globalThis.newestProbe = () => {
            seen += 1;
            if (seen < 2) {
              return;
            }
            globalThis.newestProbe = null;
            probed();
            // Shown at once, the canvas would have drawn the objects of the step by now.
            held =
              Number(canvas.dataset.objects) +
                Number(canvas.dataset.skipped) !==
              count;
            if (way === "key") {
              canvas.dispatchEvent(
                new KeyboardEvent("keydown", {
                  key: "a",
                  code: "KeyA",
                  ctrlKey: !mac,
                  metaKey: mac,
                  bubbles: true,
                  cancelable: true,
                }),
              );
            }
          };
          // Both steps at once, as two of a run come: the second right after the first.
          const refused = await Promise.all([
            window.app.edit("Newest, before", [
              ...Object.keys(shown.objects).map((id) => ({
                type: "remove-object",
                id,
              })),
              rect(`newest-before-${at}`, 0),
            ]),
            window.app.edit("Newest, after", [
              { type: "remove-object", id: `newest-before-${at}` },
              ...Array.from({ length: count }, (_, k) =>
                rect(`newest-after-${at}-${k}`, k + 1),
              ),
            ]),
          ]);
          // The answers to the steps may come before their documents.
          await Promise.race([
            second,
            new Promise((resolve) => setTimeout(resolve, 5_000)),
          ]);
          return { held, seen, refused: refused.filter(Boolean) };
        },
        { way, mac, at },
      );
      expect(
        made.refused.length === 0 && made.held !== null,
        `The steps for Select All by ${way} went as ${JSON.stringify(made)}.`,
      );
      const wanted = Array.from(
        { length: at + 2 },
        (_, k) => `newest-after-${at}-${k}`,
      )
        .sort()
        .join(" ");
      const chosen = () =>
        page.$eval("#canvas", (canvas) =>
          canvas.dataset.selected.split(" ").sort().join(" "),
        );
      await page
        .waitForFunction(
          (wanted) =>
            document
              .querySelector("#canvas")
              .dataset.selected.split(" ")
              .sort()
              .join(" ") === wanted,
          wanted,
          { timeout: 5_000 },
        )
        .catch(() => undefined);
      const selected = await chosen();
      expect(
        selected === wanted,
        `Select All by ${way} right after a step selected "${selected}", not its objects ${wanted}; the step ${made.held ? "waited for its frame" : "showed at once"}.`,
      );
      tries.push({ way, held: made.held });
    }
  } finally {
    await app.evaluate(({ BrowserWindow }) => {
      delete BrowserWindow.getAllWindows()[0].webContents.send;
    });
    await page.evaluate(async () => {
      Document.prototype.querySelector = globalThis.newestHooks.query;
      window.requestAnimationFrame = globalThis.newestHooks.frame;
      globalThis.newestProbe = null;
      const shown = await window.app.document();
      await window.app.edit(
        "Clear the newest",
        Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
      );
    });
  }
  // A step that waited proves that the command showed it first.
  const waited = tries.filter((each) => each.held);
  expect(
    waited.some((each) => each.way === "menu") &&
      waited.some((each) => each.way === "key"),
    `No step waited for its frame for Select All by both ways: ${JSON.stringify(tries)}; the slow shows of the step no longer make it wait.`,
  );
  console.log(
    `Newest document: Select All right after a step chose its objects in ${tries.length} tries by the menu and by the key, the step waiting for its frame in ${waited.length}.`,
  );
}

/** The alpha of a picture of PNG at points given as parts of its width and height, and its size in pixels. */
function alphasAt(page, src, points) {
  return page.evaluate(
    async ({ src, points }) => {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("The picture didn't load."));
        image.src = src;
      });
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return {
        width: image.width,
        alphas: points.map(
          ([x, y]) =>
            context.getImageData(
              Math.floor(x * image.width),
              Math.floor(y * image.height),
              1,
              1,
            ).data[3],
        ),
      };
    },
    { src, points },
  );
}

/**
 * A picture of a black ring on white, as a sticker from the web: *Remove Background*
 * from its context menu makes the white around it clear in one step, here on the
 * computer, while the ring and the white inside it stay; undo brings the white back,
 * and remove_background in the chat does it again, made twice as large.
 */
async function backgroundSteps(page, app) {
  const src = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 30;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 40, 30);
    context.fillStyle = "#000000";
    context.beginPath();
    context.arc(20, 15, 12, 0, 2 * Math.PI);
    context.arc(20, 15, 6, 0, 2 * Math.PI, true);
    context.fill();
    return canvas.toDataURL("image/png");
  });
  const refused = await page.evaluate(async (src) => {
    const shown = await window.app.document();
    return window.app.edit("A sticker", [
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "sticker",
          kind: "image",
          name: "Muster",
          transform: [1, 0, 0, 1, 20, 20],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 40,
          height: 30,
          src,
        },
      },
    ]);
  }, src);
  expect(!refused, `The sticker was refused: ${refused}.`);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "select-all",
    ),
  );
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.selected === "sticker",
  );
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "remove-background",
    ),
  );
  await page.waitForFunction(
    async (before) =>
      (await window.app.document()).objects.sticker?.src !== before,
    src,
    { timeout: 5_000 },
  );
  const cleared = await page.evaluate(
    async () => (await window.app.document()).objects.sticker?.src,
  );
  // A corner, the ring, and the white inside the ring.
  const points = [
    [0.02, 0.03],
    [0.5, 0.15],
    [0.5, 0.5],
  ];
  const seen = await alphasAt(page, cleared, points);
  expect(
    seen.alphas[0] === 0 && seen.alphas[1] === 255 && seen.alphas[2] === 255,
    `Remove Background left the alphas ${seen.alphas.join(", ")} at the corner, the ring and its inside.`,
  );
  await page.evaluate(() => window.app.undo());
  const back = await page.evaluate(
    async () => (await window.app.document()).objects.sticker?.src,
  );
  expect(back === src, "Undo didn't bring the white back.");
  const client = await mcpClient(page, "e2e-background");
  if (client) {
    await callTool(client, "remove_background", { id: "Muster", upscale: 2 });
    await client.close();
    const larger = await page.evaluate(
      async () => (await window.app.document()).objects.sticker?.src,
    );
    const twice = await alphasAt(page, larger, points);
    expect(
      twice.width === 80 && twice.alphas[0] === 0 && twice.alphas[1] === 255,
      `remove_background made the sticker ${twice.width} pixels wide, with the alphas ${twice.alphas.join(", ")}.`,
    );
  }
  await contourHolesSteps(page, app);
  const clearRefused = await page.evaluate(async () => {
    const shown = await window.app.document();
    return window.app.edit("Clear the sticker", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
    ]);
  });
  expect(!clearRefused, `Clearing the sticker was refused: ${clearRefused}.`);
}

/**
 * The inside of the ring cut out too, as a user asks "the inside of the a should come
 * out as well" of a sticker whose background went and whose inside stayed white: the
 * chat's add_contour goes around the ring alone, and with holes true around its inside
 * too, one contour of two loops that says it has one hole; in the window, the box
 * Inside too beside the contour of the picture does the same. Undo takes each back.
 */
async function contourHolesSteps(page, app) {
  const loops = (shown, id) =>
    (shown.objects[id]?.d?.match(/M/gi) ?? []).length;
  const client = await mcpClient(page, "e2e-contour-holes");
  if (client) {
    const outer = await callTool(client, "add_contour", {
      ids: ["Muster"],
      distance: 1,
    });
    const cut = await callTool(client, "add_contour", {
      ids: ["Muster"],
      distance: 1,
      holes: true,
    });
    await client.close();
    const shown = await page.evaluate(() => window.app.document());
    const [around] = outer.added;
    const [inside] = cut.added;
    expect(
      loops(shown, around) === 1 &&
        cut.holes === 1 &&
        loops(shown, inside) === 2,
      `add_contour gave ${loops(shown, around)} loop(s) around the ring, and with holes ${loops(shown, inside)} loop(s) and ${cut.holes} hole(s).`,
    );
    await page.evaluate(() => window.app.undo());
    await page.evaluate(() => window.app.undo());
    await page.waitForFunction(
      async (ids) => {
        const objects = (await window.app.document()).objects;
        return ids.every((id) => objects[id] === undefined);
      },
      [around, inside],
      { timeout: 5_000 },
    );
  }
  // The window: the picture selected, its box Inside too ticked, then Outside.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "select-all",
    ),
  );
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.selected === "sticker",
  );
  await page.click('[data-panel="inspector"]');
  const box = '#panel-inspector input[data-act="contour:holes"]';
  if (!(await page.isVisible(box))) {
    await page.click("#panel-inspector [data-more]");
  }
  await page.fill('input[name="offset"]', "1");
  await page.press('input[name="offset"]', "Tab");
  await page.check(box);
  const before = Object.keys(
    (await page.evaluate(() => window.app.document())).objects,
  );
  await page.click('#panel-inspector [data-act="contour:out"]');
  await page.waitForFunction(
    async (count) =>
      Object.keys((await window.app.document()).objects).length > count,
    before.length,
    { timeout: 10_000 },
  );
  const shown = await page.evaluate(() => window.app.document());
  const added = Object.keys(shown.objects).filter((id) => !before.includes(id));
  // The box stays ticked while the inspector draws anew, as the next contour reads it.
  const ticked = await page.evaluate(
    (box) => document.querySelector(box)?.checked === true,
    box,
  );
  expect(
    added.length === 1 && loops(shown, added[0]) === 2 && ticked,
    `Inside too gave ${added.length} contour(s) of ${loops(shown, added[0])} loop(s), its box ${ticked ? "ticked" : "cleared"}.`,
  );
  await page.uncheck(box);
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    async (id) => (await window.app.document()).objects[id] === undefined,
    added[0],
    { timeout: 5_000 },
  );
}

/**
 * A picture of 300 × 300 mm at 500 PPI, 5906² pixels, placed on the drawing: a worker
 * decodes it off the page, the canvas shows its box faintly meanwhile and then the
 * picture, and the window never stands still for long. Then two dozen pictures, more
 * than the window kept decoded before by their number: render_preview decodes each
 * once, so the previews after the first come quickly.
 */
async function largePictureSteps(page) {
  // Black on the left half, white on the right, as a JPEG, as a generated picture comes.
  const src = await page.evaluate(async () => {
    const side = 5906;
    const paper = new OffscreenCanvas(side, side);
    const pen = paper.getContext("2d");
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, side, side);
    pen.fillStyle = "#000000";
    pen.fillRect(0, 0, side / 2, side);
    const blob = await paper.convertToBlob({
      type: "image/jpeg",
      quality: 0.92,
    });
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
  });
  await page.evaluate(() => {
    globalThis.e2eLong = [];
    globalThis.e2eLongTasks = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        globalThis.e2eLong.push(Math.round(entry.duration));
      }
    });
    globalThis.e2eLongTasks.observe({ type: "longtask" });
  });
  const image = (id, x, y, size, source) => ({
    id,
    kind: "image",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: "engrave-raster",
    width: size,
    height: size,
    src: source,
  });
  const place = (label, objects) =>
    page.evaluate(
      async ({ label, objects }) => {
        const shown = await window.app.document();
        const layer =
          shown.layers.find((each) => each.visible && !each.locked) ??
          shown.layers[0];
        return window.app.edit(
          label,
          objects.map((object, index) => ({
            type: "add-object",
            layer: layer.id,
            index,
            object,
          })),
        );
      },
      { label, objects },
    );
  const refused = await place("Place a large picture", [
    image("e2e-large", 20, 20, 100, src),
  ]);
  expect(!refused, `Placing the large picture was refused: ${refused}`);
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.decoding === "1",
    null,
    { timeout: 10_000 },
  );
  await page.waitForFunction(
    () => document.querySelector("#canvas").dataset.decoding === "0",
    null,
    { timeout: 30_000 },
  );
  const stall = await page.evaluate(() => {
    globalThis.e2eLongTasks.disconnect();
    return Math.max(0, ...globalThis.e2eLong);
  });
  // Its left half black and its right half white on the canvas now.
  const box = await page.locator("#canvas").boundingBox();
  const points = await page.evaluate(() => {
    const canvas = document.querySelector("#canvas");
    const frame = canvas.getBoundingClientRect();
    const [scale, offsetX, offsetY] = canvas.dataset.view
      .split(",")
      .map(Number);
    return [
      [45, 70],
      [95, 70],
    ].map(([x, y]) => [
      (offsetX + x * scale) / frame.width,
      (offsetY + y * scale) / frame.height,
    ]);
  });
  const png = (await page.screenshot({ clip: box })).toString("base64");
  const [left, right] = (await coloursAt(page, png, points)).map(
    ([r, g, b]) => (r + g + b) / 3,
  );
  expect(
    left < 60 && right > 200,
    `The large picture shows ${left} and ${right} on the canvas, after the window stood still for ${stall} ms at most.`,
  );
  console.log(
    `A picture of 5906² pixels stalled the window ${stall} ms at most.`,
  );
  await page.evaluate(() => window.app.undo());
  // Two dozen pictures of their own, more than sixteen.
  const client = await mcpClient(page, "e2e-pictures-many");
  if (!client) {
    return;
  }
  try {
    const sources = await page.evaluate(async () => {
      const made = [];
      for (let at = 0; at < 24; at += 1) {
        const paper = new OffscreenCanvas(512, 512);
        const pen = paper.getContext("2d");
        pen.fillStyle = `hsl(${at * 15} 60% 50%)`;
        pen.fillRect(0, 0, 512, 512);
        const blob = await paper.convertToBlob({ type: "image/png" });
        made.push(
          await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(blob);
          }),
        );
      }
      return made;
    });
    const many = await place(
      "Place two dozen pictures",
      sources.map((source, at) =>
        image(
          `e2e-many-${at}`,
          10 + (at % 6) * 30,
          10 + Math.floor(at / 6) * 30,
          25,
          source,
        ),
      ),
    );
    expect(!many, `Placing two dozen pictures was refused: ${many}`);
    const times = [];
    for (let again = 0; again < 3; again += 1) {
      const started = performance.now();
      const preview = await client.callTool({
        name: "render_preview",
        arguments: {},
      });
      times.push(Math.round(performance.now() - started));
      expect(
        !preview.isError &&
          preview.content.some((each) => each.type === "image"),
        `render_preview of two dozen pictures answered ${JSON.stringify(preview).slice(0, 300)}`,
      );
    }
    console.log(
      `render_preview of two dozen pictures took ${times.join(", ")} ms.`,
    );
    await page.evaluate(() => window.app.undo());
  } finally {
    await client.close();
  }
}

/**
 * A very large combined path, as combine_shapes makes of a traced picture: 3000 rings
 * of curves in one path. Selected, the inspector counts how many more fit in a worker,
 * so that the window answers at once rather than standing still for seconds, as it
 * did; Place lays the copies that the worker counted as one step.
 */
async function largePathSteps(page) {
  const rings = 3000;
  const refused = await page.evaluate(async (rings) => {
    const parts = [];
    const columns = Math.ceil(Math.sqrt(rings * 1.5));
    for (let at = 0; at < rings; at += 1) {
      const cx = 10 + (at % columns) * (110 / columns);
      const cy = 10 + Math.floor(at / columns) * (110 / columns);
      const r = 40 / columns;
      const k = r * 0.5523;
      parts.push(
        `M${cx + r} ${cy} C${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} C${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} C${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} C${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} Z`,
      );
    }
    const shown = await window.app.document();
    const layer =
      shown.layers.find((each) => each.visible && !each.locked) ??
      shown.layers[0];
    return window.app.edit("Add a large combined path", [
      {
        type: "add-object",
        layer: layer.id,
        index: 0,
        object: {
          id: "e2e-large-path",
          kind: "path",
          name: "Combined rings",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          d: parts.join(" "),
        },
      },
    ]);
  }, rings);
  expect(!refused, `Adding the large path was refused: ${refused}`);
  await page.click('[data-panel="layers"]');
  await page.evaluate(() => {
    globalThis.e2eLong = [];
    globalThis.e2eLongTasks = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        globalThis.e2eLong.push(Math.round(entry.duration));
      }
    });
    globalThis.e2eLongTasks.observe({ type: "longtask" });
  });
  const started = Date.now();
  await page.click('#layers .node[data-object="e2e-large-path"]');
  await page.click('[data-panel="inspector"]');
  await page.waitForSelector(
    '#panel-inspector [data-act="fits:place"]:not([disabled])',
    { timeout: 60_000 },
  );
  const counted = Date.now() - started;
  const stall = await page.evaluate(() => {
    globalThis.e2eLongTasks.disconnect();
    return Math.max(0, ...globalThis.e2eLong);
  });
  const words = await page.textContent("#panel-inspector .fits-count");
  const count = Number(/^(\d+)× more fit$/.exec(words)?.[1]);
  expect(count > 0, `For the large path the inspector says "${words}".`);
  expect(
    stall < 1000,
    `Selecting a path of ${rings} rings stood the window still for ${stall} ms.`,
  );
  console.log(
    `Selecting a path of ${rings} rings stood the window still ${stall} ms at most; the count took ${counted} ms.`,
  );
  const before = Number(
    await page.evaluate(
      () => document.querySelector("#canvas").dataset.objects,
    ),
  );
  await page.click('#panel-inspector [data-act="fits:place"]');
  await page.waitForFunction(
    (n) => Number(document.querySelector("#canvas").dataset.objects) === n,
    before + count,
    { timeout: 10_000 },
  );
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () =>
      window.app
        .document()
        .then((shown) => shown.objects["e2e-large-path"] === undefined),
    null,
    { timeout: 10_000 },
  );
  await page.keyboard.press("Escape");
  // The check of the machine, in its worker, ends its round of the large path before
  // the next steps count on its answers.
  const settling = Date.now();
  await page.waitForFunction(
    () => document.querySelector("#check")?.dataset.checking === undefined,
    null,
    { timeout: 120_000 },
  );
  console.log(
    `The check of the machine answered ${Date.now() - settling} ms after the large path went.`,
  );
}

/**
 * A texture for a part, as a user asks the chat for one: generate_pictures draws the
 * part, a plate with a round hole, framed with a margin, as the picture to start from,
 * which a stand-in for the picture model answers with a texture; put_picture_on_part
 * lays it exactly over the frame in one step and cuts it to the outline, clear round
 * the plate and in its hole, in the window and in the file for xTool Studio, its
 * engraving too. A picture of a part is refused by add_picture.
 */
async function pictureOnPartSteps(page, app) {
  const client = await mcpClient(page, "e2e-clip");
  if (!client) {
    console.log(
      "A picture put on a part goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-clip-"));
  // A texture of 3:2 in squares of grey, as a picture model might draw brushed steel.
  const texture = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 200;
    const context = canvas.getContext("2d");
    for (let x = 0; x < 300; x += 10) {
      for (let y = 0; y < 200; y += 10) {
        context.fillStyle = (x + y) % 20 ? "#303030" : "#a0a0a0";
        context.fillRect(x, y, 10, 10);
      }
    }
    return canvas.toDataURL("image/png");
  });
  const file = path.join(folder, "steel.png");
  writeFileSync(
    file,
    Buffer.from(texture.slice(texture.indexOf(",") + 1), "base64"),
  );
  const was = await app.evaluate((_electron, file) => {
    const before = process.env.PROMPTLINE_PICTURE_STAND_IN;
    process.env.PROMPTLINE_PICTURE_STAND_IN = file;
    return before;
  }, file);
  try {
    const shown = await page.evaluate(() => window.app.document());
    const layer =
      shown.layers.find((each) => each.process === "cut" && !each.locked)?.id ??
      (await callTool(client, "add_layer", { name: "Cut", process: "cut" })).id;
    // A plate of 60 × 40 mm with a round hole of 16 mm in its middle.
    await callTool(client, "add_shape", {
      kind: "rect",
      x: 20,
      y: 20,
      width: 60,
      height: 40,
      name: "Plate",
      layer,
    });
    await callTool(client, "add_shape", {
      kind: "ellipse",
      x: 50,
      y: 40,
      radiusX: 8,
      radiusY: 8,
      name: "Hole",
      layer,
    });
    const asked = await callTool(client, "generate_pictures", {
      prompt: "Brushed steel",
      count: 1,
      from: ["Plate"],
    });
    expect(
      asked.part !== undefined && existsSync(asked.reference ?? ""),
      `generate_pictures from the plate answered ${JSON.stringify(asked)}.`,
    );
    const { files } = await callTool(client, "wait_for_pictures", {
      job: asked.job,
    });
    // The picture of the plate that the picture model started from: 3:2, as the plate
    // and its margin fit best, about 1024 pixels wide.
    const from = readFileSync(path.join(path.dirname(files[0]), "from-1.png"));
    const [width, height] = [from.readUInt32BE(16), from.readUInt32BE(20)];
    expect(
      Math.abs(width / height - 1.5) < 0.01 && width > 900 && width <= 1024,
      `The picture of the plate for the picture model is ${width} × ${height} pixels.`,
    );
    const placed = await client.callTool({
      name: "add_picture",
      arguments: { file: files[0], x: 0, y: 0 },
    });
    expect(
      placed.isError &&
        /put_picture_on_part/.test(
          placed.content.find((each) => each.type === "text")?.text ?? "",
        ),
      "add_picture placed a picture drawn for a part.",
    );
    // Nor does the agent put it on the part before the user chose it (K4), nor with
    // words that the user didn't write; the new picture lies with the files of the
    // chat in the app's data, which a restart keeps.
    const textOf = (answer) =>
      answer.content.find((each) => each.type === "text")?.text ?? "";
    const early = await client.callTool({
      name: "put_picture_on_part",
      arguments: { picture: files[0], part: "Plate" },
    });
    const invented = await client.callTool({
      name: "put_picture_on_part",
      arguments: { picture: files[0], part: "Plate", said: "take the steel" },
    });
    const userData = await app.evaluate(({ app }) => app.getPath("userData"));
    const kept = path
      .relative(path.join(userData, "chat-files", "pictures"), files[0])
      .split(path.sep);
    expect(
      early.isError &&
        /hasn't chosen this picture/.test(textOf(early)) &&
        invented.isError &&
        /didn't write "take the steel"/.test(textOf(invented)) &&
        kept.length === 2 &&
        kept[0].startsWith("promptline-pictures-"),
      `put_picture_on_part before the choice answered ${textOf(early)} and ${textOf(invented)}, the picture lies at ${files[0]}.`,
    );
    // The user takes it with Use This One, which the agent hears at once.
    const restore = await useEchoAgent(page, folder);
    try {
      await page.click('[data-panel="chat"]');
      await page.waitForFunction(
        (file) =>
          [...document.querySelectorAll("#messages .slideshow").values()]
            .at(-1)
            ?.querySelector(".slide-files [data-path]")?.dataset.path === file,
        files[0],
        { timeout: 10_000 },
      );
      await page
        .locator("#messages .slideshow")
        .last()
        .locator('[data-pick="choose"]')
        .click();
      await agentSays(page, "The user chose the new picture of the slideshow");
    } finally {
      await page.evaluate((was) => window.app.setSettings(was), restore);
    }
    const put = await callTool(client, "put_picture_on_part", {
      picture: files[0],
      part: "Plate",
    });
    // The frame: the plate and a margin of 2.4 mm, widened to 3:2.
    expect(
      put.framed === true &&
        Math.abs(put.x - 16.4) < 0.01 &&
        Math.abs(put.y - 17.6) < 0.01 &&
        Math.abs(put.width - 67.2) < 0.01 &&
        put.engraved !== undefined,
      `put_picture_on_part answered ${JSON.stringify(put)}.`,
    );
    // Generated, it keeps 500 pixels per inch of its size, made in the background
    // from the picture as it came: 67.2 × 44.8 mm are 1323 × 882 pixels.
    const atPpi = async () => {
      const shown = await page.evaluate(
        async (id) => (await window.app.document()).objects[id],
        put.id,
      );
      return rgbaAt(page, shown.original, [[0.5, 0.5]]);
    };
    await until(
      async () => (await atPpi()).width === 1323,
      60_000,
      "the picture on the plate at 500 PPI",
    );
    const ppi = await atPpi();
    expect(
      ppi.height === 882,
      `The picture on the plate is ${ppi.width} × ${ppi.height} pixels.`,
    );
    const picture = await page.evaluate(
      async (id) => (await window.app.document()).objects[id],
      put.id,
    );
    // Beside the plate, on it, and in its hole, in mm, as parts of the picture.
    const points = [
      [18, 19],
      [30, 30],
      [50, 40],
    ].map(([x, y]) => [(x - put.x) / put.width, (y - put.y) / put.height]);
    const cut = await alphasAt(page, picture.original, points);
    expect(
      picture.clip === put.part &&
        cut.alphas[0] === 0 &&
        cut.alphas[1] === 255 &&
        cut.alphas[2] === 0,
      `The picture cut to the plate has the alphas ${cut.alphas.join(", ")} beside it, on it and in its hole.`,
    );
    const engraved = await alphasAt(page, picture.src, points);
    expect(
      engraved.alphas[0] === 0 && engraved.alphas[2] === 0,
      `The engraving of the picture burns beside the plate or in its hole: ${engraved.alphas.join(", ")}.`,
    );
    // The file for xTool Studio holds the engraving as it is, clear where it is.
    const after = await page.evaluate(() => window.app.document());
    let xsId = 0;
    const zipped = unzipSync(
      documentXs(after, "Clip", 0, () => {
        xsId += 1;
        return `clip-${xsId}`;
      }).bytes,
    );
    const bitmaps = Object.keys(zipped).filter((name) =>
      /^resources\/[^/]+\.png$/.test(name),
    );
    expect(
      bitmaps.length === 1,
      `The file for xTool Studio holds the pictures ${JSON.stringify(bitmaps)}.`,
    );
    const exported = await alphasAt(
      page,
      `data:image/png;base64,${Buffer.from(zipped[bitmaps[0]]).toString("base64")}`,
      points,
    );
    expect(
      exported.alphas[0] === 0 && exported.alphas[2] === 0,
      `The picture in the file for xTool Studio has the alphas ${exported.alphas.join(", ")} beside the plate and in its hole.`,
    );
    // One step, which Undo takes back whole.
    const label = await page.evaluate(
      async () => (await window.app.history()).done.at(-1)?.label,
    );
    expect(
      /^Put .+ on Plate$/.test(label ?? ""),
      `The last step is ${label}, not the picture put on the plate.`,
    );
    await page.evaluate(() => window.app.undo());
    const undone = await page.evaluate(
      async (id) => (await window.app.document()).objects[id],
      put.id,
    );
    expect(!undone, "Undo left the picture on the plate.");
    // The plate exported as an SVG for the user: a card of the chat with Download,
    // its file with the files of the chat in the app's data, which a restart keeps.
    const svgExport = await callTool(client, "export_file", {
      format: "svg",
      ids: ["Plate"],
      name: "Platte",
    });
    const exportedAt = path
      .relative(path.join(userData, "chat-files", "exports"), svgExport.file)
      .split(path.sep);
    const card = page.locator("#messages .message.download").last();
    await card.waitFor({ timeout: 10_000 });
    const cardName = await card.locator(".download-name").textContent();
    expect(
      exportedAt.length === 2 &&
        exportedAt[0].startsWith("promptline-export-") &&
        exportedAt[1] === "Platte.svg" &&
        readFileSync(svgExport.file, "utf8").includes("<svg") &&
        cardName === "Platte.svg",
      `export_file answered ${JSON.stringify(svgExport)}, and the card names ${cardName}.`,
    );
  } finally {
    await client.close();
    await app.evaluate((_electron, was) => {
      if (was === undefined) {
        delete process.env.PROMPTLINE_PICTURE_STAND_IN;
      } else {
        process.env.PROMPTLINE_PICTURE_STAND_IN = was;
      }
    }, was);
    const clearRefused = await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit("Clear the plate", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
      ]);
    });
    expect(!clearRefused, `Clearing the plate was refused: ${clearRefused}.`);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

/**
 * The phone in the home network: the sheet of the window turns it on, a window of the
 * size of a phone opens its page by the code of the QR code, sees the canvas, undoes
 * and redoes a step, and sends a message with a photo, which the chat of the window
 * sends as its own; taken off the list, the phone is asked to pair again. Only where
 * the server stays on this computer, in CI or with PROMPTLINE_PHONE_HOST=127.0.0.1,
 * so that no firewall asks on the computer of a developer.
 */
/**
 * Messages that the phone sends while the agent works: one that the agent reads at its
 * next step goes into the chat of the phone as written while it worked; one that it
 * doesn't read shows on the phone at once, dashed with Read at the next step, as over
 * the field of the window, and goes when Stop ends the turn. A stand-in for Claude
 * Code waits in a tool, reads a message there, and keeps one that says "hold" unread.
 */
async function phoneSteerSteps(page, phone) {
  await page.waitForFunction(
    () => !document.body.classList.contains("thinking"),
    null,
    { timeout: 20_000 },
  );
  const fakes = mkdtempSync(path.join(tmpdir(), "promptline-fake-claude-"));
  const script = fileURLToPath(
    new URL("./fixtures/fake-claude.mjs", import.meta.url),
  );
  const fakeClaude = path.join(
    fakes,
    process.platform === "win32" ? "fake-claude.cmd" : "fake-claude",
  );
  // What the stand-in reads, to say why a turn didn't go as expected.
  const rows = path.join(fakes, "rows.log");
  writeFileSync(
    fakeClaude,
    process.platform === "win32"
      ? `@set "FAKE_CLAUDE_LOG=${rows}"\r\n@node "${script}" %*\r\n`
      : `#!/bin/sh\nFAKE_CLAUDE_LOG="${rows}" exec node "${script}" "$@"\n`,
  );
  chmodSync(fakeClaude, 0o755);
  const kept = await page.evaluate(() => window.app.settings());
  await page.evaluate(
    (command) =>
      window.app.setSettings({ claudeCommand: command, chatAgent: "claude" }),
    fakeClaude,
  );
  const write = async (words) => {
    await phone.fill('#composer textarea[name="prompt"]', words);
    await phone.click("#composer .send");
  };
  const steers = () =>
    phone.evaluate(() =>
      [...document.querySelectorAll("#messages .steer")].map((steer) => ({
        text: steer.querySelector(".steer-text")?.textContent,
        state: steer.querySelector(".steer-state")?.textContent,
      })),
    );
  const working = async () => {
    try {
      await page.waitForSelector("#messages .tool:not([data-ok])", {
        timeout: 20_000,
      });
    } catch {
      // What the window shows and the chat holds, and what the stand-in read.
      const seen = await page.evaluate(async () => ({
        shown: [...document.querySelectorAll("#messages > li")]
          .slice(-4)
          .map(
            (each) => `${each.className}: ${each.textContent.slice(0, 200)}`,
          ),
        logged: JSON.stringify(
          (await window.app.chatLog())?.entries?.slice(-3),
        ).slice(0, 1000),
      }));
      const read = existsSync(rows) ? readFileSync(rows, "utf8") : "nothing";
      expect(
        false,
        `No tool ran for the phone: ${JSON.stringify(seen)}; the stand-in: ${read.slice(-1500)}`,
      );
    }
  };
  try {
    await write("Draw a frame");
    await working();
    // One that the agent reads at its next step.
    await write("Make it blue");
    await phone.waitForFunction(
      () =>
        [...document.querySelectorAll("#messages .message.user.steered")].some(
          (message) =>
            message.textContent.includes("Make it blue") &&
            /^(Written while the agent worked|Während der Arbeit geschrieben)$/.test(
              message.querySelector(".steer-note")?.textContent ?? "",
            ),
        ) &&
        [...document.querySelectorAll("#messages .message.agent")].some(
          (reply) => reply.textContent.includes("Steered: Make it blue"),
        ),
      null,
      { timeout: 20_000 },
    );
    await page.waitForFunction(
      () => !document.body.classList.contains("thinking"),
      null,
      { timeout: 20_000 },
    );
    // One that it doesn't read: it shows on the phone at once, and goes when Stop on
    // the phone ends the turn, back into the field of the window.
    await write("Make it red");
    await working();
    await write("hold on");
    await phone
      .waitForFunction(
        () =>
          [...document.querySelectorAll("#messages .steer")].some(
            (steer) =>
              steer.querySelector(".steer-text")?.textContent === "hold on" &&
              /^(Read at the next step|Wird beim nächsten Schritt gelesen)$/.test(
                steer.querySelector(".steer-state")?.textContent ?? "",
              ),
          ),
        null,
        { timeout: 10_000 },
      )
      .catch(async () => {
        expect(
          false,
          `The phone waits with ${JSON.stringify(await steers())}.`,
        );
      });
    expect(
      (await steers()).length === 1,
      `The phone waits with ${JSON.stringify(await steers())}.`,
    );
    await phone.click("#composer .stop");
    await phone.waitForFunction(
      () => document.querySelectorAll("#messages .steer").length === 0,
      null,
      { timeout: 20_000 },
    );
    await page
      .waitForFunction(
        () =>
          !document.body.classList.contains("thinking") &&
          document.querySelector('.composer textarea[name="prompt"]').value ===
            "hold on",
        null,
        { timeout: 20_000 },
      )
      .catch(async () => {
        const seen = await page.evaluate(() => ({
          thinking: document.body.classList.contains("thinking"),
          field: document.querySelector('.composer textarea[name="prompt"]')
            .value,
          steers: document.querySelectorAll(".steers .steer").length,
        }));
        expect(false, `After Stop on the phone: ${JSON.stringify(seen)}.`);
      });
    await page.fill('.composer textarea[name="prompt"]', "");
  } finally {
    await page.evaluate(
      (settings) =>
        window.app.setSettings({
          claudeCommand: settings.claudeCommand,
          chatAgent: settings.chatAgent,
        }),
      kept,
    );
  }
}

async function phoneSteps(page, app) {
  if (!(process.env.CI || process.env.PROMPTLINE_PHONE_HOST === "127.0.0.1")) {
    console.log(
      "The phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
    );
    return;
  }
  await page.click('#titlebar [data-command="phone"]');
  await page.waitForSelector('#phone-sheet[open] #phone-form input[name="on"]');
  await page.click('#phone-form input[name="on"]');
  await page.waitForSelector("#phone-form .phone-qr, #phone-form .refusal", {
    timeout: 10_000,
  });
  const status = await page.evaluate(() => window.app.phone.status());
  expect(
    status.on && status.port > 0 && status.code,
    `The phone is ${JSON.stringify({ ...status, code: Boolean(status.code) })}.`,
  );
  const [phone] = await Promise.all([
    app.waitForEvent("window"),
    app.evaluate(({ BrowserWindow }, address) => {
      const window = new BrowserWindow({ width: 390, height: 844 });
      void window.loadURL(address);
    }, `http://127.0.0.1:${status.port}/#${status.code}`),
  ]);
  try {
    await phone.waitForSelector('.link[data-state="on"]', { timeout: 10_000 });
    expect(
      (await phone.evaluate(() => location.hash)) === "",
      "The page of the phone keeps the code in its address.",
    );
    // The sheet of the window counts the phone.
    await page.waitForFunction(
      () =>
        document
          .querySelector("#phone-form .phone-connected")
          ?.textContent.endsWith(": 1"),
      null,
      { timeout: 10_000 },
    );
    // The canvas, fitted to the phone, and undo and redo of a step from there.
    await phone.click('[data-tab="canvas"]');
    await phone.waitForSelector("#drawing .artboard");
    const drawn = await phone.evaluate(() => ({
      box: document.querySelector("#drawing").getAttribute("viewBox"),
      shapes: document.querySelectorAll("#drawing .drawing *").length,
    }));
    expect(
      /^-?[\d.]+ -?[\d.]+ [\d.]+ [\d.]+$/.test(drawn.box ?? "") &&
        drawn.shapes > 0,
      `The phone draws ${JSON.stringify(drawn)}.`,
    );
    const done = async () =>
      (await page.evaluate(() => window.app.history())).done.length;
    const steps = await done();
    await phone.click('[data-act="undo"]');
    await page.waitForFunction(
      async (count) => (await window.app.history()).done.length === count,
      steps - 1,
      { timeout: 5_000 },
    );
    await phone.click('[data-act="redo"]');
    await page.waitForFunction(
      async (count) => (await window.app.history()).done.length === count,
      steps,
      { timeout: 5_000 },
    );
    // A message with a photo of the phone: the window sends it, with the photo.
    await phone.click('[data-tab="chat"]');
    const png = await phone.evaluate(() => {
      const paper = document.createElement("canvas");
      paper.width = 64;
      paper.height = 48;
      const pen = paper.getContext("2d");
      pen.fillStyle = "#c08040";
      pen.fillRect(0, 0, 64, 48);
      return paper.toDataURL("image/png").split(",")[1];
    });
    await phone.setInputFiles('#composer input[type="file"]', {
      name: "bed.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
    await phone.waitForSelector("#photos .photo-chip");
    await phone.fill('#composer textarea[name="prompt"]', "From the sofa");
    await phone.click("#composer .send");
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("#messages .message.user")].some(
          (message) =>
            message.textContent.includes("From the sofa") &&
            message.textContent.includes("bed.jpg"),
        ),
      null,
      { timeout: 10_000 },
    );
    // The phone shows the message too, as the chat keeps it.
    await phone.waitForFunction(
      () =>
        [...document.querySelectorAll("#messages .message.user")].some(
          (message) => message.textContent.includes("From the sofa"),
        ),
      null,
      { timeout: 10_000 },
    );
    // The photo shows in the chat of the phone, small, and whole on a tap; a picture
    // chosen earlier in the chat comes with its message too, before this one.
    await phone.waitForFunction(
      () => {
        const small = [
          ...document.querySelectorAll("#messages .sent-pictures img"),
        ].at(-1);
        return small?.complete && small.naturalWidth > 0;
      },
      null,
      { timeout: 10_000 },
    );
    await phone
      .locator("#messages .message.user", { hasText: "From the sofa" })
      .locator(".sent-pictures [data-picture]")
      .click();
    await phone.waitForFunction(
      () => {
        const whole = document.querySelector("#viewer[open] .viewer-picture");
        return whole?.complete && whole.naturalWidth === 64;
      },
      null,
      { timeout: 10_000 },
    );
    // A photo zooms as an animation does, and the viewer closes from there.
    await viewerZoomSteps(phone, false);
    await phoneSteerSteps(page, phone);
    // Taken off the list, the phone is asked to pair again.
    await page.click("#phone-form .phone-remove");
    await phone.waitForSelector("#pair:not([hidden])", { timeout: 10_000 });
    await page.waitForSelector("#phone-form .phone-list", {
      state: "detached",
    });
    expect(
      (await phone.evaluate(() => document.body.dataset.paired)) === "false",
      "The page that isn't paired shows the chat.",
    );
    // As an app on the home screen, which has no cookie of the browser: the six
    // digits of the sheet pair it, after a wrong code that it says is wrong.
    const { short } = await page.evaluate(() => window.app.phone.status());
    await page.waitForFunction(
      (digits) =>
        document
          .querySelector("#phone-form .phone-short")
          ?.textContent.replace(" ", "") === digits,
      short,
      { timeout: 5_000 },
    );
    await phone.fill(
      '#pair-form input[name="code"]',
      short === "000000" ? "000001" : "000000",
    );
    await phone.click("#pair-form .pair-button");
    await phone.waitForSelector(".pair-wrong:not([hidden])", {
      timeout: 5_000,
    });
    await phone.fill(
      '#pair-form input[name="code"]',
      `${short.slice(0, 3)} ${short.slice(3)}`,
    );
    await phone.click("#pair-form .pair-button");
    await phone.waitForFunction(
      () =>
        document.body.dataset.paired === "true" &&
        document.querySelector("#pair").hidden &&
        document.querySelector(".pair-wrong").hidden,
      null,
      { timeout: 10_000 },
    );
    await page.waitForSelector("#phone-form .phone-list li", {
      timeout: 10_000,
    });
    // What puts the page on the home screen.
    const manifest = await phone.evaluate(async () => {
      const answer = await fetch("/manifest.webmanifest");
      const icon = await fetch("/apple-touch-icon.png");
      return {
        ...(await answer.json()),
        icon: icon.headers.get("content-type"),
        link: document.querySelector('link[rel="manifest"]')?.href,
      };
    });
    expect(
      manifest.name === "Promptline Lite" &&
        manifest.display === "standalone" &&
        manifest.icon === "image/png" &&
        manifest.link.endsWith("/manifest.webmanifest"),
      `The manifest of the phone: ${JSON.stringify(manifest)}.`,
    );
    // The page carries its build: in a meta, and in the addresses of its script and
    // its style, which the phone keeps.
    const kept = await phone.evaluate(() => ({
      build: document.querySelector('meta[name="promptline-build"]')?.content,
      script: document
        .querySelector('script[type="module"]')
        ?.getAttribute("src"),
      style: document
        .querySelector('link[rel="stylesheet"]')
        ?.getAttribute("href"),
    }));
    expect(
      /^[0-9a-f]{12}$/.test(kept.build ?? "") &&
        kept.script === `/phone.js?v=${kept.build}` &&
        kept.style === `/phone.css?v=${kept.build}`,
      `The page of the phone carries ${JSON.stringify(kept)}.`,
    );
    // Promptline stops serving the phone, as when it is closed: after a moment the
    // page says that it can't reach it. Opened then, from the home screen, the page
    // comes from what the phone kept, not black, and says so too.
    await page.click('#phone-form input[name="on"]');
    await page.waitForFunction(
      async () => !(await window.app.phone.status()).on,
      null,
      { timeout: 5_000 },
    );
    await phone.waitForSelector(".away:not([hidden])", { timeout: 15_000 });
    await phone.goto(`http://127.0.0.1:${status.port}/`);
    await phone.waitForSelector(".away:not([hidden])", { timeout: 15_000 });
    const away = await phone.evaluate(() => ({
      said: document.querySelector(".away-text")?.textContent,
      build: document.querySelector('meta[name="promptline-build"]')?.content,
    }));
    expect(
      /Promptline/.test(away.said ?? "") && away.build === kept.build,
      `The page opened while Promptline is off shows ${JSON.stringify(away)}.`,
    );
  } finally {
    await phone.close();
  }
  if ((await page.evaluate(() => window.app.phone.status())).on) {
    await page.click('#phone-form input[name="on"]');
    await page.waitForFunction(
      async () => !(await window.app.phone.status()).on,
      null,
      { timeout: 5_000 },
    );
  }
  await page.click('#phone-sheet .phone-done [type="submit"]');
  await page.waitForSelector("#phone-sheet", { state: "hidden" });
}

/**
 * The guide of the chat on the phone: a card as in the window, whose Open shows the
 * PDF and whose Download saves it, by a link that holds without the cookie of the
 * page, as the browser that opens a PDF has none.
 */
async function phoneGuideSteps(page, app) {
  if (!(process.env.CI || process.env.PROMPTLINE_PHONE_HOST === "127.0.0.1")) {
    return;
  }
  await page.click('#titlebar [data-command="phone"]');
  await page.waitForSelector('#phone-sheet[open] #phone-form input[name="on"]');
  await page.click('#phone-form input[name="on"]');
  await page.waitForFunction(
    async () => {
      const status = await window.app.phone.status();
      return status.on && status.port > 0 && status.code;
    },
    null,
    { timeout: 10_000 },
  );
  const status = await page.evaluate(() => window.app.phone.status());
  const [phone] = await Promise.all([
    app.waitForEvent("window"),
    app.evaluate(({ BrowserWindow }, address) => {
      const window = new BrowserWindow({ width: 390, height: 844 });
      void window.loadURL(address);
    }, `http://127.0.0.1:${status.port}/#${status.code}`),
  ]);
  try {
    await phone.waitForSelector('.link[data-state="on"]', { timeout: 10_000 });
    const card = phone.locator("#messages .message.download").last();
    await card.waitFor({ timeout: 10_000 });
    const shown = await card.evaluate((each) => ({
      name: each.querySelector(".download-name")?.textContent,
      size: each.querySelector(".download-size")?.textContent,
      open: each.querySelector(".download-open")?.getAttribute("href"),
      openText: each.querySelector(".download-open")?.textContent,
      save: each.querySelector(".download-save")?.getAttribute("href"),
      saveAs: each.querySelector(".download-save")?.getAttribute("download"),
    }));
    expect(
      shown.name === "Kugel.pdf" &&
        /^PDF · \d/.test(shown.size ?? "") &&
        /^\/file\/[0-9a-f]{24}\/[\w-]{32}\/Kugel\.pdf$/.test(
          shown.open ?? "",
        ) &&
        shown.save === `${shown.open}?save=1` &&
        shown.saveAs === "Kugel.pdf",
      `The phone shows the guide as ${JSON.stringify(shown)}.`,
    );
    // Without the cookie of the page, as Safari opens it from the app on the home
    // screen: Open shows the PDF, Download saves it, and a forged link gets nothing.
    const base = `http://127.0.0.1:${status.port}`;
    const opened = await fetch(`${base}${shown.open}`);
    const head = Buffer.from(await opened.arrayBuffer()).subarray(0, 5);
    const saved = await fetch(`${base}${shown.save}`);
    await saved.arrayBuffer();
    const forged = await fetch(
      `${base}${shown.open.replace(/\/[\w-]{32}\//, `/${"A".repeat(32)}/`)}`,
    );
    await forged.arrayBuffer();
    const got = {
      opened: opened.status,
      type: opened.headers.get("content-type"),
      shown: opened.headers.get("content-disposition"),
      head: head.toString(),
      saved: saved.headers.get("content-disposition"),
      forged: forged.status,
    };
    expect(
      got.opened === 200 &&
        got.type === "application/pdf" &&
        got.shown?.startsWith("inline;") &&
        got.head === "%PDF-" &&
        got.saved?.startsWith("attachment;") &&
        got.forged === 404,
      `The guide came to the phone as ${JSON.stringify(got)}.`,
    );
    await guideOnPhoneSteps(phone, card);
  } finally {
    await phone.close();
  }
  await page.click('#phone-form input[name="on"]');
  await page.waitForFunction(
    async () => !(await window.app.phone.status()).on,
    null,
    { timeout: 5_000 },
  );
  await page.click('#phone-sheet .phone-done [type="submit"]');
  await page.waitForSelector("#phone-sheet", { state: "hidden" });
}

/**
 * The 3D view of Promptline itself, without SolidCraft, as a user turns a box: an agent
 * draws five boxes of six panels, 30 parts, a mark engraved on the first lid, places
 * them with hinged lids and offers the model in the chat. In the window its entry opens
 * the view: the engraving shows on top of the lid, where its plate has it, not mirrored;
 * a drag turns, the wheel zooms, Reset brings the view back, the slider takes the parts
 * apart with the engraving on its lid, and the lid's slider opens it, its back to the
 * front, its engraving to the back. On a phone of 375 × 812 the entry opens the same
 * model, its code loaded only then; a finger turns, two zoom, the slider takes it apart.
 * Both measure how fast it turns, the phone also with a CPU four times as slow.
 */
async function model3dSteps(page, app) {
  const client = await mcpClient(page, "e2e-3d");
  if (!client) {
    return;
  }
  const call = (name, input) => callTool(client, name, input);
  const layers = [];
  try {
    await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit(
        "Empty for 3D",
        Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
      );
    });
    await call("place_parts", { clear: true });
    const cut = await call("add_layer", { name: "3D cut", process: "cut" });
    const engrave = await call("add_layer", {
      name: "3D engrave",
      process: "engrave-raster",
    });
    layers.push(cut.id, engrave.id);
    // Five boxes of six panels each, 30 parts, as a typical box of many parts.
    const boxes = [];
    for (let at = 0; at < 5; at += 1) {
      boxes.push(
        await call("add_finger_box", {
          width: 40,
          depth: 30,
          height: 25,
          thickness: 3,
          lid: true,
          outer: true,
          x: 10,
          y: 10 + at * 40,
          name: `3D box ${at + 1}`,
          layer: cut.id,
        }),
      );
    }
    const listed = await call("list_parts", {});
    const partOf = (panel) =>
      listed.parts.find((part) => part.id.split(":")[0] === panel);
    expect(
      listed.parts.length === 30 &&
        boxes.every((box) => box.panels.every((panel) => partOf(panel))),
      `The boxes make ${listed.parts.length} parts.`,
    );
    const [bottom0, front0] = boxes[0].panels.map(partOf);
    const [W, D, H] = [bottom0.width, bottom0.height, front0.height];
    const GAP = 20;
    const parts = [];
    const joints = [];
    boxes.forEach((box, at) => {
      const [bottom, front, back, left, right, lid] = box.panels.map(partOf);
      const x0 = at * (W + GAP);
      parts.push(
        { id: bottom.id, at: [x0, 0, 0], facing: "down" },
        { id: front.id, at: [x0, 0, H], facing: "front" },
        { id: back.id, at: [x0 + W, D, H], facing: "back" },
        { id: left.id, at: [x0, D, H], facing: "left" },
        { id: right.id, at: [x0 + W, 0, H], facing: "right" },
        { id: lid.id, at: [x0, D, H], facing: "up" },
      );
      joints.push({
        name: `Lid ${at + 1}`,
        kind: "hinge",
        part: lid.id,
        from: [x0 + W, D, H],
        to: [x0, D, H],
        min: 0,
        max: 110,
      });
    });
    // A mark engraved at the back left of the first lid, as its plate shows it.
    const lid = partOf(boxes[0].panels[5]);
    await call("add_shape", {
      kind: "rect",
      x: lid.x + lid.width * 0.1,
      y: lid.y + lid.height * 0.1,
      width: lid.width * 0.3,
      height: lid.height * 0.3,
      fill: "#000000",
      stroke: "#000000",
      strokeWidth: 0,
      layer: engrave.id,
    });
    // A blue picture engraved on the second lid, which the view takes from the document
    // in the window and from the phone's server by its key, not from the model.
    const lid2 = partOf(boxes[1].panels[5]);
    const pictured = await page.evaluate(
      async ({ layer, x, y, width, height }) => {
        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 64;
        const context = canvas.getContext("2d");
        context.fillStyle = "#1030e0";
        context.fillRect(0, 0, 64, 64);
        return window.app.edit("A blue picture on the second lid", [
          {
            type: "add-object",
            layer,
            index: 0,
            object: {
              id: "lid-picture",
              kind: "image",
              name: "Blue",
              transform: [1, 0, 0, 1, x, y],
              style: { fill: null, stroke: null, strokeWidth: 0 },
              process: null,
              width,
              height,
              src: canvas.toDataURL("image/png"),
            },
          },
        ]);
      },
      {
        layer: engrave.id,
        x: lid2.x + lid2.width * 0.2,
        y: lid2.y + lid2.height * 0.2,
        width: lid2.width * 0.6,
        height: lid2.height * 0.6,
      },
    );
    expect(
      !pictured,
      `The picture on the second lid was refused: ${pictured}.`,
    );
    await call("place_parts", { parts, thickness: 3 });
    await call("set_joints", { joints });
    const offered = await call("offer_3d_view", { title: "Five boxes" });
    expect(
      offered.offered === "Five boxes" &&
        offered.parts === 30 &&
        offered.assembled === true &&
        offered.joints.length === 5 &&
        offered.marked.some(
          (mark) => mark.face === "laser side" && mark.facing === "up",
        ),
      `offer_3d_view answered ${JSON.stringify(offered).slice(0, 400)}.`,
    );
    // The engraving in the world: at its middle, and where a mirror would put it.
    const mark = [W * 0.25, D - lid.height * 0.25, H];
    const mirror = [W * 0.75, D - lid.height * 0.25, H];
    const dark = ([r, g, b]) => r + g + b < 200;
    const wood = ([r, , b]) => r > 140 && r > b + 30;
    // The middle of the picture on the second lid, which lies as the first does.
    const picture = [W + GAP + lid2.width * 0.5, D - lid2.height * 0.5, H];
    const blue = ([r, g, b]) => b > r + 60 && b > g + 30;
    // The middle of the third lid, plain wood, which the view draws with the other plain
    // parts in one batch.
    const plainLid = [
      2 * (W + GAP) + lid2.width * 0.5,
      D - lid2.height * 0.5,
      H,
    ];

    // The window: the entry of the chat opens the view.
    await page.click('[data-panel="chat"]');
    const entry = page.locator("#messages .model3d-entry").last();
    await entry.waitFor({ timeout: 10_000 });
    await entry.locator(".model3d-open").click();
    // A system without WebGL, as a server of the CI without a graphics card, says why.
    const webgl = await page.evaluate(() =>
      Boolean(document.createElement("canvas").getContext("webgl2")),
    );
    // The pictures of a guide, which the window draws itself, with shadows.
    await stillsSteps(page, { client, expect, webgl });
    if (!webgl) {
      await page.waitForFunction(
        () =>
          /WebGL/.test(
            document.querySelector("#model-sheet .model3d-note")?.textContent ??
              "",
          ),
        null,
        { timeout: 20_000 },
      );
      console.log("3D view: this system has no WebGL, and the view says so.");
      await page.click('#model-sheet .sheet-buttons [type="submit"]');
      await page.waitForSelector("#model-sheet", { state: "hidden" });
      return;
    }
    const sheet = "#model-sheet .model3d-stage";
    const ready = (target, selector) =>
      target.waitForFunction(
        (selector) => {
          const stage = document.querySelector(selector);
          const state = stage?.model3d?.state();
          return (
            stage?.dataset.parts === "30" &&
            state?.loading === 0 &&
            state.pictures > 0 &&
            state.frames > 0
          );
        },
        selector,
        { timeout: 20_000 },
      );
    await ready(page, sheet);
    const frame = (target) =>
      target.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
    await frame(page);

    const state = (target, selector) =>
      target.evaluate(
        (s) => document.querySelector(s).model3d.state(),
        selector,
      );
    /** The colours of the view at points of the world. */
    const sample = async (target, selector, points) => {
      await frame(target);
      const element = target.locator(selector);
      const box = await element.boundingBox();
      const png = (await element.screenshot()).toString("base64");
      const at = await target.evaluate(
        ({ selector, points }) =>
          points.map((point) =>
            document.querySelector(selector).model3d.project(point),
          ),
        { selector, points },
      );
      return coloursAt(
        target,
        png,
        at.map(([x, y]) => [x / box.width, y / box.height]),
      );
    };
    const [onMark, onMirror, onPicture, onPlain] = await sample(page, sheet, [
      mark,
      mirror,
      picture,
      plainLid,
    ]);
    expect(
      dark(onMark) && wood(onMirror),
      `The engraving shows on top of the first lid, not mirrored: ${onMark} at it, ${onMirror} across.`,
    );
    expect(
      blue(onPicture),
      `The picture on the second lid shows ${onPicture} in the window.`,
    );
    expect(
      wood(onPlain) && Math.abs(onPlain[0] - onMirror[0]) < 30,
      `The plain third lid shows ${onPlain}, the wood of the first ${onMirror}.`,
    );
    // A drag turns the model, the wheel zooms, Reset brings the view back.
    const first = await state(page, sheet);
    const stage = await page.locator(sheet).boundingBox();
    const [cx, cy] = [stage.x + stage.width / 2, stage.y + stage.height / 2];
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let step = 1; step <= 10; step += 1) {
      await page.mouse.move(cx + step * 10, cy + step * 2);
    }
    await page.mouse.up();
    await page.mouse.wheel(0, -300);
    await frame(page);
    const turned = await state(page, sheet);
    expect(
      Math.abs(turned.yaw - first.yaw - 100 * 0.008) < 0.02 &&
        Math.abs(turned.pitch - first.pitch - 20 * 0.008) < 0.02 &&
        turned.distance < first.distance,
      `A drag and the wheel left the view at ${JSON.stringify(turned)}, from ${JSON.stringify(first)}.`,
    );
    await page.click("#model-sheet [data-reset]");
    await page.waitForFunction(
      ({ selector, yaw, distance }) => {
        const now = document.querySelector(selector).model3d.state();
        return (
          Math.abs(now.yaw - yaw) < 1e-6 &&
          Math.abs(now.distance - distance) < 1e-6
        );
      },
      { selector: sheet, yaw: first.yaw, distance: first.distance },
      { timeout: 5_000 },
    );
    // The slider takes the model apart, every part of each box the way it comes off: the
    // lid goes up, its engraving on it.
    const slide = (target, selector, value) =>
      target.evaluate(
        ({ selector, value }) => {
          const input = document.querySelector(selector);
          input.value = String(value);
          input.dispatchEvent(new Event("input", { bubbles: true }));
          return input.parentElement.querySelector("output")?.textContent ?? "";
        },
        { selector, value },
      );
    await slide(page, "#model-sheet [data-apart]", 100);
    const apartMark = [
      mark[0],
      mark[1],
      mark[2] + (Math.max(W, D, H) / 2) * 1.2,
    ];
    const [apartOn] = await sample(page, sheet, [apartMark]);
    const apartState = await state(page, sheet);
    expect(
      apartState.apart === 1 && dark(apartOn),
      `Taken apart, the lid shows ${apartOn} where its engraving went.`,
    );
    expect(
      apartState.drawn === 30 && apartState.moved === apartState.drawn,
      `Taken apart, ${apartState.moved} of the ${apartState.drawn} parts moved.`,
    );
    await slide(page, "#model-sheet [data-apart]", 0);
    // The lid opens by its joint: from the front, its back shows, without the engraving;
    // turned round, the engraving shows on its laser side.
    const said = await slide(page, '#model-sheet [data-joint="Lid 1"]', 90);
    const opened = [W * 0.25, D, H + lid.height * 0.25];
    const [fromFront] = await sample(page, sheet, [opened]);
    const turnStart = await state(page, sheet);
    await page.mouse.move(cx - 200, cy);
    await page.mouse.down();
    for (let step = 1; step <= 20; step += 1) {
      await page.mouse.move(cx - 200 + step * (Math.PI / 0.008 / 20), cy);
    }
    await page.mouse.up();
    const [fromBack] = await sample(page, sheet, [opened]);
    const turnedRound = await state(page, sheet);
    expect(
      said === "90°" &&
        wood(fromFront) &&
        dark(fromBack) &&
        Math.abs(turnedRound.yaw - turnStart.yaw - Math.PI) < 0.02,
      `The open lid shows ${fromFront} from the front and ${fromBack} from the back (${said}).`,
    );
    // How fast it turns: a turn at each frame for two seconds.
    const speed = (target, selector, touch) =>
      target.evaluate(
        async ({ selector, touch }) => {
          const stage = document.querySelector(selector);
          const canvas = stage.querySelector("canvas");
          const box = canvas.getBoundingClientRect();
          const pointerType = touch ? "touch" : "mouse";
          const before = stage.model3d.state();
          const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
          canvas.dispatchEvent(
            new PointerEvent("pointerdown", {
              pointerId: 71,
              pointerType,
              button: 0,
              clientX: x,
              clientY: y,
              bubbles: true,
            }),
          );
          const started = performance.now();
          let ticks = 0;
          await new Promise((resolve) => {
            const tick = (now) => {
              ticks += 1;
              canvas.dispatchEvent(
                new PointerEvent("pointermove", {
                  pointerId: 71,
                  pointerType,
                  clientX: x + Math.sin(ticks / 10) * 100,
                  clientY: y,
                  bubbles: true,
                }),
              );
              if (now - started < 2000) {
                requestAnimationFrame(tick);
              } else {
                resolve();
              }
            };
            requestAnimationFrame(tick);
          });
          canvas.dispatchEvent(
            new PointerEvent("pointerup", {
              pointerId: 71,
              pointerType,
              bubbles: true,
            }),
          );
          const after = stage.model3d.state();
          const seconds = (performance.now() - started) / 1000;
          const frames = after.frames - before.frames;
          return {
            fps: Math.round((frames / seconds) * 10) / 10,
            ticks: Math.round((ticks / seconds) * 10) / 10,
            drawMs:
              Math.round(((after.drawMs - before.drawMs) / frames) * 100) / 100,
            width: Math.round(box.width),
            height: Math.round(box.height),
            ratio: window.devicePixelRatio,
          };
        },
        { selector, touch },
      );
    const windowSpeed = await speed(page, sheet, false);
    console.log(`3D view in the window: ${JSON.stringify(windowSpeed)}`);
    expect(windowSpeed.fps > 0, "The window drew no frame while turning.");
    await page.click('#model-sheet .sheet-buttons [type="submit"]');
    await page.waitForSelector("#model-sheet", { state: "hidden" });
    // The view goes as the sheet's close event comes, a moment after it hides.
    await page.waitForFunction(
      () =>
        document.querySelector("#model-sheet .model3d-stage").model3d ===
        undefined,
      null,
      { timeout: 5_000 },
    );

    // The phone, as large as a phone: the entry opens the same model, one finger turns
    // it, two zoom, the slider takes it apart; and it turns fast with a phone's CPU.
    const phone = await pairPhone(page, app, { width: 375, height: 812 });
    if (phone) {
      try {
        const phoneEntry = phone.locator("#messages .model3d-entry").last();
        await phoneEntry.waitFor({ timeout: 10_000 });
        const scriptBefore = await phone.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .some((entry) => entry.name.includes("/model3d.js")),
        );
        await phoneEntry.locator(".model3d-open").click();
        const phoneStage = "#model3d .model3d-stage";
        await ready(phone, phoneStage);
        const scriptAfter = await phone.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .some((entry) => entry.name.includes("/model3d.js")),
        );
        expect(
          !scriptBefore && scriptAfter,
          `The phone loaded the 3D code ${scriptBefore ? "before" : "not even after"} it opened.`,
        );
        const [phoneMark, phoneMirror, phonePicture] = await sample(
          phone,
          phoneStage,
          [mark, mirror, picture],
        );
        expect(
          dark(phoneMark) && wood(phoneMirror),
          `On the phone the engraving shows ${phoneMark}, across ${phoneMirror}.`,
        );
        expect(
          blue(phonePicture),
          `On the phone the picture on the second lid shows ${phonePicture}.`,
        );
        const touches = (moves) =>
          phone.evaluate(
            ({ selector, moves }) => {
              const canvas = document.querySelector(`${selector} canvas`);
              const box = canvas.getBoundingClientRect();
              for (const [type, id, x, y] of moves) {
                canvas.dispatchEvent(
                  new PointerEvent(type, {
                    pointerId: id,
                    pointerType: "touch",
                    clientX: box.x + x,
                    clientY: box.y + y,
                    bubbles: true,
                  }),
                );
              }
            },
            { selector: phoneStage, moves },
          );
        const phoneFirst = await state(phone, phoneStage);
        await touches([
          ["pointerdown", 1, 100, 150],
          ["pointermove", 1, 130, 150],
          ["pointermove", 1, 160, 150],
          ["pointerup", 1, 160, 150],
        ]);
        await frame(phone);
        const phoneTurned = await state(phone, phoneStage);
        await touches([
          ["pointerdown", 1, 100, 200],
          ["pointerdown", 2, 200, 200],
          ["pointermove", 2, 300, 200],
          ["pointerup", 2, 300, 200],
          ["pointerup", 1, 100, 200],
        ]);
        await frame(phone);
        const phoneZoomed = await state(phone, phoneStage);
        await slide(phone, "#model3d [data-apart]", 100);
        await frame(phone);
        const phoneApart = await state(phone, phoneStage);
        expect(
          Math.abs(phoneTurned.yaw - phoneFirst.yaw - 60 * 0.008) < 0.02 &&
            Math.abs(phoneZoomed.distance / phoneTurned.distance - 0.5) <
              0.01 &&
            phoneApart.apart === 1,
          `On the phone a finger, two fingers and the slider left ${JSON.stringify({ phoneFirst, phoneTurned, phoneZoomed, phoneApart })}.`,
        );
        await slide(phone, "#model3d [data-apart]", 0);
        const phoneSpeed = await speed(phone, phoneStage, true);
        console.log(`3D view on the phone: ${JSON.stringify(phoneSpeed)}`);
        expect(phoneSpeed.fps > 0, "The phone drew no frame while turning.");
        // With the CPU four times as slow, as a phone of the middle class.
        let session = null;
        try {
          session = await phone.context().newCDPSession(phone);
          await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
          const slowSpeed = await speed(phone, phoneStage, true);
          console.log(
            `3D view on the phone, CPU 4× slower: ${JSON.stringify(slowSpeed)}`,
          );
        } catch (error) {
          console.log(
            `The CPU of the phone can't be slowed here: ${error.message}`,
          );
        } finally {
          await session
            ?.send("Emulation.setCPUThrottlingRate", { rate: 1 })
            .catch(() => {});
        }
        await phone.click("#model3d .model3d-close");
        await phone.waitForSelector("#model3d", { state: "hidden" });
      } finally {
        await unpairPhone(page, phone);
      }
    }
  } finally {
    await page.evaluate(() => {
      const sheet = document.querySelector("#model-sheet");
      if (sheet.open) {
        sheet.close();
      }
    });
    await call("place_parts", { clear: true }).catch(() => {});
    for (const id of layers) {
      await call("remove_layer", { id, objects: "delete" }).catch(() => {});
    }
    await client.close();
  }
}

/**
 * A build in SolidCraft again, of only what changed, as the chat and the window go, with
 * a stand-in for SolidCraft that serves its tools as SolidCraft's command line does and
 * notes each call: the chat builds a design of three parts in a project of its own, makes
 * one part wider and builds again, which builds that part alone in the tab of the last
 * build and keeps the two others as built; then the window builds from its menu after
 * another part grew, and says above the canvas what it built anew and what it kept. No
 * SolidCraft starts, and its port is never asked.
 */
async function incrementalSolidcraftSteps(page, app) {
  const client = await mcpClient(page, "e2e-solidcraft");
  if (!client) {
    console.log(
      "The build in SolidCraft goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const call = (name, input) => callTool(client, name, input);
  const folder = mkdtempSync(
    path.join(tmpdir(), "promptline-fake-solidcraft-"),
  );
  const log = path.join(folder, "calls.jsonl");
  const script = fileURLToPath(
    new URL("./fixtures/fake-solidcraft.mjs", import.meta.url),
  );
  // SolidCraft's MCP server gets none of the app's variables but a few, such as PATH:
  // the stand-in learns where its log goes from its own command.
  const standIn = path.join(
    folder,
    process.platform === "win32" ? "fake-solidcraft.cmd" : "fake-solidcraft",
  );
  writeFileSync(
    standIn,
    process.platform === "win32"
      ? `@set "PROMPTLINE_FAKE_SOLIDCRAFT_LOG=${log}"\r\n@node "${script}" %*\r\n`
      : `#!/bin/sh\nexport PROMPTLINE_FAKE_SOLIDCRAFT_LOG="${log}"\nexec node "${script}" "$@"\n`,
  );
  chmodSync(standIn, 0o755);
  /** The parts that the builds sent to SolidCraft, by their names, in order. */
  const partsSent = () =>
    existsSync(log)
      ? readFileSync(log, "utf8")
          .split("\n")
          .filter(Boolean)
          .map((line) => JSON.parse(line))
          .filter(
            (each) =>
              each.tool === "batch" && each.commands[0] === "component.create",
          )
          .map((each) => each.first?.name)
      : [];
  // The project of its own, saved where the test says, as the model goes beside it.
  await page.evaluate(() => window.app.project("new-tab"));
  const { active: tab } = await page.evaluate(() => window.app.tabs());
  const before = await app.evaluate(
    ({ dialog }, { program, project }) => {
      globalThis.solidcraftSaveKept = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: project,
      });
      const was = process.env.PROMPTLINE_SOLIDCRAFT_STAND_IN ?? null;
      process.env.PROMPTLINE_SOLIDCRAFT_STAND_IN = program;
      return was;
    },
    { program: standIn, project: path.join(folder, "Incremental.promptline") },
  );
  try {
    const cut = await call("add_layer", {
      name: "SolidCraft cut",
      process: "cut",
    });
    await call("set_material", { material: "plywood-3" });
    for (const [at, name] of ["Side A", "Side B", "Side C"].entries()) {
      await call("add_shape", {
        kind: "rect",
        x: 10 + at * 60,
        y: 10,
        width: 50,
        height: 40,
        name,
        layer: cut.id,
      });
    }
    const first = await call("build_in_solidcraft", {});
    expect(
      first.parts === 3 &&
        first.rebuilt === 3 &&
        first.kept === 0 &&
        first.incremental === false &&
        first.problems?.length === 0 &&
        first.file?.endsWith("Incremental.sc"),
      `The first build in SolidCraft answered ${JSON.stringify(first).slice(0, 600)}.`,
    );
    expect(
      partsSent().length === 3,
      `The first build sent the parts ${JSON.stringify(partsSent())} to SolidCraft.`,
    );
    // One part wider: the build again builds it alone, in the tab of the last build.
    await call("update_object", { id: "Side B", width: 54 });
    const second = await call("build_in_solidcraft", {});
    expect(
      second.parts === 3 &&
        second.rebuilt === 1 &&
        second.kept === 2 &&
        second.incremental === true &&
        second.summary === "Rebuilt 1 part, kept 2 as built." &&
        second.problems?.length === 0,
      `The build again in SolidCraft answered ${JSON.stringify(second).slice(0, 600)}.`,
    );
    expect(
      JSON.stringify(partsSent()) ===
        JSON.stringify(["Side A", "Side B", "Side C", "Side B"]),
      `The build again sent the parts ${JSON.stringify(partsSent())} to SolidCraft, not Side B alone.`,
    );
    // The window, from its menu, after another part grew: it says what it did.
    await call("update_object", { id: "Side C", height: 44 });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send(
        "menu-command",
        "solidcraft",
      ),
    );
    await page
      .waitForFunction(
        () => {
          const bar = document.querySelector("#solid-built");
          return (
            bar !== null &&
            !bar.hidden &&
            bar.textContent === "Rebuilt 1 part, kept 2 as built."
          );
        },
        null,
        { timeout: 15_000 },
      )
      .catch(async () => {
        const said = await page.evaluate(() => ({
          built: document.querySelector("#solid-built")?.textContent ?? null,
          alert: document.querySelector("#alert[open]")?.textContent ?? null,
        }));
        throw new Error(
          `After its build in SolidCraft the window says ${JSON.stringify(said)}.`,
        );
      });
    expect(
      JSON.stringify(partsSent().slice(4)) === JSON.stringify(["Side C"]),
      `The build of the window sent the parts ${JSON.stringify(partsSent())} to SolidCraft, not Side C alone.`,
    );
    expect(
      !(await page.evaluate(() => document.querySelector("#alert")?.open)),
      "The build of the window found the model different from the plates.",
    );
  } finally {
    await app.evaluate(({ dialog }, was) => {
      dialog.showSaveDialog = globalThis.solidcraftSaveKept;
      if (was === null) {
        delete process.env.PROMPTLINE_SOLIDCRAFT_STAND_IN;
      } else {
        process.env.PROMPTLINE_SOLIDCRAFT_STAND_IN = was;
      }
    }, before);
    await client.close();
    // The tab goes again, its changes since the build with it.
    await page.evaluate((id) => {
      void window.app.closeTab(id);
    }, tab);
    await page.waitForFunction(
      (id) =>
        !document.querySelector(`#doc-tabs [data-tab="${id}"]`) ||
        document.querySelector("#alert")?.open,
      tab,
      { timeout: 15_000 },
    );
    if (await page.evaluate(() => document.querySelector("#alert")?.open)) {
      await page.click('#alert button[data-answer="1"]');
    }
    await page.waitForFunction(
      (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      tab,
      { timeout: 15_000 },
    );
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
    } catch {
      // The stand-in runs on until the app ends, and its command may hold the folder.
    }
  }
}

/**
 * The guide step by step on the phone, from the button of its card: a step a screen
 * with its picture, its parts and its tip or caution; Next, Back and a swipe on the
 * picture; a tick; what you need one tap away; closed and opened again, it resumes
 * where the user was, with the tick; Next on the last step closes it.
 */
async function guideOnPhoneSteps(phone, card) {
  const steps = card.locator(".download-steps");
  await steps.click();
  await phone.waitForSelector('#guide[open][data-step="1"]', {
    timeout: 10_000,
  });
  await phone.waitForFunction(
    () => {
      const picture = document.querySelector("#guide .guide-picture");
      return picture?.complete && picture.naturalWidth > 0;
    },
    null,
    { timeout: 10_000 },
  );
  const shownStep = () =>
    phone.evaluate(() => {
      const sheet = document.querySelector("#guide");
      return {
        step: sheet.dataset.step,
        count: sheet.querySelector(".guide-count")?.textContent,
        marks: [...sheet.querySelectorAll(".guide-mark")].map((mark) =>
          [...mark.classList].filter((name) => name !== "guide-mark").join(" "),
        ),
        parts: [...sheet.querySelectorAll(".guide-uses .guide-letter")].map(
          (letter) => letter.textContent,
        ),
        tip: sheet.querySelector(".guide-note.tip span")?.textContent,
        warning: sheet.querySelector(".guide-note.warning span")?.textContent,
        back: sheet.querySelector(".guide-back").disabled,
        tick: sheet.querySelector(".guide-tick").getAttribute("aria-pressed"),
        title: sheet.querySelector(".guide-title")?.textContent,
      };
    });
  const first = await shownStep();
  expect(
    first.title === "Kugel" &&
      /1\D+2/.test(first.count ?? "") &&
      first.marks.join("|") === "here|" &&
      first.parts.join() === "A" &&
      first.tip === "Glatte Seite oben." &&
      first.back &&
      first.tick === "false",
    `The phone shows the first step as ${JSON.stringify(first)}.`,
  );
  await phone.click("#guide .guide-next");
  await phone.waitForSelector('#guide[data-step="2"]');
  const second = await shownStep();
  expect(
    second.warning === "Nicht zu fest ziehen." && !second.back,
    `The phone shows the second step as ${JSON.stringify(second)}.`,
  );
  await phone.click("#guide .guide-back");
  await phone.waitForSelector('#guide[data-step="1"]');
  await phone.click("#guide .guide-tick");
  await phone.waitForSelector('#guide .guide-tick[aria-pressed="true"]');
  // A swipe to the left on the picture goes on, as a finger does.
  const stage = await phone.locator("#guide .guide-stage").boundingBox();
  const middle = {
    x: stage.x + stage.width / 2,
    y: stage.y + stage.height / 2,
  };
  await phone.mouse.move(middle.x + 90, middle.y);
  await phone.mouse.down();
  await phone.mouse.move(middle.x - 90, middle.y, { steps: 6 });
  await phone.mouse.up();
  await phone.waitForSelector('#guide[data-step="2"]', { timeout: 5_000 });
  // What you need, one tap away: the parts with their outlines.
  await phone.click("#guide .guide-need-open");
  await phone.waitForSelector(
    "#guide .guide-need:not([hidden]) .guide-need-part",
  );
  await phone.waitForFunction(
    () => {
      const outline = document.querySelector("#guide .guide-need-outline");
      return outline?.complete && outline.naturalWidth > 0;
    },
    null,
    { timeout: 10_000 },
  );
  const need = await phone.evaluate(() => ({
    parts: document.querySelectorAll("#guide .guide-need-part").length,
    tools: [...document.querySelectorAll("#guide .guide-tools li")].map(
      (tool) => tool.textContent,
    ),
  }));
  expect(
    need.parts >= 1 && need.tools.join() === "Faden",
    `What you need on the phone shows ${JSON.stringify(need)}.`,
  );
  await phone.click("#guide .guide-need-close");
  await phone.click("#guide .guide-close");
  await phone.waitForSelector("#guide:not([open])", { state: "attached" });
  // Opened again, it resumes at the step where the user was, the tick kept.
  await steps.click();
  await phone.waitForSelector('#guide[open][data-step="2"]', {
    timeout: 10_000,
  });
  const resumed = await shownStep();
  expect(
    resumed.marks.join("|") === "ticked|here" && /2\D+2/.test(resumed.count),
    `The guide opened again at ${JSON.stringify(resumed)}.`,
  );
  await phone.click("#guide .guide-next");
  await phone.waitForSelector("#guide:not([open])", { state: "attached" });
}

/**
 * The user edits a guide by hand in the window: a step without a picture of its own
 * is refused with why, and the sheet stays; then the words of a step, a picture of the
 * chat added to it and the steps dragged into another order, saved as a new version.
 * The agent edits one too, with edit_assembly_guide.
 */
async function guideEditSteps(page, call, guide) {
  const versions = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll("#messages > .message.download")].filter(
          (card) =>
            card.querySelector(".download-name")?.textContent === "Kugel.pdf",
        ).length,
    );
  const before = await versions();
  const edited = await call("edit_assembly_guide", {
    guide: guide.file,
    steps: [
      { op: "change", step: 2, tip: "Langsam ziehen." },
      { op: "move", step: 2, to: 1 },
    ],
  });
  expect(
    edited.from === guide.file &&
      edited.steps === 2 &&
      edited.file.endsWith("Kugel.pdf") &&
      edited.file !== guide.file,
    `edit_assembly_guide made ${JSON.stringify(edited)}.`,
  );
  await page.waitForFunction(
    (count) =>
      [...document.querySelectorAll("#messages > .message.download")].filter(
        (card) =>
          card.querySelector(".download-name")?.textContent === "Kugel.pdf",
      ).length > count,
    before,
    { timeout: 10_000 },
  );
  const byAgent = await page.evaluate(
    (file) => window.app.guideRead(file),
    edited.file,
  );
  expect(
    byAgent?.source.steps[0]?.text === "Fädle den Faden ein." &&
      byAgent.source.steps[0].tip === "Langsam ziehen." &&
      byAgent.source.steps[1]?.text === "Leg Teil A vor dich.",
    `The guide that the agent edited holds ${JSON.stringify(byAgent?.source.steps)}.`,
  );
  const openEditor = async (file) => {
    await page.evaluate((file) => {
      for (const button of document.querySelectorAll(
        "#messages .download-edit",
      )) {
        button.toggleAttribute("data-e2e-edit", button.dataset.file === file);
      }
    }, file);
    await page.click("#messages .download-edit[data-e2e-edit]");
    await page.waitForSelector('#guide-editor[open][data-steps="2"]', {
      timeout: 10_000,
    });
  };
  const step = (n) => `#guide-editor .guide-edit-step:nth-child(${n})`;
  // The second step with the photo of the first in place of its own is refused.
  await openEditor(guide.file);
  await page.click(`${step(2)} .guide-edit-swap`);
  const choices = await page.evaluate(() => window.app.guidePictures());
  const at = (name) =>
    choices.findIndex((choice) => choice.file.endsWith(name));
  expect(
    at("Kugel-Foto.png") >= 0 && at("Kugel-Haken.png") >= 0,
    `The editor offers ${JSON.stringify(choices.map((choice) => choice.file))}.`,
  );
  await page.click(
    `#guide-editor .guide-picker:not([hidden]) .guide-pick[data-pick="${at("Kugel-Foto.png")}"]`,
  );
  await page.waitForSelector("#guide-editor .guide-picker[hidden]", {
    state: "attached",
  });
  await page.click("#guide-editor .guide-edit-save");
  await page.waitForSelector("#guide-editor .guide-edit-refused:not([hidden])");
  const refusal = {
    said: await page.textContent("#guide-editor .guide-edit-refused"),
    open: await page.evaluate(
      () => document.querySelector("#guide-editor").open,
    ),
    versions: await versions(),
  };
  expect(
    /\b1, 2\b/.test(refusal.said ?? "") &&
      refusal.open &&
      refusal.versions === before + 1,
    `A step without a picture of its own was answered with ${JSON.stringify(refusal)}.`,
  );
  await page.click("#guide-editor .guide-edit-cancel");
  await page.waitForSelector("#guide-editor", { state: "hidden" });
  // The words, a new picture of the chat, the order; saved as a new version.
  await openEditor(guide.file);
  await page.fill(
    `${step(1)} textarea[name="text"]`,
    "Leg Teil A flach vor dich.",
  );
  await page.click(`${step(1)} .guide-edit-add-picture`);
  await page.click(
    `#guide-editor .guide-picker:not([hidden]) .guide-pick[data-pick="${at("Kugel-Haken.png")}"]`,
  );
  await page.waitForSelector(`${step(1)} .guide-edit-picture:nth-child(2)`);
  const handle = await page
    .locator(`${step(2)} .guide-edit-handle`)
    .boundingBox();
  const top = await page.locator(step(1)).boundingBox();
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, top.y + 4, { steps: 8 });
  await page.mouse.up();
  const order = await page.$$eval(
    '#guide-editor textarea[name="text"]',
    (fields) => fields.map((field) => field.value),
  );
  expect(
    order.join("|") === "Fädle den Faden ein.|Leg Teil A flach vor dich.",
    `Dragged, the steps of the editor read ${JSON.stringify(order)}.`,
  );
  await page.click("#guide-editor .guide-edit-save");
  await page.waitForSelector("#guide-editor", {
    state: "hidden",
    timeout: 10_000,
  });
  await page.waitForFunction(
    (count) =>
      [...document.querySelectorAll("#messages > .message.download")].filter(
        (card) =>
          card.querySelector(".download-name")?.textContent === "Kugel.pdf",
      ).length > count,
    before + 1,
    { timeout: 10_000 },
  );
  const newest = await page.evaluate(
    () =>
      [...document.querySelectorAll("#messages .download-edit")].at(-1)?.dataset
        .file,
  );
  const saved = await page.evaluate(
    (file) => window.app.guideRead(file),
    newest,
  );
  expect(
    newest !== guide.file &&
      newest !== edited.file &&
      saved?.source.title === "Kugel" &&
      saved.source.steps.map((each) => each.text).join("|") ===
        "Fädle den Faden ein.|Leg Teil A flach vor dich." &&
      saved.source.steps[1]?.pictures.length === 2 &&
      saved.source.steps[1]?.tip === "Glatte Seite oben.",
    `The guide edited by hand holds ${JSON.stringify(saved?.source.steps)}.`,
  );
}

/** A PNG of noise, which packs as badly as a photo does, from a seed. */
function noisePng(width, height, seed) {
  let state = seed;
  const row = width * 3 + 1;
  const raw = Buffer.alloc(row * height);
  for (let at = 0; at < raw.length; at += 1) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    raw[at] = at % row === 0 ? 0 : state >>> 24;
  }
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "ascii");
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * A project as a user's grows over weeks: many parts, pictures and a long chat with
 * the agent, of a few MB; its parts, its pictures and its chat named after it.
 */
function largeProject(name, parts, seed) {
  const start = welcomeDocument();
  const objects = { ...start.objects };
  const layers = start.layers.map((layer) => ({
    ...layer,
    objects: [...layer.objects],
  }));
  for (let at = 0; at < parts; at += 1) {
    const id = `part-${at + 1}`;
    objects[id] = {
      id,
      kind: "rect",
      name: `${name} ${at + 1}`,
      width: 12,
      height: 8,
      cornerRadius: 0,
      transform: [
        1,
        0,
        0,
        1,
        10 + (at % 10) * 15,
        10 + Math.floor(at / 10) * 12,
      ],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
    };
    layers[0].objects.push(id);
  }
  const pictures = {
    id: "layer-pictures",
    name: "Pictures",
    visible: true,
    locked: false,
    process: "engrave-raster",
    objects: [],
  };
  for (let at = 0; at < 5; at += 1) {
    const id = `picture-${at + 1}`;
    objects[id] = {
      id,
      kind: "image",
      name: `Sample ${at + 1}`,
      transform: [
        1,
        0,
        0,
        1,
        20 + (at % 3) * 110,
        160 + Math.floor(at / 3) * 85,
      ],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 100,
      height: 75,
      src: `data:image/png;base64,${noisePng(640, 480, seed + at).toString("base64")}`,
    };
    pictures.objects.push(id);
  }
  layers.push(pictures);
  const entries = [];
  for (let turn = 1; turn <= 100; turn += 1) {
    entries.push({
      type: "user",
      prompt: `${name}, step ${turn}: make the frame wider and centre the text.`,
      chips: [],
    });
    for (let call = 0; call < 3; call += 1) {
      const id = `call-${turn}-${call}`;
      entries.push({
        type: "tool",
        id,
        name: "mcp__promptline__update_object",
        input: { id: "part-1", width: 12 + call },
      });
      entries.push({ type: "tool-result", id, ok: true });
    }
    entries.push({
      type: "text",
      text: `Done: step ${turn} is finished. `.repeat(6),
    });
    entries.push({ type: "done", ok: true, text: "" });
  }
  return packProject({ ...start, objects, layers }, "0.0.0", {
    session: null,
    entries,
  });
}

/**
 * Two large projects in two tabs, as the user works with them: each opens while the
 * window keeps answering; a click on the other tab shows it chosen at once, its
 * drawing a moment later and then the newest part of its long chat, whose older parts
 * come as it is read up; saving one packs its pictures beside
 * the window, which keeps answering all the while. Windows calls a window frozen that
 * doesn't answer for a few seconds; the bounds here are generous for slow runners.
 */
async function speedSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-speed-"));
  const projects = [
    { name: "Muster A", parts: 60, seed: 11 },
    { name: "Muster B", parts: 40, seed: 31 },
  ].map(({ name, parts, seed }) => {
    const file = path.join(folder, `${name}.promptline`);
    writeFileSync(file, largeProject(name, parts, seed));
    return { name, file };
  });
  // The longest that the main process didn't answer, since it was asked last.
  await app.evaluate(() => {
    const probe = { worst: 0, last: performance.now() };
    probe.timer = setInterval(() => {
      const now = performance.now();
      probe.worst = Math.max(probe.worst, now - probe.last - 5);
      probe.last = now;
    }, 5);
    globalThis.speedProbe = probe;
  });
  const stalled = () =>
    app.evaluate(() => {
      const probe = globalThis.speedProbe;
      const worst = Math.round(probe.worst);
      probe.worst = 0;
      return worst;
    });
  try {
    const objects = {};
    for (const { name, file } of projects) {
      await app.evaluate(({ dialog }, chosen) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [chosen],
        });
      }, file);
      await stalled();
      await page.evaluate(() => window.app.project("open"));
      await page.waitForFunction(
        (n) => document.querySelector("#title")?.textContent === n,
        name,
        { timeout: 30_000 },
      );
      objects[name] = await page.$eval(
        "#canvas",
        (canvas) => canvas.dataset.objects,
      );
      const opening = await stalled();
      expect(
        opening < 1_000,
        `While ${name} opened, the main process didn't answer for ${opening} ms.`,
      );
    }
    // The longest that a switch of tabs may hold the main process up. A shared runner
    // of macOS wakes the probe's timer late by itself now and then, by up to 150 ms
    // under load (408 ms were seen where Windows and Linux stay under 300), so it gets
    // more room there; a stall that the user notices is longer still.
    const switchStall = process.platform === "darwin" ? 600 : 400;
    for (const round of [0, 1, 2, 3]) {
      const { name } = projects[round % 2];
      await page.waitForTimeout(300);
      await stalled();
      const timing = await page.evaluate(
        async ([n, count]) => {
          const tab = [
            ...document.querySelectorAll("#doc-tabs [data-tab]"),
          ].find((each) => each.querySelector(".doc-name")?.textContent === n);
          const start = performance.now();
          tab.click();
          const pressed = tab.getAttribute("aria-selected") === "true";
          while (
            !(
              document.querySelector("#title")?.textContent === n &&
              document.querySelector("#canvas").dataset.objects === count
            ) &&
            performance.now() - start < 20_000
          ) {
            await new Promise((resolve) => setTimeout(resolve, 2));
          }
          const shown = performance.now() - start;
          // The newest part of the long chat first, the older parts as it is read up.
          const users = () =>
            document.querySelectorAll("#messages .message.user");
          while (
            ![...users()]
              .at(-1)
              ?.dataset.prompt?.startsWith(`${n}, step 100:`) &&
            performance.now() - start < 20_000
          ) {
            await new Promise((resolve) => setTimeout(resolve, 2));
          }
          return {
            pressed,
            shown: Math.round(shown),
            chat: Math.round(performance.now() - start),
            rows: users().length,
          };
        },
        [name, objects[name]],
      );
      const switching = await stalled();
      expect(
        timing.pressed &&
          timing.shown < 2_000 &&
          timing.chat < 5_000 &&
          timing.rows > 0 &&
          timing.rows < 100 &&
          switching < switchStall,
        `Switching to ${name}: ${JSON.stringify({ ...timing, switching })}.`,
      );
    }
    // A change saved: the project with its pictures is packed beside the window.
    await page.evaluate(() =>
      window.app.edit("Rename", [
        {
          type: "update-object",
          id: "part-1",
          patch: { name: "Muster B, renamed" },
        },
      ]),
    );
    await page.waitForSelector("#doc-tabs [aria-selected=true] .doc-dirty");
    await stalled();
    await page.evaluate(() => window.app.project("save"));
    await page.waitForSelector("#doc-tabs [aria-selected=true] .doc-dirty", {
      state: "detached",
      timeout: 30_000,
    });
    const saving = await stalled();
    expect(
      saving < 200,
      `While the project was saved, the main process didn't answer for ${saving} ms.`,
    );
    // The tabs of the two go again, each without changes to ask about.
    const names = projects.map(({ name }) => name);
    await page.evaluate(async (all) => {
      for (const tab of document.querySelectorAll("#doc-tabs [data-tab]")) {
        if (all.includes(tab.querySelector(".doc-name")?.textContent)) {
          await window.app.closeTab(Number(tab.dataset.tab));
        }
      }
    }, names);
    await page.waitForFunction(
      (all) =>
        [...document.querySelectorAll("#doc-tabs .doc-name")].every(
          (each) => !all.includes(each.textContent),
        ),
      names,
      { timeout: 10_000 },
    );
  } finally {
    await app.evaluate(() => clearInterval(globalThis.speedProbe.timer));
    rmSync(folder, { recursive: true, force: true });
  }
}

/** A project of many small stars in rows, each a path of its own. */
function starsProject(count) {
  const start = welcomeDocument();
  const layers = start.layers.map((layer) => ({ ...layer, objects: [] }));
  const objects = {};
  for (let at = 0; at < count; at += 1) {
    const [x, y] = [10 + (at % 60) * 10, 10 + Math.floor(at / 60) * 6];
    const points = Array.from({ length: 24 }, (_, corner) => {
      const angle = (corner * 15 * Math.PI) / 180;
      const radius = corner % 2 ? 1.5 : 3;
      return `${(x + radius * Math.cos(angle)).toFixed(2)} ${(y + radius * Math.sin(angle)).toFixed(2)}`;
    });
    const id = `star-${at}`;
    objects[id] = {
      id,
      kind: "path",
      name: `Star ${at + 1}`,
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      d: `M${points.join(" L")} Z`,
    };
    layers[0].objects.push(id);
  }
  return packProject({ ...start, objects, layers }, "0.0.0", {
    session: null,
    entries: [],
  });
}

/**
 * A double click on a project, as the system gives it to the app. A second start of
 * the app with the project on its command line, as Windows and Linux make, hands it to
 * the app that runs and ends at once; the app opens it in a tab of its own. macOS hands
 * a project over by the event open-file. The installed app of macOS names the type of
 * the file in its Info.plist, so that Finder opens a project with it.
 */
async function givenFilesSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-given-"));
  try {
    for (const name of ["Doppelklick", "Finder"]) {
      writeFileSync(
        path.join(folder, `${name}.promptline`),
        packProject(welcomeDocument(), "0.0.0", { session: null, entries: [] }),
      );
    }
    const started = await app.evaluate(({ app }) => ({
      program: process.execPath,
      folder: app.getAppPath(),
      packaged: app.isPackaged,
      data: app.getPath("userData"),
      resources: process.resourcesPath,
    }));
    const shown = (name) =>
      page.waitForFunction(
        (name) =>
          document.querySelector("#doc-tabs [aria-selected=true] .doc-name")
            ?.textContent === name,
        name,
        { timeout: 30_000 },
      );
    // The second start, in the folder of the project, which it names by its name alone.
    const second = spawn(
      started.program,
      [...(started.packaged ? [] : [started.folder]), "Doppelklick.promptline"],
      {
        cwd: folder,
        env: { ...process.env, PROMPTLINE_USER_DATA: started.data },
        stdio: "ignore",
      },
    );
    const ended = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve("still running"), 30_000);
      second.on("exit", (code) => {
        clearTimeout(timer);
        resolve(code);
      });
    });
    if (ended === "still running") {
      if (process.platform === "win32") {
        execFileSync("taskkill", ["/pid", String(second.pid), "/T", "/F"]);
      } else {
        second.kill("SIGKILL");
      }
    }
    expect(
      ended === 0,
      `The second start of the app, with a project to open, ended with ${ended}.`,
    );
    await shown("Doppelklick");
    // macOS gives a project to the app that runs by an event.
    await app.evaluate(
      ({ app }, file) => app.emit("open-file", { preventDefault() {} }, file),
      path.join(folder, "Finder.promptline"),
    );
    await shown("Finder");
    if (started.packaged && process.platform === "darwin") {
      const info = readFileSync(
        path.join(started.resources, "..", "Info.plist"),
        "utf8",
      );
      expect(
        /CFBundleDocumentTypes[\s\S]*<string>promptline<\/string>/.test(info),
        "The installed app names no files .promptline in its Info.plist.",
      );
    }
    // Both tabs go again.
    await page.evaluate(async () => {
      for (const tab of document.querySelectorAll("#doc-tabs [data-tab]")) {
        const name = tab.querySelector(".doc-name")?.textContent;
        if (name === "Doppelklick" || name === "Finder") {
          await window.app.closeTab(Number(tab.dataset.tab));
        }
      }
    });
    await page.waitForFunction(
      () =>
        ![...document.querySelectorAll("#doc-tabs .doc-name")].some(
          (each) =>
            each.textContent === "Doppelklick" || each.textContent === "Finder",
        ),
      null,
      { timeout: 10_000 },
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * A drawing of 3000 paths, as a user zooms, pans and moves in it: the canvas follows a
 * zoom and a pan with the picture of its last drawing and draws it sharp again once the
 * view rests, exactly as a drawing anew; a change of the selection alone shows the
 * picture as it was, to the pixel; a drag of one star draws it over the picture of the
 * others, and letting go draws all anew with the star moved.
 */
async function canvasSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-canvas-"));
  const file = path.join(folder, "Sterne.promptline");
  writeFileSync(file, starsProject(3000));
  const command = (name) =>
    app.evaluate(
      ({ BrowserWindow }, name) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send(
          "menu-command",
          name,
        ),
      name,
    );
  /** Notes each picture that the canvas shows from now on, for what follows to look at. */
  const watchPictures = () =>
    page.evaluate(() => {
      const canvas = document.querySelector("#canvas");
      globalThis.pictures = [];
      globalThis.pictureWatch?.disconnect();
      globalThis.pictureWatch = new MutationObserver(() =>
        globalThis.pictures.push(canvas.dataset.picture),
      );
      globalThis.pictureWatch.observe(canvas, {
        attributeFilter: ["data-picture", "data-objects"],
      });
    });
  const pictures = () => page.evaluate(() => globalThis.pictures);
  const viewOf = () => page.$eval("#canvas", (canvas) => canvas.dataset.view);
  /** Waits until the canvas shows its drawing anew, sharp, for two frames. */
  const sharp = async () => {
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.picture !== "scaled",
      null,
      { timeout: 5_000 },
    );
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
  };
  try {
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, file);
    await page.evaluate(() => window.app.project("open"));
    await page.waitForFunction(
      () =>
        document.querySelector("#title")?.textContent === "Sterne" &&
        Number(document.querySelector("#canvas").dataset.objects) === 3000,
      null,
      { timeout: 30_000 },
    );
    const canvas = page.locator("#canvas");
    const box = await canvas.boundingBox();
    const mod =
      (await page.evaluate(() => document.body.dataset.platform)) === "darwin"
        ? "Meta"
        : "Control";
    /** Where a point of the artboard is on the page, as the canvas shows it now. */
    const onPage = async (x, y) => {
      const [scale, left, top] = (await viewOf()).split(",").map(Number);
      return [box.x + left + x * scale, box.y + top + y * scale];
    };
    /**
     * The middle of the canvas, where nothing floats over it: the tools, the side
     * panel, the rulers and the status bar lie over its edges.
     */
    const free = {
      x: box.x + box.width * 0.25,
      y: box.y + box.height * 0.25,
      width: box.width * 0.35,
      height: box.height * 0.5,
    };
    expect(
      await page.evaluate(({ x, y, width, height }) => {
        const canvas = document.querySelector("#canvas");
        return [0, 0.5, 1].every((across) =>
          [0, 0.5, 1].every(
            (down) =>
              document.elementFromPoint(
                x + across * (width - 1),
                y + down * (height - 1),
              ) === canvas,
          ),
        );
      }, free),
      "Something lies over the middle of the canvas.",
    );
    /**
     * The picture of the stars as the screen shows it, in the middle of the canvas:
     * a zoom shows them larger than the window, whose panels then lie over them.
     */
    const stars = async () => {
      const [left, top] = await onPage(5, 5);
      const [right, bottom] = await onPage(605, 309);
      const x = Math.max(left, free.x);
      const y = Math.max(top, free.y);
      return page.screenshot({
        clip: {
          x,
          y,
          width: Math.min(right, free.x + free.width) - x,
          height: Math.min(bottom, free.y + free.height) - y,
        },
      });
    };
    // The pointer rests on the canvas below the stars, where nothing lights up.
    const empty = await onPage(300, 312);
    expect(
      await page.evaluate(
        ([x, y]) =>
          document.elementFromPoint(x, y) === document.querySelector("#canvas"),
        empty,
      ),
      "Something lies over the canvas below the stars.",
    );
    await page.mouse.move(...empty);
    await sharp();
    const first = await stars();

    // Select All, then Escape: the picture of the drawing as it was, to the pixel.
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press(`${mod}+a`);
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas").dataset.selected.split(" ").length ===
        3000,
      null,
      { timeout: 10_000 },
    );
    await watchPictures();
    await page.keyboard.press("Escape");
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.selected === "",
    );
    await sharp();
    expect(
      (await pictures()).includes("kept"),
      `The canvas drew 3000 paths anew for a change of the selection: ${JSON.stringify(await pictures())}.`,
    );
    expect(
      (await stars()).equals(first),
      "The picture of the drawing kept for the selection differs from the drawing.",
    );

    // A drag of one star by its right tip: the star over the picture of the others.
    const tip = await onPage(13, 10);
    await page.mouse.move(...tip);
    await watchPictures();
    await page.mouse.down();
    await page.mouse.move(tip[0] + 40, tip[1] + 30, { steps: 8 });
    await page.mouse.up();
    await page.waitForFunction(
      async () =>
        (await window.app.document()).objects["star-0"].transform[4] > 0,
      null,
      { timeout: 30_000 },
    );
    await sharp();
    const dragged = await pictures();
    expect(
      dragged.includes("under") && dragged.at(-1) === "",
      `The drag of a star showed ${JSON.stringify(dragged)}, not the star over the others and then all anew.`,
    );
    await page.evaluate(() => window.app.undo());
    await page.waitForFunction(
      async () =>
        (await window.app.document()).objects["star-0"].transform[4] === 0,
      null,
      { timeout: 30_000 },
    );
    await page.mouse.move(...empty);
    await sharp();

    // A zoom with Ctrl and the wheel, and a pan with the middle button.
    await watchPictures();
    const before = await viewOf();
    await page.keyboard.down("Control");
    for (let step = 0; step < 4; step += 1) {
      await page.mouse.wheel(0, -120);
      await page.waitForTimeout(16);
    }
    await page.keyboard.up("Control");
    await page.mouse.down({ button: "middle" });
    await page.mouse.move(empty[0] + 60, empty[1] - 40, { steps: 6 });
    await page.mouse.up({ button: "middle" });
    await page.waitForTimeout(300);
    await sharp();
    const moved = await pictures();
    expect(
      (await viewOf()) !== before &&
        moved.includes("scaled") &&
        moved.at(-1) === "",
      `The zoom and the pan showed ${JSON.stringify(moved)}, not the picture scaled and then drawn sharp.`,
    );
    // Sharp again, exactly as a drawing anew: the outline view on and off again.
    const rested = await stars();
    await command("outline-view");
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.outline === "true",
    );
    await command("outline-view");
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.outline === "false",
    );
    await sharp();
    expect(
      (await stars()).equals(rested),
      "The drawing after the zoom and the pan differs from the same drawn anew.",
    );
    await page.evaluate(() => globalThis.pictureWatch.disconnect());

    // The tab goes again, saved where it has the undone drag as a change.
    if (await page.isVisible("#doc-tabs [aria-selected=true] .doc-dirty")) {
      await page.evaluate(() => window.app.project("save"));
      await page.waitForSelector("#doc-tabs [aria-selected=true] .doc-dirty", {
        state: "detached",
        timeout: 30_000,
      });
    }
    await page.evaluate(async () => {
      const tab = document.querySelector("#doc-tabs [aria-selected=true]");
      await window.app.closeTab(Number(tab.dataset.tab));
    });
    await page.waitForFunction(
      () =>
        ![...document.querySelectorAll("#doc-tabs .doc-name")].some(
          (each) => each.textContent === "Sterne",
        ),
      null,
      { timeout: 10_000 },
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * A large step, as the user goes: 1500 paths come in one step in a tab of their own,
 * which undo takes back and redo brings again, each at once; another tab and back
 * shows the drawing at once, as the picture of the tab, and draws it right after; and
 * the panel of the layers lists the objects once it shows. The sheets that the page
 * loads the first time they open are walked by their own steps, such as codesSteps.
 */
async function historySteps(page) {
  const drawn = (count) =>
    page.waitForFunction(
      (n) => document.querySelector("#canvas").dataset.objects === n,
      String(count),
      { timeout: 20_000 },
    );
  await page.evaluate(() => window.app.project("new-tab"));
  await drawn(0);
  const { active: large } = await page.evaluate(() => window.app.tabs());
  const layer = (await page.evaluate(() => window.app.document())).layers[0].id;
  const operations = Array.from({ length: 1500 }, (_, index) => ({
    type: "add-object",
    layer,
    index,
    object: {
      id: `Probe ${index}`,
      kind: "path",
      name: `Probe ${index}`,
      transform: [1, 0, 0, 1, (index % 50) * 4, Math.floor(index / 50) * 4],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.2 },
      process: null,
      d: "M 0 0 L 3 0 L 3 3 Z",
    },
  }));
  await page.evaluate((all) => window.app.edit("Probe", all), operations);
  await drawn(1500);
  // Undo, as Edit > Undo asks, takes the step back, and redo brings it again, each at once.
  const timed = async (step, count) => {
    const start = Date.now();
    await page.evaluate((name) => window.app[name](), step);
    await drawn(count);
    return Date.now() - start;
  };
  const undoing = await timed("undo", 0);
  const redoing = await timed("redo", 1500);
  expect(
    undoing < 3_000 && redoing < 5_000,
    `Undo of 1500 paths took ${undoing} ms, redo ${redoing} ms.`,
  );
  // Another tab, and back by its tab: the picture shows before the drawing is drawn.
  await page.evaluate(() => window.app.project("new-tab"));
  await drawn(0);
  const { active: other } = await page.evaluate(() => window.app.tabs());
  const back = await page.evaluate(async (id) => {
    const canvas = document.querySelector("#canvas");
    delete canvas.dataset.picture;
    const start = performance.now();
    const marks = {};
    const done = new Promise((resolve) => {
      const observer = new MutationObserver(() => {
        if (
          marks.picture === undefined &&
          canvas.dataset.picture === String(id)
        ) {
          marks.picture = performance.now() - start;
          marks.drawnThen = canvas.dataset.objects;
        }
        if (canvas.dataset.objects === "1500") {
          marks.drawn = performance.now() - start;
          observer.disconnect();
          resolve();
        }
      });
      observer.observe(canvas, { attributes: true });
    });
    document.querySelector(`#doc-tabs [data-tab="${id}"]`).click();
    await Promise.race([
      done,
      new Promise((resolve) => setTimeout(resolve, 20_000)),
    ]);
    return marks;
  }, large);
  expect(
    back.picture !== undefined &&
      back.drawnThen === "0" &&
      back.picture < 1_000 &&
      back.drawn < 10_000,
    `Back to the large tab: ${JSON.stringify(back)}.`,
  );
  // The panel of the layers lists the objects once it shows.
  await page.click('[data-panel="layers"]');
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#layers .node[data-object]").length === 1500,
    null,
    { timeout: 20_000 },
  );
  await page.click('[data-panel="chat"]');
  // The two tabs go again; the large one asks about its changes, which go.
  await page.evaluate((id) => window.app.closeTab(id), other);
  await page.evaluate((id) => {
    void window.app.closeTab(id);
  }, large);
  await page.waitForSelector("#alert[open]");
  await page.click('#alert button[data-answer="1"]');
  await page.waitForFunction(
    (ids) =>
      ids.every(
        (id) => !document.querySelector(`#doc-tabs [data-tab="${id}"]`),
      ),
    [large, other],
    { timeout: 10_000 },
  );
}

/**
 * The user's materials, as a user goes: Edit Materials at the end of the material menu
 * opens the library, where a new material is named and learns an example photo from a
 * picture file; chosen for the drawing, the values of a layer changed by hand are kept
 * as a preset, which the other layer then takes from its menu as one step that undo
 * takes back; deleted, the material stays the drawing's by its name.
 */
async function materialsSteps(page, app) {
  const refused = await page.evaluate(async () => {
    const shown = await window.app.document();
    const first = shown.layers[0];
    return window.app.edit("Layers for presets", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...shown.layers.slice(1).map((layer) => ({
        type: "remove-layer",
        id: layer.id,
      })),
      {
        type: "update-layer",
        id: first.id,
        patch: { process: "engrave-vector", name: "Logo" },
      },
      {
        type: "add-layer",
        layer: {
          id: "layer-text",
          name: "Text",
          visible: true,
          locked: false,
          process: "engrave-vector",
          objects: [],
        },
        index: 1,
      },
      ...[first.id, "layer-text"].map((layer, at) => ({
        type: "add-object",
        layer,
        index: 0,
        object: {
          id: `square-${at}`,
          kind: "rect",
          name: `Square ${at + 1}`,
          transform: [1, 0, 0, 1, 20 + at * 60, 20],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 40,
          height: 40,
          cornerRadius: 0,
        },
      })),
    ]);
  });
  expect(!refused, `The layers for the presets were refused: ${refused}.`);
  await page.click('[data-panel="layers"]');
  await page.waitForSelector('#layers li.layer[data-layer="layer-text"]');
  // A new material in the sheet, named, with an example photo from a picture file.
  await page.selectOption("#material", "::edit");
  await page.waitForSelector(
    '#materials-sheet[open] [data-materials-act="new"]',
  );
  await page.click('#materials-sheet [data-materials-act="new"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector('.material-item[aria-selected="true"]')
        ?.dataset.material.startsWith("own-") &&
      document.activeElement?.getAttribute("name") === "name",
  );
  await page.fill('#materials-form [name="name"]', "Probe Kork");
  await page.press('#materials-form [name="name"]', "Enter");
  await page.waitForFunction(() =>
    document
      .querySelector('.material-item[aria-selected="true"]')
      ?.textContent.includes("Probe Kork"),
  );
  const id = await page.$eval(
    '.material-item[aria-selected="true"]',
    (item) => item.dataset.material,
  );
  const png = await app.evaluate(({ nativeImage }) => {
    const size = 64;
    const bitmap = Buffer.alloc(size * size * 4);
    for (let at = 0; at < size * size; at += 1) {
      bitmap.set([90, 140, 200 + (at % 7), 255], at * 4);
    }
    return nativeImage
      .createFromBitmap(bitmap, { width: size, height: size })
      .toPNG()
      .toString("base64");
  });
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-sample-"));
  const file = path.join(folder, "sample.png");
  writeFileSync(file, Buffer.from(png, "base64"));
  try {
    await page.setInputFiles("#material-sample-file", file);
    await page.waitForSelector("#materials-sheet .material-sample img", {
      timeout: 10_000,
    });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  const kept = await page.evaluate(
    async (id) =>
      (await window.app.materials()).materials.find((each) => each.id === id),
    id,
  );
  expect(
    kept?.name.en === "Probe Kork" &&
      kept.origin === "own" &&
      kept.samples?.length === 1 &&
      kept.samples[0].source === "file",
    `The new material is ${JSON.stringify({ ...kept, samples: kept?.samples?.length })}.`,
  );
  await page.click('#materials-sheet [data-materials-act="done"]');
  await page.waitForSelector("#materials-sheet", { state: "hidden" });
  // Chosen for the drawing, the values of a layer changed by hand become a preset.
  await page.selectOption("#material", id);
  await page.waitForFunction(
    async (id) => (await window.app.document()).material?.id === id,
    id,
  );
  const top = '#layers li.layer[data-layer="layer-text"]';
  await page.fill(`${top} [name="laser-power"]`, "35");
  await page.press(`${top} [name="laser-power"]`, "Tab");
  await page.waitForFunction(
    (top) =>
      document.querySelector(`${top} select.preset`)?.selectedOptions[0]
        ?.value === "",
    top,
  );
  await page.selectOption(`${top} select.preset`, "::save");
  await page.waitForSelector('#preset-sheet[open] [name="preset-name"]');
  await page.fill('#preset-form [name="preset-name"]', "Dark");
  await page.press('#preset-form [name="preset-name"]', "Enter");
  await page.waitForSelector("#preset-sheet", { state: "hidden" });
  await page.waitForFunction(
    (top) =>
      (
        document.querySelector(`${top} select.preset`)?.selectedOptions[0]
          ?.value ?? ""
      ).startsWith("preset-"),
    top,
  );
  const preset = await page.$eval(
    `${top} select.preset`,
    (select) => select.value,
  );
  // The other layer takes it from its menu, as one step that undo takes back.
  const before = await page.evaluate(
    async () => (await window.app.document()).layers[0],
  );
  await page.selectOption(
    `#layers li.layer[data-layer="${before.id}"] select.preset`,
    preset,
  );
  await page.waitForFunction(
    async () => (await window.app.document()).layers[0].laser?.power === 35,
  );
  const taken = await page.evaluate(
    async () => (await window.app.document()).layers,
  );
  expect(
    JSON.stringify(taken[0].laser) === JSON.stringify(taken[1].laser),
    `The preset set ${JSON.stringify(taken[0].laser)} for ${JSON.stringify(taken[1].laser)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    async (power) =>
      (await window.app.document()).layers[0].laser?.power === power,
    before.laser?.power,
  );
  // Deleted, the material stays the drawing's by its name, and its values stay.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "materials",
    ),
  );
  await page.waitForFunction(
    (id) =>
      document.querySelector("#materials-sheet")?.open &&
      document.querySelector('.material-item[aria-selected="true"]')?.dataset
        .material === id,
    id,
  );
  await page.click('#materials-sheet [data-materials-act="delete"]');
  await page.waitForSelector("#alert[open]");
  await page.click("#alert button.default");
  await page.waitForFunction(
    async (id) =>
      !(await window.app.materials()).materials.some((each) => each.id === id),
    id,
  );
  await page.click('#materials-sheet [data-materials-act="done"]');
  await page.waitForSelector("#materials-sheet", { state: "hidden" });
  const unknown = await page.$eval("#material", (select) => ({
    value: select.value,
    text: select.selectedOptions[0]?.textContent,
  }));
  expect(
    unknown.value === id && unknown.text?.includes("Probe Kork"),
    `The menu of the material shows ${JSON.stringify(unknown)} once it is deleted.`,
  );
}

/**
 * One material picker everywhere: the sheet of the xTool devices shows the drawing's
 * material in the same menu as the layers panel, Promptline's materials in their
 * group, each thickness said once, and *Edit Materials…* last, which opens the library
 * over the sheet. Chosen there, a material is the drawing's, with the values of its
 * layers and the thickness, as one step that one undo takes back from both menus. The
 * actions of the X1 stand as a calm list whose "?" opens an explanation, with small
 * tags where untried; German fits, light and dark. A material test keeps a material of
 * its own in the same menu. The main process stands in for a paired X1, so nothing
 * reaches a device.
 */
async function materialPickerSteps(page, app) {
  const language = await page.evaluate(() => document.documentElement.lang);
  const status = await page.evaluate(() => window.app.laser.status());
  const laserStatus = (status) =>
    app.evaluate(({ ipcMain }, status) => {
      ipcMain.removeHandler("laser-status");
      ipcMain.handle("laser-status", () => status);
    }, status);
  await laserStatus({
    paired: true,
    ip: "192.0.2.10",
    name: "xTool X1",
    serial: null,
    busy: false,
  });
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.click('[data-panel="layers"]');
  await page.selectOption("#material", "plywood-3");
  await page.waitForFunction(
    async () => (await window.app.document()).material?.id === "plywood-3",
  );
  const before = await page.evaluate(async () =>
    (await window.app.document()).layers.map((layer) => layer.laser),
  );
  await page.click('[data-command="laser"]');
  await page.waitForSelector(
    '#laser-sheet[open] [data-laser="capture"]:not([disabled])',
    { timeout: 15_000 },
  );
  const pickers = () =>
    page.evaluate(async () => {
      const sheet = document.querySelector(
        '#laser-sheet select[name="material"]',
      );
      const panel = document.querySelector("#material");
      return {
        drawing: (await window.app.document()).material?.id,
        sheet: sheet?.value,
        panel: panel.value,
        thickness: document.querySelector(
          '#laser-sheet input[name="thickness"]',
        )?.value,
        groups: [...(sheet?.querySelectorAll("optgroup") ?? [])].map(
          (group) => group.label,
        ),
        labels: [...(sheet?.options ?? [])].map((option) => option.textContent),
        panelLabels: [...panel.options].map((option) => option.textContent),
        said: document.querySelector('#laser-sheet [role="status"]')
          ?.textContent,
      };
    });
  const opened = await pickers();
  expect(
    opened.sheet === "plywood-3" &&
      opened.panel === "plywood-3" &&
      opened.thickness === "3" &&
      opened.groups.at(-1) === "Von Promptline" &&
      opened.labels.includes("Birkensperrholz 3 mm") &&
      opened.labels.includes("Schiefer · 5 mm") &&
      !opened.labels.some((label) => /(\d+(?:,\d+)?) mm · \1 mm/.test(label)) &&
      opened.labels.at(-1) === "Materialien bearbeiten …" &&
      JSON.stringify(opened.labels) === JSON.stringify(opened.panelLabels),
    `The device sheet opened its material as ${JSON.stringify(opened)}.`,
  );
  // Chosen in the device sheet, slate is the drawing's, in the layers panel too, and
  // the thickness follows it.
  await page.selectOption('#laser-sheet select[name="material"]', "slate");
  await page.waitForFunction(
    () =>
      document.querySelector('#laser-sheet input[name="thickness"]')?.value ===
        "5" && document.querySelector("#material")?.value === "slate",
    null,
    { timeout: 15_000 },
  );
  const chosen = await pickers();
  expect(
    chosen.drawing === "slate" &&
      chosen.sheet === "slate" &&
      chosen.said?.includes("Schiefer"),
    `Choosing slate in the device sheet gave ${JSON.stringify(chosen)}.`,
  );
  // One undo takes back the material, the values of the layers and the thickness.
  const undone = await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    () =>
      document.querySelector('#laser-sheet input[name="thickness"]')?.value ===
        "3" &&
      document.querySelector('#laser-sheet select[name="material"]')?.value ===
        "plywood-3",
    null,
    { timeout: 15_000 },
  );
  const back = await pickers();
  const layersBack = await page.evaluate(async () =>
    (await window.app.document()).layers.map((layer) => layer.laser),
  );
  expect(
    undone === "Set the material Slate" &&
      back.drawing === "plywood-3" &&
      back.panel === "plywood-3" &&
      JSON.stringify(layersBack) === JSON.stringify(before),
    `Undo of the material undid "${undone}" to ${JSON.stringify(back)}, the layers ${JSON.stringify(layersBack)}.`,
  );
  // The actions as a calm list: a tooltip each, the explanation behind its "?", and a
  // small tag where untried. In German, light and dark, nothing breaks or is cut off.
  await page.click('#laser-sheet [data-laser="help:measure"]');
  await page.waitForSelector("#laser-sheet .laser-help-text");
  const calm = await page.evaluate(() => {
    const tags = [...document.querySelectorAll("#laser-sheet .experimental")];
    return {
      help: document.querySelector("#laser-sheet .laser-help-text").textContent,
      expanded: document
        .querySelector('#laser-sheet [data-laser="help:measure"]')
        .getAttribute("aria-expanded"),
      order: [
        ...document.querySelectorAll("#laser-sheet .laser-action-button"),
      ].map((button) => button.dataset.laser),
      tip: document.querySelector('#laser-sheet [data-laser="capture"]').title,
      tags: tags.map((tag) => tag.textContent),
      sizes: tags.map((tag) =>
        Number.parseFloat(getComputedStyle(tag).fontSize),
      ),
      paragraphs: document.querySelectorAll("#laser-sheet .laser-actions p")
        .length,
      bottom: [
        ...document.querySelectorAll("#laser-sheet .sheet-buttons button"),
      ].map((button) => button.textContent),
    };
  });
  expect(
    calm.help.startsWith("Miss die Höhe") &&
      calm.expanded === "true" &&
      calm.order.join() ===
        "capture,live,capture-measured,on-material,measure,capture-mosaic,align" &&
      calm.tip === "Das Bett fotografieren und das Material darauf finden" &&
      calm.tags.length === 4 &&
      calm.tags.every((tag) => tag === "Experimentell") &&
      calm.sizes.every((size) => size <= 11) &&
      calm.paragraphs === 1 &&
      calm.bottom.join() === "Schließen",
    `The device sheet shows its actions as ${JSON.stringify(calm)}.`,
  );
  const crowded = () =>
    page.evaluate(() => {
      const sheet = document
        .querySelector("#laser-form")
        .getBoundingClientRect();
      return [
        ...document.querySelectorAll(
          "#laser-sheet button, #laser-sheet select, #laser-sheet .laser-action-label",
        ),
      ]
        .filter(
          (each) =>
            each.scrollHeight > each.clientHeight + 1 ||
            each.scrollWidth > each.clientWidth + 1 ||
            each.getBoundingClientRect().right > sheet.right + 1,
        )
        .map((each) => each.textContent.slice(0, 40) || each.name);
    });
  const wasDark = await page.evaluate(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    const cut = await crowded();
    const look = await page.evaluate(() => {
      const label = document.querySelector("#laser-sheet .laser-action-label");
      const icon = document.querySelector(
        "#laser-sheet .laser-action.main .laser-action-icon",
      );
      return [getComputedStyle(label).color, getComputedStyle(icon).color];
    });
    expect(
      cut.length === 0 &&
        look[0].startsWith(
          colorScheme === "dark" ? "rgba(255, 255, 255" : "rgba(0, 0, 0",
        ) &&
        look[1] === "rgb(255, 255, 255)",
      `In ${colorScheme}, the device sheet cuts ${cut.join(", ")} and shows ${look.join(" and ")}.`,
    );
  }
  await page.emulateMedia({ colorScheme: wasDark ? "dark" : "light" });
  await page.click('#laser-sheet [data-laser="help:measure"]');
  await page.waitForFunction(
    () => !document.querySelector("#laser-sheet .laser-help-text"),
  );
  // Its last line opens the library over the sheet, which keeps its material; a new
  // material of the user's own then stands first in its own group.
  await page.selectOption('#laser-sheet select[name="material"]', "::edit");
  await page.waitForSelector(
    '#materials-sheet[open] [data-materials-act="new"]',
  );
  const kept = await pickers();
  expect(
    kept.sheet === "plywood-3" &&
      kept.drawing === "plywood-3" &&
      (await page.evaluate(() => document.querySelector("#laser-sheet").open)),
    `Edit Materials… left the device sheet at ${JSON.stringify(kept)}.`,
  );
  await page.click('#materials-sheet [data-materials-act="new"]');
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("name") === "name",
  );
  await page.fill('#materials-form [name="name"]', "Probe Filz");
  await page.press('#materials-form [name="name"]', "Enter");
  await page.waitForFunction(() =>
    document
      .querySelector('#laser-sheet select[name="material"] optgroup')
      ?.textContent.includes("Probe Filz"),
  );
  const own = await pickers();
  expect(
    own.groups[0] === "Eigene Materialien" &&
      own.groups.at(-1) === "Von Promptline" &&
      own.labels.some((label) => /^Probe Filz · [\d,]+ mm$/.test(label)) &&
      own.sheet === "plywood-3",
    `With a material of the user's own, the device sheet offers ${JSON.stringify(own)}.`,
  );
  await page.click('#materials-sheet [data-materials-act="delete"]');
  await page.waitForSelector("#alert[open]");
  await page.click("#alert button.default");
  await page.waitForFunction(
    () =>
      !document
        .querySelector('#laser-sheet select[name="material"]')
        ?.textContent.includes("Probe Filz"),
  );
  await page.click('#materials-sheet [data-materials-act="done"]');
  await page.waitForSelector("#materials-sheet", { state: "hidden" });
  expect(
    await page.evaluate(() => document.querySelector("#laser-sheet").open),
    "Closing the library closed the device sheet as well.",
  );
  await page.click('#laser-sheet [data-laser="close"]');
  await page.waitForSelector("#laser-sheet", { state: "hidden" });
  // A material test tests a material of its own on purpose, in the same menu, whose
  // last line opens the library too.
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="test-grid"]');
  await page.waitForSelector("#grid-sheet[open]");
  const grid = await page.evaluate(() => {
    const picker = document.querySelector('#grid-form [name="material"]');
    return {
      value: picker.value,
      first: picker.options[0]?.textContent,
      last: [...picker.options].at(-1)?.textContent,
      groups: [...picker.querySelectorAll("optgroup")].map(
        (group) => group.label,
      ),
    };
  });
  expect(
    grid.value === "plywood-3" &&
      grid.first === "Kein Material" &&
      grid.last === "Materialien bearbeiten …" &&
      grid.groups.at(-1) === "Von Promptline",
    `The material test offers its material as ${JSON.stringify(grid)}.`,
  );
  await page.selectOption('#grid-form [name="material"]', "walnut-3");
  await page.waitForFunction(
    () =>
      document.querySelector("#grid-sheet")?.open &&
      document.querySelector('#grid-form [name="material"]')?.value ===
        "walnut-3",
  );
  await page.selectOption('#grid-form [name="material"]', "::edit");
  await page.waitForSelector(
    '#materials-sheet[open] [data-materials-act="done"]',
  );
  await page.click('#materials-sheet [data-materials-act="done"]');
  await page.waitForSelector("#materials-sheet", { state: "hidden" });
  const tested = await page.evaluate(async () => ({
    open: document.querySelector("#grid-sheet").open,
    test: document.querySelector('#grid-form [name="material"]')?.value,
    drawing: (await window.app.document()).material?.id,
  }));
  expect(
    tested.open && tested.test === "walnut-3" && tested.drawing === "plywood-3",
    `After the library, the material test shows ${JSON.stringify(tested)}.`,
  );
  await page.click('#grid-form [data-grid="cancel"]');
  await page.waitForSelector("#grid-sheet", { state: "hidden" });
  await laserStatus(status);
  await page.evaluate(
    (language) => window.app.setSettings({ language }),
    language,
  );
  await page.waitForFunction(
    (language) => document.documentElement.lang === language,
    language,
  );
}

/**
 * The tools of sizes, as an agent uses them over MCP: an SVG of a bauble with its
 * hanger, sent with a message of the chat, is placed at an outer diameter of 107 mm;
 * measure finds 107 mm and the hanger above it; the group is scaled to 80 mm; its
 * layer takes a red stroke as one step, which one undo takes back. The inspector shows
 * the diameter of the group, and a diameter typed there scales it.
 */
async function sizesSteps(page, app) {
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("Sizes test"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    // Another Promptline holds the port, which only the CI rules out.
    return;
  }
  const cleared = await page.evaluate(async () => {
    const shown = await window.app.document();
    return window.app.edit("Clear for the bauble", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...Object.keys(shown.groups ?? {}).map((id) => ({
        type: "remove-group",
        id,
      })),
    ]);
  });
  expect(!cleared, `The drawing wasn't cleared for the bauble: ${cleared}.`);
  // A bauble of 40 mm round (50, 60) with a hanger on top, in a file of 200 mm.
  const top = 60 - Math.sqrt(40 * 40 - 4 * 4);
  const bauble = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200mm" height="200mm"><path d="M54 ${top} A40 40 0 1 1 46 ${top} L46 ${top - 12} L54 ${top - 12} Z" fill="none" stroke="#000"/></svg>`;
  // The file goes with a message of the chat, which only import_svg reads, with a photo
  // of the bauble for the steps of its guide; the agent of this test doesn't start, and
  // the files are kept all the same.
  await page.setInputFiles('.composer input[name="files"]', [
    {
      name: "Kugel.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(bauble),
    },
    {
      name: "Kugel-Foto.png",
      mimeType: "image/png",
      buffer: noisePng(64, 48, 7),
    },
    {
      name: "Kugel-Faden.png",
      mimeType: "image/png",
      buffer: noisePng(64, 48, 8),
    },
    {
      name: "Kugel-Haken.png",
      mimeType: "image/png",
      buffer: noisePng(64, 48, 9),
    },
  ]);
  await page.click('[data-panel="chat"]');
  const sentBefore = await page.$$eval(
    "#messages .message.user",
    (messages) => messages.length,
  );
  await page.fill('.composer textarea[name="prompt"]', "Place this bauble");
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await page.waitForFunction(
    (before) =>
      !document.body.classList.contains("thinking") &&
      document.querySelectorAll("#messages .message.user").length > before,
    sentBefore,
    { timeout: 20_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  const attachments = path.join(
    await app.evaluate(({ app }) => app.getPath("userData")),
    "agent",
    "attachments",
  );
  const sent = readdirSync(attachments)
    .map((folder) => path.join(attachments, folder, "Kugel.svg"))
    .filter((file) => existsSync(file))
    .at(-1);
  expect(sent, `The chat kept no Kugel.svg in ${attachments}.`);
  const photo = path.join(path.dirname(sent), "Kugel-Foto.png");
  expect(existsSync(photo), `The chat kept no photo beside ${sent}.`);
  // A picture of its own for each step, as the guide wants.
  const thread = path.join(path.dirname(sent), "Kugel-Faden.png");
  const agent = new Client({ name: "e2e-sizes", version: "1.0.0" });
  await agent.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: `Bearer ${allowed.token}` } },
    }),
  );
  const call = async (name, args) => {
    const answer = await agent.callTool({ name, arguments: args });
    expect(!answer.isError, `${name} failed: ${JSON.stringify(answer)}`);
    return JSON.parse(answer.content[0].text);
  };
  const placed = await call("import_svg", { files: [sent], diameter: 107 });
  const group = placed.groups[0];
  const near = (value, expected) => Math.abs(value - expected) < 0.2;
  const measured = await call("measure", { ids: [group], diameter: true });
  const ball = measured.parts[0];
  expect(
    near(ball.diameter, 107) && near(ball.width, 107) && ball.height > 120,
    `measure found ${JSON.stringify(measured)} for the bauble of 107 mm.`,
  );
  const scaled = await call("transform_objects", {
    ids: [group],
    diameter: 80,
  });
  const again = await call("measure", { ids: ["Kugel"], diameter: true });
  expect(
    near(scaled.parts[0].width, 80) && near(again.parts[0].diameter, 80),
    `Scaled to 80 mm, the bauble measures ${JSON.stringify(again)}.`,
  );
  const shown = await page.evaluate(() => window.app.document());
  const layer = shown.layers.find((each) =>
    each.objects.includes(Object.keys(shown.objects)[0]),
  );
  const steps = (await page.evaluate(() => window.app.history())).done.length;
  const restyled = await call("update_object", {
    ids: [layer.name],
    stroke: "#ff0000",
    strokeWidth: 0.2,
  });
  const red = await page.evaluate(() => window.app.document());
  expect(
    restyled.ids.length === layer.objects.length &&
      layer.objects.every(
        (id) =>
          red.objects[id].style.stroke === "#ff0000" &&
          red.objects[id].style.strokeWidth === 0.2,
      ) &&
      (await page.evaluate(() => window.app.history())).done.length ===
        steps + 1,
    `The layer wasn't restyled in one step: ${JSON.stringify(restyled)}`,
  );
  await page.evaluate(() => window.app.undo());
  const back = await page.evaluate(() => window.app.document());
  expect(
    layer.objects.every(
      (id) => back.objects[id].style.stroke === shown.objects[id].style.stroke,
    ),
    "One undo didn't take the stroke of the whole layer back.",
  );
  // The agent reads the file to build on it, all of it, and places it at the size
  // that the file gives, which one undo takes back.
  const read = await call("read_svg", { file: sent });
  expect(
    read.file === "Kugel.svg" &&
      read.markup.length === read.characters &&
      read.next === null &&
      read.drawing !== null &&
      read.size !== null,
    `read_svg read ${JSON.stringify({ ...read, markup: read.markup.length })}.`,
  );
  const objectsBefore = Object.keys(back.objects).length;
  const own = await call("import_svg", { files: [sent], own_size: true });
  expect(
    own.size === null &&
      near(own.boxes[0].width, read.drawing.width) &&
      near(own.boxes[0].height, read.drawing.height),
    `import_svg with own_size placed ${JSON.stringify(own)} for ${JSON.stringify(read.drawing)}.`,
  );
  await page.evaluate(() => window.app.undo());
  expect(
    Object.keys((await page.evaluate(() => window.app.document())).objects)
      .length === objectsBefore,
    "One undo didn't take the bauble at its own size back.",
  );
  // An assembly guide of the bauble, which the chat offers as a PDF on a card: it
  // downloads where the user chooses, and opens in the program of the system.
  const guide = await call("make_assembly_guide", {
    title: "Kugel",
    language: "de",
    time: "10 min",
    difficulty: "easy",
    tools: ["Faden"],
    steps: [
      {
        text: "Leg Teil A vor dich.",
        parts: ["A"],
        pictures: [photo],
        tip: "Glatte Seite oben.",
      },
      {
        text: "Fädle den Faden ein.",
        pictures: [thread],
        warning: "Nicht zu fest ziehen.",
      },
    ],
  });
  expect(
    guide.parts >= 1 && guide.steps === 2 && guide.file.endsWith("Kugel.pdf"),
    `make_assembly_guide made ${JSON.stringify(guide)}.`,
  );
  // The guide lies in the app's data, not in a temporary folder that the system
  // empties, so the chat of the project still offers it after a restart.
  const userData = await app.evaluate(({ app }) => app.getPath("userData"));
  const inData = (file) =>
    path
      .relative(path.join(userData, "chat-files"), file)
      .split(path.sep)
      .slice(0, 1)
      .join();
  expect(
    inData(guide.file) === "guides",
    `The guide lies at ${guide.file}, not in ${userData}.`,
  );
  await page.click('[data-panel="chat"]');
  const card = page.locator("#messages .download").last();
  await card.waitFor({ timeout: 10_000 });
  const cardText = await card.textContent();
  expect(
    /Kugel\.pdf/.test(cardText) && /PDF · \d/.test(cardText),
    `The card of the guide reads "${cardText}".`,
  );
  const guideTarget = await app.evaluate(({ dialog, shell }) => {
    const target = process
      .getBuiltinModule("node:path")
      .join(
        process.getBuiltinModule("node:os").tmpdir(),
        `promptline-e2e-guide-${process.pid}.pdf`,
      );
    dialog.showSaveDialog = async (options) => {
      globalThis.e2eSaveAsked = options;
      return { canceled: false, filePath: target };
    };
    shell.openPath = async (file) => {
      globalThis.e2eOpened = file;
      return "";
    };
    return target;
  });
  await card.locator(".download-save").click();
  await card
    .locator('.download-save[data-done="saved"]')
    .waitFor({ timeout: 10_000 });
  const guidePdf = await app.evaluate((_electron, file) => {
    const fs = process.getBuiltinModule("node:fs");
    const bytes = fs.readFileSync(file);
    fs.rmSync(file);
    return {
      head: bytes.subarray(0, 5).toString(),
      size: bytes.length,
      asked: globalThis.e2eSaveAsked?.defaultPath,
    };
  }, guideTarget);
  expect(
    guidePdf.head === "%PDF-" &&
      guidePdf.size > 5_000 &&
      guidePdf.asked === "Kugel.pdf",
    `The guide downloaded as ${JSON.stringify(guidePdf)}.`,
  );
  await card.locator(".download-open").click();
  let opened;
  for (let tries = 0; tries < 50 && opened === undefined; tries += 1) {
    opened = await app.evaluate(() => globalThis.e2eOpened);
    if (opened === undefined) {
      await new Promise((done) => setTimeout(done, 100));
    }
  }
  expect(
    typeof opened === "string" && opened === guide.file,
    `Open opened ${opened}, not the guide ${guide.file}.`,
  );
  await phoneGuideSteps(page, app);
  // The guide made again: a second card of the same name, each telling when it was
  // made, so that the newest is plain.
  const againGuide = await call("make_assembly_guide", {
    title: "Kugel",
    language: "de",
    time: "10 min",
    difficulty: "easy",
    tools: ["Faden"],
    steps: [{ text: "Leg Teil A vor dich.", parts: ["A"], pictures: [photo] }],
  });
  expect(
    againGuide.file?.endsWith("Kugel.pdf") && againGuide.file !== guide.file,
    `make_assembly_guide made again ${JSON.stringify(againGuide)}.`,
  );
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("#messages > .message.download")].filter(
        (card) =>
          card.querySelector(".download-name")?.textContent === "Kugel.pdf",
      ).length >= 2,
    null,
    { timeout: 10_000 },
  );
  // The cards of the guides, not that of a file exported earlier in the chat.
  const dated = await page.evaluate(() =>
    [...document.querySelectorAll("#messages > .message.download")]
      .filter(
        (card) =>
          card.querySelector(".download-name")?.textContent === "Kugel.pdf",
      )
      .map((card) => ({
        made: Number(card.dataset.made),
        size: card.querySelector(".download-size")?.textContent,
      })),
  );
  expect(
    dated.length >= 2 &&
      dated.every(
        (each) =>
          each.made > 0 &&
          /^PDF · \d.* · \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}$/.test(each.size),
      ) &&
      dated.at(-1).made >= dated.at(-2).made,
    `The cards of the guides read ${JSON.stringify(dated)}.`,
  );
  await guideEditSteps(page, call, guide);
  // Engraved on both sides, the bauble's guide starts with the step that turns its
  // blank over, with a picture of its own; one side again, the drawing is as it was.
  const plain = await page.evaluate(async () =>
    JSON.stringify(await window.app.document()),
  );
  const turning = await call("set_plate_back", { plate: 1 });
  expect(
    turning.back === 2 && turning.blank !== null,
    `set_plate_back on the bauble made ${JSON.stringify(turning)}.`,
  );
  const turned = await call("make_assembly_guide", {
    title: "Kugel beidseitig",
    language: "de",
    steps: [
      {
        text: "Häng die Kugel auf.",
        pictures: [path.join(path.dirname(sent), "Kugel-Haken.png")],
      },
    ],
  });
  expect(
    turned.turns === 1 && turned.steps === 2,
    `The guide of the bauble on both sides made ${JSON.stringify(turned)}.`,
  );
  await call("set_plate_back", { plate: 1, remove: true });
  await page.evaluate(() => window.app.undo());
  await page.evaluate(() => window.app.undo());
  const plainAgain = await page.evaluate(async () =>
    JSON.stringify(await window.app.document()),
  );
  expect(
    plainAgain === plain,
    "Undo didn't bring the bauble back from both sides.",
  );
  await agent.close();
  // The inspector shows the diameter of the selected group, and takes one typed.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "select-all",
    ),
  );
  await page.click('[data-panel="inspector"]');
  const field = '#panel-inspector input[name="roundDiameter"]';
  await page.waitForSelector(field, { timeout: 5_000 });
  const typed = (selector) =>
    Number(document.querySelector(selector)?.value.replace(",", "."));
  const shownDiameter = await page.evaluate(typed, field);
  expect(
    near(shownDiameter, 80),
    `The inspector shows Ø ${shownDiameter} for the bauble of 80 mm.`,
  );
  await page.fill(field, "90");
  await page.press(field, "Enter");
  await page.waitForFunction(
    (selector) =>
      Math.abs(
        Number(document.querySelector(selector)?.value.replace(",", ".")) - 90,
      ) < 0.2,
    field,
    { timeout: 5_000 },
  );
}

/**
 * A project of xTool Creative Space, made by hand as its file of JSON: a part to cut,
 * a line to score and a picture to engrave, each with the values of its laser, as
 * xTool Creative Space writes them. With component, also a component "Propeller" of
 * two blades to cut, relative to it at 120, 10, and a model of 3D, which Promptline
 * leaves out and names.
 */
function xcsProject(component = false) {
  const map = (value) => ({ dataType: "Map", value });
  const place = { angle: 0, scale: { x: 1, y: 1 }, skew: { x: 0, y: 0 } };
  const path = (id, dPath) => ({
    ...place,
    id,
    type: "PATH",
    offsetX: 10,
    offsetY: 10,
    dPath,
    layerTag: "#ff7f56",
    layerColor: "#ff7f56",
  });
  const setting = (type, power, speed) => ({
    processingType: type,
    data: {
      [type]: {
        materialType: "customize",
        planType: "official",
        parameter: {
          customize: { power, speed, repeat: 1, processHead: "LASER" },
          official: { power: 1, speed: 1, repeat: 1, processHead: "LASER" },
        },
      },
    },
  });
  const picture = noisePng(64, 48, 3).toString("base64");
  const blade = (id, offsetY) => ({
    ...path(id, "M0 0 L20 0 L20 6 Z"),
    offsetX: 0,
    offsetY,
  });
  const more = component
    ? [
        {
          ...place,
          id: "propeller",
          type: "COMPONENT",
          name: "Propeller",
          offsetX: 120,
          offsetY: 10,
          layerTag: "#ff7f56",
          layerColor: "#ff7f56",
          childrenJSON: [blade("blade-1", 0), blade("blade-2", 12)],
        },
        { ...place, id: "model", type: "MODEL_3D", offsetX: 0, offsetY: 0 },
      ]
    : [];
  return Buffer.from(
    JSON.stringify({
      canvasId: "c1",
      extId: "M1Ultra",
      version: "2.7.22",
      canvas: [
        {
          id: "c1",
          title: "{panel}1",
          layerData: { "#ff7f56": { name: "{Orange}", order: 1 } },
          groupData: {},
          extendInfo: { version: "2.13.129" },
          displays: [
            path("cut", "M0 0 L40 0 L40 30 L0 30 Z"),
            path("score", "M5 5 L35 25"),
            {
              ...place,
              id: "picture",
              type: "BITMAP",
              scale: { x: 0.5, y: 0.5 },
              offsetX: 60,
              offsetY: 10,
              width: 32,
              height: 24,
              base64: `data:image/png;base64,${picture}`,
            },
            ...more,
          ],
        },
      ],
      device: {
        id: "M1Ultra",
        data: map([
          [
            "c1",
            {
              mode: "LASER_PLANE",
              data: { LASER_PLANE: { material: 0 } },
              displays: map([
                ["cut", setting("VECTOR_CUTTING", 80, 8)],
                ["score", setting("VECTOR_ENGRAVING", 20, 100)],
                ["picture", setting("BITMAP_ENGRAVING", 30, 200)],
                ...(component
                  ? [["propeller", setting("VECTOR_CUTTING", 80, 8)]]
                  : []),
              ]),
            },
          ],
        ]),
      },
    }),
  );
}

/** The process, power, speed and number of objects of each layer of xcsProject. */
const XCS_LAYERS = [
  ["cut", 80, 8, 1],
  ["score", 20, 100, 1],
  ["engrave-raster", 30, 200, 1],
];

/** The same of xcsProject with its component, whose blades go onto the layer that cuts. */
const XCS_COMPONENT_LAYERS = [
  ["cut", 80, 8, 3],
  ["score", 20, 100, 1],
  ["engrave-raster", 30, 200, 1],
];

/**
 * A PDF as the user brings it: dropped onto the canvas, it comes in true to size on a
 * layer of its colour, which one undo takes back. Sent with a message of the chat,
 * import_pdf, as the agent calls it over MCP, places it true to size, each further
 * page on a plate of its own, and names the text that has no outlines.
 */
async function pdfSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-pdf-"));
  const sign = path.join(folder, "Schild.pdf");
  writeFileSync(sign, sizedPdf());
  const count = () =>
    page.$eval("#canvas", (canvas) => Number(canvas.dataset.objects));
  const objects = await count();
  await dropFile(page, sign);
  await page.waitForFunction(
    (before) =>
      Number(document.querySelector("#canvas").dataset.objects) > before,
    objects,
    { timeout: 20_000 },
  );
  const dropped = await page.evaluate(() =>
    window.app.document().then((shown) => {
      const layer = shown.layers.at(-1);
      const rect = shown.objects[layer.objects[0]];
      return {
        layer: [layer.name, layer.process, layer.objects.length],
        rect: [rect.kind, rect.width, rect.height, rect.style.stroke],
      };
    }),
  );
  // The page of 120 × 80 mm holds a red rectangle of 100 × 50 mm.
  expect(
    JSON.stringify(dropped) ===
      JSON.stringify({
        layer: ["Schild", "none", 1],
        rect: ["rect", 100, 50, "#ff0000"],
      }),
    `Schild.pdf came in as ${JSON.stringify(dropped)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (before) =>
      Number(document.querySelector("#canvas").dataset.objects) === before,
    objects,
  );
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("PDF test"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    // Another Promptline holds the port, which only the CI rules out.
    return;
  }
  await page.setInputFiles('.composer input[name="files"]', [
    {
      name: "Vorlage.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(twoPagesPdf()),
    },
    {
      name: "Text.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(textPdf()),
    },
  ]);
  await page.click('[data-panel="chat"]');
  const sentBefore = await page.$$eval(
    "#messages .message.user",
    (messages) => messages.length,
  );
  await page.fill('.composer textarea[name="prompt"]', "Cut this template");
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await page.waitForFunction(
    (before) =>
      !document.body.classList.contains("thinking") &&
      document.querySelectorAll("#messages .message.user").length > before,
    sentBefore,
    { timeout: 20_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  const attachments = path.join(
    await app.evaluate(({ app }) => app.getPath("userData")),
    "agent",
    "attachments",
  );
  const kept = (name) =>
    readdirSync(attachments)
      .map((each) => path.join(attachments, each, name))
      .filter((file) => existsSync(file))
      .at(-1);
  const template = kept("Vorlage.pdf");
  const text = kept("Text.pdf");
  expect(template && text, `The chat kept no PDFs in ${attachments}.`);
  const agent = new Client({ name: "e2e-pdf", version: "1.0.0" });
  await agent.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: `Bearer ${allowed.token}` } },
    }),
  );
  const call = async (name, args) => {
    const answer = await agent.callTool({ name, arguments: args });
    expect(!answer.isError, `${name} failed: ${JSON.stringify(answer)}`);
    return JSON.parse(answer.content[0].text);
  };
  const before = await page.evaluate(() => window.app.document());
  const steps = (await page.evaluate(() => window.app.history())).done.length;
  // Two pages: a red rectangle of 80 × 30 mm and a blue square of 20 mm, each on a
  // plate, the second a new one.
  const placed = await call("import_pdf", { file: template, own_size: true });
  const after = await page.evaluate(() => window.app.document());
  const sizes = placed.placed.map((each) => [
    each.page,
    each.scale,
    each.box.width,
    each.box.height,
  ]);
  expect(
    placed.pages === 2 &&
      JSON.stringify(sizes) ===
        JSON.stringify([
          [1, 1, 80, 30],
          [2, 1, 20, 20],
        ]) &&
      placed.placed[1].plate === (before.plates ?? 1) + 1 &&
      JSON.stringify(placed.layers.map((each) => each.color)) ===
        JSON.stringify(["#ff0000", "#0000ff"]) &&
      (after.plates ?? 1) === (before.plates ?? 1) + 1 &&
      (await page.evaluate(() => window.app.history())).done.length ===
        steps + 1,
    `import_pdf placed Vorlage.pdf as ${JSON.stringify(placed)}.`,
  );
  // At a size the user asks for, its longer side 160 mm: twice as large.
  const doubled = await call("import_pdf", {
    file: template,
    pages: [1],
    size: 160,
  });
  expect(
    doubled.placed[0].scale === 2 && doubled.placed[0].box.width === 160,
    `import_pdf with a size placed ${JSON.stringify(doubled)}.`,
  );
  const named = await call("import_pdf", { file: text });
  await agent.close();
  expect(
    named.textWithoutOutlines.map((each) => each.text).join() === "Hello" &&
      named.paths === 1,
    `import_pdf placed Text.pdf as ${JSON.stringify(named)}.`,
  );
  // Three undos take all of it back, the plate too.
  for (let at = 0; at < 3; at++) {
    await page.evaluate(() => window.app.undo());
  }
  const back = await page.evaluate(() => window.app.document());
  expect(
    Object.keys(back.objects).length === Object.keys(before.objects).length &&
      (back.plates ?? 1) === (before.plates ?? 1),
    "Three undos didn't take the PDFs of the chat back.",
  );
}

/**
 * A project of xTool Creative Space sent with a message of the chat: the chat takes
 * and keeps it, and import_xs, as the agent calls it over MCP, brings its objects in
 * as one step, on a layer for each process with the values of its laser, its component
 * as a group of its blades where the component puts them, and names the model of 3D
 * that it left out.
 */
async function xcsChatSteps(page, app) {
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("Creative Space test"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    // Another Promptline holds the port, which only the CI rules out.
    return;
  }
  await page.setInputFiles('.composer input[name="files"]', [
    {
      name: "Flieger.xcs",
      mimeType: "application/json",
      buffer: xcsProject(true),
    },
  ]);
  await page.click('[data-panel="chat"]');
  const sentBefore = await page.$$eval(
    "#messages .message.user",
    (messages) => messages.length,
  );
  await page.fill(
    '.composer textarea[name="prompt"]',
    "Open this old project of xTool Creative Space",
  );
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await page.waitForFunction(
    (before) =>
      !document.body.classList.contains("thinking") &&
      document.querySelectorAll("#messages .message.user").length > before,
    sentBefore,
    { timeout: 20_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  const attachments = path.join(
    await app.evaluate(({ app }) => app.getPath("userData")),
    "agent",
    "attachments",
  );
  const sent = readdirSync(attachments)
    .map((folder) => path.join(attachments, folder, "Flieger.xcs"))
    .filter((file) => existsSync(file))
    .at(-1);
  expect(sent, `The chat kept no Flieger.xcs in ${attachments}.`);
  const agent = new Client({ name: "e2e-xcs", version: "1.0.0" });
  await agent.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: `Bearer ${allowed.token}` } },
    }),
  );
  const before = await page.evaluate(() => window.app.document());
  const answer = await agent.callTool({
    name: "import_xs",
    arguments: { file: sent },
  });
  await agent.close();
  expect(!answer.isError, `import_xs failed: ${JSON.stringify(answer)}`);
  const imported = JSON.parse(answer.content[0].text);
  // The model of 3D stays out, and the answer names it for the user.
  expect(
    imported.objects === 5 &&
      imported.layers.length === 3 &&
      JSON.stringify(imported.skipped) === JSON.stringify(["MODEL_3D"]),
    `import_xs brought ${JSON.stringify(imported)} of Flieger.xcs.`,
  );
  const after = await page.evaluate(() => window.app.document());
  const added = after.layers.filter((layer) =>
    imported.layers.includes(layer.id),
  );
  const layers = added.map((layer) => [
    layer.process,
    layer.laser?.power,
    layer.laser?.speed,
    layer.objects.length,
  ]);
  // On top of the drawing that is there, each layer named after the project.
  expect(
    Object.keys(before.objects).length > 0 &&
      JSON.stringify(layers) === JSON.stringify(XCS_COMPONENT_LAYERS) &&
      added.every((layer) => layer.name.startsWith("Flieger – ")),
    `Flieger.xcs came in on the layers ${JSON.stringify(added.map((layer) => layer.name))} with ${JSON.stringify(layers)}.`,
  );
  // The component is a group of its two blades, each where the component puts it.
  const propeller = Object.values(after.groups ?? {}).find(
    (group) => group.name === "Propeller" && !before.groups?.[group.id],
  );
  const blades = Object.values(after.objects)
    .filter((object) => propeller && object.group === propeller.id)
    .map((object) => object.d?.split(" L")[0])
    .sort();
  expect(
    JSON.stringify(blades) === JSON.stringify(["M 120 10", "M 120 22"]),
    `The component of Flieger.xcs came in as ${JSON.stringify(propeller)} with the blades ${JSON.stringify(blades)}.`,
  );
  // The layers and the group of the project go again, so that the steps after begin as before.
  const refused = await page.evaluate(
    ([ids, group]) =>
      window.app.document().then((shown) =>
        window.app.edit("Without Flieger", [
          ...shown.layers
            .filter((layer) => ids.includes(layer.id))
            .flatMap((layer) => layer.objects)
            .map((id) => ({ type: "remove-object", id })),
          { type: "remove-group", id: group },
          ...ids.map((id) => ({ type: "remove-layer", id })),
        ]),
      ),
    [imported.layers, propeller.id],
  );
  expect(!refused, `The layers of Flieger.xcs didn't go: ${refused}.`);
}

/**
 * WebP wherever PNG and JPEG go: a sticker of WebP sent with a message of the chat is
 * kept as the JPEG or PNG that the window makes of it, which show_pictures shows the
 * agent and add_picture, as the agent calls it over MCP, places on the canvas; a badge
 * of WebP with a clear background, imported as a user does, comes in as a PNG.
 */
async function webpSteps(page, app) {
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("WebP test"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    // Another Promptline holds the port, which only the CI rules out.
    return;
  }
  // Made by Chromium as a user's browser saves them: an opaque sticker, lossy, and a
  // badge with a clear background.
  const [sticker, badge] = await page.evaluate(() =>
    [
      ["#d05a3c", 0.8],
      ["transparent", 1],
    ].map(([ground, quality]) => {
      const paper = document.createElement("canvas");
      paper.width = 96;
      paper.height = 64;
      const pen = paper.getContext("2d");
      pen.fillStyle = ground;
      pen.fillRect(0, 0, 96, 64);
      pen.fillStyle = "#1f3f8f";
      pen.beginPath();
      pen.arc(48, 32, 24, 0, Math.PI * 2);
      pen.fill();
      return paper.toDataURL("image/webp", quality).split(",")[1];
    }),
  );
  const webp = (base64) => Buffer.from(base64, "base64");
  expect(
    [sticker, badge].every(
      (each) =>
        webp(each).subarray(0, 4).toString("latin1") === "RIFF" &&
        webp(each).subarray(8, 12).toString("latin1") === "WEBP",
    ),
    "The window made no WebP to send.",
  );
  await page.setInputFiles('.composer input[name="files"]', [
    { name: "Sticker.webp", mimeType: "image/webp", buffer: webp(sticker) },
  ]);
  await page.click('[data-panel="chat"]');
  const sentBefore = await page.$$eval(
    "#messages .message.user",
    (messages) => messages.length,
  );
  await page.fill(
    '.composer textarea[name="prompt"]',
    "Place this sticker on the board",
  );
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await page.waitForFunction(
    (before) =>
      !document.body.classList.contains("thinking") &&
      document.querySelectorAll("#messages .message.user").length > before,
    sentBefore,
    { timeout: 20_000 },
  );
  await page.evaluate(() => document.activeElement?.blur());
  // The chat kept it as a JPEG or a PNG by its bytes, no longer a WebP.
  const attachments = path.join(
    await app.evaluate(({ app }) => app.getPath("userData")),
    "agent",
    "attachments",
  );
  const sent = readdirSync(attachments)
    .flatMap((folder) =>
      ["Sticker.jpg", "Sticker.png"].map((name) =>
        path.join(attachments, folder, name),
      ),
    )
    .filter((file) => existsSync(file))
    .at(-1);
  expect(
    sent,
    `The chat kept no Sticker.jpg or Sticker.png in ${attachments}.`,
  );
  const kept = readFileSync(sent);
  expect(
    sent.endsWith(".jpg")
      ? kept[0] === 0xff && kept[1] === 0xd8
      : kept.subarray(1, 4).toString("latin1") === "PNG",
    `${sent} begins with ${kept.subarray(0, 12).toString("hex")}.`,
  );
  const agent = new Client({ name: "e2e-webp", version: "1.0.0" });
  await agent.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: `Bearer ${allowed.token}` } },
    }),
  );
  try {
    // The agent sees it, small, as it sees a PNG.
    const shown = await agent.callTool({
      name: "show_pictures",
      arguments: { files: [sent] },
    });
    expect(
      !shown.isError &&
        shown.content.filter((each) => each.type === "image").length === 1,
      `show_pictures answered ${JSON.stringify(shown).slice(0, 400)}.`,
    );
    const objects = await page.evaluate(
      () => document.querySelector("#canvas").dataset.objects,
    );
    const answer = await agent.callTool({
      name: "add_picture",
      arguments: { file: sent, x: 20, y: 20, width: 30 },
    });
    expect(!answer.isError, `add_picture failed: ${JSON.stringify(answer)}`);
    const placed = JSON.parse(answer.content[0].text);
    // The canvas draws it, a picture of PNG or JPEG named after the sticker.
    await page.waitForFunction(
      (n) =>
        document.querySelector("#canvas").dataset.objects ===
        String(Number(n) + 1),
      objects,
      { timeout: 5_000 },
    );
    const picture = (await page.evaluate(() => window.app.document())).objects[
      placed.id
    ];
    expect(
      picture?.kind === "image" &&
        picture.name === "Sticker" &&
        /^data:image\/(jpeg|png);base64,/.test(picture.src) &&
        Math.round(placed.width) === 30,
      `add_picture placed ${JSON.stringify({ ...picture, src: picture?.src.slice(0, 30) })}.`,
    );
    // The sticker goes again, so that the steps after begin as before.
    const refused = await page.evaluate(
      ([id, layer]) =>
        window.app.edit("Without the sticker", [
          { type: "remove-object", id },
          { type: "remove-layer", id: layer },
        ]),
      [placed.id, placed.layer],
    );
    expect(!refused, `The sticker didn't go: ${refused}.`);
  } finally {
    await agent.close();
  }
  // A badge of WebP imported as a user does it comes in as a PNG, on a layer of raster
  // engraving named after it, which undo takes back.
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-webp-"));
  const badgeFile = path.join(folder, "Badge.webp");
  writeFileSync(badgeFile, webp(badge));
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [chosen],
    });
  }, badgeFile);
  const objects = await page.evaluate(
    () => document.querySelector("#canvas").dataset.objects,
  );
  await page.evaluate(() => window.app.project("import"));
  await page.waitForFunction(
    (n) =>
      document.querySelector("#canvas").dataset.objects ===
      String(Number(n) + 1),
    objects,
    { timeout: 10_000 },
  );
  const withBadge = await page.evaluate(() => window.app.document());
  const top = withBadge.layers.at(-1);
  const imported = withBadge.objects[top?.objects[0]];
  expect(
    top?.name === "Badge" &&
      top.process === "engrave-raster" &&
      imported?.kind === "image" &&
      imported.src.startsWith("data:image/png;base64,"),
    `Badge.webp came in on ${top?.name} (${top?.process}) as ${imported?.src?.slice(0, 30)}.`,
  );
  await page.evaluate(() => window.app.undo());
  await page.waitForFunction(
    (n) => document.querySelector("#canvas").dataset.objects === n,
    objects,
    { timeout: 5_000 },
  );
  rmSync(folder, { recursive: true, force: true });
}

/**
 * Editing as a user does it, with the right click and the menu of the canvas: a star
 * with a star-shaped hole, and a speck beside it as tracing leaves one; a right click
 * in the hole fills that hole, which undo takes back; one on the speck removes the
 * speck alone; Fill Holes fills what is left.
 */
async function editSteps(page, app) {
  await recordMenus(app);
  const command = (name) =>
    app.evaluate(
      ({ BrowserWindow }, name) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send(
          "menu-command",
          name,
        ),
      name,
    );
  /** A star of five points about a centre; the other way round for a hole. */
  const star = (x, y, outer, inner, back) => {
    const points = Array.from({ length: 10 }, (_, at) => {
      const angle = ((at * 36 - 90) * Math.PI) / 180;
      const radius = at % 2 === 0 ? outer : inner;
      return `${(x + radius * Math.cos(angle)).toFixed(3)} ${(y + radius * Math.sin(angle)).toFixed(3)}`;
    });
    return `M${(back ? points.reverse() : points).join(" L")} Z`;
  };
  const d = `${star(100, 100, 40, 16, false)} ${star(100, 100, 20, 8, true)} M160 60 H162 V62 H160 Z`;
  const refused = await page.evaluate(async (d) => {
    const shown = await window.app.document();
    return window.app.edit("A star with a hole", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "star-ring",
          kind: "path",
          name: "Sample star",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d,
        },
      },
    ]);
  }, d);
  expect(!refused, `The star with a hole was refused: ${refused}.`);
  const parts = async () =>
    (
      (await page.evaluate(() => window.app.document())).objects["star-ring"]
        ?.d ?? ""
    ).match(/M/gi)?.length ?? 0;
  const partsBecome = async (count, what) => {
    let now = await parts();
    for (let tries = 0; tries < 50 && now !== count; tries += 1) {
      await page.waitForTimeout(100);
      now = await parts();
    }
    expect(
      now === count,
      `${what} left ${now} parts of the star, not ${count}.`,
    );
  };
  await command("select-all");
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.selected === "star-ring",
    null,
    { timeout: 5_000 },
  );
  await command("zoom-selection");
  await page.waitForTimeout(500);
  /** Where a point of the artboard is on the page, as the canvas shows it now. */
  const onPage = async (x, y) => {
    const box = await page.locator("#canvas").boundingBox();
    const [scale, left, top] = (
      await page.evaluate(() => document.querySelector("#canvas").dataset.view)
    )
      .split(",")
      .map(Number);
    return [box.x + left + x * scale, box.y + top + y * scale];
  };
  /** The labels of the menu that a right click at a point of the artboard opens. */
  const rightClick = async (x, y) => {
    const before = await app.evaluate(() => globalThis.recordedMenus.length);
    const [left, top] = await onPage(x, y);
    await page.mouse.click(left, top, { button: "right" });
    for (
      let tries = 0;
      tries < 50 &&
      (await app.evaluate(() => globalThis.recordedMenus.length)) === before;
      tries += 1
    ) {
      await page.waitForTimeout(100);
    }
    return app.evaluate(() =>
      (globalThis.recordedMenus.at(-1) ?? []).map((item) => item.label ?? "—"),
    );
  };
  const choose = (label) =>
    app.evaluate(
      (_electron, label) =>
        globalThis.recordedMenus
          .at(-1)
          .find((item) => item.label === label)
          .click(),
      label,
    );
  let labels = await rightClick(100, 100);
  expect(
    ["Fill This Hole", "Fill Holes", "Remove This Part"].every((label) =>
      labels.includes(label),
    ),
    `A right click in the hole of the star offers ${labels.join(", ")}.`,
  );
  await choose("Fill This Hole");
  await partsBecome(2, "Fill This Hole");
  await page.evaluate(() => window.app.undo());
  await partsBecome(3, "Undo of Fill This Hole");
  // On the solid part of the star, no hole is there to fill alone.
  labels = await rightClick(100, 70);
  expect(
    !labels.includes("Fill This Hole") && labels.includes("Fill Holes"),
    `A right click on the star itself offers ${labels.join(", ")}.`,
  );
  labels = await rightClick(161, 61);
  expect(
    labels.includes("Remove This Part"),
    `A right click on the speck offers ${labels.join(", ")}.`,
  );
  await choose("Remove This Part");
  await partsBecome(2, "Remove This Part");
  await command("fill-holes");
  await partsBecome(1, "Fill Holes");
  await checkpointSteps(page, command);
  await layerSteps(page);
}

/**
 * A checkpoint, as the user keeps one in the history panel: the star is kept, then
 * deleted; a click on the checkpoint brings it back as one step, which undo takes back.
 */
async function checkpointSteps(page, command) {
  await page.click('[data-panel="history"]');
  await page.click("#keep-checkpoint");
  await page.waitForSelector(
    '#history .checkpoint [data-checkpoint="Checkpoint 1"]',
    { timeout: 5_000 },
  );
  await command("select-all");
  await command("delete");
  const star = () =>
    page.evaluate(
      async () =>
        (await window.app.document()).objects["star-ring"] !== undefined,
    );
  const starBecomes = async (there, what) => {
    let now = await star();
    for (let tries = 0; tries < 50 && now !== there; tries += 1) {
      await page.waitForTimeout(100);
      now = await star();
    }
    expect(now === there, `${what} left the star ${now ? "there" : "gone"}.`);
  };
  await starBecomes(false, "Delete");
  await page.click('#history [data-checkpoint="Checkpoint 1"]');
  await starBecomes(true, "The checkpoint");
  // The newest step of the list goes back to the checkpoint.
  await page.waitForFunction(
    () =>
      document.querySelector('#history .step[aria-current="step"] .label')
        ?.textContent === "Back to Checkpoint 1",
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => window.app.undo());
  await starBecomes(false, "Undo of the checkpoint");
  await page.evaluate(() => window.app.redo());
  await starBecomes(true, "Redo of the checkpoint");
}

/**
 * Layers that go: one added in the panel goes again by its bin; one that an agent made
 * goes by itself once the agent removes its last object, which undo brings back; and
 * remove_layer moves the objects of a layer onto the one below.
 */
async function layerSteps(page) {
  const layers = () =>
    page.evaluate(async () =>
      (await window.app.document()).layers.map((layer) => ({
        id: layer.id,
        name: layer.name,
        objects: layer.objects.length,
      })),
    );
  const layersBecome = async (count, what) => {
    let now = await layers();
    for (let tries = 0; tries < 50 && now.length !== count; tries += 1) {
      await page.waitForTimeout(100);
      now = await layers();
    }
    expect(
      now.length === count,
      `${what} left the layers ${JSON.stringify(now)}, not ${count}.`,
    );
    return now;
  };
  await page.click('[data-panel="layers"]');
  const start = await layers();
  await page.click("#add-layer");
  const added = (await layersBecome(start.length + 1, "Add Layer")).at(-1);
  await page.click(`#layers li[data-layer="${added.id}"] [data-act="remove"]`);
  await layersBecome(start.length, "The bin of the new layer");
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("End-to-end layers"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    return;
  }
  const client = new Client({ name: "e2e-layers", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: `Bearer ${allowed.token}` } },
    }),
  );
  try {
    const call = async (name, args) => {
      const result = await client.callTool({ name, arguments: args });
      const said = result.content?.[0]?.text ?? "";
      expect(!result.isError, `${name} failed: ${said}`);
      return JSON.parse(said);
    };
    const { id: layer } = await call("add_layer", {
      name: "Probe layer",
      process: "engrave-vector",
    });
    const { id: shape } = await call("add_shape", {
      kind: "rect",
      x: 10,
      y: 10,
      width: 20,
      height: 10,
      layer,
    });
    await layersBecome(start.length + 1, "add_layer");
    await call("remove_objects", { ids: [shape] });
    await layersBecome(start.length, "Removing the last object of its layer");
    await page.evaluate(() => window.app.undo());
    const back = await layersBecome(start.length + 1, "Undo");
    expect(
      back.at(-1)?.objects === 1,
      `Undo brought back ${JSON.stringify(back.at(-1))}.`,
    );
    const below = back.at(-2);
    const removed = await call("remove_layer", {
      id: "Probe layer",
      objects: "move",
    });
    const after = await layersBecome(start.length, "remove_layer");
    expect(
      removed.to === below.id && after.at(-1)?.objects === below.objects + 1,
      `remove_layer gave ${JSON.stringify(removed)} and left ${JSON.stringify(after)}.`,
    );
  } finally {
    await client.close();
  }
}

/**
 * A nesting that takes a while, as the user watches it: the chat's nest_objects lays
 * twenty parts by the degree beside the main process, and the window shows the ways
 * that it tries while it searches, counted and with the best rest, and stays
 * responsive; the one step comes at the end. The window's own Nest, with Turn parts
 * ticked and ended with Escape, moves nothing, and the box stays ticked.
 */
async function nestLiveSteps(page, app) {
  const started = Date.now();
  const refused = await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer =
      shown.layers.find((each) => each.visible && !each.locked) ??
      shown.layers[0];
    const ell = (width, height, bar) =>
      `M0 0 L${width} 0 L${width} ${bar} L${bar} ${bar} L${bar} ${height} L0 ${height} Z`;
    const rectangle = (width, height) =>
      `M0 0 L${width} 0 L${width} ${height} L0 ${height} Z`;
    return window.app.edit("Parts to nest", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
      ...Array.from({ length: 20 }, (_, at) => ({
        type: "add-object",
        layer: layer.id,
        index: at,
        object: {
          id: `live-${at}`,
          kind: "path",
          name: `Sample ${at + 1}`,
          d:
            at % 2 ? ell(30 + at, 25 + at, 8) : rectangle(25 + 2 * at, 12 + at),
          transform: [1, 0, 0, 1, 3000 + at * 100, 3000],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
        },
      })),
    ]);
  });
  expect(!refused, `The parts to nest were refused: ${refused}.`);
  const ids = Array.from({ length: 20 }, (_, at) => `live-${at}`);
  await page.evaluate(async () => {
    globalThis.liveLooks = [];
    // A look comes as what it changes in the document that the window has.
    const base = (await window.app.document()).objects;
    const objectsOf = (look) => {
      if (look.document) {
        return look.document.objects;
      }
      const objects = { ...base, ...Object.fromEntries(look.patch.objects) };
      for (const id of look.patch.removed) {
        delete objects[id];
      }
      return objects;
    };
    window.app.onNestProgress((look) =>
      globalThis.liveLooks.push(
        look?.kind === "nesting"
          ? {
              tries: look.tries,
              of: look.of ?? 0,
              window: look.window === true,
              at: performance.now(),
              detail: document.querySelector("#nest-look .try")?.textContent,
              stop: !document.querySelector("#nest-look .nest-stop")?.hidden,
              laid: Object.values(objectsOf(look)).filter(
                (object) => object.transform[4] < 2000,
              ).length,
            }
          : null,
      ),
    );
  });
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("Live nesting"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url !== null) {
    const client = new Client({ name: "e2e-live-nest", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: {
          headers: { authorization: `Bearer ${allowed.token}` },
        },
      }),
    );
    const asked = Date.now();
    const call = client.callTool({
      name: "nest_objects",
      arguments: { ids, turn: true },
    });
    await page.waitForFunction(
      () => globalThis.liveLooks.some((look) => look?.tries > 0),
      null,
      { timeout: 60_000 },
    );
    const firstSeen = Date.now() - asked;
    // While it searches, the window gets its answers at once, and the drawing is as
    // it was: the ways are previews, not steps.
    const before = Date.now();
    const unmoved = await page.evaluate(async (ids) => {
      const shown = await window.app.document();
      return ids.filter((id) => shown.objects[id].transform[4] >= 2000).length;
    }, ids);
    const answered = Date.now() - before;
    const searching = await page.evaluate(
      () => globalThis.liveLooks.at(-1) !== null,
    );
    const nested = await call;
    const took = Date.now() - asked;
    await client.close();
    expect(!nested.isError, `nest_objects failed: ${JSON.stringify(nested)}`);
    const made = JSON.parse(nested.content[0].text);
    await page.waitForFunction(() => globalThis.liveLooks.at(-1) === null);
    const looks = await page.evaluate(() => globalThis.liveLooks);
    const ways = looks.filter((look) => look && look.tries > 0);
    expect(
      ways.length >= 2 &&
        ways.every(
          (look, at) =>
            !look.window &&
            look.stop &&
            look.of >= look.tries &&
            look.laid > 0 &&
            /\d+ (of|von) \d+/.test(look.detail ?? "") &&
            (at === 0 || look.tries > (ways[at - 1]?.tries ?? 0)),
        ),
      `The window didn't follow the ways of the nesting: ${JSON.stringify(looks)}`,
    );
    expect(
      firstSeen < took - 200,
      `The first way showed only at the end: after ${firstSeen} of ${took} ms.`,
    );
    expect(
      !searching || (unmoved === 20 && answered < 1500),
      `While nesting, the window waited ${answered} ms and saw ${unmoved} parts unmoved.`,
    );
    const laid = await page.evaluate(async (ids) => {
      const shown = await window.app.document();
      return ids.filter((id) => shown.objects[id].transform[4] < 2000).length;
    }, ids);
    expect(
      made.left === 0 &&
        made.parts.length === 20 &&
        made.parts.every((part) => part.plate >= 1 && part.degrees >= 0) &&
        made.remnant?.percent > 0 &&
        laid === 20,
      `nest_objects laid ${JSON.stringify(made)}, ${laid} on the plates.`,
    );
    console.log(
      `Live nesting: ${ways.length} ways shown, the first after ${firstSeen} ms of ${took} ms; the window answered in ${answered} ms.`,
    );
    await page.evaluate(() => window.app.undo());
  }
  // The window's own Nest, as the user goes: all selected, Turn parts ticked, Nest,
  // then Escape: the parts stay where they were, and the box stays ticked.
  await page.evaluate(() => {
    globalThis.liveLooks = [];
  });
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "select-all",
    ),
  );
  await page.waitForFunction(
    () =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === 20,
  );
  await page.click('[data-panel="inspector"]');
  const turnBox = '#panel-inspector input[data-act="nest:turn"]';
  await page.click(turnBox);
  await page.click('#panel-inspector [data-act="nest"]');
  await page.waitForFunction(
    () => globalThis.liveLooks.some((look) => look?.tries > 0),
    null,
    { timeout: 60_000 },
  );
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => globalThis.liveLooks.at(-1) === null, null, {
    timeout: 10_000,
  });
  const kept = await page.evaluate(
    async ({ ids, turnBox }) => {
      const shown = await window.app.document();
      return {
        unmoved: ids.filter((id) => shown.objects[id].transform[4] >= 2000)
          .length,
        bar: document.querySelector("#nest-look")?.hidden,
        window: globalThis.liveLooks.some((look) => look?.window),
        ticked: document.querySelector(turnBox)?.checked,
      };
    },
    { ids, turnBox },
  );
  expect(
    kept.unmoved === 20 && kept.bar === true && kept.window && kept.ticked,
    `Escape didn't end the nesting of the window: ${JSON.stringify(kept)}`,
  );
  console.log(`Live nesting checked in ${Date.now() - started} ms.`);
}

/**
 * Opens the page of the phone in a window of its own, paired by the code of the sheet
 * of the window, which it leaves open; the window of the page, or null where the
 * phone goes untested.
 */
async function pairPhone(page, app, size = { width: 390, height: 844 }) {
  if (!(process.env.CI || process.env.PROMPTLINE_PHONE_HOST === "127.0.0.1")) {
    return null;
  }
  await page.click('#titlebar [data-command="phone"]');
  await page.waitForSelector('#phone-sheet[open] #phone-form input[name="on"]');
  if (!(await page.evaluate(() => window.app.phone.status())).on) {
    await page.click('#phone-form input[name="on"]');
  }
  await page.waitForSelector("#phone-form .phone-qr", { timeout: 10_000 });
  const status = await page.evaluate(() => window.app.phone.status());
  const [phone] = await Promise.all([
    app.waitForEvent("window"),
    app.evaluate(
      ({ BrowserWindow }, { address, size }) => {
        const window = new BrowserWindow(size);
        void window.loadURL(address);
      },
      { address: `http://127.0.0.1:${status.port}/#${status.code}`, size },
    ),
  ]);
  await phone.waitForSelector('.link[data-state="on"]', { timeout: 10_000 });
  return phone;
}

/**
 * Closes the page of the phone, forgets each phone of the list, one at a time as the
 * list is drawn anew after each, turns the server off and closes the sheet.
 */
async function unpairPhone(page, phone) {
  await phone.close();
  const removes = page.locator("#phone-form .phone-remove");
  for (let left = await removes.count(); left > 0; left -= 1) {
    await removes.first().click();
    await page.waitForFunction(
      (count) =>
        document.querySelectorAll("#phone-form .phone-remove").length < count,
      left,
      { timeout: 5_000 },
    );
  }
  await page.click('#phone-form input[name="on"]');
  await page.waitForFunction(
    async () => !(await window.app.phone.status()).on,
    null,
    { timeout: 5_000 },
  );
  await page.click('#phone-sheet .phone-done [type="submit"]');
  await page.waitForSelector("#phone-sheet", { state: "hidden" });
}

/**
 * New pictures in the chat, as a user gets them: a stand-in for Codex makes three,
 * which the agent sees small and the slideshow of the window shows; the arrow keys,
 * a digit and a thumbnail go through them, and Use This One sends the choice to a
 * stand-in for Claude Code, which says what it heard. A paired phone shows them small
 * and numbered, one whole on a tap with the others a step away, and chooses another.
 */
async function chatPictureSteps(page, app) {
  const allowed = await page.evaluate(() =>
    window.app.allowMcpClient("Probe pictures"),
  );
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url === null) {
    console.log(
      "The pictures of the chat go untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  // Three pictures that the stand-in for Codex says it made, numbered in colours, one
  // for each draft, which it makes side by side.
  const home = mkdtempSync(path.join(tmpdir(), "promptline-fake-codex-"));
  const pictures = await page.evaluate(() =>
    ["#d05a3c", "#3c8ad0", "#5ab04a"].map((color, at) => {
      const paper = document.createElement("canvas");
      paper.width = 96;
      paper.height = 64;
      const pen = paper.getContext("2d");
      pen.fillStyle = color;
      pen.fillRect(0, 0, 96, 64);
      pen.fillStyle = "#ffffff";
      pen.font = "bold 40px sans-serif";
      pen.fillText(String(at + 1), 36, 46);
      return paper.toDataURL("image/png").split(",")[1];
    }),
  );
  pictures.forEach((png, at) => {
    const made = path.join(home, "generated_images", `e2e-pictures-${at + 1}`);
    mkdirSync(made, { recursive: true });
    writeFileSync(path.join(made, "picture.png"), Buffer.from(png, "base64"));
  });
  const script = fileURLToPath(
    new URL("./fixtures/fake-codex.mjs", import.meta.url),
  );
  const fakeCodex = path.join(
    home,
    process.platform === "win32" ? "fake-codex.cmd" : "fake-codex",
  );
  writeFileSync(
    fakeCodex,
    process.platform === "win32"
      ? `@node "${script}" %*\r\n`
      : `#!/bin/sh\nexec node "${script}" "$@"\n`,
  );
  chmodSync(fakeCodex, 0o755);
  const { claudeCommand, chatAgent } = await useEchoAgent(page, home);
  // The app asks for Codex and its home anew for each job.
  const before = await app.evaluate(
    (_electron, use) => {
      const was = {
        codex: process.env.PROMPTLINE_CODEX,
        home: process.env.CODEX_HOME,
      };
      process.env.PROMPTLINE_CODEX = use.codex;
      process.env.CODEX_HOME = use.home;
      return was;
    },
    { codex: fakeCodex, home },
  );
  const client = new Client({ name: "e2e-pictures", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: `Bearer ${allowed.token}` } },
    }),
  );
  try {
    const started = await client.callTool({
      name: "generate_pictures",
      arguments: { prompt: "Three probe badges", count: 3 },
    });
    const { job } = JSON.parse(started.content[0]?.text ?? "{}");
    const waited = await client.callTool({
      name: "wait_for_pictures",
      arguments: { job },
    });
    const files = JSON.parse(
      waited.content.find((each) => each.type === "text")?.text ?? "{}",
    ).files;
    // The agent sees them itself, small, after their paths.
    const seen = waited.content.filter((each) => each.type === "image");
    expect(
      files?.length === 3 &&
        seen.length === 3 &&
        seen.every((each) => each.mimeType === "image/jpeg"),
      `wait_for_pictures answered ${JSON.stringify(waited).slice(0, 400)}.`,
    );
    // The agent places none of them before the user chose one (K4), nor with words
    // that the user didn't write.
    const textOf = (answer) =>
      answer.content.find((each) => each.type === "text")?.text ?? "";
    const early = await client.callTool({
      name: "add_picture",
      arguments: { file: files[1], x: 0, y: 0, width: 20 },
    });
    const invented = await client.callTool({
      name: "add_picture",
      arguments: {
        file: files[1],
        x: 0,
        y: 0,
        width: 20,
        said: "take the second one",
      },
    });
    expect(
      early.isError &&
        /hasn't chosen this picture/.test(textOf(early)) &&
        invented.isError &&
        /didn't write "take the second one"/.test(textOf(invented)),
      `add_picture before the choice answered ${textOf(early)} and ${textOf(invented)}.`,
    );
    // The window shows them as a slideshow, the first whole.
    await page.waitForFunction(
      () => {
        const shows = document.querySelectorAll("#messages .slideshow");
        const show = shows[shows.length - 1];
        const stage = show?.querySelector(".slide");
        return (
          show?.querySelectorAll("[data-slide-to]").length === 3 &&
          stage?.complete &&
          stage.naturalWidth === 96
        );
      },
      null,
      { timeout: 10_000 },
    );
    // The arrow keys, a digit and a thumbnail go through them.
    await page.click('[data-panel="chat"]');
    const slideshow = page.locator("#messages .slideshow").last();
    const index = () =>
      slideshow.evaluate((show) => [
        show.dataset.index,
        show.querySelector(".slide-count")?.textContent,
      ]);
    await slideshow.focus();
    await page.keyboard.press("ArrowRight");
    const stepped = await index();
    await page.keyboard.press("3");
    const typed = await index();
    await page.keyboard.press("ArrowRight");
    const round = await index();
    await slideshow.locator('[data-slide-to="1"]').click();
    const clicked = await index();
    expect(
      JSON.stringify([stepped, typed, round, clicked]) ===
        JSON.stringify([
          ["1", "2 / 3"],
          ["2", "3 / 3"],
          ["0", "1 / 3"],
          ["1", "2 / 3"],
        ]),
      `The slideshow went ${JSON.stringify([stepped, typed, round, clicked])}.`,
    );
    const title = await slideshow.locator(".slide-title").textContent();
    expect(title === "3 drafts – choose one", `The slideshow says "${title}".`);
    // A picture of the slideshow downloads where the user chooses, and the slideshow
    // still asks for a choice.
    const pictureTarget = await app.evaluate(({ dialog }) => {
      const target = process
        .getBuiltinModule("node:path")
        .join(
          process.getBuiltinModule("node:os").tmpdir(),
          `promptline-e2e-picture-${process.pid}`,
        );
      dialog.showSaveDialog = async (options) => {
        globalThis.e2eSaveAsked = options;
        return { canceled: false, filePath: target };
      };
      return target;
    });
    await slideshow.locator('[data-pick="download"]').click();
    await slideshow
      .locator('[data-pick="download"][data-done="saved"]')
      .waitFor({ timeout: 10_000 });
    const pictureSaved = await app.evaluate((_electron, file) => {
      const fs = process.getBuiltinModule("node:fs");
      const size = fs.statSync(file).size;
      fs.rmSync(file);
      return { size, asked: globalThis.e2eSaveAsked?.defaultPath };
    }, pictureTarget);
    expect(
      pictureSaved.size > 0 &&
        /\.(png|jpe?g)$/i.test(pictureSaved.asked) &&
        !(await slideshow.evaluate((show) =>
          show.classList.contains("picked"),
        )),
      `The picture of the slideshow downloaded as ${JSON.stringify(pictureSaved)}.`,
    );
    // Use This One: the chat goes on at once with the choice, which the agent hears.
    await slideshow.locator('[data-pick="choose"]').click();
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("#messages .message.agent")].some(
          (message) =>
            message.textContent.includes(
              "The user chose picture 2 of the 3 of the slideshow",
            ),
        ),
      null,
      { timeout: 20_000 },
    );
    const chosen = await slideshow.evaluate((show) => ({
      chosen: show.dataset.chosen,
      said: show.querySelector(".slide-chosen-text")?.textContent,
      thumbs: getComputedStyle(show.querySelector(".slide-thumbs")).display,
      sent: [...document.querySelectorAll("#messages .message.user")]
        .at(-1)
        ?.textContent.includes("Take draft 2."),
    }));
    expect(
      chosen.chosen === "1" &&
        chosen.said === "Draft 2 chosen" &&
        chosen.thumbs === "none" &&
        chosen.sent,
      `After the choice the slideshow is ${JSON.stringify(chosen)}.`,
    );
    // Chosen, the agent places it, and it goes again for the steps after, with the
    // layer that it came on, which an agent's tools leave empty.
    const placedChosen = await callTool(client, "add_picture", {
      file: files[1],
      x: 0,
      y: 0,
      width: 20,
      name: "E2E chosen draft",
    });
    await callTool(client, "remove_objects", { ids: [placedChosen.id] });
    // Show All brings the others back.
    await slideshow.locator(".slide-others").click();
    expect(
      (await slideshow.evaluate(
        (show) => getComputedStyle(show.querySelector(".slide-thumbs")).display,
      )) !== "none",
      "Show All doesn't show the other drafts.",
    );
    await chatMediaSteps(page, app, pictureTarget);
    const phone = await pairPhone(page, app);
    if (!phone) {
      console.log(
        "The pictures on the phone go untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests them.",
      );
      await pictureWorkSteps(page, app, client, home);
      return;
    }
    try {
      // The phone shows them small and numbered; a tap shows one whole, the
      // others a step away. The answer of the stand-in agent below them repeats the
      // chat so far, as long as that is: the user scrolls up to them, which loads them.
      await phone
        .locator("#messages .slides")
        .last()
        .scrollIntoViewIfNeeded({ timeout: 10_000 });
      await phone.waitForFunction(
        () => {
          const shows = document.querySelectorAll("#messages .slides");
          const shown = [
            ...(shows[shows.length - 1]?.querySelectorAll(
              ".chat-picture img",
            ) ?? []),
          ];
          return (
            shown.length === 3 &&
            shown.every((tile) => tile.complete && tile.naturalWidth > 0)
          );
        },
        null,
        { timeout: 10_000 },
      );
      await phone
        .locator("#messages .slides")
        .last()
        .locator(".chat-picture")
        .nth(1)
        .click();
      await phone.waitForFunction(
        () => {
          const whole = document.querySelector("#viewer[open] .viewer-picture");
          return (
            document.querySelector("#viewer .viewer-count")?.textContent ===
              "2 / 3" &&
            whole?.complete &&
            whole.naturalWidth === 96
          );
        },
        null,
        { timeout: 10_000 },
      );
      await phone.click('#viewer .viewer-step[data-step="1"]');
      await phone.waitForFunction(
        () =>
          document.querySelector("#viewer .viewer-count")?.textContent ===
          "3 / 3",
      );
      // The phone shows which was chosen, and chooses another, as the window does.
      const shown = await phone.evaluate(() => {
        const shows = document.querySelectorAll("#messages .slides");
        const show = shows[shows.length - 1];
        return {
          chosen: show?.dataset.chosen,
          title: show?.querySelector(".slide-title")?.textContent,
        };
      });
      expect(
        shown.chosen === "1" && shown.title === "Draft 2 chosen",
        `The phone shows the slideshow as ${JSON.stringify(shown)}.`,
      );
      await phone.click("#viewer .viewer-choose");
      await phone.waitForSelector("#viewer:not([open])", { state: "attached" });
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("#messages .message.agent")].some(
            (message) =>
              message.textContent.includes(
                "The user chose picture 3 of the 3 of the slideshow",
              ),
          ),
        null,
        { timeout: 20_000 },
      );
      // Read further up, the arrow over the end of the chat of the phone jumps back to
      // the newest message, and goes: at once, as the phone asks for less motion, since
      // a window of the test behind another scrolls smoothly only when it is in front.
      await phone.emulateMedia({ reducedMotion: "reduce" });
      await phone.evaluate(() => {
        document.querySelector("#messages").scrollTop = 0;
      });
      await phone.waitForSelector(".to-end-row[data-shown] .to-end", {
        state: "visible",
        timeout: 5_000,
      });
      await phone.click(".to-end");
      await phone.waitForFunction(
        () => {
          const list = document.querySelector("#messages");
          return (
            list.scrollHeight - list.scrollTop - list.clientHeight < 4 &&
            !document.querySelector(".to-end-row[data-shown]")
          );
        },
        null,
        { timeout: 5_000 },
      );
      await phoneMediaSteps(page, phone);
    } finally {
      await unpairPhone(page, phone);
    }
    await pictureWorkSteps(page, app, client, home);
  } finally {
    await page.evaluate((restored) => window.app.setSettings(restored), {
      claudeCommand,
      chatAgent,
    });
    await client.close();
    await page.evaluate(
      (id) => window.app.revokeMcpClient(id),
      allowed.client.id,
    );
    await app.evaluate((_electron, was) => {
      for (const [name, value] of [
        ["PROMPTLINE_CODEX", was.codex],
        ["CODEX_HOME", was.home],
      ]) {
        if (value === undefined) {
          delete process.env[name];
        } else {
          process.env[name] = value;
        }
      }
    }, before);
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** Waits in the test, not in the page, until `check` holds, or fails after `ms`. */
async function until(check, ms, what) {
  const end = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > end) {
      throw new Error(`Waited ${ms} ms in vain for ${what}.`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** The colours with their alpha of a picture at points given as parts of its width and height. */
function rgbaAt(page, src, points) {
  return page.evaluate(
    async ({ src, points }) => {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("The picture didn't load."));
        image.src = src;
      });
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return {
        width: image.width,
        height: image.height,
        pixels: points.map(([x, y]) => [
          ...context.getImageData(
            Math.min(image.width - 1, Math.floor(x * image.width)),
            Math.min(image.height - 1, Math.floor(y * image.height)),
            1,
            1,
          ).data,
        ]),
      };
    },
    { src, points },
  );
}

/**
 * The pictures of the chat as they grow up, after the user chose a first one: that
 * one is the style of the project, which the button under the chat shows and every
 * request takes along. Drafts made side by side come one by one into a slideshow that
 * grows, the job row of the chat counting them. A style of the list under the chat
 * goes with the prompt, the place on the drawing decides the format, and a clear
 * background asked for comes clear, laid clear here where the picture model kept a
 * background. A job cancelled by its button ends its run and takes its placeholder off
 * the drawing, and the chat says so. Change Only This under a chosen picture remakes
 * one spot of it, the rest pixel for pixel as it was. A paired phone shows the options
 * under its field, cancels a job and changes a spot as well.
 */
async function pictureWorkSteps(page, app, client, home) {
  const asked = path.join(home, "asked");
  const runs = () =>
    existsSync(asked)
      ? readdirSync(asked)
          .sort()
          .map((name) =>
            JSON.parse(readFileSync(path.join(asked, name), "utf8")),
          )
      : [];
  // The stand-in of Codex waits as long for each draft as given.
  const delay = (delays) => {
    writeFileSync(
      path.join(home, "fake-codex.json"),
      JSON.stringify({ delays }),
    );
    rmSync(asked, { recursive: true, force: true });
  };
  const start = async (delays, call) => {
    delay(delays);
    const started = await client.callTool({
      name: "generate_pictures",
      arguments: call,
    });
    return JSON.parse(
      started.content.find((each) => each.type === "text")?.text ?? "{}",
    );
  };
  const showOf = (job) => `#messages .slideshow[data-slides-job="${job}"]`;
  const waitFor = (job) =>
    client.callTool({ name: "wait_for_pictures", arguments: { job } });
  const shownObjects = () =>
    page.evaluate(async () =>
      Object.keys((await window.app.document()).objects),
    );
  const objectsBefore = await shownObjects();
  await page.click('[data-panel="chat"]');
  // The first picture chosen is the style of the project, shown under the chat.
  const reference = await page.evaluate(async () => {
    const shown = await window.app.document();
    const button = document.querySelector("#style-reference");
    return {
      kept: Boolean(shown.styleReference?.src?.startsWith("data:image/")),
      off: shown.styleReference?.off ?? false,
      shown:
        button?.hidden === false &&
        Boolean(button.querySelector("img")?.getAttribute("src")),
    };
  });
  expect(
    reference.kept && !reference.off && reference.shown,
    `After the first choice the style of the project is ${JSON.stringify(reference)}.`,
  );
  // Three drafts side by side, the stand-in taking 0.1, 0.8 and 1.6 seconds: short,
  // as the end-to-end test of the installers has five minutes in all.
  const begun = Date.now();
  const { job: oneByOne } = await start([100, 800, 1_600], {
    prompt: "Three probe drafts one by one",
    count: 3,
  });
  await page.waitForFunction(
    ({ selector, job }) =>
      document
        .querySelector(selector)
        ?.querySelectorAll(".slide-files [data-path]").length === 1 &&
      document.querySelector(`#messages .picture-job[data-job="${job}"]`),
    { selector: showOf(oneByOne), job: oneByOne },
    { timeout: 20_000 },
  );
  const first = Date.now() - begun;
  const growing = await page.evaluate(
    (job) =>
      document.querySelector(`#messages .picture-job[data-job="${job}"]`)
        ?.textContent ?? "",
    oneByOne,
  );
  await page.waitForFunction(
    (selector) =>
      document
        .querySelector(selector)
        ?.querySelectorAll(".slide-files [data-path]").length === 3,
    showOf(oneByOne),
    { timeout: 30_000 },
  );
  const all = Date.now() - begun;
  const waited = await waitFor(oneByOne);
  const files =
    JSON.parse(
      waited.content.find((each) => each.type === "text")?.text ?? "{}",
    ).files ?? [];
  const parallel = runs();
  expect(
    files.length === 3 &&
      all - first > 1_000 &&
      /1 (of|von) 3/.test(growing) &&
      parallel.length === 3 &&
      parallel.every(
        (run) =>
          /This is draft [123] of 3/.test(run.prompt) &&
          run.prompt.includes("style reference of this project") &&
          run.args.includes("-i"),
      ),
    `Three drafts showed after ${first} and ${all} ms, the job row saying "${growing}", Codex asked ${JSON.stringify(parallel.map((run) => run.prompt.slice(0, 200)))}.`,
  );
  console.log(
    `Drafts side by side: the first showed after ${(first / 1000).toFixed(1)} s, all three after ${(all / 1000).toFixed(1)} s, the stand-in of Codex taking 0.1, 0.8 and 1.6 s for them.`,
  );
  // A style of the list under the chat, a place in landscape, and a clear background.
  await page.selectOption("#picture-style", "woodcut");
  await page.waitForFunction(
    async () => (await window.app.settings()).pictureStyle === "woodcut",
  );
  const placed = await start([0], {
    prompt: "A probe badge",
    count: 1,
    place: { x: 10, y: 10, width: 90, height: 30 },
    transparent: true,
  });
  await waitFor(placed.job);
  await page.waitForFunction(
    (selector) => document.querySelector(`${selector} .slide`)?.complete,
    showOf(placed.job),
    { timeout: 20_000 },
  );
  const [badge] = runs();
  const badgeSrc = await page.evaluate(
    (selector) => document.querySelector(`${selector} .slide`).src,
    showOf(placed.job),
  );
  const clear = await rgbaAt(page, badgeSrc, [
    [0.02, 0.02],
    [0.98, 0.98],
  ]);
  const filled = await page.evaluate(
    async (id) => (await window.app.document()).objects[id]?.src ?? "",
    placed.placeholder,
  );
  expect(
    placed.shape === "landscape" &&
      placed.transparent === true &&
      placed.style === "woodcut" &&
      placed.styleReference === true &&
      badge?.prompt.includes("landscape format, 1536×1024") &&
      badge.prompt.includes("fully transparent") &&
      badge.prompt.includes("woodcut") &&
      clear.pixels.every((pixel) => pixel[3] === 0) &&
      /^data:image\/png/.test(filled),
    `The badge was asked ${JSON.stringify(placed)} with ${JSON.stringify(badge?.prompt)}, and came as ${JSON.stringify(clear)}.`,
  );
  await page.selectOption("#picture-style", "");
  // A job cancelled by its button: the placeholder goes, and the chat says so.
  const notes = () =>
    page.evaluate(
      () => document.querySelectorAll("#messages .message.note").length,
    );
  const notesBefore = await notes();
  const late = await start([30_000], {
    prompt: "A probe to cancel",
    count: 1,
    format: "portrait",
    place: { x: 120, y: 10, width: 40 },
  });
  const row = `#messages .picture-job[data-job="${late.job}"]`;
  await page.waitForSelector(`${row} .job-cancel`, { timeout: 10_000 });
  await until(() => runs().length === 1, 10_000, "Codex to be asked");
  const holding = await page.evaluate(
    async (id) => Boolean((await window.app.document()).objects[id]),
    late.placeholder,
  );
  await page.click(`${row} .job-cancel`);
  await page.waitForFunction(
    ({ row, count }) =>
      !document.querySelector(row) &&
      document.querySelectorAll("#messages .message.note").length > count,
    { row, count: notesBefore },
    { timeout: 10_000 },
  );
  const afterCancel = JSON.parse(
    (await waitFor(late.job)).content.find((each) => each.type === "text")
      ?.text ?? "{}",
  );
  const cancelled = await page.evaluate(async (id) => {
    const notes = document.querySelectorAll("#messages .message.note");
    return {
      said: notes[notes.length - 1]?.textContent,
      holder: Boolean((await window.app.document()).objects[id]),
    };
  }, late.placeholder);
  expect(
    late.shape === "portrait" &&
      runs()[0]?.prompt.includes("portrait format, 1024×1536") &&
      holding &&
      !cancelled.holder &&
      /^(Pictures cancelled\.|Bilder abgebrochen\.)$/.test(cancelled.said) &&
      afterCancel.cancelled === true,
    `Cancelled, the job left ${JSON.stringify({ holding, ...cancelled, afterCancel })}.`,
  );
  // Change Only This under a chosen picture: one spot anew, the rest as it was.
  const drafts = page.locator(showOf(oneByOne));
  await drafts.locator('[data-slide-to="1"]').click();
  await drafts.locator('[data-pick="choose"]').click();
  await drafts.locator('[data-pick="region"]').waitFor({ timeout: 10_000 });
  const originalSrc = await drafts.evaluate(
    (show) =>
      show.querySelectorAll(".slide-files [data-path]")[1]?.dataset.url ?? "",
  );
  await drafts.locator('[data-pick="region"]').click();
  await page.waitForSelector("#region-sheet[open] .region-ink");
  const send = page.locator('#region-sheet [data-region="send"]');
  const idle = await send.isDisabled();
  await page.click('#region-sheet [data-region-width="0.12"]');
  await sketchStroke(page, "#region-sheet .region-ink", [
    [0.1, 0.3],
    [0.22, 0.45],
    [0.1, 0.55],
    [0.22, 0.7],
  ]);
  await page.fill("#region-sheet .region-prompt", "Make this spot red");
  delay([0]);
  const shows = await page.locator("#messages .slideshow").count();
  await send.click();
  await page.waitForSelector("#region-sheet", { state: "hidden" });
  await page.waitForFunction(
    (count) => {
      const all = document.querySelectorAll("#messages .slideshow");
      return (
        all.length > count &&
        all[all.length - 1].querySelector(".slide")?.complete
      );
    },
    shows,
    { timeout: 20_000 },
  );
  const changedSrc = await page.evaluate(() => {
    const all = document.querySelectorAll("#messages .slideshow");
    return all[all.length - 1].querySelector(".slide").src;
  });
  const points = [
    [0.16, 0.5],
    [0.9, 0.1],
    [0.9, 0.9],
    [0.6, 0.95],
    [0.02, 0.02],
  ];
  const before = await rgbaAt(page, originalSrc, points);
  const after = await rgbaAt(page, changedSrc, points);
  const [spot, ...kept] = after.pixels;
  const [was] = before.pixels;
  // Change stays off until a spot is marked and the change is written.
  expect(
    idle &&
      after.width === before.width &&
      after.height === before.height &&
      spot[0] > was[0] + 60 &&
      kept.every(
        (pixel, at) => pixel.join() === (before.pixels[at + 1] ?? []).join(),
      ) &&
      runs()[0]?.prompt.includes("Change only the region") &&
      runs()[0].prompt.includes("Make this spot red"),
    `Change Only This, off at first: ${idle}, made ${JSON.stringify(after)} of ${JSON.stringify(before)}, asking ${JSON.stringify(runs()[0]?.prompt.slice(-600))}.`,
  );
  // The style of the project turned off in its menu leaves the next request without it.
  await page.click("#style-reference");
  await page.waitForSelector("#style-menu:popover-open [data-style-use]");
  await page.click("#style-menu [data-style-use]");
  await page.waitForFunction(
    async () =>
      (await window.app.document()).styleReference?.off === true &&
      document.querySelector("#style-reference").classList.contains("off"),
  );
  const plain = await start([0], { prompt: "A probe without style", count: 1 });
  await waitFor(plain.job);
  const unstyled = runs()[0]?.prompt ?? "";
  await page.click("#style-menu [data-style-use]");
  await page.waitForFunction(
    async () => !(await window.app.document()).styleReference?.off,
  );
  await page.keyboard.press("Escape");
  expect(
    plain.styleReference === false &&
      !unstyled.includes("style reference of this project"),
    `Turned off, the style of the project still went with ${JSON.stringify(plain)}: ${unstyled.slice(0, 300)}.`,
  );
  const phone = await pairPhone(page, app);
  if (phone) {
    try {
      // Under the field of the phone: the style of the list and a clear background.
      await phone.waitForSelector(
        ".picture-options:not([hidden]) .picture-style",
        { timeout: 5_000 },
      );
      // A job cancelled on the phone.
      const far = await start([30_000], {
        prompt: "A probe the phone cancels",
        count: 1,
      });
      const farRow = `#messages .picture-job[data-job="${far.job}"] .job-cancel`;
      await phone.waitForSelector(farRow, { timeout: 10_000 });
      await phone.click(farRow);
      const fromPhone = JSON.parse(
        (await waitFor(far.job)).content.find((each) => each.type === "text")
          ?.text ?? "{}",
      );
      await phone.waitForSelector(farRow, {
        state: "detached",
        timeout: 10_000,
      });
      expect(
        fromPhone.cancelled === true,
        `The phone cancelled the job as ${JSON.stringify(fromPhone)}.`,
      );
      // Change Only This on the phone, from the picture chosen last.
      const chosen = phone.locator("#messages .slides[data-chosen]").last();
      const at = Number(await chosen.getAttribute("data-chosen"));
      await chosen.locator(".chat-picture").nth(at).click();
      await phone.waitForSelector(
        "#viewer[open] .viewer-region:not([hidden])",
        {
          timeout: 5_000,
        },
      );
      await phone.click("#viewer .viewer-region");
      await phone.waitForSelector("#region[open] .region-ink");
      await sketchStroke(phone, "#region .region-ink", [
        [0.1, 0.3],
        [0.22, 0.6],
      ]);
      await phone.fill("#region .region-prompt", "Make this spot red too");
      delay([0]);
      const count = await page.locator("#messages .slideshow").count();
      await phone.click('#region [data-region="send"]');
      await page.waitForFunction(
        (count) =>
          document.querySelectorAll("#messages .slideshow").length > count,
        count,
        { timeout: 20_000 },
      );
      expect(
        runs()[0]?.prompt.includes("Make this spot red too"),
        `From the phone Codex was asked ${JSON.stringify(runs()[0]?.prompt.slice(0, 300))}.`,
      );
    } finally {
      await unpairPhone(page, phone);
    }
  }
  // What these steps put on the drawing goes again.
  const added = (await shownObjects()).filter(
    (id) => !objectsBefore.includes(id),
  );
  if (added.length > 0) {
    await page.evaluate(
      (ids) =>
        window.app.edit(
          "Remove the probes",
          ids.map((id) => ({ type: "remove-object", id })),
        ),
      added,
    );
  }
}

/**
 * A model of pictures made sharp in ONNX, of a few hundred bytes, which stands in for
 * Real-ESRGAN, so that no test downloads it: each pixel four times as wide and high,
 * as Resize makes it. Written here, as the checks keep binary files out of the
 * repository.
 */
function tinyUpscaleModel() {
  const message = (...fields) => Buffer.concat(fields);
  const valueInfo = (name, dims) =>
    message(
      protoField(1, name),
      protoField(
        2,
        protoField(
          1,
          message(
            protoField(1, 1),
            protoField(
              2,
              message(
                ...dims.map((dim) =>
                  protoField(
                    1,
                    typeof dim === "number"
                      ? protoField(1, dim)
                      : protoField(2, dim),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  const scales = Buffer.alloc(16);
  [1, 1, 4, 4].forEach((scale, at) => {
    scales.writeFloatLE(scale, at * 4);
  });
  const resize = message(
    protoField(1, "input"),
    protoField(1, ""),
    protoField(1, "scales"),
    protoField(2, "output"),
    protoField(3, "resize"),
    protoField(4, "Resize"),
  );
  const graph = message(
    protoField(1, resize),
    protoField(2, "upscale"),
    // The scales, a tensor of four floats.
    protoField(
      5,
      message(
        protoField(1, 4),
        protoField(2, 1),
        protoField(8, "scales"),
        protoField(9, scales),
      ),
    ),
    protoField(11, valueInfo("input", [1, 3, "height", "width"])),
    protoField(12, valueInfo("output", [1, 3, "height4", "width4"])),
  );
  return message(
    protoField(1, 8),
    protoField(2, "promptline-e2e"),
    protoField(7, graph),
    protoField(8, message(protoField(1, ""), protoField(2, 13))),
  );
}

/**
 * Where the model that makes pictures sharp comes from in this test unless a step
 * gives one: nowhere, so that a picture brought to 500 PPI is made by Lanczos alone and
 * the test never downloads the real model.
 */
const NO_UPSCALE_MODEL = {
  PROMPTLINE_UPSCALE_MODEL_URL: "http://127.0.0.1:9/no-upscale-model.onnx",
  PROMPTLINE_UPSCALE_MODEL_SHA256: "0".repeat(64),
};

/**
 * A picture too coarse for its size, as a user finds it: placed far larger than its
 * pixels allow and engraved, check_document names it with its dpi, and the inspector
 * warns of it with how many it has and the laser needs. Make Sharp downloads the model
 * once, a tiny one of this test from a server of its own, never the real one, while
 * the bar above the canvas says how far it came and how many parts are done; the
 * picture is four times as large in pixels at the same size in mm, one step, and the
 * warning is gone. Where the model can't come, upscale_picture makes it larger here by
 * Lanczos and says why.
 */
async function upscaleSteps(page, app) {
  const model = tinyUpscaleModel();
  const server = createServer((request, response) => {
    if (request.url !== "/upscale.onnx") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "content-type": "application/octet-stream",
      "content-length": model.length,
    });
    response.end(model);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = `http://127.0.0.1:${server.address().port}`;
  const useModel = (set) =>
    app.evaluate((_electron, set) => {
      Object.assign(process.env, set);
    }, set);
  await useModel({
    PROMPTLINE_UPSCALE_MODEL_URL: `${address}/upscale.onnx`,
    PROMPTLINE_UPSCALE_MODEL_SHA256: createHash("sha256")
      .update(model)
      .digest("hex"),
  });
  const client = await mcpClient(page, "e2e-upscale");
  const textOf = (answer) =>
    answer.content.find((each) => each.type === "text")?.text ?? "";
  try {
    const src = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 96;
      canvas.height = 64;
      const context = canvas.getContext("2d");
      context.fillStyle = "#f0f0f0";
      context.fillRect(0, 0, 96, 64);
      context.fillStyle = "#202020";
      context.fillRect(12, 16, 28, 28);
      context.beginPath();
      context.arc(68, 32, 16, 0, 2 * Math.PI);
      context.fill();
      return canvas.toDataURL("image/png");
    });
    const placed = (id, name, x) => ({
      id,
      kind: "image",
      name,
      transform: [1, 0, 0, 1, x, 20],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: "engrave-raster",
      width: 30,
      height: 20,
      src,
    });
    const put = (objects, clear) =>
      page.evaluate(
        async ({ objects, clear }) => {
          const shown = await window.app.document();
          const layer =
            shown.layers.find((each) => each.visible && !each.locked) ??
            shown.layers[0];
          return window.app.edit("Coarse photos", [
            ...(clear
              ? Object.keys(shown.objects).map((id) => ({
                  type: "remove-object",
                  id,
                }))
              : []),
            ...objects.map((object, index) => ({
              type: "add-object",
              layer: layer.id,
              index,
              object,
            })),
          ]);
        },
        { objects, clear },
      );
    await put([placed("coarse-photo", "Grob", 20)], true);
    // check_document names it, with its dpi: 96 pixels over 30 mm.
    const checked = textOf(
      await client.callTool({ name: "check_document", arguments: {} }),
    );
    const finding = (JSON.parse(checked).findings ?? []).find(
      (each) => each.kind === "coarse",
    );
    expect(
      finding?.ids?.includes("coarse-photo") && finding.size === 81,
      `check_document found ${checked.slice(0, 600)}.`,
    );
    // What the bar above the canvas shows, each time it changes; the window makes the
    // bar the first time that it shows it.
    await page.evaluate(() => {
      globalThis.upscaleLooks = [];
      const note = () => {
        const bar = document.querySelector("#depth-look");
        if (!bar) {
          return;
        }
        const look = {
          shown: bar.hidden === false,
          title: bar.querySelector(".title")?.textContent ?? "",
          detail: bar.querySelector(".depth-detail")?.textContent ?? "",
          meter: bar.querySelector("progress")?.hidden === false,
        };
        const last = globalThis.upscaleLooks.at(-1);
        if (JSON.stringify(last) !== JSON.stringify(look)) {
          globalThis.upscaleLooks.push(look);
        }
      };
      globalThis.upscaleWatch = new MutationObserver(note);
      globalThis.upscaleWatch.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["hidden", "value"],
      });
    });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send(
        "menu-command",
        "select-all",
      ),
    );
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas")?.dataset.selected === "coarse-photo",
    );
    await page.click('[data-panel="inspector"]');
    await page.waitForSelector("#panel-inspector .inspector-warning");
    const warned = await page.evaluate(() => {
      const warning = document.querySelector(
        "#panel-inspector .inspector-warning",
      );
      return {
        text: warning.querySelector(".inspector-warning-text")?.textContent,
        button: warning.querySelector("button")?.textContent,
        ppi: document.querySelector("#panel-inspector .inspector-ppi")
          ?.textContent,
      };
    });
    expect(
      /\b81 dpi\b/.test(warned.text ?? "") &&
        warned.button === "Bring to 500 PPI" &&
        warned.ppi === "81 PPI",
      `The inspector warned ${JSON.stringify(warned)}.`,
    );
    // Bring to 500 PPI: one step of the user, then Lanczos at once and the model after,
    // each part of that step.
    await page.click("#panel-inspector .inspector-warning-button");
    const sizeOf = async () => {
      const photo = await page.evaluate(
        async () => (await window.app.document()).objects["coarse-photo"],
      );
      const { width, height } = await rgbaAt(page, photo.src, [[0.5, 0.5]]);
      return { width, height, photo };
    };
    await until(
      async () =>
        /made sharp by the model|vom Modell geschärft/.test(
          (await page.evaluate(() => globalThis.upscaleLooks.at(-1)?.title)) ??
            "",
        ),
      60_000,
      "the picture made sharp at 500 PPI",
    );
    const made = await page.evaluate(async () => {
      const photo = (await window.app.document()).objects["coarse-photo"];
      return {
        src: photo.src,
        unscaled: photo.unscaled,
        width: photo.width,
        height: photo.height,
        steps: (await window.app.history()).done.map((step) => step.label),
      };
    });
    // 30 × 20 mm at 500 pixels per inch: 591 × 394.
    const larger = await rgbaAt(page, made.src, [
      [0.25, 0.47],
      [0.02, 0.02],
    ]);
    await page.waitForFunction(
      () =>
        !document.querySelector("#panel-inspector .inspector-warning") &&
        /^500 PPI\b/.test(
          document.querySelector("#panel-inspector .inspector-ppi")
            ?.textContent ?? "",
        ),
    );
    const looks = await page.evaluate(() => {
      globalThis.upscaleWatch.disconnect();
      return globalThis.upscaleLooks;
    });
    expect(
      larger.width === 591 &&
        larger.height === 394 &&
        larger.pixels[0][0] < 60 &&
        larger.pixels[1][0] > 200 &&
        made.src.startsWith("data:image/jpeg;") &&
        made.unscaled === src &&
        made.width === 30 &&
        made.height === 20 &&
        made.steps.at(-1) === "Bring Grob to 500 PPI" &&
        made.steps.at(-2) === "Coarse photos" &&
        looks.some(
          (look) =>
            look.shown &&
            /^(Downloading the model that makes pictures sharp|Lade das Modell zum Schärfen)/.test(
              look.title,
            ),
        ) &&
        looks.some(
          (look) =>
            look.shown && /^1 (of|von) 1 (parts|Teilen)$/.test(look.detail),
        ),
      `Bring to 500 PPI made ${JSON.stringify({ ...made, src: made.src.slice(0, 30), unscaled: undefined, larger, looks })}.`,
    );
    // Twice as large: made again from the picture as it came, with what the model made
    // of it before, at once; the export writes those pixels.
    await page.evaluate(() =>
      window.app.edit("Scale Grob", [
        {
          type: "update-object",
          id: "coarse-photo",
          patch: { transform: [2, 0, 0, 2, 20, 20] },
        },
      ]),
    );
    await until(
      async () => (await sizeOf()).width === 1181,
      60_000,
      "the picture made again at its new size",
    );
    const scaled = await sizeOf();
    // The SVG names the picture by its key, with its pixels as its file holds them.
    const { svg, pictures } = JSON.parse(
      textOf(
        await client.callTool({
          name: "export_svg",
          arguments: { ids: ["coarse-photo"] },
        }),
      ),
    );
    const listed = pictures?.[0];
    const exported =
      listed?.type === "jpeg" &&
      listed.ids.includes("coarse-photo") &&
      svg.includes(`href="${listed.key}"`) &&
      !svg.includes("base64")
        ? { width: listed.pixels[0], height: listed.pixels[1] }
        : { width: 0, height: 0 };
    const refused = await client.callTool({
      name: "upscale_picture",
      arguments: { id: "Grob" },
    });
    expect(
      scaled.height === 787 &&
        scaled.photo.unscaled === src &&
        exported.width === 1181 &&
        exported.height === 787 &&
        refused.isError &&
        /keeps 500 pixels per inch/.test(textOf(refused)),
      `Twice as large, the picture is ${scaled.width} × ${scaled.height}, exported ${exported.width} × ${exported.height}, and upscale_picture answered ${textOf(refused).slice(0, 200)}.`,
    );
    // Undo takes the size and its pixels back as one.
    await page.evaluate(() => window.app.undo());
    const undone = await sizeOf();
    expect(
      undone.width === 591 && undone.height === 394,
      `Undo left the picture at ${undone.width} × ${undone.height}.`,
    );
    // Without the model, here by Lanczos, which the answer says.
    await useModel(NO_UPSCALE_MODEL);
    await put([placed("coarse-other", "Klein", 70)], false);
    const local = JSON.parse(
      textOf(
        await client.callTool({
          name: "upscale_picture",
          arguments: { id: "Klein", factor: 2 },
        }),
      ),
    );
    const other = await page.evaluate(
      async () => (await window.app.document()).objects["coarse-other"].src,
    );
    const otherSize = await rgbaAt(page, other, [[0.5, 0.5]]);
    expect(
      local.id === "coarse-other" &&
        local.factor === 2 &&
        local.method === "local" &&
        typeof local.why === "string" &&
        otherSize.width === 192 &&
        otherSize.height === 128,
      `upscale_picture without the model answered ${JSON.stringify(local)} and made ${otherSize.width} × ${otherSize.height}.`,
    );
    // A photo sharp enough keeps its own pixels, its pixels per inch beside the button
    // that keeps it at 500: smaller then, by Lanczos alone.
    const sharp = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 480;
      const context = canvas.getContext("2d");
      context.fillStyle = "#e0e0e0";
      context.fillRect(0, 0, 720, 480);
      context.fillStyle = "#101010";
      context.fillRect(60, 60, 300, 300);
      return canvas.toDataURL("image/png");
    });
    await put([{ ...placed("sharp-photo", "Scharf", 120), src: sharp }], true);
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send(
        "menu-command",
        "select-all",
      ),
    );
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas")?.dataset.selected === "sharp-photo",
    );
    // 720 pixels over 30 mm: 610 PPI, sharp enough to warn of nothing.
    const row = await page.evaluate(() => ({
      text: document.querySelector("#panel-inspector .inspector-ppi-text")
        ?.textContent,
      button: document.querySelector("#panel-inspector .inspector-ppi-button")
        ?.textContent,
      warned: Boolean(
        document.querySelector("#panel-inspector .inspector-warning"),
      ),
    }));
    await page.click("#panel-inspector .inspector-ppi-button");
    await until(
      async () =>
        (
          await rgbaAt(
            page,
            await page.evaluate(
              async () =>
                (await window.app.document()).objects["sharp-photo"].src,
            ),
            [[0.5, 0.5]],
          )
        ).width === 591,
      60_000,
      "the photo brought to 500 PPI",
    );
    const brought = await page.evaluate(async () => ({
      photo: (await window.app.document()).objects["sharp-photo"],
      step: (await window.app.history()).done.at(-1)?.label,
    }));
    expect(
      row.text === "610 PPI" &&
        row.button === "Bring to 500 PPI" &&
        !row.warned &&
        brought.photo.unscaled === sharp &&
        brought.step === "Bring Scharf to 500 PPI",
      `Bring to 500 PPI on a photo showed ${JSON.stringify(row)}, the step ${brought.step}.`,
    );
    await page.evaluate(() =>
      window.app.edit("Without the photo", [
        { type: "remove-object", id: "sharp-photo" },
      ]),
    );
  } finally {
    await client.close();
    server.close();
    await useModel(NO_UPSCALE_MODEL);
  }
}

/**
 * Pictures and PDFs on the phone, as in the window: the button of the bar shows the
 * pictures and the files of the whole chat, a guide made again as one card with the
 * older one folded under it; a picture shows whole on a tap, downloads by its name,
 * and Show in Chat goes to it in the chat of the phone, marked.
 */
async function phoneMediaSteps(page, phone) {
  // The button sits in the bar beside the bell, inside the screen of the phone.
  const bar = await phone.evaluate(() => {
    const box = (selector) =>
      document.querySelector(selector).getBoundingClientRect().toJSON();
    return {
      media: box(".media-open"),
      bell: box(".bell"),
      width: innerWidth,
      label: document.querySelector(".media-open").getAttribute("aria-label"),
    };
  });
  expect(
    bar.media.width > 0 &&
      bar.media.right <= bar.bell.left &&
      bar.bell.right <= bar.width &&
      bar.label === "Pictures and PDFs",
    `The bar of the phone holds Pictures and PDFs as ${JSON.stringify(bar)}.`,
  );
  // What the chat of the window shows, which the sheet of the window lists.
  await wholeChat(page);
  const window = await page.evaluate(() => {
    const names = [
      ...document.querySelectorAll(
        "#messages > .message.download .download-name",
      ),
    ].map((name) => name.textContent);
    return {
      names: new Set(names).size,
      files: names.length,
      pictures:
        document.querySelectorAll(
          "#messages .slideshow .slide-files [data-path]",
        ).length +
        document.querySelectorAll("#messages > .message.views img.view").length,
    };
  });
  await phone.click(".media-open");
  await phone.waitForFunction(
    () => {
      const tiles = [
        ...document.querySelectorAll("#media[open] .media-grid img"),
      ].slice(0, 3);
      return (
        tiles.length === 3 &&
        tiles.every((tile) => tile.complete && tile.naturalWidth > 0)
      );
    },
    null,
    { timeout: 10_000 },
  );
  const listed = await phone.evaluate(() => {
    const outer = document.querySelector(
      "#media .media-heading + .media-files",
    );
    return {
      title: document.querySelector("#media-title")?.textContent,
      pictures: document.querySelectorAll("#media .media-grid [data-picture]")
        .length,
      top: [...(outer?.children ?? [])].filter((row) =>
        row.classList.contains("media-file"),
      ).length,
      cards: document.querySelectorAll("#media .media-file").length,
      older: [...document.querySelectorAll("#media .media-older")].map(
        (fold) => ({
          summary: fold.querySelector("summary")?.textContent,
          open: fold.querySelector("details")?.open,
        }),
      ),
      open: document
        .querySelector("#media .media-file .download-open")
        ?.getAttribute("href"),
    };
  });
  expect(
    listed.title === "Pictures and PDFs of the chat" &&
      listed.pictures >= 3 &&
      listed.pictures <= window.pictures &&
      listed.top === window.names &&
      listed.cards === window.files &&
      listed.older.length >= 1 &&
      listed.older.every(
        (fold) => /older versions?$/.test(fold.summary ?? "") && !fold.open,
      ) &&
      /^\/file\/[0-9a-f]{24}\/[\w-]{32}\//.test(listed.open ?? ""),
    `The phone's Pictures and PDFs show ${JSON.stringify(listed)} for the window's ${JSON.stringify(window)}.`,
  );
  // A picture whole on a tap, the others beside it, to download by its name.
  await phone.locator("#media .media-grid .chat-picture").first().click();
  await phone.waitForFunction(
    () => {
      const whole = document.querySelector("#viewer[open] .viewer-picture");
      return whole?.complete && whole.naturalWidth > 0;
    },
    null,
    { timeout: 10_000 },
  );
  const viewed = await phone.evaluate(async () => {
    const save = document.querySelector("#viewer .viewer-save");
    const answer = await fetch(save.getAttribute("href"));
    await answer.arrayBuffer();
    const find = document.querySelector("#viewer .viewer-find");
    return {
      count: document.querySelector("#viewer .viewer-count")?.textContent,
      find: !find.hidden,
      findText: find.textContent,
      save: save.getAttribute("href"),
      saveText: save.textContent.trim(),
      saved: answer.headers.get("content-disposition"),
      type: answer.headers.get("content-type"),
    };
  });
  expect(
    viewed.count === `1 / ${listed.pictures}` &&
      viewed.find &&
      viewed.findText === "Show in Chat" &&
      /^\/api\/picture\?key=[\w-]+&save=Picture-\w+$/.test(viewed.save) &&
      viewed.saveText === "Download" &&
      /^attachment; filename="Picture-\w+\.(png|jpg|gif|webp)"/.test(
        viewed.saved ?? "",
      ) &&
      /^image\//.test(viewed.type ?? ""),
    `The phone shows the picture of Pictures and PDFs as ${JSON.stringify(viewed)}.`,
  );
  // Show in Chat: the chat of the phone, at the picture, marked.
  await phone.click("#viewer .viewer-find");
  await phone.waitForFunction(
    () =>
      !document.querySelector("#viewer").open &&
      !document.querySelector("#media").open &&
      document.querySelector("#messages .chat-picture.found"),
    null,
    { timeout: 5_000 },
  );
  const found = await phone.evaluate(() => {
    const box = document
      .querySelector("#messages .chat-picture.found")
      .getBoundingClientRect();
    const frame = document.querySelector("#messages").getBoundingClientRect();
    return {
      tab: document
        .querySelector('[data-tab="chat"]')
        .getAttribute("aria-selected"),
      inView: box.bottom > frame.top && box.top < frame.bottom,
    };
  });
  expect(
    found.tab === "true" && found.inView,
    `Show in Chat on the phone showed ${JSON.stringify(found)}.`,
  );
}

/**
 * The zoom of the viewer of the phone, as fingers and a wheel use it: two fingers
 * spread the picture, which stays as large while an animation plays on under it; one
 * finger moves it and goes to no other picture; a double tap makes it whole, the wheel
 * zooms where it points, and the viewer closed comes whole the next time. The fingers
 * are pointer events on the picture, as a phone sends them.
 */
async function viewerZoomSteps(phone, animated) {
  const picture = animated
    ? "#viewer canvas.viewer-picture"
    : "#viewer img.viewer-picture";
  const zoom = () =>
    phone.$eval(picture, (each) => {
      const matrix = new DOMMatrix(getComputedStyle(each).transform);
      return { scale: matrix.a, x: matrix.e };
    });
  const fingers = (steps) =>
    phone.evaluate(
      ({ picture, steps }) => {
        const target = document.querySelector(picture);
        const box = document
          .querySelector("#viewer .viewer-stage")
          .getBoundingClientRect();
        for (const [type, id, x, y] of steps) {
          target.dispatchEvent(
            new PointerEvent(type, {
              pointerId: id,
              clientX: box.left + box.width * x,
              clientY: box.top + box.height * y,
              pointerType: "touch",
              isPrimary: id === 1,
              bubbles: true,
            }),
          );
        }
      },
      { picture, steps },
    );
  const count = () =>
    phone.$eval("#viewer .viewer-count", (each) => each.textContent);
  const shown = await count();
  // Two fingers from a tenth of the stage apart to three tenths: three times as large.
  await fingers([
    ["pointerdown", 1, 0.4, 0.5],
    ["pointerdown", 2, 0.5, 0.5],
    ["pointermove", 2, 0.6, 0.5],
    ["pointermove", 2, 0.7, 0.5],
    ["pointerup", 2, 0.7, 0.5],
    ["pointerup", 1, 0.4, 0.5],
  ]);
  const spread = await zoom();
  expect(
    Math.abs(spread.scale - 3) < 0.01,
    `Two fingers on the viewer of the phone zoom it ${JSON.stringify(spread)}, not 3 times.`,
  );
  if (animated) {
    const playing = await gifFramesIn(phone, picture, 1000);
    const still = await zoom();
    expect(
      playing > 3 && still.scale === spread.scale && still.x === spread.x,
      `The animation zoomed in the viewer of the phone plays ${playing} frames a second, its zoom ${JSON.stringify(still)}, not ${JSON.stringify(spread)}.`,
    );
  }
  // One finger moves the large picture, and goes to no other.
  await fingers([
    ["pointerdown", 1, 0.6, 0.5],
    ["pointermove", 1, 0.5, 0.5],
    ["pointermove", 1, 0.4, 0.5],
    ["pointerup", 1, 0.4, 0.5],
  ]);
  const moved = await zoom();
  const after = await count();
  expect(
    moved.scale === spread.scale && moved.x < spread.x && after === shown,
    `One finger on the zoomed picture of the phone moved it to ${JSON.stringify(moved)} from ${JSON.stringify(spread)}, showing ${after}, not ${shown}.`,
  );
  // A double tap: whole again.
  await fingers([
    ["pointerdown", 1, 0.5, 0.5],
    ["pointerup", 1, 0.5, 0.5],
    ["pointerdown", 1, 0.5, 0.5],
    ["pointerup", 1, 0.5, 0.5],
  ]);
  const whole = await zoom();
  expect(
    whole.scale === 1 && whole.x === 0,
    `A double tap on the zoomed picture of the phone left it ${JSON.stringify(whole)}.`,
  );
  // The wheel zooms where it points; the viewer closed comes whole the next time.
  const stage = await phone.locator("#viewer .viewer-stage").boundingBox();
  await phone.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
  await phone.mouse.wheel(0, -300);
  await phone.waitForFunction(
    (picture) =>
      new DOMMatrix(getComputedStyle(document.querySelector(picture)).transform)
        .a > 1.5,
    picture,
    { timeout: 5000 },
  );
  await phone.click("#viewer .viewer-close");
  await phone.waitForSelector("#viewer:not([open])", { state: "attached" });
  // The dialog tells of its closing a moment after it closed.
  const closed = await phone
    .waitForFunction(
      () =>
        document
          .querySelector("#viewer .viewer-stage")
          .style.getPropertyValue("--zoom") === "1",
      null,
      { timeout: 5000 },
    )
    .then(
      () => "1",
      () =>
        phone.$eval("#viewer .viewer-stage", (stage) =>
          stage.style.getPropertyValue("--zoom"),
        ),
    );
  expect(
    closed === "1",
    `The viewer of the phone closed keeps the zoom ${closed}.`,
  );
}

/**
 * How many frames the canvas of an animation of the probe GIF of gifTempoSteps went on
 * a second, read from the colour of its square at the top left, which each frame has
 * its own, at each frame of the page.
 */
function gifFramesIn(page, selector, ms) {
  return page.evaluate(
    async ({ selector, ms, colours }) => {
      // The canvas is looked for again at each step: a chat drawn anew brings a new
      // one, which plays on where the old one was. A canvas not yet drawn counts not.
      let canvas = null;
      const frame = () => {
        const now = document.querySelector(selector);
        if (now !== canvas) {
          canvas = now;
          return null;
        }
        const [r, g, b, a] = canvas
          .getContext("2d")
          .getImageData(10, 10, 1, 1).data;
        if (a === 0) {
          return null;
        }
        const off = colours.map(
          ([cr, cg, cb]) => (cr - r) ** 2 + (cg - g) ** 2 + (cb - b) ** 2,
        );
        return off.indexOf(Math.min(...off));
      };
      // A busy runner holds the page up now and then, and the player drops what a
      // pause of more than its LATE missed, as it should: a step after such a pause
      // counts neither its time nor its frames, so that the rate is the player's own.
      let last = frame();
      let went = 0;
      let counted = 0;
      const start = performance.now();
      let before = start;
      await new Promise((resolve) => {
        const step = () => {
          const now = frame();
          const at = performance.now();
          if (at - before <= 100) {
            counted += at - before;
            if (now !== null && last !== null) {
              went += (now - last + colours.length) % colours.length;
            }
          }
          before = at;
          last = now;
          if (counted < ms && at - start < ms * 5) {
            requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(step);
      });
      return went / (Math.max(counted, 1) / 1000);
    },
    { selector, ms, colours: GIF_COLOURS },
  );
}

/** The colours of the frames of the probe GIF, one for each. */
const GIF_COLOURS = [
  [230, 25, 75],
  [60, 180, 75],
  [255, 225, 25],
  [0, 130, 200],
  [245, 130, 48],
  [145, 30, 180],
  [70, 240, 240],
  [240, 50, 230],
];

/**
 * The tempo slider under an animated view of the 3D model, as a user moves it: a GIF
 * as SolidCraft's views make it, 8 frames of 100 ms, plays on a canvas in the chat at
 * 10 frames a second, at 40 at 4× and at 2.5 at ¼×, by the keys and by a drag; Pause
 * holds it, a click opens it large at the same tempo, whose slider takes the arrows
 * for itself, and a still view has no slider. A paired phone fetches the GIF from its
 * server, plays it in the chat at the tempo of its slider, which no tap of it opens,
 * and large in the viewer at the same tempo; the chat drawn anew plays on at once.
 */
async function gifTempoSteps(page, app) {
  // The run goes without motion, where an animation waits for Play.
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.click('[data-panel="chat"]');
  const still = gifOf(
    GIF_COLOURS.slice(0, 2).map((colour) => ({
      pixels: Uint8Array.from({ length: 64 * 64 * 4 }, (_, at) =>
        at % 4 === 3 ? 255 : colour[at % 4],
      ),
      time: 100,
    })),
    64,
    64,
  );
  await app.evaluate(
    ({ BrowserWindow }, url) => {
      BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", {
        type: "views",
        title: "Without motion",
        pictures: [{ path: "e2e-still.gif", key: "e2e-still", url }],
      });
    },
    `data:image/gif;base64,${Buffer.from(still).toString("base64")}`,
  );
  const waiting = "#messages .views:last-child";
  await page.waitForSelector(`${waiting} canvas.view.gif-frame`, {
    timeout: 10_000,
  });
  const resting = await page.$eval(waiting, (row) =>
    row.querySelector(".gif-play")?.getAttribute("aria-label"),
  );
  const restingFrames = await gifFramesIn(
    page,
    `${waiting} canvas.view.gif-frame`,
    600,
  );
  expect(
    resting === "Play" && restingFrames === 0,
    `Without motion, the animation waits as "${resting}" and played ${restingFrames} frames a second.`,
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  try {
    await gifTempoMoving(page, app);
  } finally {
    await page.emulateMedia({ reducedMotion: "reduce" });
  }
}

/** The tempo of an animated view, with motion, in the window and on the phone. */
async function gifTempoMoving(page, app) {
  const width = 320;
  const height = 200;
  const gif = gifOf(
    GIF_COLOURS.map((colour, at) => {
      const pixels = new Uint8Array(width * height * 4);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          let paint = [240, 240, 240];
          if (x < 64 && y < 64) {
            paint = colour;
          } else if (y >= 180) {
            paint = GIF_COLOURS[Math.floor(x / 40)];
          } else if (y >= 90 && y < 120 && Math.floor(x / 40) === at) {
            paint = [40, 40, 40];
          }
          pixels.set([...paint, 255], (y * width + x) * 4);
        }
      }
      return { pixels, time: 100 };
    }),
    width,
    height,
  );
  const url = `data:image/gif;base64,${Buffer.from(gif).toString("base64")}`;
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.click('[data-panel="chat"]');
  // A view as SolidCraft's come to the window: by a chat event, whole.
  await app.evaluate(({ BrowserWindow }, url) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", {
      type: "views",
      title: "The bar goes round",
      pictures: [{ path: "e2e-tempo.gif", key: "e2e-tempo", url }],
    });
  }, url);
  const view = "#messages .views:last-child canvas.view.gif-frame";
  const bar = "#messages .views:last-child .gif-tempo";
  await page.waitForSelector(view, { timeout: 10_000 });
  await page.$eval(view, (canvas) =>
    canvas.scrollIntoView({ block: "center" }),
  );
  const shown = await page.$eval("#messages .views:last-child", (row) => ({
    hidden: getComputedStyle(row.querySelector("img.view")).display,
    size: [
      row.querySelector("canvas").width,
      row.querySelector("canvas").height,
    ],
    factor: row.querySelector(".gif-factor").textContent,
    value: row.querySelector(".gif-speed").value,
  }));
  expect(
    shown.hidden === "none" &&
      shown.size.join() === "320,200" &&
      shown.factor === "1×" &&
      shown.value === "3",
    `The animated view shows as ${JSON.stringify(shown)}.`,
  );
  const normal = await gifFramesIn(page, view, 2000);
  expect(
    normal > 8 && normal < 12,
    `The view plays ${normal} frames a second at 1×, not 10.`,
  );
  await page.focus(`${bar} .gif-speed`);
  await page.keyboard.press("End");
  const fast = await gifFramesIn(page, view, 2000);
  expect(
    (await page.$eval(`${bar} .gif-factor`, (each) => each.textContent)) ===
      "4×" &&
      fast > 32 &&
      fast < 48,
    `The view plays ${fast} frames a second at 4×, not 40.`,
  );
  await page.keyboard.press("Home");
  const slow = await gifFramesIn(page, view, 4000);
  expect(
    (await page.$eval(`${bar} .gif-factor`, (each) => each.textContent)) ===
      "0.25×" &&
      slow > 1.5 &&
      slow < 3.5,
    `The view plays ${slow} frames a second at ¼×, not 2.5.`,
  );
  // A drag to the right end of the slider: 4×, and no large view.
  const range = await page.locator(`${bar} .gif-speed`).boundingBox();
  await page.mouse.move(range.x + 4, range.y + range.height / 2);
  await page.mouse.down();
  await page.mouse.move(range.x + range.width - 2, range.y + range.height / 2, {
    steps: 8,
  });
  await page.mouse.up();
  expect(
    (await page.$eval(`${bar} .gif-factor`, (each) => each.textContent)) ===
      "4×" &&
      !(await page.evaluate(() => document.querySelector("#media-sheet").open)),
    "A drag of the slider set no 4× or opened the view large.",
  );
  await page.click(`${bar} .gif-play`);
  const paused = await gifFramesIn(page, view, 1000);
  expect(paused === 0, `The paused view plays ${paused} frames a second.`);
  await page.click(`${bar} .gif-play`);
  // Large, at the same tempo; its arrows set the tempo of both, not the next picture.
  await page.click(view);
  await page.waitForSelector("#media-sheet[open] canvas.media-big.gif-frame", {
    timeout: 10_000,
  });
  const large = await gifFramesIn(page, "#media-sheet canvas.media-big", 2000);
  expect(
    (await page.$eval(
      "#media-sheet .gif-factor",
      (each) => each.textContent,
    )) === "4×" && large > 32,
    `The large view plays ${large} frames a second, not 40.`,
  );
  await page.focus("#media-sheet .gif-speed");
  await page.keyboard.press("ArrowLeft");
  const both = await page.evaluate(() => [
    document.querySelector("#media-sheet .gif-factor").textContent,
    document.querySelector("#messages .views:last-child .gif-factor")
      .textContent,
    Boolean(document.querySelector("#media-sheet canvas.media-big")),
  ]);
  expect(
    both[0] === "3×" && both[1] === "3×" && both[2],
    `ArrowLeft in the large view gave ${JSON.stringify(both)}.`,
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => !document.querySelector("#media-sheet").open,
    null,
    { timeout: 5_000 },
  );
  // A still view keeps its picture, without a slider.
  const still = await page.evaluate(() => {
    const paper = document.createElement("canvas");
    paper.width = 80;
    paper.height = 60;
    paper.getContext("2d").fillRect(0, 0, 80, 60);
    return paper.toDataURL("image/jpeg");
  });
  await app.evaluate(({ BrowserWindow }, url) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send("chat-event", {
      type: "views",
      title: "A still",
      pictures: [{ path: "e2e-still.jpg", key: "e2e-still", url }],
    });
  }, still);
  await page.waitForFunction(
    () =>
      document.querySelector("#messages .views:last-child img.view")?.complete,
    null,
    { timeout: 5_000 },
  );
  await page.waitForTimeout(300);
  expect(
    !(await page.$("#messages .views:last-child .gif-tempo")),
    "A still view has a tempo slider.",
  );
  // The phone: the GIF as a picture of the chat that its server serves, by the
  // stand-in of the picture model, then shown as a view, as the phone shows views.
  if (!(process.env.CI || process.env.PROMPTLINE_PHONE_HOST === "127.0.0.1")) {
    console.log(
      "The tempo slider of the phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
    );
    return;
  }
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-tempo-"));
  const file = path.join(folder, "tempo.gif");
  writeFileSync(file, gif);
  const was = await app.evaluate((_electron, file) => {
    const before = process.env.PROMPTLINE_PICTURE_STAND_IN;
    process.env.PROMPTLINE_PICTURE_STAND_IN = file;
    return before;
  }, file);
  const client = await mcpClient(page, "e2e-tempo");
  let phone = null;
  try {
    if (!client) {
      console.log(
        "The tempo slider of the phone goes untested here: another Promptline holds the port of MCP.",
      );
      return;
    }
    const { job } = await callTool(client, "generate_pictures", {
      prompt: "The bar goes round",
      count: 1,
    });
    await callTool(client, "wait_for_pictures", { job });
    phone = await pairPhone(page, app);
    await phone.emulateMedia({ reducedMotion: "no-preference" });
    const tile = "#messages [data-slides] [data-picture]";
    await phone.waitForSelector(tile, { timeout: 15_000 });
    const key = await phone.$$eval(
      tile,
      (tiles) => tiles[tiles.length - 1].dataset.picture,
    );
    // The row of a view, as phone/view.ts writes it, which comes again each time the
    // chat of the phone is drawn anew, as a view of the chat would. It is marked: the
    // chat of the phone shows the views of the steps before as well.
    await phone.evaluate((key) => {
      const messages = document.querySelector("#messages");
      const row = `<li class="message views" data-e2e="tempo"><p class="views-title">The bar goes round</p><button type="button" class="chat-picture view" data-picture="${key}" aria-label="View 1: The bar goes round"><img src="/api/picture?key=${encodeURIComponent(key)}" alt="" loading="lazy"></button></li>`;
      // Put back, it shows again in the middle of the chat, as a user keeps it there.
      const ensure = () => {
        if (!messages.querySelector('.message.views[data-e2e="tempo"]')) {
          messages.insertAdjacentHTML("beforeend", row);
          messages
            .querySelector('.message.views[data-e2e="tempo"]')
            .scrollIntoView({ block: "center" });
        }
      };
      new MutationObserver(ensure).observe(messages, { childList: true });
      ensure();
    }, key);
    const tempoRow = '#messages .views[data-e2e="tempo"]';
    const small = `${tempoRow} .chat-picture canvas.gif-frame`;
    await phone.waitForSelector(small, { timeout: 10_000 });
    // A view plays while it shows: in the middle of the chat, as a user scrolls to it.
    await phone.$eval(small, (canvas) =>
      canvas.scrollIntoView({ block: "center" }),
    );
    await phone.waitForTimeout(200);
    const onPhone = await gifFramesIn(phone, small, 2000);
    const howPhone =
      onPhone > 8 && onPhone < 12
        ? null
        : await phone.evaluate(
            async ({ small, colours }) => {
              const seen = [];
              let ticks = 0;
              let canvas = null;
              const start = performance.now();
              await new Promise((done) => {
                const step = () => {
                  ticks += 1;
                  const at = Math.round(performance.now() - start);
                  const now = document.querySelector(small);
                  if (now !== canvas) {
                    canvas = now;
                    const box = now?.getBoundingClientRect();
                    seen.push([
                      at,
                      "canvas",
                      document.querySelectorAll(small).length,
                      box && [box.top, box.height, innerHeight].map(Math.round),
                    ]);
                  }
                  if (now) {
                    const [r, g, b] = now
                      .getContext("2d")
                      .getImageData(10, 10, 1, 1).data;
                    const off = colours.map(
                      ([cr, cg, cb]) =>
                        (cr - r) ** 2 + (cg - g) ** 2 + (cb - b) ** 2,
                    );
                    const index = off.indexOf(Math.min(...off));
                    if (seen.at(-1)?.[1] !== index) {
                      seen.push([at, index]);
                    }
                  }
                  if (performance.now() - start < 1000) {
                    requestAnimationFrame(step);
                  } else {
                    done();
                  }
                };
                requestAnimationFrame(step);
              });
              const row = document.querySelector(small)?.closest(".views");
              const shown = document.querySelector(small);
              const boxes = [];
              for (
                let each = shown?.parentElement;
                each;
                each = each.parentElement
              ) {
                const style = getComputedStyle(each);
                if (
                  /auto|scroll|hidden|clip/.test(style.overflowY) ||
                  style.display === "none" ||
                  style.visibility === "hidden"
                ) {
                  const box = each.getBoundingClientRect();
                  boxes.push([
                    `${each.tagName}#${each.id}.${[...each.classList].join(".")}`,
                    style.overflowY,
                    Math.round(box.top),
                    Math.round(box.bottom),
                    each.scrollTop,
                    each.scrollHeight,
                    each.clientHeight,
                  ]);
                }
              }
              const box = shown?.getBoundingClientRect();
              const over = box
                ? document.elementFromPoint(box.left + 10, box.top + 10)
                : null;
              return {
                boxes,
                over: over
                  ? `${over.tagName}#${over.id}.${[...over.classList].join(".")}`
                  : null,
                body: document.body.className,
                ticks,
                seen,
                visible: document.visibilityState,
                still: matchMedia("(prefers-reduced-motion: reduce)").matches,
                play: row
                  ?.querySelector(".gif-play")
                  ?.getAttribute("aria-label"),
                factor: row?.querySelector(".gif-factor")?.textContent,
                rows: document.querySelectorAll("#messages .views").length,
                src: row?.querySelector("img")?.getAttribute("src"),
              };
            },
            { small, colours: GIF_COLOURS },
          );
    expect(
      howPhone === null,
      `The phone plays the view ${onPhone} frames a second at 1×, not 10: ${JSON.stringify(howPhone)}.`,
    );
    const slider = phone.locator(`${tempoRow} .gif-speed`);
    const sliderBox = await slider.boundingBox();
    await slider.click({
      position: { x: sliderBox.width - 3, y: sliderBox.height / 2 },
    });
    const phoneFast = await gifFramesIn(phone, small, 2000);
    const tapped = await phone.evaluate(
      (row) => ({
        factor: document.querySelector(`${row} .gif-factor`)?.textContent,
        viewer: document.querySelector("#viewer").open,
      }),
      tempoRow,
    );
    expect(
      tapped.factor === "4×" && phoneFast > 32 && !tapped.viewer,
      `A tap on the phone's slider played ${phoneFast} frames a second: ${JSON.stringify(tapped)}.`,
    );
    await phone.click(small);
    await phone.waitForSelector(
      "#viewer[open] canvas.viewer-picture.gif-frame",
      {
        timeout: 10_000,
      },
    );
    const inViewer = await gifFramesIn(
      phone,
      "#viewer canvas.viewer-picture",
      2000,
    );
    expect(
      (await phone.$eval("#viewer .gif-factor", (each) => each.textContent)) ===
        "4×" && inViewer > 32,
      `The viewer of the phone plays ${inViewer} frames a second, not 40.`,
    );
    // Zoomed, it plays on: the viewer closes from there.
    await viewerZoomSteps(phone, true);
    // The chat drawn anew plays on at once, at its tempo.
    const again = await phone.evaluate(async (row) => {
      const canvas = document.querySelector(`${row} canvas`);
      document.querySelector(row).remove();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const next = document.querySelector(`${row} canvas`);
      return {
        anew: Boolean(next) && next !== canvas,
        factor: document.querySelector(`${row} .gif-factor`)?.textContent,
      };
    }, tempoRow);
    expect(
      again.anew && again.factor === "4×",
      `The chat of the phone drawn anew shows the view as ${JSON.stringify(again)}.`,
    );
  } finally {
    if (phone) {
      await unpairPhone(page, phone);
    }
    if (client) {
      await client.close();
    }
    await app.evaluate((_electron, was) => {
      if (was === undefined) {
        delete process.env.PROMPTLINE_PICTURE_STAND_IN;
      } else {
        process.env.PROMPTLINE_PICTURE_STAND_IN = was;
      }
    }, was);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

/**
 * The search of the chat and the sheet of its pictures and PDFs, over a chat that has
 * a slideshow: Ctrl+F finds words from the newest, Enter goes to the one before, and a
 * picture of the sheet shows large, downloads where the user chooses, and is shown in
 * the chat; the save dialog answers with the file given.
 */
async function chatMediaSteps(page, app, saveTo) {
  await wholeChat(page);
  const mod =
    (await page.evaluate(() => document.body.dataset.platform)) === "darwin"
      ? "Meta"
      : "Control";
  // The draft chosen stands in the chat more than once: the user's message, the
  // answer of the stand-in that says it again, and the slideshow.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+F`);
  const focused = await page.evaluate(() =>
    document.activeElement?.classList.contains("chat-find-input"),
  );
  expect(focused, "Ctrl+F doesn't put the cursor in the search of the chat.");
  await page.keyboard.type("draft");
  const searched = () =>
    page.evaluate(() => {
      const now = CSS.highlights.get("chat-find-now");
      const range = now ? [...now][0] : null;
      const box = range?.getBoundingClientRect();
      const frame = document.querySelector("#messages").getBoundingClientRect();
      return {
        count: document.querySelector(".chat-find-count")?.textContent,
        found: CSS.highlights.get("chat-find")?.size ?? 0,
        now: now?.size ?? 0,
        words: range?.toString(),
        inView:
          !!box && box.top >= frame.top - 1 && box.bottom <= frame.bottom + 1,
        arrows: getComputedStyle(document.querySelector(".chat-find-step"))
          .display,
      };
    });
  const first = await searched();
  const total = first.found;
  expect(
    total >= 2 &&
      first.count === `${total} of ${total}` &&
      first.now === 1 &&
      /^draft$/i.test(first.words ?? "") &&
      first.inView &&
      first.arrows !== "none",
    `The search of the chat found ${JSON.stringify(first)}.`,
  );
  // Enter goes back, Shift+Enter forward, round at the ends.
  await page.keyboard.press("Enter");
  const earlier = await searched();
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  const round = await searched();
  await page.click('.chat-find-step[data-find="-1"]');
  const clicked = await searched();
  expect(
    earlier.count === `${total - 1} of ${total}` &&
      earlier.inView &&
      round.count === `1 of ${total}` &&
      clicked.count === `${total} of ${total}`,
    `The search of the chat went ${JSON.stringify([earlier, round, clicked].map((each) => each.count))}.`,
  );
  await page.fill(".chat-find-input", "no such words anywhere");
  const none = await searched();
  expect(
    none.count === "No match" && none.found === 0 && none.now === 0,
    `A search without a match shows ${JSON.stringify(none)}.`,
  );
  await page.focus(".chat-find-input");
  await page.keyboard.press("Escape");
  const ended = await page.evaluate(() => ({
    value: document.querySelector(".chat-find-input").value,
    found: CSS.highlights.has("chat-find"),
    arrows: getComputedStyle(document.querySelector(".chat-find-step")).display,
  }));
  expect(
    ended.value === "" && !ended.found && ended.arrows === "none",
    `Escape left the search as ${JSON.stringify(ended)}.`,
  );

  // The sheet: each picture of the chat as a tile, the newest first, each file as a row.
  await page.click(".chat-media-open");
  await page.waitForSelector("#media-sheet[open] .media-tile img");
  const sheet = await page.evaluate(() => {
    const shows = [...document.querySelectorAll("#messages .slideshow")];
    const newest = shows[shows.length - 1];
    return {
      tiles: document.querySelectorAll("#media-sheet .media-tile").length,
      pictures: document.querySelectorAll(
        "#messages .slideshow .slide-files [data-path]",
      ).length,
      files: document.querySelectorAll("#media-sheet .media-file").length,
      downloads: document.querySelectorAll("#messages > .message.download")
        .length,
      first: document.querySelector("#media-sheet .media-tile img")?.src,
      newest: newest?.querySelector(".slide-files [data-path]")?.dataset.url,
      title: document.querySelector("#media-title")?.textContent,
    };
  });
  expect(
    sheet.tiles === sheet.pictures &&
      sheet.tiles >= 3 &&
      sheet.files === sheet.downloads &&
      sheet.first === sheet.newest &&
      sheet.title === "Pictures and PDFs of the chat",
    `The sheet of the pictures shows ${JSON.stringify({ ...sheet, first: sheet.first?.slice(0, 40), newest: sheet.newest?.slice(0, 40) })}.`,
  );
  // The PDFs of one name as one, the newest with its date, the older ones folded under
  // it, to unfold and open.
  const versions = await page.evaluate(() => {
    const names = [
      ...document.querySelectorAll(
        "#messages > .message.download .download-name",
      ),
    ].map((name) => name.textContent);
    const outer = document.querySelector(
      "#media-sheet .media-heading + .media-files",
    );
    const top = [...(outer?.children ?? [])].filter((row) =>
      row.classList.contains("media-file"),
    );
    return {
      names: new Set(names).size,
      kugel: names.filter((name) => name === "Kugel.pdf").length,
      top: top.length,
      newest: top
        .find(
          (row) =>
            row.querySelector(".media-name")?.textContent === "Kugel.pdf",
        )
        ?.querySelector(".media-size")?.textContent,
      older: [...document.querySelectorAll("#media-sheet .media-older")].map(
        (fold) => ({
          summary: fold.querySelector("summary")?.textContent,
          rows: fold.querySelectorAll(".media-file").length,
          open: fold.querySelector("details")?.open,
          shown: fold.querySelector(".media-file")?.checkVisibility(),
        }),
      ),
    };
  });
  expect(
    versions.kugel >= 2 &&
      versions.top === versions.names &&
      /^PDF · \d.* · \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}$/.test(versions.newest) &&
      versions.older.some(
        (fold) =>
          fold.rows === versions.kugel - 1 &&
          fold.summary ===
            (fold.rows === 1
              ? "1 older version"
              : `${fold.rows} older versions`) &&
          !fold.open &&
          !fold.shown,
      ),
    `The sheet shows the versions of the guides as ${JSON.stringify(versions)}.`,
  );
  await page.locator("#media-sheet .media-older summary").first().click();
  const unfolded = await page.evaluate(() =>
    document
      .querySelector("#media-sheet .media-older .media-file")
      ?.checkVisibility(),
  );
  expect(unfolded, "A click on the older versions didn't unfold them.");
  // A click shows one large, whole as its file is, and the arrow keys go on.
  await page.locator("#media-sheet .media-tile .media-view").first().click();
  await page.waitForFunction(() => {
    const big = document.querySelector("#media-sheet .media-big");
    return big?.complete && big.naturalWidth === 96;
  });
  await page.keyboard.press("ArrowRight");
  const stepped = await page.evaluate(
    () => document.querySelector("#media-sheet .media-count")?.textContent,
  );
  expect(
    stepped === `2 / ${sheet.tiles}`,
    `The arrow key showed picture "${stepped}" of the sheet.`,
  );
  // Download saves it where the user chooses.
  await page.click('#media-sheet [data-media-act="download"]');
  await page
    .locator('#media-sheet [data-media-act="download"][data-done="saved"]')
    .waitFor({ timeout: 10_000 });
  const saved = await app.evaluate((_electron, file) => {
    const fs = process.getBuiltinModule("node:fs");
    const size = fs.statSync(file).size;
    fs.rmSync(file);
    return { size, asked: globalThis.e2eSaveAsked?.defaultPath };
  }, saveTo);
  expect(
    saved.size > 0 && /\.(png|jpe?g)$/i.test(saved.asked ?? ""),
    `The picture of the sheet downloaded as ${JSON.stringify(saved)}.`,
  );
  // Escape goes back to all of them, and a second closes the sheet.
  await page.keyboard.press("Escape");
  const back = await page.evaluate(() => ({
    open: document.querySelector("#media-sheet").open,
    tiles: document.querySelectorAll("#media-sheet .media-tile").length,
  }));
  expect(
    back.open && back.tiles === sheet.tiles,
    `Escape in a picture of the sheet left ${JSON.stringify(back)}.`,
  );
  // Escape goes back also when the focus has left the sheet.
  await page.locator("#media-sheet .media-tile .media-view").first().click();
  await page.waitForSelector("#media-sheet .media-big");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Escape");
  const unfocused = await page.evaluate(() => ({
    open: document.querySelector("#media-sheet").open,
    tiles: document.querySelectorAll("#media-sheet .media-tile").length,
  }));
  expect(
    unfocused.open && unfocused.tiles === sheet.tiles,
    `Escape in a picture of the sheet without the focus left ${JSON.stringify(unfocused)}.`,
  );
  // Show in Chat closes the sheet and shows the picture in its slideshow, marked.
  await page.locator("#media-sheet .media-tile .media-view").nth(2).click();
  await page.click('#media-sheet [data-media-act="find"]');
  await page.waitForSelector("#media-sheet:not([open])", { state: "attached" });
  const shown = await page.evaluate(() => {
    const shows = [...document.querySelectorAll("#messages .slideshow")];
    const newest = shows[shows.length - 1];
    const box = newest.getBoundingClientRect();
    const frame = document.querySelector("#messages").getBoundingClientRect();
    return {
      marked: newest.classList.contains("media-found"),
      index: newest.dataset.index,
      inView: box.bottom > frame.top && box.top < frame.bottom,
      panel: document
        .querySelector('[data-panel="chat"]')
        ?.getAttribute("aria-selected"),
    };
  });
  expect(
    shown.marked &&
      shown.index === "2" &&
      shown.inView &&
      shown.panel === "true",
    `Show in Chat showed ${JSON.stringify(shown)}.`,
  );
  // Read further up, the arrow over the end of the chat jumps back to the newest
  // message, and goes.
  await page.evaluate(() => {
    document.querySelector("#messages").scrollTop = 0;
  });
  await page.waitForSelector("#panel-chat .chat-end[data-shown] .chat-to-end", {
    state: "visible",
    timeout: 5_000,
  });
  await page.click("#panel-chat .chat-to-end");
  await page.waitForFunction(
    () => {
      const list = document.querySelector("#messages");
      return (
        list.scrollHeight - list.scrollTop - list.clientHeight < 4 &&
        !document.querySelector("#panel-chat .chat-end[data-shown]")
      );
    },
    null,
    { timeout: 5_000 },
  );
}

/**
 * Makes the chat talk to a stand-in for Claude Code in a folder, which says again what
 * it heard, so that a test sees what the agent reads, or another stand-in of the
 * fixtures by its name; gives the settings to put back.
 */
async function useEchoAgent(page, folder, stand = "echo-claude") {
  const echo = fileURLToPath(
    new URL(`./fixtures/${stand}.mjs`, import.meta.url),
  );
  const echoClaude = path.join(
    folder,
    process.platform === "win32" ? `${stand}.cmd` : stand,
  );
  writeFileSync(
    echoClaude,
    process.platform === "win32"
      ? `@node "${echo}" %*\r\n`
      : `#!/bin/sh\nexec node "${echo}" "$@"\n`,
  );
  chmodSync(echoClaude, 0o755);
  const { claudeCommand, chatAgent } = await page.evaluate(() =>
    window.app.settings(),
  );
  await page.evaluate(
    (command) =>
      window.app.setSettings({ claudeCommand: command, chatAgent: "claude" }),
    echoClaude,
  );
  return { claudeCommand, chatAgent };
}

/**
 * Waits until the agent said words in the chat of the window and its turn ended, as a
 * message sent while it works steers it, and files wait for the next message then.
 */
async function agentSays(page, words) {
  try {
    await page.waitForFunction(
      (said) =>
        !document.body.classList.contains("thinking") &&
        [...document.querySelectorAll("#messages .message.agent")].some(
          (message) => message.textContent.includes(said),
        ),
      words,
      { timeout: 20_000 },
    );
  } catch {
    const seen = await page.evaluate(() => ({
      working: document.body.classList.contains("thinking"),
      waiting: document.querySelector(".pending-files")?.textContent ?? "",
      last: [...document.querySelectorAll("#messages .message")]
        .slice(-3)
        .map((each) => `${each.className}: ${each.textContent.slice(0, 400)}`),
    }));
    expect(false, `The agent didn't say "${words}": ${JSON.stringify(seen)}`);
  }
}

/** Draws a stroke with the mouse through points of the paper, each from 0 to 1. */
async function sketchStroke(target, paper, points) {
  const box = await target.locator(paper).boundingBox();
  const at = ([x, y]) => [box.x + x * box.width, box.y + y * box.height];
  const [first, ...rest] = points.map(at);
  await target.mouse.move(...first);
  await target.mouse.down();
  for (const point of rest) {
    await target.mouse.move(...point, { steps: 5 });
  }
  await target.mouse.up();
}

/** What the agent heard last in the chat of the window, as it was written. */
function lastHeard(page) {
  return page.evaluate(
    () =>
      [...document.querySelectorAll("#messages .message.agent")].at(-1)?.dataset
        .text ?? "",
  );
}

/** How many pixels of a part of the paper of a pad hold ink, the part from 0 to 1. */
function inkIn(target, ink, part) {
  return target.$eval(
    ink,
    (canvas, [x, y, width, height]) => {
      const { data } = canvas
        .getContext("2d")
        .getImageData(
          Math.round(x * canvas.width),
          Math.round(y * canvas.height),
          Math.max(1, Math.round(width * canvas.width)),
          Math.max(1, Math.round(height * canvas.height)),
        );
      let inked = 0;
      for (let at = 3; at < data.length; at += 4) {
        inked += data[at] > 0 ? 1 : 0;
      }
      return inked;
    },
    part,
  );
}

/**
 * A text and a dimension on the pad of the window, as a user writes them: the text
 * tool and a click put a field where the text begins, Enter puts it on the paper and
 * the sheet stays; the dimension's field offers its length in mm, which the user types
 * over. The eraser takes the text away whole, and Undo brings it back.
 */
async function sketchMarkSteps(page, paper) {
  const field = "#sketch-sheet .sketch-type";
  const box = await page.locator(paper).boundingBox();
  await page.click('#sketch-sheet [data-sketch-tool="text"]');
  await page.mouse.click(box.x + box.width * 0.1, box.y + box.height * 0.8);
  await page.waitForSelector(`${field}:not([hidden])`);
  await page.keyboard.type("Lid");
  await page.keyboard.press("Enter");
  const typed = await page.evaluate(
    (field) => ({
      open: document.querySelector("#sketch-sheet").open,
      hidden: document.querySelector(field).hidden,
    }),
    field,
  );
  expect(
    typed.open && typed.hidden,
    `Enter in the field of a text left ${JSON.stringify(typed)}.`,
  );
  const words = [0.09, 0.76, 0.12, 0.08];
  const before = await inkIn(page, paper, words);
  await page.click('#sketch-sheet [data-sketch-tool="dimension"]');
  await sketchStroke(page, paper, [
    [0.2, 0.92],
    [0.8, 0.92],
  ]);
  await page.waitForSelector(`${field}:not([hidden])`);
  const offered = await page.$eval(field, (input) => input.value);
  expect(
    /^\d+(\.\d)? mm$/.test(offered),
    `The field of the dimension offered "${offered}".`,
  );
  await page.keyboard.type("30 mm");
  await page.keyboard.press("Enter");
  // The eraser over the text takes it away whole; Undo brings it back.
  await page.click('#sketch-sheet [data-sketch-tool="eraser"]');
  await sketchStroke(page, paper, [
    [0.1, 0.8],
    [0.11, 0.8],
  ]);
  const erased = await inkIn(page, paper, words);
  await page.click('#sketch-sheet [data-sketch="undo"]');
  const back = await inkIn(page, paper, words);
  expect(
    before > 20 && erased === 0 && back === before,
    `The text had ${before} pixels, ${erased} after the eraser and ${back} after Undo.`,
  );
}

/**
 * Draw on It in the window, as a user goes: a picture of a slideshow large in the
 * sheet of the pictures, then the pad over it, whole, the picture chosen in its list;
 * a text and a dimension on it, in pixels, and the agent hears which picture the
 * sketch marks up. Then an animation of the chat from the list of the pad, whose
 * frame the agent hears.
 */
async function sketchOnPictureSteps(page) {
  const paper = "#sketch-sheet .sketch-ink";
  await page.click(".chat-media-open");
  await page.waitForSelector("#media-sheet[open] .media-tile img");
  const at = await page.evaluate(() => {
    const urls = new Set(
      [
        ...document.querySelectorAll(
          "#messages .slideshow .slide-files [data-path]",
        ),
      ].map((file) => file.dataset.url),
    );
    return [...document.querySelectorAll("#media-sheet .media-tile")].findIndex(
      (tile) => urls.has(tile.querySelector("img")?.getAttribute("src")),
    );
  });
  if (at < 0) {
    console.log(
      "Draw on It goes untested in the window: the chat has no slideshow.",
    );
    await page.keyboard.press("Escape");
    return;
  }
  await page.locator("#media-sheet .media-tile .media-view").nth(at).click();
  // The pad takes the shape of the picture shown large, whole.
  const large = await page.waitForFunction(
    () => {
      const big = document.querySelector("#media-sheet .media-big");
      return big?.complete && big.naturalWidth > 0
        ? big.naturalWidth / big.naturalHeight
        : null;
    },
    null,
    { timeout: 10_000 },
  );
  const shape = await large.jsonValue();
  await page.click('#media-sheet [data-media-act="draw"]');
  await page.waitForSelector("#sketch-sheet[open] .sketch-ink");
  const opened = await page.evaluate(() => {
    const ink = document.querySelector("#sketch-sheet .sketch-ink");
    const list = document.querySelector("#sketch-sheet [data-sketch-place]");
    return {
      media: document.querySelector("#media-sheet").open,
      place: list?.value,
      ground: document.querySelector('#sketch-sheet [data-ground="drawing"]')
        ?.textContent,
      shape: ink.width / ink.height,
      choices: [...(list?.options ?? [])].map((option) => option.value),
    };
  });
  expect(
    !opened.media &&
      /^picture:\d+$/.test(opened.place ?? "") &&
      opened.ground === "Picture" &&
      Math.abs(opened.shape - shape) < 0.02 &&
      opened.choices.includes("view"),
    `Draw on It opened the pad over a picture of the shape ${shape} as ${JSON.stringify(opened)}.`,
  );
  const box = await page.locator(paper).boundingBox();
  await page.click('#sketch-sheet [data-sketch-tool="text"]');
  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await page.waitForSelector("#sketch-sheet .sketch-type:not([hidden])");
  await page.keyboard.type("thicker");
  await page.keyboard.press("Enter");
  await page.click('#sketch-sheet [data-sketch-tool="dimension"]');
  await sketchStroke(page, paper, [
    [0.2, 0.8],
    [0.8, 0.8],
  ]);
  await page.waitForSelector("#sketch-sheet .sketch-type:not([hidden])");
  // Over a picture of the chat, no length in mm to offer.
  const offered = await page.$eval(
    "#sketch-sheet .sketch-type",
    (input) => input.value,
  );
  await page.keyboard.type("12 mm");
  await page.keyboard.press("Enter");
  await page.click('#sketch-sheet [data-sketch="send"]');
  await page.waitForSelector(".pending-files .pending-file .file-thumb");
  await page.fill('.composer textarea[name="prompt"]', "Make this thicker");
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await agentSays(page, "a mark-up of");
  const heard = await lastHeard(page);
  expect(
    offered === "" &&
      /- \S+Sketch\.png: a mark-up of picture \d+ of \d+ that generate_pictures made, \S+ \(its key in the chat: [\w-]+\): drawn over that picture/.test(
        heard,
      ) &&
      /in pixels of the sketch from its top left:\n {2}- text "thicker" in \w+, beginning at pixel \d+, \d+ \(\d+ % from the left, \d+ % from the top\)\n {2}- dimension "12 mm" in \w+, from pixel/.test(
        heard,
      ) &&
      /A mark-up of a picture of the chat asks for a change/.test(heard),
    `For a mark-up the agent heard ${heard.slice(0, 1600)} (offered "${offered}").`,
  );
  // An animation from the list of the pad: the frame that the chat shows.
  const views = await page.evaluate(
    () => document.querySelectorAll("#messages img.view[data-path]").length,
  );
  if (views === 0) {
    console.log(
      "The frame of an animation goes untested: the chat has no view.",
    );
    return;
  }
  await page.click(".composer .sketch");
  await page.waitForSelector("#sketch-sheet[open] [data-sketch-place]");
  // The list offers the pictures of the chat as the sheet of the pictures does, the
  // newest row first; the place of the newest animation among them.
  const gif = await page.evaluate(() => {
    const rows = [
      ...document.querySelectorAll(
        "#messages > .slideshow, #messages > .message.download, #messages > .message.views",
      ),
    ].reverse();
    const kinds = rows.flatMap((row) =>
      row.classList.contains("views")
        ? [...row.querySelectorAll("img.view")].map((view) =>
            /\.gif$/i.test(view.dataset.path ?? "") ? "gif" : "view",
          )
        : row.classList.contains("slideshow")
          ? [...row.querySelectorAll(".slide-files [data-path]")].map(
              () => "slide",
            )
          : [],
    );
    const at = kinds.indexOf("gif");
    return at >= 0 && at < 8 ? `picture:${at}` : null;
  });
  if (!gif) {
    console.log(
      "The frame of an animation goes untested: no animation among the newest.",
    );
    await page.click('#sketch-sheet [data-sketch="cancel"]');
    return;
  }
  await page.selectOption("#sketch-sheet [data-sketch-place]", gif);
  await page.waitForFunction(
    () =>
      document.querySelector('#sketch-sheet [data-ground="drawing"]')
        ?.textContent === "Picture",
    null,
    { timeout: 10_000 },
  );
  await sketchStroke(page, paper, [
    [0.3, 0.3],
    [0.6, 0.5],
  ]);
  await page.click('#sketch-sheet [data-sketch="send"]');
  await page.waitForSelector(".pending-files .pending-file");
  await page.fill('.composer textarea[name="prompt"]', "This frame");
  await page.press('.composer textarea[name="prompt"]', "Enter");
  await agentSays(page, "This frame");
  const frame = await lastHeard(page);
  expect(
    /: a mark-up of [^\n]*: drawn over that picture, whole and as wide and high as it, as frame \d+ of the \d+ of the animation showed\./.test(
      frame,
    ),
    `For an animation the agent heard ${frame.slice(0, 1200)}.`,
  );
}

/**
 * Draw on It on the phone, as a user goes with a finger: a picture of the chat whole in
 * the viewer, then the pad over it with a text; and a dimension over the plate, whose
 * field offers its length in mm. Both go with one message, and the agent hears which
 * picture the first marks up and where the dimension lies in mm.
 */
async function phoneMarkUpSteps(page, phone) {
  await phone.click(".media-open");
  const pictures = await phone
    .waitForFunction(
      () => {
        const tile = document.querySelector("#media[open] .media-grid img");
        return tile?.complete && tile.naturalWidth > 0;
      },
      null,
      { timeout: 10_000 },
    )
    .then(
      () => true,
      () => false,
    );
  if (!pictures) {
    console.log(
      "Draw on It goes untested on the phone: its chat has no picture.",
    );
    await phone.click(".media-close");
    return;
  }
  await phone.locator("#media .media-grid .chat-picture").first().click();
  await phone.waitForFunction(
    () => {
      const whole = document.querySelector("#viewer[open] .viewer-picture");
      return whole?.complete && whole.naturalWidth > 0;
    },
    null,
    { timeout: 10_000 },
  );
  await phone.click("#viewer .viewer-draw");
  await phone.waitForSelector("#sketch[open] .sketch-ink");
  const opened = await phone.evaluate(() => ({
    viewer: document.querySelector("#viewer").open,
    media: document.querySelector("#media").open,
    place: document.querySelector("#sketch [data-sketch-place]")?.value,
    ground: document.querySelector('#sketch [data-ground="drawing"]')
      ?.textContent,
  }));
  expect(
    !opened.viewer &&
      !opened.media &&
      /^picture:\d+$/.test(opened.place ?? "") &&
      opened.ground === "Picture",
    `Draw on It opened the pad of the phone as ${JSON.stringify(opened)}.`,
  );
  const pad = await phone.locator("#sketch .sketch-ink").boundingBox();
  await phone.click('#sketch [data-sketch-tool="text"]');
  await phone.mouse.click(pad.x + pad.width * 0.3, pad.y + pad.height * 0.4);
  await phone.waitForSelector("#sketch .sketch-type:not([hidden])");
  await phone.keyboard.type("here");
  await phone.keyboard.press("Enter");
  await phone.click('#sketch [data-sketch="send"]');
  await phone.waitForFunction(
    () => document.querySelectorAll("#photos .photo-chip").length === 1,
  );
  await phone.click("#composer .sketch-open");
  await phone.waitForSelector("#sketch[open] .sketch-ink");
  await phone.click('#sketch [data-sketch-tool="dimension"]');
  await sketchStroke(phone, "#sketch .sketch-ink", [
    [0.2, 0.5],
    [0.7, 0.5],
  ]);
  await phone.waitForSelector("#sketch .sketch-type:not([hidden])");
  const offered = await phone.$eval(
    "#sketch .sketch-type",
    (input) => input.value,
  );
  await phone.keyboard.type("40 mm");
  // Add to Chat takes the dimension still in its field, with no Enter first.
  await phone.click('#sketch [data-sketch="send"]');
  await phone.waitForFunction(
    () => document.querySelectorAll("#photos .photo-chip").length === 2,
  );
  await phone.fill('#composer textarea[name="prompt"]', "Marked by finger");
  await phone.click("#composer .send");
  await agentSays(page, "Marked by finger");
  const heard = await lastHeard(page);
  expect(
    /^\d+(\.\d)? mm$/.test(offered) &&
      /: a mark-up of [^\n]*\(its key in the chat: [\w-]+\): drawn over that picture/.test(
        heard,
      ) &&
      /- text "here" in black, beginning at pixel/.test(heard) &&
      /- dimension "40 mm" in black, from x = -?[\d.]+ mm, y = -?[\d.]+ mm to x = -?[\d.]+ mm, y = -?[\d.]+ mm/.test(
        heard,
      ),
    `From the phone's mark-up the agent heard ${heard.slice(0, 1600)} (offered "${offered}").`,
  );
}

/**
 * A sketch for the chat, as a user goes: Sketch beside the paperclip opens the pad over
 * the drawing, faint; a stroke of the pen, an ellipse in red; Clear empties it, which
 * Add to Chat then refuses, and Undo brings it back; Add to Chat puts it as a chip into
 * the field, and the message goes to the agent with the sketch and where it lies in mm.
 * A sketch on blank paper is an idea without a place. On a paired phone, the pencil
 * beside the camera does the same with a finger.
 */
async function sketchSteps(page, app) {
  // The chat needs the server of MCP, which another Promptline may hold.
  if ((await page.evaluate(() => window.app.mcpClients())).url === null) {
    console.log(
      "The sketch of the chat goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const home = mkdtempSync(path.join(tmpdir(), "promptline-sketch-"));
  const restore = await useEchoAgent(page, home);
  try {
    await page.click('[data-panel="chat"]');
    await page.click(".composer .sketch");
    await page.waitForSelector("#sketch-sheet[open] .sketch-ink");
    const opened = await page.evaluate(() => ({
      ground: document.querySelector(
        '#sketch-sheet [data-ground][aria-pressed="true"]',
      )?.dataset.ground,
      add: document.querySelector('#sketch-sheet [data-sketch="send"]')
        .disabled,
    }));
    expect(
      opened.ground === "drawing" && opened.add,
      `The pad opened as ${JSON.stringify(opened)}.`,
    );
    const paper = "#sketch-sheet .sketch-ink";
    await sketchStroke(page, paper, [
      [0.2, 0.3],
      [0.4, 0.25],
      [0.6, 0.3],
    ]);
    await page.click('#sketch-sheet [data-color="red"]');
    await page.click('#sketch-sheet [data-sketch-tool="ellipse"]');
    await sketchStroke(page, paper, [
      [0.4, 0.5],
      [0.6, 0.7],
    ]);
    const disabled = () =>
      page.evaluate(
        () =>
          document.querySelector('#sketch-sheet [data-sketch="send"]').disabled,
      );
    await page.click('#sketch-sheet [data-sketch="clear"]');
    const cleared = await disabled();
    await page.click('#sketch-sheet [data-sketch="undo"]');
    expect(
      cleared && !(await disabled()),
      "Clear and Undo don't empty the pad and bring it back.",
    );
    // A shortcut of the canvas does nothing behind the pad: R chooses no rectangle.
    await page.keyboard.press("r");
    expect(
      (await page.evaluate(
        () => document.querySelector("#canvas").dataset.activeTool,
      )) !== "rect",
      "A key behind the pad of the sketch chose a tool of the canvas.",
    );
    await sketchMarkSteps(page, paper);
    await page.click('#sketch-sheet [data-sketch="send"]');
    await page.waitForSelector("#sketch-sheet:not([open])", {
      state: "attached",
    });
    await page.waitForSelector(".pending-files .pending-file .file-thumb");
    await page.fill('.composer textarea[name="prompt"]', "A lid like this");
    await page.press('.composer textarea[name="prompt"]', "Enter");
    await agentSays(page, "The user drew this sketch by hand");
    const heard = await page.evaluate(
      () =>
        [...document.querySelectorAll("#messages .message.agent")].at(-1)
          ?.textContent ?? "",
    );
    const file = heard.match(/- (\S+Sketch\.png): over a faint picture/)?.[1];
    const bytes = file ? readFileSync(file) : null;
    expect(
      /left edge lies at x = -?[\d.]+ mm/.test(heard) &&
        /One pixel of it is [\d.]+ mm/.test(heard) &&
        bytes?.subarray(1, 4).toString() === "PNG",
      `The agent heard ${heard.slice(0, 600)}.`,
    );
    // The text and the dimension as lines of their own, in mm of the drawing.
    const written = await lastHeard(page);
    const mm = "-?[\\d.]+ mm";
    expect(
      new RegExp(
        `Written on it by the user, in mm of the drawing:\\n  - text "Lid" in red, beginning at x = ${mm}, y = ${mm}\\n  - dimension "30 mm" in red, from x = ${mm}, y = ${mm} to x = ${mm}, y = ${mm}, [\\d.]+ mm long as drawn`,
      ).test(written) && /A text or a dimension says in words/.test(written),
      `The agent read the text and the dimension as ${written.slice(0, 1600)}.`,
    );
    // On blank paper: an idea, which has no place.
    await page.click(".composer .sketch");
    await page.waitForSelector("#sketch-sheet[open] .sketch-ink");
    await page.click('#sketch-sheet [data-ground="blank"]');
    await sketchStroke(page, paper, [
      [0.3, 0.5],
      [0.5, 0.3],
      [0.7, 0.5],
    ]);
    await page.click('#sketch-sheet [data-sketch="send"]');
    await page.waitForSelector(".pending-files .pending-file");
    await page.press('.composer textarea[name="prompt"]', "Enter");
    await agentSays(page, "on blank paper, so an idea alone");
    await sketchOnPictureSteps(page);
    const phone = await pairPhone(page, app);
    if (!phone) {
      console.log(
        "The sketch on the phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
      );
      return;
    }
    try {
      await phone.click("#composer .sketch-open");
      await phone.waitForSelector("#sketch[open] .sketch-ink");
      await sketchStroke(phone, "#sketch .sketch-ink", [
        [0.2, 0.4],
        [0.5, 0.2],
        [0.8, 0.4],
      ]);
      await phone.click('#sketch [data-sketch="send"]');
      await phone.waitForSelector("#photos .photo-chip");
      await phone.fill('#composer textarea[name="prompt"]', "A lid by finger");
      await phone.click("#composer .send");
      await agentSays(page, "A lid by finger");
      const fromPhone = await page.evaluate(
        () =>
          [...document.querySelectorAll("#messages .message.agent")].at(-1)
            ?.textContent ?? "",
      );
      expect(
        fromPhone.includes("The user drew this sketch by hand") &&
          /over a faint picture of the drawing/.test(fromPhone),
        `From the phone the agent heard ${fromPhone.slice(0, 600)}.`,
      );
      await phoneMarkUpSteps(page, phone);
    } finally {
      await unpairPhone(page, phone);
    }
  } finally {
    await page.evaluate(
      (restored) => window.app.setSettings(restored),
      restore,
    );
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** A field of a protocol buffer: a number as a varint, else bytes or text by their length. */
function protoField(field, value) {
  const varint = (number) => {
    const bytes = [];
    let rest = number;
    do {
      bytes.push((rest % 128) + (rest >= 128 ? 128 : 0));
      rest = Math.floor(rest / 128);
    } while (rest > 0);
    return Buffer.from(bytes);
  };
  if (typeof value === "number") {
    return Buffer.concat([varint(field * 8), varint(value)]);
  }
  const data = typeof value === "string" ? Buffer.from(value) : value;
  return Buffer.concat([varint(field * 8 + 2), varint(data.length), data]);
}

/**
 * A model of depth maps of a few hundred bytes in ONNX, which stands in for Depth
 * Anything, so that no test downloads it: the mean of the three colours as it gets
 * them, which makes the light parts of a picture near. Written here, as the checks
 * keep binary files out of the repository.
 */
function tinyDepthModel() {
  const message = (...fields) => Buffer.concat(fields);
  const valueInfo = (name, dims) =>
    message(
      protoField(1, name),
      // A tensor of floats of its dimensions, named where they vary.
      protoField(
        2,
        protoField(
          1,
          message(
            protoField(1, 1),
            protoField(
              2,
              message(
                ...dims.map((dim) =>
                  protoField(
                    1,
                    typeof dim === "number"
                      ? protoField(1, dim)
                      : protoField(2, dim),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  const mean = message(
    protoField(1, "pixel_values"),
    protoField(2, "predicted_depth"),
    protoField(3, "mean"),
    protoField(4, "ReduceMean"),
    protoField(
      5,
      message(protoField(1, "axes"), protoField(8, 1), protoField(20, 7)),
    ),
    protoField(
      5,
      message(protoField(1, "keepdims"), protoField(3, 0), protoField(20, 2)),
    ),
  );
  const graph = message(
    protoField(1, mean),
    protoField(2, "depth"),
    protoField(11, valueInfo("pixel_values", ["batch", 3, "height", "width"])),
    protoField(12, valueInfo("predicted_depth", ["batch", "height", "width"])),
  );
  return message(
    protoField(1, 8),
    protoField(2, "promptline-e2e"),
    protoField(7, graph),
    protoField(8, message(protoField(1, ""), protoField(2, 13))),
  );
}

/** A PNG in grey that runs from black on the left to white on the right. */
function rampPng(width, height) {
  const row = width * 3 + 1;
  const raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      raw.fill(
        Math.round((255 * x) / (width - 1)),
        y * row + 1 + x * 3,
        y * row + 4 + x * 3,
      );
    }
  }
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "ascii");
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** The size of a picture and the grey at points given as parts of its width and height. */
function greysAt(page, src, points) {
  return page.evaluate(
    async ({ src, points }) => {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("The picture didn't load."));
        image.src = src;
      });
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return {
        width: image.width,
        height: image.height,
        greys: points.map(
          ([x, y]) =>
            context.getImageData(
              Math.floor(x * image.width),
              Math.floor(y * image.height),
              1,
              1,
            ).data[0],
        ),
      };
    },
    { src, points },
  );
}

/**
 * Depth maps, as a user makes them for relief engraving: a photo of a ball in front of
 * a box selected, the button of the inspector downloads the model once, while the bar
 * above the canvas says how far it came, here a tiny one of this test from a server
 * of its own, never the real one; the depth map lies right above the photo, as large,
 * in grey, engraved and selected, one step that undo takes back. The menu makes
 * another, make_depth_map makes it again inverted in its place, and the button of the
 * bar makes it again with the picture model, which a file stands in for here, so that
 * no test asks a real one. With the picture model off, the tool says so.
 */
async function depthSteps(page, app) {
  const started = Date.now();
  const model = tinyDepthModel();
  const server = createServer((request, response) => {
    if (request.url !== "/depth.onnx") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "content-type": "application/octet-stream",
      "content-length": model.length,
    });
    response.end(model);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-depth-"));
  const drawn = path.join(folder, "drawn.png");
  writeFileSync(drawn, rampPng(32, 24));
  const environment = {
    PROMPTLINE_DEPTH_MODEL_URL: `http://127.0.0.1:${server.address().port}/depth.onnx`,
    PROMPTLINE_DEPTH_MODEL_SHA256: createHash("sha256")
      .update(model)
      .digest("hex"),
    PROMPTLINE_PICTURE_STAND_IN: drawn,
  };
  // The main process reads them at each depth map, so that they count from now on.
  await app.evaluate((_electron, set) => {
    Object.assign(process.env, set);
  }, environment);
  const { pictureModel } = await page.evaluate(() => window.app.settings());
  const client = await mcpClient(page, "e2e-depth");
  try {
    const src = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 48;
      const context = canvas.getContext("2d");
      context.fillStyle = "#202020";
      context.fillRect(0, 0, 64, 48);
      // A box behind, then a shaded ball in front of it.
      context.fillStyle = "#808080";
      context.fillRect(32, 6, 28, 30);
      const ball = context.createRadialGradient(22, 22, 2, 24, 26, 16);
      ball.addColorStop(0, "#ffffff");
      ball.addColorStop(1, "#606060");
      context.fillStyle = ball;
      context.beginPath();
      context.arc(24, 26, 16, 0, 2 * Math.PI);
      context.fill();
      return canvas.toDataURL("image/png");
    });
    const refused = await page.evaluate(async (src) => {
      const shown = await window.app.document();
      const layer =
        shown.layers.find((each) => each.visible && !each.locked) ??
        shown.layers[0];
      return window.app.edit("A photo", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        {
          type: "add-object",
          layer: layer.id,
          index: 0,
          object: {
            id: "depth-photo",
            kind: "image",
            name: "Muster",
            transform: [1, 0, 0, 1, 20, 20],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 64,
            height: 48,
            src,
          },
        },
      ]);
    }, src);
    expect(!refused, `The photo was refused: ${refused}.`);
    await page.evaluate(() => {
      globalThis.depthLooks = [];
      // What the bar shows at each stage, read after the window's own listener.
      window.app.onDepthProgress((look) => {
        const bar = document.querySelector("#depth-look");
        const remake = bar?.querySelector(".depth-remake");
        globalThis.depthLooks.push({
          kind: look.kind,
          id: look.id ?? null,
          method: look.method ?? null,
          reason: look.reason ?? null,
          shown: bar?.hidden === false,
          title: bar?.querySelector(".title")?.textContent ?? "",
          detail: bar?.querySelector(".depth-detail")?.textContent ?? "",
          meter: bar?.querySelector("progress")?.hidden === false,
          remake: remake && !remake.hidden ? remake.textContent : null,
        });
      });
    });
    const selectAll = () =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send(
          "menu-command",
          "select-all",
        ),
      );
    await selectAll();
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas")?.dataset.selected === "depth-photo",
    );
    await page.click('[data-panel="inspector"]');
    await page.click('#panel-inspector [data-act="depth"]');
    /** Once the bar says the depth map is there, made one way, and it is selected; or why not. */
    const mapMade = async (method) => {
      await page.waitForFunction(
        () => {
          const last = globalThis.depthLooks.at(-1);
          return (
            last?.kind === "failed" ||
            (last?.kind === "done" &&
              document.querySelector("#canvas")?.dataset.selected === last.id)
          );
        },
        null,
        { timeout: 60_000 },
      );
      const last = await page.evaluate(() => globalThis.depthLooks.at(-1));
      expect(
        last.kind === "done" && last.method === method,
        `No depth map came ${method === "local" ? "here on the computer" : "from the picture model"}: ${JSON.stringify(last)}.`,
      );
    };
    await mapMade("local");
    const mapOf = () =>
      page.evaluate(async () => {
        const shown = await window.app.document();
        const map = Object.values(shown.objects).find(
          (each) => each.depth?.from === "depth-photo",
        );
        const photo = shown.objects["depth-photo"];
        const layer = shown.layers.find((each) =>
          each.objects.includes(map.id),
        );
        return {
          id: map.id,
          name: map.name,
          mode: map.raster?.mode,
          process: map.process,
          original: map.original,
          depth: map.depth,
          inPlace:
            map.width === photo.width &&
            map.height === photo.height &&
            map.transform.join() === photo.transform.join(),
          above:
            layer.objects.indexOf(map.id) ===
            layer.objects.indexOf("depth-photo") + 1,
          photo: photo.src,
          objects: Object.keys(shown.objects).length,
          steps: (await window.app.history()).done
            .slice(-2)
            .map((step) => step.label),
        };
      });
    const first = await mapOf();
    // The middle of the ball, the corner of the background and the box.
    const points = [
      [22 / 64, 22 / 48],
      [0.02, 0.02],
      [52 / 64, 10 / 48],
    ];
    const greys = await greysAt(page, first.original, points);
    expect(
      /^(Depth map of|Tiefenkarte von) Muster$/.test(first.name) &&
        first.mode === "grey" &&
        first.process === "engrave-raster" &&
        first.inPlace &&
        first.above &&
        first.photo === src &&
        first.steps.join() === "A photo,Make a depth map of Muster" &&
        greys.width === 64 &&
        greys.height === 48 &&
        greys.greys[0] > 200 &&
        greys.greys[1] < 40 &&
        greys.greys[2] > greys.greys[1] &&
        greys.greys[2] < greys.greys[0],
      `The depth map came as ${JSON.stringify({ ...first, original: undefined, photo: undefined, greys })}.`,
    );
    const looks = await page.evaluate(() => globalThis.depthLooks);
    const downloads = looks.filter((look) => look.kind === "download");
    const done = looks.at(-1);
    expect(
      downloads.length > 0 &&
        downloads.every(
          (look) =>
            look.shown &&
            look.meter &&
            /^(Loading the depth model…|Tiefenmodell wird geladen …)$/.test(
              look.title,
            ) &&
            /^\d+[.,]\d (of|von) \d+[.,]\d MB$/.test(look.detail),
        ) &&
        looks.some(
          (look) =>
            look.kind === "estimating" &&
            /^(Computing the depth map…|Tiefenkarte wird berechnet …)$/.test(
              look.title,
            ),
        ) &&
        done.shown &&
        /^(Remake with Picture Model|Mit Bildmodell neu erstellen)$/.test(
          done.remake ?? "",
        ),
      `The bar above the canvas showed ${JSON.stringify(looks)}.`,
    );
    // One step: undo takes the depth map away, and the photo is as it was.
    await page.evaluate(() => window.app.undo());
    const undone = await page.evaluate(async () => {
      const shown = await window.app.document();
      return Object.values(shown.objects)
        .map((each) => each.id)
        .join();
    });
    expect(undone === "depth-photo", `Undo left ${undone}.`);
    // From the menu of the picture, with the model there already.
    await page.evaluate(() => {
      globalThis.depthLooks = [];
    });
    await selectAll();
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas")?.dataset.selected === "depth-photo",
    );
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send(
        "menu-command",
        "depth-map",
      ),
    );
    await mapMade("local");
    const second = await mapOf();
    const again = await page.evaluate(() => globalThis.depthLooks);
    expect(
      again.every((look) => look.kind !== "download"),
      `The menu downloaded the model again: ${JSON.stringify(again)}.`,
    );
    if (client) {
      // make_depth_map makes it again, inverted, in its place.
      const made = await callTool(client, "make_depth_map", {
        id: second.id,
        invert: true,
      });
      const inverted = await mapOf();
      const turned = await greysAt(page, inverted.original, points);
      expect(
        made.id === second.id &&
          inverted.objects === second.objects &&
          inverted.depth.invert === true &&
          turned.greys[0] < 55 &&
          turned.greys[1] > 215,
        `make_depth_map made ${JSON.stringify({ made, depth: inverted.depth, greys: turned.greys })}.`,
      );
    }
    // The button of the bar, with the picture model, which the file stands in for.
    await page.evaluate(() =>
      window.app.setSettings({ pictureModel: "chatgpt" }),
    );
    await page.evaluate(() => {
      globalThis.depthLooks = [];
    });
    await page.click("#depth-look .depth-remake");
    await mapMade("picture-model");
    const remade = await mapOf();
    const ramp = await greysAt(page, remade.original, [
      [0.05, 0.5],
      [0.95, 0.5],
    ]);
    const drawing = await page.evaluate(() => globalThis.depthLooks);
    const offered = await page.$eval(
      '#panel-inspector [data-act="depth:local"]',
      (button) => button.textContent,
    );
    expect(
      remade.id === second.id &&
        remade.depth.method === "picture-model" &&
        ramp.width === 64 &&
        ramp.height === 48 &&
        // Inverted as the depth map was: the light right of the drawing far.
        ramp.greys[0] > ramp.greys[1] &&
        drawing.some(
          (look) =>
            look.kind === "drawing" &&
            /^(The picture model draws the depth map…|Das Bildmodell zeichnet die Tiefenkarte …)$/.test(
              look.title,
            ),
        ) &&
        /^(Remake on This Computer|Lokal neu erstellen)$/.test(offered),
      `The picture model made ${JSON.stringify({ depth: remade.depth, greys: ramp, drawing, offered })}.`,
    );
    if (client) {
      // The picture model off: the tool says so, and points to the local way.
      await page.evaluate(() =>
        window.app.setSettings({ pictureModel: "off" }),
      );
      const off = await client.callTool({
        name: "make_depth_map",
        arguments: { id: "depth-photo", method: "picture-model" },
      });
      const why = off.content.find((each) => each.type === "text")?.text ?? "";
      expect(
        off.isError && /picture model is off.*method local/.test(why),
        `make_depth_map with the picture model off said ${why}.`,
      );
    }
    await page.evaluate(async () => {
      const shown = await window.app.document();
      await window.app.edit("Clear the depth maps", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
      ]);
    });
    console.log(`Depth maps checked in ${Date.now() - started} ms.`);
  } finally {
    await client?.close();
    await app.evaluate((_electron, names) => {
      for (const name of names) {
        delete process.env[name];
      }
    }, Object.keys(environment));
    await page.evaluate(
      (pictureModel) => window.app.setSettings({ pictureModel }),
      pictureModel,
    );
    server.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * Draws the whole chat of the window, as the user scrolls it up to its start: the
 * window draws the newest part of a long chat first, and checks that count all its
 * rows need all of them.
 */
async function wholeChat(page) {
  // By the page, as a sheet such as that of the phone may lie over the tab.
  await page.$eval('[data-panel="chat"]', (tab) => tab.click());
  const drawn = await page.evaluate(async () => {
    const messages = document.querySelector("#messages");
    const first = () =>
      messages.querySelector(":scope > [data-entry]")?.dataset.entry;
    const end = performance.now() + 15_000;
    while (
      first() !== undefined &&
      first() !== "0" &&
      performance.now() < end
    ) {
      messages.scrollTop = 0;
      messages.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return first() ?? "0";
  });
  expect(drawn === "0", `The chat drew back only to entry ${drawn}.`);
}

/**
 * An answer of the agent taken back as a whole, as a user goes: a stand-in for Claude
 * Code draws three parts in three steps of one answer, which the window draws as they
 * come. The row under the answer offers Before, held to see the drawing without them,
 * and Undo This Answer's Changes, which takes all three back in one step, the canvas
 * following at once; Bring Them Back brings them back as one step, and undo and redo
 * take that step as any other. With a step of the user after the answer, the window
 * asks first, then both go back in one step. On the phone the row under the answer
 * offers the same. In German, whose words are longest.
 */
async function answerUndoSteps(page, app) {
  if ((await page.evaluate(() => window.app.mcpClients())).url === null) {
    console.log(
      "Undo of an answer goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const home = mkdtempSync(path.join(tmpdir(), "promptline-answer-"));
  const restore = await useEchoAgent(page, home, "steps-claude");
  const { selfCheck, language } = await page.evaluate(() =>
    window.app.settings(),
  );
  await page.evaluate(() =>
    window.app.setSettings({ selfCheck: false, language: "de" }),
  );
  // The layer that the agent put its parts on, which the user hides in between.
  let partsLayer;
  const parts = () =>
    page.evaluate(async () =>
      Object.values((await window.app.document()).objects)
        .map((object) => object.name)
        .filter((name) => /^Teil \d$/.test(name))
        .sort(),
    );
  const drawnParts = () =>
    page.$eval("#canvas", (canvas) => Number(canvas.dataset.objects));
  const history = () =>
    page.evaluate(async () => {
      const { done, undone } = await window.app.history();
      return {
        done: done.length,
        last: done.at(-1)?.label,
        undone: undone.length,
        next: undone[0]?.label,
      };
    });
  /** The row under the newest answer: its words, its buttons, and whether they fit. */
  const row = (where) =>
    where.evaluate(() => {
      const rows = document.querySelectorAll("#messages .turn-row");
      const last = rows[rows.length - 1];
      const frame = document.querySelector("#messages").getBoundingClientRect();
      const buttons = [...(last?.querySelectorAll("button") ?? [])];
      return {
        count: last?.dataset.count,
        buttons: buttons.map((button) => button.textContent),
        undone: last?.querySelector(".turn-undone")?.textContent ?? null,
        fits: buttons.every((button) => {
          const box = button.getBoundingClientRect();
          return (
            button.scrollWidth <= button.clientWidth + 1 &&
            box.left >= frame.left - 1 &&
            box.right <= frame.right + 1
          );
        }),
      };
    });
  try {
    const cleared = await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit("Empty drawing", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
      ]);
    });
    expect(!cleared, `The drawing wasn't emptied: ${cleared}.`);
    const before = await history();
    await page.click('[data-panel="chat"]');
    await page.fill('.composer textarea[name="prompt"]', "Zeichne drei Teile");
    await page.press('.composer textarea[name="prompt"]', "Enter");
    await agentSays(page, "Drei Teile gezeichnet.");
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("#messages .turn-row")].at(-1)?.dataset
          .count === "3" &&
        document.querySelector("#messages .turn-row:last-child .undo-answer"),
      null,
      { timeout: 10_000 },
    );
    const made = {
      row: await row(page),
      parts: await parts(),
      drawn: await drawnParts(),
      history: await history(),
    };
    expect(
      made.row.buttons.join("|") ===
        "Vorher|Änderungen dieser Antwort zurücknehmen" &&
        made.row.fits &&
        made.parts.join("|") === "Teil 1|Teil 2|Teil 3" &&
        made.drawn === 3 &&
        made.history.done === before.done + 3,
      `The answer of three steps shows ${JSON.stringify(made)}.`,
    );
    // Before, held down, shows the drawing without the answer, and lets go of it after.
    await page.hover("#messages .turn-row:last-child .before");
    await page.mouse.down();
    await page.waitForFunction(
      () =>
        document
          .querySelector("#messages .turn-row:last-child .before")
          ?.getAttribute("aria-pressed") === "true" &&
        document.querySelector("#canvas").dataset.objects === "0",
      null,
      { timeout: 5_000 },
    );
    await page.mouse.up();
    await page.waitForFunction(
      () =>
        document
          .querySelector("#messages .turn-row:last-child .before")
          ?.getAttribute("aria-pressed") === "false" &&
        document.querySelector("#canvas").dataset.objects === "3",
      null,
      { timeout: 5_000 },
    );
    // The whole answer back in one step; the canvas follows at once.
    const undoStarted = performance.now();
    await page.click("#messages .turn-row:last-child .undo-answer");
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.objects === "0",
      null,
      { timeout: 5_000 },
    );
    const undoTime = performance.now() - undoStarted;
    await page.waitForSelector("#messages .turn-row:last-child .redo-answer");
    const undone = {
      row: await row(page),
      parts: await parts(),
      history: await history(),
    };
    expect(
      undone.row.undone === "Änderungen zurückgenommen" &&
        undone.row.buttons.join("|") === "Wiederherstellen" &&
        undone.row.fits &&
        undone.parts.length === 0 &&
        undone.history.done === before.done &&
        undone.history.undone === 1 &&
        undone.history.next === "Changes of the answer",
      `Undo of the answer left ${JSON.stringify(undone)}.`,
    );
    // Brought back as one step, which undo and redo take as any other.
    await page.click("#messages .turn-row:last-child .redo-answer");
    await page.waitForFunction(
      () =>
        document.querySelector("#canvas").dataset.objects === "3" &&
        document.querySelector("#messages .turn-row:last-child .undo-answer"),
      null,
      { timeout: 5_000 },
    );
    const redone = await history();
    await page.evaluate(() => window.app.undo());
    await page.waitForSelector("#messages .turn-row:last-child .redo-answer");
    const keyUndone = await parts();
    await page.evaluate(() => window.app.redo());
    await page.waitForSelector("#messages .turn-row:last-child .undo-answer");
    expect(
      redone.done === before.done + 1 &&
        redone.last === "Changes of the answer" &&
        redone.undone === 0 &&
        keyUndone.length === 0 &&
        (await parts()).length === 3,
      `Redo of the answer left ${JSON.stringify({ redone, keyUndone })}.`,
    );
    // A step of the user after the answer, the layer of the parts hidden: asked first,
    // then both go back as one.
    partsLayer = await page.evaluate(async () => {
      const document = await window.app.document();
      const part = Object.keys(document.objects).find(
        (id) => document.objects[id].name === "Teil 1",
      );
      return document.layers.find((layer) => layer.objects.includes(part))?.id;
    });
    await page.evaluate(
      (layer) =>
        window.app.edit("Mine", [
          { type: "update-layer", id: layer, patch: { visible: false } },
        ]),
      partsLayer,
    );
    await page.click("#messages .turn-row:last-child .undo-answer");
    await page.waitForSelector("#alert[open] #alert-title");
    const asked = await page.evaluate(() => ({
      title: document.querySelector("#alert-title")?.textContent,
      detail: document.querySelector("#alert-detail")?.textContent,
      // By their answer: each system lays them out in its own order.
      buttons: [...document.querySelectorAll("#alert button[data-answer]")]
        .sort(
          (one, other) =>
            Number(one.dataset.answer) - Number(other.dataset.answer),
        )
        .map((button) => button.textContent),
    }));
    expect(
      asked.title === "Auch die späteren Änderungen zurücknehmen?" &&
        asked.detail?.startsWith("Weitere Schritte nach dieser Antwort: 1.") &&
        asked.buttons[0] === "Alles zurücknehmen",
      `Undo of an answer with a later step asked ${JSON.stringify(asked)}.`,
    );
    await page.click('#alert button[data-answer="0"]');
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.objects === "0",
      null,
      { timeout: 5_000 },
    );
    const both = await page.evaluate(
      async (id) => ({
        shown: (await window.app.document()).layers.find(
          (layer) => layer.id === id,
        )?.visible,
        undone: (await window.app.history()).undone.length,
      }),
      partsLayer,
    );
    expect(
      both.shown === true && both.undone === 1,
      `Undo of the answer and the step after it left ${JSON.stringify(both)}.`,
    );
    // Both come back: the parts, on the layer hidden again by the step after them.
    await page.click("#messages .turn-row:last-child .redo-answer");
    await page.waitForFunction(
      async (id) => {
        const document = await window.app.document();
        return (
          Object.values(document.objects).filter((object) =>
            /^Teil \d$/.test(object.name),
          ).length === 3 &&
          document.layers.find((layer) => layer.id === id)?.visible === false
        );
      },
      partsLayer,
      { timeout: 5_000 },
    );
    // The layer shown again, as a step of its own.
    await page.evaluate(
      (layer) =>
        window.app.edit("Mine", [
          { type: "update-layer", id: layer, patch: { visible: true } },
        ]),
      partsLayer,
    );
    await page.waitForFunction(
      () => document.querySelector("#canvas").dataset.objects === "3",
      null,
      { timeout: 5_000 },
    );
    // On the phone, the row under the answer offers the same, and the window follows.
    const phone = await pairPhone(page, app);
    if (!phone) {
      console.log(
        "Undo of an answer on the phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
      );
    } else {
      try {
        await phone.click('[data-tab="chat"]');
        await phone.waitForSelector(
          "#messages .turn-row:last-of-type .undo-answer",
          { timeout: 10_000 },
        );
        // A step of the user lies after the answer: the phone asks too.
        phone.once("dialog", (dialog) => void dialog.accept());
        await phone.click("#messages .turn-row:last-of-type .undo-answer");
        await page.waitForFunction(
          () =>
            document.querySelector("#canvas").dataset.objects === "0" &&
            document.querySelector(
              "#messages .turn-row:last-child .redo-answer",
            ),
          null,
          { timeout: 10_000 },
        );
        await phone.waitForSelector(
          "#messages .turn-row:last-of-type .redo-answer",
          { timeout: 10_000 },
        );
        const onPhone = await row(phone);
        await phone.click("#messages .turn-row:last-of-type .redo-answer");
        await page.waitForFunction(
          () => document.querySelector("#canvas").dataset.objects === "3",
          null,
          { timeout: 10_000 },
        );
        expect(
          onPhone.undone === "Änderungen zurückgenommen" &&
            onPhone.buttons.join("|") === "Wiederherstellen" &&
            onPhone.fits,
          `The phone shows the row under the answer as ${JSON.stringify(onPhone)}.`,
        );
      } finally {
        await unpairPhone(page, phone);
      }
    }
    console.log(
      `Undo of an answer of 3 steps: the canvas followed in ${Math.round(undoTime)} ms.`,
    );
  } finally {
    await page.evaluate(async (layer) => {
      const shown = await window.app.document();
      await window.app.edit("Clear the parts", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        ...shown.layers
          .filter((each) => each.id === layer && !each.visible)
          .map((each) => ({
            type: "update-layer",
            id: each.id,
            patch: { visible: true },
          })),
      ]);
    }, partsLayer);
    await page.evaluate((restored) => window.app.setSettings(restored), {
      ...restore,
      selfCheck,
      language,
    });
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
}

/**
 * A long chat, as a user's grows over weeks: 2000 entries with 376 pictures
 * open in a tab of their own fast, the newest part drawn first and the older parts as
 * the user reads up, the place read staying where it is. Pictures and PDFs lists the
 * pictures of the whole chat and shows the oldest in the chat; the search finds words
 * of the oldest turn and goes there. On the phone, the chat loads older entries as it
 * is scrolled up, Show in Chat loads it back to an old picture, and a new message keeps
 * the place read. The times go to the log; the bounds are generous for slow runners.
 */
async function longChatSteps(page, app) {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-e2e-long-"));
  const file = path.join(folder, "Langer Chat.promptline");
  writeFileSync(
    file,
    packProject(welcomeDocument(), "0.0.0", {
      session: null,
      entries: longChatEntries(2000),
    }),
  );
  const { claudeCommand, chatAgent } = await page.evaluate(() =>
    window.app.settings(),
  );
  const tabOf = (name) =>
    page.evaluate(
      (n) =>
        [...document.querySelectorAll("#doc-tabs [data-tab]")].find(
          (tab) => tab.querySelector(".doc-name")?.textContent === n,
        )?.dataset.tab,
      name,
    );
  try {
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [chosen],
      });
    }, file);
    await page.click('[data-panel="chat"]');
    const opened = await page.evaluate(async () => {
      const long = [];
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          long.push(entry.duration);
        }
      });
      observer.observe({ type: "longtask" });
      const start = performance.now();
      void window.app.project("open");
      const newest = () =>
        [...document.querySelectorAll("#messages .message.user")]
          .at(-1)
          ?.dataset.prompt?.startsWith("Turn 250:");
      while (!newest() && performance.now() - start < 30_000) {
        await new Promise((resolve) => setTimeout(resolve, 2));
      }
      const shown = performance.now() - start;
      await new Promise((resolve) => setTimeout(resolve, 500));
      observer.disconnect();
      const messages = document.querySelector("#messages");
      return {
        shown: Math.round(shown),
        rows: messages.children.length,
        pictures: messages.querySelectorAll("img").length,
        longest: Math.round(Math.max(0, ...long)),
        atEnd:
          messages.scrollHeight - messages.scrollTop - messages.clientHeight <
          4,
      };
    });
    expect(
      opened.shown < 8_000 &&
        opened.rows > 0 &&
        opened.rows < 300 &&
        opened.pictures < 120 &&
        opened.longest < 2_000 &&
        opened.atEnd,
      `The long chat opened as ${JSON.stringify(opened)}.`,
    );
    // Read up, the older part comes before the row read, which stays where it is.
    const readUp = await page.evaluate(async () => {
      const messages = document.querySelector("#messages");
      const first = () =>
        Number(messages.querySelector(":scope > [data-entry]")?.dataset.entry);
      const from = first();
      messages.scrollTop = 10;
      const top = messages.getBoundingClientRect().top;
      const row = [...messages.querySelectorAll(":scope > [data-entry]")].find(
        (each) => each.getBoundingClientRect().bottom > top,
      );
      const place = row.getBoundingClientRect().top;
      const end = performance.now() + 5_000;
      while (first() === from && performance.now() < end) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      // The pictures of the part before it decode a moment later.
      await new Promise((resolve) => setTimeout(resolve, 300));
      return {
        from,
        now: first(),
        row: row.dataset.entry,
        moved: Math.round(row.getBoundingClientRect().top - place),
        scrolled: Math.round(messages.scrollTop),
      };
    });
    expect(
      readUp.now < readUp.from &&
        Math.abs(readUp.moved) <= 2 &&
        readUp.scrolled >= 10,
      `Reading up the long chat drew ${JSON.stringify(readUp)}.`,
    );
    // Pictures and PDFs: all of them, and the oldest shown in the chat.
    await page.click(".chat-media-open");
    await page.waitForSelector("#media-sheet[open] .media-tile img");
    const sheet = await page.evaluate(() => ({
      tiles: document.querySelectorAll("#media-sheet .media-tile").length,
      files: document.querySelectorAll("#media-sheet .media-file").length,
    }));
    expect(
      sheet.tiles === 376 && sheet.files === 62,
      `The sheet of the long chat lists ${JSON.stringify(sheet)}, not 376 pictures and 62 guides.`,
    );
    await page.locator("#media-sheet .media-tile .media-view").last().click();
    // The mark lasts a moment only, which a busy machine may miss: the page notes it.
    const marking = page.evaluate(
      () =>
        new Promise((resolve) => {
          const messages = document.querySelector("#messages");
          const observer = new MutationObserver(() => {
            if (
              messages.querySelector(':scope > [data-entry="6"].media-found')
            ) {
              observer.disconnect();
              resolve(true);
            }
          });
          observer.observe(messages, {
            subtree: true,
            childList: true,
            attributeFilter: ["class"],
          });
          setTimeout(() => {
            observer.disconnect();
            resolve(false);
          }, 15_000);
        }),
    );
    await page.click('#media-sheet [data-media-act="find"]');
    await page.waitForSelector("#media-sheet:not([open])", {
      state: "attached",
    });
    const marked = await marking;
    const oldest = await page.evaluate(() => {
      const row = document.querySelector('#messages > [data-entry="6"]');
      const box = row?.getBoundingClientRect();
      const frame = document.querySelector("#messages").getBoundingClientRect();
      return {
        inView: !!box && box.bottom > frame.top && box.top < frame.bottom,
      };
    });
    oldest.marked = marked;
    expect(
      oldest.marked && oldest.inView,
      `Show in Chat of the oldest picture of the long chat showed ${JSON.stringify(oldest)}.`,
    );
    // To another tab and back: the newest part again, at once.
    const here = await tabOf("Langer Chat");
    const otherTab = () =>
      page.evaluate(
        (id) =>
          [...document.querySelectorAll("#doc-tabs [data-tab]")]
            .map((tab) => tab.dataset.tab)
            .find((tab) => tab !== id),
        here,
      );
    // Where the long chat took the place of the untouched drawing, a new tab stands in
    // for it, and stays after the long chat closes.
    let other = await otherTab();
    if (other === undefined) {
      await page.evaluate(() => window.app.project("new-tab"));
      await page.waitForFunction(
        () => document.querySelectorAll("#doc-tabs [data-tab]").length > 1,
      );
      other = await otherTab();
      await page.click(`#doc-tabs [data-tab="${here}"]`);
      await page.waitForFunction(
        () => document.querySelector("#title")?.textContent === "Langer Chat",
      );
    }
    const back = await page.evaluate(
      async ([away, here]) => {
        const click = (id) =>
          document.querySelector(`#doc-tabs [data-tab="${id}"]`).click();
        click(away);
        while (
          document.querySelector("#title")?.textContent === "Langer Chat"
        ) {
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
        await new Promise((resolve) => setTimeout(resolve, 300));
        const start = performance.now();
        click(here);
        while (
          ![...document.querySelectorAll("#messages .message.user")]
            .at(-1)
            ?.dataset.prompt?.startsWith("Turn 250:") &&
          performance.now() - start < 20_000
        ) {
          await new Promise((resolve) => setTimeout(resolve, 2));
        }
        return {
          shown: Math.round(performance.now() - start),
          rows: document.querySelector("#messages").children.length,
        };
      },
      [other, here],
    );
    expect(
      back.shown < 5_000 && back.rows < 300,
      `Back to the long chat: ${JSON.stringify(back)}.`,
    );
    // The search finds the words of the oldest turn, draws its part and goes there.
    const mod =
      (await page.evaluate(() => document.body.dataset.platform)) === "darwin"
        ? "Meta"
        : "Control";
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press(`${mod}+F`);
    await page.keyboard.type("Turn 1: make");
    await page.waitForFunction(
      () =>
        document.querySelector(".chat-find-count")?.textContent === "1 of 1",
      null,
      { timeout: 10_000 },
    );
    const found = await page.evaluate(() => {
      const now = CSS.highlights.get("chat-find-now");
      const range = now ? [...now][0] : null;
      const box = range?.getBoundingClientRect();
      const frame = document.querySelector("#messages").getBoundingClientRect();
      return {
        words: range?.toString(),
        inView:
          !!box && box.top >= frame.top - 1 && box.bottom <= frame.bottom + 1,
        drawn: Boolean(document.querySelector('#messages > [data-entry="0"]')),
      };
    });
    await page.focus(".chat-find-input");
    await page.keyboard.press("Escape");
    expect(
      found.words === "Turn 1: make" && found.inView && found.drawn,
      `The search of the long chat found ${JSON.stringify(found)}.`,
    );
    // The phone: the newest 200 entries, then the older ones as it is scrolled up.
    const phone = await pairPhone(page, app);
    if (!phone) {
      console.log(
        "The older chat on the phone goes untested here: PROMPTLINE_PHONE_HOST=127.0.0.1 tests it.",
      );
    } else {
      try {
        // At once, as the phone asks for less motion: a window of the test behind
        // another scrolls smoothly only when it is in front.
        await phone.emulateMedia({ reducedMotion: "reduce" });
        await phone.click('[data-tab="chat"]');
        await phone.waitForFunction(
          () =>
            document.querySelector("#messages > [data-entry]")?.dataset
              .entry === "1800" &&
            document.querySelector("#messages .older-row .older"),
          null,
          { timeout: 10_000 },
        );
        const olderStarted = Date.now();
        const loaded = await phone.evaluate(async () => {
          const messages = document.querySelector("#messages");
          const first = () =>
            messages.querySelector(":scope > [data-entry]")?.dataset.entry;
          messages.scrollTop = 0;
          await new Promise((resolve) => setTimeout(resolve, 50));
          const row = messages.querySelector(':scope > [data-entry="1800"]');
          const place = row.getBoundingClientRect().top;
          const end = performance.now() + 10_000;
          while (first() === "1800" && performance.now() < end) {
            await new Promise((resolve) => setTimeout(resolve, 10));
          }
          const again = messages.querySelector(':scope > [data-entry="1800"]');
          return {
            first: first(),
            moved: Math.round(again.getBoundingClientRect().top - place),
            older: Boolean(messages.querySelector(".older-row .older")),
          };
        });
        expect(
          loaded.first === "1600" &&
            Math.abs(loaded.moved) <= 2 &&
            loaded.older,
          `Scrolled up, the phone loaded ${JSON.stringify(loaded)}.`,
        );
        const olderTime = Date.now() - olderStarted;
        // Show in Chat of the oldest picture loads the chat back to it.
        await phone.click(".media-open");
        await phone.waitForSelector("#media[open] .media-grid [data-picture]", {
          timeout: 10_000,
        });
        const listed = await phone.$$eval(
          "#media .media-grid [data-picture]",
          (tiles) => tiles.length,
        );
        await phone.locator("#media .media-grid .chat-picture").last().click();
        await phone.waitForSelector(
          "#viewer[open] .viewer-find:not([hidden])",
          {
            timeout: 10_000,
          },
        );
        const findStarted = Date.now();
        await phone.click("#viewer .viewer-find");
        await phone.waitForFunction(
          () =>
            !document.querySelector("#viewer").open &&
            document.querySelector("#messages .chat-picture.found"),
          null,
          { timeout: 20_000 },
        );
        const findTime = Date.now() - findStarted;
        const shown = await phone.evaluate(() => {
          const tile = document.querySelector("#messages .chat-picture.found");
          const box = tile.getBoundingClientRect();
          const frame = document
            .querySelector("#messages")
            .getBoundingClientRect();
          return {
            entry: tile.closest("[data-entry]")?.dataset.entry,
            key: tile.dataset.picture,
            inView: box.bottom > frame.top && box.top < frame.bottom,
            top: box.top,
            older: Boolean(document.querySelector("#messages .older-row")),
          };
        });
        expect(
          listed === 376 && shown.entry === "6" && shown.inView && !shown.older,
          `Show in Chat of the oldest picture on the phone showed ${JSON.stringify({ listed, ...shown })}.`,
        );
        // A new message while the phone is read so far up: the place read stays. The
        // sheet of the phone closes first, which leaves the phone paired.
        await page.click('#phone-sheet .phone-done [type="submit"]');
        await page.waitForSelector("#phone-sheet", { state: "hidden" });
        await page.evaluate(() =>
          window.app.setSettings({
            claudeCommand: "promptline-no-such-agent",
            chatAgent: "claude",
          }),
        );
        await page.fill('.composer textarea[name="prompt"]', "Noch eine Frage");
        await page.press('.composer textarea[name="prompt"]', "Enter");
        await page.waitForSelector("#messages .retry-row .retry", {
          timeout: 20_000,
        });
        await phone.waitForFunction(
          () =>
            [...document.querySelectorAll("#messages .message.user")].some(
              (message) => message.textContent.includes("Noch eine Frage"),
            ),
          null,
          { timeout: 10_000 },
        );
        const kept = await phone.evaluate((key) => {
          const tile = [
            ...document.querySelectorAll(
              '#messages > [data-entry="6"] .chat-picture[data-picture]',
            ),
          ].find((picture) => picture.dataset.picture === key);
          return { top: tile?.getBoundingClientRect().top ?? null };
        }, shown.key);
        expect(
          kept.top !== null && Math.abs(kept.top - shown.top) <= 2,
          `A new message moved the place read on the phone from ${shown.top} to ${kept.top}.`,
        );
        console.log(
          `Older chat on the phone: a block of 200 loaded in ${olderTime} ms; Show in Chat loaded back to the oldest picture in ${findTime} ms.`,
        );
      } finally {
        if (!(await page.$("#phone-sheet[open]"))) {
          await page.click('#titlebar [data-command="phone"]');
          await page.waitForSelector(
            '#phone-sheet[open] #phone-form input[name="on"]',
          );
        }
        await unpairPhone(page, phone);
      }
    }
    console.log(
      `Long chat of 2000 entries: shown in ${opened.shown} ms with ${opened.rows} rows and ${opened.pictures} pictures drawn, the longest task ${opened.longest} ms; back from another tab in ${back.shown} ms.`,
    );
  } finally {
    await page.evaluate((settings) => window.app.setSettings(settings), {
      claudeCommand,
      chatAgent,
    });
    const id = await tabOf("Langer Chat");
    if (id !== undefined) {
      await page.evaluate((tab) => window.app.closeTab(Number(tab)), id);
      await page.waitForFunction(
        () =>
          ![...document.querySelectorAll("#doc-tabs .doc-name")].some(
            (name) => name.textContent === "Langer Chat",
          ),
        null,
        { timeout: 10_000 },
      );
    }
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * A long answer of Claude Code as it streams, from a stand-in that sends it in 400
 * pieces: Claude Code starts as the user clicks into the field, before the message, so
 * that the message needn't wait for its start; the answer grows block by block, each
 * finished block drawn once and kept as the whole answer draws it, and a frame draws
 * all the pieces that came since the one before, not each piece on its own.
 */
async function streamSteps(page) {
  if ((await page.evaluate(() => window.app.mcpClients())).url === null) {
    console.log(
      "The streamed answer goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const home = mkdtempSync(path.join(tmpdir(), "promptline-stream-"));
  const restore = await useEchoAgent(page, home, "stream-claude");
  const field = '.composer textarea[name="prompt"]';
  try {
    await page.click('[data-panel="chat"]');
    await page.evaluate(() => document.activeElement?.blur());
    // The click into the field starts Claude Code, which the message then finds.
    await page.focus(field);
    await page.waitForTimeout(2000);
    await page.fill(field, "Write a long answer");
    // Each change of the chat as the page saw it, a frame's drawing being one.
    await page.evaluate(() => {
      globalThis.streamChanges = 0;
      globalThis.streamWatch = new MutationObserver(() => {
        globalThis.streamChanges += 1;
      });
      globalThis.streamWatch.observe(document.querySelector("#messages"), {
        childList: true,
        subtree: true,
        characterData: true,
      });
    });
    const sent = Date.now();
    await page.press(field, "Enter");
    // Half the answer: the stand-in holds after its first 200 pieces. The blocks of a
    // row are its children but its buttons.
    const half = await page
      .waitForFunction(
        () => {
          const live = document.querySelector(
            "#messages .message.agent[data-live]",
          );
          const said = live?.dataset.text ?? "";
          return (
            said.split(/\s+/).filter(Boolean).length >= 200 &&
            [...live.children]
              .filter((child) => !child.matches("button"))
              .map((child) => child.outerHTML)
          );
        },
        undefined,
        { timeout: 20_000 },
      )
      .then((handle) => handle.jsonValue());
    const firstWords = Date.now() - sent;
    await agentSays(page, "Started ");
    const end = await page.evaluate(() => {
      globalThis.streamWatch.disconnect();
      const rows = document.querySelectorAll("#messages .message.agent");
      const last = rows[rows.length - 1];
      return {
        blocks: [...last.children]
          .filter((child) => !child.matches("button"))
          .map((child) => child.outerHTML),
        started: Number(/Started (\d+)/.exec(last.textContent)?.[1]),
        changes: globalThis.streamChanges,
      };
    });
    // The blocks finished at half are as the whole answer draws them.
    const finished = half.slice(0, -1);
    expect(
      finished.length >= 3 &&
        finished.every((block, at) => block === end.blocks[at]),
      `The answer at half was ${JSON.stringify(half).slice(0, 600)}, whole ${JSON.stringify(end.blocks).slice(0, 600)}.`,
    );
    expect(
      end.started < sent,
      `Claude Code started ${end.started - sent} ms after the message, not ahead of it.`,
    );
    expect(
      end.changes < 200,
      `The chat changed ${end.changes} times for 400 pieces, not once a frame.`,
    );
    console.log(
      `A streamed answer of 400 pieces: Claude Code started ${sent - end.started} ms ahead of the message, its first 200 pieces shown after ${firstWords} ms, the chat changed ${end.changes} times.`,
    );
  } finally {
    await page.evaluate(
      (settings) => window.app.setSettings(settings),
      restore,
    );
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
}

/**
 * Many changes in one round of the chat, as a user watches them: twenty names and ten
 * boxes, first changed by thirty-one calls of their own, as an agent made them before,
 * then by one call of run_tools from a stand-in for Claude Code. The window draws each
 * change of it as it comes; the chat shows one row, "Mehrere Schritte auf einmal:
 * Namen eintragen", and the turn one step, which one undo takes back and redo brings
 * again. A call that fails takes back the calls before it, and a tool that waits for
 * the user is refused. The times of both ways go to the log.
 */
async function batchSteps(page) {
  const client = await mcpClient(page, "e2e-run-tools");
  if (!client) {
    console.log(
      "run_tools in the chat goes untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  const home = mkdtempSync(path.join(tmpdir(), "promptline-batch-"));
  const restore = await useEchoAgent(page, home, "batch-claude");
  const { selfCheck, language } = await page.evaluate(() =>
    window.app.settings(),
  );
  await page.evaluate(() =>
    window.app.setSettings({ selfCheck: false, language: "de" }),
  );
  try {
    const cleared = await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit("Empty drawing", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
      ]);
    });
    expect(!cleared, `The drawing wasn't emptied: ${cleared}.`);
    const names = Array.from({ length: 20 }, (_, at) => `Name ${at + 1}`);
    const boxes = Array.from({ length: 10 }, (_, at) => `Box ${at + 1}`);
    const made = await callTool(client, "run_tools", {
      label: "Probe anlegen",
      calls: [
        ...names.map((name, at) => ({
          tool: "add_text",
          args: { text: name, name, x: 10, y: 10 + 12 * at, fontSize: 8 },
        })),
        ...boxes.map((name, at) => ({
          tool: "add_shape",
          args: {
            kind: "rect",
            name,
            x: 200 + 5 * at,
            y: 10 + 20 * at,
            width: 30,
            height: 15,
          },
        })),
      ],
    });
    expect(
      made.steps === 1 &&
        made.results.length === 30 &&
        made.results.every((each) => each.result.box),
      `run_tools made the sample as ${JSON.stringify(made).slice(0, 600)}.`,
    );
    // The texts of the drawing, each as the window got it.
    await page.evaluate(async () => {
      globalThis.batchSeen = [];
      // The window gets each step as what it changed, so the objects follow it here.
      const objects = { ...(await window.app.document()).objects };
      window.app.onDocumentChanged((message) => {
        if ("document" in message) {
          for (const id of Object.keys(objects)) {
            delete objects[id];
          }
          Object.assign(objects, message.document.objects);
        } else {
          for (const id of message.patch.removed) {
            delete objects[id];
          }
          for (const [id, object] of message.patch.objects) {
            objects[id] = object;
          }
        }
        globalThis.batchSeen.push({
          at: performance.now(),
          muster: Object.values(objects).filter((object) =>
            object.text?.startsWith("Muster"),
          ).length,
        });
      });
    });
    const stepsBefore = (await page.evaluate(() => window.app.history())).done
      .length;
    // The way before: thirty-one calls, each a round of the model in a chat.
    const alone = [
      ...names.map((id, at) => ({
        tool: "update_object",
        args: { id, text: `Einzeln ${at + 1}` },
      })),
      ...boxes.map((id, at) => ({
        tool: "update_object",
        args: { id, left: 120 + 2 * at },
      })),
      { tool: "align_objects", args: { ids: boxes, how: "left" } },
    ];
    const aloneStarted = performance.now();
    for (const { tool, args } of alone) {
      await callTool(client, tool, args);
    }
    const aloneTime = performance.now() - aloneStarted;
    const aloneSteps =
      (await page.evaluate(() => window.app.history())).done.length -
      stepsBefore;
    expect(
      aloneSteps === 31,
      `The calls one by one made ${aloneSteps} steps, not 31.`,
    );
    // The way now: one call of run_tools in the chat.
    await page.evaluate(() => {
      globalThis.batchSeen = [];
    });
    const turns = await page.locator("#messages .turn-row").count();
    await page.click('[data-panel="chat"]');
    const sent = performance.now();
    await page.fill('.composer textarea[name="prompt"]', "Trag die Namen ein");
    await page.press('.composer textarea[name="prompt"]', "Enter");
    // The row says what the call does, as soon as Claude Code streams it.
    await page.waitForSelector('#messages .tool[data-call="batch-tool-1"]');
    await page.waitForSelector(
      '#messages .tool[data-call="batch-tool-1"][data-ok="true"]',
      { timeout: 20_000 },
    );
    const chatTime = performance.now() - sent;
    await agentSays(page, "Die Namen sind eingetragen.");
    await page.waitForFunction(
      (before) =>
        document.querySelectorAll("#messages .turn-row").length > before,
      turns,
    );
    const shown = await page.evaluate(() => ({
      row: document
        .querySelector('#messages .tool[data-call="batch-tool-1"]')
        .textContent.trim(),
      count: [...document.querySelectorAll("#messages .turn-row")].at(-1)
        .dataset.count,
      seen: globalThis.batchSeen,
    }));
    const live = shown.seen.filter(
      (each) => each.muster > 0 && each.muster < 20,
    );
    const span = (shown.seen.at(-1)?.at ?? 0) - (shown.seen[0]?.at ?? 0);
    expect(
      shown.row.includes("Mehrere Schritte auf einmal: Namen eintragen") &&
        shown.count === "1" &&
        shown.seen.length >= 31 &&
        live.length >= 18 &&
        shown.seen.at(-1)?.muster === 20,
      `The chat showed run_tools as ${JSON.stringify({ ...shown, seen: shown.seen.length, live: live.length })}.`,
    );
    const texts = () =>
      page.evaluate(async (names) => {
        const shown = await window.app.document();
        return names.map(
          (name) =>
            Object.values(shown.objects).find((object) => object.name === name)
              ?.text,
        );
      }, names);
    const afterChat = await page.evaluate(async () => ({
      step: (await window.app.history()).done.at(-1)?.label,
      steps: (await window.app.history()).done.length,
    }));
    expect(
      afterChat.step === "Namen eintragen" &&
        afterChat.steps === stepsBefore + 32,
      `After the chat the history was ${JSON.stringify(afterChat)}.`,
    );
    await page.evaluate(() => window.app.undo());
    const undone = await texts();
    await page.evaluate(() => window.app.redo());
    const redone = await texts();
    expect(
      undone.every((text, at) => text === `Einzeln ${at + 1}`) &&
        redone.every((text, at) => text === `Muster ${at + 1}`),
      `Undo and redo of run_tools gave ${JSON.stringify({ undone, redone })}.`,
    );
    // A call that fails takes back those before it; undo doesn't go inside.
    const failed = await client.callTool({
      name: "run_tools",
      arguments: {
        label: "Fehler",
        calls: [
          { tool: "update_object", args: { id: "Name 1", text: "Kaputt" } },
          { tool: "update_object", args: { id: "Nope", left: 5 } },
        ],
      },
    });
    const refused = await client.callTool({
      name: "run_tools",
      arguments: { label: "Zurück", calls: [{ tool: "undo" }] },
    });
    const kept = await page.evaluate(async () => ({
      step: (await window.app.history()).done.at(-1)?.label,
      redo: (await window.app.history()).undone.length,
    }));
    const failedText = failed.content[0]?.text ?? "";
    expect(
      failed.isError &&
        failedText.includes("Call 2 of 2, update_object, failed:") &&
        failedText.includes("were taken back") &&
        refused.isError &&
        refused.content[0]?.text.includes("can't run inside run_tools") &&
        (await texts())[0] === "Muster 1" &&
        kept.step === "Namen eintragen" &&
        kept.redo === 0,
      `A failing run_tools left ${JSON.stringify({ failedText, refused: refused.content[0]?.text, kept, first: (await texts())[0] })}.`,
    );
    console.log(
      `run_tools: 31 calls one by one took ${Math.round(aloneTime)} ms in 31 rounds and 31 steps; one call of run_tools in the chat took ${Math.round(chatTime)} ms from sending to its answer, with the agent started, in 1 round and 1 step, its ${shown.seen.length} changes drawn over ${Math.round(span)} ms.`,
    );
  } finally {
    await client.close();
    await page.evaluate((restored) => window.app.setSettings(restored), {
      ...restore,
      selfCheck,
      language,
    });
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
}

/**
 * A material test and a kerf test, as a user goes: with birch plywood the drawing's
 * material, Material Test… of the + opens its sheet with the ranges around the
 * material's values to engrave; scoring instead starts around its values to score;
 * the grid of 3 × 3 cells shows on the canvas while the sheet is open, and Add lays it
 * out as one step, selected, its inspector saying what to do after lasering. A click
 * into a cell, which is only an outline, picks it and shows its values; a right click
 * on it offers Save as Preset… first, which keeps its values as the preset Dunkel of
 * birch plywood to score. Kerf Test… lays out the comb and the tab of birch plywood;
 * its inspector offers each slot as the kerf, the material's pressed, and a click on
 * one keeps it for the material. Undo takes both tests back, one step each.
 */
async function materialTestSteps(page, app) {
  await recordMenus(app);
  const refused = await page.evaluate(async () => {
    const shown = await window.app.document();
    return window.app.edit("An empty drawing for the tests", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
    ]);
  });
  expect(!refused, `The empty drawing was refused: ${refused}.`);
  await page.click('[data-panel="layers"]');
  await page.selectOption("#material", "plywood-3");
  await page.waitForFunction(
    async () => (await window.app.document()).material?.id === "plywood-3",
  );
  const layersBefore = (await page.evaluate(() => window.app.document())).layers
    .length;
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="test-grid"]');
  await page.waitForSelector("#grid-sheet[open]");
  const field = (name) =>
    page.$eval(`#grid-form [name="${name}"]`, (input) => input.value);
  const opened = {
    material: await field("material"),
    process: await field("process"),
    powers: `${await field("powerFrom")}–${await field("powerTo")}`,
    speeds: `${await field("speedFrom")}–${await field("speedTo")}`,
  };
  expect(
    JSON.stringify(opened) ===
      JSON.stringify({
        material: "plywood-3",
        process: "engrave-vector",
        powers: "10–30",
        speeds: "150–450",
      }),
    `The sheet of the material test opened with ${JSON.stringify(opened)}.`,
  );
  // Scoring starts around birch plywood's 15 % at 150 mm/s.
  await page.selectOption('#grid-form [name="process"]', "score");
  await page.waitForFunction(
    () =>
      document.querySelector('#grid-form [name="powerFrom"]')?.value === "7.5",
  );
  await page.fill('#grid-form [name="powerSteps"]', "3");
  await page.fill('#grid-form [name="speedSteps"]', "3");
  await page.waitForFunction(
    () =>
      document.querySelector("#grid-form .grid-summary")?.textContent ===
        "9 cells, about 54 × 58 mm" &&
      document.querySelector("#canvas").dataset.previewing === "true",
    null,
    { timeout: 5_000 },
  );
  await page.click('#grid-form button[type="submit"]');
  await page.waitForSelector("#grid-sheet", { state: "hidden" });
  await page.waitForFunction(
    (before) =>
      window.app
        .document()
        .then((shown) => shown.layers.length === before + 10),
    layersBefore,
    { timeout: 5_000 },
  );
  const grid = await page.evaluate(() => window.app.document());
  const [groupId, group] = Object.entries(grid.groups ?? {}).find(
    ([, each]) => each.test?.kind === "grid",
  ) ?? [null, null];
  const cells = grid.layers
    .filter((layer) => layer.name.startsWith("Test ") && layer.laser)
    .filter((layer) => layer.name !== "Test labels");
  expect(
    group?.name === "Birch plywood 3 mm" &&
      group.test.material?.id === "plywood-3" &&
      cells.length === 9 &&
      cells.every((layer) => layer.process === "score"),
    `The grid is ${JSON.stringify(group)} with ${cells.map((layer) => layer.name).join(", ")}.`,
  );
  await page.click('[data-panel="inspector"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector .inspect-head")?.textContent ===
        "Material testBirch plywood 3 mm" &&
      document
        .querySelector("#panel-inspector p.hint")
        ?.textContent.startsWith("After lasering, click the best cell"),
    null,
    { timeout: 5_000 },
  );
  // The grid fills the canvas; a click into the middle of the cell of the highest
  // power at the lowest speed picks it.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "zoom-selection",
    ),
  );
  await page.waitForTimeout(500);
  const best = cells.find(
    (layer) => layer.laser.power === 23 && layer.laser.speed === 75,
  );
  const cellId = best?.objects[0];
  const cell = grid.objects[cellId];
  expect(
    cell?.kind === "rect" && cell.style.fill === null,
    `The cell is ${JSON.stringify(cell)}.`,
  );
  const onPage = async (x, y) => {
    const box = await page.locator("#canvas").boundingBox();
    const [scale, left, top] = (
      await page.evaluate(() => document.querySelector("#canvas").dataset.view)
    )
      .split(",")
      .map(Number);
    return [box.x + left + x * scale, box.y + top + y * scale];
  };
  const [cx, cy] = await onPage(
    cell.transform[4] + cell.width / 2,
    cell.transform[5] + cell.height / 2,
  );
  await page.mouse.click(cx, cy);
  await page.waitForFunction(
    () =>
      document.querySelector("#panel-inspector p.hint")?.textContent ===
      "Cell 23 %, 75 mm/s, 1×. Save as Preset… keeps its values for Birch plywood 3 mm.",
    null,
    { timeout: 5_000 },
  );
  const menus = await app.evaluate(() => globalThis.recordedMenus.length);
  await page.mouse.click(cx, cy, { button: "right" });
  let labels = [];
  for (let tries = 0; tries < 50 && labels.length === 0; tries += 1) {
    await page.waitForTimeout(100);
    labels = await app.evaluate(
      (_electron, before) =>
        globalThis.recordedMenus.length > before
          ? globalThis.recordedMenus.at(-1).map((item) => item.label ?? "—")
          : [],
      menus,
    );
  }
  expect(
    labels[0] === "Save as Preset…" && labels[1] === "—",
    `The menu of a cell starts with ${labels.slice(0, 3).join(", ")}.`,
  );
  await app.evaluate(() =>
    globalThis.recordedMenus
      .at(-1)
      .find((item) => item.label === "Save as Preset…")
      .click(),
  );
  await page.waitForSelector('#preset-sheet[open] [name="preset-name"]');
  await page.fill('#preset-form [name="preset-name"]', "Dunkel");
  await page.press('#preset-form [name="preset-name"]', "Enter");
  await page.waitForSelector("#preset-sheet", { state: "hidden" });
  await page.waitForFunction(
    async () =>
      (await window.app.materials()).materials
        .find((each) => each.id === "plywood-3")
        ?.presets?.score?.some(
          (preset) =>
            preset.name === "Dunkel" &&
            preset.laser.power === 23 &&
            preset.laser.speed === 75,
        ),
    null,
    { timeout: 5_000 },
  );
  // The kerf test of birch plywood: the comb and the tab, its slots as the kerf.
  await page.click('#tools [data-command="add"]');
  await page.click('#add-menu [data-add="kerf-test"]');
  await page.waitForSelector("#kerf-sheet[open]");
  await page.waitForFunction(
    () =>
      document.querySelector('#kerf-form [name="material"]')?.value ===
        "plywood-3" &&
      document.querySelector("#kerf-form .grid-summary")?.textContent ===
        "7 slots, about 87 × 23 mm" &&
      document.querySelector("#canvas").dataset.previewing === "true",
    null,
    { timeout: 5_000 },
  );
  await page.click('#kerf-form button[type="submit"]');
  await page.waitForSelector("#kerf-sheet", { state: "hidden" });
  await page.waitForSelector(
    '#panel-inspector [data-act="test:kerf:0.15"][aria-pressed="true"]',
    { timeout: 5_000 },
  );
  const kerfs = await page.$$eval(
    '#panel-inspector [data-act^="test:kerf:"]',
    (all) => all.map((each) => each.textContent).join(", "),
  );
  expect(
    kerfs === "0.05 mm, 0.1 mm, 0.15 mm, 0.2 mm, 0.25 mm, 0.3 mm, 0.35 mm",
    `The kerf test offers ${kerfs}.`,
  );
  await page.click('#panel-inspector [data-act="test:kerf:0.2"]');
  await page.waitForFunction(
    async () =>
      (await window.app.materials()).materials.find(
        (each) => each.id === "plywood-3",
      )?.kerf === 0.2 &&
      document
        .querySelector('#panel-inspector [data-act="test:kerf:0.2"]')
        ?.getAttribute("aria-pressed") === "true" &&
      document.querySelector("#canvas-status")?.textContent ===
        "The kerf of Birch plywood 3 mm is 0.2 mm now.",
    null,
    { timeout: 5_000 },
  );
  // Back to the kerf it had, then undo takes each test back as one step.
  await page.click('#panel-inspector [data-act="test:kerf:0.15"]');
  await page.waitForFunction(
    async () =>
      (await window.app.materials()).materials.find(
        (each) => each.id === "plywood-3",
      )?.kerf === 0.15,
  );
  for (const layers of [layersBefore + 10, layersBefore]) {
    await page.evaluate(() => window.app.undo());
    await page.waitForFunction(
      async (layers) => (await window.app.document()).layers.length === layers,
      layers,
      { timeout: 5_000 },
    );
  }
  expect(groupId !== null, "The grid had no group.");
}

/**
 * A photo prepared for engraving, as a user goes: a synthetic portrait in the dots of
 * Floyd and Steinberg; the slider of the brightness shows it live on the canvas and
 * makes one step when it is let go, its steps in a row by the keys one step too;
 * Reset takes the adjustments back; a number typed beside a slider takes; Compare
 * engraves it in each method by the worker, the tiles coming one by one in their
 * order, shows them whole, at their size and zoomed, a drag looks at another part
 * and takes none, and a click on the halftone takes it; the chat's compare_engraving
 * gets a preview of each method as a picture, and engrave_picture keeps the
 * adjustments with another method.
 */
async function photoSteps(page) {
  const src = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 180;
    const context = canvas.getContext("2d");
    const ground = context.createLinearGradient(0, 0, 240, 180);
    ground.addColorStop(0, "#e8eef2");
    ground.addColorStop(1, "#505860");
    context.fillStyle = ground;
    context.fillRect(0, 0, 240, 180);
    const face = context.createRadialGradient(110, 80, 8, 120, 92, 70);
    face.addColorStop(0, "#f4d6bf");
    face.addColorStop(1, "#3a2a22");
    context.fillStyle = face;
    context.beginPath();
    context.ellipse(120, 92, 52, 68, 0, 0, 2 * Math.PI);
    context.fill();
    return canvas.toDataURL("image/png");
  });
  const refused = await page.evaluate(async (src) => {
    const shown = await window.app.document();
    return window.app.edit("A portrait", [
      {
        type: "add-object",
        layer: shown.layers[0].id,
        index: 0,
        object: {
          id: "portrait",
          kind: "image",
          name: "Muster",
          transform: [1, 0, 0, 1, 20, 20],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 60,
          height: 45,
          src,
        },
      },
    ]);
  }, src);
  expect(!refused, `The portrait was refused: ${refused}.`);
  const raster = () =>
    page.evaluate(
      async () => (await window.app.document()).objects.portrait?.raster,
    );
  const steps = () =>
    page.evaluate(async () => (await window.app.history()).done.length);
  /** Waits until the raster of the portrait is as told, or says what it is. */
  const rasterBecomes = async (wanted, what) => {
    let seen;
    for (let tries = 0; tries < 100; tries += 1) {
      seen = await raster();
      if (wanted(seen)) {
        return seen;
      }
      await page.waitForTimeout(50);
    }
    throw new Error(`${what}: the raster is ${JSON.stringify(seen)}.`);
  };
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="portrait"] .name');
  await page.click('[data-panel="inspector"]');
  await page.selectOption(
    '#panel-inspector select[name="raster-mode"]',
    "floyd-steinberg",
  );
  await page.waitForSelector(
    '#panel-inspector [data-act="raster:floyd-steinberg"][selected]',
    { state: "attached", timeout: 5_000 },
  );
  const sliders = await page.evaluate(() => ({
    names: [
      ...document.querySelectorAll(
        '#panel-inspector .adjust input[type="range"]',
      ),
    ].map((input) => input.name),
    reset: document.querySelector('#panel-inspector [data-act="raster:reset"]')
      ?.disabled,
  }));
  expect(
    sliders.names.join() ===
      "adjust-brightness,adjust-contrast,adjust-gamma,adjust-sharpen" &&
      sliders.reset === true,
    `The inspector showed the sliders ${JSON.stringify(sliders)}.`,
  );
  // Moving, the slider shows on the canvas and beside it, without a step.
  const before = await steps();
  const engraved = await page.evaluate(
    async () => (await window.app.document()).objects.portrait?.src,
  );
  await page.evaluate(() => {
    const slider = document.querySelector(
      '#panel-inspector input[name="adjust-brightness"]',
    );
    slider.value = "40";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForFunction(
    () =>
      document.querySelector('#panel-inspector input[name="brightness"]')
        ?.value === "40",
    null,
    { timeout: 5_000 },
  );
  await page.waitForTimeout(300);
  expect(
    (await steps()) === before && (await raster())?.brightness === undefined,
    "The moving slider made a step.",
  );
  // Let go, it is one step; the next of the same slider in a moment joins it, as
  // the arrow keys make them.
  await page.evaluate(() => {
    const slider = document.querySelector(
      '#panel-inspector input[name="adjust-brightness"]',
    );
    slider.dispatchEvent(new Event("change", { bubbles: true }));
    slider.value = "45";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    slider.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await rasterBecomes(
    (seen) => seen?.brightness === 45,
    "The slider let go didn't take",
  );
  const adjusted = await page.evaluate(
    async () => (await window.app.document()).objects.portrait?.src,
  );
  expect(
    (await steps()) === before + 1 && adjusted !== engraved,
    `The slider made ${(await steps()) - before} steps.`,
  );
  await page.waitForSelector(
    '#panel-inspector [data-act="raster:reset"]:not([disabled])',
    { timeout: 5_000 },
  );
  // Reset takes the adjustments back, the method staying.
  await page.click('#panel-inspector [data-act="raster:reset"]');
  await rasterBecomes(
    (seen) => seen?.mode === "floyd-steinberg" && seen.brightness === undefined,
    "Reset didn't take the brightness back",
  );
  // A number typed beside a slider takes too.
  await page.fill('#panel-inspector input[name="contrast"]', "25");
  await page.press('#panel-inspector input[name="contrast"]', "Enter");
  await rasterBecomes(
    (seen) => seen?.contrast === 25,
    "The contrast typed didn't take",
  );
  // Compare: each method by the worker, one by one, in its order.
  await page.click('#panel-inspector [data-act="raster:compare"]');
  await page.waitForSelector("#compare-sheet[open]", { timeout: 5_000 });
  await page.waitForFunction(
    () =>
      document.querySelectorAll("#compare-sheet .compare-tile[data-ready]")
        .length === 8,
    null,
    { timeout: 30_000 },
  );
  const tiles = await page.evaluate(() =>
    [...document.querySelectorAll("#compare-sheet .compare-tile")].map(
      (tile) => ({
        mode: tile.dataset.mode,
        ready: tile.dataset.ready,
        pressed: tile.getAttribute("aria-pressed"),
        drawn: tile.querySelector("canvas")?.width ?? 0,
      }),
    ),
  );
  expect(
    tiles.map((tile) => tile.mode).join() ===
      "grey,floyd-steinberg,jarvis,stucki,atkinson,threshold,halftone,ordered" &&
      tiles.every(
        (tile, at) => tile.ready === String(at + 1) && tile.drawn > 0,
      ) &&
      tiles
        .filter((tile) => tile.pressed === "true")
        .map((tile) => tile.mode)
        .join() === "floyd-steinberg",
    `The sheet showed the methods ${JSON.stringify(tiles)}.`,
  );
  expect(
    page.workers().some((worker) => worker.url().endsWith("/dither.js")),
    "The methods came from no worker.",
  );
  // At their size and zoomed, a method shows larger; a drag looks at another part.
  const width = () =>
    page.evaluate(() =>
      Number.parseFloat(
        document.querySelector(
          '#compare-sheet .compare-tile[data-mode="stucki"] canvas',
        ).style.width,
      ),
    );
  const whole = await width();
  await page.click('#compare-sheet [data-view="real"]');
  const real = await width();
  await page.click('#compare-sheet [data-view="zoom"]');
  const zoomed = await width();
  expect(
    whole < real &&
      real < zoomed &&
      !(await page.isHidden("#compare-sheet .compare-pan")),
    `The method showed ${whole}, ${real} and ${zoomed} pixels wide.`,
  );
  const left = () =>
    page.evaluate(
      () =>
        document.querySelector(
          '#compare-sheet .compare-tile[data-mode="stucki"] canvas',
        ).style.left,
    );
  const from = await left();
  const box = await page
    .locator('#compare-sheet .compare-tile[data-mode="stucki"] .compare-view')
    .boundingBox();
  await page.mouse.move(box.x + 90, box.y + 90);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 110, { steps: 5 });
  await page.mouse.up();
  expect(
    (await left()) !== from &&
      (await page.isVisible("#compare-sheet[open]")) &&
      (await raster())?.mode === "floyd-steinberg",
    "The drag over the methods took one, or moved nothing.",
  );
  // A click takes the halftone, the contrast kept.
  await page.click('#compare-sheet [data-view="fit"]');
  await page.click('#compare-sheet .compare-tile[data-mode="halftone"]');
  await page.waitForSelector("#compare-sheet", { state: "hidden" });
  await rasterBecomes(
    (seen) => seen?.mode === "halftone" && seen.contrast === 25,
    "The click on the halftone didn't take it",
  );
  await page.waitForSelector('#panel-inspector input[name="cell"]', {
    timeout: 5_000,
  });
  // The chat: a preview of each method as a picture, and engrave_picture keeps the
  // adjustments with another method.
  const client = await mcpClient(page, "e2e-photo");
  if (client) {
    try {
      const compared = await client.callTool({
        name: "compare_engraving",
        arguments: { id: "Muster" },
      });
      const images = compared.content.filter((each) => each.type === "image");
      const said = compared.content.find((each) => each.type === "text")?.text;
      expect(
        !compared.isError &&
          images.length === 8 &&
          images.every(
            (each) =>
              each.mimeType === "image/png" && each.data.startsWith("iVBOR"),
          ) &&
          /1 grey, 2 floyd-steinberg/.test(said) &&
          /"contrast":25/.test(said),
        `compare_engraving answered ${JSON.stringify(compared).slice(0, 600)}.`,
      );
      await page.waitForSelector("#compare-sheet[open]", { timeout: 5_000 });
      await page.keyboard.press("Escape");
      await page.waitForSelector("#compare-sheet", { state: "hidden" });
      const answer = await callTool(client, "engrave_picture", {
        id: "Muster",
        mode: "stucki",
        brightness: 10,
      });
      expect(
        answer.raster?.mode === "stucki" &&
          answer.raster.contrast === 25 &&
          answer.raster.brightness === 10,
        `engrave_picture answered ${JSON.stringify(answer)}.`,
      );
    } finally {
      await client.close();
    }
  } else {
    console.log(
      "compare_engraving goes untested here: another Promptline holds the port of MCP.",
    );
  }
  await page.evaluate(() =>
    window.app.edit("Clear the portrait", [
      { type: "remove-object", id: "portrait" },
    ]),
  );
}

/**
 * Codes, as a user makes them: QR Code … opens the sheet, whose preview shows the code
 * of the text typed while the canvas shows where it goes; a Wi-Fi network takes fields
 * of its own; Add makes one path that keeps the code, which a camera reads back; a
 * double click opens the sheet again, and Apply changes the code in one step; Edit
 * Code … in the inspector opens it too. Barcode … makes a Code 128 with its text
 * beneath, an EAN-13 with a wrong check digit says the right one, and the chat adds
 * a DataMatrix and changes it by its id.
 */
async function codesSteps(page, app) {
  const command = (name) =>
    app.evaluate(
      ({ BrowserWindow }, name) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send(
          "menu-command",
          name,
        ),
      name,
    );
  const cleared = await page.evaluate(async () => {
    const shown = await window.app.document();
    return window.app.edit(
      "Clear the drawing for the codes",
      Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
    );
  });
  expect(!cleared, `The drawing wasn't cleared for the codes: ${cleared}.`);
  const codes = () =>
    page.evaluate(async () =>
      Object.values((await window.app.document()).objects).filter(
        (each) => each.code,
      ),
    );
  const sheetGone = async () => {
    await page.waitForSelector("#code-sheet", { state: "hidden" });
    await page.waitForFunction(
      () => document.querySelector("#canvas")?.dataset.previewing === undefined,
    );
  };
  await command("qr-code");
  await page.waitForSelector("#code-sheet[open]");
  const focused = await page.evaluate(() =>
    document.activeElement?.getAttribute("name"),
  );
  expect(focused === "text", `The sheet of a code focused ${focused}.`);
  await page.fill('#code-form input[name="text"]', "https://example.com/Probe");
  await page.waitForSelector("#code-form .code-preview svg path");
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === "true",
  );
  // A Wi-Fi network shows its own fields, and no code until it has its name.
  await page.selectOption('#code-form select[name="kind"]', "wifi");
  const fields = await page.evaluate(() =>
    [...document.querySelectorAll("#code-form [data-part]")]
      .filter((row) => !row.hidden)
      .map((row) => row.querySelector("[name]")?.getAttribute("name")),
  );
  expect(
    ["ssid", "password", "security", "hidden", "size", "level"].every((name) =>
      fields.includes(name),
    ) && !fields.some((name) => ["text", "name", "width"].includes(name)),
    `A Wi-Fi code showed the fields ${fields}.`,
  );
  await page.waitForFunction(
    () => document.querySelector("#code-form .code-preview")?.innerHTML === "",
  );
  await page.fill('#code-form input[name="ssid"]', "Muster");
  await page.fill('#code-form input[name="password"]', "probe-123");
  await page.waitForSelector("#code-form .code-preview svg path");
  await page.click('#code-form button[type="submit"]');
  await sheetGone();
  const [wifi] = await codes();
  expect(
    wifi?.code.type === "qr" &&
      wifi.code.content.kind === "wifi" &&
      wifi.code.content.ssid === "Muster" &&
      wifi.code.content.security === "WPA" &&
      wifi.code.width === 30,
    `Add made the code ${JSON.stringify(wifi?.code)}.`,
  );
  const payload = codePayload(wifi.code.content);
  const modules = qrModules(payload, wifi.code.level ?? "M").length;
  const read = readQr(
    filledModules(wifi.d, modules, modules, wifi.code.width / modules),
  );
  expect(
    read === "WIFI:T:WPA;S:Muster;P:probe-123;;",
    `A camera reads the code as ${read}.`,
  );
  // A double click on the middle of its finder at the top left opens it again.
  await command("zoom-selection");
  await page.waitForTimeout(300);
  const onPage = async (x, y) => {
    const box = await page.locator("#canvas").boundingBox();
    const [scale, left, top] = (
      await page.evaluate(() => document.querySelector("#canvas").dataset.view)
    )
      .split(",")
      .map(Number);
    return [box.x + left + x * scale, box.y + top + y * scale];
  };
  const finder = 3.5 * (wifi.code.width / modules);
  const [fx, fy] = await onPage(
    wifi.transform[4] + finder,
    wifi.transform[5] + finder,
  );
  await page.mouse.dblclick(fx, fy);
  await page.waitForSelector("#code-sheet[open]");
  const reopened = await page.evaluate(() => ({
    ssid: document.querySelector('#code-form input[name="ssid"]')?.value,
    kind: document.querySelector('#code-form select[name="kind"]')?.value,
  }));
  expect(
    reopened.ssid === "Muster" && reopened.kind === "wifi",
    `The double click opened ${JSON.stringify(reopened)}.`,
  );
  await page.fill('#code-form input[name="size"]', "20");
  await page.click('#code-form button[type="submit"]');
  await sheetGone();
  const [smaller] = await codes();
  expect(
    smaller?.id === wifi.id && smaller.code.width === 20,
    `Apply made ${JSON.stringify(smaller?.code)} of ${smaller?.id}.`,
  );
  const changed = await page.evaluate(() => window.app.undo());
  expect(
    changed === "Change the code of Muster",
    `Undo after Apply undid "${changed}".`,
  );
  // Edit Code … in the inspector opens the sheet as well.
  await page.click('[data-panel="inspector"]');
  await page.click('#panel-inspector button[data-act="code"]');
  await page.waitForSelector("#code-sheet[open]");
  await page.click('#code-form [data-code="cancel"]');
  await sheetGone();
  // Barcode … makes a Code 128 with its text beneath.
  await command("barcode");
  await page.waitForSelector("#code-sheet[open]");
  const barcode = await page.evaluate(() => ({
    type: document.querySelector('#code-form select[name="type"]')?.value,
    width: document.querySelector('#code-form input[name="width"]')?.value,
  }));
  expect(
    barcode.type === "code128" && barcode.width === "50",
    `Barcode … opened ${JSON.stringify(barcode)}.`,
  );
  await page.fill('#code-form input[name="text"]', "Probe-42");
  await page.waitForSelector("#code-form .code-preview svg path");
  await page.click('#code-form button[type="submit"]');
  await sheetGone();
  const bars = (await codes()).find((each) => each.code.type === "code128");
  expect(
    bars?.code.label === true && /[LQC]/.test(bars.d),
    `The barcode came as ${JSON.stringify(bars?.code)}.`,
  );
  // An EAN-13 starts at its own size, and a wrong check digit says the right one.
  await command("barcode");
  await page.waitForSelector("#code-sheet[open]");
  await page.selectOption('#code-form select[name="type"]', "ean13");
  const ean = await page.evaluate(() => ({
    label: document.querySelector("#code-form [data-text-label]")?.textContent,
    width: document.querySelector('#code-form input[name="width"]')?.value,
    quiet: document.querySelector('#code-form input[name="quiet"]')?.value,
  }));
  expect(
    ["Digits", "Ziffern"].includes(ean.label) &&
      ["31.35", "31,35"].includes(ean.width) &&
      ean.quiet === "11",
    `An EAN-13 showed ${JSON.stringify(ean)}.`,
  );
  await page.fill('#code-form input[name="text"]', "4006381333932");
  await page.click('#code-form button[type="submit"]');
  await page.waitForSelector("#code-form .refusal:not([hidden])");
  const why = await page.textContent("#code-form .refusal");
  expect(/ 1\.$/.test(why ?? ""), `A wrong check digit said "${why}".`);
  await page.fill('#code-form input[name="text"]', "400638133393");
  await page.click('#code-form button[type="submit"]');
  await sheetGone();
  const article = (await codes()).find((each) => each.code.type === "ean13");
  expect(
    article?.code.content.text === "400638133393",
    `The EAN-13 came as ${JSON.stringify(article?.code)}.`,
  );
  // The chat adds a DataMatrix and changes it by its id.
  const client = await mcpClient(page, "Codes agent");
  if (client === null) {
    console.log(
      "The codes of the chat go untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  try {
    const matrix = await callTool(client, "add_code", {
      type: "datamatrix",
      text: "Probe",
      x: 150,
      y: 20,
      size: 12,
    });
    await callTool(client, "add_code", { id: matrix.id, text: "Muster" });
    const made = (await codes()).find((each) => each.id === matrix.id);
    expect(
      made?.code.type === "datamatrix" &&
        made.code.content.text === "Muster" &&
        made.code.width === 12,
      `The chat made the code ${JSON.stringify(made?.code)}.`,
    );
  } finally {
    await client.close();
  }
}

/**
 * A rubber stamp, as the user makes one: a letter on the canvas, a right click on it,
 * As Stamp … in its menu, a sheet whose margin the canvas shows at once, and Make
 * Stamp, which mirrors the letter, engraves around it inside a frame and cuts the
 * frame with its notch, in one step, the drawing and the library taking the rubber;
 * undo takes it back, and the chat makes one with make_stamp.
 */
async function stampSteps(page, app) {
  const command = (name) =>
    app.evaluate(
      ({ BrowserWindow }, name) =>
        BrowserWindow.getAllWindows()[0]?.webContents.send(
          "menu-command",
          name,
        ),
      name,
    );
  // An L of 20 by 10 mm, its foot reaching right, so that the mirror shows.
  const letter = await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer = shown.layers.find((each) => !each.locked)?.id;
    const refused = await window.app.edit("Draw a letter for the stamp", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      {
        type: "add-object",
        layer,
        index: 0,
        object: {
          id: "stamp-letter",
          kind: "path",
          name: "Probe",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d: "M50 40 H56 V44 H70 V50 H50 Z",
        },
      },
    ]);
    return refused ? null : "stamp-letter";
  });
  expect(letter, "The letter for the stamp wasn't drawn.");
  await command("select-all");
  await command("zoom-selection");
  await page.waitForTimeout(300);
  const onPage = async (x, y) => {
    const box = await page.locator("#canvas").boundingBox();
    const [scale, left, top] = (
      await page.evaluate(() => document.querySelector("#canvas").dataset.view)
    )
      .split(",")
      .map(Number);
    return [box.x + left + x * scale, box.y + top + y * scale];
  };
  // A right click on the letter opens its menu, natively, which the main process
  // records here instead of showing.
  await recordMenus(app);
  const [x, y] = await onPage(53, 47);
  await page.mouse.click(x, y, { button: "right" });
  let labels = [];
  for (let tries = 0; tries < 50 && labels.length === 0; tries += 1) {
    await page.waitForTimeout(100);
    labels = await app.evaluate(() =>
      (globalThis.recordedMenus.at(-1) ?? []).map((item) => item.label ?? "—"),
    );
  }
  const label = labels.find((each) =>
    ["As Stamp…", "Als Stempel …"].includes(each),
  );
  expect(label, `The menu of the letter shows ${labels.join(", ")}.`);
  await app.evaluate(
    (_, label) =>
      globalThis.recordedMenus
        .at(-1)
        .find((item) => item.label === label)
        .click(),
    label,
  );
  await page.waitForSelector("#stamp-sheet[open]");
  const focused = await page.evaluate(() =>
    document.activeElement?.getAttribute("name"),
  );
  expect(focused === "margin", `The sheet of a stamp focused ${focused}.`);
  // The canvas shows the stamp at once, and again as the margin changes.
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === "true",
  );
  await page.fill('#stamp-form input[name="margin"]', "0");
  await page.click('#stamp-form button[type="submit"]');
  await page.waitForSelector("#stamp-form .refusal:not([hidden])");
  await page.fill('#stamp-form input[name="margin"]', "4");
  await page.click('#stamp-form button[type="submit"]');
  await page.waitForSelector("#stamp-sheet", { state: "hidden" });
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === undefined,
  );
  const made = await page.evaluate(async () => {
    const shown = await window.app.document();
    const layerOf = (id) =>
      shown.layers.find((layer) => layer.objects.includes(id));
    const members = Object.values(shown.objects).filter((each) => each.group);
    return {
      letter: Boolean(shown.objects["stamp-letter"]),
      group: shown.groups?.[members[0]?.group]?.name,
      members: members.map((each) => ({
        d: each.d,
        process: layerOf(each.id)?.process,
        laser: layerOf(each.id)?.laser,
      })),
      material: shown.material,
      library: (await window.app.materials()).materials.some(
        (each) => each.id === "own-stamp-rubber",
      ),
    };
  });
  const outline = made.members.find((each) => each.process === "cut");
  const engraving = made.members.find(
    (each) => each.process === "engrave-vector",
  );
  expect(
    !made.letter &&
      ["Stamp", "Stempel"].includes(made.group) &&
      made.members.length === 2 &&
      outline?.d === "M46 36 H58 L60 38 L62 36 H74 V54 H46 Z" &&
      engraving?.laser?.passes === 2 &&
      made.material?.id === "own-stamp-rubber" &&
      made.library,
    `Make Stamp made ${JSON.stringify(made)}.`,
  );
  const undone = await page.evaluate(() => window.app.undo());
  expect(
    undone === "Make a stamp of 1 object(s)",
    `Undo after Make Stamp undid "${undone}".`,
  );
  const back = await page.evaluate(
    async () => (await window.app.document()).objects["stamp-letter"]?.d,
  );
  expect(
    back === "M50 40 H56 V44 H70 V50 H50 Z",
    `Undo brought back the letter as ${back}.`,
  );
  // The sheet opens again with the margin of the last stamp.
  await command("select-all");
  await command("stamp");
  await page.waitForSelector("#stamp-sheet[open]");
  const again = await page.inputValue('#stamp-form input[name="margin"]');
  const againMaterial = await page.inputValue(
    '#stamp-form select[name="material"]',
  );
  expect(
    again === "4" && againMaterial === "own-stamp-rubber",
    `The sheet opened again with the margin ${again} and ${againMaterial}.`,
  );
  await page.click('#stamp-form [data-stamp="cancel"]');
  await page.waitForSelector("#stamp-sheet", { state: "hidden" });
  // The chat makes one by the name of the letter, without the notch.
  const client = await mcpClient(page, "Stamp agent");
  if (client === null) {
    console.log(
      "The stamps of the chat go untested here: another Promptline holds the port of MCP.",
    );
    return;
  }
  try {
    const stamp = await callTool(client, "make_stamp", {
      ids: ["Probe"],
      margin: 2,
      handle: false,
    });
    const cut = await page.evaluate(
      async (id) => (await window.app.document()).objects[id]?.d,
      stamp.ids[1],
    );
    expect(
      stamp.material === "Stamp rubber" &&
        stamp.library === undefined &&
        cut === "M48 38 H72 V52 H48 Z",
      `The chat made the stamp ${JSON.stringify(stamp)} cut along ${cut}.`,
    );
  } finally {
    await client.close();
  }
}

/**
 * An inlay, as a user makes one in German: a square and a star selected, Intarsie
 * erstellen … from the menu opens its sheet beside the canvas, which previews the
 * pockets and the inserts and warns of the star's sharp points, rounded by the switch
 * it shows; walnut for the inserts brings its kerf, the slider makes the fit a little
 * loose, and every label fits. Erstellen nests the inserts onto the second plate, each
 * way shown on the canvas, and all of it is one step that undo takes back. The
 * inspector opens the sheet as well, and make_inlay makes the same from the chat.
 */
async function inlaySteps(page, app) {
  const started = Date.now();
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  const star =
    "M 20 0 L 26 14 L 40 14 L 29 23 L 33 38 L 20 29 L 7 38 L 11 23 L 0 14 L 14 14 Z";
  const refused = await page.evaluate(async (star) => {
    const shown = await window.app.document();
    const layer =
      shown.layers.find((each) => each.visible && !each.locked) ??
      shown.layers[0];
    const style = { fill: null, stroke: "#000000", strokeWidth: 0.1 };
    return window.app.edit("Inlay shapes", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
      {
        type: "set-material",
        material: { id: "plywood-3", name: "Birkensperrholz 3 mm" },
      },
      {
        type: "add-object",
        layer: layer.id,
        index: 0,
        object: {
          id: "inlay-square",
          kind: "rect",
          name: "Muster",
          transform: [1, 0, 0, 1, 20, 20],
          style,
          process: null,
          width: 30,
          height: 30,
          cornerRadius: 0,
        },
      },
      {
        type: "add-object",
        layer: layer.id,
        index: 1,
        object: {
          id: "inlay-star",
          kind: "path",
          name: "Stern",
          d: star,
          transform: [1, 0, 0, 1, 80, 20],
          style,
          process: null,
        },
      },
    ]);
  }, star);
  expect(!refused, `The shapes of the inlay were refused: ${refused}.`);
  const stepsBefore = (await page.evaluate(() => window.app.history())).done
    .length;
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "select-all",
    ),
  );
  await page.waitForFunction(
    () =>
      (document.querySelector("#canvas")?.dataset.selected ?? "")
        .split(" ")
        .filter(Boolean).length === 2,
  );
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send("menu-command", "inlay"),
  );
  await page.waitForSelector("#inlay-sheet[open]");
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === "true",
    null,
    { timeout: 10_000 },
  );
  const opened = await page.evaluate(async () => {
    const form = document.querySelector("#inlay-form");
    const field = (name) => form.querySelector(`[name="${name}"]`);
    // The view shows the new plate of the inserts whole, left of the sheet: its right
    // edge from where the names of the plates stand.
    const { artboard } = await window.app.document();
    const [one, two] = [
      ...document.querySelectorAll("#plate-tags .plate-tag"),
    ].map((tag) => tag.getBoundingClientRect().left);
    // The space beside a plate is a tenth of its width, at least 20 mm, by 5 mm.
    const across = Math.max(20, Math.round(artboard.width / 10 / 5) * 5);
    const plateRight =
      two === undefined
        ? Number.POSITIVE_INFINITY
        : two + ((two - one) * artboard.width) / (artboard.width + across);
    // Each label of a setting shows whole, without being cut short.
    const cut = [...form.querySelectorAll(".setting > span:first-child")]
      .filter((label) => label.scrollWidth > label.clientWidth + 1)
      .map((label) => label.textContent);
    const sheet = document.querySelector("#inlay-sheet");
    return {
      title: document.querySelector("#inlay-title")?.textContent,
      base: field("base").value,
      insert: field("insert").value,
      kerf: field("baseKerf").value,
      corners: form.querySelector(".inlay-corners").hidden
        ? ""
        : form.querySelector(".inlay-corners").textContent,
      round: !form.querySelector('[data-part="round"]').hidden,
      rounded: field("round").checked,
      numbers: !form.querySelector('[data-part="numbers"]').hidden,
      summary: form.querySelector(".inlay-summary").textContent,
      cut,
      wide: sheet.scrollWidth > sheet.clientWidth + 1,
      beside: sheet.classList.contains("previews"),
      plateShown: plateRight <= sheet.getBoundingClientRect().left + 1,
    };
  });
  expect(
    opened.title === "Intarsie erstellen" &&
      opened.base === "plywood-3" &&
      opened.insert !== "plywood-3" &&
      opened.kerf === "0,15" &&
      /^Spitze Ecken: 5\./.test(opened.corners) &&
      opened.round &&
      opened.rounded &&
      opened.numbers &&
      /Taschen in Birkensperrholz 3 mm: 2\. .*Platte 2\./.test(
        opened.summary,
      ) &&
      opened.cut.length === 0 &&
      !opened.wide &&
      opened.beside &&
      opened.plateShown,
    `The sheet of the inlay opened as ${JSON.stringify(opened)}`,
  );
  // Walnut for the inserts brings its kerf; the slider makes the fit a little loose.
  await page.selectOption('#inlay-form select[name="insert"]', "walnut-3");
  await page.evaluate(() => {
    const slider = document.querySelector('#inlay-form input[name="fit"]');
    slider.value = "0.05";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    slider.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForFunction(
    () =>
      document.querySelector('#inlay-form output[name="fit-value"]')
        ?.textContent === "0,05 mm locker",
  );
  const chosen = await page.evaluate(() => ({
    kerf: document.querySelector('#inlay-form input[name="insertKerf"]').value,
    summary: document.querySelector("#inlay-form .inlay-summary").textContent,
    corners: document.querySelector("#inlay-form .inlay-corners").hidden,
  }));
  expect(
    chosen.kerf === "0,15" &&
      /Einlagen aus Nussbaumsperrholz 3 mm/.test(chosen.summary) &&
      chosen.corners,
    `Another insert and a loose fit showed ${JSON.stringify(chosen)}`,
  );
  // The fit takes the star's points back far enough: no warning. Exact again, they
  // reach too far, and the switch rounds them.
  await page.evaluate(() => {
    const slider = document.querySelector('#inlay-form input[name="fit"]');
    slider.value = "0";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForFunction(
    () => !document.querySelector("#inlay-form .inlay-corners").hidden,
  );
  await page.evaluate(async () => {
    globalThis.inlayLooks = [];
    // A look comes as what it changes in the document that the window has.
    const plates = (await window.app.document()).plates ?? 1;
    window.app.onNestProgress((look) =>
      globalThis.inlayLooks.push(
        look?.kind === "nesting"
          ? {
              tries: look.tries,
              window: look.window === true,
              plates: look.document
                ? (look.document.plates ?? 1)
                : look.patch.keys.includes("plates")
                  ? (look.patch.fields.plates ?? plates)
                  : 1,
            }
          : null,
      ),
    );
  });
  await page.click('#inlay-form button[type="submit"]');
  await page.waitForSelector("#inlay-sheet", { state: "hidden" });
  await page.waitForFunction(
    () =>
      globalThis.inlayLooks.length > 0 && globalThis.inlayLooks.at(-1) === null,
    null,
    { timeout: 60_000 },
  );
  const made = await page.evaluate(async () => {
    const shown = await window.app.document();
    const groups = Object.values(shown.groups ?? {}).filter(
      (group) => group.inlay,
    );
    // The second plate begins a tenth of the width beside the first, at least 20 mm.
    const stride =
      shown.artboard.width +
      Math.max(20, Math.round(shown.artboard.width / 10 / 5) * 5);
    const inserts = groups.filter((group) => group.inlay.part === "insert");
    return {
      looks: globalThis.inlayLooks,
      plates: shown.plates,
      layers: shown.layers
        .filter((layer) => layer.objects.length > 0)
        .map(
          (layer) => `${layer.name}:${layer.process}:${layer.objects.length}`,
        ),
      pockets: groups.filter((group) => group.inlay.part === "pocket").length,
      inserts: inserts.length,
      fit: inserts.every((group) => group.inlay.fit === 0),
      // Each insert with its number lies on the second plate.
      onPlate: Object.values(shown.objects)
        .filter((object) => inserts.some((group) => group.id === object.group))
        .every((object) => object.transform[4] > stride - 100),
      gone: !shown.objects["inlay-square"] && !shown.objects["inlay-star"],
      history: (await window.app.history()).done,
      previewing: document.querySelector("#canvas")?.dataset.previewing,
    };
  });
  const ways = made.looks.filter((look) => look && look.tries > 0);
  expect(
    made.plates === 2 &&
      made.pockets === 2 &&
      made.inserts === 2 &&
      made.fit &&
      made.onPlate &&
      made.gone &&
      made.layers.join("|") ===
        "Grundplatte:cut:2|Einlage:cut:2|Grundplatte · Nummern:engrave-vector:2|Einlage · Nummern:engrave-vector:2" &&
      made.history.length === stepsBefore + 1 &&
      made.history.at(-1)?.label === "Make an inlay of 2 shape(s)" &&
      made.looks[0]?.plates === 2 &&
      ways.length > 0 &&
      made.looks.slice(0, -1).every((look) => look.window) &&
      made.previewing === undefined,
    `The inlay made ${JSON.stringify(made)}`,
  );
  // One undo takes all of it back.
  await page.evaluate(() => window.app.undo());
  const undone = await page.evaluate(async () => {
    const shown = await window.app.document();
    return {
      plates: shown.plates ?? 1,
      back: !!shown.objects["inlay-square"] && !!shown.objects["inlay-star"],
    };
  });
  expect(
    undone.plates === 1 && undone.back,
    `Undo left ${JSON.stringify(undone)}`,
  );
  // The inspector of the shapes opens the sheet too, from its group Create; Escape
  // closes it and its preview.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "select-all",
    ),
  );
  await page.click('[data-panel="inspector"]');
  await page.waitForSelector('#panel-inspector [data-act="inlay"]', {
    state: "attached",
  });
  if (
    (await page.$('#panel-inspector [data-more][aria-expanded="false"]')) !==
    null
  ) {
    await page.click("#panel-inspector [data-more]");
  }
  await page.click('#panel-inspector [data-act="inlay"]');
  await page.waitForSelector("#inlay-sheet[open]");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#inlay-sheet", { state: "hidden" });
  await page.waitForFunction(
    () => document.querySelector("#canvas")?.dataset.previewing === undefined,
  );
  // The chat makes the same with make_inlay.
  const allowed = await page.evaluate(() => window.app.allowMcpClient("Inlay"));
  const { url } = await page.evaluate(() => window.app.mcpClients());
  if (url !== null) {
    const client = new Client({ name: "e2e-inlay", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: {
          headers: { authorization: `Bearer ${allowed.token}` },
        },
      }),
    );
    const called = await client.callTool({
      name: "make_inlay",
      arguments: { ids: ["inlay-star"], insert: "walnut-3", nest: false },
    });
    await client.close();
    expect(!called.isError, `make_inlay failed: ${JSON.stringify(called)}`);
    const result = JSON.parse(called.content[0].text);
    expect(
      result.pockets.length === 1 &&
        result.inserts.length === 1 &&
        result.plate === 2 &&
        result.corners.count === 5 &&
        result.corners.rounded &&
        result.nested === null,
      `make_inlay made ${JSON.stringify(result)}`,
    );
    await page.evaluate(() => window.app.undo());
  }
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");
  console.log(`Inlay checked in ${Date.now() - started} ms.`);
}

/**
 * A series of names as a user makes it: a bauble with a name in a group; Series of
 * Names, from the menu, opens the sheet; pasted names, the long one and one with a
 * letter that Inter lacks, are named in the plan before anything is made; fitted into
 * the ball, the copies come one after the other on the canvas, each group named after
 * its name, the long name smaller, then nested, all of it one step that undo takes
 * back. In German, the sheet's labels fit on their lines. The chat makes the same with
 * personalize_design.
 */
async function personalizeSteps(page, app) {
  const started = Date.now();
  const refused = await page.evaluate(async () => {
    const shown = await window.app.document();
    const layer =
      shown.layers.find((each) => each.visible && !each.locked) ??
      shown.layers[0];
    const object = (index, object) => ({
      type: "add-object",
      layer: layer.id,
      index,
      object: {
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        group: "p-group",
        ...object,
      },
    });
    return window.app.edit("A bauble", [
      ...Object.keys(shown.objects).map((id) => ({
        type: "remove-object",
        id,
      })),
      ...Object.keys(shown.groups ?? {}).map((id) => ({
        type: "remove-group",
        id,
      })),
      ...(shown.bed ? [{ type: "set-bed", bed: null }] : []),
      ...(shown.plates ? [{ type: "set-plates", plates: 1 }] : []),
      { type: "add-group", group: { id: "p-group", name: "Sample bauble" } },
      object(0, {
        id: "p-ball",
        kind: "ellipse",
        name: "Sample ball",
        transform: [1, 0, 0, 1, 60, 60],
        radiusX: 30,
        radiusY: 30,
      }),
      object(1, {
        id: "p-eye",
        kind: "ellipse",
        name: "Sample eye",
        transform: [1, 0, 0, 1, 60, 26],
        radiusX: 3,
        radiusY: 3,
      }),
      object(2, {
        id: "p-name",
        kind: "text",
        name: "Sample name",
        transform: [1, 0, 0, 1, 48, 56],
        style: { fill: "#000000", stroke: null, strokeWidth: 0 },
        text: "Anna",
        fontFamily: "Inter",
        fontSize: 10,
        d: "M 0 0 L 24 0 L 24 8 L 0 8 Z",
      }),
    ]);
  });
  expect(!refused, `The bauble was refused: ${refused}.`);
  await page.click('[data-panel="layers"]');
  await page.click('#layers .node[data-object="p-name"]');
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "series",
    ),
  );
  await page.waitForSelector("#series-sheet[open]");
  // The sheet keeps the names of the series before; without names, it makes nothing.
  await page.fill('#series-form textarea[name="rows"]', "");
  const choices = await page.evaluate(() => ({
    columns: [
      ...document.querySelectorAll("#series-columns .series-option span"),
    ].map((each) => each.textContent),
    texts: [
      ...document.querySelectorAll(
        '#series-columns select[name="column"] option',
      ),
    ].map((each) => each.textContent),
    fits: [
      ...document.querySelectorAll('#series-form select[name="fit"] option'),
    ].map((each) => each.value),
    make: document.querySelector('#series-form button[type="submit"]').disabled,
  }));
  expect(
    JSON.stringify(choices.columns) === '["Names into"]' &&
      JSON.stringify(choices.texts) === '["“Anna”"]' &&
      JSON.stringify(choices.fits) === '["box","shape:p-ball","none"]' &&
      choices.make,
    `The sheet offered ${JSON.stringify(choices)}.`,
  );
  const planned = async () => {
    await page.waitForFunction(
      () =>
        !document
          .querySelector("#series-plan")
          ?.textContent.includes("Checking"),
      null,
      { timeout: 30_000 },
    );
    return page.textContent("#series-plan");
  };
  await page.fill(
    '#series-form textarea[name="rows"]',
    "Anna\nBen\nMaximiliane-Sophie\nŁukasz",
  );
  const plan = await planned();
  expect(
    plan.startsWith(
      "4 names · 1 shrink a lot · 1 with characters the font lacks",
    ) &&
      plan.includes("Maximiliane-Sophie") &&
      plan.includes("lacks Ł"),
    `The plan said ${plan}.`,
  );
  await page.selectOption('#series-form select[name="fit"]', "shape:p-ball");
  const inBall = await planned();
  const widthShown = await page.isVisible('#series-form input[name="width"]');
  expect(
    !widthShown && /Maximiliane-Sophie\d+%/.test(inBall),
    `In the ball the plan said ${inBall}, the width ${widthShown ? "shown" : "hidden"}.`,
  );
  await page.evaluate(async () => {
    globalThis.seriesLooks = [];
    // A look comes as what it changes in the document that the window has.
    const ids = new Set(Object.keys((await window.app.document()).objects));
    const countOf = (look) =>
      look.document
        ? Object.keys(look.document.objects).length
        : (look.patch.order?.length ??
          ids.size +
            look.patch.objects.filter(([id]) => !ids.has(id)).length -
            look.patch.removed.length);
    window.app.onNestProgress((look) =>
      globalThis.seriesLooks.push(
        look
          ? {
              kind: look.kind,
              made: look.made,
              window: look.window === true,
              stop: !document.querySelector("#nest-look .nest-stop")?.hidden,
              objects: countOf(look),
            }
          : null,
      ),
    );
  });
  const steps = (await page.evaluate(() => window.app.history())).done.length;
  await page.click('#series-form button[type="submit"]');
  await page.waitForSelector("#series-sheet[open]", { state: "detached" });
  // The step of the series, once it is there or the time is up.
  const until = Date.now() + 60_000;
  while (
    (await page.evaluate(() => window.app.history())).done.length === steps &&
    Date.now() < until
  ) {
    await page.waitForTimeout(100);
  }
  await page.waitForFunction(() => globalThis.seriesLooks.at(-1) === null);
  const looks = await page.evaluate(() => globalThis.seriesLooks);
  const made = await page.evaluate(() => window.app.document());
  const groups = Object.values(made.groups ?? {}).map((group) => group.name);
  const names = Object.values(made.objects)
    .filter((object) => object.kind === "text")
    .map((object) => [object.text, object.fontSize]);
  const balls = Object.values(made.objects).filter(
    (object) => object.kind === "ellipse" && object.radiusX === 30,
  );
  const history = await page.evaluate(() => window.app.history());
  const series = looks.filter((look) => look?.kind === "series");
  expect(
    JSON.stringify(groups) === '["Anna","Ben","Maximiliane-Sophie","Łukasz"]' &&
      names.length === 4 &&
      names[2][1] < 10 &&
      names[1][1] === 10 &&
      balls.length === 4 &&
      history.done.length === steps + 1 &&
      history.done.at(-1).label === "Make a series of 4 names" &&
      history.done.at(-1).agent === null,
    `The series made ${JSON.stringify({ groups, names, balls: balls.length, last: history.done.at(-1) })}.`,
  );
  expect(
    series.length >= 2 &&
      series.at(-1).made === 4 &&
      series.at(-1).objects === 12 &&
      series.every((look) => look.window && look.stop) &&
      looks.some((look) => look?.kind === "nesting") &&
      looks.at(-1) === null,
    `The canvas showed ${JSON.stringify(looks)}.`,
  );
  // The ball is the design's own group, named after the first name.
  await page.evaluate(() => window.app.undo());
  const undone = await page.evaluate(() => window.app.document());
  expect(
    Object.keys(undone.objects).length === 3 &&
      undone.groups?.["p-group"]?.name === "Sample bauble",
    `Undo left ${JSON.stringify(Object.values(undone.groups ?? {}))}.`,
  );
  // In German, each label of the sheet fits on its line.
  await page.evaluate(() => window.app.setSettings({ language: "de" }));
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await page.click('#layers .node[data-object="p-name"]');
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send(
      "menu-command",
      "series",
    ),
  );
  await page.waitForSelector("#series-sheet[open]");
  const german = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        "#series-sheet .series-option > span:first-child, #series-sheet .series-check, #series-sheet .series-pieces, #series-sheet [data-series], #series-sheet .sheet-buttons button",
      ),
    ].map((each) => ({
      text: each.textContent.trim(),
      wraps:
        each.scrollWidth > each.clientWidth + 1 ||
        each.getBoundingClientRect().height >
          2 * parseFloat(getComputedStyle(each).fontSize) + 6,
    })),
  );
  expect(
    german.length >= 6 &&
      german.some((each) => each.text === "Namen in") &&
      german.some((each) => each.text === "Auf Platten verschachteln") &&
      german.every((each) => !each.wraps),
    `German labels of the sheet wrap: ${JSON.stringify(german)}.`,
  );
  await page.click('#series-form [value="cancel"]');
  await page.evaluate(() => window.app.setSettings({ language: "en" }));
  await page.waitForFunction(() => document.documentElement.lang === "en");
  // The chat's way, where this Promptline holds the port of MCP.
  const client = await mcpClient(page, "e2e-series");
  if (client === null) {
    console.log(
      "personalize_design goes untested here: another Promptline holds the port of MCP.",
    );
  } else {
    try {
      const preview = await callTool(client, "personalize_design", {
        template: ["Sample bauble"],
        names: ["Dora", "Łukasz"],
        preview: true,
      });
      expect(
        preview.names === 2 &&
          preview.missing[0]?.name === "Łukasz" &&
          (await page.evaluate(() => window.app.history())).done.length ===
            steps,
        `The preview said ${JSON.stringify(preview)}.`,
      );
      const byChat = await callTool(client, "personalize_design", {
        template: ["Sample bauble"],
        names: Array.from({ length: 12 }, (_, at) => `Probe ${at + 1}`),
        fit: "shape",
      });
      expect(
        byChat.copies.length === 12 && byChat.left === 0,
        `personalize_design made ${JSON.stringify(byChat)}.`,
      );
      await page.evaluate(() => window.app.undo());
    } finally {
      await client.close();
    }
  }
  console.log(`A series of names walked in ${Date.now() - started} ms.`);
}

/**
 * The inspector shows the few buttons that the selection needs most and "More …" with
 * the rest by task; the search of commands, from Ctrl+K or its button, finds what runs
 * on the selection by any word for it, the last used first, and Enter runs it; the "+"
 * finds as one types. German names fit without wrapping.
 */
async function commandSteps(page) {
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

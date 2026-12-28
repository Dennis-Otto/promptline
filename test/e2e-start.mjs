// The start of the walk: the canvas, the calls of the page, and the room of the start
// page. test/e2e.mjs walks them.

import path from "node:path";
import { documentSvg } from "../src/shared/document/svg.ts";
import { connected, expect } from "./e2e-help.mjs";

/**
 * The canvas as it starts: what it draws, what the page reaches, and a client of the MCP server.
 */
export async function startSteps(page, app) {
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
  // Without a graphics card, as on the Linux of the CI, Chromium plays WebGL on the CPU,
  // which takes seconds for a large path: the canvas draws in software instead, whether
  // or not that WebGL was there when the app started.
  const slowWebgl = await page.evaluate(
    () =>
      document.createElement("canvas").getContext("webgl2", {
        failIfMajorPerformanceCaveat: true,
      }) === null,
  );
  if (slowWebgl) {
    await page
      .waitForFunction(
        () => document.querySelector("#canvas").dataset.renderer === "software",
        null,
        { timeout: 20_000 },
      )
      .catch(() => {
        throw new Error("The canvas draws on a WebGL that the CPU plays.");
      });
  }

  // The page reaches only the calls of window.app.
  const calls = await page.evaluate(() =>
    Object.keys(globalThis.app ?? {}).sort(),
  );
  expect(
    calls.join() ===
      "addMaterial,addMaterialSample,agentLimits,agentReadiness,agentSetup,allowMcpClient,answerAgentView,answerAlert,answerCompare,answerGeometry,answerImage3d,answerModelProduct,answerModelStills,answerPicture,answerText,answerWebp,appearance,approval,approvalSave,assemble,blanks,bookStock,cancelChatResume,cancelPictures,changeName,chat,chatLog,chatModels,chatPicture,checkUpdates,checkpoint,chooseSharedLibrary,closeTab,contextMenu,copyText,countStock,crystalScene,cutter,deleteBlank,deleteMaterial,deleteRecipe,deleteStock,deleteTemplate,depthMap,depthModel,deviceTests,document,documentWhole,downloadFile,downloadUpdate,dropFile,edit,exportCrystal,exportSelection,fileMenu,fitStock,flatFile,flatParts,flatThickness,fontBytes,fonts,forgetShared,geometryProgress,goToStep,guidePictures,guideRead,guideSave,guideUpdate,history,image3dCutter,image3dModel,image3dProgress,inlay,installUpdate,laser,leaveSharedLibrary,librarySharing,linesModel,loadFont,materials,mcpClients,model3d,modelProductFrame,modelProductProgress,modelStillsProgress,namesChange,namesDraw,namesDrawn,namesLay,namesLook,nest,nestCancel,onAgentLimits,onAgentView,onAlert,onBlanksChanged,onChatEvent,onChatReplaced,onCompare,onCrystalShown,onCutterButton,onDepthProgress,onDeviceTests,onDocumentChanged,onGeometry,onImage3d,onImported,onLaserButton,onLibrarySharing,onLiveFrames,onLiveState,onLiveView,onMaterials,onMenuCommand,onModelProduct,onModelStills,onMosaicProgress,onNamesChanged,onNestProgress,onOpenSettings,onOpenedAhead,onPicture,onPlateShown,onPrinterButton,onProjectChanged,onRecipes,onScanProgress,onSettingsChanged,onStockChanged,onStockFitting,onTabsChanged,onTemplatesChanged,onText,onTurnsChanged,onUpdate,onUpdateOpen,onWebp,onWindowShown,onWrapLook,openFile,openIssue,openKeyPage,openLink,openRecent,openRouterCredit,openRouterCreditPage,openUpdatePage,orderFiles,orders,papercraft,papercraftFile,pasteFile,pastePdf,personalize,personalizePlan,phone,pickPicture,pictureModel3d,picturePpi,pictureSpend,placeWrap,plate,printPass,printer,problemReport,productPicture,productPreview,project,providerKeys,quote,quotePdf,readClipboard,readTextHere,recentFiles,recipes,redo,redoTurn,regionEdit,removeProviderKey,renameTemplate,reportProblem,restoreMaterials,results,retryChat,revokeMcpClient,samModel,saveBlank,saveMaterial,saveRecipe,saveStock,saveTemplate,selectTab,setProviderKey,setSettings,settings,shareLibraryNow,showSharedLibrary,signInOpenRouter,solidcraft,speechModel,speechOffer,startMaterial,steerChat,stock,stopChat,styleReference,tabAction,tabs,takeBlank,takeSharedBack,takeStock,templates,textModel,textProgress,turnBefore,undo,undoTurn,updateState,upscaleModel,warmChat,workflow,wrapPicture,writeClipboard",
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
    const client = await connected(url, allowed.token, "e2e");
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
    const nester = await connected(url, allowed.token, "e2e-nest");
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
      const said = [...document.querySelectorAll("#chat-status > *")].map(
        (line) => line.textContent,
      );
      return shown && { hidden: shown.hidden, said };
    });
    // A screen reader hears once that it nests, never each try.
    expect(
      bar?.hidden === true &&
        bar.said.filter((line) => line.startsWith("Nesting")).join() ===
          "Nesting",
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
    const baller = await connected(url, allowed.token, "e2e-balls");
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
    const iconAgent = await connected(url, allowed.token, "e2e-icons");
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
}

/**
 * The window at its smallest: the start page lies between the tools and the sidebar and
 * above the status bar, covering none of them, and takes the room of the sidebar once
 * that is hidden; the way to xTool Studio and each panel of the sidebar have their names,
 * and the check says in words, to a screen reader as well, how the drawing stands.
 */
export async function startPageRoom(page, app) {
  const sized = (width, height) =>
    app.evaluate(
      ({ BrowserWindow }, [width, height]) => {
        const window = BrowserWindow.getAllWindows()[0];
        const before = window.getContentSize();
        window.unmaximize();
        window.setContentSize(width, height);
        return before;
      },
      [width, height],
    );
  const placed = () =>
    page.evaluate(() => {
      const box = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      const [start, tools, sidebar, status] = [
        "#start-page",
        "#tools",
        "#sidebar",
        "#statusbar",
      ].map(box);
      return {
        width: innerWidth,
        clear:
          start.left >= tools.right &&
          start.bottom <= status.top &&
          (sidebar.width === 0 || start.right <= sidebar.left),
        // How far its middle lies from the middle of the room that it has.
        off: Math.abs(
          (start.left + start.right) / 2 -
            (tools.right + (sidebar.width === 0 ? innerWidth : sidebar.left)) /
              2,
        ),
      };
    });
  const before = await sized(900, 560);
  await page.waitForFunction(() => innerWidth === 900, null, {
    timeout: 10_000,
  });
  const beside = await placed();
  expect(
    beside.clear && beside.off < 8,
    `Beside the sidebar, the start page lies ${JSON.stringify(beside)}.`,
  );
  await page.click('[data-command="sidebar"]');
  await page.waitForFunction(
    () => document.querySelector("#sidebar").getClientRects().length === 0,
    null,
    { timeout: 5_000 },
  );
  const alone = await placed();
  expect(
    alone.clear && alone.off < 8,
    `Without the sidebar, the start page lies ${JSON.stringify(alone)}.`,
  );
  await page.click('[data-command="sidebar"]');
  await page.waitForFunction(
    () => document.querySelector("#sidebar").getClientRects().length > 0,
    null,
    { timeout: 5_000 },
  );
  await sized(1280, 800);
  await page.waitForFunction(() => innerWidth === 1280, null, {
    timeout: 10_000,
  });
  // The room beside the buttons of the system comes a moment after the size of the window.
  await page
    .waitForFunction(
      () => document.querySelector(".to-studio-name").offsetWidth > 20,
      null,
      { timeout: 5_000 },
    )
    .catch(() => {});
  const names = await page.$$eval(
    '#titlebar [data-command="open-in-xtool"] span, .segmented [data-panel] span',
    (all) =>
      all.map((each) =>
        each.offsetWidth > 20 && each.scrollWidth <= each.clientWidth
          ? each.textContent.trim()
          : `${each.textContent.trim()}, cut off`,
      ),
  );
  expect(
    names.join("|") ===
      "Open in xTool Studio|Chat|Layers|Inspector|History|Features",
    `The title bar and the sidebar name ${names.join("|")}.`,
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#check").getAttribute("aria-label") ===
      "Check for the machine: Ready",
    null,
    { timeout: 10_000 },
  );
  await sized(...before);
  await page.waitForFunction((width) => innerWidth === width, before[0], {
    timeout: 10_000,
  });
}

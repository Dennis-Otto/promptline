/**
 * Promptline: Desktop app for the xTool X1 laser, the O1 printer and the C1 cutter: an AI-first vector editor whose chat with Claude Code or Codex draws parametric designs in mm, checks them for the machine, builds them in 3D and opens them in xTool Studio with the settings of each layer, on Windows, macOS and Linux.
 *
 * The main process of the app, with the defaults of Electron's security checklist:
 * a sandbox for every page, no Node in the page, the pages from app://bundle/ only,
 * no permission, no new window and no navigation away. It keeps the document in
 * its history and gives the page what it draws; its tests show how to test the main
 * process without Electron.
 *
 * startApp takes what the app works with and starts its parts one after the other, each a
 * file in app/: what a part makes for the others it returns, and what changes while the app
 * runs is in Current of app/host.ts.
 */

import { pathToFileURL } from "node:url";
import { relinker } from "../shared/document/constraints.ts";
import { History } from "../shared/document/history.ts";
import { sharedSolver } from "../shared/document/solver.ts";
import { startDocument } from "../shared/document/start.ts";
import { textOf } from "../shared/i18n.ts";
import { startAsks } from "./app/asks.ts";
import { startBlanks } from "./app/blanks.ts";
import { startChat } from "./app/chat.ts";
import { startChatFiles } from "./app/chat-files.ts";
import { startChatLog } from "./app/chat-log.ts";
import { startDepth } from "./app/depth.ts";
import { startDevices } from "./app/devices.ts";
import { startDrawing } from "./app/drawing.ts";
import { startEdits } from "./app/edits.ts";
import { startFiles } from "./app/files.ts";
import { startGuides } from "./app/guides.ts";
import { startHistory } from "./app/history.ts";
import type {
  AgentHost,
  AppHost,
  AppPaths,
  Current,
  ElectronApi,
} from "./app/host.ts";
import { startKeys } from "./app/keys.ts";
import { startLibraries } from "./app/libraries.ts";
import { startMenus } from "./app/menus.ts";
import { startModels } from "./app/models.ts";
import { startNameLists } from "./app/name-lists.ts";
import { startWindow } from "./app/opening.ts";
import { orderShelf, startOrders } from "./app/orders.ts";
import { startPhone } from "./app/phone.ts";
import { startPictureWork } from "./app/picture-work.ts";
import { startPictures } from "./app/pictures.ts";
import { startProducts } from "./app/products.ts";
import { startProject } from "./app/project.ts";
import { resultShelf, startResults } from "./app/results.ts";
import { startServer } from "./app/server.ts";
import { startSettings } from "./app/settings.ts";
import { startSharing } from "./app/sharing.ts";
import { startSteps } from "./app/steps.ts";
import { startStock } from "./app/stock.ts";
import { startTurn } from "./app/turn.ts";
import { startUpdates } from "./app/updates.ts";
import { drawingWindows } from "./app/windows.ts";
import { startWraps } from "./app/wraps.ts";
import { atommAccount } from "./atomm-account.ts";
import type { Cutter } from "./c1/cutter.ts";
import { mainLayout } from "./font.ts";
import { GivenFiles, projectArgs } from "./given-files.ts";
import { Shelves } from "./library/record-store.ts";
import { MaterialStore } from "./material-store.ts";
import { lateMcp } from "./mcp/later.ts";
import type { McpOptions, RunningMcp } from "./mcp/server.ts";
import type { BedLaser } from "./mcp/workspace.ts";
import { granted, held } from "./microphone.ts";
import type { Printer } from "./o1/printer.ts";
import { Problems } from "./problems.ts";
import {
  isAppUrl,
  modelPathOf,
  resolveAppFile,
  SCHEME,
  START_URL,
} from "./protocol.ts";
import { ProviderKeys } from "./provider-keys.ts";
import type { SolidcraftHost } from "./solidcraft/build.ts";
import { chatProgress } from "./solidcraft/progress.ts";
import { webBrowser } from "./web/browser.ts";
import { inlineWork, type Work } from "./work/jobs.ts";
import type { Laser } from "./x1/laser.ts";
import type { LiveHost } from "./x1/live-ipc.ts";

/** A system without a keychain, where the app keeps no key of a provider. */
export const NO_KEYCHAIN = {
  isEncryptionAvailable: () => false,
  encryptString: (text: string) => Buffer.from(text),
  decryptString: (sealed: Buffer) => sealed.toString(),
};

/** Starts the app: one window, with the defaults of Electron's security checklist. */
export function startApp(
  electron: ElectronApi,
  paths: AppPaths,
  platform: NodeJS.Platform = process.platform,
  history: History = new History(startDocument()),
  // The MCP server with its tools, which load only once the window opens (mcp/later.ts).
  mcp: (options: McpOptions) => Promise<RunningMcp> = lateMcp,
  environment: NodeJS.ProcessEnv = process.env,
  agents?: AgentHost,
  every: (run: () => void, ms: number) => void = (run, ms) => {
    setInterval(run, ms).unref();
  },
  laser?: BedLaser &
    Pick<
      Laser,
      | "status"
      | "discover"
      | "pair"
      | "forget"
      | "capture"
      | "cancelMosaic"
      | "alignCamera"
    >,
  // The keys of other providers of pictures; without a keychain, none is kept.
  keys: ProviderKeys = new ProviderKeys(null, NO_KEYCHAIN),
  // The user's C1, for the scans of its mat.
  cutter?: Pick<
    Cutter,
    "status" | "discover" | "pair" | "forget" | "lastScan" | "picture" | "scan"
  >,
  // The errors of the app, kept on this computer for a report the user reads first.
  problems: Problems = new Problems(null),
  // Who does the long work, such as packing a large project, off the main process;
  // the main process itself in the tests.
  work: Work = inlineWork,
  // The user's library of materials, which holds for every project.
  materials: MaterialStore = new MaterialStore(null),
  // The live video of the X1's cameras, which the window watches; none in most tests.
  live?: LiveHost,
  // The command line of the app and the folder that it started in, which name the
  // projects that a double click on their files opens.
  args: readonly string[] = [],
  folder: string = process.cwd(),
  // The user's O1, for the board in it and xTool Studio's scans of its board.
  printer?: Pick<
    Printer,
    | "status"
    | "discover"
    | "pair"
    | "forget"
    | "board"
    | "lastScan"
    | "picture"
    | "scanBoard"
  > &
    Partial<Pick<Printer, "blanks">>,
  // SolidCraft, which builds the design in 3D in its window; none in most tests.
  solidcraft?: SolidcraftHost,
): void {
  // Filled as the app and its parts start.
  const current = {} as Current;
  const windows = drawingWindows({
    electron,
    paths,
    platform,
    environment,
    problems,
    current,
  });
  const { appWindows, appWindow, openWindow, lastClosed } = windows;
  // Each build in SolidCraft shows in the chat of each window how far it has come.
  const solid =
    solidcraft &&
    chatProgress(solidcraft, (event) => {
      for (const window of appWindows()) {
        window.webContents.send("chat-event", event);
      }
    });
  // Each step puts the texts along a curve onto it, in the fonts that the app knows.
  history.layout = mainLayout;
  // Each step brings the points pinned on another object along to where it is now.
  history.relink = relinker(sharedSolver);
  const { app, net, protocol, session } = electron;
  current.claude = null;

  app.enableSandbox();
  // V8 keeps what it compiled of the page's scripts between starts, as for a web page,
  // so that every start after the first reads the page faster.
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        codeCache: true,
      },
    },
  ]);
  current.windowText = textOf("en");
  // Atomm, xTool's community of projects, for the agent, with the user's own sign-in
  // there in a window of its own, which shows only Atomm and the accounts of its sign-in.
  const atomm = atommAccount(electron, () =>
    current.windowText("atomm.signIn"),
  );
  // The pages of the web that the agent of the chat reads, in a session of their own; a
  // test serves its pages at the address that the environment names.
  const web = webBrowser(electron, () => environment.PROMPTLINE_WEB_STAND_IN);
  // The projects that the system gives the app, as a double click on their files
  // does, which open each in a tab once the window can.
  const given = new GivenFiles();
  given.give(projectArgs(args, folder));
  current.started = false;
  const showWindow = () => {
    if (!current.started) {
      return;
    }
    const window = appWindow();
    if (!window) {
      openWindow();
      return;
    }
    if (window.isMinimized()) {
      window.restore();
    }
    window.focus();
  };
  // macOS hands a file over by an event, also before the app is ready.
  app.on("open-file", (event, file) => {
    event.preventDefault();
    given.give([file]);
    showWindow();
  });
  // A second start, as a double click makes while the app runs, hands its command
  // line over and ends.
  app.on("second-instance", (_event, argv, workingDirectory) => {
    given.give(projectArgs(argv, workingDirectory));
    showWindow();
  });

  app.on("web-contents-created", (_event, contents) => {
    contents.on("will-navigate", (event, address) => {
      if (!isAppUrl(address) && !atomm.navigates(contents, address)) {
        event.preventDefault();
      }
    });
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
  });

  // On macOS an app stays open without a window, as its users expect, unless they quit
  // it: Electron gives a quit up as soon as a window asks before it closes.
  app.on("before-quit", () => {
    current.quitting = true;
  });
  app.on("window-all-closed", () => lastClosed());
  const host: AppHost = {
    ...windows,
    electron,
    paths,
    platform,
    history,
    environment,
    agents,
    laser,
    cutter,
    printer,
    keys,
    problems,
    work,
    materials,
    shelves: new Shelves(paths.shelves ?? null),
    live,
    every,
    mcp,
    solid,
    atomm,
    web,
    given,
    current,
  };

  void app.whenReady().then(() => {
    // Nothing but full screen, which the live picture of the sheet asks for, and the
    // microphone, for the dictation of the chat; macOS asks the user for it as well.
    session.defaultSession.setPermissionRequestHandler(
      (_contents, permission, callback, asked) => {
        void granted(permission, asked, START_URL, async () =>
          platform === "darwin"
            ? electron.systemPreferences.askForMediaAccess("microphone")
            : true,
        ).then(callback);
      },
    );
    session.defaultSession.setPermissionCheckHandler(
      (_contents, permission, _origin, checked) =>
        held(permission, checked, START_URL),
    );
    protocol.handle(SCHEME, (request) => {
      const relative = modelPathOf(request.url);
      const file =
        relative === null
          ? resolveAppFile(paths.renderer, request.url)
          : (current.triposr?.served(relative) ??
            current.isnet?.served(relative) ??
            current.lines?.served(relative) ??
            current.sam?.served(relative) ??
            current.languageData?.served(relative) ??
            current.speech?.turbo.served(relative) ??
            current.speech?.small.served(relative) ??
            null);
      return file
        ? net.fetch(pathToFileURL(file).toString())
        : new Response("Not found", { status: 404 });
    });
    const settingsPart = startSettings(host);
    const drawingPart = startDrawing(host, settingsPart);
    const updatesPart = startUpdates(host, settingsPart);
    const asksPart = startAsks(host, drawingPart);
    const picturesPart = startPictures(
      host,
      settingsPart,
      drawingPart,
      asksPart,
    );
    const pictureWorkPart = startPictureWork(
      host,
      settingsPart,
      drawingPart,
      picturesPart,
    );
    const wrapsPart = startWraps(
      host,
      settingsPart,
      drawingPart,
      picturesPart,
      pictureWorkPart,
    );
    const namesPart = startNameLists(
      host,
      settingsPart,
      drawingPart,
      asksPart,
      picturesPart,
      pictureWorkPart,
    );
    const depthPart = startDepth(
      host,
      drawingPart,
      asksPart,
      picturesPart,
      pictureWorkPart,
    );
    const modelsPart = startModels(
      host,
      drawingPart,
      asksPart,
      picturesPart,
      depthPart,
    );
    const stepsPart = startSteps(host, settingsPart, drawingPart, picturesPart);
    const serverPart = startServer(
      host,
      settingsPart,
      drawingPart,
      asksPart,
      picturesPart,
      pictureWorkPart,
      wrapsPart,
      namesPart,
      depthPart,
      modelsPart,
      stepsPart,
    );
    startKeys(host, settingsPart, asksPart, picturesPart, serverPart);
    const chatLogPart = startChatLog(host, drawingPart, picturesPart);
    startChatFiles(
      host,
      settingsPart,
      drawingPart,
      asksPart,
      picturesPart,
      pictureWorkPart,
      wrapsPart,
    );
    const guidesPart = startGuides(
      host,
      settingsPart,
      asksPart,
      picturesPart,
      modelsPart,
    );
    const productsPart = startProducts(
      host,
      settingsPart,
      drawingPart,
      picturesPart,
    );
    const turnPart = startTurn(
      host,
      settingsPart,
      asksPart,
      picturesPart,
      pictureWorkPart,
      serverPart,
      chatLogPart,
    );
    startChat(
      host,
      settingsPart,
      drawingPart,
      asksPart,
      picturesPart,
      pictureWorkPart,
      namesPart,
      modelsPart,
      productsPart,
      serverPart,
      chatLogPart,
      turnPart,
    );
    const devicesPart = startDevices(
      host,
      settingsPart,
      drawingPart,
      depthPart,
      turnPart,
    );
    const editsPart = startEdits(
      host,
      drawingPart,
      asksPart,
      picturesPart,
      stepsPart,
    );
    const historyPart = startHistory(
      host,
      drawingPart,
      asksPart,
      pictureWorkPart,
      chatLogPart,
    );
    startPhone(
      host,
      settingsPart,
      drawingPart,
      asksPart,
      picturesPart,
      pictureWorkPart,
      depthPart,
      stepsPart,
      chatLogPart,
      turnPart,
      devicesPart,
      historyPart,
    );
    const projectPart = startProject(
      host,
      settingsPart,
      drawingPart,
      asksPart,
      picturesPart,
      depthPart,
      turnPart,
      devicesPart,
    );
    const filesPart = startFiles(
      host,
      settingsPart,
      drawingPart,
      picturesPart,
      stepsPart,
      editsPart,
      projectPart,
    );
    const librariesPart = startLibraries(
      host,
      settingsPart,
      drawingPart,
      pictureWorkPart,
      historyPart,
      projectPart,
    );
    startBlanks(host, drawingPart, projectPart);
    startStock(host, drawingPart);
    // The shelves are open before the sharing looks at them first: one that comes later
    // lacked all its records then, as if the user had deleted them.
    orderShelf(host);
    resultShelf(host);
    const { sync } = startSharing(
      host,
      settingsPart,
      pictureWorkPart,
      librariesPart,
    );
    const resultsPart = startResults(host, settingsPart, picturesPart);
    startOrders(
      host,
      settingsPart,
      asksPart,
      picturesPart,
      guidesPart,
      projectPart,
      filesPart,
      sync,
      resultsPart,
    );
    startMenus(
      host,
      settingsPart,
      updatesPart,
      asksPart,
      projectPart,
      filesPart,
    );
    startWindow(host, settingsPart, updatesPart, projectPart, filesPart);
  });
}

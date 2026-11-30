/**
 * Promptline: An AI-first vector editor whose chat with Claude Code or Codex draws on the canvas, for graphics that a laser, a printer or a cutter makes.
 *
 * The main process of the app, with the defaults of Electron's security checklist:
 * a sandbox for every page, no Node in the page, the pages from app://bundle/ only,
 * no permission, no new window and no navigation away. It keeps the document in
 * its history and gives the page what it draws; its tests show how to test the main
 * process without Electron.
 */
import { pathToFileURL } from "node:url";
import type * as Electron from "electron";
import { History } from "../shared/document/history.ts";
import { welcomeDocument } from "../shared/document/welcome.ts";
import { isAppUrl, resolveAppFile, SCHEME, START_URL } from "./protocol.ts";

/** What the app takes from Electron, so that the tests can give it fakes instead. */
export type ElectronApi = Pick<
  typeof Electron,
  | "app"
  | "BrowserWindow"
  | "ipcMain"
  | "net"
  | "protocol"
  | "session"
  | "systemPreferences"
> & {
  autoUpdater: { checkForUpdatesAndNotify(): Promise<unknown> };
};

export interface AppPaths {
  /** The folder of the pages, dist/renderer. */
  renderer: string;
  /** The preload script, dist/preload/index.cjs. */
  preload: string;
}

/** The height of the title bar that the page draws, in pixels. */
export const TITLE_BAR = 52;

/**
 * The window draws its own title bar, as the toolbar of the guidelines: on macOS the
 * traffic lights sit in it, elsewhere the buttons of the window lie over its right end.
 */
export function windowChrome(
  platform: NodeJS.Platform,
): Electron.BrowserWindowConstructorOptions {
  return platform === "darwin"
    ? { titleBarStyle: "hidden", trafficLightPosition: { x: 18, y: 18 } }
    : {
        titleBarStyle: "hidden",
        titleBarOverlay: {
          color: "#00000000",
          symbolColor: "#808080",
          height: TITLE_BAR,
        },
      };
}

/** The accent colour of the system as #rrggbb, where the system has one. */
export function accentColor(
  preferences: Pick<typeof Electron.systemPreferences, "getAccentColor">,
): string | null {
  try {
    const color = preferences.getAccentColor();
    return /^[0-9a-f]{6}/i.test(color)
      ? `#${color.slice(0, 6).toLowerCase()}`
      : null;
  } catch {
    // Linux has no accent colour that Electron reads.
    return null;
  }
}

/** Starts the app: one window, with the defaults of Electron's security checklist. */
export function startApp(
  electron: ElectronApi,
  paths: AppPaths,
  platform: NodeJS.Platform = process.platform,
  history: History = new History(welcomeDocument()),
): void {
  const {
    app,
    BrowserWindow,
    ipcMain,
    net,
    protocol,
    session,
    systemPreferences,
  } = electron;

  app.enableSandbox();
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true },
    },
  ]);

  const openWindow = (): void => {
    const window = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 900,
      minHeight: 560,
      ...windowChrome(platform),
      webPreferences: {
        preload: paths.preload,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });
    void window.loadURL(START_URL);
  };

  app.on("web-contents-created", (_event, contents) => {
    contents.on("will-navigate", (event, address) => {
      if (!isAppUrl(address)) {
        event.preventDefault();
      }
    });
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
  });

  // On macOS an app stays open without a window, as its users expect.
  app.on("window-all-closed", () => {
    if (platform !== "darwin") {
      app.quit();
    }
  });

  void app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler(
      (_contents, _permission, callback) => callback(false),
    );
    protocol.handle(SCHEME, (request) => {
      const file = resolveAppFile(paths.renderer, request.url);
      return file
        ? net.fetch(pathToFileURL(file).toString())
        : new Response("Not found", { status: 404 });
    });
    // The page draws the document as the history has it now.
    ipcMain.handle("document", () => history.document);
    ipcMain.handle("appearance", () => ({
      accent: accentColor(systemPreferences),
      platform,
    }));
    openWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        openWindow();
      }
    });
    // An installed app looks for a newer release on GitHub, by the latest*.yml that
    // every release attaches; macOS installs it only into a signed app.
    if (app.isPackaged) {
      electron.autoUpdater
        .checkForUpdatesAndNotify()
        .catch((error: unknown) =>
          console.warn("No update was found this time:", error),
        );
    }
  });
}

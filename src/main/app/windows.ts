/**
 * The windows of the drawing: how one opens, how large its words are, and what it asks before
 * it closes. The parts of the app send each window what changed.
 */
import type * as Electron from "electron";
import { DEFAULT_SETTINGS } from "../../shared/settings.ts";
import { pageAgain } from "../page-again.ts";
import { START_URL } from "../protocol.ts";
import { recoveryFile } from "../recovery.ts";
import {
  MIN_HEIGHT,
  MIN_WIDTH,
  type Placement,
  readPlacement,
  writePlacement,
} from "../window-state.ts";
import { TITLE_BAR, TRAFFIC_LIGHTS, windowChrome } from "./chrome.ts";
import type { AppHost } from "./host.ts";
import { textMenu } from "./menu-items.ts";

export function drawingWindows({
  electron,
  paths,
  platform,
  environment,
  problems,
  current,
}: Pick<
  AppHost,
  "electron" | "paths" | "platform" | "environment" | "problems" | "current"
>) {
  const { app, BrowserWindow, Menu, screen } = electron;
  // The windows of the drawing. Others are open at times, such as those of the sign-in at
  // Atomm, which show pages of others, or the hidden one that prints a guide: they get
  // neither the drawing nor a question, and don't keep the app open.
  const ofDrawing = new WeakSet<Electron.BrowserWindow>();
  const appWindows = () =>
    electron.BrowserWindow.getAllWindows().filter((each) =>
      ofDrawing.has(each),
    );
  /** The window of the drawing, null while there is none. */
  const appWindow = () => appWindows()[0] ?? null;
  current.uiScale = DEFAULT_SETTINGS.uiScale;
  /**
   * How large the words and the buttons are now, 1 for their own size: no larger than leaves
   * the page the room of the smallest window, as everything else would lie on top of each other.
   */
  const scaleNow = () => {
    const window = appWindow();
    const { width, height } = window?.getBounds() ?? {
      width: MIN_WIDTH,
      height: MIN_HEIGHT,
    };
    return Math.min(
      current.uiScale / 100,
      Math.max(1, Math.min(width / MIN_WIDTH, height / MIN_HEIGHT)),
    );
  };
  /** Shows a window at the size of the settings, its title bar with the buttons of the system too. */
  const scaleWindow = (window: Electron.BrowserWindow) => {
    const scale = scaleNow();
    window.webContents.setZoomFactor(scale);
    if (platform === "darwin") {
      window.setWindowButtonPosition({
        x: Math.round(TRAFFIC_LIGHTS * scale),
        y: Math.round(TRAFFIC_LIGHTS * scale),
      });
    } else {
      window.setTitleBarOverlay({ height: Math.round(TITLE_BAR * scale) });
    }
  };
  // The copy of a project with changes, for after a crash.
  const recovery = paths.recovery ? recoveryFile(paths.recovery) : null;
  current.copyWaits = false;
  // Whether the user let everything go, so that the window closes without a question;
  // a run by a test or a script that says PROMPTLINE_DISCARD_ON_CLOSE=1 closes at once,
  // so that no question waits for an answer that never comes.
  const discards = environment.PROMPTLINE_DISCARD_ON_CLOSE === "1";
  current.leaving = discards;
  // Whether the whole app is to end, as by Cmd+Q, which a question of the window holds up.
  current.quitting = false;
  const dropCopy = () => {
    if (!current.copyWaits) {
      recovery?.clear();
    }
  };
  /** The window of the drawing closed: the agent ends, and the app with it, but on macOS. */
  const lastClosed = () => {
    current.claude?.close();
    if (platform !== "darwin" || current.quitting) {
      app.quit();
    }
  };
  const openWindow = (): void => {
    // Maximized the first time, and afterwards as the user left the window.
    const placed: Placement = paths.window
      ? readPlacement(
          paths.window,
          screen.getAllDisplays().map((display) => display.workArea),
        )
      : { maximized: true };
    const window = new BrowserWindow({
      width: placed.bounds?.width ?? 1280,
      height: placed.bounds?.height ?? 800,
      ...(placed.bounds ? { x: placed.bounds.x, y: placed.bounds.y } : {}),
      minWidth: MIN_WIDTH,
      minHeight: MIN_HEIGHT,
      show: false,
      ...windowChrome(platform),
      webPreferences: {
        preload: paths.preload,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });
    ofDrawing.add(window);
    window.on("closed", () => {
      // The windows that are left, such as that of the sign-in at Atomm, go with it.
      ofDrawing.delete(window);
      if (appWindow() === null) {
        lastClosed();
      }
    });
    // It shows once its page is drawn, maximized or in its place, without a flash.
    window.once("ready-to-show", () => {
      if (placed.maximized) {
        window.maximize();
      }
      window.show();
    });
    // Minimised or hidden, the page still counts itself visible; it hears so from here,
    // so that the X1's live video stops while nobody sees it, and goes on once shown.
    const shown = (visible: boolean) => () =>
      window.webContents.send("window-shown", visible);
    window.on("minimize", shown(false));
    window.on("hide", shown(false));
    window.on("restore", shown(true));
    window.on("show", shown(true));
    // A right click on text: copy, cut and paste, where the page shows no menu of its own.
    window.webContents.on("context-menu", (_event, click) => {
      const items = textMenu(click, current.windowText);
      if (items.length > 0) {
        Menu.buildFromTemplate(items).popup({ window });
      }
    });
    // A page that went away is an error of the report, by the reason alone; one that
    // broke down, as when its process crashed or ran out of memory, loads again
    // (page-again.ts), and shows the drawing, the chat and the tabs again.
    const again = pageAgain();
    window.webContents.on("render-process-gone", (_event, details) => {
      const loads = !window.isDestroyed() && again(details.reason);
      problems.record(
        "window",
        `The page went away: ${details.reason}${loads ? "; it loads again" : ""}`,
      );
      if (loads) {
        window.webContents.reload();
      }
    });
    // F11 switches full screen on and off, on Windows and Linux as on macOS its menu.
    window.webContents.on("before-input-event", (event, input) => {
      if (input.type === "keyDown" && input.key === "F11") {
        event.preventDefault();
        window.setFullScreen(!window.isFullScreen());
      }
    });
    // A window with changes that aren't saved, or with work that runs, asks first, and
    // closes once they are safe.
    current.leaving = discards;
    window.on("close", (event) => {
      // Its place, for the next start: full screen counts as maximized.
      if (paths.window) {
        writePlacement(paths.window, {
          bounds: window.getNormalBounds(),
          maximized: window.isMaximized() || window.isFullScreen(),
        });
      }
      if (current.leaving || !current.atStake()) {
        // Closed as the user wanted: no copy for after a crash.
        dropCopy();
        return;
      }
      event.preventDefault();
      void current.mayGo().then((may) => {
        if (!may) {
          current.quitting = false;
        } else if (!window.isDestroyed()) {
          current.leaving = true;
          dropCopy();
          window.close();
        }
      });
    });
    // Windows signs the user out, restarts or shuts down: what isn't saved goes into the
    // copy now, which the next start offers, as the last one may be two minutes old.
    window.on("query-session-end", () => current.keepCopy());
    window.webContents.once("did-finish-load", () => current.pageShows());
    // Each time the page loads, as it does again after it went away.
    window.webContents.on("dom-ready", () => scaleWindow(window));
    window.on("resize", () => {
      if (current.uiScale > 100) {
        scaleWindow(window);
      }
    });
    void window.loadURL(START_URL);
  };

  return {
    appWindows,
    appWindow,
    scaleNow,
    scaleWindow,
    discards,
    recovery,
    lastClosed,
    openWindow,
  };
}

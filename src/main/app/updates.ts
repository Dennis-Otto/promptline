/**
 * The updates of an installed app, the report of problems, and the few links and files that
 * the window asks for.
 */

import { documentFrom } from "../../shared/document/file.ts";
import { MAX_PLATES } from "../../shared/document/model.ts";
import { webLink } from "../../shared/web-address.ts";
import { ISSUES, problemReport } from "../problems.ts";
import { appUpdates, RELEASES } from "../updates.ts";
import type { AppHost } from "./host.ts";
import type { SettingsPart } from "./settings.ts";

export function startUpdates(
  { electron, platform, problems, discards, appWindows, current }: AppHost,
  { localeOf }: SettingsPart,
) {
  const { app, ipcMain } = electron;
  // The updates of an installed app, which the window shows and the user starts.
  const updates = appUpdates(electron.autoUpdater, app.isPackaged, (state) => {
    // An update that didn't install leaves the window as it was, which asks again.
    if (state.state === "error") {
      current.leaving = discards;
    }
    for (const window of appWindows()) {
      window.webContents.send("update-changed", state);
    }
  });
  ipcMain.handle("update-state", () => updates.state());
  ipcMain.handle("update-check", () => updates.check());
  ipcMain.handle("update-download", () => updates.download());
  // The installer of an update ends every process of the app, so what isn't saved is
  // asked about before it starts.
  ipcMain.handle("update-install", async () => {
    if (updates.state().state === "ready" && (await current.mayGo())) {
      current.leaving = true;
      updates.install();
    }
  });
  ipcMain.handle("update-page", () => electron.shell.openExternal(RELEASES));
  // An error of the page, kept with those of the app; the report of them, which
  // the page shows before the user copies it; and the page of a new issue, which
  // opens empty, as the user pastes the report there.
  ipcMain.handle("report-problem", (_event, problem: unknown) => {
    const { message, stack } = (problem ?? {}) as {
      message?: unknown;
      stack?: unknown;
    };
    if (typeof message !== "string") {
      return false;
    }
    problems.record("page", {
      message,
      ...(typeof stack === "string" ? { stack } : {}),
    });
    return true;
  });
  ipcMain.handle("problem-report", () =>
    problemReport(
      {
        version: app.getVersion(),
        platform,
        arch: process.arch,
        electron: process.versions.electron ?? "–",
        locale: localeOf(current.settings),
      },
      problems.list(),
    ),
  );
  ipcMain.handle("open-issue", () => electron.shell.openExternal(ISSUES));
  // A link of an answer in the browser of the system, of the public web alone.
  ipcMain.handle("open-link", async (_event, address: unknown) => {
    const link = webLink(address);
    if (link) {
      await electron.shell.openExternal(link.address);
    }
    return link !== null;
  });
  // The plates of an order, each a document that the page laid out: each is built
  // again as a file is, saved as a project of xTool Studio in a folder that the user
  // chooses, and the folder shown. How many files, or null.
  // The plate that the window shows, which xTool Studio opens.
  ipcMain.handle("plate", (_event, at: unknown) => {
    if (typeof at === "number") {
      current.opened.plate = at;
    }
    return current.opened.plate;
  });
  ipcMain.handle("order-files", async (_event, plates: unknown) => {
    if (
      !Array.isArray(plates) ||
      plates.length === 0 ||
      plates.length > MAX_PLATES
    ) {
      return null;
    }
    // A plate that isn't a document is a fault of the page, which its report keeps.
    const documents = plates.map((plate) => documentFrom(plate));
    const files = await current.opened.savePlates(documents);
    if (!files) {
      return null;
    }
    electron.shell.showItemInFolder(files[0] as string);
    return files.length;
  });
  // The menu looks at once, and opens the sheet of the update to say what it found.
  const checkUpdates = () => {
    for (const window of appWindows()) {
      window.webContents.send("update-open");
    }
    void updates.check();
  };
  return { updates, checkUpdates };
}

/** What the other parts of the app take from this one. */
export type UpdatesPart = ReturnType<typeof startUpdates>;

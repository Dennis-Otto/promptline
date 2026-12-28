/**
 * The menus, the tabs and the clipboard for the window, and the fonts of the system.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  clipboardFiles,
  clipboardPdf,
  copyText,
  readClipboard,
  writeClipboard,
} from "../clipboard.ts";
import { TAB_COMMANDS, type TabCommand } from "../document-tabs.ts";
import { takesDropped } from "../dropped.ts";
import { learnFont } from "../font.ts";
import { loadedFont } from "../fonts.ts";
import { PROJECT_COMMANDS, type ProjectCommand } from "../project.ts";
import type { AsksPart } from "./asks.ts";
import { accentColor } from "./chrome.ts";
import type { FilesPart } from "./files.ts";
import type { AppHost } from "./host.ts";
import {
  type AppCommand,
  appMenu,
  menuBar,
  nativeItems,
} from "./menu-items.ts";
import type { ProjectPart } from "./project.ts";
import type { SettingsPart } from "./settings.ts";
import type { UpdatesPart } from "./updates.ts";

export function startMenus(
  { electron, platform, solid, appWindow, scaleNow, current }: AppHost,
  { text }: SettingsPart,
  { checkUpdates }: UpdatesPart,
  { fonts }: AsksPart,
  { opened, tabbed }: ProjectPart,
  { runCommand, run, recentMenu, takeDropped }: FilesPart,
) {
  const {
    ipcMain,
    BrowserWindow,
    Menu,
    clipboard,
    ClipboardItem,
    dialog,
    systemPreferences,
  } = electron;
  // The page asks for the title, runs a command of the menu File, or opens the menu
  // under its button.
  ipcMain.handle("project", async (_event, command: unknown) => {
    if (
      PROJECT_COMMANDS.includes(command as ProjectCommand) ||
      TAB_COMMANDS.includes(command as TabCommand)
    ) {
      await runCommand(command as AppCommand);
    }
    return opened.title;
  });
  // The tab bar: the tabs, and a tab chosen or closed by its id.
  ipcMain.handle("tabs", () => tabbed.list());
  ipcMain.handle("tab-select", (_event, id: unknown) =>
    typeof id === "number" ? tabbed.select(id) : false,
  );
  ipcMain.handle("tab-close", (_event, id: unknown) =>
    typeof id === "number" ? tabbed.close(id) : false,
  );
  // The menu of a tab and a drag in the tab bar: a copy, the others closed, a move.
  ipcMain.handle(
    "tab-action",
    (_event, action: unknown, id: unknown, index: unknown) => {
      if (typeof id !== "number") {
        return false;
      }
      if (action === "duplicate") {
        return tabbed.duplicate(id);
      }
      if (action === "close-others") {
        return tabbed.closeOthers(id);
      }
      return action === "move" && typeof index === "number"
        ? tabbed.move(id, index)
        : false;
    },
  );
  // The selection alone, which the page names, exported as the menu File does.
  ipcMain.handle("export-selection", async (_event, ids: unknown) =>
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.every((id) => typeof id === "string")
      ? opened.export(ids)
      : false,
  );
  ipcMain.handle("file-menu", (event, x: unknown, y: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    Menu.buildFromTemplate(
      appMenu(
        run,
        () => window?.webContents.send("open-settings"),
        () => window?.webContents.send("menu-command", "shortcuts"),
        text,
        recentMenu,
        checkUpdates,
        () => window?.webContents.send("menu-command", "devices"),
        () => window?.webContents.send("menu-command", "report-problem"),
        () => window?.webContents.send("menu-command", "prepare-order"),
        () => window?.webContents.send("menu-command", "phone"),
        () => window?.webContents.send("menu-command", "materials"),
        solid
          ? () => window?.webContents.send("menu-command", "solidcraft")
          : undefined,
        () => window?.webContents.send("menu-command", "orders"),
        () => window?.webContents.send("menu-command", "blanks"),
        () => window?.webContents.send("menu-command", "stock"),
      ),
    ).popup({
      ...(window ? { window } : {}),
      x: Math.round(Number(x) * scaleNow()) || 0,
      y: Math.round(Number(y) * scaleNow()) || 0,
    });
  });
  // The context menu of the canvas, whose items the page chooses.
  ipcMain.handle("context-menu", (event, items: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    Menu.buildFromTemplate(
      nativeItems(items, (id) => event.sender.send("menu-command", id)),
    ).popup(window ? { window } : {});
  });
  // The menu bar of macOS, in the language of the moment; elsewhere none.
  const setMenuBar = () =>
    Menu.setApplicationMenu(
      platform === "darwin"
        ? Menu.buildFromTemplate(
            menuBar(
              run,
              () => appWindow()?.webContents.send("open-settings"),
              text,
              recentMenu,
              checkUpdates,
              () => appWindow()?.webContents.send("menu-command", "devices"),
              () =>
                appWindow()?.webContents.send("menu-command", "report-problem"),
              () =>
                appWindow()?.webContents.send("menu-command", "prepare-order"),
              () => appWindow()?.webContents.send("menu-command", "phone"),
              () => appWindow()?.webContents.send("menu-command", "materials"),
              solid
                ? () =>
                    appWindow()?.webContents.send("menu-command", "solidcraft")
                : undefined,
              () => appWindow()?.webContents.send("menu-command", "orders"),
              () => appWindow()?.webContents.send("menu-command", "blanks"),
              () => appWindow()?.webContents.send("menu-command", "stock"),
            ),
          )
        : null,
    );
  current.setMenuBar = setMenuBar;
  setMenuBar();
  // The clipboard of the system, which other drawing programs share.
  ipcMain.handle("read-clipboard", () =>
    readClipboard(clipboard, takesDropped),
  );
  /** What the clipboard holds; nothing where it can't be read. */
  const onClipboard = () => clipboard.read().catch(() => []);
  // A file copied in a file manager, by its place among those that read-clipboard
  // named, comes in as one dropped onto the window does.
  ipcMain.handle("paste-file", async (_event, at: unknown) => {
    const files = await clipboardFiles(await onClipboard(), takesDropped);
    const file = typeof at === "number" ? files[at] : undefined;
    return file !== undefined && takeDropped(file);
  });
  // The data of a PDF that the clipboard holds comes in as an import does.
  ipcMain.handle("paste-pdf", async () => {
    const pdf = await clipboardPdf(await onClipboard());
    return pdf !== null && opened.pastePdf(pdf);
  });
  ipcMain.handle("write-clipboard", (_event, svg: unknown) =>
    writeClipboard(clipboard, (payloads) => new ClipboardItem(payloads), svg),
  );
  // A text of the chat, such as a reply of the agent, as plain text.
  ipcMain.handle("copy-text", (_event, text: unknown) =>
    copyText(clipboard, text),
  );
  // The fonts of the system, and a font file that the user loads.
  ipcMain.handle("fonts", () => fonts.families());
  // The main process keeps each font it reads, for the texts along a curve, but not
  // those that the list of the fonts only previews: hundreds of them take gigabytes,
  // and reading one of Chinese holds everything up for a second.
  ipcMain.handle("font-bytes", async (_event, family: unknown, listed) => {
    const bytes = await fonts.bytes(family);
    if (typeof family === "string" && listed !== true) {
      learnFont(family, bytes);
    }
    return bytes;
  });
  ipcMain.handle("load-font", async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const options = {
      properties: ["openFile" as const],
      filters: [
        { name: text("fonts.kind"), extensions: ["ttf", "otf", "woff"] },
      ],
    };
    const chosen = await (window
      ? dialog.showOpenDialog(window, options)
      : dialog.showOpenDialog(options));
    const file = chosen.canceled ? undefined : chosen.filePaths[0];
    if (!file) {
      return null;
    }
    const bytes = await readFile(file).catch(() => null);
    const loaded = loadedFont(
      bytes && new Uint8Array(bytes),
      path.basename(file),
      text,
    );
    return typeof loaded === "string" ? { why: loaded } : loaded;
  });
  ipcMain.handle("appearance", () => ({
    accent: accentColor(systemPreferences),
    platform,
  }));
}

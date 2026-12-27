/**
 * The settings of the user in the main process: read at the start, changed by the page, with
 * the language, the start document and the material that they choose.
 */

import { chooseMaterialEdit } from "../../shared/document/materials.ts";
import type { Document } from "../../shared/document/model.ts";
import { applyAll } from "../../shared/document/operations.ts";
import { startDocument, startsWithLaser } from "../../shared/document/start.ts";
import { modulesOn } from "../../shared/document/x1-rotary.ts";
import {
  type Locale,
  resolveLocale,
  type Text,
  textOf,
} from "../../shared/i18n.ts";
import {
  checkSettings,
  DEFAULT_SETTINGS,
  modulesOf,
  type Settings,
  startMachineOf,
} from "../../shared/settings.ts";
import { readSettings, writeSettings } from "../settings.ts";
import type { AppHost } from "./host.ts";

export function startSettings({
  electron,
  paths,
  history,
  problems,
  materials,
  appWindows,
  scaleWindow,
  current,
}: AppHost) {
  const { nativeTheme, app, ipcMain } = electron;
  current.settings = paths.settings
    ? readSettings(paths.settings)
    : DEFAULT_SETTINGS;
  nativeTheme.themeSource = current.settings.theme;
  current.uiScale = current.settings.uiScale;
  // The language of the texts of the main process, as the settings or the system say.
  const localeOf = (chosen: Settings): Locale =>
    resolveLocale(chosen.language, app.getLocale());
  current.locale = localeOf(current.settings);
  /** A new document as the settings make it: in their language, on the working area of their machine. */
  const startOf = (chosen: Settings): Document =>
    startDocument(localeOf(chosen), startMachineOf(chosen));
  /** A new document with a material of the library in the laser; as it is for none, or where no laser works. */
  const withStartMaterial = (
    document: Document,
    id: string | undefined,
    chosen: Settings = current.settings,
  ): Document => {
    const material = materials.list().find((each) => each.id === id);
    return material && startsWithLaser(document)
      ? applyAll(
          document,
          chooseMaterialEdit(
            document,
            material,
            localeOf(chosen),
            modulesOn(document.artboard, modulesOf(chosen)),
          ).operations,
        ).document
      : document;
  };
  // The welcome document, untouched, in the language of the window.
  if (
    history.revision === 0 &&
    JSON.stringify(history.document) === JSON.stringify(startDocument())
  ) {
    history.reset(startOf(current.settings));
  }
  const text: Text = (key, values) => textOf(current.locale)(key, values);
  current.windowText = text;
  /**
   * Writes a small file of the app's data. Where the disk takes none, as a full one,
   * the report of problems says so, and what the user did goes on without it.
   */
  const kept = (write: () => void) => {
    try {
      write();
    } catch (error) {
      problems.record("app", error);
    }
  };
  ipcMain.handle("settings", () => current.settings);
  ipcMain.handle("set-settings", (_event, changes: unknown) =>
    changeSettings(changes),
  );
  const heard = new Set<() => void>();
  /** The settings with the changes that pass their checks, kept and sent to each window. */
  function changeSettings(changes: unknown) {
    const checked = checkSettings(current.settings, changes);
    const { material } = history.document;
    const before = withStartMaterial(startOf(current.settings), material?.id);
    current.settings = checked.settings;
    current.uiScale = current.settings.uiScale;
    nativeTheme.themeSource = current.settings.theme;
    // The welcome document, still untouched, takes a new language or machine too.
    const after = withStartMaterial(startOf(current.settings), material?.id);
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      current.project?.translate(before, after);
      current.changed(history.document);
    }
    // A new language renames the menus and the title at once.
    if (localeOf(current.settings) !== current.locale) {
      current.locale = localeOf(current.settings);
      current.setMenuBar();
      current.changed(history.document);
    }
    const file = paths.settings;
    if (file) {
      kept(() => writeSettings(file, current.settings));
    }
    for (const window of appWindows()) {
      scaleWindow(window);
      window.webContents.send("settings-changed", current.settings);
    }
    for (const listener of heard) {
      listener();
    }
    return checked;
  }
  return {
    localeOf,
    startOf,
    withStartMaterial,
    text,
    kept,
    changeSettings,
    /** Hears of each change of the settings, of a window as of the app. */
    onSettings: (listener: () => void) => {
      heard.add(listener);
    },
  };
}

/** What the other parts of the app take from this one. */
export type SettingsPart = ReturnType<typeof startSettings>;

/**
 * The library that the computers of one user share through a folder of a service such as
 * Nextcloud: chosen in the settings, brought together at the start, after each change
 * here, as the service brings a file, as a window comes to the front, and now and then.
 */
import { watch } from "node:fs";
import { mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { sharedFolderName } from "../../shared/library/shared-library.ts";
import {
  materialSource,
  recipeSource,
  settingSource,
  templateSource,
} from "../library/sources.ts";
import { LibrarySync, MARKER } from "../library/sync.ts";
import type { AppHost } from "./host.ts";
import type { LibrariesPart } from "./libraries.ts";
import type { PictureWorkPart } from "./picture-work.ts";
import type { SettingsPart } from "./settings.ts";

/** How long after a change both are brought together, so that several at once count as one, in ms. */
export const SHARE_AFTER = 1000;
/** How often the folder is looked at without a word of the system, as on a network drive, in ms. */
export const SHARE_INTERVAL = 60_000;

/**
 * The folder of the library for one that the user chose: that one where it holds a
 * library or nothing, or bears its name; else the library in it, which another computer
 * may have made, or a new folder of its own, so that no other file lies among its files.
 */
export async function libraryFolderIn(
  chosen: string,
  name: string,
): Promise<string> {
  const holds = (folder: string) =>
    stat(path.join(folder, MARKER)).then(
      () => true,
      () => false,
    );
  if ((await holds(chosen)) || path.basename(chosen) === name) {
    return chosen;
  }
  const inside = await readdir(chosen, { withFileTypes: true });
  for (const each of inside) {
    const folder = path.join(chosen, each.name);
    if (each.isDirectory() && (await holds(folder))) {
      return folder;
    }
  }
  return inside.length === 0 ? chosen : path.join(chosen, name);
}

export function startSharing(
  {
    electron,
    paths,
    materials,
    shelves,
    problems,
    appWindow,
    appWindows,
    every,
    current,
  }: AppHost,
  { text, changeSettings, onSettings }: SettingsPart,
  { templates }: PictureWorkPart,
  { recipes }: LibrariesPart,
  // The word of the system that a file came, and how long after it both are brought
  // together, which the tests give as fakes.
  look: typeof watch = watch,
  after: number = SHARE_AFTER,
) {
  const { app, dialog, ipcMain, shell } = electron;
  const sources = [
    materialSource(materials),
    templateSource(templates),
    recipeSource(recipes.list, recipes.keep),
    settingSource(() => current.settings, changeSettings),
  ];
  const sync = new LibrarySync({
    file: paths.sharing ?? null,
    aside: paths.sharingAside ?? null,
    app: app.getVersion(),
    sources: () => [...sources, ...shelves.sources()],
    heard: (state) => {
      for (const window of appWindows()) {
        window.webContents.send("library-sharing", state);
      }
    },
  });
  let waiting: NodeJS.Timeout | undefined;
  const together = () => {
    clearTimeout(waiting);
    return sync.sync().catch((error) => problems.record("app", error));
  };
  /** Brings both together soon, once for all that happens until then. */
  const soon = () => {
    if (!sync.folder) {
      return;
    }
    clearTimeout(waiting);
    waiting = setTimeout(() => void together(), after);
    waiting.unref();
  };
  /** A change of the user here: noted at once, with its time, then shared. */
  const changedHere = () => {
    try {
      sync.note();
    } catch (error) {
      // The disk takes nothing: the change itself holds, and the next look tries again.
      problems.record("app", error);
    }
    soon();
  };
  materials.onChange(changedHere);
  templates.onChange(changedHere);
  recipes.onChange(changedHere);
  shelves.onChange(changedHere);
  onSettings(changedHere);

  // The system says when the service brings a file; where it can't watch the folder, the
  // look now and then finds it.
  let watching: ReturnType<typeof watch> | null = null;
  const observe = () => {
    watching?.close();
    watching = null;
    if (sync.folder) {
      try {
        watching = look(sync.folder, { recursive: true }, soon);
        watching.on("error", () => {
          watching?.close();
          watching = null;
        });
        watching.unref();
      } catch {
        // The folder isn't there now.
      }
    }
  };
  every(() => {
    if (sync.folder) {
      if (!watching) {
        observe();
      }
      void together();
    }
  }, SHARE_INTERVAL);
  app.on("browser-window-focus", soon);
  observe();
  void together();

  ipcMain.handle("library-sharing", () => sync.view());
  ipcMain.handle("library-sharing-choose", async () => {
    const window = appWindow();
    const options: Electron.OpenDialogOptions = {
      title: text("sharing.choose.title"),
      buttonLabel: text("sharing.choose.button"),
      properties: ["openDirectory", "createDirectory"],
      ...(sync.folder ? { defaultPath: path.dirname(sync.folder) } : {}),
    };
    const { canceled, filePaths } = await (window
      ? dialog.showOpenDialog(window, options)
      : dialog.showOpenDialog(options));
    const [chosen] = filePaths;
    if (canceled || !chosen) {
      return sync.view();
    }
    try {
      const folder = await libraryFolderIn(
        chosen,
        sharedFolderName(current.locale),
      );
      await mkdir(folder, { recursive: true });
      await sync.join(folder);
      observe();
      return sync.view();
    } catch (error) {
      problems.record("app", error);
      return { ...sync.view(), state: "refused" as const };
    }
  });
  ipcMain.handle("library-sharing-now", async () => {
    await together();
    return sync.view();
  });
  ipcMain.handle("library-sharing-leave", async () => {
    await sync.leave();
    observe();
    return sync.view();
  });
  ipcMain.handle("library-sharing-show", async () => {
    if (sync.folder) {
      await shell.openPath(sync.folder);
    }
  });
  ipcMain.handle("library-sharing-back", async (_event, file: unknown) => {
    await sync.takeBack(String(file));
    return sync.view();
  });
  ipcMain.handle("library-sharing-forget", (_event, file: unknown) => {
    sync.forget(String(file));
    return sync.view();
  });
  return { sync, changedHere };
}

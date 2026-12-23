/**
 * The window as the app starts: a copy that a crash left is offered back, the projects given
 * are opened, and a newer release is looked for.
 */

import { unpackTabs } from "../document-tabs.ts";
import {
  RECOVERY_INTERVAL,
  type RecoveryStore,
  recoveryKeeper,
} from "../recovery.ts";
import { UPDATE_INTERVAL } from "../updates.ts";
import { filesPutAside } from "../write-whole.ts";
import type { FilesPart } from "./files.ts";
import type { AppHost } from "./host.ts";
import type { ProjectPart } from "./project.ts";
import type { SettingsPart } from "./settings.ts";
import type { UpdatesPart } from "./updates.ts";

export function startWindow(
  {
    electron,
    work,
    every,
    recovery,
    given,
    appWindow,
    openWindow,
    current,
  }: AppHost,
  { text }: SettingsPart,
  { updates }: UpdatesPart,
  { tabbed, dialogs, opened }: ProjectPart,
  { openFile }: FilesPart,
) {
  const { app } = electron;
  // One new document to work on; the sample opens from its start page or the menu.
  // A copy that a crash left is offered back once the page shows; the changes are
  // kept every two minutes from then on.
  const left = recovery?.load() ?? null;
  current.copyWaits = left !== null;
  // The projects given to open, once the page shows and a copy that a crash left
  // was offered back, which would take the place of a project opened before.
  const openGiven = () => given.ready(openFile);
  const keepCopy = recovery ? recoveryKeeper(recovery) : null;
  const version = app.getVersion();
  const keep = async () => {
    if (!current.copyWaits) {
      await keepCopy?.({
        get dirty() {
          return tabbed.dirty;
        },
        // The same documents and chats as in the copy before need no new one.
        get parts() {
          return tabbed.unsavedParts();
        },
        packed: () => tabbed.packed(version, work),
      });
    }
  };
  if (keepCopy) {
    every(() => void keep(), RECOVERY_INTERVAL);
  }
  /**
   * Offers the copy back. What the user doesn't want back, or what can't be read,
   * stays under another name; what comes back is kept anew at once, before the copy
   * that it came from goes, as what broke the app before may break it again.
   */
  const offerCopy = async (store: RecoveryStore, copy: Uint8Array) => {
    if (!(await dialogs.recover())) {
      // A window closed without an answer leaves the copy for the next one.
      if (appWindow()) {
        store.setAside();
        current.copyWaits = false;
      }
      return;
    }
    let broken = 0;
    let restored = 0;
    for (const packed of unpackTabs(copy)) {
      try {
        // Each tab with changes comes back in a tab of its own, read off the main
        // process, as a large project takes long to read.
        const { document, chat } = await work.run("unpack", packed);
        // Where the user set an agent to work or opened a file meanwhile, it waits for
        // that: put into the tab at once, it took the place of what was there.
        await tabbed.open(async () => {
          opened.restore(document, chat);
          return true;
        });
        restored += 1;
      } catch (error) {
        broken += 1;
        console.warn("A copy of the changes was broken:", error);
      }
    }
    current.copyWaits = false;
    if (broken === 0) {
      await keep();
    } else {
      const kept = store.setAside(restored > 0);
      await keep();
      await dialogs.failed(
        text("file.notRestored"),
        text("file.notRestoredDetail", { file: kept }),
      );
    }
  };
  /** Says once which files of the app's data were broken and are put aside. */
  const sayPutAside = async () => {
    const files = filesPutAside();
    if (files.length > 0) {
      await dialogs.warned(
        text("file.putAside"),
        text("file.putAsideDetail", { files: files.join(", ") }),
      );
    }
  };
  current.keepCopy = () => void keep();
  current.pageShows = () =>
    void (async () => {
      if (recovery && left && current.copyWaits) {
        await offerCopy(recovery, left);
      }
      await sayPutAside();
    })().finally(openGiven);
  openWindow();
  current.started = true;
  app.on("activate", () => {
    if (!appWindow()) {
      openWindow();
    }
  });
  // An installed app looks for a newer release on GitHub, by the latest*.yml that
  // every release attaches, at its start and every few hours, as the settings allow;
  // the window says what it found, and the user downloads it.
  const look = () => {
    if (current.settings.checkForUpdates) {
      void updates.check();
    }
  };
  look();
  every(look, UPDATE_INTERVAL);
}

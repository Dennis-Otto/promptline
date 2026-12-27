/**
 * The drawing as each window hears of it: whole once, then what each step changed, with the
 * title, the tabs, the look of a nesting and the rows of the answers.
 */

import { ChatFeed } from "../../shared/chat-patch.ts";
import { newPhoto } from "../../shared/document/bed.ts";
import type { Document } from "../../shared/document/model.ts";
import type { NestLook } from "../../shared/nest-look.ts";
import { DocumentFeed } from "../document-feed.ts";
import { inProcessThread, Nesting, threadOf } from "../nesting.ts";
import { readRecent, withRecent } from "../recent.ts";
import type { AppHost } from "./host.ts";
import type { SettingsPart } from "./settings.ts";

export function startDrawing(
  { electron, paths, platform, history, appWindows, current }: AppHost,
  { changeSettings }: SettingsPart,
) {
  const { ipcMain } = electron;
  // The page draws the document as the history has it now.
  ipcMain.handle("document", () => history.document);
  // Each window gets the document whole once, then what each step changed in it, and
  // whole again where its page asks, as after it loaded again.
  const feed = new DocumentFeed();
  // The chat of each tab that each window got, so that a tab shown again sends only
  // the entries that came since.
  const chatFeed = new ChatFeed();
  const about = () => ({
    tab: current.tabs?.active,
    revision: history.revision,
  });
  ipcMain.handle("document-whole", (event) =>
    feed.whole(event.sender, history.document, about()),
  );
  current.recent = paths.recent ? readRecent(paths.recent) : [];
  // The nesting, beside the main process, and the drawing as the way that it tries
  // now lays it, which each window and the phone show until its step comes.
  const nestWorker = paths.nestWorker;
  const nesting = new Nesting(
    nestWorker ? () => threadOf(nestWorker) : () => inProcessThread(),
  );
  current.looking = null;
  const showLook = (look: NestLook | null) => {
    current.looking = look?.document ?? null;
    for (const window of appWindows()) {
      // What the look changes in the document that the window has, as a step sends
      // it: a try moves a few parts, not the pictures of the drawing.
      if (!look) {
        window.webContents.send("nest-progress", null);
        continue;
      }
      const { document, ...said } = look;
      window.webContents.send("nest-progress", {
        ...said,
        ...feed.shown(window.webContents, document, about()),
      });
    }
  };
  // Where the steps of each answer stand, for the rows of the chat of each window:
  // sent where it changed since the windows heard it last.
  let turnsShown = "{}";
  const showTurns = () => {
    const turns = history.turns();
    const shown = JSON.stringify(turns);
    if (shown !== turnsShown) {
      turnsShown = shown;
      for (const window of appWindows()) {
        window.webContents.send("turns-changed", turns);
      }
    }
  };
  current.phones = null;
  current.photoSeen = {};
  // The title of the project and the tabs, each with whether it has changes; on macOS
  // the window marks its changes and its file too.
  const showTitles = () => {
    for (const window of appWindows()) {
      window.webContents.send("project-changed", current.project?.title);
      window.webContents.send("tabs-changed", current.tabs?.list());
      if (platform === "darwin" && current.project) {
        window.setDocumentEdited(current.project.dirty);
        window.setRepresentedFilename(current.project.file ?? "");
      }
    }
    current.showOrder?.();
  };
  current.barOf = null;
  const changed = (document: Document) => {
    // A step of the drawing ends the nesting of the drawing before it.
    if (nesting.drawing && nesting.drawing !== document) {
      nesting.cancel();
    }
    // A photo or a scan new to the drawing shows itself, where the toggle hid the
    // last: one that a step took, or that undo brought back; another tab and a
    // project opened, which has no steps yet, only look.
    const tab = current.tabs?.active;
    if (
      tab === current.photoSeen.tab &&
      (history.canUndo || history.canRedo) &&
      !current.settings.bedPhotoShown &&
      newPhoto(current.photoSeen.taken, document.bed)
    ) {
      changeSettings({ bedPhotoShown: true });
    }
    current.photoSeen = { tab, taken: document.bed?.photo?.taken };
    for (const window of appWindows()) {
      window.webContents.send(
        "document-changed",
        feed.message(window.webContents, document, about()),
      );
    }
    showTitles();
    // The rows of the answers after the drawing, which the page waits for first: a
    // message before it would hold it back behind the answer to the page's step.
    showTurns();
    current.phones?.update();
    // The menu bar of macOS has the earlier versions of the project shown, which a save adds to.
    if (
      platform === "darwin" &&
      current.project &&
      current.project.file !== current.barOf
    ) {
      current.barOf = current.project.file;
      current.setMenuBar();
    }
    // A project opened or saved goes to the top of Open Recent.
    if (current.project?.file && current.project.file !== current.recent[0]) {
      current.remember(
        withRecent(current.recent, current.project.file, platform),
      );
    }
  };
  current.changed = changed;
  return { feed, chatFeed, nesting, showLook, showTurns, showTitles, changed };
}

/** What the other parts of the app take from this one. */
export type DrawingPart = ReturnType<typeof startDrawing>;

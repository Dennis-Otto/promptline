/**
 * The history for the window: back and forth, checkpoints, and the steps of an answer.
 */

import { historyList } from "../../shared/document/history.ts";
import type { PhoneRun } from "../../shared/phone.ts";
import { askPage } from "../page.ts";
import { cached, phoneShortcuts, SHORTCUTS_FRESH } from "../phone/shortcuts.ts";
import type { AsksPart } from "./asks.ts";
import type { ChatLogPart } from "./chat-log.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PictureWorkPart } from "./picture-work.ts";

export function startHistory(
  { electron, history, appWindows, current }: AppHost,
  { changed, feed }: DrawingPart,
  { pageWindow }: AsksPart,
  { templates }: PictureWorkPart,
  { undoAnswer, userChanges }: ChatLogPart,
) {
  const { ipcMain } = electron;
  // The list of the history: the steps done and undone, each with its author, and
  // a click on one goes back or forward to it.
  ipcMain.handle("history", () => historyList(history));
  ipcMain.handle("history-go", (_event, position: unknown) => {
    if (
      typeof position === "number" &&
      userChanges.byUser(() => history.goTo(position)) > 0
    ) {
      changed(history.document);
    }
    return historyList(history);
  });
  // A checkpoint that the user keeps under a name, or goes back to as one step.
  ipcMain.handle("history-checkpoint", (_event, request: unknown) => {
    const { keep, restore } = (request ?? {}) as Record<string, unknown>;
    const named = (name: unknown) =>
      typeof name === "string" && name.trim() !== "" && name.length <= 80;
    if (named(keep)) {
      history.checkpoint((keep as string).trim());
    } else if (named(restore)) {
      const before = history.document;
      const after = history.restore(restore as string, { kind: "user" });
      if (after && after !== before) {
        changed(after);
      }
    }
    return historyList(history);
  });
  // The drawing as taking back the steps of an answer would leave it, for a look at
  // what it changes in the document that the window has, not all its pictures again.
  ipcMain.handle("turn-before", (event, turn: unknown) =>
    feed.carried(
      event.sender,
      typeof turn === "string" ? history.beforeTurn(turn) : history.document,
      current.tabs?.active,
    ),
  );
  // The steps of an answer of the agent taken back as one step, which redo brings
  // back as one; with the steps that came after it only where the user said so.
  ipcMain.handle("undo-turn", (_event, turn: unknown, all: unknown) =>
    typeof turn === "string"
      ? undoAnswer(turn, all === true)
      : { undone: 0, later: 0 },
  );
  ipcMain.handle("redo-turn", (_event, turn: unknown) => {
    const redone =
      typeof turn === "string" &&
      userChanges.byUser(() => history.redoTurn(turn));
    if (redone) {
      changed(history.document);
    }
    return redone;
  });
  // Undo and redo take the newest step, whoever made it, by hand or an agent.
  const step = (command: "undo" | "redo") => {
    const label = userChanges.byUser(() => history[command]());
    if (label !== null) {
      changed(history.document);
    }
    return label;
  };
  for (const command of ["undo", "redo"] as const) {
    ipcMain.handle(command, () => step(command));
  }
  // The phone in the home network, as docs/phone.md says: its page shows the chat and
  // the canvas, and a message of it goes to the window, which sends it as its own.
  const toWindows = (channel: string, payload?: unknown) => {
    for (const window of appWindows()) {
      window.webContents.send(channel, payload);
    }
  };
  // The recipes and templates that a phone runs with a tap, read anew after the user
  // changes them, and where a file of a template changed, looked for every few seconds.
  const shortcuts = cached(
    () => phoneShortcuts(current.recipes, templates.list()),
    SHORTCUTS_FRESH,
    () => templates.state(),
  );
  // The window runs one as a click there does: null once it did, else why not.
  const askRun = askPage<Omit<PhoneRun, "id">, string | null>(
    ipcMain,
    pageWindow,
    "phone-run",
    (answer) => (typeof answer === "string" ? answer : null),
  );
  return { step, toWindows, shortcuts, askRun };
}

/** What the other parts of the app take from this one. */
export type HistoryPart = ReturnType<typeof startHistory>;

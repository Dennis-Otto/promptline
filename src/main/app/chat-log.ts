/**
 * The chat of the project as the main process keeps it: its log, the limits of the user's
 * plans, and an answer taken back.
 */

import path from "node:path";
import type { AgentLimits } from "../../shared/agent-usage.ts";
import type { Attachment } from "../../shared/attachments.ts";
import {
  type ChatAgent,
  type ChatLog,
  chatFiles,
  datedDownloads,
  EMPTY_CHAT,
} from "../../shared/chat-log.ts";
import { pngSize, type SentSketch, sketchNoteOf } from "../../shared/sketch.ts";
import { readLimits, withLimits, writeLimits } from "../agent-limits.ts";
import { codexHome } from "../agents/codex.ts";
import { CodexRollouts } from "../agents/codex-usage.ts";
import { fileMade } from "../chat-download.ts";
import { relocatedChat, within } from "../chat-files.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PicturesPart } from "./pictures.ts";
import { UserChanges } from "./user-changes.ts";

export function startChatLog(
  {
    electron,
    paths,
    history,
    environment,
    agents,
    appWindows,
    current,
  }: AppHost,
  { changed, chatFeed }: DrawingPart,
  { shownPictures, folders, attached, jobsHere, ownDrawing }: PicturesPart,
) {
  const { ipcMain } = electron;
  current.chatLog = EMPTY_CHAT;
  current.knownLimits = paths.limits ? readLimits(paths.limits) : {};
  const rollouts = agents?.usage
    ? new CodexRollouts(codexHome(environment))
    : null;
  // When each window that runs short starts anew, by its agent and its length, for
  // the chat to warn of it once, not at every message until it starts anew.
  const warned = new Map<string, number | null>();
  // Until when a limit stopped each agent, or for good until a turn of it ends well,
  // so that two stopped agents never hand a task to each other again and again.
  const limitedUntil = new Map<ChatAgent, number>();
  // Whether they changed since the file was written, which a task writes once at its
  // end, not at each limit that the agent tells while it streams.
  let limitsChanged = false;
  const keepLimits = (limits: AgentLimits) => {
    const kept = withLimits(current.knownLimits, limits);
    if (kept === current.knownLimits) {
      return;
    }
    current.knownLimits = kept;
    limitsChanged = true;
    for (const window of appWindows()) {
      window.webContents.send("agent-limits", current.knownLimits);
    }
  };
  const saveLimits = () => {
    if (limitsChanged && paths.limits) {
      writeLimits(paths.limits, current.knownLimits);
    }
    limitsChanged = false;
  };
  // The limits for the chat as it opens: those of Codex as its newest file ends.
  ipcMain.handle("agent-limits", async () => {
    const latest = await rollouts?.latest();
    if (latest) {
      keepLimits(latest);
    }
    saveLimits();
    return current.knownLimits;
  });
  /**
   * The sketches drawn in the chat among the files of a message, each by the path
   * that the agent reads it at: its note, its size in pixels, and the picture of the
   * chat that it marks up, as the chat names it.
   */
  const sketchesOf = (
    files: readonly Attachment[],
    paths: readonly string[],
  ): SentSketch[] =>
    files.flatMap((file, at) => {
      const note = sketchNoteOf(file.sketch);
      if (!note) {
        return [];
      }
      const picture = shownPictures.named(note.picture, current.chatLog);
      return [
        {
          path: paths[at] as string,
          note,
          size: pngSize(file.data),
          ...(picture ? { picture } : {}),
        },
      ];
    });
  current.chatEpoch = 0;
  current.openTurn = null;
  current.answers = 0;
  // What the user does to the drawing beside the chat, which its next message tells.
  const userChanges = new UserChanges(history);
  // The steps of an answer taken back as one step: with the steps that came after its
  // first only where the user said so, else how many those are.
  const undoAnswer = (turn: string, all: boolean) => {
    const state = history.turns()[turn];
    const later = state?.done ? state.later : 0;
    if (later > 0 && !all) {
      return { undone: 0, later };
    }
    const undone = userChanges.byUser(() => history.undoTurn(turn));
    // The bar of the phone closes once the steps of its answer are gone.
    if (
      current.openTurn &&
      history.turns()[current.openTurn.turn]?.done !== true
    ) {
      current.openTurn = null;
    }
    if (undone > 0) {
      changed(history.document);
    }
    return { undone, later: 0 };
  };
  // The keys of the problems that the check gave the agent back in this chat, which
  // it never gives again.
  const told = new Set<string>();
  current.chatHolder = {
    get: () => current.chatLog,
    set: (log: ChatLog) => {
      // The chat of the tab goes, and the process of Claude Code with it.
      current.claude?.close();
      // Its guides of temporary folders of before in the app's data, where they
      // stay; the files of a chat of before with the time when each was made, which
      // tells the newest guide of a name from the others.
      const moved = relocatedChat(log, folders.relocated);
      // Only a file in the folders of the app is looked at: a project may come from
      // someone else, and name any file of this computer or a share of another one.
      current.chatLog = datedDownloads(moved, (file) =>
        folders.isKept(file) ? fileMade(file) : null,
      );
      current.chatEpoch += 1;
      // Its pictures and guides stay files of the chat, which the agent places or
      // puts in a guide again and the user downloads, after a start of the app too:
      // those that the app keeps, which attached knows by their folder, and pictures
      // that a chat of before has where Codex made them.
      const byCodex = path.join(codexHome(environment), "generated_images");
      for (const file of chatFiles(moved)) {
        if (within(byCodex, file)) {
          attached.add(file);
        }
      }
      current.openTurn = null;
      told.clear();
      for (const window of appWindows()) {
        window.webContents.send(
          "chat-replaced",
          chatFeed.message(window.webContents, current.tabs?.active, moved),
        );
        // The rows of the pictures that are still being made for it.
        for (const job of jobsHere()) {
          window.webContents.send("chat-event", {
            type: "picture-job",
            state: "running",
            ...job,
          });
        }
      }
      ownDrawing.opened();
    },
  };
  // The chat whole, for a window that forgot what it had, as its page loaded again.
  ipcMain.handle("chat-log", (event?: { sender?: object }) => {
    if (event?.sender) {
      chatFeed.forget(event.sender);
    }
    return current.chatLog;
  });
  return {
    rollouts,
    warned,
    limitedUntil,
    keepLimits,
    saveLimits,
    sketchesOf,
    undoAnswer,
    userChanges,
    told,
  };
}

/** What the other parts of the app take from this one. */
export type ChatLogPart = ReturnType<typeof startChatLog>;

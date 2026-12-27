/**
 * Lists of names for designs with a marked name, as the window, the chat and the agent
 * share them: what the sheet asks, the names drawn in the background in one job of
 * pictures, a word in the chat once a list ended, and the pieces laid onto the plates.
 */

import type { Operation } from "../../shared/document/operations.ts";
import {
  NAME_ACTS,
  type NameAsk,
  nameAskFrom,
  namesEndedText,
} from "../../shared/name-look.ts";
import { laidNames, NameLists } from "../name-lists.ts";
import { NameRuns } from "../name-runs.ts";
import type { AsksPart } from "./asks.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PictureWorkPart } from "./picture-work.ts";
import type { PicturesPart } from "./pictures.ts";
import type { SettingsPart } from "./settings.ts";

export function startNameLists(
  { electron, history, work, appWindows, current }: AppHost,
  { text }: SettingsPart,
  { changed, nesting, showLook }: DrawingPart,
  { fonts }: AsksPart,
  { attached, pictureJobs, pictureSpend, drawingOf, noteInChat }: PicturesPart,
  { generate, templates, modelFor, drawnNames }: PictureWorkPart,
) {
  const { ipcMain } = electron;
  const runs = new NameRuns({
    store: drawnNames,
    generate,
    read: attached.read,
    work,
    start: (count, make, hooks) => pictureJobs.start(count, make, hooks),
    more: (job, count) => pictureJobs.more(job, count),
    blocked: (count) => {
      const able = modelFor(count);
      return "why" in able ? able.why : null;
    },
    // The sheet asks again how its list stands, wherever the user is meanwhile.
    changed: () => {
      for (const window of appWindows()) {
        window.webContents.send("names-changed");
      }
    },
    ended: (end) =>
      noteInChat(
        namesEndedText(end, text, {
          spent: pictureSpend.month(),
          budget: current.settings.pictureBudget,
        }),
        drawingOf(end.job),
      ),
    now: Date.now,
  });
  const lists = new NameLists({
    history,
    templates,
    store: drawnNames,
    runs,
  });
  /** What the window asks of a list, or why not. */
  const answer = <T>(raw: unknown, act: (ask: NameAsk) => T) => {
    const ask = nameAskFrom(raw);
    try {
      return ask ? act(ask) : { refused: "That is no list of names." };
    } catch (error) {
      return { refused: (error as Error).message };
    }
  };
  ipcMain.handle("names-look", (_event, raw: unknown) =>
    answer(raw, (ask) => lists.look(ask)),
  );
  ipcMain.handle("names-draw", (_event, raw: unknown, again: unknown) =>
    answer(raw, (ask) =>
      lists.draw(ask, typeof again === "string" ? [again] : undefined),
    ),
  );
  ipcMain.handle(
    "names-change",
    (_event, raw: unknown, name: unknown, act: unknown) =>
      answer(raw, (ask) =>
        lists.change(
          ask,
          String(name),
          NAME_ACTS.find((each) => each === act) ?? "in",
        ),
      ),
  );
  // The names drawn into a design, which its order takes too.
  ipcMain.handle("names-drawn", (_event, ids: unknown) =>
    Array.isArray(ids) ? lists.drawn(ids.map(String)) : null,
  );
  // The pieces laid onto the plates as one step of the user, each shown as it comes;
  // Escape ends it, and nothing changes.
  ipcMain.handle("names-lay", async (_event, raw: unknown) => {
    const ask = nameAskFrom(raw);
    if (!ask) {
      return { refused: "That is no list of names." };
    }
    try {
      const laid = await laidNames(lists, ask, {
        nesting,
        history,
        system: (family) => fonts.bytes(family),
        show: showLook,
        commit: (label: string, operations: Operation[]) => {
          changed(
            history.commit({ label, author: { kind: "user" }, operations }),
          );
        },
        window: true,
      });
      return (
        laid && {
          copies: laid.copies.length,
          left: laid.left,
          plates: laid.plates,
        }
      );
    } catch (error) {
      return { refused: (error as Error).message };
    }
  });
  return { lists };
}

/** What the other parts of the app take from this one. */
export type NameListsPart = ReturnType<typeof startNameLists>;

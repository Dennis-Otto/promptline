/**
 * The user's blanks in the app: the shelf that keeps them, which holds for every project
 * and which the computers of the user share, and what the window does with it. An agent
 * takes them from the same shelf.
 */

import { randomUUID } from "node:crypto";
import {
  type BlankRecord,
  blankFrom,
} from "../../shared/blanks/blank-record.ts";
import { takeBlankEdit } from "../../shared/blanks/use-blank.ts";
import { modulesOf } from "../../shared/settings.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { ProjectPart } from "./project.ts";

export function startBlanks(
  { electron, shelves, history, materials, appWindows, current }: AppHost,
  { changed }: DrawingPart,
  { tabbed }: ProjectPart,
) {
  const { ipcMain } = electron;
  const blanks = shelves.open("blanks", blankFrom);
  blanks.onChange((listed) => {
    for (const window of appWindows()) {
      window.webContents.send("blanks-changed", listed);
    }
  });
  /** Lays the drawing that shows onto a blank, as one step of the user. */
  const take = (blank: BlankRecord) => {
    const { label, operations } = takeBlankEdit(history.document, blank, {
      library: materials.list(),
      locale: current.locale,
      modules: modulesOf(current.settings),
    });
    changed(history.commit({ label, author: { kind: "user" }, operations }));
  };
  ipcMain.handle("blanks", () => blanks.list());
  // A new blank has no id yet, and gets one here; the answer names the blank kept, or
  // says why none was.
  ipcMain.handle("blank-save", (_event, raw: unknown) => {
    const asked = (raw ?? {}) as Partial<BlankRecord>;
    try {
      return blanks.save({ ...asked, id: asked.id ?? randomUUID() });
    } catch (error) {
      return { refused: (error as Error).message };
    }
  });
  ipcMain.handle("blank-delete", (_event, id: unknown) =>
    blanks.remove(String(id)),
  );
  // Takes a blank for the drawing that shows, or for a new one in a tab of its own; the
  // tab that shows where that is new as it began. Whether it did.
  ipcMain.handle(
    "blank-take",
    async (_event, id: unknown, fresh: unknown): Promise<boolean> => {
      const blank = blanks.find(String(id));
      if (!blank) {
        return false;
      }
      if (fresh !== true) {
        take(blank);
        return true;
      }
      return tabbed.open(async (place) => {
        const there = place();
        if (there) {
          take(blank);
        }
        return there;
      });
    },
  );
}

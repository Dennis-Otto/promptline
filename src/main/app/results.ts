/**
 * How the user's jobs came out: the results on their shelf, which their computers share,
 * for the small sheet of the window, the sheet of the materials and the chat's agent.
 * docs/results.md
 */

import { randomUUID } from "node:crypto";
import { DocumentError } from "../../shared/document/model.ts";
import { refusalWords } from "../../shared/refusal.ts";
import { answersFrom } from "../../shared/results/page.ts";
import {
  MAX_RESULT_PHOTO,
  type Result,
  resultFrom,
} from "../../shared/results/result.ts";
import { failureWords } from "../failure-words.ts";
import type { RecordStore } from "../library/record-store.ts";
import { ResultBook } from "../results/result-book.ts";
import type { AppHost } from "./host.ts";
import type { PicturesPart } from "./pictures.ts";
import type { SettingsPart } from "./settings.ts";

/** The longest sides that the photo of a result is tried at, in pixels, until it is small enough. */
const PHOTO_PIXELS = [480, 320, 200];

/** The shelf of the results; opened before the sharing looks at it, as that of the orders. */
export const resultShelf = ({
  shelves,
}: Pick<AppHost, "shelves">): RecordStore<Result> =>
  shelves.open<Result>("results", resultFrom);

export function startResults(
  host: AppHost,
  { text }: SettingsPart,
  { shrink }: PicturesPart,
) {
  const { electron, materials, appWindows, current } = host;
  const { ipcMain } = electron;
  const store = resultShelf(host);
  const book = new ResultBook({
    store,
    materials,
    now: () => new Date(),
    newId: randomUUID,
    locale: () => current.locale,
  });
  store.onChange(() => {
    for (const window of appWindows()) {
      window.webContents.send("results-changed");
    }
  });
  /** What a change answers, or why it didn't happen, in the words of the window. */
  const changing = <T>(change: () => T): T | { readonly refused: string } => {
    try {
      return change();
    } catch (error) {
      return {
        refused:
          error instanceof DocumentError
            ? refusalWords(error, current.locale)
            : failureWords(error, text),
      };
    }
  };
  ipcMain.handle("results", (_event, material: unknown) =>
    book.list(typeof material === "string" ? material : undefined),
  );
  ipcMain.handle("results-add", (_event, raw: unknown) =>
    changing(() => {
      const answers = answersFrom(raw);
      if (!answers) {
        throw new DocumentError("The page said nothing of a job.", {
          key: "results.notSaved",
          values: {},
        });
      }
      return book.add(answers);
    }),
  );
  ipcMain.handle("result-delete", (_event, id: unknown) =>
    changing(() => {
      book.remove(String(id));
      return null;
    }),
  );
  // A photo of the result, small enough for the shelf; null for a picture that can't be read.
  ipcMain.handle("result-photo", (_event, bytes: unknown) => {
    if (!(bytes instanceof Uint8Array)) {
      return null;
    }
    for (const pixels of PHOTO_PIXELS) {
      const small = shrink(bytes, pixels);
      const photo =
        small &&
        `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`;
      if (photo && photo.length <= MAX_RESULT_PHOTO) {
        return photo;
      }
    }
    return null;
  });
  current.results = { book };
  return { book, onChange: (heard: () => void) => store.onChange(heard) };
}

/** What the other parts of the app take from this one. */
export type ResultsPart = ReturnType<typeof startResults>;

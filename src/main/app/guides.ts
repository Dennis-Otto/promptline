/**
 * The assembly guides and the quotes of the chat: read, changed, brought to the design of now
 * and saved as a PDF.
 */

import { mkdirSync } from "node:fs";
import path from "node:path";
import {
  changedParts,
  guideChanges,
  guideFileName,
  guidePictureNames,
} from "../../shared/assembly-guide.ts";
import { workshopOf } from "../../shared/settings.ts";
import { keptDownload } from "../chat-download.ts";
import { THUMB_PIXELS } from "../chat-pictures.ts";
import {
  chatGuidePictures,
  guideDraftFrom,
  guidePictureFile,
  savedGuide,
} from "../guide-edit.ts";
import {
  guidePage,
  guidePdf,
  guidePictureUrl,
  type KeptGuide,
  keptGuide,
} from "../guide-pdf.ts";
import {
  type QuoteHost,
  quoteAsked,
  quoteDocument,
  saveQuotePdf,
  windowQuote,
} from "../quote.ts";
import { pageStills } from "../stills.ts";
import type { AsksPart } from "./asks.ts";
import type { AppHost } from "./host.ts";
import type { ModelsPart } from "./models.ts";
import type { PicturesPart } from "./pictures.ts";
import type { SettingsPart } from "./settings.ts";

export function startGuides(
  { electron, history, work, materials, current }: AppHost,
  { text, localeOf }: SettingsPart,
  { pageWindow }: AsksPart,
  {
    folders,
    attached,
    offered,
    keptGuideOf,
    shownPictures,
    shrink,
  }: PicturesPart,
  { workHere }: ModelsPart,
) {
  const { ipcMain } = electron;
  // An assembly guide as a PDF in the chat, which the user downloads or opens from
  // its card, with what it is made of beside it where `kept` gives it, which the
  // phone shows step by step and the window edits.
  async function guideInChat(
    html: string,
    name: string,
    kept?: KeptGuide,
  ): Promise<string> {
    const { drawing } = history;
    mkdirSync(folders.guides, { recursive: true, mode: 0o700 });
    const made = await keptGuide(electron, html, name, folders.guides, kept);
    for (const file of made.files) {
      attached.add(file);
    }
    return offered(made, name, kept !== undefined, drawing);
  }
  current.guideInChat = guideInChat;
  // A quote as a PDF in the chat, on a card of its own as an export is.
  async function quoteInChat(html: string, name: string): Promise<string> {
    const { drawing } = history;
    const bytes = await guidePdf(electron, html, folders.exports());
    const made = keptDownload(bytes, name, folders.exports());
    return offered(made, name, false, drawing);
  }
  current.quoteInChat = quoteInChat;
  // The quote of the open document for its sheet, the time of the newest guide of
  // the chat for its assembly where the user typed none, and its PDF where the user
  // chooses.
  const quoteHost: QuoteHost = {
    document: () => history.document,
    library: () => materials.list(),
    settings: () => current.settings,
    guides: () =>
      chatGuides().map((guide) => ({
        name: guide.name,
        time: keptGuideOf(guide.file)?.source.time,
      })),
    work,
  };
  /** The quote of so many pieces of the open document, as its sheet reckons it without minutes typed. */
  const quoteOf = async (count: number) =>
    (
      await windowQuote(
        quoteHost,
        quoteAsked({ count, assemblyMinutes: null, design: "" }),
      )
    ).quote;
  ipcMain.handle("quote", (_event, asked: unknown) =>
    windowQuote(quoteHost, quoteAsked(asked)),
  );
  ipcMain.handle("quote-pdf", async (_event, asked: unknown) => {
    const ask = quoteAsked(asked);
    const { quote } = await windowQuote(quoteHost, ask);
    const made = quoteDocument(
      quote,
      ask.design || text("window.untitled"),
      localeOf(current.settings),
      new Date(),
      workshopOf(current.settings),
    );
    const saved = await saveQuotePdf(
      electron,
      made.html,
      made.name,
      folders.exports(),
      text,
    );
    return saved && "file" in saved
      ? { name: path.basename(saved.file) }
      : saved;
  });
  /** The guides of the chat that keep what they are made of, the oldest first. */
  function chatGuides(): { file: string; name: string }[] {
    return current.chatLog.entries.flatMap((entry) =>
      entry.type === "download" && entry.guide
        ? [{ file: entry.file, name: entry.name }]
        : [],
    );
  }
  current.chatGuides = chatGuides;
  /** A guide of the chat by its file, as the files of the chat are read; null for another. */
  function chatGuide(file: unknown) {
    return typeof file === "string" &&
      chatGuides().some((guide) => guide.file === folders.relocated(file))
      ? keptGuideOf(file)
      : null;
  }
  // A guide of the chat for its editor: what it is made of, each picture as a data
  // URL by its name; null where it is gone.
  ipcMain.handle("guide-read", (_event, file: unknown) => {
    const read = chatGuide(file);
    if (!read) {
      return null;
    }
    return {
      source: read.source,
      changed: changedParts(guideChanges(history.document, read.source)),
      pictures: Object.fromEntries(
        guidePictureNames(read.source).flatMap((name) => {
          const bytes = read.picture(name);
          return bytes ? [[name, guidePictureUrl(name, bytes)]] : [];
        }),
      ),
    };
  });
  // The pictures of the chat that the editor of a guide offers, each small.
  ipcMain.handle("guide-pictures", () =>
    chatGuidePictures(
      current.chatLog,
      (key) => shownPictures.file(key),
      (file) => {
        const picture = guidePictureFile(file, attached.read);
        const small = picture && shrink(picture.bytes, THUMB_PIXELS);
        return small
          ? `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`
          : null;
      },
    ),
  );
  // A guide edited in the window, saved as a new version of it in the chat by the
  // rules of make_assembly_guide; its file, or why it can't be.
  ipcMain.handle("guide-save", async (_event, raw: unknown) => {
    const draft = guideDraftFrom(raw);
    if (!draft) {
      return { refused: [] };
    }
    const read = chatGuide(draft.from);
    if (!read) {
      return { refused: [{ kind: "gone" }] };
    }
    const saved = savedGuide(read, draft, (file) =>
      guidePictureFile(file, attached.read),
    );
    if ("refused" in saved) {
      return saved;
    }
    return {
      file: await guideInChat(
        guidePage(saved.kept),
        guideFileName(saved.kept.source.title),
        saved.kept,
      ),
    };
  });
  // The guide of the editor, with what was changed there, brought to the design of now as
  // a new version in the chat: its file with what the update couldn't mend, or why not.
  ipcMain.handle("guide-update", async (_event, raw: unknown) => {
    const draft = guideDraftFrom(raw);
    const read = draft && chatGuide(draft.from);
    if (!read) {
      return { refused: [{ kind: "gone" }] };
    }
    const saved = savedGuide(read, draft, (file) =>
      guidePictureFile(file, attached.read),
    );
    if ("refused" in saved) {
      return saved;
    }
    const { updatedGuide } = await import("../mcp/guide-views.ts");
    const updated = await updatedGuide(
      {
        ...workHere(),
        materials,
        stills: pageStills(ipcMain, pageWindow),
        keep: attached.keep,
      },
      {
        source: saved.kept.source,
        picture: (name) => saved.kept.pictures.get(name) as Uint8Array,
      },
      // The model lacks parts, or the window drew none.
    ).catch(() => null);
    if (!updated) {
      return { refused: [{ kind: "model" }] };
    }
    const { source, pictures, gone, kept, added } = updated;
    const made = { source, pictures };
    return {
      file: await guideInChat(
        guidePage(made),
        guideFileName(source.title),
        made,
      ),
      gone,
      kept,
      added,
    };
  });
  return { quoteOf };
}

/** What the other parts of the app take from this one. */
export type GuidesPart = ReturnType<typeof startGuides>;

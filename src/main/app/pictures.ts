/**
 * The files and the pictures of the chat: what it may read, what it offers the user, and the
 * jobs that make new pictures, each in the chat of its own drawing.
 */

import { existsSync, readFileSync } from "node:fs";
import {
  type ChatLog,
  logged,
  withJobPictures,
} from "../../shared/chat-log.ts";
import { estimateOf } from "../../shared/picture-models.ts";
import {
  codexHome,
  codexProgram,
  keptProgram,
  namedFirst,
  windowsCodexPackage,
} from "../agents/codex.ts";
import { RunningProcesses } from "../agents/running.ts";
import { attachedFiles } from "../attached.ts";
import { keptDownload } from "../chat-download.ts";
import { chatFolders } from "../chat-files.ts";
import {
  ChatPictures,
  fileKey,
  SLIDE_PIXELS,
  shrinker,
} from "../chat-pictures.ts";
import { readKeptGuide } from "../guide-pdf.ts";
import { OPENROUTER } from "../openrouter.ts";
import { OwnDrawing } from "../own-drawing.ts";
import { PictureJobs } from "../picture-jobs.ts";
import { PictureSpend } from "../picture-spend.ts";
import type { PictureHost } from "../pictures.ts";
import { pageProduct } from "../product.ts";
import { WebTrail } from "../web/guard.ts";
import type { AsksPart } from "./asks.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { SettingsPart } from "./settings.ts";

export function startPictures(
  {
    electron,
    paths,
    platform,
    history,
    environment,
    agents,
    problems,
    work,
    appWindows,
    current,
  }: AppHost,
  { text }: SettingsPart,
  { showTitles }: DrawingPart,
  { pageWindow, convertWebp }: AsksPart,
) {
  const { ipcMain } = electron;
  // The guides, the pictures of the tools, the exports, the views and the new pictures
  // in the app's data, where they stay after a start; those of temporary folders of
  // before are copied there when named.
  const folders = chatFolders(paths.chatFiles);
  // The files sent with the chat, which the tools of files, such as import_svg and read_svg, alone may read.
  const attached = attachedFiles(undefined, folders.toolPictures, folders);
  const webTrail = new WebTrail();
  // A guide of the chat with what it is made of beside its PDF: its guide.json and the
  // pictures that it names by their keys. Only a guide that the chat offered is read,
  // in the folder where the app keeps it, and from its files on disk, so a chat that
  // comes back, as after a start of the app, has its guides to edit and to show step by
  // step while their folder is there.
  const keptGuideOf = (file: string) => {
    const now = folders.relocated(file);
    return folders.isKept(now)
      ? readKeptGuide(now, (beside) => new Uint8Array(readFileSync(beside)))
      : null;
  };
  /**
   * A file that the chat offers the user on a card with Download, which only the
   * card may read: logged with the chat, and shown in each window; its file. A guide
   * that keeps what it is made of beside it is marked so.
   */
  const offered = (
    kept: { readonly file: string; readonly size: number },
    name: string,
    guide = false,
    drawing = history.drawing,
  ) => {
    attached.add(kept.file);
    const event = {
      type: "download",
      file: kept.file,
      name,
      size: kept.size,
      made: Date.now(),
      ...(guide ? { guide: true as const } : {}),
    } as const;
    intoChat(drawing, (chat) => logged(chat, event), event);
    return kept.file;
  };
  /** A file that the agent or a command made, on a card of the chat as the guide is. */
  const offerFile = async (
    bytes: Uint8Array,
    name: string,
    drawing = history.drawing,
  ) =>
    offered(keptDownload(bytes, name, folders.exports()), name, false, drawing);
  // The product pictures and animations that the window draws, for render_product
  // and the command of the 3D view, a GIF made in the thread of the long work.
  const product = pageProduct(ipcMain, pageWindow, work);
  // The pictures of the chat for the phone, small as the codec of Electron makes them.
  const shrink = shrinker(electron.nativeImage);
  const shownPictures = new ChatPictures(attached.read, (bytes) =>
    shrink(bytes),
  );
  // The processes of Codex that run, for a message or for pictures.
  const processes = new RunningProcesses();
  // The pictures that Codex makes for the chat, through the user's ChatGPT.
  const pictureHost: PictureHost = {
    program: namedFirst(
      environment,
      existsSync,
      keptProgram(
        () =>
          codexProgram(
            platform,
            environment,
            existsSync,
            windowsCodexPackage,
            () => agents?.programFile?.("codex") ?? null,
          ),
        existsSync,
      ),
    ),
    spawn: agents
      ? (args, program) => processes.kept(agents.spawn(args, program))
      : undefined,
    // Asked anew for each job, as the end-to-end test sets it while the app runs.
    get home() {
      return codexHome(environment);
    },
    attached,
    convert: convertWebp,
    work,
    // Each request in a folder of the app's data, as the user chooses of its
    // pictures and places them later, after a start too.
    folder: folders.pictures,
    // The new pictures go into the chat, which keeps each by its file, its key and a
    // small preview, for the slideshow of each window and of the phone.
    show: (pictures, job) => {
      const shown = pictures.map(({ path: file, lettering }) => {
        const bytes = attached.read(file);
        const small = shrink(bytes, SLIDE_PIXELS);
        return {
          path: file,
          // By its bytes, so that a choice by the key names this picture alone.
          key: fileKey(bytes),
          ...(small
            ? {
                thumb: `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`,
              }
            : {}),
          ...(lettering ? { lettering } : {}),
        };
      });
      // The pictures of a job join its slideshow, which grows as each comes, in the
      // chat that asked for them, also where the user is in another tab by now.
      intoChat(
        drawingOf(job),
        (chat) =>
          job
            ? withJobPictures(chat, job, shown)
            : logged(chat, { type: "pictures", pictures: shown }),
        {
          type: "pictures",
          ...(job ? { job } : {}),
          pictures: shown.map((picture, at) => ({
            ...picture,
            url: pictures[at]?.url,
          })),
        },
      );
    },
  };
  /**
   * An entry for the chat of a drawing: shown in each window where it is the one open,
   * else put into the chat of its tab, which shows it once it is chosen again. Where
   * its tab is gone for good, into the chat that shows, so that no picture is lost.
   */
  const intoChat = (
    drawing: object,
    change: (chat: ChatLog) => ChatLog,
    event: unknown,
  ) => {
    if (
      drawing !== history.drawing &&
      current.tabs?.changeChat(drawing, change)
    ) {
      showTitles();
      return;
    }
    const dirty = current.tabs?.dirty;
    current.chatLog = change(current.chatLog);
    if (current.tabs?.dirty !== dirty) {
      showTitles();
    }
    for (const window of appWindows()) {
      window.webContents.send("chat-event", event);
    }
  };
  // Work that ends after the user went on to another tab goes on in its own drawing.
  const ownDrawing = new OwnDrawing(history, () => current.showDepth(null));
  // The drawing that each job of pictures was started for.
  const jobDrawings = new Map<string, object>();
  current.startsFor = null;
  const drawingOf = (job: string | undefined) =>
    (job === undefined ? undefined : jobDrawings.get(job)) ??
    current.startsFor ??
    history.drawing;
  // A word of the app between the messages, which the chat keeps, on the phone too.
  const noteInChat = (said: string, drawing = history.drawing) => {
    const note = { type: "note" as const, text: said };
    intoChat(drawing, (chat) => logged(chat, note), note);
  };
  // What the pictures of the user's own keys cost each month, against the budget.
  const pictureSpend = new PictureSpend(paths.pictureSpend ?? null);
  // OpenRouter, or the server that the environment names in its place, as a test does.
  const openRouterServer =
    environment.PROMPTLINE_OPENROUTER_URL?.replace(/\/+$/, "") || OPENROUTER;
  current.signingIn = null;
  // The pictures that are made in the background, which each window shows as they run,
  // in the chat that asked for them; a job cancelled says so there, on the phone too.
  const pictureJobs = new PictureJobs(
    (event) => {
      const drawing = drawingOf(event.id);
      jobDrawings.set(event.id, drawing);
      if (drawing === history.drawing) {
        for (const window of appWindows()) {
          window.webContents.send("chat-event", event);
        }
      }
      if (event.state === "cancelled") {
        noteInChat(
          event.count > 0
            ? text("chat.pictureJobCancelledKept", { count: event.count })
            : text("chat.pictureJobCancelled"),
          drawing,
        );
      }
    },
    undefined,
    undefined,
    // While a job runs, the chat shows what it will cost with the model chosen now.
    (count) => estimateOf(current.settings.pictureModel, count),
    (job, run) => ownDrawing.when(drawingOf(job), run),
    // A picture that can't be placed stays in the chat, and the report says why.
    problems.record.bind(problems, "app"),
  );
  /** The jobs of pictures that run for the drawing that is open now. */
  const jobsHere = () =>
    pictureJobs
      .running()
      .filter((job) => jobDrawings.get(job.id) === history.drawing);
  return {
    folders,
    attached,
    webTrail,
    keptGuideOf,
    offered,
    offerFile,
    product,
    shrink,
    shownPictures,
    processes,
    pictureHost,
    intoChat,
    ownDrawing,
    drawingOf,
    noteInChat,
    pictureSpend,
    openRouterServer,
    pictureJobs,
    jobsHere,
  };
}

/** What the other parts of the app take from this one. */
export type PicturesPart = ReturnType<typeof startPictures>;

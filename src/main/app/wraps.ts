/**
 * Pictures that go all the way round a cup: made in the background for the sheet of the
 * window and for the tool of the agent alike, shown in the chat with how their ends join,
 * and laid round the cup where the user says so.
 */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { firstFreeName } from "../../shared/document/free-name.ts";
import { modulesOf } from "../../shared/settings.ts";
import { joinText, type WrapLook } from "../../shared/wrap/look.ts";
import type { JobHooks, Made } from "../picture-jobs.ts";
import { pictureUrl } from "../pictures.ts";
import { type PictureDecoder, pictureDecoder } from "../print-passes.ts";
import {
  makeWrap,
  type WrapAsk,
  wrapAskOf,
  wrapPictures,
  wrapProblem,
} from "../wrap-job.ts";
import { wrapStep } from "../wrap-place.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PictureWorkPart } from "./picture-work.ts";
import type { PicturesPart } from "./pictures.ts";
import type { SettingsPart } from "./settings.ts";

export function startWraps(
  { electron, history, work, materials, appWindows, current }: AppHost,
  { text }: SettingsPart,
  { changed }: DrawingPart,
  { attached, pictureHost, pictureJobs, drawingOf, noteInChat }: PicturesPart,
  { generate }: PictureWorkPart,
) {
  const { ipcMain } = electron;
  const { source: read } = pictureDecoder(electron.nativeImage) as Required<
    Pick<PictureDecoder, "source">
  >;
  // The cup of each picture that was made since the app started, by its file.
  const cups = new Map<
    string,
    Pick<WrapAsk, "cup" | "length" | "machine" | "instead">
  >();
  const tell = (look: WrapLook) => {
    for (const window of appWindows()) {
      window.webContents.send("wrap-look", look);
    }
  };
  /** Starts a picture round a cup in the background: its job, or why none starts. */
  const start = (
    ask: WrapAsk,
    hooks: JobHooks = {},
  ): { readonly job: string } | { readonly refused: string } => {
    const { document } = history;
    const refused = wrapProblem(ask, {
      off: current.settings.pictureModel === "off",
      artboard: document.artboard,
    });
    if (refused) {
      return { refused };
    }
    const job = pictureJobs.start(
      1,
      async (run) => {
        const drawing = drawingOf(run.id);
        const made = await makeWrap(
          {
            document,
            defaults: {
              style: current.settings.pictureStyle,
              clear: false,
              module: current.settings.engraveModule,
            },
            model: current.settings.pictureModel,
            generate,
            attached,
            read,
            work,
            keep: (png, origin, job) => {
              const file = path.join(pictureHost.folder(), "round.png");
              writeFileSync(file, png, { mode: 0o600 });
              attached.add(file, origin);
              const { cup, length, machine, instead } = ask;
              cups.set(file, { cup, length, machine, instead });
              pictureHost.show([{ path: file, url: pictureUrl(png) }], job);
              return file;
            },
            stage: (stage) => tell({ job: run.id, stage }),
          },
          ask,
          run,
        ).catch((error: Error): Made => ({ why: error.message }));
        const file = "files" in made ? made.files[0] : undefined;
        if (file && "join" in made && made.join) {
          const { cup, length, edge } = ask;
          const { join } = made;
          noteInChat(joinText(join, cup.handle, text), drawing);
          tell({
            job: run.id,
            made: {
              file,
              url: pictureUrl(attached.read(file)),
              join,
              cup,
              length,
              edge,
            },
          });
        } else {
          tell({ job: run.id, why: (made as { why: string }).why });
        }
        return made;
      },
      { ...hooks, asks: wrapPictures(ask) },
    );
    return { job };
  };
  /**
   * Lays a picture that was made round its cup, as one step of the user: false for any
   * other file.
   */
  const place = (file: string): boolean => {
    const cup = cups.get(file);
    const generated = attached.origin(file);
    if (!cup || !generated) {
      return false;
    }
    const { document } = history;
    const { label, operations } = wrapStep(
      document,
      {
        ...cup,
        name: firstFreeName(document, text("wrap.name")),
        src: pictureUrl(attached.read(file)),
        generated,
      },
      {
        plate: current.opened.plate,
        machine: cup.machine,
        instead: cup.instead,
        modules: modulesOf(current.settings),
        library: materials.list(),
      },
    );
    changed(history.commit({ label, author: { kind: "user" }, operations }));
    return true;
  };
  // The sheet of the window: what it asks for, checked, and the picture that it shows
  // laid round the cup. Every window hears what comes of a picture, the agent's too, as
  // the user may have closed the sheet meanwhile.
  ipcMain.handle("wrap-picture", (_event, raw: unknown) => {
    const ask = wrapAskOf(raw);
    return typeof ask === "string" ? { refused: ask } : start(ask);
  });
  ipcMain.handle("wrap-place", (_event, file: unknown) =>
    typeof file === "string" ? place(file) : false,
  );
  return { start, place };
}

/** What the other parts of the app take from this one. */
export type WrapsPart = ReturnType<typeof startWraps>;

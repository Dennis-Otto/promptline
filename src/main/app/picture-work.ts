/**
 * New pictures by a model: the style that they follow, a region of one changed, and the
 * request itself, to the user's own keys or to Codex.
 */

import type { Framed } from "../../shared/document/clip.ts";
import type { StyleReference } from "../../shared/document/model.ts";
import { slideOf } from "../../shared/picture-choice.ts";
import {
  formatDollars,
  overBudget,
  PICTURE_CATALOG,
} from "../../shared/picture-models.ts";
import { pictureWhy } from "../../shared/picture-why.ts";
import type { PictureModel } from "../../shared/settings.ts";
import { DrawnNameStore } from "../drawn-names.ts";
import { type LetteringDone, letteringAsk } from "../lettering-job.ts";
import { openRouterCredit } from "../openrouter.ts";
import type { Made } from "../picture-jobs.ts";
import {
  chatPictures,
  googleKeyPictures,
  keyPictures,
  openRouterKeyPictures,
  type PictureOptions,
  pictureRequest,
  standInPictures,
} from "../pictures.ts";
import { regionAskOf, startRegionEdit } from "../region-job.ts";
import {
  firstStyleStep,
  STYLE_PIXELS,
  styleReferenceOf,
} from "../style-reference.ts";
import { TemplateLibrary } from "../templates.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PicturesPart } from "./pictures.ts";
import type { SettingsPart } from "./settings.ts";

export function startPictureWork(
  { electron, paths, history, environment, keys, work, current }: AppHost,
  { text }: SettingsPart,
  { changed }: DrawingPart,
  {
    pictureJobs,
    shrink,
    attached,
    drawingOf,
    pictureSpend,
    pictureHost,
    openRouterServer,
    noteInChat,
  }: PicturesPart,
) {
  const { ipcMain, net } = electron;
  // A job of pictures cancelled in the window: its runs of Codex end, its requests stop.
  ipcMain.handle("picture-cancel", (_event, job: unknown) =>
    typeof job === "string" ? pictureJobs.cancel(job) : false,
  );
  /** The name that a picture of the chat draws in a design; undefined for any other. */
  const nameOf = (file: string) =>
    slideOf(current.chatLog, { path: file })?.lettering;
  // The first picture that the user chooses of the chat becomes the style reference of
  // the project, as one step of the user, which later pictures take as their style. One
  // of a name in a design is black on white and shows no style.
  const styleSmall = (bytes: Uint8Array) => shrink(bytes, STYLE_PIXELS);
  const keepStyle = (file: string) => {
    if (nameOf(file)) {
      return;
    }
    let bytes: Uint8Array;
    try {
      bytes = attached.read(file);
    } catch {
      return;
    }
    const first = firstStyleStep(
      history.document,
      styleReferenceOf(bytes, styleSmall, attached.origin(file)?.prompt),
    );
    if (first) {
      changed(
        history.commit({
          label: first.label,
          author: { kind: "user" },
          operations: first.operations,
        }),
      );
    }
  };
  // The style reference changed under the chat, in the window or on the phone: on or
  // off for new pictures, taken away, or another picture of the chat made it.
  const changeStyle = (raw: unknown): boolean => {
    const asked = (raw ?? {}) as {
      use?: unknown;
      remove?: unknown;
      file?: unknown;
    };
    const reference = history.document.styleReference;
    let label: string;
    let next: StyleReference | null;
    if (typeof asked.file === "string") {
      let bytes: Uint8Array;
      try {
        bytes = attached.read(asked.file);
      } catch {
        return false;
      }
      next = styleReferenceOf(
        bytes,
        styleSmall,
        attached.origin(asked.file)?.prompt,
      );
      if (!next) {
        return false;
      }
      label = "Keep the style of the project";
    } else if (asked.remove === true && reference) {
      next = null;
      label = "Remove the style of the project";
    } else if (typeof asked.use === "boolean" && reference) {
      const { off: _off, ...on } = reference;
      next = asked.use ? on : { ...on, off: true };
      label = asked.use
        ? "Turn the style of the project on"
        : "Turn the style of the project off";
    } else {
      return false;
    }
    changed(
      history.commit({
        label,
        author: { kind: "user" },
        operations: [{ type: "set-style-reference", reference: next }],
      }),
    );
    return true;
  };
  ipcMain.handle("style-reference", (_event, raw: unknown) => changeStyle(raw));
  /**
   * Starts a job for the chat of the drawing that asked, though what it needs is read
   * first and the user may be in another tab by then.
   */
  const startFor = (
    drawing: object,
    ...job: Parameters<typeof pictureJobs.start>
  ) => {
    current.startsFor = drawing;
    try {
      return pictureJobs.start(...job);
    } finally {
      current.startsFor = null;
    }
  };
  // One region of a picture of the chat remade, in the window or on the phone: a job
  // of the picture model, whose new pictures keep the rest exactly.
  const changeRegion = async (raw: unknown) => {
    const { drawing } = history;
    const ask = regionAskOf(raw);
    return ask
      ? startRegionEdit(
          {
            read: attached.read,
            generate,
            work,
            start: (count, make, hooks) =>
              startFor(drawing, count, make, hooks),
          },
          ask,
        )
      : { problem: "mask" as const };
  };
  ipcMain.handle("region-edit", (_event, raw: unknown) => changeRegion(raw));
  /** The word of the chat once a name was drawn: that it is in its design, or that it isn't. */
  const named = (done: LetteringDone | null, made: Made) => {
    if (done) {
      noteInChat(
        [
          text("chat.nameDone", { name: done.text }),
          ...(done.pieces > done.before
            ? [text("chat.namePieces", { count: done.pieces })]
            : []),
        ].join(" "),
      );
    } else if ("files" in made && !made.cancelled) {
      noteInChat(text("chat.nameNowhere"));
    }
  };
  // The names drawn into designs, which a list of names finds again.
  const drawnNames = new DrawnNameStore(paths.drawnNames ?? null);
  // Another name in a design, asked in the inspector, its sheet or the sheet of the
  // templates: a job of the picture model, whose best picture takes its place.
  ipcMain.handle("change-name", async (_event, raw: unknown) => {
    const { id, text: name } = (raw ?? {}) as Record<string, unknown>;
    const { drawing } = history;
    try {
      const { count, make, hooks } = await letteringAsk(
        {
          document: () => history.document,
          generate,
          read: attached.read,
          work,
          step: (label, operations) => {
            changed(
              history.commit({ label, author: { kind: "user" }, operations }),
            );
          },
          keep: (outline, drawn) => drawnNames.keep(outline, drawn),
        },
        { id: String(id), text: String(name) },
        { done: named },
      );
      return { job: startFor(drawing, count, make, hooks) };
    } catch (error) {
      return { refused: (error as Error).message };
    }
  });
  // The user's templates, for the sheet of the library and the agents alike.
  const templates = new TemplateLibrary(paths.templates ?? null);
  /** The model that makes so many pictures now, or why none can: they are off, or the month reached its budget. */
  const modelFor = (
    count: number,
  ):
    | { readonly model: Exclude<PictureModel, "off"> }
    | { readonly why: string } => {
    const model = current.settings.pictureModel;
    if (model === "off") {
      return { why: text("pictures.off") };
    }
    const over = overBudget(
      model,
      count,
      pictureSpend.month(),
      current.settings.pictureBudget,
    );
    return over
      ? {
          why: text("pictures.budget", {
            spent: formatDollars(text, over.spent),
            budget: formatDollars(text, over.budget),
          }),
        }
      : { model };
  };
  // New pictures from the picture model that the user chose, none where it is off;
  // the file of a test in its place, so that no test asks a real one.
  // With a key of the user's own, a job waits for the next month once the month
  // reaches the budget, and what it cost counts towards the month and shows in the chat.
  const generate = async (
    prompt: string,
    count: number,
    from: readonly string[],
    framed?: Framed,
    options: PictureOptions = {},
  ): Promise<Made> => {
    // The chat that asked hears what they cost, wherever the user is by then.
    const drawing = drawingOf(options.run?.id);
    const standIn = environment.PROMPTLINE_PICTURE_STAND_IN;
    const request = pictureRequest(prompt, count, from, framed, options);
    const able = modelFor(count);
    if ("why" in able) {
      return able;
    }
    const { model } = able;
    const fetcher = (url: string, init: RequestInit) => net.fetch(url, init);
    const made = standIn
      ? await standInPictures(pictureHost, standIn, request, options.run)
      : model === "openai"
        ? await keyPictures(
            pictureHost,
            keys.get("openai"),
            fetcher,
            request,
            options.run,
          )
        : model === "nano-banana-3" || model === "nano-banana-pro"
          ? await googleKeyPictures(
              pictureHost,
              keys.get("google"),
              fetcher,
              model,
              request,
              options.run,
            )
          : model === "openrouter-nano-banana-3" ||
              model === "openrouter-nano-banana-pro" ||
              model === "openrouter-gpt-image"
            ? await openRouterKeyPictures(
                pictureHost,
                keys.get("openrouter"),
                fetcher,
                model,
                request,
                options.run,
                openRouterServer,
              )
            : await chatPictures(pictureHost, request, options.run);
    // Some of the pictures came: the slideshow shows those, and this says why no more.
    if ("files" in made && made.missing && !options.quiet) {
      const { count, why } = made.missing;
      noteInChat(
        text("chat.picturesMissing", { count, why: pictureWhy(why, text) }),
        drawing,
      );
    }
    if (made.cost !== undefined) {
      pictureSpend.add(made.cost);
    }
    // What a list of names cost, its own word says once it ended.
    if (made.cost !== undefined && !options.quiet) {
      const spent = pictureSpend.month();
      const cost = formatDollars(text, made.cost);
      noteInChat(
        current.settings.pictureBudget === null
          ? text("chat.pictureCost", {
              cost,
              spent: formatDollars(text, spent),
            })
          : text("chat.pictureCostBudget", {
              cost,
              spent: formatDollars(text, spent),
              budget: formatDollars(text, current.settings.pictureBudget),
            }),
        drawing,
      );
      // What is left of the credit of OpenRouter after its pictures, where it tells it.
      const key = keys.get("openrouter");
      if (PICTURE_CATALOG[model].provider === "openrouter" && key) {
        void openRouterCredit(fetcher, key, openRouterServer).then((credit) => {
          if (credit && "left" in credit) {
            noteInChat(
              text("chat.pictureCredit", {
                left: formatDollars(text, credit.left),
              }),
              drawing,
            );
          }
        });
      }
    }
    return made;
  };
  return {
    styleSmall,
    keepStyle,
    changeStyle,
    changeRegion,
    nameOf,
    named,
    templates,
    drawnNames,
    modelFor,
    generate,
  };
}

/** What the other parts of the app take from this one. */
export type PictureWorkPart = ReturnType<typeof startPictureWork>;

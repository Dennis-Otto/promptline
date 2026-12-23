/**
 * The page of the phone, as docs/phone.md describes it: the chat, as the window shows
 * it, and the canvas, which one finger moves and two zoom. What decides is here, as
 * plain functions; index.ts wires them to the page.
 */
import { Download, FileText, ListChecks } from "lucide";
import type { LoggedChip } from "../../shared/chat-log.ts";
import type { StepView } from "../../shared/device-tests.ts";
import type { TurnState } from "../../shared/document/history.ts";
import {
  plateCorner,
  plateSpaces,
  platesSize,
  plateUnder,
} from "../../shared/document/model.ts";
import { numberText, plateTitle, type Text } from "../../shared/i18n.ts";
import {
  type CanvasHunk,
  linkKey,
  type PhoneCanvas,
  type PhoneChat,
  type PhoneDownload,
  type PhoneEntry,
  type PhoneExtras,
  type PhoneJob,
  type PhoneMedia,
  type PhoneShortcut,
  type PhoneSize,
  type PhoneWaiting,
  phonePictureSize,
  pictureAddress,
} from "../../shared/phone.ts";
import { formatDollars } from "../../shared/picture-models.ts";
import { lastReplies } from "../../shared/replies.ts";
import type { SketchFrame } from "../../shared/sketch.ts";
import { costRowHtml } from "../../shared/usage-text.ts";
import { foldsOf, foldTitle, type RowKind } from "../chat-fold.ts";
import { escapeHtml } from "../html.ts";
import {
  fileLine,
  iconOfSize,
  jobTime,
  limitRowHtml,
  markdownHtml,
  modelButtonHtml,
  modelEntryHtml,
  progressHtml,
  steerHtml,
  toolLabel,
  turnStateHtml,
  userMessageHtml,
} from "../page.ts";
import { repliesHtml } from "../quick-actions.ts";

/** A point on the screen in CSS pixels. */
export type Spot = readonly [number, number];

/** How the canvas lies on the screen: pixels per mm, and where the corner of the artboard is. */
export interface View {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** The least and the most pixels per mm. */
export const MIN_SCALE = 0.05;
export const MAX_SCALE = 200;

/**
 * A picture of the chat as a button: small, as the server makes it, which a tap shows
 * whole; with its number where it is one of a slideshow.
 */
export function pictureTileHtml(
  key: string,
  label: string,
  number?: number,
): string {
  return `<button type="button" class="chat-picture" data-picture="${escapeHtml(key)}" aria-label="${escapeHtml(label)}"><img src="${escapeHtml(pictureAddress(key, true))}" alt="" loading="lazy">${number === undefined ? "" : `<span class="slide-number">${number}</span>`}</button>`;
}

/**
 * Views of the 3D model, to look at: what they show, then each whole, so that an
 * animation plays in the chat; a tap shows it large, as another picture of the chat.
 */
export function viewsHtml(
  title: string,
  keys: readonly string[],
  text: Text,
): string {
  return `<li class="message views"><p class="views-title">${escapeHtml(title)}</p>${keys
    .map(
      (key, at) =>
        `<button type="button" class="chat-picture view" data-picture="${escapeHtml(key)}" aria-label="${escapeHtml(text("chat.view", { number: at + 1, title }))}"><img src="${escapeHtml(pictureAddress(key, false))}" alt="" loading="lazy"></button>`,
    )
    .join("")}${modelButtonHtml(title, text)}</li>`;
}

/**
 * A message of the user, with the pictures that went with it as pictures to tap, and
 * the other files and objects as chips; one written while the agent worked says so,
 * as in the window.
 */
function userHtml(
  prompt: string,
  chips: readonly LoggedChip[],
  steered: string | null = null,
): string {
  const pictures = chips.filter((chip) => chip.key);
  const plain = userMessageHtml(
    prompt,
    chips.filter((chip) => !chip.key),
  );
  const html = steered
    ? plain.replace(
        '<li class="message user">',
        `<li class="message user steered"><span class="steer-note">${escapeHtml(steered)}</span>`,
      )
    : plain;
  return pictures.length === 0
    ? html
    : html.replace(
        /<\/li>$/,
        `<div class="sent-pictures">${pictures.map((chip) => pictureTileHtml(chip.key as string, chip.name)).join("")}</div></li>`,
      );
}

/**
 * The new pictures of a slideshow under a heading that asks to choose one, numbered,
 * each small to tap, which shows it whole with the others beside it and Use This One;
 * once chosen, the heading says which, and the others are paler.
 */
function slidesHtml(
  keys: readonly string[],
  text: Text,
  chosen?: number,
): string {
  const count = keys.length;
  const title =
    chosen === undefined
      ? text(count > 1 ? "chat.slideTitle" : "chat.slideTitleOne", { count })
      : count > 1
        ? text("chat.slideChosen", { number: chosen + 1 })
        : text("chat.slideChosenOne");
  return `<li class="slides" data-slides="${escapeHtml(keys.join(" "))}"${chosen === undefined ? "" : ` data-chosen="${chosen}"`}><p class="slide-title">${escapeHtml(title)}</p><div class="slide-grid">${keys
    .map((key, at) =>
      pictureTileHtml(
        key,
        text("chat.picture", { number: at + 1, count }),
        at + 1,
      ).replace(
        'class="chat-picture"',
        `class="chat-picture${at === chosen ? " chosen" : ""}"`,
      ),
    )
    .join("")}</div></li>`;
}

/**
 * The card of a file that the chat offers, such as a guide as a PDF, as the window
 * shows it: Open shows a PDF in a browser of its own, and Download saves it; both by
 * its link, which holds without the cookie of the page.
 */
export function downloadCardHtml(entry: PhoneDownload, text: Text): string {
  return `<li class="message download">${downloadCard(entry, text)}</li>`;
}

/** The card of a file that the chat offers, in the chat or in Pictures and PDFs. */
function downloadCard(entry: PhoneDownload, text: Text): string {
  const pdf = /\.pdf$/i.test(entry.name);
  const open =
    pdf && entry.link
      ? `<a class="download-open" href="${escapeHtml(entry.link)}" target="_blank" rel="noopener">${escapeHtml(text("chat.openFile"))}</a>`
      : "";
  const save = entry.link
    ? `<a class="download-save" href="${escapeHtml(`${entry.link}?save=1`)}" download="${escapeHtml(entry.name)}">${iconOfSize(Download, 16)}${escapeHtml(text("chat.download"))}</a>`
    : "";
  const key = entry.guide ? linkKey(entry.link) : null;
  const steps = key
    ? `<button type="button" class="download-steps" data-guide="${key}">${iconOfSize(ListChecks, 16)}${escapeHtml(text("chat.guideSteps"))}</button>`
    : "";
  return `<div class="download-card${steps ? " guide" : ""}"><span class="download-kind" aria-hidden="true">${iconOfSize(FileText, 20)}</span><div class="download-text"><b class="download-name">${escapeHtml(entry.name)}</b><small class="download-size">${escapeHtml(fileLine(entry, text))}</small></div><div class="download-actions">${steps}${open}${save}</div></div>`;
}

/**
 * The pictures and the files of the whole chat, as Pictures and PDFs of the window
 * shows them: the pictures in a grid, which a tap shows large, then the files, each
 * name once with its newest, the older ones of a name folded under it; a word that
 * the chat made none yet where it made none.
 */
export function phoneMediaHtml(media: PhoneMedia, text: Text): string {
  const { pictures, files } = media;
  if (pictures.length === 0 && files.length === 0) {
    return `<p class="media-none">${escapeHtml(text("chat.mediaNone"))}</p>`;
  }
  const grid =
    pictures.length === 0
      ? ""
      : `<h3 class="media-heading">${escapeHtml(text("chat.mediaPictures", { count: pictures.length }))}</h3><ul class="media-grid">${pictures
          .map(
            (key, at) =>
              `<li>${pictureTileHtml(key, text("chat.mediaShow", { number: at + 1 }))}</li>`,
          )
          .join("")}</ul>`;
  const named = new Map<string, PhoneDownload[]>();
  for (const file of files) {
    named.set(file.name, [...(named.get(file.name) ?? []), file]);
  }
  const card = (file: PhoneDownload) =>
    `<li class="media-file">${downloadCard(file, text)}</li>`;
  const rows = [...named.values()].map(([newest, ...older]) => {
    const fold =
      older.length === 0
        ? ""
        : `<li class="media-older"><details><summary>${escapeHtml(older.length === 1 ? text("chat.mediaOlderOne") : text("chat.mediaOlder", { count: older.length }))}</summary><ul class="media-files">${older.map(card).join("")}</ul></details></li>`;
    return card(newest as PhoneDownload) + fold;
  });
  const list =
    rows.length === 0
      ? ""
      : `<h3 class="media-heading">${escapeHtml(text("chat.mediaFiles", { count: rows.length }))}</h3><ul class="media-files">${rows.join("")}</ul>`;
  return grid + list;
}

/** In place of the pictures and the files, where the app can't be reached: why there are none, and the button that asks again. */
export function mediaAwayHtml(text: Text): string {
  return `<p class="media-none">${escapeHtml(text("phone.away"))}</p><button type="button" class="media-retry">${escapeHtml(text("phone.awayRetry"))}</button>`;
}

/** How many answers of the agent the page keeps drawn as HTML, the latest used last. */
export const KEPT_WORDS = 400;
/** The answers of the agent drawn as HTML, by their words. */
const drawnWords = new Map<string, string>();

/**
 * An answer of the agent as HTML, each drawn once while it is kept: the chat drawn anew
 * as a message comes draws only what is new.
 */
export function wordsHtml(words: string): string {
  let html = drawnWords.get(words);
  if (html === undefined) {
    html = markdownHtml(words);
    if (drawnWords.size >= KEPT_WORDS) {
      drawnWords.delete(drawnWords.keys().next().value as string);
    }
  } else {
    drawnWords.delete(words);
  }
  drawnWords.set(words, html);
  return html;
}

/**
 * How the row of the words that the agent writes now starts. A screen reader hears them
 * once, as the message that they become: this row is drawn anew many times a second.
 */
export const WRITING_ROW = '<li class="message agent writing" aria-live="off">';

/** The row of the words that the agent writes now, as they stream. */
export function writingRowHtml(writing: string): string {
  return `${WRITING_ROW}${markdownHtml(writing)}</li>`;
}

/** What the chat of the phone shows besides its entries. */
export interface PhoneChatShown {
  /**
   * The place in the chat of the first entry, as PhoneChat counts it, which marks each
   * row with the place of its entry in data-entry; no marks where none is given.
   */
  readonly start?: number;
  /** Where the steps of each answer stand, which the row under it follows. */
  readonly turns?: Readonly<Record<string, TurnState>>;
  /** Whether older entries wait on the server, which the row at the top loads. */
  readonly older?: boolean;
  /** Whether the agent works on the last message, whose steps then stay in sight. */
  readonly working?: boolean;
  /** The words that the agent writes now, as they stream, after the entries; none where it writes none. */
  readonly writing?: string;
  /** The messages on their way to Promptline that take a while. */
  readonly sending?: readonly PhoneSending[];
}

/** A message on its way to Promptline: its words and the names of its files. */
export interface PhoneSending {
  readonly prompt: string;
  readonly files: readonly string[];
}

/** A message on its way to Promptline, at the end of the chat until it is there. */
export function sendingRowHtml(message: PhoneSending, text: Text): string {
  const words = [message.prompt, ...message.files]
    .filter((each) => each !== "")
    .join("\n");
  return `<li class="steer sending"><span class="steer-text">${escapeHtml(words)}</span><span class="steer-state">${escapeHtml(text("phone.sending"))}</span></li>`;
}

/**
 * The chat as HTML: the messages, the tools that the agent called with how they ended,
 * those of a finished answer folded, what failed, the pictures, and under each answer that changed the drawing its steps,
 * to take back; at its end the messages written meanwhile that the agent reads at its
 * next step; at its top, where older entries wait, the row that loads them.
 */
export function phoneChatHtml(
  entries: readonly PhoneEntry[],
  text: Text,
  waiting: readonly PhoneWaiting[] = [],
  shown: PhoneChatShown = {},
  jobs: readonly PhoneJob[] = [],
  now = 0,
): string {
  return phoneChatRows(entries, text, waiting, shown, jobs, now).join("");
}

/**
 * The chat as rows of HTML, each one element, as phoneChatHtml draws it: the page draws
 * anew only the rows that changed.
 */
export function phoneChatRows(
  entries: readonly PhoneEntry[],
  text: Text,
  waiting: readonly PhoneWaiting[] = [],
  shown: PhoneChatShown = {},
  jobs: readonly PhoneJob[] = [],
  now = 0,
): string[] {
  const rows: { html: string; at: number; kind: RowKind; name: string }[] = [];
  const calls = new Map<string, number>();
  entries.forEach((entry, at) => {
    const push = (html: string) =>
      rows.push({ html, at, kind: "other", name: "" });
    switch (entry.type) {
      case "user":
        push(
          userHtml(
            entry.prompt,
            entry.chips,
            entry.steered ? text("chat.steered") : null,
          ),
        );
        break;
      case "text":
        push(`<li class="message agent">${wordsHtml(entry.text)}</li>`);
        break;
      case "tool":
        if (!calls.has(entry.id)) {
          const name = toolLabel(entry.name, text, entry.input);
          calls.set(entry.id, rows.length);
          rows.push({
            html: `<li class="tool"><span class="state"></span>${escapeHtml(name)}</li>`,
            at,
            kind: "other",
            name,
          });
        }
        break;
      case "tool-result": {
        const row = rows[calls.get(entry.id) ?? -1];
        if (row) {
          row.html = row.html.replace(
            '<li class="tool">',
            `<li class="tool" data-ok="${entry.ok}">`,
          );
          row.kind = entry.ok ? "step" : "other";
        }
        break;
      }
      case "error":
        push(`<li class="message failure">${escapeHtml(entry.message)}</li>`);
        break;
      case "done":
        if (!entry.ok) {
          push(
            `<li class="message failure">${escapeHtml(entry.text || text("chat.stopped"))}</li>`,
          );
        }
        break;
      case "picture":
        push(
          `<li class="message picture">${pictureTileHtml(entry.key, text("chat.chosenPicture"))}</li>`,
        );
        break;
      case "pictures":
        push(slidesHtml(entry.keys, text, entry.chosen));
        break;
      case "note":
        push(`<li class="message note">${escapeHtml(entry.text)}</li>`);
        break;
      case "views":
        push(viewsHtml(entry.title, entry.keys, text));
        break;
      case "model":
        push(modelEntryHtml(entry.title, text));
        break;
      case "download":
        push(downloadCardHtml(entry, text));
        break;
      case "cost":
        push(costRowHtml(entry, text));
        break;
      // A task that a limit stopped and where a task stands, as the window says them;
      // the window counts down and offers the buttons.
      case "limit":
        push(limitRowHtml(entry, false, text));
        break;
      case "progress":
        push(progressHtml(entry, text));
        break;
      case "changes":
        push(
          `<li class="turn-row" data-turn="${escapeHtml(entry.turn)}"><span class="turn-text">${escapeHtml(text("chat.turnSteps", { count: entry.count }))}</span><span class="turn-state">${turnStateHtml(shown.turns?.[entry.turn], text, false)}</span></li>`,
        );
        break;
    }
  });
  const { start, writing, sending = [] } = shown;
  // The steps of an answer that still goes on stay in sight: those after the last message
  // of the user that no answer has read as it came.
  const asked = entries.findLastIndex(
    (entry) => entry.type === "user" && !entry.steered,
  );
  const end = shown.working
    ? rows.findIndex(({ at }) => at >= asked)
    : rows.length;
  const folded = foldsOf(
    rows.map(({ kind }) => kind),
    end,
  );
  const drawn = rows.flatMap(({ html, at }, row) => {
    const fold = folded.find(({ from, to }) => row >= from && row <= to);
    if (!fold) {
      return [{ html, at }];
    }
    const run = rows.slice(fold.from, fold.to + 1);
    return row === fold.from ? [{ html: foldedHtml(run, text), at }] : [];
  });
  return [
    ...(shown.older
      ? [
          `<li class="older-row"><button type="button" class="older">${escapeHtml(text("phone.older"))}</button></li>`,
        ]
      : []),
    ...drawn.map(({ html, at }) =>
      start === undefined
        ? html
        : html.replace(/^<li\b/, `<li data-entry="${start + at}"`),
    ),
    ...(writing?.trim() ? [writingRowHtml(writing)] : []),
    ...jobs.map((job) => jobRowHtml(job, text, now)),
    ...waiting.map((said, at) => steerHtml(`waiting-${at}`, said.prompt, text)),
    ...sending.map((message) => sendingRowHtml(message, text)),
  ];
}

/** The steps of a finished answer in one row, which a tap opens, as the window folds them (chat-fold.ts). */
function foldedHtml(
  run: readonly { readonly html: string; readonly name: string }[],
  text: Text,
): string {
  const title = foldTitle(run.map(({ name }) => name));
  return `<li class="step-fold"><details><summary title="${escapeHtml(title)}"><span class="fold-state" aria-hidden="true"></span>${escapeHtml(text("chat.steps", { count: run.length }))}</summary><ul class="fold-steps">${run.map(({ html }) => html).join("")}</ul></details></li>`;
}

/**
 * A job of pictures that runs, as the window shows it: its ring, how many are there,
 * the time it runs, and the button that cancels it.
 */
export function jobRowHtml(job: PhoneJob, text: Text, now: number): string {
  const said =
    job.ready > 0
      ? text("chat.pictureJobReady", { ready: job.ready, count: job.count })
      : text("chat.pictureJob", { count: job.count });
  const priced =
    job.estimate === undefined
      ? ""
      : `<span class="job-cost">${escapeHtml(text("chat.pictureJobEstimate", { cost: formatDollars(text, job.estimate) }))}</span>`;
  return `<li class="tool picture-job" data-job="${escapeHtml(job.id)}" data-started="${job.started}"><span class="state"></span><span class="job-said">${escapeHtml(said)}</span>${priced}<span class="job-time">${jobTime(Math.max(0, now - job.started))}</span><button type="button" class="job-cancel" data-cancel-job="${escapeHtml(job.id)}">${escapeHtml(text("chat.pictureJobCancel"))}</button></li>`;
}

/**
 * The inside of the SVG of the canvas, in mm: the artboard and the plates in their rows
 * after it, the photo of the bed under the drawing, and the drawing. The names of the
 * plates stand over it (plateNamesHtml).
 */
export function canvasSvg(canvas: PhoneCanvas): string {
  const { width, height, photo } = canvas;
  const plates = canvas.plates ?? 1;
  const under = photo
    ? `<image href="/api/photo?key=${encodeURIComponent(photo.key)}" x="${photo.x}" y="${photo.y}" width="${photo.width}" height="${photo.height}" preserveAspectRatio="none"/>`
    : "";
  const sheets = Array.from({ length: plates }, (_, at) => {
    const [x, y] = plateCorner(canvas, at);
    const size = canvas.sizes?.[at] ?? { width, height };
    return `<rect class="artboard"${x > 0 ? ` x="${x}"` : ""}${y > 0 ? ` y="${y}"` : ""} width="${size.width}" height="${size.height}"/>`;
  }).join("");
  return `${sheets}${under}<g class="drawing">${canvas.svg}</g>`;
}

/**
 * Over the corner of each plate, where there are several, its number and its name,
 * whole, as the window shows them, that of the plate that the window shows (shown,
 * counted from 0) marked; the page puts each in its place as the canvas zooms
 * (plateNamePlaces).
 */
export function plateNamesHtml(
  canvas: PhoneCanvas,
  text: Text,
  shown = 0,
): string {
  const plates = canvas.plates ?? 1;
  return plates > 1
    ? Array.from(
        { length: plates },
        (_, at) =>
          `<span class="plate-tag"${at === shown ? ' aria-current="true"' : ""}>${escapeHtml(plateTitle(text, at, canvas.names?.[at]))}</span>`,
      ).join("")
    : "";
}

/**
 * The view that shows a plate, counted from 0, whole in a box, with room above it for
 * its name and a margin around: where the phone glides as the window shows another.
 */
export function plateView(
  box: { readonly width: number; readonly height: number },
  canvas: PhoneCanvas,
  at: number,
): View {
  // As large as the plate is itself, where it is made on a machine of its own.
  const { x: left, y: top, width, height } = plateFrame(canvas, at);
  const margin = 16;
  const named = 16;
  const scale = clamp(
    Math.min(
      (box.width - 2 * margin) / width,
      (box.height - 2 * margin - named) / height,
    ),
  );
  return {
    scale,
    x: (box.width - width * scale) / 2 - left * scale,
    y: (box.height + named - height * scale) / 2 - top * scale,
  };
}

/**
 * The view a share of the way, from 0 to 1, from one view to another, as the window
 * glides: fast at first and slow at the end, its zoom by the same factor each moment.
 */
export function viewBetween(from: View, to: View, share: number): View {
  const eased = 1 - (1 - Math.min(1, Math.max(0, share))) ** 3;
  return {
    scale: from.scale * (to.scale / from.scale) ** eased,
    x: from.x + (to.x - from.x) * eased,
    y: from.y + (to.y - from.y) * eased,
  };
}

/**
 * Where the name of each plate stands, in pixels of the canvas on the screen: at the top
 * left corner of its plate, which it stands over, and at most as wide as the plate and
 * the space beside it, so that the names of plates side by side don't overlap.
 */
export function plateNamePlaces(
  canvas: PhoneCanvas,
  view: View,
): { left: number; top: number; width: number }[] {
  const tidy = (value: number) => Math.round(value * 10) / 10 + 0;
  const width = tidy((canvas.width + plateSpaces(canvas).across) * view.scale);
  return Array.from({ length: canvas.plates ?? 1 }, (_, at) => {
    const [x, y] = plateCorner(canvas, at);
    return {
      left: tidy(view.x + x * view.scale),
      top: tidy(view.y + y * view.scale),
      width,
    };
  });
}

/**
 * The drawing alone as an SVG of its own, on a white artboard of width × height pixels,
 * for the background of a sketch: as the canvas of the phone shows it, its lines thin,
 * without the photo of the bed, which an SVG drawn as a picture can't load.
 */
export function sketchSvg(
  canvas: PhoneCanvas,
  width: number,
  height: number,
  frame: SketchFrame = {
    x: 0,
    y: 0,
    width: canvas.width,
    height: canvas.height,
  },
): string {
  const { x, y } = frame;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${frame.width} ${frame.height}"><style>[stroke]:not([stroke="none"]){vector-effect:non-scaling-stroke;stroke-width:1.5px}</style><rect${x === 0 && y === 0 ? "" : ` x="${x}" y="${y}"`} width="${frame.width}" height="${frame.height}" fill="#ffffff"/><g>${canvas.svg}</g></svg>`;
}

/** Where a picture of the canvas is named by its address, as phoneCanvas writes it. */
const CANVAS_PICTURE = /href="(\/api\/canvas-picture\?key=[\w-]+)"/g;

/**
 * An SVG of the canvas whose pictures load nothing yet: each keeps its address in
 * `data-picture`, and the page gives it the size that it shows in once it shows it,
 * those in view first (picturesToLoad).
 */
export function waitingPictures(svg: string): string {
  return svg.replace(CANVAS_PICTURE, 'data-picture="$1"');
}

/**
 * The address of a picture of the canvas at a size, made anew from its key alone, so
 * that nothing but a key of the app's own pictures goes into an address of the page.
 */
export function canvasPictureAt(address: string, size: number): string | null {
  const key = /^\/api\/canvas-picture\?key=([\w-]+)$/.exec(address)?.[1];
  return key
    ? `/api/canvas-picture?key=${encodeURIComponent(key)}&px=${size}`
    : null;
}

/** A picture of the canvas on the screen: its address, its box there and the size that it has. */
export interface ShownPicture {
  readonly address: string;
  readonly box: {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
  };
  /** The size that it was given, of PHONE_PICTURE_SIZES; 0 for none yet. */
  readonly size: number;
}

/**
 * The pictures of the canvas to load, each with the size to load it in: those in a
 * screen of `view` pixels or near it, whose size there on a screen of `ratio` device
 * pixels to a pixel is larger than that which they have; none smaller than before,
 * and none whose address is not that of a picture of the canvas.
 */
export function picturesToLoad(
  pictures: readonly ShownPicture[],
  view: { readonly width: number; readonly height: number },
  ratio: number,
): { address: string; size: number; at: number }[] {
  const marginX = view.width / 2;
  const marginY = view.height / 2;
  return pictures.flatMap(({ address, box, size }, at) => {
    const near =
      box.left + box.width >= -marginX &&
      box.top + box.height >= -marginY &&
      box.left <= view.width + marginX &&
      box.top <= view.height + marginY;
    const wanted = phonePictureSize(Math.max(box.width, box.height) * ratio);
    const larger = near && wanted > size && canvasPictureAt(address, wanted);
    return larger ? [{ address: larger, size: wanted, at }] : [];
  });
}

/**
 * The id of a line of the SVG of the canvas that holds the whole elements of one
 * object, as phoneCanvas writes them, one line each; null for another line, such as
 * one that opens or closes a layer or a group.
 */
export function objectLineId(line: string): string | null {
  const found = /^\s*<(\w+) id="([^"]*)"/.exec(line);
  const trimmed = line.trimEnd();
  return found && (trimmed.endsWith("/>") || trimmed.endsWith(`</${found[1]}>`))
    ? unescapeXml(found[2] as string)
    : null;
}

/** Text of XML as it reads, its five escapes undone. */
function unescapeXml(text: string): string {
  return text
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

/**
 * How the page draws a change of the canvas alone: the objects that go, by their ids,
 * and where those that come go, before or after an object or first in a group or a
 * layer; null where it draws the canvas whole, as where a layer or a group changed.
 */
export function linePatch(
  before: readonly string[],
  change: CanvasHunk,
):
  | { readonly remove: readonly string[]; readonly before: string }
  | { readonly remove: readonly string[]; readonly after: string }
  | { readonly remove: readonly string[]; readonly into: string }
  | null {
  const removed = before
    .slice(change.from, change.from + change.drop)
    .map(objectLineId);
  const added = change.lines.map(objectLineId);
  if ([...removed, ...added].some((id) => id === null)) {
    return null;
  }
  const remove = removed as string[];
  const next = objectLineId(before[change.from + change.drop] ?? "");
  if (next !== null) {
    return { remove, before: next };
  }
  const previous = before[change.from - 1] ?? "";
  const after = objectLineId(previous);
  if (after !== null) {
    return { remove, after };
  }
  const opened = /^\s*<g id="([^"]*)"[^>]*[^/]>$/.exec(previous.trimEnd());
  return opened ? { remove, into: unescapeXml(opened[1] as string) } : null;
}

/** A picture of the canvas in its SVG: its address and its box in mm. */
export interface DrawnPicture {
  readonly address: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The pictures of an SVG of the canvas, each with its box in mm, as phoneCanvas writes them. */
export function drawnPictures(svg: string): DrawnPicture[] {
  return [...svg.matchAll(/<image\b([^>]*)\/>/g)].flatMap((found) => {
    const attributes = found[1] as string;
    const address = /href="(\/api\/canvas-picture\?key=[\w-]+)"/.exec(
      attributes,
    )?.[1];
    if (!address) {
      return [];
    }
    const number = (name: string) =>
      Number(new RegExp(` ${name}="([^"]*)"`).exec(attributes)?.[1] ?? 0);
    const width = number("width");
    const height = number("height");
    const moved = /transform="(translate|matrix)\(([^)]*)\)"/.exec(attributes);
    const values = (moved?.[2] ?? "").split(/[ ,]+/).map(Number);
    const [a, b, c, d, e, f] =
      moved?.[1] === "matrix" ? values : [1, 0, 0, 1, ...values, 0, 0];
    const corners = [
      [0, 0],
      [width, 0],
      [0, height],
      [width, height],
    ].map(([x, y]) => [
      (a as number) * (x as number) +
        (c as number) * (y as number) +
        (e as number),
      (b as number) * (x as number) +
        (d as number) * (y as number) +
        (f as number),
    ]);
    const xs = corners.map((corner) => corner[0] as number);
    const ys = corners.map((corner) => corner[1] as number);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    return [
      {
        address,
        x: left,
        y: top,
        width: Math.max(...xs) - left,
        height: Math.max(...ys) - top,
      },
    ];
  });
}

/**
 * The pictures that the background of a sketch of a frame needs, each with the size
 * that it shows in on a pad of `pixels` device pixels across the frame: those in the
 * frame, each once, as large as the largest of its places.
 */
export function sketchPictures(
  svg: string,
  frame: SketchFrame,
  pixels: number,
): Map<string, number> {
  const scale = pixels / frame.width;
  const wanted = new Map<string, number>();
  for (const picture of drawnPictures(svg)) {
    if (
      picture.x + picture.width < frame.x ||
      picture.y + picture.height < frame.y ||
      picture.x > frame.x + frame.width ||
      picture.y > frame.y + frame.height
    ) {
      continue;
    }
    const size = phonePictureSize(
      Math.max(picture.width, picture.height) * scale,
    );
    wanted.set(
      picture.address,
      Math.max(size, wanted.get(picture.address) ?? 0),
    );
  }
  return wanted;
}

/**
 * An SVG of the canvas whose pictures come with their data, as a data URL of `urls`
 * by their addresses, for an SVG drawn as a picture, which loads nothing of its own:
 * a picture whose data didn't come stays as it was.
 */
export function withPictureData(
  svg: string,
  urls: ReadonlyMap<string, string>,
): string {
  return svg.replace(CANVAS_PICTURE, (whole, address: string) => {
    const url = urls.get(address);
    return url === undefined ? whole : `href="${url}"`;
  });
}

/** The plate, counted from 0, that a plate of the canvas is, as a frame of the sketch. */
export function plateFrame(canvas: PhoneCanvas, at: number): SketchFrame {
  const [x, y] = plateCorner(canvas, at);
  const { width, height } = canvas.sizes?.[at] ?? canvas;
  return { x, y, width, height };
}

/** The plate that the photo of the bed lies under, counted from 0, by its middle; the first without a photo. */
export function photoPlate(canvas: PhoneCanvas): number {
  const { photo } = canvas;
  return photo
    ? plateUnder(
        canvas,
        canvas.plates ?? 1,
        photo.x + photo.width / 2,
        photo.y + photo.height / 2,
      )
    : 0;
}

/** The plate that the middle of the view shows, counted from 0, which a sketch takes first. */
export function plateInView(
  view: View,
  box: { readonly width: number; readonly height: number },
  canvas: PhoneCanvas,
): number {
  return plateUnder(
    canvas,
    canvas.plates ?? 1,
    (box.width / 2 - view.x) / view.scale,
    (box.height / 2 - view.y) / view.scale,
  );
}

/** The canvas as it looks lasered: the picture of the window over the artboard, which a new version loads anew. */
export function lookSvg(canvas: PhoneCanvas, version: number): string {
  const { width, height } = canvas.sizes?.[0] ?? canvas;
  return `<rect class="artboard" width="${width}" height="${height}"/><image class="look" href="/api/look?v=${version}" width="${width}" height="${height}" preserveAspectRatio="none"/>`;
}

/** The viewBox of the SVG that fills a box on the screen, as the view shows the canvas. */
export function viewBoxOf(
  view: View,
  box: { readonly width: number; readonly height: number },
): string {
  const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
  return [
    -view.x / view.scale,
    -view.y / view.scale,
    box.width / view.scale,
    box.height / view.scale,
  ]
    .map(tidy)
    .join(" ");
}

/**
 * The CSS transform that moves a canvas drawn in one view to another, from its corner:
 * as large and as far as the second view shows the drawing that the first one drew.
 */
export function movedBy(from: View, to: View): string {
  const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
  const factor = to.scale / from.scale;
  return `translate(${tidy(to.x - factor * from.x)}px, ${tidy(to.y - factor * from.y)}px) scale(${tidy(factor)})`;
}

/** How much larger or smaller than drawn a canvas shows before it is drawn anew. */
const COARSE = 2;
const BARE = 0.75;

/**
 * Whether two fingers zoomed a canvas so far from the view that it was drawn in that it
 * is drawn anew under them: larger, its lines grow coarse; smaller, the screen around it
 * stays bare. Until then its picture is scaled, which costs no drawing of its paths.
 */
export function drawnTooFar(drawn: View, shown: View): boolean {
  const factor = shown.scale / drawn.scale;
  return factor > COARSE || factor < BARE;
}

/** The view that shows the whole artboard in a box, with its plates beside it, and a margin around. */
export function fitView(
  box: { readonly width: number; readonly height: number },
  artboard: {
    readonly width: number;
    readonly height: number;
    readonly plates?: number;
  },
  margin = 16,
): View {
  const plates = artboard.plates ?? 1;
  const { width, height } = platesSize(artboard, plates);
  // Room above the plates for their names, where there are several.
  const top = plates > 1 ? 16 : 0;
  const scale = clamp(
    Math.min(
      (box.width - 2 * margin) / width,
      (box.height - 2 * margin - top) / height,
    ),
  );
  return {
    scale,
    x: (box.width - width * scale) / 2,
    y: (box.height + top - height * scale) / 2,
  };
}

function clamp(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale || MIN_SCALE));
}

/** The view zoomed by a factor about a spot of the screen, which stays where it is. */
export function zoomView(view: View, at: Spot, factor: number): View {
  const scale = clamp(view.scale * factor);
  const kept = scale / view.scale;
  return {
    scale,
    x: at[0] - (at[0] - view.x) * kept,
    y: at[1] - (at[1] - view.y) * kept,
  };
}

/** The view moved by a distance on the screen. */
export function panView(view: View, from: Spot, to: Spot): View {
  return { ...view, x: view.x + to[0] - from[0], y: view.y + to[1] - from[1] };
}

/**
 * The view as two fingers move it from where they touched: zoomed as far as they
 * spread or pinch, about the middle between them, which follows them.
 */
export function pinchView(
  start: View,
  from: readonly [Spot, Spot],
  to: readonly [Spot, Spot],
): View {
  const apart = (spots: readonly [Spot, Spot]) =>
    Math.hypot(spots[1][0] - spots[0][0], spots[1][1] - spots[0][1]);
  const middle = (spots: readonly [Spot, Spot]): Spot => [
    (spots[0][0] + spots[1][0]) / 2,
    (spots[0][1] + spots[1][1]) / 2,
  ];
  const before = apart(from);
  const zoomed = zoomView(
    start,
    middle(from),
    before > 0 ? apart(to) / before : 1,
  );
  return panView(zoomed, middle(from), middle(to));
}

/**
 * The step of the guided test of the devices as a card, in the words that the app sends
 * in its language: what to do, what to look at, a line for what the user saw, and the
 * answers. Its command runs on the computer, so the card only names it.
 */
export function testCardHtml(step: StepView, text: Text): string {
  const line = (kind: string, words: string) =>
    `<p class="test-line ${kind}">${escapeHtml(words)}</p>`;
  return (
    `<summary>${escapeHtml(step.title)} · ${escapeHtml(text("deviceTest.step", { at: step.at, of: step.of }))} · ${escapeHtml(step.device)}</summary>` +
    (step.warning ? line("test-warning", step.warning) : "") +
    line("test-say", step.say) +
    (step.run
      ? line("test-run", text("deviceTest.onComputer", { command: step.run }))
      : "") +
    (step.look
      ? line("test-look", step.look) +
        `<input class="test-note" type="text" maxlength="500" placeholder="${escapeHtml(text("deviceTest.note"))}" aria-label="${escapeHtml(text("deviceTest.note"))}" autocomplete="off">`
      : "") +
    `<div class="test-answers">${step.answers
      .map(
        ({ answer, label }) =>
          `<button type="button" class="${answer}" data-answer="${answer}">${escapeHtml(label)}</button>`,
      )
      .join("")}</div>`
  );
}

/** The projects of the window as the options of a list, the one worked on chosen, each with a dot while it has changes. */
export function projectsHtml(tabs: PhoneExtras["tabs"]): string {
  return tabs.list
    .map(
      (tab) =>
        `<option value="${tab.id}"${tab.id === tabs.active ? " selected" : ""}>${escapeHtml(tab.dirty ? `${tab.name} •` : tab.name)}</option>`,
    )
    .join("");
}

/** The recipes and the templates as buttons, each kind under its heading; one that asks for something ends with an ellipsis. */
export function shortcutsHtml(
  shortcuts: readonly PhoneShortcut[],
  text: Text,
): string {
  return (["recipe", "template"] as const)
    .map((kind) => {
      const of = shortcuts.filter((each) => each.kind === kind);
      if (of.length === 0) {
        return "";
      }
      const heading = text(
        kind === "recipe" ? "phone.recipes" : "phone.templates",
      );
      return `<li class="group">${escapeHtml(heading)}</li>${of
        .map(
          (each) =>
            `<li><button type="button" data-kind="${kind}" data-shortcut="${escapeHtml(each.id)}">${escapeHtml(each.name)}${each.fields.length > 0 ? "…" : ""}</button></li>`,
        )
        .join("")}`;
    })
    .join("");
}

/** The fields that a recipe or a template asks for, each with its value where it has one. */
export function shortcutFieldsHtml(shortcut: PhoneShortcut): string {
  return shortcut.fields
    .map(
      (field) =>
        `<label class="field"><span>${escapeHtml(field.name)}</span><input data-field="${escapeHtml(field.name)}" value="${escapeHtml(field.value)}" autocomplete="off" enterkeyhint="go"></label>`,
    )
    .join("");
}

/** The six digits that the user typed to pair, without spaces; null for anything else. */
export function typedCode(value: string): string | null {
  const digits = value.replace(/\s/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

/**
 * The tip that puts the page on the home screen: that of an iPhone or an iPad, that
 * of Android, or none where the page runs from the home screen already, where the tip
 * was closed, or on a computer.
 */
export function installHint(phone: {
  readonly agent: string;
  readonly touch: boolean;
  readonly standalone: boolean;
  readonly closed: boolean;
}): "ios" | "android" | null {
  if (phone.standalone || phone.closed) {
    return null;
  }
  // An iPad says it is a Mac, but one with a touch screen.
  if (
    /iPhone|iPad|iPod/.test(phone.agent) ||
    (/Macintosh/.test(phone.agent) && phone.touch)
  ) {
    return "ios";
  }
  return /Android/.test(phone.agent) ? "android" : null;
}

/** The answers that the agent offered to its last message, as buttons; none while it works. */
export function phoneRepliesHtml(chat: PhoneChat): string {
  return chat.working ? "" : repliesHtml(lastReplies(chat.entries));
}

/**
 * Whether the page that the phone kept is older than the one that the app serves, and
 * the phone hasn't loaded that one yet; a page without a build never is.
 */
export function staleBuild(
  own: string,
  served: string,
  loaded: string | null,
): boolean {
  return own !== "" && own !== served && loaded !== served;
}

/**
 * The pictures that the viewer goes through, and the one it shows: the pictures of a
 * slideshow, or one alone.
 */
export interface Viewed {
  readonly keys: readonly string[];
  readonly at: number;
}

/**
 * The name that a picture of the chat is saved by, without its ending: Picture, and the
 * end of its key, which names its content, so that two pictures go by two names.
 */
export function savedPictureName(key: string, text: Text): string {
  return `${text("chat.pictureFile")}-${key.split("-").at(-1)}`;
}

/** The picture before or after the one that the viewer shows, round. */
export function stepViewed(viewed: Viewed, step: number): Viewed {
  const count = viewed.keys.length;
  return { ...viewed, at: (((viewed.at + step) % count) + count) % count };
}

/** The code of the QR code in the fragment of the address, or null for none. */
export function pairCodeOf(hash: string): string | null {
  return /^#([A-Za-z0-9_-]{16,64})$/.exec(hash)?.[1] ?? null;
}

/**
 * The photos that go with the next message, each with a button that takes it off, then
 * a ring for each of the `coming`, which are still being made small.
 */
export function photosHtml(
  names: readonly string[],
  text: Text,
  coming = 0,
): string {
  return (
    names
      .map(
        (name, at) =>
          `<li class="photo-chip"><span class="file-name">${escapeHtml(name)}</span><button type="button" data-drop="${at}" aria-label="${escapeHtml(text("phone.dropPhoto", { name }))}">×</button></li>`,
      )
      .join("") +
    `<li class="photo-coming" role="img" aria-label="${escapeHtml(text("phone.photoComing"))}"></li>`.repeat(
      coming,
    )
  );
}

/** The box of an element of the drawing on the screen, in CSS pixels from the corner of the canvas. */
export interface Box {
  readonly id: string;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** The most objects that a message points at. */
export const MAX_PICKS = 50;

/**
 * The object that a tap points at: the smallest box around the spot, each grown by
 * a few pixels, as a line is thin to hit with a finger; null for none.
 */
export function pickAt(
  boxes: readonly Box[],
  spot: Spot,
  slack = 10,
): string | null {
  let best: Box | null = null;
  for (const box of boxes) {
    const inside =
      spot[0] >= box.left - slack &&
      spot[0] <= box.left + box.width + slack &&
      spot[1] >= box.top - slack &&
      spot[1] <= box.top + box.height + slack;
    if (
      inside &&
      (!best || box.width * box.height < best.width * best.height)
    ) {
      best = box;
    }
  }
  return best?.id ?? null;
}

/** The objects pointed at, with one more, or without it where it was already. */
export function toggled(
  picked: readonly string[],
  id: string,
): readonly string[] {
  return picked.includes(id)
    ? picked.filter((each) => each !== id)
    : [...picked, id].slice(-MAX_PICKS);
}

/** The frames around the objects pointed at, in mm, as the view shows their boxes on the screen. */
export function picksSvg(boxes: readonly Box[], view: View): string {
  const mm = (value: number) => Math.round(value * 100) / 100;
  return boxes
    .map(
      (box) =>
        `<rect class="pick" x="${mm((box.left - view.x) / view.scale)}" y="${mm((box.top - view.y) / view.scale)}" width="${mm(box.width / view.scale)}" height="${mm(box.height / view.scale)}"/>`,
    )
    .join("");
}

/** The size of what the phone points at, as the inspector of the window says it of a selection. */
export function pickSizeText(size: PhoneSize, text: Text): string {
  const mm = (value: number) => numberText(text, Math.round(value * 100) / 100);
  const sides = { width: mm(size.width), height: mm(size.height) };
  if (size.gap === undefined) {
    return text("inspector.size", sides);
  }
  return size.gap === 0
    ? text("inspector.sizeOverlap", sides)
    : text("inspector.sizeApart", { ...sides, gap: mm(size.gap) });
}

/** The objects that go with the next message, each with a button that takes it off. */
export function objectChipsHtml(
  objects: readonly { readonly id: string; readonly name: string }[],
  text: Text,
): string {
  return objects
    .map(
      (object) =>
        `<li class="photo-chip object-chip"><span class="file-name">${escapeHtml(object.name)}</span><button type="button" data-unpick="${escapeHtml(object.id)}" aria-label="${escapeHtml(text("phone.dropPhoto", { name: object.name }))}">×</button></li>`,
    )
    .join("");
}

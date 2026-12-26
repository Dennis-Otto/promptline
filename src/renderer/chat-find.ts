/**
 * Finding in the chat, and the pictures and PDFs that it made in one place. A search
 * finds its words in the text of the messages, across the pieces of text that the
 * marks of a message cut it into, without regard to case; the chat jumps from one place
 * to the next. The sheet of the pictures and PDFs shows each as a tile, the newest
 * first: a picture large on a click, to download or to find in the chat, a PDF to
 * open, to download, or to find in the chat. The PDFs of one name, as the guides that
 * the chat made again, show as one, the newest with when it was made, the older ones
 * under it to open where the user unfolds them.
 */

import { Download, FileText } from "lucide";
import type { Text } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { fileLine, iconOfSize } from "./page.ts";

/** A place in the text of a message: the piece of text, and where in it. */
export interface TextPoint {
  readonly part: number;
  readonly offset: number;
}

/** A place where a search found its words, from its start to its end. */
export interface Found {
  readonly start: TextPoint;
  readonly end: TextPoint;
}

/**
 * A text without regard to case, as long as it was, so that a place in it is the same
 * place in the text: a letter whose small form is longer, such as İ, stays as it is.
 */
export function foldCase(text: string): string {
  // At once where no letter's small form is longer, and without Σ, whose small form
  // the whole text gives by its place: as each letter alone, but many times faster.
  const small = text.toLowerCase();
  if (small.length === text.length && !text.includes("Σ")) {
    return small;
  }
  return Array.from(text, (letter) => {
    const small = letter.toLowerCase();
    return small.length === letter.length ? small : letter;
  }).join("");
}

/** The words of a search as it looks for them: without regard to case, nor spaces around. */
export function searchWords(query: string): string {
  return foldCase(query.trim());
}

/**
 * Each place where the words of a search are in the text that the pieces make
 * together, in their order and without regard to case; none for words of only spaces.
 * `folded` is that text already without regard to case, where the search kept it.
 */
export function findIn(
  parts: readonly string[],
  query: string,
  folded?: string,
): Found[] {
  const words = searchWords(query);
  if (!words) {
    return [];
  }
  const whole = folded ?? foldCase(parts.join(""));
  // Where each piece starts in the whole.
  const starts: number[] = [];
  let length = 0;
  for (const part of parts) {
    starts.push(length);
    length += part.length;
  }
  // The piece that holds a place: the one that goes on past it for a start, the one
  // that reaches it for an end, so that neither lies in an empty piece or at a seam.
  const pointAt = (offset: number, end: boolean): TextPoint => {
    const part = parts.findIndex((piece, each) => {
      const from = starts[each] as number;
      const to = from + piece.length;
      return end
        ? from < offset && offset <= to
        : from <= offset && offset < to;
    });
    return { part, offset: offset - (starts[part] as number) };
  };
  const found: Found[] = [];
  let at = whole.indexOf(words);
  while (at >= 0) {
    found.push({
      start: pointAt(at, false),
      end: pointAt(at + words.length, true),
    });
    at = whole.indexOf(words, at + words.length);
  }
  return found;
}

/**
 * How many places of the words a text holds, as findIn finds them, one after another:
 * the text and the words both without regard to case already.
 */
export function countIn(whole: string, words: string): number {
  let count = 0;
  if (words) {
    for (
      let at = whole.indexOf(words);
      at >= 0;
      at = whole.indexOf(words, at + words.length)
    ) {
      count += 1;
    }
  }
  return count;
}

/**
 * HTML of the chat without the data of its pictures, for the search, which reads only
 * its text: the chat of a large project holds 54 MB of it, which the page would parse.
 * A quote in text is escaped, so only the values of attributes go.
 */
export function withoutPictureData(html: string): string {
  return html.replace(/"data:[^"]*"/g, '""');
}

/** What the field of the search says of what it found: which of how many, or none. */
export function foundText(at: number, count: number, text: Text): string {
  return count === 0
    ? text("chat.findNone")
    : text("chat.findCount", { at: at + 1, count });
}

/** A picture or a file that the chat made, as the sheet of the chat shows it. */
export type ChatMedia =
  | {
      readonly kind: "picture";
      /** Its file, which the main process reads whole; empty for one that has none. */
      readonly file: string;
      /** A picture to show at once: small, or whole where the chat has it. */
      readonly src: string;
    }
  | {
      readonly kind: "file";
      readonly file: string;
      readonly name: string;
      /** Its size in bytes. */
      readonly size: number;
      /** When it was made, in milliseconds since 1970; null where the chat doesn't know. */
      readonly made: number | null;
    };

/** Whether a file of the chat is a PDF, which opens in the program of the system. */
export function isPdf(name: string): boolean {
  return /\.pdf$/i.test(name);
}

/** The name of a picture of the chat, as it is saved: its file's own, else Picture. */
export function pictureName(file: string, text: Text): string {
  return file.split(/[\\/]/).pop() || `${text("chat.pictureFile")}.png`;
}

const DOWNLOAD = iconOfSize(Download, 14);

/**
 * The files of the chat by their names, each name once where it comes first, the newest
 * first as the list has them: each with its place in the list, its newest first.
 */
export function fileVersions(
  items: readonly ChatMedia[],
): { readonly at: number; readonly item: ChatMedia & { kind: "file" } }[][] {
  const named = new Map<
    string,
    { readonly at: number; readonly item: ChatMedia & { kind: "file" } }[]
  >();
  items.forEach((item, at) => {
    if (item.kind === "file") {
      const versions = named.get(item.name) ?? [];
      versions.push({ at, item });
      named.set(item.name, versions);
    }
  });
  return [...named.values()];
}

/**
 * The tiles of the pictures and PDFs of the chat, each by its place in the list: the
 * pictures in a grid, then the files in a list, each with its button to download,
 * the older ones of a name folded under its newest; a word that the chat made none yet
 * where it made none.
 */
export function mediaHtml(items: readonly ChatMedia[], text: Text): string {
  if (items.length === 0) {
    return `<p class="media-none">${escapeHtml(text("chat.mediaNone"))}</p>`;
  }
  const download = escapeHtml(text("chat.download"));
  const pictures = items.flatMap((item, at) =>
    item.kind === "picture"
      ? [
          `<li class="media-tile" data-media="${at}"><button type="button" class="media-view" aria-label="${escapeHtml(text("chat.mediaShow", { number: at + 1 }))}"><img src="${escapeHtml(item.src)}" alt="" loading="lazy"></button><button type="button" class="media-download" data-media-download="${at}" title="${download}" aria-label="${download}">${DOWNLOAD}</button></li>`,
        ]
      : [],
  );
  const fileHtml = (at: number, item: ChatMedia & { kind: "file" }) =>
    `<li class="media-file" data-media="${at}"><button type="button" class="media-view"><span class="media-kind" aria-hidden="true">${iconOfSize(FileText, 18)}</span><span class="media-name">${escapeHtml(item.name)}</span><small class="media-size">${escapeHtml(fileLine({ name: item.name, size: item.size, ...(item.made === null ? {} : { made: item.made }) }, text))}</small></button><button type="button" class="media-file-download" data-media-download="${at}" title="${download}" aria-label="${download}">${DOWNLOAD}</button></li>`;
  const files = fileVersions(items).map(([newest, ...older]) => {
    const { at, item } = newest as (typeof older)[number];
    const fold =
      older.length === 0
        ? ""
        : `<li class="media-older"><details><summary>${escapeHtml(older.length === 1 ? text("chat.mediaOlderOne") : text("chat.mediaOlder", { count: older.length }))}</summary><ul class="media-files">${older.map((each) => fileHtml(each.at, each.item)).join("")}</ul></details></li>`;
    return fileHtml(at, item) + fold;
  });
  return (
    (pictures.length > 0
      ? `<h3 class="media-heading">${escapeHtml(text("chat.mediaPictures", { count: pictures.length }))}</h3><ul class="media-grid">${pictures.join("")}</ul>`
      : "") +
    (files.length > 0
      ? `<h3 class="media-heading">${escapeHtml(text("chat.mediaFiles", { count: files.length }))}</h3><ul class="media-files">${files.join("")}</ul>`
      : "")
  );
}

/**
 * One picture of the chat large, with arrows to the others where there are more: back
 * to all of them, to find it in the chat, to draw a sketch on it, and to download it.
 */
export function mediaViewHtml(
  src: string,
  at: number,
  count: number,
  text: Text,
): string {
  const arrows =
    count > 1
      ? `<button type="button" class="media-step" data-media-step="-1" aria-label="${escapeHtml(text("chat.slidePrevious"))}">‹</button><button type="button" class="media-step next" data-media-step="1" aria-label="${escapeHtml(text("chat.slideNext"))}">›</button><span class="media-count">${at + 1} / ${count}</span>`
      : "";
  return (
    `<div class="media-stage"><img class="media-big" src="${escapeHtml(src)}" alt="${escapeHtml(text("chat.picture", { number: at + 1, count }))}">${arrows}</div>` +
    `<div class="media-actions"><button type="button" class="media-act" data-media-act="all">${escapeHtml(text("chat.mediaAll"))}</button><button type="button" class="media-act" data-media-act="find">${escapeHtml(text("chat.showInChat"))}</button><button type="button" class="media-act" data-media-act="draw">${escapeHtml(text("chat.drawOn"))}</button><button type="button" class="media-act" data-media-act="vector">${escapeHtml(text("quick.vector"))}</button><button type="button" class="media-act primary" data-media-act="download">${DOWNLOAD}${escapeHtml(text("chat.download"))}</button></div>`
  );
}

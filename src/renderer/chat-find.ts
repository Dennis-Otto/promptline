/**
 * Finding in the chat, and the pictures and PDFs that it made in one place. A search
 * finds its words in the text of the messages, across the pieces of text that the
 * marks of a message cut it into, without regard to case; the chat jumps from one place
 * to the next. The sheet of the pictures and PDFs shows each as a tile, the newest
 * first: a picture large on a click, to download or to find in the chat, a PDF to
 * open, to download, or to find in the chat.
 */

import { Download, FileText } from "lucide";
import type { Text } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconOfSize } from "./page.ts";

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
  return Array.from(text, (letter) => {
    const small = letter.toLowerCase();
    return small.length === letter.length ? small : letter;
  }).join("");
}

/**
 * Each place where the words of a search are in the text that the pieces make
 * together, in their order and without regard to case; none for words of only spaces.
 */
export function findIn(parts: readonly string[], query: string): Found[] {
  const words = foldCase(query.trim());
  if (!words) {
    return [];
  }
  const whole = foldCase(parts.join(""));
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
      /** Its size, as the chat says it. */
      readonly size: string;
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
 * The tiles of the pictures and PDFs of the chat, each by its place in the list: the
 * pictures in a grid, then the files in a list, each with its button to download;
 * a word that the chat made none yet where it made none.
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
  const files = items.flatMap((item, at) =>
    item.kind === "file"
      ? [
          `<li class="media-file" data-media="${at}"><button type="button" class="media-view"><span class="media-kind" aria-hidden="true">${iconOfSize(FileText, 18)}</span><span class="media-name">${escapeHtml(item.name)}</span><small class="media-size">${escapeHtml(item.size)}</small></button><button type="button" class="media-file-download" data-media-download="${at}" title="${download}" aria-label="${download}">${DOWNLOAD}</button></li>`,
        ]
      : [],
  );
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
 * to all of them, to find it in the chat, and to download it.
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
    `<div class="media-actions"><button type="button" class="media-act" data-media-act="all">${escapeHtml(text("chat.mediaAll"))}</button><button type="button" class="media-act" data-media-act="find">${escapeHtml(text("chat.showInChat"))}</button><button type="button" class="media-act primary" data-media-act="download">${DOWNLOAD}${escapeHtml(text("chat.download"))}</button></div>`
  );
}

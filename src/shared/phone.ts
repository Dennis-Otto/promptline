/**
 * Promptline on the phone, as docs/phone.md describes: the app serves a page in the
 * home network that the browser of a paired phone opens, with the chat, which steers
 * the agent as the window does, and the canvas, live. What the main process, the
 * page of the phone and the window share is here: what the phone sees, and the
 * address that the QR code of the window holds.
 */
import type { ChatEntry, ChatLog } from "./chat-log.ts";
import type { Document } from "./document/model.ts";
import { documentSvg } from "./document/svg.ts";
import type { Locale } from "./i18n.ts";

/** The port that a phone reaches Promptline at, unless another program has it already. */
export const PHONE_PORT = 47323;

/** How long the code of a QR code pairs a phone, in ms. */
export const PAIR_TIME = 10 * 60_000;

/** The most entries of the chat that the phone gets, the newest. */
export const PHONE_ENTRIES = 200;

/** A phone that the user paired, without the key that its browser keeps. */
export interface PairedPhone {
  readonly id: string;
  /** Its kind and browser, such as "iPhone · Safari". */
  readonly name: string;
  /** When it was paired, and when it last asked for anything, as ISO times. */
  readonly created: string;
  readonly lastUsed?: string;
}

/** What the sheet of the window shows: whether the phone may reach the app, where, and who. */
export interface PhoneStatus {
  readonly on: boolean;
  /** The port that the server listens at; null while it is off. */
  readonly port: number | null;
  /** The addresses of this computer in the home network, the likeliest first. */
  readonly addresses: readonly string[];
  /** The code that pairs one more phone, and when it ends, in ms since 1970; null while off. */
  readonly code: string | null;
  /** The six digits that pair a phone where they are typed, as the code does; null while off. */
  readonly short: string | null;
  readonly expires: number | null;
  readonly phones: readonly PairedPhone[];
  /** How many phones have the page open now. */
  readonly connected: number;
  /** Why the server didn't start, such as a port that another program holds. */
  readonly problem: string | null;
}

/** The canvas as the phone draws it: the artboard in mm, the drawing, and the photo of the bed under it. */
export interface PhoneCanvas {
  readonly width: number;
  readonly height: number;
  /** The inside of an SVG of the drawing in mm, its hidden layers left out. */
  readonly svg: string;
  /** The photo of the bed where the canvas shows it, which the phone loads once by its key. */
  readonly photo: {
    readonly key: string;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  } | null;
}

/** The chat as the phone shows it: its entries, a picture without its data, and whether the agent works. */
export interface PhoneChat {
  readonly entries: readonly ChatEntry[];
  readonly working: boolean;
}

/** All that the phone shows, which the server sends in parts as they change. */
export interface PhoneState {
  readonly locale: Locale;
  readonly chat: PhoneChat;
  readonly canvas: PhoneCanvas;
}

/** A photo or a file that the phone sends with a message. */
export interface PhoneFile {
  readonly name: string;
  readonly data: Uint8Array;
}

/** The key of a photo of the bed, which changes with each new photo. */
export function photoKey(src: string, taken: string): string {
  let hash = 2166136261;
  for (let at = 0; at < src.length; at += 997) {
    hash = Math.imul(hash ^ src.charCodeAt(at), 16777619) >>> 0;
  }
  return `${taken.replace(/[^0-9A-Za-z]/g, "")}-${src.length}-${hash.toString(36)}`;
}

/** The canvas of a document for the phone. */
export function phoneCanvas(document: Document): PhoneCanvas {
  const { width, height } = document.artboard;
  const { svg } = documentSvg(document);
  const inside = svg.slice(
    svg.indexOf(">", svg.indexOf("<svg")) + 1,
    svg.lastIndexOf("</svg>"),
  );
  const photo = document.bed?.shown !== false ? document.bed?.photo : undefined;
  return {
    width,
    height,
    svg: inside.trim(),
    photo: photo
      ? {
          key: photoKey(photo.src, photo.taken),
          x: photo.x,
          y: photo.y,
          width: photo.width,
          height: photo.height,
        }
      : null,
  };
}

/** The chat for the phone: the newest entries, each picture without its data, which only the window shows. */
export function phoneChat(log: ChatLog, working: boolean): PhoneChat {
  return {
    entries: log.entries
      .slice(-PHONE_ENTRIES)
      .map((entry) =>
        entry.type === "picture" ? { type: "picture", src: "" } : entry,
      ),
    working,
  };
}

/** The address that the QR code holds: the page, with the code in its fragment, which the browser never sends. */
export function pairAddress(
  address: string,
  port: number,
  code: string,
): string {
  return `http://${address}:${port}/#${code}`;
}

/**
 * The server of the phone: the page of the phone and what it asks, in the home network
 * only, as guard.ts keeps it. A phone pairs by the code of the QR code of the window,
 * then its browser holds a key in a cookie; with it, the page gets the chat and the
 * canvas as server-sent events, the chat first and each part as it changes, and the
 * pictures of the chat and of the canvas by their keys, those of the canvas small
 * (canvas-pictures.ts), and sends a message to the chat, with photos, stops the agent, and
 * undoes or redoes a step. A paired phone may hand its pairing to Safari by a link
 * that holds once, as the app on the home screen of an iPhone does for picture-in-
 * picture: the link opens the page, which takes the code by a request of its own.
 */
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { createServer as createSecureServer } from "node:https";
import type { AddressInfo, Server } from "node:net";
import { promisify } from "node:util";
import { gzip, gzipSync } from "node:zlib";
import { type ChatLog, pictureKeyOf } from "../../shared/chat-log.ts";
import {
  MAX_NOTE,
  STEP_ANSWERS,
  type StepAnswer,
} from "../../shared/device-tests.ts";
import type { Document } from "../../shared/document/model.ts";
import type { Locale } from "../../shared/i18n.ts";
import {
  canvasChange,
  type PairedPhone,
  PHONE_FILES,
  type PhoneActed,
  type PhoneAction,
  type PhoneCanvas,
  type PhoneExtras,
  type PhoneFile,
  type PhoneJobTime,
  type PhoneState,
  type PhoneWaiting,
  phoneCanvas,
  phoneChat,
  phoneChatChange,
  phoneGuide,
  phoneMedia,
  phoneOlder,
  phonePictureSize,
  photoKey,
  writingChange,
} from "../../shared/phone.ts";
import { isPictureStyle } from "../../shared/picture-styles.ts";
import { sketchNoteOf } from "../../shared/sketch.ts";
import type { SolidModel } from "../../shared/solid/model.ts";
import { pictureType } from "../chat-pictures.ts";
import { listenAt } from "../free-port.ts";
import type { ReadGuide } from "../guide-pdf.ts";
import { MAX_REGION_PROMPT } from "../region-job.ts";
import {
  bytesOf,
  canvasPictureOf,
  PhonePictures,
  type PhoneShrink,
} from "./canvas-pictures.ts";
import type { PhoneCertificate } from "./certificate.ts";
import {
  COOKIE,
  cookieOf,
  hostAllowed,
  ownOrigin,
  phoneName,
  privateAddress,
  sentAsJson,
} from "./guard.ts";
import { type PhoneLive, serveLive } from "./live.ts";
import type { PairedPhones } from "./phones.ts";
import { sizeOfPicked } from "./size.ts";

/** The files of the page, by the path that the phone asks for. */
export const ASSETS: Readonly<Record<string, string>> = {
  "/": "phone.html",
  "/phone.js": "phone.js",
  "/phone.css": "phone.css",
  // The 3D view, which the page loads only when it opens, and its worker that makes the
  // meshes of the parts: docs/phone.md.
  "/model3d.js": "model3d.js",
  "/mesher.js": "mesher.js",
  // What puts the page on the home screen of a phone, as an app of its own.
  "/manifest.webmanifest": "manifest.webmanifest",
  "/icon.svg": "icon.svg",
  "/apple-touch-icon.png": "icon-180.png",
  "/icon-192.png": "icon-192.png",
  "/icon-512.png": "icon-512.png",
};
const TYPES: Readonly<Record<string, string>> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  webmanifest: "application/manifest+json; charset=utf-8",
  svg: "image/svg+xml; charset=utf-8",
  png: "image/png",
};
/**
 * The page runs only its own script, and shows nothing of elsewhere; its live video
 * plays from the page's own address or, with Media Source Extensions, from a blob.
 */
const PAGE_HEADERS = {
  "content-security-policy":
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};
/** How long the phone keeps the page, its script and its style: a year. */
const KEPT = 365 * 24 * 60 * 60;
/** What the answers about a link to Safari send besides: no page they lead to learns of it. */
const NO_REFERRER = { "referrer-policy": "no-referrer" };

/** The cookie that holds the key of a phone, for a year, sent only by the page's own requests. */
function cookieFor(key: string): string {
  return `${COOKIE}=${key}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`;
}

/**
 * The build of the page: a short hash of its page, its script and its style. The page
 * asks for its script and its style by it, so that the phone keeps them; the page that
 * the phone kept learns from the first message whether the app has a newer one.
 */
export function pageBuild(asset: (name: string) => Uint8Array | null): string {
  const hash = createHash("sha256");
  for (const name of [
    "phone.html",
    "phone.js",
    "phone.css",
    "model3d.js",
    "mesher.js",
  ]) {
    hash.update(asset(name) ?? new Uint8Array());
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 12);
}

/** The page of the phone with its build: in a meta, and in the address of its script and its style. */
export function builtPage(html: string, build: string): string {
  return html
    .replace(
      '<meta charset="utf-8" />',
      `<meta charset="utf-8" /><meta name="promptline-build" content="${build}" />`,
    )
    .replace('src="/phone.js"', `src="/phone.js?v=${build}"`)
    .replace('href="/phone.css"', `href="/phone.css?v=${build}"`);
}

/**
 * How long the phone keeps a file of the page. The page itself a year, so that the
 * page on the home screen opens while Promptline is off, and says so: a phone only
 * keeps the files of a page in the home network, which has no HTTPS, by the cache of
 * its browser. Its script and its style a year as they are, by the build in their
 * address; anything else, as an icon, the phone asks for again each time.
 */
export function keptFor(
  file: string,
  asked: string | null,
  build: string,
): string {
  if (file === "phone.html") {
    return `private, max-age=${KEPT}`;
  }
  return asked === build ? `private, max-age=${KEPT}, immutable` : "no-cache";
}

/** The largest message with its photos, in bytes of JSON. */
export const MAX_BODY = 40 * 1024 * 1024;

/** The most bytes of what the phone asks besides a message, with the mask of a region. */
export const MAX_ACT = 2 * 1024 * 1024;

/** The longest mask of a region in base64 that the phone sends. */
export const MAX_MASK_TEXT = MAX_ACT - 8 * 1024;
/** The longest message, and the most files with it. */
export const MAX_PROMPT = 20_000;
export const MAX_FILES = PHONE_FILES;
/** The most objects of the drawing that a message points at, and the longest id. */
export const MAX_OBJECTS = 50;
const MAX_ID = 100;
/** How often a page that listens hears from the server, so that no proxy or phone drops it, in ms. */
export const HEARTBEAT = 25_000;
/**
 * How long the server gathers what changes after it heard of a change, before it sends
 * it, in ms: a few frames, so that the words of an agent come along as it writes them,
 * and a burst of changes goes as one message.
 */
export const GATHER = 50;
/** How soon a browser tries again where the stream broke off, as a phone that woke up: in ms. */
export const RETRY = 1000;

/**
 * How much may wait for a page that takes nothing, as that of a phone asleep, before its
 * stream ends, in bytes: several canvases of a large drawing. The browser listens anew
 * once the phone wakes, and gets the chat and the canvas as they are then.
 */
export const WAITING = 32 * 1024 * 1024;

/** The heartbeat as the page hears it, an event named beat. */
export const BEAT = ": still here\nevent: beat\ndata: 1\n\n";
/** How many ports after the first the server tries, where another program has one. */
export const PORT_TRIES = 10;

export interface PhoneOptions {
  readonly phones: PairedPhones;
  /** Where the server listens: 0.0.0.0 for every network of the computer. */
  readonly host: string;
  /** The first port it tries, such as PHONE_PORT; 0 takes a free one. */
  readonly port: number;
  /** The bytes of a file of the page, such as phone.js; null for one that is missing. */
  readonly asset: (name: string) => Uint8Array | null;
  readonly document: () => Document;
  /** Whether the window shows the photo of the bed, which the phone follows; shown without it. */
  readonly photoShown?: () => boolean;
  /**
   * The chat, whether the agent works, and the messages that wait for its next step;
   * with a number that changes as another chat takes its place, as of another tab.
   */
  readonly chat: () => {
    readonly log: ChatLog;
    readonly working: boolean;
    readonly waiting?: readonly PhoneWaiting[];
    readonly epoch?: number;
    /** The words that the agent writes now, as they stream, before their entry comes; "" for none. */
    readonly writing?: string;
  };
  readonly locale: () => Locale;
  /** The photo of the bed by its key, as the canvas of the phone asks for it. */
  readonly photo: (
    key: string,
  ) => { readonly type: string; readonly data: Uint8Array } | null;
  /** The bytes of a file that the chat offers, such as a guide as a PDF; null for one that is gone. */
  readonly file: (file: string) => Uint8Array | null;
  /**
   * An assembly guide of the chat by the file of its PDF, with its pictures, which the
   * phone shows step by step; null where it is gone. Without it, the phone shows none.
   */
  readonly guide?: ((file: string) => ReadGuide | null) | undefined;
  /** A picture of the chat by its key, whole or small, as the chat of the phone asks for it. */
  readonly picture: (
    key: string,
    small: boolean,
  ) => { readonly type: string; readonly data: Uint8Array } | null;
  /**
   * A message of the phone to the chat, with the objects that it points at, which the
   * window sends as its own; false where no window is there to send it.
   */
  readonly prompt: (
    prompt: string,
    files: readonly PhoneFile[],
    objects: readonly string[],
  ) => boolean;
  readonly stop: () => void;
  readonly undo: () => void;
  readonly redo: () => void;
  /** What the phone may do besides, as it changes. */
  readonly extras: () => PhoneExtras;
  /** Does what the phone asks besides a message. */
  readonly act: (action: PhoneAction) => Promise<PhoneActed> | PhoneActed;
  /** The drawing before the steps of the last turn of the agent; null where there is no turn. */
  readonly before: () => Document | null;
  /** The drawing as it looks lasered in its material, as a PNG; null where the window draws none. */
  readonly look: () => Promise<Uint8Array | null>;
  /** How long the laser runs the plate that the window shows; null where no laser does. */
  readonly time?: (() => Promise<PhoneJobTime | null>) | undefined;
  /** The design as a 3D model, which the 3D view of the phone turns. */
  readonly model: () => SolidModel;
  /**
   * Makes a picture of the canvas or the photo of the bed small for the phone, as the
   * codec of Electron does (phoneShrinker); without it, each goes as it is.
   */
  readonly shrink?: PhoneShrink | undefined;
  /** The X1's live video for the phones; none where there is no X1. */
  readonly live?: PhoneLive | undefined;
  /**
   * The certificate of the HTTPS bridge, which sends Safari on from an x-safari-https
   * link to the page over HTTP, on the next free port; none without it.
   */
  readonly certificate?: PhoneCertificate | undefined;
  /** Called as a phone pairs, opens the page or closes it, so that the window shows it. */
  readonly changed?: () => void;
  /**
   * How often the server looks for changes while a phone listens, in ms, besides at
   * once where the app tells it of a change (RunningPhone.changed).
   */
  readonly every?: number;
  /** How long it gathers changes that the app told it of before it sends them, in ms. */
  readonly gather?: number;
  /** How much may wait for a page that takes nothing before its stream ends, in bytes. */
  readonly most?: number;
  /** How long a page that listens hears nothing before the server says it is still there, in ms. */
  readonly heartbeat?: number;
}

export interface RunningPhone {
  readonly port: number;
  /** The port of the HTTPS bridge; null without one. */
  readonly securePort: number | null;
  /** How many pages of phones listen now. */
  connected(): number;
  /** The phones whose page listens now, by their ids, each once. */
  open(): string[];
  /** Whether a page that listens is in front on its phone, as it last said. */
  watching(): boolean;
  /** Ends the pages of a phone that was taken off the list. */
  drop(id: string): void;
  /**
   * Tells the server that the chat or the drawing changed: what changed goes to the
   * phones a moment later (GATHER), not at the next look.
   */
  changed(): void;
  close(): Promise<void>;
}

/** A body larger than the server takes. */
class TooLarge extends Error {}

/**
 * The body of a request as JSON, at most `limit` bytes; null for none. A body too large
 * leaves its request open, so that the answer that says so still reaches the phone: the
 * request ended with it, and its connection before the answer was through.
 */
async function bodyOf(
  request: IncomingMessage,
  limit: number,
): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += (chunk as Buffer).length;
    if (size > limit) {
      throw new TooLarge();
    }
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : null;
}

function answer(
  response: ServerResponse,
  status: number,
  body: unknown = null,
  headers: Record<string, string> = {},
): void {
  response
    .writeHead(status, {
      "content-type": "application/json",
      "cache-control": "no-store",
      ...headers,
    })
    .end(body === null ? undefined : JSON.stringify(body));
}

/** The ending of the name of a picture that the phone saves, by its type. */
const PICTURE_ENDINGS: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};

/** The longest name, without its ending, that a picture saved by the phone takes. */
const MAX_SAVED_NAME = 100;

/**
 * A picture that the phone asks for by its key, which names its content: the phone
 * keeps it a year. One that the phone saves comes by `save`, the name it goes by,
 * with the ending of its kind. None found is a 404.
 */
function picture(
  response: ServerResponse,
  found: { readonly type: string; readonly data: Uint8Array } | null,
  error: string,
  save: string | null = null,
): void {
  if (!found) {
    answer(response, 404, { error });
    return;
  }
  const ending = PICTURE_ENDINGS[found.type];
  response
    .writeHead(200, {
      "content-type": found.type,
      "cache-control": "private, max-age=31536000, immutable",
      ...(save
        ? {
            "content-disposition": dispositionOf(
              `${save.slice(0, MAX_SAVED_NAME)}${ending ? `.${ending}` : ""}`,
              false,
            ),
          }
        : {}),
    })
    .end(found.data);
}

/** A message of the phone, its files decoded; null for one that is no message. */
export function messageOf(
  raw: unknown,
): { prompt: string; files: PhoneFile[]; objects: string[] } | null {
  const body = raw as {
    prompt?: unknown;
    files?: unknown;
    objects?: unknown;
  } | null;
  const files = body?.files ?? [];
  const objects = body?.objects ?? [];
  if (
    typeof body?.prompt !== "string" ||
    body.prompt.length > MAX_PROMPT ||
    !Array.isArray(files) ||
    files.length > MAX_FILES ||
    !Array.isArray(objects) ||
    objects.length > MAX_OBJECTS ||
    !objects.every(
      (id) => typeof id === "string" && id.length > 0 && id.length <= MAX_ID,
    )
  ) {
    return null;
  }
  const decoded: PhoneFile[] = [];
  for (const file of files as {
    name?: unknown;
    data?: unknown;
    sketch?: unknown;
  }[]) {
    // A sketch drawn on the phone comes with the part of the artboard it lies over.
    const sketch =
      file?.sketch === undefined ? undefined : sketchNoteOf(file.sketch);
    if (
      typeof file?.name !== "string" ||
      typeof file.data !== "string" ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(file.data) ||
      sketch === null
    ) {
      return null;
    }
    decoded.push({
      // Only the last part of a path, and no characters that a file system refuses.
      name:
        (file.name.split(/[\\/]/).pop() as string)
          .replace(/[<>:"|?*\p{Cc}]/gu, "_")
          .slice(0, 120) || "photo.jpg",
      data: new Uint8Array(Buffer.from(file.data, "base64")),
      ...(sketch ? { sketch } : {}),
    });
  }
  const prompt = body.prompt.trim();
  return prompt || decoded.length > 0
    ? { prompt, files: decoded, objects: [...new Set(objects as string[])] }
    : null;
}

/** How many messages the server knows again, the newest. */
const KNOWN_MESSAGES = 100;

/**
 * The id that a page gives each message, the same for one that it sends again because
 * no answer came; null for a message without one, as of an older page.
 */
export function messageIdOf(raw: unknown): string | null {
  const id = (raw as { id?: unknown } | null)?.id;
  return typeof id === "string" && /^[\w-]{8,64}$/.test(id) ? id : null;
}

/** What the phone asks besides a message; null for anything else. */
export function actionOf(raw: unknown): PhoneAction | null {
  const body = raw as { type?: unknown } | null;
  switch (body?.type) {
    case "keep":
    case "bed-photo":
      return { type: body.type };
    case "undo-answer":
    case "redo-answer": {
      const { turn, all } = raw as { turn?: unknown; all?: unknown };
      if (typeof turn !== "string" || !/^[\w-]{1,100}$/.test(turn)) {
        return null;
      }
      return body.type === "undo-answer"
        ? { type: "undo-answer", turn, all: all === true }
        : { type: "redo-answer", turn };
    }
    case "tab": {
      const id = (raw as { id?: unknown }).id;
      return Number.isInteger(id) ? { type: "tab", id: id as number } : null;
    }
    case "run":
      return runOf(raw as Record<string, unknown>);
    case "choose": {
      const key = pictureKeyOf((raw as { key?: unknown }).key);
      return key === null ? null : { type: "choose", key };
    }
    case "cancel-pictures": {
      const id = (raw as { id?: unknown }).id;
      return typeof id === "string" && /^pictures-[0-9]{1,9}$/.test(id)
        ? { type: "cancel-pictures", id }
        : null;
    }
    case "picture-style": {
      const { style, clear } = raw as { style?: unknown; clear?: unknown };
      return (style === "" || isPictureStyle(style)) &&
        typeof clear === "boolean"
        ? { type: "picture-style", style, clear }
        : null;
    }
    case "style-reference": {
      const { use, remove, key } = raw as {
        use?: unknown;
        remove?: unknown;
        key?: unknown;
      };
      const picture = key === undefined ? null : pictureKeyOf(key);
      return remove === true
        ? { type: "style-reference", remove: true }
        : typeof use === "boolean"
          ? { type: "style-reference", use }
          : picture !== null
            ? { type: "style-reference", key: picture }
            : null;
    }
    case "region-edit": {
      const { key, mask, prompt } = raw as {
        key?: unknown;
        mask?: unknown;
        prompt?: unknown;
      };
      const picture = pictureKeyOf(key);
      return picture !== null &&
        typeof mask === "string" &&
        mask.length > 0 &&
        mask.length <= MAX_MASK_TEXT &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(mask) &&
        typeof prompt === "string" &&
        prompt.trim().length > 0 &&
        prompt.length <= MAX_REGION_PROMPT
        ? { type: "region-edit", key: picture, mask, prompt: prompt.trim() }
        : null;
    }
    case "device-test": {
      const { test, at, answer, note } = raw as Record<string, unknown>;
      return typeof test === "string" &&
        /^[\w-]{1,60}$/.test(test) &&
        Number.isInteger(at) &&
        STEP_ANSWERS.includes(answer as StepAnswer) &&
        typeof note === "string"
        ? {
            type: "device-test",
            test,
            at: at as number,
            answer: answer as StepAnswer,
            note: note.slice(0, MAX_NOTE),
          }
        : null;
    }
    default:
      return null;
  }
}

/** The most fields of a shortcut, and characters of the name and the value of each. */
export const MAX_RUN_FIELDS = 50;
export const MAX_RUN_NAME = 100;
export const MAX_RUN_VALUE = 2000;

/** A recipe or a template that the phone runs, with the values of its fields; null for anything else. */
function runOf(raw: Record<string, unknown>): PhoneAction | null {
  const { kind, shortcut, values } = raw;
  const fields =
    values && typeof values === "object" && !Array.isArray(values)
      ? Object.entries(values)
      : null;
  if (
    (kind !== "recipe" && kind !== "template") ||
    typeof shortcut !== "string" ||
    shortcut.length > MAX_RUN_NAME ||
    !fields ||
    fields.length > MAX_RUN_FIELDS ||
    fields.some(
      ([name, value]) =>
        name.length > MAX_RUN_NAME ||
        typeof value !== "string" ||
        value.length > MAX_RUN_VALUE,
    )
  ) {
    return null;
  }
  return {
    type: "run",
    kind,
    shortcut,
    values: Object.fromEntries(fields) as Record<string, string>,
  };
}

/** The key of a file of the chat in its link, from its path, which the link doesn't show. */
function chatFileKey(file: string): string {
  return createHash("sha256").update(file).digest("hex").slice(0, 24);
}

/** The token of a link to a file of the chat, which only this run of the app gives. */
function chatFileToken(secret: Uint8Array, key: string): string {
  return createHmac("sha256", secret)
    .update(key)
    .digest("base64url")
    .slice(0, 32);
}

/**
 * The link of a file of the chat for the phone, such as a guide as a PDF: its key, a
 * token that only this run of the app gives, and its name, which the browser saves it
 * by. It holds without the cookie of the page, as a PDF opens in a browser of its own,
 * where an app on the home screen of an iPhone has no cookie of the page.
 */
export function chatFileLink(
  secret: Uint8Array,
  file: string,
  name: string,
): string {
  const key = chatFileKey(file);
  return `/file/${key}/${chatFileToken(secret, key)}/${encodeURIComponent(name)}`;
}

/**
 * The file of the chat that the path of a link names, where its token holds and the
 * chat still offers the file; null else.
 */
export function chatFileOf(
  secret: Uint8Array,
  pathname: string,
  log: ChatLog,
): { readonly file: string; readonly name: string } | null {
  const parts = /^\/file\/([0-9a-f]{24})\/([\w-]{32})\/[^/]*$/.exec(pathname);
  if (!parts) {
    return null;
  }
  const key = parts[1] as string;
  if (
    !timingSafeEqual(
      Buffer.from(parts[2] as string),
      Buffer.from(chatFileToken(secret, key)),
    )
  ) {
    return null;
  }
  const offered = log.entries.filter(
    (entry) => entry.type === "download" && chatFileKey(entry.file) === key,
  );
  const entry = offered.at(-1);
  return entry?.type === "download"
    ? { file: entry.file, name: entry.name }
    : null;
}

/**
 * The file of the assembly guide of the chat that the key of its link names, the
 * newest of that file; null where the chat offers none such that keeps its steps.
 */
export function chatGuideFile(log: ChatLog, key: string): string | null {
  const offered = log.entries.filter(
    (entry) =>
      entry.type === "download" &&
      entry.guide === true &&
      chatFileKey(entry.file) === key,
  );
  const entry = offered.at(-1);
  return entry?.type === "download" ? entry.file : null;
}

/**
 * What the outline of a part of a guide may do as a picture of its own: nothing but
 * show itself, should it be opened as a page.
 */
const PART_HEADERS = {
  "content-type": "image/svg+xml; charset=utf-8",
  "content-security-policy":
    "default-src 'none'; img-src data:; style-src 'unsafe-inline'",
  "x-content-type-options": "nosniff",
  "cache-control": "private, max-age=31536000, immutable",
};

/**
 * How a file of the chat comes to the browser: a PDF shown where it isn't saved, any
 * other saved; by its name, plain for an old browser and whole for the others.
 */
export function dispositionOf(name: string, shown: boolean): string {
  const plain = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const whole = encodeURIComponent(name).replace(
    /['()*]/g,
    (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${shown ? "inline" : "attachment"}; filename="${plain}"; filename*=UTF-8''${whole}`;
}

/** The photo of the bed of a document by its key, as its bytes; null where the key is another's. */
export function photoOf(
  document: Document,
  key: string,
): { type: string; data: Uint8Array } | null {
  const photo = document.bed?.photo;
  const parts = photo?.src.match(/^data:(image\/(?:jpeg|png));base64,(.*)$/);
  return photo && parts && photoKey(photo.src, photo.taken) === key
    ? {
        type: parts[1] as string,
        data: new Uint8Array(Buffer.from(parts[2] as string, "base64")),
      }
    : null;
}

/** Data packed with gzip in a thread of Node's pool, which leaves the app's own free. */
const gzipped = promisify(gzip);

/** Starts the server, at the first port of PORT_TRIES that is free, and resolves once it listens. */
export async function startPhone(options: PhoneOptions): Promise<RunningPhone> {
  const every = options.every ?? 400;
  const heartbeat = options.heartbeat ?? HEARTBEAT;
  const gather = options.gather ?? GATHER;
  const most = options.most ?? WAITING;
  // The key of the links to the files of the chat, new at each start of the app.
  const fileSecret = randomBytes(32);
  const fileLink = (file: string, name: string) =>
    chatFileLink(fileSecret, file, name);
  // The files of the page, each read and packed once, and the build of them: they stay
  // as they are while the app runs.
  const files = new Map<
    string,
    { readonly data: Uint8Array; packed: Buffer | null } | null
  >();
  const fileOf = (name: string) => {
    if (!files.has(name)) {
      const data = options.asset(name);
      files.set(name, data ? { data, packed: null } : null);
    }
    return files.get(name) ?? null;
  };
  let built: string | null = null;
  const build = () => {
    built ??= pageBuild((name) => fileOf(name)?.data ?? null);
    return built;
  };
  const listening = new Set<{ phone: PairedPhone; response: ServerResponse }>();
  /** The phones whose page listens now, by their ids, each once. */
  const open = () => [...new Set([...listening].map(({ phone }) => phone.id))];
  const photoShown = () => options.photoShown?.() ?? true;
  // The pictures of the canvas and the photo of the bed, small, as the phone loads them.
  const pictures = new PhonePictures(options.shrink ?? null);
  /**
   * The canvas last made, once for each drawing whatever the number of phones, with
   * its version, counted from a number of chance, so that a phone that kept a canvas of
   * the app before it started again doesn't take it as the same; and the lines of its
   * SVG, as a change is made from them.
   */
  interface Made {
    readonly document: Document;
    readonly photo: boolean;
    readonly canvas: PhoneCanvas;
    lines?: readonly string[];
  }
  let made: Made | null = null;
  let versions = randomBytes(4).readUInt32BE(0);
  const canvasOf = (document: Document, photo: boolean): Made => {
    if (made?.document !== document || made.photo !== photo) {
      versions += 1;
      made = {
        document,
        photo,
        canvas: { ...phoneCanvas(document, photo), version: versions },
      };
    }
    return made;
  };
  const linesOf = (canvas: Made) => {
    canvas.lines ??= canvas.canvas.svg.split("\n");
    return { canvas: canvas.canvas, lines: canvas.lines };
  };
  /** The canvas that the pages that listen have, which the next change is made from. */
  let sent: Made | null = null;
  let seen: {
    document?: Document;
    /** Whether the canvas sent showed the photo of the bed. */
    photo?: boolean;
    log?: ChatLog;
    /** The chat that the log sent is of, as another tab's takes its place. */
    epoch?: number;
    working?: boolean;
    waiting?: readonly PhoneWaiting[] | undefined;
    /** The words that the agent wrote as the phones last heard. */
    writing?: string;
    locale?: Locale;
    /** The extras as JSON, which change as a whole. */
    extras?: string;
  } = {};
  /** The ids of the messages that came, so that one sent again goes to the agent once. */
  const came = new Set<string>();
  let timer: NodeJS.Timeout | null = null;
  /** The look that the app asked for as something changed, which waits a moment (GATHER). */
  let soon: NodeJS.Timeout | null = null;
  /** When the server last wrote to the pages, for the heartbeat. */
  let wrote = Date.now();
  /** When the pages last had the canvas as it was. */
  let drawn = Date.now();
  /**
   * Whether the page of each phone is in front, as it last said, and when that was by the
   * clock of the phone; in front until it says otherwise.
   */
  const shown = new Map<string, { visible: boolean; at: number }>();
  /** Whether the page of a phone that listens is in front. */
  const watching = () =>
    [...listening].some(({ phone }) => shown.get(phone.id)?.visible !== false);
  /** A part of what the phone shows as an event, made once for every page. */
  const eventOf = (part: Partial<PhoneState>) =>
    `data: ${JSON.stringify(part)}\n\n`;
  /**
   * What changed since the last look, sent to every page that listens: of the chat only
   * its entries that changed, and of the words that the agent writes only the new ones.
   * The canvas, which takes long to make of a large drawing, waits while no page is in
   * front: it comes as one is again, with `whole` at once, and else with a heartbeat.
   */
  const look = (whole = false) => {
    const now = { document: options.document(), photo: photoShown() };
    const drawing = whole || watching() || Date.now() - drawn >= heartbeat;
    drawn = drawing ? Date.now() : drawn;
    const { document, photo } = drawing ? now : { ...now, ...seen };
    const { log, working, waiting, epoch = 0, writing = "" } = options.chat();
    const locale = options.locale();
    const extras = options.extras();
    const shownExtras = JSON.stringify(extras);
    const part: { -readonly [K in keyof PhoneState]?: PhoneState[K] } = {};
    if (document !== seen.document || photo !== seen.photo) {
      const after = canvasOf(document, photo);
      // The page that listens first set both before the first look (listen).
      const change = canvasChange(linesOf(sent as Made), linesOf(after));
      if (change) {
        part.canvasChange = change;
      } else {
        part.canvas = after.canvas;
      }
      sent = after;
    }
    if (
      log !== seen.log ||
      epoch !== seen.epoch ||
      working !== seen.working ||
      waiting !== seen.waiting
    ) {
      part.chat = phoneChatChange(
        seen.log,
        seen.epoch,
        log,
        working,
        waiting,
        fileLink,
        epoch,
      );
    }
    if (writing !== seen.writing) {
      part.writing = writingChange(seen.writing as string, writing);
    }
    if (locale !== seen.locale) {
      part.locale = locale;
    }
    if (shownExtras !== seen.extras) {
      part.extras = extras;
    }
    seen = {
      document,
      photo,
      log,
      epoch,
      working,
      waiting,
      writing,
      locale,
      extras: shownExtras,
    };
    const changed = Object.keys(part).length > 0;
    const beat = Date.now() - wrote >= heartbeat;
    const event = changed ? eventOf(part) : "";
    for (const { response } of listening) {
      if (response.writableLength > most) {
        response.destroy();
      } else if (changed) {
        response.write(event);
      } else if (beat) {
        // An event of its own, which the page hears: one that heard none for long
        // listens anew as it wakes (BEAT).
        response.write(BEAT);
      }
    }
    if (changed || beat) {
      wrote = Date.now();
    }
  };
  /** A look a moment after the app told of a change, while a page listens. */
  const changedNow = () => {
    if (listening.size > 0 && !soon) {
      soon = setTimeout(() => {
        soon = null;
        if (listening.size > 0) {
          look();
        }
      }, gather);
    }
  };
  const listen = (
    phone: PairedPhone,
    request: IncomingMessage,
    response: ServerResponse,
  ) => {
    response.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-store",
      connection: "keep-alive",
    });
    // The chat first, which the phone shows at once, then the canvas, whose pictures
    // the phone loads by their keys as it shows them; then each part as it changes. A
    // browser whose stream breaks off, as a phone that slept, tries again soon. The
    // pages that listen get what changed first, so that this one starts from the same
    // canvas as they do; a phone that has it already, by its version, gets it not again.
    if (timer) {
      look(true);
    }
    const has = Number(
      new URL(request.url as string, "http://phone").searchParams.get("canvas"),
    );
    const document = options.document();
    const photo = photoShown();
    const { log, working, waiting, epoch = 0, writing = "" } = options.chat();
    const extras = options.extras();
    response.write(`retry: ${RETRY}\n\n`);
    response.write(
      eventOf({
        build: build(),
        locale: options.locale(),
        chat: phoneChat(log, working, waiting, fileLink, epoch),
        // None too, so that a phone that slept drops the half of an answer that it has.
        writing: writingChange("", writing),
        extras,
      }),
    );
    const current = canvasOf(document, photo);
    setImmediate(() => {
      if (!response.writableEnded && current.canvas.version !== has) {
        response.write(eventOf({ canvas: current.canvas }));
      }
    });
    const listener = { phone, response };
    listening.add(listener);
    if (!timer) {
      seen = {
        document,
        photo,
        log,
        epoch,
        working,
        waiting,
        writing,
        locale: options.locale(),
        extras: JSON.stringify(extras),
      };
      sent = current;
      wrote = Date.now();
      drawn = wrote;
      timer = setInterval(look, every);
    }
    options.changed?.();
    request.on("close", () => {
      listening.delete(listener);
      options.phones.used(phone.id);
      // The next page of the phone says anew whether it is in front, by its own clock.
      if (![...listening].some((each) => each.phone.id === phone.id)) {
        shown.delete(phone.id);
      }
      if (listening.size === 0 && timer) {
        clearInterval(timer);
        timer = null;
      }
      options.changed?.();
    });
  };
  /** Ends the pages and the live video of a phone, whose key holds no more. */
  const drop = (id: string) => {
    options.live?.drop(id);
    for (const listener of listening) {
      if (listener.phone.id === id) {
        listener.response.end();
      }
    }
  };
  const handle = async (request: IncomingMessage, response: ServerResponse) => {
    const { port } = http.address() as AddressInfo;
    if (
      !privateAddress(request.socket.remoteAddress) ||
      !hostAllowed(request.headers.host, port)
    ) {
      return answer(response, 403, { error: "network" });
    }
    // Only a POST does anything, and only one as the page makes it.
    if (
      request.method === "POST" &&
      !(
        ownOrigin(request.headers.origin, request.headers.host) &&
        sentAsJson(request.headers["content-type"])
      )
    ) {
      return answer(response, 403, { error: "origin" });
    }
    const url = new URL(request.url as string, "http://phone");
    // The page also as a link to Safari opens it. Opening it changes nothing, so that a
    // preview of the link can't use it up: the page takes its code by a request of its
    // own, which carries the cookie of the browser whatever app opened it, and takes the
    // code out of its address. Kept nowhere, as the code is in it.
    const handover = url.pathname === "/handover";
    const asset = handover ? "phone.html" : ASSETS[url.pathname];
    if (request.method === "GET" && asset) {
      const read = fileOf(asset);
      if (!read) {
        return answer(response, 404, { error: "missing" });
      }
      // Text packed where the browser takes it, as all of them do: a third of the
      // bytes, packed once. A PNG is packed already.
      const packed =
        !asset.endsWith(".png") &&
        /\bgzip\b/.test(String(request.headers["accept-encoding"] ?? ""));
      if (packed) {
        read.packed ??= gzipSync(
          asset === "phone.html"
            ? builtPage(Buffer.from(read.data).toString("utf8"), build())
            : read.data,
        );
      }
      response
        .writeHead(200, {
          ...PAGE_HEADERS,
          "content-type": TYPES[asset.split(".").pop() as string] as string,
          "cache-control": handover
            ? "no-store"
            : keptFor(asset, url.searchParams.get("v"), build()),
          vary: "accept-encoding",
          ...(packed ? { "content-encoding": "gzip" } : {}),
        })
        .end(
          packed
            ? read.packed
            : asset === "phone.html"
              ? builtPage(Buffer.from(read.data).toString("utf8"), build())
              : read.data,
        );
      return;
    }
    // A file of the chat by its link, which holds without the cookie of the page, so
    // that a browser of its own opens a PDF too; a PDF shows unless it is saved.
    if (request.method === "GET" && url.pathname.startsWith("/file/")) {
      const found = chatFileOf(fileSecret, url.pathname, options.chat().log);
      const data = found ? options.file(found.file) : null;
      if (!(found && data)) {
        return answer(response, 404, { error: "file" });
      }
      const pdf = /\.pdf$/i.test(found.name);
      response
        .writeHead(200, {
          "content-type": pdf ? "application/pdf" : "application/octet-stream",
          "content-disposition": dispositionOf(
            found.name,
            pdf && url.searchParams.get("save") !== "1",
          ),
          "content-length": data.byteLength,
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
          ...NO_REFERRER,
        })
        .end(data);
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/pair") {
      const body = (await bodyOf(request, 4096)) as { code?: unknown } | null;
      const paused = options.phones.paused;
      const paired = options.phones.pair(
        typeof body?.code === "string" ? body.code : "",
        phoneName(request.headers["user-agent"]),
        open(),
      );
      if (!paired) {
        // The code that the window shows ended with this one: it says so at once.
        if (options.phones.paused && !paused) {
          options.changed?.();
        }
        return answer(response, 403, { error: "code" });
      }
      for (const id of paired.gone) {
        drop(id);
      }
      answer(
        response,
        200,
        { name: paired.phone.name },
        { "set-cookie": cookieFor(paired.key) },
      );
      options.changed?.();
      return;
    }
    const key = cookieOf(request.headers.cookie, COOKIE);
    const phone = key ? options.phones.phone(key) : undefined;
    // The page that a link to Safari opened, with the code of the link: a browser paired
    // already pairs nothing new, else it is paired as the Safari of the phone of the
    // link, whose key of before ends at once. The link holds once either way.
    if (request.method === "POST" && url.pathname === "/api/handover/take") {
      const body = (await bodyOf(request, 4096)) as { code?: unknown } | null;
      const code = typeof body?.code === "string" ? body.code : "";
      if (phone) {
        options.phones.spendHandover(code);
        return answer(response, 200, { name: phone.name }, NO_REFERRER);
      }
      const taken = options.phones.takeHandover(code, open());
      if (!taken) {
        return answer(response, 403, { error: "handover" }, NO_REFERRER);
      }
      for (const id of taken.gone) {
        drop(id);
      }
      answer(
        response,
        200,
        { name: taken.phone.name },
        { ...NO_REFERRER, "set-cookie": cookieFor(taken.key) },
      );
      options.changed?.();
      return;
    }
    // The live video, whose own player asks for it by the key of a watch.
    if (/^\/api\/live(\/|$)/.test(url.pathname)) {
      return options.live
        ? serveLive(options.live, request, response, url, phone?.id, () =>
            bodyOf(request, 4096),
          )
        : answer(response, 404, { error: "live" });
    }
    if (!phone) {
      return answer(response, 401, { error: "pair" });
    }
    switch (`${request.method} ${url.pathname}`) {
      case "GET /api/hello":
        return answer(response, 204);
      // A link that hands the pairing of this phone to Safari, which has picture-in-picture.
      case "POST /api/handover": {
        const link = options.phones.handover(phone.id);
        return link
          ? answer(
              response,
              200,
              {
                path: `/handover?c=${link.code}`,
                expires: link.expires,
                secure: securePort,
              },
              NO_REFERRER,
            )
          : answer(response, 409, { error: "off" }, NO_REFERRER);
      }
      case "GET /api/events":
        return listen(phone, request, response);
      // The photo of the bed or the scan under the canvas, small.
      case "GET /api/photo": {
        const key = url.searchParams.get("key") ?? "";
        return picture(
          response,
          pictures.get(`photo:${key}`, () => options.photo(key)?.data ?? null),
          "photo",
        );
      }
      // A picture of the canvas, small, by the key that the canvas names it by: of the
      // drawing, of that which the phone was sent last, or of that before the turn.
      // As large as the phone shows it, of PHONE_PICTURE_SIZES, the largest unasked.
      case "GET /api/canvas-picture": {
        const key = url.searchParams.get("key") ?? "";
        const size = phonePictureSize(
          Number(url.searchParams.get("px")) || Number.POSITIVE_INFINITY,
        );
        return picture(
          response,
          pictures.get(
            `canvas:${key}:${size}`,
            () => {
              const src = canvasPictureOf(
                [options.document(), seen.document, options.before()],
                key,
              );
              return src === null ? null : bytesOf(src);
            },
            size,
          ),
          "picture",
        );
      }
      // The size of the objects that the phone points at, as the window measures them.
      case "GET /api/size": {
        const size = sizeOfPicked(
          options.document(),
          url.searchParams.getAll("id").slice(0, MAX_OBJECTS),
        );
        return size
          ? answer(response, 200, size)
          : answer(response, 404, { error: "objects" });
      }
      // A picture of the chat, small in the chat, whole on a tap, and saved by its name.
      case "GET /api/picture":
        return picture(
          response,
          options.picture(
            url.searchParams.get("key") ?? "",
            url.searchParams.get("size") === "thumb",
          ),
          "picture",
          url.searchParams.get("save"),
        );
      // The design as a 3D model, for the 3D view of the phone: its pictures come by
      // their keys, but the outlines of thousands of parts are megabytes all the same,
      // so it comes packed where the browser takes it, as they all do, in a thread of
      // Node's, not in the app's own, which a second of packing would hold up.
      case "GET /api/model": {
        const data = Buffer.from(JSON.stringify(options.model()));
        const packed = /\bgzip\b/.test(
          String(request.headers["accept-encoding"] ?? ""),
        );
        const body = packed ? await gzipped(data) : data;
        response
          .writeHead(200, {
            "content-type": "application/json",
            "cache-control": "no-store",
            ...(packed ? { "content-encoding": "gzip" } : {}),
          })
          .end(body);
        return;
      }
      // An assembly guide of the chat step by step, its pictures and the outlines of its
      // parts, by the key of the link of its PDF.
      case "GET /api/guide":
      case "GET /api/guide/picture":
      case "GET /api/guide/part": {
        const file = chatGuideFile(
          options.chat().log,
          url.searchParams.get("key") ?? "",
        );
        const read = file === null ? null : (options.guide?.(file) ?? null);
        if (!read) {
          return answer(response, 404, { error: "guide" });
        }
        if (url.pathname === "/api/guide") {
          return answer(response, 200, phoneGuide(read.source));
        }
        if (url.pathname === "/api/guide/picture") {
          const data = read.picture(url.searchParams.get("name") ?? "");
          return picture(
            response,
            data ? { type: pictureType(data), data } : null,
            "picture",
          );
        }
        const part = read.source.parts.find(
          (each) => each.letter === url.searchParams.get("letter"),
        );
        if (!part) {
          return answer(response, 404, { error: "part" });
        }
        response.writeHead(200, PART_HEADERS).end(part.picture);
        return;
      }
      // The pictures and the files of the whole chat, for Pictures and PDFs of the phone.
      case "GET /api/media":
        return answer(response, 200, phoneMedia(options.chat().log, fileLink));
      // A block of older entries of the chat, before a place, as the phone is scrolled
      // up: of the chat that the phone shows, else none.
      case "GET /api/older": {
        const { log, epoch = 0 } = options.chat();
        const before = Number(url.searchParams.get("before"));
        if (
          !Number.isSafeInteger(before) ||
          Number(url.searchParams.get("chat")) !== epoch
        ) {
          return answer(response, 409, { error: "chat" });
        }
        return answer(response, 200, phoneOlder(log, before, fileLink, epoch));
      }
      case "POST /api/chat": {
        const body = await bodyOf(request, MAX_BODY);
        const message = messageOf(body);
        if (!message) {
          return answer(response, 400, { error: "message" });
        }
        const id = messageIdOf(body);
        if (id !== null) {
          // It came before, and only the answer was lost on its way to the phone.
          if (came.has(id)) {
            return answer(response, 202, { sent: true });
          }
          came.add(id);
          if (came.size > KNOWN_MESSAGES) {
            came.delete(came.keys().next().value as string);
          }
        }
        if (!options.prompt(message.prompt, message.files, message.objects)) {
          // The phone keeps it, and sends it again under the same id.
          if (id !== null) {
            came.delete(id);
          }
          return answer(response, 503, { error: "window" });
        }
        return answer(response, 202, { sent: true });
      }
      // The page of the phone is in front, or no more: the push waits for neither.
      case "POST /api/seen": {
        const body = (await bodyOf(request, 4096)) as {
          visible?: unknown;
          at?: unknown;
        } | null;
        if (typeof body?.visible !== "boolean") {
          return answer(response, 400, { error: "visible" });
        }
        // What a phone said as it fell asleep may come only as it wakes, after what it
        // says then: the later by its own clock holds.
        const at = typeof body.at === "number" ? body.at : Date.now();
        if (at >= (shown.get(phone.id)?.at ?? 0)) {
          shown.set(phone.id, { visible: body.visible, at });
        }
        // Back in front: the canvas that waited comes now.
        changedNow();
        return answer(response, 204);
      }
      case "POST /api/act": {
        const action = actionOf(await bodyOf(request, MAX_ACT));
        if (!action) {
          return answer(response, 400, { error: "action" });
        }
        return answer(response, 200, await options.act(action));
      }
      // The canvas before the turn, while the phone holds Before.
      case "GET /api/before": {
        const before = options.before();
        return before
          ? answer(response, 200, phoneCanvas(before, photoShown()))
          : answer(response, 404, { error: "turn" });
      }
      // The drawing as it looks made, which the window draws.
      case "GET /api/look": {
        const picture = await options.look();
        if (!picture) {
          return answer(response, 503, { error: "look" });
        }
        response
          .writeHead(200, {
            "content-type": "image/png",
            "cache-control": "no-store",
          })
          .end(picture);
        return;
      }
      case "GET /api/time": {
        const time = await options.time?.();
        return time ? answer(response, 200, time) : answer(response, 204);
      }
      case "POST /api/stop":
        options.stop();
        return answer(response, 204);
      case "POST /api/undo":
        options.undo();
        return answer(response, 204);
      case "POST /api/redo":
        options.redo();
        return answer(response, 204);
      default:
        return answer(response, 404, { error: "missing" });
    }
  };
  const http = createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      if (response.headersSent) {
        response.end();
      } else {
        answer(response, error instanceof TooLarge ? 413 : 400, {
          error: error instanceof TooLarge ? "large" : "body",
        });
      }
      // The rest of a body too large goes unread.
      request.resume();
    });
  });
  /**
   * The first free port from one, `at` ports on, or any for 0: the next one where
   * another program has it, a few times.
   */
  const listenFrom = async (
    server: Server,
    first: number,
    at: number,
  ): Promise<number> => {
    try {
      return await listenAt(server, options.host, first === 0 ? 0 : first + at);
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code !== "EADDRINUSE" ||
        first === 0 ||
        at + 1 >= PORT_TRIES
      ) {
        throw error;
      }
      return listenFrom(server, first, at + 1);
    }
  };
  const port = await listenFrom(http, options.port, 0);
  // The HTTPS bridge: iOS hands x-safari-https links to Safari, never x-safari-http
  // ones. It only sends a link to Safari on to the page, over HTTP at the address that
  // the phone reached, never one that a header names; anything else it doesn't know.
  // Any device of the network reaches it unpaired, and what it throws nobody catches:
  // the code is matched, not parsed, as an address that is none, such as "//[", threw.
  const sendOn = (request: IncomingMessage, response: ServerResponse) => {
    const code = /^\/handover\?c=([\w-]{16,64})(?:&|$)/.exec(
      request.url as string,
    )?.[1];
    // A caller that hung up has no address any more, neither its own nor ours.
    if (
      !privateAddress(request.socket.remoteAddress) ||
      request.method !== "GET" ||
      !code
    ) {
      response.writeHead(404, { "cache-control": "no-store" }).end();
      return;
    }
    const local = (request.socket.localAddress as string).replace(
      /^::ffff:/,
      "",
    );
    response
      .writeHead(302, {
        ...NO_REFERRER,
        "cache-control": "no-store",
        location: `http://${local}:${port}/handover?c=${code}`,
      })
      .end();
  };
  // Where its certificate or every port fails, there is none: the page then offers
  // the link to copy, and the page itself runs as before.
  let bridge: ReturnType<typeof createSecureServer> | null = null;
  let securePort: number | null = null;
  if (options.certificate) {
    try {
      bridge = createSecureServer(options.certificate, sendOn);
      securePort = await listenFrom(
        bridge,
        options.port === 0 ? 0 : port + 1,
        0,
      );
    } catch {
      bridge = null;
    }
  }
  return {
    port,
    securePort,
    connected: () => listening.size,
    open,
    watching,
    drop,
    changed: changedNow,
    close: () =>
      new Promise<void>((done) => {
        options.live?.close();
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        if (soon) {
          clearTimeout(soon);
          soon = null;
        }
        for (const { response } of listening) {
          response.end();
        }
        listening.clear();
        bridge?.closeAllConnections();
        bridge?.close();
        http.closeAllConnections();
        http.close(() => done());
      }),
  };
}

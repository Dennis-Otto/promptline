/**
 * Promptline on the phone, as docs/phone.md describes: the app serves a page in the
 * home network that the browser of a paired phone opens, with the chat, which steers
 * the agent as the window does, and the canvas, live. What the main process, the
 * page of the phone and the window share is here: what the phone sees, and the
 * address that the QR code of the window holds.
 */
import type { GuideSource, GuideStepSource } from "./assembly-guide.ts";
import type { ChatEntry, ChatLog, LoggedChip } from "./chat-log.ts";
import type { StepAnswer, StepView } from "./device-tests.ts";
import type { BedCamera } from "./document/bed.ts";
import type { TurnState } from "./document/history.ts";
import type { Document } from "./document/model.ts";
import { canvasBed, plateArtboard, plateSlot } from "./document/model.ts";
import { documentSvg } from "./document/svg.ts";
import type { Locale, Text } from "./i18n.ts";
import type { LiveState } from "./live.ts";
import type { PictureStyle } from "./picture-styles.ts";
import type { SketchNote } from "./sketch.ts";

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
  /** The code that pairs one more phone, and when it ends, in ms since 1970; null while off or paused. */
  readonly code: string | null;
  /** The six digits that pair a phone where they are typed, as the code does; null while off. */
  readonly short: string | null;
  readonly expires: number | null;
  readonly phones: readonly PairedPhone[];
  /** How many phones have the page open now. */
  readonly connected: number;
  /** Which phones have it open, by their ids. */
  readonly open: readonly string[];
  /** Why the server didn't start, such as a port that another program holds. */
  readonly problem: string | null;
  /** Whether wrong codes ended the last pairing a moment ago: a new code comes soon. */
  readonly paused?: boolean;
}

/** The canvas as the phone draws it: the artboard in mm, the drawing, and the photo of the bed under it. */
export interface PhoneCanvas {
  /** The artboard, in mm. */
  readonly width: number;
  readonly height: number;
  /** How many plates of its size lie in their rows (plateCorner), where more than one. */
  readonly plates?: number;
  /**
   * The size of each plate, where one is made on a machine of another working area:
   * the place of each plate is then the size above, the largest of them.
   */
  readonly sizes?: readonly {
    readonly width: number;
    readonly height: number;
  }[];
  /** The names of the plates, "" for a plate without one, where one has a name. */
  readonly names?: readonly string[];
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
  /** Which canvas the server sent, counted, which a change after it names (PhoneCanvasChange). */
  readonly version?: number;
}

/**
 * A change of the canvas that the phone has, by the lines of its SVG, one for each
 * object, as phoneCanvas writes them: a change of a few objects in a drawing of
 * thousands sends those alone, which the phone draws alone. All else of the canvas
 * comes whole, as it is small.
 */
export interface PhoneCanvasChange {
  /** The canvas that it changes, by its version, and the version that it makes. */
  readonly base: number;
  readonly version: number;
  /** The runs of lines that changed, in their order, each between lines that stay. */
  readonly hunks: readonly CanvasHunk[];
  readonly canvas: Omit<PhoneCanvas, "svg" | "version">;
}

/** A run of lines that changed: where it starts in the lines before, how many went, and those that came. */
export interface CanvasHunk {
  readonly from: number;
  readonly drop: number;
  readonly lines: readonly string[];
}

/**
 * The change from one canvas to the next, where the lines that changed are fewer than
 * half of them; null where the phone draws it whole sooner, or where either has no
 * version. Both are lists of the lines of their SVGs, split once by the caller. After a
 * line that differs, the next line of the new SVG that the old one has once, further
 * on, takes up the two again: the objects that changed in several places of a drawing
 * of thousands go alone, each where it is.
 */
export function canvasChange(
  before: { readonly canvas: PhoneCanvas; readonly lines: readonly string[] },
  after: { readonly canvas: PhoneCanvas; readonly lines: readonly string[] },
): PhoneCanvasChange | null {
  const old = before.lines;
  const now = after.lines;
  const { svg: _svg, version, ...canvas } = after.canvas;
  if (before.canvas.version === undefined || version === undefined) {
    return null;
  }
  // Where each line of the old SVG is, of those that it has once.
  const places = new Map<string, number>();
  for (const [at, line] of old.entries()) {
    places.set(line, places.has(line) ? -1 : at);
  }
  const hunks: CanvasHunk[] = [];
  let changed = 0;
  let at = 0;
  let to = 0;
  while (at < old.length || to < now.length) {
    if (old[at] === now[to]) {
      at += 1;
      to += 1;
      continue;
    }
    let next = to;
    let place = -1;
    while (next < now.length && place < at) {
      // The line where the old SVG goes on, even one that it has more than once, as
      // the end of a layer after an object added last.
      place =
        now[next] === old[at] ? at : (places.get(now[next] as string) ?? -1);
      next += place < at ? 1 : 0;
    }
    if (place < at) {
      place = old.length;
    }
    // The lines before where they go on again that both have, as the end of a layer
    // after objects gone, stay.
    while (next > to && place > at && now[next - 1] === old[place - 1]) {
      next -= 1;
      place -= 1;
    }
    hunks.push({ from: at, drop: place - at, lines: now.slice(to, next) });
    changed += next - to;
    at = place;
    to = next;
  }
  return changed * 2 > now.length
    ? null
    : { base: before.canvas.version, version, hunks, canvas };
}

/** The lines of the SVG of a canvas after a change of them. */
export function changedLines(
  lines: readonly string[],
  change: PhoneCanvasChange,
): string[] {
  const changed: string[] = [];
  let at = 0;
  for (const hunk of change.hunks) {
    changed.push(...lines.slice(at, hunk.from), ...hunk.lines);
    at = hunk.from + hunk.drop;
  }
  changed.push(...lines.slice(at));
  return changed;
}

/** A file that the chat offers, such as a guide as a PDF, by a link of its own, not its path. */
export interface PhoneDownload {
  readonly name: string;
  readonly size: number;
  readonly link: string;
  /** When it was made, in milliseconds since 1970, where the chat knows it. */
  readonly made?: number;
  /** An assembly guide that the phone shows step by step, by the key in its link. */
  readonly guide?: true;
}

/**
 * An assembly guide as the phone shows it step by step: its texts, its parts without
 * their outlines, which the phone loads as pictures, and its steps, each picture by
 * its name, which the phone loads by the key of the guide.
 */
export interface PhoneGuide {
  readonly title: string;
  readonly language: "en" | "de";
  readonly intro?: string;
  readonly time?: string;
  readonly finish?: string;
  /** Whether label_parts scored the letter of each part onto it. */
  readonly lettered?: true;
  readonly tools: readonly string[];
  readonly parts: readonly {
    readonly letter: string;
    readonly name: string;
    readonly count: number;
    readonly width: number;
    readonly height: number;
    /** The numbers of the plates that it is cut from, where the design has several. */
    readonly plates?: readonly number[];
    /** How thick its pieces are, in mm, where the parts aren't all alike. */
    readonly sheets?: readonly number[];
  }[];
  readonly steps: readonly GuideStepSource[];
}

/** A kept guide for the phone, without the outlines of its parts and of its design. */
export function phoneGuide(source: GuideSource): PhoneGuide {
  return {
    title: source.title,
    language: source.language,
    ...(source.intro === undefined ? {} : { intro: source.intro }),
    ...(source.time === undefined ? {} : { time: source.time }),
    ...(source.finish === undefined ? {} : { finish: source.finish }),
    ...(source.lettered ? { lettered: true as const } : {}),
    tools: source.tools,
    parts: source.parts.map(
      ({ letter, name, count, width, height, plates, sheets }) => ({
        letter,
        name,
        count,
        width,
        height,
        ...(plates === undefined ? {} : { plates }),
        ...(sheets === undefined ? {} : { sheets }),
      }),
    ),
    steps: source.steps,
  };
}

/** The key of a file of the chat in its link, which names an assembly guide for the phone. */
export function linkKey(link: string): string | null {
  return /^\/file\/([0-9a-f]{24})\//.exec(link)?.[1] ?? null;
}

/** The address of an assembly guide on the server of the phone, by its key. */
export function guideAddress(key: string): string {
  return `/api/guide?key=${encodeURIComponent(key)}`;
}

/** The address of a picture of an assembly guide, by the key of the guide and its name. */
export function guidePictureAddress(key: string, name: string): string {
  return `/api/guide/picture?key=${encodeURIComponent(key)}&name=${encodeURIComponent(name)}`;
}

/** The address of the outline of a part of an assembly guide, by the key of the guide and its letter. */
export function guidePartAddress(key: string, letter: string): string {
  return `/api/guide/part?key=${encodeURIComponent(key)}&letter=${encodeURIComponent(letter)}`;
}

/**
 * An entry of the chat as the phone gets it: a picture by its key alone, never its
 * data or its file, which the phone loads small, and whole on a tap.
 */
export type PhoneEntry =
  | Exclude<
      ChatEntry,
      { readonly type: "picture" | "pictures" | "download" | "views" }
    >
  | { readonly type: "picture"; readonly key: string }
  | ({ readonly type: "download" } & PhoneDownload)
  | {
      readonly type: "pictures";
      readonly keys: readonly string[];
      /** The place of the picture chosen, from 0, once the user chose one. */
      readonly chosen?: number;
    }
  /** Views of the 3D model, by their keys, with what they show. */
  | {
      readonly type: "views";
      readonly title: string;
      readonly keys: readonly string[];
    };

/** A message that the user wrote while the agent works, which it reads at its next step. */
export interface PhoneWaiting {
  readonly prompt: string;
  readonly chips: readonly LoggedChip[];
}

/**
 * The chat as the phone shows it: its entries, a picture by its key, whether the agent
 * works, and the messages written meanwhile that it hasn't read yet, as the window
 * shows them over its field.
 */
export interface PhoneChat {
  readonly entries: readonly PhoneEntry[];
  readonly working: boolean;
  readonly waiting?: readonly PhoneWaiting[];
  /**
   * The chat that the entries are of, a number that changes as another takes its place,
   * such as that of another tab: older entries load only of the same chat.
   */
  readonly chat: number;
  /**
   * The place of the first entry in the chat, counted from its start as the app read
   * it, which stays as the chat goes on; and that of the oldest entry it still has.
   * The phone loads the entries between them by these places (phoneOlder).
   */
  readonly start: number;
  readonly first: number;
  /**
   * Whether this is only what changed since the chat that the phone got last: its
   * entries take the place of those that the phone has from `start` on, and those
   * before stay (phoneChatChange), so that a new entry carries only itself.
   */
  readonly patch?: true;
}

/**
 * The words that the agent writes now, as they stream, before their entry of the chat
 * comes: `text` goes at the place `at` of the words that the phone has, which it cuts
 * there first, so that each message carries only the words that are new.
 */
export interface PhoneWriting {
  readonly at: number;
  readonly text: string;
}

/** A block of older entries of the chat, which the phone loads as it is scrolled up. */
export interface PhoneOlder {
  readonly chat: number;
  /** The place of its first entry in the chat, as PhoneChat counts it. */
  readonly start: number;
  readonly entries: readonly PhoneEntry[];
}

/** The steps of the last answer of the agent, by its id, which the user keeps or takes back. */
export interface PhoneTurn {
  readonly turn: string;
  readonly count: number;
}

/**
 * How a page of a phone plays the X1's live video: by Media Source Extensions, as HLS,
 * or as still pictures, where its browser plays neither (docs/phone.md).
 */
export const PHONE_LIVE_MODES = ["mse", "hls", "jpeg"] as const;
export type PhoneLiveMode = (typeof PHONE_LIVE_MODES)[number];

/** What the chat last asked of the phones' live view: how often, on or off, and which camera. */
export interface PhoneLiveAsk {
  readonly n: number;
  readonly on: boolean;
  readonly camera: BedCamera;
}

/**
 * The X1's live video as the phone shows it: whether a camera can be watched, how the
 * video stands, the camera that everyone watches, and what the chat last asked.
 */
export interface PhoneLiveState {
  readonly paired: boolean;
  readonly state: LiveState;
  readonly camera: BedCamera;
  readonly asked: PhoneLiveAsk;
}

/** How long the laser runs the plate that the window shows, as Promptline reckons it. */
export interface PhoneJobTime {
  /** The plate, counted from 1, of how many, and its name; empty without one. */
  readonly plate: number;
  readonly plates: number;
  readonly name: string;
  readonly seconds: number;
  /** Whether a layer has no power and speed yet, so that the time is only a rough one. */
  readonly guessed: boolean;
}

/** What the phone may do besides, as the window does. */
export interface PhoneExtras {
  /** The turn whose steps wait to be kept or taken back; null for none. */
  readonly turn: PhoneTurn | null;
  /**
   * Where the steps of each answer of the chat stand in the history, by its id, which
   * the row under each answer follows; none for an answer whose steps are gone.
   */
  readonly turns?: Readonly<Record<string, TurnState>>;
  /** Whether an X1 is paired, whose far camera takes a photo of the bed. */
  readonly laser: boolean;
  /** The X1's live video; null where Promptline has none. */
  readonly live: PhoneLiveState | null;
  /** The projects in the tabs of the window, and the one worked on. */
  readonly tabs: {
    readonly active: number;
    readonly list: readonly {
      readonly id: number;
      readonly name: string;
      readonly dirty: boolean;
    }[];
  };
  /** The recipes of the chat and the user's templates, which a tap runs. */
  readonly shortcuts: readonly PhoneShortcut[];
  /**
   * The plate, counted from 0, that the window shows, which the phone marks and
   * glides to as it changes, by a click in the window or by the agent; the first
   * where it says none.
   */
  readonly plate?: number;
  /** The jobs of pictures that run, each with a button that cancels it; none where none runs. */
  readonly jobs?: readonly PhoneJob[];
  /** What new pictures take, as chosen under the chat of the window or of the phone. */
  readonly pictures?: PhonePictures;
  /** The step of the guided test of the devices that the window shows; none while it shows none. */
  readonly test?: StepView;
}

/** A job of pictures that runs: how many, since when, and how many came. */
export interface PhoneJob {
  readonly id: string;
  readonly count: number;
  /** When it started, in ms since 1970, for the time that the row shows. */
  readonly started: number;
  readonly ready: number;
  /** What it will cost, in US dollars, where the provider prices a picture. */
  readonly estimate?: number;
}

/** What new pictures take: a style of the list, a clear background, and the style reference of the project. */
export interface PhonePictures {
  readonly style: PictureStyle | "";
  readonly clear: boolean;
  /** The style reference, small, and whether new pictures take it; null where the project has none. */
  readonly reference: { readonly src: string; readonly on: boolean } | null;
}

/** A recipe of the chat or a template of the library, with the fields that it asks for and their values where it has some. */
export interface PhoneShortcut {
  readonly kind: "recipe" | "template";
  readonly id: string;
  readonly name: string;
  readonly fields: readonly {
    readonly name: string;
    readonly value: string;
  }[];
}

/** A shortcut that a phone runs, as the window gets it to run, with the id of the ask. */
export interface PhoneRun {
  readonly id: number;
  readonly kind: PhoneShortcut["kind"];
  readonly shortcut: string;
  readonly values: Readonly<Record<string, string>>;
}

/** All that the phone shows, which the server sends in parts as they change. */
export interface PhoneState {
  /**
   * The build of the page that the app serves, in the first message only: a page that
   * the phone kept, of an older build, loads the new one.
   */
  readonly build?: string;
  readonly locale: Locale;
  readonly chat: PhoneChat;
  /** The words that the agent writes now; null once their entry came, or where it writes none. */
  readonly writing: PhoneWriting | null;
  readonly canvas: PhoneCanvas;
  /** A change of the canvas that the phone has, in its place where it is small. */
  readonly canvasChange: PhoneCanvasChange;
  readonly extras: PhoneExtras;
}

/** The size of the objects that the phone points at, in mm, as the window measures its selection. */
export interface PhoneSize {
  readonly width: number;
  readonly height: number;
  /** How far apart their outlines are where they are two parts: 0 where they overlap. */
  readonly gap?: number;
}

/** What the phone asks the app to do besides a message. */
export type PhoneAction =
  | { readonly type: "keep" }
  /** The steps of an answer taken back as one, with those after it where `all` says so. */
  | {
      readonly type: "undo-answer";
      readonly turn: string;
      readonly all: boolean;
    }
  /** The steps of an answer taken back brought back. */
  | { readonly type: "redo-answer"; readonly turn: string }
  | { readonly type: "bed-photo" }
  | { readonly type: "tab"; readonly id: number }
  /** A picture of a slideshow of the chat chosen, by its key, which the chat goes on with. */
  | { readonly type: "choose"; readonly key: string }
  /** A job of pictures cancelled, by its id. */
  | { readonly type: "cancel-pictures"; readonly id: string }
  /** The style and the background that new pictures take. */
  | {
      readonly type: "picture-style";
      readonly style: PictureStyle | "";
      readonly clear: boolean;
    }
  /** The style reference turned on or off for new pictures, taken away, or a picture of a slideshow made it. */
  | { readonly type: "style-reference"; readonly use: boolean }
  | { readonly type: "style-reference"; readonly remove: true }
  | { readonly type: "style-reference"; readonly key: string }
  /** One spot of a picture of a slideshow remade: its mask as a PNG in base64, and what changes. */
  | {
      readonly type: "region-edit";
      readonly key: string;
      readonly mask: string;
      readonly prompt: string;
    }
  /** The answer to a step of the test of the devices, and what the user saw; for the step shown alone. */
  | {
      readonly type: "device-test";
      readonly test: string;
      readonly at: number;
      readonly answer: StepAnswer;
      readonly note: string;
    }
  | {
      readonly type: "run";
      readonly kind: PhoneShortcut["kind"];
      readonly shortcut: string;
      readonly values: Readonly<Record<string, string>>;
    };

/** What came of it: done, or why not. */
export interface PhoneActed {
  readonly ok: boolean;
  readonly message?: string;
  /** The steps after an answer that held back taking it back, which the user is asked about. */
  readonly later?: number;
}

/**
 * The push of Home Assistant that tells the phone that the agent is done or asks,
 * while no window and no page of a phone is in front: the address of Home Assistant,
 * its service of notify, and whether its token is in the keychain.
 */
export interface NotifyStatus {
  readonly url: string;
  readonly service: string;
  readonly token: boolean;
  /** Whether the system keeps keys at all, which the token needs. */
  readonly keychain: boolean;
}

/** What a note says as the agent ends its turn: that it is done, that it asks, or that it failed. */
export interface TurnNote {
  readonly kind: "done" | "asks" | "failed";
  readonly title: string;
  readonly message: string;
}

/** The longest message of a note, in characters. */
export const NOTE_LENGTH = 160;

/** Words as a note shows them: without the marks of Markdown, on one line, cut short. */
function plain(words: string): string {
  const flat = words
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return flat.length > NOTE_LENGTH
    ? `${flat.slice(0, NOTE_LENGTH - 1).trimEnd()}…`
    : flat;
}

/**
 * The note of the last turn of the chat: what failed, else the last message of the
 * agent, which asks where its last paragraph has a question mark.
 */
export function turnNote(
  entries: readonly (ChatEntry | PhoneEntry)[],
  text: Text,
): TurnNote {
  let said = "";
  for (let at = entries.length - 1; at >= 0; at -= 1) {
    const entry = entries[at] as ChatEntry | PhoneEntry;
    if (entry.type === "user" && !entry.steered) {
      break;
    }
    if (entry.type === "error" || (entry.type === "done" && !entry.ok)) {
      return {
        kind: "failed",
        title: text("phone.noteFailed"),
        message: plain(
          entry.type === "error"
            ? entry.message
            : entry.text || text("chat.stopped"),
        ),
      };
    }
    if (entry.type === "text" && !said && entry.text.trim()) {
      // Never what is only for the window, as a notification lies open on a locked phone.
      said = ("kept" in entry && entry.kept) || entry.text;
    }
  }
  // A question mark that ends a word, not one within an address.
  const asks = /\?(?![\w%&=/])/.test(
    said
      .trim()
      .split(/\n\s*\n/)
      .pop() as string,
  );
  return {
    kind: asks ? "asks" : "done",
    title: text(asks ? "phone.noteAsks" : "phone.noteDone"),
    message: plain(said) || text("phone.noteDoneMessage"),
  };
}

/** The most photos and sketches that go with a message of the phone. */
export const PHONE_FILES = 6;

/** A photo or a file that the phone sends with a message, or a sketch drawn there with its note. */
export interface PhoneFile {
  readonly name: string;
  readonly data: Uint8Array;
  readonly sketch?: SketchNote;
}

/** The longest side of the picture of the look that the phone gets, in pixels. */
export const LOOK_PIXELS = 1600;

/** The density of the picture of the look of a document: its longer side LOOK_PIXELS, from 20 to 300 dpi. */
export function lookDpi(document: Document): number {
  const longest = Math.max(document.artboard.width, document.artboard.height);
  return Math.min(300, Math.max(20, (LOOK_PIXELS / longest) * 25.4));
}

/** The key of a photo of the bed, which changes with each new photo. */
export function photoKey(src: string, taken: string): string {
  let hash = 2166136261;
  for (let at = 0; at < src.length; at += 997) {
    hash = Math.imul(hash ^ src.charCodeAt(at), 16777619) >>> 0;
  }
  return `${taken.replace(/[^0-9A-Za-z]/g, "")}-${src.length}-${hash.toString(36)}`;
}

/** How many characters of a picture its key reads, spread over all of it. */
const KEY_READS = 4096;

/**
 * The key of a picture of the canvas by its data URL, as the phone loads it: its length
 * and two hashes of some KEY_READS characters spread over it and of its last ones,
 * quick for a large one. It reads more of it than the key of a picture of the chat
 * does, as the agent changes the pictures of the drawing again and again.
 */
export function canvasPictureKey(src: string): string {
  const step = Math.max(1, Math.floor(src.length / KEY_READS));
  let first = 2166136261;
  let second = 5381;
  const read = (at: number) => {
    const code = src.charCodeAt(at);
    first = Math.imul(first ^ code, 16777619) >>> 0;
    second = (Math.imul(second, 33) + code) >>> 0;
  };
  for (let at = 0; at < src.length; at += step) {
    read(at);
  }
  for (let at = Math.max(0, src.length - 64); at < src.length; at += 1) {
    read(at);
  }
  return `${src.length.toString(36)}-${first.toString(36)}-${second.toString(36)}`;
}

/**
 * The sizes that the phone asks a picture of the canvas in, by the pixels of its longer
 * side: the smallest that is as large as the picture shows on its screen, so that a
 * canvas of many pictures loads a few small ones first, and a picture zoomed into
 * comes larger.
 */
export const PHONE_PICTURE_SIZES = [256, 512, 1024, 2048] as const;

/** The size that the phone asks for that the pixels fit in, of PHONE_PICTURE_SIZES; the largest where none is as large. */
export function phonePictureSize(pixels: number): number {
  return PHONE_PICTURE_SIZES.find((size) => size >= pixels) ?? 2048;
}

/** The address of a picture of the canvas on the server of the phone, by its key. */
export function canvasPictureAddress(key: string): string {
  return `/api/canvas-picture?key=${encodeURIComponent(key)}`;
}

/**
 * The canvas of a document for the phone, with the photo of the bed where the window
 * shows it, as the toggle Photo/Scan of its status bar says. Each picture comes by an
 * address that names it by its content, never with its data: the phone loads it small,
 * once, as it shows it, and keeps it (docs/phone.md).
 */
export function phoneCanvas(
  document: Document,
  photoShown = true,
): PhoneCanvas {
  // The place of each plate, and the size of each where they differ.
  const { width, height } = plateSlot(document);
  const { svg } = documentSvg(document, (picture) =>
    canvasPictureAddress(canvasPictureKey(picture.src)),
  );
  const inside = svg.slice(
    svg.indexOf(">", svg.indexOf("<svg")) + 1,
    svg.lastIndexOf("</svg>"),
  );
  // The photo where it lies on the canvas, under the plate that it belongs to.
  const bed = canvasBed(document);
  const photo = photoShown ? bed?.photo : undefined;
  const plates = document.plates ?? 1;
  return {
    width,
    height,
    ...(plates > 1 ? { plates } : {}),
    ...(document.plateNames ? { names: document.plateNames } : {}),
    ...(document.plateMachines
      ? {
          sizes: Array.from({ length: plates }, (_, at) => {
            const plate = plateArtboard(document, at);
            return { width: plate.width, height: plate.height };
          }),
        }
      : {}),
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

/**
 * The chat for the phone: the newest entries, each picture by its key, without its
 * data or its file, each file to download by the link that `link` gives it, without
 * its path, and the messages that wait for the agent's next step.
 */
export function phoneChat(
  log: ChatLog,
  working: boolean,
  waiting: readonly PhoneWaiting[] = [],
  link: (file: string, name: string) => string = () => "",
  chat = 0,
): PhoneChat {
  const first = log.dropped ?? 0;
  const from = Math.max(0, log.entries.length - PHONE_ENTRIES);
  return {
    entries: log.entries.slice(from).map((entry) => phoneEntryOf(entry, link)),
    working,
    ...(waiting.length > 0 ? { waiting } : {}),
    chat,
    start: first + from,
    first,
  };
}

/**
 * The chat for the phone as it changed since `before`, the log that the phones got
 * last, of the chat `beforeChat`: only the entries from the first that is new or
 * changed on, as a patch, where the phone has those before it; the newest entries
 * whole for another chat, or where the change lies before them.
 */
export function phoneChatChange(
  before: ChatLog | undefined,
  beforeChat: number | undefined,
  log: ChatLog,
  working: boolean,
  waiting: readonly PhoneWaiting[] = [],
  link: (file: string, name: string) => string = () => "",
  chat = 0,
): PhoneChat {
  const first = log.dropped ?? 0;
  const shownFrom = first + Math.max(0, log.entries.length - PHONE_ENTRIES);
  const beforeFirst = before?.dropped ?? 0;
  const beforeShown =
    beforeFirst + Math.max(0, (before?.entries.length ?? 0) - PHONE_ENTRIES);
  // Another chat, or one that the phone has not from where it starts now: whole.
  if (!before || beforeChat !== chat || shownFrom < beforeShown) {
    return phoneChat(log, working, waiting, link, chat);
  }
  // The phone has the entries from beforeShown on: the first that differs from them.
  let place = shownFrom;
  const end = Math.min(
    first + log.entries.length,
    beforeFirst + before.entries.length,
  );
  while (
    place < end &&
    log.entries[place - first] === before.entries[place - beforeFirst]
  ) {
    place += 1;
  }
  return {
    entries: log.entries
      .slice(place - first)
      .map((entry) => phoneEntryOf(entry, link)),
    working,
    ...(waiting.length > 0 ? { waiting } : {}),
    chat,
    start: place,
    first,
    patch: true,
  };
}

/**
 * The words written now for the phone that has `before` of them: those after it, or
 * all where they are others; null where none are written.
 */
export function writingChange(
  before: string,
  after: string,
): PhoneWriting | null {
  if (!after) {
    return null;
  }
  return after.startsWith(before)
    ? { at: before.length, text: after.slice(before.length) }
    : { at: 0, text: after };
}

/**
 * The words that the agent writes now, after an event of its turn: a piece of its
 * answer goes on them, a piece of a thought leaves them as they are, and anything else,
 * such as their entry of the chat or a tool, ends them.
 */
export function writingAfter(writing: string, event: unknown): string {
  const { type, kind, text } = (event ?? {}) as {
    type?: unknown;
    kind?: unknown;
    text?: unknown;
  };
  if (type !== "delta") {
    return "";
  }
  return kind === "text" && typeof text === "string" ? writing + text : writing;
}

/**
 * The block of the chat before a place, as the phone loads it as it is scrolled up:
 * at most PHONE_ENTRIES entries, none before the oldest that the chat still has.
 */
export function phoneOlder(
  log: ChatLog,
  before: number,
  link: (file: string, name: string) => string = () => "",
  chat = 0,
): PhoneOlder {
  const first = log.dropped ?? 0;
  const end = Math.min(Math.max(before - first, 0), log.entries.length);
  const from = Math.max(0, end - PHONE_ENTRIES);
  return {
    chat,
    start: first + from,
    entries: log.entries
      .slice(from, end)
      .map((entry) => phoneEntryOf(entry, link)),
  };
}

/**
 * An entry of the chat for the phone: a picture by its key, a file by its link, and a
 * call of a tool with no more of what it was given than the phone shows, the label of
 * a batch, as that can be a whole drawing.
 */
function phoneEntryOf(
  entry: ChatEntry,
  link: (file: string, name: string) => string,
): PhoneEntry {
  if (entry.type === "tool") {
    const label = (entry.input as { label?: unknown } | null | undefined)
      ?.label;
    return {
      type: "tool",
      id: entry.id,
      name: entry.name,
      input: typeof label === "string" ? { label } : null,
    };
  }
  if (entry.type === "download") {
    return { type: "download", ...downloadOf(entry, link) };
  }
  if (entry.type === "picture") {
    return { type: "picture", key: chatPictureKey(entry.src) };
  }
  if (entry.type === "views") {
    return {
      type: "views",
      title: entry.title,
      keys: entry.pictures.map((picture) => picture.key),
    };
  }
  if (entry.type === "pictures") {
    return {
      type: "pictures",
      keys: entry.pictures.map((picture) => picture.key),
      ...(entry.chosen === undefined ? {} : { chosen: entry.chosen }),
    };
  }
  return entry;
}

/** A file that the chat offers, for the phone: by the link that `link` gives it, without its path. */
function downloadOf(
  entry: ChatEntry & { readonly type: "download" },
  link: (file: string, name: string) => string,
): PhoneDownload {
  return {
    name: entry.name,
    size: entry.size,
    link: link(entry.file, entry.name),
    ...(entry.made === undefined ? {} : { made: entry.made }),
    ...(entry.guide ? { guide: true as const } : {}),
  };
}

/**
 * The pictures and the files of the whole chat, as Pictures and PDFs of the phone
 * shows them, as the window's does: the newest first, the pictures of a slideshow or
 * of views of the 3D model in their order, each picture once, by its key.
 */
export interface PhoneMedia {
  readonly pictures: readonly string[];
  readonly files: readonly PhoneDownload[];
}

/**
 * The pictures and the files of the whole chat for the phone, not only of its newest
 * entries that the chat of the phone shows; each file by the link that `link` gives it.
 */
export function phoneMedia(
  log: ChatLog,
  link: (file: string, name: string) => string = () => "",
): PhoneMedia {
  const pictures = new Set<string>();
  const files: PhoneDownload[] = [];
  for (const entry of [...log.entries].reverse()) {
    if (entry.type === "pictures" || entry.type === "views") {
      for (const picture of entry.pictures) {
        pictures.add(picture.key);
      }
    } else if (entry.type === "download") {
      files.push(downloadOf(entry, link));
    }
  }
  return { pictures: [...pictures], files };
}

/** The address that saves a picture of the chat whole, by `name` and the ending of its kind. */
export function pictureSaveAddress(key: string, name: string): string {
  return `${pictureAddress(key, false)}&save=${encodeURIComponent(name)}`;
}

/**
 * The key of a picture of the chat by its data URL, the same wherever the chat shows
 * it, in a slideshow or kept: a few of its characters, quick for a large one.
 */
export function chatPictureKey(src: string): string {
  return photoKey(src, "chat");
}

/** The address of a picture of the chat on the server of the phone: small, or whole. */
export function pictureAddress(key: string, small: boolean): string {
  return `/api/picture?key=${encodeURIComponent(key)}${small ? "&size=thumb" : ""}`;
}

/** The size that a picture goes as: its longer side at most `longest` pixels, never larger than it is. */
export function shrunk(
  width: number,
  height: number,
  longest = 2048,
): { readonly width: number; readonly height: number } {
  const factor = Math.min(1, longest / Math.max(width, height, 1));
  return {
    width: Math.max(1, Math.round(width * factor)),
    height: Math.max(1, Math.round(height * factor)),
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

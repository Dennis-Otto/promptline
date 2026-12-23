/**
 * What the phone's live view decides, apart from the page, so that the tests run it:
 * how this browser plays the video, whether and how it shows picture-in-picture, the
 * boxes of the video as they come in pieces, the codec of an init segment, how far
 * behind the newest picture the player may lag, and what the view says. live/index.ts
 * wires it to the page.
 *
 * Which way, as the research for docs/phone.md found (MDN, WebKit, Chrome Platform
 * Status, caniuse): Safari on the iPhone has no Media Source Extensions but plays HLS
 * by itself, and only a video that its own player plays keeps playing in
 * picture-in-picture while Safari's page sleeps behind the home screen; Chrome on
 * Android appends fragments by Media Source Extensions, under a second behind, and
 * keeps the page running in picture-in-picture. A browser with neither shows still
 * pictures. WebCodecs needs a secure context, which a page over plain http in the home
 * network isn't.
 */
import type { MessageKey } from "../../../shared/i18n.ts";
import type { LiveState } from "../../../shared/live.ts";
import type { PhoneLiveMode } from "../../../shared/phone.ts";

/** What the browser can, as the page finds it. */
export interface PlayFeatures {
  /** Media Source Extensions take the video's codec. */
  readonly mse: boolean;
  /** The video element plays HLS by itself. */
  readonly hls: boolean;
  /** WebKit's own picture-in-picture, as Safari has it. */
  readonly apple: boolean;
}

/** Where the page keeps a way that the user or a test chose instead. */
export const MODE_KEY = "promptline-live-mode";

/**
 * How this browser plays the live video: HLS on Apple's, whose player plays on in
 * picture-in-picture; else Media Source Extensions; else HLS; else still pictures. A
 * way kept under MODE_KEY wins, as the end-to-end test tries each.
 */
export function chooseMode(
  features: PlayFeatures,
  kept: string | null = null,
): PhoneLiveMode {
  if (kept === "mse" || kept === "hls" || kept === "jpeg") {
    return kept;
  }
  if (features.apple && features.hls) {
    return "hls";
  }
  return features.mse ? "mse" : features.hls ? "hls" : "jpeg";
}

/** What the browser has of picture-in-picture, as the page finds it. */
export interface PipFeatures {
  /** The standard API: requestPictureInPicture, and document.pictureInPictureEnabled. */
  readonly standard: boolean;
  /** WebKit's: webkitSetPresentationMode, and whether webkitSupportsPresentationMode says yes. */
  readonly webkit: boolean;
  readonly webkitAllowed: boolean;
  /** Whether the page runs from the home screen, as an app of its own. */
  readonly standalone: boolean;
}

/**
 * How the video goes into picture-in-picture: by WebKit's call, by the standard one, or
 * not at all. "app" is the iPhone's app on the home screen, where Safari would, but the
 * app can't (WebKit bugs 280627 and 303885): its standard API says it can while it
 * can't, and only WebKit's own answer tells, so the view tells to open Safari instead.
 */
export function pipWay(
  features: PipFeatures,
  mode: PhoneLiveMode,
): "webkit" | "standard" | "app" | "none" {
  if (mode === "jpeg") {
    return "none";
  }
  if (features.webkit && features.webkitAllowed) {
    return "webkit";
  }
  if (features.webkit && features.standalone) {
    return "app";
  }
  return features.standard ? "standard" : "none";
}

/**
 * The top-level boxes of an MP4 that comes in pieces, each whole: the init segment's
 * ftyp and moov, then a moof and an mdat for each picture.
 */
export class BoxReader {
  #rest = new Uint8Array(0);

  /** A piece that came; the boxes that are whole now. */
  push(piece: Uint8Array): Uint8Array[] {
    const bytes = new Uint8Array(this.#rest.length + piece.length);
    bytes.set(this.#rest);
    bytes.set(piece, this.#rest.length);
    const boxes: Uint8Array[] = [];
    let at = 0;
    while (at + 8 <= bytes.length) {
      const size = new DataView(
        bytes.buffer,
        bytes.byteOffset + at,
        4,
      ).getUint32(0);
      if (size < 8 || at + size > bytes.length) {
        break;
      }
      boxes.push(bytes.subarray(at, at + size));
      at += size;
    }
    this.#rest = bytes.slice(at);
    return boxes;
  }
}

/** The four letters of a box. */
export function boxType(box: Uint8Array): string {
  return String.fromCharCode(...box.subarray(4, 8));
}

/** The codec of an init segment's moov, from its avcC, such as avc1.42001f; null without one. */
export function codecOfInit(moov: Uint8Array): string | null {
  for (let at = 4; at + 8 <= moov.length; at += 1) {
    if (
      moov[at] === 0x61 &&
      moov[at + 1] === 0x76 &&
      moov[at + 2] === 0x63 &&
      moov[at + 3] === 0x43
    ) {
      const hex = (byte: number) => byte.toString(16).padStart(2, "0");
      return `avc1.${hex(moov[at + 5] as number)}${hex(moov[at + 6] as number)}${hex(moov[at + 7] as number)}`;
    }
  }
  return null;
}

/** Where the four letters of a box's type first stand in a box, or -1. */
function typeAt(box: Uint8Array, type: string): number {
  const [a, b, c, d] = [...type].map((letter) => letter.charCodeAt(0));
  for (let at = 4; at + 4 <= box.length; at += 1) {
    if (
      box[at] === a &&
      box[at + 1] === b &&
      box[at + 2] === c &&
      box[at + 3] === d
    ) {
      return at;
    }
  }
  return -1;
}

/**
 * The pictures of an init segment's moov: their size, from its avc1, as "640x480", and
 * whether the matrix of the track turns them a quarter, as Promptline turns the close
 * camera; null without them.
 */
export function pictureOfInit(
  moov: Uint8Array,
): { size: string; turned: boolean } | null {
  const entry = typeAt(moov, "avc1");
  const header = typeAt(moov, "tkhd");
  if (entry < 0 || header < 0 || entry + 32 > moov.length) {
    return null;
  }
  const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
  return {
    size: `${view.getUint16(entry + 28)}x${view.getUint16(entry + 30)}`,
    // The first number of the matrix of a version 0 tkhd: none for a quarter turn.
    turned: view.getInt32(header + 44) === 0,
  };
}

/**
 * Whether the page turns the video itself: where the player shows lying pictures that
 * their track turns, as a player that leaves the matrix aside does. The pictures are
 * known by their size, as each init segment gave it, so that the last pictures of the
 * other camera, still showing after a switch, stay as they are; a size that no init
 * segment gave, as with HLS, goes by the camera chosen.
 */
export function turnsItself(
  seen: ReadonlyMap<string, boolean>,
  width: number,
  height: number,
  near: boolean,
): boolean {
  return width > height && (seen.get(`${width}x${height}`) ?? near);
}

/** How far behind the newest picture the player may lag before it jumps ahead, and where it jumps to, in s. */
export const EDGE = { lag: 1.5, behind: 0.3 } as const;

/**
 * Where the player jumps to, to show what the camera sees now: into what it holds of the
 * video where it stands before it, as a page that joins does, or close to its end where
 * it lags too far; null where it is close enough, or holds nothing yet.
 */
export function edgeJump(
  held: { readonly start: number; readonly end: number } | null,
  now: number,
): number | null {
  if (!held) {
    return null;
  }
  if (now < held.start) {
    return Math.max(held.start, held.end - EDGE.behind);
  }
  return held.end - now > EDGE.lag
    ? Math.max(held.start, held.end - EDGE.behind)
    : null;
}

/** The longest that the page waits before it asks for the video once more, in ms. */
const ASK_AT_LATEST = 15_000;

/**
 * How long the page waits before it asks Promptline for the video once more, after so
 * many asks in a row that Promptline didn't answer or refused, in ms: a second, then
 * twice as long each time, so that a page whose Promptline is closed rests.
 */
export function askAgainAfter(refused: number): number {
  return Math.min(ASK_AT_LATEST, 1000 * 2 ** (refused - 1));
}

/**
 * How long the view shows the last picture as live, in ms: a laser that a phone shows as
 * it was, as the Wi-Fi broke off, looks fine and may burn.
 */
export const STILL_AFTER = 3000;

/** Whether the video stands still: it went on last too long ago. */
export function standsStill(movedAt: number, now: number): boolean {
  return now - movedAt > STILL_AFTER;
}

/** How long a video may take to its first picture, in ms, before the page plays it anew. */
export const FIRST_WITHIN = 15_000;

/**
 * Whether the page plays the video anew, as Promptline answers again: one that stood
 * still at once, as its connection of before may never say that it is gone, and one
 * that showed no picture yet once it had its time; the video of a camera that films.
 */
export function playsAnew(
  state: LiveState | undefined,
  playing: boolean,
  stood: boolean,
  since: number,
): boolean {
  return state === "live" && !playing && (stood || since > FIRST_WITHIN);
}

/** How much of the video the player keeps behind it, in s; older parts are let go. */
export const KEEP_BEHIND = 10;

/** What the view says of the video and why it shows none, or null where the picture says it. */
export function liveNoteKey(
  state: LiveState,
  playing: boolean,
): MessageKey | null {
  switch (state) {
    case "live":
      return playing ? null : "live.starting";
    case "starting":
      return "live.starting";
    case "paused":
      return "live.paused";
    case "elsewhere":
      return "live.elsewhere";
    case "unavailable":
      return "live.unavailable";
    default:
      return "live.off";
  }
}

/**
 * The pictures a second over the last second, from the times in ms that pictures showed;
 * null where that says nothing: before the first of them is a second old, as the video
 * just began, and where none was told in that second though it may play on, as in a
 * browser that tells none. A view that plays never says 0.
 */
export function picturesPerSecond(
  times: readonly number[],
  now: number,
): number | null {
  if (times[0] === undefined || times[0] > now - 1000) {
    return null;
  }
  return (
    times.filter((time) => time > now - 1000 && time <= now).length || null
  );
}

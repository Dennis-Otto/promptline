/**
 * The X1's live video on the phones, as Promptline passes it on: only Promptline talks
 * to the laser, and every phone watches the same video, remuxed once into fragmented
 * MP4 however many phones watch. A phone's page plays it in one of three ways, which it
 * chooses by what its browser can (docs/phone.md):
 * - mse: one long answer of fragments, each picture as it comes, which Media Source
 *   Extensions append, as in Chrome on Android: under a second behind the laser;
 * - hls: a playlist of segments of about a second, which Safari plays by itself and
 *   keeps playing in picture-in-picture over the home screen: about four seconds behind;
 * - jpeg: where a browser plays neither, about ten still pictures a second, which the
 *   window's worker of the live video makes, as server-sent events.
 * Each page that watches holds a watch with a key of its own, which the addresses of
 * its video carry, so that Safari's player, which asks for them by itself, is known.
 * A watch counts while its page is in front or in picture-in-picture and it was heard
 * from lately; the video runs while any watch counts. A phone in front stops after 10
 * minutes without a touch, as the window does; one in picture-in-picture after 30.
 */
import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { BedCamera } from "../../shared/document/bed.ts";
import {
  LIVE_IDLE,
  type LiveStatus,
  type LiveUnit,
} from "../../shared/live.ts";
import { HlsLive } from "../../shared/live-hls.ts";
import { LiveRemux, type Mp4Part } from "../../shared/live-mp4.ts";
import {
  PHONE_LIVE_MODES,
  type PhoneLiveAsk,
  type PhoneLiveMode,
  type PhoneLiveState,
} from "../../shared/phone.ts";
import type { LiveHost } from "../x1/live-ipc.ts";

/** The live video as the phones hear of it, with what the chat last asked of them. */
export function phoneLiveState(
  host: Pick<LiveHost, "live" | "available">,
  asked: PhoneLiveAsk,
): PhoneLiveState {
  const { status, camera } = host.live;
  return {
    paired: host.available(),
    state: status.state,
    camera: status.camera ?? camera,
    asked,
  };
}

/** How long a watch counts after the last sign of its page, in ms. */
export const LEASE = 10_000;

/**
 * How long a phone in picture-in-picture watches after its last touch, in ms: half an
 * hour, as long as a long engraving, so that a window forgotten on the home screen
 * doesn't keep the X1's camera from other clients and the phone's battery busy all day.
 */
export const PIP_LIMIT = 30 * 60_000;

/** How long an ended watch stays to say why it ended, in ms. */
export const ENDED_KEPT = 60_000;

/** How many bytes may wait for a slow phone before it skips to the next picture to start at. */
export const BACKLOG = 4 * 1024 * 1024;

/** How many bytes of still pictures may wait for a slow phone before it skips some. */
export const FRAME_BACKLOG = 1024 * 1024;

/** How often the watches are looked at, in ms. */
export const LOOK_EVERY = 1000;

/** What the phones take of the live video: who watches, how it stands, and its units. */
export interface PhoneLiveSource {
  readonly status: LiveStatus;
  /** The camera that everyone watches. */
  readonly camera: BedCamera;
  onStatus(listener: (status: LiveStatus) => void): () => void;
  watch(send: (unit: LiveUnit) => void): () => void;
  /** Whether a phone watches, the camera that one chose, and `again` to try once more. */
  phones(on: boolean, camera?: BedCamera, again?: boolean): Promise<unknown>;
}

/** The time, and a timer that runs every so many ms until stopped. */
export interface PhoneLiveClock {
  now(): number;
  every(run: () => void, ms: number): () => void;
}

/** An answer that the video goes out on, as node:http's is. */
export interface LiveOut {
  write(bytes: Uint8Array | string): unknown;
  end(): unknown;
  readonly writableLength: number;
}

/** What a page asks of the live video: to watch it or no more, how, and what it does. */
export interface LiveAsk {
  readonly on: boolean;
  /** The key of the page's watch, which it got before. */
  readonly watcher?: string;
  /** Another camera, for everyone. */
  readonly camera?: BedCamera;
  readonly mode?: PhoneLiveMode;
  /** Whether the page's video is in picture-in-picture, and the page in front. */
  readonly pip?: boolean;
  readonly visible?: boolean;
  /** Whether the user touched the page since it last said. */
  readonly touched?: boolean;
  /** "Try again", where the video was refused. */
  readonly again?: boolean;
}

/** Why a watch ended by itself: no touch for a while in front, or picture-in-picture too long. */
export type LiveWatchEnd = "idle" | "pip";

/** What the page hears: the key of its watch, or null; and why it ended, where it did. */
export interface LiveAnswer {
  readonly watcher: string | null;
  readonly ended: LiveWatchEnd | null;
}

/** What a page asks, its fields checked; null for anything else. */
export function liveAskOf(raw: unknown): LiveAsk | null {
  const body = raw as Record<string, unknown> | null;
  if (typeof body?.on !== "boolean") {
    return null;
  }
  const flags = ["pip", "visible", "touched", "again"] as const;
  if (
    (body.watcher !== undefined &&
      (typeof body.watcher !== "string" || body.watcher.length > 64)) ||
    (body.camera !== undefined &&
      body.camera !== "far" &&
      body.camera !== "near") ||
    (body.mode !== undefined &&
      !PHONE_LIVE_MODES.includes(body.mode as PhoneLiveMode)) ||
    flags.some(
      (flag) => body[flag] !== undefined && typeof body[flag] !== "boolean",
    )
  ) {
    return null;
  }
  return body as unknown as LiveAsk;
}

/** An answer that a page plays from: its fragments, or its still pictures. */
interface Out {
  readonly out: LiveOut;
  readonly frames: boolean;
  /** The video whose init segment it got, and whether it got a picture to start at. */
  stream: number | null;
  started: boolean;
}

/** A page that watches. */
interface Watcher {
  readonly key: string;
  readonly phone: string;
  mode: PhoneLiveMode;
  pip: boolean;
  visible: boolean;
  /** When the page was last heard from, and last touched, in ms. */
  beat: number;
  touched: number;
  ended: LiveWatchEnd | null;
  endedAt: number;
  /** The segments as they stood when the watch ended, which its player still takes. */
  last: HlsLive | null;
  readonly outs: Set<Out>;
}

export class PhoneLive {
  readonly #watchers = new Map<string, Watcher>();
  #remux = new LiveRemux();
  readonly #hls = new HlsLive();
  #unwatch: (() => void) | null = null;
  #stopLook: (() => void) | null = null;
  #wanted = false;
  #framing = false;

  private readonly source: PhoneLiveSource;
  private readonly clock: PhoneLiveClock;
  private readonly framesWanted: (on: boolean) => void;
  private readonly newKey: () => string;

  constructor(
    source: PhoneLiveSource,
    clock: PhoneLiveClock,
    // Asks the window for still pictures of the video, for the phones that need them.
    framesWanted: (on: boolean) => void = () => undefined,
    newKey: () => string = () => randomBytes(16).toString("hex"),
  ) {
    this.source = source;
    this.clock = clock;
    this.framesWanted = framesWanted;
    this.newKey = newKey;
    source.onStatus((status) => {
      // A video that stops or pauses ends its last picture.
      if (status.state !== "live") {
        this.#deliver(this.#remux.end());
      }
    });
  }

  /** Whether a phone watches now. */
  get watching(): boolean {
    return this.#wanted;
  }

  /** The phone that a watch belongs to, by its key; undefined for none. */
  phoneOf(key: string): string | undefined {
    return this.#watchers.get(key)?.phone;
  }

  /** What a page of a phone asks: to watch, how, another camera, or to stop. */
  ask(phone: string, ask: LiveAsk): LiveAnswer {
    const now = this.clock.now();
    const known = ask.watcher ? this.#watchers.get(ask.watcher) : undefined;
    const mine = known?.phone === phone ? known : undefined;
    // A watch that ended by itself stays ended: the page hears why, and the user starts anew.
    const ended = mine?.ended ?? null;
    if (!ask.on || ended) {
      if (mine) {
        this.#remove(mine);
      }
      this.#update();
      return { watcher: null, ended: ask.on ? ended : null };
    }
    let watcher = mine;
    if (!watcher) {
      watcher = {
        key: this.newKey(),
        phone,
        mode: "mse",
        pip: false,
        visible: true,
        beat: now,
        touched: now,
        ended: null,
        endedAt: 0,
        last: null,
        outs: new Set(),
      };
      this.#watchers.set(watcher.key, watcher);
    }
    // Into picture-in-picture is a touch too.
    if (ask.touched || (ask.pip && !watcher.pip)) {
      watcher.touched = now;
    }
    watcher.mode = ask.mode ?? watcher.mode;
    watcher.pip = ask.pip ?? watcher.pip;
    watcher.visible = ask.visible ?? watcher.visible;
    watcher.beat = now;
    if (ask.camera || ask.again) {
      this.#wanted = true;
      void this.source.phones(true, ask.camera, ask.again === true);
    }
    this.#update();
    return { watcher: watcher.key, ended: null };
  }

  /**
   * The fragments of the video for a page with Media Source Extensions, from the init
   * segment and the next picture to start at; gives what ends it, or null for a key
   * that is no watch.
   */
  stream(key: string, out: LiveOut): (() => void) | null {
    return this.#open(key, out, false);
  }

  /** The still pictures of the video for a page that plays no video, as server-sent events. */
  frames(key: string, out: LiveOut): (() => void) | null {
    return this.#open(key, out, true);
  }

  #open(key: string, out: LiveOut, frames: boolean): (() => void) | null {
    const watcher = this.#watchers.get(key);
    if (!watcher || watcher.ended) {
      return null;
    }
    const opened: Out = { out, frames, stream: null, started: false };
    watcher.outs.add(opened);
    watcher.beat = this.clock.now();
    const init = this.#remux.init;
    if (!frames && init) {
      this.#send(opened, init);
    }
    this.#update();
    return () => {
      watcher.outs.delete(opened);
      this.#update();
    };
  }

  /**
   * The playlist of HLS for a watch, of the newest video of a camera if one is named:
   * null for a key that is no watch, "" before the first segment of it.
   */
  playlist(key: string, camera?: BedCamera): string | null {
    const watcher = this.#heard(key);
    if (!watcher) {
      return null;
    }
    return (
      this.#segments(watcher).playlist(
        `?w=${key}`,
        watcher.ended !== null,
        camera,
      ) ?? ""
    );
  }

  /** A segment of HLS by its number, or an init segment by its video; null where there is none. */
  segment(key: string, n: number): Uint8Array | null {
    const watcher = this.#heard(key);
    return watcher ? this.#segments(watcher).segment(n) : null;
  }

  init(key: string, stream: number): Uint8Array | null {
    const watcher = this.#heard(key);
    return watcher ? this.#segments(watcher).init(stream) : null;
  }

  /** The segments of HLS for a watch: those that come, or those that it ended with. */
  #segments(watcher: Watcher): HlsLive {
    return watcher.last ?? this.#hls;
  }

  /** A watch by its key, heard from now. */
  #heard(key: string): Watcher | undefined {
    const watcher = this.#watchers.get(key);
    if (watcher) {
      watcher.beat = this.clock.now();
    }
    return watcher;
  }

  /** A still picture of the video from the window, as JPEG, for the pages that show still pictures. */
  frame(jpeg: Uint8Array): void {
    const message = `data: ${Buffer.from(jpeg).toString("base64")}\n\n`;
    for (const watcher of this.#watchers.values()) {
      for (const out of watcher.outs) {
        if (out.frames && out.out.writableLength <= FRAME_BACKLOG) {
          out.out.write(message);
        }
      }
    }
  }

  /** Ends every watch of a phone, as it was taken off the list. */
  drop(phone: string): void {
    for (const watcher of [...this.#watchers.values()]) {
      if (watcher.phone === phone) {
        this.#remove(watcher);
      }
    }
    this.#update();
  }

  /** Ends every watch, as the server of the phone stops. */
  close(): void {
    for (const watcher of [...this.#watchers.values()]) {
      this.#remove(watcher);
    }
    this.#update();
  }

  /** Looks at each watch: ends the ones that went too long, forgets the ones long gone. */
  look(): void {
    const now = this.clock.now();
    for (const watcher of [...this.#watchers.values()]) {
      if (watcher.ended) {
        if (now - watcher.endedAt >= ENDED_KEPT) {
          this.#remove(watcher);
        }
        continue;
      }
      const since = now - watcher.touched;
      if (watcher.pip ? since >= PIP_LIMIT : since >= LIVE_IDLE) {
        watcher.ended = watcher.pip ? "pip" : "idle";
        watcher.endedAt = now;
        // With the last watch the video stops and its segments go, but a player in
        // picture-in-picture, whose page sleeps, stops only at the end of its playlist.
        watcher.last = watcher.mode === "hls" ? this.#hls.copy() : null;
        this.#endOuts(watcher);
      } else if (
        !this.#counts(watcher, now) &&
        now - watcher.beat >= ENDED_KEPT
      ) {
        this.#remove(watcher);
      }
    }
    this.#update();
  }

  /** Whether a watch counts: not ended, its page in front or in picture-in-picture, and heard from lately or playing in picture-in-picture. */
  #counts(watcher: Watcher, now: number): boolean {
    return (
      watcher.ended === null &&
      (watcher.visible || watcher.pip) &&
      (now - watcher.beat <= LEASE || (watcher.pip && watcher.outs.size > 0))
    );
  }

  #remove(watcher: Watcher): void {
    this.#watchers.delete(watcher.key);
    this.#endOuts(watcher);
  }

  #endOuts(watcher: Watcher): void {
    for (const out of watcher.outs) {
      out.out.end();
    }
    watcher.outs.clear();
  }

  /**
   * Tells the video whether a phone watches, takes its units while a phone plays them,
   * asks the window for still pictures while a page shows them, and looks at the
   * watches every second while there are any.
   */
  #update(): void {
    const now = this.clock.now();
    const counting = [...this.#watchers.values()].filter((watcher) =>
      this.#counts(watcher, now),
    );
    const wanted = counting.length > 0;
    if (wanted !== this.#wanted) {
      this.#wanted = wanted;
      void this.source.phones(wanted);
    }
    const playing = counting.some((watcher) => watcher.mode !== "jpeg");
    if (playing && !this.#unwatch) {
      this.#unwatch = this.source.watch((unit) =>
        this.#deliver(this.#remux.push(unit, this.clock.now())),
      );
    } else if (!playing && this.#unwatch) {
      this.#unwatch();
      this.#unwatch = null;
      // Nobody plays: the next video starts afresh, and nothing is kept for it.
      this.#remux.reset();
      this.#hls.reset();
    }
    const framing = counting.some((watcher) => watcher.mode === "jpeg");
    if (framing !== this.#framing) {
      this.#framing = framing;
      this.framesWanted(framing);
    }
    if (this.#watchers.size > 0 && !this.#stopLook) {
      this.#stopLook = this.clock.every(() => this.look(), LOOK_EVERY);
    } else if (this.#watchers.size === 0 && this.#stopLook) {
      this.#stopLook();
      this.#stopLook = null;
    }
  }

  /** The parts of the remux to the playlist and to each page that plays the fragments. */
  #deliver(parts: readonly Mp4Part[]): void {
    for (const part of parts) {
      this.#hls.add(part);
      for (const watcher of this.#watchers.values()) {
        for (const out of watcher.outs) {
          if (!out.frames) {
            this.#send(out, part);
          }
        }
      }
    }
  }

  /**
   * A part to one page: an init segment always, a fragment of its video from a picture
   * to start at on; where too much waits for a slow phone, it skips to the next.
   */
  #send(out: Out, part: Mp4Part): void {
    if (part.kind === "init") {
      out.out.write(part.data);
      out.stream = part.stream;
      out.started = false;
      return;
    }
    if (part.stream !== out.stream || (!out.started && !part.key)) {
      return;
    }
    if (out.out.writableLength > BACKLOG) {
      out.started = false;
      return;
    }
    out.started = true;
    out.out.write(part.data);
  }
}

/** The headers of the answers of the video: never kept, never sniffed. */
const MEDIA = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

/**
 * Answers a request of a phone for the live video, under /api/live: POST to watch or
 * stop, with the phone's cookie; the video itself by the key of a watch in `w`, which
 * Safari's player carries without the page, and with a cookie only of the same phone.
 */
export async function serveLive(
  live: PhoneLive,
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
  phone: string | undefined,
  body: () => Promise<unknown>,
): Promise<void> {
  const send = (status: number, type: string, data: string | Uint8Array) => {
    response.writeHead(status, { ...MEDIA, "content-type": type }).end(data);
  };
  const json = (status: number, value: unknown) =>
    send(status, "application/json", JSON.stringify(value));
  if (request.method === "POST" && url.pathname === "/api/live") {
    const ask = phone ? liveAskOf(await body()) : null;
    if (!phone) {
      json(401, { error: "pair" });
    } else if (!ask) {
      json(400, { error: "live" });
    } else {
      json(200, live.ask(phone, ask));
    }
    return;
  }
  const key = url.searchParams.get("w") ?? "";
  const owner = live.phoneOf(key);
  if (request.method !== "GET" || !owner || (phone && phone !== owner)) {
    json(401, { error: "watch" });
    return;
  }
  const path = url.pathname.slice("/api/live/".length);
  const numbered = /^(?:init-(\d{1,9})\.mp4|s-(\d{1,9})\.m4s)$/.exec(path);
  if (path === "stream" || path === "frames") {
    const frames = path === "frames";
    response.writeHead(200, {
      ...MEDIA,
      "content-type": frames ? "text/event-stream" : "video/mp4",
    });
    // The page hears at once that its stream is open, before the first picture.
    response.flushHeaders();
    const stop = frames
      ? live.frames(key, response)
      : live.stream(key, response);
    if (stop) {
      request.on("close", stop);
    } else {
      response.end();
    }
  } else if (path === "live.m3u8") {
    const camera = url.searchParams.get("c");
    const listed = live.playlist(
      key,
      camera === "near" || camera === "far" ? camera : undefined,
    );
    if (listed) {
      send(200, "application/vnd.apple.mpegurl", listed);
    } else {
      json(404, { error: "waiting" });
    }
  } else if (numbered) {
    const data = numbered[1]
      ? live.init(key, Number(numbered[1]))
      : live.segment(key, Number(numbered[2]));
    if (data) {
      send(200, "video/mp4", data);
    } else {
      json(404, { error: "segment" });
    }
  } else {
    json(404, { error: "missing" });
  }
}

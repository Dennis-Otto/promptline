/**
 * The X1's live video as HLS, which Safari on the iPhone plays by itself and keeps
 * playing in picture-in-picture: the fragments of live-mp4.ts cut into segments of
 * about a second at the pictures that a decoder starts at, and a playlist of the newest
 * of them, as RFC 8216 describes a live playlist with fragmented MP4. Plain HTTP has no
 * low-latency HLS, which needs HTTP/2, so a player starts three segments behind the
 * newest: about four seconds behind the laser. A new video, as of the other camera,
 * comes after a discontinuity with its own init segment; a playlist for a camera names
 * only the newest video, of that camera, as Safari on the iPhone keeps the size of the
 * pictures before a discontinuity and stretches those after it.
 */
import type { BedCamera } from "./document/bed.ts";
import type { Mp4Fragment, Mp4Part } from "./live-mp4.ts";
import { joined, TIMESCALE } from "./live-mp4.ts";

/** The longest segment, in seconds, as the playlist says it. */
export const TARGET = 1;

/** A segment is cut at a picture to start at once it lasts this long, in seconds. */
export const CUT_AFTER = 0.5;

/** A segment is cut at any picture rather than last longer than this, in seconds, which still rounds to TARGET. */
export const LONGEST = TARGET + 0.45;

/** How many segments the playlist names, and how many more stay for a player that asks late. */
export const LISTED = 6;
export const KEPT = 10;

/** A segment of the live video: its number, its video, how long it lasts in seconds, and its bytes. */
export interface Segment {
  readonly n: number;
  readonly stream: number;
  readonly duration: number;
  readonly data: Uint8Array;
  /** Whether a new video starts with it, after another. */
  readonly discontinuity: boolean;
}

/** A segment still growing. */
interface Open {
  readonly n: number;
  readonly stream: number;
  readonly discontinuity: boolean;
  ticks: number;
  readonly parts: Uint8Array[];
}

export class HlsLive {
  readonly #segments: Segment[] = [];
  readonly #inits = new Map<number, Uint8Array>();
  /** The camera of each video, by its number, as its init segment says. */
  readonly #cameras = new Map<number, BedCamera>();
  #open: Open | null = null;
  #next = 0;
  /** How many discontinuities left the playlist. */
  #gone = 0;
  /** The video of the last segment, to know where a new one starts. */
  #stream: number | null = null;

  /** Takes an init segment or a fragment of the remux. */
  add(part: Mp4Part): void {
    if (part.kind === "init") {
      this.#inits.set(part.stream, part.data);
      this.#cameras.set(part.stream, part.camera);
      return;
    }
    const open = this.#open;
    const seconds = (ticks: number) => ticks / TIMESCALE;
    if (
      open &&
      (part.stream !== open.stream ||
        (part.key && seconds(open.ticks) >= CUT_AFTER) ||
        seconds(open.ticks + part.duration) > LONGEST)
    ) {
      this.#close(open);
    }
    if (!this.#open) {
      this.#start(part);
    }
    const growing = this.#open as Open;
    growing.parts.push(part.data);
    growing.ticks += part.duration;
  }

  #start(part: Mp4Fragment): void {
    this.#open = {
      n: this.#next,
      stream: part.stream,
      discontinuity: this.#stream !== null && this.#stream !== part.stream,
      ticks: 0,
      parts: [],
    };
    this.#next += 1;
    this.#stream = part.stream;
  }

  #close(open: Open): void {
    this.#open = null;
    this.#segments.push({
      n: open.n,
      stream: open.stream,
      duration: open.ticks / TIMESCALE,
      data: joined(open.parts),
      discontinuity: open.discontinuity,
    });
    while (this.#segments.length > KEPT) {
      if (this.#segments.shift()?.discontinuity) {
        this.#gone += 1;
      }
    }
    // The inits that no segment kept names any more go.
    const streams = new Set(this.#segments.map((segment) => segment.stream));
    streams.add(open.stream);
    for (const stream of this.#inits.keys()) {
      if (!streams.has(stream) && stream < open.stream) {
        this.#inits.delete(stream);
        this.#cameras.delete(stream);
      }
    }
  }

  /** The segments that the playlist names now. */
  #listed(): Segment[] {
    return this.#segments.slice(-LISTED);
  }

  /**
   * The playlist of the newest segments, each address followed by `query`, such as the
   * key of the phone's watch; ended where the phone's watch ended, so that its player
   * stops; null before the first segment. For a camera, only the segments of the newest
   * video, and null until that is the camera's: a player that starts on it never
   * crosses a discontinuity into pictures of another size.
   */
  playlist(query = "", ended = false, camera?: BedCamera): string | null {
    let listed = this.#listed();
    const newest = this.#segments.at(-1);
    if (camera && !ended) {
      if (!newest || this.#cameras.get(newest.stream) !== camera) {
        return null;
      }
      listed = listed.filter((segment) => segment.stream === newest.stream);
    }
    const first = listed[0];
    if (!first) {
      return null;
    }
    // The discontinuities up to the first listed, its own too, which the player counts on.
    const before = this.#segments
      .slice(0, this.#segments.length - listed.length + 1)
      .filter((segment) => segment.discontinuity).length;
    const lines = [
      "#EXTM3U",
      "#EXT-X-VERSION:7",
      `#EXT-X-TARGETDURATION:${TARGET}`,
      `#EXT-X-MEDIA-SEQUENCE:${first.n}`,
      `#EXT-X-DISCONTINUITY-SEQUENCE:${this.#gone + before}`,
    ];
    for (const [index, segment] of listed.entries()) {
      if (index > 0 && segment.discontinuity) {
        lines.push("#EXT-X-DISCONTINUITY");
      }
      if (index === 0 || segment.discontinuity) {
        lines.push(`#EXT-X-MAP:URI="init-${segment.stream}.mp4${query}"`);
      }
      lines.push(
        `#EXTINF:${segment.duration.toFixed(3)},`,
        `s-${segment.n}.m4s${query}`,
      );
    }
    if (ended) {
      lines.push("#EXT-X-ENDLIST");
    }
    return `${lines.join("\n")}\n`;
  }

  /** The bytes of a segment by its number, while it is kept; null otherwise. */
  segment(n: number): Uint8Array | null {
    return this.#segments.find((segment) => segment.n === n)?.data ?? null;
  }

  /** The init segment of a video by its number, while a kept segment needs it; null otherwise. */
  init(stream: number): Uint8Array | null {
    return this.#inits.get(stream) ?? null;
  }

  /** The segments as they stand now, for a player whose watch ended, which plays them to their end. */
  copy(): HlsLive {
    const copy = new HlsLive();
    copy.#segments.push(...this.#segments);
    for (const [stream, data] of this.#inits) {
      copy.#inits.set(stream, data);
    }
    copy.#gone = this.#gone;
    return copy;
  }

  /** Forgets every segment, as no phone watches any more; the numbers go on. */
  reset(): void {
    this.#gone += this.#segments.filter(
      (segment) => segment.discontinuity,
    ).length;
    if (this.#segments.length > 0 || this.#open) {
      // The next video comes after a discontinuity, whatever a player kept.
      this.#gone += 1;
    }
    this.#segments.length = 0;
    this.#inits.clear();
    this.#cameras.clear();
    this.#open = null;
    this.#stream = null;
  }
}

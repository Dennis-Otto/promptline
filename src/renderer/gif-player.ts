/**
 * The animations of the chat, the views of the 3D model as GIFs, played at the tempo
 * that the user sets under each, in the window and on the phone: the GIF read here,
 * frame by frame, as a browser draws it (each frame over those before, its clear
 * pixels leaving them, then cleared or put back as its disposal says), and the bar of
 * the tempo. Plain functions, so that the tests read the same frames; gif-tempo/index.ts
 * wires them to the pages, as docs/mcp.md and docs/phone.md say.
 */
import { Pause, Play } from "lucide";
import { base64Bytes } from "../shared/base64.ts";
import { formatNumber, type Locale, type Text } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconOfSize } from "./page.ts";

/** A frame of a GIF as its file holds it, its pixels still packed. */
export interface GifFrame {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  /** How long it shows at 1×, in ms, as a browser shows it. */
  readonly delay: number;
  /** What becomes of it before the next frame: 2 clears it, 3 puts back what it covered; else it stays. */
  readonly disposal: number;
  /** The index of its clear pixels, which leave what lies under them; -1 for none. */
  readonly transparent: number;
  /** Its colours, red, green and blue each. */
  readonly palette: Uint8Array;
  /** Whether its rows come in the four passes of an interlaced GIF. */
  readonly interlaced: boolean;
  /** The least size of its codes, as LZW packed them. */
  readonly minimumCode: number;
  readonly data: Uint8Array;
}

/** A GIF: its size, its frames, and how often it plays, 0 for round and round. */
export interface Gif {
  readonly width: number;
  readonly height: number;
  readonly frames: readonly GifFrame[];
  readonly plays: number;
}

/** How long a frame shows, in ms, by its delay in hundredths: as browsers do, 100 ms for 0 or 1. */
export function frameDelay(hundredths: number): number {
  return hundredths <= 1 ? 100 : hundredths * 10;
}

/**
 * The most pixels of a GIF that plays here, and of each frame of it, 4096 × 4096: a
 * larger one, whose canvas would take hundreds of MB, stays the picture as the page shows
 * it.
 */
export const MAX_GIF_PIXELS = 4096 * 4096;

/**
 * The GIF that bytes hold, each frame still packed; null for bytes of another kind, a
 * GIF without a frame or one larger than MAX_GIF_PIXELS, or with a frame that is. A GIF
 * cut short keeps the frames it has.
 */
export function parseGif(bytes: Uint8Array): Gif | null {
  const byte = (at: number) => bytes[at] ?? 0;
  const word = (at: number) => byte(at) | (byte(at + 1) << 8);
  const ascii = (at: number, length: number) =>
    String.fromCharCode(...bytes.subarray(at, at + length));
  if (!/^GIF8[79]a$/.test(ascii(0, 6))) {
    return null;
  }
  const width = word(6);
  const height = word(8);
  /** A table of colours after a byte of flags that says whether there is one, and its size. */
  const table = (flags: number, at: number) =>
    flags & 0x80
      ? bytes.subarray(at, at + 3 * (2 << (flags & 7)))
      : new Uint8Array(0);
  const global = table(byte(10), 13);
  let at = 13 + global.length;
  /** Past the blocks of data from at, up to the empty one that ends them. */
  const skip = () => {
    while (byte(at) !== 0) {
      at += byte(at) + 1;
    }
    at += 1;
  };
  const frames: GifFrame[] = [];
  let plays = 1;
  let control = { delay: 0, disposal: 0, transparent: -1 };
  // Up to the end of the GIF, which bytes past their end also are.
  while (byte(at) !== 0x3b) {
    const kind = byte(at);
    if (kind === 0x21) {
      const label = byte(at + 1);
      at += 2;
      if (label === 0xf9) {
        const flags = byte(at + 1);
        control = {
          delay: word(at + 2),
          disposal: (flags >> 2) & 7,
          transparent: flags & 1 ? byte(at + 4) : -1,
        };
      } else if (
        label === 0xff &&
        ascii(at + 1, 11) === "NETSCAPE2.0" &&
        byte(at + 13) === 1
      ) {
        // How often it plays again after the first time: 0 for ever.
        const again = word(at + 14);
        plays = again === 0 ? 0 : again + 1;
      }
      skip();
    } else if (kind === 0x2c) {
      const flags = byte(at + 9);
      const local = table(flags, at + 10);
      const start = at;
      at += 10 + local.length;
      const minimumCode = byte(at);
      at += 1;
      const parts: Uint8Array[] = [];
      while (byte(at) !== 0) {
        parts.push(bytes.subarray(at + 1, at + 1 + byte(at)));
        at += byte(at) + 1;
      }
      at += 1;
      const data = new Uint8Array(
        parts.reduce((sum, part) => sum + part.length, 0),
      );
      parts.reduce((offset, part) => {
        data.set(part, offset);
        return offset + part.length;
      }, 0);
      frames.push({
        left: word(start + 1),
        top: word(start + 3),
        width: word(start + 5),
        height: word(start + 7),
        delay: frameDelay(control.delay),
        disposal: control.disposal,
        transparent: control.transparent,
        palette: flags & 0x80 ? local : global,
        interlaced: (flags & 0x40) !== 0,
        minimumCode,
        data,
      });
      control = { delay: 0, disposal: 0, transparent: -1 };
    } else {
      // A block that no GIF has: the rest is no GIF.
      break;
    }
  }
  return frames.length > 0 &&
    width > 0 &&
    height > 0 &&
    [{ width, height }, ...frames].every(
      (each) => each.width * each.height <= MAX_GIF_PIXELS,
    )
    ? { width, height, frames, plays }
    : null;
}

/**
 * The indices of the pixels that LZW packed, as a GIF packs them: at most count; fewer
 * where the data ends early or goes wrong, as a browser draws as far as it read.
 */
export function lzwDecode(
  minimumCode: number,
  data: Uint8Array,
  count: number,
): Uint8Array {
  const out = new Uint8Array(count);
  if (minimumCode < 1 || minimumCode > 11) {
    return out.subarray(0, 0);
  }
  const clear = 1 << minimumCode;
  const end = clear + 1;
  const prefix = new Uint16Array(4096);
  const suffix = new Uint8Array(4096);
  const stack = new Uint8Array(4097);
  let size = minimumCode + 1;
  let mask = (1 << size) - 1;
  let next = clear + 2;
  let old = -1;
  let first = 0;
  let bits = 0;
  let buffer = 0;
  let read = 0;
  let written = 0;
  while (written < count) {
    while (bits < size && read < data.length) {
      buffer |= (data[read] as number) << bits;
      read += 1;
      bits += 8;
    }
    if (bits < size) {
      break;
    }
    const code = buffer & mask;
    buffer >>>= size;
    bits -= size;
    if (code === clear) {
      size = minimumCode + 1;
      mask = (1 << size) - 1;
      next = clear + 2;
      old = -1;
      continue;
    }
    if (code === end) {
      break;
    }
    if (old === -1) {
      // The first code after a clear is a colour of its own.
      if (code > clear) {
        break;
      }
      out[written] = code;
      written += 1;
      old = code;
      first = code;
      continue;
    }
    if (code > next) {
      break;
    }
    let top = 0;
    let current = code;
    if (code === next) {
      // The code that is being made: the last string and its own first colour.
      stack[top] = first;
      top += 1;
      current = old;
    }
    while (current > end) {
      stack[top] = suffix[current] as number;
      top += 1;
      current = prefix[current] as number;
    }
    first = current;
    stack[top] = first;
    top += 1;
    while (top > 0 && written < count) {
      top -= 1;
      out[written] = stack[top] as number;
      written += 1;
    }
    if (next < 4096) {
      prefix[next] = old;
      suffix[next] = first;
      next += 1;
      if ((next & mask) === 0 && next < 4096) {
        size += 1;
        mask = (1 << size) - 1;
      }
    }
    old = code;
  }
  return out.subarray(0, written);
}

/** The rows of an interlaced frame in the order that it holds them: every eighth from 0, from 4, every fourth from 2, every second from 1. */
export function interlacedRows(height: number): number[] {
  const rows: number[] = [];
  for (const [start, step] of [
    [0, 8],
    [4, 8],
    [2, 4],
    [1, 2],
  ] as const) {
    for (let row = start; row < height; row += step) {
      rows.push(row);
    }
  }
  return rows;
}

/** The tempos that the slider offers, slower and faster than the GIF plays itself. */
export const TEMPO_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4] as const;

/** A tempo within the slowest and the fastest that the slider offers. */
export function clampTempo(factor: number): number {
  return Math.min(4, Math.max(0.25, factor));
}

/** The step of the slider nearest a tempo, by their ratio. */
export function tempoStep(factor: number): number {
  const off = (step: number) =>
    Math.abs(Math.log((TEMPO_STEPS[step] as number) / clampTempo(factor)));
  return TEMPO_STEPS.reduce(
    (best, _each, step) => (off(step) < off(best) ? step : best),
    0,
  );
}

/** The tempo of a step of the slider, as its value says it. */
export function tempoOf(step: string | number): number {
  const at = Math.round(Number(step));
  return TEMPO_STEPS[
    Math.min(TEMPO_STEPS.length - 1, Math.max(0, at || 0))
  ] as number;
}

/** A tempo as the bar writes it: 1×, and 1,5× in German. */
export function tempoLabel(factor: number, locale: Locale, text: Text): string {
  return text("chat.tempoFactor", { factor: formatNumber(locale, factor) });
}

/** The button that plays and pauses: its icon and its name, by what it would do. */
export function playButton(
  playing: boolean,
  text: Text,
): { icon: string; label: string } {
  return playing
    ? { icon: iconOfSize(Pause, 14), label: text("chat.pause") }
    : { icon: iconOfSize(Play, 14), label: text("chat.play") };
}

/**
 * The bar under an animation: a button that pauses and plays it, the slider of its
 * tempo, by steps from ¼× to 4×, and the tempo it plays at.
 */
export function tempoBarHtml(
  factor: number,
  playing: boolean,
  locale: Locale,
  text: Text,
): string {
  const tempo = escapeHtml(text("chat.tempo"));
  const label = escapeHtml(tempoLabel(factor, locale, text));
  const button = playButton(playing, text);
  const name = escapeHtml(button.label);
  return `<div class="gif-tempo" role="group" aria-label="${tempo}"><button type="button" class="gif-play" aria-label="${name}" title="${name}">${button.icon}</button><input type="range" class="gif-speed" min="0" max="${TEMPO_STEPS.length - 1}" step="1" value="${tempoStep(factor)}" aria-label="${tempo}" aria-valuetext="${label}" title="${tempo}"><output class="gif-factor" aria-live="off">${label}</output></div>`;
}

/** The bytes of a GIF in a data URL, as the chat of the window holds a view; null for another picture. */
export function gifDataBytes(src: string): Uint8Array | null {
  const head = /^data:image\/gif;base64,/i.exec(src.slice(0, 32));
  if (!head) {
    return null;
  }
  try {
    // Natively, not a character at a time: a GIF of megabytes took a moment.
    return base64Bytes(src.slice(head[0].length));
  } catch {
    return null;
  }
}

/** How far behind its time a GIF may fall, in ms, before it plays on from now instead of catching up. */
export const LATE = 250;

/**
 * A GIF that plays, as its pixels show it now, red, green, blue and alpha: each frame
 * as long as its delay divided by the tempo, round and round or as often as it says,
 * until it is paused; paused, it keeps what was left of the frame shown. Its time is
 * that of the page, in ms, so that the tests give their own.
 */
export class GifPlayer {
  readonly pixels: Uint8ClampedArray<ArrayBuffer>;
  readonly #gif: Gif;
  #at = 0;
  #factor: number;
  #playing: boolean;
  #ended = false;
  /** How often it began, the first time included. */
  #played = 1;
  /** When the frame shown ends, while it plays. */
  #due: number;
  /** How long the frame shown has left, while it rests. */
  #left = 0;
  /** What lay under the frame shown, where it puts that back. */
  #under: Uint8ClampedArray | null = null;

  constructor(
    gif: Gif,
    now: number,
    options: { readonly factor?: number; readonly playing?: boolean } = {},
  ) {
    this.#gif = gif;
    this.pixels = new Uint8ClampedArray(gif.width * gif.height * 4);
    this.#factor = clampTempo(options.factor ?? 1);
    this.#playing = options.playing ?? true;
    this.#draw(0);
    this.#left = this.#length(0);
    this.#due = now + this.#left;
  }

  /** The frame shown, from 0. */
  get frame(): number {
    return this.#at;
  }

  /** How many frames the animation has. */
  get frames(): number {
    return this.#gif.frames.length;
  }

  get playing(): boolean {
    return this.#playing;
  }

  /** Whether it played as often as it says and rests on its last frame. */
  get ended(): boolean {
    return this.#ended;
  }

  get factor(): number {
    return this.#factor;
  }

  /** The frames whose time came, drawn; whether the pixels changed. */
  tick(now: number): boolean {
    if (!this.#playing || now < this.#due) {
      return false;
    }
    if (now - this.#due > LATE) {
      this.#due = now;
    }
    let changed = false;
    while (now >= this.#due) {
      if (!this.#step()) {
        this.#playing = false;
        this.#ended = true;
        this.#left = 0;
        return changed;
      }
      changed = true;
      this.#due += this.#length(this.#at);
    }
    return changed;
  }

  /** On from the frame shown, with what it had left; from the start once it ended. */
  play(now: number): void {
    if (this.#playing) {
      return;
    }
    if (this.#ended) {
      this.#ended = false;
      this.#played = 1;
      this.pixels.fill(0);
      this.#draw(0);
      this.#left = this.#length(0);
    }
    this.#playing = true;
    this.#due = now + this.#left;
  }

  /** At rest on the frame shown, keeping what it has left. */
  pause(now: number): void {
    if (!this.#playing) {
      return;
    }
    this.#playing = false;
    this.#left = Math.max(0, this.#due - now);
  }

  toggle(now: number): void {
    if (this.#playing) {
      this.pause(now);
    } else {
      this.play(now);
    }
  }

  /** Another tempo, at once: what is left of the frame shown takes as long as the new tempo says. */
  setFactor(factor: number, now: number): void {
    const next = clampTempo(factor);
    const scale = this.#factor / next;
    if (this.#playing) {
      this.#due = now + Math.max(0, this.#due - now) * scale;
    } else {
      this.#left *= scale;
    }
    this.#factor = next;
  }

  /** How long a frame shows at the tempo, in ms. */
  #length(at: number): number {
    return (this.#gif.frames[at] as GifFrame).delay / this.#factor;
  }

  /** The next frame over those before, or the first anew; false after the last of the last time. */
  #step(): boolean {
    const { frames, plays } = this.#gif;
    const next = (this.#at + 1) % frames.length;
    if (next === 0) {
      if (plays !== 0 && this.#played >= plays) {
        return false;
      }
      this.#played += 1;
      this.pixels.fill(0);
    } else {
      this.#dispose(frames[this.#at] as GifFrame);
    }
    this.#draw(next);
    return true;
  }

  /** The frame shown taken away, as its disposal says, before the next. */
  #dispose(frame: GifFrame): void {
    if (frame.disposal === 2 || frame.disposal === 3) {
      this.#restore(frame, frame.disposal === 3 ? this.#under : null);
    }
  }

  /** The rectangle of a frame clear, or as it was before it. */
  #restore(frame: GifFrame, from: Uint8ClampedArray | null): void {
    const { width, height } = this.#gif;
    const left = Math.min(frame.left, width);
    const right = Math.min(frame.left + frame.width, width);
    for (
      let row = frame.top;
      row < Math.min(frame.top + frame.height, height);
      row += 1
    ) {
      const start = (row * width + left) * 4;
      const stop = (row * width + right) * 4;
      if (from) {
        this.pixels.set(from.subarray(start, stop), start);
      } else {
        this.pixels.fill(0, start, stop);
      }
    }
  }

  /** A frame over the pixels as they are: its clear pixels, and those off the GIF, leave them. */
  #draw(at: number): void {
    this.#at = at;
    const frame = this.#gif.frames[at] as GifFrame;
    this.#under = frame.disposal === 3 ? this.pixels.slice() : null;
    const { width, height } = this.#gif;
    const { palette, transparent } = frame;
    const indices = lzwDecode(
      frame.minimumCode,
      frame.data,
      frame.width * frame.height,
    );
    const rows = frame.interlaced ? interlacedRows(frame.height) : null;
    const colours = palette.length / 3;
    const pixels = this.pixels;
    let x = 0;
    let y = 0;
    let row = frame.top + (rows ? (rows[0] as number) : 0);
    for (let pixel = 0; pixel < indices.length; pixel += 1) {
      const index = indices[pixel] as number;
      const column = frame.left + x;
      if (
        index !== transparent &&
        index < colours &&
        row < height &&
        column < width
      ) {
        const to = (row * width + column) * 4;
        const from = index * 3;
        pixels[to] = palette[from] as number;
        pixels[to + 1] = palette[from + 1] as number;
        pixels[to + 2] = palette[from + 2] as number;
        pixels[to + 3] = 255;
      }
      x += 1;
      if (x === frame.width) {
        x = 0;
        y += 1;
        row = frame.top + (rows ? (rows[y] as number) : y);
      }
    }
  }
}

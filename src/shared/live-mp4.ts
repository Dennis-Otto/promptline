/**
 * The X1's live video as a phone's browser plays it: the H.264 that the laser sends, in
 * Annex B and without timestamps, put into fragmented MP4 as it comes, without being
 * decoded or encoded again. An init segment says what the video is (its parameter sets,
 * its size, and for the close camera a quarter turn in the matrix of its track, so that
 * the player turns it, not Promptline's pixels); then each picture is a fragment of its
 * own, a moof and an mdat, stamped with the time it arrived. A phone with Media Source
 * Extensions appends the fragments as they come; HLS (live-hls.ts) cuts the same
 * fragments into segments of about a second. One remux serves every phone.
 */
import type { BedCamera } from "./document/bed.ts";
import type { LiveUnit } from "./live.ts";

/** The kinds of NAL units that the remux looks at. */
const KIND = { idr: 5, sps: 7, pps: 8, delimiter: 9 } as const;

/** The ticks of a second of the video's clock: 90 kHz, as video in MP4 usually has. */
export const TIMESCALE = 90_000;

/** The shortest and the longest time that a picture lasts, in ticks: a long gap, as while a photo pauses the video, lasts a second. */
export const DURATION = { least: 90, most: TIMESCALE } as const;

/** How long the last picture of a video lasts, which no later picture ends: a twentieth of a second, as the far camera sends. */
export const LAST_DURATION = TIMESCALE / 20;

/** The NAL units of an access unit in Annex B, each without its start code and the zeros before the next. */
export function nalsOf(unit: Uint8Array): Uint8Array[] {
  const starts: number[] = [];
  for (let at = 0; at + 2 < unit.length; at += 1) {
    if (unit[at] === 0 && unit[at + 1] === 0 && unit[at + 2] === 1) {
      starts.push(at + 3);
      at += 2;
    }
  }
  return starts.map((start, index) => {
    let end =
      index + 1 < starts.length
        ? (starts[index + 1] as number) - 3
        : unit.length;
    while (end > start && unit[end - 1] === 0) {
      end -= 1;
    }
    return unit.subarray(start, end);
  });
}

/** The kind of a NAL unit, from its first byte. */
export const kindOf = (nal: Uint8Array): number => (nal[0] ?? 0) & 0x1f;

/**
 * The bits of a NAL unit's payload, its emulation prevention bytes taken out: H.264
 * writes 00 00 03 where its data has 00 00 followed by 0 to 3.
 */
class Bits {
  readonly #bytes: Uint8Array;
  #at = 0;

  constructor(nal: Uint8Array) {
    const bytes: number[] = [];
    // The zeros just before, in the bytes as written: a 3 after two of them is no data.
    let zeros = 0;
    for (const byte of nal.subarray(1)) {
      if (zeros >= 2 && byte === 3) {
        zeros = 0;
        continue;
      }
      bytes.push(byte);
      zeros = byte === 0 ? zeros + 1 : 0;
    }
    this.#bytes = Uint8Array.from(bytes);
  }

  bit(): number {
    const byte = this.#bytes[this.#at >> 3];
    if (byte === undefined) {
      throw new RangeError("The parameter set ends early.");
    }
    const bit = (byte >> (7 - (this.#at & 7))) & 1;
    this.#at += 1;
    return bit;
  }

  bits(count: number): number {
    let value = 0;
    for (let index = 0; index < count; index += 1) {
      value = value * 2 + this.bit();
    }
    return value;
  }

  /** An unsigned number in exponential Golomb code. */
  ue(): number {
    let zeros = 0;
    while (this.bit() === 0) {
      zeros += 1;
      if (zeros > 31) {
        throw new RangeError("The parameter set holds no number here.");
      }
    }
    return 2 ** zeros - 1 + this.bits(zeros);
  }

  /** A signed number in exponential Golomb code. */
  se(): number {
    const code = this.ue();
    return code % 2 === 1 ? (code + 1) / 2 : -code / 2;
  }
}

/** What a sequence parameter set says of the video: its profile and level, its chroma and depth, and its size in pixels. */
export interface SpsInfo {
  readonly profile: number;
  readonly compatibility: number;
  readonly level: number;
  readonly chroma: number;
  readonly depthLuma: number;
  readonly depthChroma: number;
  readonly width: number;
  readonly height: number;
}

/** The profiles whose parameter sets say their chroma and depth, and may carry scaling lists. */
const HIGH_PROFILES = new Set([
  100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135,
]);

/** Skips a scaling list of a size, which says nothing that the remux needs. */
function skipScaling(bits: Bits, size: number): void {
  let last = 8;
  let next = 8;
  for (let index = 0; index < size; index += 1) {
    if (next !== 0) {
      next = (last + bits.se() + 256) % 256;
    }
    last = next === 0 ? last : next;
  }
}

/** What a sequence parameter set says, as H.264's section 7.3.2.1 reads it; null for one that isn't whole. */
export function spsOf(nal: Uint8Array): SpsInfo | null {
  try {
    const bits = new Bits(nal);
    const profile = bits.bits(8);
    const compatibility = bits.bits(8);
    const level = bits.bits(8);
    bits.ue();
    let chroma = 1;
    let separate = 0;
    let depthLuma = 0;
    let depthChroma = 0;
    if (HIGH_PROFILES.has(profile)) {
      chroma = bits.ue();
      if (chroma === 3) {
        separate = bits.bit();
      }
      depthLuma = bits.ue();
      depthChroma = bits.ue();
      bits.bit();
      if (bits.bit() === 1) {
        for (let index = 0; index < (chroma === 3 ? 12 : 8); index += 1) {
          if (bits.bit() === 1) {
            skipScaling(bits, index < 6 ? 16 : 64);
          }
        }
      }
    }
    bits.ue();
    const order = bits.ue();
    if (order === 0) {
      bits.ue();
    } else if (order === 1) {
      bits.bit();
      bits.se();
      bits.se();
      const cycle = bits.ue();
      for (let index = 0; index < cycle; index += 1) {
        bits.se();
      }
    }
    bits.ue();
    bits.bit();
    const columns = bits.ue() + 1;
    const rows = bits.ue() + 1;
    const frames = bits.bit();
    if (frames === 0) {
      bits.bit();
    }
    bits.bit();
    const crop = { left: 0, right: 0, top: 0, bottom: 0 };
    if (bits.bit() === 1) {
      crop.left = bits.ue();
      crop.right = bits.ue();
      crop.top = bits.ue();
      crop.bottom = bits.ue();
    }
    // How many pixels a step of the cropping is, by the chroma of the picture.
    const array = separate === 1 ? 0 : chroma;
    const unitX = array === 1 || array === 2 ? 2 : 1;
    const unitY = (array === 1 ? 2 : 1) * (2 - frames);
    return {
      profile,
      compatibility,
      level,
      chroma,
      depthLuma,
      depthChroma,
      width: columns * 16 - unitX * (crop.left + crop.right),
      height: (2 - frames) * rows * 16 - unitY * (crop.top + crop.bottom),
    };
  } catch {
    return null;
  }
}

/** The name of the codec of a parameter set, as a browser's player takes it, such as avc1.640028. */
export function codecName(info: SpsInfo): string {
  const hex = (byte: number) => byte.toString(16).padStart(2, "0");
  return `avc1.${hex(info.profile)}${hex(info.compatibility)}${hex(info.level)}`;
}

/** Bytes put together, one after the other. */
export function joined(parts: readonly Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(
    parts.reduce((size, part) => size + part.length, 0),
  );
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

/** A number in so many bytes, the highest first, as MP4 writes them. */
function number(value: number, size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  let rest = value;
  for (let at = size - 1; at >= 0; at -= 1) {
    bytes[at] = rest % 256;
    rest = Math.floor(rest / 256);
  }
  return bytes;
}
const u8 = (value: number) => number(value, 1);
const u16 = (value: number) => number(value, 2);
const u24 = (value: number) => number(value, 3);
const u32 = (value: number) => number(value >>> 0, 4);
const u64 = (value: number) => number(value, 8);
const zeros = (size: number) => new Uint8Array(size);
const ascii = (text: string) =>
  Uint8Array.from(text, (each) => each.charCodeAt(0));

/** A box of MP4: its size, its four letters, and what it holds. */
export function box(type: string, ...parts: Uint8Array[]): Uint8Array {
  const inside = joined(parts);
  return joined([u32(inside.length + 8), ascii(type), inside]);
}

/** A full box: a box with a version and flags first. */
function fullBox(
  type: string,
  version: number,
  flags: number,
  ...parts: Uint8Array[]
): Uint8Array {
  return box(type, u8(version), u24(flags), ...parts);
}

/** One in 16.16 and in 2.30, as the matrices of MP4 count. */
const ONE = 0x10000;
const W_ONE = 0x40000000;

/**
 * The matrix of a track: as it is, or turned a quarter to the left, as Promptline turns
 * the close camera's photos, its right edge on top; MP4 maps (x, y) to (a x + c y + tx,
 * b x + d y + ty), and a picture `width` wide lands within (0, 0) to (height, width).
 */
export function trackMatrix(turned: boolean, width: number): number[] {
  return turned
    ? [0, -ONE, 0, ONE, 0, 0, 0, width * ONE, W_ONE]
    : [ONE, 0, 0, 0, ONE, 0, 0, 0, W_ONE];
}

/** What the init segment of a video holds: its parameter sets, what they say, and whether it is turned. */
export interface Track {
  readonly sps: Uint8Array;
  readonly pps: Uint8Array;
  readonly info: SpsInfo;
  readonly turned: boolean;
}

/** The configuration of the decoder, avcC, as ISO 14496-15 writes it, with the fields of the high profiles. */
function avcC(track: Track): Uint8Array {
  const { sps, pps, info } = track;
  const high = HIGH_PROFILES.has(info.profile)
    ? [
        u8(0xfc | info.chroma),
        u8(0xf8 | info.depthLuma),
        u8(0xf8 | info.depthChroma),
        u8(0),
      ]
    : [];
  return box(
    "avcC",
    u8(1),
    u8(info.profile),
    u8(info.compatibility),
    u8(info.level),
    // Four bytes before each NAL unit, one sequence and one picture parameter set.
    u8(0xff),
    u8(0xe1),
    u16(sps.length),
    sps,
    u8(1),
    u16(pps.length),
    pps,
    ...high,
  );
}

/** The init segment of a video: ftyp and moov, one track of video, its samples in fragments. */
export function initSegment(track: Track): Uint8Array {
  const { width, height } = track.info;
  const matrix = joined(trackMatrix(track.turned, width).map(u32));
  const unity = joined(trackMatrix(false, width).map(u32));
  const sampleEntry = box(
    "avc1",
    zeros(6),
    u16(1),
    zeros(16),
    u16(width),
    u16(height),
    u32(0x00480000),
    u32(0x00480000),
    u32(0),
    u16(1),
    zeros(32),
    u16(0x18),
    u16(0xffff),
    avcC(track),
  );
  const empty = (type: string) => fullBox(type, 0, 0, u32(0));
  const trak = box(
    "trak",
    fullBox(
      "tkhd",
      0,
      3,
      u32(0),
      u32(0),
      u32(1),
      u32(0),
      u32(0),
      zeros(8),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      matrix,
      u32(width * ONE),
      u32(height * ONE),
    ),
    box(
      "mdia",
      fullBox(
        "mdhd",
        0,
        0,
        u32(0),
        u32(0),
        u32(TIMESCALE),
        u32(0),
        u16(0x55c4),
        u16(0),
      ),
      fullBox(
        "hdlr",
        0,
        0,
        u32(0),
        ascii("vide"),
        zeros(12),
        ascii("Promptline\0"),
      ),
      box(
        "minf",
        fullBox("vmhd", 0, 1, zeros(8)),
        box("dinf", fullBox("dref", 0, 0, u32(1), fullBox("url ", 0, 1))),
        box(
          "stbl",
          fullBox("stsd", 0, 0, u32(1), sampleEntry),
          empty("stts"),
          empty("stsc"),
          fullBox("stsz", 0, 0, u32(0), u32(0)),
          empty("stco"),
        ),
      ),
    ),
  );
  return joined([
    box("ftyp", ascii("iso5"), u32(512), ascii("iso5iso6mp41avc1")),
    box(
      "moov",
      fullBox(
        "mvhd",
        0,
        0,
        u32(0),
        u32(0),
        u32(1000),
        u32(0),
        u32(ONE),
        u16(0x0100),
        zeros(10),
        unity,
        zeros(24),
        u32(2),
      ),
      trak,
      box(
        "mvex",
        fullBox("trex", 0, 0, u32(1), u32(1), u32(0), u32(0), u32(0)),
      ),
    ),
  ]);
}

/** The flags of a sample: one that a decoder starts at, or one that builds on others. */
export const SAMPLE_FLAGS = { key: 0x02000000, delta: 0x01010000 } as const;

/** A fragment of one picture: moof with its time and size, then mdat with the picture. */
export function fragment(
  sequence: number,
  time: number,
  sample: {
    readonly data: Uint8Array;
    readonly duration: number;
    readonly key: boolean;
  },
): Uint8Array {
  const run = (offset: number) =>
    fullBox(
      "trun",
      0,
      0x000701,
      u32(1),
      u32(offset),
      u32(sample.duration),
      u32(sample.data.length),
      u32(sample.key ? SAMPLE_FLAGS.key : SAMPLE_FLAGS.delta),
    );
  const moof = (offset: number) =>
    box(
      "moof",
      fullBox("mfhd", 0, 0, u32(sequence)),
      box(
        "traf",
        fullBox("tfhd", 0, 0x020000, u32(1)),
        fullBox("tfdt", 1, 0, u64(time)),
        run(offset),
      ),
    );
  // The data starts after moof and the head of mdat, which moof's size says.
  const head = moof(0);
  return joined([moof(head.length + 8), box("mdat", sample.data)]);
}

/** The picture of an access unit as MP4 keeps it: each NAL unit after its length, without the parameter sets and delimiters, which the init segment holds. */
export function sampleOf(nals: readonly Uint8Array[]): Uint8Array {
  return joined(
    nals
      .filter(
        (nal) =>
          nal.length > 0 &&
          kindOf(nal) !== KIND.sps &&
          kindOf(nal) !== KIND.pps &&
          kindOf(nal) !== KIND.delimiter,
      )
      .flatMap((nal) => [u32(nal.length), nal]),
  );
}

/** The init segment of a video, by the number of its video, which changes with each new one. */
export interface Mp4Init {
  readonly kind: "init";
  readonly stream: number;
  readonly camera: BedCamera;
  readonly codec: string;
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

/** A fragment of one picture of a video, its time and how long it lasts in ticks. */
export interface Mp4Fragment {
  readonly kind: "fragment";
  readonly stream: number;
  readonly sequence: number;
  readonly key: boolean;
  readonly time: number;
  readonly duration: number;
  readonly data: Uint8Array;
}

export type Mp4Part = Mp4Init | Mp4Fragment;

/** A picture waiting for the next, which says how long it lasts. */
interface Waiting {
  readonly data: Uint8Array;
  readonly key: boolean;
  readonly at: number;
}

/**
 * The remux of the live video: each access unit in, with the time in ms it arrived,
 * and out come an init segment where a new video starts, a new camera or new parameter
 * sets, and the fragment of the picture before, which the time of this one ends. The
 * time runs on over each new video and each pause, so that a player plays on.
 */
export class LiveRemux {
  #init: Mp4Init | null = null;
  /** How many videos began, which numbers each. */
  #streams = 0;
  #track = "";
  #waiting: Waiting | null = null;
  #sequence = 0;
  #time = 0;

  /** The init segment of the video now, which a player that joins starts with; null before the first. */
  get init(): Mp4Init | null {
    return this.#init;
  }

  /** A unit of the video that came at a time in ms; what comes of it for the players. */
  push(unit: LiveUnit, at: number): Mp4Part[] {
    const nals = nalsOf(unit.unit);
    const parts: Mp4Part[] = [];
    const sps = nals.find((nal) => kindOf(nal) === KIND.sps);
    const pps = nals.find((nal) => kindOf(nal) === KIND.pps);
    const info = sps && pps ? spsOf(sps) : null;
    if (sps && pps && info) {
      const track = `${unit.camera} ${sps.join()} ${pps.join()}`;
      if (track !== this.#track) {
        parts.push(...this.end());
        this.#track = track;
        this.#streams += 1;
        const turned = unit.camera === "near";
        this.#init = {
          kind: "init",
          stream: this.#streams,
          camera: unit.camera,
          codec: codecName(info),
          // The size as the player shows it, turned where the track is.
          width: turned ? info.height : info.width,
          height: turned ? info.width : info.height,
          data: initSegment({ sps, pps, info, turned }),
        };
        parts.push(this.#init);
      }
    }
    const init = this.#init;
    const data = sampleOf(nals);
    // A picture of another camera than the video's waits for its own parameter sets.
    if (!init || init.camera !== unit.camera || data.length === 0) {
      return parts;
    }
    const key = nals.some((nal) => kindOf(nal) === KIND.idr);
    const waiting = this.#waiting;
    if (waiting) {
      parts.push(
        this.#fragment(
          init,
          waiting,
          Math.round(
            Math.min(
              DURATION.most,
              Math.max(DURATION.least, (at - waiting.at) * (TIMESCALE / 1000)),
            ),
          ),
        ),
      );
    } else if (!key) {
      // A video starts at a picture that a decoder starts at.
      return parts;
    }
    this.#waiting = { data, key, at };
    return parts;
  }

  /** Ends the video: the picture that waits goes out, lasting as long as the last usually does. */
  end(): Mp4Part[] {
    const waiting = this.#waiting;
    const init = this.#init;
    this.#waiting = null;
    return waiting && init
      ? [this.#fragment(init, waiting, LAST_DURATION)]
      : [];
  }

  /** Forgets the video, as no phone watches: the next one starts with an init segment of its own. */
  reset(): void {
    this.#init = null;
    this.#waiting = null;
    this.#track = "";
  }

  #fragment(init: Mp4Init, waiting: Waiting, duration: number): Mp4Fragment {
    this.#sequence += 1;
    const time = this.#time;
    this.#time += duration;
    return {
      kind: "fragment",
      stream: init.stream,
      sequence: this.#sequence,
      key: waiting.key,
      time,
      duration,
      data: fragment(this.#sequence, time, {
        data: waiting.data,
        duration,
        key: waiting.key,
      }),
    };
  }
}

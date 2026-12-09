// What the tests of the live video on the phone share: parameter sets of H.264 written
// bit by bit, as an encoder writes them, access units of them, and a reader of the
// boxes of MP4.
import type { BedCamera } from "../src/shared/document/bed.ts";
import type { LiveUnit } from "../src/shared/live.ts";

/** Writes bits, as H.264 reads them: numbers, and numbers in exponential Golomb code. */
export class BitWriter {
  readonly bits: number[] = [];

  u(value: number, count: number): this {
    for (let index = count - 1; index >= 0; index -= 1) {
      this.bits.push(Math.floor(value / 2 ** index) % 2);
    }
    return this;
  }

  ue(value: number): this {
    const code = value + 1;
    const length = Math.floor(Math.log2(code));
    this.u(0, length);
    return this.u(code, length + 1);
  }

  se(value: number): this {
    return this.ue(value > 0 ? 2 * value - 1 : -2 * value);
  }

  /** The bytes, ended by the stop bit and zeros, with 03 put in where H.264 needs it. */
  bytes(): number[] {
    const bits = [...this.bits, 1];
    while (bits.length % 8 !== 0) {
      bits.push(0);
    }
    const raw: number[] = [];
    for (let at = 0; at < bits.length; at += 8) {
      raw.push(
        bits.slice(at, at + 8).reduce((value, bit) => value * 2 + bit, 0),
      );
    }
    return escaped(raw);
  }
}

/** Bytes with the emulation prevention bytes of H.264: 03 after two zeros where 0 to 3 follows. */
export function escaped(raw: readonly number[]): number[] {
  const out: number[] = [];
  let zeros = 0;
  for (const byte of raw) {
    if (zeros >= 2 && byte <= 3) {
      out.push(3);
      zeros = 0;
    }
    out.push(byte);
    zeros = byte === 0 ? zeros + 1 : 0;
  }
  return out;
}

/** What a sequence parameter set says, as the tests choose it. */
export interface SpsFields {
  readonly profile?: number;
  readonly level?: number;
  /** Macroblocks across and down: 16 pixels each. */
  readonly columns: number;
  readonly rows: number;
  readonly chroma?: number;
  readonly separate?: boolean;
  /** For each scaling list, whether it is there, and its first delta. */
  readonly scaling?: readonly (number | null)[];
  readonly order?: 0 | 1 | 2;
  readonly fields?: boolean;
  readonly crop?: readonly [number, number, number, number];
}

/** A sequence parameter set in Annex B, as an encoder writes it. */
export function spsNal(fields: SpsFields): number[] {
  const profile = fields.profile ?? 66;
  const bits = new BitWriter()
    .u(profile, 8)
    .u(0, 8)
    .u(fields.level ?? 0x1f, 8)
    .ue(0);
  if ([100, 110, 122, 244].includes(profile)) {
    const chroma = fields.chroma ?? 1;
    bits.ue(chroma);
    if (chroma === 3) {
      bits.u(fields.separate ? 1 : 0, 1);
    }
    bits.ue(0).ue(0).u(0, 1);
    const scaling = fields.scaling ?? [];
    bits.u(scaling.length > 0 ? 1 : 0, 1);
    if (scaling.length > 0) {
      for (const [index, first] of scaling.entries()) {
        bits.u(first === null ? 0 : 1, 1);
        if (first !== null) {
          // The first delta; where it makes the next zero, the list repeats its last.
          bits.se(first);
          const next = (8 + first + 256) % 256;
          if (next !== 0) {
            for (let at = 1; at < (index < 6 ? 16 : 64); at += 1) {
              bits.se(0);
            }
          }
        }
      }
    }
  }
  bits.ue(0);
  const order = fields.order ?? 0;
  bits.ue(order);
  if (order === 0) {
    bits.ue(2);
  } else if (order === 1) {
    bits.u(0, 1).se(-1).se(2).ue(2).se(1).se(-3);
  }
  bits
    .ue(1)
    .u(0, 1)
    .ue(fields.columns - 1)
    .ue(fields.rows - 1)
    .u(fields.fields ? 0 : 1, 1);
  if (fields.fields) {
    bits.u(0, 1);
  }
  bits.u(1, 1);
  const crop = fields.crop;
  bits.u(crop ? 1 : 0, 1);
  if (crop) {
    for (const each of crop) {
      bits.ue(each);
    }
  }
  bits.u(0, 1);
  return [0, 0, 0, 1, 0x67, ...bits.bytes()];
}

/** The parameter sets of a video 1280 × 720 and 640 × 480, with a picture parameter set, a key picture and another. */
export const SPS_720 = spsNal({ columns: 80, rows: 45 });
export const SPS_480 = spsNal({ columns: 40, rows: 30 });
export const PPS = [0, 0, 0, 1, 0x68, 0xce, 0x3c, 0x80];
export const IDR = [0, 0, 0, 1, 0x65, 0x88, 0x84, 0x21];
export const SLICE = [0, 0, 1, 0x41, 0x9a, 0x02];
export const DELIMITER = [0, 0, 0, 1, 0x09, 0xf0];

/** A unit of the live video of a camera. */
export function unitOf(
  camera: BedCamera,
  key: boolean,
  sps: readonly number[] = SPS_720,
): LiveUnit {
  return {
    n: 0,
    camera,
    key,
    unit: new Uint8Array(key ? [...sps, ...PPS, ...IDR] : SLICE),
  };
}

/** A box of MP4 as the tests read it: its four letters, where it starts, and what it holds. */
export interface Box {
  readonly type: string;
  readonly at: number;
  readonly body: Uint8Array;
}

/** The boxes one after the other in bytes. */
export function boxesOf(bytes: Uint8Array, at = 0): Box[] {
  const boxes: Box[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 0; offset + 8 <= bytes.length; ) {
    const size = view.getUint32(offset);
    if (size < 8 || offset + size > bytes.length) {
      throw new Error(`A box of ${size} bytes at ${at + offset} doesn't fit`);
    }
    boxes.push({
      type: String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)),
      at: at + offset,
      body: bytes.subarray(offset + 8, offset + size),
    });
    offset += size;
  }
  return boxes;
}

/** The boxes that hold other boxes, and how many bytes come before those in each. */
const CONTAINERS: Record<string, number> = {
  moov: 0,
  trak: 0,
  mdia: 0,
  minf: 0,
  stbl: 0,
  mvex: 0,
  moof: 0,
  traf: 0,
  dinf: 0,
  stsd: 8,
  dref: 8,
  avc1: 78,
};

/** A box by its path of letters, such as moov/trak/tkhd. */
export function boxAt(bytes: Uint8Array, path: string): Box {
  let boxes = boxesOf(bytes);
  let found: Box | undefined;
  for (const type of path.split("/")) {
    if (found) {
      const skip = CONTAINERS[found.type] ?? 0;
      boxes = boxesOf(found.body.subarray(skip), found.at + 8 + skip);
    }
    found = boxes.find((each) => each.type === type);
    if (!found) {
      throw new Error(`No box ${type} in ${path}`);
    }
  }
  return found as Box;
}

/** A number of 32 bits in a box's body. */
export const u32At = (body: Uint8Array, at: number) =>
  new DataView(body.buffer, body.byteOffset, body.byteLength).getUint32(at);

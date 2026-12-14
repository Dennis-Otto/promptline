/**
 * PNG read into pixels and written from them, here in TypeScript with the zlib of
 * fflate, so that the main process works on the pixels of a picture without a window:
 * whether a new picture really came with a clear background, and a region of a
 * picture remade while the rest stays exactly as it was. It reads the PNGs that the
 * picture models and the canvas make, 8 or 16 bits of grey, RGB, a palette, grey with
 * alpha or RGBA, not interlaced, and writes RGBA of 8 bits.
 */
import { unzlibSync, zlibSync } from "fflate";

/** A picture as pixels in RGBA, row after row from the top. */
export interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

/** The first bytes of every PNG. */
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/** The most pixels that a picture is read with, so that a broken header can't ask for gigabytes. */
export const MOST_PIXELS = 40_000_000;

/** The checksums of the chunks, by the polynomial of PNG. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) {
    c = (CRC_TABLE[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** The predictor of Paeth, which PNG's filter 4 takes. */
function paeth(left: number, up: number, corner: number): number {
  const p = left + up - corner;
  const [pa, pb, pc] = [
    Math.abs(p - left),
    Math.abs(p - up),
    Math.abs(p - corner),
  ];
  return pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
}

/** How many samples each pixel has, by the colour type of the PNG. */
const SAMPLES: Readonly<Record<number, number>> = {
  0: 1,
  2: 3,
  3: 1,
  4: 2,
  6: 4,
};

/** The pixels of a PNG, or null where it is none, is broken or of a kind that this doesn't read. */
export function decodePng(bytes: Uint8Array): Pixels | null {
  if (bytes.length < 8 || !SIGNATURE.every((byte, at) => bytes[at] === byte)) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  let depth = 0;
  let type = -1;
  let interlaced = false;
  let palette: Uint8Array | null = null;
  let clear: Uint8Array | null = null;
  const data: Uint8Array[] = [];
  let at = 8;
  while (at + 8 <= bytes.length) {
    const length = view.getUint32(at);
    const name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (body.length < length) {
      return null;
    }
    if (name === "IHDR") {
      if (length < 13) {
        return null;
      }
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      depth = body[8] as number;
      type = body[9] as number;
      interlaced = body[12] !== 0;
    } else if (name === "PLTE") {
      palette = body;
    } else if (name === "tRNS") {
      clear = body;
    } else if (name === "IDAT") {
      data.push(body);
    } else if (name === "IEND") {
      break;
    }
    at += 12 + length;
  }
  const samples = SAMPLES[type];
  if (
    !samples ||
    (depth !== 8 && depth !== 16) ||
    (type === 3 && (depth !== 8 || !palette)) ||
    interlaced ||
    width === 0 ||
    height === 0 ||
    width * height > MOST_PIXELS ||
    data.length === 0
  ) {
    return null;
  }
  const joined = new Uint8Array(
    data.reduce((sum, each) => sum + each.length, 0),
  );
  let offset = 0;
  for (const each of data) {
    joined.set(each, offset);
    offset += each.length;
  }
  let raw: Uint8Array;
  try {
    raw = unzlibSync(joined);
  } catch {
    return null;
  }
  const step = (samples * depth) / 8;
  const stride = width * step;
  if (raw.length < height * (stride + 1)) {
    return null;
  }
  // Each row unfiltered against the one above it.
  const rows = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)] as number;
    const from = y * (stride + 1) + 1;
    const to = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[from + x] as number;
      const left = x >= step ? (rows[to + x - step] as number) : 0;
      const up = y > 0 ? (rows[to - stride + x] as number) : 0;
      const corner =
        y > 0 && x >= step ? (rows[to - stride + x - step] as number) : 0;
      const predicted =
        filter === 1
          ? left
          : filter === 2
            ? up
            : filter === 3
              ? Math.floor((left + up) / 2)
              : filter === 4
                ? paeth(left, up, corner)
                : 0;
      rows[to + x] = (value + predicted) & 0xff;
    }
  }
  // Each sample of 16 bits by its high byte.
  const sample = (pixel: number, index: number) =>
    rows[(pixel * samples + index) * (depth / 8)] as number;
  // A single colour that is clear, of grey or RGB, as tRNS gives it in 16 bits each.
  const key =
    clear && (type === 0 || type === 2)
      ? Array.from(
          { length: samples },
          (_, index) =>
            (((clear[index * 2] as number) << 8) |
              (clear[index * 2 + 1] as number)) >>
            (depth === 16 ? 8 : 0),
        )
      : null;
  const rgba = new Uint8Array(width * height * 4);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const out = pixel * 4;
    if (type === 3) {
      const index = sample(pixel, 0);
      const pal = palette as Uint8Array;
      rgba[out] = pal[index * 3] ?? 0;
      rgba[out + 1] = pal[index * 3 + 1] ?? 0;
      rgba[out + 2] = pal[index * 3 + 2] ?? 0;
      rgba[out + 3] = clear?.[index] ?? 255;
      continue;
    }
    const grey = type === 0 || type === 4;
    const r = sample(pixel, 0);
    const g = grey ? r : sample(pixel, 1);
    const b = grey ? r : sample(pixel, 2);
    rgba[out] = r;
    rgba[out + 1] = g;
    rgba[out + 2] = b;
    rgba[out + 3] =
      type === 4
        ? sample(pixel, 1)
        : type === 6
          ? sample(pixel, 3)
          : key?.every((value, index) => sample(pixel, index) === value)
            ? 0
            : 255;
  }
  return { width, height, rgba };
}

/** A chunk of a PNG: its length, its name, its data and its checksum. */
function chunk(name: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  for (let at = 0; at < 4; at += 1) {
    out[4 + at] = name.charCodeAt(at);
  }
  out.set(body, 8);
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
}

/**
 * A PNG of pixels in RGBA, 8 bits each: each row with the filter that leaves the least
 * to store, as most writers choose it.
 */
export function encodePng(pixels: Pixels): Uint8Array<ArrayBuffer> {
  const { width, height, rgba } = pixels;
  const stride = width * 4;
  const raw = new Uint8Array(height * (stride + 1));
  const candidate = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const row = y * stride;
    let best = 0;
    let least = Number.POSITIVE_INFINITY;
    for (let filter = 0; filter < 5; filter += 1) {
      let sum = 0;
      for (let x = 0; x < stride; x += 1) {
        const value = rgba[row + x] as number;
        const left = x >= 4 ? (rgba[row + x - 4] as number) : 0;
        const up = y > 0 ? (rgba[row - stride + x] as number) : 0;
        const corner =
          y > 0 && x >= 4 ? (rgba[row - stride + x - 4] as number) : 0;
        const predicted =
          filter === 1
            ? left
            : filter === 2
              ? up
              : filter === 3
                ? Math.floor((left + up) / 2)
                : filter === 4
                  ? paeth(left, up, corner)
                  : 0;
        const byte = (value - predicted) & 0xff;
        candidate[x] = byte;
        sum += byte < 128 ? byte : 256 - byte;
      }
      if (sum < least) {
        least = sum;
        best = filter;
        raw[y * (stride + 1)] = filter;
        raw.set(candidate, y * (stride + 1) + 1);
      }
    }
    raw[y * (stride + 1)] = best;
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  const parts = [
    new Uint8Array(SIGNATURE),
    chunk("IHDR", header),
    chunk("IDAT", zlibSync(raw, { level: 6 })),
    chunk("IEND", new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((sum, each) => sum + each.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Below this alpha a pixel counts as clear. */
const CLEAR_ALPHA = 32;

/** The least share of the edge of a picture that is clear for it to have a clear background. */
export const CLEAR_EDGE = 0.5;

/**
 * Whether a picture really has a clear background: at least CLEAR_EDGE of the pixels
 * along its edge clear, not merely an alpha channel that is opaque everywhere.
 */
export function hasClearBackground(pixels: Pixels): boolean {
  const { width, height, rgba } = pixels;
  let edge = 0;
  let clear = 0;
  const look = (x: number, y: number) => {
    edge += 1;
    if ((rgba[(y * width + x) * 4 + 3] as number) < CLEAR_ALPHA) {
      clear += 1;
    }
  };
  for (let x = 0; x < width; x += 1) {
    look(x, 0);
    look(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += 1) {
    look(0, y);
    look(width - 1, y);
  }
  return clear >= edge * CLEAR_EDGE;
}

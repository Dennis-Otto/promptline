/**
 * Pixels as a PNG, without a canvas: the pictures that a PDF brings, which pdf.js gives
 * as pixels, become pictures of the document, which keep PNG or JPEG. In RGB where no
 * pixel is see-through, else in RGBA, each row unfiltered and the whole deflated by
 * fflate. Plain functions, so that the main process and the tests make them alike.
 */
import { zlibSync } from "fflate";

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The table of CRC-32 that each chunk of a PNG ends with. */
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) {
    c = (CRC_TABLE[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let at = 0; at < 4; at += 1) {
    out[4 + at] = type.charCodeAt(at);
  }
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Pixels in RGBA, row after row from the top, as the bytes of a PNG. */
export function pngOfPixels(
  pixels: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  let opaque = true;
  for (let at = 3; at < pixels.length; at += 4) {
    if (pixels[at] !== 255) {
      opaque = false;
      break;
    }
  }
  const channels = opaque ? 3 : 4;
  const row = width * channels + 1;
  const raw = new Uint8Array(row * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4;
      const to = y * row + 1 + x * channels;
      raw[to] = pixels[from] as number;
      raw[to + 1] = pixels[from + 1] as number;
      raw[to + 2] = pixels[from + 2] as number;
      if (!opaque) {
        raw[to + 3] = pixels[from + 3] as number;
      }
    }
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  header[9] = opaque ? 2 : 6;
  const parts = [
    Uint8Array.from(SIGNATURE),
    chunk("IHDR", header),
    chunk("IDAT", zlibSync(raw, { level: 6 })),
    chunk("IEND", new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const BASE64 = new TextEncoder().encode(
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/",
);
const PAD = 61;

/**
 * Bytes as a data URL of their type, in base64, in the main process and the page
 * alike: into one array of letters, which one decoding makes text, as a picture of
 * many MB would take long letter by letter.
 */
export function dataUrlOf(bytes: Uint8Array, type: string): string {
  const out = new Uint8Array(Math.ceil(bytes.length / 3) * 4);
  for (let at = 0, to = 0; at < bytes.length; at += 3, to += 4) {
    const a = bytes[at] as number;
    const b = bytes[at + 1];
    const c = bytes[at + 2];
    const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out[to] = BASE64[(n >> 18) & 63] as number;
    out[to + 1] = BASE64[(n >> 12) & 63] as number;
    out[to + 2] = b === undefined ? PAD : (BASE64[(n >> 6) & 63] as number);
    out[to + 3] = c === undefined ? PAD : (BASE64[n & 63] as number);
  }
  return `data:${type};base64,${new TextDecoder().decode(out)}`;
}

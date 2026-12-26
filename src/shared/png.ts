/**
 * PNG read into pixels and written from them, here in TypeScript with the zlib of
 * fflate, so that the main process works on the pixels of a picture without a window:
 * whether a new picture really came with a clear background, a region of a picture
 * remade while the rest stays exactly as it was, and the pictures that a PDF brings,
 * which pdf.js gives as pixels. It reads the PNGs that the picture models and the
 * canvas make, 8 or 16 bits of grey, RGB, a palette, grey with alpha or RGBA, not
 * interlaced, and writes RGB or RGBA of 8 bits. Plain functions, so that the main
 * process, the page and the tests read and write alike.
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
  // Each distance on its own, as an array of them for each byte takes long.
  const pa = Math.abs(up - corner);
  const pb = Math.abs(left - corner);
  const pc = Math.abs(left + up - corner - corner);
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

/**
 * A row as PNG filtered it by one of its filters, made what it was in place, against the
 * row above it, with `step` bytes a pixel. Each byte wraps at 256 as it is kept. A filter
 * that PNG doesn't know leaves the row as it is.
 */
function unfilter(
  filter: number,
  row: Uint8Array,
  above: Uint8Array,
  step: number,
): void {
  const length = row.length;
  switch (filter) {
    case 1:
      for (let x = step; x < length; x += 1) {
        row[x] = (row[x] as number) + (row[x - step] as number);
      }
      break;
    case 2:
      for (let x = 0; x < length; x += 1) {
        row[x] = (row[x] as number) + (above[x] as number);
      }
      break;
    case 3:
      for (let x = 0; x < length; x += 1) {
        const left = x < step ? 0 : (row[x - step] as number);
        row[x] = (row[x] as number) + ((left + (above[x] as number)) >>> 1);
      }
      break;
    case 4:
      for (let x = 0; x < length; x += 1) {
        const near = x >= step;
        row[x] =
          (row[x] as number) +
          paeth(
            near ? (row[x - step] as number) : 0,
            above[x] as number,
            near ? (above[x - step] as number) : 0,
          );
      }
      break;
    default:
      break;
  }
}

/** Where the header of a PNG has its colour type, and where the header ends. */
export const CHUNK_HEAD = { type: 25, end: 33 } as const;

/** The chunks of a PNG, each by its name and where it lies, with its length and its checksum; none for anything else. */
export function pngChunks(
  bytes: Uint8Array,
): { name: string; from: number; to: number }[] {
  if (!SIGNATURE.every((byte, at) => bytes[at] === byte)) {
    return [];
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks = [];
  let from = SIGNATURE.length;
  while (from + 8 <= bytes.length) {
    const name = String.fromCharCode(...bytes.subarray(from + 4, from + 8));
    const to = from + 12 + view.getUint32(from);
    chunks.push({ name, from, to });
    from = to;
  }
  return chunks;
}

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
  const step = (samples * depth) / 8;
  const stride = width * step;
  let raw: Uint8Array;
  try {
    // Into as many bytes as the picture has: a broken file can't ask for gigabytes, and
    // nothing is copied as the output grows.
    raw = unzlibSync(joined, { out: new Uint8Array(height * (stride + 1)) });
  } catch {
    return null;
  }
  if (raw.length < height * (stride + 1)) {
    return null;
  }
  // Each row unfiltered against the one above it, the first against zeros.
  const rows = new Uint8Array(height * stride);
  let above = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const from = y * (stride + 1);
    const row = rows.subarray(y * stride, (y + 1) * stride);
    row.set(raw.subarray(from + 1, from + 1 + stride));
    unfilter(raw[from] as number, row, above, step);
    above = row;
  }
  // RGBA of 8 bits is what the caller wants already.
  if (type === 6 && depth === 8) {
    return { width, height, rgba: rows };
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
  if (type === 2 && depth === 8 && !key) {
    for (let from = 0, to = 0; from < rows.length; from += 3, to += 4) {
      rgba[to] = rows[from] as number;
      rgba[to + 1] = rows[from + 1] as number;
      rgba[to + 2] = rows[from + 2] as number;
      rgba[to + 3] = 255;
    }
    return { width, height, rgba };
  }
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
 * What a filtered byte weighs when the writer chooses a filter: how far it lies from 0
 * either way, as a byte of -1 is as cheap as one of 1.
 */
const WEIGHT = Uint8Array.from({ length: 256 }, (_, byte) =>
  Math.min(byte, 256 - byte),
);

/**
 * A row filtered by one of the five filters of PNG into `out`, against the row above
 * it, with `step` bytes a pixel: the weight of its bytes, or as soon as that reaches
 * `limit`, what it came to then, as such a row can't be the lightest.
 */
function filtered(
  filter: number,
  line: Uint8Array,
  above: Uint8Array,
  step: number,
  out: Uint8Array,
  limit: number,
): number {
  const length = line.length;
  let sum = 0;
  switch (filter) {
    case 0:
      for (let x = 0; x < length; x += 1) {
        const byte = line[x] as number;
        out[x] = byte;
        sum += WEIGHT[byte] as number;
      }
      return sum;
    case 1:
      for (let x = 0; x < length; x += 1) {
        const byte =
          ((line[x] as number) -
            ((line[x - step] as number | undefined) ?? 0)) &
          0xff;
        out[x] = byte;
        sum += WEIGHT[byte] as number;
        if (sum >= limit) {
          return sum;
        }
      }
      return sum;
    case 2:
      for (let x = 0; x < length; x += 1) {
        const byte = ((line[x] as number) - (above[x] as number)) & 0xff;
        out[x] = byte;
        sum += WEIGHT[byte] as number;
        if (sum >= limit) {
          return sum;
        }
      }
      return sum;
    case 3:
      for (let x = 0; x < length; x += 1) {
        const left = x < step ? 0 : (line[x - step] as number);
        const byte =
          ((line[x] as number) - ((left + (above[x] as number)) >>> 1)) & 0xff;
        out[x] = byte;
        sum += WEIGHT[byte] as number;
        if (sum >= limit) {
          return sum;
        }
      }
      return sum;
    default:
      for (let x = 0; x < length; x += 1) {
        const near = x >= step;
        const byte =
          ((line[x] as number) -
            paeth(
              near ? (line[x - step] as number) : 0,
              above[x] as number,
              near ? (above[x - step] as number) : 0,
            )) &
          0xff;
        out[x] = byte;
        sum += WEIGHT[byte] as number;
        if (sum >= limit) {
          return sum;
        }
      }
      return sum;
  }
}

/** Whether every pixel of RGBA is opaque. */
function opaque(rgba: Uint8Array): boolean {
  for (let at = 3; at < rgba.length; at += 4) {
    if (rgba[at] !== 255) {
      return false;
    }
  }
  return true;
}

/**
 * A PNG of pixels in RGBA, 8 bits each: in RGB where every pixel is opaque, which
 * leaves a quarter less to store, else in RGBA, or in RGBA always with `alpha`, as a
 * mask of the API of OpenAI must be; each row with the filter that leaves the least
 * to store, as most writers choose it, the first of equals.
 */
export function encodePng(
  pixels: Pixels,
  alpha = false,
): Uint8Array<ArrayBuffer> {
  const { width, height, rgba } = pixels;
  const rgb = !alpha && opaque(rgba);
  const step = rgb ? 3 : 4;
  const stride = width * step;
  const raw = new Uint8Array(height * (stride + 1));
  // The row and the one above it, as they are stored, and the lightest filtering of
  // the row with the one that tries the next filter; the first row has none above.
  let line = new Uint8Array(stride);
  let above = new Uint8Array(stride);
  let best = new Uint8Array(stride);
  let trial = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    if (rgb) {
      for (let x = 0, from = y * width * 4; x < stride; x += 3, from += 4) {
        line[x] = rgba[from] as number;
        line[x + 1] = rgba[from + 1] as number;
        line[x + 2] = rgba[from + 2] as number;
      }
    } else {
      line.set(rgba.subarray(y * stride, (y + 1) * stride));
    }
    let chosen = 0;
    let least = filtered(0, line, above, step, best, Number.POSITIVE_INFINITY);
    for (let filter = 1; filter < 5; filter += 1) {
      // Without a row above, Up stores what None does, and Paeth what Sub does,
      // which come first.
      if (y > 0 || filter % 2 === 1) {
        const sum = filtered(filter, line, above, step, trial, least);
        if (sum < least) {
          least = sum;
          chosen = filter;
          [best, trial] = [trial, best];
        }
      }
    }
    raw[y * (stride + 1)] = chosen;
    raw.set(best, y * (stride + 1) + 1);
    [line, above] = [above, line];
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  header[9] = rgb ? 2 : 6;
  const parts = [
    new Uint8Array(SIGNATURE),
    chunk("IHDR", header),
    // Deflated fast, as the filters leave little for a deeper search: the rows of a
    // photo of 12 megapixels take fflate 5 s at level 6 and less than 1 s at level 1,
    // for a tenth more bytes, and a PDF of large pictures waits for each.
    chunk("IDAT", zlibSync(raw, { level: 1 })),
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

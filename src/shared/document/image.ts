/**
 * Pictures as Promptline takes them in: PNG and JPEG, whose size in pixels and whose
 * density the header of the file says, so that a picture comes in at its real size
 * in mm, as a laser engraves it, and WebP, which the window makes one of them first.
 * Plain functions over the bytes, without a decoder; the data URL that a picture of
 * the document keeps them in; and the part of a picture that a crop keeps.
 */

import type { Document, Id, Picture } from "./model.ts";
import type { Operation } from "./operations.ts";

/** The density that a picture without one is taken to have, as the screens of Windows. */
export const DEFAULT_DPI = 96;

export interface PictureSize {
  readonly type: "png" | "jpeg";
  readonly width: number;
  readonly height: number;
  /** Pixels per inch across and down. */
  readonly dpi: readonly [number, number];
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function u32(bytes: Uint8Array, at: number): number {
  return (
    (((bytes[at] as number) << 24) |
      ((bytes[at + 1] as number) << 16) |
      ((bytes[at + 2] as number) << 8) |
      (bytes[at + 3] as number)) >>>
    0
  );
}

function u16(bytes: Uint8Array, at: number): number {
  return ((bytes[at] as number) << 8) | (bytes[at + 1] as number);
}

function png(bytes: Uint8Array): PictureSize | null {
  if (bytes.length < 24 || !PNG.every((byte, at) => bytes[at] === byte)) {
    return null;
  }
  const width = u32(bytes, 16);
  const height = u32(bytes, 20);
  let dpi: [number, number] = [DEFAULT_DPI, DEFAULT_DPI];
  // The chunks after the header; pHYs says the pixels per metre, unit 1.
  let at = 8;
  while (at + 12 <= bytes.length) {
    const length = u32(bytes, at);
    const type = String.fromCharCode(...bytes.slice(at + 4, at + 8));
    if (type === "pHYs" && length >= 9 && bytes[at + 16] === 1) {
      const x = u32(bytes, at + 8);
      const y = u32(bytes, at + 12);
      if (x > 0 && y > 0) {
        dpi = [x * 0.0254, y * 0.0254];
      }
    }
    if (type === "IDAT" || type === "IEND") {
      break;
    }
    at += 12 + length;
  }
  return width > 0 && height > 0 ? { type: "png", width, height, dpi } : null;
}

function jpeg(bytes: Uint8Array): PictureSize | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }
  let dpi: [number, number] = [DEFAULT_DPI, DEFAULT_DPI];
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) {
      return null;
    }
    const marker = bytes[at + 1] as number;
    const length = u16(bytes, at + 2);
    // JFIF: its density, in dots per inch with unit 1, per centimetre with unit 2.
    if (
      marker === 0xe0 &&
      String.fromCharCode(...bytes.slice(at + 4, at + 9)) === "JFIF\0"
    ) {
      const unit = bytes[at + 11];
      const x = u16(bytes, at + 12);
      const y = u16(bytes, at + 14);
      if (x > 0 && y > 0 && (unit === 1 || unit === 2)) {
        dpi = unit === 1 ? [x, y] : [x * 2.54, y * 2.54];
      }
    }
    // The start of a frame, which has the size: any SOF but DHT, JPG and DAC.
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    ) {
      const height = u16(bytes, at + 5);
      const width = u16(bytes, at + 7);
      return width > 0 && height > 0
        ? { type: "jpeg", width, height, dpi }
        : null;
    }
    at += 2 + length;
  }
  return null;
}

/** The size and density of a PNG or JPEG, or null for anything else. */
export function pictureSize(bytes: Uint8Array): PictureSize | null {
  return png(bytes) ?? jpeg(bytes);
}

/** The size of a picture in mm, at its density. */
export function pictureMm(size: PictureSize): {
  width: number;
  height: number;
} {
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    width: round((size.width * 25.4) / size.dpi[0]),
    height: round((size.height * 25.4) / size.dpi[1]),
  };
}

/** Below so many pixels per inch, a file says the density of a screen, or none: 72, 96 or 144. */
const SCREEN_DPI = 150;
/** The pixels per inch that an engraving is sharp with, as sharpness.ts asks for. */
const SHARP_DPI = 254;
/** The longest side, in mm, that a picture isn't made smaller than: a small one keeps its size. */
const SMALL_MM = 100;

/**
 * The size in mm that a picture of the user comes in at: that of its file where it was
 * scanned or saved for print, or is small, else as large as it engraves sharply, since a
 * photo of a phone says 72 or 96 dpi and would be over a metre wide and coarse; and in
 * either case no larger than the artboard.
 */
export function startMm(
  size: PictureSize,
  room: { readonly width: number; readonly height: number },
): { width: number; height: number } {
  const natural = pictureMm(size);
  const longest = Math.max(natural.width, natural.height);
  const sharp =
    size.dpi[0] < SCREEN_DPI
      ? Math.max(size.dpi[0] / SHARP_DPI, SMALL_MM / longest)
      : 1;
  const scale = Math.min(
    1,
    sharp,
    room.width / natural.width,
    room.height / natural.height,
  );
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    width: round(natural.width * scale),
    height: round(natural.height * scale),
  };
}

/**
 * What the header of a WebP says: its size in pixels, and what it becomes, as the
 * document keeps PNG and JPEG alone: a JPEG where it is lossy and opaque already, else
 * a PNG, which keeps its alpha channel and every pixel of a lossless one.
 */
export interface WebpHeader {
  readonly width: number;
  readonly height: number;
  readonly becomes: "png" | "jpeg";
}

/** The four letters at a place of the bytes, such as the name of a chunk. */
function fourcc(bytes: Uint8Array, at: number): string {
  return String.fromCharCode(...bytes.subarray(at, at + 4));
}

/** A number of `size` bytes at a place, the lowest first, as RIFF writes them. */
function little(bytes: Uint8Array, at: number, size: number): number {
  let value = 0;
  for (let byte = size - 1; byte >= 0; byte -= 1) {
    value = value * 256 + (bytes[at + byte] as number);
  }
  return value;
}

/** Whether bytes are a WebP, by the frame of RIFF around them. */
export function isWebp(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 16 &&
    fourcc(bytes, 0) === "RIFF" &&
    fourcc(bytes, 8) === "WEBP"
  );
}

/**
 * The header of a WebP, by its first chunk: VP8 (lossy), VP8L (lossless) or VP8X
 * (extended), whose flags say whether it has alpha or moves, and whose picture is lossy
 * where its first picture chunk is VP8; null for anything else and a broken one.
 */
export function webpHeader(bytes: Uint8Array): WebpHeader | null {
  if (!isWebp(bytes) || bytes.length < 30) {
    return null;
  }
  const kind = fourcc(bytes, 12);
  if (kind === "VP8 ") {
    // A key frame: its start code, then 14 bits of width and 14 of height.
    const width = little(bytes, 26, 2) & 0x3fff;
    const height = little(bytes, 28, 2) & 0x3fff;
    return little(bytes, 23, 3) === 0x2a019d && width > 0 && height > 0
      ? { width, height, becomes: "jpeg" }
      : null;
  }
  if (kind === "VP8L") {
    // Its signature, then 14 bits each of width and height, less one.
    const bits = little(bytes, 21, 4);
    return bytes[20] === 0x2f
      ? {
          width: (bits % 0x4000) + 1,
          height: (Math.floor(bits / 0x4000) % 0x4000) + 1,
          becomes: "png",
        }
      : null;
  }
  if (kind !== "VP8X") {
    return null;
  }
  // Neither alpha (0x10) nor an animation (0x02): the first picture chunk tells.
  let lossy = false;
  if (((bytes[20] as number) & 0x12) === 0) {
    for (let at = 30; at + 8 <= bytes.length; ) {
      const name = fourcc(bytes, at);
      if (name === "VP8 " || name === "VP8L") {
        lossy = name === "VP8 ";
        break;
      }
      at += 8 + little(bytes, at + 4, 4) + (little(bytes, at + 4, 4) % 2);
    }
  }
  return {
    width: little(bytes, 24, 3) + 1,
    height: little(bytes, 27, 3) + 1,
    becomes: lossy ? "jpeg" : "png",
  };
}

/**
 * How a JPEG is turned or mirrored to show it as it was taken, from 1 for as it is to 8,
 * as the Exif of a camera says it: a phone stores an upright photo lying, and says 6.
 */
function orientationOf(bytes: Uint8Array): number {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return 1;
  }
  // The segments after its start, up to the picture itself (0xda).
  for (
    let at = 2;
    bytes[at] === 0xff && bytes[at + 1] !== 0xda;
    at += 2 + u16(bytes, at + 2)
  ) {
    if (bytes[at + 1] === 0xe1 && fourcc(bytes, at + 4) === "Exif") {
      return exifOrientation(bytes, at + 10);
    }
  }
  return 1;
}

/** The orientation that Exif says, a list of fields as TIFF writes them; 1 where it says none. */
function exifOrientation(bytes: Uint8Array, start: number): number {
  // MM writes the highest byte of a number first, II the lowest.
  const highest = bytes[start] === 0x4d;
  const short = (at: number) =>
    highest ? u16(bytes, at) : little(bytes, at, 2);
  const fields =
    start + (highest ? u32(bytes, start + 4) : little(bytes, start + 4, 4));
  const count = short(fields);
  for (let field = 0; field < count; field += 1) {
    const at = fields + 2 + field * 12;
    if (short(at) === 0x0112) {
      return short(at + 8);
    }
  }
  return 1;
}

/**
 * Whether a JPEG is to be shown turned or mirrored, as the upright photos of phones:
 * the size of its frame is that of its pixels as stored, which the canvas turns, and
 * which other readers don't.
 */
export function turnedJpeg(bytes: Uint8Array): boolean {
  const orientation = orientationOf(bytes);
  return orientation > 1 && orientation <= 8;
}

/**
 * Whether a picture that comes in goes through the window first, which writes it again
 * as a PNG or a JPEG that every reader takes alike: a WebP, and a JPEG to be turned.
 */
export function needsWindow(bytes: Uint8Array): boolean {
  return isWebp(bytes) || turnedJpeg(bytes);
}

const BASE64 = new TextEncoder().encode(
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/",
);
const PAD = 61;

/**
 * Bytes as a data URL of their type, in base64, as a picture of the document keeps
 * them, in the main process and the page alike: into one array of letters, which one
 * decoding makes text, as a picture of many MB would take long letter by letter.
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

/** A part of a picture in its own mm, from its top left corner. */
export interface CropArea {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The smallest part of a picture that a crop keeps, in mm. */
export const MIN_CROP = 0.5;

/**
 * The part of a picture that a drag on the artboard frames: the corners in the
 * picture's own mm, the box around them, kept within the picture; null where the
 * picture's transform has no inverse or less than half a mm is left either way.
 */
export function cropArea(
  picture: Picture,
  from: readonly [number, number],
  to: readonly [number, number],
): CropArea | null {
  const [a, b, c, d, e, f] = picture.transform;
  const determinant = a * d - b * c;
  if (determinant === 0) {
    return null;
  }
  const local = ([x, y]: readonly [number, number]) => {
    const [dx, dy] = [x - e, y - f];
    return [
      (d * dx - c * dy) / determinant,
      (a * dy - b * dx) / determinant,
    ] as const;
  };
  const [x0, y0] = local(from);
  const [x1, y1] = local(to);
  const clamp = (value: number, most: number) =>
    Math.min(most, Math.max(0, value));
  const left = clamp(Math.min(x0, x1), picture.width);
  const right = clamp(Math.max(x0, x1), picture.width);
  const top = clamp(Math.min(y0, y1), picture.height);
  const bottom = clamp(Math.max(y0, y1), picture.height);
  return right - left < MIN_CROP || bottom - top < MIN_CROP
    ? null
    : { x: left, y: top, width: right - left, height: bottom - top };
}

/** A part of a picture in its own mm, kept within it; null where less than half a mm is left either way. */
export function withinPicture(
  picture: Picture,
  area: CropArea,
): CropArea | null {
  const left = Math.max(0, area.x);
  const top = Math.max(0, area.y);
  const right = Math.min(picture.width, area.x + area.width);
  const bottom = Math.min(picture.height, area.y + area.height);
  return right - left < MIN_CROP || bottom - top < MIN_CROP
    ? null
    : { x: left, y: top, width: right - left, height: bottom - top };
}

/** The size and the place of a part of a picture, so that it stays where it is on the artboard. */
export function placeOf(
  picture: Pick<Picture, "transform">,
  area: CropArea,
): Pick<Picture, "width" | "height" | "transform"> {
  const [a, b, c, d, e, f] = picture.transform;
  const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;
  return {
    width: tidy(area.width),
    height: tidy(area.height),
    transform: [
      a,
      b,
      c,
      d,
      tidy(e + a * area.x + c * area.y),
      tidy(f + b * area.x + d * area.y),
    ],
  };
}

/**
 * The step that keeps a part of a picture, in its place on the artboard: the part as
 * it came, and engraved where the picture was engraved and the page could make it;
 * null for one that is gone.
 */
export function cropEdit(
  document: Document,
  id: Id,
  area: CropArea,
  cropped: string,
  engraved: string | null,
): { label: string; operations: Operation[] } | null {
  const picture = document.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const kept = picture.raster && engraved !== null;
  return {
    label: `Crop ${picture.name}`,
    operations: [
      {
        type: "update-object",
        id,
        patch: {
          ...placeOf(picture, area),
          src: kept ? engraved : cropped,
          original: kept ? cropped : undefined,
          raster: kept ? picture.raster : undefined,
        },
      },
    ],
  };
}

/**
 * The step that gives a picture its background made clear, as a data URL of PNG: an
 * engraved picture engraved again from it where it could be, else as it is now; with
 * an area, only that part of it, in its place, as its clear rim went. Null where it is
 * no picture.
 */
export function backgroundEdit(
  document: Document,
  id: Id,
  cleared: string,
  engraved: string | null,
  area?: CropArea,
): { label: string; operations: Operation[] } | null {
  const picture = document.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const kept = picture.raster && engraved !== null;
  return {
    label: `Remove the background of ${picture.name}`,
    operations: [
      {
        type: "update-object",
        id,
        patch: {
          ...(area ? placeOf(picture, area) : {}),
          src: kept ? engraved : cleared,
          original: kept ? cleared : undefined,
          raster: kept ? picture.raster : undefined,
        },
      },
    ],
  };
}

/**
 * The step that puts a picture with one object cut out in the place of its pixels,
 * engraved again where it was engraved; null for anything but a picture.
 */
export function objectEdit(
  document: Document,
  id: Id,
  cleared: string,
  engraved: string | null,
  area?: CropArea,
): { label: string; operations: Operation[] } | null {
  const edit = backgroundEdit(document, id, cleared, engraved, area);
  return (
    edit && {
      label: `Cut out an object of ${document.objects[id]?.name}`,
      operations: edit.operations,
    }
  );
}

/**
 * Where a point of the artboard, in mm, lies on a picture, as shares of its width and
 * its height from its top left corner; null where it lies outside the picture.
 */
export function pointOnPicture(
  picture: Picture,
  point: readonly [number, number],
): [number, number] | null {
  const [a, b, c, d, e, f] = picture.transform;
  const det = a * d - b * c;
  const [x, y] = [point[0] - e, point[1] - f];
  const across = (d * x - c * y) / det / picture.width;
  const down = (a * y - b * x) / det / picture.height;
  return across >= 0 && across <= 1 && down >= 0 && down <= 1
    ? [across, down]
    : null;
}

/**
 * The step that puts a picture's line drawing in the place of its pixels, engraved
 * again where it was engraved; null for anything but a picture.
 */
export function linesEdit(
  document: Document,
  id: Id,
  drawn: string,
  engraved: string | null,
): { label: string; operations: Operation[] } | null {
  const edit = backgroundEdit(document, id, drawn, engraved);
  return (
    edit && {
      label: `Draw ${document.objects[id]?.name} as lines`,
      operations: edit.operations,
    }
  );
}

/**
 * The step that puts a picture made larger and sharp in the place of its pixels, its
 * size in mm as it is, engraved again where it was engraved; null for anything but a
 * picture.
 */
export function upscaleEdit(
  document: Document,
  id: Id,
  larger: string,
  engraved: string | null,
): { label: string; operations: Operation[] } | null {
  const picture = document.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const kept = picture.raster && engraved !== null;
  return {
    label: `Make ${picture.name} sharper`,
    operations: [
      {
        type: "update-object",
        id,
        patch: {
          src: kept ? engraved : larger,
          original: kept ? larger : undefined,
          raster: kept ? picture.raster : undefined,
        },
      },
    ],
  };
}

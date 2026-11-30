/**
 * Pictures as Promptline takes them in: PNG and JPEG, whose size in pixels and whose
 * density the header of the file says, so that a picture comes in at its real size
 * in mm, as a laser engraves it. Plain functions over the bytes, without a decoder.
 */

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

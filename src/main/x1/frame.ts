/**
 * The frames that the xTool X1 and xTool Studio wrap each message of their WebSockets
 * in: the magic 0xBA 0xBE, the length of the payload in three bytes, the type of the
 * payload in the low seven bits of one byte, whose high bit says that the payload has
 * no check sum, the CRC-16/ARC of the payload, that of the eight bytes before it, and
 * the payload. A reader of the bytes that arrive yields whole frames, skips a byte
 * where a frame's sums are wrong, and keeps what is short for the next bytes.
 */

/** The types of payload: JSON, a packet of a file, a frame of video. */
export const PAYLOAD = { json: 4, file: 33, media: 34 } as const;

/** The bytes before the payload. */
export const HEADER = 10;

const TABLE = Uint16Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc;
});

/** The CRC-16/ARC of bytes, as the laser checks its frames. */
export function crc16(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) {
    crc = (TABLE[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8);
  }
  return crc;
}

/** A payload wrapped in a frame, with its check sum or, for the packets of a file, without. */
export function frameOf(
  payload: Uint8Array,
  type: number,
  summed = true,
): Uint8Array {
  const frame = new Uint8Array(HEADER + payload.length);
  frame.set([
    0xba,
    0xbe,
    (payload.length >>> 16) & 0xff,
    (payload.length >>> 8) & 0xff,
    payload.length & 0xff,
  ]);
  frame[5] = (type & 0x7f) | (summed ? 0 : 0x80);
  const sum = summed ? crc16(payload) : 0;
  frame[6] = sum >>> 8;
  frame[7] = sum & 0xff;
  const head = crc16(frame.subarray(0, 8));
  frame[8] = head >>> 8;
  frame[9] = head & 0xff;
  frame.set(payload, HEADER);
  return frame;
}

/** A frame read: the type of its payload, and the payload. */
export interface Frame {
  readonly type: number;
  readonly payload: Uint8Array;
}

/** Reads frames from bytes as they arrive, however the messages cut them. */
export class FrameReader {
  #rest: Uint8Array = new Uint8Array(0);

  /** The whole frames that the bytes complete. */
  push(bytes: Uint8Array): Frame[] {
    const buffer = new Uint8Array(this.#rest.length + bytes.length);
    buffer.set(this.#rest);
    buffer.set(bytes, this.#rest.length);
    const frames: Frame[] = [];
    let at = 0;
    while (at + HEADER <= buffer.length) {
      if (buffer[at] !== 0xba || buffer[at + 1] !== 0xbe) {
        at += 1;
        continue;
      }
      const length =
        ((buffer[at + 2] as number) << 16) |
        ((buffer[at + 3] as number) << 8) |
        (buffer[at + 4] as number);
      const head =
        ((buffer[at + 8] as number) << 8) | (buffer[at + 9] as number);
      // Its header first: the length of a broken one would hold back all that comes after.
      if (crc16(buffer.subarray(at, at + 8)) !== head) {
        at += 1;
        continue;
      }
      if (at + HEADER + length > buffer.length) {
        break;
      }
      const kind = buffer[at + 5] as number;
      const payload = buffer.slice(at + HEADER, at + HEADER + length);
      const sum =
        ((buffer[at + 6] as number) << 8) | (buffer[at + 7] as number);
      if (!(kind & 0x80) && crc16(payload) !== sum) {
        at += 1;
        continue;
      }
      frames.push({ type: kind & 0x7f, payload });
      at += HEADER + length;
    }
    this.#rest = buffer.slice(at);
    return frames;
  }
}

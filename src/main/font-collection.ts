/**
 * The fonts of a collection, a file .ttc or .otc that holds several of one family and
 * keeps once what they share, as most fonts of macOS come and the Chinese and Japanese
 * ones of Windows: each taken out as a font file of its own, as the parser of the fonts
 * reads a single font only. A collection is a list of directories, one for each font,
 * and each names its tables by where they lie in the file; a font of its own is its
 * directory with its tables behind it.
 */

/** The most fonts of a collection that Promptline takes; the largest of Noto have 45. */
export const MOST_FACES = 100;

/** The tag of a collection, "ttcf", and how long its header is before its list. */
const TAG = 0x74746366;
const HEADER = 12;
/** How long the head of a directory is, and each of its entries. */
const DIRECTORY = 12;
const ENTRY = 16;

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Where the directory of each font of a collection begins; none for bytes that are no collection. */
function directories(bytes: Uint8Array): number[] {
  const view = viewOf(bytes);
  if (bytes.length < HEADER || view.getUint32(0) !== TAG) {
    return [];
  }
  const count = Math.min(
    view.getUint32(8),
    MOST_FACES,
    Math.floor((bytes.length - HEADER) / 4),
  );
  return Array.from({ length: count }, (_, at) =>
    view.getUint32(HEADER + at * 4),
  );
}

/** How many fonts a collection holds; 0 for bytes that are no collection. */
export function facesOf(bytes: Uint8Array): number {
  return directories(bytes).length;
}

/** A length brought up to four bytes, as the tables of a font lie. */
const padded = (length: number) => Math.ceil(length / 4) * 4;

/**
 * A font of a collection by its place in it, counted from 0, as a font file of its own;
 * null where there is none, where it names what lies outside the file, or where it would
 * be larger than `most` bytes.
 */
export function faceOf(
  bytes: Uint8Array,
  face: number,
  most: number,
): Uint8Array | null {
  const from = directories(bytes)[face];
  if (from === undefined || from + DIRECTORY > bytes.length) {
    return null;
  }
  const view = viewOf(bytes);
  const tables = view.getUint16(from + 4);
  const head = DIRECTORY + tables * ENTRY;
  if (from + head > bytes.length) {
    return null;
  }
  const entries = Array.from({ length: tables }, (_, at) => {
    const entry = from + DIRECTORY + at * ENTRY;
    return {
      offset: view.getUint32(entry + 8),
      length: view.getUint32(entry + 12),
    };
  });
  const size = entries.reduce((sum, { length }) => sum + padded(length), head);
  if (
    size > most ||
    entries.some(({ offset, length }) => offset + length > bytes.length)
  ) {
    return null;
  }
  const font = new Uint8Array(size);
  // Its directory as it is, but for where each table lies now.
  font.set(bytes.subarray(from, from + head));
  const made = viewOf(font);
  let at = head;
  for (const [index, { offset, length }] of entries.entries()) {
    font.set(bytes.subarray(offset, offset + length), at);
    made.setUint32(DIRECTORY + index * ENTRY + 8, at);
    at += padded(length);
  }
  return font;
}

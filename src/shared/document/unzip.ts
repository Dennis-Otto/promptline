/**
 * The entries of a project file read from its zip. fflate's unzipSync copies every
 * picture out of the file and unpacks the JSON in JavaScript, a fifth of the time that
 * opening a drawing of 10,000 paths took before it reached the window: here an entry
 * that is stored as it is stays a view of the file, and node:zlib unpacks the others.
 */
import { crc32, inflateRawSync } from "node:zlib";
import { strFromU8, unzipSync } from "fflate";

/** The signatures of the end of a zip, of an entry of its directory and of the entry itself. */
const END = 0x06054b50;
const LISTED = 0x02014b50;
const ENTRY = 0x04034b50;
/** The bytes that an entry starts with. */
const ENTRY_START = Buffer.from("PK\x03\x04", "latin1");

/** How long the end of a zip is without its comment, and the longest with one, in bytes. */
const END_SIZE = 22;
const END_MOST = END_SIZE + 0xffff;

/** What stands in the fields of a zip that is too large for them, whose sizes stand elsewhere. */
const ELSEWHERE = 0xffffffff;

/**
 * The most bytes that the entries of a file unpack to together: far more than any
 * project, whose pictures lie in it as they are, and less than what a broken entry could
 * fill the memory with.
 */
export const MOST_UNPACKED = 2 * 1024 ** 3;

/** Where the end of a zip starts, looked for from its last byte; an error for none. */
function endOf(view: DataView): number {
  const from = view.byteLength - END_SIZE;
  const least = Math.max(0, view.byteLength - END_MOST);
  for (let at = from; at >= least; at -= 1) {
    if (view.getUint32(at, true) === END) {
      return at;
    }
  }
  throw new Error("The zip has no end.");
}

/**
 * The files in a zip by their names; an error for what is no zip. A stored one is a
 * view of the bytes given, which stay as they are. A zip of more than 4 GB, or of more
 * than 65,534 files, is left to fflate. The names of the entries whose bytes aren't those
 * that the zip was written with, as after a copy that lost some, go into `damaged`.
 */
export function unzipped(
  bytes: Uint8Array,
  damaged: Set<string> = new Set(),
  most: number = MOST_UNPACKED,
): Record<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = endOf(view);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (at === ELSEWHERE || count === 0xffff) {
    return unzipSync(bytes);
  }
  const files: Record<string, Uint8Array> = {};
  let room = most;
  for (let entry = 0; entry < count; entry += 1) {
    const start = view.getUint32(at + 42, true);
    if (
      view.getUint32(at, true) !== LISTED ||
      view.getUint32(start, true) !== ENTRY
    ) {
      throw new Error("The zip lists what it doesn't hold.");
    }
    const packing = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const named = at + 46 + view.getUint16(at + 28, true);
    // The name is Latin 1 where the entry doesn't say that it is UTF-8.
    const latin = (view.getUint16(at + 8, true) & 0x800) === 0;
    const name = strFromU8(bytes.subarray(at + 46, named), latin);
    const from =
      start +
      30 +
      view.getUint16(start + 26, true) +
      view.getUint16(start + 28, true);
    const data = bytes.subarray(from, from + size);
    if (data.length !== size || (packing !== 0 && packing !== 8)) {
      throw new Error(`The zip holds no ${name} that can be read.`);
    }
    // Never no room at all, which zlib takes for no limit.
    const file =
      packing === 0
        ? data
        : inflateRawSync(data, { maxOutputLength: Math.max(1, room) });
    room -= packing === 0 ? 0 : file.length;
    if (crc32(file) !== view.getUint32(at + 16, true)) {
      damaged.add(name);
    }
    files[name] = file;
    at = named + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return files;
}

/**
 * The files that lie in a zip whose directory is gone or wrong, as that of a copy that
 * broke off: found by the start of each entry, one after the other, by its name. Those
 * that can't be read, as the last one that the copy cut through, stay out.
 */
export function foundEntries(
  bytes: Uint8Array,
  most: number = MOST_UNPACKED,
): Record<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const search = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const files: Record<string, Uint8Array> = {};
  let room = most;
  let at = search.indexOf(ENTRY_START);
  while (at >= 0 && at + 30 <= bytes.length) {
    const packing = view.getUint16(at + 8, true);
    const size = view.getUint32(at + 18, true);
    const named = at + 30 + view.getUint16(at + 26, true);
    const from = named + view.getUint16(at + 28, true);
    const data = bytes.subarray(from, from + size);
    let after = at + ENTRY_START.length;
    if (data.length === size && (packing === 0 || packing === 8)) {
      try {
        const file =
          packing === 0
            ? data
            : inflateRawSync(data, { maxOutputLength: Math.max(1, room) });
        room -= packing === 0 ? 0 : file.length;
        const latin = (view.getUint16(at + 6, true) & 0x800) === 0;
        files[strFromU8(bytes.subarray(at + 30, named), latin)] = file;
        after = from + size;
      } catch {
        // The next one may lie anywhere behind the start of this one.
      }
    }
    at = search.indexOf(ENTRY_START, after);
  }
  return files;
}

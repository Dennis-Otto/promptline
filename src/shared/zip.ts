/**
 * A zip archive of files whose data was packed beforehand, each by itself, such as the
 * pictures of a project of xTool Studio deflated side by side in threads of their own:
 * byte for byte the archive that fflate's zipSync writes of the same files at the same
 * time, which packs them one after the other. Without zip64, as no file of Promptline
 * comes near 4 GB, and without comments or extra fields, as zipSync writes none.
 */

/** A file of an archive, packed: its data deflated, or stored as it is. */
export interface PackedFile {
  /** Its path in the archive, such as resources/a.png. */
  readonly name: string;
  /** How many bytes it has unpacked. */
  readonly size: number;
  /** The CRC-32 of its bytes unpacked. */
  readonly crc: number;
  /** Its data as the archive holds it. */
  readonly data: Uint8Array;
  /** Whether the data is deflated (method 8) rather than stored (method 0). */
  readonly deflated: boolean;
}

/** The most bytes, entries or offset that an archive without zip64 takes. */
const MOST = 0xffff_ffff;
const MOST_ENTRIES = 0xffff;

/** Writes a number of up to four bytes, the lowest first, as zip wants it. */
function put32(out: Uint8Array, at: number, value: number): void {
  out[at] = value;
  out[at + 1] = value >>> 8;
  out[at + 2] = value >>> 16;
  out[at + 3] = value >>> 24;
}

/** Writes a number of two bytes, the lowest first. */
function put16(out: Uint8Array, at: number, value: number): void {
  out[at] = value;
  out[at + 1] = value >>> 8;
}

/** The time of a file as zip keeps it: the date and the time of day, in local time, to two seconds. */
export function dosTime(time: number): number {
  const date = new Date(time);
  const year = date.getFullYear() - 1980;
  if (year < 0 || year > 119) {
    throw new Error("A zip archive takes dates from 1980 to 2099 only.");
  }
  return (
    (year << 25) |
    ((date.getMonth() + 1) << 21) |
    (date.getDate() << 16) |
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    (date.getSeconds() >> 1)
  );
}

/**
 * The archive of the files, in their order, each dated `time` (ms since 1970): what
 * zipSync gives for the same files with `mtime: time`, or at that time without one.
 * Throws where it would take zip64.
 */
export function zipPacked(
  files: readonly PackedFile[],
  time: number,
): Uint8Array {
  const encoder = new TextEncoder();
  const names = files.map((file) => encoder.encode(file.name));
  let local = 0;
  let central = 0;
  files.forEach((file, at) => {
    const name = (names[at] as Uint8Array).length;
    if (file.size > MOST || file.data.length > MOST || name > 0xffff) {
      throw new Error(
        `${file.name} is too large for a zip archive without zip64.`,
      );
    }
    local += 30 + name + file.data.length;
    central += 46 + name;
  });
  if (files.length > MOST_ENTRIES || local > MOST) {
    throw new Error(
      "Too many or too large files for a zip archive without zip64.",
    );
  }
  const stamp = dosTime(time);
  const out = new Uint8Array(local + central + 22);
  // Each file's header and data, then the directory of them all, then its end.
  let at = 0;
  let listed = local;
  files.forEach((file, index) => {
    const name = names[index] as Uint8Array;
    // Bit 11 of the flags: the name is UTF-8, where it isn't ASCII alone.
    const utf8 = name.length !== file.name.length ? 8 : 0;
    const method = file.deflated ? 8 : 0;
    // The header before the data.
    put32(out, at, 0x04034b50);
    out[at + 4] = 20;
    out[at + 7] = utf8;
    out[at + 8] = method;
    put32(out, at + 10, stamp);
    put32(out, at + 14, file.crc);
    put32(out, at + 18, file.data.length);
    put32(out, at + 22, file.size);
    put16(out, at + 26, name.length);
    out.set(name, at + 30);
    out.set(file.data, at + 30 + name.length);
    // Its entry in the directory.
    put32(out, listed, 0x02014b50);
    out[listed + 4] = 20;
    out[listed + 6] = 20;
    out[listed + 9] = utf8;
    out[listed + 10] = method;
    put32(out, listed + 12, stamp);
    put32(out, listed + 16, file.crc);
    put32(out, listed + 20, file.data.length);
    put32(out, listed + 24, file.size);
    put16(out, listed + 28, name.length);
    put32(out, listed + 42, at);
    out.set(name, listed + 46);
    at += 30 + name.length + file.data.length;
    listed += 46 + name.length;
  });
  // The end of the directory: how many entries, its size and where it starts.
  put32(out, listed, 0x06054b50);
  put16(out, listed + 8, files.length);
  put16(out, listed + 10, files.length);
  put32(out, listed + 12, central);
  put32(out, listed + 16, local);
  return out;
}

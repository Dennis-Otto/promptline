/**
 * Zips files as fflate's zipSync does, byte for byte, but with the large ones deflated
 * side by side on the threads of the work (work/thread.ts), so that the main process
 * never waits for them: a plate of a large project holds pictures of megabytes, which
 * zipSync deflated one after the other in the main process: 1.2 s for a plate of a
 * project of 45 pictures at 500 PPI, 15 s for all ten of its plates. Small files are
 * deflated at once, as posting them would take longer than they take.
 */
import { crc32 } from "node:zlib";
import { deflateSync } from "fflate";
import { type PackedFile, zipPacked } from "../shared/zip.ts";
import { inlineWork, type Work } from "./work/jobs.ts";

/** The size from which a file is deflated on a thread, as fflate's own zip does. */
export const ON_THREAD = 160_000;

/** A file packed for the archive: deflated at once where small, by the work where large. */
export async function packedFile(
  name: string,
  bytes: Uint8Array,
  work: Work = inlineWork,
): Promise<PackedFile> {
  const data =
    bytes.length < ON_THREAD
      ? deflateSync(bytes)
      : await work.run("deflate", bytes);
  return { name, size: bytes.length, crc: crc32(bytes), data, deflated: true };
}

/**
 * The zip of the files, in their order, dated `time`: the bytes that zipSync(files)
 * gives at that time, the large files deflated side by side by the work.
 */
export async function zipFiles(
  files: Readonly<Record<string, Uint8Array>>,
  time: number,
  work: Work = inlineWork,
): Promise<Uint8Array> {
  const packed = await Promise.all(
    Object.entries(files).map(([name, bytes]) => packedFile(name, bytes, work)),
  );
  return zipPacked(packed, time);
}

/** The entries of a project file as unzipped reads them, against fflate's own reader. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strToU8, unzipSync, type Zippable, zipSync } from "fflate";
import { unzipped } from "../src/shared/document/unzip.ts";

const files = {
  "manifest.json": strToU8('{"format":"promptline"}'),
  "document.json": strToU8(JSON.stringify({ d: "M0 0 L10 10 ".repeat(500) })),
  "blobs/a": [
    Uint8Array.from({ length: 300 }, (_, at) => at % 251),
    { level: 0 },
  ],
  "Größe.txt": strToU8("ä"),
  empty: new Uint8Array(),
} satisfies Zippable;

/** The entries as plain arrays, as zlib gives a Buffer where fflate gives a Uint8Array. */
const plain = (entries: Record<string, Uint8Array>) =>
  Object.entries(entries).map(([name, bytes]) => [name, Array.from(bytes)]);

describe("the entries of a project file", () => {
  it("are those that fflate reads, a stored one a view of the file", () => {
    const zip = zipSync({ ...files });
    // Within a larger buffer, as a file read into one that is shared.
    const around = new Uint8Array(zip.length + 20);
    around.set(zip, 7);
    const bytes = around.subarray(7, 7 + zip.length);
    const read = unzipped(bytes);
    assert.deepEqual(plain(read), plain(unzipSync(bytes)));
    assert.equal(read["blobs/a"]?.buffer, around.buffer);
    assert.deepEqual(plain(unzipped(zipSync({}))), []);
  });

  it("are found behind a comment at the end of the zip, and with names in Latin 1", () => {
    const zip = zipSync({ a: strToU8("one") });
    const comment = strToU8("written by hand");
    const bytes = new Uint8Array(zip.length + comment.length);
    bytes.set(zip);
    bytes.set(comment, zip.length);
    const view = new DataView(bytes.buffer);
    view.setUint16(zip.length - 2, comment.length, true);
    assert.deepEqual(plain(unzipped(bytes)), plain(unzipSync(zip)));
    // The name of the entry in the directory, a byte that is no UTF-8.
    const at = zip.length - 22 - 1;
    assert.equal(bytes[at], "a".charCodeAt(0));
    bytes[at] = 0xe9;
    assert.deepEqual(Object.keys(unzipped(bytes)), ["é"]);
  });

  it("say which of them aren't as they were packed, as after a copy that lost bytes", () => {
    const zip = zipSync({ ...files });
    const found = (bytes: Uint8Array) => {
      const damaged = new Set<string>();
      unzipped(bytes, damaged);
      return [...damaged];
    };
    assert.deepEqual(found(zip), []);
    // A byte of the stored picture, which is still read.
    const at = Buffer.from(zip).indexOf("blobs/a") + "blobs/a".length + 100;
    zip[at] = (zip[at] as number) ^ 0xff;
    assert.deepEqual(found(zip), ["blobs/a"]);
  });

  it("unpack to no more than they may together, stored ones aside", () => {
    const zip = zipSync({ ...files, more: new Uint8Array(4000) });
    const packed =
      files["manifest.json"].length +
      files["document.json"].length +
      files["Größe.txt"].length +
      4000;
    const read = (most: number) => unzipped(zip, undefined, most);
    assert.equal(Object.keys(read(packed)).length, 6);
    assert.throws(() => read(packed - 1), /larger than/);
    assert.throws(() => read(files["manifest.json"].length), /larger than/);
  });

  it("are left to fflate in a zip too large for its fields", () => {
    const zip = zipSync({ a: strToU8("one") });
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    // What a reader makes of it: the entries, or why it fails.
    const made = (read: (bytes: Uint8Array) => unknown) => {
      try {
        return read(zip);
      } catch (error) {
        return (error as Error).message;
      }
    };
    // Its directory, or how many files it has, stands elsewhere, which this zip lacks.
    view.setUint32(zip.length - 6, 0xffffffff, true);
    assert.deepEqual(made(unzipped), made(unzipSync));
    view.setUint32(zip.length - 6, 0, true);
    view.setUint16(zip.length - 12, 0xffff, true);
    assert.deepEqual(made(unzipped), made(unzipSync));
  });

  it("fail where the bytes are no zip, or hold not what they list", () => {
    assert.throws(() => unzipped(strToU8("Probe")), /no end/);
    assert.throws(() => unzipped(new Uint8Array(100_000)), /no end/);
    const broken = (change: (view: DataView, listed: number) => void) => {
      const zip = zipSync({ a: strToU8("one".repeat(9)) });
      const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
      change(view, view.getUint32(zip.length - 6, true));
      return () => unzipped(zip);
    };
    assert.throws(
      broken((view, listed) => view.setUint8(listed, 0)),
      /lists what it doesn't hold/,
    );
    assert.throws(
      broken((view) => view.setUint8(0, 0)),
      /lists what it doesn't hold/,
    );
    // Packed in a way that no reader here knows, and shorter than it says.
    assert.throws(
      broken((view, listed) => view.setUint16(listed + 10, 12, true)),
      /holds no a that can be read/,
    );
    assert.throws(
      broken((view, listed) => view.setUint32(listed + 20, 9999, true)),
      /holds no a that can be read/,
    );
  });
});

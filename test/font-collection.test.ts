import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { inflateSync } from "node:zlib";
import { parsedOnce } from "../src/main/font.ts";
import { faceOf, facesOf, MOST_FACES } from "../src/main/font-collection.ts";
import {
  fontLibrary,
  fontNames,
  MAX_SYSTEM_FONT,
  scanFonts,
} from "../src/main/fonts.ts";
import { tempFolder } from "./temp.ts";

const resolve = createRequire(import.meta.url).resolve;
const woff = (weight: number) =>
  readFileSync(
    resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff`),
  );

/** A table of a font: its tag, its checksum and its bytes. */
interface Table {
  readonly tag: number;
  readonly checksum: number;
  readonly data: Buffer;
}

/** The kind of a font of a WOFF, and its tables, unpacked. */
function tablesOf(file: Buffer): { flavour: number; tables: Table[] } {
  const tables = Array.from({ length: file.readUInt16BE(12) }, (_, at) => {
    const entry = 44 + at * 20;
    const [offset, packed, length] = [4, 8, 12].map((by) =>
      file.readUInt32BE(entry + by),
    ) as [number, number, number];
    const bytes = file.subarray(offset, offset + packed);
    return {
      tag: file.readUInt32BE(entry),
      checksum: file.readUInt32BE(entry + 16),
      data: packed < length ? inflateSync(bytes) : bytes,
    };
  });
  return { flavour: file.readUInt32BE(4), tables };
}

/** A collection of the fonts of some WOFFs, which share the tables that are the same. */
function collectionOf(...files: Buffer[]): Uint8Array {
  const fonts = files.map(tablesOf);
  const heads = fonts.map(({ tables }) => 12 + tables.length * 16);
  const list = 12 + fonts.length * 4;
  const parts: Buffer[] = [];
  let end = list + heads.reduce((sum, length) => sum + length, 0);
  const placed = new Map<string, number>();
  const place = (data: Buffer) => {
    const key = data.toString("latin1");
    const there = placed.get(key);
    if (there !== undefined) {
      return there;
    }
    const at = end;
    placed.set(key, at);
    const padded = Buffer.alloc(Math.ceil(data.length / 4) * 4);
    data.copy(padded);
    parts.push(padded);
    end += padded.length;
    return at;
  };
  const front = Buffer.alloc(end);
  front.write("ttcf", 0, "latin1");
  front.writeUInt32BE(0x00010000, 4);
  front.writeUInt32BE(fonts.length, 8);
  let at = list;
  for (const [index, { flavour, tables }] of fonts.entries()) {
    front.writeUInt32BE(at, 12 + index * 4);
    front.writeUInt32BE(flavour, at);
    front.writeUInt16BE(tables.length, at + 4);
    for (const [entry, { tag, checksum, data }] of tables.entries()) {
      const to = at + 12 + entry * 16;
      front.writeUInt32BE(tag, to);
      front.writeUInt32BE(checksum, to + 4);
      front.writeUInt32BE(place(data), to + 8);
      front.writeUInt32BE(data.length, to + 12);
    }
    at += heads[index] as number;
  }
  return new Uint8Array(Buffer.concat([front, ...parts]));
}

const INTER = collectionOf(woff(400), woff(700));
const MOST = 1024 * 1024;

/** The outline of some letters in a font of its bytes. */
const drawn = (key: string, bytes: Uint8Array) => {
  const font = parsedOnce(`test:${key}`, () => bytes);
  return [..."Ag3"].map((letter) =>
    font.charToGlyph(letter).getPath(0, 0, 10).toPathData(3),
  );
};

describe("a collection of fonts", () => {
  it("gives each of its fonts as a font file of its own, which draws the same letters", () => {
    assert.equal(facesOf(INTER), 2);
    for (const [face, weight, style] of [
      [0, 400, "Regular"],
      [1, 700, "Bold"],
    ] as const) {
      const font = faceOf(INTER, face, MOST);
      assert.ok(font);
      assert.ok(font.length < INTER.length);
      assert.deepEqual(fontNames(font), { family: "Inter", style });
      assert.deepEqual(
        drawn(`face-${face}`, font),
        drawn(`woff-${face}`, new Uint8Array(woff(weight))),
      );
    }
    assert.notDeepEqual(
      drawn("face-0", new Uint8Array()),
      drawn("face-1", new Uint8Array()),
    );
    // Read from anywhere in a larger piece of memory, as Node hands out small files.
    const within = new Uint8Array(INTER.length + 7);
    within.set(INTER, 7);
    assert.deepEqual(
      faceOf(within.subarray(7), 1, MOST),
      faceOf(INTER, 1, MOST),
    );
  });

  it("gives none where there is none, or where what it says isn't there", () => {
    assert.equal(facesOf(new Uint8Array([1, 2, 3])), 0);
    assert.equal(facesOf(new Uint8Array(woff(400))), 0);
    assert.equal(faceOf(new Uint8Array(woff(400)), 0, MOST), null);
    assert.equal(faceOf(INTER, 2, MOST), null);
    // Larger than it may be: nothing of it is copied.
    const size = (faceOf(INTER, 0, MOST) as Uint8Array).length;
    assert.ok(faceOf(INTER, 0, size));
    assert.equal(faceOf(INTER, 0, size - 1), null);
    /** The collection with a number of 32 bits changed, or cut off. */
    const broken = (at: number, value: number, length = INTER.length) => {
      const bytes = INTER.slice(0, length);
      new DataView(bytes.buffer).setUint32(at, value);
      return bytes;
    };
    const first = new DataView(INTER.buffer).getUint32(12);
    // Its directory, or a table of it, beyond the end of the file.
    for (const bytes of [
      broken(12, INTER.length - 4),
      broken(12, INTER.length - 20),
      broken(first + 12 + 8, INTER.length),
      broken(first + 12 + 12, 0xffffffff),
    ]) {
      assert.equal(faceOf(bytes, 0, 2 ** 40), null);
    }
    // As many as it says, but no more than fit into the file or anyone needs.
    assert.equal(facesOf(broken(8, 0xffffffff, 12 + 4 * 3)), 3);
    assert.equal(facesOf(broken(8, 0xffffffff)), MOST_FACES);
  });
});

describe("the collections among the fonts of the system", () => {
  it("list each of their fonts, kept between the starts, and give its bytes alone", async () => {
    const folder = tempFolder("promptline-collections-");
    const cache = path.join(folder, "data", "font-cache.json");
    mkdirSync(path.dirname(cache));
    writeFileSync(path.join(folder, "Inter.ttc"), INTER);
    // One whose second font is broken gives its first.
    const half = collectionOf(woff(300), woff(500));
    const second = new DataView(half.buffer).getUint32(16);
    new DataView(half.buffer).setUint32(second + 12 + 8, half.length);
    writeFileSync(path.join(folder, "Half.otc"), half);
    let read = 0;
    let pauses = 0;
    const start = () =>
      fontLibrary(
        () => [folder],
        cache,
        (folders, known) =>
          scanFonts(
            folders,
            known,
            async () => {
              pauses += 1;
            },
            async (file) => {
              read += 1;
              return new Uint8Array(readFileSync(file));
            },
          ),
      );
    const listed = [
      { family: "Inter", style: "Regular" },
      { family: "Inter Bold", style: "Bold" },
      { family: "Inter Light", style: "Regular" },
    ];
    const first = start();
    assert.deepEqual(await first.families(), listed);
    assert.equal(read, 2);
    // The app answers between the fonts of a file as between the files.
    assert.equal(pauses, 6);
    const again = start();
    assert.deepEqual(await again.families(), listed);
    assert.equal(read, 2);
    assert.deepEqual(
      await again.bytes("Inter Bold"),
      faceOf(INTER, 1, MAX_SYSTEM_FONT),
    );
    assert.deepEqual(
      fontNames((await again.bytes("Inter Light")) as Uint8Array),
      { family: "Inter Light", style: "Regular" },
    );
  });
});

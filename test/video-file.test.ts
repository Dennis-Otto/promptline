import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type EncodedFrame,
  KEY_EVERY,
  mp4Of,
  recordsMp4,
  VIDEO_CODECS,
  webmOf,
} from "../src/shared/solid/video.ts";

/** Frames of a video at 30 a second, each of its own bytes, one alone each KEY_EVERY. */
function framesOf(
  count: number,
  sizes = (at: number) => 10 + at,
): EncodedFrame[] {
  return Array.from({ length: count }, (_, at) => ({
    data: Uint8Array.from(
      { length: sizes(at) },
      (_, step) => (at + step) % 256,
    ),
    timestamp: Math.round((at * 1e6) / 30),
    key: at % KEY_EVERY === 0,
  }));
}

/** An element of EBML as read back: its number, where its content starts and ends, and its children. */
interface Element {
  readonly id: number;
  readonly start: number;
  readonly end: number;
  readonly children: Element[];
}

/** The elements of EBML that hold others. */
const MASTERS = new Set([
  0x1a45dfa3, 0x18538067, 0x114d9b74, 0x4dbb, 0x1549a966, 0x1654ae6b, 0xae,
  0xe0, 0x1f43b675, 0x1c53bb6b, 0xbb, 0xb7,
]);

/** A number of EBML that carries its length in its first byte: with its marker, or without as a size. */
function vint(
  bytes: Uint8Array,
  at: number,
  marked: boolean,
): [number, number] {
  const first = bytes[at] as number;
  let length = 1;
  while (!(first & (0x80 >> (length - 1)))) {
    length += 1;
  }
  let value = marked ? first : first & (0xff >> length);
  for (let step = 1; step < length; step += 1) {
    value = value * 256 + (bytes[at + step] as number);
  }
  return [value, at + length];
}

/** The elements of EBML from one place to another. */
function elements(bytes: Uint8Array, from: number, to: number): Element[] {
  const out: Element[] = [];
  let at = from;
  while (at < to) {
    const [id, sized] = vint(bytes, at, true);
    const [size, start] = vint(bytes, sized, false);
    const end = start + size;
    assert.ok(end <= to, `element ${id.toString(16)} runs past its parent`);
    out.push({
      id,
      start,
      end,
      children: MASTERS.has(id) ? elements(bytes, start, end) : [],
    });
    at = end;
  }
  assert.equal(at, to);
  return out;
}

/** The whole number of an element. */
function wholeOf(bytes: Uint8Array, element: Element): number {
  let value = 0;
  for (let at = element.start; at < element.end; at += 1) {
    value = value * 256 + (bytes[at] as number);
  }
  return value;
}

/** The text of an element. */
const textOf = (bytes: Uint8Array, element: Element) =>
  String.fromCharCode(...bytes.subarray(element.start, element.end));

/** The one child of an element by its number. */
function child(parent: Element, id: number): Element {
  const found = parent.children.filter((each) => each.id === id);
  assert.equal(found.length, 1, `one ${id.toString(16)}`);
  return found[0] as Element;
}

/** A box of an MP4 as read back: its kind, where its content starts and ends. */
interface Box {
  readonly kind: string;
  readonly start: number;
  readonly end: number;
}

/** The boxes of an MP4 from one place to another, each by its path of kinds. */
function boxes(
  bytes: Uint8Array,
  from: number,
  to: number,
  path = "",
  out = new Map<string, Box>(),
): Map<string, Box> {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const containers = new Set(["moov", "trak", "mdia", "minf", "dinf", "stbl"]);
  let at = from;
  while (at < to) {
    const size = view.getUint32(at);
    const kind = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const end = at + size;
    assert.ok(size >= 8 && end <= to, `box ${kind} runs past its parent`);
    const named = `${path}${kind}`;
    out.set(named, { kind, start: at + 8, end });
    if (containers.has(kind)) {
      boxes(bytes, at + 8, end, `${named}/`, out);
    }
    at = end;
  }
  assert.equal(at, to);
  return out;
}

/** The whole numbers of four bytes in a box, from a place in its content. */
function wordsOf(bytes: Uint8Array, box: Box, from: number): number[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const out: number[] = [];
  for (let at = box.start + from; at < box.end; at += 4) {
    out.push(view.getUint32(at));
  }
  return out;
}

describe("the files of a video", () => {
  it("asks the encoder for VP9 or VP8 in a WebM, and for H.264 in an MP4", () => {
    assert.deepEqual(VIDEO_CODECS.webm, ["vp09.00.51.08", "vp8"]);
    assert.ok(VIDEO_CODECS.mp4.every((codec) => codec.startsWith("avc1.")));
    assert.equal(KEY_EVERY, 60);
  });

  it("puts the frames of a WebM into clusters from each that stands alone, with its cues", () => {
    const frames = framesOf(150, (at) => (at === 3 ? 300 : 10 + at));
    const bytes = webmOf(frames, "vp9", {
      width: 480,
      height: 270,
      duration: 5_000_000,
    });
    const [header, segment, ...rest] = elements(bytes, 0, bytes.length);
    assert.deepEqual(rest, []);
    assert.equal((header as Element).id, 0x1a45dfa3);
    assert.equal(textOf(bytes, child(header as Element, 0x4282)), "webm");
    const top = segment as Element;
    assert.equal(top.id, 0x18538067);
    const info = child(top, 0x1549a966);
    assert.equal(wholeOf(bytes, child(info, 0x2ad7b1)), 1_000_000);
    const duration = child(info, 0x4489);
    assert.equal(new DataView(bytes.buffer).getFloat64(duration.start), 5000);
    const entry = child(child(top, 0x1654ae6b), 0xae);
    assert.equal(textOf(bytes, child(entry, 0x86)), "V_VP9");
    const video = child(entry, 0xe0);
    assert.equal(wholeOf(bytes, child(video, 0xb0)), 480);
    assert.equal(wholeOf(bytes, child(video, 0xba)), 270);
    // As the end-to-end test looks for it: 480 in two bytes.
    const width = child(video, 0xb0);
    assert.deepEqual(
      [...bytes.subarray(width.start - 2, width.end)],
      [0xb0, 0x82, 0x01, 0xe0],
    );
    // A cluster from each of the frames 0, 60 and 120, each block at its time after it.
    const clusters = top.children.filter((each) => each.id === 0x1f43b675);
    assert.deepEqual(
      clusters.map((cluster) => wholeOf(bytes, child(cluster, 0xe7))),
      [0, 2000, 4000],
    );
    const blocks = clusters.flatMap((cluster) =>
      cluster.children.filter((each) => each.id === 0xa3),
    );
    assert.equal(blocks.length, 150);
    blocks.forEach((block, at) => {
      const frame = frames[at] as EncodedFrame;
      const view = new DataView(bytes.buffer, block.start);
      assert.equal(bytes[block.start], 0x81);
      assert.equal(
        view.getInt16(1),
        Math.round(frame.timestamp / 1000) - Math.floor(at / 60) * 2000,
      );
      assert.equal(bytes[block.start + 3], frame.key ? 0x80 : 0);
      assert.deepEqual(bytes.subarray(block.start + 4, block.end), frame.data);
    });
    // The cues point at each cluster, and the seek head at the info, the tracks and the cues.
    const segmentStart = top.start;
    const cues = child(top, 0x1c53bb6b).children;
    assert.deepEqual(
      cues.map((point) => [
        wholeOf(bytes, child(point, 0xb3)),
        wholeOf(bytes, child(child(point, 0xb7), 0xf1)) + segmentStart,
      ]),
      clusters.map((cluster, at) => [
        at * 2000,
        cluster.start - 4 - sizeLength(cluster),
      ]),
    );
    const seeks = child(top, 0x114d9b74).children.map((seek) => [
      wholeOf(bytes, child(seek, 0x53ab)),
      wholeOf(bytes, child(seek, 0x53ac)) + segmentStart,
    ]);
    const startOf = (id: number) => {
      const found = child(top, id);
      return found.start - idLength(id) - sizeLength(found);
    };
    assert.deepEqual(seeks, [
      [0x1549a966, startOf(0x1549a966)],
      [0x1654ae6b, startOf(0x1654ae6b)],
      [0x1c53bb6b, startOf(0x1c53bb6b)],
    ]);
  });

  it("starts a cluster where a frame would lie too long after its start, and writes VP8", () => {
    const frames: EncodedFrame[] = [
      { data: new Uint8Array([1]), timestamp: 0, key: true },
      { data: new Uint8Array([2]), timestamp: 30_000_000, key: false },
      { data: new Uint8Array([3]), timestamp: 40_000_000, key: false },
      // Near the start of the second cluster, though far from that of the first.
      { data: new Uint8Array([4]), timestamp: 50_000_000, key: false },
    ];
    const bytes = webmOf(frames, "vp8", {
      width: 64,
      height: 64,
      duration: 50_033_333,
    });
    const segment = elements(bytes, 0, bytes.length)[1] as Element;
    const entry = child(child(segment, 0x1654ae6b), 0xae);
    assert.equal(textOf(bytes, child(entry, 0x86)), "V_VP8");
    const clusters = segment.children.filter((each) => each.id === 0x1f43b675);
    assert.deepEqual(
      clusters.map((cluster) => wholeOf(bytes, child(cluster, 0xe7))),
      [0, 40_000],
    );
  });

  it("writes an MP4 with its index first, each frame's size, time and whether it stands alone", () => {
    const frames = framesOf(90);
    const description = new Uint8Array([1, 0x64, 0, 0x28, 0xff, 0xe1]);
    const bytes = mp4Of(frames, description, {
      width: 1080,
      height: 1920,
      duration: 3_100_000,
    });
    const found = boxes(bytes, 0, bytes.length);
    assert.deepEqual(
      [...found.keys()].filter((path) => !path.includes("/")),
      ["ftyp", "moov", "mdat"],
    );
    const ftyp = found.get("ftyp") as Box;
    assert.equal(
      String.fromCharCode(...bytes.subarray(ftyp.start, ftyp.start + 4)),
      "isom",
    );
    const view = new DataView(bytes.buffer);
    const mvhd = found.get("moov/mvhd") as Box;
    // Its time in ms, of a second of 1000.
    assert.equal(view.getUint32(mvhd.start + 12), 1000);
    assert.equal(view.getUint32(mvhd.start + 16), 3100);
    const tkhd = found.get("moov/trak/tkhd") as Box;
    assert.equal(view.getUint32(tkhd.end - 8), 1080 * 0x10000);
    assert.equal(view.getUint32(tkhd.end - 4), 1920 * 0x10000);
    // The film plays at its pace, its one track, shown and in the film, as it was taken:
    // neither turned nor scaled.
    const unturned = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];
    assert.equal(view.getUint32(mvhd.start + 20), 0x10000);
    assert.deepEqual(wordsOf(bytes, mvhd, 36).slice(0, 9), unturned);
    assert.equal(view.getUint32(mvhd.end - 4), 2);
    assert.deepEqual(wordsOf(bytes, tkhd, 0), [
      3,
      0,
      0,
      1,
      0,
      3100,
      0,
      0,
      0,
      0,
      ...unturned,
      1080 * 65536,
      1920 * 65536,
    ]);
    const mdhd = found.get("moov/trak/mdia/mdhd") as Box;
    assert.equal(view.getUint32(mdhd.start + 12), 90_000);
    assert.equal(view.getUint32(mdhd.start + 16), 279_000);
    const hdlr = found.get("moov/trak/mdia/hdlr") as Box;
    assert.equal(
      String.fromCharCode(...bytes.subarray(hdlr.start + 8, hdlr.start + 12)),
      "vide",
    );
    // The sample entry of H.264, its size, and the parameter sets of the encoder.
    const stsd = found.get("moov/trak/mdia/minf/stbl/stsd") as Box;
    const entry = stsd.start + 8;
    assert.equal(
      String.fromCharCode(...bytes.subarray(entry + 4, entry + 8)),
      "avc1",
    );
    assert.equal(view.getUint16(entry + 8 + 24), 1080);
    assert.equal(view.getUint16(entry + 8 + 26), 1920);
    assert.deepEqual(
      [...bytes.subarray(stsd.end - description.length, stsd.end)],
      [...description],
    );
    assert.equal(
      String.fromCharCode(
        ...bytes.subarray(
          stsd.end - description.length - 4,
          stsd.end - description.length,
        ),
      ),
      "avcC",
    );
    // 3000 ticks each at 30 frames a second, as 1 s is 90000; the last to the end,
    // 0.1 s later than the frames would.
    const stts = wordsOf(
      bytes,
      found.get("moov/trak/mdia/minf/stbl/stts") as Box,
      4,
    );
    assert.deepEqual(stts, [2, 89, 3000, 1, 12_000]);
    // Every frame in the one chunk, each as the one sample entry says.
    assert.deepEqual(
      wordsOf(bytes, found.get("moov/trak/mdia/minf/stbl/stsc") as Box, 4),
      [1, 1, 90, 1],
    );
    // Each of these boxes as long as its standard, ISO/IEC 14496-12, says.
    assert.deepEqual(
      [
        "moov/mvhd",
        "moov/trak/tkhd",
        "moov/trak/mdia/mdhd",
        "moov/trak/mdia/minf/vmhd",
      ].map((name) => {
        const { start, end } = found.get(name) as Box;
        return end - start;
      }),
      [100, 84, 24, 12],
    );
    const stss = wordsOf(
      bytes,
      found.get("moov/trak/mdia/minf/stbl/stss") as Box,
      4,
    );
    assert.deepEqual(stss, [2, 1, 61]);
    const stsz = wordsOf(
      bytes,
      found.get("moov/trak/mdia/minf/stbl/stsz") as Box,
      4,
    );
    assert.deepEqual(stsz, [0, 90, ...frames.map(({ data }) => data.length)]);
    // The one chunk starts at the data of the frames, one after another.
    const stco = wordsOf(
      bytes,
      found.get("moov/trak/mdia/minf/stbl/stco") as Box,
      4,
    );
    const mdat = found.get("mdat") as Box;
    assert.deepEqual(stco, [1, mdat.start]);
    let at = mdat.start;
    for (const frame of frames) {
      assert.deepEqual(bytes.subarray(at, at + frame.data.length), frame.data);
      at += frame.data.length;
    }
    assert.equal(at, mdat.end);
  });
});

/** The bytes of the number of an element of EBML. */
const idLength = (id: number) =>
  id > 0xffffff ? 4 : id > 0xffff ? 3 : id > 0xff ? 2 : 1;

/** The bytes of the size of an element, by how long its content is. */
function sizeLength(element: Element): number {
  let length = 1;
  while (element.end - element.start >= 2 ** (7 * length) - 1) {
    length += 1;
  }
  return length;
}

describe("whether the window records an MP4", () => {
  it("is what the encoder says of one of its codecs", async () => {
    const asked: string[] = [];
    const last = VIDEO_CODECS.mp4.at(-1);
    assert.equal(
      await recordsMp4(async (codec) => {
        asked.push(codec);
        if (codec === VIDEO_CODECS.mp4[0]) {
          throw new TypeError("no such codec");
        }
        return codec === last;
      }),
      true,
    );
    assert.deepEqual(asked, [...VIDEO_CODECS.mp4]);
    assert.equal(await recordsMp4(async () => undefined), false);
  });
});

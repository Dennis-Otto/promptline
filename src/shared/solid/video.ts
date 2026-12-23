/**
 * The files of the videos of render_product, put together from the frames that the
 * encoder of the page (WebCodecs) made: a WebM of VP9 or VP8, an MP4 of H.264. Each
 * frame carries its own time, so that a video comes out the same however fast the
 * page draws, and whether the window is shown or not: a recorder of the page, which
 * takes the frames as they play, got none while nobody was at the computer.
 *
 * Plain functions, so that the tests read back what they write; the page encodes the
 * frames (src/renderer/product/index.ts).
 */

/** A frame as the encoder made it: its bytes, its time in microseconds, and whether it stands alone. */
export interface EncodedFrame {
  readonly data: Uint8Array;
  readonly timestamp: number;
  readonly key: boolean;
}

/** What a file of a video says of its frames: its size in pixels and how long it lasts, in microseconds. */
export interface VideoTrack {
  readonly width: number;
  readonly height: number;
  readonly duration: number;
}

/**
 * The codecs that the encoder of the page is asked for, the best first: VP9 or VP8 for
 * a WebM, H.264 for an MP4, its High profile at level 5.1 first, which takes any size
 * of a video, then smaller levels and the Baseline profile.
 */
export const VIDEO_CODECS = {
  webm: ["vp09.00.51.08", "vp8"],
  mp4: ["avc1.640033", "avc1.640028", "avc1.42001f"],
} as const;

/**
 * Whether an encoder takes one of the codecs of an MP4, as the video is made with: asked
 * of another part of the page, the window said that it records none though it did, or the
 * other way round. `takes` asks the encoder; one that throws takes it not.
 */
export async function recordsMp4(
  takes: (codec: string) => Promise<boolean | undefined>,
): Promise<boolean> {
  for (const codec of VIDEO_CODECS.mp4) {
    if (await takes(codec).catch(() => false)) {
      return true;
    }
  }
  return false;
}

/** How often a frame stands alone, in frames: one each 2 s, so that a player can seek. */
export const KEY_EVERY = 60;

/** The bytes of several pieces one after another. */
function joined(pieces: readonly Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(
    pieces.reduce((sum, piece) => sum + piece.length, 0),
  );
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.length;
  }
  return whole;
}

/** A whole number as so many bytes, the highest first. */
function bigEndian(value: number, bytes: number): Uint8Array {
  const out = new Uint8Array(bytes);
  let rest = value;
  for (let at = bytes - 1; at >= 0; at -= 1) {
    out[at] = rest % 256;
    rest = Math.floor(rest / 256);
  }
  return out;
}

/** The bytes of a text of ASCII. */
const ascii = (text: string) =>
  Uint8Array.from(text, (character) => character.charCodeAt(0));

// The elements of a WebM (EBML), as its specification numbers them.
const EBML = 0x1a45dfa3;
const SEGMENT = 0x18538067;
const SEEK_HEAD = 0x114d9b74;
const SEEK = 0x4dbb;
const SEEK_ID = 0x53ab;
const SEEK_POSITION = 0x53ac;
const INFO = 0x1549a966;
const TRACKS = 0x1654ae6b;
const CLUSTER = 0x1f43b675;
const CUES = 0x1c53bb6b;

/** The bytes of the number of an element of EBML, which carries its own length. */
function idBytes(id: number): Uint8Array {
  return bigEndian(id, id > 0xffffff ? 4 : id > 0xffff ? 3 : id > 0xff ? 2 : 1);
}

/** A size in EBML: the fewest bytes, the first marking how many. */
function sizeBytes(size: number): Uint8Array {
  let length = 1;
  // All ones in the bits that a length leaves means an unknown size, so one fewer.
  while (size >= 2 ** (7 * length) - 1) {
    length += 1;
  }
  const out = bigEndian(size, length);
  out[0] = (out[0] as number) | (0x80 >> (length - 1));
  return out;
}

/** An element of EBML of its parts. */
function element(id: number, ...body: readonly Uint8Array[]): Uint8Array {
  const content = joined(body);
  return joined([idBytes(id), sizeBytes(content.length), content]);
}

/** An element of a whole number, in the fewest bytes, or in so many. */
function whole(id: number, value: number, bytes?: number): Uint8Array {
  let length = bytes ?? 1;
  while (value >= 2 ** (8 * length)) {
    length += 1;
  }
  return element(id, bigEndian(value, length));
}

/** An element of a number with a fraction, in eight bytes. */
function float(id: number, value: number): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setFloat64(0, value);
  return element(id, out);
}

/** The milliseconds of a time in microseconds, as a WebM counts. */
const millis = (micros: number) => Math.round(micros / 1000);

/** The longest time of a frame after the start of its cluster, in ms, as a block keeps it in two bytes. */
const CLUSTER_SPAN = 32_767;

/**
 * A WebM of frames of VP9 or VP8: a cluster from each frame that stands alone, or
 * where a cluster would grow too long, with the cues to seek to each, and the seek
 * head that points at them.
 */
export function webmOf(
  frames: readonly EncodedFrame[],
  codec: "vp9" | "vp8",
  { width, height, duration }: VideoTrack,
): Uint8Array {
  const header = element(
    EBML,
    whole(0x4286, 1),
    whole(0x42f7, 1),
    whole(0x42f2, 4),
    whole(0x42f3, 8),
    element(0x4282, ascii("webm")),
    whole(0x4287, 4),
    whole(0x4285, 2),
  );
  const info = element(
    INFO,
    whole(0x2ad7b1, 1_000_000),
    element(0x4d80, ascii("Promptline")),
    element(0x5741, ascii("Promptline")),
    float(0x4489, duration / 1000),
  );
  const tracks = element(
    TRACKS,
    element(
      0xae,
      whole(0xd7, 1),
      whole(0x73c5, 1),
      whole(0x83, 1),
      whole(0x9c, 0),
      element(0x86, ascii(codec === "vp9" ? "V_VP9" : "V_VP8")),
      element(0xe0, whole(0xb0, width), whole(0xba, height)),
    ),
  );
  // The clusters, each with the time of its first frame.
  const clusters: { time: number; blocks: Uint8Array[] }[] = [];
  for (const frame of frames) {
    const time = millis(frame.timestamp);
    const last = clusters.at(-1);
    const cluster =
      last && !frame.key && time - last.time <= CLUSTER_SPAN
        ? last
        : { time, blocks: [] };
    if (cluster !== last) {
      clusters.push(cluster);
    }
    const head = new Uint8Array(4);
    head[0] = 0x81;
    new DataView(head.buffer).setInt16(1, time - cluster.time);
    head[3] = frame.key ? 0x80 : 0;
    cluster.blocks.push(element(0xa3, head, frame.data));
  }
  const clustered = clusters.map(({ time, blocks }) =>
    element(CLUSTER, whole(0xe7, time), ...blocks),
  );
  // The seek head has its positions in eight bytes each, so that its size is known
  // before the positions are.
  const seekHead = (positions: readonly number[]) =>
    element(
      SEEK_HEAD,
      ...[INFO, TRACKS, CUES].map((id, at) =>
        element(
          SEEK,
          element(SEEK_ID, idBytes(id)),
          whole(SEEK_POSITION, positions[at] as number, 8),
        ),
      ),
    );
  const before = seekHead([0, 0, 0]).length;
  const infoAt = before;
  const tracksAt = infoAt + info.length;
  let clusterAt = tracksAt + tracks.length;
  const cuePoints: Uint8Array[] = [];
  clustered.forEach((bytes, at) => {
    cuePoints.push(
      element(
        0xbb,
        whole(0xb3, (clusters[at] as { time: number }).time),
        element(0xb7, whole(0xf7, 1), whole(0xf1, clusterAt)),
      ),
    );
    clusterAt += bytes.length;
  });
  const cues = element(CUES, ...cuePoints);
  return joined([
    header,
    element(
      SEGMENT,
      seekHead([infoAt, tracksAt, clusterAt]),
      info,
      tracks,
      ...clustered,
      cues,
    ),
  ]);
}

/** A box of an MP4 of its kind and its parts. */
function box(kind: string, ...body: readonly Uint8Array[]): Uint8Array {
  const content = joined(body);
  return joined([bigEndian(content.length + 8, 4), ascii(kind), content]);
}

/** A full box of an MP4: a box with a version and flags before its parts. */
function fullBox(
  kind: string,
  flags: number,
  ...body: readonly Uint8Array[]
): Uint8Array {
  return box(kind, bigEndian(flags, 4), ...body);
}

/** Whole numbers, each in so many bytes. */
function numbers(bytes: number, ...values: readonly number[]): Uint8Array {
  return joined(values.map((value) => bigEndian(value, bytes)));
}

/** The matrix of an MP4 that leaves the picture as it is. */
const UNITY = numbers(4, 0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** The units of a second of the track of an MP4, as video counts. */
const TIMESCALE = 90_000;

/**
 * An MP4 of frames of H.264, as the encoder gives them with their parameter sets apart
 * (`description`, the avcC): its index first, so that a player starts at once.
 */
export function mp4Of(
  frames: readonly EncodedFrame[],
  description: Uint8Array,
  { width, height, duration }: VideoTrack,
): Uint8Array {
  const ticks = (micros: number) => Math.round((micros * TIMESCALE) / 1e6);
  const end = ticks(duration);
  // How long each frame shows, to the next or to the end, run by run.
  const runs: [number, number][] = [];
  frames.forEach((frame, at) => {
    const next = frames[at + 1];
    const delta = (next ? ticks(next.timestamp) : end) - ticks(frame.timestamp);
    const last = runs.at(-1);
    if (last && last[1] === delta) {
      last[0] += 1;
    } else {
      runs.push([1, delta]);
    }
  });
  const keys = frames.flatMap((frame, at) => (frame.key ? [at + 1] : []));
  const ftyp = box(
    "ftyp",
    ascii("isom"),
    numbers(4, 512),
    ascii("isomiso2avc1mp41"),
  );
  const millisOf = Math.round(duration / 1000);
  const sampleEntry = box(
    "avc1",
    new Uint8Array(6),
    numbers(2, 1, 0, 0),
    new Uint8Array(12),
    numbers(2, width, height),
    numbers(4, 0x480000, 0x480000, 0),
    numbers(2, 1),
    new Uint8Array(32),
    numbers(2, 0x18, 0xffff),
    box("avcC", description),
  );
  const moov = (offset: number) =>
    box(
      "moov",
      fullBox(
        "mvhd",
        0,
        numbers(4, 0, 0, 1000, millisOf, 0x10000),
        numbers(2, 0x100),
        new Uint8Array(10),
        UNITY,
        new Uint8Array(24),
        numbers(4, 2),
      ),
      box(
        "trak",
        fullBox(
          "tkhd",
          3,
          numbers(4, 0, 0, 1, 0, millisOf),
          new Uint8Array(8),
          numbers(2, 0, 0, 0, 0),
          UNITY,
          numbers(4, width * 0x10000, height * 0x10000),
        ),
        box(
          "mdia",
          fullBox(
            "mdhd",
            0,
            numbers(4, 0, 0, TIMESCALE, end),
            // "und", the language of none, in three letters of five bits.
            numbers(2, 0x55c4, 0),
          ),
          fullBox(
            "hdlr",
            0,
            numbers(4, 0),
            ascii("vide"),
            new Uint8Array(12),
            ascii("VideoHandler\0"),
          ),
          box(
            "minf",
            fullBox("vmhd", 1, numbers(2, 0, 0, 0, 0)),
            box("dinf", fullBox("dref", 0, numbers(4, 1), fullBox("url ", 1))),
            box(
              "stbl",
              fullBox("stsd", 0, numbers(4, 1), sampleEntry),
              fullBox("stts", 0, numbers(4, runs.length, ...runs.flat())),
              fullBox("stss", 0, numbers(4, keys.length, ...keys)),
              fullBox("stsc", 0, numbers(4, 1, 1, frames.length, 1)),
              fullBox(
                "stsz",
                0,
                numbers(
                  4,
                  0,
                  frames.length,
                  ...frames.map(({ data }) => data.length),
                ),
              ),
              fullBox("stco", 0, numbers(4, 1, offset)),
            ),
          ),
        ),
      ),
    );
  // The frames lie one after another in the data after the index, whose size doesn't
  // depend on where they lie.
  const offset = ftyp.length + moov(0).length + 8;
  return joined([
    ftyp,
    moov(offset),
    box("mdat", ...frames.map(({ data }) => data)),
  ]);
}

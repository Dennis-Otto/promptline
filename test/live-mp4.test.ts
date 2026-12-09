import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  box,
  codecName,
  DURATION,
  fragment,
  initSegment,
  joined,
  kindOf,
  LAST_DURATION,
  LiveRemux,
  type Mp4Fragment,
  type Mp4Init,
  nalsOf,
  SAMPLE_FLAGS,
  sampleOf,
  spsOf,
  TIMESCALE,
  trackMatrix,
} from "../src/shared/live-mp4.ts";
import {
  BitWriter,
  boxAt,
  boxesOf,
  DELIMITER,
  escaped,
  IDR,
  PPS,
  SLICE,
  SPS_480,
  SPS_720,
  spsNal,
  u32At,
  unitOf,
} from "./live-mp4-helpers.ts";

const nal = (annexB: readonly number[]) =>
  nalsOf(new Uint8Array(annexB))[0] as Uint8Array;

describe("the parameter sets of the X1's video", () => {
  it("split an access unit into its NAL units, with either start code and without the zeros after", () => {
    const nals = nalsOf(
      new Uint8Array([...DELIMITER, ...SPS_720, 0, 0, ...PPS, ...SLICE]),
    );
    assert.deepEqual(
      nals.map((each) => kindOf(each)),
      [9, 7, 8, 1],
    );
    assert.deepEqual([...(nals[2] as Uint8Array)], [0x68, 0xce, 0x3c, 0x80]);
    assert.deepEqual(nalsOf(new Uint8Array([1, 2, 3])), []);
    assert.equal(kindOf(new Uint8Array(0)), 0);
  });

  it("read the size, the profile and the level of the Baseline profile", () => {
    const info = spsOf(nal(SPS_720));
    assert.deepEqual(info, {
      profile: 66,
      compatibility: 0,
      level: 0x1f,
      chroma: 1,
      depthLuma: 0,
      depthChroma: 0,
      width: 1280,
      height: 720,
    });
    assert.equal(codecName(info as NonNullable<typeof info>), "avc1.42001f");
  });

  it("crop the picture as the chroma and the fields say, as 1920 × 1080 is", () => {
    const sized = (fields: Parameters<typeof spsNal>[0]) => {
      const info = spsOf(nal(spsNal(fields)));
      return [info?.width, info?.height];
    };
    // 4:2:0 crops by two in both directions: 1088 rows of macroblocks to 1080.
    assert.deepEqual(
      sized({ columns: 120, rows: 68, crop: [0, 0, 0, 4] }),
      [1920, 1080],
    );
    // Fields: each row of the map is two of the picture, and cropping steps by four.
    assert.deepEqual(
      sized({ columns: 120, rows: 34, fields: true, crop: [1, 1, 0, 2] }),
      [1916, 1080],
    );
    // 4:2:2 crops by two across, by one down; 4:4:4 and a separate plane by one.
    assert.deepEqual(
      sized({
        profile: 122,
        chroma: 2,
        columns: 2,
        rows: 2,
        crop: [1, 0, 1, 0],
      }),
      [30, 31],
    );
    assert.deepEqual(
      sized({
        profile: 244,
        chroma: 3,
        columns: 2,
        rows: 2,
        crop: [1, 0, 1, 0],
      }),
      [31, 31],
    );
    assert.deepEqual(
      sized({
        profile: 244,
        chroma: 3,
        separate: true,
        columns: 2,
        rows: 2,
        crop: [1, 0, 1, 0],
      }),
      [31, 31],
    );
    // Monochrome crops by one, too.
    assert.deepEqual(
      sized({
        profile: 100,
        chroma: 0,
        columns: 2,
        rows: 2,
        crop: [1, 0, 1, 0],
      }),
      [31, 31],
    );
  });

  it("skip the scaling lists of the High profile and the counts of picture order", () => {
    const high = spsOf(
      nal(
        spsNal({
          profile: 100,
          level: 0x28,
          columns: 120,
          rows: 68,
          crop: [0, 0, 0, 4],
          // A list of 16 and one of 64 given, one that repeats at once, the rest not.
          scaling: [5, null, -8, null, null, null, 3, null],
          order: 1,
        }),
      ),
    );
    assert.equal(high?.width, 1920);
    assert.equal(high?.height, 1080);
    assert.equal(codecName(high as NonNullable<typeof high>), "avc1.640028");
    const twelve = spsOf(
      nal(
        spsNal({
          profile: 244,
          chroma: 3,
          columns: 4,
          rows: 3,
          scaling: [null, null, null, null, null, null, 1, 1, 1, 1, 1, 1],
          order: 2,
        }),
      ),
    );
    assert.deepEqual(
      [twelve?.width, twelve?.height, twelve?.chroma],
      [64, 48, 3],
    );
  });

  it("take out the emulation prevention bytes, and refuse a parameter set that isn't whole", () => {
    // Three zero bytes in a row of the data come out as 00 00 03 00, read as they were.
    assert.deepEqual(escaped([0, 0, 0, 0, 3, 4]), [0, 0, 3, 0, 0, 3, 3, 4]);
    const zeros = new BitWriter().u(66, 8).u(0, 8).u(0, 8).ue(0);
    const padded = spsNal({ columns: 1, rows: 1 });
    assert.ok(spsOf(nal(padded)));
    // A parameter set cut short, and one whose number never ends.
    assert.equal(spsOf(nal(padded.slice(0, 8))), null);
    assert.equal(
      spsOf(
        nal([
          0,
          0,
          0,
          1,
          0x67,
          ...zeros.bytes().slice(0, 4),
          0,
          0,
          3,
          0,
          0,
          3,
          0,
          0,
          3,
          0,
          0,
          3,
          0,
          0,
          1,
        ]),
      ),
      null,
    );
  });
});

describe("the boxes of fragmented MP4", () => {
  const info = spsOf(nal(SPS_720)) as NonNullable<ReturnType<typeof spsOf>>;
  const track = (turned: boolean) => ({
    sps: nal(SPS_720),
    pps: nal(PPS),
    info,
    turned,
  });

  it("put bytes together and box them with their size and letters", () => {
    assert.deepEqual(
      [...joined([new Uint8Array([1]), new Uint8Array([2, 3])])],
      [1, 2, 3],
    );
    assert.deepEqual(
      [...box("free", new Uint8Array([7]))],
      [0, 0, 0, 9, 0x66, 0x72, 0x65, 0x65, 7],
    );
  });

  it("write an init segment of one track of video, with its decoder's configuration", () => {
    const init = initSegment(track(false));
    assert.deepEqual(
      boxesOf(init).map((each) => each.type),
      ["ftyp", "moov"],
    );
    assert.equal(
      String.fromCharCode(...boxAt(init, "ftyp").body.subarray(0, 4)),
      "iso5",
    );
    const mdhd = boxAt(init, "moov/trak/mdia/mdhd").body;
    assert.equal(u32At(mdhd, 12), TIMESCALE);
    const tkhd = boxAt(init, "moov/trak/tkhd").body;
    assert.equal(u32At(tkhd, 76) / 0x10000, 1280);
    assert.equal(u32At(tkhd, 80) / 0x10000, 720);
    const entry = boxAt(init, "moov/trak/mdia/minf/stbl/stsd/avc1").body;
    assert.equal(
      new DataView(entry.buffer, entry.byteOffset).getUint16(24),
      1280,
    );
    const avcC = boxAt(init, "moov/trak/mdia/minf/stbl/stsd/avc1/avcC").body;
    assert.deepEqual([...avcC.subarray(0, 6)], [1, 0x42, 0, 0x1f, 0xff, 0xe1]);
    // The parameter sets as they are, after their lengths, and nothing of the High profile.
    const spsLength = (avcC[6] as number) * 256 + (avcC[7] as number);
    assert.deepEqual([...avcC.subarray(8, 8 + spsLength)], [...nal(SPS_720)]);
    assert.equal(avcC.length, 8 + spsLength + 3 + 4);
    assert.equal(u32At(boxAt(init, "moov/mvex/trex").body, 4), 1);
  });

  it("add the chroma and depth of the High profile to the decoder's configuration", () => {
    const sps = nal(spsNal({ profile: 100, columns: 4, rows: 4 }));
    const high = spsOf(sps) as NonNullable<ReturnType<typeof spsOf>>;
    const init = initSegment({ sps, pps: nal(PPS), info: high, turned: false });
    const avcC = boxAt(init, "moov/trak/mdia/minf/stbl/stsd/avc1/avcC").body;
    assert.deepEqual([...avcC.subarray(-4)], [0xfd, 0xf8, 0xf8, 0]);
  });

  it("turn the close camera a quarter to the left in the matrix of its track, the picture as it is", () => {
    const one = 0x10000;
    assert.deepEqual(trackMatrix(false, 640), [
      one,
      0,
      0,
      0,
      one,
      0,
      0,
      0,
      0x40000000,
    ]);
    const turned = trackMatrix(true, 640);
    // (x, y) to (y, 640 - x): the right edge on top, the picture 480 wide and 640 high.
    const [a, b, , c, d, , tx, ty] = turned.map(
      (each) => each / one,
    ) as number[];
    const map = (x: number, y: number) => [
      (a as number) * x + (c as number) * y + (tx as number),
      (b as number) * x + (d as number) * y + (ty as number),
    ];
    assert.deepEqual(map(640, 0), [0, 0]);
    assert.deepEqual(map(0, 480), [480, 640]);
    const tkhd = boxAt(initSegment(track(true)), "moov/trak/tkhd").body;
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5, 6, 7, 8].map(
        (index) => u32At(tkhd, 40 + index * 4) | 0,
      ),
      trackMatrix(true, 1280),
    );
    // The movie itself isn't turned.
    const mvhd = boxAt(initSegment(track(true)), "moov/mvhd").body;
    assert.equal(u32At(mvhd, 36), one);
  });

  it("write a fragment of a picture whose data starts where moof says", () => {
    const data = new Uint8Array([0, 0, 0, 2, 0x65, 0x88]);
    const bytes = fragment(7, 123_456_789_012, {
      data,
      duration: 4500,
      key: true,
    });
    const [moof, mdat] = boxesOf(bytes);
    assert.deepEqual([moof?.type, mdat?.type], ["moof", "mdat"]);
    assert.equal(u32At(boxAt(bytes, "moof/mfhd").body, 4), 7);
    const tfdt = boxAt(bytes, "moof/traf/tfdt").body;
    assert.equal(tfdt[0], 1);
    assert.equal(
      new DataView(tfdt.buffer, tfdt.byteOffset).getBigUint64(4),
      123_456_789_012n,
    );
    const trun = boxAt(bytes, "moof/traf/trun").body;
    assert.equal(u32At(trun, 0), 0x000701);
    const offset = u32At(trun, 8);
    assert.deepEqual([...bytes.subarray(offset)], [...data]);
    assert.equal(u32At(trun, 12), 4500);
    assert.equal(u32At(trun, 16), data.length);
    assert.equal(u32At(trun, 20), SAMPLE_FLAGS.key);
    const delta = fragment(8, 0, { data, duration: 1, key: false });
    assert.equal(
      u32At(boxAt(delta, "moof/traf/trun").body, 20),
      SAMPLE_FLAGS.delta,
    );
  });

  it("keep each NAL unit of a picture after its length, without parameter sets and delimiters", () => {
    const sample = sampleOf(
      nalsOf(new Uint8Array([...DELIMITER, ...SPS_720, ...PPS, ...IDR])),
    );
    assert.deepEqual([...sample], [0, 0, 0, 4, 0x65, 0x88, 0x84, 0x21]);
    assert.equal(sampleOf([new Uint8Array(0)]).length, 0);
  });
});

describe("the remux of the live video", () => {
  const fragments = (parts: readonly (Mp4Init | Mp4Fragment)[]) =>
    parts.filter((part): part is Mp4Fragment => part.kind === "fragment");

  it("starts at a key picture, with an init segment, and stamps each picture with the time it came", () => {
    const remux = new LiveRemux();
    assert.equal(remux.init, null);
    // A picture before any parameter sets waits for them.
    assert.deepEqual(remux.push(unitOf("far", false), 0), []);
    const first = remux.push(unitOf("far", true), 1000);
    assert.equal(first.length, 1);
    const init = first[0] as Mp4Init;
    assert.deepEqual(
      [
        init.kind,
        init.stream,
        init.camera,
        init.codec,
        init.width,
        init.height,
      ],
      ["init", 1, "far", "avc1.42001f", 1280, 720],
    );
    assert.equal(remux.init, init);
    // Each picture goes out as the next one comes, lasting until it came.
    const second = fragments(remux.push(unitOf("far", false), 1050));
    assert.equal(second.length, 1);
    assert.deepEqual(
      [second[0]?.key, second[0]?.time, second[0]?.duration],
      [true, 0, 4500],
    );
    const third = fragments(remux.push(unitOf("far", false), 1100));
    assert.deepEqual(
      [third[0]?.key, third[0]?.time, third[0]?.duration, third[0]?.sequence],
      [false, 4500, 4500, 2],
    );
    // A picture that came at once lasts a millisecond; a long gap, a second at most.
    const short = fragments(remux.push(unitOf("far", false), 1100));
    assert.equal(short[0]?.duration, DURATION.least);
    const long = fragments(remux.push(unitOf("far", false), 9000));
    assert.equal(long[0]?.duration, DURATION.most);
    // The end sends the picture that waits, lasting as long as one usually does.
    const end = remux.end();
    assert.equal(end.length, 1);
    assert.equal((end[0] as Mp4Fragment).duration, LAST_DURATION);
    assert.deepEqual(remux.end(), []);
    // After a pause, the video goes on at the next key picture.
    assert.deepEqual(remux.push(unitOf("far", false), 9200), []);
    assert.equal(fragments(remux.push(unitOf("far", true), 9300)).length, 0);
    assert.equal(
      fragments(remux.push(unitOf("far", false), 9350))[0]?.key,
      true,
    );
  });

  it("starts a new video with the other camera or new parameter sets, its time going on", () => {
    const remux = new LiveRemux();
    remux.push(unitOf("far", true), 0);
    remux.push(unitOf("far", false), 50);
    // A picture of another camera than the video's waits for its own parameter sets.
    assert.deepEqual(remux.push(unitOf("near", false), 60), []);
    const near = remux.push(unitOf("near", true, SPS_480), 100);
    assert.deepEqual(
      near.map((part) => part.kind),
      ["fragment", "init"],
    );
    const init = near[1] as Mp4Init;
    // The close camera is turned: as the player shows it, 480 wide, 640 high.
    assert.deepEqual(
      [init.stream, init.camera, init.width, init.height],
      [2, "near", 480, 640],
    );
    const tkhd = boxAt(init.data, "moov/trak/tkhd").body;
    assert.equal(u32At(tkhd, 40 + 7 * 4) / 0x10000, 640);
    const next = fragments(remux.push(unitOf("near", false), 150));
    assert.deepEqual(
      [next[0]?.stream, next[0]?.key, next[0]?.time],
      [2, true, 2 * 4500],
    );
    // The same parameter sets again start nothing new; a unit of them alone is no picture.
    assert.equal(
      remux
        .push(unitOf("near", true, SPS_480), 200)
        .filter((part) => part.kind === "init").length,
      0,
    );
    assert.deepEqual(
      remux.push(
        {
          n: 0,
          camera: "near",
          key: true,
          unit: new Uint8Array([...SPS_480, ...PPS]),
        },
        250,
      ),
      [],
    );
    // Parameter sets that can't be read start nothing either.
    assert.equal(
      remux
        .push(
          {
            n: 0,
            camera: "near",
            key: true,
            unit: new Uint8Array([0, 0, 1, 0x67, 0x42, ...PPS, ...IDR]),
          },
          300,
        )
        .filter((part) => part.kind === "init").length,
      0,
    );
  });

  it("forgets the video once nobody watches, and starts the next with an init segment of its own", () => {
    const remux = new LiveRemux();
    remux.push(unitOf("far", true), 0);
    remux.push(unitOf("far", false), 50);
    remux.reset();
    assert.equal(remux.init, null);
    assert.deepEqual(remux.push(unitOf("far", false), 100), []);
    const again = remux.push(unitOf("far", true), 150);
    assert.equal((again[0] as Mp4Init).stream, 2);
    const next = fragments(remux.push(unitOf("far", false), 200));
    // The time goes on, so that a player that kept playing plays on.
    assert.equal(next[0]?.time, 4500);
  });

  it("gives times that only rise, and fragments that start at a key picture after each init segment", () => {
    const remux = new LiveRemux();
    const parts: (Mp4Init | Mp4Fragment)[] = [];
    let at = 0;
    for (let index = 0; index < 120; index += 1) {
      const camera = index < 60 ? "far" : "near";
      at += 40 + (index % 7);
      parts.push(
        ...remux.push(
          unitOf(
            camera,
            index % 20 === 0,
            camera === "far" ? SPS_720 : SPS_480,
          ),
          at,
        ),
      );
    }
    let time = -1;
    let afterInit = false;
    for (const part of parts) {
      if (part.kind === "init") {
        afterInit = true;
        continue;
      }
      assert.ok(part.time > time);
      time = part.time;
      if (afterInit) {
        assert.equal(part.key, true);
        afterInit = false;
      }
    }
    assert.equal(parts.filter((part) => part.kind === "init").length, 2);
  });
});

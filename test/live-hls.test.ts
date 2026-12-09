import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HlsLive, KEPT, LISTED } from "../src/shared/live-hls.ts";
import type { Mp4Fragment, Mp4Init } from "../src/shared/live-mp4.ts";

/** An init segment of a video, by its number. */
const init = (stream: number): Mp4Init => ({
  kind: "init",
  stream,
  camera: "far",
  codec: "avc1.42001f",
  width: 1280,
  height: 720,
  data: new Uint8Array([stream]),
});

/** A picture of a video lasting a twentieth of a second, a key picture every twenty. */
function pictures(stream: number, count: number, from = 0, every = 20) {
  return Array.from(
    { length: count },
    (_, index): Mp4Fragment => ({
      kind: "fragment",
      stream,
      sequence: from + index,
      key: (from + index) % every === 0,
      time: (from + index) * 4500,
      duration: 4500,
      data: new Uint8Array([from + index]),
    }),
  );
}

const lines = (
  hls: HlsLive,
  query = "",
  ended = false,
  camera?: "far" | "near",
) => (hls.playlist(query, ended, camera) ?? "").split("\n");

describe("the live video as HLS", () => {
  it("has no playlist before the first segment", () => {
    const hls = new HlsLive();
    assert.equal(hls.playlist(), null);
    hls.add(init(1));
    for (const picture of pictures(1, 5)) {
      hls.add(picture);
    }
    assert.equal(hls.playlist(), null);
  });

  it("cuts segments at key pictures after half a second, and lists them with their init segment", () => {
    const hls = new HlsLive();
    hls.add(init(1));
    for (const picture of pictures(1, 61)) {
      hls.add(picture);
    }
    // Three segments of a second, cut at the key pictures; the fourth still grows.
    assert.deepEqual(lines(hls, "?w=k"), [
      "#EXTM3U",
      "#EXT-X-VERSION:7",
      "#EXT-X-TARGETDURATION:1",
      "#EXT-X-MEDIA-SEQUENCE:0",
      "#EXT-X-DISCONTINUITY-SEQUENCE:0",
      '#EXT-X-MAP:URI="init-1.mp4?w=k"',
      "#EXTINF:1.000,",
      "s-0.m4s?w=k",
      "#EXTINF:1.000,",
      "s-1.m4s?w=k",
      "#EXTINF:1.000,",
      "s-2.m4s?w=k",
      "",
    ]);
    // A segment holds its pictures one after the other.
    assert.deepEqual(
      [...(hls.segment(1) ?? [])],
      Array.from({ length: 20 }, (_, index) => 20 + index),
    );
    assert.deepEqual([...(hls.init(1) ?? [])], [1]);
    assert.equal(hls.segment(9), null);
    assert.equal(hls.init(2), null);
    // A watch that ended ends the playlist, so that the player stops.
    assert.equal(lines(hls, "", true).at(-2), "#EXT-X-ENDLIST");
  });

  it("cuts a segment that would last too long at any picture, as with key pictures far apart", () => {
    const hls = new HlsLive();
    hls.add(init(1));
    for (const picture of pictures(1, 70, 0, 1000)) {
      hls.add(picture);
    }
    const durations = lines(hls).filter((line) => line.startsWith("#EXTINF"));
    assert.deepEqual(durations, ["#EXTINF:1.450,", "#EXTINF:1.450,"]);
  });

  it("keeps only the newest segments, the playlist naming fewer, and counts on", () => {
    const hls = new HlsLive();
    hls.add(init(1));
    for (const picture of pictures(1, 20 * 15 + 1)) {
      hls.add(picture);
    }
    const listed = lines(hls).filter((line) => line.startsWith("s-"));
    assert.equal(listed.length, LISTED);
    assert.equal(listed[0], `s-${15 - LISTED}.m4s`);
    assert.ok(lines(hls).includes(`#EXT-X-MEDIA-SEQUENCE:${15 - LISTED}`));
    // A player that asks late gets a segment that is no longer listed, but kept.
    assert.ok(hls.segment(15 - KEPT));
    assert.equal(hls.segment(15 - KEPT - 1), null);
  });

  it("starts a new video after a discontinuity with its own init segment, and counts the discontinuities that went", () => {
    const hls = new HlsLive();
    hls.add(init(1));
    for (const picture of pictures(1, 41)) {
      hls.add(picture);
    }
    hls.add(init(2));
    for (const picture of pictures(2, 41, 41)) {
      hls.add(picture);
    }
    const now = lines(hls);
    assert.deepEqual(now.slice(4, 6), [
      "#EXT-X-DISCONTINUITY-SEQUENCE:0",
      '#EXT-X-MAP:URI="init-1.mp4"',
    ]);
    const at = now.indexOf("#EXT-X-DISCONTINUITY");
    assert.deepEqual(now.slice(at, at + 2), [
      "#EXT-X-DISCONTINUITY",
      '#EXT-X-MAP:URI="init-2.mp4"',
    ]);
    // Once the new video's first segment comes first, the count says so, and once the
    // old video's segments are gone, its init segment goes too.
    for (const picture of pictures(2, 20 * 12, 82)) {
      hls.add(picture);
    }
    const later = lines(hls);
    assert.ok(later.includes("#EXT-X-DISCONTINUITY-SEQUENCE:1"));
    assert.ok(!later.includes("#EXT-X-DISCONTINUITY"));
    assert.equal(hls.init(1), null);
    assert.ok(hls.init(2));
  });

  it("lists for a camera only its newest video, and nothing until the newest is the camera's", () => {
    // Safari on the iPhone kept the size of the far camera's pictures across the
    // discontinuity and stretched the close camera's to it: a player that starts on the
    // close camera's own video crosses none.
    const hls = new HlsLive();
    hls.add(init(1));
    for (const picture of pictures(1, 41)) {
      hls.add(picture);
    }
    assert.equal(hls.playlist("", false, "near"), null);
    assert.ok(hls.playlist("", false, "far")?.includes("init-1.mp4"));
    hls.add({ ...init(2), camera: "near", width: 640, height: 480 });
    for (const picture of pictures(2, 21, 41)) {
      hls.add(picture);
    }
    assert.deepEqual(lines(hls, "?w=k", false, "near"), [
      "#EXTM3U",
      "#EXT-X-VERSION:7",
      "#EXT-X-TARGETDURATION:1",
      "#EXT-X-MEDIA-SEQUENCE:3",
      "#EXT-X-DISCONTINUITY-SEQUENCE:1",
      '#EXT-X-MAP:URI="init-2.mp4?w=k"',
      "#EXTINF:0.950,",
      "s-3.m4s?w=k",
      "",
    ]);
    // A player still on the far camera hears nothing more; without a camera, all as before.
    assert.equal(hls.playlist("", false, "far"), null);
    assert.ok(lines(hls).includes("#EXT-X-DISCONTINUITY"));
    // A watch that ended ends its playlist, whatever camera it played.
    assert.equal(lines(hls, "", true, "far").at(-2), "#EXT-X-ENDLIST");
  });

  it("forgets everything once nobody watches, and the next video comes after a discontinuity", () => {
    const hls = new HlsLive();
    // Nothing to forget yet.
    hls.reset();
    hls.add(init(1));
    for (const picture of pictures(1, 21)) {
      hls.add(picture);
    }
    hls.add(init(2));
    for (const picture of pictures(2, 21, 21)) {
      hls.add(picture);
    }
    hls.reset();
    assert.equal(hls.playlist(), null);
    assert.equal(hls.init(2), null);
    hls.add(init(3));
    for (const picture of pictures(3, 41, 60)) {
      hls.add(picture);
    }
    const after = lines(hls);
    // Numbers go on past the four segments begun before, the last of them unfinished; one
    // discontinuity went with the video before, one comes with the reset.
    assert.ok(after.includes("#EXT-X-MEDIA-SEQUENCE:4"));
    assert.ok(after.includes("#EXT-X-DISCONTINUITY-SEQUENCE:2"));
    assert.ok(!after.includes("#EXT-X-DISCONTINUITY"));
  });
});

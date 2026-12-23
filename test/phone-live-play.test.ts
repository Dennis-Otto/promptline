import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  askAgainAfter,
  BoxReader,
  boxType,
  chooseMode,
  codecOfInit,
  EDGE,
  edgeJump,
  FIRST_WITHIN,
  liveNoteKey,
  type PipFeatures,
  pictureOfInit,
  picturesPerSecond,
  pipWay,
  playsAnew,
  STILL_AFTER,
  standsStill,
  turnsItself,
} from "../src/renderer/phone/live/play.ts";
import { LiveRemux } from "../src/shared/live-mp4.ts";
import { SPS_480, SPS_720, spsNal, unitOf } from "./live-mp4-helpers.ts";

describe("how the phone plays the live video", () => {
  it("chooses HLS on Apple's browsers, Media Source Extensions elsewhere, still pictures where neither plays", () => {
    const safari = { mse: false, hls: true, apple: true };
    assert.equal(chooseMode(safari), "hls");
    // An iPad's Safari has Media Source Extensions, but only HLS plays on in picture-in-picture.
    assert.equal(chooseMode({ ...safari, mse: true }), "hls");
    assert.equal(chooseMode({ mse: true, hls: true, apple: false }), "mse");
    assert.equal(chooseMode({ mse: false, hls: true, apple: false }), "hls");
    assert.equal(chooseMode({ mse: false, hls: false, apple: false }), "jpeg");
    // A way kept by the user or a test wins; anything else kept is left aside.
    assert.equal(chooseMode(safari, "jpeg"), "jpeg");
    assert.equal(chooseMode(safari, "mse"), "mse");
    assert.equal(chooseMode({ ...safari, apple: false }, "hls"), "hls");
    assert.equal(chooseMode(safari, "webrtc"), "hls");
  });

  it("goes into picture-in-picture as the browser can, and tells the iPhone's app on the home screen to open Safari", () => {
    const none: PipFeatures = {
      standard: false,
      webkit: false,
      webkitAllowed: false,
      standalone: false,
    };
    // Safari in a tab.
    assert.equal(
      pipWay(
        { ...none, standard: true, webkit: true, webkitAllowed: true },
        "hls",
      ),
      "webkit",
    );
    // The app on the home screen says by the standard that it can, but WebKit says no.
    assert.equal(
      pipWay(
        { ...none, standard: true, webkit: true, standalone: true },
        "hls",
      ),
      "app",
    );
    // Chrome on Android.
    assert.equal(pipWay({ ...none, standard: true }, "mse"), "standard");
    assert.equal(
      pipWay({ ...none, standard: true, webkit: true }, "mse"),
      "standard",
    );
    assert.equal(pipWay(none, "mse"), "none");
    // Still pictures are no video to put there.
    assert.equal(pipWay({ ...none, standard: true }, "jpeg"), "none");
  });

  it("reads the boxes of the video as they come in pieces, and the codec of its init segment", () => {
    const remux = new LiveRemux();
    const sps = spsNal({ profile: 100, level: 0x28, columns: 8, rows: 6 });
    const parts = [
      ...remux.push(unitOf("far", true, sps), 0),
      ...remux.push(unitOf("far", false, sps), 50),
    ];
    const bytes = new Uint8Array(parts.flatMap((part) => [...part.data]));
    const reader = new BoxReader();
    const boxes = [
      ...reader.push(bytes.subarray(0, 5)),
      ...reader.push(bytes.subarray(5, 40)),
      ...reader.push(bytes.subarray(40)),
    ];
    assert.deepEqual(
      boxes.map((box) => boxType(box)),
      ["ftyp", "moov", "moof", "mdat"],
    );
    assert.equal(codecOfInit(boxes[1] as Uint8Array), "avc1.640028");
    assert.equal(codecOfInit(boxes[2] as Uint8Array), null);
    // A box that says it is smaller than its head stops the reading.
    assert.deepEqual(
      new BoxReader().push(new Uint8Array([0, 0, 0, 4, 1, 2, 3, 4])),
      [],
    );
  });

  it("knows the pictures of each camera by their size, and turns only the close camera's lying ones", () => {
    const moovOf = (camera: "far" | "near", sps: readonly number[]) => {
      const parts = new LiveRemux().push(unitOf(camera, true, sps), 0);
      const bytes = new Uint8Array(parts.flatMap((part) => [...part.data]));
      return new BoxReader()
        .push(bytes)
        .find((box) => boxType(box) === "moov") as Uint8Array;
    };
    const far = pictureOfInit(moovOf("far", SPS_720));
    const near = pictureOfInit(moovOf("near", SPS_480));
    assert.deepEqual(far, { size: "1280x720", turned: false });
    assert.deepEqual(near, { size: "640x480", turned: true });
    // A box without a track or a sample entry says nothing.
    assert.equal(
      pictureOfInit(new Uint8Array([0, 0, 0, 8, 0x6d, 0x6f, 0x6f, 0x76])),
      null,
    );
    const avc1Only = new Uint8Array([
      0, 0, 0, 12, 0x6d, 0x6f, 0x6f, 0x76, 0x61, 0x76, 0x63, 0x31,
    ]);
    assert.equal(pictureOfInit(avc1Only), null);
    const seen = new Map([
      [far?.size as string, false],
      [near?.size as string, true],
    ]);
    // Just after a switch to the close camera, the overview's last pictures stay as they are.
    assert.equal(turnsItself(seen, 1280, 720, true), false);
    // The close camera's pictures, where the player left the matrix aside, the page turns.
    assert.equal(turnsItself(seen, 640, 480, true), true);
    assert.equal(turnsItself(seen, 640, 480, false), true);
    // Where the player turned them by the matrix, they stand already.
    assert.equal(turnsItself(seen, 480, 640, true), false);
    // A size that no init segment gave, as with HLS, goes by the camera chosen.
    assert.equal(turnsItself(new Map(), 800, 600, true), true);
    assert.equal(turnsItself(new Map(), 800, 600, false), false);
  });

  it("jumps to what the camera sees now where the player lags, or joins before what it holds", () => {
    assert.equal(edgeJump(null, 0), null);
    // A player that joins stands before the video it holds.
    assert.equal(edgeJump({ start: 500, end: 500.1 }, 0), 500);
    assert.equal(edgeJump({ start: 500, end: 502 }, 0), 502 - EDGE.behind);
    // Close enough, and too far behind.
    assert.equal(edgeJump({ start: 500, end: 502 }, 501), null);
    assert.equal(edgeJump({ start: 500, end: 510 }, 501), 510 - EDGE.behind);
  });

  it("takes a picture that stands still for live no more, and plays anew once the app answers", () => {
    assert.equal(standsStill(6_000, 6_000 + STILL_AFTER), false);
    assert.equal(standsStill(6_000, 6_001 + STILL_AFTER), true);
    // One that stood still at once, one that showed none yet once it had its time.
    assert.equal(playsAnew("live", false, true, 0), true);
    assert.equal(playsAnew("live", false, false, FIRST_WITHIN), false);
    assert.equal(playsAnew("live", false, false, FIRST_WITHIN + 1), true);
    // Not while it plays, nor while the camera films nothing.
    assert.equal(playsAnew("live", true, false, FIRST_WITHIN + 1), false);
    assert.equal(playsAnew("paused", false, true, 0), false);
    assert.equal(playsAnew(undefined, false, true, 0), false);
  });

  it("asks a Promptline that refuses or is closed again after a second, then ever later", () => {
    assert.deepEqual(
      [1, 2, 3, 4, 5, 50].map(askAgainAfter),
      [1000, 2000, 4000, 8000, 15_000, 15_000],
    );
  });

  it("says why the view shows no picture, and counts the pictures of the last second", () => {
    assert.equal(liveNoteKey("live", true), null);
    assert.equal(liveNoteKey("live", false), "live.starting");
    assert.equal(liveNoteKey("starting", false), "live.starting");
    assert.equal(liveNoteKey("paused", true), "live.paused");
    assert.equal(liveNoteKey("elsewhere", false), "live.elsewhere");
    assert.equal(liveNoteKey("unavailable", false), "live.unavailable");
    assert.equal(liveNoteKey("off", false), "live.off");
    assert.equal(
      picturesPerSecond([100, 900, 1500, 1999, 2000, 2500], 2000),
      3,
    );
  });

  it("says no rate before a second of pictures, and never 0 of a video that plays", () => {
    assert.equal(picturesPerSecond([], 5000), null);
    assert.equal(picturesPerSecond([4500, 4550, 4600], 4600), null);
    assert.equal(picturesPerSecond([4500, 4550, 5400], 5500), 2);
    // A browser that tells of the first picture alone.
    assert.equal(picturesPerSecond([1000], 5000), null);
  });
});

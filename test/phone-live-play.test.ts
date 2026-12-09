import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BoxReader,
  boxType,
  chooseMode,
  codecOfInit,
  EDGE,
  edgeJump,
  liveNoteKey,
  type PipFeatures,
  picturesPerSecond,
  pipWay,
} from "../src/renderer/phone/live/play.ts";
import { LiveRemux } from "../src/shared/live-mp4.ts";
import { spsNal, unitOf } from "./live-mp4-helpers.ts";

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

  it("jumps to what the camera sees now where the player lags, or joins before what it holds", () => {
    assert.equal(edgeJump(null, 0), null);
    // A player that joins stands before the video it holds.
    assert.equal(edgeJump({ start: 500, end: 500.1 }, 0), 500);
    assert.equal(edgeJump({ start: 500, end: 502 }, 0), 502 - EDGE.behind);
    // Close enough, and too far behind.
    assert.equal(edgeJump({ start: 500, end: 502 }, 501), null);
    assert.equal(edgeJump({ start: 500, end: 510 }, 501), 510 - EDGE.behind);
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
});

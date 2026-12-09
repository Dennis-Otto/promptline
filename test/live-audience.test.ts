import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { X1Link } from "../src/main/x1/link.ts";
import type { LiveWish } from "../src/main/x1/live.ts";
import { LiveAudience, PHONE_THICKNESS } from "../src/main/x1/live-audience.ts";
import {
  liveLaserOf,
  readStandIn,
  standInLaser,
} from "../src/main/x1/live-stand-in.ts";
import type { LivePlace, LiveStatus } from "../src/shared/live.ts";
import { FakeClock } from "./x1-fakes.ts";

/** The video as the audience drives it: what it was asked for, each time. */
function fakeVideo() {
  const wishes: [LiveWish | null, boolean][] = [];
  const watched: unknown[] = [];
  let ended = 0;
  const status: LiveStatus = { state: "off", camera: null };
  return {
    wishes,
    watched,
    ended: () => ended,
    video: {
      status,
      want: async (wish: LiveWish | null, again = false) => {
        wishes.push([wish, again]);
        return status;
      },
      watch: (send: unknown) => {
        watched.push(send);
        return () => undefined;
      },
      onStatus: () => () => undefined,
      end: () => {
        ended += 1;
      },
    },
  };
}

describe("who watches the X1's live video", () => {
  it("runs the video while the window or a phone watches, and stops it when the last goes", async () => {
    const fake = fakeVideo();
    const audience = new LiveAudience(fake.video);
    assert.equal(audience.camera, "far");
    assert.equal(audience.status, fake.video.status);
    assert.equal(typeof audience.onStatus(() => undefined), "function");
    const send = () => undefined;
    audience.watch(send);
    assert.deepEqual(fake.watched, [send]);
    // A phone alone: the far camera, at the thickness that phones take.
    await audience.phones(true);
    assert.deepEqual(fake.wishes.at(-1), [
      { camera: "far", thickness: PHONE_THICKNESS, height: undefined },
      false,
    ]);
    // The window joins with its own wish, which wins, and its camera becomes everyone's.
    await audience.want({ camera: "near", thickness: 5, height: 12 }, true);
    assert.deepEqual(fake.wishes.at(-1), [
      { camera: "near", thickness: 5, height: 12 },
      true,
    ]);
    assert.equal(audience.camera, "near");
    // A phone chooses the other camera: the window sees it too.
    await audience.phones(true, "far", true);
    assert.deepEqual(fake.wishes.at(-1), [
      { camera: "far", thickness: 5, height: 12 },
      true,
    ]);
    // The window goes; the phone keeps the video, at the window's last height.
    await audience.want(null);
    assert.deepEqual(fake.wishes.at(-1), [
      { camera: "far", thickness: 5, height: 12 },
      false,
    ]);
    // The last phone goes: nobody watches.
    await audience.phones(false);
    assert.deepEqual(fake.wishes.at(-1), [null, false]);
    assert.equal(audience.wanted(), null);
    audience.end();
    assert.equal(fake.ended(), 1);
  });
});

/** Where a stand-in's picture lies. */
const place = (camera: "far" | "near"): LivePlace => ({
  camera,
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  columns: 2,
  rows: 2,
  points: [0, 0, 10, 0, 0, 10, 10, 10],
  uv: [0, 0, 1, 0, 0, 1, 1, 1],
});

describe("the stand-in of the X1's live video", () => {
  const file = JSON.stringify({
    fps: 25,
    far: {
      units: [
        Buffer.from([0, 0, 1, 0x65]).toString("base64"),
        Buffer.from([0, 0, 1, 0x41]).toString("base64"),
      ],
      place: place("far"),
    },
    near: { units: "none" },
  });

  it("reads its videos and how many units a second it sends", () => {
    const standIn = readStandIn(file);
    assert.equal(standIn.fps, 25);
    assert.deepEqual(
      [...(standIn.cameras.far?.units[1] ?? [])],
      [0, 0, 1, 0x41],
    );
    assert.equal(standIn.cameras.near, undefined);
    assert.equal(readStandIn("{}").fps, 20);
  });

  it("sends a camera's units over and over, as the X1's link would, and no other camera", async () => {
    const clock = new FakeClock();
    const laser = standInLaser(readStandIn(file), clock);
    const session = await laser.openLive("far", 3);
    assert.deepEqual(session.place, place("far"));
    const units: number[] = [];
    const stop = await session.link.live(
      "far",
      (unit) => units.push(unit[3] as number),
      () => undefined,
    );
    for (const beat of [...clock.beats, ...clock.beats, ...clock.beats]) {
      beat();
    }
    assert.deepEqual(units, [0x65, 0x41, 0x65]);
    await stop();
    assert.equal(clock.beats.length, 0);
    session.link.close();
    assert.deepEqual(
      await laser.livePlace(session.link, "far", 3),
      place("far"),
    );
    await assert.rejects(laser.openLive("near", 3), /no video of the near/);
  });

  it("stands in for the X1 only while the test names a file, read once for each name", async () => {
    const opened: string[] = [];
    const x1 = {
      openLive: async (camera: "far" | "near") => {
        opened.push(camera);
        return { link: {} as X1Link, place: place(camera) };
      },
      livePlace: async (_link: X1Link, camera: "far" | "near") => place(camera),
    };
    let named: string | undefined;
    const reads: string[] = [];
    const laser = liveLaserOf(
      x1,
      () => named,
      (name) => {
        reads.push(name);
        return file;
      },
      new FakeClock(),
    );
    await laser.openLive("near", 3);
    assert.deepEqual(opened, ["near"]);
    assert.equal(
      (await laser.livePlace({} as X1Link, "near", 3)).camera,
      "near",
    );
    named = "video.json";
    await laser.openLive("far", 3);
    await laser.livePlace({} as X1Link, "far", 3, 2);
    assert.deepEqual(opened, ["near"]);
    assert.deepEqual(reads, ["video.json"]);
    named = "other.json";
    await laser.openLive("far", 3);
    assert.deepEqual(reads, ["video.json", "other.json"]);
  });
});

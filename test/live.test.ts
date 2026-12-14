/**
 * The live video of the X1 apart from the laser: the units of H.264 as they come, the
 * parameter sets put in front of each IDR, the gate of the decoder, the newest picture,
 * the pictures a second, where the picture lies on the bed, and what the window says
 * and draws of it. The units here are made of NAL headers by hand; the fake X1 of the
 * E2E test sends real H.264 that WebCodecs encoded.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type Camera, pixelOf } from "../src/shared/camera/lens.ts";
import { LIVE_GRID, livePlace } from "../src/shared/camera/live.ts";
import {
  codecOf,
  DECODER_QUEUE,
  KeyGate,
  LIVE_IDLE,
  LIVE_OFF,
  liveIdle,
  liveWanted,
  Newest,
  nalTypes,
  ParameterSets,
  Rate,
  startsVideo,
} from "../src/shared/live.ts";
import { IDR, nal, PPS, SLICE, SPS, unitOf } from "./x1-fakes.ts";

describe("the units of the live video", () => {
  it("reads the kinds of NAL units up to the first slice", () => {
    assert.deepEqual(
      [...nalTypes(unitOf(nal(0x09, 0xf0), SPS, PPS, IDR))],
      [9, 7, 8, 5],
    );
    // A start code of three bytes counts too; what follows a slice is its data.
    assert.deepEqual(
      [...nalTypes(unitOf([0, 0, 1, 0x41, 0, 0, 1, 0x67]))],
      [1],
    );
    assert.deepEqual([...nalTypes(new Uint8Array([0, 0, 1]))], []);
  });

  it("knows a unit that a decoder can start at, and the codec of its parameter sets", () => {
    assert.equal(startsVideo(unitOf(SPS, PPS, IDR)), true);
    assert.equal(startsVideo(unitOf(IDR)), false);
    assert.equal(startsVideo(unitOf(SPS, PPS)), false);
    assert.equal(
      codecOf(unitOf(nal(0x09, 0xf0), SPS, PPS, IDR)),
      "avc1.42001f",
    );
    assert.equal(
      codecOf(unitOf(nal(0x67, 0x64, 0x00, 0x28), PPS)),
      "avc1.640028",
    );
    assert.equal(codecOf(unitOf(IDR)), null);
    // A parameter set cut short names no codec.
    assert.equal(codecOf(new Uint8Array([0, 0, 1, 0x67, 0x42])), null);
  });

  it("puts the parameter sets, sent once, in front of every IDR (ha-xtool #95)", () => {
    const sets = new ParameterSets();
    // Before any parameter sets, an IDR goes as it came.
    assert.deepEqual(sets.pass(unitOf(IDR)), unitOf(IDR));
    assert.equal(sets.pass(unitOf(SPS, PPS)), null);
    assert.deepEqual(sets.pass(unitOf(IDR)), unitOf(SPS, PPS, IDR));
    assert.deepEqual(sets.pass(unitOf(SLICE)), unitOf(SLICE));
    // An IDR with its own sets goes as it came.
    assert.deepEqual(sets.pass(unitOf(SPS, PPS, IDR)), unitOf(SPS, PPS, IDR));
    assert.deepEqual(sets.pass(unitOf(IDR)), unitOf(SPS, PPS, IDR));
  });

  it("lets the decoder take units from a key picture on, and again after a gap", () => {
    const gate = new KeyGate();
    const unit = (n: number, key = false, camera: "far" | "near" = "far") => ({
      n,
      camera,
      key,
    });
    assert.equal(gate.take(unit(1)), false);
    assert.equal(gate.take(unit(2, true)), true);
    assert.equal(gate.take(unit(3)), true);
    // A gap: the pictures that build on the lost one wait for the next key.
    assert.equal(gate.take(unit(5)), false);
    assert.equal(gate.take(unit(6)), false);
    assert.equal(gate.take(unit(7, true)), true);
    // Another camera, from its key picture on.
    assert.equal(gate.take(unit(8, false, "near")), false);
    assert.equal(gate.take(unit(9, true, "near")), true);
    // A decoder that falls behind skips to the next key picture.
    assert.equal(gate.take(unit(10, false, "near"), DECODER_QUEUE), true);
    assert.equal(gate.take(unit(11, false, "near"), DECODER_QUEUE + 1), false);
    assert.equal(gate.take(unit(12, true, "near"), DECODER_QUEUE + 1), true);
    gate.reset();
    assert.equal(gate.take(unit(13, false, "near")), false);
  });

  it("keeps the newest picture alone, never a queue", () => {
    const closed: string[] = [];
    const picture = (name: string) => ({
      name,
      close: () => closed.push(name),
    });
    const newest = new Newest<ReturnType<typeof picture>>();
    assert.equal(newest.take(), null);
    assert.equal(newest.put(picture("a")), false);
    assert.equal(newest.put(picture("b")), true);
    assert.deepEqual(closed, ["a"]);
    assert.equal(newest.take()?.name, "b");
    assert.equal(newest.take(), null);
    newest.put(picture("c"));
    newest.clear();
    newest.clear();
    assert.deepEqual(closed, ["a", "c"]);
  });

  it("counts the pictures of the last second", () => {
    const rate = new Rate();
    assert.equal(rate.perSecond(0), 0);
    for (let time = 0; time < 1000; time += 50) {
      rate.tick(time);
    }
    assert.equal(rate.perSecond(999), 20);
    assert.equal(rate.perSecond(1500), 9);
    assert.equal(rate.perSecond(3000), 0);
  });

  it("runs only while something shows it", () => {
    const seen = {
      paired: true,
      visible: true,
      canvas: true,
      sheet: false,
      camera: "far" as const,
    };
    assert.equal(liveWanted(seen), "far");
    assert.equal(
      liveWanted({ ...seen, canvas: false, sheet: true, camera: "near" }),
      "near",
    );
    assert.equal(liveWanted({ ...seen, canvas: false }), null);
    assert.equal(liveWanted({ ...seen, visible: false }), null);
    assert.equal(liveWanted({ ...seen, paired: false }), null);
    assert.equal(LIVE_OFF.state, "off");
    assert.equal(liveIdle(0, LIVE_IDLE - 1), false);
    assert.equal(liveIdle(0, LIVE_IDLE), true);
  });
});

/** A camera that looks straight down from 500 mm, without bending. */
const CAMERA: Camera = {
  lens: {
    fx: 800,
    fy: 800,
    cx: 320,
    cy: 180,
    k: [0, 0, 0, 0, 0, 0],
    p1: 0,
    p2: 0,
  },
  rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  translation: [-100, -50, 500],
  photo: { width: 640, height: 360 },
  shift: [0, 0],
  frame: { width: 200, height: 100 },
  boardZ: 0,
};

describe("where the live picture lies on the bed", () => {
  it("lays the overview camera's picture on a grid of its frame", () => {
    const place = livePlace(CAMERA, "far", [-12.3456, 7], CAMERA.frame, 3);
    assert.equal(place.camera, "far");
    assert.deepEqual([place.x, place.y], [-12.346, 7]);
    assert.deepEqual(
      [place.columns, place.rows],
      [LIVE_GRID.columns, LIVE_GRID.rows],
    );
    const corners = (LIVE_GRID.columns + 1) * (LIVE_GRID.rows + 1);
    assert.equal(place.points.length, corners * 2);
    assert.equal(place.uv.length, corners * 2);
    // The last corner is the frame's far corner, which the camera sees where the lens puts it.
    assert.deepEqual(place.points.slice(-2), [200, 100]);
    const [u, v] = pixelOf(CAMERA, 200, 100, 3);
    assert.ok(Math.abs((place.uv.at(-2) as number) - (u + 0.5) / 640) < 1e-5);
    assert.ok(Math.abs((place.uv.at(-1) as number) - (v + 0.5) / 360) < 1e-5);
  });

  it("lays the close camera's picture as its calibration lays it, on the video turned back a quarter", () => {
    // The camera describes the picture turned a quarter to the left, 640 × 360: the
    // video itself is 360 wide and 640 tall.
    const size = { width: 130, height: 150 };
    const place = livePlace(CAMERA, "near", [40, 50], size, 7, {
      columns: 2,
      rows: 1,
    });
    assert.deepEqual(
      place.points,
      [0, 0, 65, 0, 130, 0, 0, 150, 65, 150, 130, 150],
    );
    // The turned picture's top is the video's right edge, its left the video's top.
    const [u, v] = pixelOf(CAMERA, 130, 150, 7);
    assert.ok(
      Math.abs((place.uv.at(-2) as number) - (360 - 0.5 - v) / 360) < 1e-5,
    );
    assert.ok(Math.abs((place.uv.at(-1) as number) - (u + 0.5) / 640) < 1e-5);
  });
});

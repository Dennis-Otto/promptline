import assert from "node:assert/strict";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { describe, it } from "node:test";
import {
  TOOLS,
  type ToolImage,
  type Workspace,
} from "../src/main/mcp/tools.ts";
import type { Udp } from "../src/main/x1/discovery.ts";
import {
  ALIGNMENT,
  BED_Z,
  type Capture,
  CONFIG,
  COORDINATE,
  DOT_ZERO_Z,
  EXPOSURE_WAIT,
  FORCE_FILE,
  Laser,
  type LaserRecord,
  LID,
  MARK_SCALE,
  MARK_WINDOW,
  type MarkShot,
  MEASURE,
  MEASURE_CLEAR,
  MEASURE_EVENT,
  MEASURE_MODE,
  MEASURE_TIMEOUT,
  MOSAIC_LIGHT_WAIT,
  MOSAIC_SETTLE,
  MOVE,
  MOVE_EVENT,
  MOVE_TIMEOUT,
  measurePoint,
  NEAR_DOT_ZERO_Z,
  NEAR_OFFSET,
  RETAKE_WAIT,
  RETAKES,
  SCALES,
  SECONDS_PER_MARK,
  STATE_EVENT,
  WORK,
} from "../src/main/x1/laser.ts";
import { CAMERA_LIVE, type LaserError, X1Link } from "../src/main/x1/link.ts";
import { LiveVideo } from "../src/main/x1/live.ts";
import {
  BED_SPEED,
  CALIBRATION_BLOCK,
  DOT_OFFSET,
  FORCE,
  HEAD_SPEED,
} from "../src/main/x1/measure.ts";
import {
  CROSSES,
  crossNear,
  crossPath,
  fitted,
} from "../src/shared/camera/cross.ts";
import {
  type Camera,
  cameraCentre,
  cameraOf,
  pixelOf,
  type Rgba,
  scaledCamera,
  straightened,
} from "../src/shared/camera/lens.ts";
import { exposure } from "../src/shared/camera/light.ts";
import type { Piece } from "../src/shared/camera/material.ts";
import type { Surface } from "../src/shared/camera/recognise.ts";
import { MAX_HEIGHTS, type Point } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import { MATERIALS, type Material } from "../src/shared/document/materials.ts";
import { createDocument } from "../src/shared/document/model.ts";
import type { LiveUnit } from "../src/shared/live.ts";
import {
  FakeClock,
  FakeX1,
  IDR,
  PPS,
  SPS,
  settle,
  unitOf,
} from "./x1-fakes.ts";

/** A camera a metre above its frame, looking straight down, a pixel to a mm at a metre. */
const LENS = JSON.stringify({
  fx: 1000,
  fy: 1000,
  cx: 0,
  cy: 0,
  k1: 0,
  k2: 0,
  k3: 0,
  k4: 0,
  k5: 0,
  k6: 0,
  p1: 0,
  p2: 0,
});
const CALIBRATION = JSON.stringify({
  once_calib: {
    camera_rvec: [0, 0, 0],
    camera_tvec: [0, 0, 1000],
    object_points: [0, 0, 0, 10, 0, 0, 0, 10, 0],
    img_points: [0, 0, 10, 0, 0, 10],
    img_w: 800,
    img_h: 400,
    work_w: 782,
    work_h: 360,
    z: 0,
  },
});
const encoder = new TextEncoder();

/** A photo of one grey, of a size. */
const plain = (width: number, height: number, grey = 150): Rgba => ({
  width,
  height,
  data: Uint8ClampedArray.from({ length: width * height * 4 }, (_, at) =>
    at % 4 === 3 ? 255 : grey,
  ),
});

/**
 * A photo of the test cross scored where the laser's origin lies at a place in the
 * frame, on a surface at a depth: dark lines on light card.
 */
function crossPhoto(
  origin: Point,
  z: number,
  crosses: readonly Point[] = CROSSES,
): Rgba {
  const [width, height] = [800, 400];
  const data = new Uint8ClampedArray(width * height * 4);
  const scale = (1000 + z) / 1000;
  for (let v = 0; v < height; v += 1) {
    for (let u = 0; u < width; u += 1) {
      const [x, y] = [u * scale - origin[0], v * scale - origin[1]];
      const dark = crosses.some(
        ([cx, cy]) =>
          (Math.abs(y - cy) < 0.7 && Math.abs(x - cx) <= 8) ||
          (Math.abs(x - cx) < 0.7 && Math.abs(y - cy) <= 8),
      );
      data.fill(dark ? 40 : 200, (v * width + u) * 4, (v * width + u) * 4 + 3);
      data[(v * width + u) * 4 + 3] = 255;
    }
  }
  return { data, width, height };
}

/** The straight photos made so far, by their depth, as each takes a while. */
const straightPhotos = new Map<number, Rgba>();

/**
 * The overview camera's photo of a bed of one grey, made straight at a depth in its
 * frame in mm, as the laser makes it.
 */
function straightAt(z: number): Rgba {
  const known = straightPhotos.get(z);
  if (known) {
    return known;
  }
  const model = scaledCamera(cameraOf(LENS, CALIBRATION) as Camera, 400, 200);
  const made = straightened(plain(400, 200), model, {
    left: 0,
    top: 0,
    width: model.frame.width,
    height: model.frame.height,
    z,
    scale: SCALES.far,
  });
  straightPhotos.set(z, made);
  return made;
}

/**
 * A laser service on a fake X1, its record kept in memory, and the user's library of
 * materials where one is given.
 */
function service(
  record: LaserRecord | null = null,
  materials?: () => readonly Material[],
) {
  const x1 = new FakeX1();
  x1.files.set("global_cam.json", encoder.encode(LENS));
  x1.files.set("global_calib.json", encoder.encode(CALIBRATION));
  x1.files.set("local_cam.json", encoder.encode(LENS));
  x1.files.set("local_calib.json", encoder.encode(CALIBRATION));
  x1.files.set("far.jpg", new Uint8Array([1]));
  x1.files.set("near.jpg", new Uint8Array([1]));
  const clock = new FakeClock();
  // The camera measures the light for as long as xTool Studio lets it.
  clock.quick.add(EXPOSURE_WAIT.dark).add(EXPOSURE_WAIT.changed);
  const photos = new Map<number, Rgba>([[1, plain(400, 200)]]);
  const encoded: Rgba[] = [];
  const previews: Rgba[] = [];
  const studio = new Map<string, string>();
  const links: [string, string | null][] = [];
  let kept = record;
  const writes: (LaserRecord | null)[] = [];
  let now = new Date("2026-12-05T12:00:00.000Z");
  let udp: Udp = {
    send: () => undefined,
    listen: () => undefined,
    close: () => undefined,
  };
  const laser = new Laser({
    link: (ip, pinned) => {
      links.push([ip, pinned]);
      return {
        link: new X1Link((channel) => x1.open(channel), clock, "UTC"),
        fingerprint: () => "AA:BB",
      };
    },
    udp: () => udp,
    clock,
    store: {
      read: () => kept,
      write: (next) => {
        kept = next;
        writes.push(next);
      },
    },
    codec: {
      decode: (bytes) => photos.get(bytes[0] as number) ?? null,
      jpeg: (image) => {
        encoded.push(image);
        return new Uint8Array([0xff, 0xd8, 0xff]);
      },
      png: (image) => {
        previews.push(image);
        return new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
      },
    },
    studioFile: (_serial, name) => studio.get(name) ?? null,
    now: () => now,
    ...(materials ? { materials } : {}),
  });
  return {
    x1,
    clock,
    laser,
    photos,
    encoded,
    previews,
    studio,
    links,
    writes,
    kept: () => kept,
    setUdp: (next: Udp) => {
      udp = next;
    },
    /** Lets the time go on, as when the user answers a question later. */
    setNow: (next: string) => {
      now = new Date(next);
    },
  };
}

const PAIRED: LaserRecord = {
  ip: "192.0.2.10",
  name: "X1",
  serial: "SERIAL",
  token: "token-1",
  fingerprint: "AA:BB",
  alignment: ALIGNMENT,
  bedZ: BED_Z,
  near: NEAR_OFFSET,
};

const problem = (kind: string) => (error: unknown) =>
  (error as LaserError).problem === kind;

describe("the X1 of the user", () => {
  it("pairs by its button, keeps it, and forgets it", async () => {
    const { laser, kept, links } = service();
    assert.deepEqual(laser.status(), {
      paired: false,
      ip: null,
      name: null,
      serial: null,
      busy: false,
    });
    let pressed = 0;
    const status = await laser.pair(
      { ip: "192.0.2.10", name: "X1", serial: "SERIAL" },
      () => (pressed += 1),
    );
    assert.equal(pressed, 1);
    assert.deepEqual(status, {
      paired: true,
      ip: "192.0.2.10",
      name: "X1",
      serial: "SERIAL",
      busy: false,
    });
    assert.deepEqual(kept(), PAIRED);
    assert.deepEqual(links, [["192.0.2.10", null]]);
    // Paired again, it keeps the alignment that the test cross found.
    const again = service({
      ...PAIRED,
      alignment: [70, 30],
      bedZ: -12,
      near: [1, 2],
    });
    await again.laser.pair(
      { ip: "192.0.2.11", name: "X1", serial: "SERIAL" },
      () => undefined,
    );
    assert.deepEqual(again.kept()?.alignment, [70, 30]);
    assert.equal(again.kept()?.bedZ, -12);
    assert.deepEqual(again.kept()?.near, [1, 2]);
    // What Promptline once guessed for every X1 gives way to xTool Studio's numbers:
    // the laser's origin at its co2Origin, the honeycomb 56 mm above the dot's zero,
    // the close camera's photo from 115 mm left of and 135 mm above the laser's spot.
    const guessed = service({
      ...PAIRED,
      alignment: [67, 33],
      bedZ: -11,
      near: [-95, -80],
    });
    assert.deepEqual(ALIGNMENT, [92, 13]);
    assert.equal(BED_Z, DOT_ZERO_Z - 56);
    assert.deepEqual(NEAR_OFFSET, [-115, -135]);
    const shot = await guessed.laser.capture("far", 3);
    assert.deepEqual([shot.photo.x, shot.photo.y], [-92, -13]);
    const close = await guessed.laser.capture("near", 3);
    assert.deepEqual([close.photo.x, close.photo.y], [-15, -85]);
    await guessed.laser.pair(
      { ip: "192.0.2.12", name: "X1", serial: "SERIAL" },
      () => undefined,
    );
    assert.deepEqual(guessed.kept()?.alignment, ALIGNMENT);
    assert.equal(guessed.kept()?.bedZ, BED_Z);
    assert.deepEqual(guessed.kept()?.near, NEAR_OFFSET);
    laser.forget();
    assert.equal(laser.status().paired, false);
  });

  it("finds X1s, and passes over other lasers", async () => {
    const { laser, setUdp, clock } = service();
    let listener: ((bytes: Uint8Array, from: string) => void) | null = null;
    setUdp({
      send: (bytes) => {
        const decipher = createDecipheriv(
          "aes-256-cbc",
          Buffer.from("makeblockmakeblockmakeblock-2025"),
          bytes.subarray(0, 16),
        );
        const id = JSON.parse(
          Buffer.concat([
            decipher.update(bytes.subarray(16)),
            decipher.final(),
          ]).toString(),
        ).data.requestId;
        for (const code of ["JS001", "GS003", ""]) {
          const iv = randomBytes(16);
          const cipher = createCipheriv(
            "aes-256-cbc",
            Buffer.from("makeblocsdbfjssjkkejqbcsdjfbqlla"),
            iv,
          );
          const answer = {
            type: "deviceFind",
            method: "response",
            data: { requestId: id, deviceSn: code || "none", deviceCode: code },
          };
          listener?.(
            Buffer.concat([
              iv,
              cipher.update(JSON.stringify(answer)),
              cipher.final(),
            ]),
            "192.0.2.9",
          );
        }
      },
      listen: (message) => {
        listener = message;
      },
      close: () => undefined,
    });
    const finding = laser.discover(["192.0.2.9"]);
    await settle();
    clock.fire(2500);
    const found = await finding;
    assert.deepEqual(
      found.map((each) => each.serial),
      ["JS001", "none"],
    );
  });

  it("takes a photo of the bed in the light it wants, made straight, with the material on it", async () => {
    const { laser, x1 } = service(PAIRED);
    const capture = await laser.capture("far", 3);
    // The camera's whole frame, as xTool Studio shows it, the bed beyond the laser's reach too.
    assert.deepEqual(capture.photo, {
      src: "data:image/jpeg;base64,/9j/",
      x: -ALIGNMENT[0],
      y: -ALIGNMENT[1],
      width: 782,
      height: 360,
      taken: "2026-12-05T12:00:00.000Z",
      camera: "far",
      thickness: 3,
    });
    // A bed of one grey is one sheet, which goes on beyond the photo: the zone is all of it.
    assert.equal(capture.pieces.length, 1);
    assert.equal(capture.pieces[0]?.holes, 0);
    assert.equal(capture.zone.length, 1);
    const xs = capture.zone[0]?.map(([x]) => x) as number[];
    console.log(
      "ZONE",
      Math.min(...xs),
      Math.max(...xs),
      JSON.stringify(capture.pieces),
    );
    assert.deepEqual([Math.min(...xs), Math.max(...xs)], [0, WORK.width]);
    // A plain grey sheet looks like no material that the colour tells apart.
    assert.equal(capture.material, null);
    // The light on for the photo, then as it was.
    assert.deepEqual(x1.puts, [
      ["left", 100],
      ["right", 100],
      ["left", 10],
      ["right", 20],
    ]);
    assert.ok(
      x1.requests.some((request) => request.url === "/v1/platform/camera/snap"),
    );
    assert.equal(laser.status().busy, false);
    // The calibration is downloaded once.
    await laser.capture("far", 3);
    const calibrations = x1.requests.filter(
      (request) =>
        request.url === "/v1/filetransfer/download" &&
        /calib|cam\.json/.test((request.data as { filename: string }).filename),
    );
    assert.equal(calibrations.length, 2);
  });

  it("suggests the material of the largest piece by its colour", async () => {
    let library: readonly Material[] = MATERIALS;
    const { laser, photos } = service(PAIRED, () => library);
    // A bed of the smooth middle brown of MDF.
    const mdf = plain(400, 200);
    for (let at = 0; at < mdf.data.length; at += 4) {
      mdf.data.set([166, 126, 89], at);
    }
    photos.set(1, mdf);
    const capture = await laser.capture("far", 3);
    assert.equal(capture.material?.kind, "mdf");
    assert.equal(capture.material?.material, "mdf-3");
    assert.ok((capture.material?.certainty ?? 0) >= 0.3);
    // An example photo of the user's own material of that look wins over MDF.
    const own: Material = {
      id: "own-sample",
      name: { en: "Sample A", de: "Muster A" },
      thickness: 3,
      laser: {},
      samples: [
        {
          id: "sample-1",
          surface: capture.material?.surface as Surface,
          source: "bed",
          thumbnail: "data:image/jpeg;base64,AAAA",
          taken: "2026-12-08T10:00:00.000Z",
        },
      ],
    };
    library = [...MATERIALS, own];
    const sampled = await laser.capture("far", 3);
    assert.equal(sampled.material?.material, "own-sample");
    assert.deepEqual(sampled.material?.name, own.name);
    // A bed in the dark shows no material, and suggests none.
    photos.set(1, plain(400, 200, 5));
    const dark = await laser.capture("far", 3);
    assert.deepEqual([dark.pieces.length, dark.material], [0, null]);
  });

  it("places the close camera's photo beside the laser head", async () => {
    const { laser, x1, studio } = service(PAIRED);
    // The laser lacks the close camera's calibration; xTool Studio keeps it.
    x1.files.delete("local_cam.json");
    x1.files.delete("local_calib.json");
    studio.set("local_cam.json", LENS);
    studio.set("local_calib.json", CALIBRATION);
    const capture = await laser.capture("near", 3);
    assert.deepEqual(
      [
        capture.photo.x,
        capture.photo.y,
        capture.photo.width,
        capture.photo.height,
      ],
      [-15, -85, 130, 150],
    );
    // Nothing of it behind the laser's reach is material.
    assert.ok(
      capture.zone.every((loop) => loop.every(([, y]) => y >= 0)),
      JSON.stringify(capture.zone),
    );
    assert.deepEqual(x1.puts, [
      ["near", 200],
      ["near", 0],
    ]);
    x1.coordinate = { x: "here" };
    await assert.rejects(laser.capture("near", 3), /where its head is/);
  });

  it("makes the overview camera's photo straight at a height that the red dot measured", async () => {
    // As xTool Studio: at the dot's zero less the height, not for the thickness.
    const far = service(PAIRED);
    const capture = await far.laser.capture("far", 3, 49.31);
    assert.deepEqual(
      [capture.photo.camera, capture.photo.thickness],
      ["far", 3],
    );
    assert.deepEqual(far.encoded, [straightAt(DOT_ZERO_Z - 49.31)]);
    assert.notDeepEqual(far.encoded[0], straightAt(BED_Z - 3));
    // Without a height, for the thickness on the honeycomb.
    await far.laser.capture("far", 3);
    assert.deepEqual(far.encoded[1], straightAt(BED_Z - 3));
  });

  it("makes the overview camera's last photo straight again at a height measured since, without a second shot", async () => {
    const { laser, x1, encoded, setNow } = service(PAIRED);
    // No photo yet, and the close camera's photo is none that a height changes.
    assert.equal(laser.straightAgain("2026-12-05T12:00:00.000Z", 49.31), null);
    const near = await laser.capture("near", 3);
    assert.equal(laser.straightAgain(near.photo.taken, 49.31), null);
    const older = await laser.capture("far", 3);
    setNow("2026-12-05T12:05:00.000Z");
    const last = await laser.capture("far", 3);
    const requests = x1.requests.length;
    // Only the last photo of the overview camera is kept.
    assert.equal(laser.straightAgain(older.photo.taken, 49.31), null);
    const again = laser.straightAgain(last.photo.taken, 49.31) as Capture;
    assert.equal(last.photo.taken, "2026-12-05T12:05:00.000Z");
    assert.deepEqual(again.photo, last.photo);
    assert.deepEqual([again.zone.length, again.pieces.length], [1, 1]);
    // The raw photo made straight anew: at another depth, and nothing asked of the X1.
    assert.equal(x1.requests.length, requests);
    assert.deepEqual(encoded.at(-2), straightAt(BED_Z - 3));
    assert.deepEqual(encoded.at(-1), straightAt(DOT_ZERO_Z - 49.31));
    assert.notDeepEqual(encoded.at(-1), encoded.at(-2));
    // It stays the last photo, which a later height makes straight once more.
    setNow("2026-12-05T12:10:00.000Z");
    assert.equal(
      laser.straightAgain(last.photo.taken, 59)?.photo.taken,
      last.photo.taken,
    );
    assert.deepEqual(encoded.at(-1), straightAt(DOT_ZERO_Z - 59));
  });

  it("asks the overview camera again once its live video ends", async () => {
    const { laser, x1 } = service(PAIRED);
    let snaps = 0;
    x1.answers.set("/v1/platform/camera/snap", () => {
      snaps += 1;
      return snaps === 1
        ? { code: -1, msg: "snap failed" }
        : { code: 0, data: { filename: "far.jpg" } };
    });
    x1.answers.set("/v1/platform/camera/live", { code: 0, data: {} });
    assert.equal((await laser.capture("far", 3)).photo.camera, "far");
    assert.deepEqual(
      x1.requests
        .filter((request) => request.url === "/v1/platform/camera/live")
        .map((request) => request.params),
      [{ name: "far", action: "stop" }],
    );
    // The first photo after the video is too dark: the third one counts.
    assert.equal(snaps, 3);
    // Another refusal is no video's, and fails at once.
    const other = service(PAIRED);
    other.x1.answers.set("/v1/platform/camera/snap", { code: 500 });
    await assert.rejects(
      other.laser.capture("far", 3),
      (error: unknown) => (error as LaserError).code === 500,
    );
    assert.equal(
      other.x1.requests.some(
        (request) => request.url === "/v1/platform/camera/live",
      ),
      false,
    );
  });

  it("opens a session for the live video, its picture lying where its photo would", async () => {
    const { laser } = service(PAIRED);
    const far = await laser.openLive("far", 3);
    assert.equal(far.place.camera, "far");
    assert.deepEqual(
      [far.place.x, far.place.y],
      [-ALIGNMENT[0], -ALIGNMENT[1]],
    );
    assert.equal(far.place.points.length, far.place.uv.length);
    // At the height that the red dot measured, the picture lies straight elsewhere.
    const measured = await laser.livePlace(far.link, "far", 3, 20);
    assert.notDeepEqual(measured.uv, far.place.uv);
    far.link.close();
    const near = await laser.openLive("near", 3);
    assert.equal(near.place.camera, "near");
    assert.deepEqual([near.place.width, near.place.height], [130, 150]);
    near.link.close();
    // Without the camera's calibration, the session closes again.
    const bare = service(PAIRED);
    bare.x1.files.delete("global_cam.json");
    await assert.rejects(bare.laser.openLive("far", 3));
    assert.ok(bare.x1.sockets.length > 0);
    assert.ok(bare.x1.sockets.every((socket) => socket.closed));
  });

  it("shows the paired laser's live video, and says when another client takes it over or holds it", async () => {
    const { laser, x1, clock } = service(PAIRED);
    x1.answers.set(CAMERA_LIVE, { code: 0, data: {} });
    const live = new LiveVideo(laser, clock);
    laser.setLive(live);
    const units: LiveUnit[] = [];
    live.watch((unit) => units.push(unit));
    await live.want({ camera: "far", thickness: 3 });
    x1.video(unitOf(SPS, PPS));
    x1.video(unitOf(IDR));
    await settle();
    assert.equal(live.status.state, "live");
    assert.deepEqual(units[0]?.unit, unitOf(SPS, PPS, IDR));
    // A photo pauses it: the camera stops, and starts again after the photo.
    x1.answers.set("/v1/platform/camera/snap", {
      code: 0,
      data: { filename: "far.jpg" },
    });
    await laser.capture("far", 3);
    await settle();
    const actions = x1.requests
      .filter((request) => request.url === CAMERA_LIVE)
      .map((request) => (request.params as { action: string }).action);
    assert.deepEqual(actions, ["start", "stop", "start"]);
    assert.equal(live.status.state, "starting");
    // Another client, such as Home Assistant, takes the socket of the video over.
    x1.video(unitOf(SPS, PPS, IDR));
    await settle();
    x1.dropVideo();
    await settle();
    assert.equal(live.status.state, "elsewhere");
    // Another client holds the video: the camera refuses, and Promptline leaves it.
    x1.answers.set(CAMERA_LIVE, { code: 3, msg: "busy" });
    const held = await live.want({ camera: "far", thickness: 3 }, true);
    assert.equal(held.state, "elsewhere");
    assert.match(held.detail ?? "", /busy/);
    live.end();
    await settle();
    assert.equal(live.status.state, "off");
  });

  it("pauses the live video for its work, and takes the darker photo after it again", async () => {
    const { laser, x1 } = service(PAIRED);
    const calls: string[] = [];
    let stopped = true;
    laser.setLive({
      pause: async () => {
        calls.push("pause");
        return stopped;
      },
      resume: () => calls.push("resume"),
      end: () => calls.push("end"),
    });
    let snaps = 0;
    x1.answers.set("/v1/platform/camera/snap", () => {
      snaps += 1;
      return { code: 0, data: { filename: "far.jpg" } };
    });
    await laser.capture("far", 3);
    assert.deepEqual(calls, ["pause", "resume"]);
    // The first photo after the video is too dark: the second counts, and Promptline
    // stops no video of its own with the camera's request.
    assert.equal(snaps, 2);
    assert.equal(
      x1.requests.some((request) => request.url === "/v1/platform/camera/live"),
      false,
    );
    // Where no video ran, one photo.
    stopped = false;
    snaps = 0;
    await laser.capture("far", 3);
    assert.equal(snaps, 1);
    // Unpaired, the video ends for good.
    laser.forget();
    assert.equal(calls.at(-1), "end");
    laser.setLive(null);
  });

  it("lets the camera measure the light first, and takes a photo blown to white again", async () => {
    // The light goes up: the camera measures it as long as xTool Studio lets it.
    const changed = service(PAIRED);
    await changed.laser.capture("far", 3);
    assert.ok(changed.clock.waits.includes(EXPOSURE_WAIT.changed));
    // In the dark, longer.
    const dark = service(PAIRED);
    dark.x1.lights.set("left", 0);
    dark.x1.lights.set("right", 0);
    await dark.laser.capture("far", 3);
    assert.ok(dark.clock.waits.includes(EXPOSURE_WAIT.dark));
    // A light that stays as it was needs no measuring.
    const lit = service(PAIRED);
    lit.x1.lights.set("left", 100);
    lit.x1.lights.set("right", 100);
    await lit.laser.capture("far", 3);
    assert.equal(
      lit.clock.waits.some(
        (ms) => ms === EXPOSURE_WAIT.dark || ms === EXPOSURE_WAIT.changed,
      ),
      false,
    );
    assert.deepEqual(lit.x1.puts, [
      ["left", 100],
      ["right", 100],
      ["left", 100],
      ["right", 100],
    ]);
    // A photo blown to white is taken again a second later, until one shows the bed.
    const blown = service(PAIRED);
    blown.x1.files.set("white.jpg", new Uint8Array([2]));
    blown.photos.set(2, plain(400, 200, 255));
    let snaps = 0;
    blown.x1.answers.set("/v1/platform/camera/snap", () => {
      snaps += 1;
      return {
        code: 0,
        data: { filename: snaps < 3 ? "white.jpg" : "far.jpg" },
      };
    });
    await blown.laser.capture("far", 3);
    assert.equal(snaps, 3);
    assert.equal(
      blown.clock.waits.filter((ms) => ms === RETAKE_WAIT).length,
      2,
    );
    assert.equal(exposure(blown.encoded[0] as Rgba).blown, 0);
    // A few times at most; then the least bright of them, and the light back as it was.
    const bright = service(PAIRED);
    bright.x1.files.set("white.jpg", new Uint8Array([2]));
    bright.x1.files.set("half.jpg", new Uint8Array([3]));
    bright.photos.set(2, plain(400, 200, 255));
    const half = plain(400, 200, 255);
    half.data.fill(120, 0, half.data.length / 2);
    bright.photos.set(3, half);
    let tries = 0;
    bright.x1.answers.set("/v1/platform/camera/snap", () => {
      tries += 1;
      return {
        code: 0,
        data: { filename: tries === 2 ? "half.jpg" : "white.jpg" },
      };
    });
    await bright.laser.capture("far", 3);
    assert.equal(tries, 1 + RETAKES);
    const kept = exposure(bright.encoded[0] as Rgba);
    assert.ok(kept.blown > 0 && kept.blown < 1, JSON.stringify(kept));
    assert.deepEqual(bright.x1.puts.slice(-2), [
      ["left", 10],
      ["right", 20],
    ]);
  });

  it("never dims a light for a photo, and reads the lights in a list", async () => {
    const bright = service(PAIRED);
    bright.x1.lights.set("left", 300);
    await bright.laser.capture("far", 3);
    assert.deepEqual(bright.x1.puts, [
      ["left", 300],
      ["right", 100],
      ["left", 300],
      ["right", 20],
    ]);
    // The laser lists all its lights, as the X1 does.
    const listed = service(PAIRED);
    const puts: unknown[] = [];
    listed.x1.answers.set("/v1/project/peripheral/fill-light", (request) => {
      if (request.method === "PUT") {
        puts.push([
          (request.params as { name: string }).name,
          (request.data as { brightness: number }).brightness,
        ]);
        return { code: 0, data: {} };
      }
      return {
        code: 0,
        data: {
          count: 3,
          fillLights: [
            { name: "near", brightness: 0 },
            { name: "left", brightness: 30 },
            null,
            { name: "right", brightness: 300 },
          ],
        },
      };
    });
    await listed.laser.capture("far", 3);
    assert.deepEqual(puts, [
      ["left", 100],
      ["right", 300],
      ["left", 30],
      ["right", 300],
    ]);
    // A list without the light leaves the lights as they are.
    const missing = service(PAIRED);
    missing.x1.answers.set("/v1/project/peripheral/fill-light", {
      code: 0,
      data: { fillLights: [{ name: "top", brightness: 0 }] },
    });
    await missing.laser.capture("far", 3);
    assert.deepEqual(missing.x1.puts, []);
  });

  it("says what is missing or wrong", async () => {
    const unpaired = service();
    await assert.rejects(unpaired.laser.capture("far", 3), problem("pairing"));
    // No calibration anywhere, or a wrong one.
    const lacking = service(PAIRED);
    lacking.x1.files.delete("global_calib.json");
    await assert.rejects(
      lacking.laser.capture("far", 3),
      /Neither the laser nor xTool Studio/,
    );
    const wrong = service(PAIRED);
    wrong.x1.files.set("global_calib.json", encoder.encode("{}"));
    await assert.rejects(
      wrong.laser.capture("far", 3),
      /calibration of the camera is wrong/,
    );
    // No photo, or one that isn't a picture; the light comes back all the same.
    const blind = service(PAIRED);
    blind.x1.answers.set("/v1/platform/camera/snap", { code: 0, data: {} });
    await assert.rejects(blind.laser.capture("far", 3), /took no photo/);
    assert.deepEqual(blind.x1.puts.slice(-2), [
      ["left", 10],
      ["right", 20],
    ]);
    const unreadable = service(PAIRED);
    unreadable.x1.files.set("far.jpg", new Uint8Array([9]));
    await assert.rejects(unreadable.laser.capture("far", 3), /no picture/);
    // Lights that don't say how bright they are stay as they are.
    for (const answer of [
      { code: 1 },
      { code: 0, data: { brightness: "bright" } },
    ]) {
      const dim = service(PAIRED);
      dim.x1.answers.set("/v1/project/peripheral/fill-light", answer);
      await dim.laser.capture("far", 3);
      assert.deepEqual(dim.x1.puts, []);
    }
    // A light that refuses to go back fails nothing.
    const stuck = service(PAIRED);
    let puts = 0;
    stuck.x1.answers.set("/v1/project/peripheral/fill-light", (request) => {
      if (request.method !== "PUT") {
        return { code: 0, data: { brightness: 5 } };
      }
      puts += 1;
      return puts > 2 ? { code: 1 } : { code: 0 };
    });
    assert.equal((await stuck.laser.capture("far", 3)).photo.camera, "far");
    // One request at a time.
    const busy = service(PAIRED);
    const first = busy.laser.capture("far", 3);
    await assert.rejects(busy.laser.capture("far", 3), /still busy/);
    assert.equal(busy.laser.status().busy, true);
    await first;
  });

  it("keeps a token that the laser renews", async () => {
    const { laser, x1, kept } = service(PAIRED);
    x1.answers.set("/v1/user/parity", {
      code: 0,
      data: { token: "token-2", sessionToken: "s" },
    });
    await laser.capture("far", 3);
    assert.equal(kept()?.token, "token-2");
  });

  it("aligns the camera by the test cross", async () => {
    // The laser's origin lies 2 mm right of and 1.5 mm above where the camera thought.
    const { laser, photos, kept } = service(PAIRED);
    const [ax, ay] = ALIGNMENT;
    photos.set(1, crossPhoto([ax + 2, ay - 1.5], BED_Z - 3));
    const aligned = await laser.alignCamera(3);
    assert.equal(aligned.found, CROSSES.length);
    assert.ok(
      Math.abs(aligned.alignment[0] - (ax + 2)) < 0.4,
      `${aligned.alignment}`,
    );
    assert.ok(
      Math.abs(aligned.alignment[1] - (ay - 1.5)) < 0.4,
      `${aligned.alignment}`,
    );
    assert.ok(Math.abs(aligned.bedZ - BED_Z) < 1, `${aligned.bedZ}`);
    assert.deepEqual(kept()?.alignment, aligned.alignment);
    // A surface 6 mm nearer than thought: the crosses spread, and the bed rises.
    const higher = service(PAIRED);
    higher.photos.set(1, crossPhoto(ALIGNMENT, BED_Z - 3 - 6));
    const raised = await higher.laser.alignCamera(3);
    assert.ok(Math.abs(raised.bedZ - (BED_Z - 6)) < 1.5, `${raised.bedZ}`);
    assert.ok(
      Math.abs(raised.alignment[0] - ax) < 0.6 &&
        Math.abs(raised.alignment[1] - ay) < 0.6,
      `${raised.alignment}`,
    );
    // One cross alone says the offset, not the height.
    const one = service(PAIRED);
    one.photos.set(
      1,
      crossPhoto([ax + 1, ay], BED_Z - 3, [CROSSES[2] as Point]),
    );
    const single = await one.laser.alignCamera(3);
    assert.equal(single.found, 1);
    assert.equal(single.bedZ, BED_Z);
    assert.ok(
      Math.abs(single.alignment[0] - (ax + 1)) < 0.4,
      `${single.alignment}`,
    );
    // No cross on the photo: nothing changes.
    const blank = service(PAIRED);
    await assert.rejects(blank.laser.alignCamera(3), /No cross/);
    assert.deepEqual(blank.kept(), PAIRED);
  });
});

describe("the test cross", () => {
  it("is drawn as lines across and down", () => {
    assert.equal(crossPath([[10, 20]], 5), "M5 20 L15 20 M10 15 L10 25");
    assert.equal(crossPath().split("M").length - 1, CROSSES.length * 2);
  });

  it("is found only where it stands out, and fitted by its offset and spread", () => {
    const photo = plain(100, 100, 200);
    assert.equal(crossNear(photo, 1, [0, 0], [50, 50]), null);
    assert.equal(crossNear(photo, 1, [0, 0], [500, 500]), null);
    assert.deepEqual(fitted([], [], [0, 0]), { scale: 1, shift: [0, 0] });
    assert.deepEqual(fitted([[10, 10]], [[12, 9]], [0, 0]), {
      scale: 1,
      shift: [2, -1],
    });
    assert.deepEqual(
      fitted(
        [
          [10, 0],
          [20, 0],
        ],
        [
          [22, 0],
          [42, 0],
        ],
        [0, 0],
      ),
      { scale: 2, shift: [2, 0] },
    );
  });

  it("knows where the camera is, and scales it for smaller photos", () => {
    const camera = cameraOf(LENS, CALIBRATION) as Camera;
    assert.deepEqual(
      cameraCentre(camera).map((value) => value + 0),
      [0, 0, -1000],
    );
    const half = scaledCamera(camera, 400, 200);
    assert.equal(half.lens.fx, 500);
    assert.deepEqual(half.photo, { width: 400, height: 200 });
  });
});

describe("a measurement of the height by the red dot", () => {
  /** How high the honeycomb's top lies above the dot's zero, in mm. */
  const HONEYCOMB = DOT_ZERO_Z - BED_Z;

  /** What the dot asks of the X1: roughly, the first look at a point. */
  const ROUGH = {
    measurement: { axis: "X", retPos: 0, retSpeed: 0 },
    finish: { action: "NONE" },
  };
  /** Precisely, as xTool Studio measures the block and the point at last. */
  const PRECISE = { ...ROUGH, type: "high_precision" };

  /**
   * An X1 on a bench: its head, its bed and what lies on it. The red dot hangs 200 mm
   * above the bed's zero, the block of the reference stands at 170 mm, and the top of
   * the honeycomb lies at `floor` plus its height V, `honeycomb` mm above the dot's zero,
   * 56 unless said; material of `thick` mm lies where `on` says, unless `material` says
   * how thick it is at each point. The bed only rises while the head is home, and the
   * dot never comes closer to the material than to the block.
   */
  function bench({
    thick = 3,
    honeycomb = HONEYCOMB,
    floor = 170 - (FORCE.b + FORCE.c - FORCE.a) + honeycomb,
    on = ([x, y]) => x >= 100 && x <= 200 && y >= 50 && y <= 150,
    material = (point) => (on(point) ? thick : 0),
    offset = { laserDotCo2OffsetX: 0, laserDotCo2OffsetY: 0 },
    v = 2,
    home = true,
    record = PAIRED,
  }: {
    thick?: number;
    honeycomb?: number;
    floor?: number;
    on?: (point: Point) => boolean;
    material?: (point: Point) => number;
    offset?: unknown;
    v?: number;
    home?: boolean;
    record?: LaserRecord;
  } = {}) {
    const setup = service(record);
    const { x1 } = setup;
    const state = { x: 100, y: 50, v };
    const moves: Record<string, number>[] = [];
    const measured: number[] = [];
    let dot: Point = DOT_OFFSET;
    const config = offset as Record<string, unknown>;
    if (
      Number(config.laserDotCo2OffsetX) ||
      Number(config.laserDotCo2OffsetY)
    ) {
      dot = [
        Number(config.laserDotCo2OffsetX),
        Number(config.laserDotCo2OffsetY),
      ];
    }
    x1.answers.set(COORDINATE, () => ({ code: 0, data: { ...state } }));
    x1.answers.set(CONFIG, () => ({ code: 0, data: offset }));
    x1.answers.set(MOVE, (request) => {
      const { coor, speed } = request.data as {
        coor: Record<string, number>;
        speed: number;
      };
      moves.push(coor);
      if (!home && coor.x === 0 && coor.y === 0) {
        return { code: 7, message: "blocked" };
      }
      if (coor.v !== undefined) {
        assert.equal(speed, BED_SPEED);
        if (coor.v > state.v) {
          assert.deepEqual(
            [state.x, state.y],
            [0, 0],
            "The bed rose under the head.",
          );
        }
      } else {
        assert.equal(speed, HEAD_SPEED);
      }
      Object.assign(state, coor);
      // As the X1 reports events: a list of named ones.
      x1.push({ data: [{ name: MOVE_EVENT, level: 1, info: {} }] });
      return { code: 0 };
    });
    x1.answers.set(MEASURE_MODE, (request) => {
      const { action } = request.data as { action: string };
      // As the X1 reports its state: keyed by the path.
      x1.push({
        [STATE_EVENT]: { mode: action === "on" ? "Measure" : "Idle" },
      });
      return { code: 0 };
    });
    x1.answers.set(MEASURE, () => {
      const atBlock =
        state.x === CALIBRATION_BLOCK[0] && state.y === CALIBRATION_BLOCK[1];
      const point: Point = [state.x - dot[0], state.y - dot[1]];
      const top = atBlock ? 170 : floor + state.v + material(point);
      const distance = Math.round((200 - top) * 1000) / 1000;
      measured.push(distance);
      if (!atBlock) {
        assert.ok(
          distance >= 200 - 170,
          "The material came closer than the block.",
        );
      }
      x1.push({
        data: [{ name: MEASURE_EVENT, content: { code: 0, distance } }],
      });
      return { code: 0 };
    });
    // The head comes to rest at each stop of a detail photo, which the fake X1 needs not.
    setup.clock.quick.add(MOSAIC_SETTLE);
    return { ...setup, state, moves, measured };
  }

  /** What the X1 was asked for at each measurement of the dot, in turn. */
  const asked = (x1: FakeX1) =>
    x1.requests
      .filter((request) => request.url === MEASURE)
      .map((request) => request.data);

  it("measures 3 mm plywood at a point as xTool Studio does: the reference precisely, the point roughly, the bed raised, the point precisely, and home", async () => {
    const { x1, laser, state, moves, measured, writes, kept } = bench();
    // 3 mm on the honeycomb, whose top lies 56 mm above the dot's zero.
    assert.deepEqual(await laser.measureHeights([[150, 100]]), [59]);
    // The bed down first, the block, the point, home, the bed up, the point, home, and
    // the bed down again for the camera.
    assert.deepEqual(moves, [
      { v: 0 },
      { x: 43.3, y: 0.8 },
      { x: 226.6, y: 150.3 },
      { x: 0, y: 0 },
      { v: 87 },
      { x: 226.6, y: 150.3 },
      { x: 0, y: 0 },
      { v: 0 },
    ]);
    assert.deepEqual(measured, [30, 120.845, 33.845]);
    assert.deepEqual([state.x, state.y, state.v], [0, 0, 0]);
    assert.deepEqual(
      x1.requests
        .filter((request) => request.url === MEASURE_MODE)
        .map((request) => (request.data as { action: string }).action),
      ["on", "off"],
    );
    // The block precisely, the first look at the point roughly, then the point precisely.
    assert.deepEqual(asked(x1), [PRECISE, ROUGH, PRECISE]);
    // The height counts from the dot's zero, as xTool Studio shows it: the record of
    // the X1 keeps its honeycomb where it was.
    assert.deepEqual(writes, []);
    assert.equal(kept()?.bedZ, BED_Z);
    // Beside the material, the height of the honeycomb itself.
    assert.deepEqual(await bench().laser.measureHeights([[300, 100]]), [56]);
  });

  it("gives the height as xTool Studio shows it, also where the honeycomb lies lower or is out, and never moves the bed of the record", async () => {
    // The X1 on which xTool Studio showed 49.31 mm for 3 mm plywood.
    const studio = bench({ honeycomb: 46.31 });
    assert.deepEqual(await studio.laser.measureHeights([[150, 100]]), [49.31]);
    assert.deepEqual(studio.measured, [30, 130.535, 33.845]);
    assert.deepEqual(studio.writes, []);
    // Without the honeycomb the plywood lies lower, and its height says so.
    const bare = bench({ honeycomb: 20 });
    assert.deepEqual(await bare.laser.measureHeights([[150, 100]]), [23]);
    assert.deepEqual(await bare.laser.measureHeights([[150, 100]]), [23]);
    assert.deepEqual(bare.writes, []);
    assert.equal(bare.kept()?.bedZ, BED_Z);
  });

  it("measures several points in one go, the bed down beneath the head at home after a point that raised it", async () => {
    // 3 mm plywood, a block of 84 mm close to the dot, and the bare honeycomb.
    const { x1, laser, moves, measured, state } = bench({
      material: ([x]) => (x > 250 && x < 350 ? 84 : x > 100 && x < 200 ? 3 : 0),
    });
    assert.deepEqual(
      await laser.measureHeights([
        [150, 100],
        [300, 100],
        [400, 200],
      ]),
      [59, 140, 56],
    );
    assert.deepEqual(moves, [
      { v: 0 },
      { x: 43.3, y: 0.8 },
      // The plywood far below the dot: the bed rises beneath the head at home.
      { x: 226.6, y: 150.3 },
      { x: 0, y: 0 },
      { v: 87 },
      { x: 226.6, y: 150.3 },
      // The head home first, then the bed down, before the next point.
      { x: 0, y: 0 },
      { v: 0 },
      // The block close to the dot: measured where it is, the bed down.
      { x: 376.6, y: 150.3 },
      // The honeycomb: the bed rises again.
      { x: 476.6, y: 250.3 },
      { x: 0, y: 0 },
      { v: 90 },
      { x: 476.6, y: 250.3 },
      { x: 0, y: 0 },
      { v: 0 },
    ]);
    assert.deepEqual(
      measured,
      [30, 120.845, 33.845, 39.845, 39.845, 123.845, 33.845],
    );
    assert.deepEqual(asked(x1), [
      PRECISE,
      ROUGH,
      PRECISE,
      ROUGH,
      PRECISE,
      ROUGH,
      PRECISE,
    ]);
    // Measure mode once for all of them, and the bed down at the end.
    assert.equal(
      x1.requests
        .filter((request) => request.url === MEASURE_MODE)
        .map((request) => (request.data as { action: string }).action)
        .join(),
      "on,off",
    );
    assert.deepEqual([state.x, state.y, state.v], [0, 0, 0]);
    // A point that needs no lift before one that does: nothing goes down between them.
    const rising = bench({
      material: ([x]) => (x > 250 && x < 350 ? 84 : 0),
    });
    assert.deepEqual(
      await rising.laser.measureHeights([
        [300, 100],
        [400, 200],
      ]),
      [140, 56],
    );
    assert.deepEqual(rising.moves.slice(2, 4), [
      { x: 376.6, y: 150.3 },
      { x: 476.6, y: 250.3 },
    ]);
    // Nine points at most in one go.
    const nine = bench({ thick: 84, v: 0 });
    assert.deepEqual(
      await nine.laser.measureHeights(
        Array.from({ length: MAX_HEIGHTS }, (): Point => [150, 100]),
      ),
      Array.from({ length: MAX_HEIGHTS }, () => 140),
    );
  });

  it("measures thick material close to the dot straight away, and where the X1 keeps its own offset", async () => {
    const thick = bench({ thick: 84, v: 0 });
    assert.deepEqual(await thick.laser.measureHeights([[150, 100]]), [140]);
    // The bed already down; no lift, as the rough distance lies within the range.
    assert.equal(
      thick.moves.some((move) => move.v !== undefined),
      false,
    );
    assert.deepEqual(thick.measured, [30, 39.845, 39.845]);
    assert.deepEqual(asked(thick.x1), [PRECISE, ROUGH, PRECISE]);
    const own = bench({
      offset: { laserDotCo2OffsetX: 70, laserDotCo2OffsetY: 45 },
    });
    assert.deepEqual(await own.laser.measureHeights([[150, 100]]), [59]);
    assert.deepEqual(own.moves[2], { x: 220, y: 145 });
    // The constants of the X1's file count where it keeps them.
    const filed = bench({ floor: 170 - (150 + FORCE.c - FORCE.a) + HONEYCOMB });
    filed.x1.files.set(
      FORCE_FILE,
      new TextEncoder().encode(
        JSON.stringify({ CO2: { a: 2.347, b: 149, c: 1.192, delta: 1 } }),
      ),
    );
    assert.deepEqual(await filed.laser.measureHeights([[150, 100]]), [59]);
  });

  it("takes xTool Studio's copy of the constants, and its own where neither is readable", async () => {
    const studio = bench({
      floor: 170 - (150 + FORCE.c - FORCE.a) + HONEYCOMB,
    });
    studio.studio.set(
      FORCE_FILE,
      JSON.stringify({ CO2: { a: 2.347, b: 150, c: 1.192 } }),
    );
    assert.deepEqual(await studio.laser.measureHeights([[150, 100]]), [59]);
    const broken = bench();
    broken.studio.set(FORCE_FILE, "{ not json");
    assert.deepEqual(await broken.laser.measureHeights([[150, 100]]), [59]);
    const refused = bench();
    refused.x1.answers.set(CONFIG, { code: 5 });
    assert.deepEqual(await refused.laser.measureHeights([[150, 100]]), [59]);
  });

  it("refuses no point, more than nine, a point beyond the dot's reach, a bed that can't rise so far, and a height that can't be", async () => {
    const { x1, laser } = bench();
    for (const points of [
      [],
      Array.from({ length: MAX_HEIGHTS + 1 }, (): Point => [150, 100]),
    ]) {
      await assert.rejects(
        laser.measureHeights(points),
        (error: unknown) =>
          problem("refused")(error) &&
          /measures 1 to 9 points at a time/.test((error as Error).message),
      );
    }
    // One point beyond its reach refuses them all.
    await assert.rejects(
      laser.measureHeights([
        [150, 100],
        [600, 100],
      ]),
      problem("out-of-reach"),
    );
    assert.equal(x1.requests.length, 0);
    assert.equal(laser.status().busy, false);
    // The bed lies so low that it would have to rise beyond its travel.
    const low = bench({ floor: 10, thick: 0 });
    await assert.rejects(low.laser.measureHeights([[300, 100]]), /can't rise/);
    assert.equal(
      low.moves.some((move) => (move.v ?? 0) > 0),
      false,
    );
    assert.deepEqual(low.moves.at(-1), { x: 0, y: 0 });
    // A bed lower than its constants say gives a height below zero, which can't be.
    const strange = bench({ thick: -10, floor: 25 });
    await assert.rejects(
      strange.laser.measureHeights([[150, 100]]),
      /can't be/,
    );
    // The bed it raised goes down all the same, beneath the head at home.
    assert.deepEqual(strange.moves.slice(-2), [{ x: 0, y: 0 }, { v: 0 }]);
    // The bed went down after the first point, and a gap at the second lies too deep
    // for it to rise so far: it stays down, and the head goes home.
    const gap = bench({
      material: ([x]) => (x > 100 && x < 200 ? 3 : -70),
    });
    await assert.rejects(
      gap.laser.measureHeights([
        [150, 100],
        [300, 100],
      ]),
      /can't rise/,
    );
    assert.deepEqual(gap.moves.slice(6), [
      { x: 0, y: 0 },
      { v: 0 },
      { x: 376.6, y: 150.3 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ]);
    assert.equal(gap.state.v, 0);
    // Nor does anything move while the lid is open.
    const open = bench();
    open.x1.answers.set(LID, { code: 0, data: { lidStatus: 1 } });
    await assert.rejects(
      open.laser.measureHeights([[150, 100]]),
      problem("lid-open"),
    );
    assert.deepEqual(open.moves, []);
  });

  it("says why the X1 didn't move or measure, and still ends measure mode and goes home", async () => {
    const stuck = bench();
    stuck.x1.answers.set(MOVE, { code: 7, message: "blocked" });
    await assert.rejects(
      stuck.laser.measureHeights([[150, 100]]),
      /refused POST \/v1\/project\/control\/absolute-move: 7 blocked/,
    );
    const lid = bench();
    lid.x1.answers.set(MEASURE, () => {
      lid.x1.push({
        data: [{ name: MEASURE_EVENT, info: { code: 1, message: "lid open" } }],
      });
      return { code: 0 };
    });
    await assert.rejects(
      lid.laser.measureHeights([[150, 100]]),
      /couldn't measure: lid open/,
    );
    assert.deepEqual(lid.state.x, 0);
    assert.equal(
      lid.x1.requests
        .filter((request) => request.url === MEASURE_MODE)
        .map((request) => (request.data as { action: string }).action)
        .join(),
      "on,off",
    );
    for (const info of [{ code: 4 }, { distance: -1 }, "text"]) {
      const odd = bench();
      odd.x1.answers.set(MEASURE, () => {
        odd.x1.push({ data: [{ name: MEASURE_EVENT, info }] });
        return { code: 0 };
      });
      await assert.rejects(
        odd.laser.measureHeights([[150, 100]]),
        /couldn't measure: 4|no distance/,
      );
    }
    // The dot refuses to measure; its result, which never comes, goes quiet in time.
    const busy = bench();
    busy.x1.answers.set(MEASURE, { code: 3, message: "busy" });
    await assert.rejects(
      busy.laser.measureHeights([[150, 100]]),
      /refused POST \/v1\/project\/control\/laserdot-measure: 3 busy/,
    );
    busy.clock.fire(MEASURE_TIMEOUT);
    await settle();
    // Where the head won't go home after all, the height still counts.
    const away = bench({ thick: 84, v: 0, home: false });
    assert.deepEqual(await away.laser.measureHeights([[150, 100]]), [140]);
    assert.deepEqual(away.moves.at(-1), { x: 0, y: 0 });
    const nowhere = bench();
    nowhere.x1.answers.set(COORDINATE, { code: 0, data: { x: 1 } });
    await assert.rejects(
      nowhere.laser.measureHeights([[150, 100]]),
      /where its bed is/,
    );
  });

  it("measures the material where the design lies on it, else at the middle of the largest piece, else deepest inside it", () => {
    const square = (x: number, y: number, size: number): Piece => ({
      loops: [
        [
          [x, y],
          [x + size, y],
          [x + size, y + size],
          [x, y + size],
        ],
      ],
      area: size * size,
      box: { x, y, width: size, height: size },
      grey: 200,
    });
    // A board of 200 mm, its photo's corner 10 mm right and 20 mm down of the zero.
    const board = square(0, 0, 200);
    const corner: Point = [10, 20];
    // The middle of the design, on the board: there.
    assert.deepEqual(measurePoint([board], corner, [60, 70]), [60, 70]);
    // A design beside the board, or too near its edge: the middle of the board.
    assert.deepEqual(measurePoint([board], corner, [300, 70]), [110, 120]);
    assert.deepEqual(
      measurePoint([board], corner, [10 + MEASURE_CLEAR - 1, 70]),
      [110, 120],
    );
    assert.deepEqual(measurePoint([board], corner), [110, 120]);
    // A design on a second, smaller piece counts too.
    const coaster = square(250, 0, 40);
    assert.deepEqual(
      measurePoint([board, coaster], corner, [280, 40]),
      [280, 40],
    );
    // A frame whose middle is a hole: the point deepest inside the frame.
    const frame: Piece = {
      ...board,
      loops: [...board.loops, square(20, 20, 160).loops[0] as Point[]],
    };
    const deepest = measurePoint([frame], [0, 0]) as Point;
    assert.ok(deepest[0] < 20 || deepest[1] < 20 || deepest[0] > 180);
    // Where the dot reaches nothing of it, and without a piece, nowhere.
    assert.equal(measurePoint([square(0, 0, 10)], [-200, -200]), null);
    assert.equal(measurePoint([], corner, [60, 70]), null);
    // A loop of one point only, which no edge goes along.
    const dot: Piece = {
      ...board,
      loops: [
        ...board.loops,
        [
          [50, 50],
          [50, 50],
        ],
      ],
    };
    assert.deepEqual(measurePoint([dot], corner, [100, 100]), [100, 100]);
  });

  it("takes the photo and measures the height of the largest piece on it in one go, once the user lets it", async () => {
    // Material of 3 mm wherever the dot points, which the photo shows as one sheet.
    const { x1, laser, moves, state, encoded, setNow } = bench({
      on: () => true,
    });
    const questions: number[] = [];
    const capture = await laser.captureMeasured(5, async () => {
      questions.push(moves.length);
      // The user answers a minute after the photo was taken.
      setNow("2026-12-05T12:01:00.000Z");
      return true;
    });
    // The user is asked before the head moves, at the middle of the piece.
    assert.deepEqual(questions, [0]);
    assert.deepEqual(capture.measured, {
      result: "measured",
      at: [307.5, 160],
      height: 59,
    });
    assert.deepEqual(asked(x1), [PRECISE, ROUGH, PRECISE]);
    // The same photo, made straight again at the height measured: one shot, which
    // keeps the time it was taken and the thickness given.
    assert.deepEqual(
      [capture.photo.thickness, capture.photo.camera, capture.photo.taken],
      [5, "far", "2026-12-05T12:00:00.000Z"],
    );
    assert.equal(capture.pieces.length, 1);
    assert.equal(
      x1.requests.filter(
        (request) => request.url === "/v1/platform/camera/snap",
      ).length,
      1,
    );
    assert.equal(encoded.length, 2);
    assert.deepEqual(encoded[0], straightAt(BED_Z - 5));
    assert.deepEqual(encoded[1], straightAt(DOT_ZERO_Z - 59));
    // The head home and the bed down at the end, as after any measurement.
    assert.deepEqual([state.x, state.y, state.v], [0, 0, 0]);
    assert.equal(laser.status().busy, false);
    // The X1 keeps that photo, which a later height makes straight once more.
    assert.equal(
      laser.straightAgain("2026-12-05T12:00:00.000Z", 49.31)?.photo.taken,
      "2026-12-05T12:00:00.000Z",
    );
    // Declined: the photo stays, straight for the thickness given, and nothing moves.
    const no = bench({ on: () => true });
    const declined = await no.laser.captureMeasured(5, async () => false);
    assert.deepEqual(declined.measured, {
      result: "declined",
      at: [307.5, 160],
    });
    assert.deepEqual([declined.photo.thickness, no.moves.length], [5, 0]);
    assert.deepEqual(no.encoded, [straightAt(BED_Z - 5)]);
    // With a height measured before, the photo lies at it until the dot measures anew.
    const before = bench({ on: () => true });
    const kept = await before.laser.captureMeasured(
      5,
      async () => false,
      49.31,
    );
    assert.deepEqual(
      [kept.measured.result, kept.photo.thickness],
      ["declined", 5],
    );
    assert.deepEqual(before.encoded, [straightAt(DOT_ZERO_Z - 49.31)]);
    const anew = await before.laser.captureMeasured(5, async () => true, 49.31);
    assert.deepEqual(anew.measured, {
      result: "measured",
      at: [307.5, 160],
      height: 59,
    });
    assert.deepEqual(before.encoded.slice(1), [
      straightAt(DOT_ZERO_Z - 49.31),
      straightAt(DOT_ZERO_Z - 59),
    ]);
    // No piece on the photo: nobody is asked, nothing moves.
    const dark = bench();
    dark.photos.set(1, plain(400, 200, 5));
    let darkAsked = false;
    const none = await dark.laser.captureMeasured(5, async () => {
      darkAsked = true;
      return true;
    });
    assert.deepEqual(
      [none.measured, none.photo.thickness, darkAsked, dark.moves.length],
      [{ result: "no-piece" }, 5, false, 0],
    );
    // The dot fails: the photo stays, the answer says why, and the head goes home.
    const lid = bench();
    lid.x1.answers.set(MEASURE, () => {
      lid.x1.push({
        data: [{ name: MEASURE_EVENT, info: { code: 1, message: "lid open" } }],
      });
      return { code: 0 };
    });
    const failed = await lid.laser.captureMeasured(5, async () => true);
    assert.deepEqual(failed.measured, {
      result: "failed",
      at: [307.5, 160],
      problem: "refused",
      message: "The laser couldn't measure: lid open.",
    });
    assert.equal(failed.photo.thickness, 5);
    assert.deepEqual([lid.state.x, lid.state.y], [0, 0]);
    // What isn't the X1's own problem is no answer, but an error.
    const odd = bench();
    odd.x1.answers.set(MEASURE, () => {
      throw new Error("odd");
    });
    await assert.rejects(
      odd.laser.captureMeasured(5, async () => true),
      /^Error: odd$/,
    );
    assert.equal(odd.laser.status().busy, false);
  });

  it("lets capture_bed take a second photo of the same material on the same bed at the height measured with the first, asking nothing and moving no head", async () => {
    // Material of 3 mm wherever the dot points, which the photo shows as one sheet.
    const { x1, clock, laser, moves, encoded } = bench({ on: () => true });
    const asked: unknown[] = [];
    const space: Workspace = {
      history: new History(createDocument({ width: 615, height: 320 })),
      client: "Test agent",
      changed: () => {},
      laser,
      confirmMove: async (move) => {
        asked.push(move);
        return true;
      },
    };
    const tool = TOOLS.find((each) => each.name === "capture_bed");
    assert.ok(tool);
    /** What a photo of capture_bed cost: questions, head moves, requests to the X1 and time. */
    const cost = async (args: Record<string, unknown>) => {
      const before = [asked.length, moves.length, x1.requests.length];
      const [time, photos] = [clock.time, encoded.length];
      const { text } = (await tool.run(space, args as never)) as ToolImage;
      return {
        text,
        asked: asked.length - (before[0] as number),
        moves: moves.length - (before[1] as number),
        requests: x1.requests.length - (before[2] as number),
        ms: clock.time - time,
        photos: encoded.slice(photos),
      };
    };
    const first = await cost({ thickness: 3 });
    assert.match(first.text, /The red dot measured a height of 59 mm/);
    const second = await cost({ thickness: 3 });
    assert.match(
      second.text,
      /The red dot measured nothing: the height of 59 mm that it measured before still holds/,
    );
    // Asked to measure, the second photo costs what each cost before.
    const anew = await cost({ thickness: 3, measure: true });
    assert.match(anew.text, /The red dot measured a height of 59 mm/);
    // The photo kept at the height lies at it: one straight photo, at 59 mm.
    assert.deepEqual(second.photos, [straightAt(DOT_ZERO_Z - 59)]);
    const { text: _second, photos: _photos, ...kept } = second;
    const { text: _anew, photos: _anewPhotos, ...measured } = anew;
    assert.deepEqual(kept, { asked: 0, moves: 0, requests: 10, ms: 2000 });
    assert.deepEqual(measured, {
      asked: 1,
      moves: 7,
      requests: 27,
      ms: 2000,
    });
    // The fake X1 moves and measures at once, so its clock sees only the photo's
    // wait for the light: what the user's answer, the head and the bed take on an
    // X1, two minutes and more in a chat, it doesn't see.
  });

  it("waits for the X1 only so long", async () => {
    const { x1, clock, laser, moves } = bench();
    // The X1 takes the change of mode, but never says that its mode changed.
    x1.answers.set(MEASURE_MODE, { code: 0 });
    const modes = () =>
      x1.requests.filter((request) => request.url === MEASURE_MODE).length;
    const until = async (done: () => boolean) => {
      while (!done()) {
        await new Promise((resolve) => setImmediate(resolve));
      }
    };
    const measured = laser.measureHeights([[150, 100]]);
    await until(() => modes() === 1);
    clock.fire(MOVE_TIMEOUT);
    // Measure mode goes off all the same, and the head home.
    await until(() => modes() === 2);
    clock.fire(MOVE_TIMEOUT);
    await assert.rejects(measured, /no result in time/);
    assert.deepEqual(moves.at(-1), { x: 0, y: 0 });
  });

  /** Lets the long wait of a length pass once the laser waits it. */
  async function passing<T>(
    clock: FakeClock,
    ms: number,
    running: Promise<T>,
  ): Promise<T> {
    for (
      let tries = 0;
      tries < 500 && !clock.long.some((wait) => wait.ms === ms);
      tries += 1
    ) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    clock.fire(ms);
    return running;
  }

  /** An area of 200 × 100 mm, which the close camera covers in two photos side by side. */
  const AREA = { x: 100, y: 50, width: 200, height: 100 };

  /**
   * A close camera as the X1's, made smaller: its sensor of 1680 × 1248 pixels lies on
   * its side, 122 mm above the board that it was calibrated on, 2 mm deep in its frame,
   * its foot 63 mm across and 86 mm down its frame of 130 × 150 mm, and its calibration
   * measured the board on the photo turned a quarter to the left, as xTool Studio's
   * files of an X1 describe it.
   */
  const SENSOR = { width: 1680, height: 1248, f: 1020, cx: 874, cy: 624 };
  const FOOT: Point = [63, 86];
  const ABOVE = 122;
  /** The middle of the lens on the photo turned left. */
  const TURNED: Point = [SENSOR.cy, SENSOR.width - 1 - SENSOR.cx];
  const NEAR_LENS = JSON.stringify({
    fx: SENSOR.f,
    fy: SENSOR.f,
    cx: SENSOR.cx,
    cy: SENSOR.cy,
    k1: 0,
    k2: 0,
    k3: 0,
    k4: 0,
    k5: 0,
    k6: 0,
    p1: 0,
    p2: 0,
  });
  const BOARD: Point[] = [
    [5, 15],
    [65, 15],
    [125, 15],
    [5, 135],
    [125, 135],
  ];
  const NEAR_CALIBRATION = JSON.stringify({
    once_calib: {
      camera_rvec: [0, 0, 0],
      camera_tvec: [-FOOT[0], -FOOT[1], ABOVE],
      object_points: BOARD.flatMap(([x, y]) => [x, y, 0]),
      img_points: BOARD.flatMap(([x, y]) => [
        TURNED[0] + (SENSOR.f * (x - FOOT[0])) / (ABOVE + 2),
        TURNED[1] + (SENSOR.f * (y - FOOT[1])) / (ABOVE + 2),
      ]),
      img_w: SENSOR.width,
      img_h: SENSOR.height,
      work_w: 130,
      work_h: 150,
      z: 2,
    },
  });

  /** Where the laser head is and how high the bed stands, as the X1 says, in mm. */
  type Head = { x: number; y: number; v: number };

  /**
   * The point of the bed in mm that a pixel of that close camera's raw photo sees, the
   * head at a place, the bed at a height v and the top of the material at a height
   * above the red dot's zero, which lies as deep in the camera's frame as
   * NEAR_DOT_ZERO_Z says.
   */
  function seenAt(head: Head, top: number, u: number, v: number): Point {
    const far = NEAR_DOT_ZERO_Z - top - head.v + ABOVE;
    // On the photo turned left, the pixel lies at v, width - 1 - u.
    return [
      head.x + NEAR_OFFSET[0] + FOOT[0] + ((v - TURNED[0]) * far) / SENSOR.f,
      head.y +
        NEAR_OFFSET[1] +
        FOOT[1] +
        ((SENSOR.width - 1 - u - TURNED[1]) * far) / SENSOR.f,
    ];
  }

  /**
   * The raw photo of that close camera: the top of the material light, with a dark
   * round mark of 3 mm on it at a point of the bed.
   */
  function nearPhoto(head: Head, top: number, mark: Point): Rgba {
    const { width, height } = SENSOR;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let v = 0; v < height; v += 1) {
      for (let u = 0; u < width; u += 1) {
        const [x, y] = seenAt(head, top, u, v);
        const dark = Math.hypot(x - mark[0], y - mark[1]) <= 3;
        const at = (v * width + u) * 4;
        data.fill(dark ? 30 : 200, at, at + 3);
        data[at + 3] = 255;
      }
    }
    return { data, width, height };
  }

  /** Where the dark mark lies on a straight photo of a scale whose corner lies at a point, in mm. */
  function markOn(image: Rgba, scale: number, [left, top]: Point): Point {
    let [sumX, sumY, count] = [0, 0, 0];
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        const at = (y * image.width + x) * 4;
        if (image.data[at + 3] === 255 && (image.data[at] as number) < 115) {
          [sumX, sumY, count] = [sumX + x + 0.5, sumY + y + 0.5, count + 1];
        }
      }
    }
    assert.ok(count > 0, "No mark on the photo.");
    return [left + sumX / count / scale, top + sumY / count / scale];
  }

  /**
   * Lets the close camera of a fake X1 take each photo as a file of its own, which
   * shows what a camera sees with the head where it stopped: each file decodes to the
   * same photo whenever it is decoded, also after the head went home.
   */
  function nearFiles(
    setup: ReturnType<typeof bench>,
    seen: (head: Head) => Rgba,
  ): void {
    const { x1, photos, state } = setup;
    const heads = new Map<number, Head>();
    const made = new Map<number, Rgba>();
    x1.answers.set("/v1/platform/camera/snap", (request) => {
      const { name } = request.params as { name: string };
      if (name !== "near") {
        return { code: 0, data: { filename: `${name}.jpg` } };
      }
      // Files from 10 on, one byte each, which the codec decodes by that byte.
      const key = 10 + heads.size;
      heads.set(key, { ...state });
      x1.files.set(`near-${key}.jpg`, new Uint8Array([key]));
      return { code: 0, data: { filename: `near-${key}.jpg` } };
    });
    const plainOf = photos.get.bind(photos);
    photos.get = (key) => {
      const head = heads.get(key);
      if (!head) {
        return plainOf(key);
      }
      const known = made.get(key) ?? seen(head);
      made.set(key, known);
      return known;
    };
  }

  /** A fake X1 on a bench whose close camera is that one, seeing the mark at a point. */
  function nearBench(mark: Point, top: number, v = 0) {
    const setup = bench({ v });
    setup.x1.files.set("local_cam.json", encoder.encode(NEAR_LENS));
    setup.x1.files.set("local_calib.json", encoder.encode(NEAR_CALIBRATION));
    nearFiles(setup, (head) => nearPhoto(head, top, mark));
    return setup;
  }

  it("takes a detail photo once the user lets the head move: a grid of photos of the close camera, the light on for all, and home", async () => {
    const { x1, clock, laser, moves } = bench();
    const plans: unknown[] = [];
    const steps: unknown[][] = [];
    const made = await passing(
      clock,
      MOSAIC_LIGHT_WAIT,
      laser.captureMosaic(
        AREA,
        3,
        async (plan) => {
          plans.push(plan);
          return true;
        },
        (done, of, so) =>
          steps.push(
            so
              ? [
                  done,
                  of,
                  so.src.slice(0, 22),
                  so.x,
                  so.y,
                  so.width,
                  so.height,
                  so.camera,
                  so.thickness,
                ]
              : [done, of],
          ),
      ),
    );
    assert.deepEqual(plans, [
      {
        area: AREA,
        stops: [
          [215, 160],
          [285, 160],
        ],
        scale: 8,
        seconds: 17,
      },
    ]);
    assert.deepEqual(moves, [
      { x: 215, y: 160 },
      { x: 285, y: 160 },
      { x: 0, y: 0 },
    ]);
    // After each photo, the detail photo so far, small, as a PNG that is clear where
    // no photo lies yet.
    assert.deepEqual(steps, [
      [0, 2],
      [1, 2, "data:image/png;base64,", 100, 50, 200, 100, "near", 3],
      [2, 2, "data:image/png;base64,", 100, 50, 200, 100, "near", 3],
    ]);
    // The head came to rest before each photo.
    assert.equal(clock.waits.filter((ms) => ms === MOSAIC_SETTLE).length, 2);
    assert.equal(made.result, "taken");
    const { capture, stops } = made as Extract<
      typeof made,
      { result: "taken" }
    >;
    assert.equal(stops, 2);
    assert.deepEqual(
      [
        capture.photo.camera,
        capture.photo.x,
        capture.photo.y,
        capture.photo.width,
        capture.photo.height,
        capture.photo.thickness,
      ],
      ["near", 100, 50, 200, 100, 3],
    );
    assert.match(capture.photo.src, /^data:image\/jpeg;base64,/);
    // The fill light of the close camera on before the first photo, and back after the last.
    assert.deepEqual(x1.puts[0], ["near", 200]);
    assert.deepEqual(x1.puts.at(-1), ["near", 0]);
    assert.equal(laser.status().busy, false);
  });

  it("moves nothing where the user declines, the area lies beyond the bed, or the lid is open", async () => {
    const { x1, laser, moves } = bench();
    assert.deepEqual(
      await laser.captureMosaic(null, 3, async (plan) => {
        // The whole bed, at a scale that keeps the photo within its pixels.
        assert.deepEqual(
          [plan.stops.length, plan.scale, plan.seconds],
          [18, 6.37, 129],
        );
        return false;
      }),
      { result: "declined" },
    );
    await assert.rejects(
      laser.captureMosaic(
        { x: 700, y: 0, width: 10, height: 10 },
        3,
        async () => true,
      ),
      problem("out-of-reach"),
    );
    x1.answers.set(LID, { code: 0, data: { lidStatus: 1 } });
    await assert.rejects(
      laser.captureMosaic(AREA, 3, async () => true),
      problem("lid-open"),
    );
    assert.deepEqual(moves, []);
    await assert.rejects(
      service().laser.captureMosaic(AREA, 3, async () => true),
      problem("pairing"),
    );
  });

  it("ends after the photo of the moment when cancelled, and the head goes home also when a photo fails", async () => {
    const cancelled = bench();
    const made = await passing(
      cancelled.clock,
      MOSAIC_LIGHT_WAIT,
      cancelled.laser.captureMosaic(
        AREA,
        3,
        async () => true,
        (done) => {
          if (done === 1) {
            cancelled.laser.cancelMosaic();
          }
        },
      ),
    );
    assert.deepEqual(made, { result: "cancelled", done: 1, of: 2 });
    assert.deepEqual(cancelled.moves, [
      { x: 215, y: 160 },
      { x: 0, y: 0 },
    ]);
    assert.deepEqual(cancelled.x1.puts.at(-1), ["near", 0]);
    // The next one starts afresh.
    const again = await passing(
      cancelled.clock,
      MOSAIC_LIGHT_WAIT,
      cancelled.laser.captureMosaic(AREA, 3, async () => true),
    );
    assert.equal(again.result, "taken");
    // The camera fails at the second photo; the light of the laser can't be read.
    const failing = bench();
    let snaps = 0;
    failing.x1.answers.set("/v1/platform/camera/snap", () => {
      snaps += 1;
      return snaps === 2
        ? { code: 5, message: "camera busy" }
        : { code: 0, data: { filename: "near.jpg" } };
    });
    failing.x1.answers.set("/v1/project/peripheral/fill-light", {
      code: 0,
      data: {},
    });
    await assert.rejects(
      failing.laser.captureMosaic(AREA, 3, async () => true),
      /camera busy/,
    );
    assert.deepEqual(failing.moves, [
      { x: 215, y: 160 },
      { x: 285, y: 160 },
      { x: 0, y: 0 },
    ]);
    assert.equal(failing.laser.status().busy, false);
  });

  it("leaves the detail photo clear where a photo's frame misses it, as where the head can't stop for it", async () => {
    // A camera 400 mm right of the head: the head stops at the left edge of the bed,
    // and the frame lies far right of the area.
    const { clock, laser, encoded } = bench({
      record: { ...PAIRED, near: [400, 0] },
    });
    const made = await passing(
      clock,
      MOSAIC_LIGHT_WAIT,
      laser.captureMosaic(AREA, 3, async () => true),
    );
    assert.equal(made.result, "taken");
    const image = encoded.at(-1) as Rgba;
    assert.ok(image.data.every((value) => value === 0));
  });

  it("lays a detail photo where what lies on the material lies, such as an engraving", async () => {
    // A mark on 6 mm plywood on the honeycomb, the bed down, where two photos overlap.
    const mark: Point = [210, 100];
    const { clock, laser, encoded } = nearBench(mark, DOT_ZERO_Z - BED_Z + 6);
    const made = await passing(
      clock,
      MOSAIC_LIGHT_WAIT,
      laser.captureMosaic(
        { x: 150, y: 70, width: 150, height: 60 },
        6,
        async () => true,
      ),
    );
    const { capture, stops } = made as Extract<
      typeof made,
      { result: "taken" }
    >;
    assert.equal(stops, 2);
    const [x, y] = markOn(encoded.at(-1) as Rgba, SCALES.near, [
      capture.photo.x,
      capture.photo.y,
    ]);
    // Before, each photo was made straight at the board that the camera was calibrated
    // on, some 90 mm above the material with the bed down, so that it showed the bed at
    // 57 % of its size; its pixels were read as if the photo weren't turned, and it lay
    // 95 mm left of and 80 mm above the head across the bed: the mark wasn't on the
    // detail photo at all, and the photo of the next test put its mark 52.7 mm off.
    assert.ok(
      Math.hypot(x - mark[0], y - mark[1]) < 0.3,
      `The mark lies at ${x}, ${y}.`,
    );
  });

  it("photographs each alignment mark close once the user lets the head move, the light on for all, and home", async () => {
    // A mark of a print on 3 mm card on the honeycomb, the bed down.
    const mark: Point = [210, 100];
    const { x1, clock, laser, moves } = nearBench(mark, DOT_ZERO_Z - BED_Z + 3);
    const asked: unknown[] = [];
    const steps: string[] = [];
    const made = await passing(
      clock,
      MOSAIC_LIGHT_WAIT,
      laser.captureMarks(
        [mark, [215, 105]],
        3,
        async (move) => {
          asked.push(move);
          return true;
        },
        (done, of) => steps.push(`${done}/${of}`),
      ),
    );
    assert.deepEqual(asked, [
      { kind: "marks", stops: 2, seconds: 2 * SECONDS_PER_MARK + 3 },
    ]);
    assert.deepEqual(steps, ["0/2", "1/2", "2/2"]);
    assert.equal(made.result, "taken");
    const { shots } = made as Extract<typeof made, { result: "taken" }>;
    const shot = shots[0] as MarkShot;
    assert.deepEqual(shot.at, mark);
    assert.equal(shot.scale, MARK_SCALE);
    assert.equal(shot.image.width, MARK_WINDOW * MARK_SCALE);
    assert.deepEqual(shot.corner, [
      mark[0] - MARK_WINDOW / 2,
      mark[1] - MARK_WINDOW / 2,
    ]);
    // The mark lies in the middle of its photo, where the camera looked straight down.
    const [x, y] = markOn(shot.image, MARK_SCALE, shot.corner);
    assert.ok(
      Math.hypot(x - mark[0], y - mark[1]) < 0.2,
      `The mark lies at ${x}, ${y}.`,
    );
    // Two stops, then home; each after the head came to rest; the light back after.
    assert.equal(moves.length, 3);
    assert.deepEqual(moves.at(-1), { x: 0, y: 0 });
    assert.equal(clock.waits.filter((ms) => ms === MOSAIC_SETTLE).length, 2);
    assert.deepEqual(x1.puts[0], ["near", 200]);
    assert.deepEqual(x1.puts.at(-1), ["near", 0]);
    assert.equal(laser.status().busy, false);
  });

  it("moves nothing for the marks where the user declines or the lid is open, gives none a camera can't see, and goes home when a photo fails", async () => {
    const { x1, laser, moves } = bench();
    assert.deepEqual(
      await laser.captureMarks([[150, 100]], 3, async () => false),
      { result: "declined" },
    );
    x1.answers.set(LID, { code: 0, data: { lidStatus: 1 } });
    await assert.rejects(
      laser.captureMarks([[150, 100]], 3, async () => true),
      problem("lid-open"),
    );
    assert.deepEqual(moves, []);
    // A camera 400 mm right of the head: the head stops at the bed's left edge, and
    // the frame misses the point; the light of the laser can't be read.
    const far = bench({ record: { ...PAIRED, near: [400, 0] } });
    far.x1.answers.set("/v1/project/peripheral/fill-light", {
      code: 0,
      data: {},
    });
    const missed = await far.laser.captureMarks(
      [[150, 100]],
      3,
      async () => true,
      undefined,
      2.5,
    );
    assert.deepEqual(missed, { result: "taken", shots: [null] });
    // The camera fails: the head goes home all the same.
    const failing = bench();
    failing.x1.answers.set("/v1/platform/camera/snap", {
      code: 5,
      message: "camera busy",
    });
    failing.x1.answers.set("/v1/project/peripheral/fill-light", {
      code: 0,
      data: {},
    });
    await assert.rejects(
      failing.laser.captureMarks([[150, 100]], 3, async () => true),
      /camera busy/,
    );
    assert.deepEqual(failing.moves.at(-1), { x: 0, y: 0 });
    assert.equal(failing.laser.status().busy, false);
  });

  /**
   * A close camera like the X1's, its numbers rounded, its sensor a quarter as large:
   * 1052 × 780 pixels on its side, the rational model of its lens, which bends the
   * photo towards its corners, and the calibration's board 1.9 mm deep in its frame of
   * 130 × 150 mm, the camera some 121 mm above it, a little tilted.
   */
  const X1_SENSOR = { width: 1052, height: 780 };
  const X1_LENS = {
    fx: 637.5,
    fy: 637.7,
    cx: 546.2,
    cy: 389.6,
    k1: 23,
    k2: 5.7,
    k3: 15.1,
    k4: 23,
    k5: 4.9,
    k6: 16.3,
    p1: 0.0001,
    p2: 0.0001,
  };
  const X1_POSE = {
    camera_rvec: [0.009, 0.0002, 0.0007],
    camera_tvec: [-63.1, -86.9, 121.1],
  };
  /** The calibration of that camera, its board's pixels where its model puts them. */
  const X1_CALIBRATION = (() => {
    const board: Point[] = [];
    for (let y = 15; y <= 135; y += 30) {
      for (let x = 5; x <= 125; x += 30) {
        board.push([x, y]);
      }
    }
    const calibration = (pixels: Point[]) => ({
      once_calib: {
        ...X1_POSE,
        object_points: board.flatMap(([x, y]) => [x, y, 1.9]),
        img_points: pixels.flat(),
        img_w: X1_SENSOR.width,
        img_h: X1_SENSOR.height,
        work_w: 130,
        work_h: 150,
        z: 1.9,
      },
    });
    // A first camera with the board anywhere, whose shift says how far the model puts
    // its pixels from there: the board's pixels then are where the model puts them.
    const first = cameraOf(
      JSON.stringify(X1_LENS),
      calibration(board),
      true,
    ) as Camera;
    return JSON.stringify(
      calibration(
        board.map(([x, y]): Point => {
          const [u, v] = pixelOf(first, x, y, 1.9);
          return [u + first.shift[0], v + first.shift[1]];
        }),
      ),
    );
  })();

  /** The point of the frame in mm, at a depth, that a pixel of a camera's photo sees. */
  function frameAt(camera: Camera, u: number, v: number, z: number): Point {
    const { lens } = camera;
    const [k1, k2, k3, k4, k5, k6] = lens.k;
    const xd = (u + camera.shift[0] - lens.cx) / lens.fx;
    const yd = (v + camera.shift[1] - lens.cy) / lens.fy;
    let [x, y] = [xd, yd];
    for (let step = 0; step < 12; step += 1) {
      const r2 = x * x + y * y;
      const radial =
        (1 + r2 * (k1 + r2 * (k2 + r2 * k3))) /
        (1 + r2 * (k4 + r2 * (k5 + r2 * k6)));
      const dx = 2 * lens.p1 * x * y + lens.p2 * (r2 + 2 * x * x);
      const dy = lens.p1 * (r2 + 2 * y * y) + 2 * lens.p2 * x * y;
      [x, y] = [(xd - dx) / radial, (yd - dy) / radial];
    }
    const r = camera.rotation as number[];
    // The ray in the frame, from the camera's centre.
    const ray = [0, 1, 2].map(
      (axis) =>
        (r[axis] as number) * x +
        (r[3 + axis] as number) * y +
        (r[6 + axis] as number),
    ) as [number, number, number];
    const centre = cameraCentre(camera);
    const along = (z - centre[2]) / ray[2];
    return [centre[0] + along * ray[0], centre[1] + along * ray[1]];
  }

  /**
   * Material with dark round marks of 1 mm on it, 4 mm apart, each a little off the
   * grid, so that no two places look alike: its grey at a point of the bed in mm, the
   * marks' edges soft over a pixel of the photo.
   */
  function marked(x: number, y: number, soft: number): number {
    const column = Math.round(x / 4);
    const row = Math.round(y / 4);
    let near = Number.POSITIVE_INFINITY;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const at = ((row + dy + 50) * 300 + column + dx + 50) * 2;
        near = Math.min(
          near,
          Math.hypot(x - (MARKS[at] as number), y - (MARKS[at + 1] as number)),
        );
      }
    }
    const dark = Math.min(1, Math.max(0, 0.5 + (1 - near) / soft));
    return 210 - 160 * dark;
  }

  /** Where the marks lie, by their row and column on the grid of 4 mm, from -50 on. */
  const MARKS = (() => {
    const marks = new Float64Array(300 * 300 * 2);
    for (let r = -50; r < 250; r += 1) {
      for (let c = -50; c < 250; c += 1) {
        const hash = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
        const jitter = hash - Math.floor(hash);
        marks.set(
          [
            c * 4 + (jitter - 0.5) * 1.6,
            r * 4 + ((jitter * 7.13) % 1) * 1.6 - 0.8,
          ],
          ((r + 50) * 300 + c + 50) * 2,
        );
      }
    }
    return marks;
  })();

  /**
   * The raw photo that the X1-like close camera takes of that material, the head where
   * it stopped, its top at a height above the red dot's zero, the bed at v: its fill
   * light falls off from the middle of its frame.
   */
  function scenePhoto(camera: Camera, head: Head, top: number): Rgba {
    const { width, height } = X1_SENSOR;
    const z = NEAR_DOT_ZERO_Z - top - head.v;
    const [cornerX, cornerY] = [
      head.x + NEAR_OFFSET[0],
      head.y + NEAR_OFFSET[1],
    ];
    // Where each pixel looks in the frame, the same for each photo at that depth.
    const key = `${z}`;
    let seen = sceneRays.get(key);
    if (!seen) {
      seen = new Float64Array(width * height * 2);
      for (let v = 0; v < height; v += 1) {
        for (let u = 0; u < width; u += 1) {
          // The pixel on the photo turned left, which the camera describes.
          seen.set(frameAt(camera, v, width - 1 - u, z), (v * width + u) * 2);
        }
      }
      sceneRays.set(key, seen);
    }
    const data = new Uint8ClampedArray(width * height * 4);
    for (let v = 0; v < height; v += 1) {
      for (let u = 0; u < width; u += 1) {
        const fx = seen[(v * width + u) * 2] as number;
        const fy = seen[(v * width + u) * 2 + 1] as number;
        const light =
          1.05 - 0.4 * (((fx - 65) / 100) ** 2 + ((fy - 75) / 100) ** 2);
        const grey = marked(cornerX + fx, cornerY + fy, 0.17) * light;
        const at = (v * width + u) * 4;
        data.fill(grey, at, at + 3);
        data[at + 3] = 255;
      }
    }
    return { data, width, height };
  }

  /** Where the pixels of the X1-like close camera look in its frame, by the depth. */
  const sceneRays = new Map<string, Float64Array>();

  /**
   * How a picture of a scale in px/mm, its corner at a point of the bed, matches the
   * material where it shows it, in a square of 6 mm around a point: the shift in mm
   * within a mm each way at which its grey correlates best with the material's, and
   * how well, from -1 to 1. A part of a picture that shows a mark twice, as two
   * photos laid over each other a little apart, matches far worse than one that
   * shows it once, and one that lies off matches best shifted.
   */
  function matchAt(
    image: Rgba,
    scale: number,
    [left, top]: Point,
    [x, y]: Point,
  ): { shift: Point; alike: number } {
    const half = 3 * scale;
    const [cx, cy] = [
      Math.round((x - left) * scale),
      Math.round((y - top) * scale),
    ];
    const reach = scale;
    const side = 2 * half;
    const truth = new Float64Array(side * side);
    for (let py = 0; py < side; py += 1) {
      for (let px = 0; px < side; px += 1) {
        truth[py * side + px] = marked(
          left + (cx - half + px + 0.5) / scale,
          top + (cy - half + py + 0.5) / scale,
          1 / scale,
        );
      }
    }
    let best = { alike: -2, shift: [0, 0] as Point };
    for (let dy = -reach; dy <= reach; dy += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        let [n, sa, sb, saa, sbb, sab] = [0, 0, 0, 0, 0, 0];
        for (let py = 0; py < side; py += 1) {
          for (let px = 0; px < side; px += 1) {
            const at =
              ((cy - half + py + dy) * image.width + cx - half + px + dx) * 4;
            const a = image.data[at] as number;
            const b = truth[py * side + px] as number;
            n += 1;
            sa += a;
            sb += b;
            saa += a * a;
            sbb += b * b;
            sab += a * b;
          }
        }
        const alike =
          (sab - (sa * sb) / n) /
          Math.sqrt((saa - (sa * sa) / n) * (sbb - (sb * sb) / n));
        if (alike > best.alike) {
          best = { alike, shift: [dx / scale, dy / scale] };
        }
      }
    }
    return best;
  }

  it("joins nine photos of the close camera into one clean photo, where the material lies 2 mm higher than said and the head stops a little off", async () => {
    // Material 5 mm thick on the honeycomb, the bed down, though the user said 3 mm;
    // the head stops up to 0.3 mm off where it was sent, as it says it is there.
    const setup = bench({ v: 0 });
    setup.x1.files.set(
      "local_cam.json",
      encoder.encode(JSON.stringify(X1_LENS)),
    );
    setup.x1.files.set("local_calib.json", encoder.encode(X1_CALIBRATION));
    const camera = scaledCamera(
      cameraOf(JSON.stringify(X1_LENS), X1_CALIBRATION, true) as Camera,
      X1_SENSOR.height,
      X1_SENSOR.width,
    );
    const top = DOT_ZERO_Z - BED_Z + 5;
    const astray = ({ x, y }: Head): Point => [
      0.3 * Math.sin(x * 0.7 + y),
      0.3 * Math.cos(x * 1.3 - y * 0.4),
    ];
    nearFiles(setup, (head) => {
      const [dx, dy] = astray(head);
      return scenePhoto(
        camera,
        { ...head, x: head.x + dx, y: head.y + dy },
        top,
      );
    });
    const { clock, laser, encoded, previews } = setup;
    const area = { x: 150, y: 15, width: 250, height: 290 };
    const made = await passing(
      clock,
      MOSAIC_LIGHT_WAIT,
      laser.captureMosaic(area, 3, async () => true),
    );
    const { capture, stops } = made as Extract<
      typeof made,
      { result: "taken" }
    >;
    assert.equal(stops, 9);
    const image = encoded.at(-1) as Rgba;
    const corner: Point = [capture.photo.x, capture.photo.y];
    // Along each seam, in the middle of each overlap, and through the middle of the
    // first photo, every 15 mm.
    const places: Point[] = [];
    for (let y = 25; y <= 295; y += 15) {
      places.push([245, y], [305, y], [215, y]);
    }
    for (let x = 160; x <= 390; x += 15) {
      places.push([x, 125], [x, 195], [x, 90]);
    }
    const found = places.map((place) => ({
      place,
      ...matchAt(image, SCALES.near, corner, place),
    }));
    // Before, the photos lay where the head was said to stop, made straight 2 mm too
    // deep, and were averaged over all of their overlaps: up to 1 mm apart, each mark
    // there showed twice, 0.5 mm off either way; and the light of each photo showed
    // as a step where the next began.
    const off = found.filter(({ shift }) => Math.hypot(...shift) >= 0.25);
    const twice = found.filter(({ alike }) => alike < 0.9);
    assert.deepEqual(off, [], "Parts of the detail photo lie off.");
    assert.deepEqual(twice, [], "Parts of the detail photo show marks twice.");
    // Each photo showed on the canvas as it landed, small, clear where none lay yet.
    assert.equal(previews.length, 9);
    const first = previews[0] as Rgba;
    assert.equal(first.data[3], 255);
    assert.equal(first.data.at(-1), 0);
  });

  it("lays a photo of the close camera at the height that the red dot measured, the bed raised, and its live picture with it", async () => {
    const mark: Point = [60, 10];
    // The material's top 70 mm above the dot's zero, the bed raised 12 mm.
    const { laser, encoded, state } = nearBench(mark, 70, 12);
    const capture = await laser.capture("near", 3, 70);
    assert.deepEqual(
      [capture.photo.x, capture.photo.y],
      [100 + NEAR_OFFSET[0], 50 + NEAR_OFFSET[1]],
    );
    const [x, y] = markOn(encoded.at(-1) as Rgba, SCALES.near, [
      capture.photo.x,
      capture.photo.y,
    ]);
    assert.ok(
      Math.hypot(x - mark[0], y - mark[1]) < 0.3,
      `The mark lies at ${x}, ${y}.`,
    );
    // Each point of the live picture's grid shows the point of the bed where it lies.
    const live = await laser.openLive("near", 3, 70);
    const { place } = live;
    live.link.close();
    for (let at = 0; at < place.points.length; at += 2) {
      const [u, v] = [
        (place.uv[at] as number) * SENSOR.width - 0.5,
        (place.uv[at + 1] as number) * SENSOR.height - 0.5,
      ];
      const [seenX, seenY] = seenAt(state, 70, u, v);
      assert.ok(
        Math.hypot(
          seenX - place.x - (place.points[at] as number),
          seenY - place.y - (place.points[at + 1] as number),
        ) < 0.05,
        `${at / 2}: ${seenX}, ${seenY}`,
      );
    }
  });
});

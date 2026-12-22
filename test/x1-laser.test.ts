import assert from "node:assert/strict";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { describe, it } from "node:test";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import {
  ALIGNMENT,
  BED_Z,
  type Capture,
  DOT_ZERO_Z,
  EXPOSURE_WAIT,
  type LaserRecord,
  NEAR_OFFSET,
  RETAKE_WAIT,
  RETAKES,
  WORK,
  workVision,
} from "../src/main/x1/laser.ts";
import { CAMERA_LIVE, type LaserError } from "../src/main/x1/link.ts";
import { LiveVideo } from "../src/main/x1/live.ts";
import {
  agreeing,
  CROSSES,
  crossNear,
  crossPath,
  fitted,
} from "../src/shared/camera/cross.ts";
import {
  type Camera,
  cameraCentre,
  cameraOf,
  type Rgba,
  scaledCamera,
} from "../src/shared/camera/lens.ts";
import { exposure } from "../src/shared/camera/light.ts";
import type { Surface } from "../src/shared/camera/recognise.ts";
import type { Point } from "../src/shared/document/bed.ts";
import { MATERIALS, type Material } from "../src/shared/document/materials.ts";
import type { LiveUnit } from "../src/shared/live.ts";
import {
  CALIBRATION,
  crossPhoto,
  encoder,
  LENS,
  PAIRED,
  plain,
  problem,
  service,
  straightAt,
} from "./x1-bench.ts";
import { IDR, PPS, SPS, settle, unitOf } from "./x1-fakes.ts";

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

  it("keeps the alignment only for the laser that the test cross measured", async () => {
    const aligned: LaserRecord = {
      ...PAIRED,
      alignment: [70, 30],
      bedZ: -25,
      near: [-110, -130],
    };
    /** What the record keeps of the alignment once a laser is paired after one. */
    const after = async (
      before: LaserRecord,
      next: { ip: string; name: string; serial: string },
    ) => {
      const { laser, kept } = service(before);
      await laser.pair(next, () => undefined);
      const { alignment, bedZ, near } = kept() as LaserRecord;
      return { alignment, bedZ, near };
    };
    const measured = {
      alignment: [70, 30],
      bedZ: -25,
      near: [-110, -130],
    };
    const anew = { alignment: ALIGNMENT, bedZ: BED_Z, near: NEAR_OFFSET };
    // Another X1, also where it took the address of the first.
    assert.deepEqual(
      await after(aligned, { ip: "192.0.2.99", name: "Two", serial: "OTHER" }),
      anew,
    );
    assert.deepEqual(
      await after(aligned, { ip: aligned.ip, name: "Two", serial: "OTHER" }),
      anew,
    );
    // Paired by its address, a laser names no serial number: the address says which.
    assert.deepEqual(
      await after(aligned, { ip: aligned.ip, name: "X1", serial: "" }),
      measured,
    );
    assert.deepEqual(
      await after(
        { ...aligned, serial: "" },
        { ip: "192.0.2.99", name: "Two", serial: "OTHER" },
      ),
      anew,
    );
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

  it("sees its photos in the thread of the work as it sees them here", async () => {
    const asked: string[] = [];
    const work: Work = {
      run: async (job, input, progress) => {
        asked.push(job);
        return inlineWork.run(job, input, progress);
      },
    };
    const here = service(PAIRED, undefined, null);
    const there = service(PAIRED, undefined, workVision(work));
    assert.deepEqual(
      await there.laser.capture("far", 3),
      await here.laser.capture("far", 3),
    );
    assert.deepEqual(asked, ["straightened", "onBed"]);
    // The photo made straight, pixel for pixel.
    assert.deepEqual(there.encoded.at(-1), here.encoded.at(-1));
  });

  it("takes a photo of the bed in the light it wants, made straight, with the material on it", async () => {
    // The camera's own vision, as the app gives none: the other tests keep what it made.
    const { laser, x1 } = service(PAIRED, undefined, null);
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
    assert.equal(
      await laser.straightAgain("2026-12-05T12:00:00.000Z", 49.31),
      null,
    );
    const near = await laser.capture("near", 3);
    assert.equal(await laser.straightAgain(near.photo.taken, 49.31), null);
    const older = await laser.capture("far", 3);
    setNow("2026-12-05T12:05:00.000Z");
    const last = await laser.capture("far", 3);
    const requests = x1.requests.length;
    // Only the last photo of the overview camera is kept.
    assert.equal(await laser.straightAgain(older.photo.taken, 49.31), null);
    const again = (await laser.straightAgain(
      last.photo.taken,
      49.31,
    )) as Capture;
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
      (await laser.straightAgain(last.photo.taken, 59))?.photo.taken,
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
    // The alignment is kept beside the new token, not with the one before.
    const aligning = service(PAIRED);
    aligning.photos.set(1, crossPhoto(ALIGNMENT, BED_Z - 3));
    aligning.x1.answers.set("/v1/user/parity", {
      code: 0,
      data: { token: "token-2", sessionToken: "s" },
    });
    const { alignment } = await aligning.laser.alignCamera(3);
    assert.deepEqual(aligning.kept()?.alignment, alignment);
    assert.equal(aligning.kept()?.token, "token-2");
  });

  it("stays forgotten where the user forgets it while it works", async () => {
    // Forgotten while the laser answers the parity with a new token.
    const connecting = service(PAIRED);
    connecting.x1.answers.set("/v1/user/parity", () => {
      connecting.laser.forget();
      return { code: 0, data: { token: "token-2", sessionToken: "s" } };
    });
    await connecting.laser.capture("far", 3);
    assert.equal(connecting.kept(), null);
    // Forgotten while the camera looks for the test cross.
    const aligning = service(PAIRED);
    aligning.photos.set(1, crossPhoto(ALIGNMENT, BED_Z - 3));
    aligning.x1.answers.set("/v1/platform/camera/snap", () => {
      aligning.laser.forget();
      return { code: 0, data: { filename: "far.jpg" } };
    });
    await aligning.laser.alignCamera(3);
    assert.equal(aligning.laser.status().paired, false);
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
    // The bed raised by 30 mm: the crosses spread for that, and the bed of the record,
    // where the X1 has it down, stays where it is.
    const lifted = service(PAIRED);
    lifted.x1.coordinate = { x: 100, y: 50, v: 30 };
    lifted.photos.set(1, crossPhoto(ALIGNMENT, BED_Z - 3 - 30));
    const level = await lifted.laser.alignCamera(3);
    assert.ok(Math.abs(level.bedZ - BED_Z) < 1.5, `${level.bedZ}`);
    assert.ok(
      Math.abs(level.alignment[0] - ax) < 0.6 &&
        Math.abs(level.alignment[1] - ay) < 0.6,
      `${level.alignment}`,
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
    await assert.rejects(blank.laser.alignCamera(3), problem("no-cross"));
    assert.deepEqual(blank.kept(), PAIRED);
  });

  it("aligns the camera by the crosses that agree, not by what looks like one beside the card", async () => {
    const [ax, ay] = ALIGNMENT;
    const [one, two, three, four, five] = CROSSES as [
      Point,
      Point,
      Point,
      Point,
      Point,
    ];
    /** What the camera takes for a cross, a little beside where one belongs. */
    const beside = ([x, y]: Point, dx: number, dy: number): Point => [
      x + dx,
      y + dy,
    ];
    // The card lies under three crosses; lines of the honeycomb look like the others.
    const small = service(PAIRED);
    small.photos.set(
      1,
      crossPhoto([ax + 2, ay - 1.5], BED_Z - 3, [
        one,
        two,
        three,
        beside(four, 13, -9),
        beside(five, -11, 12),
      ]),
    );
    const aligned = await small.laser.alignCamera(3);
    assert.deepEqual([aligned.found, aligned.of], [3, 5]);
    assert.ok(
      Math.hypot(
        aligned.alignment[0] - (ax + 2),
        aligned.alignment[1] - (ay - 1.5),
      ) < 0.4,
      `${aligned.alignment}`,
    );
    assert.ok(Math.abs(aligned.bedZ - BED_Z) < 1.5, `${aligned.bedZ}`);
    assert.ok(aligned.off <= 0.5, `${aligned.off}`);
    // Where most of them disagree, nothing says which are right: nothing changes.
    const wrong = service(PAIRED);
    wrong.photos.set(
      1,
      crossPhoto(ALIGNMENT, BED_Z - 3, [
        beside(one, 13, -9),
        beside(two, -12, 11),
        beside(three, 9, 14),
        four,
        five,
      ]),
    );
    await assert.rejects(wrong.laser.alignCamera(3), problem("no-cross"));
    assert.deepEqual(wrong.kept(), PAIRED);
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

  it("agrees with the most crosses that lie as they belong, the closest of as many", () => {
    const places: Point[] = [
      [0, 0],
      [400, 0],
      [0, 200],
      [400, 200],
    ];
    const moved = (offs: readonly Point[]) =>
      places.map(
        ([x, y], at): Point => [
          x + (offs[at]?.[0] ?? 0) + 1,
          y + (offs[at]?.[1] ?? 0) - 2,
        ],
      );
    const all = agreeing(places, moved([]), [200, 100]);
    assert.deepEqual(
      [all?.count, all?.fit.scale, all?.fit.shift],
      [4, 1, [1, -2]],
    );
    assert.ok((all?.off ?? 1) < 1e-9);
    // One 15 mm off: the three others.
    const three = agreeing(places, moved([[0, 15]]), [200, 100]);
    assert.equal(three?.count, 3);
    assert.ok((three?.off ?? 1) < 1e-9);
    // Two of four aren't more than half of them.
    const apart: Point[] = [
      [0, 15],
      [-15, 0],
    ];
    assert.equal(agreeing(places, moved(apart), [200, 100]), null);
    // Of three choices of two among three crosses, the two that lie right.
    const two = agreeing(
      places.slice(0, 3),
      moved([
        [0, 0],
        [0, 14],
      ]).slice(0, 3),
      [200, 100],
    );
    assert.deepEqual([two?.count, two?.fit.shift], [2, [1, -2]]);
    assert.equal(agreeing([], [], [0, 0]), null);
    // One alone says the offset; what was found beyond the crosses expected doesn't count.
    assert.deepEqual(
      agreeing(
        [[10, 10]],
        [
          [12, 9],
          [0, 0],
        ],
        [0, 0],
      ),
      {
        fit: { scale: 1, shift: [2, -1] },
        count: 1,
        off: 0,
      },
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

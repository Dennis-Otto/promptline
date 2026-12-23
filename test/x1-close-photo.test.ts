/**
 * The photos of a close camera like the X1's, joined into one at the height that the red
 * dot measured. The fixtures are in x1-bench.ts.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BED_Z,
  DOT_ZERO_Z,
  MOSAIC_LIGHT_WAIT,
  MOSAIC_SETTLE,
  NEAR_DOT_ZERO_Z,
  NEAR_OFFSET,
  SCALES,
} from "../src/main/x1/laser.ts";
import {
  type Camera,
  cameraOf,
  type Rgba,
  scaledCamera,
} from "../src/shared/camera/lens.ts";
import type { Point } from "../src/shared/document/bed.ts";
import {
  bench,
  encoder,
  type Head,
  markOn,
  matchAt,
  nearBench,
  nearFiles,
  passing,
  SENSOR,
  scenePhoto,
  seenAt,
  X1_CALIBRATION,
  X1_LENS,
  X1_SENSOR,
} from "./x1-bench.ts";

describe("the heights that the photos of an X1 are made straight at", () => {
  it("are those measured on one, as the bench of these tests takes them from the laser itself", () => {
    // xTool Studio's thick_offset of the X1; and 3 mm plywood on the honeycomb, which the
    // red dot measured there at 58.5 to 59.1 mm.
    assert.equal(DOT_ZERO_Z, 34.5);
    const plywood = DOT_ZERO_Z - BED_Z + 3;
    assert.ok(plywood >= 58.5 && plywood <= 59.1, `${plywood}`);
    // Its distance from the dot and its height came to 153.1 mm in four measurements, so
    // that its top lies some 94 mm below the board that the close camera was calibrated on.
    assert.equal(NEAR_DOT_ZERO_Z, 153.1);
    assert.equal(Math.round(NEAR_DOT_ZERO_Z - plywood), 94);
  });

  it("come from photos that wait as long as those of xTool Studio: 3 s for the light, 1.5 s for the head to rest", () => {
    assert.equal(MOSAIC_LIGHT_WAIT, 3000);
    assert.equal(MOSAIC_SETTLE, 1500);
  });
});

describe("a measurement of the height by the red dot", () => {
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

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Block } from "../src/shared/crystal/columns.ts";
import {
  CRYSTAL_VIEWS,
  cameraOf,
  crystalPicture,
} from "../src/shared/crystal/render.ts";
import type { Pixels } from "../src/shared/png.ts";

/** A block of 20 mm each way. */
const block: Block = {
  width: 20,
  height: 20,
  depth: 20,
  margin: 2,
  pitch: 0.5,
  layer: 0.5,
};

/** A point of the block, in mm from its left, top and front, in the world round its middle. */
const world = (x: number, y: number, z: number) =>
  [x - 10, 10 - y, 10 - z] as const;

/** A tight cluster of points round a point of the block. */
function cluster(x: number, y: number, z: number): Float32Array {
  const points = new Float32Array(3 * 25);
  for (let at = 0; at < 25; at += 1) {
    points.set(
      [x + ((at % 5) - 2) * 0.1, y + (Math.floor(at / 5) - 2) * 0.1, z],
      at * 3,
    );
  }
  return points;
}

/** How light a pixel of a picture is, from 0 to 255, by its green. */
function lightAt(picture: Pixels, x: number, y: number): number {
  const column = Math.round(x);
  const row = Math.round(y);
  return picture.rgba[(row * picture.width + column) * 4 + 1] as number;
}

describe("the views of a crystal", () => {
  it("look from the front, at an angle, from the side, from above and from the back", () => {
    assert.deepEqual(Object.keys(CRYSTAL_VIEWS), [
      "front",
      "angle",
      "side",
      "top",
      "back",
    ]);
    assert.deepEqual(CRYSTAL_VIEWS.back, { yaw: 180, pitch: 0 });
  });

  it("stand the camera in front of the middle of the block, its right to the right and its up up", () => {
    const { eye, project } = cameraOf(block, CRYSTAL_VIEWS.front, 200, 100);
    assert.equal(eye[0], 0);
    assert.equal(eye[1], 0);
    assert.ok(eye[2] > 10);
    const [x, y, depth] = project([0, 0, 0]);
    assert.ok(Math.abs(x - 100) < 1e-9 && Math.abs(y - 50) < 1e-9);
    assert.ok(Math.abs(depth - eye[2]) < 1e-9);
    const [right] = project([5, 0, 0]);
    const [, up] = project([0, 5, 0]);
    assert.ok(right > 100);
    assert.ok(up < 50);
  });

  it("stand it farther off for a narrow picture, so that the block still fits across", () => {
    const wide = cameraOf(block, CRYSTAL_VIEWS.front, 200, 100).eye[2];
    const narrow = cameraOf(block, CRYSTAL_VIEWS.front, 50, 100).eye[2];
    assert.ok(narrow > wide);
  });

  it("look from above at most from just short of straight down", () => {
    const top = cameraOf(block, { yaw: 0, pitch: 89 }, 100, 100).eye;
    const beyond = cameraOf(block, { yaw: 0, pitch: 120 }, 100, 100).eye;
    assert.deepEqual(beyond, top);
    assert.ok(top[1] > 0 && Math.abs(top[2]) < top[1]);
  });
});

describe("the picture of a crystal", () => {
  it("shows light where the points are, from the front, on a dark ground", () => {
    const points = cluster(5, 10, 10);
    const picture = crystalPicture(
      block,
      points,
      25,
      CRYSTAL_VIEWS.front,
      120,
      120,
    );
    assert.equal(picture.width, 120);
    assert.equal(picture.height, 120);
    assert.equal(picture.rgba.length, 120 * 120 * 4);
    const { project } = cameraOf(block, CRYSTAL_VIEWS.front, 120, 120);
    const [x, y] = project(world(5, 10, 10));
    const [mirrorX, mirrorY] = project(world(15, 10, 10));
    assert.ok(x < 60);
    assert.ok(lightAt(picture, x, y) > 200, `${lightAt(picture, x, y)}`);
    assert.ok(
      lightAt(picture, mirrorX, mirrorY) < 80,
      `${lightAt(picture, mirrorX, mirrorY)}`,
    );
    // Opaque throughout.
    for (let at = 3; at < picture.rgba.length; at += 4) {
      assert.equal(picture.rgba[at], 255);
    }
  });

  it("shows the points mirrored from the back", () => {
    const points = cluster(5, 10, 10);
    const picture = crystalPicture(
      block,
      points,
      25,
      CRYSTAL_VIEWS.back,
      120,
      120,
    );
    const { project } = cameraOf(block, CRYSTAL_VIEWS.back, 120, 120);
    const [x, y] = project(world(5, 10, 10));
    assert.ok(x > 60);
    assert.ok(lightAt(picture, x, y) > 200, `${lightAt(picture, x, y)}`);
  });

  it("draws only the points that it counts, and the same picture each time", () => {
    const points = cluster(5, 10, 10);
    const none = crystalPicture(block, points, 0, CRYSTAL_VIEWS.front, 80, 60);
    const again = crystalPicture(block, points, 0, CRYSTAL_VIEWS.front, 80, 60);
    assert.deepEqual(none.rgba, again.rgba);
    const { project } = cameraOf(block, CRYSTAL_VIEWS.front, 80, 60);
    const [x, y] = project(world(5, 10, 10));
    assert.ok(lightAt(none, x, y) < 80);
  });

  it("draws the edges of the glass as lines of light, a heart as a heart", () => {
    const empty = new Float32Array(0);
    const { project } = cameraOf(block, CRYSTAL_VIEWS.front, 100, 100);
    const cuboid = crystalPicture(
      block,
      empty,
      0,
      CRYSTAL_VIEWS.front,
      100,
      100,
    );
    const heart = crystalPicture(
      { ...block, shape: "heart" },
      empty,
      0,
      CRYSTAL_VIEWS.front,
      100,
      100,
    );
    // The top left corner of the front: an edge of the cuboid, beside the lobe of the heart.
    const [cornerX, cornerY] = project(world(0, 0, 0));
    assert.ok(lightAt(cuboid, cornerX, cornerY) > 120);
    assert.ok(lightAt(heart, cornerX, cornerY) < 80);
    // The middle of its bottom edge: the tip of the heart.
    const [tipX, tipY] = project(world(10, 20, 0));
    assert.ok(lightAt(heart, tipX, tipY) > 120);
    // The middle of the picture, inside the glass, stays dark.
    assert.ok(lightAt(cuboid, 50, 50) < 80);
  });

  it("veils the sides that face the eye at an angle, from the side and from above", () => {
    const points = cluster(10, 10, 10);
    for (const view of [
      CRYSTAL_VIEWS.angle,
      CRYSTAL_VIEWS.side,
      CRYSTAL_VIEWS.top,
    ]) {
      const cuboid = crystalPicture(block, points, 25, view, 90, 70);
      const heart = crystalPicture(
        { ...block, shape: "heart" },
        points,
        25,
        view,
        90,
        70,
      );
      const { project } = cameraOf(block, view, 90, 70);
      const [x, y] = project(world(10, 10, 10));
      assert.ok(lightAt(cuboid, x, y) > 200);
      assert.ok(lightAt(heart, x, y) > 200);
    }
    // At an angle the top and the right side of a cuboid face the eye: lighter than the
    // ground beside the block.
    const angled = crystalPicture(
      block,
      new Float32Array(0),
      0,
      CRYSTAL_VIEWS.angle,
      90,
      70,
    );
    const { project } = cameraOf(block, CRYSTAL_VIEWS.angle, 90, 70);
    const [x, y] = project(world(20, 10, 10));
    assert.ok(lightAt(angled, x - 2, y) > lightAt(angled, 89, y));
  });

  it("leaves out what falls beyond a picture too small for the block", () => {
    const points = new Float32Array([
      0, 0, 0, 20, 20, 20, 10, 10, 10, -40, -40, 10,
    ]);
    const picture = crystalPicture(block, points, 4, CRYSTAL_VIEWS.front, 2, 2);
    assert.equal(picture.rgba.length, 16);
  });
});
